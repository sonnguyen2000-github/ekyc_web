import { Check, CreditCard, ScanFace, FileCheck2 } from 'lucide-react';
import type { EkycStep } from '../types/ekyc';

interface StepIndicatorProps {
  currentStep: EkycStep;
}

const STEPS: { id: EkycStep; label: string; shortLabel: string; icon: typeof CreditCard }[] = [
  { id: 'FRONT_CARD', label: 'CCCD Mặt trước', shortLabel: 'Mặt trước', icon: CreditCard },
  { id: 'BACK_CARD', label: 'CCCD Mặt sau', shortLabel: 'Mặt sau', icon: CreditCard },
  { id: 'LIVENESS', label: 'Liveness', shortLabel: 'Liveness', icon: ScanFace },
  { id: 'REVIEW', label: 'Kết quả', shortLabel: 'Kết quả', icon: FileCheck2 },
];

export function StepIndicator({ currentStep }: StepIndicatorProps) {
  const currentIdx = STEPS.findIndex((s) => s.id === currentStep);

  return (
    <nav aria-label="eKYC progress" className="w-full">
      <ol className="grid grid-cols-4 gap-2">
        {STEPS.map((step, idx) => {
          const Icon = step.icon;
          const isDone = idx < currentIdx;
          const isCurrent = idx === currentIdx;

          return (
            <li
              key={step.id}
              className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                isCurrent
                  ? 'border-sky-500/70 bg-sky-500/15 text-sky-200'
                  : isDone
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-slate-800 bg-slate-900/60 text-slate-500'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                  isCurrent
                    ? 'bg-sky-500 text-slate-950'
                    : isDone
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-400'
                }`}
              >
                {isDone ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
              </span>
              <span className="truncate text-xs font-medium">
                <span className="hidden sm:inline">{step.label}</span>
                <span className="sm:hidden">{step.shortLabel}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
