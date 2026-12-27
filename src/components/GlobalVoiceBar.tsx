import React, { useEffect, useRef } from 'react';
import { Hand, Pause, PhoneOff, Play } from 'lucide-react';
import { getCopy } from '../data/i18n';
import type {
  LivePauseReason,
  LiveSessionState,
  PendingConfirmation,
  UiLanguage,
} from '../types/jarvis';
import { ConfirmationBanner } from './ConfirmationBanner';

interface GlobalVoiceBarProps {
  uiLanguage: UiLanguage;
  state: LiveSessionState;
  pauseReason: LivePauseReason;
  isUserSpeaking: boolean;
  isMuted: boolean;
  audioLevelRef: React.MutableRefObject<number>;
  pendingConfirmation: PendingConfirmation | null;
  onPause: () => void;
  onResume: () => void;
  onInterrupt: () => void;
  onEnd: () => void;
  onOpenCore: () => void;
  onResolveConfirmation: (confirmed: boolean) => void;
}

export const GlobalVoiceBar: React.FC<GlobalVoiceBarProps> = ({
  uiLanguage,
  state,
  pauseReason,
  isUserSpeaking,
  isMuted,
  audioLevelRef,
  pendingConfirmation,
  onPause,
  onResume,
  onInterrupt,
  onEnd,
  onOpenCore,
  onResolveConfirmation,
}) => {
  const copy = getCopy(uiLanguage);
  const barsRef = useRef<Array<HTMLSpanElement | null>>([]);

  const isPaused = state === 'paused';
  const isSpeaking = state === 'speaking';
  const isThinking = state === 'thinking';
  const isConnecting = state === 'connecting';

  useEffect(() => {
    let rafId = 0;
    const animate = () => {
      const level = isPaused || isMuted ? 0 : isSpeaking ? Math.max(0.28, audioLevelRef.current) : audioLevelRef.current;
      const t = performance.now() / 180;
      const weights = [0.65, 1, 0.85, 0.55];
      barsRef.current.forEach((el, idx) => {
        if (!el) return;
        const pulse = isThinking || isConnecting ? 0.25 + 0.22 * Math.sin(t + idx * 1.1) : 0;
        const amp = Math.max(0.14, Math.min(1, level * weights[idx] * (0.85 + 0.15 * Math.sin(t * 2 + idx)) + pulse));
        el.style.transform = `scaleY(${amp.toFixed(2)})`;
      });
      rafId = window.requestAnimationFrame(animate);
    };
    rafId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(rafId);
  }, [audioLevelRef, isConnecting, isMuted, isPaused, isSpeaking, isThinking]);

  const statusLabel = isConnecting
    ? copy.reactorConnecting
    : isPaused
      ? copy.reactorPaused
      : isSpeaking
        ? copy.reactorSpeaking
        : isThinking
          ? copy.reactorThinking
          : isMuted
            ? uiLanguage === 'mn'
              ? 'Микрофон хаалттай'
              : 'Mic muted'
            : isUserSpeaking
              ? uiLanguage === 'mn'
                ? 'Та ярьж байна…'
                : 'Speech detected…'
              : copy.reactorListening;

  const pauseNote =
    isPaused && pauseReason === 'background'
      ? copy.bgPausedIos
      : isPaused && pauseReason === 'mic_ended'
        ? copy.bgPausedMicEnded
        : null;

  const dotColor = isPaused
    ? 'bg-amber-400'
    : isSpeaking
      ? 'bg-cyan-300'
      : isThinking || isConnecting
        ? 'bg-sky-300'
        : isMuted
          ? 'bg-amber-400'
          : 'bg-emerald-400';

  const barColor = isPaused ? 'bg-amber-400/70' : isSpeaking ? 'bg-cyan-300' : 'bg-sky-400';

  return (
    <div
      role="region"
      aria-label={uiLanguage === 'mn' ? 'Идэвхтэй дуу хоолойн яриа' : 'Active hands-free voice session'}
      className="fixed left-3 right-3 bottom-[calc(66px+env(safe-area-inset-bottom,0px))] md:left-auto md:right-6 md:bottom-6 z-40 md:w-[440px] space-y-2"
    >
      {pendingConfirmation && (
        <ConfirmationBanner
          action={pendingConfirmation}
          uiLanguage={uiLanguage}
          onResolve={onResolveConfirmation}
        />
      )}

      <div className="rounded-2xl border border-cyan-400/40 bg-[#041126]/95 px-3.5 py-2.5 shadow-[0_0_28px_rgba(6,182,212,0.22)] backdrop-blur-md">
        <div className="flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onOpenCore}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
          >
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              {!isPaused && (
                <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${dotColor}`} />
              )}
              <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${dotColor}`} />
            </span>

            <div className="flex h-4 items-center gap-0.5 shrink-0" aria-hidden="true">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  ref={(el) => {
                    barsRef.current[idx] = el;
                  }}
                  className={`h-full w-[3px] origin-center rounded-full transition-colors ${barColor}`}
                />
              ))}
            </div>

            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-cyan-50">{statusLabel}</div>
              <div className="truncate text-[10px] text-cyan-300/80">
                {copy.handsFreeBadge}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {isSpeaking && (
              <button
                type="button"
                onClick={onInterrupt}
                aria-label={copy.interrupt}
                title={copy.interrupt}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-300/45 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30 cursor-pointer"
              >
                <Hand className="h-4 w-4" />
              </button>
            )}

            {isPaused ? (
              <button
                type="button"
                onClick={onResume}
                aria-label={copy.resumeConversation}
                className="flex h-10 items-center gap-1.5 rounded-xl bg-emerald-400 px-3 text-xs font-semibold text-slate-950 hover:bg-emerald-300 cursor-pointer whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{copy.resumeConversation}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onPause}
                aria-label={copy.pauseListening}
                title={copy.pauseListening}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/45 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25 cursor-pointer"
              >
                <Pause className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onEnd}
              aria-label={copy.endConversation}
              title={copy.endConversation}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/90 text-white hover:bg-rose-400 cursor-pointer"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>
        </div>

        {pauseNote && (
          <p className="mt-2 border-t border-amber-400/20 pt-1.5 text-[11px] leading-snug text-amber-200/95">
            {pauseNote}
          </p>
        )}
      </div>
    </div>
  );
};
