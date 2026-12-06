// Draws one sitting cartoon puppy to /output/entry.png, with code only.
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const W = 768;
const H = 768;
const px = new Uint8Array(W * H * 4);

function blend(x: number, y: number, r: number, g: number, b: number, a: number) {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const i = (y * W + x) * 4;
  const t = Math.max(0, Math.min(1, a / 255));
  px[i] = Math.round(r * t + px[i] * (1 - t));
  px[i + 1] = Math.round(g * t + px[i + 1] * (1 - t));
  px[i + 2] = Math.round(b * t + px[i + 2] * (1 - t));
  px[i + 3] = 255;
}

function stampEllipse(
  cx: number, cy: number, rx: number, ry: number, rot: number,
  r: number, g: number, b: number, a = 255, soft = 1.6,
) {
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  const pad = soft + 2;
  const x0 = Math.max(0, Math.floor(cx - rx - ry - pad));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx + ry + pad));
  const y0 = Math.max(0, Math.floor(cy - rx - ry - pad));
  const y1 = Math.min(H - 1, Math.ceil(cy + rx + ry + pad));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const u = (dx * cr + dy * sr) / rx;
      const v = (-dx * sr + dy * cr) / ry;
      const d = Math.sqrt(u * u + v * v);
      if (d <= 1) {
        const edge = (1 - d) * Math.min(rx, ry);
        const aa = edge >= soft ? a : a * (edge / soft);
        if (aa > 0) blend(x, y, r, g, b, aa);
      }
    }
  }
}

function stampCircle(cx: number, cy: number, radius: number, r: number, g: number, b: number, a = 255, soft = 1.6) {
  stampEllipse(cx, cy, radius, radius, 0, r, g, b, a, soft);
}

function washBackground() {
  const cx = 384;
  const cy = 300;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / 520;
      const dy = (y - cy) / 620;
      const t = Math.min(1, Math.sqrt(dx * dx + dy * dy));
      const r = Math.round(255 - t * 22);
      const g = Math.round(242 - t * 28);
      const b = Math.round(220 - t * 26);
      const i = (y * W + x) * 4;
      px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255;
    }
  }
}

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out[4] = type.charCodeAt(0);
  out[5] = type.charCodeAt(1);
  out[6] = type.charCodeAt(2);
  out[7] = type.charCodeAt(3);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function encodePng(): Uint8Array {
  const raw = new Uint8Array((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 4 + 1)] = 0;
    raw.set(px.subarray(y * W * 4, (y + 1) * W * 4), y * (W * 4 + 1) + 1);
  }
  const ihdr = new Uint8Array(13);
  const view = new DataView(ihdr.buffer);
  view.setUint32(0, W);
  view.setUint32(4, H);
  ihdr[8] = 8; ihdr[9] = 6;
  const sig = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
  const parts = [sig, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array())];
  const png = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const part of parts) { png.set(part, o); o += part.length; }
  return png;
}

washBackground();

// Ground shadow
stampEllipse(384, 650, 210, 36, 0, 180, 140, 110, 70, 8);

// Tail, peeking left
stampEllipse(230, 560, 54, 22, -0.7, 196, 132, 70, 255, 2);
stampCircle(198, 538, 18, 186, 122, 66);

// Hind haunch
stampEllipse(470, 560, 86, 70, 0.25, 210, 148, 82);
stampEllipse(300, 562, 78, 66, -0.2, 206, 144, 80);

// Body
stampEllipse(384, 530, 150, 128, 0, 216, 154, 86);
// Warm belly
stampEllipse(384, 552, 96, 80, 0, 244, 220, 196);

// Front paws
stampEllipse(318, 628, 42, 24, 0.08, 216, 154, 86);
stampEllipse(450, 628, 42, 24, -0.08, 216, 154, 86);
stampEllipse(318, 636, 28, 14, 0, 232, 186, 150);
stampEllipse(450, 636, 28, 14, 0, 232, 186, 150);
// Toe dots
for (const [x, y] of [[300, 634], [318, 640], [336, 634], [432, 634], [450, 640], [468, 634]] as const) {
  stampCircle(x, y, 5.5, 196, 120, 100);
}

// Head
stampEllipse(384, 328, 176, 168, 0, 222, 162, 96);

// Floppy ears — left hangs a little lower
stampEllipse(236, 268, 78, 128, 0.55, 186, 118, 62);
stampEllipse(248, 280, 42, 86, 0.55, 232, 164, 150);
stampEllipse(534, 250, 80, 126, -0.5, 186, 118, 62);
stampEllipse(522, 262, 42, 84, -0.5, 232, 164, 150);

// Cheeks and muzzle
stampEllipse(384, 400, 92, 72, 0, 247, 230, 214);
stampEllipse(300, 378, 54, 36, 0, 236, 150, 148, 70, 6);
stampEllipse(468, 378, 54, 36, 0, 236, 150, 148, 70, 6);

// Eyes — big, dark, with wet highlights
stampEllipse(326, 322, 34, 40, 0.05, 250, 246, 240);
stampEllipse(442, 322, 34, 40, -0.05, 250, 246, 240);
stampEllipse(328, 326, 24, 30, 0.05, 42, 28, 20);
stampEllipse(440, 326, 24, 30, -0.05, 42, 28, 20);
stampCircle(338, 314, 8, 255, 255, 255);
stampCircle(450, 314, 8, 255, 255, 255);
stampCircle(322, 336, 3.4, 255, 255, 255, 200);
stampCircle(434, 336, 3.4, 255, 255, 255, 200);

// Soft brow folds
stampEllipse(318, 286, 24, 8, 0.25, 196, 132, 80, 160, 2);
stampEllipse(450, 286, 24, 8, -0.25, 196, 132, 80, 160, 2);

// Nose
stampEllipse(384, 392, 22, 16, 0, 36, 24, 20);
stampCircle(376, 386, 5, 255, 255, 255, 200);

// Small smile and a hint of tongue
stampEllipse(384, 428, 28, 10, 0, 120, 70, 70, 150, 2);
stampEllipse(384, 436, 12, 8, 0, 224, 108, 120);

// Head highlight
stampEllipse(330, 250, 70, 40, -0.4, 255, 244, 230, 50, 10);

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/entry.png`, encodePng());
