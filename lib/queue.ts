// lib/queue.ts
// Eşleşen parçalardan bir çalma kuyruğu oluşturur: en az çalınanlar öne
// alınır (aynı komutu tekrar tekrar verince hep aynı birkaç şarkıyı
// duymamak için), skoru eşit olanlar arasında hafifçe karıştırılır.

import { QueueTrackResult } from "./command-parser";
import { Track } from "./db";

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildQueue(results: QueueTrackResult[]): Track[] {
  // Skora göre grupla, her grup içinde en az çalınana göre sırala + hafif karıştır.
  const byScore = new Map<number, Track[]>();
  for (const { track, score } of results) {
    if (!byScore.has(score)) byScore.set(score, []);
    byScore.get(score)!.push(track);
  }

  const scores = [...byScore.keys()].sort((a, b) => b - a);
  const queue: Track[] = [];
  for (const score of scores) {
    const group = shuffle(byScore.get(score)!).sort(
      (a, b) => (a.lastPlayedAt ?? 0) - (b.lastPlayedAt ?? 0)
    );
    queue.push(...group);
  }
  return queue;
}
