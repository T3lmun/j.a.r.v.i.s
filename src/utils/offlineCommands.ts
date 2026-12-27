import { OWNER_NAME, SOCIAL_SHORTCUTS, getWmoLabel } from '../data/i18n';
import type { ClockFormat, ShortcutAction, UiLanguage, WeatherData } from '../types/jarvis';

export interface OfflineCommandResult {
  reply: string;
  shortcutAction?: ShortcutAction;
  createTimer?: { label: string; seconds: number };
  switchUiLanguage?: UiLanguage;
  clearConversation?: boolean;
}

// Safe recursive-descent arithmetic evaluator (no eval / Function)
function safeEvaluateMath(expr: string): number | null {
  const cleaned = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '').trim();
  if (!/^[0-9+\-*/().\s^%]+$/.test(cleaned)) return null;
  if (!/\d/.test(cleaned)) return null;

  let pos = 0;
  const peek = () => cleaned[pos];
  const skipWs = () => {
    while (pos < cleaned.length && cleaned[pos] === ' ') pos++;
  };

  function parseExpression(): number {
    let left = parseTerm();
    while (true) {
      skipWs();
      const ch = peek();
      if (ch === '+') {
        pos++;
        left += parseTerm();
      } else if (ch === '-') {
        pos++;
        left -= parseTerm();
      } else {
        break;
      }
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (true) {
      skipWs();
      const ch = peek();
      if (ch === '*') {
        pos++;
        left *= parsePower();
      } else if (ch === '/') {
        pos++;
        const rhs = parsePower();
        if (rhs === 0) throw new Error('Division by zero');
        left /= rhs;
      } else if (ch === '%') {
        pos++;
        const rhs = parsePower();
        if (rhs === 0) throw new Error('Modulo by zero');
        left %= rhs;
      } else {
        break;
      }
    }
    return left;
  }

  function parsePower(): number {
    let base = parseUnary();
    skipWs();
    if (peek() === '^') {
      pos++;
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    skipWs();
    if (peek() === '+') {
      pos++;
      return parseUnary();
    }
    if (peek() === '-') {
      pos++;
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    skipWs();
    if (peek() === '(') {
      pos++;
      const val = parseExpression();
      skipWs();
      if (peek() !== ')') throw new Error('Unmatched parenthesis');
      pos++;
      return val;
    }
    const start = pos;
    let seenDot = false;
    while (pos < cleaned.length) {
      const ch = cleaned[pos];
      if (ch >= '0' && ch <= '9') {
        pos++;
      } else if (ch === '.' && !seenDot) {
        seenDot = true;
        pos++;
      } else {
        break;
      }
    }
    if (pos === start) throw new Error('Expected number');
    const num = Number(cleaned.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('Invalid number');
    return num;
  }

  try {
    const result = parseExpression();
    skipWs();
    if (pos !== cleaned.length || !Number.isFinite(result)) return null;
    return result;
  } catch {
    return null;
  }
}

export function shouldAutoUseSearch(input: string): boolean {
  const lower = input.toLowerCase();
  return /\b(latest|today|yesterday|news|current|score|standings|winner|won|price|stock|bitcoin|release|launched|2025|2026|2027|who is|update|search|look up|find online|now|breaking)\b|сүүлийн үеийн|өнөөдрийн|мэдээ|үнэ|оноо|ялагч|хайж|хайгаад|одоо|шинэ мэдээ|хэн бэ/i.test(
    lower
  );
}

export function processOfflineCommand(
  rawInput: string,
  options: {
    uiLanguage: UiLanguage;
    clockFormat: ClockFormat;
    weather: WeatherData | null;
    isOnline: boolean;
  }
): OfflineCommandResult | null {
  const trimmed = rawInput.trim();
  const lower = trimmed.toLowerCase();
  const isMn = options.uiLanguage === 'mn' || /[а-яөүё]/i.test(trimmed);

  // 1. Time / Clock command
  if (
    /^(what('?s| is) the time|time|clock|current time|show time|цаг|хэд болж байна|одоо хэдэн цаг|цаг хэд)$/i.test(
      lower.replace(/[?!.]/g, '')
    )
  ) {
    const now = new Date();
    const timeStr = now.toLocaleTimeString(isMn ? 'mn-MN' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: options.clockFormat === '12h',
    });
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return {
      reply: isMn
        ? `${OWNER_NAME}, одоогийн орон нутгийн цаг **${timeStr}** (${tz}).`
        : `The current local time is **${timeStr}** (${tz}), ${OWNER_NAME}.`,
    };
  }

  // 2. Date / Day command
  if (
    /^(what('?s| is) (the )?date|date|today|what day is (it|today)|огноо|өнөөдөр ямар өдөр|өнөөдрийн огноо)$/i.test(
      lower.replace(/[?!.]/g, '')
    )
  ) {
    const now = new Date();
    const dateStr = now.toLocaleDateString(isMn ? 'mn-MN' : 'en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    return {
      reply: isMn
        ? `${OWNER_NAME}, өнөөдөр **${dateStr}**.`
        : `Today is **${dateStr}**, ${OWNER_NAME}.`,
    };
  }

  // 3. Cached Weather command (when offline or asking "weather")
  if (
    /^(weather|current weather|forecast|цаг агаар|өнөөдрийн цаг агаар)$/i.test(lower.replace(/[?!.]/g, '')) &&
    options.weather
  ) {
    const w = options.weather;
    const cond = getWmoLabel(w.current.weatherCode, isMn ? 'mn' : 'en');
    const ageMin = Math.max(0, Math.round((Date.now() - w.fetchedAt) / 60000));
    if (isMn) {
      return {
        reply: `${OWNER_NAME}, **${w.city}** хотод одоогоор **${Math.round(w.current.temperature)}°${w.unit}** (${cond}).\n- Мэдрэгдэх: ${Math.round(w.current.feelsLike)}°${w.unit}\n- Чийгшил: ${w.current.humidity}%\n- Салхи: ${w.current.windSpeed} ${w.windUnit}\n- ${ageMin === 0 ? 'Саяхан шинэчилсэн' : `${ageMin} минутын өмнө хадгалсан`}`,
      };
    }
    return {
      reply: `In **${w.city}**, it is **${Math.round(w.current.temperature)}°${w.unit}** (${cond}), ${OWNER_NAME}.\n- Feels like: ${Math.round(w.current.feelsLike)}°${w.unit}\n- Humidity: ${w.current.humidity}%\n- Wind: ${w.current.windSpeed} ${w.windUnit}\n- Updated: ${ageMin === 0 ? 'just now' : `${ageMin} min ago`}`,
    };
  }

  // 4. Open website shortcuts
  for (const sc of SOCIAL_SHORTCUTS) {
    const openRegex = new RegExp(`^(open|launch|go to)\\s+${sc.id}$|^${sc.id}\\s+(нээ|нээх|руу ор)$|^${sc.id}$`, 'i');
    if (openRegex.test(lower.replace(/[?!.]/g, ''))) {
      return {
        reply: isMn
          ? `${OWNER_NAME}, **${sc.label}** холбоосыг бэлдлээ. Доорх товч дээр дарж нээнэ үү.`
          : `Ready to open **${sc.label}**, ${OWNER_NAME}. Tap the launch button below.`,
        shortcutAction: { id: sc.id, label: sc.label, url: sc.url },
      };
    }
  }

  // 5. Local timer command
  const timerEnMatch = lower.match(/^(?:set (?:a )?)?timer\s+(?:for\s+)?(\d+(?:\.\d+)?)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours)\b/);
  const timerMnMatch = lower.match(/^(\d+(?:\.\d+)?)\s*(секунд|сек|минут|мин|цаг)(?:ийн|ын)?\s*(?:сэрүүлэг|таймер|хугацаа)/);
  if (timerEnMatch || timerMnMatch) {
    const amount = Number((timerEnMatch ?? timerMnMatch)![1]);
    const unitRaw = (timerEnMatch ?? timerMnMatch)![2];
    let seconds = amount;
    if (/^(m|min|mins|minute|minutes|минут|мин)/i.test(unitRaw)) seconds = amount * 60;
    else if (/^(h|hr|hrs|hour|hours|цаг)/i.test(unitRaw)) seconds = amount * 3600;
    seconds = Math.round(seconds);

    if (seconds > 0 && seconds <= 86400) {
      const label = isMn ? `${amount} ${unitRaw} таймер` : `${amount} ${unitRaw} timer`;
      return {
        reply: isMn
          ? `${OWNER_NAME}, **${label}** эхлүүллээ. Хугацаа дуусахад дуут дохио өгнө.`
          : `Started a **${label}**, ${OWNER_NAME}. I will alert you locally when time is up.`,
        createTimer: { label, seconds },
      };
    }
  }

  // 6. Language switch commands
  if (/^(switch to mongolian|speak mongolian|монгол хэл|монгол руу)$/i.test(lower.replace(/[?!.]/g, ''))) {
    return {
      reply: `Ойлголоо, ${OWNER_NAME}. Интерфейсийг монгол хэл рүү шилжүүллээ.`,
      switchUiLanguage: 'mn',
    };
  }
  if (/^(switch to english|speak english|англи хэл|англи руу)$/i.test(lower.replace(/[?!.]/g, ''))) {
    return {
      reply: `Understood, ${OWNER_NAME}. Interface switched to English.`,
      switchUiLanguage: 'en',
    };
  }

  // 7. Clear conversation command
  if (/^(clear chat|reset chat|new chat|чат цэвэрлэ|шинэ чат)$/i.test(lower.replace(/[?!.]/g, ''))) {
    return {
      reply: isMn ? `Шинэ яриа эхлүүллээ, ${OWNER_NAME}.` : `Starting a fresh conversation, ${OWNER_NAME}.`,
      clearConversation: true,
    };
  }

  // 8. Unit conversions
  const convMatch = lower.match(/^(-?\d+(?:\.\d+)?)\s*(c|celsius|f|fahrenheit|km|mi|miles|kg|lb|lbs)\s+(?:to|in|->)\s*(c|celsius|f|fahrenheit|km|mi|miles|kg|lb|lbs)$/);
  if (convMatch) {
    const val = Number(convMatch[1]);
    const from = convMatch[2];
    const to = convMatch[3];
    let result: string | null = null;

    if (/^c/.test(from) && /^f/.test(to)) result = `${((val * 9) / 5 + 32).toFixed(2)} °F`;
    else if (/^f/.test(from) && /^c/.test(to)) result = `${(((val - 32) * 5) / 9).toFixed(2)} °C`;
    else if (from === 'km' && /^mi/.test(to)) result = `${(val * 0.621371).toFixed(2)} mi`;
    else if (/^mi/.test(from) && to === 'km') result = `${(val / 0.621371).toFixed(2)} km`;
    else if (from === 'kg' && /^lb/.test(to)) result = `${(val * 2.20462).toFixed(2)} lb`;
    else if (/^lb/.test(from) && to === 'kg') result = `${(val / 2.20462).toFixed(2)} kg`;

    if (result) {
      return {
        reply: isMn
          ? `${OWNER_NAME}, **${val} ${from.toUpperCase()} = ${result}**.`
          : `**${val} ${from.toUpperCase()} = ${result}**, ${OWNER_NAME}.`,
      };
    }
  }

  // 9. Safe math calculator ("calc 25 * 4" or bare expression "128 / 4")
  const calcPrefix = trimmed.match(/^(?:calc|calculate|math|бод|тооцоол)\s+(.+)$/i);
  const candidateExpr = calcPrefix ? calcPrefix[1] : /^[0-9().\s+\-*/×÷^%]+$/.test(trimmed) && /[+\-*/×÷^%]/.test(trimmed) ? trimmed : null;
  if (candidateExpr) {
    const val = safeEvaluateMath(candidateExpr);
    if (val !== null) {
      const formatted = Number.isInteger(val) ? String(val) : String(Number(val.toFixed(6)));
      return {
        reply: isMn
          ? `${OWNER_NAME}, \`${candidateExpr.trim()}\` = **${formatted}**`
          : `\`${candidateExpr.trim()}\` = **${formatted}**, ${OWNER_NAME}.`,
      };
    }
  }

  // 10. Help / Commands list
  if (/^(help|commands|offline commands|тусламж|командууд)$/i.test(lower.replace(/[?!.]/g, ''))) {
    if (isMn) {
      return {
        reply: `**${OWNER_NAME}, энд офлайн горимд шууд ажиллах командууд байна:**\n- \`цаг\` эсвэл \`огноо\` — орон нутгийн цаг, өдөр\n- \`125 * 48\` эсвэл \`бод (25 + 15) / 4\` — тооцоолуур\n- \`5 минутын сэрүүлэг\` эсвэл \`timer 3 min\` — локал таймер\n- \`10 km to mi\`, \`25 c to f\`, \`70 kg to lb\` — нэгж хөрвүүлэх\n- \`youtube нээ\`, \`telegram нээ\`, \`discord нээ\` — хурдан холбоос\n- \`цаг агаар\` — хамгийн сүүлд хадгалсан цаг агаар\n- \`англи хэл\` / \`монгол хэл\` — хэл солих`,
      };
    }
    return {
      reply: `**Available offline commands, ${OWNER_NAME}:**\n- \`time\` or \`date\` — local clock & date\n- \`125 * 48\` or \`calc (25 + 15) / 4\` — safe local calculator\n- \`timer 5 min\` or \`5 минутын сэрүүлэг\` — countdown timer with chime\n- \`10 km to mi\`, \`25 c to f\`, \`70 kg to lb\` — unit conversions\n- \`open youtube\`, \`open telegram\`, \`open discord\`, \`open instagram\`, \`open facebook\` — site shortcut card\n- \`weather\` — latest cached weather snapshot\n- \`switch to mongolian\` / \`switch to english\` — toggle UI language`,
    };
  }

  // If offline and unmatched, provide honest offline reply instead of failing silently
  if (!options.isOnline) {
    return {
      reply: isMn
        ? `${OWNER_NAME}, төхөөрөмж одоогоор **офлайн** байна. AI чат болон вэб хайлт интернет холболт шаардана. \`тусламж\` гэж бичээд офлайн командуудыг үзнэ үү.`
        : `You are currently **offline**, ${OWNER_NAME}. AI chat and live web search require an internet connection. Type \`help\` to see commands that work offline.`,
    };
  }

  return null;
}
