import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { CardCaptureStep } from './components/CardCaptureStep';
import { LivenessStep } from './components/LivenessStep';
import { ReviewStep } from './components/ReviewStep';
import { StepIndicator } from './components/StepIndicator';
import type {
  CapturedCard,
  EkycSessionData,
  EkycStep,
  LivenessResult,
} from './types/ekyc';

export function App() {
  const [step, setStep] = useState<EkycStep>('FRONT_CARD');
  const [muted, setMuted] = useState(false);
  const [session, setSession] = useState<EkycSessionData>({
    frontCard: null,
    backCard: null,
    liveness: null,
  });

  const handleFrontConfirm = (card: CapturedCard) => {
    setSession((prev) => ({ ...prev, frontCard: card }));
    // Passport only has 1 side; skip directly to Liveness
    if (card.cardType === 'PASSPORT') {
      setStep('LIVENESS');
    } else {
      setStep('BACK_CARD');
    }
  };

  const handleBackConfirm = (card: CapturedCard) => {
    setSession((prev) => ({ ...prev, backCard: card }));
    setStep('LIVENESS');
  };

  const handleLivenessComplete = (result: LivenessResult) => {
    setSession((prev) => ({ ...prev, liveness: result }));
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
    setStep('FRONT_CARD');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white sm:text-base">
                eKYC Web Verification
              </h1>
              <p className="text-[11px] text-slate-400">
                CCCD TFLite 4-Corner Auto Capture &amp; MediaPipe Liveness
              </p>
            </div>
          </div>

          <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-300">
            Demo Mode
          </span>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-5 sm:py-7">
        <StepIndicator currentStep={step} />

        <section className="rounded-2xl border border-slate-800/90 bg-slate-900/50 p-4 shadow-xl sm:p-6">
          {step === 'FRONT_CARD' && (
            <CardCaptureStep
              expectedPose="FRONT"
              muted={muted}
              onConfirm={handleFrontConfirm}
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
              onJumpToStep={(target) => setStep(target)}
              onRestart={handleRestart}
            />
          )}
        </section>
      </main>
    </div>
  );
}

export default App;
