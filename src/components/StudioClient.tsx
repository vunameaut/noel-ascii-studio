"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Cat,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Film,
  ImagePlus,
  Link2,
  Music,
  Share2,
  Sparkles,
  Type,
  VolumeX,
} from "lucide-react";
import AsciiCanvasPlayer from "./AsciiCanvasPlayer";
import { exportAsciiGif, exportAsciiWebm } from "@/lib/ascii/gifExporter";
import { MusicBoxPlayer } from "@/lib/ascii/musicBox";
import { compressImageToDataUrl } from "@/lib/ascii/processor";
import type { RenderSource } from "@/lib/ascii/renderer";
import { SAMPLE_PRESETS, generateSampleDataUrl } from "@/lib/ascii/samples";
import {
  DEFAULT_CARD_CONFIG,
  type CardConfig,
  type DensityLevel,
  type TextPosition,
  type TextStyleType,
  type ThemeType,
} from "@/lib/ascii/types";

type MobileTab = "image" | "text" | "effects";

const COLOR_PRESETS = [
  { label: "Vàng ấm", value: "#ffd86b" },
  { label: "Đỏ Noel", value: "#ff5c77" },
  { label: "Trắng tuyết", value: "#f8fafc" },
  { label: "Xanh ngọc", value: "#5eead4" },
  { label: "Hồng neon", value: "#f472b6" },
];

const THEME_OPTIONS: Array<{ id: ThemeType; label: string; desc: string }> = [
  { id: "noel", label: "Noel ấm áp", desc: "Tuyết rơi & sao sáng" },
  { id: "sparkle", label: "Ánh sao", desc: "Hạt vàng lấp lánh" },
  { id: "cyber", label: "Neon Cyber", desc: "Tia sáng xanh hồng" },
  { id: "minimal", label: "Tối giản", desc: "Bụi sáng nhẹ" },
];

export default function StudioClient() {
  const [samples, setSamples] = useState<Array<{ id: string; url: string }>>([]);
  const [selectedSampleId, setSelectedSampleId] = useState<string>("");
  const [imageDataUrl, setImageDataUrl] = useState<string>("");
  const [config, setConfig] = useState<CardConfig>(DEFAULT_CARD_CONFIG);
  const [isDragging, setIsDragging] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>("image");

  const [exportState, setExportState] = useState<{
    type: "gif" | "webm" | null;
    progress: number;
  }>({ type: null, progress: 0 });

  const [shareLoading, setShareLoading] = useState(false);
  const [shareResult, setShareResult] = useState<{ id: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [canWebShare, setCanWebShare] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [musicOn, setMusicOn] = useState(false);

  const sourceRef = useRef<RenderSource | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const musicRef = useRef<MusicBoxPlayer | null>(null);

  useEffect(() => {
    const generated = SAMPLE_PRESETS.map((s) => ({
      id: s.id,
      url: generateSampleDataUrl(s.id),
    }));
    setSamples(generated);
    if (generated[0]?.url) {
      setImageDataUrl(generated[0].url);
    }

    setCanWebShare(typeof navigator !== "undefined" && typeof navigator.share === "function");

    const player = new MusicBoxPlayer();
    musicRef.current = player;
    return () => {
      player.dispose();
    };
  }, []);

  const canRender =
    config.sceneMode === "catlights" || Boolean(imageDataUrl);

  const fullShareUrl = useMemo(() => {
    if (!shareResult) return "";
    if (typeof window === "undefined") return shareResult.url;
    return `${window.location.origin}${shareResult.url}`;
  }, [shareResult]);

  const updateConfig = <K extends keyof CardConfig>(key: K, value: CardConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
    setShareResult(null);
  };

  const handleFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setActionError("Vui lòng chọn file ảnh (PNG, JPG, WebP...).");
      return;
    }
    setActionError(null);
    setShareResult(null);
    setSelectedSampleId("");
    try {
      const compressed = await compressImageToDataUrl(file, 540, 0.88);
      setImageDataUrl(compressed);
      setConfig((prev) => ({
        ...prev,
        sceneMode: "photo",
        useNoelBackdrop: false,
        subtitle: SAMPLE_PRESETS.some((p) => p.defaultSubtitle === prev.subtitle)
          ? ""
          : prev.subtitle,
      }));
    } catch {
      setActionError("Không thể đọc ảnh này. Vui lòng thử ảnh khác.");
    }
  }, []);

  const handleSelectSample = (sampleId: string) => {
    const found = samples.find((s) => s.id === sampleId);
    const preset = SAMPLE_PRESETS.find((p) => p.id === sampleId);
    if (!found) return;
    setSelectedSampleId(sampleId);
    setImageDataUrl(found.url);
    setShareResult(null);
    setConfig((prev) => ({
      ...prev,
      sceneMode: "photo",
      title: preset ? preset.defaultTitle : prev.title,
      subtitle: preset ? preset.defaultSubtitle : prev.subtitle,
    }));
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleExportGif = async () => {
    if (!sourceRef.current || exportState.type) return;
    setActionError(null);
    setExportState({ type: "gif", progress: 0 });
    try {
      const blob = await exportAsciiGif(sourceRef.current, config, (pct) => {
        setExportState({ type: "gif", progress: pct });
      });
      triggerDownload(blob, `noel-ascii-${Date.now()}.gif`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Lỗi xuất GIF");
    } finally {
      setExportState({ type: null, progress: 0 });
    }
  };

  const handleExportWebm = async () => {
    if (!sourceRef.current || exportState.type) return;
    setActionError(null);
    setExportState({ type: "webm", progress: 0 });
    try {
      const blob = await exportAsciiWebm(sourceRef.current, config, (pct) => {
        setExportState({ type: "webm", progress: pct });
      });
      triggerDownload(blob, `noel-ascii-${Date.now()}.webm`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Lỗi xuất video WebM");
    } finally {
      setExportState({ type: null, progress: 0 });
    }
  };

  const handleCreateShareLink = async () => {
    if (!canRender || shareLoading) return;
    setActionError(null);
    setShareLoading(true);
    try {
      const payloadBody = {
        imageDataUrl: config.sceneMode === "catlights" ? "" : imageDataUrl,
        config,
      };
      const res = await fetch("/api/cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Không thể tạo link chia sẻ");
      }
      setShareResult({ id: data.id, url: data.url });
      setCopied(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Lỗi tạo link chia sẻ");
    } finally {
      setShareLoading(false);
    }
  };

  const handleCopyLink = async () => {
    if (!fullShareUrl) return;
    try {
      await navigator.clipboard.writeText(fullShareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setActionError("Không thể tự sao chép, hãy bôi đen và copy link bên dưới.");
    }
  };

  const handleNativeShare = async () => {
    if (!fullShareUrl || !navigator.share) return;
    try {
      await navigator.share({
        title: config.title || "Thiệp ASCII phát sáng",
        text: config.subtitle || "Xem thiệp động ASCII mình vừa tạo!",
        url: fullShareUrl,
      });
    } catch {
      // User cancelled share sheet
    }
  };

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

  return (
    <div className="mx-auto min-h-screen max-w-7xl px-3.5 pt-4 pb-28 sm:px-6 sm:pt-6 lg:px-8 lg:pb-8">
      {/* Header */}
      <header className="mb-4 flex items-center justify-between gap-3 border-b border-white/10 pb-3.5 sm:mb-6 sm:pb-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300 ring-1 ring-amber-400/30 sm:h-9 sm:w-9">
              <Sparkles className="h-4 w-4 sm:h-5 sm:w-5" />
            </span>
            <h1 className="truncate text-lg font-bold tracking-tight text-white sm:text-2xl">
              Noel ASCII Studio
            </h1>
          </div>
          <p className="mt-1 hidden text-sm text-slate-400 sm:block">
            Cover 100% cảnh Mèo Noel (catlights.py) hoặc tải ảnh của bạn lên, tự chỉnh chữ chúc mừng, tải GIF & xuất link riêng.
          </p>
        </div>

        <button
          type="button"
          onClick={toggleMusic}
          className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
            musicOn
              ? "border-amber-400/50 bg-amber-400/15 text-amber-200"
              : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
          }`}
          aria-label={musicOn ? "Tắt nhạc hộp" : "Bật nhạc hộp"}
        >
          {musicOn ? <Music className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          <span className="hidden sm:inline">
            {musicOn ? "Đang bật nhạc hộp" : "Bật nhạc hộp Noel"}
          </span>
          <span className="sm:hidden">{musicOn ? "Tắt nhạc" : "Nhạc"}</span>
        </button>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-7">
        {/* Live Preview Column — first on mobile, right side on desktop */}
        <div className="order-1 lg:order-2 lg:col-span-6">
          <div className="space-y-3 lg:sticky lg:top-6 lg:space-y-4">
            <AsciiCanvasPlayer
              imageDataUrl={imageDataUrl}
              config={config}
              canvasMaxHeightClass="max-h-[44dvh] sm:max-h-[52dvh] lg:max-h-none"
              onSourceReady={(s) => {
                sourceRef.current = s;
              }}
            />

            {/* Mobile Tab Switcher right below preview */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-1 lg:hidden">
              {(
                [
                  { id: "image", label: "1. Cảnh/Ảnh", icon: ImagePlus },
                  { id: "text", label: "2. Chữ", icon: Type },
                  { id: "effects", label: "3. Hiệu ứng", icon: Code2 },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = mobileTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMobileTab(tab.id)}
                    className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                      active
                        ? "bg-amber-400 text-slate-950 shadow-sm"
                        : "text-slate-300 hover:bg-white/5"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Desktop Action Card */}
            <div className="hidden rounded-2xl border border-white/10 bg-white/[0.03] p-4 lg:block">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!canRender || exportState.type !== null}
                  onClick={handleExportGif}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Download className="h-4 w-4" />
                  {exportState.type === "gif"
                    ? `Đang xuất GIF... ${exportState.progress}%`
                    : "Tải file GIF"}
                </button>

                <button
                  type="button"
                  disabled={!canRender || exportState.type !== null}
                  onClick={handleExportWebm}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Film className="h-4 w-4 text-sky-300" />
                  {exportState.type === "webm"
                    ? `Đang quay Video... ${exportState.progress}%`
                    : "Tải Video (WebM)"}
                </button>
              </div>

              {exportState.type && (
                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-amber-400 transition-all duration-150"
                    style={{ width: `${exportState.progress}%` }}
                  />
                </div>
              )}

              <button
                type="button"
                disabled={!canRender || shareLoading}
                onClick={handleCreateShareLink}
                className="mt-2.5 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-400/15 px-4 py-2.5 text-sm font-semibold text-emerald-200 transition hover:bg-emerald-400/25 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Link2 className="h-4 w-4" />
                {shareLoading ? "Đang tạo link riêng..." : "Xuất Link hiển thị riêng"}
              </button>
            </div>

            {/* Mobile Export progress & error feedback */}
            {exportState.type && (
              <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 p-3 lg:hidden">
                <div className="flex items-center justify-between text-xs font-medium text-amber-200">
                  <span>
                    {exportState.type === "gif" ? "Đang tạo file GIF..." : "Đang quay video WebM..."}
                  </span>
                  <span className="font-mono">{exportState.progress}%</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-amber-400 transition-all duration-150"
                    style={{ width: `${exportState.progress}%` }}
                  />
                </div>
              </div>
            )}

            {actionError && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-300">
                {actionError}
              </div>
            )}

            {/* Share result card visible on both mobile and desktop */}
            {shareResult && (
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/30 p-3.5">
                <p className="text-xs font-medium text-emerald-300">
                  Đã tạo link hiển thị riêng thành công!
                </p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    readOnly
                    value={fullShareUrl}
                    className="w-full min-w-0 rounded-lg border border-white/10 bg-black/50 px-2.5 py-2 font-mono text-xs text-slate-200"
                  />
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20 sm:flex-none"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copied ? "Đã copy" : "Copy"}
                    </button>

                    {canWebShare && (
                      <button
                        type="button"
                        onClick={handleNativeShare}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-400/20 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-400/30 sm:flex-none"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        Chia sẻ
                      </button>
                    )}

                    <a
                      href={shareResult.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-400/20 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-400/30 sm:flex-none"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Mở
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Controls Column — second on mobile (tabbed), left side on desktop (stacked) */}
        <div className="order-2 space-y-5 lg:order-1 lg:col-span-6">
          {/* 1. Scene Mode & Image Upload */}
          <section
            className={`${
              mobileTab === "image" ? "block" : "hidden"
            } rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5 lg:block`}
          >
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Cat className="h-4 w-4 text-amber-300" />
              <span>1. Chọn cảnh động hoặc ảnh của bạn</span>
            </div>

            {/* Scene Mode Selector */}
            <div className="mb-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => updateConfig("sceneMode", "catlights")}
                className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border p-3 text-left transition ${
                  config.sceneMode === "catlights"
                    ? "border-amber-400/75 bg-amber-400/15"
                    : "border-white/10 bg-black/30 hover:border-white/25"
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-white sm:text-sm">
                  <Cat className="h-4 w-4 text-amber-300" />
                  Mèo Noel (Giống Video)
                </span>
                <span className="mt-0.5 text-[11px] text-slate-400">
                  Mèo lắc lư, chớp mắt, cây thông & cửa sổ tuyết
                </span>
              </button>

              <button
                type="button"
                onClick={() => updateConfig("sceneMode", "photo")}
                className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border p-3 text-left transition ${
                  config.sceneMode === "photo"
                    ? "border-amber-400/75 bg-amber-400/15"
                    : "border-white/10 bg-black/30 hover:border-white/25"
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-white sm:text-sm">
                  <ImagePlus className="h-4 w-4 text-sky-300" />
                  Dùng ảnh của bạn
                </span>
                <span className="mt-0.5 text-[11px] text-slate-400">
                  Tải ảnh chân dung/thú cưng & lồng nền Noel
                </span>
              </button>
            </div>

            {/* Photo Uploader (visible cleanly when photo mode or always handy to upload) */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-xl border-2 border-dashed p-4 text-center transition ${
                isDragging
                  ? "border-amber-400 bg-amber-400/10"
                  : "border-white/15 bg-black/30 hover:border-amber-400/50 hover:bg-white/[0.04]"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                }}
              />
              <p className="text-sm font-medium text-slate-200">
                Chạm để tải ảnh của bạn lên hoặc kéo thả vào đây
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Toàn bộ bức ảnh sẽ được vẽ lại thành ASCII độ chi tiết cao với hiệu ứng tia sáng vẽ nét (chưa gắn nền Noel để giữ nguyên ảnh gốc).
              </p>
            </div>

            {config.sceneMode === "photo" && (
              <div className="mt-3 rounded-xl border border-white/10 bg-black/30 px-3 py-2">
                <label className="flex min-h-[38px] cursor-pointer items-center gap-2.5 text-xs text-slate-200 sm:text-sm">
                  <input
                    type="checkbox"
                    checked={config.useNoelBackdrop}
                    onChange={(e) => updateConfig("useNoelBackdrop", e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-400"
                  />
                  <span>Lồng thêm nền cửa sổ & cây thông Noel (tùy chọn)</span>
                </label>
              </div>
            )}

            {/* Quick sample thumbnails for photo mode */}
            <div className="mt-4">
              <p className="mb-2 text-xs font-medium text-slate-400">Hoặc chọn nhanh ảnh mẫu:</p>
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                {SAMPLE_PRESETS.map((preset) => {
                  const thumb = samples.find((s) => s.id === preset.id)?.url;
                  const active =
                    config.sceneMode === "photo" && selectedSampleId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectSample(preset.id)}
                      className={`group flex min-h-[40px] flex-col items-center gap-1.5 rounded-xl border p-2 text-left transition ${
                        active
                          ? "border-amber-400/70 bg-amber-400/10"
                          : "border-white/10 bg-black/30 hover:border-white/25"
                      }`}
                    >
                      {thumb && (
                        <img
                          src={thumb}
                          alt={preset.name}
                          className="h-12 w-full rounded-lg object-cover"
                        />
                      )}
                      <span className="w-full truncate text-center text-xs font-medium text-slate-200">
                        {preset.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 2. Text Customization */}
          <section
            className={`${
              mobileTab === "text" ? "block" : "hidden"
            } rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5 lg:block`}
          >
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Type className="h-4 w-4 text-amber-300" />
              <span>2. Tự chỉnh chữ & lời chúc</span>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Tiêu đề chính</label>
                <input
                  type="text"
                  maxLength={80}
                  value={config.title}
                  onChange={(e) => updateConfig("title", e.target.value)}
                  placeholder="VD: Merry Christmas"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-base text-white outline-none transition focus:border-amber-400/60 sm:py-2 sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Lời nhắn phụ (để trống nếu muốn giống video)
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={config.subtitle}
                  onChange={(e) => updateConfig("subtitle", e.target.value)}
                  placeholder="VD: Gửi tặng bạn mùa lễ an lành ✨"
                  className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-base text-white outline-none transition focus:border-amber-400/60 sm:py-2 sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Vị trí chữ</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "top", label: "Trên" },
                        { id: "center", label: "Giữa" },
                        { id: "bottom", label: "Dưới" },
                      ] as Array<{ id: TextPosition; label: string }>
                    ).map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => updateConfig("textPosition", pos.id)}
                        className={`min-h-[40px] rounded-lg border py-1.5 text-xs font-medium transition ${
                          config.textPosition === pos.id
                            ? "border-amber-400/60 bg-amber-400/15 text-amber-200"
                            : "border-white/10 bg-black/30 text-slate-300 hover:bg-white/5"
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-400">Kiểu chữ</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: "ascii-glow", label: "ASCII sáng" },
                        { id: "serif-glow", label: "Chữ cổ điển" },
                      ] as Array<{ id: TextStyleType; label: string }>
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => updateConfig("textStyle", st.id)}
                        className={`min-h-[40px] rounded-lg border py-1.5 text-xs font-medium transition ${
                          config.textStyle === st.id
                            ? "border-amber-400/60 bg-amber-400/15 text-amber-200"
                            : "border-white/10 bg-black/30 text-slate-300 hover:bg-white/5"
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs text-slate-400">Màu phát sáng của chữ</label>
                <div className="flex flex-wrap items-center gap-2">
                  {COLOR_PRESETS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => updateConfig("textColor", c.value)}
                      className={`flex min-h-[40px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                        config.textColor.toLowerCase() === c.value.toLowerCase()
                          ? "border-white/60 bg-white/10 text-white"
                          : "border-white/10 bg-black/30 text-slate-300 hover:border-white/25"
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-full"
                        style={{ backgroundColor: c.value }}
                      />
                      {c.label}
                    </button>
                  ))}
                  <input
                    type="color"
                    value={config.textColor}
                    onChange={(e) => updateConfig("textColor", e.target.value)}
                    className="h-10 w-11 cursor-pointer rounded-lg border border-white/15 bg-transparent p-0.5"
                    title="Chọn màu tùy chỉnh"
                    aria-label="Chọn màu tùy chỉnh"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 3. Animation & Terminal Frame */}
          <section
            className={`${
              mobileTab === "effects" ? "block" : "hidden"
            } rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5 lg:block`}
          >
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Code2 className="h-4 w-4 text-amber-300" />
              <span>3. Hiệu ứng & khung Code Terminal</span>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs text-slate-400">Chủ đề hạt ánh sáng</label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {THEME_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => updateConfig("theme", t.id)}
                      className={`min-h-[44px] rounded-xl border p-2.5 text-left transition ${
                        config.theme === t.id
                          ? "border-amber-400/60 bg-amber-400/15"
                          : "border-white/10 bg-black/30 hover:border-white/25"
                      }`}
                    >
                      <div className="text-xs font-semibold text-white">{t.label}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{t.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {config.sceneMode === "photo" && (
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">
                      Độ chi tiết ảnh ASCII
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: "low", label: "Nhẹ" },
                          { id: "medium", label: "Vừa" },
                          { id: "high", label: "Siêu nét" },
                        ] as Array<{ id: DensityLevel; label: string }>
                      ).map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => updateConfig("density", d.id)}
                          className={`min-h-[40px] rounded-lg border py-1.5 text-xs font-medium transition ${
                            config.density === d.id
                              ? "border-amber-400/60 bg-amber-400/15 text-amber-200"
                              : "border-white/10 bg-black/30 text-slate-300 hover:bg-white/5"
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className={config.sceneMode === "catlights" ? "sm:col-span-2" : ""}>
                  <label className="mb-1 flex justify-between text-xs text-slate-400">
                    <span>Thời lượng vòng lặp</span>
                    <span className="font-mono text-amber-300">{config.duration.toFixed(1)}s</span>
                  </label>
                  <input
                    type="range"
                    min={8}
                    max={15}
                    step={0.5}
                    value={config.duration}
                    onChange={(e) => updateConfig("duration", parseFloat(e.target.value))}
                    className="mt-3 w-full cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/30 p-3">
                <label className="flex min-h-[40px] cursor-pointer items-center gap-2.5 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    checked={config.showCodeFrame}
                    onChange={(e) => updateConfig("showCodeFrame", e.target.checked)}
                    className="h-5 w-5 rounded accent-amber-400"
                  />
                  <span>Hiện khung Code Terminal (giống video mẫu)</span>
                </label>

                {config.showCodeFrame && (
                  <input
                    type="text"
                    maxLength={40}
                    value={config.authorHandle}
                    onChange={(e) => updateConfig("authorHandle", e.target.value)}
                    placeholder="@noel.ascii"
                    className="w-full rounded-lg border border-white/10 bg-black/50 px-2.5 py-2 font-mono text-base text-sky-300 outline-none focus:border-amber-400/60 sm:w-40 sm:py-1.5 sm:text-xs"
                  />
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#07080c]/90 px-3.5 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
        <div className="mx-auto grid max-w-xl grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!canRender || exportState.type !== null}
            onClick={handleExportGif}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-2.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {exportState.type === "gif" ? `${exportState.progress}%` : "Tải GIF"}
            </span>
          </button>

          <button
            type="button"
            disabled={!canRender || exportState.type !== null}
            onClick={handleExportWebm}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-xs font-medium text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Film className="h-4 w-4 shrink-0 text-sky-300" />
            <span className="truncate">
              {exportState.type === "webm" ? `${exportState.progress}%` : "Video"}
            </span>
          </button>

          <button
            type="button"
            disabled={!canRender || shareLoading}
            onClick={handleCreateShareLink}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-400/15 px-2.5 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-400/25 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Link2 className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {shareLoading ? "Đang tạo..." : "Xuất Link"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
