interface CardSideIconProps {
  pose: 'FRONT' | 'BACK';
  className?: string;
}

export function CardSideIcon({ pose, className = 'h-9 w-14' }: CardSideIconProps) {
  return (
    <svg viewBox="0 0 120 74" className={className} aria-hidden="true">
      <rect
        x="4"
        y="4"
        width="112"
        height="66"
        rx="8"
        fill="#1e293b"
        stroke="#38bdf8"
        strokeWidth="3"
      />
      {pose === 'FRONT' ? (
        <>
          {/* Portrait */}
          <rect x="14" y="18" width="26" height="34" rx="4" fill="#334155" />
          <circle cx="27" cy="30" r="6" fill="#94a3b8" />
          <path d="M18 48c0-5 4-8 9-8s9 3 9 8" fill="#94a3b8" />
          {/* Emblem */}
          <circle cx="27" cy="12" r="3.5" fill="#fbbf24" />
          {/* Info lines */}
          <rect x="48" y="16" width="54" height="5" rx="2.5" fill="#f87171" opacity="0.85" />
          <rect x="48" y="28" width="44" height="4.5" rx="2" fill="#cbd5e1" />
          <rect x="48" y="38" width="50" height="4.5" rx="2" fill="#94a3b8" />
          <rect x="48" y="48" width="36" height="4.5" rx="2" fill="#64748b" />
        </>
      ) : (
        <>
          {/* Gold Chip */}
          <rect x="16" y="16" width="24" height="19" rx="3.5" fill="#fbbf24" opacity="0.9" />
          <path d="M16 25.5h24M28 16v19" stroke="#78350f" strokeWidth="1.5" />
          {/* QR code */}
          <rect x="82" y="14" width="22" height="22" rx="2.5" fill="#e2e8f0" />
          <rect x="86" y="18" width="6" height="6" fill="#0f172a" />
          <rect x="95" y="18" width="5" height="5" fill="#0f172a" />
          <rect x="86" y="27" width="5" height="5" fill="#0f172a" />
          <rect x="94" y="26" width="6" height="6" fill="#0f172a" />
          {/* MRZ lines at bottom */}
          <rect x="16" y="46" width="88" height="4" rx="2" fill="#94a3b8" />
          <rect x="16" y="54" width="88" height="4" rx="2" fill="#64748b" />
        </>
      )}
    </svg>
  );
}

interface CardCaptureGuideProps {
  expectedPose: 'FRONT' | 'BACK';
}

export function CardCaptureGuide({ expectedPose }: CardCaptureGuideProps) {
  return (
    <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-800/80 bg-slate-900/60 p-2 sm:gap-3 sm:p-3">
      {/* 1. Valid: Clear & full 4 corners (adapts to FRONT / BACK) */}
      <div className="flex flex-col items-center gap-1.5 rounded-lg bg-slate-950/60 p-2 text-center">
        <svg viewBox="0 0 120 74" className="h-11 w-full max-w-[96px] sm:h-12" aria-hidden="true">
          <rect x="14" y="10" width="92" height="54" rx="6" fill="#1e293b" stroke="#34d399" strokeWidth="2" />
          {expectedPose === 'FRONT' ? (
            <>
              <rect x="22" y="20" width="22" height="28" rx="3" fill="#334155" />
              <circle cx="33" cy="30" r="5" fill="#64748b" />
              <path d="M25 45c0-4 3.5-7 8-7s8 3 8 7" fill="#64748b" />
              <rect x="50" y="22" width="44" height="4" rx="2" fill="#94a3b8" />
              <rect x="50" y="31" width="36" height="3.5" rx="1.75" fill="#64748b" />
              <rect x="50" y="39" width="40" height="3.5" rx="1.75" fill="#64748b" />
              <rect x="50" y="47" width="28" height="3.5" rx="1.75" fill="#64748b" />
            </>
          ) : (
            <>
              {/* Chip + QR + MRZ */}
              <rect x="22" y="18" width="18" height="14" rx="2.5" fill="#fbbf24" opacity="0.85" />
              <rect x="78" y="16" width="16" height="16" rx="2" fill="#cbd5e1" />
              <rect x="81" y="19" width="4" height="4" fill="#0f172a" />
              <rect x="87" y="19" width="4" height="4" fill="#0f172a" />
              <rect x="81" y="25" width="4" height="4" fill="#0f172a" />
              <rect x="22" y="42" width="72" height="3.5" rx="1.75" fill="#94a3b8" />
              <rect x="22" y="49" width="72" height="3.5" rx="1.75" fill="#64748b" />
            </>
          )}
          {/* Check badge */}
          <circle cx="102" cy="14" r="9" fill="#10b981" />
          <path d="M98 14l2.8 2.8L106.5 11" fill="none" stroke="#020617" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-[11px] font-medium leading-tight text-emerald-300">
          {expectedPose === 'FRONT' ? 'Mặt trước rõ 4 góc' : 'Mặt sau rõ 4 góc'}
        </span>
      </div>

      {/* 2. Invalid: Glare */}
      <div className="flex flex-col items-center gap-1.5 rounded-lg bg-slate-950/60 p-2 text-center">
        <svg viewBox="0 0 120 74" className="h-11 w-full max-w-[96px] sm:h-12" aria-hidden="true">
          <defs>
            <radialGradient id="glareSpot" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
              <stop offset="60%" stopColor="#fef08a" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#fef08a" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect x="14" y="10" width="92" height="54" rx="6" fill="#1e293b" stroke="#f43f5e" strokeWidth="2" />
          <rect x="22" y="20" width="22" height="28" rx="3" fill="#334155" />
          <rect x="50" y="22" width="44" height="4" rx="2" fill="#64748b" />
          <rect x="50" y="31" width="36" height="3.5" rx="1.75" fill="#475569" />
          <rect x="50" y="39" width="40" height="3.5" rx="1.75" fill="#475569" />
          {/* Glare flare */}
          <circle cx="72" cy="34" r="22" fill="url(#glareSpot)" />
          <path d="M72 18v32M56 34h32M61 23l22 22M83 23L61 45" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
          {/* Cross badge */}
          <circle cx="102" cy="14" r="9" fill="#f43f5e" />
          <path d="M98.5 10.5l7 7M105.5 10.5l-7 7" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span className="text-[11px] font-medium leading-tight text-rose-300">
          Không lóa sáng
        </span>
      </div>

      {/* 3. Invalid: Cut-off corner / blurred */}
      <div className="flex flex-col items-center gap-1.5 rounded-lg bg-slate-950/60 p-2 text-center">
        <svg viewBox="0 0 120 74" className="h-11 w-full max-w-[96px] sm:h-12" aria-hidden="true">
          <rect x="14" y="10" width="92" height="54" rx="6" fill="none" stroke="#475569" strokeWidth="1.5" strokeDasharray="4 3" />
          <g transform="translate(8, -4) rotate(-8 60 37)">
            <rect x="18" y="14" width="84" height="48" rx="5" fill="#1e293b" stroke="#f43f5e" strokeWidth="2" />
            <rect x="25" y="22" width="18" height="24" rx="2" fill="#334155" />
            <rect x="48" y="24" width="38" height="3.5" rx="1.75" fill="#64748b" />
            <rect x="48" y="32" width="30" height="3.5" rx="1.75" fill="#475569" />
          </g>
          <circle cx="102" cy="14" r="9" fill="#f43f5e" />
          <path d="M98.5 10.5l7 7M105.5 10.5l-7 7" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span className="text-[11px] font-medium leading-tight text-rose-300">
          Không mất góc
        </span>
      </div>
    </div>
  );
}
