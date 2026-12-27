import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Clock,
  Compass,
  Cpu,
  History,
  MessageSquare,
  Plus,
  Settings as SettingsIcon,
  X,
} from 'lucide-react';
import { ArcReactor } from './components/ArcReactor';
import { ChatPanel } from './components/ChatPanel';
import { ClockWeatherCard } from './components/ClockWeatherCard';
import { GlobalVoiceBar } from './components/GlobalVoiceBar';
import { KnowledgeHub } from './components/KnowledgeHub';
import { LiveVoiceConsole } from './components/LiveVoiceConsole';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsModal } from './components/SettingsModal';
import { ShortcutsDock } from './components/ShortcutsDock';
import { SidebarHistory } from './components/SidebarHistory';
import { DEFAULT_SETTINGS, OWNER_NAME, getCopy, getGreeting, getWmoLabel } from './data/i18n';
import { useGeminiLive } from './hooks/useGeminiLive';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useVoice } from './hooks/useVoice';
import type {
  ActiveTimer,
  AppTab,
  ChatMessage,
  Conversation,
  HealthInfo,
  ImageAttachment,
  JarvisSettings,
  ReactorState,
  WeatherData,
} from './types/jarvis';
import { processOfflineCommand, shouldAutoUseSearch } from './utils/offlineCommands';

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

const STORAGE_KEYS = {
  conversations: 'jarvis_conversations_v1',
  activeId: 'jarvis_active_conv_v1',
  settings: 'jarvis_settings_v1',
  weather: 'jarvis_weather_cache_v1',
};

function makeId(prefix = 'id'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createEmptyConversation(): Conversation {
  const now = Date.now();
  return {
    id: makeId('conv'),
    title: 'New Conversation',
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function playTimerChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const tones = [523.25, 659.25, 783.99];
    tones.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + i * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.16 + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.16);
      osc.stop(ctx.currentTime + i * 0.16 + 0.4);
    });
  } catch {
    // audio context blocked or unavailable
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const voice = useVoice();

  const [settings, setSettings] = useState<JarvisSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadJson<Partial<JarvisSettings>>(STORAGE_KEYS.settings, {}),
  }));

  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const saved = loadJson<Conversation[]>(STORAGE_KEYS.conversations, []);
    return saved.length > 0 ? saved : [createEmptyConversation()];
  });

  const [activeConvId, setActiveConvId] = useState<string>(() => {
    const savedId = loadJson<string>(STORAGE_KEYS.activeId, '');
    return savedId;
  });

  // Ensure activeConvId points to an existing conversation
  const activeConversation = useMemo(() => {
    return conversations.find((c) => c.id === activeConvId) ?? conversations[0];
  }, [conversations, activeConvId]);

  useEffect(() => {
    if (activeConversation && activeConversation.id !== activeConvId) {
      setActiveConvId(activeConversation.id);
    }
  }, [activeConversation, activeConvId]);

  const [activeTab, setActiveTab] = useState<AppTab>('core');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [pendingImage, setPendingImage] = useState<ImageAttachment | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  // Offline-capable ticking clock
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Weather state (cached locally for offline readout)
  const [weather, setWeather] = useState<WeatherData | null>(() =>
    loadJson<WeatherData | null>(STORAGE_KEYS.weather, null)
  );
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  // Server health (checks whether GEMINI_API_KEY is configured, never exposes key)
  const [health, setHealth] = useState<HealthInfo | null>(null);

  // Local offline countdown timers
  const [timers, setTimers] = useState<ActiveTimer[]>([]);
  const [timerAlert, setTimerAlert] = useState<string | null>(null);
  const notifiedTimersRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const nowMs = now.getTime();
    const expired = timers.filter((t) => t.endAt <= nowMs && !notifiedTimersRef.current.has(t.id));
    if (expired.length > 0) {
      expired.forEach((t) => notifiedTimersRef.current.add(t.id));
      playTimerChime();
      const first = expired[0];
      const msg =
        settings.uiLanguage === 'mn'
          ? `${OWNER_NAME}, "${first.label}" хугацаа дууслаа.`
          : `${OWNER_NAME}, your "${first.label}" is complete.`;
      setTimerAlert(msg);
      if (settings.autoSpeak) {
        voice.speak(msg, {
          voiceName: settings.voiceName,
          rate: settings.speechRate,
          pitch: settings.speechPitch,
        });
      }
      setTimers((prev) => prev.filter((t) => t.endAt > nowMs));
    }
  }, [now, timers, settings.uiLanguage, settings.autoSpeak, settings.voiceName, settings.speechRate, settings.speechPitch, voice]);

  // Persist settings, conversations, active id, and weather cache
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // storage quota
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.conversations, JSON.stringify(conversations.slice(0, 40)));
    } catch {
      // storage quota
    }
  }, [conversations]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.activeId, JSON.stringify(activeConvId));
    } catch {
      // storage quota
    }
  }, [activeConvId]);

  useEffect(() => {
    if (!weather) return;
    try {
      localStorage.setItem(STORAGE_KEYS.weather, JSON.stringify(weather));
    } catch {
      // storage quota
    }
  }, [weather]);

  // Fetch server health when online
  const fetchHealth = useCallback(async () => {
    if (!navigator.onLine) return;
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const data = (await res.json()) as HealthInfo;
        setHealth(data);
      }
    } catch {
      // ignore transiently
    }
  }, []);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth, isOnline]);

  // Fetch live weather from server proxy -> Open-Meteo (free, no key needed)
  const fetchWeather = useCallback(async () => {
    if (!navigator.onLine) {
      setWeatherError(null);
      return;
    }
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const params = new URLSearchParams({
        lat: String(settings.latitude),
        lon: String(settings.longitude),
        unit: settings.tempUnit,
        city: settings.cityName,
      });
      const res = await fetch(`/api/weather?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Weather fetch failed');
      setWeather(data as WeatherData);
    } catch (err) {
      setWeatherError(err instanceof Error ? err.message : 'Unable to refresh weather.');
    } finally {
      setWeatherLoading(false);
    }
  }, [settings.latitude, settings.longitude, settings.tempUnit, settings.cityName]);

  useEffect(() => {
    fetchWeather();
    const interval = window.setInterval(fetchWeather, 15 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [fetchWeather]);

  const handleUpdateSettings = useCallback((patch: Partial<JarvisSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUseMyLocation = useCallback(() => {
    setLocationError(null);
    if (!('geolocation' in navigator)) {
      setLocationError('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setSettings((prev) => ({
          ...prev,
          cityName:
            prev.uiLanguage === 'mn' ? 'Миний байршил (GPS)' : 'Current Location (GPS)',
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
        }));
      },
      (err) => {
        setLocating(false);
        setLocationError(err.message || 'Location permission denied.');
      },
      { timeout: 10000 }
    );
  }, []);

  const appendMessages = useCallback(
    (convId: string, newMsgs: ChatMessage[], maybeTitle?: string) => {
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const nextMessages = [...c.messages, ...newMsgs];
          const nextTitle =
            c.messages.length === 0 && maybeTitle
              ? maybeTitle.slice(0, 48)
              : c.title;
          return {
            ...c,
            title: nextTitle,
            updatedAt: Date.now(),
            messages: nextMessages,
          };
        })
      );
    },
    []
  );

  const handleNewChat = useCallback(() => {
    const fresh = createEmptyConversation();
    setConversations((prev) => [fresh, ...prev]);
    setActiveConvId(fresh.id);
    setActiveTab('chat');
  }, []);

  const handleDeleteConversation = useCallback((id: string) => {
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (next.length === 0) {
        const fresh = createEmptyConversation();
        setActiveConvId(fresh.id);
        return [fresh];
      }
      if (id === activeConvId) {
        setActiveConvId(next[0].id);
      }
      return next;
    });
  }, [activeConvId]);

  const handleClearAllHistory = useCallback(() => {
    const fresh = createEmptyConversation();
    setConversations([fresh]);
    setActiveConvId(fresh.id);
  }, []);

  const handleExportHistory = useCallback(() => {
    const blob = new Blob([JSON.stringify(conversations, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jarvis-history-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [conversations]);

  const live = useGeminiLive({
    onWeatherUpdate: (nextWeather) => {
      setWeather(nextWeather);
    },
    onStartTimer: (seconds, label) => {
      setTimers((prev) => [
        ...prev,
        {
          id: makeId('tmr'),
          label,
          totalSeconds: seconds,
          endAt: Date.now() + seconds * 1000,
        },
      ]);
    },
    onSwitchLanguage: (lang) => {
      handleUpdateSettings({ uiLanguage: lang, replyLanguage: lang });
    },
    onConfirmedClearChat: () => {
      handleClearAllHistory();
    },
    onNavigate: (tab) => {
      setActiveTab(tab);
    },
    onUpdateSetting: (patch) => {
      handleUpdateSettings(patch);
    },
  });

  const handleSelectImage = useCallback(
    (file: File) => {
      setImageError(null);
      if (!ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase())) {
        setImageError(
          settings.uiLanguage === 'mn'
            ? 'Зөвхөн PNG, JPEG, WebP эсвэл GIF зураг оруулна уу.'
            : 'Please select a PNG, JPEG, WebP, or GIF image.'
        );
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setImageError(
          settings.uiLanguage === 'mn'
            ? 'Зургийн хэмжээ 4 MB-аас бага байх ёстой.'
            : 'Image must be smaller than 4 MB.'
        );
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = result.indexOf(',');
        if (commaIdx === -1) {
          setImageError(
            settings.uiLanguage === 'mn'
              ? 'Зургийг уншихад алдаа гарлаа.'
              : 'Could not read image data.'
          );
          return;
        }
        const base64Data = result.slice(commaIdx + 1);
        setPendingImage({
          mimeType: file.type.toLowerCase(),
          data: base64Data,
          previewUrl: result,
          name: file.name || 'image',
        });
      };
      reader.onerror = () => {
        setImageError(
          settings.uiLanguage === 'mn'
            ? 'Зургийг уншихад алдаа гарлаа.'
            : 'Could not read image file.'
        );
      };
      reader.readAsDataURL(file);
    },
    [settings.uiLanguage]
  );

  const handleClearImage = useCallback(() => {
    setPendingImage(null);
    setImageError(null);
  }, []);

  const handleStartLiveConversation = useCallback(() => {
    // Stop legacy browser TTS/STT so there is zero audio contention
    voice.stopListening();
    voice.stopSpeaking();
    void live.startConversation({
      language: settings.replyLanguage,
      uiLanguage: settings.uiLanguage,
      explanationLevel: settings.explanationLevel,
      voiceName: settings.liveVoiceName,
      cityName: settings.cityName,
      latitude: settings.latitude,
      longitude: settings.longitude,
      tempUnit: settings.tempUnit,
    });
  }, [live, voice, settings]);

  const sendMessage = useCallback(
    async (explicitText?: string, forceSearch?: boolean) => {
      const attachedImage = explicitText ? null : pendingImage;
      const rawText = (explicitText ?? inputValue).trim();
      if ((!rawText && !attachedImage) || isLoading) return;

      const text =
        rawText ||
        (settings.uiLanguage === 'mn'
          ? 'Энэ зурган дээрх бодлого эсвэл текстийг уншиж, алхам алхмаар тайлбарлаж, хариуг шалгаж өгнө үү.'
          : 'Please read the problem or text in this image, explain step by step, and verify the answer.');

      const targetConv = activeConversation ?? createEmptyConversation();
      if (!explicitText) {
        setInputValue('');
        if (attachedImage) {
          setPendingImage(null);
          setImageError(null);
        }
      }

      const userMsg: ChatMessage = {
        id: makeId('u'),
        role: 'user',
        content: rawText,
        imagePreview: attachedImage?.previewUrl,
        timestamp: Date.now(),
      };

      // Check offline commands first when no image is attached
      if (!attachedImage) {
        const offlineResult = processOfflineCommand(text, {
          uiLanguage: settings.uiLanguage,
          clockFormat: settings.clockFormat,
          weather,
          isOnline,
        });

        if (offlineResult) {
          if (offlineResult.clearConversation) {
            handleNewChat();
            return;
          }
          if (offlineResult.switchUiLanguage) {
            handleUpdateSettings({ uiLanguage: offlineResult.switchUiLanguage });
          }
          if (offlineResult.createTimer) {
            const { label, seconds } = offlineResult.createTimer;
            setTimers((prev) => [
              ...prev,
              {
                id: makeId('tmr'),
                label,
                totalSeconds: seconds,
                endAt: Date.now() + seconds * 1000,
              },
            ]);
          }

          const assistantMsg: ChatMessage = {
            id: makeId('a'),
            role: 'assistant',
            content: offlineResult.reply,
            timestamp: Date.now(),
            isOfflineCommand: true,
            shortcutAction: offlineResult.shortcutAction,
          };

          appendMessages(targetConv.id, [userMsg, assistantMsg], text);
          if (settings.autoSpeak) {
            voice.speak(offlineResult.reply, {
              voiceName: settings.voiceName,
              rate: settings.speechRate,
              pitch: settings.speechPitch,
            });
          }
          return;
        }
      }

      // Online AI Chat request via secure server route
      appendMessages(targetConv.id, [userMsg], attachedImage && !rawText ? attachedImage.name : text);
      setIsLoading(true);

      const useSearch =
        typeof forceSearch === 'boolean'
          ? forceSearch
          : settings.searchMode === 'always'
            ? true
            : settings.searchMode === 'off'
              ? false
              : shouldAutoUseSearch(text);

      const weatherSummary = weather
        ? `${weather.city}: ${Math.round(weather.current.temperature)}°${weather.unit}, ${getWmoLabel(weather.current.weatherCode, 'en')}, humidity ${weather.current.humidity}%, wind ${weather.current.windSpeed} ${weather.windUnit}`
        : undefined;

      const historyPayload = settings.rememberContext
        ? targetConv.messages
            .filter((m) => !m.isError)
            .slice(-10)
            .map((m) => ({ role: m.role, content: m.content }))
        : [];

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            language: settings.replyLanguage,
            explanationLevel: settings.explanationLevel,
            rememberContext: settings.rememberContext,
            useSearch,
            cityName: settings.cityName,
            weatherSummary,
            history: historyPayload,
            image: attachedImage
              ? { mimeType: attachedImage.mimeType, data: attachedImage.data }
              : undefined,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Unable to process AI request.');
        }

        const assistantMsg: ChatMessage = {
          id: makeId('a'),
          role: 'assistant',
          content: data.reply,
          timestamp: data.timestamp ?? Date.now(),
          sources: Array.isArray(data.sources) ? data.sources : [],
          searchUsed: Boolean(data.searchUsed),
          imageAnalyzed: Boolean(data.imageAnalyzed),
          reasoningLevel:
            data.reasoningLevel === 'low' ||
            data.reasoningLevel === 'medium' ||
            data.reasoningLevel === 'high'
              ? data.reasoningLevel
              : undefined,
          model: typeof data.model === 'string' ? data.model : undefined,
        };

        appendMessages(targetConv.id, [assistantMsg]);

        if (settings.autoSpeak) {
          voice.speak(data.reply, {
            voiceName: settings.voiceName,
            rate: settings.speechRate,
            pitch: settings.speechPitch,
          });
        }
      } catch (err) {
        const errorMsg: ChatMessage = {
          id: makeId('err'),
          role: 'assistant',
          content:
            err instanceof Error
              ? err.message
              : 'An unexpected error occurred while contacting the server.',
          timestamp: Date.now(),
          isError: true,
        };
        appendMessages(targetConv.id, [errorMsg]);
      } finally {
        setIsLoading(false);
      }
    },
    [
      inputValue,
      pendingImage,
      isLoading,
      activeConversation,
      settings,
      weather,
      isOnline,
      appendMessages,
      handleNewChat,
      handleUpdateSettings,
      voice,
    ]
  );

  const handleToggleVoice = useCallback(() => {
    if (voice.isListening) {
      voice.stopListening();
      return;
    }
    voice.startListening(settings.voiceInputLang, (finalText) => {
      setInputValue('');
      sendMessage(finalText);
    });
  }, [voice, settings.voiceInputLang, sendMessage]);

  const handleExplorePrompt = useCallback(
    (prompt: string, forceSearch?: boolean) => {
      setActiveTab('chat');
      sendMessage(prompt, forceSearch);
    },
    [sendMessage]
  );

  const copy = getCopy(settings.uiLanguage);

  const reactorState: ReactorState = !isOnline
    ? 'offline'
    : live.isActive
      ? live.state === 'ended' || live.state === 'paused'
        ? 'idle'
        : live.state
      : voice.isListening
        ? 'listening'
        : isLoading
          ? 'thinking'
          : voice.isSpeaking
            ? 'speaking'
            : live.state === 'error'
              ? 'error'
              : 'idle';

  const reactorLabel =
    live.isPaused && isOnline
      ? copy.reactorPaused
      : reactorState === 'connecting'
        ? copy.reactorConnecting
        : reactorState === 'listening'
          ? copy.reactorListening
          : reactorState === 'thinking'
            ? copy.reactorThinking
            : reactorState === 'speaking'
              ? copy.reactorSpeaking
              : reactorState === 'error'
                ? copy.reactorError
                : reactorState === 'offline'
                  ? copy.reactorOffline
                  : copy.reactorReady;

  const desktopNav: Array<{ id: AppTab; label: string }> = [
    { id: 'core', label: copy.navCore },
    { id: 'chat', label: copy.navChat },
    { id: 'explore', label: copy.navExplore },
    { id: 'history', label: copy.navHistory },
  ];

  const mobileNav: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    { id: 'core', label: copy.navCore, icon: <Cpu className="h-5 w-5" /> },
    { id: 'chat', label: copy.navChat, icon: <MessageSquare className="h-5 w-5" /> },
    { id: 'explore', label: copy.navExplore, icon: <Compass className="h-5 w-5" /> },
    { id: 'history', label: copy.navHistory, icon: <History className="h-5 w-5" /> },
    { id: 'settings', label: copy.navSettings, icon: <SettingsIcon className="h-5 w-5" /> },
  ];

  const greeting = getGreeting(settings.uiLanguage, now.getHours());

  return (
    <div className="hud-grid-bg min-h-dvh flex flex-col text-slate-100">
      {/* Top Bar (strict 3-zone desktop contract; compact 52px mobile height) */}
      <header className="sticky top-0 z-30 h-[52px] md:h-16 border-b border-cyan-500/15 bg-[#030712]/88 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 md:gap-8 px-4 sm:px-6">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('core')}
            className="font-display text-lg font-bold tracking-[0.14em] text-cyan-200 whitespace-nowrap shrink-0 hover:text-cyan-100 transition-colors cursor-pointer"
          >
            J.A.R.V.I.S. 2.0
          </button>

          {/* Zone 2: Clean single-line text nav links on desktop */}
          <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
            {desktopNav.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-cyan-200' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-cyan-400" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install & Settings primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton uiLanguage={settings.uiLanguage} compact />
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={copy.settingsTitle}
              className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 text-xs font-medium text-cyan-100 transition-colors hover:border-cyan-400/55 hover:bg-cyan-500/20 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SettingsIcon className="h-4 w-4 text-cyan-300" />
              <span className="hidden sm:inline">{copy.navSettings}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Timer complete toast alert */}
      {timerAlert && (
        <div className="fixed right-4 top-16 z-50 flex max-w-xs items-center gap-3 rounded-xl border border-cyan-400/50 bg-[#041428]/95 px-4 py-3 text-xs text-cyan-50 shadow-lg backdrop-blur-md">
          <BellRing className="h-5 w-5 text-cyan-300 shrink-0" />
          <span className="flex-1 leading-relaxed">{timerAlert}</span>
          <button
            type="button"
            onClick={() => setTimerAlert(null)}
            aria-label="Dismiss timer alert"
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Responsive Workspace */}
      <main
        className={`mx-auto flex w-full max-w-[1440px] flex-1 gap-5 px-3.5 py-4 sm:px-6 sm:py-5 ${
          live.isActive && activeTab !== 'core' ? 'pb-40 md:pb-28' : 'pb-20 md:pb-6'
        }`}
      >
        {/* Desktop Persistent Left Rail (History & compact info) */}
        {(activeTab === 'core' || activeTab === 'chat') && (
          <aside className="hidden lg:flex w-[300px] xl:w-[320px] shrink-0 flex-col gap-4 max-h-[calc(100dvh-110px)] sticky top-[84px]">
            <ClockWeatherCard
              now={now}
              clockFormat={settings.clockFormat}
              uiLanguage={settings.uiLanguage}
              weather={weather}
              weatherLoading={weatherLoading}
              weatherError={weatherError}
              isOnline={isOnline}
              onRefreshWeather={fetchWeather}
              compact
            />
            <div className="min-h-0 flex-1">
              <SidebarHistory
                uiLanguage={settings.uiLanguage}
                conversations={conversations}
                activeId={activeConversation.id}
                onSelect={(id) => {
                  setActiveConvId(id);
                  setActiveTab('chat');
                }}
                onNewChat={handleNewChat}
                onDelete={handleDeleteConversation}
                onClearAll={handleClearAllHistory}
                onExport={handleExportHistory}
              />
            </div>
          </aside>
        )}

        {/* Active Center Stage */}
        <div className="flex min-w-0 flex-1 flex-col gap-4 sm:gap-5">
          {/* CORE VIEW (Arc Reactor Centerpiece + Clock/Weather + Shortcuts + Chat Console) */}
          {activeTab === 'core' && (
            <>
              <LiveVoiceConsole
                uiLanguage={settings.uiLanguage}
                replyLanguage={settings.replyLanguage}
                onReplyLanguageChange={(lang) => handleUpdateSettings({ replyLanguage: lang })}
                greeting={greeting}
                isOnline={isOnline}
                geminiConfigured={health?.geminiConfigured ?? null}
                liveState={live.state}
                isActive={live.isActive}
                isPaused={live.isPaused}
                pauseReason={live.pauseReason}
                wakeLockActive={live.wakeLockActive}
                isMuted={live.isMuted}
                isUserSpeaking={live.isUserSpeaking}
                liveError={live.error}
                turns={live.turns}
                liveInputDraft={live.liveInputDraft}
                liveOutputDraft={live.liveOutputDraft}
                activeTools={live.activeTools}
                latestSources={live.latestSources}
                verifiedNotes={live.verifiedNotes}
                pendingConfirmation={live.pendingConfirmation}
                activeVoiceName={live.activeVoiceName}
                micAnalyserRef={live.micAnalyserRef}
                speakerAnalyserRef={live.speakerAnalyserRef}
                onStartConversation={handleStartLiveConversation}
                onPauseListening={() => live.pauseListening('user')}
                onResumeConversation={() => void live.resumeConversation()}
                onEndConversation={live.endConversation}
                onToggleMute={live.toggleMute}
                onInterrupt={live.interruptSpeaking}
                onResolveConfirmation={live.resolveConfirmation}
                onClearError={live.clearError}
                onClearTurns={live.clearTurns}
                onClearVerifiedNotes={live.clearVerifiedNotes}
              />

              {/* Full Live Clock + Open-Meteo Weather Card (always visible on mobile & tablet; also shown cleanly on desktop) */}
              <ClockWeatherCard
                now={now}
                clockFormat={settings.clockFormat}
                uiLanguage={settings.uiLanguage}
                weather={weather}
                weatherLoading={weatherLoading}
                weatherError={weatherError}
                isOnline={isOnline}
                onRefreshWeather={fetchWeather}
              />

              {/* Direct Chat Console inside Core */}
              <ChatPanel
                uiLanguage={settings.uiLanguage}
                messages={activeConversation.messages}
                inputValue={inputValue}
                onInputChange={setInputValue}
                onSend={sendMessage}
                isLoading={isLoading}
                isOnline={isOnline}
                searchMode={settings.searchMode}
                onSearchModeChange={(mode) => handleUpdateSettings({ searchMode: mode })}
                isListening={voice.isListening}
                isSpeaking={voice.isSpeaking}
                liveTranscript={voice.transcript}
                voiceError={voice.voiceError}
                onDismissVoiceError={() => voice.setVoiceError(null)}
                onToggleVoice={handleToggleVoice}
                onSpeakMessage={(text) =>
                  voice.speak(text, {
                    voiceName: settings.voiceName,
                    rate: settings.speechRate,
                    pitch: settings.speechPitch,
                  })
                }
                onStopSpeaking={voice.stopSpeaking}
                timers={timers}
                nowMs={now.getTime()}
                onCancelTimer={(id) => setTimers((prev) => prev.filter((t) => t.id !== id))}
                onQuickCommand={(cmd) => sendMessage(cmd)}
                geminiConfigured={health?.geminiConfigured ?? null}
                pendingImage={pendingImage}
                imageError={imageError}
                onSelectImage={handleSelectImage}
                onClearImage={handleClearImage}
                onDismissImageError={() => setImageError(null)}
              />

              {/* Website Shortcuts Dock */}
              <ShortcutsDock uiLanguage={settings.uiLanguage} layout="grid" />
            </>
          )}

          {/* DEDICATED CHAT VIEW */}
          {activeTab === 'chat' && (
            <div className="flex flex-1 flex-col gap-3 min-h-[calc(100dvh-150px)]">
              <div className="hud-panel flex items-center justify-between gap-3 rounded-xl px-4 py-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <ArcReactor
                    state={reactorState}
                    size="sm"
                    statusLabel={reactorLabel}
                    onClick={live.isActive ? live.endConversation : handleStartLiveConversation}
                  />
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-semibold text-cyan-100">
                      {activeConversation.title}
                    </div>
                    <div className="text-xs text-slate-400">
                      {reactorLabel} <span aria-hidden="true">·</span> {OWNER_NAME}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={live.isActive ? live.endConversation : handleStartLiveConversation}
                    className={`flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      live.isActive
                        ? 'bg-rose-500/90 text-white hover:bg-rose-400'
                        : 'bg-cyan-400/90 text-slate-950 hover:bg-cyan-300'
                    }`}
                  >
                    <span>{live.isActive ? copy.endConversation : copy.startConversation}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNewChat}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-3 text-xs font-medium text-cyan-100 hover:bg-cyan-500/25 shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{copy.newChat}</span>
                  </button>
                </div>
              </div>

              <ChatPanel
                uiLanguage={settings.uiLanguage}
                messages={activeConversation.messages}
                inputValue={inputValue}
                onInputChange={setInputValue}
                onSend={sendMessage}
                isLoading={isLoading}
                isOnline={isOnline}
                searchMode={settings.searchMode}
                onSearchModeChange={(mode) => handleUpdateSettings({ searchMode: mode })}
                isListening={voice.isListening}
                isSpeaking={voice.isSpeaking}
                liveTranscript={voice.transcript}
                voiceError={voice.voiceError}
                onDismissVoiceError={() => voice.setVoiceError(null)}
                onToggleVoice={handleToggleVoice}
                onSpeakMessage={(text) =>
                  voice.speak(text, {
                    voiceName: settings.voiceName,
                    rate: settings.speechRate,
                    pitch: settings.speechPitch,
                  })
                }
                onStopSpeaking={voice.stopSpeaking}
                timers={timers}
                nowMs={now.getTime()}
                onCancelTimer={(id) => setTimers((prev) => prev.filter((t) => t.id !== id))}
                onQuickCommand={(cmd) => sendMessage(cmd)}
                geminiConfigured={health?.geminiConfigured ?? null}
                pendingImage={pendingImage}
                imageError={imageError}
                onSelectImage={handleSelectImage}
                onClearImage={handleClearImage}
                onDismissImageError={() => setImageError(null)}
              />
            </div>
          )}

          {/* EXPLORE VIEW (Knowledge Hub + Shortcuts + Offline Commands) */}
          {activeTab === 'explore' && (
            <div className="space-y-5">
              <KnowledgeHub
                uiLanguage={settings.uiLanguage}
                onSelectPrompt={handleExplorePrompt}
              />

              <div className="grid gap-5 lg:grid-cols-2">
                <ShortcutsDock uiLanguage={settings.uiLanguage} layout="list" />

                <section className="hud-panel rounded-xl p-4 sm:p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <Clock className="h-4 w-4 text-cyan-300" />
                    <h3 className="font-display text-sm font-semibold text-cyan-100">
                      {copy.offlineCmdTitle}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-400 mb-3 leading-relaxed">
                    {settings.uiLanguage === 'mn'
                      ? 'Эдгээр командууд интернетгүй үед ч төхөөрөмж дээр шууд ажиллана:'
                      : 'These commands execute locally on your device even when offline:'}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(settings.uiLanguage === 'mn'
                      ? [
                          { cmd: 'цаг', desc: 'Одоогийн цаг' },
                          { cmd: 'огноо', desc: 'Өнөөдрийн огноо' },
                          { cmd: '125 * 48', desc: 'Тооцоолуур' },
                          { cmd: '5 минутын сэрүүлэг', desc: 'Дохиотой таймер' },
                          { cmd: '25 c to f', desc: 'Температур хөрвүүлэх' },
                          { cmd: '10 km to mi', desc: 'Зай хөрвүүлэх' },
                          { cmd: 'youtube нээ', desc: 'Хурдан холбоос' },
                          { cmd: 'цаг агаар', desc: 'Хадгалсан цаг агаар' },
                        ]
                      : [
                          { cmd: 'time', desc: 'Current local time' },
                          { cmd: 'date', desc: 'Today’s full date' },
                          { cmd: 'calc (25 + 15) * 4', desc: 'Local calculator' },
                          { cmd: 'timer 5 min', desc: 'Countdown with chime' },
                          { cmd: '25 c to f', desc: 'Celsius to Fahrenheit' },
                          { cmd: '10 km to mi', desc: 'Kilometers to miles' },
                          { cmd: 'open youtube', desc: 'Site shortcut card' },
                          { cmd: 'weather', desc: 'Last cached weather' },
                        ]
                    ).map((item) => (
                      <button
                        key={item.cmd}
                        type="button"
                        onClick={() => {
                          setActiveTab('chat');
                          sendMessage(item.cmd);
                        }}
                        className="flex min-h-[48px] items-center justify-between gap-2 rounded-lg border border-slate-700/60 bg-slate-900/55 px-3 py-2 text-left transition-colors hover:border-cyan-400/45 hover:bg-cyan-950/25 cursor-pointer"
                      >
                        <code className="font-mono text-xs text-cyan-200 truncate">{item.cmd}</code>
                        <span className="text-[11px] text-slate-400 shrink-0">{item.desc}</span>
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* HISTORY VIEW */}
          {activeTab === 'history' && (
            <div className="min-h-[calc(100dvh-160px)]">
              <SidebarHistory
                uiLanguage={settings.uiLanguage}
                conversations={conversations}
                activeId={activeConversation.id}
                onSelect={(id) => {
                  setActiveConvId(id);
                  setActiveTab('chat');
                }}
                onNewChat={handleNewChat}
                onDelete={handleDeleteConversation}
                onClearAll={handleClearAllHistory}
                onExport={handleExportHistory}
              />
            </div>
          )}

          {/* MOBILE SETTINGS VIEW */}
          {activeTab === 'settings' && (
            <SettingsModal
              settings={settings}
              onUpdate={handleUpdateSettings}
              voices={voice.voices}
              recognitionSupported={voice.recognitionSupported}
              synthesisSupported={voice.synthesisSupported}
              hasMongolianVoice={voice.hasMongolianVoice}
              onTestVoice={() =>
                voice.speak(
                  settings.uiLanguage === 'mn'
                    ? `Сайн байна уу ${OWNER_NAME}. J.A.R.V.I.S. систем бэлэн байна.`
                    : `Hello ${OWNER_NAME}. All voice systems are ready at your command.`,
                  {
                    voiceName: settings.voiceName,
                    rate: settings.speechRate,
                    pitch: settings.speechPitch,
                  }
                )
              }
              health={health}
              onUseMyLocation={handleUseMyLocation}
              locating={locating}
              locationError={locationError}
            />
          )}
        </div>
      </main>

      {/* Global Hands-Free Voice Bar across Chat, Explore, History & Settings */}
      {live.isActive && activeTab !== 'core' && (
        <GlobalVoiceBar
          uiLanguage={settings.uiLanguage}
          state={live.state}
          pauseReason={live.pauseReason}
          isUserSpeaking={live.isUserSpeaking}
          isMuted={live.isMuted}
          audioLevelRef={live.audioLevelRef}
          pendingConfirmation={live.pendingConfirmation}
          onPause={() => live.pauseListening('user')}
          onResume={() => void live.resumeConversation()}
          onInterrupt={live.interruptSpeaking}
          onEnd={live.endConversation}
          onOpenCore={() => setActiveTab('core')}
          onResolveConfirmation={live.resolveConfirmation}
        />
      )}

      {/* Mobile Bottom Thumb Navigation Bar (58px + safe area; keeps top+bottom <= 15% on iPhone 12 mini) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 md:hidden border-t border-cyan-500/18 bg-[#030712]/94 backdrop-blur-md pb-safe"
      >
        <div className="grid h-[58px] grid-cols-5 items-center">
          {mobileNav.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.icon}
                <span className="truncate max-w-full px-1">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Desktop / Quick Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          isModal
          settings={settings}
          onUpdate={handleUpdateSettings}
          onClose={() => setSettingsOpen(false)}
          voices={voice.voices}
          recognitionSupported={voice.recognitionSupported}
          synthesisSupported={voice.synthesisSupported}
          hasMongolianVoice={voice.hasMongolianVoice}
          onTestVoice={() =>
            voice.speak(
              settings.uiLanguage === 'mn'
                ? `Сайн байна уу ${OWNER_NAME}. J.A.R.V.I.S. систем бэлэн байна.`
                : `Hello ${OWNER_NAME}. All voice systems are ready at your command.`,
              {
                voiceName: settings.voiceName,
                rate: settings.speechRate,
                pitch: settings.speechPitch,
              }
            )
          }
          health={health}
          onUseMyLocation={handleUseMyLocation}
          locating={locating}
          locationError={locationError}
        />
      )}
    </div>
  );
}
