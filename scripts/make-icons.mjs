// Generates the app icons as PNGs with no dependencies. Flat design, in the app's green
// like a card table: an ace of spades, tilted, with a white die showing five leaning on it.
// Run with `npm run icons`.
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const OUT = new URL('../public/icons/', import.meta.url);
const FELT = [0x1d, 0x6b, 0x55];
const SHADOW = [0x14, 0x4d, 0x3d];
const INK = [0x15, 0x20, 0x1c];
const WHITE = [0xff, 0xff, 0xff];
const EDGE = [0xc9, 0xd6, 0xd0];
const SAMPLES = 4; // supersampling per axis for clean edges

// Drawn in a 100 by 100 space, shrunk a little toward the middle so a phone cropping the
// icon to a circle keeps the die's corners.
const FIT = 0.94;
// The card and the die: each a rounded box, its middle, size and turn (degrees).
const CARD = { x: 39, y: 45, w: 38, h: 54, r: 5, turn: -12 };
const DIE = { x: 63, y: 63, w: 34, h: 34, r: 6.8, turn: 12 };
const SHADOW_OFFSET = { card: [1.6, 1.6], die: [2, 2.4] };

/** (x, y) in a box's own frame: from its middle, turned back by its turn. */
function local(box, x, y) {
  const a = (-box.turn * Math.PI) / 180;
  const dx = x - box.x;
  const dy = y - box.y;
  return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
}

/** Signed distance from (x, y), in a box's frame, to the box: negative inside. */
function toBox(box, x, y) {
  const qx = Math.abs(x) - (box.w / 2 - box.r);
  const qy = Math.abs(y) - (box.h / 2 - box.r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - box.r;
}

/** Distance from (x, y) to the line segment a to b. */
function toSegment(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

/** Whether (x, y) is inside the triangle a, b, c. */
function inTriangle(x, y, a, b, c) {
  const side = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
  const s = [side(a, b), side(b, c), side(c, a)];
  return s.every((v) => v >= 0) || s.every((v) => v <= 0);
}

/**
 * Whether (x, y) is in a spade centered at (cx, cy), `s` times its size (24 tall): two round
 * lobes, a point on top, and a stem.
 */
function inSpade(x, y, cx, cy, s) {
  const u = (x - cx) / s;
  const v = (y - cy) / s;
  return (
    Math.hypot(u - 5.6, v - 3) <= 6.4 ||
    Math.hypot(u + 5.6, v - 3) <= 6.4 ||
    inTriangle(u, v, [0, -12], [-11.2, 1.4], [11.2, 1.4]) ||
    inTriangle(u, v, [0, 4], [-4.2, 13], [4.2, 13])
  );
}

/** Whether (x, y) is on a letter A centered at (cx, cy), 7.2 tall. */
function inLetterA(x, y, cx, cy) {
  const top = [cx, cy - 3.6];
  const half = 1.1;
  return (
    toSegment(x, y, top, [cx - 2.7, cy + 3.6]) <= half ||
    toSegment(x, y, top, [cx + 2.7, cy + 3.6]) <= half ||
    toSegment(x, y, [cx - 1.5, cy + 1.2], [cx + 1.5, cy + 1.2]) <= half * 0.8
  );
}

/** The die's five pips, in its own frame. */
const PIPS = [
  [-1, -1],
  [1, -1],
  [0, 0],
  [-1, 1],
  [1, 1],
].map(([i, j]) => [i * 9.2, j * 9.2]);

/** The color at (u, v), each 0 to 1 across the icon. Later shapes are drawn over earlier ones. */
function colorAt(u, v) {
  const x = 50 + (u * 100 - 50) / FIT;
  const y = 50 + (v * 100 - 50) / FIT;
  let color = FELT;

  // The card: its shadow, then the card with a pale edge, then the A and spades on it.
  const [cx, cy] = local(CARD, x, y);
  if (toBox(CARD, cx - SHADOW_OFFSET.card[0], cy - SHADOW_OFFSET.card[1]) <= 0) color = SHADOW;
  const card = toBox(CARD, cx, cy);
  if (card <= 0.4) color = card >= -0.4 ? EDGE : WHITE;
  if (card < -0.4) {
    // The card's own frame, from its top left corner.
    const px = cx + CARD.w / 2;
    const py = cy + CARD.h / 2;
    if (inLetterA(px, py, 5.5, 7.4) || inSpade(px, py, 5.5, 17, 0.28) || inSpade(px, py, CARD.w / 2, CARD.h / 2 + 2, 0.95)) color = INK;
  }

  // The die: its shadow, then the die with a pale edge, then its pips.
  const [dx, dy] = local(DIE, x, y);
  if (toBox(DIE, dx - SHADOW_OFFSET.die[0], dy - SHADOW_OFFSET.die[1]) <= 0) color = SHADOW;
  const die = toBox(DIE, dx, dy);
  if (die <= 0.4) color = die >= -0.4 ? EDGE : WHITE;
  if (die < -0.4 && PIPS.some(([px, py]) => Math.hypot(dx - px, dy - py) <= 2.9)) color = INK;
  return color;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function png(size) {
  const stride = size * 3 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const c = colorAt((x + (sx + 0.5) / SAMPLES) / size, (y + (sy + 0.5) / SAMPLES) / size);
          sum[0] += c[0];
          sum[1] += c[1];
          sum[2] += c[2];
        }
      }
      const o = y * stride + 1 + x * 3;
      for (let ch = 0; ch < 3; ch++) raw[o + ch] = Math.round(sum[ch] / (SAMPLES * SAMPLES));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const [name, size] of [
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
]) {
  writeFileSync(new URL(name, OUT), png(size));
  console.log(`wrote public/icons/${name}`);
}
