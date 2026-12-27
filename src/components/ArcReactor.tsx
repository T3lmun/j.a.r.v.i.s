import React from 'react';
import { AlertTriangle, Loader2, Mic, MicOff, Volume2 } from 'lucide-react';
import type { ReactorState } from '../types/jarvis';

interface ArcReactorProps {
  state: ReactorState;
  size?: 'sm' | 'md' | 'lg';
  statusLabel: string;
  hintLabel?: string;
  onClick?: () => void;
  disabled?: boolean;
}

export const ArcReactor: React.FC<ArcReactorProps> = ({
  state,
  size = 'lg',
  statusLabel,
  hintLabel,
  onClick,
  disabled,
}) => {
  const sizeClass =
    size === 'sm'
      ? 'h-16 w-16 sm:h-20 sm:w-20'
      : size === 'md'
        ? 'h-36 w-36 sm:h-44 sm:w-44'
        : 'h-48 w-48 sm:h-56 sm:w-56 lg:h-64 lg:w-64';

  const isConnecting = state === 'connecting';
  const isListening = state === 'listening';
  const isThinking = state === 'thinking';
  const isSpeaking = state === 'speaking';
  const isOffline = state === 'offline';
  const isError = state === 'error';

  const primaryStroke = isError
    ? '#fb7185'
    : isOffline
      ? '#f59e0b'
      : isSpeaking
        ? '#67e8f9'
        : isListening
          ? '#38bdf8'
          : isThinking || isConnecting
            ? '#22d3ee'
            : '#06b6d4';

  const glowColor = isError
    ? 'rgba(244, 63, 94, 0.34)'
    : isOffline
      ? 'rgba(245, 158, 11, 0.28)'
      : isSpeaking
        ? 'rgba(103, 232, 249, 0.5)'
        : isListening
          ? 'rgba(56, 189, 248, 0.48)'
          : isThinking || isConnecting
            ? 'rgba(34, 211, 238, 0.46)'
            : 'rgba(6, 182, 212, 0.26)';

  const outerAnim =
    isThinking || isConnecting
      ? 'animate-reactor-fast-cw'
      : isOffline || isError
        ? ''
        : isSpeaking
          ? 'animate-reactor-cw'
          : 'animate-reactor-cw';

  const midAnim =
    isThinking || isConnecting
      ? 'animate-reactor-fast-ccw'
      : isOffline || isError
        ? ''
        : 'animate-reactor-ccw';

  const coreAnim =
    isListening || isSpeaking ? 'animate-reactor-listen' : 'animate-reactor-breathe';

  const coils = Array.from({ length: 10 }, (_, idx) => idx * 36);
  const ticks = Array.from({ length: 24 }, (_, idx) => idx * 15);

  return (
    <div className="flex flex-col items-center justify-center select-none">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={statusLabel}
        className={`group relative flex items-center justify-center rounded-full transition-transform duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/70 focus-visible:ring-offset-4 focus-visible:ring-offset-[#030712] active:scale-95 ${
          onClick && !disabled ? 'cursor-pointer' : 'cursor-default'
        } ${sizeClass}`}
        style={{
          filter: `drop-shadow(0 0 ${size === 'sm' ? '14px' : '32px'} ${glowColor})`,
        }}
      >
        <svg
          viewBox="0 0 280 280"
          className="h-full w-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id={`coreRadial-${size}`} cx="50%" cy="50%" r="50%">
              <stop
                offset="0%"
                stopColor={isError ? '#ffe4e6' : isOffline ? '#fef3c7' : '#ecfeff'}
                stopOpacity="0.98"
              />
              <stop offset="32%" stopColor={primaryStroke} stopOpacity="0.9" />
              <stop
                offset="68%"
                stopColor={isError ? '#e11d48' : isOffline ? '#d97706' : '#0891b2'}
                stopOpacity="0.32"
              />
              <stop
                offset="100%"
                stopColor={isError ? '#881337' : isOffline ? '#78350f' : '#06b6d4'}
                stopOpacity="0"
              />
            </radialGradient>
            <linearGradient id={`arcGrad-${size}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop
                offset="0%"
                stopColor={isError ? '#fda4af' : isOffline ? '#fcd34d' : '#a5f3fc'}
              />
              <stop
                offset="100%"
                stopColor={isError ? '#be123c' : isOffline ? '#d97706' : '#0284c7'}
              />
            </linearGradient>
          </defs>

          {/* Outer holographic ring frame */}
          <circle
            cx="140"
            cy="140"
            r="134"
            fill="none"
            stroke={primaryStroke}
            strokeOpacity={isListening || isSpeaking ? '0.3' : '0.16'}
            strokeWidth="1"
          />

          {/* Tick mark ring */}
          <g className={outerAnim}>
            {ticks.map((deg) => {
              const major = deg % 90 === 0;
              return (
                <line
                  key={deg}
                  x1="140"
                  y1={major ? '10' : '15'}
                  x2="140"
                  y2={major ? '24' : '21'}
                  stroke={primaryStroke}
                  strokeOpacity={major ? '0.75' : '0.34'}
                  strokeWidth={major ? '2' : '1'}
                  transform={`rotate(${deg} 140 140)`}
                />
              );
            })}
            <circle
              cx="140"
              cy="140"
              r="114"
              fill="none"
              stroke={`url(#arcGrad-${size})`}
              strokeOpacity={isListening || isSpeaking || isThinking ? '0.82' : '0.52'}
              strokeWidth="2.5"
              strokeDasharray="64 24 20 18"
              strokeLinecap="round"
            />
          </g>

          {/* Counter-rotating telemetry ring */}
          <g className={midAnim}>
            <circle
              cx="140"
              cy="140"
              r="98"
              fill="none"
              stroke={primaryStroke}
              strokeOpacity="0.34"
              strokeWidth="1.5"
              strokeDasharray="10 8"
            />
            <circle
              cx="140"
              cy="140"
              r="88"
              fill="none"
              stroke={primaryStroke}
              strokeOpacity={isListening || isSpeaking ? '0.94' : '0.72'}
              strokeWidth="4"
              strokeDasharray="92 46 38 46"
              strokeLinecap="round"
            />
          </g>

          {/* 10-segment Arc Reactor coil housing */}
          <g>
            <circle
              cx="140"
              cy="140"
              r="72"
              fill="rgba(3, 12, 28, 0.78)"
              stroke={primaryStroke}
              strokeOpacity="0.32"
              strokeWidth="1.5"
            />
            {coils.map((deg) => (
              <rect
                key={deg}
                x="133"
                y="68"
                width="14"
                height="20"
                rx="2"
                fill={primaryStroke}
                fillOpacity={
                  isListening || isThinking || isSpeaking || isConnecting ? '0.92' : '0.58'
                }
                stroke="#030712"
                strokeWidth="1.5"
                transform={`rotate(${deg} 140 140)`}
              />
            ))}
          </g>

          {/* Core ambient glow & inner ring */}
          <g className={coreAnim}>
            <circle cx="140" cy="140" r="58" fill={`url(#coreRadial-${size})`} />
            <circle
              cx="140"
              cy="140"
              r="42"
              fill="rgba(8, 25, 48, 0.56)"
              stroke={isError ? '#fecdd3' : isOffline ? '#fde68a' : '#a5f3fc'}
              strokeWidth="2.5"
              strokeOpacity="0.94"
            />
            <circle
              cx="140"
              cy="140"
              r="28"
              fill="none"
              stroke={isError ? '#ffe4e6' : isOffline ? '#fef3c7' : '#ecfeff'}
              strokeWidth="1.5"
              strokeOpacity="0.72"
              strokeDasharray="8 5"
            />
            {/* Inner luminous triangle motif */}
            <polygon
              points="140,115 162,153 118,153"
              fill={
                isError
                  ? 'rgba(251, 113, 133, 0.16)'
                  : 'rgba(165, 243, 252, 0.18)'
              }
              stroke={isError ? '#ffe4e6' : isOffline ? '#fef3c7' : '#e0f9ff'}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle
              cx="140"
              cy="140"
              r="10"
              fill={isError ? '#ffe4e6' : isOffline ? '#fef3c7' : '#ecfeff'}
            />
          </g>
        </svg>

        {/* Center subtle interactive icon cue */}
        {size !== 'sm' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {isConnecting ? (
              <div className="flex items-center justify-center rounded-full border border-cyan-400/40 bg-[#030712]/75 p-2.5 backdrop-blur-sm">
                <Loader2 className="h-5 w-5 animate-spin text-cyan-200" />
              </div>
            ) : isError ? (
              <div className="flex items-center justify-center rounded-full border border-rose-400/45 bg-[#1f060c]/80 p-2.5 backdrop-blur-sm">
                <AlertTriangle className="h-5 w-5 text-rose-200" />
              </div>
            ) : isListening ? (
              <div className="flex items-center gap-1 rounded-full border border-cyan-400/35 bg-[#030712]/72 px-3 py-1.5 backdrop-blur-sm">
                {[0, 0.15, 0.3, 0.12, 0.25].map((delay, idx) => (
                  <span
                    key={idx}
                    className="h-4 w-1 rounded-full bg-cyan-300 animate-wave-bar"
                    style={{ animationDelay: `${delay}s` }}
                  />
                ))}
              </div>
            ) : isSpeaking ? (
              <div className="flex items-center justify-center rounded-full border border-cyan-300/45 bg-[#030712]/72 p-2.5 backdrop-blur-sm">
                <Volume2 className="h-5 w-5 text-cyan-100" />
              </div>
            ) : (
              <div className="flex items-center justify-center rounded-full bg-[#030712]/0 p-2.5 opacity-0 transition-opacity duration-200 group-hover:bg-[#030712]/65 group-hover:opacity-100">
                {isOffline ? (
                  <MicOff className="h-5 w-5 text-amber-200" />
                ) : (
                  <Mic className="h-5 w-5 text-cyan-100" />
                )}
              </div>
            )}
          </div>
        )}
      </button>

      {size !== 'sm' && (
        <div className="mt-3 text-center">
          <p
            className={`font-display text-sm font-semibold tracking-wide ${
              isError
                ? 'text-rose-300'
                : isOffline
                  ? 'text-amber-300'
                  : 'text-cyan-200'
            }`}
          >
            {statusLabel}
          </p>
          {hintLabel && (
            <p className="mt-0.5 text-xs text-slate-400">{hintLabel}</p>
          )}
        </div>
      )}
    </div>
  );
};
