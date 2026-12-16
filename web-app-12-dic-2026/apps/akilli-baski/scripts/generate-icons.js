import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

function createPng(width, height, isMaskable = false) {
  // RGBA buffer: 4 bytes per pixel, plus 1 filter byte per scanline
  const rowSize = width * 4;
  const rawData = Buffer.alloc((rowSize + 1) * height);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * (rowSize + 1);
    rawData[rowOffset] = 0; // Filter byte: None

    for (let x = 0; x < width; x++) {
      const pixelOffset = rowOffset + 1 + x * 4;
      const nx = x / width;
      const ny = y / height;

      // Distance from center
      const dx = nx - 0.5;
      const dy = ny - 0.5;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Rounded rectangle for standard, full bleed for maskable
      let r = 15;
      let g = 23;
      let b = 42; // #0f172a
      let a = 255;

      // Gradient to #1e3a8a
      r = Math.round(15 + nx * 15);
      g = Math.round(23 + ny * 35);
      b = Math.round(42 + (nx + ny) * 50);

      // Draw printer body in center (normalized 0.2 to 0.8)
      if (nx >= 0.22 && nx <= 0.78 && ny >= 0.36 && ny <= 0.68) {
        // Printer blue
        r = 37;
        g = 99;
        b = 235; // #2563eb
      } else if (nx >= 0.32 && nx <= 0.68 && ny >= 0.18 && ny <= 0.36) {
        // Paper top (white)
        r = 248;
        g = 250;
        b = 252;
      } else if (nx >= 0.28 && nx <= 0.72 && ny >= 0.68 && ny <= 0.85) {
        // Paper bottom (white)
        r = 255;
        g = 255;
        b = 255;
      }

      // If not maskable, clip rounded corners (radius ~22%)
      if (!isMaskable) {
        const cornerRadius = 0.22;
        const cx = Math.max(0, Math.abs(dx) - (0.5 - cornerRadius));
        const cy = Math.max(0, Math.abs(dy) - (0.5 - cornerRadius));
        if (cx > 0 && cy > 0) {
          const cornerDist = Math.sqrt(cx * cx + cy * cy);
          if (cornerDist > cornerRadius) {
            a = 0; // transparent outside rounded corner
          }
        }
      }

      rawData[pixelOffset] = r;
      rawData[pixelOffset + 1] = g;
      rawData[pixelOffset + 2] = b;
      rawData[pixelOffset + 3] = a;
    }
  }

  // Deflate IDAT
  const compressedData = zlib.deflateSync(rawData);

  // PNG Signature
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR chunk
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const ihdrChunk = makeChunk('IHDR', ihdr);
  const idatChunk = makeChunk('IDAT', compressedData);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);
}

function makeChunk(type, data) {
  const len = data.length;
  const chunk = Buffer.alloc(len + 12);
  chunk.writeUInt32BE(len, 0);
  chunk.write(type, 4, 4, 'ascii');
  data.copy(chunk, 8);

  const crc = crc32(chunk.subarray(4, len + 8));
  chunk.writeUInt32BE(crc >>> 0, len + 8);
  return chunk;
}

// CRC32 table
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return crc ^ 0xffffffff;
}

const publicDir = path.resolve(process.cwd(), 'public');
fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), createPng(192, 192, false));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), createPng(512, 512, false));
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), createPng(512, 512, true));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), createPng(180, 180, false));
console.log('PWA PNG icons generated successfully!');
