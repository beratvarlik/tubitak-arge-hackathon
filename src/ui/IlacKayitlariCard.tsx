import { CloudOff, Cpu, Globe, History, Pill, RotateCw, WifiOff } from 'lucide-react'
import { formatRecordDateTime, parseRecordTimestamp, useIlacKayitlari } from '../lib/esp32'
import { timeAgo } from '../lib/date'
import { useBrowserOnline, useNow } from '../lib/hooks'
import { Band } from './Band'
import { Button } from './Button'
import { Card, CardHeader } from './Card'
import { EmptyState } from './EmptyState'
import { Spinner } from './Spinner'

function SourceBadge({ kaynak }: { kaynak: string | null }) {
  const raw = (kaynak ?? '').trim()
  const lower = raw.toLocaleLowerCase('tr-TR')
  const isEsp = lower.includes('esp') || lower.includes('cihaz') || lower.includes('donanim')
  const isWeb = lower.includes('web') || lower.includes('uygulama') || lower.includes('app')

  const Icon = isEsp ? Cpu : isWeb ? Globe : Pill
  const tone = isEsp
    ? 'bg-accent-soft text-accent-ink'
    : isWeb
      ? 'bg-status-water-soft text-status-water-ink'
      : 'bg-status-done-soft text-status-done-ink'

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-meta font-semibold ${tone}`}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {raw || 'Bilinmeyen kaynak'}
    </span>
  )
}

export function IlacKayitlariCard({ title = 'İlaç geçmişi', maxItems }: { title?: string; maxItems?: number }) {
  const { records, status, error, connection, reload } = useIlacKayitlari()
  const browserOnline = useBrowserOnline()
  useNow(15_000)

  const live = connection === 'live' && status !== 'error'
  const visible = typeof maxItems === 'number' ? records.slice(0, maxItems) : records

  const liveIndicator =
    status === 'error' ? null : (
      <span
        className={`flex items-center gap-1.5 text-meta ${live ? 'text-status-done-ink' : 'text-ink-muted'}`}
        title={live ? 'Canlı bağlantı açık' : 'Bağlantı kuruluyor'}
      >
        <span className={`size-2 rounded-full ${live ? 'animate-pulse bg-status-done' : 'bg-ink-faint'}`} aria-hidden />
        {live ? 'Canlı' : connection === 'reconnecting' ? 'Yeniden bağlanıyor' : 'Bağlanıyor'}
      </span>
    )

  return (
    <Card>
      <CardHeader title={title} action={liveIndicator} />

      {!browserOnline && (
        <div className="px-4 pt-3 lg:px-5">
          <Band tone="gray" icon={<WifiOff className="size-5 shrink-0" />}>
            İnternet bağlantısı yok. Bağlantı gelince kayıtlar güncellenecek.
          </Band>
        </div>
      )}

      {status === 'loading' ? (
        <Spinner label="İlaç kayıtları yükleniyor…" />
      ) : status === 'error' ? (
        <EmptyState
          icon={CloudOff}
          title="Kayıtlar yüklenemedi"
          description={error ?? undefined}
          action={
            <Button icon={<RotateCw className="size-5" />} onClick={reload}>
              Tekrar dene
            </Button>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon={History}
          title="Henüz ilaç kaydı yok"
          description="ESP32 veya uygulama üzerinden ilaç verildiğinde kayıtlar burada canlı olarak görünür."
        />
      ) : (
        <ul className="divide-y divide-line py-1" aria-live="polite">
          {visible.map((item) => {
            const parsed = parseRecordTimestamp(item.created_at)
            const relative = Number.isNaN(parsed.getTime()) ? null : timeAgo(parsed)
            return (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 lg:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-status-done-soft text-status-done-ink">
                    <Pill className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">İlaç verildi</span>
                      <SourceBadge kaynak={item.kaynak} />
                    </div>
                    <p className="text-meta tabular-nums text-ink-muted">
                      {formatRecordDateTime(item.created_at)}
                      {relative ? ` · ${relative}` : ''}
                    </p>
                  </div>
                </div>
                <span className="text-meta tabular-nums text-ink-faint">#{item.id}</span>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
