// Türkiye 2016'dan beri sabit UTC+3 kullanır (yaz saati uygulaması yok).
// Tüm randevu saatleri "YYYY-MM-DDTHH:MM" biçiminde Türkiye yerel saatiyle saklanır.
const TR_OFFSET_MS = 3 * 60 * 60 * 1000;

export const WEEKDAYS_TR = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const MONTHS_TR = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

const pad = (n: number) => String(n).padStart(2, "0");

/** Bir Date nesnesini Türkiye yerel saatiyle "YYYY-MM-DDTHH:MM" biçimine çevirir. */
export function toLocal(date: Date): string {
  const d = new Date(date.getTime() + TR_OFFSET_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

/** "YYYY-MM-DDTHH:MM" (Türkiye saati) değerini Date nesnesine çevirir. */
export function fromLocal(local: string): Date {
  const [date, time = "00:00"] = local.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - TR_OFFSET_MS);
}

export function nowLocal(now: Date = new Date()): string {
  return toLocal(now);
}

export function addMinutes(local: string, minutes: number): string {
  return toLocal(new Date(fromLocal(local).getTime() + minutes * 60_000));
}

export function weekdayOf(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(total: number): string {
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidTime(s: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

/** "2026-12-05" -> "5 Aralık 2026 Cumartesi" */
export function formatDateTr(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${d} ${MONTHS_TR[m - 1]} ${y} ${WEEKDAYS_TR[weekdayOf(dateStr)]}`;
}

/** "2026-12-05T14:30" -> "5 Aralık 2026 Cumartesi, 14:30" */
export function formatDateTimeTr(local: string): string {
  const [date, time] = local.split("T");
  return `${formatDateTr(date)}, ${time}`;
}
