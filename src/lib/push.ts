import { supabase } from './supabase'

/**
 * Web Push (iPhone dahil).
 * iOS kuralları: yalnızca iOS 16.4+, yalnızca Ana Ekrana eklenmiş uygulamada, ve izin isteği
 * mutlaka kullanıcının dokunuşuyla başlamalı (sayfa açılınca otomatik istenemez).
 */
export const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? ''

const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
/** iPadOS 13+ kendini Mac olarak tanıtır; dokunmatik ekrandan anlaşılır */
export const isIOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)

/** "OS 16_1" → { major: 16, minor: 1 } ; bilinmiyorsa null */
export const iosVersion = (() => {
  const m = ua.match(/OS (\d+)[._](\d+)/)
  return isIOS && m ? { major: Number(m[1]), minor: Number(m[2]) } : null
})()

export const iosTooOld = iosVersion !== null && (iosVersion.major < 16 || (iosVersion.major === 16 && iosVersion.minor < 4))

export function isStandalone() {
  return (
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  )
}

export const pushSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && typeof Notification !== 'undefined'

export type PushState =
  | 'ios-install' // iPhone Safari'de: önce Ana Ekrana eklenmeli
  | 'ios-old' // iOS 16.4'ten eski
  | 'unsupported' // tarayıcı desteklemiyor
  | 'no-key' // VITE_VAPID_PUBLIC_KEY eksik
  | 'denied' // kullanıcı reddetti: telefon ayarlarından açılmalı
  | 'off' // izin verilmedi / abone değil
  | 'on' // bu cihaz bildirim alıyor

export async function getPushState(): Promise<PushState> {
  if (iosTooOld) return 'ios-old'
  if (isIOS && !isStandalone()) return 'ios-install'
  if (!pushSupported()) return 'unsupported'
  if (!VAPID_PUBLIC_KEY) return 'no-key'
  if (Notification.permission === 'denied') return 'denied'
  if (Notification.permission !== 'granted') return 'off'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  return sub ? 'on' : 'off'
}

function keyBytes(base64url: string) {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4)
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

/**
 * Butona dokununca çağrılır. Sıra önemli: iOS'ta requestPermission, dokunuştan sonra
 * başka bir await'ten ÖNCE çağrılmalı.
 */
export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off'

  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  // Anahtar değiştiyse eski abonelik geçersizdir
  if (sub && sub.options.applicationServerKey) {
    const current = new Uint8Array(sub.options.applicationServerKey)
    const wanted = keyBytes(VAPID_PUBLIC_KEY)
    if (current.length !== wanted.length || current.some((b, i) => b !== wanted[i])) {
      await sub.unsubscribe()
      sub = null
    }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) })

  const json = sub.toJSON()
  const { error } = await supabase.rpc('register_push', {
    p_endpoint: sub.endpoint,
    p_p256dh: json.keys?.p256dh,
    p_auth: json.keys?.auth,
    p_user_agent: navigator.userAgent.slice(0, 300),
  })
  if (error) throw error
  return 'on'
}

/** Bu cihazda bildirimleri kapat (abonelik ve kayıt silinir). */
export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}

/** Çıkış yaparken: bu telefon artık bu hesabın bildirimlerini almasın (abonelik tarayıcıda kalır). */
export async function forgetThisDevice() {
  try {
    if (!('serviceWorker' in navigator)) return
    const reg = await navigator.serviceWorker.getRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (sub) await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  } catch {
    /* çıkışı engelleme */
  }
}

/** Edge Function send-push ile kendine test bildirimi */
export async function sendTestPush(url: string) {
  const { data, error } = await supabase.functions.invoke<{ sent: number; removed: number; failed: number; errors?: string[] }>(
    'send-push',
    {
      body: {
        title: 'Test bildirimi',
        body: 'Bildirimler çalışıyor. İlaç saatinde size böyle haber vereceğiz.',
        url,
        tag: 'test',
      },
    },
  )
  if (error) throw error
  return data!
}
