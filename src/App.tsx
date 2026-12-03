import { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { CardCaptureStep } from './components/CardCaptureStep';
import { LivenessStep } from './components/LivenessStep';
import { LogPanel } from './components/LogPanel';
import { ReviewStep } from './components/ReviewStep';
import { SessionSetupStep } from './components/SessionSetupStep';
import { StepIndicator } from './components/StepIndicator';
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
  return { sessionId, apiKey, customData };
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
  const [sessionId, setSessionId] = useState<string>(initialParams.current.sessionId);
  const [apiKey, setApiKey] = useState<string>(initialParams.current.apiKey);
  const [customData, setCustomData] = useState<string>(initialParams.current.customData);
  const [step, setStep] = useState<EkycStep>(
    initialParams.current.sessionId || initialParams.current.apiKey
      ? 'FRONT_CARD'
      : 'SESSION_SETUP'
  );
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
    []
  );

  useEffect(() => {
    if (initialParams.current.sessionId) {
      appendLog(
        'info',
        'INIT',
        `Nhận session từ URL query: ${initialParams.current.sessionId}`,
        initialParams.current.apiKey
          ? 'Đã có api_key trên URL — Chạy thẳng luồng Production'
          : 'Chưa có api_key trên URL (có thể nhập ở bước cuối)'
      );
    } else if (initialParams.current.apiKey) {
      appendLog(
        'info',
        'INIT',
        'Nhận api_key từ URL query (không dùng session) — Chạy thẳng bước chụp CCCD'
      );
    } else {
      appendLog(
        'info',
        'INIT',
        'Chưa có ?session hoặc ?api_key trên URL — Mở màn hình Khởi tạo (Demo/Tester)'
      );
    }
  }, [appendLog]);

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
    if (initialParams.current.sessionId) {
      setStep('FRONT_CARD');
    } else {
      updateUrlSessionQuery('');
      setSessionId('');
      setStep('SESSION_SETUP');
    }
  };

  return (
    <div className="safe-pt safe-pb flex min-h-[100dvh] flex-col bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-3 py-2.5 sm:px-6 sm:py-3.5">
          <div className="flex items-center gap-2 sm:gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 sm:h-9 sm:w-9">
              <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold tracking-tight text-white sm:text-base">
                eKYC Web Verification
              </h1>
              <p className="hidden text-[11px] text-slate-400 sm:block">
                CCCD TFLite 4-Corner Auto Capture &amp; MediaPipe Liveness
              </p>
            </div>
          </div>

          <span className="shrink-0 rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-medium text-sky-300 sm:py-1">
            {sessionId
              ? `Session: ${sessionId}`
              : apiKey
                ? 'API Key Mode'
                : 'Demo / Test'}
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-3 px-3 py-3 sm:gap-5 sm:px-6 sm:py-6">
        <StepIndicator currentStep={step} />

        <section className="rounded-2xl border border-slate-800/90 bg-slate-900/50 p-3 shadow-xl sm:p-6">
          {step === 'SESSION_SETUP' && (
            <SessionSetupStep
              onStartWithSession={handleStartWithSession}
              onStartWithoutSession={handleStartWithoutSession}
              onLog={appendLog}
            />
          )}

          {step === 'FRONT_CARD' && (
            <CardCaptureStep
              expectedPose="FRONT"
              muted={muted}
              onConfirm={handleFrontConfirm}
              onBack={
                !initialParams.current.sessionId && !initialParams.current.apiKey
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
              onConfirm={handleBackConfirm}
              onBack={() => setStep('FRONT_CARD')}
            />
          )}

          {step === 'LIVENESS' && (
            <LivenessStep
              muted={muted}
              onToggleMute={() => setMuted((m) => !m)}
              onComplete={handleLivenessComplete}
              onBack={() =>
                setStep(
                  session.frontCard?.cardType === 'PASSPORT' ? 'FRONT_CARD' : 'BACK_CARD'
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
              onLog={appendLog}
              onJumpToStep={(target) => setStep(target)}
              onRestart={handleRestart}
            />
          )}
        </section>

        <LogPanel logs={logs} onClear={() => setLogs([])} />
      </main>
    </div>
  );
}

export default App;
