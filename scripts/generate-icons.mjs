#!/usr/bin/env node
/**
 * Generates every application icon from code, without image libraries.
 *
 * The mark is a roadmap: three milestones on a rising line, on a brand-indigo tile.
 * Raster shapes are drawn with signed distance functions, supersampled 4x for smooth
 * edges, then encoded as PNG. ICO and ICNS are thin containers around those PNGs:
 *
 *   PNG   signature, IHDR, IDAT (zlib-deflated scanlines), IEND
 *   ICO   header + 16-byte table of contents, each entry pointing at a PNG
 *   ICNS  header + one chunk per size, each chunk pointing at a PNG
 *
 * Run with `npm run icons`. It only writes into src-tauri/icons.
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const OUT_DIR = resolve(fileURLToPath(new URL('../src-tauri/icons', import.meta.url)));

// Brand colours, taken from the light theme primary in src/index.css.
const TILE_FROM = [124, 108, 255];
const TILE_TO = [67, 56, 202];
const MARK = [255, 255, 255];
const SUPERSAMPLE = 4;

const clamp01 = (value) => (value < 0 ? 0 : value > 1 ? 1 : value);

/** Signed distance to a rounded box: negative inside, positive outside. */
function sdfRoundBox(x, y, halfWidth, halfHeight, radius) {
  const dx = Math.abs(x - 0.5) - (halfWidth - radius);
  const dy = Math.abs(y - 0.5) - (halfHeight - radius);
  const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  return outside + Math.min(Math.max(dx, dy), 0) - radius;
}

/** Signed distance to a line segment with round caps. */
function sdfSegment(x, y, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = x - x1;
  const wy = y - y1;
  const lengthSquared = vx * vx + vy * vy;
  const t = lengthSquared === 0 ? 0 : clamp01((wx * vx + wy * vy) / lengthSquared);
  return Math.hypot(wx - vx * t, wy - vy * t);
}

// Milestones on a rising line: start, middle and a slightly bigger "current" node.
const NODES = [
  { x: 0.28, y: 0.72, r: 0.072 },
  { x: 0.5, y: 0.5, r: 0.072 },
  { x: 0.72, y: 0.28, r: 0.095 },
];
const LINE_WIDTH = 0.055;

function markCoverage(x, y) {
  let distance = Infinity;
  for (let i = 0; i < NODES.length; i += 1) {
    const node = NODES[i];
    distance = Math.min(distance, Math.hypot(x - node.x, y - node.y) - node.r);
    if (i > 0) {
      const previous = NODES[i - 1];
      distance = Math.min(
        distance,
        sdfSegment(x, y, previous.x, previous.y, node.x, node.y) - LINE_WIDTH / 2,
      );
    }
  }
  return distance <= 0 ? 1 : 0;
}

const clampChannel = (value) => (value < 0 ? 0 : value > 255 ? 255 : value);

/** Colour and coverage of one sample point in the unit square. */
function sample(x, y) {
  const tile = sdfRoundBox(x, y, 0.5 - 0.012, 0.5 - 0.012, 0.225);
  if (tile > 0) return [0, 0, 0, 0];

  // Diagonal gradient with a soft highlight in the upper-left corner.
  const t = clamp01(x * 0.45 + y * 0.55);
  const highlight = clamp01(1 - Math.hypot(x - 0.24, y - 0.16) * 1.7) * 0.16;
  const base = [
    TILE_FROM[0] + (TILE_TO[0] - TILE_FROM[0]) * t,
    TILE_FROM[1] + (TILE_TO[1] - TILE_FROM[1]) * t,
    TILE_FROM[2] + (TILE_TO[2] - TILE_FROM[2]) * t,
  ].map((channel) => channel + (255 - channel) * highlight);

  if (markCoverage(x, y) === 0) return [...base.map(clampChannel), 1];
  return [...MARK, 1];
}

/** Draws one square icon and returns straight (not premultiplied) RGBA bytes. */
function rasterize(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const samples = SUPERSAMPLE * SUPERSAMPLE;

  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let alpha = 0;

      for (let sy = 0; sy < SUPERSAMPLE; sy += 1) {
        for (let sx = 0; sx < SUPERSAMPLE; sx += 1) {
          const x = (px + (sx + 0.5) / SUPERSAMPLE) / size;
          const y = (py + (sy + 0.5) / SUPERSAMPLE) / size;
          const [sr, sg, sb, sa] = sample(x, y);
          // Accumulate premultiplied colour so transparent corners do not darken edges.
          r += sr * sa;
          g += sg * sa;
          b += sb * sa;
          alpha += sa;
        }
      }

      const offset = (py * size + px) * 4;
      if (alpha > 0) {
        pixels[offset] = Math.round(clampChannel(r / alpha));
        pixels[offset + 1] = Math.round(clampChannel(g / alpha));
        pixels[offset + 2] = Math.round(clampChannel(b / alpha));
      }
      pixels[offset + 3] = Math.round((alpha / samples) * 255);
    }
  }

  return pixels;
}

// ---------------------------------------------------------------------------
// PNG

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function encodePng(size, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // colour type: RGBA
  header[10] = 0; // deflate
  header[11] = 0; // adaptive filtering
  header[12] = 0; // no interlace

  // Each scanline is prefixed with filter type 0 (none).
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// ICO and ICNS containers

function encodeIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(entries.length, 4);

  const directory = Buffer.alloc(16 * entries.length);
  let offset = header.length + directory.length;

  entries.forEach(({ size, png }, index) => {
    const entry = index * 16;
    // 256 pixels is stored as 0 in this byte.
    directory[entry] = size >= 256 ? 0 : size;
    directory[entry + 1] = size >= 256 ? 0 : size;
    directory[entry + 2] = 0; // palette size
    directory[entry + 3] = 0; // reserved
    directory.writeUInt16LE(1, entry + 4); // colour planes
    directory.writeUInt16LE(32, entry + 6); // bits per pixel
    directory.writeUInt32LE(png.length, entry + 8);
    directory.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });

  return Buffer.concat([header, directory, ...entries.map((entry) => entry.png)]);
}

function encodeIcns(entries) {
  const chunks = entries.map(({ type, png }) => {
    const chunk = Buffer.alloc(8);
    chunk.write(type, 0, 'latin1');
    chunk.writeUInt32BE(png.length + 8, 4); // length includes this header
    return Buffer.concat([chunk, png]);
  });

  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(8);
  header.write('icns', 0, 'latin1');
  header.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([header, body]);
}

// ---------------------------------------------------------------------------

const PNG_TARGETS = [
  ['32x32.png', 32],
  ['128x128.png', 128],
  ['128x128@2x.png', 256],
  ['icon.png', 1024],
  // Windows Store / MSIX tiles.
  ['StoreLogo.png', 50],
  ['Square30x30Logo.png', 30],
  ['Square44x44Logo.png', 44],
  ['Square71x71Logo.png', 71],
  ['Square89x89Logo.png', 89],
  ['Square107x107Logo.png', 107],
  ['Square142x142Logo.png', 142],
  ['Square150x150Logo.png', 150],
  ['Square284x284Logo.png', 284],
  ['Square310x310Logo.png', 310],
];

const cache = new Map();
function pngFor(size) {
  if (!cache.has(size)) cache.set(size, encodePng(size, rasterize(size)));
  return cache.get(size);
}

mkdirSync(OUT_DIR, { recursive: true });

for (const [name, size] of PNG_TARGETS) {
  writeFileSync(resolve(OUT_DIR, name), pngFor(size));
}

writeFileSync(
  resolve(OUT_DIR, 'icon.ico'),
  encodeIco([16, 32, 48, 64, 256].map((size) => ({ size, png: pngFor(size) }))),
);

writeFileSync(
  resolve(OUT_DIR, 'icon.icns'),
  encodeIcns([
    { type: 'ic07', png: pngFor(128) },
    { type: 'ic08', png: pngFor(256) },
    { type: 'ic09', png: pngFor(512) },
    { type: 'ic10', png: pngFor(1024) },
  ]),
);

console.log(`Icons written to ${OUT_DIR}`);
