import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { CloudOff, LogOut, RotateCw } from 'lucide-react'
import { Button, Card, EmptyState, Spinner } from '../ui'
import { homePath, useAuth, type Role } from './auth'

export function FullScreenSpinner({ label }: { label?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas">
      <Spinner label={label} />
    </div>
  )
}

function ProfileErrorScreen() {
  const { error, reloadProfile, signOut } = useAuth()
  return (
    <div className="pt-safe pb-safe grid min-h-dvh place-items-center bg-canvas px-4">
      <Card className="w-full max-w-md">
        <EmptyState
          icon={CloudOff}
          title="Hesap bilgileri yüklenemedi"
          description={error ?? undefined}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button icon={<RotateCw className="size-5" />} onClick={reloadProfile}>
                Tekrar dene
              </Button>
              <Button variant="secondary" icon={<LogOut className="size-5" />} onClick={signOut}>
                Çıkış yap
              </Button>
            </div>
          }
        />
      </Card>
    </div>
  )
}

/** Oturum yoksa /giris'e gönderir; dönüşte kaldığı sayfaya geri gelinir. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <FullScreenSpinner />
  if (status === 'error') return <ProfileErrorScreen />
  if (status === 'signedOut') {
    return <Navigate to="/giris" replace state={{ from: location.pathname + location.search }} />
  }
  return <>{children}</>
}

/** Rol seçilmediyse /rol-sec'e, başka rolün sayfasına girildiyse kendi paneline gönderir. */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { profile } = useAuth()
  return (
    <RequireAuth>
      {!profile?.role ? (
        <Navigate to="/rol-sec" replace />
      ) : profile.role !== role ? (
        <Navigate to={homePath(profile)} replace />
      ) : (
        children
      )}
    </RequireAuth>
  )
}

/** "/" adresi: duruma göre doğru sayfaya. */
export function HomeRedirect() {
  const { status, profile } = useAuth()
  if (status === 'loading') return <FullScreenSpinner />
  if (status === 'signedOut') return <Navigate to="/giris" replace />
  if (status === 'error') return <ProfileErrorScreen />
  return <Navigate to={homePath(profile)} replace />
}
