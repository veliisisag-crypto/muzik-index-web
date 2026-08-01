"use client";

import { useState } from "react";
import YouTubePlayer, { YouTubeQueueItem } from "@/components/YouTubePlayer";
import { YouTubeSearchResult } from "@/app/api/youtube-search/route";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";

export default function AramaPage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<YouTubeSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queue, setQueue] = useState<YouTubeQueueItem[]>([]);

  const search = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/youtube-search?q=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Arama başarısız oldu");
        setResults([]);
        return;
      }
      setResults(data.results ?? []);
    } catch {
      setError("Ağ hatası - internet bağlantını kontrol et");
    } finally {
      setLoading(false);
    }
  };

  const { supported: micSupported, listening, start, stop } = useSpeechRecognition(
    (transcript) => {
      setQuery(transcript);
      search(transcript);
    }
  );

  // Tıklanan sonuçtan başlayıp aramadaki kalan sonuçlarla devam eden bir
  // kuyruk kurar - tek bir video değil, bir "liste" çalma deneyimi.
  const playFrom = (idx: number) => {
    setQueue(results.slice(idx).map(({ videoId, title, channelTitle }) => ({
      videoId,
      title,
      channelTitle,
    })));
  };

  return (
    <div className="max-w-xl mx-auto w-full p-4 flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold mb-1">YouTube&apos;da Ara</h1>
        <p className="text-sm text-neutral-500">
          Şarkı/sanatçı ara, sonuçlardan birine tıkla - YouTube&apos;un resmi
          oynatıcısıyla çalınır (indirme yapılmaz).
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          search(query);
        }}
        className="flex items-center gap-2"
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ör: tarkan kuzu kuzu"
          className="flex-1 min-w-0 px-4 py-3 rounded-full border border-neutral-300 focus:outline-none focus:border-violet-500"
        />
        {micSupported && (
          <button
            type="button"
            onClick={listening ? stop : start}
            className={`w-12 h-12 shrink-0 rounded-full flex items-center justify-center text-xl transition-colors ${
              listening ? "bg-red-500 text-white" : "bg-neutral-100 text-neutral-700"
            }`}
            aria-label="Sesli arama"
          >
            🎤
          </button>
        )}
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-3 rounded-full bg-violet-600 text-white font-medium shrink-0 disabled:opacity-50"
        >
          {loading ? "Aranıyor..." : "Ara"}
        </button>
      </form>

      {error && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error}
        </div>
      )}

      {queue.length > 0 && <YouTubePlayer queue={queue} />}

      {results.length > 0 && (
        <ul className="flex flex-col gap-2">
          {results.map((r, idx) => (
            <li key={r.videoId}>
              <button
                type="button"
                onClick={() => playFrom(idx)}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg bg-neutral-50 hover:bg-neutral-100 text-left"
              >
                {r.thumbnailUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={r.thumbnailUrl}
                    alt=""
                    className="w-16 h-16 rounded-lg object-cover shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <div className="font-medium truncate">{r.title}</div>
                  <div className="text-sm text-neutral-500 truncate">{r.channelTitle}</div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
