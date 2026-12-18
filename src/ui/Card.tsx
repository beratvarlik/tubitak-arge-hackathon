import type { ComponentProps, ReactNode } from 'react'

export function Card({ className = '', ...rest }: ComponentProps<'div'>) {
  return <div className={`rounded-card border border-line bg-surface shadow-card ${className}`} {...rest} />
}

export function CardHeader({ title, action, className = '' }: { title: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={`flex items-center justify-between gap-3 px-4 pt-4 lg:px-5 lg:pt-5 ${className}`}>
      <h2 className="text-lead font-semibold">{title}</h2>
      {action}
    </div>
  )
}
