import express, { Router } from "express";
import { config } from "../config.ts";
import { handleCustomerMessage } from "../conversation.ts";
import { get, run, type Business } from "../db.ts";
import { parseWebhook, sendText, verifySignature } from "../whatsapp.ts";

export const webhookRouter = Router();

// Meta, webhook adresini doğrulamak için bu isteği gönderir.
webhookRouter.get("/webhook/whatsapp", (req, res) => {
  const ok =
    req.query["hub.mode"] === "subscribe" &&
    config.wa.verifyToken !== "" &&
    req.query["hub.verify_token"] === config.wa.verifyToken;
  if (ok) res.status(200).send(String(req.query["hub.challenge"] ?? ""));
  else res.sendStatus(403);
});

webhookRouter.post("/webhook/whatsapp", express.raw({ type: "*/*", limit: "1mb" }), (req, res) => {
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (!verifySignature(rawBody, req.get("x-hub-signature-256"))) {
    res.sendStatus(401);
    return;
  }
  let body: unknown;
  try {
    body = JSON.parse(rawBody.toString("utf8"));
  } catch {
    res.sendStatus(400);
    return;
  }
  // Meta hızlı yanıt bekler; mesajları arka planda işle.
  res.sendStatus(200);

  for (const msg of parseWebhook(body)) {
    // Meta aynı mesajı birden fazla kez gönderebilir; her mesajı bir kez işle.
    const fresh = run("INSERT OR IGNORE INTO processed_wa_messages (wa_message_id) VALUES (?)", msg.waMessageId).changes > 0;
    if (!fresh) continue;
    const business = get<Business>("SELECT * FROM businesses WHERE wa_phone_number_id = ?", msg.phoneNumberId);
    if (!business) {
      console.warn(`[webhook] ${msg.phoneNumberId} numarasına bağlı işletme yok.`);
      continue;
    }
    handleCustomerMessage({
      business,
      phone: msg.from,
      text: msg.text,
      send: (text) => sendText(msg.phoneNumberId, msg.from, text),
    }).catch((err) => console.error("[webhook] mesaj işlenemedi:", err));
  }
});
