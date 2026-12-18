# Doğrulamalı AI İlaç İstasyonu — Proje bağlamı

Proje: "Doğrulamalı AI İlaç İstasyonu" — hackathon prototipi, süre kısıtlı.

Donanım: ESP32 tabanlı döner ilaç dağıtıcı. İlaç saati gelince buzzer ve RGB LED ile uyarır. Hasta RFID kartını okutunca o saatin bölmesi açılır. TCRT5000 IR sensörü ilacın alındığını, su seviyesi sensörü suyla içildiğini doğrular. ESP32 her adımı Supabase'deki `events` tablosuna REST ile yazar, `commands` tablosunu 2 sn'de bir okur, `devices` tablosundaki kendi satırını 10 sn'de bir günceller.

Bu repo: cihazla senkron çalışan web takip uygulaması. İki rol:
- **Hasta:** ilaç saatinde telefonuna push bildirim gelir (cihaz da aynı dakikada öter), bugünkü dozlarını ve durumunu görür, ilaç programını yönetir, takipçi davet eder.
- **Takipçi** (hastanın seçtiği kişi: oğlu/kızı, doktoru, komşusu): hastayı canlı izler; kaçırılan doz, çift doz denemesi, tanınmayan kart, cihaz çevrimdışı durumlarında push alır; geçmişi ve AI risk raporunu görür.

Teknoloji: Vite + React + TypeScript, Tailwind CSS, React Router, supabase-js (Auth, Postgres, Realtime, Edge Functions, pg_cron, pg_net), Web Push (VAPID), PWA. Yayın: Vercel (HTTPS zorunlu).

Telefon: iPhone (Safari). Uygulama PWA olarak Ana Ekrana eklenecek; iOS'ta web push yalnızca iOS 16.4 ve üstünde, Ana Ekrana eklenmiş uygulamada çalışır.
Sunum bilgisayardan yapılacak: her ekran hem 390 px telefon hem 1440×900 masaüstü/projeksiyon için tasarlanmalı.

## Kurallar
- Tüm arayüz metinleri Türkçe.
- Doz durumunun tek kaynağı cihaz olaylarıdır; uygulama kendi başına "alındı" yazmaz.
- Her ekranda yükleniyor, boş, hata ve çevrimdışı durumları olsun.
- Kod basit ve okunur olsun; gereksiz soyutlama yapma.
- Her adımın sonunda neyi değiştirdiğini ve benim nasıl test edeceğimi 3-5 maddeyle yaz.

## Durum renkleri (cihazdaki RGB LED ile aynı)
| Durum | Renk |
|---|---|
| Bekliyor | gri |
| Uyarılıyor | mavi |
| Bölme açık | sarı |
| Su bekleniyor | turkuaz |
| Tamamlandı | yeşil |
| Kaçırıldı / Engellendi | kırmızı |

## Referans
Tam plan, veri sözleşmesi ve prompt listesi (Prompt 1–14): `Doğrulamalı AI İlaç İstasyonu – Hackathon Planı.pdf`

## Veritabanı (Prompt 2 ile kesinleşti)
- Şema: `supabase/migrations/` altındaki dosyalar sırayla (001 şema, 002 reset_today, 003 tablo yetkileri, 004 register_push, 005 scheduler_tick, 006 cron), sonra `supabase/seed.sql` (tekrar çalıştırılabilir).
- Yeni Supabase projeleri tablolara otomatik yetki vermez: her yeni tablo için `grant` yazılmalı (bkz. 003), yoksa "permission denied".
- Simülatör: `npm run sim -- <senaryo>` (`scripts/simulator.ts`), ESP32 REST çağrılarının başvuru kodu.
- Demo hesapları: `ayse.demo@example.com` (hasta), `mehmet.demo@example.com` (takipçi), şifre `Demo1234!`.
- `dose_instances` yalnızca `events` trigger'ıyla değişir; uygulama doz durumunu yazmaz.
- **Cihaz sözleşmesine eklemeler (ESP32 ve simülatör uymalı):**
  - Her REST isteğinde `x-device-id: istasyon-01` başlığı gönderilir; anon rolün RLS'i "kendi cihazını" buna göre belirler.
  - `events` INSERT'te `Prefer: return=minimal` (varsayılan) kullanılır; anon olayları geri okuyamaz.
  - İlaç programı `POST /rest/v1/rpc/device_schedule` `{"p_device_id":"istasyon-01"}` ile okunur (`slot, label, drug_name, dose_time "HH:MM", active`).
  - ESP32 `devices` satırında yalnızca `last_seen, state, current_slot, rssi, demo_mode`; `commands`'ta yalnızca `status` alanını değiştirebilir.

## Bildirimler (Prompt 7 ile kesinleşti)
- Edge Function `supabase/functions/send-push/index.ts`: bağımlılıksız, tek dosya (Web Push WebCrypto ile). Diğer fonksiyonlar service role anahtarıyla `POST /functions/v1/send-push {user_ids,title,body,url,tag}` çağırır. Verify JWT kapalı deploy edilir.
- VAPID: `npm run vapid` → gizli anahtar `supabase/functions/.env` (git dışı, Supabase secret), açık anahtar `.env` `VITE_VAPID_PUBLIC_KEY`. Ayrıntı README'de.
- Abonelik kaydı `register_push` RPC ile (aynı telefonda hesap değişince devralır); çıkışta bu cihazın aboneliği silinir.

## Zamanlayıcı (Prompt 8 ile kesinleşti)
- `scheduler_tick(p_now)` (005) tüm kararları verir ve `notify_once` ile tekrarı engeller; idempotent, yalnızca service_role çağırır. Zamanı parametreyle verilerek test edilir.
- Sunucu "kaçırıldı"yı `dose_instances`'a yazmaz: `payload.source = 'server'` olan `DOSE_MISSED` olayı ekler (cihaz çevrimiçiyse 1 dk pay verir).
- `dose-scheduler` Edge Function'ı kimlik istemez (idempotent), `--no-verify-jwt` ile deploy edilir; bildirimleri `send-push`'a service role ile iletir.
- `medications` değişince trigger cihaza `SYNC_SCHEDULE` komutu bırakır (bekleyen varsa eklemez).
- Bildirim türleri (`notifications_log.kind`): dose_due, dose_reminder, missed, device_offline.
