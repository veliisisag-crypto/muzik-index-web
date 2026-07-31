"use client";

import { useEffect } from "react";

export default function ServiceWorkerRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((err) => {
        console.warn("Service worker kaydı başarısız:", err);
      });
    }
    if ("storage" in navigator && "persist" in navigator.storage) {
      navigator.storage.persist().catch(() => {
        // Tarayıcı reddederse sessizce devam et - kalıcı depolama bir garanti değil.
      });
    }
  }, []);

  return null;
}
