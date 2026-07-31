"use client";

import { useEffect, useState } from "react";
import { addTrack, listSourceKeys } from "@/lib/db";
import { analyzeFile, AnalysisProgress } from "@/lib/analysis";
import {
  isFolderScanSupported,
  pickMusicFolder,
  getStoredFolderHandle,
  checkFolderPermission,
  requestFolderPermission,
  scanFolder,
  FolderPermission,
} from "@/lib/folder-scan";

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

interface WorkItem {
  file: File;
  sourceKey?: string;
}

type FolderState =
  | { kind: "unsupported" }
  | { kind: "not-connected" }
  | { kind: "connected"; name: string; permission: FolderPermission };

export default function YuklePage() {
  const [statuses, setStatuses] = useState<FileStatus[]>([]);
  const [busy, setBusy] = useState(false);
  const [skippedCount, setSkippedCount] = useState(0);
  const [folderState, setFolderState] = useState<FolderState>(() =>
    isFolderScanSupported() ? { kind: "not-connected" } : { kind: "unsupported" }
  );
  const [folderHandle, setFolderHandle] = useState<Awaited<
    ReturnType<typeof getStoredFolderHandle>
  > | null>(null);

  useEffect(() => {
    if (!isFolderScanSupported()) return;
    getStoredFolderHandle().then((handle) => {
      if (!handle) return;
      checkFolderPermission(handle).then((permission) => {
        setFolderHandle(handle);
        setFolderState({ kind: "connected", name: handle.name, permission });
      });
    });
  }, []);

  const processItems = async (items: WorkItem[]) => {
    if (items.length === 0) return;
    setBusy(true);
    setSkippedCount(0);
    setStatuses(items.map((it) => ({ name: it.file.name, stage: "bekliyor" })));

    const existingKeys = await listSourceKeys();
    let skipped = 0;

    for (let i = 0; i < items.length; i++) {
      const { file, sourceKey } = items[i];
      if (sourceKey && existingKeys.has(sourceKey)) {
        skipped++;
        setStatuses((prev) =>
          prev.map((s, idx) => (idx === i ? { ...s, stage: "tamam" } : s))
        );
        continue;
      }
      try {
        const track = await analyzeFile(file, (progress) => {
          setStatuses((prev) =>
            prev.map((s, idx) => (idx === i ? { ...s, stage: progress.stage } : s))
          );
        });
        await addTrack({ ...track, sourceKey });
      } catch (err) {
        setStatuses((prev) =>
          prev.map((s, idx) =>
            idx === i ? { ...s, stage: "hata", error: String(err) } : s
          )
        );
      }
    }
    setSkippedCount(skipped);
    setBusy(false);
  };

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    processItems(Array.from(fileList).map((file) => ({ file })));
  };

  const connectFolder = async () => {
    try {
      const handle = await pickMusicFolder();
      setFolderHandle(handle);
      setFolderState({ kind: "connected", name: handle.name, permission: "granted" });
      const found = await scanFolder(handle);
      await processItems(found.map((f) => ({ file: f.file, sourceKey: f.sourceKey })));
    } catch {
      // Kullanıcı klasör seçimini iptal etti - sessizce geç.
    }
  };

  const rescanFolder = async () => {
    if (!folderHandle) return;
    const found = await scanFolder(folderHandle);
    await processItems(found.map((f) => ({ file: f.file, sourceKey: f.sourceKey })));
  };

  const renewPermission = async () => {
    if (!folderHandle) return;
    const permission = await requestFolderPermission(folderHandle);
    setFolderState({ kind: "connected", name: folderHandle.name, permission });
    if (permission === "granted") {
      const found = await scanFolder(folderHandle);
      await processItems(found.map((f) => ({ file: f.file, sourceKey: f.sourceKey })));
    }
  };

  return (
    <div className="max-w-xl mx-auto w-full p-6 flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold mb-1">Müzik Yükle</h1>
        <p className="text-sm text-neutral-500">
          Sanatçı, albüm ve tür bilgisi dosya etiketinden (ID3) otomatik okunur; tempo ve
          ruh hali de kabaca tahmin edilir. Bu tahminler kesin değildir - Kütüphane
          sayfasından her zaman düzeltebilirsin.
        </p>
      </div>

      {folderState.kind === "unsupported" && (
        <div className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Bu tarayıcı klasöre otomatik erişimi desteklemiyor (iOS Safari&apos;nin bilinen bir
          kısıtı). Şarkılarını aşağıdan elle seçebilirsin - Dosyalar uygulamasından çoklu
          seçim yapılabilir.
        </div>
      )}

      {folderState.kind === "not-connected" && (
        <button
          type="button"
          onClick={connectFolder}
          disabled={busy}
          className="flex flex-col items-center justify-center gap-2 border-2 border-violet-300 hover:border-violet-500 rounded-2xl p-6 text-violet-700 disabled:opacity-50"
        >
          <span className="text-3xl">📂</span>
          <span className="font-medium">Telefondaki müzik klasörünü bağla</span>
          <span className="text-xs text-neutral-500">
            Bir kere seçersin, sonraki ziyaretlerde otomatik tekrar taranır
          </span>
        </button>
      )}

      {folderState.kind === "connected" && (
        <div className="flex items-center justify-between gap-3 border border-neutral-200 rounded-xl px-4 py-3">
          <div className="min-w-0">
            <div className="font-medium truncate">📂 {folderState.name}</div>
            <div className="text-xs text-neutral-500">
              {folderState.permission === "granted"
                ? "Bağlı"
                : "Erişim yenilenmeli"}
            </div>
          </div>
          {folderState.permission === "granted" ? (
            <button
              type="button"
              onClick={rescanFolder}
              disabled={busy}
              className="px-3 py-1.5 text-sm rounded-full bg-violet-600 text-white disabled:opacity-50 shrink-0"
            >
              Yeniden Tara
            </button>
          ) : (
            <button
              type="button"
              onClick={renewPermission}
              disabled={busy}
              className="px-3 py-1.5 text-sm rounded-full bg-violet-600 text-white disabled:opacity-50 shrink-0"
            >
              Erişime devam et
            </button>
          )}
        </div>
      )}

      <label
        className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-colors ${
          busy
            ? "border-neutral-200 bg-neutral-50 text-neutral-400"
            : "border-neutral-300 hover:border-violet-500 text-neutral-600"
        }`}
      >
        <span className="text-3xl">🎵</span>
        <span className="font-medium">
          {busy ? "Yükleniyor, lütfen bekle..." : "Ya da tek tek dosya seç"}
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

      {skippedCount > 0 && (
        <div className="text-xs text-neutral-400">
          {skippedCount} dosya zaten kütüphanede olduğu için atlandı.
        </div>
      )}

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
