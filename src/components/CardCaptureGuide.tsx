import { useI18n } from '../i18n/I18nContext';

interface CardSideIconProps {
  pose: 'FRONT' | 'BACK';
  className?: string;
}

export function CardSideIcon({ pose, className = 'h-7 w-11' }: CardSideIconProps) {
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
          <rect x="14" y="18" width="26" height="34" rx="4" fill="#334155" />
          <circle cx="27" cy="30" r="6" fill="#94a3b8" />
          <path d="M18 48c0-5 4-8 9-8s9 3 9 8" fill="#94a3b8" />
          <circle cx="27" cy="12" r="3.5" fill="#fbbf24" />
          <rect x="48" y="16" width="54" height="5" rx="2.5" fill="#f87171" opacity="0.85" />
          <rect x="48" y="28" width="44" height="4.5" rx="2" fill="#cbd5e1" />
          <rect x="48" y="38" width="50" height="4.5" rx="2" fill="#94a3b8" />
          <rect x="48" y="48" width="36" height="4.5" rx="2" fill="#64748b" />
        </>
      ) : (
        <>
          <rect x="16" y="16" width="24" height="19" rx="3.5" fill="#fbbf24" opacity="0.9" />
          <path d="M16 25.5h24M28 16v19" stroke="#78350f" strokeWidth="1.5" />
          <rect x="82" y="14" width="22" height="22" rx="2.5" fill="#e2e8f0" />
          <rect x="86" y="18" width="6" height="6" fill="#0f172a" />
          <rect x="95" y="18" width="5" height="5" fill="#0f172a" />
          <rect x="86" y="27" width="5" height="5" fill="#0f172a" />
          <rect x="94" y="26" width="6" height="6" fill="#0f172a" />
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
  const { t } = useI18n();
  return (
    <div className="grid shrink-0 grid-cols-3 gap-1.5 rounded-xl border border-slate-800/80 bg-slate-900/60 p-1.5 sm:gap-2.5 sm:p-2">
      {/* 1. Valid */}
      <div className="flex flex-col items-center gap-1 rounded-lg bg-slate-950/60 px-1.5 py-1 text-center sm:flex-row sm:justify-center sm:gap-2 sm:py-1.5">
        <svg viewBox="0 0 120 74" className="h-7 w-11 shrink-0 sm:h-9 sm:w-14" aria-hidden="true">
          <rect x="14" y="10" width="92" height="54" rx="6" fill="#1e293b" stroke="#34d399" strokeWidth="2" />
          {expectedPose === 'FRONT' ? (
            <>
              <rect x="22" y="20" width="22" height="28" rx="3" fill="#334155" />
              <circle cx="33" cy="30" r="5" fill="#64748b" />
              <path d="M25 45c0-4 3.5-7 8-7s8 3 8 7" fill="#64748b" />
              <rect x="50" y="22" width="44" height="4" rx="2" fill="#94a3b8" />
              <rect x="50" y="31" width="36" height="3.5" rx="1.75" fill="#64748b" />
              <rect x="50" y="39" width="40" height="3.5" rx="1.75" fill="#64748b" />
            </>
          ) : (
            <>
              <rect x="22" y="18" width="18" height="14" rx="2.5" fill="#fbbf24" opacity="0.85" />
              <rect x="78" y="16" width="16" height="16" rx="2" fill="#cbd5e1" />
              <rect x="22" y="42" width="72" height="3.5" rx="1.75" fill="#94a3b8" />
              <rect x="22" y="49" width="72" height="3.5" rx="1.75" fill="#64748b" />
            </>
          )}
          <circle cx="102" cy="14" r="9" fill="#10b981" />
          <path d="M98 14l2.8 2.8L106.5 11" fill="none" stroke="#020617" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-[10px] font-medium leading-tight text-emerald-300 sm:text-[11px]">
          {expectedPose === 'FRONT' ? t.cardCapture.guideValidFront : t.cardCapture.guideValidBack}
        </span>
      </div>

      {/* 2. Glare */}
      <div className="flex flex-col items-center gap-1 rounded-lg bg-slate-950/60 px-1.5 py-1 text-center sm:flex-row sm:justify-center sm:gap-2 sm:py-1.5">
        <svg viewBox="0 0 120 74" className="h-7 w-11 shrink-0 sm:h-9 sm:w-14" aria-hidden="true">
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
          <circle cx="72" cy="34" r="22" fill="url(#glareSpot)" />
          <circle cx="102" cy="14" r="9" fill="#f43f5e" />
          <path d="M98.5 10.5l7 7M105.5 10.5l-7 7" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span className="text-[10px] font-medium leading-tight text-rose-300 sm:text-[11px]">
          {t.cardCapture.guideNoGlare}
        </span>
      </div>

      {/* 3. Cut-off */}
      <div className="flex flex-col items-center gap-1 rounded-lg bg-slate-950/60 px-1.5 py-1 text-center sm:flex-row sm:justify-center sm:gap-2 sm:py-1.5">
        <svg viewBox="0 0 120 74" className="h-7 w-11 shrink-0 sm:h-9 sm:w-14" aria-hidden="true">
          <rect x="14" y="10" width="92" height="54" rx="6" fill="none" stroke="#475569" strokeWidth="1.5" strokeDasharray="4 3" />
          <g transform="translate(8, -4) rotate(-8 60 37)">
            <rect x="18" y="14" width="84" height="48" rx="5" fill="#1e293b" stroke="#f43f5e" strokeWidth="2" />
            <rect x="25" y="22" width="18" height="24" rx="2" fill="#334155" />
          </g>
          <circle cx="102" cy="14" r="9" fill="#f43f5e" />
          <path d="M98.5 10.5l7 7M105.5 10.5l-7 7" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span className="text-[10px] font-medium leading-tight text-rose-300 sm:text-[11px]">
          {t.cardCapture.guideNoCutoff}
        </span>
      </div>
    </div>
  );
}
