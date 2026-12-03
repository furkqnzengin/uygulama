import { config } from "./config.ts";
import { all, run } from "./db.ts";
import { addMinutes, formatDateTimeTr, nowLocal } from "./time.ts";
import { sendTemplate, sendText } from "./whatsapp.ts";

interface DueReminder {
  id: number;
  start_at: string;
  created_at: string;
  service_name: string;
  customer_name: string | null;
  customer_phone: string;
  business_name: string;
  wa_phone_number_id: string;
}

/** Randevuya bu kadar süre kala hatırlatma gönderilir. */
const REMIND_BEFORE_MINUTES = 24 * 60;
/** Randevu bu süreden daha kısa süre önce alındıysa hatırlatma gönderilmez. */
const MIN_NOTICE_MINUTES = 6 * 60;

export function dueReminders(now: Date = new Date()): DueReminder[] {
  const nowStr = nowLocal(now);
  const until = addMinutes(nowStr, REMIND_BEFORE_MINUTES);
  return all<DueReminder>(
    `SELECT a.id, a.start_at, a.created_at, s.name AS service_name, c.name AS customer_name, c.phone AS customer_phone,
            b.name AS business_name, b.wa_phone_number_id
     FROM appointments a
     JOIN services s ON s.id = a.service_id
     JOIN customers c ON c.id = a.customer_id
     JOIN businesses b ON b.id = a.business_id
     WHERE a.status = 'confirmed' AND a.reminder_sent = 0 AND c.is_demo = 0
       AND b.wa_phone_number_id IS NOT NULL
       AND a.start_at > ? AND a.start_at <= ?`,
    nowStr,
    until,
  ).filter((r) => addMinutes(r.created_at, MIN_NOTICE_MINUTES) <= r.start_at);
}

export async function sendDueReminders(now: Date = new Date()): Promise<number> {
  let sent = 0;
  for (const r of dueReminders(now)) {
    // Önce işaretle: gönderim yarıda kalsa bile müşteriye iki kez mesaj gitmesin.
    run("UPDATE appointments SET reminder_sent = 1 WHERE id = ?", r.id);
    const when = formatDateTimeTr(r.start_at);
    const name = r.customer_name ?? "";
    try {
      if (config.wa.reminderTemplate) {
        // Şablon gövdesi örneği: "Merhaba {{1}}, {{2}} için {{3}} randevunuzu hatırlatırız. ... {{4}}"
        await sendTemplate(r.wa_phone_number_id, r.customer_phone, config.wa.reminderTemplate, [
          name || "değerli müşterimiz",
          r.business_name,
          when,
          r.service_name,
        ]);
      } else {
        await sendText(
          r.wa_phone_number_id,
          r.customer_phone,
          `Merhaba${name ? ` ${name}` : ""}, ${r.business_name} randevunuzu hatırlatırız: ${when} — ${r.service_name}. ` +
            `Gelemeyecekseniz bu mesaja yazmanız yeterli, randevunuzu değiştirelim.`,
        );
      }
      sent++;
    } catch (err) {
      console.error(`[hatırlatma] randevu ${r.id} gönderilemedi:`, err);
    }
  }
  return sent;
}

export function startReminderLoop(intervalMs = 5 * 60_000): NodeJS.Timeout {
  const tick = () => sendDueReminders().catch((err) => console.error("[hatırlatma] hata:", err));
  tick();
  return setInterval(tick, intervalMs);
}
