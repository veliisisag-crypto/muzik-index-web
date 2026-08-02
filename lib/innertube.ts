// YouTube'un resmi olmayan iç API'si (InnerTube) üzerinden video/ses bilgisi
// çekmek için kullanılan tek (singleton) istemci. Innertube.create() ağır bir
// başlatma yapıyor (player bootstrap script'ini indirip imza çözme
// algoritmasını çıkarıyor), bu yüzden istek başına değil, süreç başına bir kez
// oluşturup paylaşıyoruz.

import { Innertube } from "youtubei.js";

let clientPromise: Promise<Innertube> | null = null;

export function getInnertubeClient(): Promise<Innertube> {
  if (!clientPromise) {
    clientPromise = Innertube.create({ lang: "tr", location: "TR" }).catch((err) => {
      clientPromise = null;
      throw err;
    });
  }
  return clientPromise;
}
