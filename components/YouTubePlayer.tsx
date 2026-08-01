"use client";

// YouTube'un resmi IFrame Player API'siyle (indirme yok, sadece resmi gömülü
// oynatıcı) bir kuyruktaki videoları art arda çalar. Video bir bittiğinde
// (onStateChange -> ENDED) otomatik olarak kuyruktaki sıradaki videoya geçer -
// tıpkı yerel kütüphane çalarındaki (components/Player.tsx) davranış gibi.

import { useEffect, useRef, useState, useCallback } from "react";

export interface YouTubeQueueItem {
  videoId: string;
  title: string;
  channelTitle: string;
}

interface YTPlayerLike {
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  destroy: () => void;
}

interface YTPlayerEventLike {
  data: number;
}

interface YTNamespaceLike {
  Player: new (
    element: HTMLElement,
    options: {
      videoId?: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, number | string>;
      events?: {
        onStateChange?: (event: YTPlayerEventLike) => void;
      };
    }
  ) => YTPlayerLike;
  PlayerState: { ENDED: number; PLAYING: number; PAUSED: number };
}

declare global {
  interface Window {
    YT?: YTNamespaceLike;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let iframeApiLoadPromise: Promise<YTNamespaceLike> | null = null;

/** youtube.com/iframe_api script'ini sayfada bir kez yükler, sonraki çağrılarda aynı promise'i döner. */
function loadIframeApi(): Promise<YTNamespaceLike> {
  if (window.YT) return Promise.resolve(window.YT);
  if (iframeApiLoadPromise) return iframeApiLoadPromise;

  iframeApiLoadPromise = new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve(window.YT!);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
  });
  return iframeApiLoadPromise;
}

interface YouTubePlayerProps {
  queue: YouTubeQueueItem[];
}

export default function YouTubePlayer({ queue }: YouTubePlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerLike | null>(null);
  const [prevQueue, setPrevQueue] = useState(queue);
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);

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

  // Oynatıcıyı bir kez oluştur.
  useEffect(() => {
    if (!containerRef.current) return;
    let destroyed = false;
    loadIframeApi().then((YT) => {
      if (destroyed || !containerRef.current) return;
      playerRef.current = new YT.Player(containerRef.current, {
        width: "100%",
        height: "220",
        playerVars: { playsinline: 1 },
        events: {
          onStateChange: (event) => {
            if (event.data === YT.PlayerState.ENDED) goNext();
          },
        },
      });
      setReady(true);
    });
    return () => {
      destroyed = true;
      playerRef.current?.destroy();
      playerRef.current = null;
    };
    // Kuyruk/goNext değiştiğinde oynatıcıyı yeniden kurmuyoruz - sadece video
    // değiştiğinde loadVideoById ile güncelliyoruz (aşağıdaki effect).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Aktif video değiştiğinde oynatıcıyı güncelle.
  useEffect(() => {
    if (!ready || !current || !playerRef.current) return;
    playerRef.current.loadVideoById(current.videoId);

    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: current.title,
        artist: current.channelTitle,
      });
    }
  }, [ready, current]);

  return (
    <div className="rounded-2xl border border-neutral-200 p-4 flex flex-col gap-3">
      <div className="rounded-xl overflow-hidden bg-black">
        <div ref={containerRef} />
      </div>

      {current && (
        <div>
          <div className="font-semibold text-base truncate">{current.title}</div>
          <div className="text-sm text-neutral-500 truncate">{current.channelTitle}</div>
        </div>
      )}

      {queue.length > 1 && (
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
            onClick={goNext}
            className="w-11 h-11 rounded-full flex items-center justify-center text-xl bg-neutral-100 hover:bg-neutral-200"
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
