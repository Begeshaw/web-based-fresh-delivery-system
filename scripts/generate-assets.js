const fs = require('fs');
const zlib = require('zlib');

fs.mkdirSync('assets/images/products', { recursive: true });
fs.mkdirSync('assets/icons', { recursive: true });

const items = [
    {
        file: 'potato.svg', bg: '#f8efd9', accent: '#c9934b', label: 'Potato', sub: 'Dinnicha • ድንች',
        shape: '<ellipse cx="150" cy="105" rx="58" ry="40" fill="#d29b54" stroke="#9f6d2c" stroke-width="4"/><circle cx="132" cy="95" r="3" fill="#7d521c"/><circle cx="168" cy="112" r="3" fill="#7d521c"/>'
    },
    {
        file: 'tomato.svg', bg: '#fde8e4', accent: '#e03b24', label: 'Tomato', sub: 'Timaatima • ቲማቲም',
        shape: '<circle cx="150" cy="110" r="48" fill="#e8412a" stroke="#b32614" stroke-width="4"/><path d="M150 60 L140 76 L150 70 L160 76 Z" fill="#1f8b43"/><path d="M134 68 L150 72 L166 68" stroke="#1f8b43" stroke-width="5" fill="none" stroke-linecap="round"/>'
    },
    {
        file: 'onion.svg', bg: '#f6e7f2', accent: '#9e2b6b', label: 'Red Onion', sub: 'Shunkurtii • ቀይ ሽንኩርት',
        shape: '<path d="M150 56 C175 82 195 102 195 122 C195 148 175 162 150 162 C125 162 105 148 105 122 C105 102 125 82 150 56 Z" fill="#b03579" stroke="#731b4c" stroke-width="4"/><path d="M150 56 L146 42 M150 56 L154 42" stroke="#6c8b3f" stroke-width="4" stroke-linecap="round"/>'
    },
    {
        file: 'banana.svg', bg: '#fff8d9', accent: '#e5b219', label: 'Banana', sub: 'Muuzii • ሙዝ',
        shape: '<path d="M100 135 C125 155 180 140 198 76 C188 106 150 130 100 135 Z" fill="#ffd233" stroke="#c99a08" stroke-width="4"/><path d="M112 115 C135 135 178 122 195 66" fill="none" stroke="#e5b219" stroke-width="14" stroke-linecap="round"/>'
    },
    {
        file: 'cabbage.svg', bg: '#e3f7e8', accent: '#1f8b43', label: 'Cabbage', sub: 'Raafuu Maraa • ጥቅል ጎመን',
        shape: '<circle cx="150" cy="108" r="50" fill="#58b96a" stroke="#1f8b43" stroke-width="4"/><path d="M115 95 Q150 125 185 95 M120 125 Q150 95 180 125" stroke="#dff5e3" stroke-width="3" fill="none"/>'
    },
    {
        file: 'carrot.svg', bg: '#ffeedc', accent: '#f47c20', label: 'Carrot', sub: 'Kaarotii • ካሮት',
        shape: '<path d="M130 72 L170 72 L150 162 Z" fill="#f47c20" stroke="#c85a08" stroke-width="4" stroke-linejoin="round"/><path d="M150 72 L138 48 M150 72 L150 44 M150 72 L162 48" stroke="#1f8b43" stroke-width="5" stroke-linecap="round"/>'
    },
    {
        file: 'green-pepper.svg', bg: '#e6f6e7', accent: '#1a7f37', label: 'Green Pepper', sub: 'Qaaraa • ቃሪያ',
        shape: '<path d="M132 72 C122 98 126 142 152 162 C172 138 176 98 164 72 Z" fill="#25a244" stroke="#125d27" stroke-width="4"/><path d="M148 72 L152 52" stroke="#125d27" stroke-width="6" stroke-linecap="round"/>'
    },
    {
        file: 'garlic.svg', bg: '#f4f2ee', accent: '#b7a99a', label: 'Garlic', sub: 'Qullubbii Adii • ነጭ ሽንኩርት',
        shape: '<path d="M150 56 C168 85 190 105 190 128 C190 148 172 158 150 158 C128 158 110 148 110 128 C110 105 132 85 150 56 Z" fill="#fcfaf5" stroke="#bfb4a6" stroke-width="4"/><path d="M150 56 Q140 112 136 156 M150 56 Q160 112 164 156" stroke="#d6ccc0" stroke-width="2.5" fill="none"/>'
    },
    {
        file: 'mango.svg', bg: '#fff0d6', accent: '#f59e0b', label: 'Mango', sub: 'Maangoo • ማንጎ',
        shape: '<path d="M150 62 C182 62 192 98 182 128 C172 156 135 162 122 142 C108 120 118 62 150 62 Z" fill="#fb923c" stroke="#c2410c" stroke-width="4"/><path d="M150 62 Q166 48 180 54" stroke="#1f8b43" stroke-width="5" fill="none" stroke-linecap="round"/>'
    },
    {
        file: 'avocado.svg', bg: '#e5f5e0', accent: '#2f6f2b', label: 'Avocado', sub: 'Avokaadoo • አቮካዶ',
        shape: '<path d="M150 56 C172 56 188 104 188 128 C188 150 171 162 150 162 C129 162 112 150 112 128 C112 104 128 56 150 56 Z" fill="#2d6a2e" stroke="#1b431c" stroke-width="4"/><ellipse cx="150" cy="118" rx="26" ry="32" fill="#b7e077"/><circle cx="150" cy="126" r="14" fill="#7c4a21"/>'
    },
    {
        file: 'default-produce.svg', bg: '#e8f6ec', accent: '#1f8b43', label: 'Fresh Produce', sub: 'Chiro Farm Direct',
        shape: '<circle cx="150" cy="106" r="46" fill="#2aa352" stroke="#124824" stroke-width="4"/><path d="M150 60 Q175 40 185 58 Q168 72 150 60 Z" fill="#124824"/>'
    }
];

for (const it of items) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200" width="300" height="200">
  <rect width="300" height="200" fill="${it.bg}"/>
  <circle cx="255" cy="38" r="36" fill="${it.accent}" opacity="0.12"/>
  <circle cx="40" cy="170" r="42" fill="${it.accent}" opacity="0.1"/>
  ${it.shape}
  <text x="150" y="182" text-anchor="middle" font-family="Segoe UI, sans-serif" font-size="13" font-weight="700" fill="#124824">${it.label} • ${it.sub}</text>
</svg>`;
    fs.writeFileSync('assets/images/products/' + it.file, svg);
}

const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#124824"/>
  <circle cx="256" cy="256" r="168" fill="#1f8b43"/>
  <path d="M256 128 C335 145 365 235 312 318 C275 372 200 370 182 308 C164 242 202 156 256 128 Z" fill="#f4fbf6"/>
  <path d="M256 128 L256 355" stroke="#1f8b43" stroke-width="16" stroke-linecap="round"/>
</svg>`;
fs.writeFileSync('assets/icons/icon.svg', iconSvg);

function makePng(size) {
    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        crcTable[n] = c >>> 0;
    }
    function crc32(buf) {
        let c = 0xffffffff;
        for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
        return (c ^ 0xffffffff) >>> 0;
    }
    function chunk(type, data) {
        const len = Buffer.alloc(4);
        len.writeUInt32BE(data.length, 0);
        const t = Buffer.from(type, 'ascii');
        const crcBuf = Buffer.concat([t, data]);
        const crc = Buffer.alloc(4);
        crc.writeUInt32BE(crc32(crcBuf), 0);
        return Buffer.concat([len, t, data, crc]);
    }
    const raw = Buffer.alloc((size * 4 + 1) * size);
    const cx = size / 2, cy = size / 2, r = size * 0.36;
    for (let y = 0; y < size; y++) {
        const rowStart = y * (size * 4 + 1);
        raw[rowStart] = 0;
        for (let x = 0; x < size; x++) {
            const idx = rowStart + 1 + x * 4;
            const dx = x - cx, dy = y - cy;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < r * 0.45) {
                raw[idx] = 244; raw[idx + 1] = 124; raw[idx + 2] = 32; raw[idx + 3] = 255;
            } else if (dist < r) {
                raw[idx] = 31; raw[idx + 1] = 139; raw[idx + 2] = 67; raw[idx + 3] = 255;
            } else {
                raw[idx] = 18; raw[idx + 1] = 72; raw[idx + 2] = 36; raw[idx + 3] = 255;
            }
        }
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0);
    ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
    const idat = zlib.deflateSync(raw);
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk('IHDR', ihdr),
        chunk('IDAT', idat),
        chunk('IEND', Buffer.alloc(0))
    ]);
}

fs.writeFileSync('assets/icons/icon-192.png', makePng(192));
fs.writeFileSync('assets/icons/icon-512.png', makePng(512));
console.log('Generated 11 product SVGs and PWA PNG icons.');
