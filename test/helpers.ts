import { initDb, run } from "../src/db.ts";

/** Pazartesi–Cumartesi 09:00–18:00 açık, iki personelli test işletmesi kurar. */
export function setupBusiness() {
  initDb(":memory:");
  const b = run("INSERT INTO businesses (name, sector, slot_step_min) VALUES ('Test Salon', 'Güzellik salonu', 30)").lastInsertRowid;
  for (let wd = 1; wd <= 6; wd++) {
    run("INSERT INTO working_hours VALUES (?, ?, '09:00', '18:00')", b, wd);
  }
  const haircut = run("INSERT INTO services (business_id, name, duration_min, price) VALUES (?, 'Saç kesimi', 60, 400)", b).lastInsertRowid;
  const ayse = run("INSERT INTO staff (business_id, name) VALUES (?, 'Ayşe')", b).lastInsertRowid;
  const zeynep = run("INSERT INTO staff (business_id, name) VALUES (?, 'Zeynep')", b).lastInsertRowid;
  const customer = run("INSERT INTO customers (business_id, phone, name) VALUES (?, '905551112233', 'Elif')", b).lastInsertRowid;
  return { businessId: b, haircut, ayse, zeynep, customer };
}

// 2026-12-07 Pazartesi, Türkiye saatiyle 08:00 (UTC 05:00)
export const MONDAY_8AM = new Date(Date.UTC(2026, 11, 7, 5, 0));
