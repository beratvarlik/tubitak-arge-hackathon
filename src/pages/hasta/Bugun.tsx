import { BellOff, CloudOff, RotateCw, UserPlus, Users, WifiOff } from 'lucide-react'
import { Link } from 'react-router'
import { Band, Button, ButtonLink, Card, CardHeader, DoseRow, EmptyState, NowCard, Spinner } from '../../ui'
import { usePatientToday } from '../../lib/patientToday'
import { buildDoseViews, pickNow } from '../../lib/doseView'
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
    </div>
  )
}
