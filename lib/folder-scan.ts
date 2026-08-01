// lib/folder-scan.ts
//
// İki farklı "tüm klasörü seç" yolu var, çünkü hiçbiri tek başına her yerde
// çalışmıyor:
//
// 1) `showDirectoryPicker` (File System Access API) - klasör referansını
//    (handle) saklayıp sonradan sessizce yeniden tarayabiliyoruz, AMA sadece
//    masaüstü Chrome/Edge'de var. Android Chrome'da bu API hiç yok (bilinen
//    bir platform kısıtı - Android'in kendi dosya seçicisi bu API'nin
//    beklediği "klasör" moduna sahip değil).
// 2) `<input type="file" webkitdirectory>` - Android dahil Chrome'da klasör
//    seçmeyi destekliyor (2025 itibarıyla Android'de de düzgün çalışıyor),
//    AMA bir "handle" vermiyor - her tarama için kullanıcı klasörü tekrar
//    seçmeli. Yine de kullanıcının asıl istediği şeyi karşılıyor: dosyaları
//    tek tek değil, tüm klasörü tek seferde seçip hepsini otomatik indeksleme.
//
// İkisi de aynı `sourceKey` (göreli dosya yolu) tabanlı tekilleştirmeyi
// kullanıyor, böylece klasör tekrar seçilse bile aynı şarkı ikinci kez
// eklenmiyor.

import { getSetting, setSetting } from "./db";

const FOLDER_HANDLE_KEY = "musicFolderHandle";
export const AUDIO_EXTENSIONS = /\.(mp3|m4a|aac|flac|ogg|opus|wav|webm)$/i;

export interface ScannedFile {
  file: File;
  sourceKey: string;
}

/**
 * `<input type="file" webkitdirectory multiple>` ile seçilen bir klasördeki
 * ses dosyalarını süzer. Android dahil tüm Chromium tarayıcılarında çalışan
 * yol budur - kalıcı klasör hatırlama yok, ama tek seferde tüm klasörü verir.
 */
export function filesFromDirectoryPick(fileList: FileList): ScannedFile[] {
  const results: ScannedFile[] = [];
  for (const file of Array.from(fileList)) {
    if (!AUDIO_EXTENSIONS.test(file.name)) continue;
    results.push({ file, sourceKey: file.webkitRelativePath || file.name });
  }
  return results;
}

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

async function* walk(
  dir: FileSystemDirectoryHandleLike,
  prefix: string
): AsyncGenerator<ScannedFile> {
  let entries: Array<[string, FileSystemHandleLike]>;
  try {
    entries = [];
    for await (const entry of dir.entries()) entries.push(entry);
  } catch {
    // Bu klasöre erişilemedi (izin/İO hatası) - taramanın tamamını
    // durdurmak yerine sadece bu klasörü atla, kardeş klasörler taranmaya
    // devam etsin.
    return;
  }

  for (const [name, entry] of entries) {
    // sourceKey'i her iki tarama yolunda da aynı formatta üretmek için
    // (webkitdirectory ile aynı: kökteki seçilen klasörün adı dahil) prefix'i
    // scanFolder içinde handle.name ile başlatıyoruz - aksi halde bu yolla
    // taranan ve webkitdirectory ile taranan aynı dosyalar farklı sourceKey
    // alıp kütüphanede ikinci kez eklenir (çift kayıt).
    const path = prefix ? `${prefix}/${name}` : name;
    try {
      if (entry.kind === "directory") {
        yield* walk(entry as FileSystemDirectoryHandleLike, path);
      } else if (AUDIO_EXTENSIONS.test(name)) {
        const file = await (entry as FileSystemFileHandleLike).getFile();
        yield { file, sourceKey: path };
      }
    } catch {
      // Bu tek dosya/alt klasör okunamadı - atla, taramanın devamını etkilemesin.
      continue;
    }
  }
}

/** Klasördeki (alt klasörler dahil) tüm ses dosyalarını tarar. */
export async function scanFolder(
  handle: FileSystemDirectoryHandleLike
): Promise<ScannedFile[]> {
  const results: ScannedFile[] = [];
  for await (const found of walk(handle, handle.name)) {
    results.push(found);
  }
  return results;
}
