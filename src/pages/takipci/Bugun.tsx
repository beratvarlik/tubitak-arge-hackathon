import { CloudOff, RotateCw, WifiOff } from 'lucide-react'
import { Band, Button, ButtonLink, Card, CardHeader, EmptyState, EventItem, NowCard, OnlineBadge, Spinner } from '../../ui'
import { usePatientToday } from '../../lib/patientToday'
import { buildDoseViews, pickNow, type DoseView } from '../../lib/doseView'
import { useDeviceOnline, useNow } from '../../lib/hooks'
import { firstName, useSelectedPatient } from '../../layouts/CaregiverLayout'
import { eventText, isCritical } from '../../lib/eventText'
import { formatDay, timeAgo } from '../../lib/date'
import { istanbulDay, istanbulHHMM, todayAt } from '../../lib/time'
import { DoseSteps } from './DoseSteps'

/** Bugünkü uyum: saati gelmiş dozlardan kaçı tamamlandı */
function adherence(views: DoseView[], now: number) {
  const due = views.filter((v) => todayAt(v.med.dose_time) <= now || v.status === 'completed' || v.status === 'missed')
  const done = due.filter((v) => v.status === 'completed').length
  return { due: due.length, done, pct: due.length ? Math.round((done / due.length) * 100) : null }
}

export default function TakipciBugun() {
  const patient = useSelectedPatient()
  const { status, error, reload, meds, doses, events, device, day } = usePatientToday()
  const now = useNow(15_000)
  const deviceOnline = useDeviceOnline(device?.last_seen)

  if (status === 'loading') return <Spinner label="Bugünkü durum yükleniyor…" />
  if (status === 'error')
    return (
      <Card>
        <EmptyState
          icon={CloudOff}
          title="Bilgiler yüklenemedi"
          description={error ?? undefined}
          action={<Button icon={<RotateCw className="size-5" />} onClick={reload}>Tekrar dene</Button>}
        />
      </Card>
    )

  const views = buildDoseViews(meds, doses, day, now)
  const nowState = pickNow(views, events, device, deviceOnline, now)
  const score = adherence(views, now)
  const age = patient.birthYear ? Number(istanbulDay().slice(0, 4)) - patient.birthYear : null
  const name = firstName(patient.fullName)
  const labelFor = (slot: number | null) => meds.find((m) => m.slot === slot)?.label ?? 'İlaç'
  const scoreTone =
    score.pct === null ? 'text-ink-faint' : score.pct >= 90 ? 'text-status-done' : score.pct >= 60 ? 'text-status-open-ink' : 'text-status-danger'

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-6">
      {/* Sol: hasta özeti */}
      <Card className="h-fit p-4 lg:p-5">
        <p className="text-meta text-ink-muted">Takip ettiğiniz kişi</p>
        <p className="text-lead font-bold">{patient.fullName}</p>
        <p className="text-ink-muted">
          {age ? `${age} yaş · ` : ''}Yakınlığınız: {patient.relation}
        </p>

        <div className="mt-4 space-y-1">
          <OnlineBadge lastSeen={device?.last_seen ?? null} />
          <p className="text-meta text-ink-muted">
            {device?.last_seen ? `Son görülme: ${timeAgo(device.last_seen)}` : 'İstasyon henüz hiç bağlanmadı'}
          </p>
        </div>

        <div className="mt-4 border-t border-line pt-4">
          <p className="text-meta text-ink-muted">Bugünkü uyum</p>
          <p className={`text-display font-bold ${scoreTone}`}>{score.pct === null ? '—' : `%${score.pct}`}</p>
          <p className="text-meta text-ink-muted">
            {score.due ? `Saati gelen ${score.due} dozdan ${score.done} tanesi tamamlandı` : 'Henüz saati gelen doz yok'}
          </p>
        </div>
      </Card>

      {/* Orta: şu an + zaman çizelgesi */}
      <div className="space-y-4 lg:space-y-6">
        <p className="text-ink-muted">{formatDay(new Date(now))}</p>
        {!device && (
          <Band tone="gray" icon={<WifiOff className="size-6 shrink-0" />}>
            {name} için henüz bir ilaç istasyonu eşlenmedi.
          </Band>
        )}
        {device && !deviceOnline && (
          <Band tone="gray" icon={<WifiOff className="size-6 shrink-0" />}>
            İlaç istasyonu çevrimdışı; canlı durum alınamıyor.
          </Band>
        )}

        <NowCard state={nowState} perspective="caregiver" />

        <Card>
          <CardHeader title="Bugünün zaman çizelgesi" />
          {views.length === 0 ? (
            <EmptyState title="İlaç programı boş" description={`${name} henüz ilaç programı oluşturmadı.`} />
          ) : (
            <ol className="divide-y divide-line">
              {views.map((v) => (
                <DoseSteps key={v.key} view={v} events={events} />
              ))}
            </ol>
          )}
        </Card>

        {/* Telefonda sağ panel yok: son olaylar burada, tamamı "Olaylar" sekmesinde */}
        <Card className="lg:hidden">
          <CardHeader title="Son olaylar" action={<ButtonLink to="/takipci/olaylar" variant="ghost">Tümü</ButtonLink>} />
          {events.length === 0 ? (
            <p className="px-4 pb-4 text-ink-muted">Bugün henüz bir hareket yok.</p>
          ) : (
            <ul className="space-y-1 p-2">
              {[...events].reverse().slice(0, 4).map((e) => (
                <EventItem
                  key={e.id}
                  time={istanbulHHMM(e.device_time)}
                  text={eventText(e, { perspective: 'caregiver', patientName: name, labelFor })}
                  critical={isCritical(e.type)}
                />
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
