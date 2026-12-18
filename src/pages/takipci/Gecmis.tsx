import { WifiOff } from 'lucide-react'
import { useBrowserOnline } from '../../lib/hooks'
import { Band, IlacKayitlariCard } from '../../ui'

export default function TakipciGecmis() {
  const browserOnline = useBrowserOnline()

  return (
    <div className="max-w-3xl space-y-4">
      {!browserOnline && (
        <Band tone="gray" icon={<WifiOff className="size-6 shrink-0" />}>
          İnternet bağlantınız yok. Bağlantı gelince yeni ilaç kayıtları otomatik olarak yüklenecek.
        </Band>
      )}

      <IlacKayitlariCard title="İlaç geçmişi" />
    </div>
  )
}
