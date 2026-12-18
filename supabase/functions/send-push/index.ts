// Supabase Edge Function: send-push
// POST { user_ids?: string[], title: string, body: string, url?: string, tag?: string }
//  - Kullanıcı oturumuyla çağrılırsa yalnızca kendisine gönderir ("Test bildirimi").
//  - Service role anahtarıyla çağrılırsa (diğer fonksiyonlar, Prompt 8-9) istenen kullanıcılara gönderir.
//  - 404/410 dönen (süresi dolmuş) abonelikleri siler.
// Bağımlılık yok: Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID) WebCrypto ile yazıldı;
// Deno'da ve Node 20+'da aynen çalışır. Panodaki editöre tek dosya olarak yapıştırılabilir.
//
// Secret'lar: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (npx web-push generate-vapid-keys), VAPID_SUBJECT (mailto:...)
// Supabase otomatik verir: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

// deno-lint-ignore no-explicit-any
const env = (k: string): string | undefined => (globalThis as any).Deno?.env.get(k)

// ---------------------------------------------------------------------------
// base64url ve bayt yardımcıları
// ---------------------------------------------------------------------------
const enc = new TextEncoder()

export function b64urlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(b64)
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

export function bytesToB64url(b: Uint8Array): string {
  let bin = ''
  for (const x of b) bin += String.fromCharCode(x)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let i = 0
  for (const p of parts) {
    out.set(p, i)
    i += p.length
  }
  return out
}

async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data))
}

// ---------------------------------------------------------------------------
// VAPID (RFC 8292): ES256 imzalı JWT
// ---------------------------------------------------------------------------
export type Vapid = { publicKey: string; privateKey: string; subject: string }

async function importVapidPrivateKey(v: Vapid): Promise<CryptoKey> {
  const pub = b64urlToBytes(v.publicKey) // 0x04 || x(32) || y(32)
  const jwk: JsonWebKey = {
    kty: 'EC',
    crv: 'P-256',
    x: bytesToB64url(pub.slice(1, 33)),
    y: bytesToB64url(pub.slice(33, 65)),
    d: v.privateKey,
    ext: false,
  }
  return crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
}

export async function vapidAuthorization(endpoint: string, v: Vapid): Promise<string> {
  const aud = new URL(endpoint).origin
  const header = bytesToB64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = bytesToB64url(
    enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: v.subject })),
  )
  const unsigned = `${header}.${claims}`
  const key = await importVapidPrivateKey(v)
  // WebCrypto ECDSA imzası zaten JWS'in istediği r||s (64 bayt) biçiminde
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(unsigned)))
  return `vapid t=${unsigned}.${bytesToB64url(sig)}, k=${v.publicKey}`
}

// ---------------------------------------------------------------------------
// İçerik şifreleme (RFC 8291 + RFC 8188, aes128gcm, tek kayıt)
// ---------------------------------------------------------------------------
export async function encryptPayload(
  payload: Uint8Array,
  p256dh: string,
  authSecret: string,
  salt: Uint8Array = crypto.getRandomValues(new Uint8Array(16)),
): Promise<Uint8Array> {
  const uaPublic = b64urlToBytes(p256dh)
  const auth = b64urlToBytes(authSecret)

  // Sunucunun tek kullanımlık anahtar çifti
  const local = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey))
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256))

  // IKM = HKDF(auth, ecdh, "WebPush: info\0" || ua_public || as_public, 32)
  const prkKey = await hmac(auth, ecdhSecret)
  const keyInfo = concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1]))
  const ikm = await hmac(prkKey, keyInfo)

  // CEK ve nonce
  const prk = await hmac(salt, ikm)
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16)
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12)

  // Tek ve son kayıt: içerik || 0x02
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, concat(payload, new Uint8Array([2]))),
  )

  // Başlık: salt(16) || rs(4) || idlen(1) || keyid(as_public, 65)
  const rs = new Uint8Array([0, 0, 0x10, 0]) // 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher)
}

export type Subscription = { endpoint: string; p256dh: string; auth: string }

/** Tek aboneliğe gönderir; push servisinin HTTP durum kodunu döndürür. */
export async function sendWebPush(sub: Subscription, payload: object, v: Vapid, opts: { ttl?: number; urgency?: string } = {}) {
  const body = await encryptPayload(enc.encode(JSON.stringify(payload)), sub.p256dh, sub.auth)
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuthorization(sub.endpoint, v),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(opts.ttl ?? 3600),
      Urgency: opts.urgency ?? 'high',
    },
    body,
  })
  const text = res.ok ? '' : await res.text().catch(() => '')
  return { status: res.status, error: text.slice(0, 200) }
}

// ---------------------------------------------------------------------------
// HTTP uç noktası
// ---------------------------------------------------------------------------
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

/** Supabase REST'e service role ile istek (yeni sb_secret anahtarı JWT değildir: yalnızca apikey başlığı) */
function adminHeaders(key: string): Record<string, string> {
  const h: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' }
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`
  return h
}

async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Yalnızca POST' }, 405)

  const url = env('SUPABASE_URL')!
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY')!
  const vapid: Vapid = {
    publicKey: env('VAPID_PUBLIC_KEY') ?? '',
    privateKey: env('VAPID_PRIVATE_KEY') ?? '',
    subject: env('VAPID_SUBJECT') ?? 'mailto:ilac-istasyonu@example.com',
  }
  if (!vapid.publicKey || !vapid.privateKey) return json({ error: 'VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY secret eksik' }, 500)

  let input: { user_ids?: string[]; title?: string; body?: string; url?: string; tag?: string }
  try {
    input = await req.json()
  } catch {
    return json({ error: 'Geçersiz JSON' }, 400)
  }
  if (!input.title) return json({ error: 'title gerekli' }, 400)

  // Kim çağırıyor?
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  let userIds: string[]
  if (token && token === serviceKey) {
    userIds = input.user_ids ?? []
  } else {
    const who = await fetch(`${url}/auth/v1/user`, { headers: { apikey: serviceKey, Authorization: `Bearer ${token}` } })
    if (!who.ok) return json({ error: 'Oturum gerekli' }, 401)
    const me = (await who.json()) as { id: string }
    if (input.user_ids && input.user_ids.some((id) => id !== me.id)) return json({ error: 'Yalnızca kendinize gönderebilirsiniz' }, 403)
    userIds = [me.id]
  }
  if (userIds.length === 0) return json({ sent: 0, removed: 0, failed: 0 })

  const subsRes = await fetch(
    `${url}/rest/v1/push_subscriptions?select=id,user_id,endpoint,p256dh,auth&user_id=in.(${userIds.join(',')})`,
    { headers: adminHeaders(serviceKey) },
  )
  if (!subsRes.ok) return json({ error: 'Abonelikler okunamadı', detail: await subsRes.text() }, 500)
  const subs = (await subsRes.json()) as (Subscription & { id: number; user_id: string })[]

  const payload = { title: input.title, body: input.body ?? '', url: input.url ?? '/', tag: input.tag }
  const results = await Promise.all(
    subs.map(async (s) => {
      try {
        return { id: s.id, ...(await sendWebPush(s, payload, vapid)) }
      } catch (e) {
        return { id: s.id, status: 0, error: String(e).slice(0, 200) }
      }
    }),
  )

  // Süresi dolmuş abonelikleri temizle
  const gone = results.filter((r) => r.status === 404 || r.status === 410).map((r) => r.id)
  if (gone.length) {
    await fetch(`${url}/rest/v1/push_subscriptions?id=in.(${gone.join(',')})`, {
      method: 'DELETE',
      headers: adminHeaders(serviceKey),
    })
  }

  const sent = results.filter((r) => r.status >= 200 && r.status < 300).length
  const failed = results.filter((r) => !(r.status >= 200 && r.status < 300) && !gone.includes(r.id))
  if (failed.length) console.error('send-push hataları', failed)
  return json({ sent, removed: gone.length, failed: failed.length, errors: failed.map((f) => `${f.status} ${f.error}`) })
}

// deno-lint-ignore no-explicit-any
;(globalThis as any).Deno?.serve(handler)
