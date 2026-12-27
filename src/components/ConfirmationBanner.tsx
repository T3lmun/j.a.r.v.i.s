import React from 'react';
import { CheckCircle2, ExternalLink, ShieldAlert, Trash2, X } from 'lucide-react';
import { getCopy } from '../data/i18n';
import type { PendingConfirmation, UiLanguage } from '../types/jarvis';

interface ConfirmationBannerProps {
  action: PendingConfirmation;
  uiLanguage: UiLanguage;
  onResolve: (confirmed: boolean) => void;
}

function isSafeHttpsUrl(raw?: string): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const ConfirmationBanner: React.FC<ConfirmationBannerProps> = ({
  action,
  uiLanguage,
  onResolve,
}) => {
  const copy = getCopy(uiLanguage);
  const safeUrl = action.kind === 'open_website' && isSafeHttpsUrl(action.url) ? action.url : null;
  const approved = Boolean(action.verballyApproved);

  return (
    <div
      role="alertdialog"
      aria-labelledby="jarvis-confirm-title"
      className={`rounded-xl border p-4 backdrop-blur-md transition-colors ${
        approved
          ? 'border-emerald-400/65 bg-[#052328]/95 shadow-[0_0_28px_rgba(16,185,129,0.22)]'
          : 'border-cyan-400/50 bg-[#051830]/95 shadow-[0_0_24px_rgba(6,182,212,0.18)]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
              approved
                ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
                : 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200'
            }`}
          >
            {approved ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-300" />
            ) : action.kind === 'clear_conversation' ? (
              <Trash2 className="h-4 w-4 text-amber-300" />
            ) : (
              <ShieldAlert className="h-4 w-4 text-cyan-200" />
            )}
          </div>
          <div className="min-w-0">
            <h4
              id="jarvis-confirm-title"
              className={`font-display text-sm font-semibold ${
                approved ? 'text-emerald-100' : 'text-cyan-100'
              }`}
            >
              {approved
                ? uiLanguage === 'mn'
                  ? 'Нээхэд бэлэн байна'
                  : 'Ready to Open'
                : copy.confirmActionTitle}
            </h4>
            <p className="mt-0.5 text-xs text-slate-200 leading-relaxed">
              {approved
                ? copy.verballyApprovedNote
                : action.kind === 'open_website'
                  ? uiLanguage === 'mn'
                    ? `Тэлмүүн Sir, зөвшөөрөгдсөн "${action.label}" вэбсайтыг шинэ цонхонд ${copy.confirmOpenSite}`
                    : `Тэлмүүн Sir, allow opening permitted site "${action.label}" in a new tab?`
                  : `Тэлмүүн Sir, ${copy.confirmClearChat}`}
            </p>
            {!approved && (
              <p className="mt-1 text-[11px] text-cyan-300/90 leading-relaxed">
                {copy.voiceConfirmHint}
              </p>
            )}
            {safeUrl && (
              <p className="mt-1 font-mono text-[11px] text-cyan-300/80 truncate">{safeUrl}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onResolve(false)}
          aria-label={copy.cancel}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => onResolve(false)}
          className="min-h-[44px] rounded-lg border border-slate-600/70 bg-slate-900/70 px-4 text-xs font-medium text-slate-200 hover:border-slate-500 hover:bg-slate-800 transition-colors cursor-pointer"
        >
          {copy.cancel}
        </button>

        {action.kind === 'open_website' && safeUrl ? (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => onResolve(true)}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 text-xs font-semibold text-slate-950 transition-colors ${
              approved
                ? 'bg-emerald-400 hover:bg-emerald-300 shadow-[0_0_18px_rgba(52,211,153,0.35)]'
                : 'bg-cyan-400 hover:bg-cyan-300'
            }`}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>{approved ? `${action.label} нээх` : copy.openNow}</span>
          </a>
        ) : (
          <button
            type="button"
            onClick={() => onResolve(true)}
            className="min-h-[44px] rounded-lg bg-amber-400 px-4 text-xs font-semibold text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer"
          >
            {copy.confirm}
          </button>
        )}
      </div>
    </div>
  );
};
