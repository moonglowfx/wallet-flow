// Genera las pantallas de arranque de iOS (apple-touch-startup-image) para que la app instalada en el iPhone
// NO muestre el fondo blanco del sistema al abrirse. Fondo oscuro de la marca + brillo morado + logo centrado.
// Uso: node scripts/generate-splash.mjs   (escribe public/splash/*.png y imprime las <link> para index.html)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'splash');

// [ancho CSS, alto CSS, factor de píxeles]
const DEVICES = [
  [440, 956, 3], // 16 Pro Max, 17 Pro Max
  [420, 912, 3], // iPhone Air
  [402, 874, 3], // 16 Pro, 17, 17 Pro
  [430, 932, 3], // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  [393, 852, 3], // 14 Pro, 15, 15 Pro, 16
  [428, 926, 3], // 12/13 Pro Max, 14 Plus
  [390, 844, 3], // 12/13/14
  [375, 812, 3], // X, XS, 11 Pro, 12/13 mini
  [414, 896, 3], // XS Max, 11 Pro Max
  [414, 896, 2], // XR, 11
  [414, 736, 3], // 6/7/8 Plus
  [375, 667, 2], // 6/7/8, SE 2 y 3
  [320, 568, 2], // SE 1
];

const BG = [9, 8, 14]; // #09080E

// ---------- PNG ----------
const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = (c >>> 8) ^ crcTable[(c ^ buf[i]) & 0xff];
  return (c ^ -1) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
};

function encodePNG(width, height, rgb) {
  const stride = width * 3;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB, sin transparencia
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Composición ----------
// El logo se dibuja con campos de distancia (bordes suaves a cualquier tamaño): baldosa morada con cartera blanca.
const lerp = (x, y, t) => x + (y - x) * t;
const sdRoundBox = (px, py, cx, cy, hw, hh, r) => {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};
const cover = (d) => Math.min(1, Math.max(0, 0.5 - d)); // d en píxeles -> cobertura 0..1

function render(width, height, ratio) {
  const rgb = Buffer.alloc(width * height * 3);
  const size = 60 * ratio; // mismo tamaño que la baldosa del preloader del HTML (60px CSS): sin salto al cambiar
  const cx = width / 2;
  const cy = height / 2 - 30.5 * ratio; // el preloader centra baldosa + texto; la baldosa queda justo encima del centro
  const gr = Math.max(width, height) * 0.5;
  const half = size / 2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = Math.hypot(x - cx, y - cy) / gr;
      const glow = d < 1 ? Math.pow(1 - d, 2.2) * 0.2 : 0;
      let r = lerp(BG[0], 139, glow);
      let g = lerp(BG[1], 92, glow);
      let b = lerp(BG[2], 246, glow);

      // Baldosa con degradado 135°
      const dt = sdRoundBox(x, y, cx, cy, half, half, size * 0.3);
      const at = cover(dt);
      if (at > 0) {
        const t = Math.min(1, Math.max(0, ((x - (cx - half)) + (y - (cy - half))) / (2 * size)));
        r = lerp(r, lerp(147, 192, t), at);
        g = lerp(g, lerp(51, 38, t), at);
        b = lerp(b, lerp(234, 211, t), at);
        // Borde de vidrio
        const edge = cover(Math.abs(dt + size * 0.006) - size * 0.006) * 0.25 * at;
        r = lerp(r, 255, edge);
        g = lerp(g, 255, edge);
        b = lerp(b, 255, edge);
      }

      // Cartera: contorno blanco y broche
      const body = sdRoundBox(x, y, cx - size * 0.02, cy, size * 0.25, size * 0.17, size * 0.06);
      const outline = cover(Math.abs(body) - size * 0.025);
      const clasp = cover(sdRoundBox(x, y, cx + size * 0.17, cy, size * 0.07, size * 0.04, size * 0.025));
      const ink = Math.max(outline, clasp) * at;
      r = lerp(r, 255, ink);
      g = lerp(g, 255, ink);
      b = lerp(b, 255, ink);

      const i = (y * width + x) * 3;
      rgb[i] = r;
      rgb[i + 1] = g;
      rgb[i + 2] = b;
    }
  }
  return rgb;
}

fs.mkdirSync(outDir, { recursive: true });
const links = [];
for (const [w, h, ratio] of DEVICES) {
  const pw = w * ratio;
  const ph = h * ratio;
  const name = `splash-${pw}x${ph}.png`;
  fs.writeFileSync(path.join(outDir, name), encodePNG(pw, ph, render(pw, ph, ratio)));
  links.push(
    `    <link rel="apple-touch-startup-image" href="/splash/${name}" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)" />`
  );
  console.log('✔', name);
}
console.log('\n' + links.join('\n'));
