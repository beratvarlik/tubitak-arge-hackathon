import { Activity, CalendarClock, History, House, LayoutDashboard, Settings, Users } from 'lucide-react'
import type { NavItem } from './AppShell'

export const PATIENT_NAV: NavItem[] = [
  { to: '/hasta', label: 'Bugün', icon: House, end: true },
  { to: '/hasta/program', label: 'Program', icon: CalendarClock },
  { to: '/hasta/takipciler', label: 'Takipçiler', icon: Users },
  { to: '/hasta/ayarlar', label: 'Ayarlar', icon: Settings },
]

export const CAREGIVER_NAV: NavItem[] = [
  { to: '/takipci', label: 'Bugün', icon: LayoutDashboard, end: true },
  { to: '/takipci/olaylar', label: 'Olaylar', icon: Activity },
  { to: '/takipci/gecmis', label: 'Geçmiş', icon: History },
  { to: '/takipci/ayarlar', label: 'Ayarlar', icon: Settings },
]
