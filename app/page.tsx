"use client";

import { useState } from "react";
import { Track, listTracks } from "@/lib/db";
import { parseCommand, matchTracks } from "@/lib/command-parser";
import { buildQueue } from "@/lib/queue";
import CommandBox from "@/components/CommandBox";
import Player from "@/components/Player";

export default function HomePage() {
  const [queue, setQueue] = useState<Track[]>([]);
  const [queueLabel, setQueueLabel] = useState<string>("");
  const [warning, setWarning] = useState<string | null>(null);

  const handleCommand = async (commandText: string) => {
    const tracks = await listTracks();
    if (tracks.length === 0) {
      setWarning("Kütüphanen boş - önce Yükle sayfasından şarkı ekle.");
      return;
    }

    const parsed = parseCommand(commandText);
    const matched = matchTracks(tracks, parsed);

    if (parsed.matchedTags.length === 0) {
      setWarning(
        `"${commandText}" içinde tanıdığım bir tür/ruh hali/dil bulamadım, tüm kütüphaneden çalıyorum.`
      );
    } else if (matched.length === 0) {
      setWarning(
        `${parsed.matchedTags.join(", ")} etiketleriyle eşleşen şarkı bulunamadı. Kütüphane sayfasından etiketleri kontrol et.`
      );
      setQueue([]);
      return;
    } else {
      setWarning(null);
    }

    setQueueLabel(
      parsed.matchedTags.length > 0 ? `Eşleşen etiketler: ${parsed.matchedTags.join(", ")}` : "Tüm kütüphane"
    );
    setQueue(buildQueue(matched));
  };

  return (
    <div className="max-w-xl mx-auto w-full p-4 flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold mb-1">Ne dinlemek istersin?</h1>
        <p className="text-sm text-neutral-500">
          Tür, ruh hali veya dil söyle/yaz - kütüphanenden uyan şarkıları art arda çalar.
        </p>
      </div>

      <CommandBox onSubmit={handleCommand} />

      {warning && (
        <div className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          {warning}
        </div>
      )}

      <Player queue={queue} queueLabel={queueLabel} />
    </div>
  );
}
