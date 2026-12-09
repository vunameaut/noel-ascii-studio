import type { AsciiCell, AsciiGrid, DensityLevel } from "./types";

const RAMP = " .,:;-~=+*xX#%";

const DENSITY_COLS: Record<DensityLevel, number> = {
  low: 100,
  medium: 136,
  high: 170,
};

function deterministicNoise(col: number, row: number): number {
  const n = Math.sin(col * 12.9898 + row * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

export async function compressImageToDataUrl(
  source: File | HTMLCanvasElement | HTMLImageElement,
  maxDim = 540,
  quality = 0.88
): Promise<string> {
  let canvas: HTMLCanvasElement;

  if (source instanceof HTMLCanvasElement) {
    const scale = Math.min(1, maxDim / Math.max(source.width, source.height));
    const w = Math.max(1, Math.round(source.width * scale));
    const h = Math.max(1, Math.round(source.height * scale));
    canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    ctx.drawImage(source, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", quality);
  }

  let img: HTMLImageElement;
  let objectUrl: string | null = null;

  if (source instanceof File) {
    objectUrl = URL.createObjectURL(source);
    img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Không thể đọc file ảnh"));
      el.src = objectUrl!;
    });
  } else {
    img = source;
  }

  try {
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const w = Math.max(1, Math.round(natW * scale));
    const h = Math.max(1, Math.round(natH * scale));

    canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

export function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Không thể tải ảnh từ dữ liệu"));
    img.src = dataUrl;
  });
}

function getEdgeGlyph(gx: number, gy: number): string {
  const angle = Math.atan2(gy, gx);
  const deg = ((angle * 180) / Math.PI + 180) % 180;
  if (deg >= 67.5 && deg < 112.5) {
    return gy > 0 ? "_" : "-";
  }
  if (deg < 22.5 || deg >= 157.5) {
    return "|";
  }
  if (deg >= 22.5 && deg < 67.5) {
    return "/";
  }
  return "\\";
}

function balanceColor(r: number, g: number, b: number): [number, number, number] {
  const avg = (r + g + b) / 3;
  const satBoost = 1.12;
  const brightBoost = 1.05;
  const nr = Math.min(242, Math.max(0, Math.round((avg + (r - avg) * satBoost) * brightBoost)));
  const ng = Math.min(242, Math.max(0, Math.round((avg + (g - avg) * satBoost) * brightBoost)));
  const nb = Math.min(242, Math.max(0, Math.round((avg + (b - avg) * satBoost) * brightBoost)));
  return [nr, ng, nb];
}

export function processImageToAscii(
  img: HTMLImageElement | HTMLCanvasElement,
  density: DensityLevel,
  blendWithBackground = false
): AsciiGrid {
  const srcW = img instanceof HTMLImageElement ? img.naturalWidth || img.width : img.width;
  const srcH = img instanceof HTMLImageElement ? img.naturalHeight || img.height : img.height;

  const cols = DENSITY_COLS[density];
  const aspect = srcH / Math.max(1, srcW);
  const rows = Math.max(40, Math.min(140, Math.round(cols * aspect * 0.56)));

  const canvas = document.createElement("canvas");
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return { cols, rows, cells: [], edgePath: [] };
  }

  ctx.drawImage(img, 0, 0, cols, rows);
  const { data } = ctx.getImageData(0, 0, cols, rows);

  const count = cols * rows;
  const rawLum = new Float32Array(count);
  const rgbList = new Uint8ClampedArray(count * 3);

  for (let i = 0; i < count; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const a = data[i * 4 + 3] / 255;
    const ar = r * a;
    const ag = g * a;
    const ab = b * a;
    rgbList[i * 3] = ar;
    rgbList[i * 3 + 1] = ag;
    rgbList[i * 3 + 2] = ab;
    rawLum[i] = (0.299 * ar + 0.587 * ag + 0.114 * ab) / 255;
  }

  // Balanced 2nd to 98th percentile contrast stretching
  const sorted = Float32Array.from(rawLum).sort();
  const lo = sorted[Math.floor(count * 0.02)] ?? 0;
  const hi = sorted[Math.floor(count * 0.98)] ?? 1;
  const span = Math.max(0.14, hi - lo);

  const normLum = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const stretched = Math.min(1, Math.max(0, (rawLum[i] - lo) / span));
    normLum[i] = Math.pow(stretched, 0.9);
  }

  // 3x3 Sobel edge detection on normLum
  const edgeMag = new Float32Array(count);
  const edgeGx = new Float32Array(count);
  const edgeGy = new Float32Array(count);
  let maxMag = 0;

  const at = (c: number, r: number) => {
    const cc = Math.min(cols - 1, Math.max(0, c));
    const rr = Math.min(rows - 1, Math.max(0, r));
    return normLum[rr * cols + cc];
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const gx =
        -at(c - 1, r - 1) +
        at(c + 1, r - 1) -
        2 * at(c - 1, r) +
        2 * at(c + 1, r) -
        at(c - 1, r + 1) +
        at(c + 1, r + 1);
      const gy =
        -at(c - 1, r - 1) -
        2 * at(c, r - 1) -
        at(c + 1, r - 1) +
        at(c - 1, r + 1) +
        2 * at(c, r + 1) +
        at(c + 1, r + 1);
      const mag = Math.hypot(gx, gy);
      edgeGx[idx] = gx;
      edgeGy[idx] = gy;
      edgeMag[idx] = mag;
      if (mag > maxMag) maxMag = mag;
    }
  }

  const edgeThreshold = Math.max(0.23, maxMag * 0.2);
  const cells: AsciiCell[] = [];
  const edgeCellIndices: number[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      let vignette = 1;
      if (blendWithBackground) {
        const nx = (c / Math.max(1, cols - 1) - 0.5) * 2;
        const ny = (r / Math.max(1, rows - 1) - 0.5) * 2;
        const ellipDist = Math.hypot(nx * 1.05, ny * 0.92);
        vignette = Math.min(1, Math.max(0, 1 - Math.max(0, ellipDist - 0.68) / 0.42));
      }

      const lum = normLum[idx] * vignette;
      const mag = edgeMag[idx] * (blendWithBackground ? 0.4 + 0.6 * vignette : 1);
      const isEdge = mag > edgeThreshold && (!blendWithBackground || vignette > 0.15);

      if (lum < 0.035 && !isEdge) {
        continue;
      }

      const char = isEdge
        ? getEdgeGlyph(edgeGx[idx], edgeGy[idx])
        : RAMP[Math.min(RAMP.length - 1, Math.max(1, Math.floor(lum * (RAMP.length - 1))))];

      const [br, bg, bb] = balanceColor(
        rgbList[idx * 3],
        rgbList[idx * 3 + 1],
        rgbList[idx * 3 + 2]
      );

      const scale = blendWithBackground ? 0.45 + 0.55 * vignette : 1;
      const vr = Math.round(Math.max(isEdge ? 44 : 26, br) * scale);
      const vg = Math.round(Math.max(isEdge ? 48 : 28, bg) * scale);
      const vb = Math.round(Math.max(isEdge ? 58 : 34, bb) * scale);

      const cellIndex = cells.length;
      cells.push({
        col: c,
        row: r,
        char,
        r: Math.min(242, vr),
        g: Math.min(242, vg),
        b: Math.min(242, vb),
        lum,
        isEdge,
        revealTime: 0.25,
      });

      if (isEdge) {
        edgeCellIndices.push(cellIndex);
      }
    }
  }

  // Chain edge cells via greedy nearest-neighbor traversal
  const edgePath: number[] = [];
  if (edgeCellIndices.length > 0) {
    const visited = new Uint8Array(edgeCellIndices.length);
    let currentPos = 0;
    let bestStartDist = Infinity;
    for (let i = 0; i < edgeCellIndices.length; i++) {
      const cell = cells[edgeCellIndices[i]];
      const d = cell.col * 0.6 + cell.row;
      if (d < bestStartDist) {
        bestStartDist = d;
        currentPos = i;
      }
    }

    for (let step = 0; step < edgeCellIndices.length; step++) {
      visited[currentPos] = 1;
      const cellIdx = edgeCellIndices[currentPos];
      edgePath.push(cellIdx);

      const cur = cells[cellIdx];
      let nextPos = -1;
      let bestDist = Infinity;

      for (let j = 0; j < edgeCellIndices.length; j++) {
        if (visited[j]) continue;
        const cand = cells[edgeCellIndices[j]];
        const dc = cand.col - cur.col;
        const dr = (cand.row - cur.row) * 1.6;
        const d2 = dc * dc + dr * dr;
        if (d2 < bestDist) {
          bestDist = d2;
          nextPos = j;
          if (d2 <= 3.5) break;
        }
      }

      if (nextPos === -1) break;
      currentPos = nextPos;
    }

    const totalEdge = Math.max(1, edgePath.length - 1);
    for (let i = 0; i < edgePath.length; i++) {
      const progress = i / totalEdge;
      cells[edgePath[i]].revealTime = 0.02 + progress * 0.2;
    }
  }

  // Interior cells reveal from 0.18 .. 0.42
  const centerCol = cols / 2;
  const centerRow = rows / 2;
  const maxRadius = Math.hypot(centerCol, centerRow) || 1;

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (cell.isEdge) continue;
    const radial = Math.hypot(cell.col - centerCol, cell.row - centerRow) / maxRadius;
    const noise = deterministicNoise(cell.col, cell.row);
    const order = radial * 0.5 + (1 - cell.lum) * 0.32 + noise * 0.18;
    cell.revealTime = 0.18 + Math.min(1, Math.max(0, order)) * 0.24;
  }

  return { cols, rows, cells, edgePath };
}
