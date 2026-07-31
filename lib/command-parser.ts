// lib/command-parser.ts
// "bugün hardrock çal" / "romantik türkçe olsun" gibi serbest metin komutları,
// bilinen tür/mood/dil taksonomisine karşı eşleştirip bir dizi hedef etikete
// çevirir. Basit kural-tabanlı bir eşleştiricidir - NLP modeli kullanmaz.

import { Track } from "./db";
import {
  SUGGESTED_GENRES,
  SUGGESTED_MOODS,
  SUGGESTED_LANGUAGES,
  SYNONYMS,
  normalizeText,
  asciiFold,
} from "./tags";

const FILLER_WORDS = new Set([
  "bugün",
  "şimdi",
  "olsun",
  "çal",
  "çalar",
  "mısın",
  "misin",
  "lütfen",
  "bana",
  "biraz",
  "müzik",
  "müziği",
  "şarkı",
  "şarkısı",
  "tarzında",
  "tarz",
  "ve",
  "ile",
]);

interface Lookup {
  exact: Map<string, string>; // normalize edilmiş -> kanonik etiket
  folded: Map<string, string>; // ascii-katlanmış -> kanonik etiket
}

function buildLookup(): Lookup {
  const exact = new Map<string, string>();
  const folded = new Map<string, string>();

  const register = (canonical: string) => {
    exact.set(normalizeText(canonical), canonical);
    folded.set(asciiFold(canonical), canonical);
  };

  [...SUGGESTED_GENRES, ...SUGGESTED_MOODS, ...SUGGESTED_LANGUAGES].forEach(register);

  for (const [variant, canonical] of Object.entries(SYNONYMS)) {
    exact.set(normalizeText(variant), canonical);
    folded.set(asciiFold(variant), canonical);
  }

  return { exact, folded };
}

let cachedLookup: Lookup | null = null;
function getLookup(): Lookup {
  if (!cachedLookup) cachedLookup = buildLookup();
  return cachedLookup;
}

function resolveTag(phrase: string): string | null {
  const { exact, folded } = getLookup();
  const normalized = normalizeText(phrase);
  if (exact.has(normalized)) return exact.get(normalized)!;
  const foldedPhrase = asciiFold(phrase);
  if (folded.has(foldedPhrase)) return folded.get(foldedPhrase)!;
  return null;
}

export interface ParsedCommand {
  matchedTags: string[];
  unrecognizedWords: string[];
}

/** Komut metnini bilinen etiketlere ayrıştırır (1-2 kelimelik öbekleri dener). */
export function parseCommand(commandText: string): ParsedCommand {
  const words = normalizeText(commandText)
    .split(/\s+/)
    .filter((w) => w.length > 0 && !FILLER_WORDS.has(w));

  const matchedTags = new Set<string>();
  const unrecognizedWords: string[] = [];

  let i = 0;
  while (i < words.length) {
    // Önce iki kelimelik öbeği dene (ör. "kıpır kıpır", "hard rock").
    if (i + 1 < words.length) {
      const twoWord = `${words[i]} ${words[i + 1]}`;
      const tag = resolveTag(twoWord);
      if (tag) {
        matchedTags.add(tag);
        i += 2;
        continue;
      }
    }
    const tag = resolveTag(words[i]);
    if (tag) {
      matchedTags.add(tag);
    } else {
      unrecognizedWords.push(words[i]);
    }
    i += 1;
  }

  return { matchedTags: [...matchedTags], unrecognizedWords };
}

export interface QueueTrackResult {
  track: Track;
  score: number;
}

/**
 * Komuttan çıkan etiketlere göre parçaları skorlar (kaç etiket eşleşti) ve
 * en az bir eşleşmesi olanları en yüksek skordan en düşüğe sıralar.
 * Hiçbir etiket eşleşmezse (komut tanınamadıysa) tüm kütüphaneyi döner.
 */
export function matchTracks(tracks: Track[], parsed: ParsedCommand): QueueTrackResult[] {
  if (parsed.matchedTags.length === 0) {
    return tracks.map((track) => ({ track, score: 0 }));
  }

  const wanted = new Set(parsed.matchedTags);
  const scored: QueueTrackResult[] = [];

  for (const track of tracks) {
    const trackTags = [
      ...track.genres,
      ...track.moods,
      ...(track.language ? [track.language] : []),
    ];
    const score = trackTags.filter((t) => wanted.has(t)).length;
    if (score > 0) scored.push({ track, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored;
}
