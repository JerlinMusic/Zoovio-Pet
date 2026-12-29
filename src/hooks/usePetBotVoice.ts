import { useCallback, useEffect, useRef, useState } from 'react';
import type { PetBotLanguage } from '../lib/petbot';

const SPEECH_LOCALE_BY_LANG: Record<PetBotLanguage, string> = {
  es: 'es-CO',
  en: 'en-US',
  pt: 'pt-BR',
  fr: 'fr-FR',
};

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export interface UsePetBotVoiceOptions {
  language: PetBotLanguage;
  onTranscriptReady: (text: string) => void;
  getAuthToken?: () => Promise<string | null>;
  allowRemoteTranscription?: boolean;
}

/**
 * Evolución 5: Hook reutilizable de interacción por voz para PetBot IA.
 * - Prioriza dictado local del navegador (Web Speech API) sin enviar audio externo.
 * - Si el navegador no dispone de Web Speech API y allowRemoteTranscription es true,
 *   usa MediaRecorder + el endpoint existente /api/chat/transcribe-voice.
 * - Nunca envía ni guarda automáticamente la transcripción: la entrega al editor para confirmación.
 */
export function usePetBotVoice({
  language,
  onTranscriptReady,
  getAuthToken,
  allowRemoteTranscription = true,
}: UsePetBotVoiceOptions) {
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const speechSupported = typeof window !== 'undefined' && Boolean(getSpeechRecognitionCtor());
  const recorderSupported =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia);
  const canDictate = speechSupported || (allowRemoteTranscription && recorderSupported && Boolean(getAuthToken));
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    setListening(false);
  }, []);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
    };
  }, []);

  const startRemoteRecording = useCallback(async () => {
    if (!allowRemoteTranscription || !getAuthToken) {
      setVoiceError('El dictado de voz local no está disponible en este navegador.');
      return;
    }
    setVoiceError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        chunksRef.current = [];
        if (blob.size <= 0) return;
        setTranscribing(true);
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const dataUrl = typeof reader.result === 'string' ? reader.result : '';
            const token = await getAuthToken();
            if (!token || !dataUrl) {
              throw new Error('Inicia sesión para transcribir audio.');
            }
            const resp = await fetch('/api/chat/transcribe-voice', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ fileDataUrl: dataUrl, language }),
            });
            const data = (await resp.json().catch(() => ({}))) as {
              transcription?: string;
              text?: string;
              error?: string;
            };
            const text = (data.transcription || data.text || '').trim();
            if (!resp.ok || !text) {
              throw new Error(data.error || 'No se pudo transcribir la nota de voz.');
            }
            if (!/^\[sin voz audible|no audible speech\]$/i.test(text)) {
              onTranscriptReady(text);
            }
          } catch (err) {
            setVoiceError(err instanceof Error ? err.message : 'Error al transcribir el audio.');
          } finally {
            setTranscribing(false);
          }
        };
        reader.onerror = () => {
          setVoiceError('No se pudo leer el audio grabado.');
          setTranscribing(false);
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      setListening(true);
    } catch {
      setVoiceError('No pudimos acceder al micrófono. Revisa los permisos del navegador.');
    }
  }, [allowRemoteTranscription, getAuthToken, language, onTranscriptReady]);

  const toggleListening = useCallback(() => {
    if (listening) {
      stopListening();
      return;
    }
    setVoiceError('');
    const Ctor = getSpeechRecognitionCtor();
    if (Ctor) {
      try {
        const rec = new Ctor();
        rec.lang = SPEECH_LOCALE_BY_LANG[language] || 'es-CO';
        rec.interimResults = false;
        rec.continuous = false;
        rec.onresult = (event) => {
          const transcripts: string[] = [];
          for (let i = 0; i < event.results.length; i += 1) {
            const t = event.results[i]?.[0]?.transcript?.trim();
            if (t) transcripts.push(t);
          }
          const combined = transcripts.join(' ').trim();
          if (combined) onTranscriptReady(combined);
        };
        rec.onerror = (ev) => {
          if (ev.error === 'not-allowed') {
            setVoiceError('Permiso de micrófono denegado. Habilítalo para dictar.');
          } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
            setVoiceError('No se reconoció voz clara. Intenta de nuevo.');
          }
          setListening(false);
        };
        rec.onend = () => {
          setListening(false);
          recognitionRef.current = null;
        };
        recognitionRef.current = rec;
        rec.start();
        setListening(true);
        return;
      } catch {
        setListening(false);
      }
    }
    void startRemoteRecording();
  }, [language, listening, onTranscriptReady, startRemoteRecording, stopListening]);

  const speakText = useCallback(
    (rawText: string) => {
      if (!ttsEnabled || !ttsSupported) return;
      const clean = rawText
        .replace(/\*\*/g, '')
        .replace(/^#+\s*/gm, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 600);
      if (!clean) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(clean);
        utter.lang = SPEECH_LOCALE_BY_LANG[language] || 'es-CO';
        utter.rate = 1.02;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore speech synthesis errors
      }
    },
    [language, ttsEnabled, ttsSupported]
  );

  const toggleTts = useCallback(() => {
    setTtsEnabled((prev) => {
      const next = !prev;
      if (!next && ttsSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, [ttsSupported]);

  return {
    listening,
    transcribing,
    voiceError,
    clearVoiceError: () => setVoiceError(''),
    canDictate,
    ttsEnabled,
    ttsSupported,
    toggleListening,
    toggleTts,
    speakText,
  };
}
