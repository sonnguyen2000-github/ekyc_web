import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  KeyRound,
  Loader2,
  PlayCircle,
  Sparkles,
} from 'lucide-react';
import {
  createTestSessionViaWs,
  DEMO_TEST_API_KEY,
  PROD_WS_URL,
} from '../services/ekycApi';

interface SessionSetupStepProps {
  onStartWithSession: (sessionId: string, apiKey: string, customData: string) => void;
  onStartWithoutSession: (apiKey: string, customData: string) => void;
  onLog: (
    level: 'info' | 'success' | 'warn' | 'error',
    step: string,
    message: string,
    detail?: string
  ) => void;
}

export function SessionSetupStep({
  onStartWithSession,
  onStartWithoutSession,
  onLog,
}: SessionSetupStepProps) {
  const [apiKey, setApiKey] = useState(DEMO_TEST_API_KEY);
  const [customData, setCustomData] = useState('');
  const [manualSession, setManualSession] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreateSessionAndStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    onLog(
      'info',
      'SESSION_WS',
      `Đang kết nối WebSocket (${PROD_WS_URL}) để tạo session...`,
      customData.trim() ? `custom_data=${customData.trim()}` : undefined
    );

    try {
      const sessionId = await createTestSessionViaWs(
        PROD_WS_URL,
        apiKey.trim(),
        customData.trim()
      );
      onLog('success', 'SESSION_WS', `Tạo session thành công: ${sessionId}`);
      onStartWithSession(sessionId, apiKey.trim(), customData.trim());
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể tạo session qua WebSocket';
      setError(msg);
      onLog('error', 'SESSION_WS', `Tạo session thất bại: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  const handleStartManualSession = () => {
    const trimmed = manualSession.trim();
    if (!trimmed) return;
    onLog('info', 'SESSION_MANUAL', `Sử dụng session nhập tay: ${trimmed}`);
    onStartWithSession(trimmed, apiKey.trim(), customData.trim());
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-base font-semibold text-white sm:text-lg">
          Khởi tạo phiên eKYC (Demo / Tester)
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Trong Production, web sẽ nhận sẵn <code className="text-sky-300">?session=...</code> trên URL.
          Ở chế độ Demo này, bạn có thể tạo Session mới qua WebSocket rồi gắn lên URL để chạy đúng luồng Production.
        </p>
      </div>

      <form
        onSubmit={handleCreateSessionAndStart}
        className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-4"
      >
        <div className="flex flex-col gap-1.5">
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <KeyRound className="h-3.5 w-3.5 text-amber-400" />
            API Key (chỉ dùng gọi WebSocket <code className="text-sky-300">create_check</code>)
          </label>
          <input
            type="text"
            required
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 font-mono text-xs text-white focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-medium text-slate-300">
            Custom Data (tùy chọn — truyền vào <code className="text-sky-300">custom_data</code>)
          </label>
          <input
            type="text"
            value={customData}
            onChange={(e) => setCustomData(e.target.value)}
            placeholder='Ví dụ: {"user_id":"123"} hoặc mã hồ sơ...'
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading || !apiKey.trim()}
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang tạo Session qua WebSocket...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Tạo Session &amp; Bắt đầu eKYC
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      {/* Optional: paste existing session or run offline */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4">
        <p className="text-xs font-medium text-slate-300">
          Hoặc dùng Session ID có sẵn / chạy Demo offline:
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={manualSession}
            onChange={(e) => setManualSession(e.target.value)}
            placeholder="Dán Session ID có sẵn..."
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={!manualSession.trim()}
            onClick={handleStartManualSession}
            className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 disabled:opacity-40"
          >
            Chạy với Session này
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onLog(
              'info',
              'FLOW',
              'Bắt đầu ngay không cần tạo Session (dùng API Key + custom_data)',
              customData.trim() ? `custom_data=${customData.trim()}` : undefined
            );
            onStartWithoutSession(apiKey.trim(), customData.trim());
          }}
          className="flex items-center justify-center gap-1.5 self-start text-xs text-sky-300 underline decoration-sky-500/40 underline-offset-4 hover:text-sky-200"
        >
          <PlayCircle className="h-3.5 w-3.5" />
          Bỏ qua tạo Session — Chạy thẳng bằng API Key &amp; Custom Data (hoặc Demo offline)
        </button>
      </div>
    </div>
  );
}
