import {
  all,
  get,
  run,
  transaction,
  type Appointment,
  type Business,
  type Service,
  type Staff,
  type WorkingHours,
} from "./db.ts";
import {
  addMinutes,
  isValidDate,
  isValidTime,
  minutesToTime,
  nowLocal,
  timeToMinutes,
  weekdayOf,
} from "./time.ts";

/** Bugün için en erken alınabilecek randevu, şu andan bu kadar dakika sonrası. */
export const MIN_LEAD_MINUTES = 30;
/** En fazla kaç gün sonrasına randevu verilebilir. */
export const MAX_DAYS_AHEAD = 60;

export function getBusiness(id: number): Business | undefined {
  return get<Business>("SELECT * FROM businesses WHERE id = ?", id);
}

export function activeServices(businessId: number): Service[] {
  return all<Service>(
    "SELECT * FROM services WHERE business_id = ? AND active = 1 ORDER BY name",
    businessId,
  );
}

export function activeStaff(businessId: number): Staff[] {
  return all<Staff>("SELECT * FROM staff WHERE business_id = ? AND active = 1 ORDER BY name", businessId);
}

export function workingHours(businessId: number): WorkingHours[] {
  return all<WorkingHours>(
    "SELECT * FROM working_hours WHERE business_id = ? ORDER BY weekday",
    businessId,
  );
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export interface Slot {
  time: string;
  staffIds: (number | null)[];
}

function overlapping(businessId: number, startAt: string, endAt: string): Appointment[] {
  return all<Appointment>(
    `SELECT * FROM appointments
     WHERE business_id = ? AND status = 'confirmed' AND start_at < ? AND end_at > ?`,
    businessId,
    endAt,
    startAt,
  );
}

/** Verilen aralıkta boş olan personelleri döndürür. Personel tanımlı değilse işletme tek kaynak sayılır (null). */
function freeStaffFor(businessId: number, startAt: string, endAt: string, staffFilter?: number): (number | null)[] {
  const staff = activeStaff(businessId);
  const busy = overlapping(businessId, startAt, endAt);
  if (staff.length === 0) {
    return busy.length === 0 ? [null] : [];
  }
  const busyIds = new Set(busy.map((a) => a.staff_id));
  return staff
    .filter((s) => (staffFilter === undefined || s.id === staffFilter) && !busyIds.has(s.id))
    .map((s) => s.id);
}

function validateDay(
  businessId: number,
  date: string,
  now: Date,
): Result<{ open: number; close: number }> {
  if (!isValidDate(date)) return { ok: false, error: "Geçersiz tarih. Biçim YYYY-MM-DD olmalı." };
  const today = nowLocal(now).slice(0, 10);
  if (date < today) return { ok: false, error: "Geçmiş bir tarihe randevu verilemez." };
  const limit = addMinutes(`${today}T00:00`, MAX_DAYS_AHEAD * 24 * 60).slice(0, 10);
  if (date > limit) return { ok: false, error: `En fazla ${MAX_DAYS_AHEAD} gün sonrasına randevu verilebilir.` };
  const wh = workingHours(businessId).find((w) => w.weekday === weekdayOf(date));
  if (!wh) return { ok: false, error: "İşletme bu gün kapalı." };
  return { ok: true, value: { open: timeToMinutes(wh.open_time), close: timeToMinutes(wh.close_time) } };
}

export function findAvailableSlots(
  businessId: number,
  date: string,
  serviceId: number,
  staffId?: number,
  now: Date = new Date(),
): Result<Slot[]> {
  const business = getBusiness(businessId);
  if (!business) return { ok: false, error: "İşletme bulunamadı." };
  const service = activeServices(businessId).find((s) => s.id === serviceId);
  if (!service) return { ok: false, error: "Hizmet bulunamadı." };
  if (staffId !== undefined && !activeStaff(businessId).some((s) => s.id === staffId)) {
    return { ok: false, error: "Personel bulunamadı." };
  }
  const day = validateDay(businessId, date, now);
  if (!day.ok) return day;

  const earliest = addMinutes(nowLocal(now), MIN_LEAD_MINUTES);
  const step = Math.max(5, business.slot_step_min);
  const slots: Slot[] = [];
  for (let m = day.value.open; m + service.duration_min <= day.value.close; m += step) {
    const startAt = `${date}T${minutesToTime(m)}`;
    if (startAt < earliest) continue;
    const endAt = addMinutes(startAt, service.duration_min);
    const free = freeStaffFor(businessId, startAt, endAt, staffId);
    if (free.length > 0) slots.push({ time: minutesToTime(m), staffIds: free });
  }
  return { ok: true, value: slots };
}

export interface BookingInput {
  businessId: number;
  customerId: number;
  serviceId: number;
  date: string;
  time: string;
  staffId?: number;
  source?: "assistant" | "panel";
  now?: Date;
}

export function bookAppointment(input: BookingInput): Result<Appointment> {
  const now = input.now ?? new Date();
  if (!isValidTime(input.time)) return { ok: false, error: "Geçersiz saat. Biçim HH:MM olmalı." };

  return transaction(() => {
    const slots = findAvailableSlots(input.businessId, input.date, input.serviceId, input.staffId, now);
    if (!slots.ok) return slots;
    const slot = slots.value.find((s) => s.time === input.time);
    if (!slot) {
      return { ok: false, error: "Bu saat dolu ya da çalışma saatleri dışında. Önce uygun saatleri kontrol edin." };
    }
    const service = activeServices(input.businessId).find((s) => s.id === input.serviceId)!;
    const startAt = `${input.date}T${input.time}`;
    const endAt = addMinutes(startAt, service.duration_min);
    const staffId = slot.staffIds[0];
    const { lastInsertRowid } = run(
      `INSERT INTO appointments (business_id, customer_id, service_id, staff_id, start_at, end_at, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      input.businessId,
      input.customerId,
      input.serviceId,
      staffId,
      startAt,
      endAt,
      input.source ?? "assistant",
      nowLocal(now),
    );
    return { ok: true, value: get<Appointment>("SELECT * FROM appointments WHERE id = ?", lastInsertRowid)! };
  });
}

/** customerId verilirse yalnızca o müşterinin randevusu iptal edilebilir. */
export function cancelAppointment(businessId: number, appointmentId: number, customerId?: number): Result<Appointment> {
  const appt = get<Appointment>(
    "SELECT * FROM appointments WHERE id = ? AND business_id = ?",
    appointmentId,
    businessId,
  );
  if (!appt || (customerId !== undefined && appt.customer_id !== customerId)) {
    return { ok: false, error: "Randevu bulunamadı." };
  }
  if (appt.status === "cancelled") return { ok: false, error: "Bu randevu zaten iptal edilmiş." };
  run("UPDATE appointments SET status = 'cancelled' WHERE id = ?", appointmentId);
  return { ok: true, value: { ...appt, status: "cancelled" } };
}

export interface AppointmentView extends Appointment {
  service_name: string;
  staff_name: string | null;
  customer_name: string | null;
  customer_phone: string;
}

const VIEW_SQL = `
  SELECT a.*, s.name AS service_name, st.name AS staff_name, c.name AS customer_name, c.phone AS customer_phone
  FROM appointments a
  JOIN services s ON s.id = a.service_id
  JOIN customers c ON c.id = a.customer_id
  LEFT JOIN staff st ON st.id = a.staff_id`;

export function upcomingForCustomer(businessId: number, customerId: number, now: Date = new Date()): AppointmentView[] {
  return all<AppointmentView>(
    `${VIEW_SQL} WHERE a.business_id = ? AND a.customer_id = ? AND a.status = 'confirmed' AND a.start_at >= ?
     ORDER BY a.start_at`,
    businessId,
    customerId,
    nowLocal(now),
  );
}

export function appointmentsBetween(businessId: number, fromLocal: string, toLocal: string): AppointmentView[] {
  return all<AppointmentView>(
    `${VIEW_SQL} WHERE a.business_id = ? AND a.start_at >= ? AND a.start_at < ? ORDER BY a.start_at`,
    businessId,
    fromLocal,
    toLocal,
  );
}

export function getAppointmentView(id: number): AppointmentView | undefined {
  return get<AppointmentView>(`${VIEW_SQL} WHERE a.id = ?`, id);
}
