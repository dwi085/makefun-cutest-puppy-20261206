// Draw the Cutest Puppy — make.fun entry
// A program that draws ONE cute puppy entirely in code (vector shapes
// rasterised by hand) and writes it to /output/entry.png (1024x1024 PNG).
// No network, no external images, no randomness: fully deterministic.
// Node 22, stdlib only (zlib for deflate, hand-rolled CRC32 + PNG encoder).

import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const S = 2; // supersampling factor (render at 2048, downsample for AA)
const W2 = W * S;
const H2 = H * S;

type RGB = [number, number, number];
type RGBA = [number, number, number, number];

// ---------- framebuffer (float RGB, supersampled) ----------
const fb = new Float32Array(W2 * H2 * 3);

function blend(px: number, c: RGB, a: number): void {
  const i = px * 3;
  fb[i] = fb[i] * (1 - a) + c[0] * a;
  fb[i + 1] = fb[i + 1] * (1 - a) + c[1] * a;
  fb[i + 2] = fb[i + 2] * (1 - a) + c[2] * a;
}

// Fill a pixel at supersampled coords.
function setPx(x: number, y: number, c: RGB, a: number): void {
  if (x < 0 || y < 0 || x >= W2 || y >= H2) return;
  blend(y * W2 + x, c, a);
}

// ---------- shape primitives (canvas coords 0..1024, scaled by S) ----------
function fillCircle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
  const x0 = Math.max(0, Math.floor((cx - r) * S));
  const x1 = Math.min(W2 - 1, Math.ceil((cx + r) * S));
  const y0 = Math.max(0, Math.floor((cy - r) * S));
  const y1 = Math.min(H2 - 1, Math.ceil((cy + r) * S));
  const ccx = cx * S;
  const ccy = cy * S;
  const rr = r * S;
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - ccy;
    const dx = Math.sqrt(Math.max(0, rr * rr - dy * dy));
    const xa = Math.max(x0, Math.ceil(ccx - dx));
    const xb = Math.min(x1, Math.floor(ccx + dx));
    for (let x = xa; x <= xb; x++) blend(y * W2 + x, c, a);
  }
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB, a = 1): void {
  const x0 = Math.max(0, Math.floor((cx - rx) * S));
  const x1 = Math.min(W2 - 1, Math.ceil((cx + rx) * S));
  const y0 = Math.max(0, Math.floor((cy - ry) * S));
  const y1 = Math.min(H2 - 1, Math.ceil((cy + ry) * S));
  const ccx = cx * S;
  const ccy = cy * S;
  const arx = rx * S;
  const ary = ry * S;
  for (let y = y0; y <= y1; y++) {
    const ny = (y + 0.5 - ccy) / ary;
    const t = 1 - ny * ny;
    if (t < 0) continue;
    const dx = arx * Math.sqrt(t);
    const xa = Math.max(x0, Math.ceil(ccx - dx));
    const xb = Math.min(x1, Math.floor(ccx + dx));
    for (let x = xa; x <= xb; x++) blend(y * W2 + x, c, a);
  }
}

type Pt = [number, number];

// Scanline polygon fill (even-odd), points in canvas coords.
function fillPoly(pts: Pt[], c: RGB, a = 1): void {
  const sp = pts.map(([x, y]): Pt => [x * S, y * S]);
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of sp) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(H2 - 1, Math.ceil(maxY));
  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5;
    const xs: number[] = [];
    for (let i = 0; i < sp.length; i++) {
      const [x1, y1p] = sp[i];
      const [x2, y2p] = sp[(i + 1) % sp.length];
      if ((y1p <= yc && y2p > yc) || (y2p <= yc && y1p > yc)) {
        xs.push(x1 + ((yc - y1p) / (y2p - y1p)) * (x2 - x1));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k]));
      const xb = Math.min(W2 - 1, Math.floor(xs[k + 1]));
      for (let x = xa; x <= xb; x++) blend(y * W2 + x, c, a);
    }
  }
}

// Flatten a quadratic bezier into a polyline.
function quad(p0: Pt, p1: Pt, p2: Pt, steps = 24): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
  return out;
}

// Thick polyline with round caps/joins: stamp circles along the path.
function strokePath(pts: Pt[], width: number, c: RGB, a = 1): void {
  const r = width / 2;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(1, Math.ceil(len * S));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      fillCircle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, r, c, a);
    }
  }
}

// 4-point sparkle star centred at (cx, cy), outer radius r.
function sparkle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
  const w = r * 0.22;
  const pts: Pt[] = [
    [cx, cy - r],
    [cx + w, cy - w],
    [cx + r, cy],
    [cx + w, cy + w],
    [cx, cy + r],
    [cx - w, cy + w],
    [cx - r, cy],
    [cx - w, cy - w],
  ];
  fillPoly(pts, c, a);
}

// Small heart centred at (cx, cy), size s.
function heart(cx: number, cy: number, s: number, c: RGB, a = 1): void {
  const pts: Pt[] = [
    ...quad([cx, cy + s * 0.9], [cx - s * 1.15, cy + s * 0.1], [cx - s * 0.95, cy - s * 0.55], 14),
    ...quad([cx - s * 0.95, cy - s * 0.55], [cx - s * 0.35, cy - s * 0.95], [cx, cy - s * 0.35], 14),
    ...quad([cx, cy - s * 0.35], [cx + s * 0.35, cy - s * 0.95], [cx + s * 0.95, cy - s * 0.55], 14),
    ...quad([cx + s * 0.95, cy - s * 0.55], [cx + s * 1.15, cy + s * 0.1], [cx, cy + s * 0.9], 14),
  ];
  fillPoly(pts, c, a);
}

// ---------- PNG encoder (RGB, 8-bit, no filtering) ----------
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePNG(rgb: Buffer, w: number, h: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0; // filter: none
    rgb.copy(raw, y * (1 + w * 3) + 1, y * w * 3, (y + 1) * w * 3);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// Downsample the 2x supersampled float buffer to 8-bit RGB.
function downsample(): Buffer {
  const out = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      for (let ch = 0; ch < 3; ch++) {
        let sum = 0;
        for (let dy = 0; dy < S; dy++) {
          for (let dx = 0; dx < S; dx++) {
            sum += fb[((y * S + dy) * W2 + x * S + dx) * 3 + ch];
          }
        }
        const v = Math.round(sum / (S * S));
        out[(y * W + x) * 3 + ch] = Math.max(0, Math.min(255, v));
      }
    }
  }
  return out;
}

// ---------- palette ----------
const CREAM: RGB = [255, 246, 232];
const PEACH: RGB = [255, 233, 201];
const FUR: RGB = [232, 169, 79]; // golden fur
const FUR_DARK: RGB = [206, 138, 52];
const FUR_LIGHT: RGB = [247, 203, 130];
const BELLY: RGB = [251, 238, 211];
const EAR: RGB = [122, 74, 34]; // floppy ears, rich brown
const EAR_IN: RGB = [158, 102, 52];
const NOSE: RGB = [58, 42, 32];
const EYE: RGB = [43, 29, 18];
const PINK: RGB = [244, 150, 168];
const BLUSH: RGB = [245, 158, 150];
const TONGUE: RGB = [240, 128, 150];
const COLLAR: RGB = [224, 92, 92];
const GOLD: RGB = [240, 196, 90];
const SHADOW: RGB = [120, 70, 30];
const WHISKER: RGB = [150, 105, 60];

// ---------- scene ----------
function drawScene(): void {
  // Background: warm vertical gradient (per-row blend).
  for (let y = 0; y < H2; y++) {
    const t = y / H2;
    const r = CREAM[0] * (1 - t) + PEACH[0] * t;
    const g = CREAM[1] * (1 - t) + PEACH[1] * t;
    const b = CREAM[2] * (1 - t) + PEACH[2] * t;
    for (let x = 0; x < W2; x++) blend(y * W2 + x, [r, g, b], 1);
  }

  // Soft peach glow behind the puppy.
  fillCircle(512, 520, 360, [255, 214, 170], 0.35);
  fillCircle(512, 520, 280, [255, 222, 185], 0.3);

  // Faint pastel bokeh dots.
  fillCircle(150, 180, 46, PINK, 0.16);
  fillCircle(880, 150, 36, GOLD, 0.2);
  fillCircle(905, 830, 52, PINK, 0.13);
  fillCircle(120, 780, 30, GOLD, 0.16);
  fillCircle(820, 300, 22, [255, 200, 200], 0.2);

  // Floating hearts + sparkles.
  heart(168, 300, 26, PINK, 0.85);
  heart(858, 420, 20, PINK, 0.8);
  sparkle(210, 620, 16, GOLD, 0.9);
  sparkle(830, 640, 14, GOLD, 0.9);
  sparkle(300, 150, 12, GOLD, 0.85);
  sparkle(730, 130, 13, PINK, 0.85);
  sparkle(905, 540, 11, GOLD, 0.8);
  sparkle(120, 470, 11, PINK, 0.8);

  // Rug + ground shadow.
  fillEllipse(512, 872, 305, 74, [247, 217, 196], 1);
  fillEllipse(512, 872, 285, 62, [250, 226, 208], 1);
  fillEllipse(512, 880, 250, 46, SHADOW, 0.16);

  // ---- tail (curled, behind body, right side) ----
  const tail: Pt[] = quad([640, 800], [760, 760], [800, 640], 20);
  strokePath(tail, 46, FUR, 1);
  const tailTip: Pt[] = quad([790, 660], [815, 610], [800, 560], 14);
  strokePath(tailTip, 40, FUR_LIGHT, 1);
  fillCircle(800, 560, 22, FUR_LIGHT, 1);

  // ---- body (sitting) ----
  fillEllipse(512, 770, 192, 152, FUR, 1); // torso
  fillEllipse(512, 800, 122, 108, BELLY, 1); // chest patch
  // back paws peeking out at the sides
  fillEllipse(352, 868, 62, 34, FUR, 1);
  fillEllipse(672, 868, 62, 34, FUR, 1);
  fillEllipse(352, 862, 44, 22, BELLY, 1);
  fillEllipse(672, 862, 44, 22, BELLY, 1);

  // front legs + paws
  fillEllipse(438, 830, 52, 66, FUR, 1);
  fillEllipse(586, 830, 52, 66, FUR, 1);
  fillEllipse(438, 880, 56, 30, BELLY, 1);
  fillEllipse(586, 880, 56, 30, BELLY, 1);
  // toe lines
  strokePath([[426, 872], [426, 896]], 4, FUR_DARK, 0.55);
  strokePath([[450, 872], [450, 896]], 4, FUR_DARK, 0.55);
  strokePath([[574, 872], [574, 896]], 4, FUR_DARK, 0.55);
  strokePath([[598, 872], [598, 896]], 4, FUR_DARK, 0.55);

  // ---- collar with gold tag ----
  strokePath(quad([398, 648], [512, 700], [626, 648], 20), 26, COLLAR, 1);
  fillCircle(512, 692, 20, GOLD, 1);
  fillCircle(512, 692, 12, [255, 226, 140], 1);

  // ---- floppy ears (behind head) ----
  // left ear
  fillPoly(
    [
      ...quad([330, 330], [268, 400], [272, 520], 18),
      ...quad([272, 520], [278, 610], [322, 632], 12),
      ...quad([322, 632], [368, 610], [372, 500], 14),
      ...quad([372, 500], [378, 400], [392, 340], 12),
    ],
    EAR,
    1,
  );
  fillPoly(
    [
      ...quad([338, 380], [306, 440], [308, 530], 14),
      ...quad([308, 530], [312, 590], [338, 596], 10),
      ...quad([338, 596], [356, 560], [356, 470], 12),
      ...quad([356, 470], [358, 410], [366, 372], 10),
    ],
    EAR_IN,
    1,
  );
  // right ear (slightly higher, head-tilt charm)
  fillPoly(
    [
      ...quad([694, 322], [756, 392], [752, 512], 18),
      ...quad([752, 512], [746, 602], [702, 624], 12),
      ...quad([702, 624], [656, 602], [652, 492], 14),
      ...quad([652, 492], [646, 392], [632, 332], 12),
    ],
    EAR,
    1,
  );
  fillPoly(
    [
      ...quad([686, 372], [718, 432], [716, 522], 14),
      ...quad([716, 522], [712, 582], [686, 588], 10),
      ...quad([686, 588], [668, 552], [668, 462], 12),
      ...quad([668, 462], [666, 402], [658, 364], 10),
    ],
    EAR_IN,
    1,
  );

  // ---- head ----
  fillCircle(512, 470, 212, FUR, 1);
  // forehead tuft
  fillPoly([[486, 268], [500, 228], [512, 264], [524, 226], [540, 266]], FUR, 1);
  // cheek fluff
  fillCircle(330, 560, 52, FUR_LIGHT, 0.5);
  fillCircle(694, 560, 52, FUR_LIGHT, 0.5);

  // ---- muzzle ----
  fillEllipse(468, 566, 78, 58, BELLY, 1);
  fillEllipse(556, 566, 78, 58, BELLY, 1);
  fillEllipse(512, 576, 96, 62, BELLY, 1);

  // ---- nose ----
  fillPoly(
    [
      ...quad([512, 500], [470, 502], [462, 528], 10),
      ...quad([462, 528], [470, 552], [512, 556], 10),
      ...quad([512, 556], [554, 552], [562, 528], 10),
      ...quad([562, 528], [554, 502], [512, 500], 10),
    ],
    NOSE,
    1,
  );
  fillEllipse(492, 516, 12, 7, [255, 255, 255], 0.75);

  // ---- mouth + tongue ----
  strokePath(quad([512, 556], [512, 586], [486, 600], 12), 5, NOSE, 0.9);
  strokePath(quad([486, 600], [452, 616], [440, 592], 12), 5, NOSE, 0.9);
  strokePath(quad([512, 556], [512, 586], [538, 600], 12), 5, NOSE, 0.9);
  strokePath(quad([538, 600], [572, 616], [584, 592], 12), 5, NOSE, 0.9);
  // tongue sticking out, slightly to the side
  fillPoly(
    [
      ...quad([486, 612], [478, 660], [486, 700], 14),
      ...quad([486, 700], [500, 726], [524, 722], 10),
      ...quad([524, 722], [544, 700], [542, 648], 12),
      ...quad([542, 648], [538, 616], [514, 606], 10),
      ...quad([514, 606], [498, 604], [486, 612], 8),
    ],
    TONGUE,
    1,
  );
  strokePath([[514, 640], [514, 706]], 4, [214, 96, 118], 0.8);

  // ---- eyes (big, round, sparkly) ----
  for (const ex of [418, 606]) {
    fillCircle(ex, 428, 54, EYE, 1);
    fillCircle(ex - 16, 410, 19, [255, 255, 255], 1);
    fillCircle(ex + 16, 446, 9, [255, 255, 255], 0.9);
    // fur eyelid arc on top for softness
    strokePath(quad([ex - 54, 408], [ex, 366], [ex + 54, 408], 16), 14, FUR, 1);
  }
  // eyebrows
  strokePath(quad([372, 352], [418, 336], [464, 352], 12), 8, FUR_DARK, 0.85);
  strokePath(quad([560, 352], [606, 336], [652, 352], 12), 8, FUR_DARK, 0.85);

  // ---- blush ----
  fillEllipse(352, 540, 44, 26, BLUSH, 0.55);
  fillEllipse(672, 540, 44, 26, BLUSH, 0.55);

  // ---- whiskers ----
  for (const side of [-1, 1]) {
    const bx = 512 + side * 130;
    strokePath([[bx, 560], [bx + side * 66, 548]], 3, WHISKER, 0.5);
    strokePath([[bx, 576], [bx + side * 68, 578]], 3, WHISKER, 0.5);
    strokePath([[bx, 592], [bx + side * 64, 606]], 3, WHISKER, 0.5);
  }

  // (no vignette: keep the puppy bright and the palette warm)
}

// ---------- main ----------
function main(): void {
  drawScene();
  const rgb = downsample();
  const png = encodePNG(rgb, W, H);
  mkdirSync("/output", { recursive: true });
  writeFileSync("/output/entry.png", png);
  console.log(`wrote /output/entry.png (${png.length} bytes, ${W}x${H})`);
}

main();
