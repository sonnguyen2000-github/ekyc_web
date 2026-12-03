import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, ShieldCheck, X } from 'lucide-react';
import { CardCaptureStep } from './components/CardCaptureStep';
import { LivenessStep } from './components/LivenessStep';
import { LogPanel } from './components/LogPanel';
import { ReviewStep } from './components/ReviewStep';
import { SessionSetupStep } from './components/SessionSetupStep';
import { StepIndicator } from './components/StepIndicator';
import {
  detectEmbedContext,
  executeEmbedExit,
} from './utils/embedContext';
import type {
  CapturedCard,
  EkycLogEntry,
  EkycSessionData,
  EkycStep,
  LivenessResult,
} from './types/ekyc';

function readParamsFromUrl(): {
  sessionId: string;
  apiKey: string;
  customData: string;
  isDebugMode: boolean;
} {
  const params = new URLSearchParams(window.location.search);
  const sessionId = (
    params.get('session') ||
    params.get('sessionId') ||
    params.get('sessionid') ||
    ''
  ).trim();
  const apiKey = (
    params.get('api_key') ||
    params.get('apiKey') ||
    ''
  ).trim();
  const customData = (params.get('custom_data') || '').trim();
  const isDebugMode = import.meta.env.DEV && params.get('flag') === 'debug';
  return { sessionId, apiKey, customData, isDebugMode };
}

function updateUrlSessionQuery(
  sessionId: string,
  apiKey?: string,
  customData?: string
): void {
  const url = new URL(window.location.href);
  if (sessionId) {
    url.searchParams.set('session', sessionId);
  } else {
    url.searchParams.delete('session');
  }
  if (apiKey) {
    url.searchParams.set('api_key', apiKey);
  } else {
    url.searchParams.delete('api_key');
  }
  if (customData) {
    url.searchParams.set('custom_data', customData);
  } else {
    url.searchParams.delete('custom_data');
  }
  window.history.replaceState({}, '', url.toString());
}

export function App() {
  const initialParams = useRef(readParamsFromUrl());
  const embedCtx = useRef(detectEmbedContext());
  const isDebugMode = initialParams.current.isDebugMode;
  const hasAuthParams = Boolean(
    initialParams.current.sessionId || initialParams.current.apiKey
  );

  const [sessionId, setSessionId] = useState<string>(initialParams.current.sessionId);
  const [apiKey, setApiKey] = useState<string>(initialParams.current.apiKey);
  const [customData, setCustomData] = useState<string>(initialParams.current.customData);
  const [step, setStep] = useState<EkycStep>(() => {
    if (hasAuthParams) return 'FRONT_CARD';
    return isDebugMode ? 'SESSION_SETUP' : 'FRONT_CARD';
  });
  const [muted, setMuted] = useState(false);
  const [logs, setLogs] = useState<EkycLogEntry[]>([]);
  const logSeqRef = useRef(1);
  const [session, setSession] = useState<EkycSessionData>({
    frontCard: null,
    backCard: null,
    liveness: null,
  });

  const appendLog = useCallback(
    (
      level: EkycLogEntry['level'],
      stepName: string,
      message: string,
      detail?: string
    ) => {
      if (!isDebugMode) return;
      const now = new Date();
      const time = now.toTimeString().slice(0, 8);
      const entry: EkycLogEntry = {
        id: logSeqRef.current++,
        time,
        level,
        step: stepName,
        message,
        detail,
      };
      const consoleFn =
        level === 'error'
          ? console.error
          : level === 'warn'
            ? console.warn
            : console.info;
      consoleFn(`[eKYC][${stepName}] ${message}`, detail || '');
      setLogs((prev) => [...prev, entry]);
    },
    [isDebugMode]
  );

  useEffect(() => {
    if (!isDebugMode) return;
    if (initialParams.current.sessionId) {
      appendLog(
        'info',
        'INIT',
        `Nhận session từ URL query: ${initialParams.current.sessionId}`,
        initialParams.current.apiKey
          ? 'Đã có api_key trên URL — Chạy thẳng luồng Production'
          : 'Chưa có api_key trên URL'
      );
    } else if (initialParams.current.apiKey) {
      appendLog(
        'info',
        'INIT',
        'Nhận api_key từ URL query (không dùng session) — Chạy thẳng bước chụp CCCD'
      );
    } else {
      appendLog('info', 'INIT', 'Debug Mode — Mở màn hình Khởi tạo Session');
    }
  }, [appendLog, isDebugMode]);

  const handleStartWithSession = (
    newSessionId: string,
    newApiKey: string,
    newCustomData: string
  ) => {
    const cleanSession = String(newSessionId);
    updateUrlSessionQuery(cleanSession, newApiKey, newCustomData);
    setSessionId(cleanSession);
    setApiKey(newApiKey);
    setCustomData(newCustomData);
    appendLog(
      'info',
      'URL_QUERY',
      `Đã gắn ?session=${cleanSession}${newApiKey ? '&api_key=...' : ''} lên URL query`,
      'Chuyển sang bước 1: Chụp CCCD mặt trước'
    );
    setStep('FRONT_CARD');
  };

  const handleStartWithoutSession = (newApiKey: string, newCustomData: string) => {
    updateUrlSessionQuery('', newApiKey, newCustomData);
    setSessionId('');
    setApiKey(newApiKey);
    setCustomData(newCustomData);
    setStep('FRONT_CARD');
  };

  const handleFrontConfirm = (card: CapturedCard) => {
    setSession((prev) => ({ ...prev, frontCard: card }));
    appendLog(
      'success',
      'CCCD_FRONT',
      `Chụp xong mặt trước (${card.cardType})`,
      `${card.width}×${card.height}, ${(card.blob.size / 1024).toFixed(1)} KB, method=${card.captureMethod}`
    );
    if (card.cardType === 'PASSPORT') {
      appendLog('info', 'FLOW', 'Nhận diện Hộ chiếu — bỏ qua mặt sau, sang Liveness');
      setStep('LIVENESS');
    } else {
      setStep('BACK_CARD');
    }
  };

  const handleBackConfirm = (card: CapturedCard) => {
    setSession((prev) => ({ ...prev, backCard: card }));
    appendLog(
      'success',
      'CCCD_BACK',
      `Chụp xong mặt sau (${card.cardType})`,
      `${card.width}×${card.height}, ${(card.blob.size / 1024).toFixed(1)} KB, method=${card.captureMethod}`
    );
    setStep('LIVENESS');
  };

  const handleLivenessComplete = (result: LivenessResult) => {
    setSession((prev) => ({ ...prev, liveness: result }));
    appendLog(
      'success',
      'LIVENESS',
      `Hoàn thành Liveness (${result.completedActions.join(' -> ')})`,
      `Video ${(result.durationMs / 1000).toFixed(1)}s (${(result.videoBlob.size / 1024).toFixed(1)} KB, ${result.videoMimeType})`
    );
    setStep('REVIEW');
  };

  const handleRestart = () => {
    if (session.frontCard) URL.revokeObjectURL(session.frontCard.dataUrl);
    if (session.backCard) URL.revokeObjectURL(session.backCard.dataUrl);
    if (session.liveness) {
      URL.revokeObjectURL(session.liveness.straightFace.dataUrl);
      URL.revokeObjectURL(session.liveness.videoUrl);
      session.liveness.challengeSnapshots.forEach((s) => URL.revokeObjectURL(s.dataUrl));
    }
    setSession({ frontCard: null, backCard: null, liveness: null });
    appendLog('info', 'FLOW', 'Khởi tạo lại quy trình eKYC');
    if (hasAuthParams || !isDebugMode) {
      setStep('FRONT_CARD');
    } else {
      updateUrlSessionQuery('');
      setSessionId('');
      setStep('SESSION_SETUP');
    }
  };

  // In production (non-debug), require at least session or api_key in URL
  const missingProdConfig = !isDebugMode && !hasAuthParams;

  return (
    <div className="safe-pt safe-pb flex h-[100dvh] flex-col overflow-hidden bg-slate-950 text-slate-100">
      <header className="shrink-0 border-b border-slate-800/80 bg-slate-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-3 py-2 sm:px-5 sm:py-2.5">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400 sm:h-8 sm:w-8">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <h1 className="truncate text-sm font-bold tracking-tight text-white sm:text-base">
              Xác thực danh tính eKYC
            </h1>
          </div>

          <div className="flex items-center gap-2">
            {isDebugMode ? (
              <span className="shrink-0 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-300">
                DEBUG • {embedCtx.current.mode}
                {sessionId ? ` • ${sessionId.slice(0, 8)}...` : ''}
              </span>
            ) : (
              <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                Bảo mật
              </span>
            )}

            {embedCtx.current.canAutoExit && (
              <button
                type="button"
                onClick={() => {
                  appendLog('info', 'EMBED', `User bấm ${embedCtx.current.exitLabel} từ Header`);
                  executeEmbedExit(embedCtx.current, {
                    source: 'ekyc-web',
                    event: 'ekyc:cancel',
                    session: sessionId || undefined,
                  });
                }}
                title={embedCtx.current.exitLabel}
                className="flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-slate-800"
              >
                {embedCtx.current.exitLabel === 'Đóng' ? (
                  <X className="h-3.5 w-3.5" />
                ) : (
                  <ArrowLeft className="h-3.5 w-3.5" />
                )}
                <span>{embedCtx.current.exitLabel}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col gap-2 px-2.5 py-2 sm:gap-3 sm:px-5 sm:py-3">
        {missingProdConfig ? (
          <section className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-800/90 bg-slate-900/50 p-6 text-center">
            <AlertTriangle className="h-10 w-10 text-amber-400" />
            <h2 className="text-base font-semibold text-white">
              Không tìm thấy phiên xác thực
            </h2>
            <p className="max-w-sm text-xs text-slate-400">
              Vui lòng truy cập lại từ liên kết xác thực eKYC hợp lệ được cung cấp bởi hệ thống.
            </p>
          </section>
        ) : (
          <>
            <div className="shrink-0">
              <StepIndicator currentStep={step} />
            </div>

            <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/50 p-2.5 shadow-xl sm:p-4">
              {step === 'SESSION_SETUP' && isDebugMode && (
                <div className="min-h-0 flex-1 overflow-y-auto">
                  <SessionSetupStep
                    onStartWithSession={handleStartWithSession}
                    onStartWithoutSession={handleStartWithoutSession}
                    onLog={appendLog}
                  />
                </div>
              )}

              {step === 'FRONT_CARD' && (
                <CardCaptureStep
                  expectedPose="FRONT"
                  muted={muted}
                  isDebugMode={isDebugMode}
                  onConfirm={handleFrontConfirm}
                  onBack={
                    isDebugMode && !hasAuthParams
                      ? () => setStep('SESSION_SETUP')
                      : undefined
                  }
                />
              )}

              {step === 'BACK_CARD' && (
                <CardCaptureStep
                  expectedPose="BACK"
                  frontCardType={session.frontCard?.cardType}
                  muted={muted}
                  isDebugMode={isDebugMode}
                  onConfirm={handleBackConfirm}
                  onBack={() => setStep('FRONT_CARD')}
                />
              )}

              {step === 'LIVENESS' && (
                <LivenessStep
                  muted={muted}
                  isDebugMode={isDebugMode}
                  onToggleMute={() => setMuted((m) => !m)}
                  onComplete={handleLivenessComplete}
                  onBack={() =>
                    setStep(
                      session.frontCard?.cardType === 'PASSPORT'
                        ? 'FRONT_CARD'
                        : 'BACK_CARD'
                    )
                  }
                />
              )}

              {step === 'REVIEW' && (
                <ReviewStep
                  session={session}
                  initialSessionId={sessionId}
                  initialApiKey={apiKey}
                  customData={customData}
                  isDebugMode={isDebugMode}
                  embedContext={embedCtx.current}
                  onLog={appendLog}
                  onJumpToStep={(target) => setStep(target)}
                  onRestart={handleRestart}
                />
              )}
            </section>

            {isDebugMode && (
              <div className="shrink-0">
                <LogPanel logs={logs} onClear={() => setLogs([])} />
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;
