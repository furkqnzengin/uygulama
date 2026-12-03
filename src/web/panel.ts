import { Router, type Request, type Response } from "express";
import { isAdmin, requireAuth } from "../auth.ts";
import { all, get, run, transaction, type Business, type Conversation, type Service, type Staff } from "../db.ts";
import { appendHistoryNote, handleCustomerMessage, logMessage, upsertCustomer } from "../conversation.ts";
import {
  activeServices,
  activeStaff,
  appointmentsBetween,
  bookAppointment,
  cancelAppointment,
  workingHours,
  type AppointmentView,
} from "../scheduling.ts";
import { addMinutes, formatDateTimeTr, formatDateTr, isValidDate, isValidTime, nowLocal, WEEKDAYS_TR } from "../time.ts";
import { sendText } from "../whatsapp.ts";
import { html, panelPage, type SafeHtml } from "./html.ts";

export const panelRouter = Router();
panelRouter.use(requireAuth);

const biz = (res: Response): Business => res.locals.business;
const flashOf = (req: Request) => (typeof req.query.ok === "string" ? req.query.ok : undefined);

function render(req: Request, res: Response, title: string, active: string, body: SafeHtml) {
  res.send(panelPage(title, biz(res), active, body, { admin: isAdmin(res.locals.user.email), flash: flashOf(req) }));
}

function demoPhone(businessId: number) {
  return `demo-${businessId}`;
}

function statusBadge(a: AppointmentView) {
  return a.status === "confirmed" ? html`<span class="badge ok">Onaylı</span>` : html`<span class="badge off">İptal</span>`;
}

// ---------------- Özet ----------------

panelRouter.get("/", (req, res) => {
  const b = biz(res);
  const now = nowLocal();
  const today = now.slice(0, 10);
  const todays = appointmentsBetween(b.id, `${today}T00:00`, `${today}T23:59`).filter((a) => a.status === "confirmed");
  const week = appointmentsBetween(b.id, now, addMinutes(now, 7 * 24 * 60)).filter((a) => a.status === "confirmed");
  const attention = all<{ id: number; phone: string; name: string | null; attention_reason: string | null }>(
    `SELECT cv.id, c.phone, c.name, cv.attention_reason FROM conversations cv JOIN customers c ON c.id = cv.customer_id
     WHERE cv.business_id = ? AND cv.needs_attention = 1 ORDER BY cv.last_activity_at DESC LIMIT 20`,
    b.id,
  );
  const monthStart = `${today.slice(0, 7)}-01T00:00`;
  const byAssistant = get<{ n: number }>(
    "SELECT COUNT(*) AS n FROM appointments WHERE business_id = ? AND source = 'assistant' AND created_at >= ? AND customer_id NOT IN (SELECT id FROM customers WHERE is_demo = 1)",
    b.id,
    monthStart,
  )!.n;

  const services = activeServices(b.id);
  const steps: [boolean, string, string][] = [
    [services.length > 0, "Hizmetlerinizi ve fiyatlarınızı ekleyin", "/panel/hizmetler"],
    [workingHours(b.id).length > 0, "Çalışma saatlerinizi kontrol edin", "/panel/ayarlar"],
    [b.about.trim().length > 0, "Sık sorulan soruları ve kurallarınızı yazın", "/panel/ayarlar"],
    [true, "Asistanı deneme ekranında test edin", "/panel/dene"],
    [!!b.wa_phone_number_id, "WhatsApp numaranızı bağlayın", "/panel/ayarlar"],
  ];

  render(
    req,
    res,
    "Özet",
    "/panel",
    html`
    <h1>Merhaba, ${b.name}</h1>
    ${!b.assistant_enabled ? html`<div class="alert">Asistan şu an kapalı. Gelen mesajlara cevap vermiyor. <a href="/panel/ayarlar">Ayarlardan açın</a>.</div>` : ""}
    <div class="grid">
      <div class="card"><div class="muted small">Bugünkü randevular</div><div class="stat">${todays.length}</div></div>
      <div class="card"><div class="muted small">Önümüzdeki 7 gün</div><div class="stat">${week.length}</div></div>
      <div class="card"><div class="muted small">Bu ay asistanın aldığı randevular</div><div class="stat">${byAssistant}</div></div>
      <div class="card"><div class="muted small">İlgilenmeniz gereken konuşmalar</div><div class="stat">${attention.length}</div></div>
    </div>

    ${steps.some(([done]) => !done)
      ? html`<div class="card"><h2>Kurulum adımları</h2><ol class="checklist">
          ${steps.map(([done, label, href]) => html`<li class="${done ? "done" : ""}"><a href="${href}">${label}</a></li>`)}
        </ol></div>`
      : ""}

    ${attention.length
      ? html`<div class="card"><h2>İlgilenmeniz gereken konuşmalar</h2><table>
          ${attention.map(
            (c) => html`<tr><td><a href="/panel/konusmalar/${c.id}">${c.name ?? c.phone}</a></td><td class="muted">${c.attention_reason ?? "Yeni mesaj"}</td></tr>`,
          )}
        </table></div>`
      : ""}

    <div class="card"><h2>Bugün</h2>
      ${todays.length
        ? html`<table><tr><th>Saat</th><th>Müşteri</th><th>Hizmet</th><th>Personel</th></tr>
          ${todays.map((a) => html`<tr><td>${a.start_at.slice(11)}</td><td>${a.customer_name ?? a.customer_phone}</td><td>${a.service_name}</td><td>${a.staff_name ?? "-"}</td></tr>`)}
        </table>`
        : html`<p class="muted">Bugün randevu yok.</p>`}
    </div>`,
  );
});

// ---------------- Randevular ----------------

panelRouter.get("/randevular", (req, res) => {
  const b = biz(res);
  const today = nowLocal().slice(0, 10);
  const from = typeof req.query.gun === "string" && isValidDate(req.query.gun) ? req.query.gun : today;
  const to = addMinutes(`${from}T00:00`, 7 * 24 * 60);
  const list = appointmentsBetween(b.id, `${from}T00:00`, to);
  const prev = addMinutes(`${from}T00:00`, -7 * 24 * 60).slice(0, 10);
  const next = to.slice(0, 10);
  const services = activeServices(b.id);
  const staff = activeStaff(b.id);
  const error = typeof req.query.hata === "string" ? req.query.hata : undefined;

  const byDay = new Map<string, AppointmentView[]>();
  for (const a of list) {
    const d = a.start_at.slice(0, 10);
    byDay.set(d, [...(byDay.get(d) ?? []), a]);
  }

  render(
    req,
    res,
    "Randevular",
    "/panel/randevular",
    html`
    <h1>Randevular</h1>
    <div class="row" style="margin-bottom:1rem">
      <div><a class="btn btn-light" href="?gun=${prev}">← Önceki hafta</a> <a class="btn btn-light" href="?gun=${today}">Bugün</a> <a class="btn btn-light" href="?gun=${next}">Sonraki hafta →</a></div>
    </div>
    ${byDay.size === 0 ? html`<div class="card muted">Bu aralıkta randevu yok.</div>` : ""}
    ${[...byDay.entries()].map(
      ([day, items]) => html`<div class="card"><h2>${formatDateTr(day)}</h2><table>
        <tr><th>Saat</th><th>Müşteri</th><th>Hizmet</th><th>Personel</th><th>Durum</th><th></th></tr>
        ${items.map(
          (a) => html`<tr>
            <td>${a.start_at.slice(11)}–${a.end_at.slice(11)}</td>
            <td>${a.customer_name ?? "-"}<div class="small muted">${a.customer_phone.startsWith("demo-") ? "Deneme" : a.customer_phone}</div></td>
            <td>${a.service_name}<div class="small muted">${a.source === "assistant" ? "Asistan aldı" : "Panelden"}</div></td>
            <td>${a.staff_name ?? "-"}</td>
            <td>${statusBadge(a)}</td>
            <td>${a.status === "confirmed"
              ? html`<form class="inline" method="post" action="/panel/randevular/${a.id}/iptal" onsubmit="return confirm('Randevu iptal edilsin mi?')"><button class="btn-danger btn-sm">İptal</button></form>`
              : ""}</td>
          </tr>`,
        )}
      </table></div>`,
    )}

    <div class="card"><h2>Elle randevu ekle</h2>
      ${error ? html`<div class="alert">${error}</div>` : ""}
      ${services.length === 0
        ? html`<p class="muted">Önce <a href="/panel/hizmetler">hizmet ekleyin</a>.</p>`
        : html`<form method="post" action="/panel/randevular">
        <div class="row">
          <div><label>Müşteri adı</label><input name="name" required maxlength="100"></div>
          <div><label>Telefon</label><input name="phone" required placeholder="905xxxxxxxxx" maxlength="20"></div>
        </div>
        <div class="row">
          <div><label>Hizmet</label><select name="service_id">${services.map((s) => html`<option value="${s.id}">${s.name} (${s.duration_min} dk)</option>`)}</select></div>
          <div><label>Personel</label><select name="staff_id"><option value="">Farketmez</option>${staff.map((s) => html`<option value="${s.id}">${s.name}</option>`)}</select></div>
          <div><label>Tarih</label><input type="date" name="date" required value="${from}"></div>
          <div><label>Saat</label><input type="time" name="time" required step="300"></div>
        </div>
        <p><button>Randevu ekle</button></p>
      </form>`}
    </div>`,
  );
});

/** Telefonu WhatsApp biçimine (yalnızca rakam, 90 ile başlayan) çevirir. */
export function normalizePhone(input: string): string {
  let digits = input.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `90${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith("5")) digits = `90${digits}`;
  return digits;
}

panelRouter.post("/randevular", (req, res) => {
  const b = biz(res);
  const name = String(req.body.name ?? "").trim().slice(0, 100);
  const phone = normalizePhone(String(req.body.phone ?? ""));
  const date = String(req.body.date ?? "");
  const time = String(req.body.time ?? "").slice(0, 5);
  const fail = (msg: string) => res.redirect(`/panel/randevular?gun=${isValidDate(date) ? date : ""}&hata=${encodeURIComponent(msg)}`);
  if (!name || phone.length < 10) return fail("Ad ve geçerli bir telefon girin.");
  if (!isValidDate(date) || !isValidTime(time)) return fail("Tarih ve saati kontrol edin.");
  const customer = upsertCustomer(b.id, phone);
  if (!customer.name) run("UPDATE customers SET name = ? WHERE id = ?", name, customer.id);
  const staffId = req.body.staff_id ? Number(req.body.staff_id) : undefined;
  const r = bookAppointment({
    businessId: b.id,
    customerId: customer.id,
    serviceId: Number(req.body.service_id),
    date,
    time,
    staffId,
    source: "panel",
  });
  if (!r.ok) return fail(r.error);
  res.redirect(`/panel/randevular?gun=${date}&ok=${encodeURIComponent("Randevu eklendi.")}`);
});

panelRouter.post("/randevular/:id/iptal", (req, res) => {
  const b = biz(res);
  const r = cancelAppointment(b.id, Number(req.params.id));
  const day = r.ok ? r.value.start_at.slice(0, 10) : "";
  res.redirect(`/panel/randevular?gun=${day}&ok=${encodeURIComponent(r.ok ? "Randevu iptal edildi." : r.error)}`);
});

// ---------------- Konuşmalar ----------------

interface ConversationRow extends Conversation {
  phone: string;
  name: string | null;
  last_text: string | null;
}

panelRouter.get("/konusmalar", (req, res) => {
  const b = biz(res);
  const rows = all<ConversationRow>(
    `SELECT cv.*, c.phone, c.name,
       (SELECT text FROM messages m WHERE m.conversation_id = cv.id ORDER BY m.id DESC LIMIT 1) AS last_text
     FROM conversations cv JOIN customers c ON c.id = cv.customer_id
     WHERE cv.business_id = ? AND c.is_demo = 0
     ORDER BY cv.needs_attention DESC, cv.last_activity_at DESC LIMIT 200`,
    b.id,
  );
  render(
    req,
    res,
    "Konuşmalar",
    "/panel/konusmalar",
    html`<h1>Konuşmalar</h1>
    <div class="card">${rows.length === 0
      ? html`<p class="muted">Henüz konuşma yok. WhatsApp bağlandığında müşteri mesajları burada görünür.</p>`
      : html`<table><tr><th>Müşteri</th><th>Son mesaj</th><th>Durum</th><th>Son hareket</th></tr>
        ${rows.map(
          (c) => html`<tr>
            <td><a href="/panel/konusmalar/${c.id}">${c.name ?? c.phone}</a><div class="small muted">${c.phone}</div></td>
            <td class="small">${(c.last_text ?? "").slice(0, 90)}</td>
            <td>${c.needs_attention ? html`<span class="badge warn">İlgilenin</span> ` : ""}${c.human_takeover ? html`<span class="badge">Sizde</span>` : html`<span class="badge ok">Asistanda</span>`}</td>
            <td class="small muted">${formatDateTimeTr(c.last_activity_at)}</td>
          </tr>`,
        )}</table>`}
    </div>`,
  );
});

function loadConversation(res: Response, id: number): ConversationRow | undefined {
  return get<ConversationRow>(
    `SELECT cv.*, c.phone, c.name, NULL AS last_text FROM conversations cv JOIN customers c ON c.id = cv.customer_id
     WHERE cv.id = ? AND cv.business_id = ?`,
    id,
    biz(res).id,
  );
}

function chatBubbles(conversationId: number): SafeHtml {
  const msgs = all<{ role: string; text: string; created_at: string }>(
    "SELECT role, text, created_at FROM messages WHERE conversation_id = ? ORDER BY id",
    conversationId,
  );
  const who: Record<string, string> = { customer: "Müşteri", assistant: "Asistan", owner: "Siz" };
  return html`${msgs.map(
    (m) => html`<div class="bubble ${m.role}">${m.text}<span class="meta">${who[m.role] ?? m.role} · ${m.created_at.slice(11)}</span></div>`,
  )}`;
}

panelRouter.get("/konusmalar/:id", (req, res) => {
  const c = loadConversation(res, Number(req.params.id));
  if (!c) {
    res.status(404).send("Konuşma bulunamadı");
    return;
  }
  const error = typeof req.query.hata === "string" ? req.query.hata : undefined;
  render(
    req,
    res,
    "Konuşma",
    "/panel/konusmalar",
    html`<p><a href="/panel/konusmalar">← Konuşmalar</a></p>
    <h1>${c.name ?? c.phone}</h1>
    <p class="muted">${c.phone} · Başlangıç: ${formatDateTimeTr(c.started_at)}</p>
    ${c.needs_attention ? html`<div class="alert">${c.attention_reason ?? "Bu konuşma ilginizi bekliyor."}</div>` : ""}
    ${error ? html`<div class="alert">${error}</div>` : ""}
    <div class="card">
      <div class="row" style="margin-bottom:1rem">
        <div>${c.human_takeover
          ? html`<span class="badge">Konuşma sizde, asistan cevap vermiyor</span>`
          : html`<span class="badge ok">Asistan cevaplıyor</span>`}</div>
        <div style="text-align:right">
          ${c.human_takeover
            ? html`<form class="inline" method="post" action="/panel/konusmalar/${c.id}/birak"><button class="btn-light btn-sm">Asistana geri ver</button></form>`
            : html`<form class="inline" method="post" action="/panel/konusmalar/${c.id}/devral"><button class="btn-light btn-sm">Konuşmayı devral</button></form>`}
          ${c.needs_attention ? html`<form class="inline" method="post" action="/panel/konusmalar/${c.id}/okundu"><button class="btn-light btn-sm">İlgilenildi</button></form>` : ""}
        </div>
      </div>
      <div class="chat">${chatBubbles(c.id)}</div>
      <form method="post" action="/panel/konusmalar/${c.id}/yanit" style="margin-top:1rem">
        <label>Müşteriye siz yazın</label>
        <textarea name="text" required maxlength="4000" style="min-height:80px"></textarea>
        <p class="small muted">Siz yazdığınızda konuşma size geçer ve asistan susar. İşiniz bitince "Asistana geri ver"e basın.
        WhatsApp kuralı gereği müşterinin son mesajından 24 saat sonra serbest mesaj gönderilemez.</p>
        <button>Gönder</button>
      </form>
    </div>`,
  );
});

panelRouter.post("/konusmalar/:id/yanit", async (req, res) => {
  const b = biz(res);
  const c = loadConversation(res, Number(req.params.id));
  const text = String(req.body.text ?? "").trim().slice(0, 4000);
  if (!c || !text) {
    res.redirect("/panel/konusmalar");
    return;
  }
  const isDemo = c.phone.startsWith("demo-");
  if (!isDemo) {
    if (!b.wa_phone_number_id) {
      res.redirect(`/panel/konusmalar/${c.id}?hata=${encodeURIComponent("WhatsApp numarası bağlı değil.")}`);
      return;
    }
    try {
      await sendText(b.wa_phone_number_id, c.phone, text);
    } catch (err) {
      console.error("[panel] mesaj gönderilemedi:", err);
      res.redirect(`/panel/konusmalar/${c.id}?hata=${encodeURIComponent("Mesaj gönderilemedi. 24 saatlik pencere dolmuş olabilir.")}`);
      return;
    }
  }
  logMessage(c.id, "owner", text, new Date());
  appendHistoryNote(c.id, `[İşletme yetkilisi müşteriye şunu yazdı:] ${text}`);
  run("UPDATE conversations SET human_takeover = 1, needs_attention = 0 WHERE id = ?", c.id);
  res.redirect(`/panel/konusmalar/${c.id}`);
});

for (const [action, sql, note] of [
  ["devral", "UPDATE conversations SET human_takeover = 1 WHERE id = ?", null],
  [
    "birak",
    "UPDATE conversations SET human_takeover = 0, needs_attention = 0, attention_reason = NULL WHERE id = ?",
    "[İşletme konuşmayı yeniden asistana bıraktı. Müşterinin bundan sonraki mesajlarını sen cevapla.]",
  ],
  ["okundu", "UPDATE conversations SET needs_attention = 0, attention_reason = NULL WHERE id = ?", null],
] as const) {
  panelRouter.post(`/konusmalar/:id/${action}`, (req, res) => {
    const c = loadConversation(res, Number(req.params.id));
    if (c) {
      run(sql, c.id);
      if (note) appendHistoryNote(c.id, note);
    }
    res.redirect(c ? `/panel/konusmalar/${c.id}` : "/panel/konusmalar");
  });
}

// ---------------- Hizmetler & Personel ----------------

panelRouter.get("/hizmetler", (req, res) => {
  const b = biz(res);
  const services = activeServices(b.id);
  const staff = activeStaff(b.id);
  render(
    req,
    res,
    "Hizmetler & Personel",
    "/panel/hizmetler",
    html`<h1>Hizmetler & Personel</h1>
    <div class="card"><h2>Hizmetler</h2>
      ${services.length
        ? html`<table><tr><th>Hizmet</th><th>Süre</th><th>Fiyat</th><th></th></tr>
          ${services.map(
            (s: Service) => html`<tr><td>${s.name}</td><td>${s.duration_min} dk</td><td>${s.price != null ? `${s.price} TL` : "-"}</td>
              <td><form class="inline" method="post" action="/panel/hizmetler/${s.id}/sil"><button class="btn-danger btn-sm">Kaldır</button></form></td></tr>`,
          )}</table>`
        : html`<p class="muted">Henüz hizmet yok.</p>`}
      <form method="post" action="/panel/hizmetler">
        <div class="row">
          <div><label>Hizmet adı</label><input name="name" required maxlength="100" placeholder="Saç kesimi"></div>
          <div><label>Süre (dk)</label><input type="number" name="duration_min" required min="5" max="600" step="5" value="30"></div>
          <div><label>Fiyat (TL, boş bırakılabilir)</label><input type="number" name="price" min="0" max="1000000"></div>
          <div><button>Ekle</button></div>
        </div>
      </form>
    </div>
    <div class="card"><h2>Personel</h2>
      <p class="small muted">Personel eklerseniz asistan her personelin takvimini ayrı tutar ve aynı saatte birden fazla randevu verebilir. Hiç personel yoksa işletme tek takvimle çalışır.</p>
      ${staff.length
        ? html`<table>${staff.map(
            (s: Staff) => html`<tr><td>${s.name}</td><td style="text-align:right"><form class="inline" method="post" action="/panel/personel/${s.id}/sil"><button class="btn-danger btn-sm">Kaldır</button></form></td></tr>`,
          )}</table>`
        : ""}
      <form method="post" action="/panel/personel"><div class="row">
        <div><label>Personel adı</label><input name="name" required maxlength="100"></div>
        <div><button>Ekle</button></div>
      </div></form>
    </div>`,
  );
});

panelRouter.post("/hizmetler", (req, res) => {
  const name = String(req.body.name ?? "").trim().slice(0, 100);
  const duration = Math.round(Number(req.body.duration_min));
  const priceRaw = String(req.body.price ?? "").trim();
  const price = priceRaw === "" ? null : Math.round(Number(priceRaw));
  if (name && duration >= 5 && duration <= 600 && (price === null || (price >= 0 && Number.isFinite(price)))) {
    run("INSERT INTO services (business_id, name, duration_min, price) VALUES (?, ?, ?, ?)", biz(res).id, name, duration, price);
  }
  res.redirect("/panel/hizmetler?ok=" + encodeURIComponent("Kaydedildi."));
});

panelRouter.post("/hizmetler/:id/sil", (req, res) => {
  run("UPDATE services SET active = 0 WHERE id = ? AND business_id = ?", Number(req.params.id), biz(res).id);
  res.redirect("/panel/hizmetler");
});

panelRouter.post("/personel", (req, res) => {
  const name = String(req.body.name ?? "").trim().slice(0, 100);
  if (name) run("INSERT INTO staff (business_id, name) VALUES (?, ?)", biz(res).id, name);
  res.redirect("/panel/hizmetler?ok=" + encodeURIComponent("Kaydedildi."));
});

panelRouter.post("/personel/:id/sil", (req, res) => {
  run("UPDATE staff SET active = 0 WHERE id = ? AND business_id = ?", Number(req.params.id), biz(res).id);
  res.redirect("/panel/hizmetler");
});

// ---------------- Ayarlar ----------------

panelRouter.get("/ayarlar", (req, res) => {
  const b = biz(res);
  const hours = workingHours(b.id);
  const error = typeof req.query.hata === "string" ? req.query.hata : undefined;
  render(
    req,
    res,
    "Ayarlar",
    "/panel/ayarlar",
    html`<h1>Ayarlar</h1>
    ${error ? html`<div class="alert">${error}</div>` : ""}
    <form method="post" action="/panel/ayarlar">
      <div class="card"><h2>İşletme bilgileri</h2>
        <div class="row">
          <div><label>İşletme adı</label><input name="name" required maxlength="150" value="${b.name}"></div>
          <div><label>Sektör</label><input name="sector" maxlength="50" value="${b.sector}"></div>
        </div>
        <div class="row">
          <div><label>Adres</label><input name="address" maxlength="300" value="${b.address}"></div>
          <div><label>Telefon</label><input name="phone" maxlength="30" value="${b.phone}"></div>
        </div>
        <label>Asistanın bilmesi gerekenler</label>
        <textarea name="about" maxlength="8000" placeholder="Örn: Otopark var. Kredi kartı geçerli. Randevuya 10 dakikadan fazla geç kalınırsa randevu iptal olabilir. Kalıcı oje için önceki ojenin çıkarılması 100 TL ek ücrettir.">${b.about}</textarea>
        <p class="small muted">Sık sorulan sorular, kurallar, kampanyalar, ödeme yöntemleri... Asistan yalnızca burada ve hizmet listesinde yazanları bilir.</p>
      </div>

      <div class="card"><h2>Çalışma saatleri</h2>
        <p class="small muted">Kapalı olduğunuz günlerin saatlerini boş bırakın.</p>
        ${[1, 2, 3, 4, 5, 6, 0].map((wd) => {
          const h = hours.find((x) => x.weekday === wd);
          return html`<div class="row">
            <div style="max-width:160px"><label>${WEEKDAYS_TR[wd]}</label></div>
            <div><input type="time" name="open_${wd}" value="${h?.open_time ?? ""}"></div>
            <div><input type="time" name="close_${wd}" value="${h?.close_time ?? ""}"></div>
          </div>`;
        })}
        <label>Randevu aralığı (dakika)</label>
        <select name="slot_step_min">${[10, 15, 20, 30, 60].map((n) => html`<option value="${n}" ${n === b.slot_step_min ? "selected" : ""}>${n} dakikada bir</option>`)}</select>
      </div>

      <div class="card"><h2>Asistan ve WhatsApp</h2>
        <label><input type="checkbox" name="assistant_enabled" value="1" style="width:auto" ${b.assistant_enabled ? "checked" : ""}> Asistan açık (gelen mesajlara otomatik cevap verir)</label>
        <label>WhatsApp Phone Number ID</label>
        <input name="wa_phone_number_id" maxlength="40" value="${b.wa_phone_number_id ?? ""}" placeholder="Meta Business panelindeki Phone Number ID">
        <p class="small muted">Bu alanı genellikle kurulum ekibi doldurur.</p>
      </div>
      <button>Kaydet</button>
    </form>`,
  );
});

panelRouter.post("/ayarlar", (req, res) => {
  const b = biz(res);
  const s = (k: string, max: number) => String(req.body[k] ?? "").trim().slice(0, max);
  const name = s("name", 150);
  if (!name) {
    res.redirect("/panel/ayarlar?hata=" + encodeURIComponent("İşletme adı boş olamaz."));
    return;
  }
  const hours: [number, string, string][] = [];
  for (let wd = 0; wd <= 6; wd++) {
    const open = s(`open_${wd}`, 5);
    const close = s(`close_${wd}`, 5);
    if (!open && !close) continue;
    if (!isValidTime(open) || !isValidTime(close) || open >= close) {
      res.redirect("/panel/ayarlar?hata=" + encodeURIComponent(`${WEEKDAYS_TR[wd]} için saatler hatalı.`));
      return;
    }
    hours.push([wd, open, close]);
  }
  const waId = s("wa_phone_number_id", 40) || null;
  if (waId && get("SELECT id FROM businesses WHERE wa_phone_number_id = ? AND id != ?", waId, b.id)) {
    res.redirect("/panel/ayarlar?hata=" + encodeURIComponent("Bu WhatsApp numarası başka bir işletmeye bağlı."));
    return;
  }
  const step = [10, 15, 20, 30, 60].includes(Number(req.body.slot_step_min)) ? Number(req.body.slot_step_min) : 30;
  transaction(() => {
    run(
      `UPDATE businesses SET name = ?, sector = ?, address = ?, phone = ?, about = ?, wa_phone_number_id = ?,
        assistant_enabled = ?, slot_step_min = ? WHERE id = ?`,
      name,
      s("sector", 50),
      s("address", 300),
      s("phone", 30),
      s("about", 8000),
      waId,
      req.body.assistant_enabled ? 1 : 0,
      step,
      b.id,
    );
    run("DELETE FROM working_hours WHERE business_id = ?", b.id);
    for (const [wd, open, close] of hours) {
      run("INSERT INTO working_hours (business_id, weekday, open_time, close_time) VALUES (?, ?, ?, ?)", b.id, wd, open, close);
    }
  });
  res.redirect("/panel/ayarlar?ok=" + encodeURIComponent("Ayarlar kaydedildi."));
});

// ---------------- Asistanı dene ----------------

panelRouter.get("/dene", (req, res) => {
  const b = biz(res);
  const customer = get<{ id: number }>("SELECT id FROM customers WHERE business_id = ? AND phone = ?", b.id, demoPhone(b.id));
  const conv = customer && get<{ id: number }>("SELECT id FROM conversations WHERE customer_id = ? ORDER BY id DESC LIMIT 1", customer.id);
  render(
    req,
    res,
    "Asistanı Dene",
    "/panel/dene",
    html`<h1>Asistanı deneyin</h1>
    ${!process.env.ANTHROPIC_API_KEY ? html`<div class="alert">ANTHROPIC_API_KEY ayarlı değil. Asistanın cevap verebilmesi için sunucuya Claude API anahtarı eklenmeli (bkz. README).</div>` : ""}
    <p class="muted">Bir müşteri gibi yazın. Asistan gerçek takviminizi kullanır; burada alınan deneme randevuları "Deneme" olarak işaretlenir ve sıfırladığınızda silinir.</p>
    <div class="card">
      <div class="chat" id="chat">${conv ? chatBubbles(conv.id) : ""}</div>
      <form id="f" class="row" style="margin-top:1rem">
        <div style="flex:5"><input id="t" autocomplete="off" placeholder="Örn: Merhaba, yarın öğleden sonra saç kesimi için yer var mı?" maxlength="2000"></div>
        <div style="flex:1"><button id="send">Gönder</button></div>
      </form>
      <form method="post" action="/panel/dene/sifirla" style="margin-top:.75rem"><button class="btn-light btn-sm">Denemeyi sıfırla</button></form>
    </div>
    <script>
      const chat = document.getElementById("chat"), f = document.getElementById("f"), t = document.getElementById("t"), btn = document.getElementById("send");
      const add = (cls, text, meta) => { const d = document.createElement("div"); d.className = "bubble " + cls; d.textContent = text;
        const m = document.createElement("span"); m.className = "meta"; m.textContent = meta; d.appendChild(m); chat.appendChild(d); chat.scrollTop = chat.scrollHeight; return d; };
      chat.scrollTop = chat.scrollHeight;
      f.addEventListener("submit", async (e) => {
        e.preventDefault(); const text = t.value.trim(); if (!text) return;
        add("customer", text, "Siz (müşteri)"); t.value = ""; btn.disabled = true;
        const wait = add("assistant", "yazıyor…", "Asistan");
        try {
          const r = await fetch("/panel/dene/mesaj", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
          const data = await r.json(); wait.remove();
          add("assistant", data.reply ?? "(Asistan cevap vermedi: konuşma işletmeye devredildi.)", "Asistan");
        } catch { wait.remove(); add("assistant", "Bağlantı hatası, tekrar deneyin.", "Sistem"); }
        btn.disabled = false; t.focus();
      });
    </script>`,
  );
});

panelRouter.post("/dene/mesaj", async (req, res) => {
  const b = biz(res);
  const text = String(req.body?.text ?? "").trim().slice(0, 2000);
  if (!text) {
    res.status(400).json({ error: "Mesaj boş" });
    return;
  }
  // Deneme ekranında asistan, işletme ayarlarında kapalı olsa bile çalışır.
  const result = await handleCustomerMessage({
    business: { ...b, assistant_enabled: 1 },
    phone: demoPhone(b.id),
    text,
    isDemo: true,
    send: async () => {},
  });
  res.json({ reply: result.reply, handedOff: result.handedOff });
});

panelRouter.post("/dene/sifirla", (_req, res) => {
  const b = biz(res);
  run("DELETE FROM customers WHERE business_id = ? AND phone = ?", b.id, demoPhone(b.id));
  res.redirect("/panel/dene");
});

// ---------------- Ön kayıtlar (yönetici) ----------------

panelRouter.get("/on-kayitlar", (req, res) => {
  if (!isAdmin(res.locals.user.email)) {
    res.status(403).send("Yetkiniz yok");
    return;
  }
  const leads = all<{ name: string; business_name: string; phone: string; sector: string; created_at: string }>(
    "SELECT * FROM leads ORDER BY id DESC LIMIT 500",
  );
  render(
    req,
    res,
    "Ön kayıtlar",
    "/panel/on-kayitlar",
    html`<h1>Ön kayıtlar (${leads.length})</h1><div class="card"><table>
      <tr><th>Ad</th><th>İşletme</th><th>Telefon</th><th>Sektör</th><th>Tarih (UTC)</th></tr>
      ${leads.map((l) => html`<tr><td>${l.name}</td><td>${l.business_name}</td><td>${l.phone}</td><td>${l.sector}</td><td class="small muted">${l.created_at}</td></tr>`)}
    </table></div>`,
  );
});
