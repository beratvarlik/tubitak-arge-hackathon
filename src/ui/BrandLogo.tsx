export function BrandLogo({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect width="120" height="120" rx="28" fill="#B81326" />
      <circle cx="60" cy="60" r="40" fill="#9A0F1F" stroke="#DE6A74" strokeWidth="2.5" />
      <circle cx="60" cy="60" r="35" fill="#9A0F1F" stroke="#C93341" strokeWidth="2" />
      <path d="M60 25 A35 35 0 0 1 95 60 L60 60 Z" fill="#FAF1F1" />
      <line x1="60" y1="25" x2="60" y2="95" stroke="#B81326" strokeWidth="3" />
      <line x1="25" y1="60" x2="95" y2="60" stroke="#B81326" strokeWidth="3" />
      <circle cx="72" cy="44" r="5" fill="#B81326" />
      <circle cx="81" cy="52" r="3.6" fill="#B81326" />
      <circle cx="60" cy="60" r="8" fill="#B81326" stroke="#DE6A74" strokeWidth="2" />
      <path d="M58 14 A46 46 0 0 1 105 58" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M100 54 L105.5 60 L109.5 53" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
