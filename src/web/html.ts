import { config } from "../config.ts";
import type { Business } from "../db.ts";

/** Güvenli HTML parçası. html`` şablonu içindeki değerler otomatik olarak kaçışlanır. */
export class SafeHtml {
  constructor(readonly value: string) {}
  toString() {
    return this.value;
  }
}

export const raw = (s: string) => new SafeHtml(s);

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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

const CSS = `
:root{--bg:#f6f7f9;--card:#fff;--text:#1d2330;--muted:#677084;--line:#e4e7ec;--brand:#128c7e;--brand-dark:#0b6b60;--accent:#25d366;--warn:#b54708;--warn-bg:#fff4e5;--danger:#b42318;--radius:12px}
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--text);line-height:1.5}
a{color:var(--brand-dark)}
h1{font-size:1.6rem;margin:0 0 1rem}h2{font-size:1.2rem;margin:1.5rem 0 .75rem}.card>h2:first-child{margin-top:0}
.container{max-width:1080px;margin:0 auto;padding:1.25rem}
.topbar{background:var(--card);border-bottom:1px solid var(--line)}
.topbar .container{display:flex;gap:1rem;align-items:center;flex-wrap:wrap;padding-top:.75rem;padding-bottom:.75rem}
.logo{font-weight:800;color:var(--brand);text-decoration:none;font-size:1.15rem;margin-right:auto}
.nav a{text-decoration:none;color:var(--muted);padding:.35rem .6rem;border-radius:8px;font-weight:500}
.nav a.active,.nav a:hover{background:#e7f6f3;color:var(--brand-dark)}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:1.25rem;margin-bottom:1rem}
.grid{display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}
.stat{font-size:2rem;font-weight:800}.muted{color:var(--muted)}.small{font-size:.875rem}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:.6rem .5rem;border-bottom:1px solid var(--line);vertical-align:top}th{font-size:.8rem;text-transform:uppercase;color:var(--muted);letter-spacing:.03em}
label{display:block;font-weight:600;font-size:.9rem;margin:.75rem 0 .25rem}
input,select,textarea{width:100%;padding:.6rem .7rem;border:1px solid var(--line);border-radius:8px;font:inherit;background:#fff}
textarea{min-height:120px}
.row{display:flex;gap:.75rem;flex-wrap:wrap;align-items:flex-end}.row>*{flex:1;min-width:140px}
button,.btn{display:inline-block;background:var(--brand);color:#fff;border:0;border-radius:8px;padding:.6rem 1rem;font:inherit;font-weight:600;cursor:pointer;text-decoration:none}
button:hover,.btn:hover{background:var(--brand-dark)}
.btn-light{background:#eef1f5;color:var(--text)}.btn-light:hover{background:#e1e5eb}
.btn-danger{background:#fdecea;color:var(--danger)}.btn-danger:hover{background:#f9d7d3}
.btn-sm{padding:.3rem .6rem;font-size:.85rem}
form.inline{display:inline}
.badge{display:inline-block;padding:.1rem .5rem;border-radius:999px;font-size:.78rem;font-weight:600;background:#eef1f5;color:var(--muted)}
.badge.warn{background:var(--warn-bg);color:var(--warn)}.badge.ok{background:#e7f6f3;color:var(--brand-dark)}.badge.off{background:#fdecea;color:var(--danger)}
.alert{padding:.75rem 1rem;border-radius:8px;margin-bottom:1rem;background:var(--warn-bg);color:var(--warn)}
.alert.ok{background:#e7f6f3;color:var(--brand-dark)}
.chat{display:flex;flex-direction:column;gap:.5rem;padding:1rem;background:#efeae2;border-radius:var(--radius);min-height:360px;max-height:60vh;overflow-y:auto}
.bubble{max-width:78%;padding:.5rem .75rem;border-radius:10px;white-space:pre-wrap;word-wrap:break-word;box-shadow:0 1px 1px rgba(0,0,0,.06)}
.bubble.customer{align-self:flex-start;background:#fff}
.bubble.assistant{align-self:flex-end;background:#d9fdd3}
.bubble.owner{align-self:flex-end;background:#cfe9ff}
.bubble .meta{display:block;font-size:.72rem;color:var(--muted);margin-top:.2rem}
.checklist li{margin:.35rem 0}.done{color:var(--muted);text-decoration:line-through}
.hero{padding:4rem 0 3rem;text-align:center}
.hero h1{font-size:2.4rem;line-height:1.2;max-width:780px;margin:0 auto 1rem}
.hero p{font-size:1.15rem;color:var(--muted);max-width:640px;margin:0 auto 1.5rem}
.price{font-size:2.2rem;font-weight:800}
@media (max-width:640px){.hero h1{font-size:1.8rem}.bubble{max-width:90%}}
`;

export function page(title: string, body: SafeHtml, opts: { header?: SafeHtml } = {}): string {
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} · ${escapeHtml(config.appName)}</title>
<style>${CSS}</style>
</head>
<body>
${opts.header?.value ?? ""}
<main class="container">${body.value}</main>
</body>
</html>`;
}

const NAV = [
  ["/panel", "Özet"],
  ["/panel/randevular", "Randevular"],
  ["/panel/konusmalar", "Konuşmalar"],
  ["/panel/hizmetler", "Hizmetler & Personel"],
  ["/panel/ayarlar", "Ayarlar"],
  ["/panel/dene", "Asistanı Dene"],
] as const;

export function panelPage(
  title: string,
  business: Business,
  active: string,
  body: SafeHtml,
  opts: { admin?: boolean; flash?: string } = {},
): string {
  const header = html`<header class="topbar"><div class="container">
    <a class="logo" href="/panel">${config.appName}</a>
    <span class="muted small">${business.name}</span>
    <nav class="nav">
      ${NAV.map(([href, label]) => html`<a href="${href}" class="${active === href ? "active" : ""}">${label}</a>`)}
      ${opts.admin ? html`<a href="/panel/on-kayitlar" class="${active === "/panel/on-kayitlar" ? "active" : ""}">Ön kayıtlar</a>` : ""}
    </nav>
    <form method="post" action="/cikis" class="inline"><button class="btn-light btn-sm">Çıkış</button></form>
  </div></header>`;
  const flash = opts.flash ? html`<div class="alert ok">${opts.flash}</div>` : "";
  return page(title, html`${flash}${body}`, { header });
}

export function publicHeader(): SafeHtml {
  return html`<header class="topbar"><div class="container">
    <a class="logo" href="/">${config.appName}</a>
    <nav class="nav"><a href="/#ozellikler">Özellikler</a><a href="/#fiyat">Fiyat</a><a href="/giris">Giriş</a></nav>
  </div></header>`;
}
