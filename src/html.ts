import { config, site } from "./config.ts";

/** Güvenli HTML parçası. html`` şablonu içindeki değerler otomatik olarak kaçışlanır. */
export class SafeHtml {
  constructor(readonly value: string) {}
  toString() {
    return this.value;
  }
}

export const raw = (s: string) => new SafeHtml(s);

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function render(v: unknown): string {
  if (v instanceof SafeHtml) return v.value;
  if (Array.isArray(v)) return v.map(render).join("");
  if (v === null || v === undefined || v === false) return "";
  return escapeHtml(String(v));
}

export function html(strings: TemplateStringsArray, ...values: unknown[]): SafeHtml {
  let out = strings[0];
  values.forEach((v, i) => {
    out += render(v) + strings[i + 1];
  });
  return new SafeHtml(out);
}

export const PENCIL_ICON = raw(
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 7l3 3"/></svg>',
);

export function siteHeader(): SafeHtml {
  return html`<header class="site-header">
  <div class="container header-row">
    <a class="brand" href="/"><span class="brand-mark">${PENCIL_ICON}</span><span>${site.name}</span></a>
    <nav class="main-nav" aria-label="Site menüsü">
      <a href="/#nasil">Nasıl çalışır?</a>
      <a href="/#veliler">Veliler</a>
      <a href="/#ogretmenler">Öğretmenler</a>
      <a href="/#fiyat">Fiyatlar</a>
    </nav>
    <a class="btn btn-primary btn-sm" href="/#erken-erisim"><span class="cta-long">Erken erişime katıl</span><span class="cta-short">Katıl</span></a>
  </div>
</header>`;
}

export function siteFooter(): SafeHtml {
  return html`<footer class="site-footer">
  <div class="container footer-row">
    <span>© ${new Date().getFullYear()} ${site.name}</span>
    <nav aria-label="Alt menü">
      <a href="/kvkk">KVKK Aydınlatma Metni</a>
      <a href="/gizlilik">Gizlilik Politikası</a>
      <a href="/kosullar">Kullanım Koşulları</a>
      ${site.contactEmail ? html`<a href="mailto:${site.contactEmail}">İletişim</a>` : ""}
    </nav>
  </div>
</footer>`;
}

export interface PageOptions {
  title: string;
  description?: string;
  body: SafeHtml;
  path?: string;
  noindex?: boolean;
}

export function page(o: PageOptions): string {
  const description =
    o.description ??
    `${site.name}: 5. sınıftan YKS'ye kadar tüm derslerde cevabı vermeden öğreten yapay zekâ ders arkadaşı.`;
  const url = `${config.publicUrl}${o.path ?? "/"}`;
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(o.title)}</title>
<meta name="description" content="${escapeHtml(description)}">
${o.noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${escapeHtml(url)}">`}
<meta property="og:type" content="website">
<meta property="og:title" content="${escapeHtml(o.title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(url)}">
<meta property="og:locale" content="tr_TR">
<meta name="theme-color" content="#2F5BEA">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css">
</head>
<body>
<a class="skip-link" href="#icerik">İçeriğe geç</a>
${siteHeader().value}
<main id="icerik">${o.body.value}</main>
${siteFooter().value}
</body>
</html>`;
}
