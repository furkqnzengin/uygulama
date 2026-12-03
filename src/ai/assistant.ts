import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { config } from "../config.ts";
import { run, type Business, type Customer } from "../db.ts";
import {
  activeServices,
  activeStaff,
  bookAppointment,
  cancelAppointment,
  findAvailableSlots,
  getAppointmentView,
  upcomingForCustomer,
} from "../scheduling.ts";
import { formatDateTimeTr, formatDateTr } from "../time.ts";
import { buildSystemPrompt, turnContext } from "./prompt.ts";

type MessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type CreateParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
type ModelMessage = Anthropic.Beta.Messages.BetaMessage;

/** Modeli çağıran fonksiyon. Testlerde sahte bir sürümle değiştirilir. */
export type ModelCaller = (params: CreateParams) => Promise<ModelMessage>;

let client: Anthropic | null = null;
export const claudeCaller: ModelCaller = (params) => {
  client ??= new Anthropic();
  return client.beta.messages.create(params);
};

/** Sunucu tarafı yedek model (fallback) desteği olan modeller. */
const FALLBACK_MODELS = new Set([
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-fable-5-2",
  "claude-fable-5-1",
  "claude-sonnet-5-5",
]);

const MAX_MODEL_CALLS = 8;

export interface AssistantContext {
  business: Business;
  customer: Customer;
  conversationId: number;
  now: Date;
}

export interface AssistantResult {
  reply: string;
  history: MessageParam[];
  handedOff: boolean;
  handoffReason?: string;
}

// ---- Araçlar ----

const tools: Anthropic.Beta.Messages.BetaTool[] = [
  {
    name: "check_availability",
    description:
      "Belirli bir gün ve hizmet için boş randevu saatlerini getirir. Bir saatin boş olduğunu söylemeden önce mutlaka kullan.",
    input_schema: {
      type: "object",
      properties: {
        date: { type: "string", description: "Tarih, YYYY-MM-DD biçiminde" },
        service_id: { type: "integer", description: "Hizmet listesindeki hizmet_id" },
        staff_id: { type: "integer", description: "İsteğe bağlı: müşteri belirli bir personel isterse personel_id" },
      },
      required: ["date", "service_id"],
      additionalProperties: false,
    },
  },
  {
    name: "create_appointment",
    description:
      "Müşteri için randevu oluşturur. Yalnızca müşteri saati seçtikten sonra kullan. Başarısız olursa nedenini müşteriye açıkla ve başka saat öner.",
    input_schema: {
      type: "object",
      properties: {
        service_id: { type: "integer" },
        date: { type: "string", description: "YYYY-MM-DD" },
        time: { type: "string", description: "HH:MM (24 saat)" },
        staff_id: { type: "integer", description: "İsteğe bağlı personel_id" },
        customer_name: { type: "string", description: "Müşterinin adı soyadı (ad henüz kayıtlı değilse zorunlu)" },
      },
      required: ["service_id", "date", "time"],
      additionalProperties: false,
    },
  },
  {
    name: "list_my_appointments",
    description: "Bu müşterinin gelecekteki onaylı randevularını listeler.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "cancel_appointment",
    description: "Bu müşterinin bir randevusunu iptal eder. appointment_id değerini list_my_appointments sonucundan al.",
    input_schema: {
      type: "object",
      properties: { appointment_id: { type: "integer" } },
      required: ["appointment_id"],
      additionalProperties: false,
    },
  },
  {
    name: "handoff_to_human",
    description:
      "Konuşmayı işletme sahibine devreder. Şikâyet, ödeme/iade, insanla görüşme isteği veya cevaplayamadığın önemli sorularda kullan.",
    input_schema: {
      type: "object",
      properties: { reason: { type: "string", description: "İşletme sahibi için kısa açıklama" } },
      required: ["reason"],
      additionalProperties: false,
    },
  },
];

const schemas = {
  check_availability: z.object({
    date: z.string(),
    service_id: z.number().int(),
    staff_id: z.number().int().optional(),
  }),
  create_appointment: z.object({
    service_id: z.number().int(),
    date: z.string(),
    time: z.string(),
    staff_id: z.number().int().optional(),
    customer_name: z.string().trim().min(1).max(100).optional(),
  }),
  list_my_appointments: z.object({}),
  cancel_appointment: z.object({ appointment_id: z.number().int() }),
  handoff_to_human: z.object({ reason: z.string().max(500) }),
};

interface ToolState {
  handedOff: boolean;
  handoffReason?: string;
}

function staffName(businessId: number, id: number | null): string | null {
  if (id == null) return null;
  return activeStaff(businessId).find((s) => s.id === id)?.name ?? null;
}

/** Aracı çalıştırır. Müşteri kimliği her zaman bağlamdan gelir, modelden alınmaz. */
function executeTool(name: string, input: unknown, ctx: AssistantContext, state: ToolState): { text: string; isError: boolean } {
  const bid = ctx.business.id;
  const err = (text: string) => ({ text, isError: true });
  const ok = (text: string) => ({ text, isError: false });

  switch (name) {
    case "check_availability": {
      const p = schemas.check_availability.safeParse(input);
      if (!p.success) return err(`Geçersiz parametreler: ${p.error.message}`);
      const service = activeServices(bid).find((s) => s.id === p.data.service_id);
      const r = findAvailableSlots(bid, p.data.date, p.data.service_id, p.data.staff_id, ctx.now);
      if (!r.ok) return err(r.error);
      if (r.value.length === 0) return ok(`${formatDateTr(p.data.date)} için boş saat yok. Başka bir gün önerebilirsin.`);
      const shown = r.value.slice(0, 40).map((s) => {
        const names = s.staffIds.map((id) => staffName(bid, id)).filter(Boolean);
        return names.length ? `${s.time} (${names.join(", ")})` : s.time;
      });
      return ok(
        `${formatDateTr(p.data.date)} — ${service?.name} (${service?.duration_min} dk) için boş saatler: ${shown.join(", ")}` +
          (r.value.length > shown.length ? ` ve ${r.value.length - shown.length} saat daha.` : ""),
      );
    }

    case "create_appointment": {
      const p = schemas.create_appointment.safeParse(input);
      if (!p.success) return err(`Geçersiz parametreler: ${p.error.message}`);
      if (p.data.customer_name) {
        run("UPDATE customers SET name = ? WHERE id = ?", p.data.customer_name, ctx.customer.id);
        ctx.customer.name = p.data.customer_name;
      }
      if (!ctx.customer.name) return err("Müşterinin adı bilinmiyor. Önce adını sor ve customer_name olarak gönder.");
      const r = bookAppointment({
        businessId: bid,
        customerId: ctx.customer.id,
        serviceId: p.data.service_id,
        date: p.data.date,
        time: p.data.time,
        staffId: p.data.staff_id,
        now: ctx.now,
      });
      if (!r.ok) return err(r.error);
      const v = getAppointmentView(r.value.id)!;
      return ok(
        `Randevu oluşturuldu. appointment_id: ${v.id}, hizmet: ${v.service_name}, zaman: ${formatDateTimeTr(v.start_at)}` +
          (v.staff_name ? `, personel: ${v.staff_name}` : "") +
          `, müşteri: ${ctx.customer.name}.`,
      );
    }

    case "list_my_appointments": {
      const list = upcomingForCustomer(bid, ctx.customer.id, ctx.now);
      if (list.length === 0) return ok("Bu müşterinin yaklaşan randevusu yok.");
      return ok(
        list
          .map((a) => `appointment_id: ${a.id} — ${a.service_name}, ${formatDateTimeTr(a.start_at)}${a.staff_name ? `, ${a.staff_name}` : ""}`)
          .join("\n"),
      );
    }

    case "cancel_appointment": {
      const p = schemas.cancel_appointment.safeParse(input);
      if (!p.success) return err(`Geçersiz parametreler: ${p.error.message}`);
      const r = cancelAppointment(bid, p.data.appointment_id, ctx.customer.id);
      if (!r.ok) return err(r.error);
      return ok(`Randevu iptal edildi (appointment_id: ${r.value.id}, ${formatDateTimeTr(r.value.start_at)}).`);
    }

    case "handoff_to_human": {
      const p = schemas.handoff_to_human.safeParse(input);
      state.handedOff = true;
      state.handoffReason = p.success ? p.data.reason : "Asistan devretti";
      return ok("Konuşma işletmeye devredildi. Müşteriye işletmeden birinin en kısa sürede döneceğini söyle.");
    }

    default:
      return err(`Bilinmeyen araç: ${name}`);
  }
}

function textOf(message: ModelMessage): string {
  return message.content
    .filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

export const FALLBACK_REPLY =
  "Mesajınızı aldım, işletmemizden bir yetkili en kısa sürede size dönüş yapacak. Anlayışınız için teşekkürler.";

/**
 * Müşterinin yeni mesajını işler: modeli çağırır, araçları çalıştırır ve
 * müşteriye gidecek cevabı ve güncellenmiş konuşma geçmişini döndürür.
 * Geçmiş yalnızca sona ekleme yapılarak büyütülür (önbellek ve düşünce blokları için gerekli).
 */
export async function runAssistant(
  ctx: AssistantContext,
  previous: MessageParam[],
  customerText: string,
  callModel: ModelCaller = claudeCaller,
): Promise<AssistantResult> {
  const history: MessageParam[] = [
    ...previous,
    {
      role: "user",
      content: [
        { type: "text", text: turnContext(ctx.customer, ctx.now) },
        { type: "text", text: customerText },
      ],
    },
  ];
  const state: ToolState = { handedOff: false };
  const system = buildSystemPrompt(ctx.business);
  const useFallbacks = FALLBACK_MODELS.has(config.claudeModel);

  for (let i = 0; i < MAX_MODEL_CALLS; i++) {
    const response = await callModel({
      model: config.claudeModel,
      max_tokens: 16000,
      ...(useFallbacks ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      output_config: { effort: config.claudeEffort },
      cache_control: { type: "ephemeral" },
      system,
      tools,
      messages: history,
    });

    history.push({ role: "assistant", content: response.content });

    if (response.stop_reason === "refusal") {
      return { reply: FALLBACK_REPLY, history, handedOff: true, handoffReason: "Asistan bu mesaja yanıt veremedi" };
    }

    if (response.stop_reason === "pause_turn") continue;

    const toolUses = response.content.filter(
      (b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use",
    );

    if (response.stop_reason !== "tool_use" || toolUses.length === 0) {
      return {
        reply: textOf(response) || FALLBACK_REPLY,
        history,
        handedOff: state.handedOff,
        handoffReason: state.handoffReason,
      };
    }

    const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = toolUses.map((t) => {
      const r = executeTool(t.name, t.input, ctx, state);
      return { type: "tool_result", tool_use_id: t.id, content: r.text, ...(r.isError ? { is_error: true } : {}) };
    });
    history.push({ role: "user", content: results });
  }

  // Döngü sınırı aşıldı: güvenli tarafta kal, işletmeye devret.
  return { reply: FALLBACK_REPLY, history, handedOff: true, handoffReason: "Asistan yanıtı tamamlayamadı" };
}
