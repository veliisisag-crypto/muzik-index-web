"use client";

import { useState } from "react";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";

interface CommandBoxProps {
  onSubmit: (text: string) => void;
}

export default function CommandBox({ onSubmit }: CommandBoxProps) {
  const [text, setText] = useState("");
  const { supported: micSupported, listening, start, stop } = useSpeechRecognition(
    (transcript) => {
      setText(transcript);
      onSubmit(transcript);
    }
  );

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
          onClick={listening ? stop : start}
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
