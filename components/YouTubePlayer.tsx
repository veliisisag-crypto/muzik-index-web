"use client";

// Resmi YouTube IFrame Player API - gerçek video görüntüsüyle, YouTube'un
// izin verdiği tek güvenilir yol. Önceki sürüm (InnerTube ile ses-only
// stream çözme) YouTube'un resmi olmayan iç API'sine dayanıyordu ve YouTube
// imza/bot-doğrulama algoritmasını değiştirdiğinde çalışmayı durdurdu - bu
// embed ise YouTube'un kendi player'ı olduğu için öyle kırılmaz.

import { useEffect, useRef, useState, useCallback } from "react";

export interface YouTubeQueueItem {
  videoId: string;
  title: string;
  channelTitle: string;
}

interface YouTubePlayerProps {
  queue: YouTubeQueueItem[];
}

interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  destroy: () => void;
}

interface YTPlayerStateEvent {
  data: number;
}

interface YTNamespace {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: YTPlayerStateEvent) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: { ENDED: number; PLAYING: number; PAUSED: number };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiLoadPromise) return apiLoadPromise;

  apiLoadPromise = new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve(window.YT!);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
  });
  return apiLoadPromise;
}

export default function YouTubePlayer({ queue }: YouTubePlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const [prevQueue, setPrevQueue] = useState(queue);
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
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

  // Oynatıcıyı sadece bir kez kur - sonraki videolar loadVideoById ile
  // aynı iframe üzerinden değişir (yeniden oluşturmaya gerek yok).
  useEffect(() => {
    let cancelled = false;
    const firstVideoId = queue[0]?.videoId;
    if (!firstVideoId || !containerRef.current) return;

    loadYouTubeIframeApi().then((YT) => {
      if (cancelled || !containerRef.current || playerRef.current) return;
      playerRef.current = new YT.Player(containerRef.current, {
        videoId: firstVideoId,
        width: "100%",
        height: "100%",
        playerVars: { autoplay: 1, playsinline: 1 },
        events: {
          onReady: () => setReady(true),
          onStateChange: (event) => {
            if (event.data === YT.PlayerState.ENDED) goNext();
          },
          onError: () => setError("Bu video oynatılamıyor - sonrakine geçmeyi dene"),
        },
      });
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, []);

  // Aktif video değiştiğinde (kuyrukta ilerleme ya da yeni arama) mevcut
  // iframe'i yeniden kurmadan sadece videoyu değiştir.
  useEffect(() => {
    if (!ready || !current || !playerRef.current) return;
    setError(null);
    playerRef.current.loadVideoById(current.videoId);

    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: current.title,
        artist: current.channelTitle,
      });
    }
  }, [current, ready]);

  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.setActionHandler("play", () => playerRef.current?.playVideo());
    navigator.mediaSession.setActionHandler("pause", () => playerRef.current?.pauseVideo());
    navigator.mediaSession.setActionHandler("previoustrack", goPrev);
    navigator.mediaSession.setActionHandler("nexttrack", goNext);
    return () => {
      navigator.mediaSession.setActionHandler("play", null);
      navigator.mediaSession.setActionHandler("pause", null);
      navigator.mediaSession.setActionHandler("previoustrack", null);
      navigator.mediaSession.setActionHandler("nexttrack", null);
    };
  }, [goPrev, goNext]);

  return (
    <div className="rounded-2xl border border-neutral-200 p-4 flex flex-col gap-3">
      <div ref={containerRef} className="w-full aspect-video rounded-xl overflow-hidden bg-black" />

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
          onClick={goNext}
          disabled={queue.length < 2}
          className="w-11 h-11 rounded-full flex items-center justify-center text-xl bg-neutral-100 hover:bg-neutral-200 disabled:opacity-40"
          aria-label="Sonraki"
        >
          ⏭
        </button>
      </div>

      {queue.length > 0 && (
        <div className="text-xs text-neutral-400 text-center">
          Kuyrukta {queue.length} video · {index + 1}. sırada
        </div>
      )}
    </div>
  );
}
