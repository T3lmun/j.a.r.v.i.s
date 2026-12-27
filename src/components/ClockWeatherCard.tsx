import React from 'react';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Droplets,
  MapPin,
  RefreshCw,
  Sun,
  Moon,
  Wind,
} from 'lucide-react';
import type { ClockFormat, UiLanguage, WeatherData } from '../types/jarvis';
import { getCopy, getWmoLabel } from '../data/i18n';

interface ClockWeatherCardProps {
  now: Date;
  clockFormat: ClockFormat;
  uiLanguage: UiLanguage;
  weather: WeatherData | null;
  weatherLoading: boolean;
  weatherError: string | null;
  isOnline: boolean;
  onRefreshWeather: () => void;
  compact?: boolean;
}

function WeatherGlyph({ code, isDay, className }: { code: number; isDay: boolean; className?: string }) {
  if (code === 0 || code === 1) {
    return isDay ? <Sun className={className} /> : <Moon className={className} />;
  }
  if (code === 2 || code === 3) return <Cloud className={className} />;
  if (code === 45 || code === 48) return <CloudFog className={className} />;
  if (code >= 51 && code <= 55) return <CloudDrizzle className={className} />;
  if ((code >= 61 && code <= 65) || (code >= 80 && code <= 82)) return <CloudRain className={className} />;
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return <CloudSnow className={className} />;
  if (code >= 95) return <CloudLightning className={className} />;
  return <Cloud className={className} />;
}

export const ClockWeatherCard: React.FC<ClockWeatherCardProps> = ({
  now,
  clockFormat,
  uiLanguage,
  weather,
  weatherLoading,
  weatherError,
  isOnline,
  onRefreshWeather,
  compact = false,
}) => {
  const copy = getCopy(uiLanguage);
  const locale = uiLanguage === 'mn' ? 'mn-MN' : 'en-US';

  const timeString = now.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: clockFormat === '12h',
  });

  const dateString = now.toLocaleDateString(locale, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  if (compact) {
    return (
      <div className="hud-panel rounded-xl p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="font-mono text-2xl font-semibold tracking-tight text-cyan-100 tabular-nums">
              {timeString}
            </div>
            <div className="mt-0.5 text-xs text-slate-400">
              {dateString} <span aria-hidden="true">·</span> {tz.split('/').pop()?.replace(/_/g, ' ')}
            </div>
          </div>
          {weather && (
            <div className="flex items-center gap-2 text-right">
              <WeatherGlyph
                code={weather.current.weatherCode}
                isDay={weather.current.isDay}
                className="h-6 w-6 text-cyan-300 shrink-0"
              />
              <div>
                <div className="font-mono text-xl font-semibold text-slate-100 tabular-nums">
                  {Math.round(weather.current.temperature)}°{weather.unit}
                </div>
                <div className="text-[11px] text-slate-400 max-w-[110px] truncate">
                  {weather.city.split(',')[0]}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="hud-panel rounded-xl p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {/* Live Offline-Capable Clock */}
        <div className="min-w-0">
          <div className="font-mono text-3xl sm:text-4xl font-semibold tracking-tight text-cyan-100 tabular-nums">
            {timeString}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
            <span>{dateString}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{tz}</span>
          </div>
        </div>

        {/* Hairline separator on desktop */}
        <div className="hidden sm:block h-12 w-px bg-cyan-500/15" aria-hidden="true" />

        {/* Live Open-Meteo Weather */}
        <div className="min-w-0 flex-1 sm:max-w-[340px]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs text-slate-300 min-w-0">
              <MapPin className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <span className="truncate font-medium">{weather?.city ?? copy.weatherTitle}</span>
            </div>
            <button
              type="button"
              onClick={onRefreshWeather}
              disabled={weatherLoading || !isOnline}
              title={copy.refresh}
              aria-label={copy.refresh}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/20 text-cyan-300 transition-colors hover:bg-cyan-500/10 disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {weather ? (
            <div className="mt-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <WeatherGlyph
                    code={weather.current.weatherCode}
                    isDay={weather.current.isDay}
                    className="h-8 w-8 text-cyan-300 shrink-0"
                  />
                  <div>
                    <div className="font-mono text-2xl font-semibold text-slate-100 tabular-nums leading-none">
                      {Math.round(weather.current.temperature)}°
                      <span className="text-sm font-normal text-slate-400 ml-0.5">{weather.unit}</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-300">
                      {getWmoLabel(weather.current.weatherCode, uiLanguage)}
                    </div>
                  </div>
                </div>
                <div className="space-y-0.5 text-right text-[11px] text-slate-400 font-mono tabular-nums">
                  <div className="flex items-center justify-end gap-1">
                    <Droplets className="h-3 w-3 text-cyan-400/80" />
                    <span>{weather.current.humidity}%</span>
                  </div>
                  <div className="flex items-center justify-end gap-1">
                    <Wind className="h-3 w-3 text-cyan-400/80" />
                    <span>
                      {Math.round(weather.current.windSpeed)} {weather.windUnit}
                    </span>
                  </div>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
                <span>
                  {copy.feelsLike}: <span className="font-mono tabular-nums text-slate-300">{Math.round(weather.current.feelsLike)}°{weather.unit}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {copy.highLow}: <span className="font-mono tabular-nums text-slate-300">{Math.round(weather.today.high)}° / {Math.round(weather.today.low)}°</span>
                </span>
                {!isOnline && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-300">{copy.cached}</span>
                  </>
                )}
              </div>
            </div>
          ) : weatherError ? (
            <p className="mt-2 text-xs text-amber-300/90">{weatherError}</p>
          ) : (
            <p className="mt-2 text-xs text-slate-400">
              {weatherLoading ? (uiLanguage === 'mn' ? 'Цаг агаар ачаалж байна…' : 'Loading live weather…') : '—'}
            </p>
          )}
        </div>
      </div>

      {/* 3-day outlook when available */}
      {weather && weather.forecast.length > 0 && (
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-cyan-500/10 pt-3">
          {weather.forecast.map((day, i) => {
            const label =
              i === 0
                ? uiLanguage === 'mn'
                  ? 'Өнөөдөр'
                  : 'Today'
                : new Date(`${day.date}T12:00:00`).toLocaleDateString(locale, { weekday: 'short' });
            return (
              <div key={day.date} className="flex items-center justify-between rounded-lg bg-slate-900/50 px-2.5 py-1.5">
                <span className="text-xs text-slate-300 truncate">{label}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <WeatherGlyph code={day.weatherCode} isDay={true} className="h-3.5 w-3.5 text-cyan-300/90" />
                  <span className="font-mono text-[11px] tabular-nums text-slate-200">
                    {Math.round(day.high)}°<span className="text-slate-500">/{Math.round(day.low)}°</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
