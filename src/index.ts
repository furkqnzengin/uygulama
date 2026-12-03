import "./env.ts";
import { config, site } from "./config.ts";
import { initDb } from "./db.ts";
import { createApp } from "./server.ts";

initDb(config.databasePath);
if (config.adminPassword.length < 12) console.warn("Uyarı: ADMIN_PASSWORD ayarlı değil ya da 12 karakterden kısa; /yonetim kapalı.");
if (!site.contactEmail) console.warn("Uyarı: CONTACT_EMAIL ayarlı değil; sitede iletişim adresi görünmeyecek.");

createApp().listen(config.port, () => {
  console.log(`${site.name} sitesi çalışıyor: http://localhost:${config.port}`);
});
