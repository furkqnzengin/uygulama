import { site } from "../config.ts";
import { html, page, type SafeHtml } from "../html.ts";

const DRAFT_NOTICE = html`<p class="notice"><strong>Taslak metin:</strong> Bu sayfa yer tutucudur. Yayına çıkmadan önce bir hukuk danışmanıyla (KVKK uyumu dahil) hazırlanmalıdır.</p>`;

function legalPage(path: string, title: string, body: SafeHtml): string {
  return page({
    title: `${title} | ${site.name}`,
    path,
    body: html`<article class="simple"><h1>${title}</h1>${DRAFT_NOTICE}${body}</article>`,
  });
}

const contact = () => (site.contactEmail ? html`<a href="mailto:${site.contactEmail}">${site.contactEmail}</a>` : html`sitedeki iletişim adresi`);

export const LEGAL_PAGES: Record<string, () => string> = {
  "/kvkk": () =>
    legalPage("/kvkk", "KVKK Aydınlatma Metni", html`
<p>${site.name} olarak, 6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında veri sorumlusu sıfatıyla kişisel verilerinizi aşağıda açıklanan şekilde işliyoruz.</p>
<h2>İşlenen veriler</h2>
<p>Erken erişim formunda paylaştığınız ad soyad, e-posta adresi, (isteğe bağlı) telefon numarası, rolünüz (öğrenci, veli, öğretmen) ve (isteğe bağlı) sınıf bilgisi.</p>
<h2>Amaç ve hukuki sebep</h2>
<p>Bu veriler yalnızca uygulama yayına girdiğinde sizi bilgilendirmek ve erken erişim sürecini yürütmek amacıyla, açık rızanıza dayanılarak işlenir. Reklam amacıyla kullanılmaz ve üçüncü kişilere satılmaz.</p>
<h2>Saklama süresi</h2>
<p>Veriler, uygulamanın yayına girmesinden itibaren en fazla [SÜRE] boyunca saklanır ya da talebiniz üzerine silinir.</p>
<h2>Haklarınız</h2>
<p>KVKK'nın 11. maddesi kapsamındaki haklarınız (bilgi talep etme, düzeltme, silme vb.) için ${contact()} üzerinden bize ulaşabilirsiniz.</p>`),
  "/gizlilik": () =>
    legalPage("/gizlilik", "Gizlilik Politikası", html`
<p>${site.name}, öğrencilerin ve ailelerin gizliliğine önem verir. Sitemizde reklam veya takip çerezi kullanılmaz.</p>
<p>18 yaşından küçük öğrencilerin hesapları veli onayıyla açılacaktır. Öğrenci verileri reklam amacıyla kullanılmaz.</p>
<p>Sorularınız için: ${contact()}</p>`),
  "/kosullar": () =>
    legalPage("/kosullar", "Kullanım Koşulları", html`
<p>Bu site, ${site.name} uygulaması hakkında bilgi vermek ve erken erişim listesi oluşturmak amacıyla yayındadır.</p>
<p>Uygulamanın kullanım koşulları, abonelik ve iptal kuralları yayına girmeden önce bu sayfada yayımlanacaktır.</p>`),
};
