import { useState } from 'react';
import { ArrowRight, Globe, KeyRound, PlayCircle } from 'lucide-react';
import { DEFAULT_API_BASE_URL, normalizeProxyUrl } from '../services/ekycApi';

interface SessionSetupStepProps {
  onStartDebugFlow: (params: {
    sessionId: string;
    apiKey: string;
    proxyUrl: string;
    customData: string;
  }) => void;
  onLog: (
    level: 'info' | 'success' | 'warn' | 'error',
    step: string,
    message: string,
    detail?: string
  ) => void;
}

export function SessionSetupStep({ onStartDebugFlow, onLog }: SessionSetupStepProps) {
  const [proxyUrl, setProxyUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [customData, setCustomData] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanProxy = normalizeProxyUrl(proxyUrl);
    const cleanKey = apiKey.trim();
    const cleanSession = sessionId.trim();
    const cleanCustom = customData.trim();

    onLog(
      'info',
      'DEBUG_SETUP',
      `Khởi chạy eKYC (proxy=${cleanProxy || DEFAULT_API_BASE_URL})`,
      [
        cleanSession ? `session=${cleanSession}` : null,
        cleanKey ? 'api_key=***' : null,
        cleanCustom ? `custom_data=${cleanCustom}` : null,
      ]
        .filter(Boolean)
        .join(', ') || undefined
    );

    onStartDebugFlow({
      sessionId: cleanSession,
      apiKey: cleanKey,
      proxyUrl: cleanProxy,
      customData: cleanCustom,
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-semibold text-white sm:text-lg">
          Cấu hình Debug / Tester
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Nhập <code className="text-sky-300">proxy_url</code> (nếu đối tác tự dựng proxy kèm API Key)
          hoặc tự điền <code className="text-sky-300">api_key</code> để gọi trực tiếp{' '}
          <code className="text-sky-300">{DEFAULT_API_BASE_URL}</code>.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-4"
      >
        <div className="flex flex-col gap-1">
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <Globe className="h-3.5 w-3.5 text-sky-400" />
            Proxy URL (tùy chọn — bỏ trống mặc định dùng server eKYC)
          </label>
          <input
            type="text"
            value={proxyUrl}
            onChange={(e) => setProxyUrl(e.target.value)}
            placeholder="https://api.partner.com/ekyc-proxy"
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <KeyRound className="h-3.5 w-3.5 text-amber-400" />
              API Key (tự điền nếu không dùng Proxy)
            </label>
            <input
              type="text"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Nhập api_key..."
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-slate-300">
              Session ID (tùy chọn)
            </label>
            <input
              type="text"
              value={sessionId}
              onChange={(e) => setSessionId(e.target.value)}
              placeholder="Nhập session nếu có..."
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-slate-300">
            Custom Data (tùy chọn — <code className="text-sky-300">custom_data</code>)
          </label>
          <input
            type="text"
            value={customData}
            onChange={(e) => setCustomData(e.target.value)}
            placeholder='Ví dụ: {"user_id":"123"}'
            className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          className="mt-1 flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
        >
          <PlayCircle className="h-4 w-4" />
          Bắt đầu eKYC
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
