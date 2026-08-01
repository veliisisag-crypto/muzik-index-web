// lib/language-guess.ts
//
// ID3 etiketi dil bilgisi vermediğinde (çoğu dosyada vermiyor), başlık/
// sanatçı metnindeki dile özgü karakterlerden kaba bir tahmin çıkarır. Bu
// KESİN bir dil tespiti değildir - sadece güçlü bir sinyal olduğunda (ör.
// Türkçeye özgü ı/ğ/ş harfleri) bir öneri sunar; belirsizse hiçbir şey
// dayatmadan null döner (İngilizce'yi "varsayılan" yapıp yanlış etiketlemek,
// mood tahmininde daha önce yapılan "her şeyi hareketli işaretle" hatasının
// aynısı olurdu).

// ı/İ ve ğ/Ğ, ş/Ş Türkçeye özgüdür (başka yaygın Avrupa dilinde kullanılmaz).
const TURKISH_CHARS = /[ığşİĞŞ]/;
// ñ ve ters noktalama İspanyolcaya özgüdür.
const SPANISH_CHARS = /[ñ¿¡]/i;

const LATIN_DANCE_GENRES = new Set(["salsa", "bachata", "tango"]);

// ID3 etiketinde bazen ISO 639 dil kodu bulunur (ör. TLAN çerçevesi) - varsa
// metin sezgisinden önce buna güveniyoruz, çünkü etiketleyen kişi/araç
// tarafından elle girilmiş kesin bir bilgidir.
const ISO_LANGUAGE_MAP: Record<string, string> = {
  tur: "Türkçe",
  tr: "Türkçe",
  eng: "İngilizce",
  en: "İngilizce",
  spa: "İspanyolca",
  es: "İspanyolca",
  fre: "Fransızca",
  fra: "Fransızca",
  fr: "Fransızca",
};

export function mapIsoLanguageCode(code: string | undefined): string | null {
  if (!code) return null;
  return ISO_LANGUAGE_MAP[code.toLowerCase().trim()] ?? null;
}

export function guessLanguage(text: string, genres: string[]): string | null {
  if (TURKISH_CHARS.test(text)) return "Türkçe";
  if (SPANISH_CHARS.test(text)) return "İspanyolca";

  // Aksansız İspanyolca metin de olabilir (á/é/í/ó/ú her dilde rastlanabilir
  // tek başına yeterli sinyal değil) - tür bir Latin dans türüyse ve metinde
  // en az bir İspanyolca aksanı varsa bunu ikinci bir sinyal olarak say.
  const hasSpanishAccent = /[áéíóú]/i.test(text);
  const isLatinDanceGenre = genres.some((g) => LATIN_DANCE_GENRES.has(g.toLowerCase().trim()));
  if (hasSpanishAccent && isLatinDanceGenre) return "İspanyolca";

  return null;
}
