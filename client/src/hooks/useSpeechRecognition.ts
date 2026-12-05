import { useCallback, useEffect, useRef, useState } from "react";

// Minimal type definitions for the Web Speech API (not in standard TS lib)
interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionResultList {
  length: number;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionEvent extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
  message: string;
}

interface SpeechRecognitionStatic extends EventTarget {
  new (): SpeechRecognitionInstance;
}

interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

function getSpeechRecognition(): SpeechRecognitionStatic | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionStatic;
    webkitSpeechRecognition?: SpeechRecognitionStatic;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

interface UseSpeechRecognitionOptions {
  lang?: string;
  onFinalResult?: (text: string) => void;
}

interface UseSpeechRecognitionReturn {
  isSupported: boolean;
  isListening: boolean;
  interimTranscript: string;
  finalTranscript: string;
  error: string | null;
  start: () => void;
  stop: () => void;
  reset: () => void;
  setFinalTranscript: (text: string) => void;
}

export function useSpeechRecognition(
  options: UseSpeechRecognitionOptions = {}
): UseSpeechRecognitionReturn {
  const { lang = "en-US", onFinalResult } = options;
  const [isSupported] = useState(() => getSpeechRecognition() !== null);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [finalTranscript, setFinalTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const onFinalRef = useRef(onFinalResult);
  const shouldRestartRef = useRef(false);
  const acceptResultsRef = useRef(false);
  const transcriptRef = useRef("");

  useEffect(() => {
    onFinalRef.current = onFinalResult;
  }, [onFinalResult]);

  // Initialize recognition instance
  useEffect(() => {
    const SR = getSpeechRecognition();
    if (!SR) return;

    const recognition = new SR();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      if (!shouldRestartRef.current) {
        try {
          recognition.abort();
        } catch {
          /* Already stopped. */
        }
        return;
      }
      setIsListening(true);
      setError(null);
    };

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      if (!acceptResultsRef.current) return;
      let interim = "";
      let final = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript || "";
        if (result.isFinal) {
          final += transcript;
        } else {
          interim += transcript;
        }
      }

      if (final) {
        transcriptRef.current += final;
        setFinalTranscript(transcriptRef.current);
        // Never perform network/callback side effects inside a React state updater.
        onFinalRef.current?.(transcriptRef.current);
      }
      setInterimTranscript(interim);
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error === "no-speech" || event.error === "aborted") {
        // These are benign — recognition will auto-restart
        return;
      }
      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        setError(
          "Microphone access denied. Please allow microphone permissions."
        );
        shouldRestartRef.current = false;
        return;
      }
      setError(`Speech recognition error: ${event.error}`);
      shouldRestartRef.current = false;
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimTranscript("");
      // Auto-restart if we should still be listening (continuous mode)
      if (shouldRestartRef.current) {
        try {
          recognition.start();
        } catch {
          shouldRestartRef.current = false;
          setError(
            "Live transcription stopped. Your audio recording is unaffected."
          );
        }
      }
    };

    recognitionRef.current = recognition;

    return () => {
      shouldRestartRef.current = false;
      acceptResultsRef.current = false;
      recognition.onstart = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try {
        recognition.abort();
      } catch {
        /* Browser may already have released it. */
      }
      recognitionRef.current = null;
    };
  }, [lang]);

  const start = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition) {
      setError("Speech recognition is not supported in this browser.");
      return;
    }
    if (shouldRestartRef.current) return;
    shouldRestartRef.current = true;
    acceptResultsRef.current = true;
    try {
      recognition.start();
    } catch {
      shouldRestartRef.current = false;
      setError(
        "Live transcription could not start. Your audio recording is unaffected."
      );
    }
  }, []);

  const stop = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    shouldRestartRef.current = false;
    try {
      recognition.stop();
    } catch {
      // Already stopped — ignore
    }
    setIsListening(false);
  }, []);

  const reset = useCallback(() => {
    shouldRestartRef.current = false;
    acceptResultsRef.current = false;
    transcriptRef.current = "";
    try {
      recognitionRef.current?.abort();
    } catch {
      /* Already stopped. */
    }
    setIsListening(false);
    setFinalTranscript("");
    setInterimTranscript("");
    setError(null);
  }, []);

  const updateFinalTranscript = useCallback((text: string) => {
    transcriptRef.current = text;
    setFinalTranscript(text);
  }, []);

  return {
    isSupported,
    isListening,
    interimTranscript,
    finalTranscript,
    error,
    start,
    stop,
    reset,
    setFinalTranscript: updateFinalTranscript,
  };
}
