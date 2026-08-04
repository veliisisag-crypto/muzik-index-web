// lib/db.ts
// Klasör bağlantısı gibi cihaza özel küçük ayarları saklamak için IndexedDB
// tabanlı basit bir anahtar-değer deposu (bkz. lib/folder-scan.ts).

import { openDB, DBSchema, IDBPDatabase } from "idb";

interface MusicIndexDB extends DBSchema {
  settings: {
    key: string;
    value: unknown;
  };
}

const DB_NAME = "muzik-index";
const DB_VERSION = 2;

let dbPromise: Promise<IDBPDatabase<MusicIndexDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<MusicIndexDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("settings")) {
          db.createObjectStore("settings");
        }
      },
    });
  }
  return dbPromise;
}

export async function getSetting<T>(key: string): Promise<T | undefined> {
  const db = await getDb();
  return (await db.get("settings", key)) as T | undefined;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  const db = await getDb();
  await db.put("settings", value, key);
}
