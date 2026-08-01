"use client";

import { useEffect, useRef, useState } from "react";
import { addTrack, listSourceKeys } from "@/lib/db";
import { analyzeFile, AnalysisProgress } from "@/lib/analysis";
import {
  isFolderScanSupported,
  pickMusicFolder,
  getStoredFolderHandle,
  checkFolderPermission,
  requestFolderPermission,
  scanFolder,
  filesFromDirectoryPick,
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
  "internet-arama": "Sanatçı/tür internetten aranıyor...",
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
  const [totalCount, setTotalCount] = useState(0);

  // "Otomatik hatırlanan klasör" - sadece masaüstü Chrome/Edge'de çalışır
  // (File System Access API Android Chrome'da yok).
  const [folderState, setFolderState] = useState<FolderState>(() =>
    isFolderScanSupported() ? { kind: "not-connected" } : { kind: "unsupported" }
  );
  const [folderHandle, setFolderHandle] = useState<Awaited<
    ReturnType<typeof getStoredFolderHandle>
  > | null>(null);

  const directoryInputRef = useRef<HTMLInputElement | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    // webkitdirectory/directory React'te tiplenmiş bir prop değil - elle ekliyoruz.
    directoryInputRef.current?.setAttribute("webkitdirectory", "");
    directoryInputRef.current?.setAttribute("directory", "");
  }, []);

  // Ekran otomatik kilitlenince (kısa süreli hareketsizlik zaman aşımı)
  // tarama duruyor gibi görünmesin diye tarama sırasında ekranı uyanık
  // tutuyoruz. NOT: bu sadece OTOMATİK kilitlenmeyi engeller - kullanıcı
  // kilit tuşuna basarsa ya da uygulamadan çıkarsa taray��cılar arka plan
  // sekmelerini yine de kısıtlar, bu web platformunun genel bir sınırı.
  useEffect(() => {
    const requestLock = async () => {
      if (!("wakeLock" in navigator) || wakeLockRef.current) return;
      try {
        wakeLockRef.current = await navigator.wakeLock.request("screen");
      } catch {
        // Desteklenmiyor ya da izin yoksa sessizce geç - taramayı engellemesin.
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && busyRef.current) requestLock();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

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
    busyRef.current = true;
    setSkippedCount(0);
    setTotalCount(items.length);
    setStatuses(items.map((it) => ({ name: it.file.name, stage: "bekliyor" })));

    if ("wakeLock" in navigator) {
      try {
        wakeLockRef.current = await navigator.wakeLock.request("screen");
      } catch {
        // Desteklenmiyor ya da izin yoksa sessizce geç.
      }
    }

    try {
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
          if (sourceKey) existingKeys.add(sourceKey);
        } catch (err) {
          setStatuses((prev) =>
            prev.map((s, idx) =>
              idx === i ? { ...s, stage: "hata", error: String(err) } : s
            )
          );
        }
      }
      setSkippedCount(skipped);
    } finally {
      busyRef.current = false;
      setBusy(false);
      wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
    }
  };

  const handleDirectoryPick = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    processItems(filesFromDirectoryPick(fileList));
  };

  const handleSingleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    processItems(Array.from(fileList).map((file) => ({ file })));
  };

  const connectFolder = async () => {
    let handle: Awaited<ReturnType<typeof pickMusicFolder>>;
    try {
      handle = await pickMusicFolder();
    } catch {
      // Kullanıcı klasör seçim penceresini iptal etti - sessizce geç.
      return;
    }
    setFolderHandle(handle);
    setFolderState({ kind: "connected", name: handle.name, permission: "granted" });
    const found = await scanFolder(handle);
    await processItems(found);
  };

  const rescanFolder = async () => {
    if (!folderHandle) return;
    const found = await scanFolder(folderHandle);
    await processItems(found);
  };

  const renewPermission = async () => {
    if (!folderHandle) return;
    const permission = await requestFolderPermission(folderHandle);
    setFolderState({ kind: "connected", name: folderHandle.name, permission });
    if (permission === "granted") {
      const found = await scanFolder(folderHandle);
      await processItems(found);
    }
  };

  return (
    <div className="max-w-xl mx-auto w-full p-6 flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold mb-1">Müzik Yükle</h1>
        <p className="text-sm text-neutral-500">
          Tüm müzik klasörünü tek seferde seç - içindeki her ses dosyası tek tek
          incelenip (sanatçı/albüm/tür önce ID3&apos;ten, eksikse dosya adından
          çözümlenip internetten tamamlanarak; tempo ve ruh hali sesten tahmin
          edilerek) otomatik indekslenir. Bu tahminler kesin değildir - Kütüphane
          sayfasından her zaman düzeltebilirsin.
        </p>
        <p className="text-xs text-neutral-400 mt-2">
          Tarama sırasında ekranın otomatik kilitlenmesi engellenir, ama telefonu
          elle kilitlersen ya da başka uygulamaya geçersen tarayıcılar arka plan
          işlemini yine de duraklatabilir - bu telefonun/tarayıcının pil tasarrufu
          kuralıdır. Yarıda kalırsa endişelenme: o ana kadar bulunan şarkılar zaten
          kaydedilmiştir, aynı klasörü tekrar seçtiğinde sadece kalanlar işlenir.
        </p>
      </div>

      <label
        className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-colors ${
          busy
            ? "border-neutral-200 bg-neutral-50 text-neutral-400"
            : "border-violet-300 hover:border-violet-500 text-violet-700"
        }`}
      >
        <span className="text-3xl">📂</span>
        <span className="font-medium">
          {busy ? "Taranıyor, lütfen bekle..." : "Tüm müzik klasörünü seç"}
        </span>
        <span className="text-xs text-neutral-500">
          İçindeki tüm şarkılar (alt klasörler dahil) otomatik bulunur
        </span>
        <input
          ref={directoryInputRef}
          type="file"
          multiple
          disabled={busy}
          className="hidden"
          onChange={(e) => handleDirectoryPick(e.target.files)}
        />
      </label>

      {folderState.kind === "unsupported" && (
        <div className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Bu tarayıcı klasör seçimini desteklemiyorsa (ör. iOS Safari), aşağıdan tek tek
          dosya seçmen gerekir - bu bir iOS kısıtıdır, uygulama eksikliği değildir.
        </div>
      )}

      {folderState.kind === "connected" && (
        <div className="flex items-center justify-between gap-3 border border-neutral-200 rounded-xl px-4 py-3">
          <div className="min-w-0">
            <div className="text-xs text-neutral-400 mb-0.5">Masaüstü: otomatik hatırlanan klasör</div>
            <div className="font-medium truncate">📂 {folderState.name}</div>
          </div>
          {folderState.permission === "granted" ? (
            <button
              type="button"
              onClick={rescanFolder}
              disabled={busy}
              className="px-3 py-1.5 text-sm rounded-full bg-neutral-100 text-neutral-700 disabled:opacity-50 shrink-0"
            >
              Yeniden Tara
            </button>
          ) : (
            <button
              type="button"
              onClick={renewPermission}
              disabled={busy}
              className="px-3 py-1.5 text-sm rounded-full bg-neutral-100 text-neutral-700 disabled:opacity-50 shrink-0"
            >
              Erişime devam et
            </button>
          )}
        </div>
      )}

      {folderState.kind === "not-connected" && (
        <button
          type="button"
          onClick={connectFolder}
          disabled={busy}
          className="text-xs text-neutral-400 underline self-start disabled:opacity-50"
        >
          Masaüstündeysen: klasörü kalıcı olarak bağla (otomatik yeniden tarama)
        </button>
      )}

      <details className="text-sm text-neutral-500">
        <summary className="cursor-pointer select-none">Ya da tek tek dosya seç</summary>
        <label
          className={`mt-2 flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-colors ${
            busy
              ? "border-neutral-200 bg-neutral-50 text-neutral-400"
              : "border-neutral-300 hover:border-violet-500 text-neutral-600"
          }`}
        >
          <span className="text-2xl">🎵</span>
          <span className="text-sm">Dosya seç</span>
          <input
            type="file"
            accept="audio/*"
            multiple
            disabled={busy}
            className="hidden"
            onChange={(e) => handleSingleFiles(e.target.files)}
          />
        </label>
      </details>

      {skippedCount > 0 && (
        <div className="text-xs text-neutral-400">
          {skippedCount} dosya zaten kütüphanede olduğu için atlandı.
        </div>
      )}

      {statuses.length > 0 && (
        <>
          <div className="text-xs text-neutral-400">
            {statuses.filter((s) => s.stage === "tamam" || s.stage === "hata").length}/
            {totalCount} tamamlandı
          </div>
          <ul className="flex flex-col gap-2 max-h-96 overflow-y-auto">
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
        </>
      )}
    </div>
  );
}
