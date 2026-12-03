import { Router } from "express";
import { clearSession, hashPassword, sessionUser, setSession, verifyPassword } from "../auth.ts";
import { config } from "../config.ts";
import { get, run, transaction } from "../db.ts";
import { html, page, publicHeader } from "./html.ts";

export const publicRouter = Router();

const SECTORS = ["Güzellik salonu", "Kuaför / Berber", "Diş kliniği", "Veteriner", "Diyetisyen", "Spa / Masaj", "Diğer"];

function landing(message?: string) {
  return page(
    "WhatsApp Randevu Asistanı",
    html`
<section class="hero">
  <h1>WhatsApp mesajlarınıza 7/24 cevap veren, randevuyu kendisi alan asistan</h1>
  <p>Müşterileriniz gece yarısı da yazsa cevapsız kalmaz. Fiyat sorularını yanıtlar, boş saatleri kontrol eder,
     randevuyu takviminize işler ve bir gün önceden hatırlatır.</p>
  <a class="btn" href="#on-kayit">1 ay ücretsiz deneyin</a>
</section>

<section id="ozellikler" class="grid">
  <div class="card"><h2>⏰ 7/24 cevap</h2><p class="muted">Siz müşteriyle ilgilenirken ya da uyurken asistan WhatsApp'ta cevap verir. Kaçan müşteri rakibe gitmez.</p></div>
  <div class="card"><h2>📅 Kendisi randevu alır</h2><p class="muted">Boş saatleri kontrol eder, çakışma olmadan randevuyu personele göre takviminize yazar.</p></div>
  <div class="card"><h2>🔔 Otomatik hatırlatma</h2><p class="muted">Randevudan bir gün önce müşteriye hatırlatma gider. Gelmeyen müşteri sayısı azalır.</p></div>
  <div class="card"><h2>🙋 Gerektiğinde size devreder</h2><p class="muted">Şikâyet, ödeme ya da özel bir soru geldiğinde konuşmayı size bırakır, panelden devam edersiniz.</p></div>
</section>

<section id="fiyat" class="card" style="text-align:center">
  <h2>Tek paket, sürpriz yok</h2>
  <div class="price">1.500 TL <span class="muted small">/ ay</span></div>
  <p class="muted">İlk ay ücretsiz · Kurulumu biz yapıyoruz · İstediğiniz zaman iptal</p>
</section>

<section id="on-kayit" class="card" style="max-width:560px;margin:2rem auto">
  <h2>Ön kayıt</h2>
  ${message ? html`<div class="alert ok">${message}</div>` : ""}
  <form method="post" action="/on-kayit">
    <label>Adınız soyadınız</label><input name="name" required maxlength="100">
    <label>İşletmenizin adı</label><input name="business_name" required maxlength="150">
    <label>Telefon (WhatsApp)</label><input name="phone" required maxlength="30" inputmode="tel">
    <label>Sektör</label><select name="sector">${SECTORS.map((s) => html`<option>${s}</option>`)}</select>
    <p><button>Beni arayın</button></p>
  </form>
</section>`,
    { header: publicHeader() },
  );
}

publicRouter.get("/", (_req, res) => {
  res.send(landing());
});

publicRouter.post("/on-kayit", (req, res) => {
  const name = String(req.body.name ?? "").trim().slice(0, 100);
  const businessName = String(req.body.business_name ?? "").trim().slice(0, 150);
  const phone = String(req.body.phone ?? "").trim().slice(0, 30);
  const sector = String(req.body.sector ?? "").trim().slice(0, 50);
  if (!name || !businessName || !phone) {
    res.status(400).send(landing("Lütfen tüm alanları doldurun."));
    return;
  }
  run("INSERT INTO leads (name, business_name, phone, sector) VALUES (?, ?, ?, ?)", name, businessName, phone, sector);
  res.send(landing("Teşekkürler! En kısa sürede sizi arayacağız."));
});

// ---- Giriş / kayıt ----

function loginPage(error?: string) {
  return page(
    "Giriş",
    html`<div class="card" style="max-width:420px;margin:3rem auto">
      <h1>İşletme girişi</h1>
      ${error ? html`<div class="alert">${error}</div>` : ""}
      <form method="post" action="/giris">
        <label>E-posta</label><input type="email" name="email" required autocomplete="username">
        <label>Şifre</label><input type="password" name="password" required autocomplete="current-password">
        <p><button>Giriş yap</button></p>
      </form>
      <p class="small muted">Hesabınız yok mu? <a href="/kayit">Kayıt olun</a></p>
    </div>`,
    { header: publicHeader() },
  );
}

publicRouter.get("/giris", (req, res) => {
  if (sessionUser(req)) {
    res.redirect("/panel");
    return;
  }
  res.send(loginPage());
});

publicRouter.post("/giris", (req, res) => {
  const email = String(req.body.email ?? "").trim().toLowerCase();
  const password = String(req.body.password ?? "");
  const user = get<{ id: number; password_hash: string }>("SELECT id, password_hash FROM users WHERE email = ?", email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    res.status(401).send(loginPage("E-posta veya şifre hatalı."));
    return;
  }
  setSession(res, user.id);
  res.redirect("/panel");
});

publicRouter.post("/cikis", (_req, res) => {
  clearSession(res);
  res.redirect("/giris");
});

function registerPage(error?: string) {
  return page(
    "Kayıt",
    html`<div class="card" style="max-width:480px;margin:3rem auto">
      <h1>İşletme kaydı</h1>
      ${error ? html`<div class="alert">${error}</div>` : ""}
      <form method="post" action="/kayit">
        <label>İşletme adı</label><input name="business_name" required maxlength="150">
        <label>Sektör</label><select name="sector">${SECTORS.map((s) => html`<option>${s}</option>`)}</select>
        <label>E-posta</label><input type="email" name="email" required autocomplete="username">
        <label>Şifre (en az 8 karakter)</label><input type="password" name="password" required minlength="8" autocomplete="new-password">
        ${config.registrationCode ? html`<label>Davet kodu</label><input name="code" required>` : ""}
        <p><button>Kayıt ol</button></p>
      </form>
    </div>`,
    { header: publicHeader() },
  );
}

publicRouter.get("/kayit", (_req, res) => {
  res.send(registerPage());
});

publicRouter.post("/kayit", (req, res) => {
  const businessName = String(req.body.business_name ?? "").trim().slice(0, 150);
  const sector = String(req.body.sector ?? "Güzellik salonu").trim().slice(0, 50);
  const email = String(req.body.email ?? "").trim().toLowerCase();
  const password = String(req.body.password ?? "");
  if (config.registrationCode && String(req.body.code ?? "") !== config.registrationCode) {
    res.status(403).send(registerPage("Davet kodu geçersiz."));
    return;
  }
  if (!businessName || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8) {
    res.status(400).send(registerPage("Lütfen bilgileri kontrol edin. Şifre en az 8 karakter olmalı."));
    return;
  }
  if (get("SELECT id FROM users WHERE email = ?", email)) {
    res.status(400).send(registerPage("Bu e-posta ile zaten bir hesap var."));
    return;
  }
  const userId = transaction(() => {
    const b = run("INSERT INTO businesses (name, sector) VALUES (?, ?)", businessName, sector);
    // Varsayılan çalışma saatleri: Pazartesi–Cumartesi 09:00–19:00
    for (let wd = 1; wd <= 6; wd++) {
      run("INSERT INTO working_hours (business_id, weekday, open_time, close_time) VALUES (?, ?, '09:00', '19:00')", b.lastInsertRowid, wd);
    }
    return run(
      "INSERT INTO users (business_id, email, password_hash) VALUES (?, ?, ?)",
      b.lastInsertRowid,
      email,
      hashPassword(password),
    ).lastInsertRowid;
  });
  setSession(res, userId);
  res.redirect("/panel");
});
