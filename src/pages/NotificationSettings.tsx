import { useCallback, useEffect, useState } from 'react'
import { BellOff, BellRing, CircleCheck, Plus, Send, Share, Smartphone, TriangleAlert } from 'lucide-react'
import { Button, Spinner, useToast } from '../ui'
import { useAuth, homePath } from '../lib/auth'
import { disablePush, enablePush, getPushState, iosVersion, isIOS, sendTestPush, type PushState } from '../lib/push'

/** Ayarlar → Bildirimler: izin, iPhone kurulum rehberi, test bildirimi */
export function NotificationSettings() {
  const { profile } = useAuth()
  const toast = useToast()
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState<'enable' | 'test' | 'disable' | null>(null)
  const big = profile?.role === 'patient' ? 'lg' : 'md'

  const refresh = useCallback(() => {
    getPushState()
      .then(setState)
      .catch(() => setState('unsupported'))
  }, [])
  useEffect(refresh, [refresh])

  const enable = async () => {
    setBusy('enable')
    try {
      const s = await enablePush()
      setState(s)
      if (s === 'on') toast({ title: 'Bildirimler açıldı', tone: 'success' })
    } catch (e) {
      console.error(e)
      toast({ title: 'Bildirimler açılamadı', description: 'Lütfen tekrar deneyin.', tone: 'danger' })
    } finally {
      setBusy(null)
    }
  }

  const test = async () => {
    setBusy('test')
    try {
      const r = await sendTestPush(homePath(profile))
      if (r.sent > 0) toast({ title: 'Test bildirimi gönderildi', description: 'Birkaç saniye içinde gelmeli.', tone: 'success' })
      else if (r.removed > 0) {
        toast({ title: 'Abonelik süresi dolmuş', description: 'Bildirimleri yeniden açın.', tone: 'danger' })
        setState('off')
      } else toast({ title: 'Gönderilemedi', description: r.errors?.[0] ?? 'Bu hesaba kayıtlı cihaz yok.', tone: 'danger' })
    } catch (e) {
      console.error(e)
      toast({ title: 'Test bildirimi gönderilemedi', description: 'Sunucu fonksiyonu (send-push) yanıt vermedi.', tone: 'danger' })
    } finally {
      setBusy(null)
    }
  }

  const disable = async () => {
    setBusy('disable')
    try {
      await disablePush()
      setState('off')
    } finally {
      setBusy(null)
    }
  }

  if (state === null) return <Spinner />

  return (
    <div className="space-y-4 p-4 lg:p-5" id="bildirimler">
      {state === 'on' && (
        <>
          <Status icon={<CircleCheck className="size-6 text-status-done" />} title="Bildirimler açık">
            {profile?.role === 'patient'
              ? 'İlaç saatinde bu telefona bildirim gelecek.'
              : 'Kaçırılan doz, çift doz denemesi, tanınmayan kart ve istasyon bağlantısı kopunca bu cihaza bildirim gelecek.'}
          </Status>
          <div className="flex flex-wrap gap-2">
            <Button size={big} icon={<Send className="size-5" />} loading={busy === 'test'} onClick={test}>
              Test bildirimi gönder
            </Button>
            <Button size={big} variant="ghost" loading={busy === 'disable'} onClick={disable}>
              Bu cihazda kapat
            </Button>
          </div>
        </>
      )}

      {state === 'off' && (
        <>
          <Status icon={<BellRing className="size-6 text-accent" />} title="Bildirimler kapalı">
            {profile?.role === 'patient'
              ? 'İlaç saatinde haber verebilmemiz için bildirimleri açın.'
              : 'Bir sorun olduğunda hemen haber alabilmeniz için bildirimleri açın.'}
          </Status>
          <Button size={big} block icon={<BellRing className="size-5" />} loading={busy === 'enable'} onClick={enable}>
            Bildirimleri aç
          </Button>
        </>
      )}

      {state === 'denied' && (
        <Status icon={<BellOff className="size-6 text-status-danger" />} title="Bildirim izni reddedilmiş">
          {isIOS
            ? 'iPhone Ayarlar → Bildirimler → İlaç İstasyonu bölümünden “Bildirimlere İzin Ver”i açın, sonra bu sayfaya dönün.'
            : 'Tarayıcının adres çubuğundaki kilit simgesine dokunup bildirim iznini “İzin ver” yapın, sonra sayfayı yenileyin.'}
        </Status>
      )}

      {state === 'ios-install' && <IosInstallGuide />}

      {state === 'ios-old' && (
        <Status icon={<TriangleAlert className="size-6 text-status-open-ink" />} title="iOS sürümü eski">
          iPhone'da bildirimler için iOS 16.4 veya üstü gerekiyor (sizinki {iosVersion?.major}.{iosVersion?.minor}). Ayarlar →
          Genel → Yazılım Güncelleme'den güncelleyin. O zamana kadar ilaç saatini istasyonun sesi ve ışığı bildirir.
        </Status>
      )}

      {state === 'unsupported' && (
        <Status icon={<BellOff className="size-6 text-ink-muted" />} title="Bu tarayıcı bildirim desteklemiyor">
          Güncel Chrome, Edge, Firefox veya iPhone'da Ana Ekrana eklenmiş uygulamayı kullanın.
        </Status>
      )}

      {state === 'no-key' && (
        <Status icon={<TriangleAlert className="size-6 text-status-open-ink" />} title="Bildirim anahtarı eksik">
          Geliştirici notu: .env içine VITE_VAPID_PUBLIC_KEY eklenmeli (npm run vapid).
        </Status>
      )}
    </div>
  )
}

function Status({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="shrink-0 pt-0.5">{icon}</span>
      <div>
        <p className="font-semibold">{title}</p>
        <p className="text-ink-muted">{children}</p>
      </div>
    </div>
  )
}

/** iPhone Safari'de açıldıysa: Ana Ekrana ekleme rehberi */
export function IosInstallGuide() {
  const steps = [
    { icon: Share, text: <>Safari'nin altındaki <b>Paylaş</b> düğmesine dokunun.</> },
    { icon: Plus, text: <>Listeden <b>Ana Ekrana Ekle</b>'yi seçin, sonra <b>Ekle</b>'ye dokunun.</> },
    { icon: Smartphone, text: <>Safari'yi kapatın, <b>Ana Ekrandaki İlaç</b> simgesinden uygulamayı açın.</> },
    { icon: BellRing, text: <>Ayarlar'a gelip <b>Bildirimleri aç</b>'a dokunun ve izin verin.</> },
  ]
  return (
    <div>
      <p className="font-semibold">iPhone'da bildirim almak için uygulamayı Ana Ekrana ekleyin</p>
      <p className="text-ink-muted">Apple, bildirimlere yalnızca Ana Ekrandan açılan uygulamalarda izin veriyor.</p>
      <ol className="mt-3 space-y-2">
        {steps.map((s, i) => (
          <li key={i} className="flex items-center gap-3 rounded-xl bg-canvas p-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-white font-bold">{i + 1}</span>
            <s.icon className="size-6 shrink-0 text-accent" aria-hidden />
            <span>{s.text}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
