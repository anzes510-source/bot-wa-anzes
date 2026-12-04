// Pengumuman gambar saat member dapat ikan Epic ke atas (manual !fish dan Auto Fishing).
// Satu PNG per tangkapan, dibuat dari SVG dan dirender dengan sharp. Tanpa emoji di gambar (font server tidak punya emoji).
import sharp from 'sharp'
import { fmtUsd } from './money.js'

export const ANNOUNCE_RARITY = ['Epic', 'Legendary', 'Mythic', 'Secret', 'Celestial']

const W = 960
const H = 520
const FONT = "'DejaVu Sans', Arial, sans-serif"

const THEME = {
  Epic: { title: 'EPIC CAUGHT', bg: ['#1e1140', '#5b2ea6'], accent: '#c5a8ff', emoji: '🔥', note: 'Ikan epic, tangkapan yang bernilai tinggi!' },
  Legendary: { title: 'LEGENDARY CAUGHT', bg: ['#2e1f00', '#9a6700'], accent: '#ffd43b', emoji: '✨', note: 'Tangkapan legendaris, jarang sekali!' },
  Mythic: { title: 'MYTHIC CAUGHT', bg: ['#2e0716', '#b0245a'], accent: '#ff9ec4', emoji: '🌟', note: 'Hanya sedikit pemancing yang pernah mendapatkannya.' },
  Secret: { title: 'SECRET CAUGHT', bg: ['#0c0c14', '#2d2566'], accent: '#e0d4ff', emoji: '👑', note: 'Ikan rahasia! Peluangnya sangat kecil.' },
  Celestial: { title: 'CELESTIAL CAUGHT', bg: ['#03040d', '#17205a'], accent: '#7ff3ff', emoji: '🌠', note: 'Ikan langit. Peluang 1 dari 10.000, yang paling langka.' },
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const cut = (s, n) => { const a = [...String(s)]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join('') }
const txt = (x, y, size, weight, fill, content, anchor = 'start', extra = '') =>
  `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" ${extra}>${esc(content)}</text>`

// Bintang empat sudut, dipakai sebagai hiasan
const sparkle = (x, y, s, c) =>
  `<path d="M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s} Z" fill="${c}"/>`

// Bentuk ikan yang sama dengan ikon di inventory-card.js, dibesarkan lewat skala
const fishSvg = (cx, cy, s, body, eye) =>
  `<g transform="translate(${cx - 30 * s},${cy - 34 * s}) scale(${s})"><ellipse cx="30" cy="34" rx="19" ry="12" fill="${body}"/><polygon points="46,34 60,22 60,46" fill="${body}"/><circle cx="23" cy="31" r="3" fill="${eye}"/></g>`

function decorSvg(rarity, t) {
  const a = t.accent
  if (rarity === 'Epic') {
    return [[90, 90, 16], [870, 120, 11], [120, 440, 10], [850, 420, 18], [480, 480, 8]].map(([x, y, s]) => sparkle(x, y, s, a)).join('')
  }
  if (rarity === 'Legendary') {
    const corners = [[60, 60], [900, 60], [60, 460], [900, 460]].map(([x, y]) => sparkle(x, y, 14, a)).join('')
    return `<rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="22" fill="none" stroke="${a}" stroke-width="2" opacity="0.7"/>` + corners
  }
  if (rarity === 'Mythic') {
    let rays = ''
    for (let k = 0; k < 16; k++) {
      const ang = (k * Math.PI) / 8
      rays += `<line x1="230" y1="300" x2="${230 + Math.cos(ang) * 1000}" y2="${300 + Math.sin(ang) * 1000}" stroke="${a}" stroke-width="14" opacity="0.10"/>`
    }
    return rays
  }
  if (rarity === 'Secret') {
    return [[80, 80, 12], [880, 80, 12], [80, 440, 12], [880, 440, 12]].map(([x, y, s]) => `<rect x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}" fill="${a}" transform="rotate(45 ${x} ${y})" opacity="0.8"/>`).join('')
  }
  // Celestial: langit berbintang, dua cincin bercahaya, dan lebih banyak sparkle
  let stars = ''
  for (let i = 0; i < 140; i++) {
    const x = (i * 937 + 113) % W
    const y = (i * 613 + 71) % H
    const r = i % 3 === 0 ? 1.8 : i % 3 === 1 ? 1.1 : 0.7
    stars += `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffffff" opacity="${(0.4 + (i % 4) * 0.15).toFixed(2)}"/>`
  }
  const rings = `<circle cx="230" cy="300" r="170" fill="none" stroke="${a}" stroke-width="2.5" stroke-dasharray="6 10" opacity="0.7"/><circle cx="230" cy="300" r="194" fill="none" stroke="${a}" stroke-width="1.5" opacity="0.35"/>`
  const big = [[860, 110, 22], [110, 410, 18], [820, 430, 14]].map(([x, y, s]) => sparkle(x, y, s, a)).join('')
  return stars + rings + big
}

function catchSvg(name, item) {
  const rarity = item.rarity
  const t = THEME[rarity]
  const isCel = rarity === 'Celestial'
  const stroke = rarity === 'Secret' ? 'url(#sec)' : t.accent
  const label = rarity.toUpperCase()
  const pillW = label.length * 12 + 36
  const kg = Number(item.kg || 0).toFixed(1)
  const price = fmtUsd(Number(item.price) || 0)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.bg[0]}"/><stop offset="1" stop-color="${t.bg[1]}"/></linearGradient>
<linearGradient id="sec" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.5" stop-color="#b197fc"/><stop offset="1" stop-color="#ffd43b"/></linearGradient>
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
${decorSvg(rarity, t)}
<rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="28" fill="none" stroke="${stroke}" stroke-width="${isCel ? 5 : 4}"/>
<circle cx="230" cy="300" r="150" fill="${t.accent}" opacity="0.16"/>
${fishSvg(230, 300, 3.4, t.accent, t.bg[0])}
${txt(480, 92, 46, 700, t.accent, t.title, 'middle', isCel ? 'filter="url(#glow)" letter-spacing="3"' : 'letter-spacing="3"')}
<rect x="270" y="110" width="420" height="3" rx="1.5" fill="${t.accent}"/>
${txt(440, 200, 16, 700, t.accent, 'MEMBER')}
${txt(440, 236, 30, 700, '#ffffff', cut(name, 24))}
${txt(440, 290, 16, 700, t.accent, 'MENDAPATKAN')}
${txt(440, 330, 38, 700, '#ffffff', cut(item.name, 20))}
<rect x="440" y="354" width="${pillW}" height="34" rx="17" fill="${t.accent}"/>
${txt(440 + pillW / 2, 377, 18, 700, '#1a1020', label, 'middle')}
${txt(440, 448, 22, 400, '#ffffff', `Berat ${kg} kg  •  Harga ${price}`)}
${txt(480, 500, 18, 400, t.accent, t.note, 'middle')}
</svg>`
}

// Hasil: { image: Buffer PNG, caption } siap dikirim lewat send(jid, ...)
export async function catchImage({ name, item }) {
  const t = THEME[item.rarity]
  if (!t) return null
  const image = await sharp(Buffer.from(catchSvg(name || 'Member', item)), { density: 96 }).png({ compressionLevel: 9 }).toBuffer()
  const caption = `${t.emoji} ${t.title}!\n${name || 'Member'} mendapatkan ${item.name} (${item.rarity})`
  return { image, caption }
}
