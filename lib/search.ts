// lib/search.ts
// Dosya adına göre arama için Türkçe karaktersiz (ASCII) katlama - sesli
// aramadan gelen ya da aksansız yazılan metinlerin de eşleşmesini sağlar.

export function foldTurkish(input: string): string {
  return input
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/i̇/g, "i")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ç/g, "c")
    .trim();
}

export function fileMatchesQuery(fileName: string, query: string): boolean {
  const q = foldTurkish(query).trim();
  if (!q) return true;
  return foldTurkish(fileName).includes(q);
}
