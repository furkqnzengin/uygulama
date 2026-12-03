import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { run } from "../src/db.ts";
import { bookAppointment, cancelAppointment, findAvailableSlots } from "../src/scheduling.ts";
import { MONDAY_8AM, setupBusiness } from "./helpers.ts";

let t: ReturnType<typeof setupBusiness>;
beforeEach(() => {
  t = setupBusiness();
});

test("çalışma saatleri içinde, hizmet süresine sığan saatleri verir", () => {
  const r = findAvailableSlots(t.businessId, "2026-12-07", t.haircut, undefined, MONDAY_8AM);
  assert.ok(r.ok);
  const times = r.value.map((s) => s.time);
  assert.equal(times[0], "09:00");
  assert.equal(times.at(-1), "17:00"); // 60 dk'lık hizmet en geç 17:00'de başlar
  assert.deepEqual(r.value[0].staffIds.length, 2);
});

test("kapalı günde ve geçmiş tarihte randevu verilmez", () => {
  const sunday = findAvailableSlots(t.businessId, "2026-12-06", t.haircut, undefined, MONDAY_8AM);
  assert.equal(sunday.ok, false);
  const past = findAvailableSlots(t.businessId, "2026-12-01", t.haircut, undefined, MONDAY_8AM);
  assert.equal(past.ok, false);
});

test("bugün için şu andan en az 30 dakika sonrası verilir", () => {
  const at1015 = new Date(Date.UTC(2026, 11, 7, 7, 15)); // TR 10:15
  const r = findAvailableSlots(t.businessId, "2026-12-07", t.haircut, undefined, at1015);
  assert.ok(r.ok);
  assert.equal(r.value[0].time, "11:00");
});

test("iki personel doluysa saat kapanır, biri boşsa açık kalır", () => {
  const book = () =>
    bookAppointment({ businessId: t.businessId, customerId: t.customer, serviceId: t.haircut, date: "2026-12-08", time: "10:00", now: MONDAY_8AM });
  const first = book();
  const second = book();
  assert.ok(first.ok && second.ok);
  assert.notEqual(first.value.staff_id, second.value.staff_id);
  const third = book();
  assert.equal(third.ok, false);

  const slots = findAvailableSlots(t.businessId, "2026-12-08", t.haircut, undefined, MONDAY_8AM);
  assert.ok(slots.ok);
  const times = slots.value.map((s) => s.time);
  assert.ok(!times.includes("10:00"));
  assert.ok(!times.includes("09:30")); // 09:30–10:30 çakışır
  assert.ok(times.includes("11:00"));
});

test("belirli personel istenirse yalnızca onun takvimine bakılır", () => {
  const r = bookAppointment({
    businessId: t.businessId, customerId: t.customer, serviceId: t.haircut,
    date: "2026-12-08", time: "10:00", staffId: t.ayse, now: MONDAY_8AM,
  });
  assert.ok(r.ok);
  assert.equal(r.value.staff_id, t.ayse);
  const again = bookAppointment({
    businessId: t.businessId, customerId: t.customer, serviceId: t.haircut,
    date: "2026-12-08", time: "10:00", staffId: t.ayse, now: MONDAY_8AM,
  });
  assert.equal(again.ok, false);
});

test("iptal edilen randevunun saati yeniden açılır; başka müşterinin randevusu iptal edilemez", () => {
  run("DELETE FROM staff WHERE id = ?", t.zeynep);
  const r = bookAppointment({ businessId: t.businessId, customerId: t.customer, serviceId: t.haircut, date: "2026-12-08", time: "10:00", now: MONDAY_8AM });
  assert.ok(r.ok);
  const other = run("INSERT INTO customers (business_id, phone) VALUES (?, '905550000000')", t.businessId).lastInsertRowid;
  assert.equal(cancelAppointment(t.businessId, r.value.id, other).ok, false);
  assert.ok(cancelAppointment(t.businessId, r.value.id, t.customer).ok);
  const slots = findAvailableSlots(t.businessId, "2026-12-08", t.haircut, undefined, MONDAY_8AM);
  assert.ok(slots.ok && slots.value.some((s) => s.time === "10:00"));
});
