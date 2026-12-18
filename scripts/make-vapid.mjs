// VAPID anahtarları üretir (bir kez).
//  - Gizli anahtar: supabase/functions/.env  (git'e girmez; Supabase secret'larına yüklenir)
//  - Açık anahtar:  .env içindeki VITE_VAPID_PUBLIC_KEY (boşsa doldurulur)
// Anahtarı değiştirmek tüm telefon aboneliklerini geçersiz kılar; dosya varsa üzerine yazmaz.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import webpush from 'web-push'

const secretFile = 'supabase/functions/.env'
let publicKey

if (existsSync(secretFile) && /VAPID_PRIVATE_KEY=./.test(readFileSync(secretFile, 'utf8'))) {
  publicKey = readFileSync(secretFile, 'utf8').match(/VAPID_PUBLIC_KEY=(.+)/)[1].trim()
  console.log(`${secretFile} zaten var; mevcut anahtarlar kullanılıyor.`)
} else {
  const keys = webpush.generateVAPIDKeys()
  publicKey = keys.publicKey
  const subject = process.argv[2] ?? 'mailto:ilac-istasyonu@example.com'
  writeFileSync(
    secretFile,
    `# Supabase Edge Function secret'ları — GİT'E EKLEMEYİN\nVAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}\nVAPID_SUBJECT=${subject}\n`,
  )
  console.log(`Yeni VAPID anahtarları üretildi → ${secretFile}`)
}

if (existsSync('.env')) {
  const env = readFileSync('.env', 'utf8')
  if (/^VITE_VAPID_PUBLIC_KEY=.+$/m.test(env)) {
    const current = env.match(/^VITE_VAPID_PUBLIC_KEY=(.+)$/m)[1].trim()
    console.log(current === publicKey ? '.env: VITE_VAPID_PUBLIC_KEY zaten doğru.' : 'UYARI: .env içindeki VITE_VAPID_PUBLIC_KEY farklı! Elle düzeltin.')
  } else {
    const next = /^VITE_VAPID_PUBLIC_KEY=$/m.test(env)
      ? env.replace(/^VITE_VAPID_PUBLIC_KEY=$/m, `VITE_VAPID_PUBLIC_KEY=${publicKey}`)
      : `${env.replace(/\n?$/, '\n')}VITE_VAPID_PUBLIC_KEY=${publicKey}\n`
    writeFileSync('.env', next)
    console.log('.env: VITE_VAPID_PUBLIC_KEY yazıldı (dev sunucusunu yeniden başlatın).')
  }
}
console.log(`\nVercel'e de ekleyin:  VITE_VAPID_PUBLIC_KEY=${publicKey}`)
