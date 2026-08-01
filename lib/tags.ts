// lib/tags.ts
// Uygulama genelinde kullanılan tür/mood/dil taksonomisi ve eş anlamlı sözlüğü.
// Kullanıcı bu listelerin dışında da serbest metinle yeni etiket ekleyebilir -
// burada sadece öneri/otomatik-eşleştirme için bilinen kelime dağarcığı tutulur.

export const SUGGESTED_GENRES = [
  "pop",
  "rock",
  "hardrock",
  "metal",
  "rap",
  "klasik",
  "caz",
  "elektronik",
  "salsa",
  "bachata",
  "tango",
  "arabesk",
  "halk müziği",
  "türkü",
] as const;

export const SUGGESTED_MOODS = [
  "enerjik",
  "kıpır kıpır",
  "neşeli",
  "romantik",
  "hüzünlü",
  "sakin",
  "nostaljik",
  "hareketli",
  "melankolik",
] as const;

export const SUGGESTED_LANGUAGES = [
  "Türkçe",
  "İngilizce",
  "İspanyolca",
  "Fransızca",
  "Diğer",
] as const;

// Komut ayrıştırıcının bir kelimeyi doğrudan taksonomideki bir etikete
// eşleyebilmesi için eş anlamlı/varyant sözlüğü. Anahtar: normalize edilmiş
// varyant, değer: taksonomideki kanonik etiket.
export const SYNONYMS: Record<string, string> = {
  "hard rock": "hardrock",
  "hard rocktan": "hardrock",
  "rap müzik": "rap",
  "hiphop": "rap",
  "hip hop": "rap",
  "klasik müzik": "klasik",
  "jazz": "caz",
  "elektronik müzik": "elektronik",
  "halk": "halk müziği",
  "turku": "türkü",
  "kipir kipir": "kıpır kıpır",
  "kıpır": "kıpır kıpır",
  "eglenceli": "neşeli",
  "eğlenceli": "neşeli",
  "mutlu": "neşeli",
  "duygusal": "romantik",
  "hüzünlü şarkı": "hüzünlü",
  "üzücü": "hüzünlü",
  "sakinleştirici": "sakin",
  "yavaş": "sakin",
  "slow": "sakin",
  "hareketli müzik": "hareketli",
  "ingilizce": "İngilizce",
  "türkce": "Türkçe",
  "turkce": "Türkçe",
  "ispanyolca": "İspanyolca",
  "fransizca": "Fransızca",
};

// iTunes Search API'nin döndürdüğü (İngilizce) tür adlarını, elimizdeki
// taksonomideki karşılığına eşler. Eşleşme bulunamazsa API'nin döndürdüğü ham
// tür adı olduğu gibi serbest etiket olarak kullanılır (bkz. lib/metadata-lookup.ts).
const REMOTE_GENRE_MAP: Record<string, string> = {
  "hip-hop/rap": "rap",
  "hip hop/rap": "rap",
  "hip-hop": "rap",
  rap: "rap",
  pop: "pop",
  rock: "rock",
  "alternative": "rock",
  metal: "metal",
  classical: "klasik",
  jazz: "caz",
  electronic: "elektronik",
  dance: "elektronik",
  latin: "salsa",
  "world": "halk müziği",
};

export function mapRemoteGenre(genre: string): string {
  const key = genre.toLowerCase().trim();
  return REMOTE_GENRE_MAP[key] ?? genre;
}

// Ses çözümlemesi (enerji/tempo) net bir mood sinyali vermediğinde (ör. orta
// tempolu bir parça) tamamen etiketsiz bırakmak yerine, türe dayalı kaba bir
// öneri sunuyoruz. Bu da kesin değil - sadece enerji/tempo sinyali yokken
// devreye giren ikinci bir tahmin katmanı.
const GENRE_MOOD_HINTS: Record<string, string[]> = {
  pop: ["neşeli"],
  rock: ["enerjik"],
  hardrock: ["enerjik", "kıpır kıpır"],
  metal: ["enerjik"],
  rap: ["enerjik"],
  klasik: ["sakin"],
  caz: ["sakin", "romantik"],
  elektronik: ["enerjik", "kıpır kıpır"],
  salsa: ["enerjik", "kıpır kıpır"],
  bachata: ["romantik"],
  tango: ["romantik"],
  arabesk: ["hüzünlü"],
  "halk müziği": ["nostaljik"],
  türkü: ["nostaljik"],
};

/** Verilen tür listesinden ilk eşleşen tür için mood önerisi döner, yoksa []. */
export function moodHintForGenres(genres: string[]): string[] {
  for (const genre of genres) {
    const hint = GENRE_MOOD_HINTS[genre.toLowerCase().trim()];
    if (hint) return hint;
  }
  return [];
}

export function normalizeText(input: string): string {
  return input.toLocaleLowerCase("tr-TR").trim().replace(/\s+/g, " ");
}

// Türkçe karaktersiz (ASCII) klavye/konuşma-metne-çevirme çıktılarıyla eşleşme
// yakalayabilmek için ikinci bir katlama - sadece eşleştirmede kullanılır,
// gösterimde asla kullanılmaz.
export function asciiFold(input: string): string {
  return input
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/İ/g, "i")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ç/g, "c");
}
