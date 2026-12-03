import { useI18n } from '../i18n/I18nContext';
import type { LivenessActionType } from '../types/ekyc';
import { FigmaIcon } from './FigmaIcon';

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
 * Uses preserveAspectRatio="xMidYMid meet" so it never stretches horizontally.
 */
export function FaceSilhouetteOverlay({ tone }: FaceSilhouetteOverlayProps) {
  const stroke = TONE_STROKE[tone];

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden px-12 pb-20 pt-8 sm:px-16 sm:pb-24 sm:pt-10">
      <svg
        viewBox="0 0 220 280"
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full overflow-visible"
        aria-hidden="true"
      >
        <path
          d={`M -3000 -3000 H 3220 V 3280 H -3000 Z ${FACE_PATH}`}
          fill="rgba(2, 6, 23, 0.56)"
          fillRule="evenodd"
        />
        <path
          d="M 42 292 C 62 276, 158 276, 178 292"
          fill="none"
          stroke={stroke}
          strokeOpacity="0.35"
          strokeWidth="2.5"
          strokeDasharray="6 6"
          strokeLinecap="round"
        />
        <path
          d={FACE_PATH}
          fill="none"
          stroke={stroke}
          strokeWidth="3.5"
          className="transition-colors duration-200"
        />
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
  const { t } = useI18n();
  return (
    <div className="grid w-full max-w-xs grid-cols-3 gap-2">
      <div className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2.5 text-center">
        <FigmaIcon src="/icons/figma/sun.svg" className="h-7 w-7 text-amber-400" />
        <span className="text-[10px] font-medium leading-tight text-slate-200">
          {t.liveness.preGuideLighting}
        </span>
      </div>

      <div className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2.5 text-center">
        <div className="relative flex items-center justify-center">
          <FigmaIcon src="/icons/figma/sunglasses.svg" className="h-7 w-7 text-slate-300" />
          <span className="absolute h-8 w-0.5 rotate-45 rounded-full bg-rose-500" />
        </div>
        <span className="text-[10px] font-medium leading-tight text-slate-200">
          {t.liveness.preGuideNoGlasses}
        </span>
      </div>

      <div className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2.5 text-center">
        <FigmaIcon src="/icons/figma/user.svg" className="h-7 w-7 text-sky-400" />
        <span className="text-[10px] font-medium leading-tight text-slate-200">
          {t.liveness.preGuideOnePerson}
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
          <path d="M39 11a18 18 0 0 1 8 10" fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M49 17l-2 5-5-2" fill="none" stroke="#34d399" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}
