# Doğrulamalı AI İlaç İstasyonu — Web uygulaması

ESP32 ilaç istasyonuyla senkron çalışan hasta/takipçi uygulaması (Vite + React + Supabase, PWA).

## Kurulum

```bash
npm install
cp .env.example .env        # VITE_SUPABASE_URL ve VITE_SUPABASE_ANON_KEY'i doldurun
npm run dev
```

Veritabanı: Supabase SQL Editor'da sırayla `supabase/migrations/001…004` dosyalarını, sonra `supabase/seed.sql`'i çalıştırın.

Cihaz simülatörü: `npm run sim -- normal` (senaryolar: normal, cift-doz, yetkisiz-kart, ilac-alinmadi, kacirildi, sifirla).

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
