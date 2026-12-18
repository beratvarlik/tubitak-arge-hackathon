# HANDOFF — Doğrulamalı AI İlaç İstasyonu (web uygulaması)

Son güncelleme: 2026-12-18 (TR saati ~12:40). Bu dosya, işi devralan geliştirici/yapay zekâ içindir.
Önce **`CLAUDE.md`**'yi okuyun: proje kuralları (Türkçe arayüz, durum renkleri, "doz durumunun tek kaynağı cihaz olayları",
her ekranda yükleniyor/boş/hata/çevrimdışı durumu, her adım sonunda 3-5 maddelik test listesi) oradadır.
Tam plan ve Prompt 1–14 metinleri: `Doğrulamalı AI İlaç İstasyonu – Hackathon Planı.pdf`.

---

## 1. Projenin amacı

Hackathon prototipi. ESP32 tabanlı döner ilaç dağıtıcı (RFID, TCRT5000 IR ile "ilaç alındı", su seviyesi ile
"suyla içildi", buzzer + RGB LED) ve onunla senkron çalışan bir web uygulaması (PWA).

- **Hasta:** ilaç saatinde telefona push bildirimi gelir (cihaz da aynı dakikada öter), bugünkü dozları canlı görür.
- **Takipçi** (oğlu/kızı, doktoru…): hastayı canlı izler; kaçırılan doz, çift doz, tanınmayan kart, cihaz çevrimdışı
  durumlarında bildirim alır; geçmişi ve AI risk raporunu görür.

ESP32 her adımı Supabase `events` tablosuna REST ile yazar, `commands`'ı 2 sn'de bir okur, `devices` satırını 10 sn'de bir günceller.
Cihaz yokken her şey `scripts/simulator.ts` ile test edilir (ESP32 REST çağrılarının başvuru kodu).

## 2. Teknolojiler

- Vite 8 + React 19 + TypeScript (`tsc --noEmit`), React Router 7 (`react-router`'dan import), Tailwind CSS 3.4
- `@supabase/supabase-js` 2: Auth (e-posta/şifre), Postgres + RLS, Realtime, RPC, Edge Functions (Deno), pg_cron, pg_net
- Web Push (VAPID), PWA (manifest + `public/sw.js`, önbellek YOK — bilerek)
- lucide-react (ikonlar), date-fns (`tr`), recharts ve qrcode.react (kurulu, henüz kullanılmadı: Prompt 11/13)
- Dev: tsx (simülatör), web-push (yalnızca `npm run vapid` ve test için)
- Yayın: Vercel (GitHub `main`'e her push otomatik yayınlanır)

## 3. Canlı ortam

| Ne | Nerede |
|---|---|
| Uygulama | https://tubitak-arge-hackathon.vercel.app |
| Kod | https://github.com/beratvarlik/tubitak-arge-hackathon (`main`) |
| Supabase | URL `.env` içinde (`VITE_SUPABASE_URL`); proje ref'i `006_cron.sql`'de de geçer |
| Edge Functions | `send-push`, `dose-scheduler` (ikisi de `--no-verify-jwt` ile deploy edildi) |
| Supabase secret'ları | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (değerler yerelde `supabase/functions/.env`, git dışı) |
| Vercel env | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`, `VITE_DEMO=true` |
| pg_cron | `dose-scheduler` görevi, her dakika (`select * from cron.job;`) |

Demo hesapları (şifre `Demo1234!`): `ayse.demo@example.com` (hasta, Ayşe Yılmaz, 1954),
`mehmet.demo@example.com` (takipçi, Mehmet Yılmaz, ilişki "Oğlu/Kızı"). Cihaz: `istasyon-01`.
İlaçlar: Sabah 08:00 Metformin 500 mg, Öğle 13:00 Ramipril 5 mg, Akşam 20:00 Atorvastatin 20 mg.

**Gizli bilgiler:** `.env` ve `supabase/functions/.env` git'e girmez. Gizli/service_role anahtarı asla `VITE_` değişkenine
konmaz. Anon anahtar yeni tip **publishable** anahtardır (`sb_publishable_…`, JWT değil → yalnızca `apikey` başlığında gönderilir).

## 4. Klasör yapısı ve önemli dosyalar

```
CLAUDE.md                 Proje kuralları ve kesinleşmiş kararlar (önce bunu okuyun)
README.md                 Kurulum, VAPID, Edge Function deploy, iPhone testi
HANDOFF.md                Bu dosya
vercel.json               SPA yönlendirmesi + sw.js no-cache (regex'te nokta için [.] kullanılır, \. JSON'u bozar)
public/sw.js              push → showNotification(tag = dose_key), notificationclick → postMessage ile yönlendirme
public/manifest.webmanifest, public/icons/   (ikonlar: npm run icons)
scripts/simulator.ts      ESP32 simülatörü (aşağıda)
scripts/make-vapid.mjs    VAPID anahtarı üretir (npm run vapid)
supabase/migrations/      001…006 (sırayla çalıştırılır)
supabase/seed.sql         Demo verisi, tekrar çalıştırılabilir (14 gün geçmiş, payload.simulated = true)
supabase/functions/send-push/index.ts      Bağımlılıksız Web Push (WebCrypto ile RFC 8291 + VAPID)
supabase/functions/dose-scheduler/index.ts scheduler_tick() RPC → dönen bildirimleri send-push'a iletir
src/
  main.tsx, App.tsx       Router; App.tsx sw'den gelen 'navigate' mesajını dinler
  lib/supabase.ts         İstemci, DEMO_MODE
  lib/auth.tsx            Oturum + profil, signIn/signUp/signOut (çıkışta bu cihazın push aboneliğini siler), setRole
  lib/guards.tsx          RequireAuth, RequireRole, HomeRedirect
  lib/patientToday.tsx    Hastanın bugünkü verisi + Realtime (events, dose_instances, devices); hasta VE takipçi kullanır
  lib/doseView.ts         buildDoseViews (ilaç + doz satırı → görünüm), pickNow (büyük kart durumu; önce devices.state)
  lib/eventText.ts        Olay → Türkçe cümle (hasta/takipçi bakışı), CRITICAL_EVENTS
  lib/caregiverPatients.ts Takipçinin hastaları (care_links + cihaz son sinyali)
  lib/push.ts             İzin, abonelik (register_push RPC), iOS algılama, test bildirimi
  lib/time.ts             Europe/Istanbul gün/saat yardımcıları, withLocative ("08:12'de", "11:36'da")
  lib/status.ts           Durum → etiket/ikon/renk (LED renkleriyle aynı)
  layouts/AppShell.tsx    Ortak kabuk: masaüstü 3 sütun (menü | içerik | sağ panel), telefonda alt sekmeler; demoMode etiketi
  layouts/PatientLayout.tsx, CaregiverLayout.tsx (hasta seçici, ?hasta=<id>, kritik olay bandı + toast + ses)
  layouts/EventFeed.tsx   Canlı olay akışı (sağ panel / Olaylar sekmesi)
  pages/hasta/Bugun.tsx   Hasta ana ekranı (Prompt 5)
  pages/takipci/Bugun.tsx, DoseSteps.tsx, Olaylar.tsx  Takipçi paneli (Prompt 6)
  pages/Ayarlar.tsx + NotificationSettings.tsx  Bildirim izni, iPhone rehberi, test bildirimi (Prompt 7)
  pages/Giris.tsx, RolSec.tsx, Davet.tsx (iskelet), Sunum.tsx (iskelet), Placeholder.tsx, NotFound.tsx
  ui/                     Button, Card, StatusBadge, DoseRow, EventItem, EmptyState, Spinner, OnlineBadge, Toast, Band, NowCard
```

## 5. Supabase tabloları (özet; ayrıntı `001_init.sql`)

| Tablo | Amaç / not |
|---|---|
| `profiles` | id = auth.users.id, `full_name`, `birth_year`, `role` (patient/caregiver). `handle_new_user` trigger'ı oluşturur |
| `devices` | `id` ('istasyon-01'), `patient_id`, `last_seen`, `state`, `current_slot`, `rssi`, `demo_mode` |
| `medications` | hasta + `slot` (benzersiz), `label`, `drug_name`, `dose_time`, `active`. Değişince trigger cihaza `SYNC_SCHEDULE` bırakır |
| `dose_instances` | `dose_key` ('YYYY-MM-DD_slotN'), `status` (pending/alerting/dispensed/taken/completed/missed), `taken_at`, `water_confirmed`, `delay_min`. **Yalnızca `events` trigger'ı yazar** |
| `events` | Cihaz olayları: REMINDER_STARTED, RFID_OK, RFID_DENIED, COMPARTMENT_OPENED, PILL_TAKEN, PILL_NOT_TAKEN, WATER_CONFIRMED, DOSE_COMPLETED, DOSE_MISSED, DOUBLE_DOSE_BLOCKED. `patient_id` trigger ile dolar |
| `commands` | DISPENSE_NOW, SYNC_SCHEDULE, SET_DEMO_MODE, RESET_TODAY; `status` pending/done |
| `care_links` | hasta ↔ takipçi, `relation`, bildirim tercihleri `notify_missed/double/unknown_card/offline` |
| `invites` | 6 haneli davet kodu (Prompt 11'de kullanılacak) |
| `push_subscriptions` | `endpoint` benzersiz, `p256dh`, `auth`. Kayıt `register_push` RPC ile |
| `notifications_log` | Tekrar engeli: unique (`user_id`, `kind`, `dose_key`). kind: dose_due, dose_reminder, missed, device_offline |

Önemli fonksiyonlar: `request_device_id()` (x-device-id başlığı), `can_view_patient(uuid)`, `events_apply_to_dose`
(durum sıralaması: pending0 < alerting1 < dispensed2 < taken3 < missed4 < completed5; düşük sıra geri almaz),
`device_schedule(p_device_id)`, `reset_today(p_device_id)`, `register_push(...)`, `scheduler_tick(p_now)`, `notify_once(...)`.

**Cihaz sözleşmesi (ESP32 uymalı, CLAUDE.md'de de var):** her istekte `x-device-id: istasyon-01`; events INSERT
`Prefer: return=minimal`; program `POST /rest/v1/rpc/device_schedule {"p_device_id":"istasyon-01"}`; cihaz `devices`'ta yalnızca
`last_seen, state, current_slot, rssi, demo_mode`, `commands`'ta yalnızca `status` değiştirebilir.

**Yeni tablo eklerken:** yeni Supabase projeleri otomatik yetki vermez → `grant` yazın (bkz. `003_grants.sql`), yoksa "permission denied".

## 6. Tamamlananlar (Prompt 0–8)

| Prompt | Durum |
|---|---|
| 0 Proje bağlamı → CLAUDE.md | ✅ |
| 1 İskelet, tasarım sistemi, PWA | ✅ (390 px ve 1440 px) |
| 2 Veritabanı, RLS, seed | ✅ 001–003; PGlite testleri geçti |
| 3 Giriş, rol seçimi, yönlendirme | ✅ |
| 4 Simülatör + uçtan uca zincir | ✅ gerçek Supabase'de doğrulandı |
| 5 Hasta ana ekranı (Realtime) | ✅ kart mavi→sarı→turkuaz→yeşil, yenilemesiz |
| 6 Takipçi paneli | ✅ olaylar 0,23–0,52 sn'de panelde; yetkisiz kartta kırmızı bant + toast + ses |
| 7 Web Push (iOS) | ✅ iPhone'da test bildirimi geldi (kullanıcı doğruladı) |
| 8 İlaç saati bildirimi + kaçırma takibi | ✅ canlıda; ilk cron çalışması 12:31'de başarılı (Sabah dozu missed, Mehmet'e 2 bildirim üretildi). **Telefonda "Bitti sayılır" testi henüz yapılmadı** (bkz. §8) |

## 7. Yarım kalanlar

- **Prompt 8 telefon testi:** demo modunda "saati 2 dk sonraya al → Ayşe'ye bildirim + cihaz öter → almayınca 2-3 dk sonra Mehmet'e bildirim" akışı gerçek telefonda denenmedi. Adımlar README'de ve aşağıda.
- **Şu an kayıtlı push aboneliği yok** (iPhone testinden sonra kapatılmış). Telefonda Ayarlar → Bildirimleri aç yeniden yapılmalı.
- Yer tutucu sayfalar: `/hasta/program` (Prompt 10), `/hasta/takipciler` (Prompt 11), `/takipci/gecmis` (Prompt 13), `/sunum` ve `/davet/:kod` iskelet.
- Takipçinin bildirim tercihleri arayüzü yok (care_links kolonları hazır; Prompt 11).

## 8. Bilinen hatalar / sınırlamalar

1. **`dose_key` global benzersiz** ('2026-12-18_slot1'): birden fazla hasta aynı gün aynı bölmeyi kullanırsa çakışır. Demo tek hasta olduğu için sorun değil; çözüm: anahtara device/patient eklemek ya da unique'i (patient_id, dose_key) yapmak.
2. **Seed tutarsızlığı:** son 3 akşamın 90–140 dk gecikmesi, cihazın 30 dk "kaçırıldı" süresinden uzun (Prompt 13 raporu bu bulguyu istediği için bilerek böyle).
3. **`reset_today` `notifications_log`'u silmez:** sıfırlamadan sonra saati geçmiş dozlar zamanlayıcı tarafından ~1 dk içinde yeniden "missed" yapılır, ama bildirim tekrar gitmez.
4. **Bildirim kaydı push'tan önce düşer:** abonelik yokken üretilen bildirim "gönderilmiş" sayılır, sonradan abone olunca tekrar gelmez (bugün Mehmet'in "missed" ve "device_offline" kayıtları böyle tüketildi).
5. **Arayüzdeki uyarı penceresi** (`doseView.ts` ALERT_WINDOW_MS = 30 dk) demo modunu bilmez; demo modunda kart 2 dk yerine 30 dk mavi kalabilir (sunucu missed yazınca düzelir).
6. **Simülatördeki gecikme** uyarının başladığı andan hesaplanır; gerçek ESP32 planlanan doz saatinden hesaplamalı.
7. **`dose-scheduler` kimlik istemez** (idempotent olduğu için bilinçli; fazladan çağrı yalnızca erken tick yapar).
8. SQL'de `lower(label)` Türkçe "İ" için yanlış küçültebilir (mevcut etiketlerde sorun yok).
9. Supabase Auth'ta **"Confirm email" açık olabilir** (kayıtta e-posta onayı ister). Authentication → Sign In / Providers → Email'den kapatın; Site URL'yi Vercel adresi yapın (Prompt 14).
10. **Bu geliştirme makinesine özgü:**
    - Vercel CLI giriş yapamıyor (bilgisayar adındaki "ı" → ByteString hatası); Vercel MCP'nin "comusdsc" kapsamına yetkisi yok → Vercel ayarları panodan yapılmalı.
    - Supabase CLI çalışıyor (`npx supabase login` kullanıcı terminalinden yapıldı). Ajan modunda değişiklik komutları `--yes` ister; salt-okunur sorgular: `npx supabase db query --remote=<ref> --read-only -f dosya.sql`.
    - Arka planda başlatılıp durdurulan simülatör yetim `node` süreçleri bırakabiliyor: `Get-CimInstance Win32_Process -Filter "Name='node.exe'" | ? CommandLine -match simulator` ile kontrol edin.
    - Vite dev sunucusu, dosya yazılırken boş hâlini önbelleğe alabiliyor → dosyaya `touch` veya sayfayı yenileyin.

## 9. Sıradaki adımlar

1. **Prompt 8 telefon testini tamamlayın** (README "İlaç saati bildirimi" + şu adımlar): `npm run sim -- --demo` → Ayşe ve Mehmet telefonlarda bildirimleri açsın → Supabase Table Editor'da Akşam `dose_time`'ı 2 dk sonrası yap → aynı dakikada cihaz ALERTING + Ayşe'ye "İlaç zamanı" → `k`'ya basmayın → Mehmet'e "Ayşe akşam ilacını almadı". Sonra saati 20:00'e geri alın, `npm run sim -- --demo-kapat`.
2. **Prompt 9 — Takipçiye anlık uyarılar:** `events` INSERT'te trigger + pg_net (ya da Database Webhook) → yeni Edge Function `caregiver-alerts` → `send-push` (service role). Kurallar: DOSE_MISSED, DOUBLE_DOSE_BLOCKED, RFID_DENIED, PILL_NOT_TAKEN; DOSE_COMPLETED'e bildirim yok; `care_links.notify_*` tercihleri; `payload.simulated = true` olanlara bildirim yok; tekrar engeli `notify_once` (DOSE_MISSED için kind `missed` kullanın ki zamanlayıcıyla çift gönderim olmasın); url `/takipci?hasta=<id>`; metinler `src/lib/eventText.ts` takipçi bakışıyla aynı olsun. Bitti: `npm run sim -- yetkisiz-kart` → Mehmet'in iPhone'una 5 sn içinde bildirim.
3. **Prompt 10 — Program ve cihaz eşleme:** `/hasta/program` (5 bölme kartı, büyük saat seçici); kaydetme → `medications` (trigger zaten SYNC_SCHEDULE ekliyor; son komutu Realtime ile izleyip "Cihaza aktarıldı"/15 sn'de "Cihaz yanıt vermiyor"); `/hasta/cihaz` eşleme; takipçi programı salt okunur görür.
4. **Prompt 11 — Davet:** 6 haneli kod + `/davet/KOD` + QR (qrcode.react), 24 saat geçerli, `navigator.share`; kodu kullanma RPC'si (security definer, care_links oluşturur); takipçi bildirim tercihleri.
5. **Prompt 12 — /sunum:** 1440×900, üç sütun (iPhone çerçevesinde hasta ekranı, takipçi özeti, LCD/LED görünümlü cihaz kartı), kayan bildirim, demo çubuğu (DISPENSE_NOW, SET_DEMO_MODE, `reset_today` RPC, test bildirimi), kısayollar D/R/F.
6. **Prompt 13 — Geçmiş + AI risk raporu:** 14 günlük grafikler (recharts), Edge Function `risk-report` (istatistik kodla, risk kuralla, LLM yalnızca JSON'dan 4-6 cümle; hata olursa şablon rapor). LLM anahtarı Supabase secret'ında.
7. **Prompt 14 — Son kontrol:** tüm durumlar, erişilebilirlik (48 px, yalnızca renkle anlatım yok), Supabase Auth Site URL, README'ye ESP32 ekibi bilgisi, uçtan uca test listesi.

## 10. Çalıştırma komutları

```bash
npm install
npm run dev            # Vite (--host), http://localhost:5173  (.env gerekli; .env.example'a bakın)
npm run build          # tsc + vite build → dist/
npm run preview        # derlenmiş sürümü yerelde sun
npx tsc -p scripts     # simülatör tür denetimi

# Simülatör (gerçek ESP32 ile aynı REST çağrıları)
npm run sim                              # cihaz gibi çalış: heartbeat, komutlar, ilaç saatinde öt + kart bekle (k / y tuşları)
npm run sim -- normal --slot 2           # tam doz akışı (mavi → sarı → turkuaz → yeşil)
npm run sim -- cift-doz --slot 2 --once  # DOUBLE_DOSE_BLOCKED
npm run sim -- yetkisiz-kart --once      # RFID_DENIED, sonra doğru kart
npm run sim -- ilac-alinmadi --once      # PILL_NOT_TAKEN
npm run sim -- kacirildi --once          # DOSE_MISSED
npm run sim -- saat --slot 3             # şimdi öt ve kart bekle
npm run sim -- sifirla --once            # bugünü sıfırla (reset_today RPC + cihaz hafızası)
npm run sim -- --demo | --demo-kapat     # demo modu (hatırlatma 1 dk, kaçırma 2 dk)

npm run vapid          # VAPID anahtarları (bir kez; değiştirmek tüm abonelikleri geçersiz kılar)
npm run icons          # PWA ikonlarını üret

# Supabase (CLI girişi yapılmış olmalı)
npx supabase functions deploy <ad> --no-verify-jwt --use-api --remote=<ref>
npx supabase secrets set --env-file supabase/functions/.env --remote=<ref>
npx supabase db query --remote=<ref> -f supabase/migrations/00X_….sql
```

Veritabanını sıfırdan kurmak: SQL Editor'da `001` → `006`, sonra `seed.sql` (006'dan önce `dose-scheduler` deploy edilmeli).
Yerel SQL testleri PGlite ile yapıldı (repo dışında bir geçici klasörde; gerekirse `@electric-sql/pglite` ile yeniden kurun:
Supabase rolleri/auth şeması taklit edilip `alter default privileges … revoke` ile yeni proje davranışı canlandırılıyordu).
