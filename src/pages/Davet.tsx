import { useParams } from 'react-router'
import { MailOpen } from 'lucide-react'
import { ButtonLink, Card, EmptyState } from '../ui'

// TODO(Prompt 11): kodu doğrula, care_links oluştur
export default function Davet() {
  const { kod } = useParams()
  return (
    <div className="pt-safe pb-safe grid min-h-dvh place-items-center bg-canvas px-4">
      <Card className="w-full max-w-md">
        <EmptyState
          icon={MailOpen}
          title={`Davet kodu: ${kod ?? '—'}`}
          description="Bu davetle bir hastayı takip etmeye başlayacaksınız. Bağlama Prompt 11 ile eklenecek."
          action={<ButtonLink to="/giris">Giriş yap</ButtonLink>}
        />
      </Card>
    </div>
  )
}
