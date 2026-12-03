import crypto from "node:crypto";
import { config } from "./config.ts";

export interface IncomingMessage {
  phoneNumberId: string;
  from: string;
  waMessageId: string;
  profileName?: string;
  /** Metin mesajıysa metin; değilse null. */
  text: string | null;
  type: string;
}

/** Meta'nın X-Hub-Signature-256 imzasını doğrular. */
export function verifySignature(rawBody: Buffer, header: string | undefined): boolean {
  if (!config.wa.appSecret) return true; // geliştirme ortamında imza kontrolü kapalı
  if (!header?.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", config.wa.appSecret).update(rawBody).digest("hex");
  const given = header.slice("sha256=".length);
  return given.length === expected.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/** WhatsApp Cloud API webhook gövdesinden gelen müşteri mesajlarını çıkarır. */
export function parseWebhook(body: unknown): IncomingMessage[] {
  const out: IncomingMessage[] = [];
  const entries = (body as { entry?: unknown[] })?.entry;
  if (!Array.isArray(entries)) return out;
  for (const entry of entries as { changes?: { value?: any }[] }[]) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      const phoneNumberId = value?.metadata?.phone_number_id;
      if (!phoneNumberId || !Array.isArray(value.messages)) continue;
      const names = new Map<string, string>();
      for (const c of value.contacts ?? []) {
        if (c?.wa_id && c?.profile?.name) names.set(c.wa_id, c.profile.name);
      }
      for (const m of value.messages) {
        if (!m?.from || !m?.id) continue;
        let text: string | null = null;
        if (m.type === "text") text = m.text?.body ?? "";
        else if (m.type === "button") text = m.button?.text ?? null;
        else if (m.type === "interactive") {
          text = m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? null;
        }
        out.push({
          phoneNumberId: String(phoneNumberId),
          from: String(m.from),
          waMessageId: String(m.id),
          profileName: names.get(m.from),
          text,
          type: String(m.type),
        });
      }
    }
  }
  return out;
}

async function post(phoneNumberId: string, payload: Record<string, unknown>): Promise<void> {
  if (!config.wa.accessToken) {
    console.log(`[whatsapp:dev] ${phoneNumberId} ->`, JSON.stringify(payload));
    return;
  }
  const url = `https://graph.facebook.com/${config.wa.graphVersion}/${phoneNumberId}/messages`;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.wa.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
  });
  if (!res.ok) {
    throw new Error(`WhatsApp gönderimi başarısız (${res.status}): ${await res.text()}`);
  }
}

/** Düz metin gönderir. Müşterinin son mesajından itibaren 24 saat içinde çalışır. */
export function sendText(phoneNumberId: string, to: string, body: string): Promise<void> {
  return post(phoneNumberId, { to, type: "text", text: { body, preview_url: false } });
}

/** Onaylı bir şablon mesajı gönderir (24 saatlik pencerenin dışında da çalışır). */
export function sendTemplate(phoneNumberId: string, to: string, name: string, params: string[]): Promise<void> {
  return post(phoneNumberId, {
    to,
    type: "template",
    template: {
      name,
      language: { code: config.wa.templateLang },
      components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }],
    },
  });
}
