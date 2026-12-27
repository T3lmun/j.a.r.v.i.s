import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  ImagePlus,
  Loader2,
  Mic,
  MicOff,
  Send,
  Square,
  Timer,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import { getCopy } from '../data/i18n';
import type { ActiveTimer, ChatMessage, ImageAttachment, SearchMode, UiLanguage } from '../types/jarvis';
import { MarkdownLite } from '../utils/markdownLite';

interface ChatPanelProps {
  uiLanguage: UiLanguage;
  messages: ChatMessage[];
  inputValue: string;
  onInputChange: (val: string) => void;
  onSend: (text?: string, forceSearch?: boolean) => void;
  isLoading: boolean;
  isOnline: boolean;
  searchMode: SearchMode;
  onSearchModeChange: (mode: SearchMode) => void;
  isListening: boolean;
  isSpeaking: boolean;
  liveTranscript: string;
  voiceError: string | null;
  onDismissVoiceError: () => void;
  onToggleVoice: () => void;
  onSpeakMessage: (text: string) => void;
  onStopSpeaking: () => void;
  timers: ActiveTimer[];
  nowMs: number;
  onCancelTimer: (id: string) => void;
  onQuickCommand: (cmd: string) => void;
  geminiConfigured: boolean | null;
  pendingImage: ImageAttachment | null;
  imageError: string | null;
  onSelectImage: (file: File) => void;
  onClearImage: () => void;
  onDismissImageError: () => void;
}

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  uiLanguage,
  messages,
  inputValue,
  onInputChange,
  onSend,
  isLoading,
  isOnline,
  searchMode,
  onSearchModeChange,
  isListening,
  isSpeaking,
  liveTranscript,
  voiceError,
  onDismissVoiceError,
  onToggleVoice,
  onSpeakMessage,
  onStopSpeaking,
  timers,
  nowMs,
  onCancelTimer,
  onQuickCommand,
  geminiConfigured,
  pendingImage,
  imageError,
  onSelectImage,
  onClearImage,
  onDismissImageError,
}) => {
  const copy = getCopy(uiLanguage);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isLoading]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // clipboard API unavailable
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if ((!inputValue.trim() && !pendingImage) || isLoading) return;
    onSend();
  };

  const cycleSearchMode = () => {
    if (searchMode === 'auto') onSearchModeChange('always');
    else if (searchMode === 'always') onSearchModeChange('off');
    else onSearchModeChange('auto');
  };

  const searchLabel =
    searchMode === 'always' ? copy.searchOn : searchMode === 'auto' ? copy.searchAuto : copy.searchOff;

  const quickOfflineCmds =
    uiLanguage === 'mn'
      ? ['цаг', 'огноо', 'цаг агаар', 'youtube нээ', 'тусламж']
      : ['time', 'date', 'weather', 'timer 5 min', 'help'];

  return (
    <div className="hud-panel flex flex-col rounded-xl overflow-hidden min-h-[420px] flex-1">
      {/* Compact active timers strip */}
      {timers.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-cyan-500/15 bg-cyan-950/25 px-4 py-2">
          <Timer className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
          {timers.map((t) => (
            <div
              key={t.id}
              className="flex items-center gap-2 rounded-md border border-cyan-400/30 bg-[#051225] px-2.5 py-1 text-xs"
            >
              <span className="text-slate-200">{t.label}</span>
              <span className="font-mono font-semibold text-cyan-200 tabular-nums">
                {formatRemaining(t.endAt - nowMs)}
              </span>
              <button
                type="button"
                onClick={() => onCancelTimer(t.id)}
                aria-label="Cancel timer"
                className="text-slate-400 hover:text-rose-300 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Honest status banner when offline or server API key not configured */}
      {!isOnline && (
        <div className="flex items-center gap-2 border-b border-amber-500/25 bg-amber-950/35 px-4 py-2.5 text-xs text-amber-200">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>{copy.offlineBanner}</span>
        </div>
      )}
      {isOnline && geminiConfigured === false && (
        <div className="border-b border-amber-500/25 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-100/95">
          {uiLanguage === 'mn'
            ? 'Сервер дээр Gemini AI түлхүүр тохируулаагүй байна. Одоогоор цаг, тооцоолуур, цаг агаар, таймер болон хурдан холбоосууд ажиллана. AI чат болон вэб хайлт ашиглахын тулд Settings > Secrets хэсэгт GEMINI_API_KEY тохируулна уу.'
            : 'Server AI key is not configured yet. Offline commands, live clock, Open-Meteo weather, timers, and shortcuts work now. Configure GEMINI_API_KEY in Settings > Secrets to enable AI chat and live web search.'}
        </div>
      )}

      {/* Message stream */}
      <div className="hud-scroll flex-1 overflow-y-auto px-3.5 py-4 sm:px-5 space-y-4">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <p className="font-display text-sm text-slate-300 max-w-md">
              {uiLanguage === 'mn'
                ? 'Монгол болон Англи хэлээр асуух, вэб хайлт хийх, эсвэл доорх офлайн командуудыг туршина уу.'
                : 'Ask in English or Mongolian, run live web searches with citations, or try quick offline commands below.'}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {quickOfflineCmds.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => onQuickCommand(cmd)}
                  className="min-h-[36px] rounded-lg border border-cyan-500/25 bg-slate-900/65 px-3 py-1.5 font-mono text-xs text-cyan-200 transition-colors hover:border-cyan-400/50 hover:bg-cyan-500/15 cursor-pointer"
                >
                  {cmd}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const timeLabel = new Date(msg.timestamp).toLocaleTimeString(
              uiLanguage === 'mn' ? 'mn-MN' : 'en-US',
              { hour: '2-digit', minute: '2-digit' }
            );
            return (
              <article
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div className="mb-1 flex items-center gap-2 text-[11px] text-slate-400">
                  <span className={isUser ? 'text-slate-300 font-medium' : 'text-cyan-300 font-medium'}>
                    {isUser ? 'Тэлмүүн Sir' : 'J.A.R.V.I.S.'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{timeLabel}</span>
                  {msg.isOfflineCommand && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-300">{copy.offlineBadge}</span>
                    </>
                  )}
                  {msg.searchUsed && !msg.isOfflineCommand && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-cyan-300/90">{copy.searchOn}</span>
                    </>
                  )}
                  {msg.imageAnalyzed && !isUser && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-cyan-200">
                        {uiLanguage === 'mn' ? 'Зураг шинжилсэн' : 'Image analyzed'}
                      </span>
                    </>
                  )}
                  {!isUser && msg.reasoningLevel === 'high' && !msg.isOfflineCommand && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-sky-300/90">
                        {uiLanguage === 'mn' ? 'Гүн бодолт' : 'High reasoning'}
                      </span>
                    </>
                  )}
                </div>

                <div
                  className={`max-w-[92%] sm:max-w-[82%] rounded-xl px-4 py-3 ${
                    isUser
                      ? 'bg-cyan-500/16 border border-cyan-400/30 text-slate-50'
                      : msg.isError
                        ? 'bg-rose-950/35 border border-rose-400/35 text-rose-100'
                        : 'bg-slate-900/72 border border-slate-700/60 text-slate-100'
                  }`}
                >
                  {isUser ? (
                    <div className="space-y-2">
                      {msg.imagePreview && (
                        <img
                          src={msg.imagePreview}
                          alt={uiLanguage === 'mn' ? 'Илгээсэн зураг' : 'Uploaded image'}
                          className="max-h-48 w-auto rounded-lg border border-cyan-400/30 object-contain"
                        />
                      )}
                      {msg.content && (
                        <p className="text-[14px] sm:text-[15px] leading-relaxed whitespace-pre-wrap break-words">
                          {msg.content}
                        </p>
                      )}
                    </div>
                  ) : (
                    <MarkdownLite content={msg.content} />
                  )}

                  {/* Clickable shortcut launch button when triggered by command */}
                  {msg.shortcutAction && (
                    <div className="mt-3">
                      <a
                        href={msg.shortcutAction.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-cyan-500/20 border border-cyan-400/45 px-4 py-2 text-xs font-medium text-cyan-100 hover:bg-cyan-500/30 transition-colors"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>
                          {copy.openSite}: {msg.shortcutAction.label}
                        </span>
                      </a>
                    </div>
                  )}

                  {/* Grounded Web Search Citations */}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-3 border-t border-cyan-500/15 pt-2.5">
                      <div className="mb-1.5 text-[11px] font-medium text-cyan-300/90">
                        {copy.sources} ({msg.sources.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.sources.map((src, idx) => (
                          <a
                            key={src.url}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-[260px] items-center gap-1.5 rounded-md border border-cyan-500/25 bg-[#030b1a] px-2.5 py-1 text-[11px] text-cyan-200 hover:border-cyan-400/55 hover:text-cyan-100 transition-colors"
                          >
                            <span className="font-mono text-cyan-400 shrink-0">{idx + 1}.</span>
                            <span className="truncate">{src.title}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 opacity-70" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Message actions for assistant responses */}
                  {!isUser && !msg.isError && (
                    <div className="mt-2.5 flex items-center gap-2 border-t border-slate-700/40 pt-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.content)}
                        className="flex min-h-[30px] items-center gap-1 rounded px-2 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-cyan-200 cursor-pointer"
                      >
                        {copiedId === msg.id ? <Check className="h-3 w-3 text-cyan-300" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedId === msg.id ? copy.copied : copy.copy}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => (isSpeaking ? onStopSpeaking() : onSpeakMessage(msg.content))}
                        className="flex min-h-[30px] items-center gap-1 rounded px-2 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-cyan-200 cursor-pointer"
                      >
                        {isSpeaking ? <Square className="h-3 w-3 text-cyan-300" /> : <Volume2 className="h-3 w-3" />}
                        <span>{isSpeaking ? copy.speakingStop : copy.speak}</span>
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}

        {isLoading && (
          <div className="flex items-center gap-2.5 text-xs text-cyan-200 py-1">
            <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
            <span>
              {uiLanguage === 'mn' ? 'Тэлмүүн Sir, боловсруулж байна…' : 'Analyzing your request, Тэлмүүн Sir…'}
            </span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Live voice error notice */}
      {voiceError && (
        <div className="flex items-center justify-between gap-2 border-t border-rose-500/25 bg-rose-950/40 px-4 py-2 text-xs text-rose-100">
          <span>{voiceError}</span>
          <button
            type="button"
            onClick={onDismissVoiceError}
            aria-label="Dismiss voice error"
            className="text-rose-200 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Live voice interim transcript */}
      {isListening && (
        <div className="flex items-center gap-2 border-t border-cyan-500/25 bg-cyan-950/35 px-4 py-2 text-xs text-cyan-100">
          <Mic className="h-3.5 w-3.5 text-cyan-300 shrink-0" />
          <span className="truncate">
            {liveTranscript || (uiLanguage === 'mn' ? 'Ярина уу…' : 'Listening… speak now')}
          </span>
        </div>
      )}

      {/* Composer */}
      <form onSubmit={handleSubmit} className="border-t border-cyan-500/15 bg-[#040a17]/95 p-3 sm:p-4">
        {imageError && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-950/40 px-3 py-1.5 text-xs text-rose-100">
            <span>{imageError}</span>
            <button
              type="button"
              onClick={onDismissImageError}
              aria-label="Dismiss image error"
              className="text-rose-200 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {pendingImage && (
          <div className="mb-2.5 flex items-center gap-3 rounded-xl border border-cyan-400/35 bg-[#030e20] p-2">
            <img
              src={pendingImage.previewUrl}
              alt={pendingImage.name}
              className="h-12 w-12 rounded-lg object-cover border border-cyan-500/30 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-cyan-100">{pendingImage.name}</div>
              <div className="text-[11px] text-slate-400">
                {uiLanguage === 'mn'
                  ? 'Бодлого / Монгол бичгийг уншихад бэлэн'
                  : 'Ready to read math or script from image'}
              </div>
            </div>
            <button
              type="button"
              onClick={onClearImage}
              aria-label={uiLanguage === 'mn' ? 'Зураг хасах' : 'Remove image'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-rose-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="mb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={cycleSearchMode}
            className={`flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              searchMode === 'always'
                ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                : searchMode === 'auto'
                  ? 'border-cyan-500/25 bg-slate-900/70 text-cyan-200/90'
                  : 'border-slate-700/60 bg-slate-900/50 text-slate-400'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{searchLabel}</span>
          </button>

          {isSpeaking && (
            <button
              type="button"
              onClick={onStopSpeaking}
              className="flex min-h-[34px] items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-xs text-cyan-100 hover:bg-cyan-500/25 cursor-pointer"
            >
              <Square className="h-3 w-3" />
              <span>{copy.speakingStop}</span>
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onSelectImage(file);
            e.target.value = '';
          }}
        />

        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label={copy.uploadImage}
            title={copy.uploadImage}
            className={`flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
              pendingImage
                ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-100'
                : 'border-cyan-500/30 bg-slate-900/80 text-cyan-200 hover:border-cyan-400/60 hover:bg-cyan-500/15'
            }`}
          >
            <ImagePlus className="h-5 w-5" />
          </button>

          <textarea
            value={inputValue}
            onChange={(e) => onInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if ((inputValue.trim() || pendingImage) && !isLoading) onSend();
              }
            }}
            rows={1}
            placeholder={copy.placeholder}
            className="min-h-[46px] max-h-32 flex-1 resize-none rounded-xl border border-slate-700/70 bg-slate-950/80 px-3.5 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400/65 focus:outline-none"
          />

          <button
            type="button"
            onClick={onToggleVoice}
            aria-label={isListening ? copy.voiceStop : copy.voiceListen}
            title={isListening ? copy.voiceStop : copy.voiceListen}
            className={`flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
              isListening
                ? 'border-rose-400/60 bg-rose-500/25 text-rose-100'
                : 'border-cyan-500/30 bg-slate-900/80 text-cyan-200 hover:border-cyan-400/60 hover:bg-cyan-500/15'
            }`}
          >
            {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          <button
            type="submit"
            disabled={(!inputValue.trim() && !pendingImage) || isLoading}
            aria-label={copy.send}
            className="flex h-[46px] min-w-[46px] shrink-0 items-center justify-center rounded-xl bg-cyan-500/85 px-4 text-slate-950 font-semibold transition-colors hover:bg-cyan-400 disabled:opacity-35 disabled:hover:bg-cyan-500/85 cursor-pointer"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
