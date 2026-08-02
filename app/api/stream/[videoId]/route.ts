// app/api/stream/[videoId]/route.ts
//
// MYT Müzik gibi uygulamaların yaptığı yöntemin aynısı: resmi YouTube
// embed/iframe oynatıcısını hiç kullanmadan, YouTube'un iç API'si (InnerTube,
// youtubei.js kütüphanesiyle) üzerinden video ID'nin ses-only stream
// formatını çözüp doğrudan tarayıcıya bir <audio> kaynağı olarak sunuyoruz.
//
// ÖNEMLİ: Bu, YouTube Kullanım Şartları'nın izin verdiği resmi embed/API
// erişiminin DIŞINDA bir yöntemdir (yt-dlp gibi araçların kullandığı yöntemin
// aynısı). YouTube imza/şifre çözme algoritmasını değiştirdiğinde ya da bot
// doğrulaması (PoToken) zorunlu kıldığında bu rota çalışmayı durdurabilir.
//
// Range header'ını olduğu gibi yukarı akışa (googlevideo.com) taşıyoruz ki
// tarayıcı sesin ortasına atlayabilsin (seek).

import { NextRequest, NextResponse } from "next/server";
import { getInnertubeClient } from "@/lib/innertube";

export const runtime = "nodejs";

const VIDEO_ID_RE = /^[\w-]{11}$/;

function parseRange(header: string | null): { start: number; end?: number } | null {
  if (!header) return null;
  const match = /bytes=(\d+)-(\d+)?/.exec(header);
  if (!match) return null;
  return { start: Number(match[1]), end: match[2] ? Number(match[2]) : undefined };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ videoId: string }> }
) {
  const { videoId } = await params;
  if (!VIDEO_ID_RE.test(videoId)) {
    return NextResponse.json({ error: "Geçersiz video ID" }, { status: 400 });
  }

  try {
    const yt = await getInnertubeClient();
    const info = await yt.getInfo(videoId, { client: "IOS" });

    if (info.playability_status?.status !== "OK") {
      return NextResponse.json(
        { error: info.playability_status?.reason ?? "Video çalınamıyor" },
        { status: 403 }
      );
    }

    let format;
    try {
      format = info.chooseFormat({ type: "audio", quality: "best", client: "IOS" });
    } catch (err) {
      console.error(`[stream] ${videoId} chooseFormat başarısız:`, err);
      return NextResponse.json(
        { error: "Bu video için ses formatı bulunamadı", detail: String(err) },
        { status: 404 }
      );
    }

    const range = parseRange(request.headers.get("range"));

    const stream = await info.download({
      type: "audio",
      quality: "best",
      client: "IOS",
      range: range ? { start: range.start, end: range.end ?? (format.content_length ?? 0) - 1 } : undefined,
    });

    const headers = new Headers({
      "Content-Type": format.mime_type?.split(";")[0] ?? "audio/webm",
      "Accept-Ranges": "bytes",
      "Cache-Control": "no-store",
    });

    const total = format.content_length;
    if (range && total) {
      const end = range.end ?? total - 1;
      headers.set("Content-Range", `bytes ${range.start}-${end}/${total}`);
      headers.set("Content-Length", String(end - range.start + 1));
      return new NextResponse(stream, { status: 206, headers });
    }

    if (total) headers.set("Content-Length", String(total));
    return new NextResponse(stream, { status: 200, headers });
  } catch (err) {
    console.error(`[stream] ${videoId} beklenmeyen hata:`, err);
    return NextResponse.json(
      { error: "Ses akışı alınamadı", detail: String(err) },
      { status: 502 }
    );
  }
}
