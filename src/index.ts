import "./env.ts";
import { config } from "./config.ts";
import { initDb } from "./db.ts";
import { startReminderLoop } from "./reminders.ts";
import { createApp } from "./server.ts";

initDb(config.databasePath);
const app = createApp();

app.listen(config.port, () => {
  console.log(`${config.appName} çalışıyor: ${config.publicUrl} (port ${config.port})`);
  if (config.sessionSecretIsEphemeral) console.warn("UYARI: SESSION_SECRET ayarlı değil; sunucu yeniden başlayınca oturumlar kapanır.");
  if (!process.env.ANTHROPIC_API_KEY) console.warn("UYARI: ANTHROPIC_API_KEY ayarlı değil; asistan cevap veremez.");
  if (!config.wa.accessToken) console.warn("Bilgi: WA_ACCESS_TOKEN ayarlı değil; WhatsApp mesajları gönderilmek yerine konsola yazılır.");
});

startReminderLoop();
