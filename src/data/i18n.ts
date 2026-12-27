import type { JarvisSettings, LiveVoiceName, ShortcutAction, UiLanguage } from '../types/jarvis';

export const OWNER_NAME = 'Тэлмүүн Sir';

export const LIVE_VOICE_OPTIONS: Array<{
  id: LiveVoiceName;
  label: string;
  toneEn: string;
  toneMn: string;
}> = [
  { id: 'Charon', label: 'Charon', toneEn: 'Calm & deep (JARVIS style)', toneMn: 'Намуун, гүн (JARVIS хэв маяг)' },
  { id: 'Orus', label: 'Orus', toneEn: 'Composed & firm', toneMn: 'Тогтвортой, тод' },
  { id: 'Puck', label: 'Puck', toneEn: 'Clear & upbeat', toneMn: 'Цоглог, ойлгомжтой' },
  { id: 'Fenrir', label: 'Fenrir', toneEn: 'Warm & grounded', toneMn: 'Дулаан, бат бөх' },
  { id: 'Zephyr', label: 'Zephyr', toneEn: 'Bright & natural', toneMn: 'Цэвэрхэн, байгалийн' },
  { id: 'Kore', label: 'Kore', toneEn: 'Smooth & crisp', toneMn: 'Зөөлөн, цэгцтэй' },
  { id: 'Aoede', label: 'Aoede', toneEn: 'Melodic & expressive', toneMn: 'Яруу, илэрхийлэлтэй' },
];

export const DEFAULT_SETTINGS: JarvisSettings = {
  uiLanguage: 'mn',
  replyLanguage: 'mn',
  voiceInputLang: 'mn-MN',
  liveVoiceName: 'Charon',
  explanationLevel: 'standard',
  rememberContext: true,
  autoSpeak: false,
  voiceName: '',
  speechRate: 1.0,
  speechPitch: 0.95,
  searchMode: 'auto',
  tempUnit: 'c',
  clockFormat: '24h',
  cityName: 'Ulaanbaatar, Mongolia',
  latitude: 47.9188,
  longitude: 106.9176,
};

export interface SocialShortcut extends ShortcutAction {
  handle: string;
  accentClass: string;
  descriptionEn: string;
  descriptionMn: string;
}

export const SOCIAL_SHORTCUTS: SocialShortcut[] = [
  {
    id: 'youtube',
    label: 'YouTube',
    url: 'https://www.youtube.com',
    handle: 'youtube.com',
    accentClass: 'hover:border-rose-400/50 hover:text-rose-200',
    descriptionEn: 'Videos, lectures & tutorials',
    descriptionMn: 'Видео, хичээл, сургалт',
  },
  {
    id: 'google',
    label: 'Google',
    url: 'https://www.google.com',
    handle: 'google.com',
    accentClass: 'hover:border-cyan-400/50 hover:text-cyan-200',
    descriptionEn: 'Web search & quick lookup',
    descriptionMn: 'Вэб хайлт, мэдээлэл',
  },
  {
    id: 'wikipedia',
    label: 'Wikipedia',
    url: 'https://en.wikipedia.org',
    handle: 'wikipedia.org',
    accentClass: 'hover:border-slate-300/50 hover:text-slate-100',
    descriptionEn: 'Free online encyclopedia',
    descriptionMn: 'Нэвтэрхий толь бичиг',
  },
  {
    id: 'github',
    label: 'GitHub',
    url: 'https://github.com',
    handle: 'github.com',
    accentClass: 'hover:border-emerald-400/50 hover:text-emerald-200',
    descriptionEn: 'Code hosting & projects',
    descriptionMn: 'Код, төсөл хөгжүүлэлт',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    url: 'https://www.instagram.com',
    handle: 'instagram.com',
    accentClass: 'hover:border-fuchsia-400/50 hover:text-fuchsia-200',
    descriptionEn: 'Photos, reels & stories',
    descriptionMn: 'Зураг, рийл, стори',
  },
  {
    id: 'telegram',
    label: 'Telegram',
    url: 'https://web.telegram.org',
    handle: 'web.telegram.org',
    accentClass: 'hover:border-sky-400/50 hover:text-sky-200',
    descriptionEn: 'Secure messaging & channels',
    descriptionMn: 'Мессеж болон сувгууд',
  },
  {
    id: 'discord',
    label: 'Discord',
    url: 'https://discord.com/app',
    handle: 'discord.com',
    accentClass: 'hover:border-indigo-400/50 hover:text-indigo-200',
    descriptionEn: 'Voice rooms & communities',
    descriptionMn: 'Дуут өрөө, коммюнити',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    url: 'https://www.facebook.com',
    handle: 'facebook.com',
    accentClass: 'hover:border-blue-400/50 hover:text-blue-200',
    descriptionEn: 'News feed & connections',
    descriptionMn: 'Мэдээ, найз нөхөд',
  },
];

export interface KnowledgeDomain {
  id:
    | 'math'
    | 'mongolian'
    | 'mn_history'
    | 'science'
    | 'geography'
    | 'history'
    | 'sports'
    | 'technology';
  titleEn: string;
  titleMn: string;
  subtitleEn: string;
  subtitleMn: string;
  promptsEn: string[];
  promptsMn: string[];
}

export const KNOWLEDGE_DOMAINS: KnowledgeDomain[] = [
  {
    id: 'math',
    titleEn: 'Mathematics',
    titleMn: 'Математик',
    subtitleEn: 'Algebra, geometry, trig, calculus & verification',
    subtitleMn: 'Алгебр, геометр, тригонометр, бодлого ба шалгалт',
    promptsEn: [
      'Solve 2x² - 7x + 3 = 0 step by step and verify both roots',
      'Explain the Pythagorean theorem and why it works geometrically',
      'Compute the derivative of f(x) = x³·sin(x) and explain each rule',
    ],
    promptsMn: [
      '2x² - 7x + 3 = 0 квадрат тэгшитгэлийг алхам алхмаар бодож, хоёр шийдийг шалгаж өгнө үү',
      'Пифагорын теорем яагаад үнэн болохыг энгийн геометрийн жишээгээр тайлбарлана уу',
      'sin²x + cos²x = 1 адилтгал яагаад биелдэгийг тайлбарлаад жишээ бодлого бодно уу',
    ],
  },
  {
    id: 'mongolian',
    titleEn: 'Mongolian Language',
    titleMn: 'Монгол хэл',
    subtitleEn: 'Grammar, spelling, Latin transliteration & translation',
    subtitleMn: 'Дүрэм, зөв бичиг, латин галиг, орчуулга, монгол бичиг',
    promptsEn: [
      'Explain the 7 grammatical cases in Mongolian with clear examples',
      'Correct spelling and explain punctuation rules in a sample sentence',
      'Translate naturally between Mongolian and English while keeping tone',
    ],
    promptsMn: [
      'Монгол хэлний 7 тийн ялгалыг энгийн хүснэгт ба жишээ өгүүлбэртэй тайлбарлана уу',
      'Энэ латин галигтай өгүүлбэрийг кириллээр зөв бичээд дүрмийг нь тайлбарла: "Bi Mongol hel surch baina."',
      'Зөв бичих дүрмийн гээгдэх эгшгийн дүрмийг тодорхой жишээтэй заана уу',
    ],
  },
  {
    id: 'mn_history',
    titleEn: 'Mongolian History',
    titleMn: 'Монголын түүх',
    subtitleEn: 'Xiongnu, Mongol Empire, Bogd Khan, 1911 & 1921',
    subtitleMn: 'Хүннү, Сяньби, Жужан, Түрэг, Их Монгол, 1911, 1921',
    promptsEn: [
      'Summarize the rise of the Xiongnu Empire and separate verified facts from legends',
      'Explain the key milestones of the 1911 Mongolian independence movement with sources',
      'Compare the governance of the Xianbei, Rouran, and Turkic Khaganates',
    ],
    promptsMn: [
      'Хүннү гүрний мандалт, Модун шаньюйн шинэчлэлийг баримт ба домгоос ялган тайлбарлана уу',
      '1911 оны Үндэсний эрх чөлөөний хувьсгал ба Богд хааны үүргийг эх сурвалжтай тайлбарлана уу',
      '1921 оны Ардын хувьсгалаас өнөөгийн ардчилсан Монгол хүртэлх гол үйл явдлууд юу вэ?',
    ],
  },
  {
    id: 'science',
    titleEn: 'Science & Space',
    titleMn: 'Шинжлэх ухаан ба сансар',
    subtitleEn: 'Physics, chemistry, biology & astronomy',
    subtitleMn: 'Физик, хими, биологи, одон орон',
    promptsEn: [
      'Explain Newton’s three laws with everyday basketball examples',
      'How do stars fuse hydrogen into helium and eventually form heavy elements?',
      'Explain DNA replication in clear steps for a school student',
    ],
    promptsMn: [
      'Ньютоны гурван хуулийг сагсан бөмбөгийн энгийн жишээгээр тайлбарлана уу',
      'Оддын дотор цөмийн нэгдэх урвал яаж явагдаж, хүнд элементүүд үүсдэг вэ?',
      'Эсийн дотор ДНХ хэрхэн хуулбарлагддагийг ойлгомжтой тайлбарлана уу',
    ],
  },
  {
    id: 'geography',
    titleEn: 'Geography',
    titleMn: 'Газар зүй',
    subtitleEn: 'Countries, climates, maps & Mongolia',
    subtitleMn: 'Улс орнууд, уур амьсгал, Монгол орон',
    promptsEn: [
      'Compare the climate and ecosystems of Mongolia and Kazakhstan',
      'Which are the deepest ocean trenches on Earth?',
      'What shapes the weather patterns across Ulaanbaatar in winter?',
    ],
    promptsMn: [
      'Монголын хамгийн өндөр таван оргил ба байршлыг нь жагсаана уу',
      'Дэлхийн хамгийн гүн далайн хонхрууд аль нь вэ?',
      'Улаанбаатарын өвлийн уур амьсгал яагаад ийм хүйтэн байдаг вэ?',
    ],
  },
  {
    id: 'history',
    titleEn: 'World History & Economics',
    titleMn: 'Дэлхийн түүх ба эдийн засаг',
    subtitleEn: 'Civilizations, inventions, trade & macroeconomics',
    subtitleMn: 'Дэлхийн соёл иргэншил, нээлт, эдийн засаг',
    promptsEn: [
      'How did the Pax Mongolica accelerate trade along the Silk Road?',
      'Explain inflation, supply and demand in simple Mongolian terms',
      'Key inventions of the Industrial Revolution that transformed society',
    ],
    promptsMn: [
      'Их Монгол Улсын үед Торгоны зам хэрхэн хөгжиж, дэлхийн худалдаанд нөлөөлсөн бэ?',
      'Инфляц, эрэлт ба нийлүүлэлт гэж юу болохыг энгийн жишээгээр тайлбарлана уу',
      'Аж үйлдвэрийн хувьсгалын гол нээлтүүдийг товч тайлбарлана уу',
    ],
  },
  {
    id: 'sports',
    titleEn: 'Sports, Basketball & Esports',
    titleMn: 'Спорт, сагсан бөмбөг, и-спорт',
    subtitleEn: 'Live scores, NBA, football, Naadam & esports',
    subtitleMn: 'Шууд оноо, NBA, хөлбөмбөг, үндэсний бөх, CS2/Dota',
    promptsEn: [
      'Search for the latest NBA standings and playoff contenders',
      'Search the latest major esports tournament results in CS2 or Dota 2',
      'What are the rules and ranking titles of Mongolian Naadam wrestling?',
    ],
    promptsMn: [
      'NBA-ийн хамгийн сүүлийн үр дүн ба шилдэг багуудын мэдээг хайж өгнө үү',
      'CS2 эсвэл Dota 2-ын сүүлийн томоохон тэмцээний ялагчийг хайж өгнө үү',
      'Монгол үндэсний бөхийн цол, дүрэм, наадмын уламжлалыг тайлбарлана уу',
    ],
  },
  {
    id: 'technology',
    titleEn: 'Computer Science & AI',
    titleMn: 'Технологи, программчлал, AI',
    subtitleEn: 'Coding, AI, engineering & cybersecurity',
    subtitleMn: 'Программчлал, хиймэл оюун, инженерчлэл, кибер аюулгүй байдал',
    promptsEn: [
      'Search the latest breakthroughs in humanoid robotics and AI',
      'How do Progressive Web Apps work offline with Service Workers?',
      'Explain public-key encryption in a way anyone can understand',
    ],
    promptsMn: [
      'Хиймэл оюун ухаан ба робот техникийн сүүлийн мэдээг хайж өгнө үү',
      'Progressive Web App офлайн горимд хэрхэн ажилладаг вэ?',
      'Нийтийн түлхүүрийн шифрлэлт (encryption) яаж ажилладгийг энгийнээр тайлбарлана уу',
    ],
  },
];

export function getWmoLabel(code: number, lang: UiLanguage): string {
  const table: Record<number, [string, string]> = {
    0: ['Clear sky', 'Цэлмэг тэнгэр'],
    1: ['Mainly clear', 'Ихэнхдээ цэлмэг'],
    2: ['Partly cloudy', 'Багавтар үүлтэй'],
    3: ['Overcast', 'Бүрхэг'],
    45: ['Foggy', 'Манантай'],
    48: ['Rime fog', 'Хяруутай манан'],
    51: ['Light drizzle', 'Шиврээ бороо'],
    53: ['Drizzle', 'Жижиг бороо'],
    55: ['Dense drizzle', 'Өтгөн шиврээ бороо'],
    61: ['Light rain', 'Бага зэргийн бороо'],
    63: ['Moderate rain', 'Дунд зэргийн бороо'],
    65: ['Heavy rain', 'Их бороо'],
    71: ['Light snow', 'Бага зэргийн цас'],
    73: ['Snowfall', 'Цас орж байна'],
    75: ['Heavy snow', 'Их цас'],
    77: ['Snow grains', 'Ширхэгтэй цас'],
    80: ['Rain showers', 'Түр зуурын бороо'],
    81: ['Showers', 'Аадар бороо'],
    82: ['Heavy showers', 'Хүчтэй аадар'],
    85: ['Snow showers', 'Түр зуурын цас'],
    86: ['Heavy snow showers', 'Хүчтэй цасан шуурга'],
    95: ['Thunderstorm', 'Аянга цахилгаантай'],
    96: ['Thunderstorm & hail', 'Мөндөртэй аадар'],
    99: ['Severe thunderstorm', 'Хүчтэй аадар мөндөр'],
  };
  const pair = table[code] ?? ['Variable weather', 'Хувьсах цаг агаар'];
  return lang === 'mn' ? pair[1] : pair[0];
}

export function getGreeting(lang: UiLanguage, hour: number): string {
  if (lang === 'mn') {
    if (hour < 12) return `Өглөөний мэнд, ${OWNER_NAME}.`;
    if (hour < 18) return `Өдрийн мэнд, ${OWNER_NAME}.`;
    return `Оройн мэнд, ${OWNER_NAME}.`;
  }
  if (hour < 12) return `Good morning, ${OWNER_NAME}.`;
  if (hour < 18) return `Good afternoon, ${OWNER_NAME}.`;
  return `Good evening, ${OWNER_NAME}.`;
}

export function getToolLabel(name: string, lang: UiLanguage): string {
  if (lang === 'mn') {
    switch (name) {
      case 'get_current_datetime':
        return 'Огноо, цаг шалгаж байна';
      case 'get_weather':
        return 'Цаг агаар авч байна';
      case 'search_web':
        return 'Вэб хайлт хийж байна';
      case 'solve_math_problem':
        return 'Бодлогыг алхам алхмаар бодож, шалгаж байна';
      case 'research_mongolian_history':
        return 'Монголын түүхийн сурвалж шалгаж байна';
      case 'analyze_mongolian_language':
        return 'Монгол хэлний дүрэм, орчуулга шалгаж байна';
      case 'request_open_website':
        return 'Вэбсайт нээх баталгаажуулалт хүлээж байна';
      case 'request_clear_conversation':
        return 'Яриа цэвэрлэх баталгаажуулалт хүлээж байна';
      case 'resolve_pending_action':
        return 'Таны дуу хоолойн шийдвэрийг гүйцэтгэж байна';
      case 'navigate_to':
        return 'Хуудас шилжүүлж байна';
      case 'update_setting':
        return 'Тохиргоо шинэчилж байна';
      case 'request_set_timer':
        return 'Таймер эхлүүлж байна';
      case 'switch_language':
        return 'Хэл сольж байна';
      case 'control_voice_session':
        return 'Дуу хоолойн горим удирдаж байна';
      default:
        return 'Үйлдэл гүйцэтгэж байна';
    }
  }
  switch (name) {
    case 'get_current_datetime':
      return 'Checking date & time';
    case 'get_weather':
      return 'Fetching live weather';
    case 'search_web':
      return 'Searching the web';
    case 'solve_math_problem':
      return 'Solving & verifying math step-by-step';
    case 'research_mongolian_history':
      return 'Checking Mongolian history sources';
    case 'analyze_mongolian_language':
      return 'Analyzing Mongolian language';
    case 'request_open_website':
      return 'Awaiting confirmation to open website';
    case 'request_clear_conversation':
      return 'Awaiting confirmation to clear history';
    case 'resolve_pending_action':
      return 'Applying verbal confirmation';
    case 'navigate_to':
      return 'Navigating screen';
    case 'update_setting':
      return 'Updating setting';
    case 'request_set_timer':
      return 'Starting countdown timer';
    case 'switch_language':
      return 'Switching language';
    case 'control_voice_session':
      return 'Updating voice session';
    default:
      return 'Running command';
  }
}

export function getCopy(lang: UiLanguage) {
  if (lang === 'mn') {
    return {
      navCore: 'Төв',
      navChat: 'Чат',
      navExplore: 'Мэдлэг',
      navHistory: 'Түүх',
      navSettings: 'Тохиргоо',
      newChat: 'Шинэ чат',
      searchOn: 'Вэб хайлт',
      searchAuto: 'Авто хайлт',
      searchOff: 'Хайлт хаалттай',
      placeholder: 'Монгол, англи, латин галиг эсвэл математик бодлого бичнэ үү...',
      send: 'Илгээх',
      uploadImage: 'Зураг оруулах (бодлого / монгол бичиг)',
      voiceListen: 'Дуугаар ярих',
      voiceStop: 'Сонсохоо зогсоох',
      speakingStop: 'Уншихаа зогсоох',
      startConversation: 'Яриа эхлүүлэх',
      pauseListening: 'Түр зогсоох',
      resumeConversation: 'Үргэлжлүүлэх',
      endConversation: 'Яриа дуусгах',
      interrupt: 'Таслах',
      muteMic: 'Микрофон хаах',
      unmuteMic: 'Микрофон нээх',
      reactorReady: 'Бэлэн — микрофон хаалттай',
      reactorConnecting: 'Холбогдож байна…',
      reactorListening: 'Сонсож байна…',
      reactorPaused: 'Түр зогссон — микрофон хаалттай',
      reactorThinking: 'Бодож байна…',
      reactorSpeaking: 'Ярьж байна…',
      reactorOffline: 'Офлайн горим',
      reactorError: 'Холболтын алдаа',
      bgPausedUser: 'Таны хүсэлтээр микрофон түр зогссон. Үргэлжлүүлэх дээр дарна уу.',
      bgPausedIos: 'Апп арын горимд орсон эсвэл дэлгэц түгжигдсэн тул iOS микрофоныг түр зогсоосон.',
      bgPausedMicEnded: 'Үйлдлийн систем (дуудлага эсвэл Siri) микрофоныг зогсоосон тул дахин үргэлжлүүлнэ үү.',
      handsFreeBadge: 'Гар оролцоогүй горим идэвхтэй',
      wakeLockOn: 'Дэлгэц унтрахгүй (Wake Lock)',
      tapToSpeak: 'Яриа эхлүүлэх дээр дарна уу',
      micOffNote: 'Яриа дууссан үед микрофон бүрэн унтарна.',
      weatherTitle: 'Цаг агаар',
      feelsLike: 'Мэдрэгдэх',
      humidity: 'Чийгшил',
      wind: 'Салхи',
      highLow: 'Их / Бага',
      refresh: 'Шинэчлэх',
      cached: 'Хадгалсан өгөгдөл',
      shortcutsTitle: 'Хурдан холбоосууд',
      knowledgeTitle: 'Мэдлэгийн сан',
      historyTitle: 'Ярианы түүх',
      noHistory: 'Хадгалсан яриа алга байна.',
      searchHistory: 'Яриа хайх...',
      exportHistory: 'JSON татах',
      clearAll: 'Бүгдийг устгах',
      confirmClear: 'Бүх яриаг устгах уу?',
      cancel: 'Болих',
      confirm: 'Батлах',
      deleteLabel: 'Устгах',
      sources: 'Эх сурвалжууд',
      offlineBadge: 'Офлайн команд',
      offlineBanner: 'Интернет тасарсан — Цаг, тооцоолуур, сэрүүлэг, хурдан холбоос ажиллана.',
      copy: 'Хуулах',
      copied: 'Хуулагдлаа',
      speak: 'Уншуулах',
      openSite: 'Вэбсайт нээх',
      confirmActionTitle: 'Үйлдэл баталгаажуулах',
      confirmOpenSite: 'нээхийг зөвшөөрөх үү?',
      confirmClearChat: 'Ярианы түүхийг устгахыг зөвшөөрөх үү?',
      voiceConfirmHint: 'Дуугаар “Тийм / Зөвшөөрч байна” эсвэл “Үгүй / Болих” гэж хэлнэ үү.',
      verballyApprovedNote: 'Дуугаар зөвшөөрсөн — iOS/хөтчийн аюулгүй байдлын улмаас доорх товч дээр нэг дарж нээнэ үү.',
      openNow: 'Зөвшөөрөөд нээх',
      installApp: 'Апп суулгах',
      settingsTitle: 'Тохиргоо',
      close: 'Хаах',
      timers: 'Сэрүүлэг / Хугацаа',
      offlineCmdTitle: 'Офлайн командууд',
      liveTranscript: 'Шууд хадмал',
      noLiveTranscript: 'Яриа эхлүүлсний дараа Монгол эсвэл Англи хэлээр шууд ярина уу. Баталгаажуулах үед “Тийм / Зөвшөөрч байна” эсвэл “Үгүй / Болих” гэж хэлж болно.',
      retry: 'Дахин оролдох',
    };
  }
  return {
    navCore: 'Core',
    navChat: 'Chat',
    navExplore: 'Explore',
    navHistory: 'History',
    navSettings: 'Settings',
    newChat: 'New Chat',
    searchOn: 'Web Search',
    searchAuto: 'Auto Search',
    searchOff: 'Search Off',
    placeholder: 'Ask in Mongolian, English, Latin transliteration, or attach a math image…',
    send: 'Send',
    uploadImage: 'Upload image (math / traditional script)',
    voiceListen: 'Voice Input',
    voiceStop: 'Stop Listening',
    speakingStop: 'Stop Speech',
    startConversation: 'Start Conversation',
    pauseListening: 'Pause Listening',
    resumeConversation: 'Resume Conversation',
    endConversation: 'End Conversation',
    interrupt: 'Interrupt',
    muteMic: 'Mute Mic',
    unmuteMic: 'Unmute Mic',
    reactorReady: 'Ready — microphone off',
    reactorConnecting: 'Connecting live voice…',
    reactorListening: 'Listening…',
    reactorPaused: 'Paused — microphone off',
    reactorThinking: 'Thinking…',
    reactorSpeaking: 'Speaking…',
    reactorOffline: 'Offline Mode',
    reactorError: 'Connection error',
    bgPausedUser: 'Listening is paused. Tap Resume Conversation when you are ready.',
    bgPausedIos: 'Listening paused automatically because the app was backgrounded or the screen locked (iOS restriction).',
    bgPausedMicEnded: 'The microphone was interrupted by the OS (call, Siri, or audio route change). Tap Resume to reconnect.',
    handsFreeBadge: 'Hands-free continuous session',
    wakeLockOn: 'Screen kept awake (Wake Lock)',
    tapToSpeak: 'Tap Start Conversation for live voice',
    micOffNote: 'Microphone stays completely off when ended.',
    weatherTitle: 'Weather',
    feelsLike: 'Feels like',
    humidity: 'Humidity',
    wind: 'Wind',
    highLow: 'High / Low',
    refresh: 'Refresh',
    cached: 'Cached data',
    shortcutsTitle: 'Quick Shortcuts',
    knowledgeTitle: 'Knowledge Base',
    historyTitle: 'Conversation History',
    noHistory: 'No saved conversations yet.',
    searchHistory: 'Search conversations…',
    exportHistory: 'Export JSON',
    clearAll: 'Clear All',
    confirmClear: 'Delete all conversations?',
    cancel: 'Cancel',
    confirm: 'Confirm',
    deleteLabel: 'Delete',
    sources: 'Sources',
    offlineBadge: 'Offline command',
    offlineBanner: 'Offline mode — Local clock, calculator, timers, unit conversions, and shortcuts remain available.',
    copy: 'Copy',
    copied: 'Copied',
    speak: 'Speak',
    openSite: 'Open site',
    confirmActionTitle: 'Confirm Action',
    confirmOpenSite: 'Open this permitted website?',
    confirmClearChat: 'Clear all saved conversations?',
    voiceConfirmHint: 'Say “Тийм / Зөвшөөрч байна” (Yes) or “Үгүй / Болих” (No).',
    verballyApprovedNote: 'Approved verbally — due to iOS/browser popup rules, tap the button below once to open.',
    openNow: 'Confirm & Open',
    installApp: 'Install App',
    settingsTitle: 'Settings',
    close: 'Close',
    timers: 'Active Timers',
    offlineCmdTitle: 'Offline Commands',
    liveTranscript: 'Live Transcript',
    noLiveTranscript: 'Speak naturally in Mongolian or English. You can interrupt JARVIS anytime or confirm actions verbally (“Тийм” / “Үгүй”).',
    retry: 'Retry',
  };
}
