import { site } from "../config.ts";
import { GRADES, ROLES } from "../db.ts";
import { html, page, raw, type SafeHtml } from "../html.ts";

export interface FormState {
  values: { role?: string; name?: string; email?: string; phone?: string; grade?: string; consent?: boolean };
  errors: Partial<Record<"role" | "name" | "email" | "phone" | "grade" | "consent" | "form", string>>;
}

const icon = (paths: string, size = 24, width = 2) =>
  raw(
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`,
  );
const I = {
  camera: icon('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  bulb: icon('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>'),
  check: icon('<path d="M5 12l5 5 9-10"/>', 24, 2.5),
  checkSm: icon('<path d="M5 12l5 5 9-10"/>', 18, 2.5),
  arrow: icon('<path d="M5 12h14M13 6l6 6-6 6"/>', 20),
  flame: icon('<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5 1 1.5 2 2 2 2 0-3-.5-5 1-7z"/>', 20),
  trophy: icon('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"/>', 20),
  chart: icon('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', 20),
  book: icon('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5M9 7h6"/>', 20),
  shield: icon('<path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>', 20),
  student: icon('<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>'),
  parent: icon('<circle cx="9" cy="7" r="3.5"/><circle cx="17" cy="10" r="2.5"/><path d="M2 21a7 7 0 0 1 14 0M15 21a5 5 0 0 1 7-4.5"/>'),
  teacher: icon('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M7 9h6M7 12h4"/>'),
};

const LEVELS = ["Ortaokul 5–8", "Lise 9–12", "LGS", "YKS · TYT – AYT"];
const SUBJECTS = [
  "Matematik", "Fen Bilimleri", "Türkçe", "Sosyal Bilgiler", "İngilizce",
  "Fizik", "Kimya", "Biyoloji", "Tarih", "Coğrafya", "Türk Dili ve Edebiyatı", "Geometri",
];

function price(value: string): SafeHtml {
  if (!value) return html`<div class="price-soon">Lansmanda açıklanacak</div>`;
  const shown = /^\d+([.,]\d+)?$/.test(value) ? `${value} TL` : value;
  return html`<div class="price">${shown}<small> / ay</small></div>`;
}

function hero(): SafeHtml {
  return html`<section class="hero" aria-labelledby="hero-baslik">
  <div class="hero-grid" aria-hidden="true"></div>
  <div class="container hero-row">
    <div class="hero-text">
      <span class="pill"><span class="pill-dot"></span>5. sınıftan YKS'ye kadar tüm dersler</span>
      <h1 id="hero-baslik">Anlamadığın her soruda yanında olan <span class="hl">ders arkadaşı</span></h1>
      <p class="lead">Sorunun fotoğrafını çek. Cevabı hemen söylemez; ipuçlarıyla düşündürür, sonra adım adım anlatır. Yazılıya hazırlar, hatalarını unutmaz, veliye her hafta rapor gönderir.</p>
      <div class="cta-row">
        <a class="btn btn-primary btn-lg" href="#erken-erisim">Erken erişime katıl ${I.arrow}</a>
        <a class="btn btn-ghost btn-lg" href="#nasil">Nasıl çalışır?</a>
      </div>
      <ul class="trust">
        <li>${I.checkSm}Günde 3 soru ücretsiz</li>
        <li>${I.checkSm}Kredi kartı gerekmez</li>
        <li>${I.checkSm}Reklam yok</li>
      </ul>
    </div>
    <div class="hero-visual">
      <div class="glow" aria-hidden="true"></div>
      <div class="phone" role="img" aria-label="Uygulamada örnek soru çözümü: cevabı vermeden ipucuyla düşündürüyor">
        <div class="phone-screen" aria-hidden="true">
          <div class="phone-top"><span class="phone-title">Soru çözümü</span><span class="tag">8. sınıf · Matematik</span></div>
          <div class="q-card">2<sup>5</sup> · 2<sup>3</sup> ÷ 2<sup>4</sup> işleminin sonucu kaçtır?</div>
          <div class="bubble bubble-bot">Hemen cevabı söylemeyeceğim. Birlikte düşünelim!</div>
          <div class="bubble bubble-hint"><strong>İpucu 1:</strong> Tabanlar aynı. Çarparken üslere ne olur?</div>
          <div class="bubble bubble-me">Toplanıyor! O zaman 2<sup>8</sup>?</div>
          <div class="bubble bubble-bot"><strong>Aferin!</strong> Şimdi 2<sup>4</sup>'e bölünce üsse ne olur?</div>
          <div class="phone-btn">Bir ipucu daha</div>
        </div>
      </div>
      <div class="float float-a" aria-hidden="true"><span class="float-icon fi-pencil">${I.flame}</span><span><strong>12 gün</strong><small>kesintisiz seri</small></span></div>
      <div class="float float-b" aria-hidden="true"><span class="float-icon fi-good">${I.chart}</span><span><strong>Veli raporu hazır</strong><small>Bu hafta 42 soru çözüldü</small></span></div>
      <div class="float float-c" aria-hidden="true"><span class="float-icon fi-primary">${I.trophy}</span><span><strong>Sınıf ligi</strong><small>3. sıradasın</small></span></div>
    </div>
  </div>
</section>`;
}

function stats(): SafeHtml {
  const items: [string, string][] = [
    ["5–12", "sınıf seviyesi"],
    ["12+", "ders"],
    ["LGS · YKS", "sınav hazırlığı"],
    ["7/24", "gece 11'de bile yanında"],
  ];
  return html`<section class="stats-strip" aria-label="Kısaca">
  <div class="container stats-row">${items.map(([a, b]) => html`<div><strong>${a}</strong><span>${b}</span></div>`)}</div>
</section>`;
}

function steps(): SafeHtml {
  return html`<section id="nasil" class="section" aria-labelledby="nasil-baslik">
  <div class="container">
    <div class="section-head">
      <span class="kicker">Nasıl çalışır?</span>
      <h2 id="nasil-baslik">Cevabı vermez, öğretir</h2>
      <p class="lead">Kopya makinesi değil. İyi bir öğretmen gibi önce düşündürür; öğrenci soruyu gerçekten anlar, benzerini kendi çözer.</p>
    </div>
    <ol class="steps">
      <li class="step"><span class="step-no">01</span><span class="icon-tile tile-primary">${I.camera}</span><h3>Fotoğrafını çek</h3><p>Kitaptaki, testteki ya da ödevdeki soruyu çek. El yazısını da okur.</p></li>
      <li class="step"><span class="step-no">02</span><span class="icon-tile tile-pencil">${I.bulb}</span><h3>İpucuyla düşün</h3><p>Cevabı hemen vermez; seviyene uygun ipuçlarıyla seni çözüme yaklaştırır.</p></li>
      <li class="step"><span class="step-no">03</span><span class="icon-tile tile-good">${I.check}</span><h3>Adım adım öğren</h3><p>Çözümü adım adım anlatır, sonra benzer bir soruyla anladığını pekiştirir.</p></li>
    </ol>
  </div>
</section>`;
}

function features(): SafeHtml {
  const bars = [6, 8, 5, 9, 4, 7, 3];
  const days = ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"];
  const league: [string, string, number, boolean][] = [
    ["MK", "Mert", 520, false],
    ["ZA", "Zeynep", 470, false],
    ["ED", "Elif (sen)", 430, true],
  ];
  return html`<section class="section section-soft" aria-labelledby="ozellik-baslik">
  <div class="container">
    <div class="section-head">
      <span class="kicker">Özellikler</span>
      <h2 id="ozellik-baslik">Ders çalışmayı alışkanlığa çeviren her şey</h2>
    </div>
    <div class="bento">
      <article class="tile tile-wide">
        <div class="tile-text">
          <h3>Yazılıya hazırlık</h3>
          <p>Yazılı tarihini gir; konu konu mini sınavlarla son haftayı planlasın.</p>
        </div>
        <div class="mock quiz" aria-hidden="true">
          <div class="quiz-head"><span>Mini sınav</span><span>3 / 10</span></div>
          <div class="progress"><span class="p30"></span></div>
          <p class="quiz-q">√50 hangi iki ardışık doğal sayı arasındadır?</p>
          <div class="opts"><span>6 ile 7</span><span class="opt-ok">7 ile 8 ${I.checkSm}</span><span>8 ile 9</span></div>
        </div>
      </article>
      <article class="tile tile-dark">
        <div class="tile-text">
          <h3>Sınıf ligi</h3>
          <p>Her soru puan. Arkadaşlarınla haftalık yarış.</p>
        </div>
        <ol class="mock league" aria-hidden="true">
          ${league.map(
            ([ini, name, pts, me], i) =>
              html`<li class="${me ? "me" : ""}"><span class="rank">${i + 1}</span><span class="av av${i}">${ini}</span><span class="nm">${name}</span><span class="pts">${pts}</span></li>`,
          )}
        </ol>
      </article>
      <article class="tile">
        <div class="tile-text">
          <h3>Haftalık veli raporu</h3>
          <p>Ne kadar çalıştı, nerede zorlanıyor; her hafta WhatsApp'tan ya da e-postayla.</p>
        </div>
        <div class="mock report" aria-hidden="true">
          <div class="report-bars">${bars.map((v, i) => html`<span class="bar"><i class="h${v}"></i><em>${days[i]}</em></span>`)}</div>
        </div>
      </article>
      <article class="tile">
        <div class="tile-text">
          <h3>Hata defteri</h3>
          <p>Yanlış yaptığın her soru deftere düşer, unutmadan önce tekrar sorulur.</p>
        </div>
        <div class="mock notebook" aria-hidden="true">
          <span>${I.book} Kareköklü ifadeler <b>4 soru</b></span>
          <span>${I.book} Üslü ifadeler <b>2 soru</b></span>
        </div>
      </article>
      <article class="tile">
        <div class="tile-text">
          <h3>Güvenli ve reklamsız</h3>
          <p>18 yaş altı hesaplar veli onayıyla açılır. Veriler reklam için kullanılmaz.</p>
        </div>
        <div class="mock safe" aria-hidden="true">${I.shield}<span>Veli onaylı hesap</span></div>
      </article>
    </div>
  </div>
</section>`;
}

function subjects(): SafeHtml {
  const row = SUBJECTS.map((s) => html`<li>${s}</li>`);
  return html`<section class="band" aria-labelledby="dersler-baslik">
  <div class="container band-head">
    <h2 id="dersler-baslik">Tüm dersler, tüm seviyeler</h2>
    <ul class="levels" aria-label="Seviyeler">${LEVELS.map((l) => html`<li>${l}</li>`)}</ul>
  </div>
  <div class="marquee">
    <ul class="marquee-track" aria-label="Dersler">${row}</ul>
    <ul class="marquee-track" aria-hidden="true">${row}</ul>
  </div>
</section>`;
}

function audiences(): SafeHtml {
  return html`<section class="section" aria-labelledby="kitle-baslik">
  <div class="container">
    <div class="section-head">
      <span class="kicker">Kimler için?</span>
      <h2 id="kitle-baslik">Öğrenci öğrenir, veli rahat eder, öğretmen görür</h2>
    </div>
    <div class="audiences">
      <div class="audience">
        <span class="icon-tile tile-primary">${I.student}</span>
        <span class="audience-label">Öğrenciler için</span>
        <h3>Gece 11'de takıldığında da yanında</h3>
        <ul class="ticks">
          <li>Fotoğrafla soru sor, ipucuyla çöz</li>
          <li>Yazılıdan önce konu konu mini sınavlar</li>
          <li>Yanlışların hata defterinde birikir, tekrar sorulur</li>
          <li>Günlük seri ve arkadaşlarınla haftalık lig</li>
        </ul>
      </div>
      <div id="veliler" class="audience audience-warm">
        <span class="icon-tile tile-pencil">${I.parent}</span>
        <span class="audience-label">Veliler için</span>
        <h3>Çocuğunuzun nerede zorlandığını bilin</h3>
        <ul class="ticks">
          <li>Her hafta WhatsApp'tan ya da e-postayla rapor</li>
          <li>Hangi konuda ilerledi, hangisinde zorlanıyor</li>
          <li>Veli onayıyla açılan hesap, reklam yok</li>
          <li>Özel dersten çok daha uygun fiyat</li>
        </ul>
      </div>
      <div id="ogretmenler" class="audience">
        <span class="icon-tile tile-good">${I.teacher}</span>
        <span class="audience-label">Öğretmenler için</span>
        <h3>Sınıfınızın eksiklerini tek ekranda görün</h3>
        <ul class="ticks">
          <li>Sınıfınızı ekleyin, öğrenciler sınıf liginde yarışsın</li>
          <li>Sınıfın en çok zorlandığı konuları görün</li>
          <li>Kopyaya değil öğrenmeye dayalı yaklaşım</li>
          <li>Öğretmenler için ücretsiz</li>
        </ul>
      </div>
    </div>
  </div>
</section>`;
}

function pricing(): SafeHtml {
  return html`<section id="fiyat" class="section section-soft" aria-labelledby="fiyat-baslik">
  <div class="container">
    <div class="section-head center">
      <span class="kicker">Fiyatlar</span>
      <h2 id="fiyat-baslik">Ücretsiz başlayın, ihtiyaç olursa yükseltin</h2>
      <p class="lead">İstediğiniz zaman iptal edin. Özel dersin bir saatinden daha uygun.</p>
    </div>
    <div class="plans">
      <div class="plan">
        <h3>Ücretsiz</h3>
        <div class="price">0 TL</div>
        <ul class="ticks"><li>Günde 3 soru</li><li>İpucu ve adım adım çözüm</li><li>Günlük seri ve lig</li></ul>
        <a class="btn btn-ghost" href="#erken-erisim">Erken erişime katıl</a>
      </div>
      <div class="plan plan-featured">
        <div class="plan-head"><h3>Premium</h3><span class="badge">En çok tercih edilen</span></div>
        ${price(site.priceMonthly)}
        <ul class="ticks"><li>Sınırsız soru</li><li>Yazılıya hazırlık mini sınavları</li><li>Hata defteri ve tekrar planı</li><li>Haftalık veli raporu</li></ul>
        <a class="btn btn-yellow" href="#erken-erisim">Erken erişime katıl</a>
      </div>
      <div class="plan">
        <h3>Aile</h3>
        ${price(site.priceFamily)}
        <ul class="ticks"><li>Premium'un her şeyi</li><li>3 çocuğa kadar</li><li>Tüm çocuklar için tek veli raporu</li></ul>
        <a class="btn btn-ghost" href="#erken-erisim">Erken erişime katıl</a>
      </div>
    </div>
  </div>
</section>`;
}

function faq(): SafeHtml {
  const items: [string, string][] = [
    ["Bu bir kopya uygulaması mı?", "Hayır. Cevabı hemen vermez; önce ipuçlarıyla düşündürür, sonra adım adım anlatır ve benzer bir soru sorar. Amacımız ödevi bitirmek değil, konuyu öğretmek."],
    ["Hangi sınıflar ve dersler için uygun?", "5. sınıftan 12. sınıfa kadar, MEB müfredatındaki tüm ana dersler. LGS ve YKS hazırlığı da dahil."],
    ["Çocuğumun verileri güvende mi?", "18 yaşından küçük öğrencilerin hesabı veli onayıyla açılır. Uygulamada reklam yoktur ve öğrenci verileri reklam amacıyla kullanılmaz. Ayrıntılar KVKK aydınlatma metnimizde."],
    ["Uygulama ne zaman çıkıyor?", "Şu an hazırlık aşamasındayız. Erken erişim listesine katılanlara uygulama açıldığında ilk biz haber veririz; ilk kullanıcılara özel avantajlar da olacak."],
    ["Aboneliği nasıl iptal ederim?", "Uygulama yayına girdiğinde App Store ya da Google Play abonelik ayarlarından tek dokunuşla iptal edebileceksiniz. İptal etseniz de dönem sonuna kadar kullanmaya devam edersiniz."],
  ];
  return html`<section class="section" aria-labelledby="sss-baslik">
  <div class="container faq-row">
    <div class="section-head">
      <span class="kicker">SSS</span>
      <h2 id="sss-baslik">Sık sorulan sorular</h2>
      <p class="lead">Aklınıza takılan başka bir şey olursa bize yazın.</p>
    </div>
    <div class="faq">
      ${items.map(([q, a]) => html`<details><summary>${q}</summary><p>${a}</p></details>`)}
    </div>
  </div>
</section>`;
}

function signup(state: FormState): SafeHtml {
  const v = state.values;
  const e = state.errors;
  const errList = Object.values(e).filter(Boolean);
  const cls = (k: keyof FormState["errors"]) => (e[k] ? "field field-error" : "field");
  const invalid = (k: keyof FormState["errors"]) => (e[k] ? raw(' aria-invalid="true"') : "");
  return html`<section id="erken-erisim" class="section" aria-labelledby="erken-baslik">
  <div class="container">
    <div class="signup">
      <div class="signup-grid" aria-hidden="true"></div>
      <div class="signup-text">
        <span class="pill pill-dark"><span class="pill-dot"></span>Çok yakında</span>
        <h2 id="erken-baslik">Bir sonraki yazılıya birlikte hazırlanalım</h2>
        <p>Erken erişim listesine katılın, uygulama açıldığında ilk siz haberdar olun.</p>
        <ul class="ticks ticks-light">
          <li>Açılışta ilk kullananlardan olun</li>
          <li>İlk kullanıcılara özel avantajlar</li>
          <li>Öğretmenler: sınıfınız için ücretsiz pilot</li>
        </ul>
        <div class="store-soon" aria-label="Mobil uygulamalar">
          <span>App Store · yakında</span><span>Google Play · yakında</span>
        </div>
      </div>
      <form class="signup-form" method="post" action="/erken-erisim#erken-erisim" novalidate>
        ${errList.length
          ? html`<div class="errors" role="alert"><strong>Lütfen şunları kontrol edin:</strong><ul>${errList.map((m) => html`<li>${m}</li>`)}</ul></div>`
          : ""}
        <fieldset class="role-group ${e.role ? "field-error" : ""}">
          <legend>Kimsiniz?</legend>
          <div class="role-options">
            ${Object.entries(ROLES).map(
              ([key, label]) =>
                html`<label class="role-option"><input type="radio" name="role" value="${key}" required${v.role === key ? raw(" checked") : ""}><span>${label}</span></label>`,
            )}
          </div>
        </fieldset>
        <div class="${cls("name")}">
          <label for="f-name">Ad Soyad</label>
          <input id="f-name" name="name" autocomplete="name" maxlength="80" required value="${v.name ?? ""}"${invalid("name")}>
        </div>
        <div class="${cls("email")}">
          <label for="f-email">E-posta</label>
          <input id="f-email" name="email" type="email" autocomplete="email" maxlength="120" required value="${v.email ?? ""}"${invalid("email")}>
        </div>
        <div class="field-row">
          <div class="${cls("phone")}">
            <label for="f-phone">Telefon <span class="hint">(isteğe bağlı)</span></label>
            <input id="f-phone" name="phone" type="tel" autocomplete="tel" maxlength="20" placeholder="05xx xxx xx xx" value="${v.phone ?? ""}"${invalid("phone")}>
          </div>
          <div class="${cls("grade")}">
            <label for="f-grade">Sınıf <span class="hint">(isteğe bağlı)</span></label>
            <select id="f-grade" name="grade"${invalid("grade")}>
              <option value="">Seçiniz</option>
              ${GRADES.map((g) => html`<option value="${g}"${v.grade === g ? raw(" selected") : ""}>${g === "Mezun" ? "Mezun" : `${g}. sınıf`}</option>`)}
            </select>
          </div>
        </div>
        <div class="hp" aria-hidden="true">
          <label for="f-website">Bu alanı boş bırakın</label>
          <input id="f-website" name="website" tabindex="-1" autocomplete="off">
        </div>
        <label class="consent">
          <input type="checkbox" name="consent" value="1" required${v.consent ? raw(" checked") : ""}${invalid("consent")}>
          <span><a href="/kvkk" target="_blank" rel="noopener">KVKK Aydınlatma Metni</a>'ni okudum; uygulama açıldığında bilgilendirme amacıyla benimle iletişime geçilmesini kabul ediyorum. 18 yaşından küçüksem velimin iznini aldım.</span>
        </label>
        <button class="btn btn-primary btn-lg" type="submit">Erken erişime katıl ${I.arrow}</button>
      </form>
    </div>
  </div>
</section>`;
}

export function landingPage(state: FormState = { values: {}, errors: {} }): string {
  return page({
    title: `${site.name} | Cevabı vermez, öğretir`,
    body: html`${hero()}${stats()}${steps()}${features()}${subjects()}${audiences()}${pricing()}${faq()}${signup(state)}`,
  });
}

export function thanksPage(): string {
  return page({
    title: `Listeye eklendiniz | ${site.name}`,
    path: "/tesekkurler",
    noindex: true,
    body: html`<div class="simple">
  <span class="success-icon">${I.check}</span>
  <h1>Teşekkürler, listedesiniz!</h1>
  <p>Uygulama açıldığında size ilk biz haber vereceğiz. Bu arada arkadaşlarınıza ve sınıfınıza da önerebilirsiniz; ne kadar erken katılırsanız o kadar erken başlarsınız.</p>
  <p><a class="btn btn-primary" href="/">Ana sayfaya dön</a></p>
</div>`,
  });
}

export function notFoundPage(): string {
  return page({
    title: `Sayfa bulunamadı | ${site.name}`,
    noindex: true,
    body: html`<div class="simple"><h1>Bu sayfayı bulamadık</h1><p>Aradığınız sayfa taşınmış ya da hiç olmamış olabilir.</p><p><a class="btn btn-primary" href="/">Ana sayfaya dön</a></p></div>`,
  });
}

export function errorPage(): string {
  return page({
    title: `Bir sorun oluştu | ${site.name}`,
    noindex: true,
    body: html`<div class="simple"><h1>Bir sorun oluştu</h1><p>Lütfen birazdan tekrar deneyin.</p><p><a class="btn btn-primary" href="/">Ana sayfaya dön</a></p></div>`,
  });
}
