import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  LocateFixed,
  Search,
  Volume2,
  X,
  Info,
} from 'lucide-react';
import { LIVE_VOICE_OPTIONS, getCopy } from '../data/i18n';
import type { CityResult, HealthInfo, JarvisSettings, LiveVoiceName } from '../types/jarvis';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  settings: JarvisSettings;
  onUpdate: (patch: Partial<JarvisSettings>) => void;
  onClose?: () => void;
  isModal?: boolean;
  voices: SpeechSynthesisVoice[];
  recognitionSupported: boolean;
  synthesisSupported: boolean;
  hasMongolianVoice: boolean;
  onTestVoice: () => void;
  health: HealthInfo | null;
  onUseMyLocation: () => void;
  locating: boolean;
  locationError: string | null;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdate,
  onClose,
  isModal = false,
  voices,
  recognitionSupported,
  synthesisSupported,
  hasMongolianVoice,
  onTestVoice,
  health,
  onUseMyLocation,
  locating,
  locationError,
}) => {
  const copy = getCopy(settings.uiLanguage);
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<CityResult[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);
  const [cityError, setCityError] = useState<string | null>(null);

  const handleSearchCity = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = cityQuery.trim();
    if (q.length < 2) return;
    setSearchingCity(true);
    setCityError(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'City lookup failed');
      setCityResults(data.results ?? []);
      if ((data.results ?? []).length === 0) {
        setCityError(
          settings.uiLanguage === 'mn' ? 'Илэрц олдсонгүй.' : 'No matching cities found.'
        );
      }
    } catch (err) {
      setCityError(err instanceof Error ? err.message : 'Unable to search cities.');
    } finally {
      setSearchingCity(false);
    }
  };

  const inner = (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 border-b border-cyan-500/15 pb-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-cyan-100">{copy.settingsTitle}</h2>
          <p className="text-xs text-slate-400">
            {settings.uiLanguage === 'mn'
              ? 'Тэлмүүн Sir-ийн хувийн тохиргоо'
              : 'Preferences for Тэлмүүн Sir'}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.close}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700/60 text-slate-300 hover:border-cyan-400/40 hover:text-cyan-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Language & Clock */}
      <section className="space-y-3">
        <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-cyan-300/90">
          {settings.uiLanguage === 'mn' ? 'Хэл ба цаг' : 'Language & Clock'}
        </h3>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs text-slate-300">
              {settings.uiLanguage === 'mn' ? 'Интерфейсийн хэл' : 'Interface Language'}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(['en', 'mn'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onUpdate({ uiLanguage: lang })}
                  className={`min-h-[42px] rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    settings.uiLanguage === lang
                      ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                      : 'border-slate-700/60 bg-slate-900/60 text-slate-300 hover:border-cyan-500/30'
                  }`}
                >
                  {lang === 'en' ? 'English' : 'Монгол'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-slate-300">
              {settings.uiLanguage === 'mn' ? 'AI хариултын хэл' : 'AI Reply Language'}
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                ['auto', settings.uiLanguage === 'mn' ? 'Авто' : 'Auto'],
                ['en', 'EN'],
                ['mn', 'МН'],
              ] as const).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onUpdate({ replyLanguage: val })}
                  className={`min-h-[42px] rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    settings.replyLanguage === val
                      ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                      : 'border-slate-700/60 bg-slate-900/60 text-slate-300 hover:border-cyan-500/30'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs text-slate-300">
              {settings.uiLanguage === 'mn' ? 'Цагийн формат' : 'Clock Format'}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(['24h', '12h'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => onUpdate({ clockFormat: fmt })}
                  className={`min-h-[42px] rounded-lg border text-xs font-mono font-medium cursor-pointer ${
                    settings.clockFormat === fmt
                      ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                      : 'border-slate-700/60 bg-slate-900/60 text-slate-300'
                  }`}
                >
                  {fmt === '24h' ? '24-hour' : '12-hour'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-slate-300">
              {settings.uiLanguage === 'mn' ? 'Температурын нэгж' : 'Temperature Unit'}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(['c', 'f'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => onUpdate({ tempUnit: u })}
                  className={`min-h-[42px] rounded-lg border text-xs font-mono font-medium cursor-pointer ${
                    settings.tempUnit === u
                      ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                      : 'border-slate-700/60 bg-slate-900/60 text-slate-300'
                  }`}
                >
                  {u === 'c' ? '°C (Celsius)' : '°F (Fahrenheit)'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Reasoning Level & Privacy Controls */}
      <section className="space-y-3 border-t border-cyan-500/12 pt-4">
        <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-cyan-300/90">
          {settings.uiLanguage === 'mn' ? 'Тайлбарын түвшин ба нууцлал' : 'Reasoning & Privacy'}
        </h3>

        <div className="space-y-1.5">
          <label className="text-xs text-slate-300">
            {settings.uiLanguage === 'mn' ? 'Тайлбарлах түвшин' : 'Explanation Level'}
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {([
              ['simple', settings.uiLanguage === 'mn' ? 'Энгийн' : 'Simple'],
              ['standard', settings.uiLanguage === 'mn' ? 'Тэнцвэртэй' : 'Standard'],
              ['advanced', settings.uiLanguage === 'mn' ? 'Гүнзгий' : 'Advanced'],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => onUpdate({ explanationLevel: val })}
                className={`min-h-[42px] rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  settings.explanationLevel === val
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                    : 'border-slate-700/60 bg-slate-900/60 text-slate-300 hover:border-cyan-500/30'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-700/60 bg-[#030b1a]/70 p-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-100">
              {settings.uiLanguage === 'mn'
                ? 'Ярианы контекст санах (нууцлалын тохиргоо)'
                : 'Remember Conversation Context'}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400 leading-relaxed">
              {settings.uiLanguage === 'mn'
                ? 'Идэвхтэй үед өмнөх мессежүүдийг харилцан ярианы уялдаа хадгалахад ашиглана. Унтраавал асуулт бүр дангаар нь илгээгдэнэ.'
                : 'When enabled, recent messages are sent to keep conversation context. Turn off to send each question independently.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdate({ rememberContext: !settings.rememberContext })}
            className={`min-h-[38px] min-w-[82px] shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer ${
              settings.rememberContext
                ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                : 'border-slate-700/60 bg-slate-900/60 text-slate-300'
            }`}
          >
            {settings.rememberContext
              ? settings.uiLanguage === 'mn'
                ? 'Идэвхтэй'
                : 'On'
              : settings.uiLanguage === 'mn'
                ? 'Унтраалттай'
                : 'Off'}
          </button>
        </div>
      </section>

      {/* Voice Input & Speech Output */}
      <section className="space-y-3 border-t border-cyan-500/12 pt-4">
        <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-cyan-300/90">
          {settings.uiLanguage === 'mn' ? 'Дуу хоолойны тохиргоо' : 'Voice & Speech'}
        </h3>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs text-slate-300">
              {settings.uiLanguage === 'mn' ? 'Микрофоны хэл' : 'Voice Input Language'}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onUpdate({ voiceInputLang: 'en-US' })}
                className={`min-h-[42px] rounded-lg border text-xs font-medium cursor-pointer ${
                  settings.voiceInputLang === 'en-US'
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                    : 'border-slate-700/60 bg-slate-900/60 text-slate-300'
                }`}
              >
                English (US)
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ voiceInputLang: 'mn-MN' })}
                className={`min-h-[42px] rounded-lg border text-xs font-medium cursor-pointer ${
                  settings.voiceInputLang === 'mn-MN'
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                    : 'border-slate-700/60 bg-slate-900/60 text-slate-300'
                }`}
              >
                Монгол (mn-MN)
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-slate-300">
              {settings.uiLanguage === 'mn' ? 'Хариултыг автоматаар унших' : 'Auto-Speak Replies'}
            </label>
            <button
              type="button"
              onClick={() => onUpdate({ autoSpeak: !settings.autoSpeak })}
              className={`w-full min-h-[42px] rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                settings.autoSpeak
                  ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100'
                  : 'border-slate-700/60 bg-slate-900/60 text-slate-300'
              }`}
            >
              {settings.autoSpeak
                ? settings.uiLanguage === 'mn'
                  ? 'Идэвхтэй'
                  : 'Enabled'
                : settings.uiLanguage === 'mn'
                  ? 'Унтраалттай'
                  : 'Off'}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="live-voice-select" className="text-xs text-slate-300">
            {settings.uiLanguage === 'mn' ? 'Gemini Live дуу хоолой' : 'Gemini Live Voice Persona'}
          </label>
          <select
            id="live-voice-select"
            value={settings.liveVoiceName}
            onChange={(e) => onUpdate({ liveVoiceName: e.target.value as LiveVoiceName })}
            className="w-full min-h-[42px] rounded-lg border border-cyan-500/35 bg-slate-950/80 px-3 text-xs text-slate-100 focus:border-cyan-400/60 focus:outline-none"
          >
            {LIVE_VOICE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label} — {settings.uiLanguage === 'mn' ? opt.toneMn : opt.toneEn}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="voice-select" className="text-xs text-slate-300">
            {settings.uiLanguage === 'mn' ? 'Текст унших дуу (Чат горим)' : 'Text-to-Speech Fallback Voice'}
          </label>
          <select
            id="voice-select"
            value={settings.voiceName}
            onChange={(e) => onUpdate({ voiceName: e.target.value })}
            className="w-full min-h-[42px] rounded-lg border border-slate-700/70 bg-slate-950/80 px-3 text-xs text-slate-100 focus:border-cyan-400/60 focus:outline-none"
          >
            <option value="">
              {settings.uiLanguage === 'mn' ? 'Автоматаар сонгох' : 'Auto-select best available voice'}
            </option>
            {voices.map((v) => (
              <option key={`${v.name}-${v.lang}`} value={v.name}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs text-slate-300">
            <div className="flex justify-between">
              <span>{settings.uiLanguage === 'mn' ? 'Хурд' : 'Speech Rate'}</span>
              <span className="font-mono tabular-nums text-cyan-200">{settings.speechRate.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min="0.7"
              max="1.4"
              step="0.05"
              value={settings.speechRate}
              onChange={(e) => onUpdate({ speechRate: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </label>
          <label className="space-y-1 text-xs text-slate-300">
            <div className="flex justify-between">
              <span>{settings.uiLanguage === 'mn' ? 'Өнгө (Pitch)' : 'Voice Pitch'}</span>
              <span className="font-mono tabular-nums text-cyan-200">{settings.speechPitch.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0.6"
              max="1.3"
              step="0.05"
              value={settings.speechPitch}
              onChange={(e) => onUpdate({ speechPitch: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onTestVoice}
            disabled={!synthesisSupported}
            className="flex min-h-[40px] items-center gap-2 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-4 text-xs font-medium text-cyan-100 hover:bg-cyan-500/25 disabled:opacity-40 cursor-pointer"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>{settings.uiLanguage === 'mn' ? 'Дуу шалгах' : 'Test Voice'}</span>
          </button>

          <div className="text-[11px] text-slate-400 space-y-0.5 text-right">
            {!recognitionSupported && (
              <p className="text-amber-300">Browser voice input unavailable on this device.</p>
            )}
            {synthesisSupported && !hasMongolianVoice && (
              <p className="text-amber-200/90">
                {settings.uiLanguage === 'mn'
                  ? 'Төхөөрөмжид Монгол TTS дуу суулгаагүй байна; текст хариулт хэвийн ажиллана.'
                  : 'No native Mongolian TTS voice detected on this device; English voices work normally.'}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Weather Location */}
      <section className="space-y-3 border-t border-cyan-500/12 pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-cyan-300/90">
            {settings.uiLanguage === 'mn' ? 'Цаг агаарын байршил' : 'Weather Location'}
          </h3>
          <button
            type="button"
            onClick={onUseMyLocation}
            disabled={locating}
            className="flex min-h-[34px] items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-slate-900/70 px-3 text-[11px] text-cyan-200 hover:bg-cyan-500/15 disabled:opacity-50 cursor-pointer"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            <span>{locating ? 'Locating…' : settings.uiLanguage === 'mn' ? 'Миний байршил' : 'Use GPS'}</span>
          </button>
        </div>

        <p className="text-xs text-slate-300">
          {settings.uiLanguage === 'mn' ? 'Сонгосон хот: ' : 'Current city: '}
          <span className="font-medium text-cyan-100">{settings.cityName}</span>
        </p>

        <form onSubmit={handleSearchCity} className="flex gap-2">
          <input
            type="text"
            value={cityQuery}
            onChange={(e) => setCityQuery(e.target.value)}
            placeholder={
              settings.uiLanguage === 'mn'
                ? 'Хот хайх (жишээ: Ulaanbaatar, Darkhan, Tokyo)'
                : 'Search city (e.g., Ulaanbaatar, Tokyo, London)'
            }
            className="min-h-[42px] flex-1 rounded-lg border border-slate-700/70 bg-slate-950/80 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
          />
          <button
            type="submit"
            disabled={searchingCity || cityQuery.trim().length < 2}
            className="flex min-h-[42px] items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/20 px-4 text-xs font-medium text-cyan-100 hover:bg-cyan-500/30 disabled:opacity-40 cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" />
            <span>{searchingCity ? '…' : settings.uiLanguage === 'mn' ? 'Хайх' : 'Find'}</span>
          </button>
        </form>

        {(cityError || locationError) && (
          <p className="text-xs text-amber-300">{cityError || locationError}</p>
        )}

        {cityResults.length > 0 && (
          <div className="grid gap-1.5 sm:grid-cols-2">
            {cityResults.map((city) => {
              const label = [city.name, city.admin1, city.country].filter(Boolean).join(', ');
              return (
                <button
                  key={`${city.latitude}-${city.longitude}`}
                  type="button"
                  onClick={() => {
                    onUpdate({
                      cityName: `${city.name}${city.country ? `, ${city.country}` : ''}`,
                      latitude: city.latitude,
                      longitude: city.longitude,
                    });
                    setCityResults([]);
                    setCityQuery('');
                  }}
                  className="min-h-[40px] rounded-lg border border-slate-700/60 bg-slate-900/60 px-3 py-2 text-left text-xs text-slate-200 hover:border-cyan-400/45 hover:bg-cyan-950/25 cursor-pointer"
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* PWA Install & Service Transparency */}
      <section className="space-y-3 border-t border-cyan-500/12 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-cyan-300/90">
            {settings.uiLanguage === 'mn' ? 'Үйлчилгээ ба API зардал' : 'Services, API Keys & Costs'}
          </h3>
          <PWAInstallButton uiLanguage={settings.uiLanguage} compact />
        </div>

        <div className="rounded-xl border border-slate-700/60 bg-[#030b1a]/80 p-3.5 space-y-2.5 text-xs">
          <div className="flex items-start gap-2.5">
            {health?.geminiConfigured ? (
              <CheckCircle2 className="h-4 w-4 text-cyan-300 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-medium text-slate-100">
                Gemini Live API ({health?.liveModel || 'gemini-4-live'}) &amp; Search Grounding{' '}
                <span className="font-mono text-[11px] text-slate-400">
                  ({health?.geminiConfigured ? 'Configured on server' : 'Not configured'})
                </span>
              </div>
              <p className="mt-0.5 text-slate-400 leading-relaxed">
                Uses server-side <code className="text-cyan-200">GEMINI_API_KEY</code> in{' '}
                <strong>Settings &gt; Secrets</strong> (never exposed in browser code). Live
                speech-to-speech audio streaming consumes Gemini Live tokens per minute of active
                conversation, and web search grounding counts toward search/token quota. Free tier
                is limited; upgrading to a paid Google AI Studio billing key unlocks higher limits.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-cyan-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-medium text-slate-100">Open-Meteo Weather & Geocoding</div>
              <p className="mt-0.5 text-slate-400 leading-relaxed">
                Completely free public weather API — no API key required.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Info className="h-4 w-4 text-sky-300 shrink-0 mt-0.5" />
            <div>
              <div className="font-medium text-slate-100">
                {settings.uiLanguage === 'mn'
                  ? 'iPhone 12 mini PWA: Арын горим ба хязгаарлалт'
                  : 'iPhone 12 mini PWA: Background & OS Limits'}
              </div>
              <p className="mt-0.5 text-slate-400 leading-relaxed">
                {settings.uiLanguage === 'mn'
                  ? 'Апп нээлттэй үед Wake Lock дэлгэц унтраахаас сэргийлж, доторх хуудас хооронд шилжихэд яриа тасрахгүй. Харин өөр апп руу шилжих эсвэл дэлгэц түгжих үед iOS Safari/PWA нь микрофоны хандалтыг аюулгүй байдлын үүднээс автоматаар зогсоодог — буцаж ороод “Үргэлжлүүлэх” дарна. Түр зогссон үед микрофон хаалттай тул дуугаар “үргэлжлүүл” гэхэд сонсохгүй (нууцлалын хамгаалалт).'
                  : 'While the app is open, Screen Wake Lock helps keep the screen awake and your hands-free session continues across all in-app screens. When you switch apps or lock the screen, iOS Safari/PWA suspends microphone access for privacy — tap Resume Conversation when you return. While paused, the microphone is genuinely off so “resume” must be tapped manually.'}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-3 sm:p-6 backdrop-blur-sm">
        <div className="hud-panel hud-scroll max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-2xl p-4 sm:p-6 pb-safe">
          {inner}
        </div>
      </div>
    );
  }

  return <div className="hud-panel rounded-xl p-4 sm:p-6">{inner}</div>;
};
