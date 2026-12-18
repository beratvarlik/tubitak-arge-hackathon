// Bağımlılıksız ikon üretici: mor zemin üzerinde beyaz kapsül (hap).
// Çalıştır: npm run icons
import { writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const ACCENT = [0x5b, 0x4b, 0xdb]
const WHITE = [255, 255, 255]
const LIGHT = [0xd9, 0xd4, 0xfa]

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
const png = (size, rgba) => {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8; ihdr[9] = 6 // 8 bit RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ])
}

const clamp01 = (v) => Math.max(0, Math.min(1, v))
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t))

/**
 * @param size piksel
 * @param scale kapsülün ikona oranı (maskable için daha küçük)
 * @param rounded köşeler yuvarlatılsın mı (maskable/apple: hayır, tam dolu)
 */
function draw(size, { scale = 1, rounded = false } = {}) {
  const buf = Buffer.alloc(size * size * 4)
  const c = size / 2
  const half = 0.26 * size * scale // kapsül yarı uzunluğu
  const r = 0.13 * size * scale // kapsül yarıçapı
  const ang = -Math.PI / 4
  const ux = Math.cos(ang), uy = Math.sin(ang)
  const corner = 0.22 * size
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5, py = y + 0.5
      // zemin alfa (yuvarlak köşe)
      let bgA = 1
      if (rounded) {
        const qx = Math.max(Math.abs(px - c) - (c - corner), 0)
        const qy = Math.max(Math.abs(py - c) - (c - corner), 0)
        bgA = clamp01(corner - Math.hypot(qx, qy) + 0.5)
      }
      // kapsül SDF
      const dx = px - c, dy = py - c
      const t = Math.max(-half, Math.min(half, dx * ux + dy * uy))
      const d = Math.hypot(dx - t * ux, dy - t * uy) - r
      const pillA = clamp01(0.5 - d)
      const along = dx * ux + dy * uy
      const pillColor = along < 0 ? WHITE : LIGHT
      // ortadaki ayırma çizgisi
      const seam = clamp01(1.2 - Math.abs(along) / (size * 0.008)) * pillA
      let col = mix(ACCENT, pillColor, pillA)
      col = mix(col, ACCENT, seam * 0.35)
      const i = (y * size + x) * 4
      buf[i] = col[0]; buf[i + 1] = col[1]; buf[i + 2] = col[2]
      buf[i + 3] = Math.round(255 * Math.max(bgA, 0))
    }
  }
  return png(size, buf)
}

mkdirSync('public/icons', { recursive: true })
writeFileSync('public/icons/icon-192.png', draw(192, { rounded: true }))
writeFileSync('public/icons/icon-512.png', draw(512, { rounded: true }))
writeFileSync('public/icons/icon-maskable-512.png', draw(512, { scale: 0.75 }))
writeFileSync('public/icons/apple-touch-icon.png', draw(180)) // iOS kendisi yuvarlatır
writeFileSync(
  'public/icons/favicon.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#5B4BDB"/><g transform="rotate(-45 32 32)"><rect x="15" y="23.5" width="34" height="17" rx="8.5" fill="#D9D4FA"/><path d="M23.5 23.5H32v17h-8.5a8.5 8.5 0 0 1 0-17z" fill="#fff"/></g></svg>`,
)
console.log('İkonlar public/icons altına yazıldı.')
