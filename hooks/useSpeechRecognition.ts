"use client";

// Web Speech API'yi (tr-TR) sarmalayan küçük bir hook. CommandBox (kütüphane
// komutları) ve Arama sayfası (YouTube sesli arama) aynı ses tanıma
// mantığını kullanıyor, o yüzden burada tek yerde tutuluyor.

import { useRef, useState, useSyncExternalStore } from "react";

interface SpeechRecognitionResultLike {
  transcript: string;
}
interface SpeechRecognitionEventLike extends Event {
  results: { [index: number]: { [index: number]: SpeechRecognitionResultLike } };
}
interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

function getSpeechRecognitionCtor() {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}

// Statik bir tarayıcı özelliği (değişmez) - useSyncExternalStore ile
// hydration uyumsuzluğu yaratmadan okunur: sunucuda her zaman false,
// istemcide gerçek destek durumu.
function subscribeNoop() {
  return () => {};
}
function getSupportSnapshot() {
  return !!getSpeechRecognitionCtor();
}
function getSupportServerSnapshot() {
  return false;
}

export function useSpeechRecognition(onResult: (transcript: string) => void) {
  const [listening, setListening] = useState(false);
  const supported = useSyncExternalStore(
    subscribeNoop,
    getSupportSnapshot,
    getSupportServerSnapshot
  );
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const start = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    const recognition = new Ctor();
    recognition.lang = "tr-TR";
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      onResult(event.results[0][0].transcript);
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  };

  const stop = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  return { supported, listening, start, stop };
}
