import { site } from "../config.ts";
import { ROLES, type WaitlistEntry, type Role } from "../db.ts";
import { html, page } from "../html.ts";

export function adminPage(entries: WaitlistEntry[], counts: Record<Role, number>): string {
  const total = entries.length;
  return page({
    title: `Yönetim | ${site.name}`,
    path: "/yonetim",
    noindex: true,
    body: html`<div class="container admin">
  <h1>Erken erişim listesi</h1>
  <div class="stats">
    <div class="stat"><strong>${total}</strong>Toplam</div>
    ${(Object.keys(ROLES) as Role[]).map((r) => html`<div class="stat"><strong>${counts[r]}</strong>${ROLES[r]}</div>`)}
  </div>
  <p><a class="btn btn-dark btn-sm" href="/yonetim/liste.csv">CSV olarak indir</a></p>
  ${total === 0
    ? html`<p>Henüz kayıt yok.</p>`
    : html`<div class="table-wrap"><table>
    <thead><tr><th>#</th><th>Tarih</th><th>Rol</th><th>Ad Soyad</th><th>E-posta</th><th>Telefon</th><th>Sınıf</th></tr></thead>
    <tbody>${entries.map(
      (e) => html`<tr><td>${e.id}</td><td>${e.created_at}</td><td>${ROLES[e.role] ?? e.role}</td><td>${e.name}</td><td>${e.email}</td><td>${e.phone}</td><td>${e.grade}</td></tr>`,
    )}</tbody>
  </table></div>`}
</div>`,
  });
}

/** Excel'in formül olarak çalıştırmaması için =,+,-,@ ile başlayan hücreleri etkisizleştirir. */
function csvCell(v: string | number): string {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

export function waitlistCsv(entries: WaitlistEntry[]): string {
  const head = ["id", "tarih", "rol", "ad_soyad", "eposta", "telefon", "sinif", "onay_tarihi"];
  const rows = entries.map((e) =>
    [e.id, e.created_at, ROLES[e.role] ?? e.role, e.name, e.email, e.phone, e.grade, e.consent_at].map(csvCell).join(";"),
  );
  // BOM: Excel Türkçe karakterleri doğru göstersin.
  return "﻿" + [head.map(csvCell).join(";"), ...rows].join("\r\n") + "\r\n";
}
