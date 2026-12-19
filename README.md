# HapFound

**İlacınız doğru saatte, doğru kişiye, doğrulanarak.**

HapFound, yaşlılar ve düzenli ilaç kullanan hastalar için geliştirilmiş, ESP32 tabanlı bir akıllı ilaç istasyonu ve onunla birlikte çalışan bir web takip uygulamasıdır. İstasyon ilaç saatinde hastayı uyarır. Bölmeyi yalnızca hastanın RFID kartıyla açar ve ilacın gerçekten alındığını doğrular. Hastanın seçtiği yakını (oğlu, doktoru, komşusu) her adımı web uygulamasından canlı izler.

🔗 Canlı demo: https://tubitak-arge-hackathon.vercel.app

> Çanakkale Milli Teknoloji Atölyesi hackathonu için geliştirilmiştir (Aralık 2026).

---

## Problem

Düzenli ilaç kullanan hastalar, özellikle yaşlılar, ilaçlarını almayı unutabiliyor. Bazen "aldım mı, almadım mı?" diye karıştırıp aynı dozu ikinci kez alıyorlar. Basit ilaç kutuları ilacın gerçekten alınıp alınmadığını bilemiyor. Hastanın yakınları da durumu ancak telefonla arayarak öğrenebiliyor.

## Çözüm

| Adım | Ne olur? |
| --- | --- |
| 1. Uyarı | İlaç saati gelince istasyon buzzer ve RGB LED ile öter, hastanın telefonuna bildirim gider. |
| 2. Doğrulama | Hasta RFID kartını okutur. Yalnızca o saatin bölmesi açılır; başka bir kart bölmeyi açmaz. |
| 3. Teslim | Step motorla dönen bölmeli disk, doğru dozu hastaya sunar. Aynı doz ikinci kez istenirse istasyon vermez. |
| 4. Takip | Her adım anında veritabanına düşer. Takipçi web uygulamasından canlı izler, doz kaçırılırsa uyarı alır. |

---

## Özellikler

### Hasta ekranı
- **Bugün:** Sıradaki ilacın adı, dozu ve kalan süresi. Bugünün ilaçları ve her birinin durumu (Bekliyor / Alındı / Kaçırıldı).
- **Uzaktan ilaç verme:** "İlaç Ver" butonu istasyona hemen ilaç vermesi için komut gönderir.
- **İlaç geçmişi:** Her verilen doz, nereden tetiklendiğiyle birlikte (RFID Kart veya Uygulama) canlı listelenir.
- **Takipçilerim:** Hastayı takip eden kişiler ve yakınlıkları. Yeni takipçi davet etme.
- **Ayarlar:** Hesap bilgileri ve bildirim izinleri (web push).
- **Uyarılar:** Bildirimler kapalıysa ya da istasyon çevrimdışıysa ekranın üstünde uyarı bandı çıkar.

### Takipçi ekranı
- **Bugün:** Takip edilen kişinin özeti, istasyon durumu ve son görülme zamanı. Bugünkü uyum yüzdesi ve sıradaki ilaç.
- **Zaman çizelgesi:** Her doz için 4 adım: Uyarıldı → Bölme açıldı → İlaç alındı → Su içildi.
- **Canlı olaylar:** Sağ sütunda anlık akış. Kaçırılan dozlar kritik olarak işaretlenir ("Ayşe öğle ilacını almadı").
- **Olaylar** ve **Ayarlar** sayfaları.

### Genel
- E-posta ve şifreyle giriş/kayıt. Hasta ve takipçi için iki ayrı rol.
- Tek tıkla giriş yapılan iki demo hesabı: Ayşe (hasta), Mehmet (takipçi).
- Dozdan belirli bir süre sonra alınmamışsa doz otomatik olarak "kaçırıldı" işaretlenir.
- Duyarlı tasarım. Masaüstünde sol menü, içerik ve canlı olaylar sütunu; telefonda alt sekme çubuğu. iPhone'da Ana Ekrana eklenebilir (PWA).

### Yapım aşamasında
- Hasta: **Program** (ilaç saatlerini düzenleme) ve **Takipçiler** sayfaları
- Takipçi: **Geçmiş** sayfası ve yapay zeka destekli **risk raporu** (ör. "Son 3 gündür akşam ilacı ortalama 2 saat gecikiyor")

---

## ⚠️ Bilinen sorun: ESP32 senkronu

İstasyon ile web uygulaması normalde senkron çalışıyor. RFID ile ya da uygulamadan verilen dozlar 18 Aralık 2026'da canlı olarak kaydedildi. **Şu anda ise ESP32 ile site arasındaki senkron bozuk.** Bu yüzden canlı demoda istasyon "Çevrimdışı" görünüyor ve dozlar kaçırılmış olarak işaretleniyor. Web uygulamasının geri kalanı normal çalışıyor. Düzeltme üzerinde çalışılıyor.

---

## Mimari

```
┌──────────────┐   HTTPS (REST)    ┌──────────────────┐   Realtime    ┌──────────────────┐
│  ESP32       │ ── olay yazar ──▶ │  Supabase        │ ────────────▶ │  Web uygulaması  │
│  istasyon    │ ◀─ komut okur ─── │  Postgres + Auth │ ◀── komut ─── │  (hasta/takipçi) │
└──────────────┘                   └──────────────────┘               └──────────────────┘
```

- **Cihaz → uygulama:** ESP32 her durum değişikliğinde bir olay yazar (uyarı, kart okundu, bölme açıldı, ilaç alındı, doz kaçırıldı…). Ayrıca belirli aralıklarla "hayattayım" sinyali gönderir. Uygulama bu olayları Supabase Realtime ile anında gösterir.
- **Uygulama → cihaz:** Uygulama bir komut yazar (ör. "İlaç Ver"). ESP32 bekleyen komutları birkaç saniyede bir okur, uygular ve tamamlandı olarak işaretler.
- **Tek doğruluk kaynağı:** Bir dozun alınıp alınmadığına cihaz karar verir. Çift doz koruması internet olmadan da çalışır.

## Donanım

| Parça | Görevi |
| --- | --- |
| ESP32 | Ana kontrolcü, Wi-Fi, saat (NTP) |
| 28BYJ-48 step motor + ULN2003 sürücü | Bölmeli ilaç diskini döndürür |
| RC522 RFID okuyucu + kart | Hastayı doğrular |
| TCRT5000 IR sensör | İlacın bölmeden alındığını algılar |
| Su seviyesi sensörü | İlacın suyla içildiğini teyit eder |
| 16×2 I2C LCD | Cihaz üzerindeki mesajlar |
| Buzzer + RGB LED | Sesli ve ışıklı uyarı |
| 3D baskı döner disk | Bölmeli ilaç haznesi |

## Teknoloji

- **Web:** Vite, React, TypeScript, Tailwind CSS, React Router
- **Arka uç:** Supabase (Postgres, Auth, Realtime, Edge Functions)
- **Bildirim:** Web Push (VAPID), PWA
- **Gömülü:** ESP32 (Arduino çatısı), REST üzerinden Supabase
- **Yayın:** Vercel
- **Tasarım:** Bricolage Grotesque ve Figtree fontları; kırmızı (#D92D20) yalnızca marka ve alarm için kullanılır.

---

## Yerelde çalıştırma

```bash
git clone <repo-adresi>
cd <repo-klasoru>
npm install
cp .env.example .env    # Supabase bilgilerini doldurun
npm run dev
```

`.env` içinde en az Supabase proje adresi ve anon anahtarı gerekir (ör. `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`). Web push için VAPID genel anahtarı da eklenir. Kesin değişken adları için repodaki `.env.example` dosyasına bakın.

Veritabanı şeması ve örnek veriler `supabase/` klasöründedir.

## Demo hesapları

Giriş ekranındaki butonlarla şifre girmeden deneyebilirsiniz:

| Hesap | Rol | Ne görürsünüz? |
| --- | --- | --- |
| Ayşe Yılmaz | Hasta | İlaç programı, uzaktan ilaç verme, ilaç geçmişi |
| Mehmet Yılmaz | Takipçi (oğlu) | Uyum yüzdesi, zaman çizelgesi, canlı olaylar |

---

## Ekip

<!-- Takım üyelerini ve rollerini buraya ekleyin -->
| İsim | Rol |
| --- | --- |
| Berat Varlık | Web takip uygulaması |
| … | Gömülü yazılım (ESP32) |
| … | Donanım ve devre |
| … | Mekanik / 3D tasarım |

## Lisans

<!-- Lisans türünü buraya yazın (ör. MIT) -->
