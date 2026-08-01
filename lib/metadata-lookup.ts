// lib/metadata-lookup.ts
//
// ID3 etiketi eksik/yetersizse (sanatçı ya da tür bulunamadıysa) dosya
// adından "Sanatçı - Parça Adı" gibi kalıpları çözümleyip, iTunes Search
// API'den (anahtar/kayıt gerektirmeyen, tarayıcıdan doğrudan çağrılabilen
// herkese açık uç nokta) sanatçı/albüm/tür bilgisini tamamlamaya çalışır.
//
// Bu API tempo/ritim vermiyor - o zaten lib/analysis.ts içinde Web Audio ile
// dosyanın kendisinden yerel olarak tahmin ediliyor. Burada sadece
// sanatçı/tür doğrulaması ve tamamlaması yapılıyor.

const TRACK_NUMBER_PREFIX = /^\s*\(?\d{1,3}\)?[\s.\-_]+/;
const SEPARATORS = [" - ", " – ", "_-_"];

export interface FileNameHints {
  artist: string;
  title: string;
}

/** "01 - Sanatçı - Parça Adı.mp3" gibi yaygın dosya adı kalıplarından sanatçı/parça çıkarır. */
export function parseFileNameHints(fileName: string): FileNameHints {
  const withoutExt = fileName.replace(/\.[^.]+$/, "");
  const cleaned = withoutExt.replace(TRACK_NUMBER_PREFIX, "").trim();

  for (const sep of SEPARATORS) {
    const idx = cleaned.indexOf(sep);
    if (idx > 0) {
      return {
        artist: cleaned.slice(0, idx).trim(),
        title: cleaned.slice(idx + sep.length).trim(),
      };
    }
  }
  return { artist: "", title: cleaned.replace(/_/g, " ").trim() };
}

export interface RemoteTrackMetadata {
  artist: string;
  album: string;
  genre: string;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error(`${ms}ms zaman aşımı`)), ms);
    }),
  ]);
}

interface ITunesSearchResult {
  artistName?: string;
  collectionName?: string;
  primaryGenreName?: string;
}

/**
 * iTunes Search API'den sanatçı/albüm/tür arar. Ağ yoksa, zaman aşımına
 * uğrarsa ya da hiç sonuç bulunamazsa sessizce null döner - dosya yine de
 * yerelden elde edilen bilgilerle indekslenmeye devam eder.
 */
export async function lookupTrackMetadata(
  hints: FileNameHints
): Promise<RemoteTrackMetadata | null> {
  const term = [hints.artist, hints.title].filter(Boolean).join(" ").trim();
  if (!term) return null;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return null;

  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
      term
    )}&media=music&entity=song&limit=1`;
    const res = await withTimeout(fetch(url), 8_000);
    if (!res.ok) return null;
    const data = (await res.json()) as { results?: ITunesSearchResult[] };
    const best = data.results?.[0];
    if (!best) return null;
    return {
      artist: best.artistName ?? "",
      album: best.collectionName ?? "",
      genre: best.primaryGenreName ?? "",
    };
  } catch {
    return null;
  }
}
