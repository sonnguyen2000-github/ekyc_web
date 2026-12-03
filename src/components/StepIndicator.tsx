import { Check, FileCheck2 } from 'lucide-react';
import type { EkycStep } from '../types/ekyc';
import { FigmaIcon } from './FigmaIcon';

interface StepIndicatorProps {
  currentStep: EkycStep;
}

const STEPS: {
  id: EkycStep;
  label: string;
  shortLabel: string;
  figmaIcon?: string;
  lucideIcon?: typeof FileCheck2;
}[] = [
  {
    id: 'FRONT_CARD',
    label: 'CCCD Mặt trước',
    shortLabel: 'Mặt trước',
    figmaIcon: '/icons/figma/id-card.svg',
  },
  {
    id: 'BACK_CARD',
    label: 'CCCD Mặt sau',
    shortLabel: 'Mặt sau',
    figmaIcon: '/icons/figma/cccd-back.svg',
  },
  {
    id: 'LIVENESS',
    label: 'Liveness',
    shortLabel: 'Liveness',
    figmaIcon: '/icons/figma/face-id.svg',
  },
  {
    id: 'REVIEW',
    label: 'Kết quả',
    shortLabel: 'Kết quả',
    lucideIcon: FileCheck2,
  },
];

export function StepIndicator({ currentStep }: StepIndicatorProps) {
  if (currentStep === 'SESSION_SETUP') return null;
  const currentIdx = STEPS.findIndex((s) => s.id === currentStep);

  return (
    <nav aria-label="eKYC progress" className="w-full">
      <ol className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
        {STEPS.map((step, idx) => {
          const LucideIcon = step.lucideIcon;
          const isDone = idx < currentIdx;
          const isCurrent = idx === currentIdx;

          return (
            <li
              key={step.id}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-1.5 text-center transition-colors sm:flex-row sm:justify-start sm:gap-2 sm:px-3 sm:py-2 sm:text-left ${
                isCurrent
                  ? 'border-sky-500/70 bg-sky-500/15 text-sky-200'
                  : isDone
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-slate-800 bg-slate-900/60 text-slate-500'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold sm:h-6 sm:w-6 ${
                  isCurrent
                    ? 'bg-sky-500 text-slate-950'
                    : isDone
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-400'
                }`}
              >
                {isDone ? (
                  <Check className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                ) : step.figmaIcon ? (
                  <FigmaIcon
                    src={step.figmaIcon}
                    className="h-3.5 w-3.5 sm:h-4 sm:w-4"
                  />
                ) : LucideIcon ? (
                  <LucideIcon className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                ) : null}
              </span>
              <span className="max-w-full truncate text-[10px] font-medium leading-tight sm:text-xs">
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
