import { useEffect, useRef, useState } from 'react'
import { BellOff, CircleCheck, CloudOff, Pill, RotateCw, TriangleAlert, UserPlus, Users, WifiOff } from 'lucide-react'
import { Link } from 'react-router'
import { Band, Button, ButtonLink, Card, CardHeader, DoseRow, EmptyState, IlacKayitlariCard, NowCard, Spinner, useToast } from '../../ui'
import { usePatientToday } from '../../lib/patientToday'
import { buildDoseViews, pickNow } from '../../lib/doseView'
import { triggerIlacVer } from '../../lib/esp32'
import { useBrowserOnline, useDeviceOnline, useNow } from '../../lib/hooks'
import { formatDay } from '../../lib/date'

function notificationsGranted() {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted'
}

export default function HastaBugun() {
  const { status, error, reload, meds, doses, events, device, caregivers, day, connection } = usePatientToday()
  const now = useNow(15_000)
  const deviceOnline = useDeviceOnline(device?.last_seen)
  const browserOnline = useBrowserOnline()
  const toast = useToast()

  const [dispenseState, setDispenseState] = useState<'idle' | 'loading' | 'sent' | 'error'>('idle')
  const [dispenseError, setDispenseError] = useState<string | null>(null)
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (resetTimer.current) clearTimeout(resetTimer.current)
    }
  }, [])

  const handleIlacVer = async () => {
    if (resetTimer.current) clearTimeout(resetTimer.current)

    if (!browserOnline) {
      const msg = 'İnternet bağlantısı yok. Bağlantıyı kontrol edip tekrar deneyin.'
      setDispenseState('error')
      setDispenseError(msg)
      toast({ title: 'Komut gönderilemedi', description: msg, tone: 'danger' })
      return
    }

    setDispenseState('loading')
    setDispenseError(null)
    try {
      await triggerIlacVer()
      setDispenseState('sent')
      toast({ title: 'Komut gönderildi', description: 'Cihaza ilaç verme komutu iletildi.', tone: 'success' })
      resetTimer.current = setTimeout(() => {
        setDispenseState((curr) => (curr === 'sent' ? 'idle' : curr))
      }, 5000)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Komut gönderilirken bir hata oluştu.'
      setDispenseState('error')
      setDispenseError(msg)
      toast({ title: 'Komut gönderilemedi', description: msg, tone: 'danger' })
    }
  }

  if (status === 'loading') return <Spinner label="Bugünkü ilaçlarınız yükleniyor…" />
  if (status === 'error')
    return (
      <Card>
        <EmptyState
          icon={CloudOff}
          title="Bilgiler yüklenemedi"
          description={error ?? undefined}
          action={
            <Button icon={<RotateCw className="size-5" />} onClick={reload}>
              Tekrar dene
            </Button>
          }
        />
      </Card>
    )

  const views = buildDoseViews(meds, doses, day, now)
  const nowState = pickNow(views, events, device, deviceOnline, now)

  return (
    <div className="max-w-3xl space-y-4">
      {/* Uyarı bantları */}
      {!browserOnline && (
        <Band tone="gray" icon={<WifiOff className="size-6 shrink-0" />}>
          Telefonunuz internete bağlı değil. Bilgiler bağlantı gelince güncellenecek.
        </Band>
      )}
      {browserOnline && connection === 'reconnecting' && (
        <Band tone="gray" icon={<RotateCw className="size-6 shrink-0 animate-spin" />}>
          Yeniden bağlanıyor…
        </Band>
      )}
      {!notificationsGranted() && (
        <Link to="/hasta/ayarlar" className="block">
          <Band tone="yellow" icon={<BellOff className="size-6 shrink-0" />}>
            İlaç saatinde haber verebilmemiz için <u>bildirimleri açın</u>.
          </Band>
        </Link>
      )}
      {device && !deviceOnline && (
        <Band tone="gray" icon={<WifiOff className="size-6 shrink-0" />}>
          İlaç istasyonu bağlı değil. İstasyonun fişini ve Wi‑Fi bağlantısını kontrol edin.
        </Band>
      )}
      {!device && (
        <Band tone="gray" icon={<WifiOff className="size-6 shrink-0" />}>
          Henüz bir ilaç istasyonu eşlenmedi.
        </Band>
      )}

      <p className="text-ink-muted">{formatDay(new Date(now))}</p>

      <NowCard state={nowState} />

      <Card className="p-5">
        <div className="mb-4">
          <h2 className="text-lead font-semibold">Uzaktan ilaç verme</h2>
          <p className="mt-0.5 text-meta text-ink-muted">Cihaza hemen ilaç vermesi için komut gönderin.</p>
        </div>
        <Button
          size="lg"
          block
          icon={<Pill className="size-6" />}
          loading={dispenseState === 'loading'}
          onClick={handleIlacVer}
        >
          {dispenseState === 'loading' ? 'Komut gönderiliyor…' : 'İlaç Ver'}
        </Button>
        {dispenseState === 'sent' && (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 rounded-xl bg-status-done-soft px-3 py-2.5 font-semibold text-status-done-ink"
          >
            <CircleCheck className="size-5 shrink-0" aria-hidden />
            Komut gönderildi. Cihaz ilacı hazırlıyor.
          </div>
        )}
        {dispenseState === 'error' && dispenseError && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-xl bg-status-danger-soft px-3 py-2.5 font-semibold text-status-danger-ink"
          >
            <TriangleAlert className="size-5 shrink-0" aria-hidden />
            {dispenseError}
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="Bugünün ilaçları" />
        {views.length === 0 ? (
          <EmptyState
            title="İlaç programınız boş"
            description="Program sayfasından ilaçlarınızı ve saatlerini ekleyin."
            action={<ButtonLink to="/hasta/program">Programa git</ButtonLink>}
          />
        ) : (
          <div className="divide-y divide-line py-1">
            {views.map((v) => (
              <DoseRow
                key={v.key}
                label={v.med.label}
                time={v.med.dose_time}
                drugName={v.med.drug_name}
                status={v.status}
                takenAt={v.takenAt}
                delayMin={v.delayMin}
                note={v.status === 'completed' && !v.water ? 'Su teyidi alınamadı' : undefined}
              />
            ))}
          </div>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-lead font-semibold">
          <Users className="size-6 text-accent" aria-hidden /> Takipçilerim
        </h2>
        {caregivers.length === 0 ? (
          <p className="mt-1 text-ink-muted">Henüz takipçiniz yok. Bir yakınınızı davet ederek ilaçlarınızı birlikte takip edin.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {caregivers.map((c) => (
              <li key={c.id}>
                <span className="font-semibold">{c.caregiver?.full_name ?? 'Takipçi'}</span>
                <span className="text-ink-muted"> · {c.relation}</span>
              </li>
            ))}
          </ul>
        )}
        <ButtonLink to="/hasta/takipciler" size="lg" block className="mt-4" icon={<UserPlus className="size-6" />}>
          Takipçi davet et
        </ButtonLink>
      </Card>

      <IlacKayitlariCard title="İlaç geçmişi" />
    </div>
  )
}
