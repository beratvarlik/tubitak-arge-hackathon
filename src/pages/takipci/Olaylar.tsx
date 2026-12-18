import { Card } from '../../ui'
import { EventFeed } from '../../layouts/EventFeed'
import { firstName, useSelectedPatient } from '../../layouts/CaregiverLayout'

/** Telefon "Olaylar" sekmesi; masaüstünde aynı akış sağ panelde de var. */
export default function TakipciOlaylar() {
  const patient = useSelectedPatient()
  return (
    <Card className="flex flex-col">
      <EventFeed perspective="caregiver" patientName={firstName(patient.fullName)} />
    </Card>
  )
}
