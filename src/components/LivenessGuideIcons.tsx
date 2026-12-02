import type { LivenessActionType } from '../types/ekyc';

export function LivenessPreStartGuide() {
  return (
    <div className="flex w-full max-w-xs flex-col items-center gap-2 rounded-2xl border border-slate-700/80 bg-white/95 p-3 shadow-lg">
      <img
        src="/images/img_warning_facescan_vi.png"
        alt="Hướng dẫn xác thực khuôn mặt"
        className="max-h-40 w-full object-contain"
      />
    </div>
  );
}

const ACTION_ICON_SRC: Record<LivenessActionType, string> = {
  LOOK_STRAIGHT: '/images/ico_normalselect.png',
  LOOK_LEFT: '/images/ico_left_select.png',
  LOOK_RIGHT: '/images/ico_right_select.png',
  SMILE: '/images/ico_smile_select.png',
  BLINK_EYE: '/images/ico_eye_smile_select.png',
  INCLINE_LEFT: '/images/ico_inclined_left_select.png',
  INCLINE_RIGHT: '/images/ico_inclined_right_select.png',
};

interface LivenessActionIllustrationProps {
  action: LivenessActionType;
}

export function LivenessActionIllustration({ action }: LivenessActionIllustrationProps) {
  return (
    <img
      src={ACTION_ICON_SRC[action]}
      alt={action}
      className="h-11 w-11 shrink-0 rounded-full bg-white/95 p-1 object-contain"
    />
  );
}
