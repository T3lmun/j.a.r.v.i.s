import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AppTab,
  ExplanationLevel,
  JarvisSettings,
  LanguageMode,
  LivePauseReason,
  LiveSessionState,
  LiveToolActivity,
  LiveTurn,
  LiveVoiceName,
  PendingConfirmation,
  SourceCitation,
  TempUnit,
  UiLanguage,
  VerifiedNote,
  WeatherData,
} from '../types/jarvis';

interface StartLiveOptions {
  language: LanguageMode;
  uiLanguage: UiLanguage;
  explanationLevel: ExplanationLevel;
  voiceName: LiveVoiceName;
  cityName: string;
  latitude: number;
  longitude: number;
  tempUnit: TempUnit;
}

interface UseGeminiLiveCallbacks {
  onWeatherUpdate?: (weather: WeatherData) => void;
  onStartTimer?: (seconds: number, label: string) => void;
  onSwitchLanguage?: (lang: UiLanguage) => void;
  onConfirmedClearChat?: () => void;
  onSourcesReceived?: (query: string, sources: SourceCitation[]) => void;
  onNavigate?: (tab: AppTab) => void;
  onUpdateSetting?: (patch: Partial<JarvisSettings>) => void;
}

function makeTurnId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

// Downsample Float32 PCM from device sampleRate (e.g. 48kHz on iPhone) to 16kHz Int16 PCM base64
function downsampleAndEncodePcm16(input: Float32Array, inputSampleRate: number, targetRate = 16000): string {
  let samples: Float32Array;
  if (inputSampleRate === targetRate) {
    samples = input;
  } else {
    const ratio = inputSampleRate / targetRate;
    const outputLength = Math.floor(input.length / ratio);
    samples = new Float32Array(outputLength);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < outputLength) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
        accum += input[i];
        count++;
      }
      samples[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }
  }

  const pcm16 = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }

  const bytes = new Uint8Array(pcm16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

// Decode base64 16-bit LE PCM to Float32Array for 24kHz AudioBuffer playback
function decodeBase64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return float32;
}

function getMicErrorMessage(err: unknown, uiLanguage: UiLanguage): string {
  const name = (err as { name?: string })?.name ?? '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return uiLanguage === 'mn'
      ? 'Микрофоны зөвшөөрөл хаалттай байна. Safari / хөтчийн тохиргооноос микрофон зөвшөөрөөд дахин оролдоно уу.'
      : 'Microphone permission was denied. Please allow microphone access in your browser or iPhone Settings and try again.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return uiLanguage === 'mn'
      ? 'Микрофон олдсонгүй. Төхөөрөмждөө микрофон холбогдсон эсэхийг шалгана уу.'
      : 'No microphone was found on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return uiLanguage === 'mn'
      ? 'Микрофоныг өөр апп ашиглаж байна. Түүнийг хаагаад дахин оролдоно уу.'
      : 'Your microphone is currently in use by another application. Please close it and retry.';
  }
  const raw = err instanceof Error ? err.message : String(err);
  return uiLanguage === 'mn'
    ? `Микрофон эхлүүлэхэд алдаа гарлаа: ${raw}`
    : `Unable to start microphone: ${raw}`;
}

export function useGeminiLive(callbacks: UseGeminiLiveCallbacks = {}) {
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  const [state, setState] = useState<LiveSessionState>('ended');
  const [pauseReason, setPauseReason] = useState<LivePauseReason>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<LiveTurn[]>([]);
  const [liveInputDraft, setLiveInputDraft] = useState('');
  const [liveOutputDraft, setLiveOutputDraft] = useState('');
  const [activeTools, setActiveTools] = useState<LiveToolActivity[]>([]);
  const [latestSources, setLatestSources] = useState<SourceCitation[]>([]);
  const [verifiedNotes, setVerifiedNotes] = useState<VerifiedNote[]>([]);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null);
  const [activeVoiceName, setActiveVoiceName] = useState<string>('Charon');

  // Refs accessed inside real-time audio/WS callbacks (never stale closures)
  const wsRef = useRef<WebSocket | null>(null);
  const sessionActiveRef = useRef(false);
  const isPausedRef = useRef(false);
  const pauseReasonRef = useRef<LivePauseReason>(null);
  const isMutedRef = useRef(false);
  const uiLangRef = useRef<UiLanguage>('mn');
  const lastOptionsRef = useRef<StartLiveOptions | null>(null);
  const wakeLockRef = useRef<any>(null);
  const pendingSessionControlRef = useRef<'pause' | 'end' | null>(null);
  const controlFallbackTimerRef = useRef<number | null>(null);

  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorNodeRef = useRef<ScriptProcessorNode | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const speakerAnalyserRef = useRef<AnalyserNode | null>(null);
  const muteGainRef = useRef<GainNode | null>(null);

  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef<number>(0);

  // Live transcript accumulation buffers
  const inputBufferRef = useRef('');
  const outputBufferRef = useRef('');
  const turnSourcesRef = useRef<SourceCitation[]>([]);

  // Local VAD tracking (stop-speaking detection)
  const lastVoiceTimeRef = useRef<number>(0);
  const wasSpeakingRef = useRef<boolean>(false);

  // Smooth amplitude ref exposed for 60fps canvas waveform/reactor animations
  const audioLevelRef = useRef<number>(0);

  const releaseWakeLock = useCallback(() => {
    const lock = wakeLockRef.current;
    wakeLockRef.current = null;
    if (lock) {
      try {
        void lock.release();
      } catch {
        // ignore
      }
    }
    setWakeLockActive(false);
  }, []);

  const requestWakeLock = useCallback(async () => {
    try {
      const nav = navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<any> } };
      if (!nav.wakeLock || document.hidden) return;
      if (wakeLockRef.current && !wakeLockRef.current.released) return;
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener?.('release', () => {
        if (wakeLockRef.current === sentinel) {
          wakeLockRef.current = null;
          setWakeLockActive(false);
        }
      });
    } catch {
      // Wake Lock unsupported or denied (e.g., Low Power Mode on iOS)
      setWakeLockActive(false);
    }
  }, []);

  const clearControlFallback = useCallback(() => {
    if (controlFallbackTimerRef.current !== null) {
      window.clearTimeout(controlFallbackTimerRef.current);
      controlFallbackTimerRef.current = null;
    }
  }, []);

  const stopAllPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current.clear();
    if (outputAudioCtxRef.current) {
      nextStartTimeRef.current = outputAudioCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const commitInputBuffer = useCallback(() => {
    const text = inputBufferRef.current.trim();
    if (!text) return;
    inputBufferRef.current = '';
    setLiveInputDraft('');
    setTurns((prev) => [
      ...prev.slice(-49),
      {
        id: makeTurnId('lu'),
        role: 'user',
        text,
        timestamp: Date.now(),
      },
    ]);
  }, []);

  const commitOutputBuffer = useCallback(() => {
    const text = outputBufferRef.current.trim();
    const sources = turnSourcesRef.current;
    if (!text && sources.length === 0) return;
    outputBufferRef.current = '';
    turnSourcesRef.current = [];
    setLiveOutputDraft('');
    setTurns((prev) => [
      ...prev.slice(-49),
      {
        id: makeTurnId('la'),
        role: 'assistant',
        text: text || (sources.length > 0 ? 'Search results displayed.' : ''),
        timestamp: Date.now(),
        sources: sources.length > 0 ? sources : undefined,
      },
    ]);
  }, []);

  const teardownMediaAndSocket = useCallback(
    (sendEndMessage: boolean) => {
      sessionActiveRef.current = false;
      wasSpeakingRef.current = false;
      setIsUserSpeaking(false);
      audioLevelRef.current = 0;

      // Flush any partial captions cleanly
      commitInputBuffer();
      commitOutputBuffer();

      // Stop all scheduled speaker audio nodes
      stopAllPlayback();

      // Stop microphone hardware tracks immediately so the mic indicator turns OFF
      if (processorNodeRef.current) {
        try {
          processorNodeRef.current.onaudioprocess = null;
          processorNodeRef.current.disconnect();
        } catch {
          // ignore
        }
        processorNodeRef.current = null;
      }
      if (sourceNodeRef.current) {
        try {
          sourceNodeRef.current.disconnect();
        } catch {
          // ignore
        }
        sourceNodeRef.current = null;
      }
      if (muteGainRef.current) {
        try {
          muteGainRef.current.disconnect();
        } catch {
          // ignore
        }
        muteGainRef.current = null;
      }
      if (mediaStreamRef.current) {
        for (const track of mediaStreamRef.current.getTracks()) {
          try {
            track.stop();
          } catch {
            // ignore
          }
        }
        mediaStreamRef.current = null;
      }
      if (inputAudioCtxRef.current) {
        try {
          void inputAudioCtxRef.current.close();
        } catch {
          // ignore
        }
        inputAudioCtxRef.current = null;
      }
      if (outputAudioCtxRef.current) {
        try {
          void outputAudioCtxRef.current.close();
        } catch {
          // ignore
        }
        outputAudioCtxRef.current = null;
      }
      micAnalyserRef.current = null;
      speakerAnalyserRef.current = null;

      // Close WebSocket cleanly
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        try {
          if (sendEndMessage && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'end' }));
          }
          if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
            ws.close();
          }
        } catch {
          // ignore
        }
      }
    },
    [commitInputBuffer, commitOutputBuffer, stopAllPlayback]
  );

  const endConversation = useCallback(() => {
    clearControlFallback();
    pendingSessionControlRef.current = null;
    isPausedRef.current = false;
    pauseReasonRef.current = null;
    setPauseReason(null);
    releaseWakeLock();
    teardownMediaAndSocket(true);
    setActiveTools([]);
    setPendingConfirmation(null);
    setIsMuted(false);
    isMutedRef.current = false;
    setState('ended');
  }, [clearControlFallback, releaseWakeLock, teardownMediaAndSocket]);

  const pauseListening = useCallback(
    (reason: Exclude<LivePauseReason, null> = 'user') => {
      if (!sessionActiveRef.current) return;
      clearControlFallback();
      pendingSessionControlRef.current = null;
      isPausedRef.current = true;
      pauseReasonRef.current = reason;
      setPauseReason(reason);
      wasSpeakingRef.current = false;
      setIsUserSpeaking(false);
      audioLevelRef.current = 0;

      // Stop speaker playback immediately and flush any partial captions
      stopAllPlayback();
      commitInputBuffer();
      commitOutputBuffer();

      // Disable hardware microphone stream tracks so listening genuinely pauses
      if (mediaStreamRef.current) {
        for (const track of mediaStreamRef.current.getAudioTracks()) {
          try {
            track.enabled = false;
          } catch {
            // ignore
          }
        }
      }

      // Notify Gemini Live server to end the active audio turn cleanly
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.send(JSON.stringify({ type: 'audio_stream_end' }));
        } catch {
          // ignore
        }
      }

      releaseWakeLock();
      setState('paused');
    },
    [clearControlFallback, commitInputBuffer, commitOutputBuffer, releaseWakeLock, stopAllPlayback]
  );

  const flushPendingSessionControl = useCallback(() => {
    const pending = pendingSessionControlRef.current;
    if (!pending) return;
    clearControlFallback();
    pendingSessionControlRef.current = null;
    if (pending === 'pause') {
      pauseListening('user');
    } else if (pending === 'end') {
      endConversation();
    }
  }, [clearControlFallback, endConversation, pauseListening]);

  const playAudioChunk = useCallback((base64Data: string) => {
    if (!sessionActiveRef.current || isPausedRef.current) return;
    const ctx = outputAudioCtxRef.current;
    const analyser = speakerAnalyserRef.current;
    if (!ctx || !analyser) return;

    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const float32 = decodeBase64Pcm16ToFloat32(base64Data);
    if (float32.length === 0) return;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.copyToChannel(float32 as Float32Array<ArrayBuffer>, 0);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(analyser);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.015, nextStartTimeRef.current);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(src);
    setState('speaking');

    src.onended = () => {
      activeSourcesRef.current.delete(src);
      if (!sessionActiveRef.current) return;
      if (activeSourcesRef.current.size === 0) {
        if (pendingSessionControlRef.current) {
          flushPendingSessionControl();
        } else if (!isPausedRef.current) {
          setState('listening');
        }
      }
    };

    try {
      src.start(startAt);
    } catch {
      activeSourcesRef.current.delete(src);
    }
  }, [flushPendingSessionControl]);

  const interruptSpeaking = useCallback(() => {
    stopAllPlayback();
    if (sessionActiveRef.current && !isPausedRef.current) {
      setState('listening');
    }
  }, [stopAllPlayback]);

  const toggleMute = useCallback(() => {
    const next = !isMutedRef.current;
    isMutedRef.current = next;
    setIsMuted(next);
    if (next) {
      wasSpeakingRef.current = false;
      setIsUserSpeaking(false);
      // Let server know mic stream paused cleanly
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'audio_stream_end' }));
      }
    }
  }, []);

  const startConversation = useCallback(
    async (options: StartLiveOptions) => {
      if (sessionActiveRef.current) return;
      lastOptionsRef.current = options;
      setError(null);
      clearControlFallback();
      pendingSessionControlRef.current = null;
      isPausedRef.current = false;
      pauseReasonRef.current = null;
      setPauseReason(null);
      uiLangRef.current = options.uiLanguage;
      setActiveVoiceName(options.voiceName);
      setIsMuted(false);
      isMutedRef.current = false;
      setPendingConfirmation(null);
      setActiveTools([]);
      setLatestSources([]);
      setState('connecting');

      if (!navigator.onLine) {
        setError(
          options.uiLanguage === 'mn'
            ? 'Интернет холболтгүй байна. Gemini Live дуу хоолойн яриа интернет шаардана.'
            : 'You are offline. Gemini Live real-time voice requires an internet connection.'
        );
        setState('error');
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError(
          options.uiLanguage === 'mn'
            ? 'Энэ хөтөч микрофоны шууд дамжуулалт (HTTPS шаардлагатай) дэмжихгүй байна.'
            : 'Your browser does not support live microphone access (requires HTTPS and Safari/Chrome).'
        );
        setState('error');
        return;
      }

      // 1. Unlock AudioContexts synchronously within user click gesture (critical for iPhone Safari)
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      if (!AudioCtxCtor) {
        setError('Web Audio API is not supported on this browser.');
        setState('error');
        return;
      }

      let inputCtx: AudioContext | null = null;
      let outputCtx: AudioContext | null = null;
      let stream: MediaStream | null = null;

      try {
        try {
          inputCtx = new AudioCtxCtor({ sampleRate: 16000 });
        } catch {
          inputCtx = new AudioCtxCtor();
        }
        try {
          outputCtx = new AudioCtxCtor({ sampleRate: 24000 });
        } catch {
          outputCtx = new AudioCtxCtor();
        }
        await Promise.all([inputCtx.resume(), outputCtx.resume()]);

        // Setup output analyser -> speakers
        const spkAnalyser = outputCtx.createAnalyser();
        spkAnalyser.fftSize = 256;
        spkAnalyser.smoothingTimeConstant = 0.72;
        spkAnalyser.connect(outputCtx.destination);
        outputAudioCtxRef.current = outputCtx;
        speakerAnalyserRef.current = spkAnalyser;
        nextStartTimeRef.current = outputCtx.currentTime;

        // 2. Request microphone permission
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
        mediaStreamRef.current = stream;

        // Detect when iOS or another app interrupts/ends the mic track (call, Siri, lock)
        for (const track of stream.getAudioTracks()) {
          track.addEventListener('ended', () => {
            if (sessionActiveRef.current && !isPausedRef.current) {
              pauseListening('mic_ended');
            }
          });
        }

        // 3. Setup mic analyser + PCM encoder
        const micSource = inputCtx.createMediaStreamSource(stream);
        const micAnalyser = inputCtx.createAnalyser();
        micAnalyser.fftSize = 256;
        micAnalyser.smoothingTimeConstant = 0.68;

        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        const zeroGain = inputCtx.createGain();
        zeroGain.gain.value = 0;

        micSource.connect(micAnalyser);
        micAnalyser.connect(processor);
        processor.connect(zeroGain);
        zeroGain.connect(inputCtx.destination);

        inputAudioCtxRef.current = inputCtx;
        sourceNodeRef.current = micSource;
        micAnalyserRef.current = micAnalyser;
        processorNodeRef.current = processor;
        muteGainRef.current = zeroGain;

        // 4. Open secure WebSocket bridge to server
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/api/live`;
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;
        sessionActiveRef.current = true;

        ws.onopen = () => {
          if (!sessionActiveRef.current) {
            ws.close();
            return;
          }
          const clientTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
          ws.send(
            JSON.stringify({
              type: 'start',
              language: options.language,
              explanationLevel: options.explanationLevel,
              voiceName: options.voiceName,
              timeZone: clientTz,
              cityName: options.cityName,
              latitude: options.latitude,
              longitude: options.longitude,
              tempUnit: options.tempUnit,
            })
          );
        };

        ws.onmessage = (event) => {
          if (!sessionActiveRef.current) return;
          let msg: any;
          try {
            msg = JSON.parse(event.data);
          } catch {
            return;
          }

          if (msg.type === 'ready') {
            setState('listening');
            if (msg.voiceName) setActiveVoiceName(String(msg.voiceName));
            void requestWakeLock();
            return;
          }

          if (msg.type === 'status' && msg.status === 'connecting') {
            setState('connecting');
            return;
          }

          if (msg.type === 'audio' && typeof msg.data === 'string') {
            // Once JARVIS speaks, commit any finished user transcript chunk
            if (inputBufferRef.current.trim()) {
              commitInputBuffer();
            }
            playAudioChunk(msg.data);
            return;
          }

          if (msg.type === 'input_transcript' && typeof msg.text === 'string') {
            inputBufferRef.current += msg.text;
            setLiveInputDraft(inputBufferRef.current);
            return;
          }

          if (msg.type === 'output_transcript' && typeof msg.text === 'string') {
            outputBufferRef.current += msg.text;
            setLiveOutputDraft(outputBufferRef.current);
            return;
          }

          if (msg.type === 'interrupted') {
            // User interrupted JARVIS mid-sentence — stop playback immediately!
            stopAllPlayback();
            commitOutputBuffer();
            if (!isPausedRef.current) {
              setState('listening');
            }
            return;
          }

          if (msg.type === 'turn_complete') {
            commitInputBuffer();
            commitOutputBuffer();
            if (activeSourcesRef.current.size === 0) {
              if (pendingSessionControlRef.current) {
                flushPendingSessionControl();
              } else if (!isPausedRef.current) {
                setState('listening');
              }
            }
            return;
          }

          if (msg.type === 'tool_start') {
            const act: LiveToolActivity = {
              id: String(msg.id || makeTurnId('tool')),
              name: String(msg.name || 'tool'),
              args: msg.args && typeof msg.args === 'object' ? msg.args : undefined,
              status: 'running',
              timestamp: Date.now(),
            };
            setActiveTools((prev) => [act, ...prev].slice(0, 4));
            if (activeSourcesRef.current.size === 0) {
              setState('thinking');
            }
            return;
          }

          if (msg.type === 'tool_end') {
            setActiveTools((prev) =>
              prev.map((t) =>
                t.id === msg.id ? { ...t, status: msg.ok ? 'done' : 'error' } : t
              )
            );
            return;
          }

          if (msg.type === 'search_sources' && Array.isArray(msg.sources)) {
            const cleanSources = msg.sources.filter(
              (s: any) => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url)
            ) as SourceCitation[];
            if (cleanSources.length > 0) {
              turnSourcesRef.current = cleanSources;
              setLatestSources(cleanSources);
              callbacksRef.current.onSourcesReceived?.(String(msg.query || ''), cleanSources);
            }
            return;
          }

          if (msg.type === 'weather_update' && msg.weather) {
            callbacksRef.current.onWeatherUpdate?.(msg.weather as WeatherData);
            return;
          }

          if (msg.type === 'start_timer' && Number.isFinite(Number(msg.seconds))) {
            callbacksRef.current.onStartTimer?.(
              Number(msg.seconds),
              String(msg.label || `${msg.seconds}s timer`)
            );
            return;
          }

          if (msg.type === 'switch_language' && (msg.language === 'mn' || msg.language === 'en')) {
            uiLangRef.current = msg.language;
            callbacksRef.current.onSwitchLanguage?.(msg.language);
            return;
          }

          if (msg.type === 'confirmation_required' && msg.action) {
            setPendingConfirmation(msg.action as PendingConfirmation);
            return;
          }

          if (msg.type === 'confirmation_resolved' && msg.action) {
            const action = msg.action as PendingConfirmation;
            const approved = Boolean(msg.approved);
            if (approved && action.kind === 'open_website') {
              // Keep banner visible with highlighted launch button (safe single-tap for iOS/browser popup rules)
              setPendingConfirmation({ ...action, verballyApproved: true });
            } else if (approved && action.kind === 'clear_conversation') {
              setPendingConfirmation(null);
              callbacksRef.current.onConfirmedClearChat?.();
            } else {
              setPendingConfirmation(null);
            }
            return;
          }

          if (msg.type === 'verified_note' && typeof msg.content === 'string') {
            const kind: VerifiedNote['kind'] =
              msg.kind === 'history' || msg.kind === 'language' ? msg.kind : 'math';
            const cleanSources = Array.isArray(msg.sources)
              ? (msg.sources.filter(
                  (s: any) => s && typeof s.url === 'string' && /^https?:\/\//i.test(s.url)
                ) as SourceCitation[])
              : undefined;
            const note: VerifiedNote = {
              id: makeTurnId('note'),
              kind,
              title: typeof msg.title === 'string' ? msg.title : kind,
              content: msg.content,
              sources: cleanSources && cleanSources.length > 0 ? cleanSources : undefined,
              timestamp: Date.now(),
            };
            setVerifiedNotes((prev) => [note, ...prev].slice(0, 6));
            return;
          }

          if (
            msg.type === 'navigate' &&
            (msg.tab === 'core' ||
              msg.tab === 'chat' ||
              msg.tab === 'explore' ||
              msg.tab === 'history' ||
              msg.tab === 'settings')
          ) {
            callbacksRef.current.onNavigate?.(msg.tab as AppTab);
            return;
          }

          if (msg.type === 'update_setting' && msg.patch && typeof msg.patch === 'object') {
            if (msg.patch.uiLanguage === 'mn' || msg.patch.uiLanguage === 'en') {
              uiLangRef.current = msg.patch.uiLanguage;
            }
            callbacksRef.current.onUpdateSetting?.(msg.patch as Partial<JarvisSettings>);
            return;
          }

          if (msg.type === 'session_control' && typeof msg.action === 'string') {
            if (msg.action === 'pause') {
              // Let JARVIS finish speaking its brief acknowledgment before pausing mic
              pendingSessionControlRef.current = 'pause';
              clearControlFallback();
              controlFallbackTimerRef.current = window.setTimeout(() => {
                flushPendingSessionControl();
              }, 3500);
            } else if (msg.action === 'end') {
              pendingSessionControlRef.current = 'end';
              clearControlFallback();
              controlFallbackTimerRef.current = window.setTimeout(() => {
                flushPendingSessionControl();
              }, 3500);
            } else if (msg.action === 'resume' && isPausedRef.current) {
              isPausedRef.current = false;
              pauseReasonRef.current = null;
              setPauseReason(null);
              setState('listening');
            }
            return;
          }

          if (msg.type === 'error') {
            releaseWakeLock();
            setError(String(msg.message || 'Gemini Live connection error.'));
            teardownMediaAndSocket(false);
            setState('error');
            return;
          }

          if (msg.type === 'ended') {
            releaseWakeLock();
            isPausedRef.current = false;
            pauseReasonRef.current = null;
            setPauseReason(null);
            teardownMediaAndSocket(false);
            setState('ended');
          }
        };

        ws.onerror = () => {
          if (!sessionActiveRef.current) return;
          releaseWakeLock();
          setError(
            uiLangRef.current === 'mn'
              ? 'Шууд холболт тасарлаа. Дахин оролдоно уу.'
              : 'Live voice WebSocket connection failed. Please check your connection and retry.'
          );
          teardownMediaAndSocket(false);
          setState('error');
        };

        ws.onclose = () => {
          if (sessionActiveRef.current) {
            releaseWakeLock();
            // If iOS closed the socket while paused in background, preserve honest paused state
            // so the user sees why it paused and can tap Resume to reconnect seamlessly.
            if (
              isPausedRef.current &&
              (pauseReasonRef.current === 'background' || pauseReasonRef.current === 'locked')
            ) {
              return;
            }
            teardownMediaAndSocket(false);
            setState((prev) => (prev === 'error' ? 'error' : 'ended'));
          }
        };

        // 5. Stream microphone audio frames + local stop-speaking detection (VAD)
        processor.onaudioprocess = (event) => {
          if (!sessionActiveRef.current || isPausedRef.current) return;
          if (isMutedRef.current) {
            audioLevelRef.current = 0;
            return;
          }
          const currentWs = wsRef.current;
          if (!currentWs || currentWs.readyState !== WebSocket.OPEN) return;

          const samples = event.inputBuffer.getChannelData(0);

          // Compute RMS energy for responsive waveform & stop-speaking indicator
          let sumSq = 0;
          for (let i = 0; i < samples.length; i++) {
            sumSq += samples[i] * samples[i];
          }
          const rms = Math.sqrt(sumSq / samples.length);
          const now = Date.now();

          if (activeSourcesRef.current.size === 0) {
            audioLevelRef.current = Math.min(1, rms * 8);
          }

          const SPEECH_THRESHOLD = 0.018;
          if (rms > SPEECH_THRESHOLD) {
            lastVoiceTimeRef.current = now;
            if (!wasSpeakingRef.current) {
              wasSpeakingRef.current = true;
              setIsUserSpeaking(true);
            }
          } else if (wasSpeakingRef.current && now - lastVoiceTimeRef.current > 900) {
            // User paused speaking — signal instant UI feedback
            wasSpeakingRef.current = false;
            setIsUserSpeaking(false);
            if (activeSourcesRef.current.size === 0) {
              setState((prev) => (prev === 'listening' ? 'thinking' : prev));
            }
          }

          const base64 = downsampleAndEncodePcm16(samples, inputCtx!.sampleRate, 16000);
          try {
            currentWs.send(JSON.stringify({ type: 'audio', data: base64 }));
          } catch {
            // socket closing
          }
        };
      } catch (err) {
        // Ensure zero lingering mic tracks or audio contexts if permission fails
        if (stream) {
          stream.getTracks().forEach((t) => {
            try {
              t.stop();
            } catch {
              // ignore
            }
          });
        }
        if (inputCtx) {
          try {
            void inputCtx.close();
          } catch {
            // ignore
          }
        }
        if (outputCtx) {
          try {
            void outputCtx.close();
          } catch {
            // ignore
          }
        }
        releaseWakeLock();
        teardownMediaAndSocket(false);
        setError(getMicErrorMessage(err, options.uiLanguage));
        setState('error');
      }
    },
    [
      clearControlFallback,
      commitInputBuffer,
      commitOutputBuffer,
      flushPendingSessionControl,
      pauseListening,
      playAudioChunk,
      releaseWakeLock,
      requestWakeLock,
      stopAllPlayback,
      teardownMediaAndSocket,
    ]
  );

  const resumeConversation = useCallback(async () => {
    const ws = wsRef.current;
    const stream = mediaStreamRef.current;
    const tracks = stream?.getAudioTracks() ?? [];
    const hasLiveTrack = tracks.some((t) => t.readyState === 'live');
    const wsOpen = ws && ws.readyState === WebSocket.OPEN;

    if (sessionActiveRef.current && wsOpen && hasLiveTrack) {
      // Seamless resume without losing conversation context!
      try {
        await Promise.all([
          inputAudioCtxRef.current?.state === 'suspended'
            ? inputAudioCtxRef.current.resume()
            : Promise.resolve(),
          outputAudioCtxRef.current?.state === 'suspended'
            ? outputAudioCtxRef.current.resume()
            : Promise.resolve(),
        ]);
      } catch {
        // ignore audio resume errors
      }
      for (const track of tracks) {
        try {
          track.enabled = true;
        } catch {
          // ignore
        }
      }
      isPausedRef.current = false;
      pauseReasonRef.current = null;
      isMutedRef.current = false;
      setIsMuted(false);
      setPauseReason(null);
      setState('listening');
      void requestWakeLock();
      return;
    }

    // If iOS killed the WebSocket or mic track during background/lock, reconnect cleanly
    if (lastOptionsRef.current) {
      teardownMediaAndSocket(false);
      await startConversation(lastOptionsRef.current);
    }
  }, [requestWakeLock, startConversation, teardownMediaAndSocket]);

  const resolveConfirmation = useCallback((confirmed: boolean) => {
    const action = pendingConfirmation;
    if (!action) return;
    setPendingConfirmation(null);

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'confirm_response',
          actionId: action.id,
          label: action.label,
          confirmed,
        })
      );
    }

    if (confirmed) {
      if (action.kind === 'clear_conversation') {
        callbacksRef.current.onConfirmedClearChat?.();
      }
      // Note: for `open_website`, navigation happens via an explicit user-clicked <a> link
      // inside ConfirmationBanner (safe inside iFrame & never triggers popup blockers!).
    }
  }, [pendingConfirmation]);

  const sendLiveText = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    setTurns((prev) => [
      ...prev.slice(-49),
      {
        id: makeTurnId('lu'),
        role: 'user',
        text: clean,
        timestamp: Date.now(),
      },
    ]);
    wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
    if (activeSourcesRef.current.size === 0) {
      setState('thinking');
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
    setState((prev) => (prev === 'error' ? 'ended' : prev));
  }, []);

  const clearTurns = useCallback(() => {
    setTurns([]);
    setLatestSources([]);
    setActiveTools([]);
  }, []);

  const clearVerifiedNotes = useCallback(() => {
    setVerifiedNotes([]);
  }, []);

  // iOS Safari & PWA foreground / background / screen-lock / app-switch lifecycle
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        releaseWakeLock();
        if (sessionActiveRef.current && !isPausedRef.current) {
          pauseListening('background');
        }
      } else {
        // Returning to foreground: never silently re-open the mic without consent on iOS;
        // if actively listening (not paused), refresh Wake Lock.
        if (sessionActiveRef.current && !isPausedRef.current) {
          void requestWakeLock();
        }
      }
    };

    const handlePageHide = () => {
      releaseWakeLock();
      if (sessionActiveRef.current && !isPausedRef.current) {
        pauseListening('background');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [pauseListening, releaseWakeLock, requestWakeLock]);

  // Strict unmount cleanup: NEVER leave mic open after leaving component
  useEffect(() => {
    return () => {
      clearControlFallback();
      releaseWakeLock();
      teardownMediaAndSocket(true);
    };
  }, [clearControlFallback, releaseWakeLock, teardownMediaAndSocket]);

  return {
    state,
    isActive:
      state === 'connecting' ||
      state === 'listening' ||
      state === 'paused' ||
      state === 'thinking' ||
      state === 'speaking',
    isPaused: state === 'paused',
    pauseReason,
    wakeLockActive,
    isMuted,
    isUserSpeaking,
    error,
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
    audioLevelRef,
    startConversation,
    pauseListening,
    resumeConversation,
    endConversation,
    toggleMute,
    interruptSpeaking,
    resolveConfirmation,
    sendLiveText,
    clearError,
    clearTurns,
    clearVerifiedNotes,
  };
}
