import type { LivenessActionType } from '../types/ekyc';

interface FaceSilhouetteOverlayProps {
  tone: 'idle' | 'active' | 'good' | 'error';
}

const FACE_PATH =
  'M 110 14 C 166 14, 202 52, 202 114 C 202 184, 162 266, 110 266 C 58 266, 18 184, 18 114 C 18 52, 54 14, 110 14 Z';

const TONE_STROKE: Record<FaceSilhouetteOverlayProps['tone'], string> = {
  idle: 'rgba(255, 255, 255, 0.72)',
  active: '#38bdf8',
  good: '#34d399',
  error: '#f43f5e',
};

/**
 * Aspect-locked (11:14) human face silhouette guide with dark vignette outside.
 * Uses width + aspectRatio only so it never stretches horizontally on wide screens.
 */
export function FaceSilhouetteOverlay({ tone }: FaceSilhouetteOverlayProps) {
  const stroke = TONE_STROKE[tone];

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden pb-16 pt-6 sm:pb-20 sm:pt-8">
      <svg
        viewBox="0 0 220 280"
        style={{
          width: 'min(56%, calc((100% - 8px) * 11 / 14))',
          aspectRatio: '11 / 14',
          overflow: 'visible',
        }}
        aria-hidden="true"
      >
        {/* Outer dark mask with face-shaped cutout */}
        <path
          d={`M -3000 -3000 H 3220 V 3280 H -3000 Z ${FACE_PATH}`}
          fill="rgba(2, 6, 23, 0.56)"
          fillRule="evenodd"
        />

        {/* Subtle shoulder hint below chin */}
        <path
          d="M 42 292 C 62 276, 158 276, 178 292"
          fill="none"
          stroke={stroke}
          strokeOpacity="0.35"
          strokeWidth="2.5"
          strokeDasharray="6 6"
          strokeLinecap="round"
        />

        {/* Main human face silhouette contour */}
        <path
          d={FACE_PATH}
          fill="none"
          stroke={stroke}
          strokeWidth="3.5"
          className="transition-colors duration-200"
        />

        {/* Subtle eye-level alignment ticks */}
        <path
          d="M 28 114 H 38 M 182 114 H 192"
          stroke={stroke}
          strokeOpacity="0.45"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function LivenessPreStartGuide() {
  return (
    <div className="grid w-full max-w-xs grid-cols-3 gap-2">
      {/* 1. Good lighting */}
      <div className="flex flex-col items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2 text-center">
        <svg viewBox="0 0 48 48" className="h-9 w-9" aria-hidden="true">
          <circle cx="24" cy="24" r="9" fill="#fbbf24" />
          <path
            d="M24 6v5M24 37v5M6 24h5M37 24h5M11.3 11.3l3.5 3.5M33.2 33.2l3.5 3.5M36.7 11.3l-3.5 3.5M14.8 33.2l-3.5 3.5"
            stroke="#fbbf24"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
        <span className="text-[10px] font-medium leading-tight text-slate-200">
          Đủ ánh sáng
        </span>
      </div>

      {/* 2. No glasses / mask */}
      <div className="flex flex-col items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2 text-center">
        <svg viewBox="0 0 48 48" className="h-9 w-9" aria-hidden="true">
          <rect x="8" y="18" width="13" height="10" rx="3" fill="none" stroke="#94a3b8" strokeWidth="2.2" />
          <rect x="27" y="18" width="13" height="10" rx="3" fill="none" stroke="#94a3b8" strokeWidth="2.2" />
          <path d="M21 22h6" stroke="#94a3b8" strokeWidth="2.2" />
          <path d="M10 38L38 10" stroke="#f43f5e" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
        <span className="text-[10px] font-medium leading-tight text-slate-200">
          Tháo kính, khẩu trang
        </span>
      </div>

      {/* 3. Only 1 person */}
      <div className="flex flex-col items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2 text-center">
        <svg viewBox="0 0 48 48" className="h-9 w-9" aria-hidden="true">
          <circle cx="24" cy="17" r="7" fill="#38bdf8" />
          <path
            d="M11 39c0-6.5 5.8-11 13-11s13 4.5 13 11"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
        <span className="text-[10px] font-medium leading-tight text-slate-200">
          Chỉ 1 người
        </span>
      </div>
    </div>
  );
}

interface LivenessActionIllustrationProps {
  action: LivenessActionType;
}

export function LivenessActionIllustration({ action }: LivenessActionIllustrationProps) {
  switch (action) {
    case 'LOOK_STRAIGHT':
      return (
        <svg viewBox="0 0 56 56" className="h-11 w-11 shrink-0" aria-hidden="true">
          <circle cx="28" cy="28" r="20" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.2" />
          <circle cx="21" cy="24" r="2.5" fill="#e2e8f0" />
          <circle cx="35" cy="24" r="2.5" fill="#e2e8f0" />
          <path d="M22 35h12" stroke="#e2e8f0" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'LOOK_LEFT':
      return (
        <svg viewBox="0 0 56 56" className="h-11 w-11 shrink-0" aria-hidden="true">
          <circle cx="30" cy="28" r="18" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.2" />
          <circle cx="21" cy="24" r="2.4" fill="#e2e8f0" />
          <circle cx="31" cy="24" r="2.4" fill="#e2e8f0" />
          <path d="M21 34h8" stroke="#e2e8f0" strokeWidth="2.2" strokeLinecap="round" />
          {/* Left arrow */}
          <path d="M16 14l-7 7 7 7" fill="none" stroke="#34d399" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9 21h12" stroke="#34d399" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );

    case 'LOOK_RIGHT':
      return (
        <svg viewBox="0 0 56 56" className="h-11 w-11 shrink-0" aria-hidden="true">
          <circle cx="26" cy="28" r="18" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.2" />
          <circle cx="25" cy="24" r="2.4" fill="#e2e8f0" />
          <circle cx="35" cy="24" r="2.4" fill="#e2e8f0" />
          <path d="M27 34h8" stroke="#e2e8f0" strokeWidth="2.2" strokeLinecap="round" />
          {/* Right arrow */}
          <path d="M40 14l7 7-7 7" fill="none" stroke="#34d399" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M47 21H35" stroke="#34d399" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );

    case 'SMILE':
      return (
        <svg viewBox="0 0 56 56" className="h-11 w-11 shrink-0" aria-hidden="true">
          <circle cx="28" cy="28" r="20" fill="#0f172a" stroke="#34d399" strokeWidth="2.2" />
          <circle cx="21" cy="23" r="2.5" fill="#e2e8f0" />
          <circle cx="35" cy="23" r="2.5" fill="#e2e8f0" />
          <path
            d="M19 32c2.5 5 15.5 5 18 0"
            fill="none"
            stroke="#34d399"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'BLINK_EYE':
      return (
        <svg viewBox="0 0 56 56" className="h-11 w-11 shrink-0" aria-hidden="true">
          <circle cx="28" cy="28" r="20" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.2" />
          <path d="M17 24c2 3 6 3 8 0" fill="none" stroke="#34d399" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M31 24c2 3 6 3 8 0" fill="none" stroke="#34d399" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M22 35h12" stroke="#e2e8f0" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'INCLINE_LEFT':
      return (
        <svg viewBox="0 0 56 56" className="h-11 w-11 shrink-0" aria-hidden="true">
          <g transform="rotate(-18 28 30)">
            <circle cx="28" cy="30" r="17" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.2" />
            <circle cx="22" cy="26" r="2.3" fill="#e2e8f0" />
            <circle cx="34" cy="26" r="2.3" fill="#e2e8f0" />
            <path d="M23 36h10" stroke="#e2e8f0" strokeWidth="2.2" strokeLinecap="round" />
          </g>
          {/* Curved tilt left arrow */}
          <path d="M17 11a18 18 0 0 0-8 10" fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M7 17l2 5 5-2" fill="none" stroke="#34d399" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'INCLINE_RIGHT':
      return (
        <svg viewBox="0 0 56 56" className="h-11 w-11 shrink-0" aria-hidden="true">
          <g transform="rotate(18 28 30)">
            <circle cx="28" cy="30" r="17" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.2" />
            <circle cx="22" cy="26" r="2.3" fill="#e2e8f0" />
            <circle cx="34" cy="26" r="2.3" fill="#e2e8f0" />
            <path d="M23 36h10" stroke="#e2e8f0" strokeWidth="2.2" strokeLinecap="round" />
          </g>
          {/* Curved tilt right arrow */}
          <path d="M39 11a18 18 0 0 1 8 10" fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M49 17l-2 5-5-2" fill="none" stroke="#34d399" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}
