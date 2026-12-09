"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Copy, Download, Music, Share2, Sparkles, VolumeX } from "lucide-react";
import AsciiCanvasPlayer from "./AsciiCanvasPlayer";
import { exportAsciiGif } from "@/lib/ascii/gifExporter";
import { MusicBoxPlayer } from "@/lib/ascii/musicBox";
import type { RenderSource } from "@/lib/ascii/renderer";
import type { CardPayload } from "@/lib/ascii/types";

interface CardViewerClientProps {
  payload: CardPayload;
  cardId: string;
}

export default function CardViewerClient({ payload, cardId }: CardViewerClientProps) {
  const sourceRef = useRef<RenderSource | null>(null);
  const musicRef = useRef<MusicBoxPlayer | null>(null);
  const [musicOn, setMusicOn] = useState(false);
  const [gifProgress, setGifProgress] = useState<number | null>(null);
  const [canWebShare, setCanWebShare] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCanWebShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
    const player = new MusicBoxPlayer();
    musicRef.current = player;
    return () => {
      player.dispose();
    };
  }, []);

  const toggleMusic = () => {
    const player = musicRef.current;
    if (!player) return;
    if (musicOn) {
      player.stop();
      setMusicOn(false);
    } else {
      player.start();
      setMusicOn(true);
    }
  };

  const handleDownloadGif = async () => {
    if (!sourceRef.current || gifProgress !== null) return;
    setGifProgress(0);
    try {
      const blob = await exportAsciiGif(sourceRef.current, payload.config, (pct) => {
        setGifProgress(pct);
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `noel-card-${cardId}.gif`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      setGifProgress(null);
    }
  };

  const handleShareOrCopy = async () => {
    const url = window.location.href;
    if (canWebShare && navigator.share) {
      try {
        await navigator.share({
          title: payload.config.title || "Thiệp ASCII phát sáng",
          text: payload.config.subtitle || "Mở để xem thiệp động ASCII!",
          url,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#000000] px-3.5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-6">
      <div className="w-full max-w-xl space-y-3">
        {/* Minimal Top Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 font-mono text-xs text-slate-400">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span className="truncate">{payload.config.authorHandle || "@noel.ascii"}</span>
          </div>

          <Link
            href="/"
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-xl bg-amber-400 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-300"
          >
            Tạo thiệp mới
          </Link>
        </div>

        {/* Full Card Player */}
        <AsciiCanvasPlayer
          imageDataUrl={payload.imageDataUrl}
          config={payload.config}
          autoPlay
          loop
          showControls
          canvasMaxHeightClass="max-h-[68dvh] sm:max-h-[74dvh]"
          onSourceReady={(s) => {
            sourceRef.current = s;
          }}
        />

        {/* Bottom Action Grid */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={toggleMusic}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
              musicOn
                ? "border-amber-400/50 bg-amber-400/15 text-amber-200"
                : "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
            }`}
          >
            {musicOn ? (
              <Music className="h-4 w-4 shrink-0" />
            ) : (
              <VolumeX className="h-4 w-4 shrink-0" />
            )}
            <span className="truncate">{musicOn ? "Tắt nhạc" : "Bật nhạc"}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadGif}
            disabled={gifProgress !== null}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-60"
          >
            <Download className="h-4 w-4 shrink-0 text-amber-300" />
            <span className="truncate">
              {gifProgress !== null ? `${gifProgress}%` : "Tải GIF"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleShareOrCopy}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-2 text-xs font-medium text-emerald-200 transition hover:bg-emerald-400/25"
          >
            {copied ? (
              <Check className="h-4 w-4 shrink-0 text-emerald-400" />
            ) : canWebShare ? (
              <Share2 className="h-4 w-4 shrink-0" />
            ) : (
              <Copy className="h-4 w-4 shrink-0" />
            )}
            <span className="truncate">
              {copied ? "Đã copy" : canWebShare ? "Chia sẻ" : "Copy link"}
            </span>
          </button>
        </div>
      </div>
    </main>
  );
}
