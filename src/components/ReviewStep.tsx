import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileCode2,
  RotateCcw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { submitEkycDemo, type EkycSubmitResult } from '../services/ekycApi';
import {
  CARD_TYPE_LABELS,
  LIVENESS_ACTION_META,
  type EkycSessionData,
  type EkycStep,
} from '../types/ekyc';

interface ReviewStepProps {
  session: EkycSessionData;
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

export function ReviewStep({ session, onJumpToStep, onRestart }: ReviewStepProps) {
  const [demoResult, setDemoResult] = useState<EkycSubmitResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { frontCard, backCard, liveness } = session;

  const handlePackageDemo = async () => {
    setSubmitting(true);
    try {
      const res = await submitEkycDemo(session);
      setDemoResult(res);
    } finally {
      setSubmitting(false);
    }
  };

  const videoExt = liveness?.videoMimeType.includes('mp4') ? 'mp4' : 'webm';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-white">
            Kết quả thu thập eKYC (Chế độ Demo)
          </h2>
          <p className="text-xs text-slate-400">
            Toàn bộ ảnh thẻ, ảnh mặt thẳng và video liveness đã sẵn sàng để kiểm tra hoặc gửi server
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          Demo Mode (Chưa gửi server)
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

      {/* Demo API payload preview */}
      {demoResult && (
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            Đã đóng gói payload chuẩn server eKYC (Transaction Demo: {demoResult.transactionId})
          </div>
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
                {demoResult.filesSummary.map((item) => (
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
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-400">
            <FileCode2 className="h-3.5 w-3.5 text-sky-400" />
            Khi nối server thật, gọi <code className="text-sky-300">submitEkycToServer()</code> trong{' '}
            <code className="text-sky-300">src/services/ekycApi.ts</code> (1 API gửi ảnh + 1 API gửi video riêng).
          </p>
        </div>
      )}

      {/* Bottom buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onRestart}
          className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-medium text-slate-200 transition hover:bg-slate-800"
        >
          <RotateCcw className="h-4 w-4" />
          Làm lại từ đầu
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={handlePackageDemo}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 sm:flex-none"
        >
          <Send className="h-4 w-4" />
          Kiểm tra đóng gói payload (Demo)
        </button>
      </div>
    </div>
  );
}
