// app/api/youtube-search/route.ts
//
// YouTube Data API v3 anahtarını tarayıcıya göndermeden kullanmak için bu
// sunucu tarafı rota üzerinden proxy'liyoruz - anahtar sadece bu dosyanın
// çalıştığı sunucuda (env var olarak) bulunuyor, istemci JS'inde hiç yer
// almıyor.

import { NextRequest, NextResponse } from "next/server";

interface YouTubeApiSearchItem {
  id: { videoId: string };
  snippet: {
    title: string;
    channelTitle: string;
    thumbnails?: {
      medium?: { url: string };
      default?: { url: string };
    };
  };
}

interface YouTubeApiSearchResponse {
  items?: YouTubeApiSearchItem[];
}

export interface YouTubeSearchResult {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string;
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim();
  if (!q) {
    return NextResponse.json({ error: "Arama terimi gerekli" }, { status: 400 });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "YOUTUBE_API_KEY tanımlı değil - Vercel ortam değişkenlerine ekle." },
      { status: 500 }
    );
  }

  const url = new URL("https://www.googleapis.com/youtube/v3/search");
  url.searchParams.set("part", "snippet");
  url.searchParams.set("type", "video");
  url.searchParams.set("videoCategoryId", "10"); // Müzik kategorisi
  url.searchParams.set("maxResults", "50");
  url.searchParams.set("q", q);
  url.searchParams.set("key", apiKey);

  let apiRes: Response;
  try {
    apiRes = await fetch(url.toString());
  } catch {
    return NextResponse.json({ error: "YouTube'a bağlanılamadı" }, { status: 502 });
  }

  if (!apiRes.ok) {
    return NextResponse.json(
      { error: `YouTube araması başarısız oldu (${apiRes.status})` },
      { status: 502 }
    );
  }

  const data = (await apiRes.json()) as YouTubeApiSearchResponse;
  const results: YouTubeSearchResult[] = (data.items ?? [])
    .filter((item) => item.id?.videoId)
    .map((item) => ({
      videoId: item.id.videoId,
      title: item.snippet.title,
      channelTitle: item.snippet.channelTitle,
      thumbnailUrl:
        item.snippet.thumbnails?.medium?.url ?? item.snippet.thumbnails?.default?.url ?? "",
    }));

  return NextResponse.json({ results });
}
