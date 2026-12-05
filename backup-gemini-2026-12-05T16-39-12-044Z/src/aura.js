// Exclusive Fish Aura: Secret Aura dan Celestial Aura.
// Aura aktif selama pemain punya minimal 1 ikan rarity terkait di inventory. Tidak disimpan di data:
// dihitung dari daftar rarity ikan yang ada, jadi begitu ikan terakhir dijual atau hilang, aura ikut nonaktif.
// Modul ini tidak mengimpor file lain (tanpa circular import). Hanya membuat SVG untuk inventory-card.js.

export const AURA = {
  Secret: { short: 'Secret', ring: 'auraSecret', core: '#1e0b36', star: '#d0bfff', dot: '#b197fc' },
  Celestial: { short: 'Celestial', ring: 'auraCelestial', core: '#0b2545', star: '#ffd43b', dot: '#74c0fc' },
}
const AURA_ORDER = ['Secret', 'Celestial']

// Daftar aura yang aktif dari daftar rarity ikan milik pemain (duplikat tidak menggandakan aura)
export function auraKinds(rarities) {
  const set = new Set(rarities)
  return AURA_ORDER.filter((r) => set.has(r))
}

// Gradasi dan efek cahaya. Dipasang di <defs> gambar SVG
export const AURA_DEFS = `
  <radialGradient id="auraSecret" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#2b0a4a"/><stop offset="0.55" stop-color="#7048e8"/><stop offset="1" stop-color="#b197fc"/></radialGradient>
  <radialGradient id="auraCelestial" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff3bf"/><stop offset="0.45" stop-color="#ffd43b"/><stop offset="1" stop-color="#4dabf7"/></radialGradient>
  <filter id="auraGlow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`

// Bintang 4 sudut (8 titik, selang-seling luar dan dalam)
function star(cx, cy, r) {
  const pts = []
  for (let i = 0; i < 8; i++) {
    const rad = (i * Math.PI) / 4 - Math.PI / 2
    const rr = i % 2 === 0 ? r : r * 0.32
    pts.push(`${(cx + Math.cos(rad) * rr).toFixed(1)},${(cy + Math.sin(rad) * rr).toFixed(1)}`)
  }
  return pts.join(' ')
}

// Satu aura: cincin bercahaya di sekitar lingkaran (cx, cy, r). pad = lebar cincin. core = true untuk lencana (ada inti bintang)
export function auraSvg(kind, cx, cy, r, pad = 7, core = true) {
  const a = AURA[kind]
  const R = r + pad
  let out = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#${a.ring})" filter="url(#auraGlow)"/>`
  if (!core) return out
  out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${a.core}"/>`
  out += `<polygon points="${star(cx, cy, r * 0.62)}" fill="${a.star}"/>`
  for (const deg of [-45, 135, 60]) {
    const rad = (deg * Math.PI) / 180
    out += `<circle cx="${(cx + Math.cos(rad) * (R + 5)).toFixed(1)}" cy="${(cy + Math.sin(rad) * (R + 5)).toFixed(1)}" r="2.2" fill="${a.dot}"/>`
  }
  return out
}

// Cincin aura di kartu (ikon di sekitar cx, cy, r). Dua aura: cincin luar dan dalam, tidak saling menutupi
export function auraRingSvg(kinds, cx, cy, r) {
  let out = ''
  kinds.map((k, i) => [k, i]).reverse().forEach(([k, i]) => {
    out += auraSvg(k, cx, cy, r, 7 + i * 6, false)
  })
  return out
}

// Baris teks aura untuk kartu leaderboard, kosong kalau pemain tidak punya aura
export function auraLine(kinds) {
  return kinds.length ? [`Aura: ${kinds.map((k) => AURA[k].short).join(' + ')}`] : []
}

// Lencana aura di header kartu profil: satu lingkaran per aura dengan nama di bawahnya, dari kanan ke kiri
export function auraBadgesSvg(kinds, rightX, cy, font) {
  let out = ''
  kinds.forEach((k, i) => {
    const cx = rightX - 34 - i * 100
    out += auraSvg(k, cx, cy, 20)
    out += `<text x="${cx}" y="${cy + 46}" text-anchor="middle" font-family="${font}" font-size="13" font-weight="700" fill="#ffffff">${AURA[k].short.toUpperCase()} AURA</text>`
  })
  return out
}
