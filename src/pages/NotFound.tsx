import { SearchX } from 'lucide-react'
import { ButtonLink, Card, EmptyState } from '../ui'

export default function NotFound({ inline = false }: { inline?: boolean }) {
  const body = (
    <Card>
      <EmptyState
        icon={SearchX}
        title="Sayfa bulunamadı"
        description="Aradığınız sayfa yok ya da taşınmış."
        action={<ButtonLink to="/giris">Başa dön</ButtonLink>}
      />
    </Card>
  )
  return inline ? body : <div className="grid min-h-dvh place-items-center p-4"><div className="w-full max-w-md">{body}</div></div>
}
