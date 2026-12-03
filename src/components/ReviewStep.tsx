import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode2,
  KeyRound,
  Loader2,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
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
        TRÙNG KHỚP (Score: {score})
      </span>
    );
  }
  if (score === 3) {
    return (
      <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300">
        NGHI VẤN (Score: {score})
      </span>
    );
  }
  if (score === -1) {
    return (
      <span className="rounded-full bg-rose-500/20 px-3 py-1 text-xs font-bold text-rose-300">
        KHÔNG KHỚP (Score: {score})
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
  onLog,
  onJumpToStep,
  onRestart,
}: ReviewStepProps) {
  const [sessionId, setSessionId] = useState(() => String(initialSessionId ?? ''));
  const [apiKey, setApiKey] = useState(() => initialApiKey || DEMO_TEST_API_KEY);
  const [customDataValue, setCustomDataValue] = useState(customData);
  const [creatingSession, setCreatingSession] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<EkycSubmitResult | null>(null);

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

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Xem lại &amp; Gửi xác thực eKYC
          </h2>
          <p className="text-xs text-slate-400">
            Kiểm tra ảnh CCCD, ảnh mặt thẳng &amp; video liveness trước khi gửi lên server Production
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          {hasUrlSession ? 'Session từ URL' : 'Sẵn sàng test Production'}
        </span>
      </div>

      {/* CCCD Front & Back */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {frontCard && (
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
              <div>
                <p className="text-xs font-semibold text-white">CCCD Mặt trước</p>
                <p className="text-[11px] text-slate-400">
                  {CARD_TYPE_LABELS[frontCard.cardType]} • {frontCard.width}×{frontCard.height} •{' '}
                  {formatBytes(frontCard.blob.size)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => downloadUrl(frontCard.dataUrl, 'front_img.jpg')}
                  title="Tải ảnh mặt trước"
                  className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onJumpToStep('FRONT_CARD')}
                  className="rounded-lg border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                >
                  Chụp lại
                </button>
              </div>
            </div>
            <img
              src={frontCard.dataUrl}
              alt="CCCD Front"
              className="aspect-[16/10] w-full bg-black object-contain"
            />
          </div>
        )}

        {backCard && (
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
              <div>
                <p className="text-xs font-semibold text-white">CCCD Mặt sau</p>
                <p className="text-[11px] text-slate-400">
                  {CARD_TYPE_LABELS[backCard.cardType]} • {backCard.width}×{backCard.height} •{' '}
                  {formatBytes(backCard.blob.size)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => downloadUrl(backCard.dataUrl, 'back_img.jpg')}
                  title="Tải ảnh mặt sau"
                  className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onJumpToStep('BACK_CARD')}
                  className="rounded-lg border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                >
                  Chụp lại
                </button>
              </div>
            </div>
            <img
              src={backCard.dataUrl}
              alt="CCCD Back"
              className="aspect-[16/10] w-full bg-black object-contain"
            />
          </div>
        )}
      </div>

      {/* Straight face photo + Liveness video */}
      {liveness && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
              <div>
                <p className="text-xs font-semibold text-white">
                  Ảnh mặt nhìn thẳng (liveness_img)
                </p>
                <p className="text-[11px] text-slate-400">
                  {liveness.straightFace.width}×{liveness.straightFace.height} •{' '}
                  {formatBytes(liveness.straightFace.blob.size)}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadUrl(liveness.straightFace.dataUrl, 'liveness_img.jpg')
                }
                title="Tải ảnh mặt thẳng"
                className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            </div>
            <img
              src={liveness.straightFace.dataUrl}
              alt="Straight face"
              className="aspect-[4/3] w-full bg-black object-contain"
            />
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
              <div>
                <p className="text-xs font-semibold text-white">
                  Video Liveness (verify_video)
                </p>
                <p className="text-[11px] text-slate-400">
                  {(liveness.durationMs / 1000).toFixed(1)}s • {liveness.videoMimeType} •{' '}
                  {formatBytes(liveness.videoBlob.size)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    downloadUrl(liveness.videoUrl, `liveness_video.${videoExt}`)
                  }
                  title="Tải video liveness"
                  className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onJumpToStep('LIVENESS')}
                  className="rounded-lg border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800"
                >
                  Quay lại
                </button>
              </div>
            </div>
            <video
              src={liveness.videoUrl}
              controls
              playsInline
              className="aspect-[4/3] w-full bg-black object-contain"
            />
          </div>
        </div>
      )}

      {/* Challenge Snapshots */}
      {liveness && liveness.challengeSnapshots.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <p className="mb-3 text-xs font-semibold text-slate-300">
            Ảnh chụp theo từng thử thách (liveness_1..{liveness.challengeSnapshots.length})
          </p>
          <div className="grid grid-cols-3 gap-3">
            {liveness.challengeSnapshots.map((snap, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950"
              >
                <img
                  src={snap.dataUrl}
                  alt={`Challenge ${idx + 1}`}
                  className="aspect-[4/3] w-full object-cover"
                />
                <div className="px-2 py-1.5 text-center text-[11px] text-slate-300">
                  {snap.action ? LIVENESS_ACTION_META[snap.action].label : `Bước ${idx + 1}`}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Session & Production Server Box */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-white">
            Cấu hình Session gửi Server Production
          </p>
          <span className="text-[11px] text-slate-400">
            Endpoint: <code className="text-sky-300">ekyc.mdcsoftware.com.vn/api/v2</code>
          </span>
        </div>

        <div className="mt-3 flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-medium text-slate-300">
                Session ID (tùy chọn){hasUrlSession ? ' — từ URL query' : ''}
              </label>
              <input
                type="text"
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
                placeholder="Để trống nếu gửi trực tiếp không cần session"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="flex items-center gap-1 text-[11px] font-medium text-slate-300">
                <KeyRound className="h-3 w-3 text-amber-400" />
                API Key {initialApiKey ? '(từ URL query)' : '(mặc định key test)'}
              </label>
              <input
                type="text"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Nhập api_key..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-medium text-slate-300">
              Custom Data (tùy chọn — gửi kèm trong <code className="text-sky-300">custom_data</code>)
            </label>
            <input
              type="text"
              value={customDataValue}
              onChange={(e) => setCustomDataValue(e.target.value)}
              placeholder='Ví dụ: {"user_id":"123"} hoặc bỏ trống'
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          {!hasUrlSession && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2">
              <span className="text-[11px] text-slate-400">
                Chưa có Session ID? Tạo nhanh qua WebSocket bằng API Key ở trên.
              </span>
              <button
                type="button"
                disabled={creatingSession || !apiKey.trim()}
                onClick={handleCreateTestSession}
                className="flex min-h-[32px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/25 disabled:opacity-50"
              >
                {creatingSession ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Tạo Session (WS)
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Error banner */}
      {submitError && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Server or Demo Result */}
      {submitResult && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              {submitResult.mode === 'live'
                ? `Kết quả từ Server Production (Tx: ${submitResult.transactionId})`
                : `Đã đóng gói Demo (Tx: ${submitResult.transactionId})`}
            </div>
            {renderScoreBadge(verifyRes?.Score)}
          </div>

          {submitResult.mode === 'live' && (
            <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-300">
              <span>
                Session: <code className="text-sky-300">{submitResult.session}</code>
              </span>
              {verifyRes?.Match && (
                <span>
                  Match: <strong className="text-white">{verifyRes.Match}</strong>
                </span>
              )}
              <span>
                Upload Video:{' '}
                <strong
                  className={
                    submitResult.videoUploadStatus === 'uploaded'
                      ? 'text-emerald-300'
                      : 'text-amber-300'
                  }
                >
                  {submitResult.videoUploadStatus === 'uploaded'
                    ? 'Thành công'
                    : submitResult.videoUploadMessage || submitResult.videoUploadStatus}
                </strong>
              </span>
            </div>
          )}

          {/* OCR User info returned by BE */}
          {userOcr && (
            <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs sm:grid-cols-2">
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
          )}

          {verifyRes && (
            <details className="mt-3">
              <summary className="cursor-pointer text-[11px] font-medium text-sky-300">
                Xem JSON thô từ Server (/v2/verify)
              </summary>
              <pre className="mt-2 max-h-60 overflow-auto rounded-xl bg-slate-950 p-3 text-[11px] text-slate-300">
                {JSON.stringify(verifyRes, null, 2)}
              </pre>
            </details>
          )}

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="border-b border-emerald-500/20 text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="py-1.5 pr-3">Form Field</th>
                  <th className="py-1.5 pr-3">Filename</th>
                  <th className="py-1.5 pr-3">MIME Type</th>
                  <th className="py-1.5 text-right">Dung lượng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono text-[11px]">
                {submitResult.filesSummary.map((item) => (
                  <tr key={item.field}>
                    <td className="py-1.5 pr-3 text-sky-300">{item.field}</td>
                    <td className="py-1.5 pr-3">{item.name}</td>
                    <td className="py-1.5 pr-3 text-slate-400">{item.mimeType}</td>
                    <td className="py-1.5 text-right">{formatBytes(item.sizeBytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bottom buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onRestart}
          className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
        >
          <RotateCcw className="h-4 w-4" />
          Làm lại
        </button>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={handlePackageDemo}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-xs font-semibold text-slate-200 transition hover:bg-slate-800 sm:text-sm"
          >
            <FileCode2 className="h-4 w-4" />
            Test đóng gói Demo
          </button>

          <button
            type="button"
            disabled={submitting || (!String(sessionId ?? '').trim() && !apiKey.trim())}
            onClick={handleSubmitServer}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50 sm:flex-none"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            Gửi xác thực lên Server
          </button>
        </div>
      </div>
    </div>
  );
}
