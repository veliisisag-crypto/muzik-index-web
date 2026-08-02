"use client";

// MYT Müzik'in kullandığı yöntemin aynısı: resmi YouTube embed/iframe
// oynatıcısı YOK. Bunun yerine sunucudaki /api/stream/[videoId] rotası
// YouTube'un iç API'si (InnerTube) üzerinden ses-only stream'i çözüp bir
// <audio> kaynağı olarak sunuyor, biz de onu doğrudan çalıyoruz.
//
// Bu yöntem YouTube'un resmi olarak izin verdiği erişimin dışında - YouTube
// imza/şifre çözme algoritmasını değiştirdiğinde ya da bot doğrulaması
// zorunlu kıldığında akış bozulabilir (bkz. app/api/stream/[videoId]/route.ts
// başındaki not).

import { useEffect, useRef, useState, useCallback } from "react";

export interface YouTubeQueueItem {
  videoId: string;
  title: string;
  channelTitle: string;
}

interface YouTubePlayerProps {
  queue: YouTubeQueueItem[];
}

export default function YouTubePlayer({ queue }: YouTubePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [prevQueue, setPrevQueue] = useState(queue);
  const [index, setIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (queue !== prevQueue) {
    setPrevQueue(queue);
    setIndex(0);
  }

  const current = queue[index] ?? null;

  const goNext = useCallback(() => {
    setIndex((i) => (queue.length === 0 ? 0 : (i + 1) % queue.length));
  }, [queue.length]);

  const goPrev = useCallback(() => {
    setIndex((i) => (queue.length === 0 ? 0 : (i - 1 + queue.length) % queue.length));
  }, [queue.length]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) audio.pause();
    else audio.play().catch(() => setError("Oynatma başlatılamadı"));
  }, [isPlaying]);

  // Aktif video değiştiğinde stream kaynağını güncelle ve çalmaya başla.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !current) return;
    setError(null);
    audio.src = `/api/stream/${current.videoId}`;
    audio.load();
    audio.play().catch(() => setError("Oynatma başlatılamadı - sonraki şarkıya geçmeyi dene"));

    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: current.title,
        artist: current.channelTitle,
      });
    }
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

  return (
    <div className="rounded-2xl border border-neutral-200 p-4 flex flex-col gap-3">
      <audio
        ref={audioRef}
        onEnded={goNext}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onError={() => setError("Bu şarkı çalınamadı - sonraki şarkıya geçmeyi dene")}
      />

      {current && (
        <div>
          <div className="font-semibold text-base truncate">{current.title}</div>
          <div className="text-sm text-neutral-500 truncate">{current.channelTitle}</div>
        </div>
      )}

      {error && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      {current && (
        <div className="flex items-center justify-center gap-6 pt-1">
          <button
            type="button"
            onClick={goPrev}
            disabled={queue.length < 2}
            className="w-11 h-11 rounded-full flex items-center justify-center text-xl bg-neutral-100 hover:bg-neutral-200 disabled:opacity-40"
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
            disabled={queue.length < 2}
            className="w-11 h-11 rounded-full flex items-center justify-center text-xl bg-neutral-100 hover:bg-neutral-200 disabled:opacity-40"
            aria-label="Sonraki"
          >
            ⏭
          </button>
        </div>
      )}

      {queue.length > 0 && (
        <div className="text-xs text-neutral-400 text-center">
          Kuyrukta {queue.length} video · {index + 1}. sırada
        </div>
      )}
    </div>
  );
}
