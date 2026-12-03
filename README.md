# Ders Arkadaşım – tanıtım sitesi

Yapay zekâ ders arkadaşı uygulamasının tanıtım sitesi. Uygulama henüz yayında olmadığı için mağaza butonları yerine **erken erişim listesi** toplar.

## Çalıştırma

```bash
npm install
cp .env.example .env   # ayarları düzenleyin
npm run dev            # http://localhost:3000
```

Node.js 22.13 veya üstü gerekir. Kayıtlar `data/site.db` (SQLite) dosyasında tutulur.

## Ayarlar (.env)

| Ayar | Açıklama |
|---|---|
| `SITE_NAME` | Sitede görünen marka adı. İsim kesinleşince sadece bunu değiştirin. |
| `PUBLIC_URL` | Sitenin yayındaki adresi (ör. `https://ornek.com`). |
| `CONTACT_EMAIL` | İletişim adresi (alt bilgi ve KVKK sayfasında görünür). |
| `PRICE_MONTHLY`, `PRICE_FAMILY` | Premium ve Aile aylık fiyatı (ör. `149`). Boşsa “Lansmanda açıklanacak” yazar. |
| `ADMIN_PASSWORD` | Yönetim paneli şifresi, en az 12 karakter. |

## Yönetim paneli

`/yonetim` adresinde kayıt sayılarını ve listeyi görürsünüz; “CSV olarak indir” ile Excel’e aktarabilirsiniz. Kullanıcı adı herhangi bir şey olabilir, şifre `ADMIN_PASSWORD`.

## Önemli

- `/kvkk`, `/gizlilik`, `/kosullar` sayfaları **taslaktır**; yayına çıkmadan önce bir hukuk danışmanıyla hazırlanmalıdır.
- Testler: `npm test` · Tip kontrolü: `npm run typecheck`
