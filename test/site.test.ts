import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

process.env.ADMIN_PASSWORD = "test-sifre-123456";
process.env.PRICE_MONTHLY = "";
const { initDb, listWaitlist } = await import("../src/db.ts");
const { createApp } = await import("../src/server.ts");

let base = "";
let close: () => void;

before(async () => {
  initDb(":memory:");
  const server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
after(() => close());

const form = (fields: Record<string, string>) =>
  fetch(`${base}/erken-erisim`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
    redirect: "manual",
  });

const valid = { role: "veli", name: "Ayşe Yılmaz", email: "Ayse@Example.com", phone: "0532 123 45 67", grade: "8", consent: "1" };

test("sayfalar açılıyor", async () => {
  for (const p of ["/", "/kvkk", "/gizlilik", "/kosullar", "/tesekkurler", "/styles.css", "/favicon.svg"]) {
    const r = await fetch(base + p);
    assert.equal(r.status, 200, p);
  }
  const home = await (await fetch(base + "/")).text();
  assert.match(home, /Erken erişime katıl/);
  assert.match(home, /Lansmanda açıklanacak/);
  assert.equal((await fetch(base + "/yok")).status, 404);
});

test("geçerli kayıt eklenir, aynı e-posta tekrar eklenmez", async () => {
  const r = await form(valid);
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "/tesekkurler");
  const again = await form({ ...valid, email: "ayse@example.com" });
  assert.equal(again.status, 303);
  const rows = listWaitlist().filter((e) => e.email === "ayse@example.com");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].role, "veli");
});

test("hatalı form hata mesajlarıyla geri döner ve değerleri korur", async () => {
  const r = await form({ role: "x", name: "<b>A</b>", email: "olmaz", consent: "" });
  assert.equal(r.status, 422);
  const body = await r.text();
  assert.match(body, /Geçerli bir e-posta/);
  assert.match(body, /KVKK onayını/);
  assert.match(body, /&lt;b&gt;A&lt;\/b&gt;/);
  assert.doesNotMatch(body, /<b>A<\/b>/);
});

test("bot tuzağı dolu ise kayıt yapılmaz", async () => {
  const before = listWaitlist().length;
  const r = await form({ ...valid, email: "bot@example.com", website: "http://spam" });
  assert.equal(r.status, 303);
  assert.equal(listWaitlist().length, before);
});

test("yönetim paneli şifre ister", async () => {
  assert.equal((await fetch(base + "/yonetim")).status, 401);
  const bad = "Basic " + Buffer.from("x:yanlis").toString("base64");
  assert.equal((await fetch(base + "/yonetim", { headers: { authorization: bad } })).status, 401);
  const good = { authorization: "Basic " + Buffer.from("admin:test-sifre-123456").toString("base64") };
  const page = await fetch(base + "/yonetim", { headers: good });
  assert.equal(page.status, 200);
  assert.match(await page.text(), /ayse@example.com/);
  const csv = await fetch(base + "/yonetim/liste.csv", { headers: good });
  assert.equal(csv.status, 200);
  assert.match(await csv.text(), /"Ayşe Yılmaz"/);
});
