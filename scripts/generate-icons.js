const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

function encodeICO(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);

  const dirEntries = [];
  let offset = 6 + frames.length * 16;

  for (const { size, png } of frames) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...frames.map((f) => f.png)]);
}

// One soft organic leaf petal forming a 1/3 wrap around a 72px-radius circle centered at (128,128)
const PETAL_PATH =
  'M 96 63 A 72 72 0 0 1 198 112 C 180 96, 152 102, 134 128 C 110 118, 92 92, 96 63 Z';

function buildMarkSvg({ c1, c2, c3, strokeColor = '#082B1E', strokeWidth = 5 }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <g transform="rotate(0 128 128)">
    <path d="${PETAL_PATH}" fill="${c1}" stroke="${strokeColor}" stroke-width="${strokeWidth}" stroke-linejoin="round" />
  </g>
  <g transform="rotate(120 128 128)">
    <path d="${PETAL_PATH}" fill="${c2}" stroke="${strokeColor}" stroke-width="${strokeWidth}" stroke-linejoin="round" />
  </g>
  <g transform="rotate(240 128 128)">
    <path d="${PETAL_PATH}" fill="${c3}" stroke="${strokeColor}" stroke-width="${strokeWidth}" stroke-linejoin="round" />
  </g>
</svg>`;
}

function buildAppIconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <defs>
    <linearGradient id="foliaBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1E6049" />
      <stop offset="52%" stop-color="#0E3B2B" />
      <stop offset="100%" stop-color="#062016" />
    </linearGradient>
    <radialGradient id="foliaGlow" cx="0.28" cy="0.22" r="0.65">
      <stop offset="0%" stop-color="#34D399" stop-opacity="0.24" />
      <stop offset="100%" stop-color="#082B1E" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect x="10" y="10" width="236" height="236" rx="54" fill="url(#foliaBg)" />
  <rect x="10" y="10" width="236" height="236" rx="54" fill="url(#foliaGlow)" />
  <rect x="11.5" y="11.5" width="233" height="233" rx="52.5" fill="none" stroke="rgba(167, 243, 208, 0.18)" stroke-width="3" />
  <g transform="rotate(-12 128 128)">
    <g transform="rotate(0 128 128)">
      <path d="${PETAL_PATH}" fill="#A7F3D0" stroke="#0B3324" stroke-width="5" stroke-linejoin="round" />
    </g>
    <g transform="rotate(120 128 128)">
      <path d="${PETAL_PATH}" fill="#34D399" stroke="#0B3324" stroke-width="5" stroke-linejoin="round" />
    </g>
    <g transform="rotate(240 128 128)">
      <path d="${PETAL_PATH}" fill="#10B981" stroke="#0B3324" stroke-width="5" stroke-linejoin="round" />
    </g>
  </g>
</svg>`;
}

(async () => {
  const rootDir = path.resolve(__dirname, '..');
  const extIconsDir = path.join(rootDir, 'extension', 'icons');
  const assetsDir = path.join(rootDir, 'assets');
  const pubDir = path.join(rootDir, 'server', 'public');

  fs.mkdirSync(extIconsDir, { recursive: true });
  fs.mkdirSync(assetsDir, { recursive: true });
  fs.mkdirSync(pubDir, { recursive: true });

  const appIconSvg = Buffer.from(buildAppIconSvg(), 'utf8');
  const markDarkSvg = buildMarkSvg({
    c1: '#A7F3D0',
    c2: '#34D399',
    c3: '#10B981',
    strokeColor: '#082B1E',
    strokeWidth: 4.5
  });
  const markLightSvg = buildMarkSvg({
    c1: '#34D399',
    c2: '#10B981',
    c3: '#082B1E',
    strokeColor: '#F8FAF9',
    strokeWidth: 4.5
  });

  fs.writeFileSync(path.join(assetsDir, 'folia-mark-dark.svg'), markDarkSvg, 'utf8');
  fs.writeFileSync(path.join(assetsDir, 'folia-mark-light.svg'), markLightSvg, 'utf8');

  const pngCache = {};
  for (const size of [16, 32, 48, 128, 256]) {
    const buf = await sharp(appIconSvg)
      .resize(size, size, { kernel: sharp.kernel.lanczos3 })
      .png()
      .toBuffer();
    pngCache[size] = buf;
    fs.writeFileSync(path.join(assetsDir, `icon${size}.png`), buf);
  }

  fs.writeFileSync(path.join(assetsDir, 'icon.png'), pngCache[256]);
  fs.writeFileSync(
    path.join(assetsDir, 'icon.ico'),
    encodeICO([
      { size: 16, png: pngCache[16] },
      { size: 32, png: pngCache[32] },
      { size: 48, png: pngCache[48] },
      { size: 256, png: pngCache[256] }
    ])
  );

  for (const size of [16, 48, 128]) {
    fs.writeFileSync(path.join(extIconsDir, `icon${size}.png`), pngCache[size]);
  }
  fs.writeFileSync(path.join(pubDir, 'icon.png'), pngCache[128]);

  console.log('folia ikonları oluşturuldu:', assetsDir);
})();
