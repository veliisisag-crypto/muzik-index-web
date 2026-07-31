// lib/analysis.ts
// Yüklenen bir ses dosyasından ID3 etiketlerini okur, Web Audio API ile temel
// akustik özellikleri (enerji, tempo) çıkarır ve bundan kaba bir mood önerisi
// türetir. Bu KESİN bir tür/dil/mood sınıflandırması DEĞİLDİR - sadece bir
// başlangıç noktası; kullanıcı kütüphane sayfasında düzeltebilir.

import { parseBlob } from "music-metadata";
import { guess } from "web-audio-beat-detector";
import type { NewTrack } from "./db";

export interface AnalysisProgress {
  stage: "etiket" | "ses-cozumleme" | "tempo" | "tamam";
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

function guessMoods(energyScore: number | null, tempoBpm: number | null): string[] {
  if (energyScore === null || tempoBpm === null) return [];
  const moods: string[] = [];
  if (energyScore >= 65 && tempoBpm >= 110) moods.push("enerjik", "kıpır kıpır");
  else if (energyScore <= 35 && tempoBpm <= 95) moods.push("sakin", "romantik");
  else moods.push("hareketli");
  return moods;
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
  } catch {
    // ID3 etiketi okunamadı ya da zaman aşımına uğradı - dosya adına dayalı
    // varsayılanlarla devam et.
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

  return {
    blob: file,
    fileName: file.name,
    title,
    artist,
    album,
    genres,
    moods: guessMoods(energyScore, tempoBpm),
    language: null,
    tempoBpm,
    energyScore,
    durationSec,
    dateAdded: Date.now(),
  };
}
