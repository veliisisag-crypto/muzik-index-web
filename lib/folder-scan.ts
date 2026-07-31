// lib/folder-scan.ts
// Telefondaki bir müzik klasörüne File System Access API ile BİR KEZ izin
// alıp bu klasör referansını (handle) sakladığımız, sonraki her ziyarette
// (izin hâlâ geçerliyse dokunmadan) yeniden tarayabildiğimiz mekanizma.
//
// ÖNEMLİ KISIT: Bu API sadece Chromium tabanlı tarayıcılarda (Android Chrome
// dahil) var. iOS Safari'de hiç desteklenmiyor - bu bir uygulama eksikliği
// değil, tarayıcı güvenlik modelinin bir parçası (bir web sitesi kullanıcı
// izni olmadan cihazın tüm medya kütüphanesine asla erişemez). iOS'ta bu
// yüzden dosya seçiciyle elle seçim kullanılmaya devam ediyor.

import { getSetting, setSetting } from "./db";

const FOLDER_HANDLE_KEY = "musicFolderHandle";
const AUDIO_EXTENSIONS = /\.(mp3|m4a|aac|flac|ogg|opus|wav|webm)$/i;

// Bu tipler henüz TypeScript'in dom lib'inde stabil değil - minimal tanım.
interface FileSystemHandleLike {
  kind: "file" | "directory";
  name: string;
  queryPermission?: (opts: { mode: "read" }) => Promise<PermissionState>;
  requestPermission?: (opts: { mode: "read" }) => Promise<PermissionState>;
}
interface FileSystemFileHandleLike extends FileSystemHandleLike {
  kind: "file";
  getFile: () => Promise<File>;
}
interface FileSystemDirectoryHandleLike extends FileSystemHandleLike {
  kind: "directory";
  entries: () => AsyncIterable<[string, FileSystemHandleLike]>;
}

export function isFolderScanSupported(): boolean {
  return typeof window !== "undefined" && "showDirectoryPicker" in window;
}

export async function pickMusicFolder(): Promise<FileSystemDirectoryHandleLike> {
  const w = window as unknown as {
    showDirectoryPicker: () => Promise<FileSystemDirectoryHandleLike>;
  };
  const handle = await w.showDirectoryPicker();
  await setSetting(FOLDER_HANDLE_KEY, handle);
  return handle;
}

export async function getStoredFolderHandle(): Promise<FileSystemDirectoryHandleLike | null> {
  const handle = await getSetting<FileSystemDirectoryHandleLike>(FOLDER_HANDLE_KEY);
  return handle ?? null;
}

export type FolderPermission = "granted" | "prompt" | "denied";

export async function checkFolderPermission(
  handle: FileSystemDirectoryHandleLike
): Promise<FolderPermission> {
  if (!handle.queryPermission) return "granted"; // eski API varsayımı
  return (await handle.queryPermission({ mode: "read" })) as FolderPermission;
}

/** Kullanıcı etkileşimi (buton tıklaması) içinden çağrılmalı - tarayıcı kuralı budur. */
export async function requestFolderPermission(
  handle: FileSystemDirectoryHandleLike
): Promise<FolderPermission> {
  if (!handle.requestPermission) return "granted";
  return (await handle.requestPermission({ mode: "read" })) as FolderPermission;
}

export interface ScannedFile {
  file: File;
  sourceKey: string;
}

async function* walk(
  dir: FileSystemDirectoryHandleLike,
  prefix: string
): AsyncGenerator<ScannedFile> {
  for await (const [name, entry] of dir.entries()) {
    const path = prefix ? `${prefix}/${name}` : name;
    if (entry.kind === "directory") {
      yield* walk(entry as FileSystemDirectoryHandleLike, path);
    } else if (AUDIO_EXTENSIONS.test(name)) {
      const file = await (entry as FileSystemFileHandleLike).getFile();
      yield { file, sourceKey: path };
    }
  }
}

/** Klasördeki (alt klasörler dahil) tüm ses dosyalarını tarar. */
export async function scanFolder(
  handle: FileSystemDirectoryHandleLike
): Promise<ScannedFile[]> {
  const results: ScannedFile[] = [];
  for await (const found of walk(handle, "")) {
    results.push(found);
  }
  return results;
}
