import { AppShell } from './AppShell'
import { PATIENT_NAV } from './navs'
import { EventFeed } from './EventFeed'
import { useAuth } from '../lib/auth'
import { PatientTodayProvider, usePatientToday } from '../lib/patientToday'
/** /hasta/* : hastanın bugünkü verisi tüm alt sayfalara ve sağ panele tek kaynaktan gelir. */
export function PatientLayout() {
  const { profile } = useAuth()
  return (
    <PatientTodayProvider patientId={profile!.id}>
      <PatientShell />
    </PatientTodayProvider>
  )
}

function PatientShell() {
  const { device, status } = usePatientToday()
  // Veri gelene kadar "Bağlanıyor", cihaz yoksa "Çevrimdışı"
  const lastSeen = status === 'loading' ? undefined : (device?.last_seen ?? null)
  return <AppShell role="patient" nav={PATIENT_NAV} lastSeen={lastSeen} demoMode={device?.demo_mode} aside={<EventFeed perspective="patient" showUpcoming />} />
}
