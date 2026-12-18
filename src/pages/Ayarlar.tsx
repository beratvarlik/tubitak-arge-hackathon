import { useState } from 'react'
import { useNavigate } from 'react-router'
import { LogOut } from 'lucide-react'
import { Button, Card, CardHeader } from '../ui'
import { NotificationSettings } from './NotificationSettings'
import { useAuth } from '../lib/auth'

/** Hasta ve takipçi için ortak ayarlar. Telefonda çıkış buradan yapılır. */
export default function Ayarlar() {
  const { profile, session, signOut } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const isPatient = profile?.role === 'patient'

  const logout = async () => {
    setBusy(true)
    await signOut()
    navigate('/giris', { replace: true })
  }

  return (
    <div className="max-w-2xl space-y-4">
      <Card>
        <CardHeader title="Hesabım" />
        <dl className="grid gap-3 p-4 lg:p-5">
          <Row label="Ad soyad" value={profile?.full_name || '—'} />
          <Row label="E-posta" value={session?.user.email ?? '—'} />
          <Row label="Rol" value={isPatient ? 'Hasta' : 'Takipçi'} />
          {profile?.birth_year && <Row label="Doğum yılı" value={String(profile.birth_year)} />}
        </dl>
      </Card>

      <Card>
        <CardHeader title="Bildirimler" />
        <NotificationSettings />
      </Card>

      <Button
        variant="secondary"
        size={isPatient ? 'lg' : 'md'}
        block
        loading={busy}
        icon={<LogOut className="size-5" />}
        onClick={logout}
      >
        Çıkış yap
      </Button>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
      <dt className="text-meta text-ink-muted">{label}</dt>
      <dd className="break-all font-semibold">{value}</dd>
    </div>
  )
}
