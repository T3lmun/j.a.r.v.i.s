import React from 'react';
import {
  AlertCircle,
  Calculator,
  ExternalLink,
  Hand,
  Languages,
  Loader2,
  Mic,
  MicOff,
  Pause,
  PhoneCall,
  PhoneOff,
  Play,
  RotateCcw,
  ScrollText,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { OWNER_NAME, getCopy, getToolLabel } from '../data/i18n';
import type {
  LanguageMode,
  LivePauseReason,
  LiveSessionState,
  LiveToolActivity,
  LiveTurn,
  PendingConfirmation,
  ReactorState,
  SourceCitation,
  UiLanguage,
  VerifiedNote,
} from '../types/jarvis';
import { MarkdownLite } from '../utils/markdownLite';
import { ArcReactor } from './ArcReactor';
import { ConfirmationBanner } from './ConfirmationBanner';
import { VoiceWaveform } from './VoiceWaveform';

interface LiveVoiceConsoleProps {
  uiLanguage: UiLanguage;
  replyLanguage: LanguageMode;
  onReplyLanguageChange: (lang: LanguageMode) => void;
  greeting: string;
  isOnline: boolean;
  geminiConfigured: boolean | null;
  liveState: LiveSessionState;
  isActive: boolean;
  isPaused: boolean;
  pauseReason: LivePauseReason;
  wakeLockActive: boolean;
  isMuted: boolean;
  isUserSpeaking: boolean;
  liveError: string | null;
  turns: LiveTurn[];
  liveInputDraft: string;
  liveOutputDraft: string;
  activeTools: LiveToolActivity[];
  latestSources: SourceCitation[];
  verifiedNotes: VerifiedNote[];
  pendingConfirmation: PendingConfirmation | null;
  activeVoiceName: string;
  micAnalyserRef: React.MutableRefObject<AnalyserNode | null>;
  speakerAnalyserRef: React.MutableRefObject<AnalyserNode | null>;
  onStartConversation: () => void;
  onPauseListening: () => void;
  onResumeConversation: () => void;
  onEndConversation: () => void;
  onToggleMute: () => void;
  onInterrupt: () => void;
  onResolveConfirmation: (confirmed: boolean) => void;
  onClearError: () => void;
  onClearTurns: () => void;
  onClearVerifiedNotes: () => void;
}

export const LiveVoiceConsole: React.FC<LiveVoiceConsoleProps> = ({
  uiLanguage,
  replyLanguage,
  onReplyLanguageChange,
  greeting,
  isOnline,
  geminiConfigured,
  liveState,
  isActive,
  isPaused,
  pauseReason,
  wakeLockActive,
  isMuted,
  isUserSpeaking,
  liveError,
  turns,
  liveInputDraft,
  liveOutputDraft,
  activeTools,
  latestSources,
  verifiedNotes,
  pendingConfirmation,
  activeVoiceName,
  micAnalyserRef,
  speakerAnalyserRef,
  onStartConversation,
  onPauseListening,
  onResumeConversation,
  onEndConversation,
  onToggleMute,
  onInterrupt,
  onResolveConfirmation,
  onClearError,
  onClearTurns,
  onClearVerifiedNotes,
}) => {
  const copy = getCopy(uiLanguage);

  const reactorState: ReactorState = !isOnline
    ? 'offline'
    : liveState === 'ended' || liveState === 'paused'
      ? 'idle'
      : liveState;

  const statusText = !isOnline
    ? copy.reactorOffline
    : liveState === 'connecting'
      ? copy.reactorConnecting
      : liveState === 'paused'
        ? copy.reactorPaused
        : liveState === 'listening'
          ? isMuted
            ? uiLanguage === 'mn'
              ? 'Микрофон түр хаалттай'
              : 'Microphone muted'
            : isUserSpeaking
              ? uiLanguage === 'mn'
                ? 'Сонсож байна — та ярьж байна'
                : 'Listening — speech detected'
              : copy.reactorListening
          : liveState === 'thinking'
            ? copy.reactorThinking
            : liveState === 'speaking'
              ? copy.reactorSpeaking
              : liveState === 'error'
                ? copy.reactorError
                : copy.reactorReady;

  const hintText = isActive
    ? isPaused
      ? uiLanguage === 'mn'
        ? 'Үргэлжлүүлэх дээр дарж дахин сонсгоно уу'
        : 'Tap Resume Conversation to continue listening'
      : liveState === 'speaking'
        ? uiLanguage === 'mn'
          ? 'Яриагаа үргэлжлүүлэн тасалж болно'
          : 'Speak anytime to interrupt'
        : `${copy.handsFreeBadge} · ${activeVoiceName}${wakeLockActive ? ` · ${copy.wakeLockOn}` : ''}`
    : copy.micOffNote;

  const runningTools = activeTools.filter((t) => t.status === 'running');
  const recentTurns = turns.slice(-6);

  return (
    <section className="hud-panel relative overflow-hidden rounded-2xl px-4 py-5 sm:px-7 sm:py-6">
      {/* Subtle unboxed header line */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 text-xs text-cyan-200/90 min-w-0">
          <span className="truncate">{greeting}</span>
          {!isOnline && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-300 shrink-0">
                <WifiOff className="h-3 w-3" />
                Offline
              </span>
            </>
          )}
        </div>

        {/* Language selector segmented buttons (functional controls) */}
        <div className="flex items-center gap-1 rounded-lg bg-slate-900/80 p-0.5 border border-cyan-500/20">
          {(
            [
              ['auto', uiLanguage === 'mn' ? 'Авто' : 'Auto'],
              ['mn', 'МН'],
              ['en', 'EN'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => onReplyLanguageChange(val)}
              className={`min-h-[30px] rounded-md px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                replyLanguage === val
                  ? 'bg-cyan-500/25 text-cyan-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Holographic Stage: Arc Reactor + Waveform */}
      <div className="flex flex-col items-center">
        <ArcReactor
          state={reactorState}
          size="lg"
          statusLabel={statusText}
          hintLabel={hintText}
          onClick={isActive ? onEndConversation : onStartConversation}
          disabled={!isOnline && !isActive}
        />

        {/* Real-time animated voice waveform */}
        <div className="mt-4 w-full max-w-xl">
          <VoiceWaveform
            state={liveState}
            isMuted={isMuted}
            isUserSpeaking={isUserSpeaking}
            micAnalyserRef={micAnalyserRef}
            speakerAnalyserRef={speakerAnalyserRef}
          />
        </div>

        {/* Live tool execution indicator */}
        {runningTools.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-cyan-200">
            {runningTools.map((t) => (
              <span key={t.id} className="inline-flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
                <span>{getToolLabel(t.name, uiLanguage)}…</span>
              </span>
            ))}
          </div>
        )}

        {/* Primary Thumb-Friendly Voice Controls */}
        <div className="mt-5 flex w-full max-w-xl flex-wrap items-center justify-center gap-2.5">
          {!isActive ? (
            <button
              type="button"
              onClick={onStartConversation}
              disabled={!isOnline}
              className="flex min-h-[48px] flex-1 min-w-[200px] sm:flex-none items-center justify-center gap-2 rounded-xl bg-cyan-400 px-6 text-sm font-semibold text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.28)] transition-colors hover:bg-cyan-300 disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              <PhoneCall className="h-4 w-4" />
              <span>{copy.startConversation}</span>
            </button>
          ) : (
            <>
              {isPaused ? (
                <button
                  type="button"
                  onClick={onResumeConversation}
                  className="flex min-h-[48px] flex-1 min-w-[168px] sm:flex-none items-center justify-center gap-2 rounded-xl bg-emerald-400 px-5 text-sm font-semibold text-slate-950 shadow-[0_0_20px_rgba(52,211,153,0.28)] transition-colors hover:bg-emerald-300 cursor-pointer whitespace-nowrap"
                >
                  <Play className="h-4 w-4" />
                  <span>{copy.resumeConversation}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPauseListening}
                  className="flex min-h-[48px] flex-1 min-w-[148px] sm:flex-none items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/20 px-4 text-xs sm:text-sm font-medium text-amber-100 transition-colors hover:bg-amber-500/30 cursor-pointer whitespace-nowrap"
                >
                  <Pause className="h-4 w-4" />
                  <span>{copy.pauseListening}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onEndConversation}
                className="flex min-h-[48px] flex-1 min-w-[148px] sm:flex-none items-center justify-center gap-2 rounded-xl bg-rose-500/90 px-5 text-sm font-semibold text-white transition-colors hover:bg-rose-400 cursor-pointer whitespace-nowrap"
              >
                <PhoneOff className="h-4 w-4" />
                <span>{copy.endConversation}</span>
              </button>

              {!isPaused && (
                <button
                  type="button"
                  onClick={onToggleMute}
                  className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isMuted
                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-100'
                      : 'border-cyan-500/35 bg-slate-900/75 text-cyan-100 hover:border-cyan-400/60 hover:bg-cyan-500/15'
                  }`}
                >
                  {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  <span>{isMuted ? copy.unmuteMic : copy.muteMic}</span>
                </button>
              )}

              {liveState === 'speaking' && (
                <button
                  type="button"
                  onClick={onInterrupt}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-cyan-300/50 bg-cyan-500/20 px-4 text-xs font-medium text-cyan-50 transition-colors hover:bg-cyan-500/30 cursor-pointer whitespace-nowrap"
                >
                  <Hand className="h-4 w-4" />
                  <span>{copy.interrupt}</span>
                </button>
              )}
            </>
          )}
        </div>

        {/* Honest pause notice (user pause, iOS background/lock, or OS mic interruption) */}
        {isPaused && (
          <div className="mt-3.5 w-full max-w-xl rounded-xl border border-amber-400/35 bg-amber-950/35 px-4 py-2.5 text-xs text-amber-100/95 leading-relaxed">
            {pauseReason === 'background'
              ? copy.bgPausedIos
              : pauseReason === 'mic_ended'
                ? copy.bgPausedMicEnded
                : copy.bgPausedUser}
          </div>
        )}

        {/* Concise hands-free Mongolian voice command reference */}
        <p className="mt-3 w-full max-w-xl text-center text-[11px] text-slate-400 leading-relaxed">
          {uiLanguage === 'mn'
            ? 'Команд: “JARVIS, YouTube нээ” · “өнөөдрийн цаг агаар хэл” · “түр зогс” · “үргэлжлүүл” · “яриаг дуусга”'
            : 'Say: “JARVIS, YouTube нээ” · “өнөөдрийн цаг агаар хэл” · “түр зогс” · “үргэлжлүүл” · “яриаг дуусга”'}
        </p>

        {/* Honest server key notice when missing */}
        {isOnline && geminiConfigured === false && (
          <div className="mt-4 w-full max-w-xl rounded-xl border border-amber-500/30 bg-amber-950/35 px-4 py-2.5 text-xs text-amber-100/95 leading-relaxed">
            {uiLanguage === 'mn'
              ? 'Gemini Live дуу хоолойн горимыг идэвхжүүлэхийн тулд серверт GEMINI_API_KEY (Settings > Secrets) тохируулна уу.'
              : 'Configure GEMINI_API_KEY in Settings > Secrets on the server to enable live Gemini speech-to-speech conversations.'}
          </div>
        )}

        {/* Real microphone / connection error alert */}
        {liveError && (
          <div
            role="alert"
            className="mt-4 flex w-full max-w-xl items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/45 px-4 py-3 text-xs text-rose-100"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-300" />
            <div className="flex-1 space-y-2 leading-relaxed">
              <p>{liveError}</p>
              <button
                type="button"
                onClick={onStartConversation}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-rose-300/40 bg-rose-500/20 px-3 text-xs font-medium text-rose-50 hover:bg-rose-500/30 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{copy.retry}</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onClearError}
              aria-label="Dismiss error"
              className="text-rose-200 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Confirmation banner for important actions (opening websites / clearing history) */}
        {pendingConfirmation && (
          <div className="mt-4 w-full max-w-xl">
            <ConfirmationBanner
              action={pendingConfirmation}
              uiLanguage={uiLanguage}
              onResolve={onResolveConfirmation}
            />
          </div>
        )}

        {/* Live Transcript & Verified Web Sources */}
        <div className="mt-5 w-full max-w-2xl border-t border-cyan-500/15 pt-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="font-display text-xs font-semibold tracking-wide text-cyan-300/90">
              {copy.liveTranscript}
            </h3>
            {turns.length > 0 && (
              <button
                type="button"
                onClick={onClearTurns}
                className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                <span>{uiLanguage === 'mn' ? 'Цэвэрлэх' : 'Clear'}</span>
              </button>
            )}
          </div>

          {recentTurns.length === 0 && !liveInputDraft && !liveOutputDraft ? (
            <p className="text-xs text-slate-400 leading-relaxed">{copy.noLiveTranscript}</p>
          ) : (
            <div className="space-y-2.5 max-h-[220px] overflow-y-auto hud-scroll pr-1">
              {recentTurns.map((t) => (
                <div key={t.id} className="text-xs sm:text-[13px] leading-relaxed">
                  <span className={t.role === 'user' ? 'font-semibold text-slate-200' : 'font-semibold text-cyan-300'}>
                    {t.role === 'user' ? `${OWNER_NAME}: ` : 'JARVIS: '}
                  </span>
                  <span className="text-slate-300">{t.text}</span>
                  {t.sources && t.sources.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {t.sources.map((src, idx) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex max-w-[230px] items-center gap-1 rounded-md border border-cyan-500/25 bg-[#030b1a] px-2 py-0.5 text-[11px] text-cyan-200 hover:border-cyan-400/55"
                        >
                          <span className="font-mono text-cyan-400">{idx + 1}.</span>
                          <span className="truncate">{src.title}</span>
                          <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-75" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {liveInputDraft && (
                <div className="text-xs sm:text-[13px] leading-relaxed text-slate-200/90 italic">
                  <span className="not-italic font-semibold text-slate-200">{OWNER_NAME}: </span>
                  {liveInputDraft}
                </div>
              )}

              {liveOutputDraft && (
                <div className="text-xs sm:text-[13px] leading-relaxed text-cyan-100/95">
                  <span className="font-semibold text-cyan-300">JARVIS: </span>
                  {liveOutputDraft}
                </div>
              )}
            </div>
          )}

          {/* Persistent latest grounded sources bar */}
          {latestSources.length > 0 && (
            <div className="mt-3 border-t border-cyan-500/12 pt-2.5">
              <div className="mb-1.5 text-[11px] font-medium text-cyan-300/90">
                {copy.sources} ({latestSources.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {latestSources.map((src, idx) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-[240px] items-center gap-1.5 rounded-md border border-cyan-500/25 bg-[#030b1a] px-2.5 py-1 text-[11px] text-cyan-200 hover:border-cyan-400/55 hover:text-cyan-100"
                  >
                    <span className="font-mono text-cyan-400 shrink-0">{idx + 1}.</span>
                    <span className="truncate">{src.title}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Verified voice tool notes (step-by-step math, Mongolian history sources, language analyses) */}
          {verifiedNotes.length > 0 && (
            <div className="mt-4 border-t border-cyan-500/15 pt-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display text-xs font-semibold tracking-wide text-cyan-300/90">
                  {uiLanguage === 'mn' ? 'Баталгаажсан тэмдэглэл' : 'Verified Notes'}
                </h4>
                <button
                  type="button"
                  onClick={onClearVerifiedNotes}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>{uiLanguage === 'mn' ? 'Цэвэрлэх' : 'Clear'}</span>
                </button>
              </div>
              <div className="space-y-2.5 max-h-[320px] overflow-y-auto hud-scroll pr-1">
                {verifiedNotes.map((note) => {
                  const kindLabel =
                    note.kind === 'math'
                      ? uiLanguage === 'mn'
                        ? 'Математик бодолт'
                        : 'Verified Math'
                      : note.kind === 'history'
                        ? uiLanguage === 'mn'
                          ? 'Монголын түүхийн судалгаа'
                          : 'Mongolian History'
                        : uiLanguage === 'mn'
                          ? 'Монгол хэлний шинжилгээ'
                          : 'Language Analysis';
                  return (
                    <article
                      key={note.id}
                      className="rounded-xl border border-cyan-500/25 bg-[#030b1a]/85 p-3.5"
                    >
                      <div className="mb-2 flex items-center gap-2 text-[11px] font-medium text-cyan-300">
                        {note.kind === 'math' ? (
                          <Calculator className="h-3.5 w-3.5 shrink-0" />
                        ) : note.kind === 'history' ? (
                          <ScrollText className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <Languages className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>{kindLabel}</span>
                        <span aria-hidden="true" className="text-slate-500">·</span>
                        <span className="truncate text-slate-300 font-normal">{note.title}</span>
                      </div>
                      <MarkdownLite content={note.content} />
                      {note.sources && note.sources.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-cyan-500/12 pt-2">
                          {note.sources.map((src, idx) => (
                            <a
                              key={src.url}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex max-w-[230px] items-center gap-1 rounded-md border border-cyan-500/25 bg-slate-950/80 px-2 py-0.5 text-[11px] text-cyan-200 hover:border-cyan-400/55"
                            >
                              <span className="font-mono text-cyan-400">{idx + 1}.</span>
                              <span className="truncate">{src.title}</span>
                              <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-75" />
                            </a>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
