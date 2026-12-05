// Kartu inventory !inventory sebagai SATU gambar PNG. SVG dibuat dari data inventory yang sudah ada
// (gacha.js dan fishing.js), lalu dirender dengan sharp. Tanpa AI, tanpa database baru, tanpa emoji (font server tidak punya emoji).
import sharp from 'sharp'
import { ITEMS } from './gacha.js'
import { BOOST, SHOP, SHOP_ORDER, STOCK_START, restockLabel } from './shop.js'
import { FISH, RARITIES, LEVEL_BONUS, LEVEL_MAX } from './fishing.js'
import { AURA_DEFS, auraBadgesSvg, auraKinds, auraLine, auraRingSvg } from './aura.js'
import { fmtRate, fmtUsd } from './money.js'

const W = 1180
const M = 30 // margin kiri-kanan dan atas
const CARD_W = 360
const GAP = 20
const COLS = 3
const DAY = 86400000
const FONT = "'DejaVu Sans', Arial, sans-serif"

// Warna per rarity. Secret pakai gradasi.
const RARITY = {
  Common: { color: '#8a97a6', text: '#8a97a6', bg: '#eef2f6', stroke: '#8a97a6' },
  Uncommon: { color: '#2f9e44', text: '#2f9e44', bg: '#e6f7ea', stroke: '#2f9e44' },
  Rare: { color: '#1c7ed6', text: '#1c7ed6', bg: '#e5f1fc', stroke: '#1c7ed6' },
  Epic: { color: '#7048e8', text: '#7048e8', bg: '#efeafc', stroke: '#7048e8' },
  Legendary: { color: '#e8a300', text: '#b87d00', bg: '#fff6dc', stroke: '#e8a300' },
  Mythic: { color: '#e64980', text: '#e64980', bg: '#fdeaf2', stroke: '#e64980' },
  Secret: { color: 'url(#secret)', text: '#7048e8', bg: '#ecf9f6', stroke: 'url(#secret)', secret: true },
  Celestial: { color: '#0b7285', text: '#0b7285', bg: '#e3fafc', stroke: '#0b7285' },
}
const TICKET = { color: '#0096c7', text: '#0077b6', bg: '#e0f7fc', stroke: '#0096c7' }
// Penanda Top 3 !fishleaderboard
const MEDAL = {
  1: { fill: '#f5b700', text: '#ffffff' },
  2: { fill: '#adb5bd', text: '#ffffff' },
  3: { fill: '#c77d3a', text: '#ffffff' },
}

// Kategori dan ikon tiap item gacha. Item yang belum ada di sini masuk OTHER ITEMS dengan ikon default.
const SECTION_OF = { antilock: 'PROTECTION', antikick: 'PROTECTION', antidemote: 'PROTECTION', pelukikan: 'PROTECTION', luckycharm: 'GACHA', sempakmaling: 'OTHER' }
const ICON_OF = { antilock: 'shield', antikick: 'door', antidemote: 'crown', pelukikan: 'heart', luckycharm: 'clover', sempakmaling: 'shorts' }

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// Nama item di gacha.js ada emoji di depannya, di kartu tidak dipakai
const plain = (s) => s.replace(/[\p{Extended_Pictographic}\u{FE0F}\u200d]/gu, '').replace(/\s+/g, ' ').trim()

// Pecah teks per kata sesuai lebar (dalam jumlah karakter). Kata panjang dipotong per baris, tidak dibuang.
function wrap(text, max) {
  const out = []
  for (const para of String(text).split('\n')) {
    let line = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      let w = word
      while (w.length > max) {
        if (line) { out.push(line); line = '' }
        out.push(w.slice(0, max))
        w = w.slice(max)
      }
      if (!w) continue
      if (!line) line = w
      else if (line.length + 1 + w.length <= max) line += ' ' + w
      else { out.push(line); line = w }
    }
    out.push(line)
  }
  return out
}

function iconSvg(kind, c, bg) {
  const shapes = {
    fish: `<ellipse cx="30" cy="34" rx="19" ry="12" fill="${c}"/><polygon points="46,34 60,22 60,46" fill="${c}"/><circle cx="23" cy="31" r="3" fill="${bg}"/>`,
    ticket: `<rect x="12" y="21" width="44" height="26" rx="6" fill="${c}"/><circle cx="12" cy="34" r="5" fill="${bg}"/><circle cx="56" cy="34" r="5" fill="${bg}"/>`,
    shield: `<path d="M34 12 L53 19 V34 C53 45 45 52 34 56 C23 52 15 45 15 34 V19 Z" fill="${c}"/><path d="M26 34 L32 40 L43 29" stroke="${bg}" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    door: `<rect x="14" y="15" width="26" height="38" rx="4" fill="${c}"/><path d="M34 34 H56 M48 26 L56 34 L48 42" stroke="${c}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
    crown: `<path d="M13 47 L11 21 L26 32 L34 16 L42 32 L57 21 L55 47 Z" fill="${c}"/>`,
    heart: `<path d="M34 52 C17 41 12 33 12 26 C12 19 17 14 24 14 C28 14 32 16 34 21 C36 16 40 14 44 14 C51 14 56 19 56 26 C56 33 51 41 34 52 Z" fill="${c}"/>`,
    clover: `<circle cx="27" cy="26" r="8" fill="${c}"/><circle cx="41" cy="26" r="8" fill="${c}"/><circle cx="27" cy="40" r="8" fill="${c}"/><circle cx="41" cy="40" r="8" fill="${c}"/><path d="M34 46 V58" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`,
    shorts: `<rect x="14" y="16" width="40" height="7" rx="3" fill="${c}"/><path d="M14 23 H54 L51 36 C50 44 45 52 39 52 L34 40 L29 52 C23 52 18 44 17 36 Z" fill="${c}"/>`,
    bolt: `<polygon points="38,10 20,36 32,36 27,58 46,30 34,30" fill="${c}"/>`,
    bait: `<path d="M14 40 C14 30 22 24 32 24 C42 24 50 30 50 38 C50 46 42 50 32 50 C22 50 14 46 14 40 Z" fill="${c}"/><path d="M24 32 L28 38 M36 30 L40 36 M30 42 L34 46" stroke="${bg}" stroke-width="2.5" stroke-linecap="round"/>`,
    rod: `<path d="M10 56 L50 14" stroke="${c}" stroke-width="4" stroke-linecap="round"/><path d="M50 14 C52 26 52 40 48 52" stroke="${c}" stroke-width="1.5" fill="none"/><circle cx="48" cy="54" r="4" fill="${c}"/>`,
    charm: `<path d="M34 14 V24" stroke="${c}" stroke-width="3"/><circle cx="34" cy="38" r="15" fill="${c}"/><circle cx="34" cy="38" r="7" fill="${bg}"/>`,
    diamond: `<polygon points="34,14 54,34 34,54 14,34" fill="${c}"/>`,
  }
  return shapes[kind] || shapes.diamond
}

// Hitung tinggi kartu dulu supaya baris bisa diatur rapi (tidak ada teks yang bertumpuk atau terpotong)
function prepare(c) {
  const nameLines = wrap(c.name, 18)
  const descLines = wrap(c.desc, 26)
  const extraLines = c.extra ? wrap(c.extra, 26) : []
  const idLines = c.ids ? wrap(c.ids, 30) : []
  const pillTop = 26 + nameLines.length * 27
  const descBase = pillTop + 50
  const descLast = descBase + (descLines.length - 1) * 21
  const extraBase = descLast + 26
  const prevLast = extraLines.length ? extraBase + (extraLines.length - 1) * 20 : descLast
  const idBase = prevLast + 24
  const last = idLines.length ? idBase + (idLines.length - 1) * 18 : prevLast
  return { ...c, nameLines, descLines, extraLines, idLines, pillTop, descBase, extraBase, idBase, h: Math.max(last + 24, 130) }
}

function cardSvg(c, x, y) {
  const s = c.style
  const tx = x + 112
  let out = `<rect x="${x}" y="${y}" width="${CARD_W}" height="${c.h}" rx="22" fill="#ffffff" stroke="${s.stroke}" stroke-width="${s.secret ? 3 : 2}"/>`
  if (c.aura?.length) out += auraRingSvg(c.aura, x + 58, y + 58, 34)
  out += `<g transform="translate(${x + 24},${y + 24})"><circle cx="34" cy="34" r="34" fill="${s.bg}"/>${iconSvg(c.icon, s.color, s.bg)}</g>`
  c.nameLines.forEach((line, i) => {
    out += `<text x="${tx}" y="${y + 42 + i * 27}" font-family="${FONT}" font-size="20" font-weight="700" fill="#1d3557">${esc(line)}</text>`
  })
  const pillW = c.label.length * 9 + 24
  out += `<rect x="${tx}" y="${y + c.pillTop}" width="${pillW}" height="26" rx="13" fill="${s.color}"/>`
  out += `<text x="${tx + pillW / 2}" y="${y + c.pillTop + 18}" text-anchor="middle" font-family="${FONT}" font-size="13" font-weight="700" fill="#ffffff">${esc(c.label)}</text>`
  if (c.count != null) out += `<text x="${tx + pillW + 12}" y="${y + c.pillTop + 19}" font-family="${FONT}" font-size="18" font-weight="700" fill="#1d3557">x${c.count}</text>`
  c.descLines.forEach((line, i) => {
    out += `<text x="${tx}" y="${y + c.descBase + i * 21}" font-family="${FONT}" font-size="15" fill="#5b6b7b">${esc(line)}</text>`
  })
  c.extraLines.forEach((line, i) => {
    out += `<text x="${tx}" y="${y + c.extraBase + i * 20}" font-family="${FONT}" font-size="14" font-weight="700" fill="${s.text}">${esc(line)}</text>`
  })
  c.idLines.forEach((line, i) => {
    out += `<text x="${tx}" y="${y + c.idBase + i * 18}" font-family="${FONT}" font-size="13" fill="#5b6b7b">${esc(line)}</text>`
  })
  if (c.rank) {
    // Penanda peringkat di pojok kanan atas. Top 3 pakai warna emas, perak, perunggu (emoji 🥇🥈🥉 tidak ada di font server)
    const medal = MEDAL[c.rank] || { fill: '#bde0fe', text: '#0077b6' }
    out += `<circle cx="${x + CARD_W - 34}" cy="${y + 34}" r="20" fill="${medal.fill}" stroke="#ffffff" stroke-width="3"/>`
    out += `<text x="${x + CARD_W - 34}" y="${y + 41}" text-anchor="middle" font-family="${FONT}" font-size="18" font-weight="700" fill="${medal.text}">${c.rank}</text>`
  }
  return out
}

// Judul bagian, lalu kartu dalam grid 3 kolom. Tinggi baris mengikuti kartu terpanjang.
function sectionSvg(title, cards, y) {
  let out = `<text x="${M}" y="${y + 28}" font-family="${FONT}" font-size="22" font-weight="700" fill="#0077b6">${esc(title)} (${cards.length})</text>`
  out += `<rect x="${M}" y="${y + 40}" width="${W - M * 2}" height="3" rx="1.5" fill="#bde0fe"/>`
  let cy = y + 62
  for (let i = 0; i < cards.length; i += COLS) {
    const row = cards.slice(i, i + COLS)
    const rowH = Math.max(...row.map((c) => c.h))
    row.forEach((c, col) => { out += cardSvg(c, M + col * (CARD_W + GAP), cy) })
    cy += rowH + GAP
  }
  return { svg: out, height: cy - y + 10 }
}

// ID tangkapan terbaru (paling banyak 3) untuk dipakai di !jualikan <ID>. Sisanya disebut jumlahnya saja.
function idText(ids) {
  const shown = ids.slice(-3).reverse()
  const more = ids.length - shown.length
  return `ID: ${shown.join(', ')}${more > 0 ? ` +${more} lagi` : ''}`
}

// data: { name, inv: hasil getInventory, fish: hasil fishCollection } -> Buffer PNG
export async function renderInventoryCard({ name, inv, fish }) {
  const sections = []

  const fishCards = fish.groups.map((g) => prepare({
    style: RARITY[g.rarity] || RARITY.Common,
    icon: 'fish',
    name: g.name,
    label: g.rarity.toUpperCase(),
    count: g.count,
    desc: 'Ikan hasil memancing. Bisa dijual dengan !jualikan.',
    extra: `Total berat ${g.kg.toFixed(1)} KG`,
    ids: idText(g.ids),
  }))
  if (fishCards.length) sections.push(['FISH COLLECTION', fishCards])

  const gacha = []
  const protection = []
  const other = []
  if (inv.tickets > 0) {
    gacha.push(prepare({
      style: TICKET, icon: 'ticket', name: 'Tiket Gacha', label: 'TIKET', count: inv.tickets,
      desc: 'Dipakai untuk !gacha. Dapat 1 tiket tiap kelipatan 7 hari streak.',
    }))
  }
  for (const [id, v] of Object.entries(inv.items)) {
    const def = ITEMS[id]
    if (!def) continue
    const card = prepare({
      style: RARITY[def.rarity] || RARITY.Common,
      icon: ICON_OF[id] || 'diamond',
      name: plain(def.name),
      label: def.rarity.toUpperCase(),
      count: v.count,
      desc: def.desc,
      extra: `Sisa trial: ${Math.ceil(v.left / DAY)} hari`,
    })
    const section = SECTION_OF[id] || 'OTHER'
    if (section === 'GACHA') gacha.push(card)
    else if (section === 'PROTECTION') protection.push(card)
    else other.push(card)
  }
  if (gacha.length) sections.push(['GACHA ITEMS', gacha])
  if (protection.length) sections.push(['PROTECTION ITEMS', protection])
  if (other.length) sections.push(['OTHER ITEMS', other])

  const fishTotal = fish.groups.reduce((s, g) => s + g.count, 0)
  const itemTotal = Object.values(inv.items).reduce((s, v) => s + v.count, 0)
  const total = inv.tickets + fishTotal + itemTotal

  // Header: judul, nama member, dan ringkasan
  const nameLines = wrap(`Member: ${name}`, 60)
  const hTop = 30
  const lastNameY = hTop + 98 + (nameLines.length - 1) * 30
  const chipTop = lastNameY + 22
  const headerH = chipTop + 30 + 26 - hTop
  const chips = [`Total item: ${total}`, `Tiket gacha: ${inv.tickets}`, `Uang ikan: ${fmtUsd(fish.money)}`, `Level ${fish.level ?? 1}`]
  let chipX = M + 40
  let chipSvg = ''
  for (const label of chips) {
    const w = label.length * 9.5 + 36
    chipSvg += `<rect x="${chipX}" y="${chipTop}" width="${w}" height="30" rx="15" fill="#ffffff" fill-opacity="0.25"/>`
    chipSvg += `<text x="${chipX + w / 2}" y="${chipTop + 20}" text-anchor="middle" font-family="${FONT}" font-size="16" font-weight="700" fill="#ffffff">${esc(label)}</text>`
    chipX += w + 14
  }
  let body = `<rect x="${M}" y="${hTop}" width="${W - M * 2}" height="${headerH}" rx="28" fill="url(#hdr)"/>`
  body += `<text x="${M + 40}" y="${hTop + 62}" font-family="${FONT}" font-size="44" font-weight="700" fill="#ffffff">MY INVENTORY</text>`
  body += auraBadgesSvg(auraKinds(fish.groups.map((g) => g.rarity)), W - M - 40, hTop + headerH / 2 - 8, FONT)
  nameLines.forEach((line, i) => {
    body += `<text x="${M + 40}" y="${hTop + 98 + i * 30}" font-family="${FONT}" font-size="24" fill="#ffffff">${esc(line)}</text>`
  })
  body += chipSvg

  let y = hTop + headerH + 30
  if (!sections.length) {
    body += `<rect x="${M}" y="${y}" width="${W - M * 2}" height="200" rx="28" fill="#ffffff" stroke="#bde0fe" stroke-width="2"/>`
    body += `<text x="${W / 2}" y="${y + 80}" text-anchor="middle" font-family="${FONT}" font-size="30" font-weight="700" fill="#0077b6">Inventory masih kosong</text>`
    body += `<text x="${W / 2}" y="${y + 125}" text-anchor="middle" font-family="${FONT}" font-size="18" fill="#5b6b7b">Belum ada item. Coba !fish, !absen, atau !gacha.</text>`
    y += 200 + 30
  } else {
    for (const [title, cards] of sections) {
      const block = sectionSvg(title, cards, y)
      body += block.svg
      y += block.height + 20
    }
  }

  const H = y + 10
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
  <linearGradient id="hdr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0096c7"/><stop offset="1" stop-color="#48cae4"/></linearGradient>
  <linearGradient id="secret" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#12b886"/><stop offset="0.5" stop-color="#7048e8"/><stop offset="1" stop-color="#e64980"/></linearGradient>${AURA_DEFS}
</defs>
<rect width="${W}" height="${H}" fill="#f4fbff"/>
${body}
</svg>`

  return sharp(Buffer.from(svg), { density: 96 }).png({ compressionLevel: 9 }).toBuffer()
}

// Kartu bergaya !inventory untuk !shop dan !pancing (desain, warna, header, dan grid kartu sama).
// data: { title, name, chips: [teks], sections: [[judul, cards]], empty: { title, text }, footer }
// Kartu: { style, icon, name, label, count (null = tanpa jumlah), desc, extra } dengan prepare() dari atas.
export async function renderSheet({ title, name, chips, sections, empty, footer }) {
  const nameLines = wrap(`Member: ${name}`, 60)
  const hTop = 30
  const lastNameY = hTop + 98 + (nameLines.length - 1) * 30
  const chipTop = lastNameY + 22
  const headerH = chipTop + 30 + 26 - hTop

  let chipX = M + 40
  let chipSvg = ''
  for (const label of chips) {
    const w = label.length * 9.5 + 36
    chipSvg += `<rect x="${chipX}" y="${chipTop}" width="${w}" height="30" rx="15" fill="#ffffff" fill-opacity="0.25"/>`
    chipSvg += `<text x="${chipX + w / 2}" y="${chipTop + 20}" text-anchor="middle" font-family="${FONT}" font-size="16" font-weight="700" fill="#ffffff">${esc(label)}</text>`
    chipX += w + 14
  }
  let body = `<rect x="${M}" y="${hTop}" width="${W - M * 2}" height="${headerH}" rx="28" fill="url(#hdr)"/>`
  body += `<text x="${M + 40}" y="${hTop + 62}" font-family="${FONT}" font-size="44" font-weight="700" fill="#ffffff">${esc(title)}</text>`
  nameLines.forEach((line, i) => {
    body += `<text x="${M + 40}" y="${hTop + 98 + i * 30}" font-family="${FONT}" font-size="24" fill="#ffffff">${esc(line)}</text>`
  })
  body += chipSvg

  let y = hTop + headerH + 30
  if (!sections.length) {
    body += `<rect x="${M}" y="${y}" width="${W - M * 2}" height="200" rx="28" fill="#ffffff" stroke="#bde0fe" stroke-width="2"/>`
    body += `<text x="${W / 2}" y="${y + 80}" text-anchor="middle" font-family="${FONT}" font-size="30" font-weight="700" fill="#0077b6">${esc(empty.title)}</text>`
    body += `<text x="${W / 2}" y="${y + 125}" text-anchor="middle" font-family="${FONT}" font-size="18" fill="#5b6b7b">${esc(empty.text)}</text>`
    y += 200 + 30
  } else {
    for (const [sTitle, cards] of sections) {
      const block = sectionSvg(sTitle, cards, y)
      body += block.svg
      y += block.height + 20
    }
  }
  if (footer) {
    body += `<text x="${M + 4}" y="${y + 16}" font-family="${FONT}" font-size="16" font-weight="700" fill="#0077b6">${esc(footer)}</text>`
    y += 40
  }

  const H = y + 10
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
  <linearGradient id="hdr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0096c7"/><stop offset="1" stop-color="#48cae4"/></linearGradient>
  <linearGradient id="secret" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#12b886"/><stop offset="0.5" stop-color="#7048e8"/><stop offset="1" stop-color="#e64980"/></linearGradient>${AURA_DEFS}
</defs>
<rect width="${W}" height="${H}" fill="#f4fbff"/>
${body}
</svg>`

  return sharp(Buffer.from(svg), { density: 96 }).png({ compressionLevel: 9 }).toBuffer()
}

// Kartu !shop dari katalog SHOP (shop.js). owned: { auto, premium }, stock: { umpan, jimat } (milik member), shop: stok toko per item. Kembalian: { id: kartu }
export function shopCards({ owned, stock, shop }) {
  const status = (on) => (on ? '✔ Sudah dimiliki (permanen)' : 'Belum dimiliki')
  const extra = {
    auto: [`Harga: ${fmtUsd(SHOP.auto.price)}`, status(owned.auto), `Stok toko: ${shop.auto} / ${STOCK_START.auto}`],
    umpan: [`Harga: ${fmtUsd(SHOP.umpan.price)} ${SHOP.umpan.unit}`, `Stok toko: ${shop.umpan} / ${STOCK_START.umpan}`, `Stok kamu: ${stock.umpan}`],
    premium: [`Harga: ${fmtUsd(SHOP.premium.price)}`, status(owned.premium), `Stok toko: ${shop.premium} / ${STOCK_START.premium}`],
    jimat: [`Harga: ${fmtUsd(SHOP.jimat.price)} ${SHOP.jimat.unit}`, `Stok toko: ${shop.jimat} / ${STOCK_START.jimat}`, `Stok kamu: ${stock.jimat}`],
    super: [`Harga: ${fmtUsd(SHOP.super.price)} ${SHOP.super.unit}`, `Stok toko: ${shop.super} / ${STOCK_START.super}`, `Stok kamu: ${stock.super}`],
    legend: [`Harga: ${fmtUsd(SHOP.legend.price)}`, status(owned.legend), `Stok toko: ${shop.legend} / ${STOCK_START.legend}`],
  }
  const look = {
    auto: { style: RARITY[SHOP.auto.rarity], icon: 'bolt', label: SHOP.auto.rarity.toUpperCase() },
    umpan: { style: RARITY[SHOP.umpan.rarity], icon: 'bait', label: SHOP.umpan.rarity.toUpperCase() },
    premium: { style: RARITY[SHOP.premium.rarity], icon: 'rod', label: SHOP.premium.rarity.toUpperCase() },
    jimat: { style: RARITY[SHOP.jimat.rarity], icon: 'charm', label: SHOP.jimat.rarity.toUpperCase() },
    super: { style: RARITY[SHOP.super.rarity], icon: 'bait', label: SHOP.super.rarity.toUpperCase() },
    legend: { style: RARITY[SHOP.legend.rarity], icon: 'rod', label: SHOP.legend.rarity.toUpperCase() },
  }
  const out = {}
  for (const id of SHOP_ORDER) {
    out[id] = prepare({ ...look[id], name: SHOP[id].name, desc: SHOP[id].desc, count: null, extra: extra[id].join('\n') })
  }
  return out
}

const pct = (x) => Math.round(x * 100)
const mins = (ms) => `${Math.max(1, Math.ceil(ms / 60000))} menit`

// Gambar !shop: 4 item toko dengan harga dan status kepemilikan member. st = hasil gearStatus()
export function renderShop({ name, st }) {
  const cards = shopCards({ owned: { auto: st.auto, premium: st.premium, legend: st.legend }, stock: { umpan: st.bait, jimat: st.jimat, super: st.super }, shop: st.stock })
  return renderSheet({
    title: 'FISHING SHOP',
    name,
    chips: [`Uang ikan: ${fmtUsd(st.money)}`, `Item dijual: ${SHOP_ORDER.length}`, `Restock: ${restockLabel(st.restockAt)}`],
    sections: [['ITEM DIJUAL', SHOP_ORDER.map((id) => cards[id])]],
    footer: 'Beli: !buy <nama item> | Info: !shopinfo <nama item>',
  })
}

// Gambar !shopinfo <item>: satu kartu detail item dengan harga, status, dan stok. st = hasil gearStatus()
export function renderShopInfo({ name, id, st }) {
  const cards = shopCards({ owned: { auto: st.auto, premium: st.premium, legend: st.legend }, stock: { umpan: st.bait, jimat: st.jimat, super: st.super }, shop: st.stock })
  return renderSheet({
    title: 'ITEM SHOP',
    name,
    chips: [`Uang ikan: ${fmtUsd(st.money)}`, `Harga: ${fmtUsd(SHOP[id].price)}`, `Restock: ${restockLabel(st.restockAt)}`],
    sections: [['DETAIL ITEM', [cards[id]]]],
    footer: `Beli: !buy ${SHOP[id].aliases[0]} | Daftar: !shop`,
  })
}

// Gambar !pancing: perlengkapan, umpan, jimat, dan auto fishing milik member. running = auto sedang berjalan
export function renderGear({ name, st, running }) {
  const cards = []
  const premium = st.premium
  const rods = [prepare({
    style: RARITY.Common, icon: 'rod', name: 'Pancing Biasa', label: 'AWAL', count: null,
    desc: premium ? 'Perlengkapan awal.' : 'Kamu masih memakai perlengkapan awal. Belum ada perlengkapan tambahan.',
    extra: premium ? 'Status: TIDAK DIPAKAI' : 'Status: DIGUNAKAN',
  })]
  if (premium) {
    rods.push(prepare({
      style: RARITY.Epic, icon: 'rod', name: 'Pancing Premium', label: 'EPIC', count: null,
      desc: `Bonus rate +${pct(BOOST.premium)}%. Permanen, tidak mengubah cooldown.`,
      extra: 'Status: DIGUNAKAN',
    }))
  }
  if (st.legend) {
    rods.push(prepare({
      style: RARITY.Legendary, icon: 'rod', name: 'Pancing Legendaris', label: 'LEGENDARY', count: null,
      desc: `Bonus rate +${pct(BOOST.legend)}%. Permanen, tidak mengubah cooldown.`,
      extra: 'Status: DIGUNAKAN',
    }))
  }
  cards.push(['PANCING', rods])

  if (st.super > 0) {
    cards.push(['UMPAN SUPER', [prepare({
      style: RARITY.Epic, icon: 'bait', name: 'Umpan Super', label: 'EPIC', count: st.super,
      desc: `Bonus rate +${pct(BOOST.super)}%. Dipakai dulu sebelum Umpan Gacor, 1 umpan habis tiap memancing.`,
    })]])
  }
  if (st.bait > 0) {
    cards.push(['UMPAN', [prepare({
      style: RARITY.Uncommon, icon: 'bait', name: 'Umpan Gacor', label: 'UNCOMMON', count: st.bait,
      desc: `Bonus rate +${pct(BOOST.umpan)}%. 1 umpan habis tiap memancing, lalu rate kembali normal.`,
    })]])
  }
  if (st.jimatLeft > 0 || st.jimat > 0) {
    cards.push(['JIMAT KEBERUNTUNGAN', [prepare({
      style: RARITY.Rare, icon: 'charm', name: 'Jimat Keberuntungan', label: 'RARE', count: st.jimat,
      desc: `Bonus ${pct(BOOST.jimat - 1)}% peluang ikan Rare ke atas. Aktifkan dengan !use jimat.`,
      extra: st.jimatLeft > 0 ? `Aktif, sisa ${mins(st.jimatLeft)}` : 'Tidak aktif',
    })]])
  }
  if (!st.auto && st.autoBroken) {
    cards.push(['AUTO FISHING', [prepare({
      style: RARITY.Legendary, icon: 'bolt', name: 'Auto Fishing', label: 'PATAH', count: null,
      desc: 'Pancing auto kamu patah. Beli lagi di !shop (!buy auto) untuk memancing otomatis.',
      extra: 'Status: PATAH',
    })]])
  }
  if (st.auto) {
    cards.push(['AUTO FISHING', [prepare({
      style: RARITY.Legendary, icon: 'bolt', name: 'Auto Fishing', label: 'LEGENDARY', count: null,
      desc: 'Memancing otomatis tiap 12 detik. Mulai: !fishauto, berhenti: !fishstop.',
      extra: running ? 'Status: BERJALAN' : 'Status: BERHENTI',
    })]])
  }

  const bonus = pct(st.boost.mult - 1)
  return renderSheet({
    title: 'MY FISHING GEAR',
    name,
    chips: [`Bonus rate: +${bonus}%`, st.jimatLeft > 0 ? `Jimat: ${mins(st.jimatLeft)}` : 'Jimat: tidak aktif', `Umpan: ${st.bait}`, `Uang ikan: ${fmtUsd(st.money)}`],
    sections: cards,
    footer: 'Pakai jimat: !use jimat | Beli perlengkapan: !shop',
  })
}

// Gambar !level: level dan progres menuju level berikutnya. info dari levelInfoFor() di fishing.js
// Item level per 10 level: Lv 1-10 Kail, 11-20 Joran, 21-30 Reel, 31-40 Jaring, 41-50 Tongkat Emas
// Persen dengan satu desimal, supaya bonus kecil (0,4%) tidak terbulat jadi 0
const pct1 = (x) => (Math.round(x * 1000) / 10).toString().replace('.', ',')
const LEVEL_TIERS = [['Kail', 'Common', 'rod'], ['Joran', 'Uncommon', 'rod'], ['Reel', 'Rare', 'bolt'], ['Jaring', 'Epic', 'fish'], ['Tongkat Emas', 'Legendary', 'charm']]

export async function renderLevel({ name, info }) {
  const bonus = pct1(info.level * LEVEL_BONUS)
  const card = prepare({
    style: RARITY.Epic, icon: 'fish', name: `Level ${info.level}`, label: 'LEVEL', count: null,
    desc: `Total ikan ditangkap: ${info.total}`,
    extra: info.max ? 'Level maksimal' : `Menuju level ${info.level + 1}: ${info.next - info.total} ikan lagi`,
  })
  const items = LEVEL_TIERS.map(([nm, rar, icon], t) => {
    const from = t * 10 + 1
    const to = from + 9
    const got = Math.max(0, Math.min(info.level, to) - from + 1)
    return prepare({
      style: RARITY[rar], icon, name: `${nm} Lv ${from}-${to}`, label: rar.toUpperCase(), count: got,
      desc: `Bonus rate +${pct1(got * LEVEL_BONUS)}% dari tingkat ini (+${pct1(LEVEL_BONUS)}% per item).`,
      extra: got >= 10 ? 'Semua item sudah diklaim' : `Diklaim ${got}/10, berikutnya Lv ${from + got}`,
    })
  })
  return renderSheet({
    title: 'FISHING LEVEL',
    name,
    chips: [`Level: ${info.level}/${LEVEL_MAX}`, `Total ikan: ${info.total}`, `Bonus rate: +${bonus}%`],
    sections: [['LEVEL KAMU', [card]], ['ITEM LEVEL', items]],
    footer: 'Naik level dengan menangkap lebih banyak ikan.',
  })
}

// Gambar !fishdex: semua jenis ikan dikelompokkan per rarity (dari tertinggi). Data dari FISH dan RARITIES di fishing.js
export async function renderFishdex({ name }) {
  const sections = RARITIES.slice().reverse().map((r) => [
    r.name.toUpperCase(),
    FISH.filter((f) => f.rarity === r.name).map((f) => prepare({
      style: RARITY[r.name] || RARITY.Common,
      icon: 'fish',
      name: f.name,
      label: r.name.toUpperCase(),
      count: null,
      desc: `Berat ${f.min} – ${f.max} KG`,
      extra: `Harga ${fmtRate(f.perKg)} per KG`,
    })),
  ])
  return renderSheet({
    title: 'FISHDEX',
    name,
    chips: [`Jenis ikan: ${FISH.length}`, `Rarity: ${RARITIES.length}`],
    sections,
    footer: 'Detail: !fishinfo <nama ikan>',
  })
}

// Gambar !fishleaderboard: ranking pemancing dari fishLeaderboardRows() di fishing.js (urutan dan hitungan tidak diubah).
// rows: semua pemain grup yang punya ikan, sudah terurut (pemain tanpa ikan sudah disaring di fishLeaderboardRows).
export function renderLeaderboard({ name, rows }) {
  const cards = rows.map((r, i) => prepare({
    style: RARITY[r.best.rarity] || RARITY.Common,
    icon: 'fish',
    name: r.who,
    label: `${r.species} JENIS`,
    count: null,
    desc: `Ikan terbaik: ${r.best.name} (${r.best.rarity})`,
    extra: [`Total ikan: ${r.total} ekor`, `Total berat: ${r.kg.toFixed(1)} KG`, ...auraLine(r.auras)].join('\n'),
    rank: i + 1,
    aura: r.auras,
  }))
  const totalFish = rows.reduce((s, r) => s + r.total, 0)
  const totalKg = rows.reduce((s, r) => s + r.kg, 0)
  return renderSheet({
    title: 'FISHING LEADERBOARD',
    name,
    chips: [`Pemancing: ${rows.length}`, `Total ikan: ${totalFish}`, `Total berat: ${totalKg.toFixed(1)} KG`],
    sections: cards.length ? [['RANKING', cards]] : [],
    empty: { title: 'Belum ada pemancing', text: 'Ketik !fish untuk mulai memancing.' },
    footer: cards.length ? 'Ranking dihitung ulang dari data terbaru setiap kali dibuka.' : null,
  })
}
