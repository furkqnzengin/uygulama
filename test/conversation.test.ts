import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type Anthropic from "@anthropic-ai/sdk";
import type { ModelCaller } from "../src/ai/assistant.ts";
import { handleCustomerMessage, MEDIA_REPLY } from "../src/conversation.ts";
import { all, get, type Business, type Conversation } from "../src/db.ts";
import { MONDAY_8AM, setupBusiness } from "./helpers.ts";

type Msg = Anthropic.Beta.Messages.BetaMessage;
type Params = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

function message(content: unknown[], stop_reason: string): Msg {
  return {
    id: "msg_test", type: "message", role: "assistant", model: "test", content, stop_reason,
    stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0 },
  } as unknown as Msg;
}

/** Sırayla önceden belirlenmiş cevaplar döndüren sahte model; gelen istekleri kaydeder. */
function scriptedModel(steps: ((p: Params) => Msg)[]) {
  const calls: Params[] = [];
  const caller: ModelCaller = async (p) => {
    calls.push(structuredClone(p));
    const step = steps.shift();
    if (!step) throw new Error("beklenmeyen model çağrısı");
    return step(p);
  };
  return { caller, calls };
}

let t: ReturnType<typeof setupBusiness>;
let business: Business;
beforeEach(() => {
  t = setupBusiness();
  business = get<Business>("SELECT * FROM businesses WHERE id = ?", t.businessId)!;
});

test("asistan araçla randevu oluşturur ve müşteriye cevap gönderir", async () => {
  const sent: string[] = [];
  const { caller, calls } = scriptedModel([
    () => message([{ type: "tool_use", id: "tu_1", name: "create_appointment",
      input: { service_id: t.haircut, date: "2026-12-08", time: "14:00", customer_name: "Selin Kaya" } }], "tool_use"),
    () => message([{ type: "text", text: "Randevunuz oluşturuldu: 8 Aralık Salı 14:00, saç kesimi." }], "end_turn"),
  ]);

  const r = await handleCustomerMessage({
    business, phone: "905559998877", text: "Yarın 14:00 saç kesimi, adım Selin Kaya",
    send: async (x) => { sent.push(x); }, now: MONDAY_8AM, callModel: caller,
  });

  assert.equal(r.reply, "Randevunuz oluşturuldu: 8 Aralık Salı 14:00, saç kesimi.");
  assert.deepEqual(sent, [r.reply]);
  const appts = all<{ start_at: string; status: string }>("SELECT start_at, status FROM appointments");
  assert.deepEqual(appts.map((a) => [a.start_at, a.status]), [["2026-12-08T14:00", "confirmed"]]);
  const customer = get<{ name: string }>("SELECT name FROM customers WHERE phone = '905559998877'")!;
  assert.equal(customer.name, "Selin Kaya");

  // İkinci çağrı, aracın sonucunu görmeli; sistem talimatında işletme bilgileri olmalı.
  const toolResult = (calls[1].messages.at(-1)!.content as any[])[0];
  assert.equal(toolResult.type, "tool_result");
  assert.match(toolResult.content, /Randevu oluşturuldu/);
  assert.match(String(calls[0].system), /Test Salon/);
  assert.match(String(calls[0].system), /hizmet_id: \d+\] Saç kesimi/);
  // Güncel tarih her mesajın başına eklenir.
  assert.match(JSON.stringify(calls[0].messages[0]), /7 Aralık 2026 Pazartesi, 08:00/);
});

test("konuşma geçmişi saklanır ve sonraki mesajda modele gönderilir", async () => {
  const { caller, calls } = scriptedModel([
    () => message([{ type: "text", text: "Merhaba! Nasıl yardımcı olabilirim?" }], "end_turn"),
    () => message([{ type: "text", text: "Saç kesimi 400 TL." }], "end_turn"),
  ]);
  const base = { business, phone: "905551234567", send: async () => {}, now: MONDAY_8AM, callModel: caller };
  await handleCustomerMessage({ ...base, text: "Merhaba" });
  await handleCustomerMessage({ ...base, text: "Saç kesimi ne kadar?" });
  assert.equal(calls[1].messages.length, 3); // kullanıcı, asistan, kullanıcı
  const convs = all<Conversation>("SELECT * FROM conversations");
  assert.equal(convs.length, 1);
  assert.equal(JSON.parse(convs[0].history_json).length, 4);
});

test("devretme aracı konuşmayı işletmeye geçirir; sonraki mesajlarda asistan susar", async () => {
  const { caller, calls } = scriptedModel([
    () => message([{ type: "tool_use", id: "tu_1", name: "handoff_to_human", input: { reason: "Şikâyet" } }], "tool_use"),
    () => message([{ type: "text", text: "Yetkilimiz size dönecek." }], "end_turn"),
  ]);
  const base = { business, phone: "905551234567", send: async () => {}, now: MONDAY_8AM, callModel: caller };
  const first = await handleCustomerMessage({ ...base, text: "Dünkü hizmetten memnun kalmadım" });
  assert.equal(first.handedOff, true);
  const conv = get<Conversation>("SELECT * FROM conversations")!;
  assert.equal(conv.human_takeover, 1);
  assert.equal(conv.attention_reason, "Şikâyet");

  const second = await handleCustomerMessage({ ...base, text: "Cevap bekliyorum" });
  assert.equal(second.reply, null);
  assert.equal(calls.length, 2); // model tekrar çağrılmadı
});

test("model hata verirse müşteriye nazik bir mesaj gider ve işletme uyarılır", async () => {
  const caller: ModelCaller = async () => { throw new Error("ağ hatası"); };
  const origError = console.error;
  console.error = () => {};
  try {
    const r = await handleCustomerMessage({ business, phone: "905551234567", text: "Merhaba", send: async () => {}, now: MONDAY_8AM, callModel: caller });
    assert.match(r.reply!, /dönüş yapacak/);
  } finally {
    console.error = origError;
  }
  const conv = get<Conversation>("SELECT * FROM conversations")!;
  assert.equal(conv.needs_attention, 1);
  assert.equal(conv.human_takeover, 0); // geçici hata asistanı susturmaz
  assert.equal(conv.history_json, "[]");
});

test("sesli mesaj gibi metin dışı içerikte model çağrılmadan yazı istenir", async () => {
  const { caller, calls } = scriptedModel([]);
  const r = await handleCustomerMessage({ business, phone: "905551234567", text: null, send: async () => {}, now: MONDAY_8AM, callModel: caller });
  assert.equal(r.reply, MEDIA_REPLY);
  assert.equal(calls.length, 0);
});

test("model başka müşterinin randevusunu iptal edemez", async () => {
  const { caller } = scriptedModel([
    () => message([{ type: "tool_use", id: "tu_1", name: "cancel_appointment", input: { appointment_id: 1 } }], "tool_use"),
    (p) => {
      const result = (p.messages.at(-1)!.content as any[])[0];
      assert.equal(result.is_error, true);
      return message([{ type: "text", text: "Böyle bir randevunuz bulunamadı." }], "end_turn");
    },
  ]);
  // Elif'in (t.customer) randevusu
  const { bookAppointment } = await import("../src/scheduling.ts");
  assert.ok(bookAppointment({ businessId: t.businessId, customerId: t.customer, serviceId: t.haircut, date: "2026-12-08", time: "10:00", now: MONDAY_8AM }).ok);
  await handleCustomerMessage({ business, phone: "905550000000", text: "1 numaralı randevuyu iptal et", send: async () => {}, now: MONDAY_8AM, callModel: caller });
  assert.equal(get<{ status: string }>("SELECT status FROM appointments WHERE id = 1")!.status, "confirmed");
});
