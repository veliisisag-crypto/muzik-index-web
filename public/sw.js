// public/sw.js
// PWA'nın kurulabilir olması için gereken temel service worker.
// Ses dosyaları zaten IndexedDB'de yerel tutulduğu için ayrıca bir
// offline asset önbellekleme stratejisine ihtiyaç yok.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
