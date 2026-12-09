import { GIFEncoder, applyPalette, quantize } from "gifenc";
import { renderSceneFrame, type RenderSource } from "./renderer";
import type { CardConfig } from "./types";

export async function exportAsciiGif(
  source: RenderSource,
  config: CardConfig,
  onProgress?: (pct: number) => void
): Promise<Blob> {
  const width = 420;
  const height = config.showCodeFrame ? 560 : 440;
  const fps = 14;
  const totalFrames = Math.max(30, Math.round(config.duration * fps));
  const delayMs = Math.round(1000 / fps);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Không thể khởi tạo canvas xuất GIF");

  const gif = GIFEncoder();

  for (let i = 0; i < totalFrames; i++) {
    const t = i / fps;
    renderSceneFrame(ctx, source, config, t, width, height);

    const { data } = ctx.getImageData(0, 0, width, height);
    const palette = quantize(data, 128, { format: "rgb565" });
    const index = applyPalette(data, palette, "rgb565");

    gif.writeFrame(index, width, height, {
      palette,
      delay: delayMs,
    });

    if (onProgress) {
      onProgress(Math.round(((i + 1) / totalFrames) * 100));
    }

    if (i % 4 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  gif.finish();
  const bytes = gif.bytes();
  return new Blob([new Uint8Array(bytes)], { type: "image/gif" });
}

export async function exportAsciiWebm(
  source: RenderSource,
  config: CardConfig,
  onProgress?: (pct: number) => void
): Promise<Blob> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("Trình duyệt không hỗ trợ xuất video WebM");
  }

  const width = 540;
  const height = config.showCodeFrame ? 720 : 560;
  const fps = 30;
  const totalFrames = Math.max(60, Math.round(config.duration * fps));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Không thể khởi tạo canvas xuất video");

  const stream = canvas.captureStream(fps);
  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 4_000_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
  });

  recorder.start();

  for (let i = 0; i < totalFrames; i++) {
    const t = i / fps;
    renderSceneFrame(ctx, source, config, t, width, height);
    if (onProgress) {
      onProgress(Math.round(((i + 1) / totalFrames) * 100));
    }
    await new Promise((r) => setTimeout(r, 1000 / fps));
  }

  recorder.stop();
  return stopped;
}
