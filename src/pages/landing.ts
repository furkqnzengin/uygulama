import { site } from "../config.ts";
import { GRADES, ROLES } from "../db.ts";
import { html, page, raw, type SafeHtml } from "../html.ts";

export interface FormState {
  values: { role?: string; name?: string; email?: string; phone?: string; grade?: string; consent?: boolean };
  errors: Partial<Record<"role" | "name" | "email" | "phone" | "grade" | "consent" | "form", string>>;
}

const icon = (paths: string, width = 2) =>
  raw(
    `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`,
  );
const CAMERA = icon('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>');
const BULB = icon('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>');
const CHECK = icon('<path d="M5 12l5 5 9-10"/>', 2.5);

const LEVELS = ["Ortaokul (5–8)", "Lise (9–12)", "LGS", "YKS (TYT – AYT)"];
const SUBJECTS = [
  "Matematik", "Fen Bilimleri", "Türkçe", "Sosyal Bilgiler", "İngilizce",
  "Fizik", "Kimya", "Biyoloji", "Tarih", "Coğrafya", "Türk Dili ve Edebiyatı",
];

function price(value: string): SafeHtml {
  if (!value) return html`<div class="price-soon">Lansmanda açıklanacak</div>`;
  const shown = /^\d+([.,]\d+)?$/.test(value) ? `${value} TL` : value;
  return html`<div class="price">${shown} <small>/ ay</small></div>`;
}

function hero(): SafeHtml {
  return html`<section class="hero" aria-labelledby="hero-baslik">
  <div class="container hero-row">
    <div class="hero-text">
      <span class="eyebrow">5. sınıftan YKS'ye kadar tüm dersler</span>
      <h1 id="hero-baslik">Anlamadığın her soruda yanında olan ders arkadaşı</h1>
      <p class="lead">Sorunun fotoğrafını çek; cevabı hemen söylemez, ipuçlarıyla düşündürür, sonra adım adım anlatır. Yazılıya hazırlar, hatalarını unutmaz, veliye her hafta rapor gönderir.</p>
      <div class="cta-row">
        <a class="btn btn-primary" href="#erken-erisim">Erken erişime katıl</a>
        <a class="btn btn-outline" href="#nasil">Nasıl çalışır?</a>
      </div>
      <p class="fineprint">Günde 3 soru ücretsiz · Kredi kartı gerekmez · Reklam yok</p>
      <div class="store-soon" aria-label="Mobil uygulamalar">
        <span>App Store · çok yakında</span><span>Google Play · çok yakında</span>
      </div>
    </div>
    <div class="hero-visual">
      <div class="phone" role="img" aria-label="Uygulamada örnek bir soru çözümü: cevabı hemen vermeden ipucuyla düşündürüyor">
        <div class="phone-screen" aria-hidden="true">
          <div class="phone-title">Soru çözümü</div>
          <div class="q-card">2<sup>5</sup> · 2<sup>3</sup> ÷ 2<sup>4</sup> işleminin sonucu kaçtır?</div>
          <div class="bubble bubble-bot">Hemen cevabı söylemeyeceğim. Birlikte düşünelim!</div>
          <div class="bubble bubble-hint"><strong>İpucu 1:</strong> Tabanlar aynı. Çarparken üslere ne olur?</div>
          <div class="bubble bubble-me">Toplanıyor! O zaman 2<sup>8</sup>?</div>
          <div class="bubble bubble-bot"><strong>Aferin!</strong> Şimdi 2<sup>4</sup>'e bölünce üsse ne olur?</div>
          <div class="phone-btn">Bir ipucu daha</div>
        </div>
      </div>
    </div>
  </div>
</section>`;
}

function steps(): SafeHtml {
  return html`<section id="nasil" class="section" aria-labelledby="nasil-baslik">
  <div class="container">
    <div class="section-head">
      <h2 id="nasil-baslik">Cevabı vermez, öğretir</h2>
      <p class="lead">Kopya makinesi değil; iyi bir öğretmen gibi önce düşündürür. Öğrenci soruyu gerçekten anlar, benzerini kendi çözer.</p>
    </div>
    <ol class="steps">
      <li class="step"><span class="icon-tile tile-primary">${CAMERA}</span><h3>1. Fotoğrafını çek</h3><p>Kitaptaki, testteki ya da ödevdeki soruyu çek. El yazısını da okur.</p></li>
      <li class="step"><span class="icon-tile tile-pencil">${BULB}</span><h3>2. İpucuyla düşün</h3><p>Cevabı hemen vermez; seviyene uygun ipuçlarıyla seni çözüme yaklaştırır.</p></li>
      <li class="step"><span class="icon-tile tile-good">${CHECK}</span><h3>3. Adım adım öğren</h3><p>Çözümü adım adım anlatır, sonra benzer bir soruyla anladığını pekiştirir.</p></li>
    </ol>
  </div>
</section>`;
}

function subjects(): SafeHtml {
  return html`<section class="band" aria-labelledby="dersler-baslik">
  <div class="container">
    <h2 id="dersler-baslik">Tüm dersler, tüm seviyeler</h2>
    <ul class="chips" aria-label="Seviyeler">${LEVELS.map((l) => html`<li class="chip-level">${l}</li>`)}</ul>
    <ul class="chips" aria-label="Dersler">${SUBJECTS.map((s) => html`<li class="chip-subject">${s}</li>`)}</ul>
  </div>
</section>`;
}

function audiences(): SafeHtml {
  return html`<section class="section" aria-label="Kimler için">
  <div class="container audiences">
    <div class="audience">
      <span class="audience-label label-primary">Öğrenciler için</span>
      <h3>Gece 11'de takıldığında da yanında</h3>
      <ul>
        <li>Fotoğrafla soru sor, ipucuyla çöz</li>
        <li>Yazılıdan önce konu konu mini sınavlar</li>
        <li>Yanlışların hata defterinde birikir, tekrar sorulur</li>
        <li>Günlük seri ve arkadaşlarınla haftalık lig</li>
      </ul>
    </div>
    <div id="veliler" class="audience audience-warm">
      <span class="audience-label label-pencil">Veliler için</span>
      <h3>Çocuğunuzun nerede zorlandığını bilin</h3>
      <ul>
        <li>Her hafta WhatsApp'tan ya da e-postayla rapor</li>
        <li>Hangi konuda ilerledi, hangisinde zorlanıyor</li>
        <li>Veli onayıyla açılan hesap, reklam yok</li>
        <li>Özel dersten çok daha uygun fiyat</li>
      </ul>
    </div>
    <div id="ogretmenler" class="audience">
      <span class="audience-label label-good">Öğretmenler için</span>
      <h3>Sınıfınızın eksiklerini tek ekranda görün</h3>
      <ul>
        <li>Sınıfınızı ekleyin, öğrenciler sınıf liginde yarışsın</li>
        <li>Sınıfın en çok zorlandığı konuları görün</li>
        <li>Cevap vermeyen, öğreten yaklaşım: kopyaya değil öğrenmeye</li>
        <li>Öğretmenler için ücretsiz</li>
      </ul>
    </div>
  </div>
</section>`;
}

function pricing(): SafeHtml {
  return html`<section id="fiyat" class="section section-soft" aria-labelledby="fiyat-baslik">
  <div class="container">
    <div class="section-head center">
      <h2 id="fiyat-baslik">Basit fiyatlar</h2>
      <p class="lead">Ücretsiz başlayın, ihtiyaç olursa yükseltin. İstediğiniz zaman iptal edin.</p>
    </div>
    <div class="plans">
      <div class="plan">
        <h3>Ücretsiz</h3>
        <div class="price">0 TL</div>
        <ul><li>Günde 3 soru</li><li>İpucu ve adım adım çözüm</li><li>Günlük seri ve lig</li></ul>
        <a class="btn btn-outline" href="#erken-erisim">Erken erişime katıl</a>
      </div>
      <div class="plan plan-featured">
        <div class="plan-head"><h3>Premium</h3><span class="badge">En çok tercih edilen</span></div>
        ${price(site.priceMonthly)}
        <ul><li>Sınırsız soru</li><li>Yazılıya hazırlık mini sınavları</li><li>Hata defteri ve tekrar planı</li><li>Haftalık veli raporu</li></ul>
        <a class="btn btn-primary" href="#erken-erisim">Erken erişime katıl</a>
      </div>
      <div class="plan">
        <h3>Aile</h3>
        ${price(site.priceFamily)}
        <ul><li>Premium'un her şeyi</li><li>3 çocuğa kadar</li><li>Tüm çocuklar için tek veli raporu</li></ul>
        <a class="btn btn-outline" href="#erken-erisim">Erken erişime katıl</a>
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
  <div class="container faq">
    <div class="section-head center"><h2 id="sss-baslik">Sık sorulan sorular</h2></div>
    ${items.map(([q, a]) => html`<details><summary>${q}</summary><p>${a}</p></details>`)}
  </div>
</section>`;
}

function signup(state: FormState): SafeHtml {
  const v = state.values;
  const e = state.errors;
  const errList = Object.values(e).filter(Boolean);
  const cls = (k: keyof FormState["errors"]) => (e[k] ? "field field-error" : "field");
  const invalid = (k: keyof FormState["errors"]) => (e[k] ? raw(' aria-invalid="true"') : "");
  return html`<section id="erken-erisim" class="section section-soft" aria-labelledby="erken-baslik">
  <div class="container">
    <div class="signup">
      <div class="signup-text">
        <h2 id="erken-baslik">Bir sonraki yazılıya birlikte hazırlanalım</h2>
        <p>Uygulama çok yakında. Erken erişim listesine katılın, açıldığında ilk siz haberdar olun.</p>
        <ul>
          <li>Açılışta ilk kullananlardan olun</li>
          <li>İlk kullanıcılara özel avantajlar</li>
          <li>Öğretmenler: sınıfınız için ücretsiz pilot</li>
        </ul>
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
        <div class="${cls("phone")}">
          <label for="f-phone">Telefon <span class="hint">(isteğe bağlı)</span></label>
          <input id="f-phone" name="phone" type="tel" autocomplete="tel" maxlength="20" placeholder="05xx xxx xx xx" value="${v.phone ?? ""}"${invalid("phone")}>
        </div>
        <div class="${cls("grade")}">
          <label for="f-grade">Sınıf <span class="hint">(öğrenci ya da velinin çocuğu için, isteğe bağlı)</span></label>
          <select id="f-grade" name="grade"${invalid("grade")}>
            <option value="">Seçiniz</option>
            ${GRADES.map((g) => html`<option value="${g}"${v.grade === g ? raw(" selected") : ""}>${g === "Mezun" ? "Mezun" : `${g}. sınıf`}</option>`)}
          </select>
        </div>
        <div class="hp" aria-hidden="true">
          <label for="f-website">Bu alanı boş bırakın</label>
          <input id="f-website" name="website" tabindex="-1" autocomplete="off">
        </div>
        <label class="consent">
          <input type="checkbox" name="consent" value="1" required${v.consent ? raw(" checked") : ""}${invalid("consent")}>
          <span><a href="/kvkk" target="_blank" rel="noopener">KVKK Aydınlatma Metni</a>'ni okudum; uygulama açıldığında bilgilendirme amacıyla benimle iletişime geçilmesini kabul ediyorum. 18 yaşından küçüksem velimin iznini aldım.</span>
        </label>
        <button class="btn btn-primary" type="submit">Erken erişime katıl</button>
      </form>
    </div>
  </div>
</section>`;
}

export function landingPage(state: FormState = { values: {}, errors: {} }): string {
  return page({
    title: `${site.name} | Cevabı vermez, öğretir`,
    body: html`${hero()}${steps()}${subjects()}${audiences()}${pricing()}${faq()}${signup(state)}`,
  });
}

export function thanksPage(): string {
  return page({
    title: `Listeye eklendiniz | ${site.name}`,
    path: "/tesekkurler",
    noindex: true,
    body: html`<div class="simple">
  <span class="success-icon">${CHECK}</span>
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
