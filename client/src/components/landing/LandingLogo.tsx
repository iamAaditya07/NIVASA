export function LandingLogo({ showTagline = false }: { showTagline?: boolean }) {
  return (
    <div className="group flex items-center gap-2.5 select-none">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105 group-hover:-rotate-3">
        <svg viewBox="0 0 100 100" className="h-9 w-9" role="img" aria-label="NIVASA logo">
          <circle cx="50" cy="50" r="42" fill="#fffdf9" stroke="#234b5a" strokeWidth="7.8" />
          <line x1="27.5" y1="51.2" x2="47.2" y2="34.2" stroke="#234b5a" strokeWidth="7.2" strokeLinecap="round" />
          <line x1="72.5" y1="51.2" x2="52.8" y2="34.2" stroke="#234b5a" strokeWidth="7.2" strokeLinecap="round" />
          <path d="M31 53.2 H69 V78.6 Q69 82.8 64.8 82.8 H35.2 Q31 82.8 31 78.6 Z" fill="#234b5a" />
          <rect x="44.7" y="66.2" width="10.6" height="16.6" rx="5.3" fill="#e7a855" />
        </svg>
      </div>
      <div className="leading-tight">
        <div className="pl-display text-[15px] font-bold tracking-[0.22em] text-[#234b5a]">
          NIVASA
        </div>
        {showTagline && (
          <div className="text-[10px] font-medium tracking-[0.06em] text-[#706253]">
            A smarter place to belong.
          </div>
        )}
      </div>
    </div>
  );
}
