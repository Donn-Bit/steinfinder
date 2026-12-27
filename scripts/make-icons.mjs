// Erzeugt die App-Icons aus einer SVG-Vorlage.
import sharp from 'sharp';
import path from 'node:path';

const out = path.resolve(import.meta.dirname, '../public/icons');
const svg = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#4a3520"/>
  <g transform="translate(256 262) scale(${pad}) translate(-256 -262)">
    <polygon points="256,70 392,160 392,312 256,452 120,312 120,160" fill="#f3ead2"/>
    <polygon points="256,70 392,160 256,226" fill="#dccb9c"/>
    <polygon points="392,160 392,312 256,452 256,226" fill="#a8935a"/>
    <polygon points="120,160 256,226 256,452 120,312" fill="#e8dcbb"/>
    <path d="M256 70V452M120 160l136 66 136-66" stroke="#4a3520" stroke-width="7" fill="none" stroke-linejoin="round"/>
  </g>
</svg>`;

for (const [name, size, pad] of [['icon-192.png', 192, 0.86], ['icon-512.png', 512, 0.86], ['apple-touch-icon.png', 180, 0.92]]) {
  await sharp(Buffer.from(svg(pad))).resize(size, size).png().toFile(path.join(out, name));
}
console.log('Icons geschrieben nach', out);
