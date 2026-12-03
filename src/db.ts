import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

let instance: DatabaseSync | null = null;

export function initDb(dbPath: string): DatabaseSync {
  if (dbPath !== ":memory:") fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS waitlist (
      id INTEGER PRIMARY KEY,
      role TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      phone TEXT NOT NULL DEFAULT '',
      grade TEXT NOT NULL DEFAULT '',
      consent_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  instance = db;
  return db;
}

export function db(): DatabaseSync {
  if (!instance) throw new Error("Veritabanı başlatılmadı (initDb çağrılmalı).");
  return instance;
}

export const ROLES = { ogrenci: "Öğrenci", veli: "Veli", ogretmen: "Öğretmen" } as const;
export type Role = keyof typeof ROLES;

export const GRADES = ["5", "6", "7", "8", "9", "10", "11", "12", "Mezun"] as const;

export interface WaitlistEntry {
  id: number;
  role: Role;
  name: string;
  email: string;
  phone: string;
  grade: string;
  consent_at: string;
  created_at: string;
}

/** Kaydı ekler. E-posta zaten listedeyse false döner (bilgiler değişmez). */
export function addToWaitlist(e: Omit<WaitlistEntry, "id" | "created_at">): boolean {
  const r = db()
    .prepare(
      `INSERT INTO waitlist (role, name, email, phone, grade, consent_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(email) DO NOTHING`,
    )
    .run(e.role, e.name, e.email, e.phone, e.grade, e.consent_at);
  return Number(r.changes) > 0;
}

export function listWaitlist(): WaitlistEntry[] {
  return db().prepare("SELECT * FROM waitlist ORDER BY id DESC").all() as unknown as WaitlistEntry[];
}

export function waitlistCounts(): Record<Role, number> {
  const rows = db().prepare("SELECT role, COUNT(*) AS n FROM waitlist GROUP BY role").all() as unknown as { role: Role; n: number }[];
  const out: Record<Role, number> = { ogrenci: 0, veli: 0, ogretmen: 0 };
  for (const r of rows) if (r.role in out) out[r.role] = r.n;
  return out;
}
