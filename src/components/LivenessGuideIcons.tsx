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
  return (
    <div className="grid w-full max-w-xs grid-cols-3 gap-2">
      <div className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2.5 text-center">
        <FigmaIcon src="/icons/figma/sun.svg" className="h-7 w-7 text-amber-400" />
        <span className="text-[10px] font-medium leading-tight text-slate-200">
          Đủ ánh sáng
        </span>
      </div>

      <div className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2.5 text-center">
        <div className="relative flex items-center justify-center">
          <FigmaIcon src="/icons/figma/sunglasses.svg" className="h-7 w-7 text-slate-300" />
          <span className="absolute h-8 w-0.5 rotate-45 rounded-full bg-rose-500" />
        </div>
        <span className="text-[10px] font-medium leading-tight text-slate-200">
          Tháo kính, khẩu trang
        </span>
      </div>

      <div className="flex flex-col items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/90 p-2.5 text-center">
        <FigmaIcon src="/icons/figma/user.svg" className="h-7 w-7 text-sky-400" />
        <span className="text-[10px] font-medium leading-tight text-slate-200">
          Chỉ 1 người
        </span>
      </div>
    </div>
  );
}

const ACTION_FIGMA_ICON: Record<LivenessActionType, { src: string; colorClass: string }> = {
  LOOK_STRAIGHT: { src: '/icons/figma/face-id.svg', colorClass: 'text-sky-400' },
  LOOK_LEFT: { src: '/icons/figma/arrow-left.svg', colorClass: 'text-emerald-400' },
  LOOK_RIGHT: { src: '/icons/figma/arrow-right.svg', colorClass: 'text-emerald-400' },
  SMILE: { src: '/icons/figma/smile.svg', colorClass: 'text-emerald-400' },
  BLINK_EYE: { src: '/icons/figma/eye-closed.svg', colorClass: 'text-sky-400' },
  INCLINE_LEFT: { src: '/icons/figma/rotate-left.svg', colorClass: 'text-emerald-400' },
  INCLINE_RIGHT: { src: '/icons/figma/rotate-right.svg', colorClass: 'text-emerald-400' },
};

interface LivenessActionIllustrationProps {
  action: LivenessActionType;
}

export function LivenessActionIllustration({ action }: LivenessActionIllustrationProps) {
  const { src, colorClass } = ACTION_FIGMA_ICON[action];
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/90">
      <FigmaIcon src={src} className={`h-6 w-6 ${colorClass}`} />
    </div>
  );
}
