# Doğrulamalı AI İlaç İstasyonu — Web uygulaması

ESP32 ilaç istasyonuyla senkron çalışan hasta/takipçi uygulaması (Vite + React + Supabase, PWA).

## Kurulum

```bash
npm install
cp .env.example .env        # VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY'i doldurun
npm run dev
```

Veritabanı: Supabase SQL Editor'da sırayla `supabase/migrations/001…006` dosyalarını (006'dan önce `dose-scheduler` fonksiyonunu deploy edin), sonra `supabase/seed.sql`'i çalıştırın.

Cihaz simülatörü: `npm run sim -- normal` (senaryolar: normal, cift-doz, yetkisiz-kart, ilac-alinmadi, kacirildi, saat, sifirla).
`npm run sim` cihaz gibi çalışır: ilaç saati gelince öter ve kart bekler (terminalde `k` = kart, `y` = tanınmayan kart).
`--demo` demo modunu açar (hatırlatma 1 dk, kaçırma 2 dk).

## Bildirimler (Web Push)

### 1. VAPID anahtarları

```bash
npm run vapid
# isteğe bağlı iletişim adresi: npm run vapid -- mailto:siz@ornek.com
```

Bu komut `npx web-push generate-vapid-keys` ile aynı anahtarları üretir ve:

| Anahtar | Nereye | Gizli mi? |
|---|---|---|
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | `supabase/functions/.env` → Supabase **Edge Function secret'ları** | **Evet** (git'e girmez) |
| `VITE_VAPID_PUBLIC_KEY` (aynı açık anahtar) | `.env` ve **Vercel → Environment Variables** | Hayır |

Elle yapmak isterseniz: `npx web-push generate-vapid-keys`, çıkan Public Key'i `VITE_VAPID_PUBLIC_KEY` ve `VAPID_PUBLIC_KEY`'e, Private Key'i yalnızca `VAPID_PRIVATE_KEY` secret'ına koyun.
**Gizli anahtar asla `VITE_` ile başlayan bir değişkene konmaz** (tarayıcıya gömülür).
Anahtarı değiştirirseniz tüm telefonlar bildirimleri yeniden açmalıdır.

### 2. Edge Function `send-push`

Seçenek A — Supabase CLI (önerilen):

```bash
npx supabase login
npx supabase secrets set --env-file supabase/functions/.env --project-ref <proje-ref>
npx supabase functions deploy send-push --no-verify-jwt --use-api --project-ref <proje-ref>
```

Seçenek B — Panodan: Edge Functions → *Deploy a new function* → *Via Editor*, adı `send-push`,
`supabase/functions/send-push/index.ts` içeriğini yapıştırın; fonksiyon ayarlarında **Verify JWT'yi kapatın**
(fonksiyon kimliği kendisi doğrular). Edge Functions → Secrets'a üç VAPID değerini ekleyin.

`<proje-ref>`: Supabase URL'sindeki `https://<proje-ref>.supabase.co` kısmı.

Fonksiyon: `POST { user_ids?, title, body, url?, tag? }`. Kullanıcı oturumuyla yalnızca kendine,
service role anahtarıyla istenen kullanıcılara gönderir; 404/410 dönen abonelikleri siler.

### 3. iPhone'da deneme

- iOS **16.4+** gerekir ve bildirim yalnızca **Ana Ekrana eklenmiş** uygulamada çalışır.
- Uygulama **HTTPS** üzerinden açılmalı (Vercel adresi). `http://192.168…` ile iPhone'da push çalışmaz.
- Safari'de açın → Paylaş → Ana Ekrana Ekle → Ana Ekrandaki simgeden açın → Ayarlar → **Bildirimleri aç** → **Test bildirimi gönder**.
- Ekranı kilitleyin: bildirim kilit ekranında görünür; dokununca uygulama ilgili sayfada açılır.

## İlaç saati bildirimi ve kaçırma takibi

- `pg_cron` her dakika `dose-scheduler` Edge Function'ını çağırır (`006_cron.sql`).
- Kararları SQL'deki `scheduler_tick()` verir (`005_scheduler.sql`): saat gelince hastaya bildirim, 10 dk sonra
  hatırlatma, 30 dk sonra alınmadıysa `DOSE_MISSED` olayı + takipçilere bildirim, istasyon 5 dk sessizse
  takipçilere günde bir uyarı. Demo modunda 1 dk / 2 dk. Her bildirim `notifications_log` ile bir kez gider.
- İlaç programı değişince cihaza otomatik `SYNC_SCHEDULE` komutu gider.

```bash
npx supabase functions deploy dose-scheduler --no-verify-jwt --use-api --project-ref <proje-ref>
```

Cron görevini görmek: SQL Editor'da `select * from cron.job_run_details order by start_time desc limit 5;`
Kapatmak: `select cron.unschedule('dose-scheduler');`
