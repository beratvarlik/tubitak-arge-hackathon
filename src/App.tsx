import { useEffect } from 'react'
import { Route, Routes, useNavigate } from 'react-router'
import { PatientLayout } from './layouts/PatientLayout'
import { CaregiverLayout } from './layouts/CaregiverLayout'
import { HomeRedirect, RequireAuth, RequireRole } from './lib/guards'
import Giris from './pages/Giris'
import RolSec from './pages/RolSec'
import Davet from './pages/Davet'
import Sunum from './pages/Sunum'
import Ayarlar from './pages/Ayarlar'
import NotFound from './pages/NotFound'
import Placeholder from './pages/Placeholder'
import HastaBugun from './pages/hasta/Bugun'
import TakipciBugun from './pages/takipci/Bugun'
import TakipciOlaylar from './pages/takipci/Olaylar'
import TakipciGecmis from './pages/takipci/Gecmis'

/** Bildirime dokununca service worker açık pencereye "şu sayfaya git" der (public/sw.js) */
function useServiceWorkerNavigation() {
  const navigate = useNavigate()
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'navigate' && typeof e.data.path === 'string') navigate(e.data.path)
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [navigate])
}

export default function App() {
  useServiceWorkerNavigation()
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/giris" element={<Giris />} />
      <Route
        path="/rol-sec"
        element={
          <RequireAuth>
            <RolSec />
          </RequireAuth>
        }
      />
      {/* Herkese açık: oturum yoksa sayfa önce girişe yönlendirir (Prompt 11) */}
      <Route path="/davet/:kod" element={<Davet />} />
      <Route
        path="/sunum"
        element={
          <RequireAuth>
            <Sunum />
          </RequireAuth>
        }
      />

      <Route
        path="/hasta"
        element={
          <RequireRole role="patient">
            <PatientLayout />
          </RequireRole>
        }
      >
        <Route index element={<HastaBugun />} />
        <Route path="program" element={<Placeholder title="İlaç programı" prompt={10} />} />
        <Route path="takipciler" element={<Placeholder title="Takipçilerim" prompt={11} />} />
        <Route path="ayarlar" element={<Ayarlar />} />
        <Route path="*" element={<NotFound inline />} />
      </Route>

      <Route
        path="/takipci"
        element={
          <RequireRole role="caregiver">
            <CaregiverLayout />
          </RequireRole>
        }
      >
        <Route index element={<TakipciBugun />} />
        <Route path="olaylar" element={<TakipciOlaylar />} />
        <Route path="gecmis" element={<TakipciGecmis />} />
        <Route path="ayarlar" element={<Ayarlar />} />
        <Route path="*" element={<NotFound inline />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
