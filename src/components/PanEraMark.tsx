interface PanEraMarkProps {
  logoUrl?: string;
  companyName?: string;
  size?: 'sm' | 'md';
}

export function PanEraMark({logoUrl, companyName = 'PAN ERA', size = 'md'}: PanEraMarkProps) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={companyName}
        referrerPolicy="no-referrer"
        className={size === 'sm' ? 'h-9 w-auto object-contain mx-auto' : 'h-12 w-auto object-contain mx-auto'}
      />
    );
  }

  const iconSize = size === 'sm' ? 30 : 40;
  return (
    <div className="flex flex-col items-center justify-center leading-none select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="mb-1"
      >
        <rect x="10" y="6" width="44" height="52" rx="1" fill="#0B3D91" />
        <path d="M10 12C10 8.686 12.686 6 16 6H54V36L32 58H10V12Z" fill="#1D4ED8" />
        <path d="M22 6H54V30L42 40V18H22V6Z" fill="#3B82F6" fillOpacity="0.45" />
        <path d="M24 22H42V58H24V22Z" fill="#CBD5E1" fillOpacity="0.88" />
        <path d="M24 22H34V58H24V22Z" fill="#94A3B8" fillOpacity="0.7" />
        <path d="M24 58L42 40V58H24Z" fill="#1E3A8A" fillOpacity="0.55" />
        <path d="M10 6L24 22V58H10V6Z" fill="#002B7F" />
        <rect x="10" y="6" width="44" height="52" stroke="#00246B" strokeWidth="1.5" />
      </svg>
      <span
        className={`font-display font-bold tracking-wider text-[#0B3D91] ${
          size === 'sm' ? 'text-[9px]' : 'text-[11px]'
        }`}
      >
        {companyName || 'PAN ERA'}
      </span>
    </div>
  );
}
