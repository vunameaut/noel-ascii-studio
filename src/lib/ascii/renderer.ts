import type { CatlightsScene } from "./catScene";
import type { AsciiCell, AsciiGrid, CardConfig, ThemeType } from "./types";

export type RenderSource =
  | { mode: "catlights"; scene: CatlightsScene }
  | { mode: "photo"; grid: AsciiGrid; bgScene?: CatlightsScene | null };

interface TitleDot {
  xNorm: number;
  yNorm: number;
  char: string;
  phase: number;
}

const titleCache = new Map<string, { dots: TitleDot[]; aspect: number; lineCount: number }>();

// Reusable offscreen buffers for crisp multi-pass bloom without GC churn
let stageBuffer: HTMLCanvasElement | null = null;
let bloomBuffer1: HTMLCanvasElement | null = null;
let bloomBuffer2: HTMLCanvasElement | null = null;

function ensureBuffers(width: number, stageH: number) {
  if (!stageBuffer) stageBuffer = document.createElement("canvas");
  if (stageBuffer.width !== width || stageBuffer.height !== stageH) {
    stageBuffer.width = width;
    stageBuffer.height = stageH;
  }

  const bw = Math.max(40, Math.round(width / 4));
  const bh = Math.max(40, Math.round(stageH / 4));
  if (!bloomBuffer1) bloomBuffer1 = document.createElement("canvas");
  if (bloomBuffer1.width !== bw || bloomBuffer1.height !== bh) {
    bloomBuffer1.width = bw;
    bloomBuffer1.height = bh;
  }

  const bw2 = Math.max(24, Math.round(width / 8));
  const bh2 = Math.max(24, Math.round(stageH / 8));
  if (!bloomBuffer2) bloomBuffer2 = document.createElement("canvas");
  if (bloomBuffer2.width !== bw2 || bloomBuffer2.height !== bh2) {
    bloomBuffer2.width = bw2;
    bloomBuffer2.height = bh2;
  }

  return { stageBuffer, bloomBuffer1, bloomBuffer2 };
}

const CODE_LINES = [
  "def blur(a, r):",
  '    """gaussian-like blur (three box passes each way)"""',
  "    b = max(r * 0.56, 1)",
  "    a = a.astype(np.float32)",
  "    for _ in range(3):",
  "        a = _box(_box(a, b, 0), b, 1)",
  "    return a",
  "",
  "def to_glyphs(cov, rgb, thr=0.1, edge=0, gamma=0.85, lo=0.05):",
  "    mx = rgb.max(-1)",
  "    v = np.clip((mx - lo) / (hi - lo), 0, 1) ** gamma",
  "    on = (cov > thr) & (v > 0.06)",
  "    col = rgb * np.maximum(mx, 1e-3)[..., None]",
  "    for e, ng in edge_glyphs(cov):",
  "        ch = np.where(e, ng, ch)",
  "    return g, ch, col",
  "",
  "def body_pose(t):",
  "    sway = np.sin(t * 1.9) * 3.5",
  "    bob = -abs(np.sin(t * 1.9)) * 2.0",
  "    blink = (t % 3.6) > 3.44",
  "    return sway, bob, bauble_angle(t)",
  "",
  "def render(t, state):",
  "    canvas = np.zeros((CH * 2, CW * 2, 3), np.float32)",
  "    layer(canvas, bg_window_and_tree(t))",
  "    layer(canvas, cat_body_eyes_tail(t))",
  "    bloom = blur(canvas, 3.2) * 0.52",
  "    return np.clip(canvas + bloom, 0, 1)",
];

function hash1D(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function splitTitleLines(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.includes("\n")) {
    return trimmed
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 2);
  }
  const words = trimmed.split(/\s+/);
  if (words.length === 2 && trimmed.length >= 10) {
    return [words[0], words[1]];
  }
  if (words.length > 2 && trimmed.length > 16) {
    const mid = Math.ceil(words.length / 2);
    return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
  }
  return [trimmed];
}

function getTitleDots(title: string): { dots: TitleDot[]; aspect: number; lineCount: number } {
  const key = title.trim();
  const cached = titleCache.get(key);
  if (cached) return cached;

  if (typeof document === "undefined" || !key) {
    return { dots: [], aspect: 4, lineCount: 1 };
  }

  const lines = splitTitleLines(key);
  const off = document.createElement("canvas");
  const w = 420;
  const h = lines.length > 1 ? 156 : 92;
  off.width = w;
  off.height = h;
  const octx = off.getContext("2d", { willReadFrequently: true });
  if (!octx) return { dots: [], aspect: 4, lineCount: lines.length };

  octx.clearRect(0, 0, w, h);
  octx.fillStyle = "#ffffff";
  octx.textAlign = "center";
  octx.textBaseline = "middle";

  let fontSize = lines.length > 1 ? 52 : 50;
  const maxWidth = w - 32;
  octx.font = `700 ${fontSize}px Georgia, "Times New Roman", serif`;
  while (
    lines.some((line) => octx.measureText(line).width > maxWidth) &&
    fontSize > 20
  ) {
    fontSize -= 2;
    octx.font = `700 ${fontSize}px Georgia, "Times New Roman", serif`;
  }

  if (lines.length === 1) {
    octx.fillText(lines[0], w / 2, h / 2);
  } else {
    octx.fillText(lines[0], w / 2, h * 0.31);
    octx.fillText(lines[1], w / 2, h * 0.71);
  }

  const imgData = octx.getImageData(0, 0, w, h).data;
  const dots: TitleDot[] = [];
  const stepX = 4;
  const stepY = 4;
  const chars = ".:+*";

  let minX = w;
  let maxX = 0;
  let minY = h;
  let maxY = 0;

  for (let y = 0; y < h; y += stepY) {
    for (let x = 0; x < w; x += stepX) {
      const alpha = imgData[(y * w + x) * 4 + 3];
      if (alpha > 90) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const spanX = Math.max(20, maxX - minX);
  const spanY = Math.max(12, maxY - minY);

  for (let y = minY; y <= maxY; y += stepY) {
    for (let x = minX; x <= maxX; x += stepX) {
      const alpha = imgData[(y * w + x) * 4 + 3];
      if (alpha > 90) {
        const idx = Math.min(chars.length - 1, Math.floor((alpha / 255) * chars.length));
        dots.push({
          xNorm: (x - minX) / spanX - 0.5,
          yNorm: (y - minY) / spanY - 0.5,
          char: chars[idx],
          phase: hash1D(x * 19 + y * 37),
        });
      }
    }
  }

  const result = { dots, aspect: spanX / spanY, lineCount: lines.length };
  if (titleCache.size > 40) titleCache.clear();
  titleCache.set(key, result);
  return result;
}

function drawComet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string
) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.24, color);
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawParticles(
  ctx: CanvasRenderingContext2D,
  theme: ThemeType,
  t: number,
  u: number,
  stageW: number,
  stageH: number
) {
  if (u < 0.26) return;
  const fade = Math.min(1, (u - 0.26) / 0.16);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  if (theme === "noel") {
    // Fine ASCII snow specks & subtle falling snow outside window / around scene
    ctx.font = `600 ${Math.max(6, Math.round(stageW * 0.015))}px "JetBrains Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 40; i++) {
      const seed = hash1D(i * 17 + 5);
      const speed = 0.045 + seed * 0.055;
      const sway = Math.sin(t * 1.4 + i) * 10;
      const x = ((hash1D(i * 31 + 2) * stageW + sway) + stageW) % stageW;
      const y = ((hash1D(i * 47 + 9) + t * speed) % 1) * stageH;
      const alpha = fade * (0.28 + 0.3 * Math.sin(t * 2.2 + i));
      ctx.fillStyle = `rgba(215, 232, 255, ${Math.max(0, alpha).toFixed(3)})`;
      ctx.fillText(i % 3 === 0 ? "*" : ".", x, y);
    }

    // Subtle pastel pink/gold floating sparkles near title area once title appears
    if (u > 0.65) {
      const spFade = Math.min(1, (u - 0.65) / 0.15);
      for (let i = 0; i < 12; i++) {
        const px = stageW * (0.14 + hash1D(i * 71 + 3) * 0.5);
        const py = stageH * (0.08 + hash1D(i * 89 + 7) * 0.26) + Math.sin(t * 2 + i) * 6;
        const pulse = 0.4 + 0.6 * Math.abs(Math.sin(t * 3.1 + i * 1.3));
        ctx.fillStyle =
          i % 2 === 0
            ? `rgba(255, 160, 195, ${(0.75 * pulse * spFade).toFixed(3)})`
            : `rgba(255, 224, 140, ${(0.75 * pulse * spFade).toFixed(3)})`;
        ctx.fillText(i % 4 === 0 ? "♥" : "+", px, py);
      }
    }
  } else if (theme === "sparkle") {
    ctx.font = `600 ${Math.max(7, Math.round(stageW * 0.016))}px "JetBrains Mono", monospace`;
    for (let i = 0; i < 36; i++) {
      const seed = hash1D(i * 19 + 4);
      const x = hash1D(i * 37 + 8) * stageW + Math.sin(t * 1.3 + i) * 10;
      const y = ((hash1D(i * 43 + 2) - t * (0.04 + seed * 0.04) + 10) % 1) * stageH;
      const pulse = 0.35 + 0.65 * Math.abs(Math.sin(t * 3 + i));
      ctx.fillStyle = `rgba(255, 224, 130, ${(0.6 * pulse * fade).toFixed(3)})`;
      ctx.fillText(i % 3 === 0 ? "*" : "+", x, y);
    }
  } else if (theme === "cyber") {
    for (let i = 0; i < 32; i++) {
      const x = hash1D(i * 29 + 1) * stageW;
      const y = ((hash1D(i * 41 + 6) + t * (0.08 + hash1D(i) * 0.08)) % 1) * stageH;
      const pulse = 0.4 + 0.6 * Math.sin(t * 4 + i);
      ctx.fillStyle =
        i % 2 === 0
          ? `rgba(0, 240, 255, ${(0.5 * pulse * fade).toFixed(3)})`
          : `rgba(255, 60, 190, ${(0.5 * pulse * fade).toFixed(3)})`;
      ctx.fillRect(x, y, 1.5, 6);
    }
  } else {
    for (let i = 0; i < 18; i++) {
      const px = hash1D(i * 11 + 1) * stageW;
      const py = ((hash1D(i * 23 + 3) + t * 0.015) % 1) * stageH;
      const alpha = fade * (0.14 + 0.14 * Math.sin(t * 1.7 + i));
      ctx.fillStyle = `rgba(200, 215, 255, ${Math.max(0, alpha).toFixed(3)})`;
      ctx.fillRect(px, py, 1.5, 1.5);
    }
  }

  ctx.restore();
}

function drawTextOverlay(
  ctx: CanvasRenderingContext2D,
  config: CardConfig,
  t: number,
  u: number,
  stageW: number,
  stageH: number
) {
  const title = config.title.trim();
  const subtitle = config.subtitle.trim();
  if (!title && !subtitle) return;

  const textStartU = 0.66;
  const textSpanU = 0.16;
  const progress = Math.min(1, Math.max(0, (u - textStartU) / textSpanU));
  if (progress <= 0) return;

  let anchorX = config.sceneMode === "catlights" ? stageW * 0.42 : stageW * 0.5;
  let anchorY = stageH * 0.14;
  if (config.textPosition === "center") {
    anchorX = stageW * 0.5;
    anchorY = stageH * 0.48;
  }
  if (config.textPosition === "bottom") {
    anchorX = stageW * 0.5;
    anchorY = stageH * 0.85;
  }

  ctx.save();

  if (title) {
    if (config.textStyle === "ascii-glow") {
      const { dots, aspect, lineCount } = getTitleDots(title);
      const boxW = Math.min(stageW * 0.44, Math.max(135, stageW * 0.38));
      const boxH = Math.min(stageH * (lineCount > 1 ? 0.16 : 0.11), boxW / Math.max(1.9, aspect));
      const fontPx = Math.max(4.0, Math.round(boxH * (lineCount > 1 ? 0.088 : 0.14)));

      ctx.font = `500 ${fontPx}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        const revealOffset = (d.xNorm + 0.5) * 0.45 + d.phase * 0.25;
        const dotProg = Math.min(1, Math.max(0, (progress - revealOffset) / 0.35));
        if (dotProg <= 0) continue;

        const twinkle = 0.78 + 0.22 * Math.sin(t * 3.6 + d.phase * 12);
        const px = anchorX + d.xNorm * boxW;
        const py = anchorY + d.yNorm * boxH;

        ctx.globalAlpha = dotProg * twinkle;
        ctx.fillStyle = dotProg < 0.35 ? "#ffffff" : config.textColor;
        ctx.fillText(d.char, px, py);
      }
      ctx.globalAlpha = 1;
    } else {
      const lines = splitTitleLines(title);
      const fontSize = Math.max(18, Math.round(stageW * 0.062));
      ctx.font = `700 ${fontSize}px Georgia, "Times New Roman", serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.globalAlpha = progress;
      ctx.shadowColor = config.textColor;
      ctx.shadowBlur = 14;
      ctx.fillStyle = config.textColor;
      if (lines.length <= 1) {
        ctx.fillText(title, anchorX, anchorY, stageW * 0.85);
      } else {
        ctx.fillText(lines[0], anchorX, anchorY - fontSize * 0.55, stageW * 0.85);
        ctx.fillText(lines[1], anchorX, anchorY + fontSize * 0.55, stageW * 0.85);
      }
      ctx.shadowBlur = 0;
    }
  }

  if (subtitle) {
    const subProg = Math.min(1, Math.max(0, (u - (textStartU + 0.08)) / 0.12));
    if (subProg > 0) {
      const subY = anchorY + Math.max(30, stageH * 0.11);
      const subSize = Math.max(10, Math.round(stageW * 0.025));
      ctx.globalAlpha = subProg * 0.92;
      ctx.font = `500 ${subSize}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f1f5f9";
      ctx.fillText(subtitle, stageW / 2, subY, stageW * 0.88);
    }
  }

  ctx.restore();
}

function drawCodeFrame(
  ctx: CanvasRenderingContext2D,
  revealedCount: number,
  config: CardConfig,
  t: number,
  width: number,
  stageH: number,
  totalH: number
) {
  const frameH = totalH - stageH;
  if (frameH < 40) return;

  ctx.save();
  const barH = Math.max(24, Math.round(frameH * 0.24));
  ctx.fillStyle = "#06080e";
  ctx.fillRect(0, stageH, width, totalH - stageH);

  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, stageH + 0.5);
  ctx.lineTo(width, stageH + 0.5);
  ctx.stroke();

  const fontSize = Math.max(9, Math.round(width * 0.021));
  ctx.font = `500 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.textBaseline = "middle";

  const handle = config.authorHandle.trim() || "@noel.ascii";
  const frameNum = Math.floor(t * 60);

  ctx.fillStyle = "#e2e8f0";
  ctx.textAlign = "left";
  ctx.fillText(handle, 12, stageH + barH * 0.34);

  ctx.fillStyle = "#94a3b8";
  ctx.fillText(
    `frame ${frameNum}   glyphs+strokes ${revealedCount.toLocaleString()}   t ${t.toFixed(2)}s`,
    12,
    stageH + barH * 0.76
  );

  const codeTop = stageH + barH + 2;
  ctx.fillStyle = "#04060b";
  ctx.fillRect(0, codeTop, width, totalH - codeTop);

  const subBarY = codeTop + 11;
  ctx.fillStyle = "#cbd5e1";
  ctx.textAlign = "left";
  ctx.fillText("catlights.py", 12, subBarY);

  ctx.fillStyle = "#4ade80";
  ctx.textAlign = "right";
  ctx.fillText("• running • 60 fps", width - 12, subBarY);

  const linesTop = codeTop + 24;
  const linesAreaH = totalH - linesTop - 6;
  ctx.beginPath();
  ctx.rect(0, linesTop, width, Math.max(0, linesAreaH));
  ctx.clip();

  const lineH = Math.max(12, Math.round(fontSize * 1.38));
  const scrollPx = t * 18;
  const startLine = Math.floor(scrollPx / lineH);
  const offsetY = -(scrollPx % lineH);
  const visibleLines = Math.ceil(linesAreaH / lineH) + 2;

  ctx.textAlign = "left";
  for (let i = 0; i < visibleLines; i++) {
    const lineIdx = (startLine + i) % CODE_LINES.length;
    const lineNum = ((startLine + i) % CODE_LINES.length) + 1;
    const text = CODE_LINES[lineIdx];
    const y = linesTop + i * lineH + offsetY + lineH * 0.5;

    ctx.fillStyle = "#475569";
    ctx.fillText(String(lineNum * 14).padStart(4, " "), 8, y);

    if (text.trim().startsWith('"""') || text.trim().startsWith("#")) {
      ctx.fillStyle = "#64748b";
    } else if (text.includes("def ") || text.includes("return ") || text.includes("for ")) {
      ctx.fillStyle = "#c084fc";
    } else if (text.includes("np.") || text.includes("layer")) {
      ctx.fillStyle = "#38bdf8";
    } else {
      ctx.fillStyle = "#cbd5e1";
    }
    ctx.fillText(text, 44, y);
  }

  ctx.restore();
}

function computeGridMetrics(cols: number, rows: number, stageW: number, stageH: number, fillWidth = false) {
  const padX = fillWidth ? stageW * 0.02 : stageW * 0.04;
  const padY = fillWidth ? stageH * 0.03 : stageH * 0.05;
  const availW = stageW - padX * 2;
  const availH = stageH - padY * 2;
  const charAspect = 0.62;

  let cellW = availW / Math.max(1, cols);
  let cellH = cellW / charAspect;

  if (cellH * rows > availH) {
    cellH = availH / Math.max(1, rows);
    cellW = cellH * charAspect;
  }

  const gridW = cellW * cols;
  const gridH = cellH * rows;
  return {
    cellW,
    cellH,
    gridW,
    gridH,
    originX: (stageW - gridW) / 2,
    originY: (stageH - gridH) / 2,
  };
}

function drawCellSlice(
  ctx: CanvasRenderingContext2D,
  cells: AsciiCell[],
  u: number,
  duration: number,
  originX: number,
  originY: number,
  cellW: number,
  cellH: number,
  t: number,
  twinkleBright = false
): number {
  let count = 0;
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (u < cell.revealTime) continue;
    count++;

    const ageSec = (u - cell.revealTime) * duration;
    const x = originX + (cell.col + 0.5) * cellW;
    const y = originY + (cell.row + 0.5) * cellH;

    const flash = Math.max(0, 1 - ageSec / 0.34);
    const twinkle =
      twinkleBright && cell.lum > 0.72 && ageSec > 0.4
        ? 0.88 + 0.18 * Math.sin(t * 3.8 + cell.col * 0.6 + cell.row * 0.9)
        : 1;

    const r = Math.min(255, Math.round((cell.r + (255 - cell.r) * flash) * twinkle));
    const g = Math.min(255, Math.round((cell.g + (255 - cell.g) * flash) * twinkle));
    const b = Math.min(255, Math.round((cell.b + (255 - cell.b) * flash) * twinkle));

    const alpha = Math.min(1, ageSec / 0.14);
    ctx.fillStyle = alpha < 0.98 ? `rgba(${r},${g},${b},${alpha.toFixed(2)})` : `rgb(${r},${g},${b})`;
    ctx.fillText(cell.char, x, y);
  }
  return count;
}

function drawTailWave(
  ctx: CanvasRenderingContext2D,
  scene: CatlightsScene,
  u: number,
  duration: number,
  originX: number,
  originY: number,
  cellW: number,
  cellH: number,
  t: number,
  motionGain: number
): number {
  let count = 0;
  for (let i = 0; i < scene.tailCells.length; i++) {
    const cell = scene.tailCells[i];
    if (u < cell.revealTime) continue;
    count++;

    const ageSec = (u - cell.revealTime) * duration;
    const dc = cell.col - scene.tailPivotCol;
    const dr = scene.tailPivotRow - cell.row;
    const dist = Math.hypot(dc * 0.7, dr);
    const flex = Math.min(1, Math.pow(dist / 16, 1.55));
    const waveX = Math.sin(t * 2.5 - dist * 0.08) * cellW * 1.45 * flex * motionGain;
    const waveY = Math.cos(t * 2.5 - dist * 0.08) * cellH * 0.4 * flex * motionGain;

    const x = originX + (cell.col + 0.5) * cellW + waveX;
    const y = originY + (cell.row + 0.5) * cellH + waveY;

    const flash = Math.max(0, 1 - ageSec / 0.34);
    const r = Math.min(255, Math.round(cell.r + (255 - cell.r) * flash));
    const g = Math.min(255, Math.round(cell.g + (255 - cell.g) * flash));
    const b = Math.min(255, Math.round(cell.b + (255 - cell.b) * flash));

    const alpha = Math.min(1, ageSec / 0.14);
    ctx.fillStyle = alpha < 0.98 ? `rgba(${r},${g},${b},${alpha.toFixed(2)})` : `rgb(${r},${g},${b})`;
    ctx.fillText(cell.char, x, y);
  }
  return count;
}

function drawTreeTwinkles(
  ctx: CanvasRenderingContext2D,
  scene: CatlightsScene,
  u: number,
  t: number,
  originX: number,
  originY: number,
  cellW: number,
  cellH: number
) {
  if (u < 0.23) return;

  // Star ignition burst around u = 0.24..0.34
  const sx = originX + (scene.starCol + 0.5) * cellW;
  const sy = originY + (scene.starRow + 0.5) * cellH;
  if (u >= 0.23 && u <= 0.38) {
    const burst = Math.sin(((u - 0.23) / 0.15) * Math.PI);
    drawComet(ctx, sx, sy, 26 + burst * 48, "rgba(255, 224, 120, 0.85)");
  }

  // Persistent warm twinkle lights on tree & city windows once background reveals
  if (u < 0.32) return;
  const fade = Math.min(1, (u - 0.32) / 0.16);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < scene.twinkleLights.length; i++) {
    const light = scene.twinkleLights[i];
    const lx = originX + (light.col + 0.5) * cellW;
    const ly = originY + (light.row + 0.5) * cellH;
    const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 3.4 + light.phase));
    const rad =
      light.kind === "star"
        ? 18 + pulse * 10
        : light.kind === "garland"
          ? 7 + pulse * 5
          : light.kind === "tree"
            ? 6.5 + pulse * 5
            : 4 + pulse * 2.5;
    const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, rad);
    g.addColorStop(
      0,
      `rgba(${light.r},${light.g},${light.b},${(0.42 * pulse * fade).toFixed(3)})`
    );
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderCatlightsStage(
  sctx: CanvasRenderingContext2D,
  scene: CatlightsScene,
  config: CardConfig,
  t: number,
  u: number,
  stageW: number,
  stageH: number
): number {
  const { cellW, cellH, originX, originY } = computeGridMetrics(
    scene.cols,
    scene.rows,
    stageW,
    stageH,
    true
  );

  const fontSize = Math.max(4.0, cellH * 0.86);
  sctx.font = `500 ${fontSize.toFixed(2)}px "JetBrains Mono", ui-monospace, monospace`;
  sctx.textAlign = "center";
  sctx.textBaseline = "middle";

  let revealed = 0;

  // 1. Background (Window + City + Tree)
  revealed += drawCellSlice(
    sctx,
    scene.bgCells,
    u,
    config.duration,
    originX,
    originY,
    cellW,
    cellH,
    t,
    false
  );
  drawTreeTwinkles(sctx, scene, u, t, originX, originY, cellW, cellH);

  // 2. Ambient particles
  drawParticles(sctx, config.theme, t, u, stageW, stageH);

  // 3. Cat Motion (starts gently after u = 0.44)
  const motionGain = Math.min(1, Math.max(0, (u - 0.44) / 0.14));
  const swayX = Math.sin(t * 1.9) * 3.8 * motionGain;
  const bobY = -Math.abs(Math.sin(t * 1.9)) * 2.4 * motionGain;
  const bodyTilt = Math.sin(t * 1.9) * 0.022 * motionGain;
  const baubleAngle = Math.sin(t * 2.1 + 0.6) * 0.22 * motionGain;

  const catPivotX = originX + scene.cols * 0.41 * cellW;
  const catPivotY = originY + scene.rows * 0.86 * cellH;

  // 3a. Tail (organic wave sway anchored at floor base)
  revealed += drawTailWave(
    sctx,
    scene,
    u,
    config.duration,
    originX + swayX * 0.65,
    originY + bobY * 0.5,
    cellW,
    cellH,
    t,
    motionGain
  );

  // 3b. Hanging Bauble (swinging pendulum)
  const bPx = originX + scene.baublePivotCol * cellW;
  const bPy = originY + scene.baublePivotRow * cellH;
  sctx.save();
  sctx.translate(bPx, bPy);
  sctx.rotate(baubleAngle);
  sctx.translate(-bPx, -bPy);
  revealed += drawCellSlice(
    sctx,
    scene.baubleCells,
    u,
    config.duration,
    originX,
    originY,
    cellW,
    cellH,
    t,
    true
  );
  sctx.restore();

  // 3c. Cat Body + Head + Eyes (swaying smoothly)
  sctx.save();
  sctx.translate(catPivotX + swayX, catPivotY + bobY);
  sctx.rotate(bodyTilt);
  sctx.translate(-catPivotX, -catPivotY);

  revealed += drawCellSlice(
    sctx,
    scene.bodyCells,
    u,
    config.duration,
    originX,
    originY,
    cellW,
    cellH,
    t,
    false
  );

  // Eyes: sleepy/closed before u = 0.48, open wide after with natural blinks!
  const eyesAwake = u >= 0.48;
  const blinkPhase = (t % 3.6) > 3.44;
  const activeEyes = eyesAwake && !blinkPhase ? scene.eyesOpenCells : scene.eyesClosedCells;
  revealed += drawCellSlice(
    sctx,
    activeEyes,
    u,
    config.duration,
    originX,
    originY,
    cellW,
    cellH,
    t,
    true
  );
  sctx.restore();

  // 4. Phase 1 Comet tracing silhouettePath (u in 0.01 .. 0.21)
  if (scene.silhouettePath.length > 0 && u >= 0.01 && u <= 0.22) {
    const norm = Math.min(1, Math.max(0, (u - 0.02) / 0.18));
    const headIdx = Math.min(
      scene.silhouettePath.length - 1,
      Math.floor(norm * (scene.silhouettePath.length - 1))
    );
    const trailLen = Math.min(28, headIdx);
    for (let k = trailLen; k >= 0; k--) {
      const cell = scene.silhouettePath[headIdx - k];
      const cx = originX + (cell.col + 0.5) * cellW;
      const cy = originY + (cell.row + 0.5) * cellH;
      const decay = 1 - k / (trailLen + 1);
      if (k === 0) {
        drawComet(sctx, cx, cy, Math.max(18, cellH * 3.8), "rgba(255, 226, 150, 0.8)");
      } else {
        drawComet(
          sctx,
          cx,
          cy,
          Math.max(5, cellH * 1.4 * decay),
          `rgba(255, 200, 110, ${(0.22 * decay).toFixed(3)})`
        );
      }
    }
  }

  // 5. Title overlay
  drawTextOverlay(sctx, config, t, u, stageW, stageH);

  return revealed;
}

function renderPhotoStage(
  sctx: CanvasRenderingContext2D,
  grid: AsciiGrid,
  bgScene: CatlightsScene | null | undefined,
  config: CardConfig,
  t: number,
  u: number,
  stageW: number,
  stageH: number
): number {
  let revealed = 0;

  // Optional Noel Background (Window + Tree) behind user photo
  if (config.useNoelBackdrop && bgScene) {
    const bgMetrics = computeGridMetrics(bgScene.cols, bgScene.rows, stageW, stageH, true);
    const bgFont = Math.max(4.5, bgMetrics.cellH * 1.05);
    sctx.font = `600 ${bgFont.toFixed(2)}px "JetBrains Mono", ui-monospace, monospace`;
    sctx.textAlign = "center";
    sctx.textBaseline = "middle";

    sctx.save();
    sctx.globalAlpha = 0.65;
    revealed += drawCellSlice(
      sctx,
      bgScene.bgCells,
      u,
      config.duration,
      bgMetrics.originX,
      bgMetrics.originY,
      bgMetrics.cellW,
      bgMetrics.cellH,
      t,
      false
    );
    sctx.restore();

    drawTreeTwinkles(
      sctx,
      bgScene,
      u,
      t,
      bgMetrics.originX,
      bgMetrics.originY,
      bgMetrics.cellW,
      bgMetrics.cellH
    );
  }

  drawParticles(sctx, config.theme, t, u, stageW, stageH);

  // Foreground photo ASCII (full edge-to-edge when useNoelBackdrop is false)
  const { cellW, cellH, originX, originY } = computeGridMetrics(
    grid.cols,
    grid.rows,
    stageW,
    stageH,
    !config.useNoelBackdrop
  );
  const swayGain = Math.min(1, Math.max(0, (u - 0.35) / 0.2));
  const swayX = Math.sin(t * 1.6) * 1.6 * swayGain;
  const bobY = Math.cos(t * 1.6) * 1.0 * swayGain;

  const fontSize = Math.max(3.8, cellH * 0.86);
  sctx.font = `500 ${fontSize.toFixed(2)}px "JetBrains Mono", ui-monospace, monospace`;
  sctx.textAlign = "center";
  sctx.textBaseline = "middle";

  revealed += drawCellSlice(
    sctx,
    grid.cells,
    u,
    config.duration,
    originX + swayX,
    originY + bobY,
    cellW,
    cellH,
    t,
    true
  );

  // Comet along edgePath
  if (grid.edgePath.length > 0 && u >= 0.01 && u <= 0.24) {
    const norm = Math.min(1, Math.max(0, (u - 0.02) / 0.2));
    const headIdx = Math.min(
      grid.edgePath.length - 1,
      Math.floor(norm * (grid.edgePath.length - 1))
    );
    const trailLen = Math.min(26, headIdx);
    for (let k = trailLen; k >= 0; k--) {
      const cell = grid.cells[grid.edgePath[headIdx - k]];
      const cx = originX + (cell.col + 0.5) * cellW;
      const cy = originY + (cell.row + 0.5) * cellH;
      const decay = 1 - k / (trailLen + 1);
      if (k === 0) {
        drawComet(sctx, cx, cy, Math.max(16, cellH * 3.6), "rgba(255, 225, 145, 0.78)");
      } else {
        drawComet(
          sctx,
          cx,
          cy,
          Math.max(5, cellH * 1.4 * decay),
          `rgba(255, 200, 110, ${(0.22 * decay).toFixed(3)})`
        );
      }
    }
  }

  drawTextOverlay(sctx, config, t, u, stageW, stageH);

  return revealed;
}

export function renderSceneFrame(
  ctx: CanvasRenderingContext2D,
  source: RenderSource,
  config: CardConfig,
  t: number,
  width: number,
  height: number
) {
  const stageW = width;
  const stageH = config.showCodeFrame ? Math.round(height * 0.76) : height;
  const u = Math.min(1, Math.max(0, t / Math.max(1, config.duration)));

  const { stageBuffer: sBuf, bloomBuffer1: b1, bloomBuffer2: b2 } = ensureBuffers(stageW, stageH);
  const sctx = sBuf.getContext("2d");
  const b1ctx = b1.getContext("2d");
  const b2ctx = b2.getContext("2d");

  let revealed = 0;

  if (sctx && b1ctx && b2ctx) {
    sctx.fillStyle = "#000000";
    sctx.fillRect(0, 0, stageW, stageH);

    if (source.mode === "catlights") {
      revealed = renderCatlightsStage(sctx, source.scene, config, t, u, stageW, stageH);
    } else {
      revealed = renderPhotoStage(
        sctx,
        source.grid,
        source.bgScene,
        config,
        t,
        u,
        stageW,
        stageH
      );
    }

    // Copy crisp stage to main canvas
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(sBuf, 0, 0, stageW, stageH);

    // Multi-pass bilinear Gaussian-like bloom (works uniformly across Chrome/Safari/Mobile)
    b1ctx.clearRect(0, 0, b1.width, b1.height);
    b1ctx.drawImage(sBuf, 0, 0, b1.width, b1.height);

    b2ctx.clearRect(0, 0, b2.width, b2.height);
    b2ctx.drawImage(b1, 0, 0, b2.width, b2.height);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.24;
    ctx.drawImage(b1, 0, 0, stageW, stageH);
    ctx.globalAlpha = 0.16;
    ctx.drawImage(b2, 0, 0, stageW, stageH);
    ctx.restore();
  }

  if (config.showCodeFrame) {
    drawCodeFrame(ctx, revealed, config, t, width, stageH, height);
  }
}
