import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileCode2,
  KeyRound,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  executeEmbedExit,
  postMessageToHost,
  type EmbedContext,
} from '../utils/embedContext';
import {
  createTestSessionViaWs,
  DEFAULT_API_BASE_URL,
  DEMO_TEST_API_KEY,
  PROD_WS_URL,
  submitEkycDemo,
  submitEkycToServer,
  type EkycSubmitResult,
} from '../services/ekycApi';
import {
  CARD_TYPE_LABELS,
  LIVENESS_ACTION_META,
  type EkycSessionData,
  type EkycStep,
} from '../types/ekyc';

interface ReviewStepProps {
  session: EkycSessionData;
  initialSessionId?: string;
  initialApiKey?: string;
  customData?: string;
  isDebugMode?: boolean;
  embedContext?: EmbedContext;
  onLog?: (
    level: 'info' | 'success' | 'warn' | 'error',
    step: string,
    message: string,
    detail?: string
  ) => void;
  onJumpToStep: (step: EkycStep) => void;
  onRestart: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadUrl(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function renderScoreBadge(score?: number) {
  if (score === 1 || score === 2) {
    return (
      <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
        TRÙNG KHỚP
      </span>
    );
  }
  if (score === 3) {
    return (
      <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300">
        NGHI VẤN
      </span>
    );
  }
  if (score === -1) {
    return (
      <span className="rounded-full bg-rose-500/20 px-3 py-1 text-xs font-bold text-rose-300">
        KHÔNG KHỚP
      </span>
    );
  }
  return null;
}

export function ReviewStep({
  session,
  initialSessionId = '',
  initialApiKey = '',
  customData = '',
  isDebugMode = false,
  embedContext = {
    mode: 'standalone',
    redirectUrl: '',
    exitLabel: 'Quay lại',
    canAutoExit: false,
  },
  onLog,
  onJumpToStep,
  onRestart,
}: ReviewStepProps) {
  const [sessionId, setSessionId] = useState(() => String(initialSessionId ?? ''));
  const [apiKey, setApiKey] = useState(() =>
    initialApiKey || (isDebugMode ? DEMO_TEST_API_KEY : '')
  );
  const [customDataValue, setCustomDataValue] = useState(customData);
  const [creatingSession, setCreatingSession] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<EkycSubmitResult | null>(null);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [exitNotice, setExitNotice] = useState<string | null>(null);

  const { frontCard, backCard, liveness } = session;
  const hasUrlSession = Boolean(initialSessionId);

  const handleCreateTestSession = async () => {
    setCreatingSession(true);
    setSubmitError(null);
    try {
      const created = await createTestSessionViaWs(PROD_WS_URL, apiKey.trim());
      setSessionId(created);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Không tạo được session qua WebSocket'
      );
    } finally {
      setCreatingSession(false);
    }
  };

  const handleSubmitServer = async () => {
    setSubmitting(true);
    setSubmitError(null);
    const cleanSession = String(sessionId ?? '').trim();
    const cleanApiKey = apiKey.trim();
    const cleanCustomData = customDataValue.trim();

    onLog?.(
      'info',
      'API_VERIFY',
      `Đang gửi ảnh${cleanSession ? ` + session (${cleanSession})` : ' (không dùng session)'} lên ${DEFAULT_API_BASE_URL}/v2/verify...`,
      cleanCustomData ? `custom_data=${cleanCustomData}` : undefined
    );
    try {
      const res = await submitEkycToServer(session, {
        apiBaseUrl: DEFAULT_API_BASE_URL,
        session: cleanSession || undefined,
        apiKey: cleanApiKey,
        origin: 'web',
        customData: cleanCustomData || undefined,
      });
      setSubmitResult(res);
      postMessageToHost({
        source: 'ekyc-web',
        event: 'ekyc:complete',
        session: res.session,
        transactionId: res.transactionId,
        data: res.verifyResponse,
      });
      if (!isDebugMode && embedContext.canAutoExit) {
        setCountdownSec(10);
      }
      onLog?.(
        'success',
        'API_VERIFY',
        `BE phản hồi thành công (Tx: ${res.transactionId}, Score: ${res.verifyResponse?.Score ?? 'N/A'})`,
        `Video upload: ${res.videoUploadStatus}${res.videoUploadMessage ? ` (${res.videoUploadMessage})` : ''}`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Lỗi khi gửi dữ liệu lên server';
      setSubmitError(msg);
      onLog?.('error', 'API_VERIFY', `Gửi server thất bại: ${msg}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePackageDemo = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await submitEkycDemo(session);
      setSubmitResult(res);
    } finally {
      setSubmitting(false);
    }
  };

  const videoExt = liveness?.videoMimeType.includes('mp4') ? 'mp4' : 'webm';
  const verifyRes = submitResult?.verifyResponse;
  const userOcr = verifyRes?.User;

  const handleExitNow = () => {
    setCountdownSec(null);
    const handled = executeEmbedExit(embedContext, {
      source: 'ekyc-web',
      event: 'ekyc:close',
      session: submitResult?.session,
      transactionId: submitResult?.transactionId,
      data: submitResult?.verifyResponse,
    });
    if (!handled) {
      setExitNotice('Đã hoàn tất xác thực. Bạn có thể đóng tab trình duyệt này.');
    } else if (embedContext.mode === 'iframe') {
      setExitNotice('Đã gửi tín hiệu đóng về trang chủ.');
    }
  };

  // 10-second auto-redirect / auto-close countdown after verification completes
  useEffect(() => {
    if (countdownSec === null) return;
    if (countdownSec <= 0) {
      handleExitNow();
      return;
    }
    const timer = window.setTimeout(() => {
      setCountdownSec((s) => (s !== null ? s - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdownSec]);

  // After BE responds in Production UI, show a clean single-screen result card
  if (!isDebugMode && submitResult) {
    return (
      <div className="flex min-h-0 flex-1 flex-col justify-between gap-3">
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-base font-semibold text-white">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            Kết quả xác thực eKYC
          </div>
          {renderScoreBadge(verifyRes?.Score)}
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5 sm:p-4">
          {/* Compact 3-photo strip */}
          <div className="grid grid-cols-3 gap-2">
            {frontCard && (
              <img
                src={frontCard.dataUrl}
                alt="CCCD Mặt trước"
                className="aspect-[16/10] w-full rounded-lg border border-slate-800 bg-black object-contain"
              />
            )}
            {backCard && (
              <img
                src={backCard.dataUrl}
                alt="CCCD Mặt sau"
                className="aspect-[16/10] w-full rounded-lg border border-slate-800 bg-black object-contain"
              />
            )}
            {liveness && (
              <img
                src={liveness.straightFace.dataUrl}
                alt="Chân dung"
                className="aspect-[16/10] w-full rounded-lg border border-slate-800 bg-black object-contain"
              />
            )}
          </div>

          {userOcr ? (
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs sm:grid-cols-2">
              {userOcr.Fullname && (
                <div>
                  <span className="text-slate-400">Họ và tên: </span>
                  <strong className="text-white">{userOcr.Fullname}</strong>
                </div>
              )}
              {userOcr.Number && (
                <div>
                  <span className="text-slate-400">Số CCCD: </span>
                  <strong className="text-white">{userOcr.Number}</strong>
                </div>
              )}
              {userOcr.Birthday && (
                <div>
                  <span className="text-slate-400">Ngày sinh: </span>
                  <strong className="text-white">{userOcr.Birthday}</strong>
                </div>
              )}
              {userOcr.Gender && (
                <div>
                  <span className="text-slate-400">Giới tính: </span>
                  <strong className="text-white">{userOcr.Gender}</strong>
                </div>
              )}
              {userOcr.PermanentAddress && (
                <div className="sm:col-span-2">
                  <span className="text-slate-400">Thường trú: </span>
                  <strong className="text-white">{userOcr.PermanentAddress}</strong>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Hồ sơ đã được gửi và tiếp nhận thành công.
            </p>
          )}

          <p className="text-[11px] text-slate-500">
            Mã giao dịch: <span className="font-mono text-slate-300">{submitResult.transactionId}</span>
          </p>

          {countdownSec !== null && (
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-center text-xs text-sky-200">
              Tự động {embedContext.exitLabel.toLowerCase()} sau{' '}
              <strong className="font-bold text-white">{countdownSec}s</strong>...
            </div>
          )}

          {exitNotice && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-center text-xs text-emerald-200">
              {exitNotice}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setCountdownSec(null);
              onRestart();
            }}
            className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 sm:text-sm"
          >
            <RotateCcw className="h-4 w-4" />
            Thực hiện lại
          </button>

          {embedContext.canAutoExit && (
            <button
              type="button"
              onClick={handleExitNow}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
            >
              {embedContext.exitLabel === 'Đóng' ? (
                <X className="h-4 w-4" />
              ) : (
                <ArrowLeft className="h-4 w-4" />
              )}
              {embedContext.exitLabel}
              {countdownSec !== null ? ` (${countdownSec}s)` : ''}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 sm:gap-3">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-white sm:text-base">
            Kiểm tra &amp; Gửi xác thực
          </h2>
          <p className="hidden text-xs text-slate-400 sm:block">
            Kiểm tra lại hình ảnh giấy tờ và video khuôn mặt trước khi gửi
          </p>
        </div>
      </div>

      {/* Main content area: fits cleanly in 1 screen on both mobile & laptop */}
      <div
        className={`flex min-h-0 flex-1 flex-col gap-2.5 ${
          isDebugMode ? 'overflow-y-auto pr-0.5' : ''
        }`}
      >
        {/* 4-card media grid: 2x2 on mobile & laptop */}
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5">
          {frontCard && (
            <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-2.5 py-1.5">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold text-white">Mặt trước</p>
                  <p className="hidden truncate text-[10px] text-slate-400 sm:block">
                    {CARD_TYPE_LABELS[frontCard.cardType]}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToStep('FRONT_CARD')}
                  className="shrink-0 rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
                >
                  Chụp lại
                </button>
              </div>
              <div className="min-h-0 flex-1 bg-black p-1">
                <img
                  src={frontCard.dataUrl}
                  alt="CCCD Front"
                  className="h-full w-full object-contain"
                />
              </div>
            </div>
          )}

          {backCard && (
            <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-2.5 py-1.5">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold text-white">Mặt sau</p>
                  <p className="hidden truncate text-[10px] text-slate-400 sm:block">
                    {CARD_TYPE_LABELS[backCard.cardType]}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToStep('BACK_CARD')}
                  className="shrink-0 rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
                >
                  Chụp lại
                </button>
              </div>
              <div className="min-h-0 flex-1 bg-black p-1">
                <img
                  src={backCard.dataUrl}
                  alt="CCCD Back"
                  className="h-full w-full object-contain"
                />
              </div>
            </div>
          )}

          {liveness && (
            <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-2.5 py-1.5">
                <p className="truncate text-[11px] font-semibold text-white">Chân dung</p>
                {isDebugMode && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadUrl(liveness.straightFace.dataUrl, 'liveness_img.jpg')
                    }
                    className="rounded border border-slate-700 p-1 text-slate-300 hover:bg-slate-800"
                  >
                    <Download className="h-3 w-3" />
                  </button>
                )}
              </div>
              <div className="min-h-0 flex-1 bg-black p-1">
                <img
                  src={liveness.straightFace.dataUrl}
                  alt="Straight face"
                  className="h-full w-full object-contain"
                />
              </div>
            </div>
          )}

          {liveness && (
            <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
              <div className="flex shrink-0 items-center justify-between border-b border-slate-800 px-2.5 py-1.5">
                <p className="truncate text-[11px] font-semibold text-white">
                  Video ({(liveness.durationMs / 1000).toFixed(1)}s)
                </p>
                <button
                  type="button"
                  onClick={() => onJumpToStep('LIVENESS')}
                  className="shrink-0 rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
                >
                  Quay lại
                </button>
              </div>
              <div className="min-h-0 flex-1 bg-black p-1">
                <video
                  src={liveness.videoUrl}
                  controls
                  playsInline
                  className="h-full w-full object-contain"
                />
              </div>
            </div>
          )}
        </div>

        {/* Debug-only panels (flag=debug in DEV) */}
        {isDebugMode && (
          <>
            {liveness && liveness.challengeSnapshots.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <p className="mb-2 text-[11px] font-semibold text-slate-300">
                  Ảnh chụp theo thử thách (liveness_1..{liveness.challengeSnapshots.length})
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {liveness.challengeSnapshots.map((snap, idx) => (
                    <div
                      key={idx}
                      className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950"
                    >
                      <img
                        src={snap.dataUrl}
                        alt={`Challenge ${idx + 1}`}
                        className="aspect-[4/3] w-full object-cover"
                      />
                      <div className="px-1.5 py-1 text-center text-[10px] text-slate-300">
                        {snap.action
                          ? LIVENESS_ACTION_META[snap.action].label
                          : `Bước ${idx + 1}`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-white">
                  Debug: Session &amp; API Key
                </p>
                <span className="text-[11px] text-slate-400">
                  <code className="text-sky-300">ekyc.mdcsoftware.com.vn/api/v2</code>
                </span>
              </div>

              <div className="mt-2.5 flex flex-col gap-2.5">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] text-slate-300">
                      Session ID (tùy chọn){hasUrlSession ? ' — từ URL' : ''}
                    </label>
                    <input
                      type="text"
                      value={sessionId}
                      onChange={(e) => setSessionId(e.target.value)}
                      placeholder="Để trống nếu gửi trực tiếp"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="flex items-center gap-1 text-[11px] text-slate-300">
                      <KeyRound className="h-3 w-3 text-amber-400" />
                      API Key
                    </label>
                    <input
                      type="text"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] text-slate-300">Custom Data</label>
                  <input
                    type="text"
                    value={customDataValue}
                    onChange={(e) => setCustomDataValue(e.target.value)}
                    placeholder="custom_data..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus:border-sky-500 focus:outline-none"
                  />
                </div>

                {!hasUrlSession && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5">
                    <span className="text-[11px] text-slate-400">
                      Tạo nhanh Session qua WebSocket:
                    </span>
                    <button
                      type="button"
                      disabled={creatingSession || !apiKey.trim()}
                      onClick={handleCreateTestSession}
                      className="flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-300 disabled:opacity-50"
                    >
                      {creatingSession ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Sparkles className="h-3 w-3" />
                      )}
                      Tạo Session (WS)
                    </button>
                  </div>
                )}
              </div>
            </div>

            {submitResult && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-emerald-300">
                    {submitResult.mode === 'live'
                      ? `Server Response (Tx: ${submitResult.transactionId})`
                      : `Demo Package (Tx: ${submitResult.transactionId})`}
                  </span>
                  {renderScoreBadge(verifyRes?.Score)}
                </div>

                {verifyRes && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[11px] text-sky-300">
                      Xem JSON thô (/v2/verify)
                    </summary>
                    <pre className="mt-1.5 max-h-48 overflow-auto rounded-lg bg-slate-950 p-2 text-[10px] text-slate-300">
                      {JSON.stringify(verifyRes, null, 2)}
                    </pre>
                  </details>
                )}

                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-left font-mono text-[11px] text-slate-300">
                    <tbody>
                      {submitResult.filesSummary.map((item) => (
                        <tr key={item.field} className="border-t border-slate-800/70">
                          <td className="py-1 pr-2 text-sky-300">{item.field}</td>
                          <td className="py-1 pr-2">{item.name}</td>
                          <td className="py-1 text-right">{formatBytes(item.sizeBytes)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {liveness && (
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadUrl(liveness.videoUrl, `liveness_video.${videoExt}`)
                      }
                      className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300"
                    >
                      <Download className="h-3 w-3" />
                      Tải video
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {submitError && (
        <div className="flex shrink-0 items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Bottom action bar */}
      <div className="flex shrink-0 items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onRestart}
          className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 sm:text-sm"
        >
          <RotateCcw className="h-4 w-4" />
          Làm lại
        </button>

        <div className="flex flex-1 items-center justify-end gap-2">
          {isDebugMode && (
            <button
              type="button"
              disabled={submitting}
              onClick={handlePackageDemo}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
            >
              <FileCode2 className="h-4 w-4" />
              Đóng gói Demo
            </button>
          )}

          <button
            type="button"
            disabled={submitting || (!String(sessionId ?? '').trim() && !apiKey.trim())}
            onClick={handleSubmitServer}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50 sm:flex-none"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Gửi xác thực
          </button>
        </div>
      </div>
    </div>
  );
}
