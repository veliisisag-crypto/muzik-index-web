"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Track, recordPlay } from "@/lib/db";

interface PlayerProps {
  queue: Track[];
  queueLabel?: string;
}

export default function Player({ queue, queueLabel }: PlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [prevQueue, setPrevQueue] = useState(queue);
  const [index, setIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const objectUrlRef = useRef<string | null>(null);

  // Yeni bir komut/kuyruk geldiğinde baştan başla. Bunu bir effect yerine
  // render sırasında yapıyoruz (React'in "adjusting state during render"
  // deseni) - fazladan bir effect turu tetiklemeden aynı render'da düzelir.
  if (queue !== prevQueue) {
    setPrevQueue(queue);
    setIndex(0);
  }

  const current = queue[index] ?? null;

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.play().then(() => setIsPlaying(true));
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, []);

  const goNext = useCallback(() => {
    setIndex((i) => (queue.length === 0 ? 0 : (i + 1) % queue.length));
  }, [queue.length]);

  const goPrev = useCallback(() => {
    setIndex((i) => (queue.length === 0 ? 0 : (i - 1 + queue.length) % queue.length));
  }, [queue.length]);

  // Aktif parça değiştiğinde audio kaynağını güncelle ve çalmaya başla.
  useEffect(() => {
    if (!current || !audioRef.current) return;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(current.blob);
    objectUrlRef.current = url;
    audioRef.current.src = url;
    audioRef.current.play().then(
      () => setIsPlaying(true),
      () => setIsPlaying(false)
    );
    recordPlay(current.id);

    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: current.title,
        artist: current.artist || "Bilinmeyen sanatçı",
        album: current.album || "",
      });
    }

    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [current]);

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.setActionHandler("play", togglePlay);
    navigator.mediaSession.setActionHandler("pause", togglePlay);
    navigator.mediaSession.setActionHandler("previoustrack", goPrev);
    navigator.mediaSession.setActionHandler("nexttrack", goNext);
    return () => {
      navigator.mediaSession.setActionHandler("play", null);
      navigator.mediaSession.setActionHandler("pause", null);
      navigator.mediaSession.setActionHandler("previoustrack", null);
      navigator.mediaSession.setActionHandler("nexttrack", null);
    };
  }, [togglePlay, goPrev, goNext]);

  if (queue.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-neutral-300 p-6 text-center text-neutral-400">
        Henüz bir çalma listesi yok. Yukarıdan bir komut yaz.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-neutral-200 p-4 flex flex-col gap-3">
      {queueLabel && <div className="text-xs text-neutral-400">{queueLabel}</div>}
      <div>
        <div className="font-semibold text-lg truncate">{current?.title}</div>
        <div className="text-sm text-neutral-500 truncate">
          {current?.artist || "Bilinmeyen sanatçı"}
        </div>
      </div>
      <audio
        ref={audioRef}
        onEnded={goNext}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        className="hidden"
      />
      <div className="flex items-center justify-center gap-6 pt-1">
        <button
          type="button"
          onClick={goPrev}
          className="w-11 h-11 rounded-full flex items-center justify-center text-xl bg-neutral-100 hover:bg-neutral-200"
          aria-label="Önceki"
        >
          ⏮
        </button>
        <button
          type="button"
          onClick={togglePlay}
          className="w-14 h-14 rounded-full flex items-center justify-center text-2xl bg-violet-600 text-white hover:bg-violet-700"
          aria-label={isPlaying ? "Duraklat" : "Oynat"}
        >
          {isPlaying ? "⏸" : "▶"}
        </button>
        <button
          type="button"
          onClick={goNext}
          className="w-11 h-11 rounded-full flex items-center justify-center text-xl bg-neutral-100 hover:bg-neutral-200"
          aria-label="Sonraki"
        >
          ⏭
        </button>
      </div>
      <div className="text-xs text-neutral-400 text-center">
        Kuyrukta {queue.length} şarkı · {index + 1}. sırada
      </div>
    </div>
  );
}
