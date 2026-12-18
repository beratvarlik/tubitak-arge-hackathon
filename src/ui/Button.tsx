import type { ComponentProps, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { LoaderCircle } from 'lucide-react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'md' | 'lg'

const base =
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors select-none disabled:opacity-50 disabled:pointer-events-none'

const variants: Record<Variant, string> = {
  primary: 'bg-[#D92D20] text-white hover:bg-[#B42318] active:bg-[#912018]',
  secondary: 'bg-surface text-ink border border-[#E2DBD7] hover:bg-[#F6F2EF]',
  ghost: 'text-ink-muted hover:bg-[#F6F2EF] hover:text-ink',
  danger: 'bg-[#D92D20] text-white hover:bg-[#B42318]',
}

// md: en az 48 px (dokunma alanı). lg: hasta ana butonu, en az 56 px.
const sizes: Record<Size, string> = {
  md: 'min-h-touch px-4 text-body',
  lg: 'min-h-cta px-6 text-lead',
}

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', block = false) {
  return [base, variants[variant], sizes[size], block ? 'w-full' : ''].join(' ')
}

type Common = { variant?: Variant; size?: Size; block?: boolean; icon?: ReactNode }

export function Button({
  variant,
  size,
  block,
  icon,
  loading,
  children,
  className = '',
  ...rest
}: Common & ComponentProps<'button'> & { loading?: boolean }) {
  return (
    <button className={`${buttonClass(variant, size, block)} ${className}`} disabled={loading || rest.disabled} {...rest}>
      {loading ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  )
}

export function ButtonLink({ variant, size, block, icon, children, className = '', ...rest }: Common & LinkProps) {
  return (
    <Link className={`${buttonClass(variant, size, block)} ${className}`} {...rest}>
      {icon}
      {children}
    </Link>
  )
}
