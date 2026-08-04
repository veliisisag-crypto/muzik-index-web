"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Player, { PlayerTrack } from "@/components/Player";
import { useSpeechRecognition } from "@/hooks/useSpeechRecognition";
import { fileMatchesQuery } from "@/lib/search";
import {
  isFolderScanSupported,
  pickMusicFolder,
  getStoredFolderHandle,
  checkFolderPermission,
  requestFolderPermission,
  scanFolder,
  filesFromDirectoryPick,
  ScannedFile,
  FolderPermission,
} from "@/lib/folder-scan";

type FolderState =
  | { kind: "not-connected" }
  | { kind: "connected"; name: string; permission: FolderPermission };

function displayName(file: File): string {
  return file.name.replace(/\.[^.]+$/, "");
}

// isFolderScanSupported tarayıcı API'sine bakıyor - sunucuda her zaman false.
// useState başlangıç değerinde doğrudan çağırmak sunucu/istemci render'ının
// farklı dallara gitmesine (hydration mismatch) yol açtığı için, tıpkı
// useSpeechRecognition'daki gibi useSyncExternalStore ile client-safe okunur.
function subscribeNoop() {
  return () => {};
}
function getFolderScanSupportServerSnapshot() {
  return false;
}

export default function HomePage() {
  const folderScanSupported = useSyncExternalStore(
    subscribeNoop,
    isFolderScanSupported,
    getFolderScanSupportServerSnapshot
  );
  const [folderState, setFolderState] = useState<FolderState>({ kind: "not-connected" });
  const [folderHandle, setFolderHandle] = useState<Awaited<
    ReturnType<typeof getStoredFolderHandle>
  > | null>(null);
  const [files, setFiles] = useState<ScannedFile[]>([]);
  const [scanning, setScanning] = useState(false);
  const [query, setQuery] = useState("");
  const [queue, setQueue] = useState<PlayerTrack[]>([]);
  const [queueLabel, setQueueLabel] = useState("");

  const directoryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    // webkitdirectory/directory React'te tiplenmiş bir prop değil - elle ekliyoruz.
    directoryInputRef.current?.setAttribute("webkitdirectory", "");
    directoryInputRef.current?.setAttribute("directory", "");
  }, []);

  // Masaüstünde daha önce bağlanmış bir klasör varsa, sayfa açılır açılmaz
  // kullanıcı hiçbir şeye tıklamadan doğrudan o klasörü tarayıp listele.
  useEffect(() => {
    if (!isFolderScanSupported()) return;
    getStoredFolderHandle().then(async (handle) => {
      if (!handle) return;
      const permission = await checkFolderPermission(handle);
      setFolderHandle(handle);
      setFolderState({ kind: "connected", name: handle.name, permission });
      if (permission === "granted") {
        setScanning(true);
        setFiles(await scanFolder(handle));
        setScanning(false);
      }
    });
  }, []);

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
    setScanning(true);
    setFiles(await scanFolder(handle));
    setScanning(false);
  };

  const renewPermission = async () => {
    if (!folderHandle) return;
    const permission = await requestFolderPermission(folderHandle);
    setFolderState({ kind: "connected", name: folderHandle.name, permission });
    if (permission === "granted") {
      setScanning(true);
      setFiles(await scanFolder(folderHandle));
      setScanning(false);
    }
  };

  const rescanFolder = async () => {
    if (!folderHandle) return;
    setScanning(true);
    setFiles(await scanFolder(folderHandle));
    setScanning(false);
  };

  const handleDirectoryPick = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const found = filesFromDirectoryPick(fileList);
    const folderName = found[0]?.sourceKey.split("/")[0] ?? "Klasör";
    setFolderState({ kind: "connected", name: folderName, permission: "granted" });
    setFiles(found);
  };

  const sortedFiles = useMemo(
    () =>
      [...files].sort((a, b) =>
        displayName(a.file).localeCompare(displayName(b.file), "tr")
      ),
    [files]
  );

  const filtered = useMemo(
    () => sortedFiles.filter((f) => fileMatchesQuery(displayName(f.file), query)),
    [sortedFiles, query]
  );

  const { supported: micSupported, listening, start, stop } = useSpeechRecognition(
    (transcript) => setQuery(transcript)
  );

  const playFrom = (idx: number) => {
    const q = filtered.slice(idx).map((f) => ({
      id: f.sourceKey,
      title: displayName(f.file),
      file: f.file,
    }));
    setQueue(q);
    setQueueLabel(
      query ? `"${query}" için ${filtered.length} sonuç` : `${filtered.length} şarkı`
    );
  };

  return (
    <div className="max-w-xl mx-auto w-full p-4 flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold mb-1">Çal</h1>
        <p className="text-sm text-neutral-500">
          Telefonundaki Müzik (Music) klasörüne bağlan, şarkıları dosya adına göre
          ara (yazarak ya da sesli), birine dokun - oradan devam eden bir liste çalar.
        </p>
      </div>

      {folderState.kind !== "connected" && (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer border-violet-300 hover:border-violet-500 text-violet-700 transition-colors">
            <span className="text-3xl">📂</span>
            <span className="font-medium">Müzik klasörünü seç</span>
            <span className="text-xs text-neutral-500">
              Açılan pencerede telefonundaki Müzik/Music klasörünü bul ve seç -
              içindeki tüm şarkılar (alt klasörler dahil) otomatik listelenir
            </span>
            <input
              ref={directoryInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => handleDirectoryPick(e.target.files)}
            />
          </label>

          {folderScanSupported ? (
            <button
              type="button"
              onClick={connectFolder}
              className="text-xs text-neutral-400 underline self-start"
            >
              Masaüstündeysen: klasörü kalıcı olarak bağla (bir daha seçmene gerek kalmaz)
            </button>
          ) : (
            <div className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Telefonda klasör kalıcı hatırlanamıyor - uygulamayı her açtığında
              Müzik klasörünü bir kez daha seçmen gerekir (bu bir tarayıcı kısıtıdır,
              Android&apos;in kendisi böyle çalışır).
            </div>
          )}
        </div>
      )}

      {folderState.kind === "connected" && (
        <>
          <div className="flex items-center justify-between gap-3 border border-neutral-200 rounded-xl px-4 py-3">
            <div className="min-w-0">
              <div className="text-xs text-neutral-400 mb-0.5">📂 Bağlı klasör</div>
              <div className="font-medium truncate">{folderState.name}</div>
            </div>
            {folderState.permission === "granted" ? (
              <button
                type="button"
                onClick={rescanFolder}
                disabled={scanning}
                className="px-3 py-1.5 text-sm rounded-full bg-neutral-100 text-neutral-700 disabled:opacity-50 shrink-0"
              >
                {scanning ? "Taranıyor..." : "Yeniden Tara"}
              </button>
            ) : (
              <button
                type="button"
                onClick={renewPermission}
                className="px-3 py-1.5 text-sm rounded-full bg-neutral-100 text-neutral-700 shrink-0"
              >
                Erişime devam et
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Dosya adına göre ara..."
              className="flex-1 min-w-0 px-4 py-3 rounded-full border border-neutral-300 focus:outline-none focus:border-violet-500"
            />
            {micSupported && (
              <button
                type="button"
                onClick={listening ? stop : start}
                className={`w-12 h-12 shrink-0 rounded-full flex items-center justify-center text-xl transition-colors ${
                  listening ? "bg-red-500 text-white" : "bg-neutral-100 text-neutral-700"
                }`}
                aria-label="Sesli arama"
              >
                🎤
              </button>
            )}
          </div>

          <Player queue={queue} queueLabel={queueLabel} />

          {scanning ? (
            <div className="text-sm text-neutral-400 text-center py-6">Taranıyor...</div>
          ) : files.length === 0 ? (
            <div className="text-sm text-neutral-400 text-center py-6">
              Klasörde ses dosyası bulunamadı.
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-sm text-neutral-400 text-center py-6">
              &quot;{query}&quot; ile eşleşen dosya yok.
            </div>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {filtered.map((f, idx) => (
                <li key={f.sourceKey}>
                  <button
                    type="button"
                    onClick={() => playFrom(idx)}
                    className="w-full text-left px-3 py-2 rounded-lg bg-neutral-50 hover:bg-neutral-100 truncate"
                  >
                    {displayName(f.file)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
