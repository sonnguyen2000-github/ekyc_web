# ekyc_web — Architecture & Behavior Reference

> Single source of truth for internal architecture, flows, thresholds, and platform gotchas. Update the relevant section whenever code changes alter any of these.

## 1. eKYC Flow (`src/App.tsx`)

1. **`SESSION_SETUP`** (only when `?debug=1` or missing `?session=` in debug mode): Manual proxy URL and session configuration via `SessionSetupStep.tsx`.
2. **`FRONT_CARD`**: `CardCaptureStep.tsx` + `cardDetector.ts` detect 4 corners of `CMND9SO`, `CCCD`, or `PASSPORT`, validate sharpness & glare, warp perspective, and burst-capture to pick the sharpest image. Corner overlay draws dots only (text labels `TL`/`TR`/`BR`/`BL` are hidden).
3. **`BACK_CARD`**: Captures back of ID card and verifies card type matches front; skipped automatically for `PASSPORT`.
4. **`LIVENESS`** (`LivenessStep.tsx`):
   - **`IDLE`**: `LivenessPreStartGuide` (inline Lucide icons for zero SVG fetch delay: lighting, no glasses/mask, 1 person).
   - **`FACE_ALIGN`**: User centers face in the 11:14 oval at proper distance, looking straight with eyes open (`STRAIGHT_HOLD_MS = 450ms`). UI uses neutral copy (`holdSteadyStraight`) and never discloses portrait capture. Ensures at least 1 eyes-open straight candidate exists before advancing.
   - **`CHALLENGES`**: `LivenessVideoRecorder` starts (`900_000` bps; prefers `video/mp4` H.264, falls back to `video/webm`). User completes 3 random challenges from `RANDOM_CHALLENGE_POOL` (`10s` timeout each; `ACTION_HOLD_MS = 200ms` except `BLINK_EYE`).
   - **Silent 5-shot portrait capture**: Across `FACE_ALIGN` and `CHALLENGES`, up to `5` valid `LOOK_STRAIGHT` frames (`SILENT_PORTRAIT_MIN_INTERVAL_MS = 350ms`) are captured silently and scored by `estimateSharpness(canvas)` minus head-pose (`yaw`/`pitch`/`roll`) and blink penalties.
   - **Eye-open enforcement**:
     - `LOOK_LEFT`, `LOOK_RIGHT`, `SMILE`, `INCLINE_LEFT`, `INCLINE_RIGHT` require `areEyesOpen(metrics)` (`leftBlinkScore < 0.3 && rightBlinkScore < 0.3`).
     - `BLINK_EYE` requires `seenEyesOpenForBlinkRef` (eyes must be open prior to blinking).
     - Natural blinks (~150–400ms) pass undisturbed; continuous closed eyes `>= 500ms` during `FACE_ALIGN` reset hold with `keepEyesOpen`, and `> 1500ms` during `CHALLENGES` fail with `eyesClosedFailed`.
   - **`FINALIZING`**: Stops recorder and selects the highest-scoring portrait candidate as `straightFace` (with fallback snapshot if empty).
5. **`REVIEW`** (`ReviewStep.tsx`): Equal-height 4-card grid (front, back, portrait, video), submits multipart form via `ekycApi.ts`, and triggers embed exit / 3s auto-close countdown in popup/redirect mode.

---

## 2. File Mapping & Non-Obvious Gotchas

### Core & State
- `src/main.tsx`: Mounts `App` inside `I18nProvider`.
- `src/App.tsx`: Step state machine, query params (`session`, `proxy_url`, `debug`, `lang`), embed header/exit, and debug `LogPanel`.
- `src/types/ekyc.ts`: Domain types (`EkycStep`, `NationalIdType`, `LivenessActionType`, `CapturedCard`, `CapturedFacePhoto`, `LivenessResult`, `EkycSessionData`) and `LIVENESS_ACTION_META`.

### Components (`src/components/`)
- `StepIndicator.tsx`: 4-step progress bar (`FRONT_CARD`, `BACK_CARD`, `LIVENESS`, `REVIEW`), centered on both mobile and desktop.
- `SessionSetupStep.tsx`: Debug session/proxy form.
- `CardCaptureStep.tsx`: TFLite detection loop, corner polygon overlay, burst sharpness selection, and manual frame-capture fallback.
- `CardCaptureGuide.tsx`: Card capture visual hints.
- `LivenessStep.tsx`: Adaptive RAF loop (`MIN_LIVENESS_DETECT_INTERVAL_MS = 75ms`, ~13 FPS cap to prevent iOS thermal throttling & Android lag), `FACE_ALIGN` + 3-challenge flow, silent 5-shot portrait scoring, eye-closed monitoring, and audio prompts.
- `LivenessGuideIcons.tsx`: `FaceSilhouetteOverlay` (11:14 aspect-locked SVG mask), `LivenessPreStartGuide`, `LivenessActionIllustration`.
- `ReviewStep.tsx`: 4-card review grid, API submission, score display, and 3s auto-close countdown for popup/redirect mode.
- `FigmaIcon.tsx`: Loads SVGs from `public/icons/figma/` via `publicAsset()`.
- `LogPanel.tsx`: Collapsible debug log drawer.

### Services (`src/services/`)
- `cardDetector.ts`: TFLite card detector (`edge-s-cc-fp16.tflite`, `labels-chip.txt`, `416x416` input, `confidenceThreshold: 0.35`, `nmsIouThreshold: 0.6`).
- `livenessDetector.ts`: MediaPipe `FaceLandmarker` wrapper, `LIVENESS_THRESHOLDS`, `areEyesOpen()`, `areEyesClosed()`, `evaluateLivenessAction()`, `generateRandomChallenges()`. **Gotcha:** Forces CPU delegate on Android to avoid Adreno/Mali WebGL detection failures.
- `videoRecorder.ts`: `LivenessVideoRecorder` (`MediaRecorder` wrapper preferring MP4/H.264).
- `ekycApi.ts`: Proxy URL normalization and multipart upload (`liveness_img` from `straightFace.blob`, card images, liveness video).

### Hooks, i18n & Utils
- `src/hooks/useCamera.ts`: `getUserMedia` lifecycle, front/rear camera flip, physical hardware lens switching (`1x`/`2x` only, no digital zoom), and mirror state.
- `src/i18n/I18nContext.tsx` & `src/i18n/translations.ts`: `?lang=vi|en` (defaults to `vi`); all UI copy lives here.
- `src/utils/perspectiveWarp.ts`: 4-corner perspective warp, `estimateSharpness()` (Laplacian variance), glare ROI metrics, `canvasToJpegBlob()`.
- `src/utils/audio.ts`: Plays `/audio/*.mp3` (`vi`) or Web Speech API (`en`) with mute support.
- `src/utils/embedContext.ts`: Detects `iframe` / `popup` / `standalone`, normalizes `redirect_url` / `back_link` / `return_url`, posts `ekyc:complete` / `ekyc:cancel` / `ekyc:close`.
- `src/utils/publicAsset.ts`: Prefixes `public/` paths with `import.meta.env.BASE_URL` for subpath hosting (e.g. `VITE_BASE=/ekyc_web/`).
