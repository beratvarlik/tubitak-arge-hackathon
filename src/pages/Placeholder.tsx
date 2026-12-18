import { Hammer } from 'lucide-react'
import { Card, EmptyState } from '../ui'

export default function Placeholder({ title, prompt }: { title: string; prompt: number }) {
  return (
    <Card>
      <EmptyState icon={Hammer} title={title} description={`Bu ekran Prompt ${prompt} ile yapılacak.`} />
    </Card>
  )
}
