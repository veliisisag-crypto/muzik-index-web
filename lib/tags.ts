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
