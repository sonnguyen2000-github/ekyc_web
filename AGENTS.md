# ekyc_web

Read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) before editing code — it holds the file mapping, eKYC state machine, thresholds, and non-obvious platform gotchas (Android WebGL delegate, silent portrait capture, embed postMessage).

## Workflow

1. **Read** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for any task touching `src/` or `public/`.
2. **Reuse** existing helpers: `estimateSharpness` and `canvasToJpegBlob` in `src/utils/perspectiveWarp.ts`, `areEyesOpen` / `areEyesClosed` / `evaluateLivenessAction` in `src/services/livenessDetector.ts`, `publicAsset()` in `src/utils/publicAsset.ts`, and `useI18n()` in `src/i18n/I18nContext.tsx`.
3. **Sync** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) in the same change whenever you add, rename, or remove files, or alter flows, thresholds, API payloads, query params, or UI behavior.
4. **Verify** with `npx tsc --noEmit && npm run build` until green, with every modified file and behavior accounted for in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
