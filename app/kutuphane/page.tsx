"use client";

import { useEffect, useState } from "react";
import { Track, listTracks, updateTrack, deleteTrack, clearLibrary } from "@/lib/db";
import { SUGGESTED_GENRES, SUGGESTED_MOODS, SUGGESTED_LANGUAGES } from "@/lib/tags";
import TagChipEditor from "@/components/TagChipEditor";

function formatDuration(sec: number | null) {
  if (sec === null) return "-";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function KutuphanePage() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    listTracks().then((list) => {
      setTracks(list);
      setLoading(false);
    });
  }, []);

  const patchTrack = async (id: string, patch: Partial<Track>) => {
    await updateTrack(id, patch);
    setTracks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const remove = async (id: string) => {
    await deleteTrack(id);
    setTracks((prev) => prev.filter((t) => t.id !== id));
  };

  const resetLibrary = async () => {
    const confirmed = window.confirm(
      `${tracks.length} şarkı kalıcı olarak silinecek. Ses dosyalarının kendisi telefonundaki klasörde duruyor - Yükle sayfasından aynı klasörü yeniden tarayarak hepsini (yeni analizle) tekrar ekleyebilirsin. Emin misin?`
    );
    if (!confirmed) return;
    await clearLibrary();
    setTracks([]);
  };

  if (loading) {
    return <div className="p-6 text-neutral-500">Yükleniyor...</div>;
  }

  if (tracks.length === 0) {
    return (
      <div className="p-6 text-center text-neutral-500">
        Henüz şarkı yüklenmemiş.{" "}
        <a href="/yukle" className="text-violet-600 underline">
          Müzik yükle
        </a>{" "}
        sayfasından başlayabilirsin.
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto w-full p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between px-2">
        <h1 className="text-lg font-semibold">Kütüphane ({tracks.length})</h1>
        <button
          type="button"
          onClick={resetLibrary}
          className="text-xs text-red-500 hover:text-red-700 underline"
        >
          Kütüphaneyi Sıfırla
        </button>
      </div>
      {tracks.map((track) => {
        const expanded = expandedId === track.id;
        return (
          <div key={track.id} className="rounded-xl border border-neutral-200 overflow-hidden">
            <button
              type="button"
              className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left"
              onClick={() => setExpandedId(expanded ? null : track.id)}
            >
              <div className="min-w-0">
                <div className="font-medium truncate">{track.title}</div>
                <div className="text-sm text-neutral-500 truncate">
                  {track.artist || "Bilinmeyen sanatçı"} · {formatDuration(track.durationSec)}
                  {track.tempoBpm ? ` · ${track.tempoBpm} BPM` : ""}
                </div>
              </div>
              <span className="text-neutral-400 shrink-0">{expanded ? "▲" : "▼"}</span>
            </button>

            {expanded && (
              <div className="px-4 pb-4 flex flex-col gap-4 border-t border-neutral-100 pt-3">
                <TagChipEditor
                  label="Tür"
                  values={track.genres}
                  suggestions={SUGGESTED_GENRES}
                  onChange={(genres) => patchTrack(track.id, { genres })}
                />
                <TagChipEditor
                  label="Ruh hali"
                  values={track.moods}
                  suggestions={SUGGESTED_MOODS}
                  onChange={(moods) => patchTrack(track.id, { moods })}
                />
                <TagChipEditor
                  label="Dil"
                  values={track.language ? [track.language] : []}
                  suggestions={SUGGESTED_LANGUAGES}
                  singleSelect
                  onChange={(values) =>
                    patchTrack(track.id, { language: values[0] ?? null })
                  }
                />
                <div className="flex justify-between items-center text-sm text-neutral-400 pt-1">
                  <span>{track.playCount} kez çalındı</span>
                  <button
                    type="button"
                    onClick={() => remove(track.id)}
                    className="text-red-500 hover:text-red-700"
                  >
                    Sil
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
