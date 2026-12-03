# RandevuAsist — Esnaf için WhatsApp Yapay Zekâ Randevu Asistanı

Kuaför, güzellik salonu, klinik gibi randevuyla çalışan işletmelerin WhatsApp hattına bağlanan asistan:

- Müşteri mesajlarına **7/24 Türkçe** cevap verir (fiyat, adres, kurallar…)
- Boş saatleri kontrol edip **randevuyu kendisi alır**, iptal ve değişiklik yapar
- Randevudan **bir gün önce hatırlatma** gönderir
- Şikâyet, ödeme veya cevaplayamadığı konularda konuşmayı **işletme sahibine devreder**
- İşletme sahibi **panelden** randevuları, konuşmaları, hizmetleri ve ayarları yönetir
- **Asistanı Dene** ekranı: WhatsApp bağlamadan asistanla konuşup test edin (satış demosu için ideal)
- **Tanıtım sayfası** ve ön kayıt formu (`/`)

## Hızlı başlangıç (kendi bilgisayarınızda)

Gerekenler: [Node.js 22.13+](https://nodejs.org)

```bash
npm install
```

```bash
cp .env.example .env
```

`.env` dosyasını açıp en azından `SESSION_SECRET` (uzun rastgele bir metin) ve `ANTHROPIC_API_KEY` değerlerini doldurun.
API anahtarını [platform.claude.com](https://platform.claude.com) adresinden alabilirsiniz.

```bash
npm run seed
```

```bash
npm run dev
```

Tarayıcıda `http://localhost:3000/giris` adresine gidin ve `demo@ornek.com` / `demo12345` ile giriş yapın.
**Asistanı Dene** sekmesinden bir müşteri gibi yazarak asistanı test edin.

## Testler

```bash
npm test
```

```bash
npm run typecheck
```

## WhatsApp bağlantısı (Meta WhatsApp Cloud API)

1. [Meta for Developers](https://developers.facebook.com) üzerinde bir uygulama oluşturun ve **WhatsApp** ürününü ekleyin.
2. İşletmenin numarasını ekleyip doğrulayın. **Phone Number ID** değerini panelde *Ayarlar → WhatsApp Phone Number ID* alanına yazın.
3. Kalıcı bir erişim anahtarı (System User token) oluşturup `.env` içinde `WA_ACCESS_TOKEN` olarak girin.
4. Uygulamanın **App Secret** değerini `WA_APP_SECRET` olarak girin (gelen isteklerin gerçekten Meta'dan geldiğini doğrulamak için).
5. Kendi belirleyeceğiniz bir doğrulama metnini `WA_VERIFY_TOKEN` olarak girin.
6. Meta panelinde Webhook adresini `https://ALAN-ADINIZ/webhook/whatsapp`, doğrulama anahtarını `WA_VERIFY_TOKEN` olarak ayarlayın ve **messages** alanına abone olun.

> Meta'nın resmi WhatsApp altyapısı için işletme doğrulaması (şirket belgeleri) gerekir.
> WhatsApp kuralı gereği, müşterinin son mesajından 24 saat geçtikten sonra yalnızca **onaylı şablon** mesajları gönderilebilir.

### Hatırlatma şablonu

Randevular genellikle bir günden fazla önce alındığı için hatırlatmalar 24 saatlik pencerenin dışında kalır. Meta panelinde
"Utility" kategorisinde, Türkçe bir şablon oluşturup onaylatın. Örnek gövde:

```
Merhaba {{1}}, {{2}} randevunuzu hatırlatırız: {{3}} — {{4}}. Gelemeyecekseniz bu mesaja yazmanız yeterli.
```

Sıra: `{{1}}` müşteri adı, `{{2}}` işletme adı, `{{3}}` tarih-saat, `{{4}}` hizmet. Şablonun adını `WA_REMINDER_TEMPLATE` olarak girin.

## Sunucuya kurulum (canlıya alma)

Herhangi bir Node.js sunucusunda (Railway, Render, Fly.io, Hetzner VPS vb.) çalışır:

- Başlatma komutu: `npm start`
- Ortam değişkenleri: `.env.example` içindeki tüm değerler; ayrıca `NODE_ENV=production` ve `PUBLIC_URL=https://alan-adiniz`
- `DATABASE_PATH` kalıcı bir diske işaret etmeli (SQLite dosyası). Düzenli yedek alın.
- HTTPS zorunludur (Meta webhook'ları yalnızca HTTPS adreslere gönderir).
- Yeni işletme kaydını kontrol altında tutmak için `REGISTRATION_CODE` belirleyin. `ADMIN_EMAILS` içindeki hesaplar panelde **Ön kayıtlar** sayfasını görür.

## Maliyet notları

- Asistan varsayılan olarak `claude-opus-5-5` modelini düşük düşünme seviyesinde (`CLAUDE_EFFORT=low`) kullanır. Sistem talimatı önbelleğe alındığı için tekrar eden mesajlar ucuzdur.
- Model ve seviye `.env` içinden değiştirilebilir. Değiştirmeden önce deneme ekranında kaliteyi kontrol edin.
- WhatsApp'ta müşterinin başlattığı konuşmalara cevap vermek ve şablon mesajları Meta'nın kendi fiyatlandırmasına tabidir.

## Proje yapısı

```
src/
  index.ts          Sunucuyu ve hatırlatma döngüsünü başlatır
  server.ts         Express uygulaması
  ai/assistant.ts   Claude ile konuşma döngüsü ve randevu araçları
  ai/prompt.ts      Asistanın talimatları (işletme bilgileriyle doldurulur)
  conversation.ts   Gelen mesajı işler, konuşma geçmişini saklar, devretme
  scheduling.ts     Boş saat hesabı, randevu alma/iptal (çakışma kontrolü)
  reminders.ts      Randevu hatırlatmaları
  whatsapp.ts       WhatsApp Cloud API gönderim, webhook ayrıştırma, imza doğrulama
  web/              Tanıtım sayfası, giriş/kayıt, işletme paneli, webhook
test/               Otomatik testler (sahte modelle, API anahtarı gerektirmez)
```

## Yol haritası (sonraki adımlar)

- Sesli mesajları yazıya çevirip asistana iletme
- Instagram DM bağlantısı
- Abonelik ödemesi (iyzico / PayTR) ve deneme süresi takibi
- Personel bazlı çalışma saatleri ve izin günleri
- İşletme sahibine yeni randevu / devretme bildirimleri (WhatsApp veya e-posta)
- KVKK aydınlatma metni ve veri silme talepleri için panel ekranı
