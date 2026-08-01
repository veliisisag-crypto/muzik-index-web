// lib/db.ts
// Tüm müzik kütüphanesi IndexedDB'de tutulur - backend yok, her şey cihaz
// üzerinde. Ses dosyaları Blob olarak, etiketler/analiz sonuçları düz alanlar
// olarak aynı kayıtta saklanır.

import { openDB, DBSchema, IDBPDatabase } from "idb";

export interface Track {
  id: string;
  blob: Blob;
  fileName: string;
  // Klasör taramasıyla eklenen parçalar için tekrar taramada aynı dosyayı
  // ikinci kez eklememek adına benzersiz bir kaynak anahtarı (göreli yol).
  // Elle (dosya seçiciyle) yüklenenlerde undefined.
  sourceKey?: string;
  title: string;
  artist: string;
  album: string;
  genres: string[];
  moods: string[];
  language: string | null;
  tempoBpm: number | null;
  energyScore: number | null; // 0-100
  durationSec: number | null;
  dateAdded: number;
  playCount: number;
  lastPlayedAt: number | null;
}

export type NewTrack = Omit<Track, "id" | "playCount" | "lastPlayedAt">;

interface MusicIndexDB extends DBSchema {
  tracks: {
    key: string;
    value: Track;
    indexes: { "by-dateAdded": number };
  };
  settings: {
    key: string;
    value: unknown;
  };
}

const DB_NAME = "muzik-index";
const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<MusicIndexDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<MusicIndexDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          const store = db.createObjectStore("tracks", { keyPath: "id" });
          store.createIndex("by-dateAdded", "dateAdded");
        }
        if (oldVersion < 2) {
          db.createObjectStore("settings");
        }
      },
    });
  }
  return dbPromise;
}

/** Klasör bağlantısı gibi cihaza özel tekil ayarlar için basit anahtar-değer deposu. */
export async function getSetting<T>(key: string): Promise<T | undefined> {
  const db = await getDb();
  return (await db.get("settings", key)) as T | undefined;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  const db = await getDb();
  await db.put("settings", value, key);
}

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function addTrack(track: NewTrack): Promise<Track> {
  const db = await getDb();
  const full: Track = {
    ...track,
    id: makeId(),
    playCount: 0,
    lastPlayedAt: null,
  };
  await db.put("tracks", full);
  return full;
}

export async function listTracks(): Promise<Track[]> {
  const db = await getDb();
  const all = await db.getAllFromIndex("tracks", "by-dateAdded");
  return all.reverse(); // en yeni eklenen önce
}

export async function getTrack(id: string): Promise<Track | undefined> {
  const db = await getDb();
  return db.get("tracks", id);
}

export async function updateTrack(
  id: string,
  patch: Partial<Pick<Track, "title" | "artist" | "album" | "genres" | "moods" | "language">>
): Promise<void> {
  const db = await getDb();
  const existing = await db.get("tracks", id);
  if (!existing) return;
  await db.put("tracks", { ...existing, ...patch });
}

export async function recordPlay(id: string): Promise<void> {
  const db = await getDb();
  const existing = await db.get("tracks", id);
  if (!existing) return;
  await db.put("tracks", {
    ...existing,
    playCount: existing.playCount + 1,
    lastPlayedAt: Date.now(),
  });
}

export async function deleteTrack(id: string): Promise<void> {
  const db = await getDb();
  await db.delete("tracks", id);
}

/** Klasör taramasında zaten eklenmiş dosyaları atlamak için mevcut kaynak anahtarları. */
export async function listSourceKeys(): Promise<Set<string>> {
  const tracks = await listTracks();
  return new Set(tracks.map((t) => t.sourceKey).filter((k): k is string => !!k));
}

/**
 * Kütüphanedeki TÜM parçaları siler (klasör bağlantısı/ayarlar etkilenmez).
 * Eski/yanlış analiz edilmiş bir kütüphaneyi tamamen sıfırlayıp aynı klasörü
 * yeniden taratmak için kullanılır - dedup mekanizması sourceKey'i zaten
 * kütüphanede var sayıp eski (hatalı) kayıtları bir daha işlemediğinden, bu
 * tek gerçek "yeniden başlat" yolu.
 */
export async function clearLibrary(): Promise<void> {
  const db = await getDb();
  await db.clear("tracks");
}
