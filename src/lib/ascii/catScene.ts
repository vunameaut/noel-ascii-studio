import type { AsciiCell } from "./types";

const RAMP = " .,:;-~=+*xX#%";

export interface TwinkleLight {
  col: number;
  row: number;
  r: number;
  g: number;
  b: number;
  phase: number;
  kind: "tree" | "window" | "star" | "garland";
}

export interface CatlightsScene {
  cols: number;
  rows: number;
  bgCells: AsciiCell[];
  twinkleLights: TwinkleLight[];
  starCol: number;
  starRow: number;
  bodyCells: AsciiCell[];
  eyesOpenCells: AsciiCell[];
  eyesClosedCells: AsciiCell[];
  tailCells: AsciiCell[];
  tailPivotCol: number;
  tailPivotRow: number;
  baubleCells: AsciiCell[];
  baublePivotCol: number;
  baublePivotRow: number;
  silhouettePath: AsciiCell[];
  totalGlyphCount: number;
}

function getEdgeGlyph(gx: number, gy: number): string {
  const angle = Math.atan2(gy, gx);
  const deg = ((angle * 180) / Math.PI + 180) % 180;
  if (deg >= 67.5 && deg < 112.5) return gy > 0 ? "_" : "-";
  if (deg < 22.5 || deg >= 157.5) return "|";
  if (deg >= 22.5 && deg < 67.5) return "/";
  return "\\";
}

function canvasToAsciiCells(
  srcCanvas: HTMLCanvasElement,
  cols: number,
  rows: number,
  options: {
    lumThreshold?: number;
    edgeRatio?: number;
    brightBoost?: number;
    gamma?: number;
    maskCanvas?: HTMLCanvasElement;
  } = {}
): AsciiCell[] {
  const {
    lumThreshold = 0.05,
    edgeRatio = 0.22,
    brightBoost = 1.0,
    gamma = 0.9,
    maskCanvas,
  } = options;

  const work = document.createElement("canvas");
  work.width = cols;
  work.height = rows;
  const wctx = work.getContext("2d", { willReadFrequently: true });
  if (!wctx) return [];
  wctx.drawImage(srcCanvas, 0, 0, cols, rows);
  const { data } = wctx.getImageData(0, 0, cols, rows);

  let maskData: Uint8ClampedArray | null = null;
  if (maskCanvas) {
    const mwork = document.createElement("canvas");
    mwork.width = cols;
    mwork.height = rows;
    const mctx = mwork.getContext("2d", { willReadFrequently: true });
    if (mctx) {
      mctx.drawImage(maskCanvas, 0, 0, cols, rows);
      maskData = mctx.getImageData(0, 0, cols, rows).data;
    }
  }

  const count = cols * rows;
  const lum = new Float32Array(count);
  const alphaArr = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const a = data[i * 4 + 3] / 255;
    alphaArr[i] = a;
    const raw = ((0.299 * r + 0.587 * g + 0.114 * b) / 255) * a;
    lum[i] = Math.pow(Math.min(1, raw), gamma);
  }

  const gxArr = new Float32Array(count);
  const gyArr = new Float32Array(count);
  const magArr = new Float32Array(count);
  let maxMag = 0;

  const at = (c: number, r: number) => {
    const cc = Math.min(cols - 1, Math.max(0, c));
    const rr = Math.min(rows - 1, Math.max(0, r));
    return lum[rr * cols + cc];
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
      gxArr[idx] = gx;
      gyArr[idx] = gy;
      magArr[idx] = mag;
      if (mag > maxMag) maxMag = mag;
    }
  }

  const edgeThr = Math.max(0.24, maxMag * edgeRatio);
  const cells: AsciiCell[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (alphaArr[idx] < 0.16) continue;
      if (maskData && maskData[idx * 4 + 3] > 120) continue;

      const l = lum[idx];
      const isEdge = magArr[idx] > edgeThr && l > lumThreshold;
      if (l < lumThreshold && !isEdge) continue;

      const char = isEdge
        ? getEdgeGlyph(gxArr[idx], gyArr[idx])
        : RAMP[Math.min(RAMP.length - 1, Math.max(1, Math.floor(l * (RAMP.length - 1))))];

      const rawR = data[idx * 4];
      const rawG = data[idx * 4 + 1];
      const rawB = data[idx * 4 + 2];

      cells.push({
        col: c,
        row: r,
        char,
        r: Math.min(242, Math.round(rawR * brightBoost)),
        g: Math.min(242, Math.round(rawG * brightBoost)),
        b: Math.min(242, Math.round(rawB * brightBoost)),
        lum: l,
        isEdge,
        revealTime: 0,
      });
    }
  }

  return cells;
}

function chainNearestPath(cells: AsciiCell[]): AsciiCell[] {
  if (cells.length === 0) return [];
  const used = new Uint8Array(cells.length);
  let curIdx = 0;
  let bestTop = Infinity;
  for (let i = 0; i < cells.length; i++) {
    const score = cells[i].row * 1.4 + cells[i].col * 0.5;
    if (score < bestTop) {
      bestTop = score;
      curIdx = i;
    }
  }

  const path: AsciiCell[] = [];
  for (let step = 0; step < cells.length; step++) {
    used[curIdx] = 1;
    const cur = cells[curIdx];
    path.push(cur);

    let nextIdx = -1;
    let bestD = Infinity;
    for (let j = 0; j < cells.length; j++) {
      if (used[j]) continue;
      const cand = cells[j];
      const dc = cand.col - cur.col;
      const dr = (cand.row - cur.row) * 1.5;
      const d = dc * dc + dr * dr;
      if (d < bestD) {
        bestD = d;
        nextIdx = j;
        if (d <= 3) break;
      }
    }
    if (nextIdx === -1) break;
    curIdx = nextIdx;
  }
  return path;
}

function drawGiftBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  boxCol: string,
  ribbonCol: string
) {
  ctx.fillStyle = boxCol;
  ctx.fillRect(x, y, w, h);
  ctx.fillRect(x - 3, y - 6, w + 6, 9);
  ctx.strokeStyle = ribbonCol;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = ribbonCol;
  ctx.fillRect(x + w / 2 - 3, y - 6, 6, h + 6);
  ctx.fillRect(x, y + h * 0.42, w, 5);

  ctx.beginPath();
  ctx.ellipse(x + w / 2 - 9, y - 10, 8, 5, -0.35, 0, Math.PI * 2);
  ctx.ellipse(x + w / 2 + 9, y - 10, 8, 5, 0.35, 0, Math.PI * 2);
  ctx.fill();
}

export function buildNoelBackgroundData(cols = 136, rows = 84): {
  bgCells: AsciiCell[];
  twinkleLights: TwinkleLight[];
  starCol: number;
  starRow: number;
} {
  // Square 600x600 painting canvas -> 136x84 grid with charAspect ~0.62 preserves 1:1 aspect ratio
  const W = 600;
  const H = 600;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, W, H);

  const twinkleLights: TwinkleLight[] = [];

  // 1. Warm Amber/Rust Window (Left side: x 18..316, y 12..445)
  const wx = 18;
  const wy = 12;
  const ww = 298;
  const wh = 435;

  const skyGrad = ctx.createLinearGradient(0, wy, 0, wy + wh);
  skyGrad.addColorStop(0, "#05070e");
  skyGrad.addColorStop(0.65, "#0b1020");
  skyGrad.addColorStop(1, "#141828");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(wx, wy, ww, wh);

  // Soft warm gold/cream bokeh orbs in upper window panes
  const orbs = [
    { x: wx + 185, y: wy + 72, r: 22, c: "rgba(255, 224, 150, 0.82)" },
    { x: wx + 58, y: wy + 132, r: 16, c: "rgba(255, 210, 130, 0.72)" },
    { x: wx + 118, y: wy + 44, r: 12, c: "rgba(255, 235, 180, 0.6)" },
    { x: wx + 245, y: wy + 150, r: 13, c: "rgba(255, 200, 120, 0.52)" },
  ];
  for (const orb of orbs) {
    const og = ctx.createRadialGradient(orb.x, orb.y, 1, orb.x, orb.y, orb.r);
    og.addColorStop(0, orb.c);
    og.addColorStop(0.55, "rgba(245, 185, 95, 0.25)");
    og.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dense city skyline silhouettes & warm golden windows in lower half
  const buildings = [
    { x: 22, w: 48, h: 195, c: "#111626" },
    { x: 72, w: 60, h: 245, c: "#151b2e" },
    { x: 134, w: 54, h: 215, c: "#101524" },
    { x: 190, w: 62, h: 260, c: "#161d31" },
    { x: 254, w: 60, h: 180, c: "#111728" },
  ];

  for (const b of buildings) {
    const topY = wy + wh - b.h;
    ctx.fillStyle = b.c;
    ctx.fillRect(b.x, topY, b.w, b.h);

    for (let ly = topY + 12; ly < wy + wh - 16; ly += 13) {
      for (let lx = b.x + 6; lx < b.x + b.w - 8; lx += 10) {
        const seed = Math.sin(lx * 13.7 + ly * 29.3) * 43758.5453;
        const frac = seed - Math.floor(seed);
        if (frac > 0.35) {
          const isWarm = frac > 0.44;
          ctx.fillStyle = isWarm ? "#f5be58" : "#93c5fd";
          ctx.fillRect(lx, ly, 5, 6);
          if (frac > 0.76) {
            twinkleLights.push({
              col: Math.round((lx / W) * cols),
              row: Math.round((ly / H) * rows),
              r: isWarm ? 255 : 155,
              g: isWarm ? 205 : 210,
              b: isWarm ? 105 : 255,
              phase: frac * 12,
              kind: "window",
            });
          }
        }
      }
    }
  }

  ctx.fillStyle = "rgba(180, 145, 110, 0.25)";
  ctx.fillRect(wx, wy + wh - 8, ww, 6);

  // Warm Rust-Brown Wooden Window Frame & Mullions
  ctx.strokeStyle = "#8c4a2b";
  ctx.lineWidth = 7;
  ctx.strokeRect(wx, wy, ww, wh);
  ctx.lineWidth = 4.5;
  for (let c = 1; c < 4; c++) {
    const x = wx + (ww * c) / 4;
    ctx.beginPath();
    ctx.moveTo(x, wy);
    ctx.lineTo(x, wy + wh);
    ctx.stroke();
  }
  for (let r = 1; r < 3; r++) {
    const y = wy + (wh * r) / 3;
    ctx.beginPath();
    ctx.moveTo(wx, y);
    ctx.lineTo(wx + ww, y);
    ctx.stroke();
  }
  ctx.strokeStyle = "#b56942";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(wx + 2, wy + 2, ww - 4, wh - 4);

  // 2. Feathery Organic Dark Christmas Tree (Right side: center x = 472)
  const treeX = 472;
  ctx.fillStyle = "#4a2c18";
  ctx.fillRect(treeX - 15, 495, 30, 48);

  for (let rowIdx = 0; rowIdx < 38; rowIdx++) {
    const frac = rowIdx / 37;
    const y = 44 + frac * 452;
    const branchSpan = 16 + Math.pow(frac, 0.92) * 136;

    const needleCount = Math.round(4 + frac * 15);
    for (let n = 0; n < needleCount; n++) {
      const side = (n / Math.max(1, needleCount - 1)) * 2 - 1;
      const j = Math.sin(rowIdx * 7.3 + n * 13.1);
      const bx = treeX + side * branchSpan * (0.4 + 0.58 * Math.abs(j));
      const by = y + j * 7;
      ctx.strokeStyle = n % 3 === 0 ? "#2f633e" : n % 2 === 0 ? "#1f472b" : "#15321e";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(treeX + side * branchSpan * 0.15, y - 4);
      ctx.lineTo(bx, by + 10);
      ctx.stroke();
    }
  }

  // Tree Star
  const starY = 30;
  const starCol = Math.round((treeX / W) * cols);
  const starRow = Math.round((starY / H) * rows);
  ctx.fillStyle = "#ffe58a";
  ctx.beginPath();
  ctx.arc(treeX, starY, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffd166";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(treeX - 18, starY);
  ctx.lineTo(treeX + 18, starY);
  ctx.moveTo(treeX, starY - 18);
  ctx.lineTo(treeX, starY + 18);
  ctx.stroke();
  twinkleLights.push({
    col: starCol,
    row: starRow,
    r: 255,
    g: 230,
    b: 130,
    phase: 0,
    kind: "star",
  });

  // 65 Warm Fairy Lights on Tree
  const fairyPalette: Array<[string, [number, number, number]]> = [
    ["#ffd97d", [255, 220, 125]],
    ["#ffb703", [255, 190, 65]],
    ["#fff1c2", [255, 240, 195]],
    ["#fb7185", [255, 115, 135]],
    ["#6ee7b7", [110, 235, 180]],
  ];

  for (let i = 0; i < 65; i++) {
    const frac = (i + 0.5) / 65;
    const y = 56 + frac * 432;
    const span = 14 + Math.pow(frac, 0.92) * 128;
    const x = treeX + Math.sin(i * 2.39996) * span * 0.92;
    const [hex, rgb] = fairyPalette[i % fairyPalette.length];

    ctx.fillStyle = hex;
    ctx.beginPath();
    ctx.arc(x, y, i % 4 === 0 ? 4.2 : 3.0, 0, Math.PI * 2);
    ctx.fill();

    twinkleLights.push({
      col: Math.round((x / W) * cols),
      row: Math.round((y / H) * rows),
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      phase: i * 0.72,
      kind: "tree",
    });
  }

  // Glossy Crimson & Gold Tree Baubles
  const baubles = [
    { x: treeX - 24, y: 148, r: 10 },
    { x: treeX + 42, y: 205, r: 11 },
    { x: treeX - 50, y: 278, r: 12 },
    { x: treeX + 56, y: 326, r: 12 },
    { x: treeX - 32, y: 400, r: 13 },
    { x: treeX + 74, y: 430, r: 11 },
  ];
  for (const ob of baubles) {
    const og = ctx.createRadialGradient(ob.x - ob.r * 0.3, ob.y - ob.r * 0.3, 1, ob.x, ob.y, ob.r);
    og.addColorStop(0, "#fda4af");
    og.addColorStop(0.35, "#dc2626");
    og.addColorStop(1, "#6b1111");
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(ob.x, ob.y, ob.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Wrapped Gift Boxes along bottom left & bottom right foreground
  drawGiftBox(ctx, 18, 492, 68, 62, "#4c1d1b", "#d97706");
  drawGiftBox(ctx, 92, 512, 48, 42, "#3b2316", "#b91c1c");
  drawGiftBox(ctx, 502, 498, 64, 56, "#4c1d1b", "#d97706");
  drawGiftBox(ctx, 568, 514, 24, 40, "#33221a", "#c2410c");

  const bgCells = canvasToAsciiCells(canvas, cols, rows, {
    lumThreshold: 0.05,
    edgeRatio: 0.23,
    brightBoost: 1.0,
    gamma: 0.94,
  });

  return { bgCells, twinkleLights, starCol, starRow };
}

export function buildCatlightsScene(cols = 136, rows = 84): CatlightsScene {
  // Square 600x600 painting canvas -> 1:1 undistorted proportions
  const W = 600;
  const H = 600;

  const { bgCells, twinkleLights, starCol, starRow } = buildNoelBackgroundData(cols, rows);

  // Chubby, wide-cheeked adorable sitting cat (centered slightly left-of-center)
  const cx = 258;
  const headY = 278;
  const bodyY = 442;

  // 1. Body & Head Canvas
  const bodyCanvas = document.createElement("canvas");
  bodyCanvas.width = W;
  bodyCanvas.height = H;
  const bctx = bodyCanvas.getContext("2d")!;

  const paintFur = (x: number, y: number, r: number) => {
    const g = bctx.createRadialGradient(x, y - r * 0.15, r * 0.08, x, y, r);
    g.addColorStop(0, "#e2e6ef");
    g.addColorStop(0.58, "#b4bccb");
    g.addColorStop(0.86, "#7b8396");
    g.addColorStop(1, "#555d6e");
    return g;
  };

  // Cute medium-wide pointed Cat Ears
  const drawEar = (tipX: number, tipY: number, b1X: number, b1Y: number, b2X: number, b2Y: number) => {
    bctx.fillStyle = "#b4bccb";
    bctx.beginPath();
    bctx.moveTo(tipX, tipY);
    bctx.lineTo(b1X, b1Y);
    bctx.lineTo(b2X, b2Y);
    bctx.closePath();
    bctx.fill();

    const midX = (b1X + b2X) / 2;
    const midY = (b1Y + b2Y) / 2;
    bctx.fillStyle = "#e28fa2";
    bctx.beginPath();
    bctx.moveTo(tipX + (midX - tipX) * 0.25, tipY + (midY - tipY) * 0.25);
    bctx.lineTo(b1X + (midX - b1X) * 0.35, b1Y + (b1Y - midY) * 0.04);
    bctx.lineTo(b2X + (midX - b2X) * 0.35, b2Y + (b2Y - midY) * 0.04);
    bctx.closePath();
    bctx.fill();
  };

  drawEar(cx - 88, headY - 134, cx - 110, headY - 26, cx - 32, headY - 72);
  drawEar(cx + 88, headY - 134, cx + 110, headY - 26, cx + 32, headY - 72);

  // Plump, wide sitting body flaring naturally from tucked neck to ~260px base width
  bctx.fillStyle = paintFur(cx, bodyY + 10, 155);
  bctx.beginPath();
  bctx.moveTo(cx - 72, headY + 52);
  bctx.bezierCurveTo(cx - 104, bodyY - 40, cx - 138, bodyY + 45, cx - 130, bodyY + 112);
  bctx.lineTo(cx + 130, bodyY + 112);
  bctx.bezierCurveTo(cx + 138, bodyY + 45, cx + 104, bodyY - 40, cx + 72, headY + 52);
  bctx.closePath();
  bctx.fill();

  // Subtle tabby flank stripes
  bctx.strokeStyle = "#626a7a";
  bctx.lineWidth = 6;
  bctx.lineCap = "round";
  for (const dir of [-1, 1]) {
    for (let s = 0; s < 3; s++) {
      const sy = bodyY + 8 + s * 28;
      bctx.beginPath();
      bctx.moveTo(cx + dir * 112, sy);
      bctx.lineTo(cx + dir * 70, sy + 7);
      bctx.stroke();
    }
  }

  // Bright fluffy chest & tummy patch
  bctx.fillStyle = "#e6eaf2";
  bctx.beginPath();
  bctx.ellipse(cx, bodyY + 34, 64, 72, 0, 0, Math.PI * 2);
  bctx.fill();

  // Cute tucked paw curves
  bctx.strokeStyle = "#5b6273";
  bctx.lineWidth = 2.5;
  for (const px of [cx - 46, cx + 46]) {
    bctx.beginPath();
    bctx.ellipse(px, bodyY + 102, 26, 12, 0, 0, Math.PI * 2);
    bctx.stroke();
  }

  // Super Chubby Wide-Cheeked Head (rx = 122, ry = 92, flaring wider at cheeks)
  bctx.fillStyle = paintFur(cx, headY, 130);
  bctx.beginPath();
  bctx.moveTo(cx, headY - 88);
  bctx.bezierCurveTo(cx + 90, headY - 88, cx + 124, headY - 26, cx + 120, headY + 26);
  bctx.bezierCurveTo(cx + 116, headY + 76, cx + 62, headY + 90, cx, headY + 90);
  bctx.bezierCurveTo(cx - 62, headY + 90, cx - 116, headY + 76, cx - 120, headY + 26);
  bctx.bezierCurveTo(cx - 124, headY - 26, cx - 90, headY - 88, cx, headY - 88);
  bctx.closePath();
  bctx.fill();

  // Tabby forehead stripes
  bctx.strokeStyle = "#626a7a";
  bctx.lineWidth = 5.5;
  for (const sx of [-20, 0, 20]) {
    bctx.beginPath();
    bctx.moveTo(cx + sx, headY - 76);
    bctx.lineTo(cx + sx * 0.65, headY - 46);
    bctx.stroke();
  }

  // Rosy cheek blush
  bctx.fillStyle = "rgba(232, 135, 155, 0.5)";
  bctx.beginPath();
  bctx.ellipse(cx - 72, headY + 36, 18, 10, 0, 0, Math.PI * 2);
  bctx.ellipse(cx + 72, headY + 36, 18, 10, 0, 0, Math.PI * 2);
  bctx.fill();

  // Cute pink nose & ":3" mouth
  bctx.fillStyle = "#e67e95";
  bctx.beginPath();
  bctx.moveTo(cx - 8, headY + 26);
  bctx.lineTo(cx + 8, headY + 26);
  bctx.lineTo(cx, headY + 36);
  bctx.closePath();
  bctx.fill();

  bctx.strokeStyle = "#333947";
  bctx.lineWidth = 2.6;
  bctx.beginPath();
  bctx.arc(cx - 8, headY + 40, 8, 0, Math.PI);
  bctx.stroke();
  bctx.beginPath();
  bctx.arc(cx + 8, headY + 40, 8, 0, Math.PI);
  bctx.stroke();

  // Whiskers extending past chubby cheeks
  bctx.strokeStyle = "#9aa2b4";
  bctx.lineWidth = 1.9;
  for (const dir of [-1, 1]) {
    for (let w = -1; w <= 1; w++) {
      bctx.beginPath();
      bctx.moveTo(cx + dir * 74, headY + 26 + w * 10);
      bctx.lineTo(cx + dir * 150, headY + 22 + w * 14);
      bctx.stroke();
    }
  }

  // Vivid Crimson Velvet Bow Tie + Dangling Ribbon Tails
  const bowY = headY + 92;
  bctx.fillStyle = "#c81e3a";
  bctx.beginPath();
  bctx.moveTo(cx - 5, bowY + 6);
  bctx.lineTo(cx - 22, bowY + 44);
  bctx.lineTo(cx - 8, bowY + 42);
  bctx.closePath();
  bctx.fill();
  bctx.beginPath();
  bctx.moveTo(cx + 5, bowY + 6);
  bctx.lineTo(cx + 22, bowY + 44);
  bctx.lineTo(cx + 8, bowY + 42);
  bctx.closePath();
  bctx.fill();

  bctx.beginPath();
  bctx.moveTo(cx, bowY);
  bctx.lineTo(cx - 46, bowY - 21);
  bctx.lineTo(cx - 46, bowY + 21);
  bctx.closePath();
  bctx.fill();
  bctx.beginPath();
  bctx.moveTo(cx, bowY);
  bctx.lineTo(cx + 46, bowY - 21);
  bctx.lineTo(cx + 46, bowY + 21);
  bctx.closePath();
  bctx.fill();
  bctx.fillStyle = "#e11d48";
  bctx.beginPath();
  bctx.arc(cx, bowY, 11, 0, Math.PI * 2);
  bctx.fill();

  // Colorful Fairy-Light String draped across Cat's Lower Body
  bctx.strokeStyle = "#2b5e40";
  bctx.lineWidth = 2.6;
  bctx.beginPath();
  bctx.moveTo(cx - 122, bodyY + 38);
  bctx.quadraticCurveTo(cx, bodyY + 88, cx + 124, bodyY + 48);
  bctx.stroke();

  const lapBulbs: Array<{ t: number; hex: string; rgb: [number, number, number] }> = [
    { t: 0.08, hex: "#38bdf8", rgb: [60, 190, 255] },
    { t: 0.22, hex: "#4ade80", rgb: [75, 225, 130] },
    { t: 0.36, hex: "#facc15", rgb: [255, 210, 75] },
    { t: 0.5, hex: "#fb7185", rgb: [255, 115, 140] },
    { t: 0.64, hex: "#f472b6", rgb: [245, 115, 185] },
    { t: 0.78, hex: "#60a5fa", rgb: [95, 165, 255] },
    { t: 0.91, hex: "#f97316", rgb: [255, 130, 50] },
  ];

  for (let i = 0; i < lapBulbs.length; i++) {
    const u = lapBulbs[i].t;
    const bx = (1 - u) * (1 - u) * (cx - 122) + 2 * (1 - u) * u * cx + u * u * (cx + 124);
    const by =
      (1 - u) * (1 - u) * (bodyY + 38) + 2 * (1 - u) * u * (bodyY + 88) + u * u * (bodyY + 48);
    bctx.fillStyle = lapBulbs[i].hex;
    bctx.beginPath();
    bctx.arc(bx, by + 6, 6, 0, Math.PI * 2);
    bctx.fill();

    twinkleLights.push({
      col: Math.round((bx / W) * cols),
      row: Math.round(((by + 6) / H) * rows),
      r: lapBulbs[i].rgb[0],
      g: lapBulbs[i].rgb[1],
      b: lapBulbs[i].rgb[2],
      phase: i * 1.15,
      kind: "garland",
    });
  }

  // Eye Mask (big round cute eyes!)
  const eyeMaskCanvas = document.createElement("canvas");
  eyeMaskCanvas.width = W;
  eyeMaskCanvas.height = H;
  const emctx = eyeMaskCanvas.getContext("2d")!;
  emctx.fillStyle = "#000000";
  for (const ex of [cx - 48, cx + 48]) {
    emctx.beginPath();
    emctx.ellipse(ex, headY - 2, 33, 31, 0, 0, Math.PI * 2);
    emctx.fill();
  }

  // 2. Huge Adorable Round Emerald Eyes (matching Image 2: dark upper pupil + glowing emerald lower crescent + crisp white catchlight)
  const eyesOpenCanvas = document.createElement("canvas");
  eyesOpenCanvas.width = W;
  eyesOpenCanvas.height = H;
  const eoctx = eyesOpenCanvas.getContext("2d")!;
  for (const ex of [cx - 48, cx + 48]) {
    const ey = headY - 2;
    // Emerald lower-heavy iris
    const iris = eoctx.createRadialGradient(ex, ey + 14, 4, ex, ey + 4, 30);
    iris.addColorStop(0, "#4ade80");
    iris.addColorStop(0.6, "#22c55e");
    iris.addColorStop(1, "#14532d");
    eoctx.fillStyle = iris;
    eoctx.beginPath();
    eoctx.ellipse(ex, ey, 31, 29, 0, 0, Math.PI * 2);
    eoctx.fill();

    // Large glossy black pupil centered slightly high so emerald crescent shines below
    eoctx.fillStyle = "#04060b";
    eoctx.beginPath();
    eoctx.ellipse(ex, ey - 3, 21, 21, 0, 0, Math.PI * 2);
    eoctx.fill();

    // Crisp white specular catchlights
    eoctx.fillStyle = "#ffffff";
    eoctx.beginPath();
    eoctx.arc(ex - 9, ey - 9, 8.5, 0, Math.PI * 2);
    eoctx.fill();
    eoctx.beginPath();
    eoctx.arc(ex + 8, ey + 7, 3.5, 0, Math.PI * 2);
    eoctx.fill();
  }

  // 3. Sleepy / Half-Closed Smoky Eyes Canvas (matches Image 1 reference!)
  const eyesClosedCanvas = document.createElement("canvas");
  eyesClosedCanvas.width = W;
  eyesClosedCanvas.height = H;
  const ecctx = eyesClosedCanvas.getContext("2d")!;
  ecctx.fillStyle = "#aeb6c6";
  for (const ex of [cx - 48, cx + 48]) {
    ecctx.beginPath();
    ecctx.ellipse(ex, headY - 5, 30, 20, 0, 0, Math.PI * 2);
    ecctx.fill();
  }
  ecctx.strokeStyle = "#161a26";
  ecctx.lineWidth = 8;
  ecctx.lineCap = "round";
  for (const ex of [cx - 48, cx + 48]) {
    ecctx.beginPath();
    ecctx.arc(ex, headY - 4, 22, 0.12, Math.PI - 0.12);
    ecctx.stroke();
  }

  // 4. Natural Fluffy Curled Cat Tail (smooth S/C-curve tucked beside right hip)
  const tailCanvas = document.createElement("canvas");
  tailCanvas.width = W;
  tailCanvas.height = H;
  const tctx = tailCanvas.getContext("2d")!;
  const tailPivotX = cx + 106;
  const tailPivotY = bodyY + 98;
  const tp0 = { x: tailPivotX, y: tailPivotY };
  const tp1 = { x: tailPivotX + 56, y: tailPivotY + 6 };
  const tp2 = { x: tailPivotX + 76, y: tailPivotY - 36 };
  const tp3 = { x: tailPivotX + 46, y: tailPivotY - 76 };

  const tailSamples = 46;
  for (let i = 0; i <= tailSamples; i++) {
    const s = i / tailSamples;
    const inv = 1 - s;
    const tx =
      inv * inv * inv * tp0.x +
      3 * inv * inv * s * tp1.x +
      3 * inv * s * s * tp2.x +
      s * s * s * tp3.x;
    const ty =
      inv * inv * inv * tp0.y +
      3 * inv * inv * s * tp1.y +
      3 * inv * s * s * tp2.y +
      s * s * s * tp3.y;

    // Taper smoothly from base (13) to mid (10.5) to soft rounded fluffy tip (12)
    const r = s > 0.85 ? 11 + (s - 0.85) * 6 : 13 - s * 2.4;
    const isBand = (s > 0.28 && s < 0.38) || (s > 0.56 && s < 0.66) || s > 0.88;
    const tg = tctx.createRadialGradient(tx - r * 0.2, ty - r * 0.2, r * 0.1, tx, ty, r);
    if (isBand) {
      tg.addColorStop(0, "#9aa2b4");
      tg.addColorStop(0.65, "#747c8e");
      tg.addColorStop(1, "#525a6b");
    } else {
      tg.addColorStop(0, "#d4d8e2");
      tg.addColorStop(0.65, "#a8b0c0");
      tg.addColorStop(1, "#6c7486");
    }
    tctx.fillStyle = tg;
    tctx.beginPath();
    tctx.arc(tx, ty, r, 0, Math.PI * 2);
    tctx.fill();
  }

  // 5. Larger Glossy Crimson-Gold Hanging Bauble beside cat's right hip
  const baubleCanvas = document.createElement("canvas");
  baubleCanvas.width = W;
  baubleCanvas.height = H;
  const octx = baubleCanvas.getContext("2d")!;
  const bPivotX = cx + 150;
  const bPivotY = headY + 48;
  octx.strokeStyle = "#e5b94d";
  octx.lineWidth = 2.4;
  octx.beginPath();
  octx.moveTo(bPivotX, bPivotY);
  octx.lineTo(bPivotX, bPivotY + 96);
  octx.stroke();
  octx.fillStyle = "#d97706";
  octx.fillRect(bPivotX - 8, bPivotY + 92, 16, 9);
  const orbGrad = octx.createRadialGradient(
    bPivotX - 8,
    bPivotY + 116,
    3,
    bPivotX,
    bPivotY + 125,
    25
  );
  orbGrad.addColorStop(0, "#fda4af");
  orbGrad.addColorStop(0.35, "#dc2626");
  orbGrad.addColorStop(1, "#6b1111");
  octx.fillStyle = orbGrad;
  octx.beginPath();
  octx.arc(bPivotX, bPivotY + 125, 25, 0, Math.PI * 2);
  octx.fill();
  octx.fillStyle = "#fde68a";
  octx.fillRect(bPivotX - 22, bPivotY + 121, 44, 4.5);

  const bodyCells = canvasToAsciiCells(bodyCanvas, cols, rows, {
    lumThreshold: 0.055,
    edgeRatio: 0.22,
    brightBoost: 1.0,
    gamma: 0.9,
    maskCanvas: eyeMaskCanvas,
  });

  const eyesOpenCells = canvasToAsciiCells(eyesOpenCanvas, cols, rows, {
    lumThreshold: 0.04,
    edgeRatio: 0.25,
    brightBoost: 1.08,
    gamma: 0.84,
  });

  const eyesClosedCells = canvasToAsciiCells(eyesClosedCanvas, cols, rows, {
    lumThreshold: 0.04,
    edgeRatio: 0.22,
    brightBoost: 1.0,
    gamma: 0.9,
  });

  const tailCells = canvasToAsciiCells(tailCanvas, cols, rows, {
    lumThreshold: 0.06,
    edgeRatio: 0.22,
    brightBoost: 1.0,
    gamma: 0.9,
  });

  const baubleCells = canvasToAsciiCells(baubleCanvas, cols, rows, {
    lumThreshold: 0.05,
    edgeRatio: 0.24,
    brightBoost: 1.08,
    gamma: 0.88,
  });

  const edgeCells = [...bodyCells, ...tailCells].filter((c) => c.isEdge);
  const silhouettePath = chainNearestPath(edgeCells);
  const edgeSet = new Map<string, number>();
  const pathCount = Math.max(1, silhouettePath.length - 1);
  for (let i = 0; i < silhouettePath.length; i++) {
    const c = silhouettePath[i];
    const rt = 0.02 + (i / pathCount) * 0.18;
    edgeSet.set(`${c.col},${c.row}`, rt);
  }

  const assignFillReveal = (arr: AsciiCell[], baseNorm: number, spanNorm: number) => {
    for (const c of arr) {
      const edgeRt = edgeSet.get(`${c.col},${c.row}`);
      if (edgeRt !== undefined) {
        c.revealTime = edgeRt;
      } else {
        const yNorm = Math.min(1, Math.max(0, c.row / rows));
        const noise = Math.sin(c.col * 12.9 + c.row * 78.2) * 43758.5;
        const frac = noise - Math.floor(noise);
        c.revealTime = baseNorm + (yNorm * 0.65 + frac * 0.35) * spanNorm;
      }
    }
  };

  assignFillReveal(bodyCells, 0.16, 0.18);
  assignFillReveal(eyesOpenCells, 0.24, 0.12);
  assignFillReveal(eyesClosedCells, 0.24, 0.12);
  assignFillReveal(tailCells, 0.18, 0.18);
  assignFillReveal(baubleCells, 0.26, 0.12);

  for (const c of bgCells) {
    const distStar = Math.hypot(c.col - starCol, c.row - starRow) / Math.hypot(cols, rows);
    const noise = Math.sin(c.col * 19.3 + c.row * 41.7) * 43758.5;
    const frac = noise - Math.floor(noise);
    c.revealTime = 0.28 + Math.min(1, distStar * 0.8 + frac * 0.2) * 0.2;
  }

  return {
    cols,
    rows,
    bgCells,
    twinkleLights,
    starCol,
    starRow,
    bodyCells,
    eyesOpenCells,
    eyesClosedCells,
    tailCells,
    tailPivotCol: (tailPivotX / W) * cols,
    tailPivotRow: (tailPivotY / H) * rows,
    baubleCells,
    baublePivotCol: (bPivotX / W) * cols,
    baublePivotRow: (bPivotY / H) * rows,
    silhouettePath,
    totalGlyphCount:
      bgCells.length + bodyCells.length + eyesOpenCells.length + tailCells.length + baubleCells.length,
  };
}
