import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike extends Event {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}
interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' code block omitted. ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*`_>~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function useVoice() {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recognitionSupported = typeof window !== 'undefined' && Boolean(getSpeechRecognitionCtor());
  const synthesisSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!synthesisSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [synthesisSupported]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore if already stopped
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(
    (lang: 'en-US' | 'mn-MN', onFinalText: (text: string) => void) => {
      setVoiceError(null);
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setVoiceError(
          'Voice input is not supported in this browser. Try Chrome, Edge, or Safari with microphone permissions enabled.'
        );
        return;
      }

      stopListening();
      if (synthesisSupported) {
        window.speechSynthesis.cancel();
        setIsSpeaking(false);
      }

      try {
        const rec = new Ctor();
        rec.lang = lang;
        rec.interimResults = true;
        rec.continuous = false;
        rec.maxAlternatives = 1;

        let finalBuffer = '';

        rec.onresult = (event) => {
          let interim = '';
          for (let i = 0; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) {
              finalBuffer += res[0].transcript;
            } else {
              interim += res[0].transcript;
            }
          }
          setTranscript((finalBuffer + ' ' + interim).trim());
        };

        rec.onerror = (event) => {
          if (event.error === 'no-speech') {
            setVoiceError('No speech detected. Please speak closer to the microphone and try again.');
          } else if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setVoiceError('Microphone access was blocked. Allow microphone permission in your browser settings.');
          } else if (event.error === 'language-not-supported') {
            setVoiceError(
              `Speech recognition language "${lang}" is not supported by this browser. Try switching Voice Input to English (en-US) in Settings.`
            );
          } else if (event.error !== 'aborted') {
            setVoiceError(`Voice input error: ${event.error}`);
          }
          setIsListening(false);
          recognitionRef.current = null;
        };

        rec.onend = () => {
          setIsListening(false);
          recognitionRef.current = null;
          const cleaned = finalBuffer.trim();
          if (cleaned) {
            onFinalText(cleaned);
          }
          setTranscript('');
        };

        recognitionRef.current = rec;
        setTranscript('');
        setIsListening(true);
        rec.start();
      } catch (err) {
        setIsListening(false);
        setVoiceError(
          err instanceof Error ? `Unable to start microphone: ${err.message}` : 'Unable to start microphone.'
        );
      }
    },
    [stopListening, synthesisSupported]
  );

  const stopSpeaking = useCallback(() => {
    if (!synthesisSupported) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, [synthesisSupported]);

  const speak = useCallback(
    (
      text: string,
      opts: { voiceName?: string; rate?: number; pitch?: number; fallbackLang?: string } = {}
    ) => {
      if (!synthesisSupported) {
        setVoiceError('Spoken responses are not supported in this browser.');
        return;
      }
      setVoiceError(null);
      window.speechSynthesis.cancel();

      const cleanText = stripMarkdownForSpeech(text);
      if (!cleanText) return;

      const utterance = new SpeechSynthesisUtterance(cleanText);
      const isCyrillic = /[а-яөүё]/i.test(cleanText);
      const targetLang = isCyrillic ? 'mn-MN' : opts.fallbackLang || 'en-US';

      const selected =
        (opts.voiceName && voices.find((v) => v.name === opts.voiceName)) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(isCyrillic ? 'mn' : 'en-gb')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith(isCyrillic ? 'mn' : 'en')) ||
        null;

      if (selected) {
        utterance.voice = selected;
        utterance.lang = selected.lang;
      } else {
        utterance.lang = targetLang;
      }

      utterance.rate = Math.min(2, Math.max(0.5, opts.rate ?? 1.0));
      utterance.pitch = Math.min(2, Math.max(0.5, opts.pitch ?? 0.95));

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utterance);
    },
    [synthesisSupported, voices]
  );

  const hasMongolianVoice = voices.some((v) => v.lang.toLowerCase().startsWith('mn'));

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  return {
    recognitionSupported,
    synthesisSupported,
    hasMongolianVoice,
    voices,
    isListening,
    isSpeaking,
    transcript,
    voiceError,
    setVoiceError,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  };
}
