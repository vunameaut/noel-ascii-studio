"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { buildCatlightsScene, type CatlightsScene } from "@/lib/ascii/catScene";
import { loadImageFromDataUrl, processImageToAscii } from "@/lib/ascii/processor";
import { renderSceneFrame, type RenderSource } from "@/lib/ascii/renderer";
import type { CardConfig } from "@/lib/ascii/types";

let cachedCatlightsScene: CatlightsScene | null = null;
function getCachedCatlightsScene(): CatlightsScene {
  if (!cachedCatlightsScene) {
    cachedCatlightsScene = buildCatlightsScene(136, 84);
  }
  return cachedCatlightsScene;
}

interface AsciiCanvasPlayerProps {
  imageDataUrl: string;
  config: CardConfig;
  autoPlay?: boolean;
  loop?: boolean;
  showControls?: boolean;
  onSourceReady?: (source: RenderSource) => void;
  className?: string;
  canvasMaxHeightClass?: string;
}

export default function AsciiCanvasPlayer({
  imageDataUrl,
  config,
  autoPlay = true,
  loop = true,
  showControls = true,
  onSourceReady,
  className = "",
  canvasMaxHeightClass = "",
}: AsciiCanvasPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceRef = useRef<RenderSource | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number | null>(null);
  const timeRef = useRef<number>(0);

  const [isPlaying, setIsPlaying] = useState(autoPlay);
  const [currentTime, setCurrentTime] = useState(0);
  const [isProcessing, setIsProcessing] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const canvasW = 540;
  const canvasH = config.showCodeFrame ? 720 : 560;

  // Build render source whenever sceneMode, imageDataUrl, density, or backdrop option changes
  useEffect(() => {
    let cancelled = false;
    setError(null);

    if (config.sceneMode === "catlights") {
      setIsProcessing(true);
      const scene = getCachedCatlightsScene();
      const source: RenderSource = { mode: "catlights", scene };
      sourceRef.current = source;
      onSourceReady?.(source);
      setIsProcessing(false);
      timeRef.current = 0;
      setCurrentTime(0);
      if (autoPlay) setIsPlaying(true);

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        renderSceneFrame(ctx, source, config, 0, canvasW, canvasH);
      }
      return;
    }

    if (!imageDataUrl) {
      setIsProcessing(false);
      return;
    }

    setIsProcessing(true);
    loadImageFromDataUrl(imageDataUrl)
      .then((img) => {
        if (cancelled) return;
        const grid = processImageToAscii(img, config.density, config.useNoelBackdrop);
        const bgScene = config.useNoelBackdrop ? getCachedCatlightsScene() : null;
        const source: RenderSource = { mode: "photo", grid, bgScene };
        sourceRef.current = source;
        onSourceReady?.(source);
        setIsProcessing(false);
        timeRef.current = 0;
        setCurrentTime(0);
        if (autoPlay) setIsPlaying(true);

        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (canvas && ctx) {
          renderSceneFrame(ctx, source, config, 0, canvasW, canvasH);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setIsProcessing(false);
        setError(err instanceof Error ? err.message : "Lỗi xử lý ảnh");
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.sceneMode, imageDataUrl, config.density, config.useNoelBackdrop]);

  // Reflect config updates immediately even when paused
  useEffect(() => {
    const canvas = canvasRef.current;
    const source = sourceRef.current;
    if (!canvas || !source) return;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      renderSceneFrame(ctx, source, config, timeRef.current, canvasW, canvasH);
    }
  }, [config, canvasW, canvasH]);

  // Animation loop
  useEffect(() => {
    if (!isPlaying) {
      lastFrameTsRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (lastFrameTsRef.current === null) {
        lastFrameTsRef.current = now;
      }
      const dt = Math.min(0.08, (now - lastFrameTsRef.current) / 1000);
      lastFrameTsRef.current = now;

      let nextT = timeRef.current + dt;
      if (!loop && nextT >= config.duration) {
        nextT = config.duration;
        setIsPlaying(false);
      }
      timeRef.current = nextT;
      setCurrentTime(nextT);

      const canvas = canvasRef.current;
      const source = sourceRef.current;
      if (canvas && source) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          renderSceneFrame(ctx, source, config, nextT, canvasW, canvasH);
        }
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      lastFrameTsRef.current = null;
    };
  }, [isPlaying, config, loop, canvasW, canvasH]);

  const handleReplay = useCallback(() => {
    timeRef.current = 0;
    setCurrentTime(0);
    lastFrameTsRef.current = null;
    setIsPlaying(true);
  }, []);

  const handleScrub = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = parseFloat(e.target.value);
      timeRef.current = val;
      setCurrentTime(val);
      const canvas = canvasRef.current;
      const source = sourceRef.current;
      if (canvas && source) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          renderSceneFrame(ctx, source, config, val, canvasW, canvasH);
        }
      }
    },
    [config, canvasW, canvasH]
  );

  return (
    <div className={`flex w-full flex-col items-center gap-2.5 sm:gap-3 ${className}`}>
      <div className="relative flex w-full items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#000000] shadow-[0_0_50px_rgba(251,191,36,0.09)]">
        <canvas
          ref={canvasRef}
          width={canvasW}
          height={canvasH}
          className={`mx-auto block h-auto w-auto max-w-full ${canvasMaxHeightClass}`}
        />

        {isProcessing && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 backdrop-blur-sm">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
            <p className="mt-3 font-mono text-xs text-slate-300">
              Đang dựng khung cảnh ASCII phát sáng...
            </p>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/80 p-4 text-center text-sm text-rose-400">
            {error}
          </div>
        )}
      </div>

      {showControls && (
        <div className="flex w-full items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 sm:gap-3 sm:px-3.5 sm:py-2.5">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300 transition hover:bg-amber-400/25 sm:h-9 sm:w-9"
            title={isPlaying ? "Tạm dừng" : "Phát"}
            aria-label={isPlaying ? "Tạm dừng" : "Phát"}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={handleReplay}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/5 text-slate-300 transition hover:bg-white/10 sm:h-9 sm:w-9"
            title="Phát lại từ đầu"
            aria-label="Phát lại từ đầu"
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <input
            type="range"
            min={0}
            max={config.duration}
            step={0.05}
            value={Math.min(currentTime, config.duration)}
            onChange={handleScrub}
            className="min-w-0 flex-1 cursor-pointer"
            aria-label="Thanh tua thời gian"
          />

          <span className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400 sm:text-xs">
            {currentTime < config.duration
              ? `${currentTime.toFixed(1)}s/${config.duration.toFixed(1)}s`
              : `${config.duration.toFixed(1)}s / ∞`}
          </span>
        </div>
      )}
    </div>
  );
}
