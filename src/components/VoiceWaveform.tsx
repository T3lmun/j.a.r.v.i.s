import React, { useEffect, useRef } from 'react';
import type { LiveSessionState } from '../types/jarvis';

interface VoiceWaveformProps {
  state: LiveSessionState;
  isMuted: boolean;
  isUserSpeaking: boolean;
  micAnalyserRef: React.MutableRefObject<AnalyserNode | null>;
  speakerAnalyserRef: React.MutableRefObject<AnalyserNode | null>;
  className?: string;
}

export const VoiceWaveform: React.FC<VoiceWaveformProps> = ({
  state,
  isMuted,
  isUserSpeaking,
  micAnalyserRef,
  speakerAnalyserRef,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  const mutedRef = useRef(isMuted);
  const userSpeakingRef = useRef(isUserSpeaking);

  stateRef.current = state;
  mutedRef.current = isMuted;
  userSpeakingRef.current = isUserSpeaking;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let phase = 0;
    const freqData = new Uint8Array(64);
    const barCount = 44;

    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(200, Math.round(rect.width));
      const height = Math.max(52, Math.round(rect.height));

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const curState = stateRef.current;
      const midY = height / 2;
      const maxBarH = height * 0.42;

      // Subtle horizontal baseline
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.stroke();

      const analyser =
        curState === 'speaking'
          ? speakerAnalyserRef.current
          : curState === 'listening' && !mutedRef.current
            ? micAnalyserRef.current
            : null;

      let hasLiveFreq = false;
      if (analyser) {
        analyser.getByteFrequencyData(freqData);
        hasLiveFreq = true;
      }

      const gap = width / barCount;
      const barWidth = Math.max(2, gap * 0.52);

      // Select color palette per explicit state
      const strokePrimary =
        curState === 'error'
          ? 'rgba(251, 113, 133, 0.85)'
          : curState === 'paused'
            ? 'rgba(251, 191, 36, 0.45)'
            : curState === 'speaking'
              ? 'rgba(103, 232, 249, 0.95)'
              : curState === 'thinking'
                ? 'rgba(56, 189, 248, 0.9)'
                : curState === 'listening' && userSpeakingRef.current
                  ? 'rgba(34, 211, 238, 1)'
                  : curState === 'listening' && mutedRef.current
                    ? 'rgba(148, 163, 184, 0.45)'
                    : curState === 'listening' || curState === 'connecting'
                      ? 'rgba(34, 211, 238, 0.65)'
                      : 'rgba(34, 211, 238, 0.22)';

      const glowShadow =
        curState === 'paused'
          ? 'rgba(251, 191, 36, 0.2)'
          : curState === 'speaking' || (curState === 'listening' && userSpeakingRef.current)
            ? 'rgba(34, 211, 238, 0.55)'
            : 'rgba(34, 211, 238, 0.2)';

      ctx.fillStyle = strokePrimary;
      ctx.shadowColor = glowShadow;
      ctx.shadowBlur = curState === 'speaking' || userSpeakingRef.current ? 10 : 4;

      for (let i = 0; i < barCount; i++) {
        // Mirror around center for symmetrical Stark HUD aesthetic
        const distFromCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
        const envelope = Math.cos(distFromCenter * Math.PI * 0.5);

        let amp = 0.06;
        if (hasLiveFreq && !prefersReduced) {
          const binIdx = Math.min(freqData.length - 1, Math.floor(distFromCenter * 28) + 1);
          const norm = freqData[binIdx] / 255;
          const idleRipple = Math.sin(phase * 1.8 + i * 0.32) * 0.06;
          amp = Math.max(0.08, norm * 0.95 + Math.abs(idleRipple));
        } else if (curState === 'thinking' && !prefersReduced) {
          amp = 0.16 + Math.abs(Math.sin(phase * 3.4 - i * 0.42)) * 0.48;
        } else if (curState === 'connecting' && !prefersReduced) {
          amp = 0.1 + Math.abs(Math.sin(phase * 2.2 + i * 0.26)) * 0.28;
        } else if (curState === 'ended' && !prefersReduced) {
          amp = 0.05 + Math.abs(Math.sin(phase * 0.7 + i * 0.2)) * 0.04;
        } else if (curState === 'error') {
          amp = 0.08;
        }

        const barH = Math.max(3, amp * envelope * maxBarH * 2);
        const x = i * gap + (gap - barWidth) / 2;
        const y = midY - barH / 2;
        const r = Math.min(barWidth / 2, 3);

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, r);
        ctx.fill();
      }

      ctx.restore();
      if (!prefersReduced) {
        phase += curState === 'speaking' ? 0.065 : curState === 'thinking' ? 0.075 : 0.04;
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [micAnalyserRef, speakerAnalyserRef]);

  return (
    <div className={`w-full overflow-hidden rounded-xl border border-cyan-500/15 bg-[#020816]/75 px-3 py-2 ${className}`}>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="block h-[56px] w-full sm:h-[68px]"
      />
    </div>
  );
};
