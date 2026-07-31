"use client";

import { useState } from "react";
import { addTrack } from "@/lib/db";
import { analyzeFile, AnalysisProgress } from "@/lib/analysis";

interface FileStatus {
  name: string;
  stage: AnalysisProgress["stage"] | "bekliyor" | "hata";
  error?: string;
}

const STAGE_LABELS: Record<FileStatus["stage"], string> = {
  bekliyor: "Bekliyor",
  etiket: "Etiketler okunuyor...",
  "ses-cozumleme": "Ses çözümleniyor...",
  tempo: "Tempo tahmin ediliyor...",
  tamam: "Tamamlandı",
  hata: "Hata",
};

export default function YuklePage() {
  const [statuses, setStatuses] = useState<FileStatus[]>([]);
  const [busy, setBusy] = useState(false);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setBusy(true);
    setStatuses(files.map((f) => ({ name: f.name, stage: "bekliyor" })));

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const track = await analyzeFile(file, (progress) => {
          setStatuses((prev) =>
            prev.map((s, idx) => (idx === i ? { ...s, stage: progress.stage } : s))
          );
        });
        await addTrack(track);
      } catch (err) {
        setStatuses((prev) =>
          prev.map((s, idx) =>
            idx === i ? { ...s, stage: "hata", error: String(err) } : s
          )
        );
      }
    }
    setBusy(false);
  };

  return (
    <div className="max-w-xl mx-auto w-full p-6 flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold mb-1">Müzik Yükle</h1>
        <p className="text-sm text-neutral-500">
          Telefonundaki/cihazındaki ses dosyalarını seç. Sanatçı, albüm ve tür bilgisi
          dosya etiketinden (ID3) otomatik okunur; tempo ve ruh hali de kabaca tahmin
          edilir. Bu tahminler kesin değildir - Kütüphane sayfasından her zaman
          düzeltebilirsin.
        </p>
      </div>

      <label
        className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-colors ${
          busy
            ? "border-neutral-200 bg-neutral-50 text-neutral-400"
            : "border-violet-300 hover:border-violet-500 text-violet-700"
        }`}
      >
        <span className="text-3xl">🎵</span>
        <span className="font-medium">
          {busy ? "Yükleniyor, lütfen bekle..." : "Dosya seçmek için dokun"}
        </span>
        <input
          type="file"
          accept="audio/*"
          multiple
          disabled={busy}
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
      </label>

      {statuses.length > 0 && (
        <ul className="flex flex-col gap-2">
          {statuses.map((s, idx) => (
            <li
              key={idx}
              className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-neutral-50 text-sm"
            >
              <span className="truncate">{s.name}</span>
              <span
                className={
                  s.stage === "hata"
                    ? "text-red-600"
                    : s.stage === "tamam"
                    ? "text-emerald-600"
                    : "text-neutral-500"
                }
              >
                {STAGE_LABELS[s.stage]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
