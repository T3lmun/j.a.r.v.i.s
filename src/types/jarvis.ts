export type LanguageMode = 'auto' | 'en' | 'mn';
export type UiLanguage = 'en' | 'mn';
export type SearchMode = 'auto' | 'always' | 'off';
export type ExplanationLevel = 'simple' | 'standard' | 'advanced';
export type TempUnit = 'c' | 'f';
export type ClockFormat = '24h' | '12h';
export type AppTab = 'core' | 'chat' | 'explore' | 'history' | 'settings';
export type ReactorState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'offline'
  | 'error';

export type LiveSessionState =
  | 'ended'
  | 'connecting'
  | 'listening'
  | 'paused'
  | 'thinking'
  | 'speaking'
  | 'error';

export type LivePauseReason = 'user' | 'background' | 'locked' | 'mic_ended' | null;

export type LiveVoiceName = 'Charon' | 'Puck' | 'Fenrir' | 'Kore' | 'Zephyr' | 'Aoede' | 'Orus';

export interface SourceCitation {
  url: string;
  title: string;
}

export interface ShortcutAction {
  id: string;
  label: string;
  url: string;
}

export interface PendingConfirmation {
  id: string;
  kind: 'open_website' | 'clear_conversation';
  siteId?: string;
  label: string;
  url?: string;
  description: string;
  verballyApproved?: boolean;
}

export interface VerifiedNote {
  id: string;
  kind: 'math' | 'history' | 'language';
  title: string;
  content: string;
  sources?: SourceCitation[];
  timestamp: number;
}

export interface ImageAttachment {
  mimeType: string;
  data: string; // raw base64 without data: prefix
  previewUrl: string;
  name: string;
}

export interface LiveToolActivity {
  id: string;
  name: string;
  args?: Record<string, unknown>;
  status: 'running' | 'done' | 'error';
  timestamp: number;
}

export interface LiveTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  sources?: SourceCitation[];
  toolName?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  sources?: SourceCitation[];
  searchUsed?: boolean;
  imageAnalyzed?: boolean;
  imagePreview?: string;
  reasoningLevel?: 'low' | 'medium' | 'high';
  isOfflineCommand?: boolean;
  isError?: boolean;
  shortcutAction?: ShortcutAction;
  model?: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
}

export interface WeatherForecastDay {
  date: string;
  weatherCode: number;
  high: number;
  low: number;
}

export interface WeatherData {
  city: string;
  latitude: number;
  longitude: number;
  timezone: string;
  unit: 'C' | 'F';
  windUnit: string;
  current: {
    temperature: number;
    feelsLike: number;
    humidity: number;
    windSpeed: number;
    precipitation: number;
    weatherCode: number;
    isDay: boolean;
    time: string;
  };
  today: {
    high: number;
    low: number;
    sunrise: string;
    sunset: string;
  };
  forecast: WeatherForecastDay[];
  fetchedAt: number;
}

export interface CityResult {
  name: string;
  country: string;
  admin1: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface JarvisSettings {
  uiLanguage: UiLanguage;
  replyLanguage: LanguageMode;
  voiceInputLang: 'en-US' | 'mn-MN';
  liveVoiceName: LiveVoiceName;
  explanationLevel: ExplanationLevel;
  rememberContext: boolean;
  autoSpeak: boolean;
  voiceName: string;
  speechRate: number;
  speechPitch: number;
  searchMode: SearchMode;
  tempUnit: TempUnit;
  clockFormat: ClockFormat;
  cityName: string;
  latitude: number;
  longitude: number;
}

export interface HealthInfo {
  ok: boolean;
  geminiConfigured: boolean;
  model: string;
  liveModel?: string;
  liveEndpoint?: string;
  liveSupported?: boolean;
  visionSupported?: boolean;
  weatherProvider: string;
  searchTool: string;
  permittedSites?: Array<{ id: string; label: string; url: string }>;
  serverTime: string;
}

export interface ActiveTimer {
  id: string;
  label: string;
  endAt: number;
  totalSeconds: number;
}
