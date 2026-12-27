import dotenv from 'dotenv';
dotenv.config();

import http from 'http';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const MODEL_NAME = 'gemini-helium';
const LIVE_MODEL_NAME = 'gemini-4-live';

const ALLOWED_LIVE_VOICES = new Set(['Charon', 'Puck', 'Fenrir', 'Kore', 'Zephyr', 'Aoede', 'Orus']);
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const MAX_IMAGE_BASE64_LEN = 5_600_000; // ~4MB decoded
const ALLOWED_NAV_TABS = new Set(['core', 'chat', 'explore', 'history', 'settings']);

// Strictly allowlisted permitted websites for JARVIS open_website function calls
const PERMITTED_WEBSITES: Record<string, { label: string; url: string; description: string }> = {
  youtube: { label: 'YouTube', url: 'https://www.youtube.com', description: 'Videos, lectures & tutorials' },
  instagram: { label: 'Instagram', url: 'https://www.instagram.com', description: 'Photos, reels & stories' },
  telegram: { label: 'Telegram', url: 'https://web.telegram.org', description: 'Secure messaging & channels' },
  discord: { label: 'Discord', url: 'https://discord.com/app', description: 'Voice rooms & communities' },
  facebook: { label: 'Facebook', url: 'https://www.facebook.com', description: 'News feed & connections' },
  google: { label: 'Google', url: 'https://www.google.com', description: 'Google web search' },
  wikipedia: { label: 'Wikipedia', url: 'https://en.wikipedia.org', description: 'Free online encyclopedia' },
  github: { label: 'GitHub', url: 'https://github.com', description: 'Code hosting & repositories' },
};

const app = express();
app.use(express.json({ limit: '6mb' }));

// Security headers compatible with iframe preview
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Shared server-side Gemini clients (API key never leaves server)
let cachedApiKey = '';
let cachedAiClient: GoogleGenAI | null = null;
let cachedLiveAiClient: GoogleGenAI | null = null;

function readServerApiKey(): string | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return apiKey;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = readServerApiKey();
  if (!apiKey) return null;
  if (cachedAiClient && cachedApiKey === apiKey) return cachedAiClient;
  cachedApiKey = apiKey;
  cachedAiClient = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  // Dedicated Live API client configured for v1beta (required for BidiGenerateContent)
  cachedLiveAiClient = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  return cachedAiClient;
}

function getLiveGeminiClient(): GoogleGenAI | null {
  const apiKey = readServerApiKey();
  if (!apiKey) return null;
  if (cachedLiveAiClient && cachedApiKey === apiKey) return cachedLiveAiClient;
  getGeminiClient();
  return cachedLiveAiClient;
}

getGeminiClient();

function isSafeHttpUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz.trim()) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

function extractCitations(interaction: any): Array<{ url: string; title: string }> {
  const seen = new Set<string>();
  const sources: Array<{ url: string; title: string }> = [];
  for (const step of interaction?.steps ?? []) {
    if (step?.type === 'model_output') {
      for (const block of step?.content ?? []) {
        if (block?.type === 'text') {
          for (const ann of block?.annotations ?? []) {
            if (ann?.type === 'url_citation' && isSafeHttpUrl(ann.url) && !seen.has(ann.url)) {
              seen.add(ann.url);
              let fallbackTitle = ann.url;
              try {
                fallbackTitle = new URL(ann.url).hostname.replace(/^www\./, '');
              } catch {
                // keep raw url
              }
              sources.push({
                url: ann.url,
                title: typeof ann.title === 'string' && ann.title.trim() ? ann.title.trim() : fallbackTitle,
              });
            }
          }
        }
      }
    }
  }
  return sources;
}

function describeWmoCode(code: number): string {
  const map: Record<number, string> = {
    0: 'Clear sky',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Foggy',
    48: 'Rime fog',
    51: 'Light drizzle',
    53: 'Drizzle',
    55: 'Dense drizzle',
    61: 'Light rain',
    63: 'Moderate rain',
    65: 'Heavy rain',
    71: 'Light snow',
    73: 'Snowfall',
    75: 'Heavy snow',
    77: 'Snow grains',
    80: 'Rain showers',
    81: 'Showers',
    82: 'Heavy showers',
    85: 'Snow showers',
    86: 'Heavy snow showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with hail',
    99: 'Severe thunderstorm',
  };
  return map[code] ?? 'Variable conditions';
}

async function fetchGeocodedCity(query: string) {
  const q = query.trim().slice(0, 80);
  if (q.length < 2) return [];
  const geoUrl = new URL('https://geocoding-api.open-meteo.com/v1/search');
  geoUrl.searchParams.set('name', q);
  geoUrl.searchParams.set('count', '5');
  geoUrl.searchParams.set('language', 'en');
  geoUrl.searchParams.set('format', 'json');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const response = await fetch(geoUrl.toString(), { signal: controller.signal });
  clearTimeout(timer);
  if (!response.ok) return [];

  const data = (await response.json()) as { results?: Array<any> };
  return (data.results ?? []).map((item) => ({
    name: String(item.name ?? ''),
    country: String(item.country ?? ''),
    admin1: typeof item.admin1 === 'string' ? item.admin1 : '',
    latitude: Number(item.latitude),
    longitude: Number(item.longitude),
    timezone: typeof item.timezone === 'string' ? item.timezone : 'auto',
  }));
}

async function fetchOpenMeteoWeather(
  latitude: number,
  longitude: number,
  cityLabel: string,
  unit: 'celsius' | 'fahrenheit'
) {
  const weatherUrl = new URL('https://api.open-meteo.com/v1/forecast');
  weatherUrl.searchParams.set('latitude', latitude.toFixed(4));
  weatherUrl.searchParams.set('longitude', longitude.toFixed(4));
  weatherUrl.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m'
  );
  weatherUrl.searchParams.set('daily', 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset');
  weatherUrl.searchParams.set('temperature_unit', unit);
  weatherUrl.searchParams.set('wind_speed_unit', unit === 'fahrenheit' ? 'mph' : 'kmh');
  weatherUrl.searchParams.set('timezone', 'auto');
  weatherUrl.searchParams.set('forecast_days', '3');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  const response = await fetch(weatherUrl.toString(), { signal: controller.signal });
  clearTimeout(timer);
  if (!response.ok) {
    throw new Error('Live weather service is temporarily unavailable.');
  }

  const raw = (await response.json()) as any;
  const current = raw?.current ?? {};
  const daily = raw?.daily ?? {};
  const code = Number(current.weather_code ?? 0);

  return {
    city: cityLabel,
    latitude,
    longitude,
    timezone: String(raw?.timezone ?? 'UTC'),
    unit: unit === 'fahrenheit' ? ('F' as const) : ('C' as const),
    windUnit: unit === 'fahrenheit' ? 'mph' : 'km/h',
    condition: describeWmoCode(code),
    current: {
      temperature: Number(current.temperature_2m ?? 0),
      feelsLike: Number(current.apparent_temperature ?? 0),
      humidity: Number(current.relative_humidity_2m ?? 0),
      windSpeed: Number(current.wind_speed_10m ?? 0),
      precipitation: Number(current.precipitation ?? 0),
      weatherCode: code,
      isDay: Boolean(current.is_day),
      time: String(current.time ?? ''),
    },
    today: {
      high: Number(daily.temperature_2m_max?.[0] ?? current.temperature_2m ?? 0),
      low: Number(daily.temperature_2m_min?.[0] ?? current.temperature_2m ?? 0),
      sunrise: String(daily.sunrise?.[0] ?? ''),
      sunset: String(daily.sunset?.[0] ?? ''),
    },
    forecast: (daily.time ?? []).slice(0, 3).map((date: string, i: number) => ({
      date,
      weatherCode: Number(daily.weather_code?.[i] ?? 0),
      condition: describeWmoCode(Number(daily.weather_code?.[i] ?? 0)),
      high: Number(daily.temperature_2m_max?.[i] ?? 0),
      low: Number(daily.temperature_2m_min?.[i] ?? 0),
    })),
    fetchedAt: Date.now(),
  };
}

function formatExplanationLevel(level: 'simple' | 'standard' | 'advanced'): string {
  if (level === 'simple') {
    return 'Adapt explanations to a simple, intuitive level (clear everyday analogies, minimal jargon, friendly step-by-step teaching suitable for students).';
  }
  if (level === 'advanced') {
    return 'Adapt explanations to an advanced/academic level (formal rigor, precise formulas, derivations, historical primary sources, nuanced analysis).';
  }
  return 'Adapt explanations to a balanced, clear, well-structured level (precise yet easy to understand). Adjust dynamically whenever Тэлмүүн Sir asks for simpler or deeper explanations.';
}

const CORE_DOMAIN_EXPERTISE = `
DOMAIN EXPERTISE:
1. ADVANCED MATHEMATICS:
   - Expert in arithmetic, algebra, geometry, trigonometry, equations/inequalities, functions, probability, combinatorics, logarithms, matrices, vectors, and calculus.
   - Always solve math problems step by step, name the formula/theorem used, explain *why* it works, and explicitly VERIFY the final answer (substitute back into the equation, check arithmetic, units, and edge cases) before presenting it.
   - Fluently use Mongolian mathematical terminology (тэгшитгэл, тэнцэтгэл биш, олон гишүүнт, уламжлал, интеграл, синус/косинус/тангенс, Пифагорын теорем, логарифм, квадрат тэгшитгэл, дискриминант, матриц, магадлал, геометр дүрс, талбай, эзэлхүүн).
   - When given an image of a math problem, carefully transcribe it first, solve step by step, verify, and honestly point out any blurry or ambiguous symbol instead of guessing.

2. MONGOLIAN LANGUAGE EXPERT:
   - Understand natural spoken/written Cyrillic Mongolian AND common Latin transliteration (e.g., "sain baina uu", "monkh tenger", "bayarlalaa", "tsag agaar").
   - Strong command of Mongolian grammar, spelling (зөв бичих дүрэм), punctuation (цэг таслал), suffixes/cases (тийн ялгал, нөхцөл), and sentence structure. Explain grammar rules with clear examples.
   - Translate accurately and naturally between Mongolian and English preserving nuance and tone.
   - When traditional Mongolian script (Монгол бичиг) appears in text or an uploaded image, interpret it carefully and honestly note any uncertainty with handwriting, stylized calligraphy, or rare glyphs.

3. MONGOLIAN HISTORY EXPERT:
   - Deep mastery of Xiongnu (Хүннү), Xianbei (Сяньби), Rouran (Жужан), Turkic & Uyghur Khaganates (Түрэг, Уйгар), Khitan (Кидан), Genghis Khan (Чингис хаан), the Mongol Empire (Их Монгол Улс) and successor khanates (Юань, Алтан Орд, Ил хаант улс, Цагадайн улс), 13th–20th century Mongolia, Qing period, Bogd Khan (Богд хаан), the 1911 National Independence Movement (1911 оны Үндэсний эрх чөлөөний хувьсгал), the 1921 People's Revolution (1921 оны Ардын хувьсгал), 20th-century socialist era, 1990 Democratic Revolution, and modern Mongolia.
   - Know key people, dates, events, treaties, and historical places accurately.
   - ALWAYS clearly distinguish verified historical consensus (жишээ нь археологийн болон түүхэн сурвалж баримт) from legends, folklore, disputed theories, or uncertain claims (домог, таамаг, маргаантай санал).
   - Provide real grounded sources when web search is enabled. Never fabricate citations or dates.

4. EXPANDED KNOWLEDGE & REASONING:
   - World history & geography, physics, chemistry, biology, astronomy & space, computer science, programming & AI, sports (football, basketball, Mongolian wrestling/Naadam, esports), technology, engineering & inventions, economics, and school subjects.
   - Understand user intent from context rather than fixed keywords. Ask brief clarifying questions if a request is genuinely ambiguous.
   - Never invent facts or pretend to know something uncertain. Be honest about limits.
`.trim();

function buildSystemInstruction(
  language: 'auto' | 'en' | 'mn',
  useSearch: boolean,
  explanationLevel: 'simple' | 'standard' | 'advanced',
  hasImage: boolean,
  cityName?: string,
  weatherSummary?: string
): string {
  const langRule =
    language === 'en'
      ? 'Respond in crisp, refined English unless Тэлмүүн Sir asks in Mongolian. Always address the user as "Тэлмүүн Sir".'
      : language === 'auto'
        ? 'Default to natural, accurate Mongolian (Cyrillic) unless the user clearly writes in English or requests another language. Always address the user as "Тэлмүүн Sir".'
        : 'Default to natural, polite, grammatically accurate Mongolian (Cyrillic), unless Тэлмүүн Sir explicitly requests English or another language. Always address the user as "Тэлмүүн Sir".';

  const contextLines: string[] = [
    `You are J.A.R.V.I.S. 2.0, an intelligent, calm, professional personal AI assistant dedicated to Тэлмүүн Sir.`,
    langRule,
    formatExplanationLevel(explanationLevel),
    `Current server date/time (UTC): ${new Date().toISOString()}.`,
    `Style: Concise and direct for simple commands; thorough, well-structured, and educational with clean Markdown headings, bullet lists, and clear equations for complex questions.`,
  ];

  if (cityName) {
    contextLines.push(`Configured weather location: ${cityName}.`);
  }
  if (weatherSummary) {
    contextLines.push(`Latest fetched live weather snapshot: ${weatherSummary}.`);
  }
  if (hasImage) {
    contextLines.push(
      `An image is attached to this turn. Carefully read all math equations, diagrams, printed/handwritten Cyrillic, Latin, or traditional Mongolian script in the image. First state clearly what you see in the image, then solve/explain/translate step by step and verify calculations. Clearly disclose any illegible symbols or uncertain glyphs.`
    );
  }

  contextLines.push(
    CORE_DOMAIN_EXPERTISE,
    useSearch
      ? `Web Search Grounding is ACTIVE. Verify current facts, news, historical references, sports scores, esports results, and dates with live search results. Do not invent URLs—rely only on grounded sources.`
      : `Web Search Grounding is currently OFF for this message. For breaking news, live scores, or uncertain current events, honestly tell Тэлмүүн Sir that live web search is off and recommend enabling Web Search.`
  );

  return contextLines.join('\n\n');
}

function buildLiveSystemInstruction(
  language: 'auto' | 'en' | 'mn',
  explanationLevel: 'simple' | 'standard' | 'advanced',
  clientTimeZone: string,
  cityName: string
): string {
  const langRule =
    language === 'en'
      ? 'Speak in calm, crisp, refined English unless Тэлмүүн Sir speaks Mongolian or asks to switch. Always address the owner as "Тэлмүүн Sir".'
      : 'DEFAULT TO MONGOLIAN: Speak fluent, natural, polite Mongolian (Cyrillic pronunciation) by default. If Тэлмүүн Sir explicitly speaks English or asks for another language, smoothly switch to match them. Always address the owner as "Тэлмүүн Sir".';

  return [
    `You are J.A.R.V.I.S. 2.0, an advanced real-time voice AI assistant serving Тэлмүүн Sir.`,
    langRule,
    formatExplanationLevel(explanationLevel),
    `Voice style: Warm, natural, composed, professional like a personal AI assistant. Keep simple command responses brief (1–2 sentences). Give richer explanations when requested. Never read raw Markdown symbols or full URLs aloud.`,
    `Owner timezone: ${clientTimeZone}. Default weather location: ${cityName}.`,
    `CRITICAL VERBAL CONFIRMATION PROTOCOL (SERVER-VERIFIED):`,
    `- Understand natural Mongolian & English confirmations/rejections without rigid keywords:`,
    `  * Approvals: "Тийм", "Зөвшөөрч байна", "Тэг", "Тэгье", "Болно", "Явуул", "Нээ", "Окей", "Yes", "Approve", "Confirm", "Go ahead", "Do it".`,
    `  * Rejections: "Үгүй", "Болих", "Болъё", "Цуцал", "Хэрэггүй", "Зогсоо", "No", "Cancel", "Reject", "Stop", "Never mind".`,
    `- For IMPORTANT actions (opening a website like YouTube, clearing conversation history):`,
    `  1. Call request_open_website or request_clear_conversation first.`,
    `  2. Clearly explain in Mongolian (or active language) WHAT you intend to do and ask Тэлмүүн Sir to confirm verbally ("Тийм / Зөвшөөрч байна") or on screen.`,
    `  3. WAIT for Тэлмүүн Sir's explicit reply.`,
    `  4. When they clearly approve or reject, IMMEDIATELY call resolve_pending_action with decision="approve" or decision="reject".`,
    `  5. For opening websites, honestly note that iOS/browser security may require tapping the highlighted launch button on screen (never pretend to bypass OS/browser permissions).`,
    `INTELLIGENT TOOL ROUTING:`,
    `- get_current_datetime: Current local date, time, or weekday.`,
    `- get_weather: Live weather & forecast from Open-Meteo.`,
    `- search_web: Live Google Search for current news, scores, esports, science updates, and verifiable sources.`,
    `- solve_math_problem: ALWAYS use this tool for non-trivial arithmetic, algebra, geometry, trigonometry, equations, or calculus so the backend verifies calculations step-by-step before you speak the final answer.`,
    `- research_mongolian_history: Use for Mongolian history questions requiring deep accuracy, separating verified facts from legends, and displaying clickable sources on screen.`,
    `- analyze_mongolian_language: Use for detailed Mongolian grammar, spelling, punctuation, Latin transliteration, or MN↔EN translation checks.`,
    `- navigate_to: Voice-controlled navigation between app screens (core, chat, explore, history, settings).`,
    `- update_setting: Voice-controlled settings changes (language, temperature unit C/F, clock format 12h/24h, search mode, explanation level, privacy context toggle, voice persona, or weather city).`,
    `- request_set_timer: Start a local countdown timer.`,
    `- switch_language: Quickly switch interface language between Mongolian (mn) and English (en).`,
    `- control_voice_session: Control the continuous hands-free voice session when requested verbally ("JARVIS, түр зогс" / "pause listening" -> pause; "JARVIS, үргэлжлүүл" / "continue" -> resume; "JARVIS, яриаг дуусга" / "end conversation" -> end).`,
    `HANDS-FREE NATURAL MONGOLIAN COMMANDS:`,
    `- "JARVIS, YouTube нээ." -> call request_open_website(site="youtube"), clearly explain you want to open YouTube, and wait for verbal confirmation ("Тийм" / "Зөвшөөрч байна").`,
    `- "JARVIS, өнөөдрийн цаг агаар хэл." -> call get_weather() and speak the real live weather clearly.`,
    `- "JARVIS, түр зогс." -> give a very short polite reply ("Ойлголоо, түр зогслоо, Тэлмүүн Sir.") and call control_voice_session(action="pause").`,
    `- "JARVIS, үргэлжлүүл." -> call control_voice_session(action="resume") and continue helping naturally.`,
    `- "JARVIS, яриаг дуусга." -> say a brief polite farewell ("Баяртай, Тэлмүүн Sir.") and call control_voice_session(action="end").`,
    `- Note on iOS privacy: When listening is paused or the app is backgrounded/locked on iPhone, iOS blocks background microphone access; never pretend background listening works.`,
    `- Never invent facts, tool results, or dates. If uncertain or if a feature is unsupported by the browser/OS, state that honestly.`,
    CORE_DOMAIN_EXPERTISE,
  ].join('\n\n');
}

const LIVE_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'get_current_datetime',
    description: 'Returns the exact current local date, time, weekday, and timezone for Тэлмүүн Sir.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_weather',
    description: 'Fetches real-time live weather and 3-day forecast from Open-Meteo for a city or default location.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        city: {
          type: Type.STRING,
          description: 'Optional city name (e.g., Ulaanbaatar, Darkhan, Tokyo, London). Leave blank for default.',
        },
      },
    },
  },
  {
    name: 'search_web',
    description: 'Searches the live web via Google Search grounding and displays verified clickable source links on screen.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Search query to look up.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'solve_math_problem',
    description: 'Uses high-reasoning backend verification to solve arithmetic, algebra, geometry, trigonometry, equations, and advanced mathematics step-by-step and double-check the answer.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        problem: { type: Type.STRING, description: 'The math problem or equation to solve and verify.' },
        level: { type: Type.STRING, description: 'Optional explanation depth: simple, standard, or advanced.' },
      },
      required: ['problem'],
    },
  },
  {
    name: 'research_mongolian_history',
    description: 'Researches Mongolian history with web-grounded sources, distinguishing verified historical consensus from legends or uncertain claims.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Historical question (Xiongnu, Xianbei, Rouran, Turkic, Mongol Empire, Genghis Khan, Bogd Khan, 1911, 1921, modern Mongolia).' },
      },
      required: ['query'],
    },
  },
  {
    name: 'analyze_mongolian_language',
    description: 'Analyzes Mongolian grammar, spelling, punctuation, Latin transliteration, traditional script notes, or accurate MN-EN translation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        text: { type: Type.STRING, description: 'The text or phrase to analyze or translate.' },
        task: { type: Type.STRING, description: 'What to do: grammar, translate, proofread, transliterate, or explain.' },
      },
      required: ['text', 'task'],
    },
  },
  {
    name: 'request_open_website',
    description: 'Queues a pending confirmation action to open a permitted website (youtube, instagram, telegram, discord, facebook, google, wikipedia, github). Always explain the intent and wait for explicit verbal or screen confirmation.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        site: { type: Type.STRING, description: 'Permitted site ID: youtube, instagram, telegram, discord, facebook, google, wikipedia, or github.' },
      },
      required: ['site'],
    },
  },
  {
    name: 'request_clear_conversation',
    description: 'Queues a pending confirmation action to clear conversation history. Explain the intent and wait for explicit verbal or screen confirmation.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'resolve_pending_action',
    description: 'Approves or rejects the currently pending confirmation action after Тэлмүүн Sir gives clear verbal confirmation ("Тийм", "Зөвшөөрч байна", "Yes") or rejection ("Үгүй", "Болих", "No", "Cancel").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        decision: { type: Type.STRING, description: 'Must be "approve" or "reject".' },
        spokenPhrase: { type: Type.STRING, description: 'Brief note of what the owner said.' },
      },
      required: ['decision'],
    },
  },
  {
    name: 'navigate_to',
    description: 'Navigates the app interface to a specific screen by voice command.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tab: { type: Type.STRING, description: 'Screen name: core, chat, explore, history, or settings.' },
      },
      required: ['tab'],
    },
  },
  {
    name: 'update_setting',
    description: 'Updates a supported JARVIS setting by voice command.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        setting: {
          type: Type.STRING,
          description: 'Setting key: uiLanguage (mn/en), replyLanguage (mn/en/auto), tempUnit (c/f), clockFormat (24h/12h), searchMode (auto/always/off), explanationLevel (simple/standard/advanced), rememberContext (true/false), liveVoiceName (Charon/Orus/Puck/Fenrir/Zephyr/Kore/Aoede), or cityName.',
        },
        value: { type: Type.STRING, description: 'New setting value.' },
      },
      required: ['setting', 'value'],
    },
  },
  {
    name: 'request_set_timer',
    description: 'Starts a local countdown timer with an audible chime.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        seconds: { type: Type.NUMBER, description: 'Duration in seconds (5 to 86400).' },
        label: { type: Type.STRING, description: 'Short label for the timer.' },
      },
      required: ['seconds'],
    },
  },
  {
    name: 'switch_language',
    description: 'Switches the interface and reply language between Mongolian (mn) and English (en).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        language: { type: Type.STRING, description: '"mn" or "en".' },
      },
      required: ['language'],
    },
  },
  {
    name: 'control_voice_session',
    description: 'Pauses, resumes, or ends the hands-free voice conversation when Тэлмүүн Sir commands it (e.g., "түр зогс" -> pause, "үргэлжлүүл" -> resume, "яриаг дуусга" -> end).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: { type: Type.STRING, description: 'Must be "pause", "resume", or "end".' },
      },
      required: ['action'],
    },
  },
];

function classifyGeminiError(err: unknown): { status: number; message: string; code: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const statusHint = (err as { status?: number })?.status;

  if (/API_KEY_INVALID|invalid api key|PERMISSION_DENIED/i.test(rawMessage) || statusHint === 403) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message: 'The server Gemini API key appears invalid or lacks permission. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMessage) || statusHint === 429) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      message: 'Gemini API rate limit or quota has been reached. Please wait a moment and try again, or upgrade your API key tier in Settings > Secrets.',
    };
  }
  if (/NOT_FOUND/i.test(rawMessage) || statusHint === 404) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: `Configured model (${MODEL_NAME}) was not found by the API endpoint.`,
    };
  }
  if (statusHint === 400 || /INVALID_ARGUMENT/i.test(rawMessage)) {
    return {
      status: 400,
      code: 'INVALID_REQUEST',
      message: 'The request could not be processed by Gemini. Please shorten or rephrase your prompt.',
    };
  }
  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: 'Unable to reach the AI service right now. Please check connectivity and try again.',
  };
}

async function callGeminiWithRetry(fn: () => Promise<any>, retries = 1): Promise<any> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = (err as { status?: number })?.status ?? 0;
      const isTransient = status >= 500 || /ECONNRESET|ETIMEDOUT|fetch failed/i.test(String(err));
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 650 * (attempt + 1)));
    }
  }
  throw lastErr;
}

// Validate image attachment safely
function parseImageAttachment(raw: any): { mimeType: string; data: string } | null {
  if (!raw || typeof raw !== 'object') return null;
  const mimeType = typeof raw.mimeType === 'string' ? raw.mimeType.trim().toLowerCase() : '';
  const data = typeof raw.data === 'string' ? raw.data.trim() : '';
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) return null;
  if (!data || data.length > MAX_IMAGE_BASE64_LEN) return null;
  if (!/^[A-Za-z0-9+/=]+$/.test(data)) return null;
  return { mimeType, data };
}

// Health endpoint (never reveals secret values)
app.get('/api/health', (_req: Request, res: Response) => {
  const geminiConfigured = Boolean(readServerApiKey());
  res.json({
    ok: true,
    geminiConfigured,
    model: MODEL_NAME,
    liveModel: LIVE_MODEL_NAME,
    liveEndpoint: '/api/live',
    liveSupported: true,
    visionSupported: true,
    weatherProvider: 'open-meteo',
    searchTool: 'google_search',
    permittedSites: Object.entries(PERMITTED_WEBSITES).map(([id, info]) => ({
      id,
      label: info.label,
      url: info.url,
    })),
    serverTime: new Date().toISOString(),
  });
});

// Multimodal Chat, Math Image Reader, Mongolian Language & History Grounding endpoint
app.post('/api/chat', async (req: Request, res: Response) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini AI is not configured on the server yet. Set GEMINI_API_KEY in Settings > Secrets to enable AI reasoning and live web search.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const body = req.body ?? {};
    const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';
    const image = parseImageAttachment(body.image);

    if (body.image && !image) {
      res.status(400).json({
        error: 'Unsupported or oversized image. Please upload a PNG, JPEG, WebP, or GIF image under 4 MB.',
        code: 'INVALID_IMAGE',
      });
      return;
    }

    const message = rawMessage || (image ? 'Энэ зурган дээрх бодлого эсвэл текстийг уншиж, алхам алхмаар тайлбарлаж, хариуг шалгаж өгнө үү.' : '');
    if (!message) {
      res.status(400).json({ error: 'Message text or an image is required.', code: 'EMPTY_MESSAGE' });
      return;
    }
    if (message.length > 6000) {
      res.status(400).json({ error: 'Message is too long (maximum 6,000 characters).', code: 'MESSAGE_TOO_LONG' });
      return;
    }

    const language: 'auto' | 'en' | 'mn' =
      body.language === 'en' || body.language === 'auto' ? body.language : 'mn';
    const explanationLevel: 'simple' | 'standard' | 'advanced' =
      body.explanationLevel === 'simple' || body.explanationLevel === 'advanced'
        ? body.explanationLevel
        : 'standard';
    const rememberContext = body.rememberContext !== false;
    const useSearch = Boolean(body.useSearch);
    const cityName = typeof body.cityName === 'string' ? body.cityName.slice(0, 80) : undefined;
    const weatherSummary = typeof body.weatherSummary === 'string' ? body.weatherSummary.slice(0, 200) : undefined;

    // Detect whether deeper reasoning helps (math, history, proofs, image analysis)
    const needsDeepReasoning =
      Boolean(image) ||
      /math|solve|equation|integral|derivative|triangle|geometry|algebra|trig|proof|matrix|бодлого|тэгшитгэл|уламжлал|интеграл|геометр|пифагор|квадрат|логарифм|синус|косинус|түүх|хүннү|сяньби|жужан|чингис|богд хаан|1911|1921|монгол бичиг/i.test(
        message
      );

    const inputSteps: Array<any> = [];
    if (rememberContext) {
      const rawHistory = Array.isArray(body.history) ? body.history.slice(-12) : [];
      for (const item of rawHistory) {
        if (!item || typeof item.content !== 'string') continue;
        const text = item.content.trim().slice(0, 4000);
        if (!text) continue;
        if (item.role === 'user') {
          inputSteps.push({ type: 'user_input', content: [{ type: 'text', text }] });
        } else if (item.role === 'assistant') {
          inputSteps.push({ type: 'model_output', content: [{ type: 'text', text }] });
        }
      }
    }

    const latestUserContent: Array<any> = [];
    if (image) {
      latestUserContent.push({
        type: 'image',
        mime_type: image.mimeType,
        data: image.data,
      });
    }
    latestUserContent.push({ type: 'text', text: message });

    const requestInput =
      inputSteps.length === 0
        ? image
          ? latestUserContent
          : message
        : [...inputSteps, { type: 'user_input', content: latestUserContent }];

    const systemInstruction = buildSystemInstruction(
      language,
      useSearch,
      explanationLevel,
      Boolean(image),
      cityName,
      weatherSummary
    );

    const requestPayload: any = {
      model: MODEL_NAME,
      input: requestInput,
      system_instruction: systemInstruction,
      store: false,
      generation_config: {
        thinking_level: needsDeepReasoning ? 'high' : useSearch ? 'medium' : 'low',
      },
    };

    if (useSearch) {
      requestPayload.tools = [{ type: 'google_search' }];
    }

    const interaction = await callGeminiWithRetry(() => ai.interactions.create(requestPayload));

    const replyText =
      typeof interaction?.output_text === 'string' && interaction.output_text.trim()
        ? interaction.output_text.trim()
        : '';

    const sources = extractCitations(interaction);

    if (!replyText) {
      res.status(502).json({
        error: 'No response text was returned by the AI model. Please try again.',
        code: 'EMPTY_MODEL_OUTPUT',
      });
      return;
    }

    res.json({
      reply: replyText,
      sources,
      searchUsed: useSearch,
      imageAnalyzed: Boolean(image),
      reasoningLevel: needsDeepReasoning ? 'high' : useSearch ? 'medium' : 'low',
      model: MODEL_NAME,
      timestamp: Date.now(),
    });
  } catch (err) {
    console.error('[/api/chat] error:', err instanceof Error ? err.message : err);
    const classified = classifyGeminiError(err);
    res.status(classified.status).json({ error: classified.message, code: classified.code });
  }
});

// Free geocoding via Open-Meteo (no API key required)
app.get('/api/geocode', async (req: Request, res: Response) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 2 || q.length > 80) {
      res.status(400).json({ error: 'Please enter at least 2 characters to search for a city.' });
      return;
    }
    const results = await fetchGeocodedCity(q);
    res.json({ results });
  } catch (err) {
    console.error('[/api/geocode] error:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'Unable to reach city search service right now.' });
  }
});

// Free live weather via Open-Meteo (no API key required)
app.get('/api/weather', async (req: Request, res: Response) => {
  try {
    const latParam = req.query.lat;
    const lonParam = req.query.lon;
    const unitParam = req.query.unit === 'f' ? 'fahrenheit' : 'celsius';
    const cityLabel =
      typeof req.query.city === 'string' && req.query.city.trim()
        ? req.query.city.trim().slice(0, 80)
        : 'Ulaanbaatar, Mongolia';

    const latitude = latParam !== undefined ? Number(latParam) : 47.9188;
    const longitude = lonParam !== undefined ? Number(lonParam) : 106.9176;

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      res.status(400).json({ error: 'Invalid latitude or longitude coordinates.' });
      return;
    }

    const weatherData = await fetchOpenMeteoWeather(latitude, longitude, cityLabel, unitParam);
    res.json(weatherData);
  } catch (err) {
    console.error('[/api/weather] error:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: 'Unable to fetch weather data right now.' });
  }
});

// Check WebSocket origin matches host when browser sends Origin header
function isAllowedWsOrigin(req: http.IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim().toLowerCase();
    const hostHeader = (req.headers.host || '').toLowerCase();
    return originHost === hostHeader || (Boolean(forwardedHost) && originHost === forwardedHost);
  } catch {
    return false;
  }
}

function sendWsJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

interface PendingActionState {
  id: string;
  kind: 'open_website' | 'clear_conversation';
  siteId?: string;
  label: string;
  url?: string;
  description: string;
}

function attachLiveWebSocketServer(server: http.Server) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 256 * 1024,
  });

  server.on('upgrade', (request, socket, head) => {
    const pathname = (() => {
      try {
        return new URL(request.url || '/', 'http://localhost').pathname;
      } catch {
        return '';
      }
    })();

    if (pathname !== '/api/live') {
      return;
    }

    if (!isAllowedWsOrigin(request)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (clientWs) => {
    let liveSession: any = null;
    let closed = false;
    let connecting = false;
    let toolCallsThisSession = 0;

    // Server-authoritative pending confirmation action for verbal or button approval
    let pendingAction: PendingActionState | null = null;

    let sessionConfig = {
      language: 'mn' as 'auto' | 'en' | 'mn',
      explanationLevel: 'standard' as 'simple' | 'standard' | 'advanced',
      voiceName: 'Charon',
      timeZone: 'Asia/Ulaanbaatar',
      cityName: 'Ulaanbaatar, Mongolia',
      latitude: 47.9188,
      longitude: 106.9176,
      tempUnit: 'celsius' as 'celsius' | 'fahrenheit',
    };

    const closeAll = (reason?: string) => {
      if (closed) return;
      closed = true;
      pendingAction = null;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // already closed
        }
        liveSession = null;
      }
      if (reason && clientWs.readyState === WebSocket.OPEN) {
        sendWsJson(clientWs, { type: 'ended', reason });
      }
      if (clientWs.readyState === WebSocket.OPEN || clientWs.readyState === WebSocket.CONNECTING) {
        try {
          clientWs.close();
        } catch {
          // ignore
        }
      }
    };

    const executeToolCall = async (name: string, args: Record<string, any>) => {
      toolCallsThisSession += 1;
      if (toolCallsThisSession > 60) {
        return { error: 'Tool call limit reached for this session.' };
      }

      if (name === 'get_current_datetime') {
        const now = new Date();
        const tz = isValidTimeZone(sessionConfig.timeZone) ? sessionConfig.timeZone : 'UTC';
        return {
          date: now.toLocaleDateString('en-US', {
            timeZone: tz,
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          }),
          time: now.toLocaleTimeString('en-US', {
            timeZone: tz,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
          }),
          timezone: tz,
          iso: now.toISOString(),
        };
      }

      if (name === 'get_weather') {
        try {
          let lat = sessionConfig.latitude;
          let lon = sessionConfig.longitude;
          let label = sessionConfig.cityName;

          if (typeof args.city === 'string' && args.city.trim().length >= 2) {
            const matches = await fetchGeocodedCity(args.city.trim());
            if (matches.length > 0 && Number.isFinite(matches[0].latitude) && Number.isFinite(matches[0].longitude)) {
              lat = matches[0].latitude;
              lon = matches[0].longitude;
              label = `${matches[0].name}${matches[0].country ? `, ${matches[0].country}` : ''}`;
            } else {
              return { error: `Could not find location "${args.city.trim()}".` };
            }
          }

          const weather = await fetchOpenMeteoWeather(lat, lon, label, sessionConfig.tempUnit);
          sendWsJson(clientWs, { type: 'weather_update', weather });
          return {
            city: weather.city,
            temperature: `${Math.round(weather.current.temperature)}°${weather.unit}`,
            feelsLike: `${Math.round(weather.current.feelsLike)}°${weather.unit}`,
            condition: weather.condition,
            humidity: `${weather.current.humidity}%`,
            wind: `${Math.round(weather.current.windSpeed)} ${weather.windUnit}`,
            todayHigh: `${Math.round(weather.today.high)}°${weather.unit}`,
            todayLow: `${Math.round(weather.today.low)}°${weather.unit}`,
            forecast: weather.forecast.map((d: any) => ({
              date: d.date,
              condition: d.condition,
              high: `${Math.round(d.high)}°${weather.unit}`,
              low: `${Math.round(d.low)}°${weather.unit}`,
            })),
            source: 'Open-Meteo (live)',
          };
        } catch (err) {
          return { error: err instanceof Error ? err.message : 'Unable to fetch live weather right now.' };
        }
      }

      if (name === 'search_web') {
        const query = typeof args.query === 'string' ? args.query.trim().slice(0, 300) : '';
        if (!query) return { error: 'A non-empty search query is required.' };
        const ai = getGeminiClient();
        if (!ai) return { error: 'Gemini search is not configured on the server.' };

        try {
          const interaction = await callGeminiWithRetry(() =>
            ai.interactions.create({
              model: MODEL_NAME,
              input: `Search the web and give an accurate, factual summary (3–6 sentences) with key numbers/dates for: ${query}`,
              tools: [{ type: 'google_search' }],
              store: false,
              generation_config: { thinking_level: 'medium' },
            })
          );
          const summary =
            typeof interaction?.output_text === 'string' && interaction.output_text.trim()
              ? interaction.output_text.trim()
              : 'No summary returned.';
          const sources = extractCitations(interaction);
          sendWsJson(clientWs, { type: 'search_sources', query, sources });
          return {
            query,
            summary,
            sourceCount: sources.length,
            sources: sources.slice(0, 6).map((s) => ({ title: s.title, url: s.url })),
          };
        } catch (err) {
          return { error: classifyGeminiError(err).message };
        }
      }

      if (name === 'solve_math_problem') {
        const problem = typeof args.problem === 'string' ? args.problem.trim().slice(0, 1200) : '';
        if (!problem) return { error: 'Math problem text is required.' };
        const level =
          args.level === 'simple' || args.level === 'advanced' ? args.level : sessionConfig.explanationLevel;
        const ai = getGeminiClient();
        if (!ai) return { error: 'Gemini AI is not configured on the server.' };

        try {
          const interaction = await callGeminiWithRetry(() =>
            ai.interactions.create({
              model: MODEL_NAME,
              system_instruction: `You are a rigorous mathematics tutor for Тэлмүүн Sir. Solve the problem step-by-step using ${
                sessionConfig.language === 'en' ? 'English' : 'Mongolian (Cyrillic) with standard math notation'
              }. ${formatExplanationLevel(level)} Always explain WHY each formula works, and independently VERIFY your final answer before outputting it.`,
              input: `Solve and verify: ${problem}`,
              store: false,
              generation_config: { thinking_level: 'high' },
            })
          );
          const solution =
            typeof interaction?.output_text === 'string' && interaction.output_text.trim()
              ? interaction.output_text.trim()
              : 'No solution returned.';

          // Forward full written derivation to the live transcript card so equations are readable on screen!
          sendWsJson(clientWs, {
            type: 'verified_note',
            kind: 'math',
            title: problem.slice(0, 80),
            content: solution,
          });
          return {
            problem,
            verifiedSolution: solution.slice(0, 2000),
            note: 'The full step-by-step derivation is also displayed on Тэлмүүн Sir\'s screen. Give a clear, natural spoken walkthrough and state the verified final answer.',
          };
        } catch (err) {
          return { error: classifyGeminiError(err).message };
        }
      }

      if (name === 'research_mongolian_history') {
        const query = typeof args.query === 'string' ? args.query.trim().slice(0, 400) : '';
        if (!query) return { error: 'Historical query is required.' };
        const ai = getGeminiClient();
        if (!ai) return { error: 'Gemini AI is not configured on the server.' };

        try {
          const interaction = await callGeminiWithRetry(() =>
            ai.interactions.create({
              model: MODEL_NAME,
              system_instruction: `You are an expert historian of Mongolia serving Тэлмүүн Sir (Xiongnu, Xianbei, Rouran, Turkic, Mongol Empire, Genghis Khan, Bogd Khan, 1911 independence, 1921 revolution, modern Mongolia). Respond in ${
                sessionConfig.language === 'en' ? 'English' : 'Mongolian (Cyrillic)'
              }. Clearly separate verified historical consensus from legends, folklore, or disputed claims. Use grounded search sources and never invent dates.`,
              input: query,
              tools: [{ type: 'google_search' }],
              store: false,
              generation_config: { thinking_level: 'high' },
            })
          );
          const answer =
            typeof interaction?.output_text === 'string' && interaction.output_text.trim()
              ? interaction.output_text.trim()
              : 'No historical summary returned.';
          const sources = extractCitations(interaction);
          sendWsJson(clientWs, { type: 'search_sources', query, sources });
          sendWsJson(clientWs, {
            type: 'verified_note',
            kind: 'history',
            title: query.slice(0, 80),
            content: answer,
            sources,
          });
          return {
            query,
            summary: answer.slice(0, 1800),
            sourceCount: sources.length,
            note: 'Detailed notes and verified sources are displayed on screen.',
          };
        } catch (err) {
          return { error: classifyGeminiError(err).message };
        }
      }

      if (name === 'analyze_mongolian_language') {
        const text = typeof args.text === 'string' ? args.text.trim().slice(0, 1200) : '';
        const task = typeof args.task === 'string' ? args.task.trim().slice(0, 120) : 'explain';
        if (!text) return { error: 'Text is required for language analysis.' };
        const ai = getGeminiClient();
        if (!ai) return { error: 'Gemini AI is not configured on the server.' };

        try {
          const interaction = await callGeminiWithRetry(() =>
            ai.interactions.create({
              model: MODEL_NAME,
              system_instruction: `You are a master Mongolian linguist and translator serving Тэлмүүн Sir. Handle Cyrillic Mongolian, Latin transliteration, grammar, spelling (зөв бичих дүрэм), punctuation, natural MN↔EN translation, and traditional Mongolian script context honestly. Give crisp examples.`,
              input: `Task: ${task}\nText: ${text}`,
              store: false,
              generation_config: { thinking_level: 'medium' },
            })
          );
          const result =
            typeof interaction?.output_text === 'string' && interaction.output_text.trim()
              ? interaction.output_text.trim()
              : 'No analysis returned.';
          sendWsJson(clientWs, {
            type: 'verified_note',
            kind: 'language',
            title: `${task}: ${text.slice(0, 48)}`,
            content: result,
          });
          return { result: result.slice(0, 1600) };
        } catch (err) {
          return { error: classifyGeminiError(err).message };
        }
      }

      if (name === 'request_open_website') {
        const rawSite = typeof args.site === 'string' ? args.site.trim().toLowerCase() : '';
        const cleanedKey = rawSite.replace(/^https?:\/\/(www\.)?/, '').split('.')[0].split('/')[0];
        const siteEntry = PERMITTED_WEBSITES[cleanedKey] || PERMITTED_WEBSITES[rawSite];

        if (!siteEntry) {
          return {
            error: `Website "${rawSite}" is not in the permitted websites allowlist. Permitted sites: ${Object.values(
              PERMITTED_WEBSITES
            )
              .map((s) => s.label)
              .join(', ')}.`,
          };
        }

        const action: PendingActionState = {
          id: `act_${crypto.randomBytes(6).toString('hex')}`,
          kind: 'open_website',
          siteId: cleanedKey,
          label: siteEntry.label,
          url: siteEntry.url,
          description: siteEntry.description,
        };
        pendingAction = action;
        sendWsJson(clientWs, { type: 'confirmation_required', action });

        return {
          status: 'awaiting_confirmation',
          site: siteEntry.label,
          url: siteEntry.url,
          message: `Pending confirmation created for opening ${siteEntry.label}. Clearly state your intention to Тэлмүүн Sir and WAIT for "Тийм"/"Зөвшөөрч байна" (approve) or "Үгүй"/"Болих" (reject), then call resolve_pending_action.`,
        };
      }

      if (name === 'request_clear_conversation') {
        const action: PendingActionState = {
          id: `act_${crypto.randomBytes(6).toString('hex')}`,
          kind: 'clear_conversation',
          label: 'Ярианы түүх цэвэрлэх / Clear conversation history',
          description: 'This will remove saved messages from your current browser session.',
        };
        pendingAction = action;
        sendWsJson(clientWs, { type: 'confirmation_required', action });

        return {
          status: 'awaiting_confirmation',
          message: 'Pending confirmation created for clearing chat history. Explain what will be deleted and wait for verbal confirmation ("Тийм"/"Зөвшөөрч байна") or rejection ("Үгүй"/"Болих"), then call resolve_pending_action.',
        };
      }

      if (name === 'resolve_pending_action') {
        if (!pendingAction) {
          return { status: 'no_pending_action', message: 'There is no action currently awaiting confirmation.' };
        }
        const decisionRaw = typeof args.decision === 'string' ? args.decision.toLowerCase().trim() : '';
        const approved =
          decisionRaw === 'approve' ||
          decisionRaw === 'approved' ||
          decisionRaw === 'confirm' ||
          decisionRaw === 'yes';

        const resolved = pendingAction;
        pendingAction = null;

        sendWsJson(clientWs, {
          type: 'confirmation_resolved',
          action: resolved,
          approved,
          source: 'voice',
        });

        if (approved && resolved.kind === 'open_website') {
          return {
            status: 'approved_ready_to_launch',
            site: resolved.label,
            url: resolved.url,
            message: `${resolved.label} approved verbally. Let Тэлмүүн Sir know that due to browser/iOS security rules, the highlighted launch button is ready on screen for a single tap.`,
          };
        }
        if (approved && resolved.kind === 'clear_conversation') {
          return {
            status: 'approved_executed',
            message: 'Conversation history cleared per Тэлмүүн Sir\'s verbal confirmation.',
          };
        }
        return {
          status: 'rejected_cancelled',
          action: resolved.label,
          message: `Action "${resolved.label}" cancelled per Тэлмүүн Sir's command.`,
        };
      }

      if (name === 'navigate_to') {
        const tab = typeof args.tab === 'string' ? args.tab.trim().toLowerCase() : '';
        if (!ALLOWED_NAV_TABS.has(tab)) {
          return { error: `Unsupported screen "${tab}". Valid screens: core, chat, explore, history, settings.` };
        }
        sendWsJson(clientWs, { type: 'navigate', tab });
        return { status: 'navigated', tab };
      }

      if (name === 'update_setting') {
        const key = typeof args.setting === 'string' ? args.setting.trim() : '';
        const rawVal = typeof args.value === 'string' ? args.value.trim() : '';
        const lowerVal = rawVal.toLowerCase();

        if (key === 'uiLanguage' && (lowerVal === 'mn' || lowerVal === 'en')) {
          sessionConfig.language = lowerVal;
          sendWsJson(clientWs, { type: 'update_setting', patch: { uiLanguage: lowerVal } });
          return { status: 'updated', setting: key, value: lowerVal };
        }
        if (key === 'replyLanguage' && (lowerVal === 'mn' || lowerVal === 'en' || lowerVal === 'auto')) {
          sessionConfig.language = lowerVal;
          sendWsJson(clientWs, { type: 'update_setting', patch: { replyLanguage: lowerVal } });
          return { status: 'updated', setting: key, value: lowerVal };
        }
        if (key === 'tempUnit' && (lowerVal === 'c' || lowerVal === 'f')) {
          sessionConfig.tempUnit = lowerVal === 'f' ? 'fahrenheit' : 'celsius';
          sendWsJson(clientWs, { type: 'update_setting', patch: { tempUnit: lowerVal } });
          return { status: 'updated', setting: key, value: lowerVal };
        }
        if (key === 'clockFormat' && (lowerVal === '24h' || lowerVal === '12h')) {
          sendWsJson(clientWs, { type: 'update_setting', patch: { clockFormat: lowerVal } });
          return { status: 'updated', setting: key, value: lowerVal };
        }
        if (key === 'searchMode' && (lowerVal === 'auto' || lowerVal === 'always' || lowerVal === 'off')) {
          sendWsJson(clientWs, { type: 'update_setting', patch: { searchMode: lowerVal } });
          return { status: 'updated', setting: key, value: lowerVal };
        }
        if (key === 'explanationLevel' && (lowerVal === 'simple' || lowerVal === 'standard' || lowerVal === 'advanced')) {
          sessionConfig.explanationLevel = lowerVal;
          sendWsJson(clientWs, { type: 'update_setting', patch: { explanationLevel: lowerVal } });
          return { status: 'updated', setting: key, value: lowerVal };
        }
        if (key === 'rememberContext' && (lowerVal === 'true' || lowerVal === 'false')) {
          const boolVal = lowerVal === 'true';
          sendWsJson(clientWs, { type: 'update_setting', patch: { rememberContext: boolVal } });
          return { status: 'updated', setting: key, value: boolVal };
        }
        if (key === 'liveVoiceName' && ALLOWED_LIVE_VOICES.has(rawVal)) {
          sessionConfig.voiceName = rawVal;
          sendWsJson(clientWs, { type: 'update_setting', patch: { liveVoiceName: rawVal } });
          return {
            status: 'updated',
            setting: key,
            value: rawVal,
            note: 'Voice persona updated and will take effect on the next conversation session.',
          };
        }
        if (key === 'cityName' && rawVal.length >= 2) {
          const matches = await fetchGeocodedCity(rawVal);
          if (matches.length === 0) return { error: `City "${rawVal}" not found.` };
          const c = matches[0];
          const label = `${c.name}${c.country ? `, ${c.country}` : ''}`;
          sessionConfig.cityName = label;
          sessionConfig.latitude = c.latitude;
          sessionConfig.longitude = c.longitude;
          sendWsJson(clientWs, {
            type: 'update_setting',
            patch: { cityName: label, latitude: c.latitude, longitude: c.longitude },
          });
          return { status: 'updated', setting: key, value: label };
        }
        return { error: `Unsupported setting "${key}" or invalid value "${rawVal}".` };
      }

      if (name === 'request_set_timer') {
        const seconds = Math.round(Number(args.seconds));
        if (!Number.isFinite(seconds) || seconds < 5 || seconds > 86400) {
          return { error: 'Timer duration must be between 5 seconds and 24 hours (86400 seconds).' };
        }
        const label =
          typeof args.label === 'string' && args.label.trim()
            ? args.label.trim().slice(0, 60)
            : `${seconds}s timer`;
        sendWsJson(clientWs, { type: 'start_timer', seconds, label });
        return { status: 'started', seconds, label };
      }

      if (name === 'switch_language') {
        const lang = typeof args.language === 'string' && args.language.toLowerCase().startsWith('e') ? 'en' : 'mn';
        sessionConfig.language = lang;
        sendWsJson(clientWs, { type: 'switch_language', language: lang });
        return { status: 'switched', language: lang };
      }

      if (name === 'control_voice_session') {
        const actionRaw = typeof args.action === 'string' ? args.action.trim().toLowerCase() : '';
        if (actionRaw === 'pause' || actionRaw === 'stop' || actionRaw === 'hold') {
          sendWsJson(clientWs, { type: 'session_control', action: 'pause' });
          return {
            status: 'pausing',
            note: 'Microphone will pause immediately. Note honestly that resuming from pause requires tapping Resume Conversation on screen for privacy.',
          };
        }
        if (actionRaw === 'resume' || actionRaw === 'continue') {
          sendWsJson(clientWs, { type: 'session_control', action: 'resume' });
          return { status: 'resumed' };
        }
        if (actionRaw === 'end' || actionRaw === 'finish' || actionRaw === 'close') {
          sendWsJson(clientWs, { type: 'session_control', action: 'end' });
          return { status: 'ending_session' };
        }
        return { error: `Unsupported session action "${actionRaw}". Use pause, resume, or end.` };
      }

      return { error: `Unknown function: ${name}` };
    };

    clientWs.on('message', async (rawData) => {
      if (closed) return;
      let msg: any;
      try {
        msg = JSON.parse(rawData.toString());
      } catch {
        sendWsJson(clientWs, { type: 'error', code: 'BAD_JSON', message: 'Invalid message payload.' });
        return;
      }

      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'start') {
        if (liveSession || connecting) return;
        connecting = true;

        const liveAi = getLiveGeminiClient();
        if (!liveAi) {
          connecting = false;
          sendWsJson(clientWs, {
            type: 'error',
            code: 'MISSING_API_KEY',
            message: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable JARVIS 2.0 Live Voice.',
          });
          return;
        }

        if (msg.language === 'en' || msg.language === 'mn' || msg.language === 'auto') {
          sessionConfig.language = msg.language;
        }
        if (
          msg.explanationLevel === 'simple' ||
          msg.explanationLevel === 'standard' ||
          msg.explanationLevel === 'advanced'
        ) {
          sessionConfig.explanationLevel = msg.explanationLevel;
        }
        if (typeof msg.voiceName === 'string' && ALLOWED_LIVE_VOICES.has(msg.voiceName)) {
          sessionConfig.voiceName = msg.voiceName;
        }
        if (isValidTimeZone(msg.timeZone)) {
          sessionConfig.timeZone = msg.timeZone.trim();
        }
        if (typeof msg.cityName === 'string' && msg.cityName.trim()) {
          sessionConfig.cityName = msg.cityName.trim().slice(0, 80);
        }
        if (
          Number.isFinite(Number(msg.latitude)) &&
          Number.isFinite(Number(msg.longitude)) &&
          Math.abs(Number(msg.latitude)) <= 90 &&
          Math.abs(Number(msg.longitude)) <= 180
        ) {
          sessionConfig.latitude = Number(msg.latitude);
          sessionConfig.longitude = Number(msg.longitude);
        }
        sessionConfig.tempUnit = msg.tempUnit === 'f' ? 'fahrenheit' : 'celsius';

        sendWsJson(clientWs, { type: 'status', status: 'connecting' });

        try {
          const session = await liveAi.live.connect({
            model: LIVE_MODEL_NAME,
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: sessionConfig.voiceName },
                },
              },
              systemInstruction: buildLiveSystemInstruction(
                sessionConfig.language,
                sessionConfig.explanationLevel,
                sessionConfig.timeZone,
                sessionConfig.cityName
              ),
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              realtimeInputConfig: {
                automaticActivityDetection: {
                  disabled: false,
                  prefixPaddingMs: 250,
                  silenceDurationMs: 650,
                },
              },
              tools: [{ functionDeclarations: LIVE_TOOL_DECLARATIONS }],
            },
            callbacks: {
              onopen: () => {
                // Ready is emitted only after live.connect() resolves and liveSession is assigned.
              },
              onmessage: async (message: LiveServerMessage) => {
                if (closed) return;
                const serverContent = message.serverContent;

                if (serverContent?.inputTranscription?.text) {
                  sendWsJson(clientWs, {
                    type: 'input_transcript',
                    text: serverContent.inputTranscription.text,
                  });
                }

                if (serverContent?.outputTranscription?.text) {
                  sendWsJson(clientWs, {
                    type: 'output_transcript',
                    text: serverContent.outputTranscription.text,
                  });
                }

                for (const part of serverContent?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendWsJson(clientWs, {
                      type: 'audio',
                      data: part.inlineData.data,
                      mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                    });
                  }
                }

                if (serverContent?.interrupted) {
                  sendWsJson(clientWs, { type: 'interrupted' });
                }

                if (serverContent?.turnComplete) {
                  sendWsJson(clientWs, { type: 'turn_complete' });
                }

                const calls = message.toolCall?.functionCalls ?? [];
                if (calls.length > 0 && liveSession) {
                  for (const call of calls) {
                    const callId = call.id || `call_${Date.now()}`;
                    const callName = call.name || 'unknown';
                    const callArgs = (call.args && typeof call.args === 'object' ? call.args : {}) as Record<string, any>;

                    sendWsJson(clientWs, {
                      type: 'tool_start',
                      id: callId,
                      name: callName,
                      args: callArgs,
                    });

                    const result = await executeToolCall(callName, callArgs);

                    if (closed || !liveSession) return;

                    sendWsJson(clientWs, {
                      type: 'tool_end',
                      id: callId,
                      name: callName,
                      ok: !('error' in result),
                    });

                    try {
                      liveSession.sendToolResponse({
                        functionResponses: [{ id: callId, name: callName, response: result }],
                      });
                    } catch (err) {
                      console.error('[/api/live] sendToolResponse error:', err instanceof Error ? err.message : err);
                    }
                  }
                }
              },
              onerror: (err: any) => {
                if (closed) return;
                const rawMsg = err?.message || String(err || 'Gemini Live connection error');
                console.error('[/api/live] Gemini Live error:', rawMsg);
                const classified = classifyGeminiError(rawMsg);
                sendWsJson(clientWs, {
                  type: 'error',
                  code: classified.code,
                  message: classified.message,
                });
              },
              onclose: (event: any) => {
                if (closed) return;
                const reasonText =
                  event?.reason && String(event.reason).trim()
                    ? String(event.reason).trim()
                    : 'Live session closed.';
                const code = typeof event?.code === 'number' ? event.code : 1000;
                if (code !== 1000 && code !== 1001) {
                  console.error(`[/api/live] upstream closed (${code}): ${reasonText}`);
                  sendWsJson(clientWs, {
                    type: 'error',
                    code: `WS_${code}`,
                    message: reasonText,
                  });
                }
                closeAll(reasonText);
              },
            },
          });

          if (closed) {
            try {
              session.close();
            } catch {
              // ignore
            }
            return;
          }

          liveSession = session;
          connecting = false;
          sendWsJson(clientWs, {
            type: 'ready',
            model: LIVE_MODEL_NAME,
            voiceName: sessionConfig.voiceName,
            language: sessionConfig.language,
          });
        } catch (err) {
          connecting = false;
          console.error('[/api/live] connect error:', err instanceof Error ? err.message : err);
          const classified = classifyGeminiError(err);
          sendWsJson(clientWs, {
            type: 'error',
            code: classified.code,
            message: classified.message,
          });
          closeAll('Failed to connect to Gemini Live API.');
        }
        return;
      }

      if (msg.type === 'audio') {
        if (!liveSession || typeof msg.data !== 'string' || !msg.data || msg.data.length > 180000) return;
        try {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } catch (err) {
          console.error('[/api/live] send audio error:', err instanceof Error ? err.message : err);
        }
        return;
      }

      if (msg.type === 'audio_stream_end') {
        if (!liveSession) return;
        try {
          liveSession.sendRealtimeInput({ audioStreamEnd: true });
        } catch {
          // ignore
        }
        return;
      }

      if (msg.type === 'text') {
        if (!liveSession || typeof msg.text !== 'string') return;
        const clean = msg.text.trim().slice(0, 2000);
        if (!clean) return;
        try {
          liveSession.sendRealtimeInput({ text: clean });
        } catch (err) {
          console.error('[/api/live] send text error:', err instanceof Error ? err.message : err);
        }
        return;
      }

      if (msg.type === 'confirm_response') {
        if (!liveSession) return;
        const label = typeof msg.label === 'string' ? msg.label.slice(0, 80) : 'the action';
        const confirmed = Boolean(msg.confirmed);
        // Keep server-side pending state in sync with button clicks
        if (pendingAction && (!msg.actionId || pendingAction.id === msg.actionId)) {
          pendingAction = null;
        }
        try {
          liveSession.sendRealtimeInput({
            text: confirmed
              ? `[System note: Тэлмүүн Sir confirmed "${label}" on screen.]`
              : `[System note: Тэлмүүн Sir cancelled "${label}" on screen.]`,
          });
        } catch {
          // ignore
        }
        return;
      }

      if (msg.type === 'end') {
        closeAll('Session ended by user.');
      }
    });

    clientWs.on('close', () => {
      closeAll();
    });

    clientWs.on('error', () => {
      closeAll();
    });
  });
}

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 injects an HMR WebSocket transport pointing at port 24678 even when hmr/ws are false,
    // which causes "@vite/client:234:39 WebSocket closed without opened." behind HTTPS proxies.
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code.replace(
          'await wsTransport.connect(handlers);',
          'return;'
        ).replace(
          'await wsTransport.disconnect();',
          'return;'
        ).replace(
          'wsTransport.send(data);',
          'return;'
        );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found.' });
        return;
      }
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(500).send('Application build not found.');
      }
    });
  }

  const server = http.createServer(app);
  attachLiveWebSocketServer(server);

  server.listen(PORT, HOST, () => {
    console.log(`J.A.R.V.I.S. 2.0 server running at http://${HOST}:${PORT} (${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
