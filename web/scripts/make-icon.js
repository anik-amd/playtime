const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];
const SUBS = 4;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function gradient(x, y) {
  const t = clamp((x + y - 16) / 480, 0, 1);
  if (t < 0.5) return mix([17, 146, 232], [15, 98, 254], t / 0.5);
  return mix([15, 98, 254], [0, 67, 206], (t - 0.5) / 0.5);
}

function roundRect(x, y, x0, y0, x1, y1, r) {
  const cx = clamp(x, x0 + r, x1 - r);
  const cy = clamp(y, y0 + r, y1 - r);
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function disc(x, y, cx, cy, r) {
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function ring(x, y, cx, cy, outer, inner) {
  return disc(x, y, cx, cy, outer) && !disc(x, y, cx, cy, inner);
}

function hand(x, y) {
  const ax = 128, ay = 142, bx = 166, by = 100;
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  const px = ax + dx * t, py = ay + dy * t;
  const ddx = x - px, ddy = y - py;
  return ddx * ddx + ddy * ddy <= 12 * 12;
}

function stopwatch(x, y) {
  return ring(x, y, 128, 142, 82, 52) ||
    roundRect(x, y, 106, 40, 150, 62, 9) ||
    roundRect(x, y, 120, 58, 136, 80, 4) ||
    hand(x, y) ||
    disc(x, y, 128, 142, 11);
}

function sample(x, y) {
  if (!roundRect(x, y, 8, 8, 248, 248, 56)) return [0, 0, 0, 0];
  const bg = gradient(x, y);
  if (stopwatch(x, y)) return [255, 255, 255, 255];
  return [bg[0], bg[1], bg[2], 255];
}

function render(size) {
  const out = Buffer.alloc(size * size * 4);
  const scale = 256 / size;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SUBS; sy++) {
        for (let sx = 0; sx < SUBS; sx++) {
          const x = (px + (sx + 0.5) / SUBS) * scale;
          const y = (py + (sy + 0.5) / SUBS) * scale;
          const c = sample(x, y);
          const al = c[3] / 255;
          r += c[0] * al; g += c[1] * al; b += c[2] * al; a += al;
        }
      }
      const n = SUBS * SUBS;
      const i = (py * size + px) * 4;
      if (a > 0) {
        out[i] = Math.round(r / a);
        out[i + 1] = Math.round(g / a);
        out[i + 2] = Math.round(b / a);
        out[i + 3] = Math.round((a / n) * 255);
      }
    }
  }
  return out;
}

let CRC_TABLE = null;
function crc32(buf) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function png(rgba, size) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

function dib(rgba, size) {
  const maskRow = ((Math.ceil(size / 8) + 3) >>> 2) << 2;
  const andSize = maskRow * size;
  const buf = Buffer.alloc(40 + size * size * 4 + andSize);
  buf.writeUInt32LE(40, 0);
  buf.writeInt32LE(size, 4);
  buf.writeInt32LE(size * 2, 8);
  buf.writeUInt16LE(1, 12);
  buf.writeUInt16LE(32, 14);
  buf.writeUInt32LE(0, 16);
  buf.writeUInt32LE(size * size * 4 + andSize, 20);
  let off = 40;
  for (let y = size - 1; y >= 0; y--) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      buf[off++] = rgba[i + 2];
      buf[off++] = rgba[i + 1];
      buf[off++] = rgba[i];
      buf[off++] = rgba[i + 3];
    }
  }
  return buf;
}

function buildIco() {
  const frames = SIZES.map(size => {
    const rgba = render(size);
    return { size, data: size >= 256 ? png(rgba, size) : dib(rgba, size) };
  });
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(frames.length, 4);
  let offset = 6 + frames.length * 16;
  const dir = [];
  for (const f of frames) {
    const e = Buffer.alloc(16);
    e[0] = f.size >= 256 ? 0 : f.size;
    e[1] = f.size >= 256 ? 0 : f.size;
    e[2] = 0; e[3] = 0;
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(f.data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += f.data.length;
    dir.push(e);
  }
  return Buffer.concat([header, ...dir, ...frames.map(f => f.data)]);
}

const ico = buildIco();
const root = path.join(__dirname, "..", "..");
const outputs = [
  path.join(root, "internal", "platform", "icon.ico"),
  path.join(root, "web", "build", "favicon.ico"),
];
for (const out of outputs) fs.writeFileSync(out, ico);
console.log("icon written", ico.length, "bytes");
