import { useState } from 'react';
import { ChevronDown, ChevronUp, Terminal, Trash2 } from 'lucide-react';
import type { EkycLogEntry } from '../types/ekyc';

interface LogPanelProps {
  logs: EkycLogEntry[];
  onClear: () => void;
}

const LEVEL_STYLES: Record<EkycLogEntry['level'], string> = {
  info: 'text-sky-300',
  success: 'text-emerald-300',
  warn: 'text-amber-300',
  error: 'text-rose-400',
};

export function LogPanel({ logs, onClear }: LogPanelProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70">
      <div className="flex items-center justify-between px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex flex-1 items-center gap-2 text-left text-xs font-medium text-slate-300 hover:text-white"
        >
          <Terminal className="h-3.5 w-3.5 text-sky-400" />
          <span>Nhật ký luồng eKYC ({logs.length})</span>
          {logs.length > 0 && !expanded && (
            <span className="hidden truncate text-[11px] text-slate-400 sm:inline">
              — {logs[logs.length - 1].message}
            </span>
          )}
          {expanded ? (
            <ChevronUp className="ml-auto h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="ml-auto h-4 w-4 text-slate-400" />
          )}
        </button>

        {logs.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            title="Xóa log"
            className="ml-2 rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {expanded && (
        <div className="max-h-56 overflow-y-auto border-t border-slate-800 bg-slate-950/90 p-3 font-mono text-[11px] leading-relaxed">
          {logs.length === 0 ? (
            <p className="text-slate-500">Chưa có log nào.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {logs.map((entry) => (
                <li key={entry.id} className="flex flex-wrap gap-x-2">
                  <span className="text-slate-500">[{entry.time}]</span>
                  <span className="rounded bg-slate-800 px-1.5 text-[10px] text-slate-300">
                    {entry.step}
                  </span>
                  <span className={LEVEL_STYLES[entry.level]}>{entry.message}</span>
                  {entry.detail && (
                    <span className="w-full pl-4 text-[10px] text-slate-400">
                      ↳ {entry.detail}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
