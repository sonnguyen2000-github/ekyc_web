export type NationalIdType =
  | 'CCCDCHIP'
  | 'CC'
  | 'CCCD'
  | 'CMND9SO'
  | 'PASSPORT'
  | 'UNKNOWN';

export type CardPoseType = 'FRONT' | 'BACK' | 'UNKNOWN';

export interface Point2D {
  x: number;
  y: number;
}

export interface CornerPoint extends Point2D {
  title: string;
  cardType: NationalIdType;
  cardPoseType: CardPoseType;
  confidence: number;
}

export interface CardDetectionResult {
  /** Ordered corners: [topLeft, topRight, bottomRight, bottomLeft] in source video pixel coordinates */
  corners: [CornerPoint, CornerPoint, CornerPoint, CornerPoint];
  cardType: NationalIdType;
  cardPoseType: CardPoseType;
  hasChip: boolean;
  hasCC: boolean;
  hasQR: boolean;
  avgConfidence: number;
}

export interface CapturedCard {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  cardType: NationalIdType;
  cardPoseType: CardPoseType;
  captureMethod: 'auto-4point' | 'manual-4point' | 'manual-frame';
  capturedAt: number;
}

export type LivenessActionType =
  | 'LOOK_STRAIGHT'
  | 'LOOK_LEFT'
  | 'LOOK_RIGHT'
  | 'SMILE'
  | 'BLINK_EYE'
  | 'INCLINE_LEFT'
  | 'INCLINE_RIGHT';

export interface LivenessActionMeta {
  type: LivenessActionType;
  label: string;
  instruction: string;
  audioFile: string;
}

export const LIVENESS_ACTION_META: Record<LivenessActionType, LivenessActionMeta> = {
  LOOK_STRAIGHT: {
    type: 'LOOK_STRAIGHT',
    label: 'Nhìn thẳng',
    instruction: 'Giữ khuôn mặt thẳng trong khung hình',
    audioFile: '/audio/straight.mp3',
  },
  LOOK_LEFT: {
    type: 'LOOK_LEFT',
    label: 'Quay trái',
    instruction: 'Từ từ quay mặt sang trái',
    audioFile: '/audio/turnleft.mp3',
  },
  LOOK_RIGHT: {
    type: 'LOOK_RIGHT',
    label: 'Quay phải',
    instruction: 'Từ từ quay mặt sang phải',
    audioFile: '/audio/turnright.mp3',
  },
  SMILE: {
    type: 'SMILE',
    label: 'Cười',
    instruction: 'Hãy mỉm cười tươi',
    audioFile: '/audio/smile.mp3',
  },
  BLINK_EYE: {
    type: 'BLINK_EYE',
    label: 'Chớp mắt',
    instruction: 'Hãy chớp mắt tự nhiên',
    audioFile: '/audio/blinkeye.mp3',
  },
  INCLINE_LEFT: {
    type: 'INCLINE_LEFT',
    label: 'Nghiêng trái',
    instruction: 'Nghiêng đầu sang bên trái',
    audioFile: '/audio/rotateleft.mp3',
  },
  INCLINE_RIGHT: {
    type: 'INCLINE_RIGHT',
    label: 'Nghiêng phải',
    instruction: 'Nghiêng đầu sang bên phải',
    audioFile: '/audio/rotateright.mp3',
  },
};

export interface CapturedFacePhoto {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  action?: LivenessActionType;
}

export interface LivenessResult {
  straightFace: CapturedFacePhoto;
  challengeSnapshots: CapturedFacePhoto[];
  videoBlob: Blob;
  videoUrl: string;
  videoMimeType: string;
  completedActions: LivenessActionType[];
  durationMs: number;
}

export interface EkycSessionData {
  frontCard: CapturedCard | null;
  backCard: CapturedCard | null;
  liveness: LivenessResult | null;
}

export type EkycStep = 'SESSION_SETUP' | 'FRONT_CARD' | 'BACK_CARD' | 'LIVENESS' | 'REVIEW';

export interface EkycLogEntry {
  id: number;
  time: string;
  level: 'info' | 'success' | 'warn' | 'error';
  step: string;
  message: string;
  detail?: string;
}

export const CARD_TYPE_LABELS: Record<NationalIdType, string> = {
  CCCDCHIP: 'CCCD gắn chip',
  CC: 'Thẻ Căn cước (mới)',
  CCCD: 'CCCD / CMND 12 số',
  CMND9SO: 'CMND 9 số',
  PASSPORT: 'Hộ chiếu',
  UNKNOWN: 'Giấy tờ tùy thân',
};
