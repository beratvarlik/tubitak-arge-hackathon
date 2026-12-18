import { Cpu, LayoutDashboard, Smartphone } from 'lucide-react'
import { Card, EmptyState } from '../ui'

// TODO(Prompt 12): canlı üç sütun + demo kontrol çubuğu
export default function Sunum() {
  const cols = [
    { icon: Smartphone, title: 'Hasta telefonu' },
    { icon: LayoutDashboard, title: 'Takipçi paneli' },
    { icon: Cpu, title: 'HapFound İstasyonu' },
  ]
  return (
    <div className="flex min-h-dvh flex-col bg-canvas p-6 text-[18px]">
      <h1 className="mb-4 text-[28px] font-extrabold">Sunum ekranı</h1>
      <div className="grid flex-1 grid-cols-3 gap-6">
        {cols.map((c) => (
          <Card key={c.title} className="grid place-items-center">
            <EmptyState icon={c.icon} title={c.title} description="Prompt 12 ile canlı olacak." />
          </Card>
        ))}
      </div>
    </div>
  )
}
