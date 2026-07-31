"use client";

import { useRef, useState, useSyncExternalStore } from "react";

// Web Speech API tipleri projede yok - minimal bir tanım yeterli.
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

interface CommandBoxProps {
  onSubmit: (text: string) => void;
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
function getMicSupportSnapshot() {
  return !!getSpeechRecognitionCtor();
}
function getMicSupportServerSnapshot() {
  return false;
}

export default function CommandBox({ onSubmit }: CommandBoxProps) {
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const micSupported = useSyncExternalStore(
    subscribeNoop,
    getMicSupportSnapshot,
    getMicSupportServerSnapshot
  );
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const startListening = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;

    const recognition = new Ctor();
    recognition.lang = "tr-TR";
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setText(transcript);
      onSubmit(transcript);
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    setListening(false);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onSubmit(text.trim());
      }}
      className="flex items-center gap-2"
    >
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder='Ör: "romantik türkçe olsun" ya da "hardrock çal"'
        className="flex-1 min-w-0 px-4 py-3 rounded-full border border-neutral-300 focus:outline-none focus:border-violet-500"
      />
      {micSupported && (
        <button
          type="button"
          onClick={listening ? stopListening : startListening}
          className={`w-12 h-12 shrink-0 rounded-full flex items-center justify-center text-xl transition-colors ${
            listening ? "bg-red-500 text-white" : "bg-neutral-100 text-neutral-700"
          }`}
          aria-label="Sesli komut"
        >
          🎤
        </button>
      )}
      <button
        type="submit"
        className="px-4 py-3 rounded-full bg-violet-600 text-white font-medium shrink-0"
      >
        Çal
      </button>
    </form>
  );
}
