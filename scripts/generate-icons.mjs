import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const crcInput = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter type 0
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIcon(size, rounded) {
  const rgba = Buffer.alloc(size * size * 4);

  const cornerR = rounded ? size * 0.22 : 0;

  const setPixel = (x, y, r, g, b, a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    if (a >= 255) {
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    } else if (a > 0) {
      const alpha = a / 255;
      rgba[idx] = Math.round(rgba[idx] * (1 - alpha) + r * alpha);
      rgba[idx + 1] = Math.round(rgba[idx + 1] * (1 - alpha) + g * alpha);
      rgba[idx + 2] = Math.round(rgba[idx + 2] * (1 - alpha) + b * alpha);
      rgba[idx + 3] = Math.min(255, rgba[idx + 3] + a);
    }
  };

  const inRoundedRect = (px, py, x0, y0, w, h, rad) => {
    if (px < x0 || px >= x0 + w || py < y0 || py >= y0 + h) return false;
    if (rad <= 0) return true;
    const cx = Math.min(Math.max(px, x0 + rad), x0 + w - rad);
    const cy = Math.min(Math.max(py, y0 + rad), y0 + h - rad);
    const dx = px - cx;
    const dy = py - cy;
    return dx * dx + dy * dy <= rad * rad;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (rounded && !inRoundedRect(x + 0.5, y + 0.5, 0, 0, size, size, cornerR)) {
        continue;
      }
      // Diagonal emerald-to-teal gradient
      const t = (x * 0.45 + y * 0.55) / size;
      const r = Math.round(16 * (1 - t) + 5 * t);
      const g = Math.round(185 * (1 - t) + 120 * t);
      const b = Math.round(129 * (1 - t) + 100 * t);
      setPixel(x, y, r, g, b, 255);
    }
  }

  // Draw crisp white wallet/card card body
  const cardX = size * 0.19;
  const cardY = size * 0.25;
  const cardW = size * 0.62;
  const cardH = size * 0.50;
  const cardR = size * 0.08;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (inRoundedRect(x + 0.5, y + 0.5, cardX, cardY, cardW, cardH, cardR)) {
        setPixel(x, y, 255, 255, 255, 248);
      }
    }
  }

  // Draw stylized Thai Baht (฿) symbol inside wallet card in deep emerald
  const drawRect = (rx, ry, rw, rh, r, g, b) => {
    const x0 = Math.floor(rx);
    const y0 = Math.floor(ry);
    const x1 = Math.ceil(rx + rw);
    const y1 = Math.ceil(ry + rh);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        setPixel(x, y, r, g, b, 255);
      }
    }
  };

  const drawRing = (cx, cy, outerR, innerR, startX, r, g, b) => {
    const x0 = Math.floor(cx - outerR - 1);
    const y0 = Math.floor(cy - outerR - 1);
    const x1 = Math.ceil(cx + outerR + 1);
    const y1 = Math.ceil(cy + outerR + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (x + 0.5 < startX) continue;
        const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (dist <= outerR && dist >= innerR) {
          setPixel(x, y, r, g, b, 255);
        }
      }
    }
  };

  const fgR = 5;
  const fgG = 120;
  const fgB = 87;

  const midX = size * 0.49;
  const stemW = size * 0.042;
  const barW = size * 0.042;

  // Vertical Baht line through center
  drawRect(midX - stemW / 2, size * 0.31, stemW, size * 0.38, fgR, fgG, fgB);
  // Left spine of B
  const spineX = size * 0.41;
  drawRect(spineX, size * 0.365, barW, size * 0.27, fgR, fgG, fgB);
  // Horizontal bars
  drawRect(spineX, size * 0.365, size * 0.11, barW, fgR, fgG, fgB);
  drawRect(spineX, size * 0.48, size * 0.125, barW, fgR, fgG, fgB);
  drawRect(spineX, size * 0.595, size * 0.125, barW, fgR, fgG, fgB);
  // Upper & lower loops
  drawRing(size * 0.52, size * 0.442, size * 0.078, size * 0.036, size * 0.50, fgR, fgG, fgB);
  drawRing(size * 0.53, size * 0.558, size * 0.082, size * 0.040, size * 0.50, fgR, fgG, fgB);

  return encodePng(size, size, rgba);
}

const outDir = path.join(process.cwd(), 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

fs.writeFileSync(path.join(outDir, 'icon-192.png'), renderIcon(192, true));
fs.writeFileSync(path.join(outDir, 'icon-512.png'), renderIcon(512, true));
// Apple touch icon should be full-bleed square (iOS applies its own rounded mask)
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), renderIcon(180, false));

console.log('Generated icons in public/icons/');
