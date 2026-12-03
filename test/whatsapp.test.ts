import assert from "node:assert/strict";
import { test } from "node:test";
import { parseWebhook } from "../src/whatsapp.ts";
import { normalizePhone } from "../src/web/panel.ts";

test("WhatsApp webhook gövdesinden metin ve medya mesajlarını çıkarır", () => {
  const body = {
    object: "whatsapp_business_account",
    entry: [{ changes: [{ value: {
      metadata: { phone_number_id: "123" },
      contacts: [{ wa_id: "905551112233", profile: { name: "Elif" } }],
      messages: [
        { from: "905551112233", id: "wamid.1", type: "text", text: { body: "Merhaba" } },
        { from: "905551112233", id: "wamid.2", type: "audio", audio: { id: "a1" } },
      ],
    } }] }],
  };
  const msgs = parseWebhook(body);
  assert.equal(msgs.length, 2);
  assert.deepEqual(msgs[0], { phoneNumberId: "123", from: "905551112233", waMessageId: "wamid.1", profileName: "Elif", text: "Merhaba", type: "text" });
  assert.equal(msgs[1].text, null);
  assert.deepEqual(parseWebhook({ entry: [{ changes: [{ value: { statuses: [{}] } }] }] }), []);
});

test("telefon numaralarını WhatsApp biçimine çevirir", () => {
  assert.equal(normalizePhone("0555 111 22 33"), "905551112233");
  assert.equal(normalizePhone("555 111 22 33"), "905551112233");
  assert.equal(normalizePhone("+90 (555) 111-22-33"), "905551112233");
});
