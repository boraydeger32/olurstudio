/**
 * Yer tutucu görsel üretici.
 * Gerçek ürün fotoğrafları yönetim panelinden yüklenene kadar
 * mağazanın dolu görünmesi için basit SVG'ler üretir.
 */

// Gövde siluetleri — göğüste genişleyip belde daralan, yüksek bacak kesimli hatlar
const BODYSUIT_SIDES_AND_LEGS =
  'C172,252 164,302 170,348 C175,394 184,424 198,452 ' +
  'C212,482 224,512 238,544 C250,570 264,562 278,538 C287,522 293,512 300,500 ' +
  'C307,512 313,522 322,538 C336,562 350,570 362,544 ' +
  'C376,512 388,482 402,452 C416,424 425,394 430,348 C436,302 428,252 404,214';

const BODY = {
  bodysuit: `M196,214 ${BODYSUIT_SIDES_AND_LEGS} Z`,
  highneck: `M196,214 ${BODYSUIT_SIDES_AND_LEGS} Z`,
  strapless:
    'M196,228 C230,206 370,206 404,228 C428,264 436,302 430,348 C425,394 416,424 402,452 ' +
    'C388,482 376,512 362,544 C350,570 336,562 322,538 C313,522 307,512 300,500 ' +
    'C293,512 287,522 278,538 C264,562 250,570 238,544 C224,512 212,482 198,452 ' +
    'C184,424 175,394 170,348 C164,302 172,264 196,228 Z',
  top:
    'M196,214 C172,252 164,302 170,348 C175,392 182,424 190,470 ' +
    'C196,500 404,500 410,470 C418,424 425,392 430,348 C436,302 428,252 404,214 Z',
  tank:
    'M190,220 C168,258 160,308 166,354 C171,402 178,446 186,556 ' +
    'C192,588 408,588 414,556 C422,446 429,402 434,354 C440,308 432,258 410,220 Z',
  tee:
    'M224,198 C224,198 238,234 300,234 C362,234 376,198 376,198 L470,238 ' +
    'C494,248 500,268 494,292 L470,352 C462,374 444,378 426,370 L410,362 L410,600 ' +
    'C410,626 388,638 300,638 C212,638 190,626 190,600 L190,362 L174,370 ' +
    'C156,378 138,374 130,352 L106,292 C100,268 106,248 130,238 Z',
};

const STRAPS = {
  bodysuit: [
    { x: 204, w: 25, y: 126, h: 92 },
    { x: 371, w: 25, y: 126, h: 92 },
  ],
  top: [
    { x: 204, w: 25, y: 126, h: 92 },
    { x: 371, w: 25, y: 126, h: 92 },
  ],
  tank: [
    { x: 186, w: 58, y: 134, h: 90 },
    { x: 356, w: 58, y: 134, h: 90 },
  ],
  highneck: [{ x: 244, w: 112, y: 124, h: 94 }],
  strapless: [],
  tee: [],
};

/** Ürün silüeti içeren SVG üretir. */
export function garmentSvg({ type = 'bodysuit', color = '#141414', variant = 'front' } = {}) {
  const shape = BODY[type] || BODY.bodysuit;
  const straps = STRAPS[type] || [];
  const light = isLight(color);
  const stroke = light ? '#d9d2cb' : 'rgba(255,255,255,0.1)';
  const flip = variant === 'back' ? ' transform="translate(600,0) scale(-1,1)"' : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="600" height="800" role="img">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#f7f4f2"/>
    </linearGradient>
    <linearGradient id="shade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#000" stop-opacity="0.18"/>
      <stop offset="0.35" stop-color="#fff" stop-opacity="0.12"/>
      <stop offset="0.72" stop-color="#000" stop-opacity="0.04"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.22"/>
    </linearGradient>
    <radialGradient id="floor" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#cfc6c0" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#cfc6c0" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="600" height="800" fill="url(#bg)"/>
  <ellipse cx="300" cy="690" rx="150" ry="26" fill="url(#floor)"/>
  <g${flip}>
    ${straps
      .map(
        (s) =>
          `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${Math.min(13, s.w / 2)}" fill="${color}" stroke="${stroke}" stroke-width="1"/>`
      )
      .join('\n    ')}
    <path d="${shape}" fill="${color}" stroke="${stroke}" stroke-width="1"/>
    <path d="${shape}" fill="url(#shade)"/>
  </g>
</svg>`;
}

function isLight(hex) {
  const value = String(hex).replace('#', '');
  if (value.length !== 6) return false;
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 190;
}

/** Hero / koleksiyon / lookbook için editoryal arka plan üretir. */
export function editorialSvg({
  width = 1600,
  height = 1000,
  from = '#4a382f',
  to = '#20150f',
  accent = '#d8c6ba',
  label = '',
  seed = 1,
} = {}) {
  const cx = 30 + ((seed * 37) % 45);
  const cy = 24 + ((seed * 53) % 50);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">
  <defs>
    <linearGradient id="g${seed}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/>
    </linearGradient>
    <radialGradient id="glow${seed}" cx="${cx}%" cy="${cy}%" r="62%">
      <stop offset="0" stop-color="${accent}" stop-opacity="0.42"/>
      <stop offset="0.55" stop-color="${accent}" stop-opacity="0.10"/>
      <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
    </radialGradient>
    <filter id="grain${seed}">
      <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" seed="${seed}"/>
      <feColorMatrix type="saturate" values="0"/>
      <feComponentTransfer><feFuncA type="linear" slope="0.07"/></feComponentTransfer>
    </filter>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#g${seed})"/>
  <rect width="${width}" height="${height}" fill="url(#glow${seed})"/>
  <g opacity="0.22" stroke="${accent}" fill="none" stroke-width="1">
    <ellipse cx="${width * 0.62}" cy="${height * 0.52}" rx="${width * 0.3}" ry="${height * 0.42}"/>
    <ellipse cx="${width * 0.38}" cy="${height * 0.58}" rx="${width * 0.22}" ry="${height * 0.33}"/>
  </g>
  <rect width="${width}" height="${height}" filter="url(#grain${seed})" opacity="0.5"/>
  ${
    label
      ? `<text x="50%" y="52%" text-anchor="middle" font-family="Didot, 'Times New Roman', Georgia, serif"
        font-size="${Math.round(height * 0.11)}" fill="${accent}" fill-opacity="0.9"
        letter-spacing="${Math.round(height * 0.012)}">${label}</text>`
      : ''
  }
</svg>`;
}

/** Basit favicon */
export function faviconSvg(letter = 'o') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" rx="12" fill="#3e2b27"/>
  <text x="50%" y="58%" text-anchor="middle" dominant-baseline="middle"
    font-family="Didot, 'Times New Roman', Georgia, serif" font-size="38" fill="#fffafa">${letter}</text>
</svg>`;
}
