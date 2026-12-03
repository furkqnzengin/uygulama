import { FALLBACK_REPLY, runAssistant, type ModelCaller } from "./ai/assistant.ts";
import { get, run, type Business, type Conversation, type Customer } from "./db.ts";
import { addMinutes, nowLocal } from "./time.ts";

/** Bu süreden uzun sessizlikten sonra gelen mesaj yeni bir konuşma başlatır (WhatsApp'ın 24 saatlik penceresiyle uyumlu). */
const CONVERSATION_IDLE_MINUTES = 24 * 60;

export const MEDIA_REPLY =
  "Sesli mesaj, fotoğraf ve dosyaları şu an görüntüleyemiyorum. İsteğinizi yazılı olarak iletebilir misiniz?";

// Aynı müşteriden art arda gelen mesajlar sırayla işlenir; aksi halde konuşma geçmişi karışır.
const locks = new Map<string, Promise<unknown>>();
function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  locks.set(key, next);
  next.finally(() => {
    if (locks.get(key) === next) locks.delete(key);
  }).catch(() => {});
  return next;
}

export function upsertCustomer(businessId: number, phone: string, isDemo = false): Customer {
  run(
    "INSERT INTO customers (business_id, phone, is_demo) VALUES (?, ?, ?) ON CONFLICT(business_id, phone) DO NOTHING",
    businessId,
    phone,
    isDemo ? 1 : 0,
  );
  return get<Customer>("SELECT * FROM customers WHERE business_id = ? AND phone = ?", businessId, phone)!;
}

function currentConversation(businessId: number, customerId: number, now: Date): Conversation {
  const nowStr = nowLocal(now);
  const latest = get<Conversation>(
    "SELECT * FROM conversations WHERE business_id = ? AND customer_id = ? ORDER BY id DESC LIMIT 1",
    businessId,
    customerId,
  );
  if (latest && addMinutes(latest.last_activity_at, CONVERSATION_IDLE_MINUTES) > nowStr) return latest;
  const { lastInsertRowid } = run(
    "INSERT INTO conversations (business_id, customer_id, started_at, last_activity_at) VALUES (?, ?, ?, ?)",
    businessId,
    customerId,
    nowStr,
    nowStr,
  );
  return get<Conversation>("SELECT * FROM conversations WHERE id = ?", lastInsertRowid)!;
}

export function logMessage(conversationId: number, role: "customer" | "assistant" | "owner", text: string, now: Date) {
  const nowStr = nowLocal(now);
  run("INSERT INTO messages (conversation_id, role, text, created_at) VALUES (?, ?, ?, ?)", conversationId, role, text, nowStr);
  run("UPDATE conversations SET last_activity_at = ? WHERE id = ?", nowStr, conversationId);
}

/**
 * Asistanın görmediği bir olayı (işletme sahibinin yazdığı mesaj gibi) konuşma geçmişinin
 * sonuna not olarak ekler; asistan konuşmaya geri döndüğünde bağlamı kaybetmez.
 */
export function appendHistoryNote(conversationId: number, note: string) {
  const conv = get<Conversation>("SELECT * FROM conversations WHERE id = ?", conversationId);
  if (!conv) return;
  const history = JSON.parse(conv.history_json);
  if (history.length === 0) return; // Asistan henüz konuşmaya katılmadı; not gerekmez.
  history.push({ role: "user", content: [{ type: "text", text: note }] });
  run("UPDATE conversations SET history_json = ? WHERE id = ?", JSON.stringify(history), conversationId);
}

export interface IncomingCustomerMessage {
  business: Business;
  phone: string;
  /** Metin mesajı değilse (ses, fotoğraf...) null. */
  text: string | null;
  /** Müşteriye cevabı ileten fonksiyon (WhatsApp ya da deneme ekranı). */
  send: (text: string) => Promise<void>;
  isDemo?: boolean;
  now?: Date;
  callModel?: ModelCaller;
}

export interface HandleResult {
  conversationId: number;
  reply: string | null;
  handedOff: boolean;
}

export function handleCustomerMessage(msg: IncomingCustomerMessage): Promise<HandleResult> {
  return withLock(`${msg.business.id}:${msg.phone}`, () => processMessage(msg));
}

async function processMessage(msg: IncomingCustomerMessage): Promise<HandleResult> {
  const now = msg.now ?? new Date();
  const customer = upsertCustomer(msg.business.id, msg.phone, msg.isDemo);
  const conv = currentConversation(msg.business.id, customer.id, now);
  logMessage(conv.id, "customer", msg.text ?? "[Metin dışı mesaj: ses/fotoğraf/dosya]", now);

  // Asistan kapalıysa veya konuşmayı işletme devraldıysa cevap verme; işletmeyi uyar.
  if (!msg.business.assistant_enabled || conv.human_takeover) {
    appendHistoryNote(conv.id, `[İşletme konuşmayı devraldığı sırada müşteri yazdı (asistan cevap vermedi):] ${msg.text ?? "[metin dışı mesaj]"}`);
    run("UPDATE conversations SET needs_attention = 1 WHERE id = ?", conv.id);
    return { conversationId: conv.id, reply: null, handedOff: true };
  }

  if (msg.text === null) {
    logMessage(conv.id, "assistant", MEDIA_REPLY, now);
    await msg.send(MEDIA_REPLY);
    return { conversationId: conv.id, reply: MEDIA_REPLY, handedOff: false };
  }

  let reply: string;
  let handedOff = false;
  try {
    const previous = JSON.parse(conv.history_json);
    const result = await runAssistant(
      { business: msg.business, customer, conversationId: conv.id, now },
      previous,
      msg.text,
      msg.callModel,
    );
    reply = result.reply;
    handedOff = result.handedOff;
    run("UPDATE conversations SET history_json = ? WHERE id = ?", JSON.stringify(result.history), conv.id);
    if (result.handedOff) {
      run(
        "UPDATE conversations SET human_takeover = 1, needs_attention = 1, attention_reason = ? WHERE id = ?",
        result.handoffReason ?? "Asistan devretti",
        conv.id,
      );
    }
  } catch (err) {
    console.error(`[asistan] konuşma ${conv.id} işlenemedi:`, err);
    // Geçici bir hata asistanı bu müşteri için kalıcı olarak susturmasın; yalnızca işletmeyi uyar.
    reply = FALLBACK_REPLY;
    run(
      "UPDATE conversations SET needs_attention = 1, attention_reason = ? WHERE id = ?",
      "Teknik hata: asistan bu mesaja yanıt veremedi, müşteriye dönmeniz iyi olur",
      conv.id,
    );
  }

  logMessage(conv.id, "assistant", reply, now);
  await msg.send(reply);
  return { conversationId: conv.id, reply, handedOff };
}
