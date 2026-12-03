// Örnek bir güzellik salonu oluşturur: npm run seed
// Giriş: demo@ornek.com / demo12345
import "../src/env.ts";
import { hashPassword } from "../src/auth.ts";
import { config } from "../src/config.ts";
import { get, initDb, run, transaction } from "../src/db.ts";

initDb(config.databasePath);
const email = "demo@ornek.com";
if (get("SELECT id FROM users WHERE email = ?", email)) {
  console.log("Örnek işletme zaten var. Giriş: demo@ornek.com / demo12345");
  process.exit(0);
}
transaction(() => {
  const b = run(
    "INSERT INTO businesses (name, sector, address, phone, about) VALUES (?, ?, ?, ?, ?)",
    "Işıltı Güzellik Salonu",
    "Güzellik salonu",
    "Bağdat Cad. No: 123, Kadıköy / İstanbul",
    "0216 000 00 00",
    [
      "Kredi kartı ve nakit geçerlidir.",
      "Salonun önünde ücretsiz otopark vardır.",
      "Randevuya 15 dakikadan fazla geç kalınırsa randevu iptal olabilir.",
      "Kalıcı oje öncesi eski ojenin çıkarılması 100 TL ek ücrettir.",
      "Aralık ayı kampanyası: Manikür + pedikür birlikte 750 TL.",
    ].join("\n"),
  ).lastInsertRowid;
  for (let wd = 1; wd <= 6; wd++) {
    run("INSERT INTO working_hours VALUES (?, ?, ?, ?)", b, wd, "09:00", wd === 6 ? "17:00" : "20:00");
  }
  for (const [name, dur, price] of [
    ["Saç kesimi", 45, 450],
    ["Fön", 30, 250],
    ["Saç boyama", 120, 1500],
    ["Manikür", 45, 400],
    ["Pedikür", 60, 450],
    ["Kalıcı oje", 60, 550],
    ["Kaş alımı", 15, 150],
  ] as const) {
    run("INSERT INTO services (business_id, name, duration_min, price) VALUES (?, ?, ?, ?)", b, name, dur, price);
  }
  for (const name of ["Ayşe", "Zeynep", "Mehmet"]) run("INSERT INTO staff (business_id, name) VALUES (?, ?)", b, name);
  run("INSERT INTO users (business_id, email, password_hash) VALUES (?, ?, ?)", b, email, hashPassword("demo12345"));
});
console.log("Örnek işletme oluşturuldu. Giriş: demo@ornek.com / demo12345");
