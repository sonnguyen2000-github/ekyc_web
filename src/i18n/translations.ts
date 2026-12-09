import type { LivenessActionType, NationalIdType } from '../types/ekyc';

export type SupportedLang = 'vi' | 'en';

export function detectLangFromUrl(): SupportedLang {
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get('lang') || '').trim().toLowerCase();
  if (raw === 'en' || raw.startsWith('en-')) return 'en';
  return 'vi';
}

export interface Translations {
  docTitle: string;
  headerTitle: string;
  securityBadge: string;
  missingSessionTitle: string;
  missingSessionDesc: string;
  exitClose: string;
  exitBack: string;

  steps: {
    frontFull: string;
    frontShort: string;
    backFull: string;
    backShort: string;
    livenessFull: string;
    livenessShort: string;
    reviewFull: string;
    reviewShort: string;
  };

  cardTypes: Record<NationalIdType, string>;

  cardCapture: {
    titleFront: string;
    titleBack: string;
    reviewTitleFront: string;
    reviewTitleBack: string;
    reviewSubtitle: string;
    retake: string;
    confirm: string;
    mirror: string;
    switchCam: string;
    zoomLabel: string;
    manualCapture: string;
    back: string;
    retry: string;
    scannerLoading: string;
    scannerReady: string;
    scannerFallback: string;
    promptFront: string;
    promptBack: string;
    wrongSideFront: string;
    wrongSideBack: string;
    mismatchBackType: string;
    glareDetected: string;
    shakingDetected: string;
    stableHold: string;
    manualReady: string;
    burstCapturing: string;
    blurryRetry: string;
    focusTooltip: string;
    guideValidFront: string;
    guideValidBack: string;
    guideNoGlare: string;
    guideNoCutoff: string;
  };

  liveness: {
    title: string;
    soundOn: string;
    soundOff: string;
    straightPill: string;
    preparingCam: string;
    recording: string;
    ready: string;
    modelError: string;
    challengePrefix: string;
    idleDefault: string;
    startBtn: string;
    failedTitle: string;
    retryBtn: string;
    backBtn: string;
    noFace: string;
    multiFace: string;
    multiFaceFailed: string;
    lostFaceFailed: string;
    timeoutFailed: string;
    tooFar: string;
    tooClose: string;
    centerOval: string;
    keepStraight: string;
    keepEyesOpen: string;
    eyesClosedFailed: string;
    holdSteadyStraight: string;
    finalizing: string;
    preGuideLighting: string;
    preGuideNoGlasses: string;
    preGuideOnePerson: string;
    actions: Record<
      LivenessActionType,
      { label: string; instruction: string; speechEn: string }
    >;
  };

  review: {
    title: string;
    subtitle: string;
    frontLabel: string;
    backLabel: string;
    portraitLabel: string;
    videoLabel: string;
    retake: string;
    backToLiveness: string;
    restart: string;
    submit: string;
    resultTitle: string;
    scoreMatch: string;
    scoreDoubt: string;
    scoreMismatch: string;
    ocrFullname: string;
    ocrNumber: string;
    ocrBirthday: string;
    ocrGender: string;
    ocrAddress: string;
    submittedFallback: string;
    txLabel: string;
    autoExitPrefix: string;
    doneNotice: string;
    canCloseTab: string;
    sentCloseToHost: string;
  };

  camera: {
    notSupported: string;
    permissionDenied: string;
    notFound: string;
    openFailed: string;
  };
}

export const TRANSLATIONS: Record<SupportedLang, Translations> = {
  vi: {
    docTitle: 'Xác thực danh tính eKYC',
    headerTitle: 'Xác thực danh tính eKYC',
    securityBadge: 'Bảo mật',
    missingSessionTitle: 'Không tìm thấy phiên xác thực',
    missingSessionDesc:
      'Vui lòng truy cập lại từ liên kết xác thực eKYC hợp lệ được cung cấp bởi hệ thống.',
    exitClose: 'Đóng',
    exitBack: 'Quay lại',

    steps: {
      frontFull: 'CCCD Mặt trước',
      frontShort: 'Mặt trước',
      backFull: 'CCCD Mặt sau',
      backShort: 'Mặt sau',
      livenessFull: 'Liveness',
      livenessShort: 'Liveness',
      reviewFull: 'Kết quả',
      reviewShort: 'Kết quả',
    },

    cardTypes: {
      CCCDCHIP: 'CCCD gắn chip',
      CC: 'Thẻ Căn cước (mới)',
      CCCD: 'CCCD / CMND 12 số',
      CMND9SO: 'CMND 9 số',
      PASSPORT: 'Hộ chiếu',
      UNKNOWN: 'Giấy tờ tùy thân',
    },

    cardCapture: {
      titleFront: 'Chụp mặt trước CCCD',
      titleBack: 'Chụp mặt sau CCCD',
      reviewTitleFront: 'Kiểm tra ảnh Mặt trước',
      reviewTitleBack: 'Kiểm tra ảnh Mặt sau',
      reviewSubtitle:
        'Nếu cảm thấy chưa ổn, bạn có thể chụp lại để hệ thống xử lý chính xác hơn.',
      retake: 'Chụp lại',
      confirm: 'Xác nhận',
      mirror: 'Gương',
      switchCam: 'Lật cam',
      zoomLabel: 'Ống kính',
      manualCapture: 'Chụp thủ công',
      back: 'Quay lại',
      retry: 'Thử lại',
      scannerLoading: 'Đang khởi tạo máy quét...',
      scannerReady: 'Sẵn sàng quét thẻ',
      scannerFallback: 'Chế độ chụp theo khung',
      promptFront: 'Đưa mặt trước CCCD vào rõ 4 góc trong khung',
      promptBack: 'Đưa mặt sau CCCD vào rõ 4 góc trong khung',
      wrongSideFront: 'Đang thấy mặt sau — Vui lòng lật sang MẶT TRƯỚC',
      wrongSideBack: 'Đang thấy mặt trước — Vui lòng lật sang MẶT SAU',
      mismatchBackType: 'Loại thẻ mặt sau không khớp với mặt trước đã chụp',
      glareDetected: 'Thẻ đang bị lóa sáng — Nghiêng nhẹ thẻ tránh bóng đèn',
      shakingDetected: 'Thẻ đang rung — Giữ chắc tay để lấy nét...',
      stableHold: 'Đã bắt đủ 4 góc ({card}) — Giữ yên...',
      manualReady: 'Đã nhận diện 4 góc ({card}) — Bấm chụp',
      burstCapturing: 'Đang chụp liên thanh & chọn ảnh sắc nét nhất...',
      blurryRetry: 'Ảnh chưa đủ nét — Đang lấy nét lại, giữ chắc tay...',
      focusTooltip: 'Chạm để lấy nét lại',
      guideValidFront: 'Mặt trước rõ 4 góc',
      guideValidBack: 'Mặt sau rõ 4 góc',
      guideNoGlare: 'Không lóa sáng',
      guideNoCutoff: 'Không mất góc',
    },

    liveness: {
      title: 'Xác thực khuôn mặt',
      soundOn: 'Âm thanh',
      soundOff: 'Tắt tiếng',
      straightPill: 'Mặt thẳng',
      preparingCam: 'Đang chuẩn bị camera...',
      recording: 'Đang ghi hình',
      ready: 'Sẵn sàng',
      modelError: 'Lỗi tải model',
      challengePrefix: 'Thử thách',
      idleDefault: 'Nhấn Bắt đầu để xác thực khuôn mặt',
      startBtn: 'Bắt đầu Liveness',
      failedTitle: 'Xác thực chưa thành công',
      retryBtn: 'Thử lại (bộ câu hỏi mới)',
      backBtn: 'Quay lại',
      noFace: 'Không thấy khuôn mặt — Đưa mặt vào giữa khung',
      multiFace: 'Chỉ cho phép 1 khuôn mặt trong khung hình',
      multiFaceFailed: 'Phát hiện nhiều hơn 1 khuôn mặt trong khung hình.',
      lostFaceFailed: 'Khuôn mặt bị mất khỏi khung hình. Vui lòng thử lại.',
      timeoutFailed:
        'Hết thời gian thực hiện thử thách. Hệ thống sẽ tạo bộ thử thách mới.',
      tooFar: 'Đưa khuôn mặt lại gần camera hơn',
      tooClose: 'Đưa khuôn mặt ra xa camera một chút',
      centerOval: 'Căn chỉnh khuôn mặt vào chính giữa khung',
      keepStraight: 'Giữ mặt thẳng, mở mắt tự nhiên và không nghiêng đầu',
      keepEyesOpen: 'Vui lòng mở mắt tự nhiên khi xác thực',
      eyesClosedFailed:
        'Phát hiện nhắm mắt quá lâu. Vui lòng mở mắt tự nhiên (chỉ chớp mắt khi được yêu cầu).',
      holdSteadyStraight: 'Rất tốt! Giữ yên để bắt đầu thử thách...',
      finalizing: 'Đang hoàn tất video xác thực...',
      preGuideLighting: 'Đủ ánh sáng',
      preGuideNoGlasses: 'Tháo kính, khẩu trang',
      preGuideOnePerson: 'Chỉ 1 người',
      actions: {
        LOOK_STRAIGHT: {
          label: 'Nhìn thẳng',
          instruction: 'Đưa khuôn mặt vào khung và nhìn thẳng',
          speechEn: 'Please look straight at the camera',
        },
        LOOK_LEFT: {
          label: 'Quay trái',
          instruction: 'Từ từ quay mặt sang trái',
          speechEn: 'Turn your head left',
        },
        LOOK_RIGHT: {
          label: 'Quay phải',
          instruction: 'Từ từ quay mặt sang phải',
          speechEn: 'Turn your head right',
        },
        SMILE: {
          label: 'Cười',
          instruction: 'Hãy mỉm cười tươi',
          speechEn: 'Please smile',
        },
        BLINK_EYE: {
          label: 'Chớp mắt',
          instruction: 'Hãy chớp mắt tự nhiên',
          speechEn: 'Blink your eyes',
        },
        INCLINE_LEFT: {
          label: 'Nghiêng trái',
          instruction: 'Nghiêng đầu sang bên trái',
          speechEn: 'Tilt your head left',
        },
        INCLINE_RIGHT: {
          label: 'Nghiêng phải',
          instruction: 'Nghiêng đầu sang bên phải',
          speechEn: 'Tilt your head right',
        },
      },
    },

    review: {
      title: 'Kiểm tra & Gửi xác thực',
      subtitle: 'Kiểm tra lại hình ảnh giấy tờ và video khuôn mặt trước khi gửi',
      frontLabel: 'Mặt trước',
      backLabel: 'Mặt sau',
      portraitLabel: 'Chân dung',
      videoLabel: 'Video',
      retake: 'Chụp lại',
      backToLiveness: 'Quay lại',
      restart: 'Làm lại',
      submit: 'Gửi xác thực',
      resultTitle: 'Kết quả xác thực eKYC',
      scoreMatch: 'TRÙNG KHỚP',
      scoreDoubt: 'NGHI VẤN',
      scoreMismatch: 'KHÔNG KHỚP',
      ocrFullname: 'Họ và tên:',
      ocrNumber: 'Số CCCD:',
      ocrBirthday: 'Ngày sinh:',
      ocrGender: 'Giới tính:',
      ocrAddress: 'Thường trú:',
      submittedFallback: 'Hồ sơ đã được gửi và tiếp nhận thành công.',
      txLabel: 'Mã giao dịch:',
      autoExitPrefix: 'Tự động {action} sau',
      doneNotice: 'Quá trình xác thực đã hoàn tất. Bạn có thể đóng trang này.',
      canCloseTab: 'Đã hoàn tất xác thực. Bạn có thể đóng tab trình duyệt này.',
      sentCloseToHost: 'Đã gửi tín hiệu đóng về trang chủ.',
    },

    camera: {
      notSupported:
        'Trình duyệt không hỗ trợ truy cập camera (cần chạy trên HTTPS hoặc localhost).',
      permissionDenied:
        'Bạn chưa cấp quyền sử dụng camera. Vui lòng cho phép quyền camera trên trình duyệt.',
      notFound: 'Không tìm thấy camera trên thiết bị này.',
      openFailed: 'Không thể mở camera',
    },
  },

  en: {
    docTitle: 'eKYC Identity Verification',
    headerTitle: 'eKYC Verification',
    securityBadge: 'Secured',
    missingSessionTitle: 'Verification session not found',
    missingSessionDesc:
      'Please reopen this page from a valid eKYC verification link provided by the host application.',
    exitClose: 'Close',
    exitBack: 'Back',

    steps: {
      frontFull: 'ID Front',
      frontShort: 'Front',
      backFull: 'ID Back',
      backShort: 'Back',
      livenessFull: 'Liveness',
      livenessShort: 'Liveness',
      reviewFull: 'Result',
      reviewShort: 'Result',
    },

    cardTypes: {
      CCCDCHIP: 'Chip ID Card',
      CC: 'Citizen ID (New)',
      CCCD: '12-digit ID Card',
      CMND9SO: '9-digit ID Card',
      PASSPORT: 'Passport',
      UNKNOWN: 'Identity Document',
    },

    cardCapture: {
      titleFront: 'Capture ID Front',
      titleBack: 'Capture ID Back',
      reviewTitleFront: 'Review Front Photo',
      reviewTitleBack: 'Review Back Photo',
      reviewSubtitle:
        'If the photo is blurry or glary, please retake it for better accuracy.',
      retake: 'Retake',
      confirm: 'Confirm',
      mirror: 'Mirror',
      switchCam: 'Flip',
      zoomLabel: 'Lens',
      manualCapture: 'Manual Capture',
      back: 'Back',
      retry: 'Retry',
      scannerLoading: 'Initializing scanner...',
      scannerReady: 'Ready to scan card',
      scannerFallback: 'Guide-frame mode',
      promptFront: 'Place the front of your ID card within the 4 corners',
      promptBack: 'Place the back of your ID card within the 4 corners',
      wrongSideFront: 'Back side detected — Please flip to the FRONT side',
      wrongSideBack: 'Front side detected — Please flip to the BACK side',
      mismatchBackType: 'Back card type does not match the front side',
      glareDetected: 'Glare detected — Tilt the card slightly away from light',
      shakingDetected: 'Card is moving — Hold steady to focus...',
      stableHold: '4 corners locked ({card}) — Hold steady...',
      manualReady: '4 corners detected ({card}) — Tap to capture',
      burstCapturing: 'Capturing burst & selecting sharpest frame...',
      blurryRetry: 'Image too blurry — Refocusing, hold steady...',
      focusTooltip: 'Tap to refocus',
      guideValidFront: 'Front, all 4 corners',
      guideValidBack: 'Back, all 4 corners',
      guideNoGlare: 'No glare',
      guideNoCutoff: 'No cut-off corners',
    },

    liveness: {
      title: 'Face Liveness Check',
      soundOn: 'Sound',
      soundOff: 'Muted',
      straightPill: 'Straight',
      preparingCam: 'Preparing camera...',
      recording: 'Recording',
      ready: 'Ready',
      modelError: 'Model error',
      challengePrefix: 'Challenge',
      idleDefault: 'Press Start to begin face verification',
      startBtn: 'Start Liveness',
      failedTitle: 'Verification Failed',
      retryBtn: 'Try Again (new challenges)',
      backBtn: 'Back',
      noFace: 'No face detected — Center your face in the frame',
      multiFace: 'Only 1 face is allowed in the frame',
      multiFaceFailed: 'Multiple faces detected in the frame.',
      lostFaceFailed: 'Face moved out of frame. Please try again.',
      timeoutFailed: 'Challenge timed out. Generating new challenges.',
      tooFar: 'Move your face closer to the camera',
      tooClose: 'Move your face slightly further away',
      centerOval: 'Align your face in the center of the frame',
      keepStraight: 'Look straight ahead with eyes open',
      keepEyesOpen: 'Please keep your eyes open naturally during verification',
      eyesClosedFailed:
        'Eyes stayed closed for too long. Please keep your eyes open naturally.',
      holdSteadyStraight: 'Great! Hold steady to begin verification...',
      finalizing: 'Finalizing verification video...',
      preGuideLighting: 'Good lighting',
      preGuideNoGlasses: 'No glasses / mask',
      preGuideOnePerson: '1 person only',
      actions: {
        LOOK_STRAIGHT: {
          label: 'Straight',
          instruction: 'Center your face and look straight ahead',
          speechEn: 'Please look straight at the camera',
        },
        LOOK_LEFT: {
          label: 'Turn Left',
          instruction: 'Slowly turn your head to the left',
          speechEn: 'Turn your head left',
        },
        LOOK_RIGHT: {
          label: 'Turn Right',
          instruction: 'Slowly turn your head to the right',
          speechEn: 'Turn your head right',
        },
        SMILE: {
          label: 'Smile',
          instruction: 'Please smile naturally',
          speechEn: 'Please smile',
        },
        BLINK_EYE: {
          label: 'Blink',
          instruction: 'Blink your eyes naturally',
          speechEn: 'Blink your eyes',
        },
        INCLINE_LEFT: {
          label: 'Tilt Left',
          instruction: 'Tilt your head to the left',
          speechEn: 'Tilt your head left',
        },
        INCLINE_RIGHT: {
          label: 'Tilt Right',
          instruction: 'Tilt your head to the right',
          speechEn: 'Tilt your head right',
        },
      },
    },

    review: {
      title: 'Review & Submit',
      subtitle: 'Verify your ID photos and liveness video before submitting',
      frontLabel: 'Front',
      backLabel: 'Back',
      portraitLabel: 'Portrait',
      videoLabel: 'Video',
      retake: 'Retake',
      backToLiveness: 'Redo',
      restart: 'Start Over',
      submit: 'Submit Verification',
      resultTitle: 'eKYC Verification Result',
      scoreMatch: 'MATCHED',
      scoreDoubt: 'UNCERTAIN',
      scoreMismatch: 'MISMATCH',
      ocrFullname: 'Full Name:',
      ocrNumber: 'ID Number:',
      ocrBirthday: 'Date of Birth:',
      ocrGender: 'Gender:',
      ocrAddress: 'Address:',
      submittedFallback: 'Your verification has been submitted successfully.',
      txLabel: 'Transaction ID:',
      autoExitPrefix: 'Auto {action} in',
      doneNotice: 'Verification complete. You may close this page.',
      canCloseTab: 'Verification complete. You may close this browser tab.',
      sentCloseToHost: 'Close signal sent to host page.',
    },

    camera: {
      notSupported:
        'Camera access is not supported by this browser (HTTPS or localhost required).',
      permissionDenied:
        'Camera permission denied. Please allow camera access in your browser settings.',
      notFound: 'No camera device found.',
      openFailed: 'Could not open camera',
    },
  },
};
