// lib/analysis.ts
// Yüklenen bir ses dosyasından ID3 etiketlerini okur, Web Audio API ile temel
// akustik özellikleri (enerji, tempo) çıkarır ve bundan kaba bir mood önerisi
// türetir. Bu KESİN bir tür/dil/mood sınıflandırması DEĞİLDİR - sadece bir
// başlangıç noktası; kullanıcı kütüphane sayfasında düzeltebilir.

import { parseBlob } from "music-metadata";
import { guess } from "web-audio-beat-detector";
import type { NewTrack } from "./db";
import { parseFileNameHints, lookupTrackMetadata } from "./metadata-lookup";
import { mapRemoteGenre, moodHintForGenres } from "./tags";
import { mapIsoLanguageCode, guessLanguage } from "./language-guess";

export interface AnalysisProgress {
  stage: "etiket" | "internet-arama" | "ses-cozumleme" | "tempo" | "tamam";
}

/**
 * Bazı dosyalarda (özellikle bulut senkronlu/yavaş depolamadan okunan
 * klasörlerde) tek bir dosyanın okunması normalin çok üzerinde sürebiliyor.
 * Bu, tüm taramayı dakikalarca kilitlemesin diye her aşamaya bir üst süre
 * sınırı koyuyoruz - süre aşılırsa o aşama atlanır, tarama bir sonraki
 * dosyaya geçer.
 */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error(`${ms}ms zaman aşımı`)), ms);
    }),
  ]);
}

async function decodeAudio(file: File): Promise<AudioBuffer> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioContextCtor =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioContextCtor();
  try {
    return await ctx.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    ctx.close();
  }
}

function computeRmsEnergy(buffer: AudioBuffer): number {
  const channelData = buffer.getChannelData(0);
  // Uzun dosyalarda hız için örnekleyerek (her 50. örnek) yaklaşık RMS hesapla.
  const step = 50;
  let sumSquares = 0;
  let count = 0;
  for (let i = 0; i < channelData.length; i += step) {
    const sample = channelData[i];
    sumSquares += sample * sample;
    count++;
  }
  const rms = Math.sqrt(sumSquares / Math.max(count, 1));
  // RMS tipik olarak 0-0.5 aralığında dağılır; 0-100 skoruna kabaca ölçekle.
  return Math.max(0, Math.min(100, Math.round(rms * 250)));
}

/**
 * Eskiden enerji/tempo net bir eşiğe uymayan HER şarkı "hareketli" varsayılan
 * kutusuna düşüyordu (else dalı) - bu da pratikte kütüphanedeki her şeyin
 * "hareketli" etiketlenmesine yol açıyordu. Artık sadece gerçekten güçlü bir
 * sinyal varsa (belirgin yüksek ya da belirgin düşük enerji+tempo) bir öneri
 * yapıyoruz; aradaki belirsiz bölge için hiçbir mood dayatmıyoruz - kullanıcı
 * Kütüphane sayfasından elle etiketleyebilir.
 */
function guessMoods(energyScore: number | null, tempoBpm: number | null): string[] {
  if (energyScore === null || tempoBpm === null) return [];
  if (energyScore >= 60 || tempoBpm >= 125) return ["enerjik", "kıpır kıpır"];
  if (energyScore <= 30 && tempoBpm <= 90) return ["sakin", "romantik"];
  return [];
}

export async function analyzeFile(
  file: File,
  onProgress?: (p: AnalysisProgress) => void
): Promise<NewTrack> {
  onProgress?.({ stage: "etiket" });
  let title = file.name.replace(/\.[^.]+$/, "");
  let artist = "";
  let album = "";
  let genres: string[] = [];
  let durationSec: number | null = null;
  let language: string | null = null;

  try {
    const metadata = await withTimeout(
      parseBlob(file, { skipCovers: true, skipPostHeaders: true }),
      15_000
    );
    const common = metadata.common;
    if (common.title) title = common.title;
    if (common.artist) artist = common.artist;
    if (common.album) album = common.album;
    if (common.genre && common.genre.length > 0) genres = common.genre;
    if (metadata.format.duration) durationSec = Math.round(metadata.format.duration);
    language = mapIsoLanguageCode(common.language);
  } catch {
    // ID3 etiketi okunamadı ya da zaman aşımına uğradı - dosya adına dayalı
    // varsayılanlarla devam et.
  }

  // ID3 sanatçı ya da tür vermediyse, dosya adından ("Sanatçı - Parça Adı"
  // kalıbı) tahmin çıkarıp iTunes Search API'den (anahtar gerektirmeyen
  // herkese açık kaynak) tamamlamaya çalış. Ritim/tempo bu API'de yok - o
  // aşağıda ses dosyasının kendisinden tahmin ediliyor.
  if (!artist || genres.length === 0) {
    onProgress?.({ stage: "internet-arama" });
    const hints = parseFileNameHints(file.name);
    const remote = await lookupTrackMetadata({
      artist: artist || hints.artist,
      title: title || hints.title,
    });
    if (remote) {
      if (!artist && remote.artist) artist = remote.artist;
      if (!album && remote.album) album = remote.album;
      if (genres.length === 0 && remote.genre) genres = [mapRemoteGenre(remote.genre)];
    }
  }

  if (!language) {
    language = guessLanguage(`${title} ${artist} ${album}`, genres);
  }

  let energyScore: number | null = null;
  let tempoBpm: number | null = null;

  try {
    onProgress?.({ stage: "ses-cozumleme" });
    const audioBuffer = await withTimeout(decodeAudio(file), 30_000);
    energyScore = computeRmsEnergy(audioBuffer);
    durationSec = durationSec ?? Math.round(audioBuffer.duration);

    onProgress?.({ stage: "tempo" });
    const { bpm } = await withTimeout(
      guess(audioBuffer, { minTempo: 60, maxTempo: 200 }),
      15_000
    );
    tempoBpm = Math.round(bpm);
  } catch {
    // Ses çözümleme/tempo tahmini başarısız olursa (ör. desteklenmeyen format
    // ya da zaman aşımı) sessizce atla - kullanıcı etiketleri elle girebilir.
  }

  onProgress?.({ stage: "tamam" });

  // Enerji/tempodan net bir mood sinyali çıkmadıysa (belirsiz orta bölge),
  // tamamen etiketsiz bırakmak yerine türe dayalı kaba bir öneriyle tamamla.
  const moods = guessMoods(energyScore, tempoBpm);
  if (moods.length === 0) moods.push(...moodHintForGenres(genres));

  return {
    blob: file,
    fileName: file.name,
    title,
    artist,
    album,
    genres,
    moods,
    language,
    tempoBpm,
    energyScore,
    durationSec,
    dateAdded: Date.now(),
  };
}
