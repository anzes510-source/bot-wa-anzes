// Dunia terbuka (tab Dunia) v10: Phaser 3 + Aset Kenney (Tiny Town & Tiny Farm) + World Atlas + NPC Utility/Q-Learning AI.
// Peta ringkas 128x88 agar cepat dijelajahi, ringan di HP/server, dengan Warung UMKM, Minimap kiri atas baru, GPS, dan batas FPS.
(() => {
const MAP_SCALE = { kecil: 1, sedang: 1.2, besar: 1.4 }
let mapK = 1
try { mapK = MAP_SCALE[localStorage.getItem('mp-map')] || 1 } catch {}
const S = (v) => Math.round(v * mapK)
const TW = S(128), TH = S(88), TS = 16, CH = 8
const T = {
  GRASS: 0, GRASS2: 1, SAND: 2, WATER: 3, SHALLOW: 4, TREE: 5, WALL: 6, PATH: 7,
  PLANK: 8, FLOWER: 9, ROCK: 10, DOOR: 11, ROOF: 12, RIVER: 13, FENCE: 14, DOCK: 15,
  PINE: 16, TGRASS: 17, BUSH: 18, BIRCH: 19, PROP: 20, CLIFF: 21, FALL: 22, SOIL: 23,
  COBBLE: 24, STAND_ROOF: 25, STAND_CTR: 26, PALM: 27,
}
const SOLID = new Set([T.TREE, T.PINE, T.BIRCH, T.PALM, T.BUSH, T.WALL, T.WATER, T.ROCK, T.ROOF, T.RIVER, T.FENCE, T.PROP, T.CLIFF, T.FALL, T.STAND_ROOF, T.STAND_CTR])
const TALL = new Set([T.TREE, T.PINE, T.BIRCH, T.PALM, T.BUSH, T.PROP])
const WATERS = new Set([T.WATER, T.SHALLOW, T.RIVER])
const ANIM = new Set([T.WATER, T.SHALLOW, T.RIVER, T.FALL, T.TGRASS])
const GROUND = new Set([T.GRASS, T.GRASS2, T.FLOWER, T.TGRASS, T.SAND])
const ROADABLE = new Set([T.GRASS, T.GRASS2, T.FLOWER, T.TGRASS, T.SAND, T.TREE, T.PINE, T.BIRCH, T.BUSH, T.PATH])
const ZONES = ['Padang Rumput', 'Desa Tepi Danau', 'Danau Tenang', 'Sungai Jernih', 'Pantai Kampas', 'Hutan Pinus', 'Hutan Tua', 'Kolam Rahasia']
const DIRS = [[0, 1], [-1, 0], [1, 0], [0, -1]] // 0 bawah, 1 kiri, 2 kanan, 3 atas
const WX_NAME = { cerah: 'Cerah', berawan: 'Mendung', hujan: 'Hujan' }
const ROAD = S(44)

const map = new Uint8Array(TW * TH)
const zone = new Uint8Array(TW * TH)
const deco = new Uint8Array(TW * TH)
const prop = new Uint8Array(TW * TH)
const DOORS = [], HOUSES = [], STANDS = [], NPCS = [], FIREFLY = [], ANIMALS = [], LAMPS = [], FLOCK = []
const REMOTES = window.MPRemote ? window.MPRemote.remotes : []
const REMOTE_PAL = ['#e07850', '#70c090', '#d07070', '#b0a0e0', '#e0c060', '#60b0d0', '#c08050', '#90c060']

const inMap = (x, y) => x >= 0 && y >= 0 && x < TW && y < TH
const getT = (x, y) => (inMap(x, y) ? map[y * TW + x] : T.WATER)
const setT = (x, y, v) => { if (inMap(x, y)) map[y * TW + x] = v }
const zoneAt = (x, y) => (inMap(x, y) ? ZONES[zone[y * TW + x]] : ZONES[2])
const ell = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
const riverX = (y) => S(68) + Math.round(2 * Math.sin(y / 8))
const hv = (x, y, s = 0) => {
  let h = Math.imul(x + 1013 * s + 17, 374761393) ^ Math.imul(y + 7 * s + 3, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const patch = (x, y, s, k) => {
  const gx = x / k, gy = y / k, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy
  const a = hv(ix, iy, s), b = hv(ix + 1, iy, s), c = hv(ix, iy + 1, s), d = hv(ix + 1, iy + 1, s)
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
const pos = (h, n, k = 0) => ((((h + k * 0.137) * 1009) % 1) * n) | 0
const openAt = (x, y) => { const t = getT(x, y); return !SOLID.has(t) && !WATERS.has(t) }
const nbr = (x, y, f) => DIRS.some(([dx, dy]) => f(x + dx, y + dy))

// Rumah warga yang jelas bentuknya: atap miring rapi, dinding bersih, pintu tengah
function house(x, y, w, h, name, roofStyle = 0) {
  for (let i = 0; i < w; i++) { setT(x + i, y, T.ROOF); setT(x + i, y + 1, T.ROOF) }
  for (let j = 2; j < h; j++) for (let i = 0; i < w; i++) setT(x + i, y + j, T.WALL)
  const dx = x + Math.floor(w / 2), dy = y + h - 1
  setT(dx, dy, T.DOOR)
  DOORS.push({ x: dx, y: dy, name, shop: false })
  HOUSES.push({ x, y, w, h, dx, dy, name, roofStyle })
}

// Stand UMKM Warung Ikan: tenda merah putih (baris atas) + meja display ikan & umpan (baris bawah), terbuka dan bisa didekati dari seluruh depan
function shopStand(x, y, w, name) {
  for (let i = 0; i < w; i++) {
    setT(x + i, y, T.STAND_ROOF)
    setT(x + i, y + 1, T.STAND_CTR)
    setT(x + i, y + 2, T.COBBLE) // teras depan warung
  }
  const cx = x + Math.floor(w / 2)
  DOORS.push({ x: cx, y: y + 1, x0: x, x1: x + w - 1, name, shop: true })
  STANDS.push({ x, y, w, name })
  LAMPS.push({ x: x - 1, y: y + 1 })
  LAMPS.push({ x: x + w, y: y + 1 })
}

function road(x, y) {
  if (!inMap(x, y) || !ROADABLE.has(getT(x, y))) return
  setT(x, y, T.PATH); prop[y * TW + x] = 0
}
function put(x, y, kind, force) {
  if (!inMap(x, y)) return
  const t = getT(x, y)
  if (!force && !GROUND.has(t)) return
  if (force && (WATERS.has(t) || t === T.FALL || t === T.CLIFF)) return
  setT(x, y, T.PROP); prop[y * TW + x] = kind
  if (kind === 2) LAMPS.push({ x, y })
}
function fence(x0, y0, x1, y1, gate) {
  for (let x = x0; x <= x1; x++) { setT(x, y0, T.FENCE); setT(x, y1, T.FENCE) }
  for (let y = y0; y <= y1; y++) { setT(x0, y, T.FENCE); setT(x1, y, T.FENCE) }
  if (gate) setT(gate[0], gate[1], T.PATH)
}
function soil(x0, y0, x1, y1) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) setT(x, y, T.SOIL) }
function freeNear(x, y) {
  for (let r = 0; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const a = x + dx, b = y + dy
    if (openAt(a, b) && getT(a, b) !== T.DOOR && !prop[b * TW + a]) return [a, b]
  }
  return [x, y]
}
function spawn(kind, n, cx, cy, rad, mode) {
  let k = 0
  for (let tries = 0; k < n && tries < n * 60; tries++) {
    const x = cx + (hv(tries, k, cx) * 2 - 1) * rad, y = cy + (hv(k, tries, cy + 9) * 2 - 1) * rad
    const tx = Math.floor(x), ty = Math.floor(y)
    if (!inMap(tx, ty)) continue
    const t = getT(tx, ty)
    const ok = mode === 2 || (mode === 1 ? (t === T.WATER || t === T.RIVER) : openAt(tx, ty))
    if (!ok) continue
    ANIMALS.push({ kind, mode, rad, hx: x, hy: y, x, y, tx: undefined, ty: undefined, wait: hv(tries, k, 21) * 2000, ph: hv(k, tries, 22) * 6.28, dir: 0, moving: false, t: 0 })
    k++
  }
}

// ---------- GENERATE PETA RINGKAS 128x88 ----------
function gen() {
  // 1. Dasar rumput & bunga
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    let v = patch(x, y, 1, 7) > 0.56 ? T.GRASS2 : T.GRASS
    if (patch(x, y, 2, 5) > 0.66 && hv(x, y, 4) < 0.16) v = T.FLOWER
    else if (v === T.GRASS && patch(x, y, 3, 5) > 0.64) v = T.TGRASS
    setT(x, y, v)
  }
  // 2. Zona
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const i = y * TW + x
    if (ell(x, y, S(84), S(70), 7, 6) <= 1.25) zone[i] = 7          // Kolam Rahasia
    else if (x >= S(96)) { zone[i] = 4; setT(x, y, T.SAND) }        // Pantai Kampas
    else if (ell(x, y, S(30), S(30), 13, 9) <= 1.2) zone[i] = 2     // Danau Tenang
    else if (x >= S(26) && x < S(64) && y >= S(34) && y < S(58)) zone[i] = 1 // Desa Tepi Danau
    else if (x < S(36) && y < S(22)) zone[i] = 5                    // Hutan Pinus
    else if (x >= S(74) && x < S(96) && y < S(32)) zone[i] = 6      // Hutan Tua Utara
    else if (x < S(42) && y >= S(62)) zone[i] = 6                   // Hutan Tua Selatan
    else zone[i] = 0
  }
  // 3. Perairan: Danau, Laut Pantai, Kolam Rahasia (dilingkari batu retak)
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const d = ell(x, y, S(30), S(30), 11, 7.5)
    if (d <= 0.78) setT(x, y, T.WATER)
    else if (d <= 1.0) setT(x, y, T.SHALLOW)
    else if (d <= 1.22 && GROUND.has(getT(x, y))) setT(x, y, T.SAND)

    if (x >= S(112)) setT(x, y, T.WATER)
    else if (x >= S(109)) setT(x, y, T.SHALLOW)

    const p = ell(x, y, S(84), S(70), 5.2, 4.2)
    if (p <= 0.55) setT(x, y, T.WATER)
    else if (p <= 1.1) setT(x, y, T.ROCK)
  }
  // Air terjun utara sungai
  for (let y = S(11); y <= S(14); y++) for (let x = S(79); x <= S(89); x++) setT(x, y, T.CLIFF)
  for (let x = S(79); x <= S(89); x++) setT(x, S(15), T.ROCK)
  for (let y = S(15); y <= S(16); y++) for (let x = S(83); x <= S(85); x++) setT(x, y, T.FALL)
  for (let y = S(17); y <= S(22); y++) for (let x = S(79); x <= S(89); x++) {
    const e = ell(x, y, S(84), S(19), 4.5, 2.5)
    if (e <= 0.95) setT(x, y, T.WATER)
    else if (e <= 1.2) setT(x, y, T.SHALLOW)
  }
  // 4. Vegetasi per zona
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const g = getT(x, y), z = zone[y * TW + x]
    if (g !== T.GRASS && g !== T.GRASS2 && g !== T.FLOWER && g !== T.TGRASS && g !== T.SAND) continue
    const r = hv(x, y, 5), pt = patch(x, y, 7, 8)
    if (z === 4 && g === T.SAND && x < S(106)) { if (r < 0.025) setT(x, y, T.PALM) }
    else if (z === 5) { if (pt < 0.68 && r < 0.55) setT(x, y, T.PINE); else if (r < 0.015) setT(x, y, T.ROCK) }
    else if (z === 6) { if (patch(x, y, 8, 9) > 0.5 && r < 0.28) setT(x, y, T.BIRCH); else if (pt < 0.68 && r < 0.36) setT(x, y, T.TREE) }
    else if (z === 0) { if (r < 0.018) setT(x, y, T.TREE); else if (patch(x, y, 9, 6) > 0.65 && r < 0.22) setT(x, y, T.BUSH) }
    else if (z === 2 || z === 7) { if (r < 0.05 && g !== T.SAND) setT(x, y, T.BUSH) }
  }
  // 5. Sungai Jernih utara -> selatan
  for (let y = 0; y < TH; y++) {
    const c = riverX(y)
    for (let x = c - 1; x <= c + 1; x++) { setT(x, y, T.RIVER); zone[y * TW + x] = 3 }
  }
  // 6. Desa Tepi Danau: Warung UMKM Toko Ikan (jelas & terbuka) + 3 Rumah Warga + Pos UMKM Pantai
  shopStand(S(44), S(39), 5, 'Warung Toko Ikan')
  house(S(52), S(36), 5, 4, 'Rumah Pak Ruli', 0)
  house(S(59), S(36), 5, 4, 'Rumah Bu Sari', 1)
  house(S(46), S(48), 5, 4, 'Rumah Kakek Tono', 0)
  house(S(54), S(48), 5, 4, 'Rumah Pak Dodo', 1)
  shopStand(S(100), S(39), 4, 'Stand UMKM Pantai')

  // 7. Jalan utama & cabang
  for (let x = S(10); x < S(110); x++) for (const y of [ROAD, ROAD + 1]) road(x, y)
  for (let y = S(36); y < ROAD; y++) for (const x of [S(30), S(31)]) road(x, y)      // ke dermaga danau
  for (let y = S(22); y < ROAD; y++) for (const x of [S(84), S(85)]) road(x, y)      // ke air terjun
  for (let y = ROAD + 2; y < S(65); y++) for (const x of [S(84), S(85)]) road(x, y)  // ke kolam rahasia
  for (const d of DOORS) {
    if (d.y < ROAD) for (let y = d.y + 1; y < ROAD; y++) road(d.x, y)
    else for (let y = ROAD + 2; y < d.y; y++) road(d.x, y)
  }
  // Jembatan kayu di sungai & dermaga di danau + pantai
  const ca = riverX(ROAD), cb = riverX(ROAD + 1)
  for (let x = Math.min(ca, cb) - 1; x <= Math.max(ca, cb) + 1; x++) for (const y of [ROAD, ROAD + 1]) setT(x, y, T.PLANK)
  for (let x = S(107); x <= S(116); x++) for (const y of [ROAD, ROAD + 1]) setT(x, y, T.DOCK)
  for (let y = S(35); y <= S(39); y++) for (const x of [S(30), S(31)]) setT(x, y, T.DOCK)

  // 8. Alun-alun sumur, kebun sayur (pakai aset Tiny Farm!), dan lampu jalan
  for (let y = S(41); y <= S(43); y++) for (let x = S(44); x <= S(50); x++) if (GROUND.has(getT(x, y))) setT(x, y, T.COBBLE)
  fence(S(34), S(47), S(42), S(54), [S(38), S(47)])
  soil(S(35), S(48), S(41), S(53))
  put(S(50), S(42), 1, true) // sumur desa
  for (const [lx, ly] of [[32, 43], [43, 43], [52, 43], [63, 43], [74, 43], [98, 43], [83, 64], [29, 39]]) put(S(lx), S(ly), 2, true)
  for (const [bx, by] of [[42, 46], [51, 46], [60, 46]]) put(S(bx), S(by), 3, true) // bangku
  put(S(43), S(40), 7, true) // tong warung
  put(S(49), S(40), 8, true) // peti kayu warung
  put(S(43), S(47), 9, true) // jerami kebun
  put(S(33), S(43), 6, true) // papan petunjuk
  put(S(105), S(41), 11, true) // payung pantai
  put(S(104), S(48), 11, true) // payung pantai 2
  put(S(33), S(36), 12, true)  // perahu kayu tepi danau

  // 9. Dekorasi kecil (tanaman kebun Tiny Farm, jamur, bunga, kerang, teratai, alang-alang)
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const i = y * TW + x, t = getT(x, y), z = zone[i], h = hv(x, y, 13), g = hv(x, y, 14)
    if (t === T.SOIL) { if (h < 0.72) deco[i] = 13 + ((g * 6) | 0); continue } // 6 jenis tanaman panen
    if (t === T.SAND) { if (h < 0.035) deco[i] = 10; continue }
    if (WATERS.has(t) || t === T.FALL) {
      if (t === T.SHALLOW && h < 0.25 && nbr(x, y, (a, b) => openAt(a, b))) deco[i] = 12
      else if (t === T.WATER && h < 0.045 && nbr(x, y, (a, b) => openAt(a, b))) deco[i] = g < 0.5 ? 11 : 20
      continue
    }
    if (!GROUND.has(t)) continue
    if (h < 0.35 && nbr(x, y, (a, b) => getT(a, b) === T.RIVER)) { deco[i] = 12; continue }
    if (z === 5 || z === 6) { if (h < 0.06) deco[i] = 1 + ((g * 2) | 0); else if (h < 0.12) deco[i] = 4 }
    else if (z === 1 || z === 0) { if (h < 0.12) deco[i] = 5 + ((g * 3) | 0); else if (h < 0.18) deco[i] = 9 }
  }

  // 10. NPC warga desa (jadwal & otak AI/ML di npc-brain.js)
  const NPC_DEF = [
    { name: 'Pak Ruli', idx: 0, color: '#e0a040', work: 'rake', homeIdx: 0,
      spots: { work: [48, 42], social: [47, 43], shop: [45, 42], stroll: [55, 45] },
      lines: ['Selamat datang di Desa Tepi Danau! Warung UMKM Toko Ikan ada di tenda merah putih ini.', 'Pakai tombol GPS di atas kalau mau langsung dituntun ke Warung, Danau, atau Kolam Rahasia!'] },
    { name: 'Bu Sari', idx: 1, color: '#c060c0', work: 'water', homeIdx: 1,
      spots: { work: [38, 50], social: [49, 43], shop: [47, 42], stroll: [42, 45] },
      lines: ['Sayuran di kebun tumbuh subur kalau habis hujan, Nak.', 'Kalau mau belanja umpan atau pancing, tinggal dekati meja Warung UMKM lalu tekan AKSI!'] },
    { name: 'Kiki', idx: 2, color: '#40c0e0', work: 'guard', homeIdx: 1,
      spots: { work: [106, 44], social: [102, 42], shop: [101, 42], stroll: [104, 47] },
      lines: ['Ombak Pantai Kampas lagi mantap banget hari ini!', 'Kalau hujan, coba lempar kail di ujung dermaga—katanya Hiu Hantu Cokro suka lewat!'] },
    { name: 'Pak Dodo', idx: 3, color: '#8fbf5a', work: 'fish', homeIdx: 3,
      spots: { work: [66, 48], social: [51, 45], shop: [46, 42], stroll: [64, 44] },
      lines: ['Sungai Jernih ini cocok buat Lele, Patin, dan Naga Banyu saat hujan.', 'Aku selalu pulang ke rumah sebelum malam biar tidak masuk angin.'] },
    { name: 'Kakek Tono', idx: 4, color: '#b0b0c8', work: 'none', homeIdx: 2,
      spots: { work: [31, 40], social: [49, 45], shop: [48, 42], stroll: [44, 46] },
      lines: ['Kolam Rahasia di tenggara dijaga batu lumut retak. Pecahkan dengan tombol AKSI.', 'Tiap perairan cuma menyimpan 1–2 jenis ikan Secret yang sangat langka.'] },
  ]
  const homes = DOORS.filter((d) => !d.shop)
  for (const d of NPC_DEF) {
    const hd = homes[d.homeIdx % homes.length] || homes[0]
    d.home = hd ? freeNear(hd.x, hd.y + 1) : [S(48), S(45)]
    const fixedSpots = {}
    for (const [k, [sx, sy]] of Object.entries(d.spots)) fixedSpots[k] = freeNear(S(sx), S(sy))
    d.spots = fixedSpots
    const s0 = d.spots.work
    Object.assign(d, {
      x: s0[0] + 0.5, y: s0[1] + 0.5, gx: s0[0] + 0.5, gy: s0[1] + 0.5,
      state: 'work', nextThink: 0, wait: 1500, dir: 0, walk: 0, moving: false, act: false, stuck: 0, tx: undefined, ty: undefined,
      brain: window.NPCBrain ? window.NPCBrain.initBrain(d) : null,
    })
    if (d.work === 'fish') {
      for (let fx = s0[0]; fx < TW; fx++) if (WATERS.has(getT(fx, s0[1]))) { d.fx = fx + 0.5; d.fy = s0[1] + 0.5; break }
    }
    NPCS.push(d)
  }

  // 11. Hewan hidup: ayam, domba, sapi (Tiny Farm), bebek, ikan, kelinci, burung, kupu-kupu (World Atlas)
  spawn('bebek', 4, S(30), S(30), 6, 1)
  spawn('ikan', 8, S(30), S(30), 8, 1)
  spawn('ikan', 4, S(68), S(48), 4, 1)
  spawn('ikan', 5, S(116), S(44), 6, 1)
  spawn('ayam', 5, S(48), S(46), 5, 0)
  spawn('domba', 3, S(36), S(56), 5, 0)
  spawn('sapi', 2, S(56), S(56), 5, 0)
  spawn('kelinci', 5, S(24), S(48), 8, 0)
  spawn('kelinci', 4, S(84), S(60), 6, 0)
  spawn('burung', 6, S(22), S(20), 10, 0)
  spawn('kupu', 10, S(54), S(42), 28, 2)
  for (let i = 0; i < 40; i++) FIREFLY.push({ x: 4 + hv(i, 1, 30) * (TW - 8), y: 4 + hv(i, 2, 31) * (TH - 8), p: hv(i, 3, 32) * 6 })
  FLOCK.push({ y: S(20), sp: 18, off: 0 }, { y: S(34), sp: 14, off: 260 })
}
gen()

// ---------- ASET GAMBAR: Tiny Town (16px + 1px gap), Tiny Farm (16px), World Atlas (16px) ----------
const TOWN = new Image(), FARM = new Image(), ATLAS = new Image()
TOWN.src = '/assets/tiny-town.png?v=revamp1'
FARM.src = '/assets/tiny-farm.png?v=revamp1'
ATLAS.src = '/assets/world-atlas.png?v=revamp1'
let TOWN_OK = false, FARM_OK = false, ATLAS_OK = false
TOWN.onload = () => { TOWN_OK = true; resetChunks() }
FARM.onload = () => { FARM_OK = true; resetChunks() }
ATLAS.onload = () => { ATLAS_OK = true; resetChunks(); rebuildAtlasTextures() }

const MINI_C = {
  0: '#5ea84c', 1: '#529c40', 2: '#ebd58e', 3: '#2b72b8', 4: '#52aeda', 5: '#2d7a3c',
  6: '#e8c9a0', 7: '#c49a62', 8: '#9e6c3e', 9: '#72ba58', 10: '#7b808e', 11: '#5a3216',
  12: '#b8463a', 13: '#388ccc', 14: '#8a5a2b', 15: '#9c6a3c', 16: '#1f5c36', 17: '#65ad50',
  18: '#327a3c', 19: '#92cc5a', 20: '#7a4e26', 21: '#4a4d5a', 22: '#64b4e6', 23: '#7a5230',
  24: '#9e9b92', 25: '#dc3e36', 26: '#d49a52', 27: '#4ea84e',
}

// ---------- MINIMAP BARU (Kiri Atas, Diperbesar, Lacak Karakter + NPC + Jalur GPS) ----------
const mmBase = document.createElement('canvas')
mmBase.width = TW; mmBase.height = TH
const mmBaseCx = mmBase.getContext('2d')
function buildMinimapBase() {
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    mmBaseCx.fillStyle = MINI_C[getT(x, y)] || '#000'
    mmBaseCx.fillRect(x, y, 1, 1)
  }
}
buildMinimapBase()

const minimapWrap = document.getElementById('minimapWrap')
const minimapCv = document.getElementById('minimapCv')
const minimapCx = minimapCv ? minimapCv.getContext('2d') : null
const miniZoneEl = document.getElementById('miniZone')
const miniClockEl = document.getElementById('miniClock')
const miniLegendEl = document.getElementById('miniLegend')
const miniCloseBtn = document.getElementById('miniClose')
let miniExpanded = false

function setMiniExpanded(on) {
  miniExpanded = !!on
  if (!minimapWrap) return
  minimapWrap.classList.toggle('expanded', miniExpanded)
  if (miniLegendEl) miniLegendEl.classList.toggle('hidden', !miniExpanded)
}
if (minimapWrap) {
  minimapWrap.addEventListener('click', (e) => {
    if (e.target === miniCloseBtn) { setMiniExpanded(false); return }
    if (!miniExpanded) { setMiniExpanded(true); return }
    // Ketuk di peta besar -> pasang pin GPS kustom di titik tersebut!
    const r = minimapCv.getBoundingClientRect()
    const mx = (e.clientX - r.left) / r.width
    const my = (e.clientY - r.top) / r.height
    if (mx >= 0 && mx <= 1 && my >= 0 && my <= 1) {
      const tx = Math.max(1, Math.min(TW - 2, Math.round(mx * TW)))
      const ty = Math.max(1, Math.min(TH - 2, Math.round(my * TH)))
      if (typeof window.setWorldGoal === 'function') {
        window.setWorldGoal({ id: 'custom', name: zoneAt(tx, ty), point: [tx + 0.5, ty + 0.5] })
      }
      setMiniExpanded(false)
    }
  })
}

function drawNewMinimap(hr) {
  if (!minimapCx || !minimapWrap) return
  minimapWrap.style.display = hudCfg.mini ? '' : 'none'
  if (!hudCfg.mini) return
  const mw = minimapCv.width, mh = minimapCv.height
  minimapCx.imageSmoothingEnabled = false
  minimapCx.clearRect(0, 0, mw, mh)
  minimapCx.drawImage(mmBase, 0, 0, TW, TH, 0, 0, mw, mh)

  const sx = mw / TW, sy = mh / TH
  // Ikon Warung UMKM (oranye terang)
  for (const st of STANDS) {
    const x = (st.x + st.w / 2) * sx, y = (st.y + 1) * sy
    minimapCx.fillStyle = '#ff944d'
    minimapCx.fillRect(x - 3, y - 3, 6, 6)
    minimapCx.strokeStyle = '#fff'
    minimapCx.lineWidth = 1
    minimapCx.strokeRect(x - 3, y - 3, 6, 6)
  }
  // Garis jalur GPS & pin tujuan berkedip
  const goal = window.WorldGoal
  const px = P.x * sx, py = P.y * sy
  if (goal && goal.point) {
    const gx = goal.point[0] * sx, gy = goal.point[1] * sy
    minimapCx.save()
    minimapCx.strokeStyle = '#ffd84d'
    minimapCx.lineWidth = 1.6
    minimapCx.setLineDash([4, 3])
    minimapCx.beginPath()
    minimapCx.moveTo(px, py)
    minimapCx.lineTo(gx, gy)
    minimapCx.stroke()
    minimapCx.restore()

    const pulse = 3.5 + Math.sin(tAll / 180) * 1.5
    minimapCx.fillStyle = 'rgba(255, 95, 95, 0.35)'
    minimapCx.beginPath(); minimapCx.arc(gx, gy, pulse + 2, 0, Math.PI * 2); minimapCx.fill()
    minimapCx.fillStyle = '#ff4d4d'
    minimapCx.beginPath(); minimapCx.arc(gx, gy, 3, 0, Math.PI * 2); minimapCx.fill()
    minimapCx.fillStyle = '#ffffff'
    minimapCx.fillRect(gx - 1, gy - 1, 2, 2)
  }
  // Titik NPC (kuning aktif, biru lembut saat istirahat di rumah)
  for (const n of NPCS) {
    minimapCx.fillStyle = n.state === 'home' ? '#8ab4f8' : '#ffe36b'
    minimapCx.fillRect(n.x * sx - 1.5, n.y * sy - 1.5, 3, 3)
  }
  // Pemain lain multiplayer
  for (const r of REMOTES) {
    if (r.x === undefined) continue
    minimapCx.fillStyle = '#7ee8fa'
    minimapCx.fillRect(r.x * sx - 1.5, r.y * sy - 1.5, 3, 3)
  }
  // Penanda pemain + panah arah hadap
  const [dx, dy] = DIRS[P.dir] || [0, 1]
  minimapCx.fillStyle = '#0a0a14'
  minimapCx.beginPath(); minimapCx.arc(px, py, 4, 0, Math.PI * 2); minimapCx.fill()
  minimapCx.fillStyle = '#ffffff'
  minimapCx.beginPath(); minimapCx.arc(px, py, 2.7, 0, Math.PI * 2); minimapCx.fill()
  minimapCx.strokeStyle = '#ffd84d'
  minimapCx.lineWidth = 1.6
  minimapCx.beginPath(); minimapCx.moveTo(px, py); minimapCx.lineTo(px + dx * 6, py + dy * 6); minimapCx.stroke()

  if (miniZoneEl) miniZoneEl.textContent = zoneAt(Math.floor(P.x), Math.floor(P.y))
  if (miniClockEl) {
    const hh = Math.floor(hr), mm = Math.floor((hr - hh) * 60)
    miniClockEl.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
  }
}

// ---------- RENDER CHUNK & ASET 2D ----------
let G = null
const rect = (c, x, y, w, h, a) => { G.fillStyle(parseInt(c.slice(1), 16), a ?? 1); G.fillRect(x, y, w, h) }
const cgShim = (ctx) => ({
  fillStyle(c, a) { ctx.fillStyle = '#' + c.toString(16).padStart(6, '0'); ctx.globalAlpha = a },
  fillRect(x, y, w, h) { ctx.fillRect(x, y, w, h) },
  drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) { ctx.globalAlpha = 1; ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) },
})
const blit = (img, r, c, px, py, gap) => {
  if (!G.drawImage) return false
  G.drawImage(img, c * (16 + gap), r * (16 + gap), 16, 16, px, py, 16, 16)
  return true
}
const town = (r, c, px, py) => TOWN_OK && blit(TOWN, r, c, px, py, 1)
const farm = (r, c, px, py) => FARM_OK && blit(FARM, r, c, px, py, 0)
const atlas = (r, c, px, py) => ATLAS_OK && blit(ATLAS, r, c, px, py, 0)
const windAt = (x, y) => Math.sin(tAll / 900 + x * 0.45 + y * 0.2) * 0.6 + Math.sin(tAll / 2300 - x * 0.1) * 0.4

function grassBase(px, py, h, alt) {
  rect(alt ? '#529c40' : '#5ea84c', px, py, TS, TS)
  rect(h < 0.5 ? '#6bb85a' : '#4a9038', px + pos(h, 11, 1) + 2, py + pos(h, 11, 3) + 2, 3, 2)
}

function drawGround(t, x, y, px, py) {
  const h = hv(x, y, 6)
  if (t === T.GRASS || t === T.GRASS2 || t === T.TGRASS) {
    if (!town(0, h < 0.25 ? 1 : 0, px, py)) grassBase(px, py, h, t === T.GRASS2)
  } else if (t === T.FLOWER) {
    if (!town(0, 2, px, py)) grassBase(px, py, h, false)
  } else if (t === T.SAND) {
    if (!town(2, 1, px, py)) rect('#ebd58e', px, py, TS, TS)
    rect('#f5e8b6', px + pos(h, 12, 2) + 2, py + pos(h, 12, 4) + 2, 2, 1, 0.45)
  } else if (t === T.WATER) {
    if (!atlas(0, 0, px, py)) rect('#2b72b8', px, py, TS, TS)
  } else if (t === T.SHALLOW) {
    if (!atlas(0, 3, px, py)) rect('#52aeda', px, py, TS, TS)
  } else if (t === T.RIVER) {
    if (!atlas(0, 6, px, py)) rect('#388ccc', px, py, TS, TS)
  } else if (t === T.FALL) {
    if (!atlas(0, 9, px, py)) rect('#64b4e6', px, py, TS, TS)
  } else if (t === T.PATH) {
    // Gunakan autotile tepi jalan berumput dari Tiny Town agar jalan terlihat alami
    const nG = GROUND.has(getT(x, y - 1)), sG = GROUND.has(getT(x, y + 1))
    const wG = GROUND.has(getT(x - 1, y)), eG = GROUND.has(getT(x + 1, y))
    let r = 2, c = 1
    if (nG && wG) { r = 1; c = 0 } else if (nG && eG) { r = 1; c = 2 }
    else if (sG && wG) { r = 3; c = 0 } else if (sG && eG) { r = 3; c = 2 }
    else if (nG) { r = 1; c = 1 } else if (sG) { r = 3; c = 1 }
    else if (wG) { r = 2; c = 0 } else if (eG) { r = 2; c = 2 }
    if (!town(r, c, px, py)) rect('#c49a62', px, py, TS, TS)
  } else if (t === T.COBBLE) {
    if (!town(3, 6, px, py)) rect('#9e9b92', px, py, TS, TS)
  } else if (t === T.PLANK || t === T.DOCK) {
    if (!atlas(1, 7, px, py)) rect('#9c6a3c', px, py, TS, TS)
  } else if (t === T.WALL) {
    // Jendela hanya di baris bawah-tengah yang rapi (bukan acak di semua tempat)
    const below = getT(x, y + 1)
    const isBottom = below !== T.WALL && below !== T.DOOR
    const leftW = getT(x - 1, y) === T.WALL || getT(x - 1, y) === T.DOOR
    const rightW = getT(x + 1, y) === T.WALL || getT(x + 1, y) === T.DOOR
    const houseObj = HOUSES.find(ho => x >= ho.x && x < ho.x + ho.w && y >= ho.y && y < ho.y + ho.h)
    const stoneStyle = houseObj && houseObj.roofStyle === 1
    const colBase = stoneStyle ? 4 : 0
    if (isBottom && leftW && rightW && (x % 2 === 1)) {
      if (!town(7, colBase, px, py)) rect('#e8c9a0', px, py, TS, TS)
    } else if (!leftW) {
      if (!town(6, colBase, px, py)) rect('#e8c9a0', px, py, TS, TS)
    } else if (!rightW) {
      if (!town(6, colBase + 3, px, py)) rect('#e8c9a0', px, py, TS, TS)
    } else {
      if (!town(6, colBase + 1, px, py)) rect('#e8c9a0', px, py, TS, TS)
    }
  } else if (t === T.ROOF) {
    const houseObj = HOUSES.find(ho => x >= ho.x && x < ho.x + ho.w && y >= ho.y && y < ho.y + ho.h)
    const blueRoof = houseObj && houseObj.roofStyle === 1
    const colBase = blueRoof ? 0 : 4
    const top = getT(x, y - 1) !== T.ROOF
    const left = getT(x - 1, y) !== T.ROOF
    const right = getT(x + 1, y) !== T.ROOF
    const r = top ? 4 : 5
    const c = left ? colBase : (right ? colBase + 2 : colBase + 1)
    if (!town(r, c, px, py)) rect(blueRoof ? '#4e688a' : '#b8463a', px, py, TS, TS)
  } else if (t === T.DOOR) {
    const houseObj = HOUSES.find(ho => x >= ho.x && x < ho.x + ho.w && y >= ho.y && y < ho.y + ho.h)
    const colBase = houseObj && houseObj.roofStyle === 1 ? 5 : 1
    if (!town(7, colBase, px, py)) rect('#5a3216', px, py, TS, TS)
  } else if (t === T.STAND_ROOF) {
    town(3, 6, px, py) // alas batu alun-alun
    const left = getT(x - 1, y) !== T.STAND_ROOF
    const right = getT(x + 1, y) !== T.STAND_ROOF
    const col = left ? 0 : (right ? 2 : 1)
    if (!atlas(1, col, px, py)) rect('#dc3e36', px, py, TS, TS)
  } else if (t === T.STAND_CTR) {
    town(3, 6, px, py)
    const left = getT(x - 1, y) !== T.STAND_CTR
    const right = getT(x + 1, y) !== T.STAND_CTR
    const col = left ? 3 : (right ? 5 : 4)
    if (!atlas(1, col, px, py)) rect('#d49a52', px, py, TS, TS)
  } else if (t === T.FENCE) {
    if (!town(0, 0, px, py)) grassBase(px, py, h, false)
    const vFence = getT(x, y - 1) === T.FENCE || getT(x, y + 1) === T.FENCE
    if (!town(vFence ? 4 : 6, vFence ? 11 : 9, px, py)) rect('#8a5a2b', px + 2, py + 4, 12, 8)
  } else if (t === T.ROCK) {
    if (!town(0, 0, px, py)) grassBase(px, py, h, false)
    if (!atlas(1, 9, px, py)) rect('#7b808e', px + 2, py + 2, 12, 12)
  } else if (t === T.CLIFF) {
    if (!town(10, 6, px, py)) rect('#4a4d5a', px, py, TS, TS)
  } else if (t === T.SOIL) {
    if (!farm(0, 0, px, py)) rect('#7a5230', px, py, TS, TS)
  } else if (TALL.has(t)) {
    const bgSand = zone[y * TW + x] === 4
    if (bgSand) town(2, 1, px, py)
    else if (!town(0, h < 0.35 ? 1 : 0, px, py)) grassBase(px, py, h, false)
    if (t !== T.PROP) rect('#0b3a1a', px + 2, py + 12, 12, 3, 0.22)
  } else grassBase(px, py, h, false)
}

function drawDeco(d, px, py, h) {
  if (d === 1 || d === 2) { if (!town(2, 5, px, py)) rect('#d9473a', px + 5, py + 8, 5, 4) }
  else if (d === 5 || d === 6 || d === 7) { town(0, 2, px, py) }
  else if (d === 9) { rect('#3f8a36', px + 5, py + 9, 1, 4); rect('#3f8a36', px + 9, py + 8, 1, 5) }
  else if (d === 10) { rect('#fff0e0', px + 6, py + 10, 4, 2); rect('#f0a0b0', px + 7, py + 10, 2, 1) }
  else if (d === 11) { atlas(2, 1, px, py) } // daun teratai
  else if (d === 20) { atlas(2, 2, px, py) } // bunga teratai
  else if (d === 13) { farm(0, 6, px, py) } // wortel (Tiny Farm)
  else if (d === 14) { farm(1, 6, px, py) } // lobak ungu
  else if (d === 15) { farm(2, 6, px, py) } // jagung
  else if (d === 16) { farm(3, 6, px, py) } // tomat
  else if (d === 17) { farm(4, 6, px, py) } // selada
  else if (d === 18) { farm(6, 11, px, py) } // bunga matahari
}

// ---------- SPRITE PHASER UNTUK OBJEK & KARAKTER BERGERAK ----------
const spritePool = []
let spriteIdx = 0
function ensureTex(key, img, sx, sy, sw = 16, sh = 16) {
  if (!scn || scn.textures.exists(key)) return true
  const c = document.createElement('canvas')
  c.width = sw; c.height = sh
  const g = c.getContext('2d')
  g.imageSmoothingEnabled = false
  g.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh)
  scn.textures.addCanvas(key, c)
  return true
}
function rebuildAtlasTextures() {
  if (!scn || !ATLAS_OK) return
  for (let d = 0; d < 4; d++) for (let s = 0; s < 2; s++) ensureTex(`pl_${d}_${s}`, ATLAS, (d * 2 + s) * 16, 3 * 16)
  for (let i = 0; i < 5; i++) for (let s = 0; s < 2; s++) ensureTex(`npc_${i}_${s}`, ATLAS, (i * 2 + s) * 16, 4 * 16)
  ensureTex('an_bebek_0', ATLAS, 0, 5 * 16); ensureTex('an_bebek_1', ATLAS, 16, 5 * 16)
  ensureTex('an_ikan_0', ATLAS, 32, 5 * 16); ensureTex('an_ikan_1', ATLAS, 48, 5 * 16)
  ensureTex('an_kelinci_0', ATLAS, 64, 5 * 16); ensureTex('an_kelinci_1', ATLAS, 80, 5 * 16)
  ensureTex('an_burung_0', ATLAS, 96, 5 * 16); ensureTex('an_burung_1', ATLAS, 112, 5 * 16)
  ensureTex('an_kupu_0', ATLAS, 128, 5 * 16); ensureTex('an_kupu_1', ATLAS, 144, 5 * 16)
  ensureTex('tr_oak', ATLAS, 5 * 16, 2 * 16)
  ensureTex('tr_pine', ATLAS, 6 * 16, 2 * 16)
  ensureTex('tr_birch', ATLAS, 7 * 16, 2 * 16)
  ensureTex('tr_palm', ATLAS, 0, 2 * 16)
  ensureTex('pr_lamp', ATLAS, 8 * 16, 1 * 16)
  ensureTex('pr_boat', ATLAS, 10 * 16, 1 * 16)
  ensureTex('pr_umb', ATLAS, 11 * 16, 1 * 16)
  ensureTex('pr_sign', ATLAS, 6 * 16, 1 * 16)
}
function ensureFarmAnimalTex() {
  if (!scn || !FARM_OK) return
  ensureTex('an_ayam_0', FARM, 2 * 16, 10 * 16)
  ensureTex('an_domba_0', FARM, 0 * 16, 10 * 16)
  ensureTex('an_sapi_0', FARM, 1 * 16, 10 * 16)
  ensureTex('pr_barrel', FARM, 1 * 16, 7 * 16)
  ensureTex('pr_hay', FARM, 0 * 16, 8 * 16)
  ensureTex('pr_crate', FARM, 4 * 16, 6 * 16)
}
function ensureTownPropTex() {
  if (!scn || !TOWN_OK) return
  ensureTex('pr_well', TOWN, 8 * 17, 7 * 17)
  ensureTex('pr_woodsign', TOWN, 11 * 17, 6 * 17)
  ensureTex('tr_bush', TOWN, 5 * 17, 0)
}
function putSprite(key, x, y, depth, flipX = false, scale = 1) {
  if (!scn || !scn.textures.exists(key)) return false
  let sp = spritePool[spriteIdx]
  if (!sp) {
    sp = scn.add.image(0, 0, key).setOrigin(0.5, 1)
    uiCam.ignore(sp)
    spritePool.push(sp)
  }
  spriteIdx++
  sp.setTexture(key).setPosition(Math.round(x), Math.round(y)).setDepth(depth).setFlipX(flipX).setScale(scale).setVisible(true)
  return true
}
function finishSprites() {
  for (let i = spriteIdx; i < spritePool.length; i++) spritePool[i].setVisible(false)
}

function drawTall(t, x, y, px, py) {
  const sw = windAt(x, y) * 1.1
  if (t === T.TREE && putSprite('tr_oak', px + 8 + sw * 0.4, py + 16, y + 1, false, 1.25)) return
  if (t === T.PINE && putSprite('tr_pine', px + 8 + sw * 0.4, py + 16, y + 1, false, 1.3)) return
  if (t === T.BIRCH && putSprite('tr_birch', px + 8 + sw * 0.4, py + 16, y + 1, false, 1.25)) return
  if (t === T.PALM && putSprite('tr_palm', px + 8 + sw * 0.5, py + 16, y + 1, false, 1.35)) return
  if (t === T.BUSH && putSprite('tr_bush', px + 8, py + 15, y + 1, false, 1)) return
  if (t === T.PROP) {
    const k = prop[y * TW + x]
    if (k === 1 && putSprite('pr_well', px + 8, py + 16, y + 1, false, 1.15)) return
    if (k === 2 && putSprite('pr_lamp', px + 8, py + 16, y + 1, false, 1.1)) return
    if (k === 6 && putSprite('pr_woodsign', px + 8, py + 16, y + 1, false, 1)) return
    if (k === 7 && putSprite('pr_barrel', px + 8, py + 16, y + 1, false, 1)) return
    if (k === 8 && putSprite('pr_crate', px + 8, py + 16, y + 1, false, 1)) return
    if (k === 9 && putSprite('pr_hay', px + 8, py + 16, y + 1, false, 1)) return
    if (k === 11 && putSprite('pr_umb', px + 8, py + 16, y + 1, false, 1.2)) return
    if (k === 12 && putSprite('pr_boat', px + 8, py + 16, y + 1, false, 1.25)) return
    // Bangku kayu
    rect('#8a5a2b', px + 1, py + 8, 14, 3); rect('#6b3d1e', px + 2, py + 11, 2, 4); rect('#6b3d1e', px + 12, py + 11, 2, 4)
  }
}

function drawAnim(t, x, y, px, py, wx) {
  const h = hv(x, y, 6)
  if (t === T.TGRASS) {
    const sw = windAt(x, y) * 1.2 | 0
    rect('#3f8a36', px + 3 + sw, py + 8, 1, 5); rect('#3f8a36', px + 8 + (sw >> 1), py + 6, 1, 7)
    return
  }
  if (t === T.FALL) {
    const s = (tAll / 30 + h * 40 + x) % 16
    rect('#e8f6ff', px + (x & 1 ? 4 : 10), py + s, 2, 4, 0.75)
    return
  }
  const wave = Math.floor(tAll / 450)
  if (t === T.RIVER) rect('#9ad8f8', px + 2 + pos(h, 10, 2), py + ((tAll / 65 + h * 16) % 16), 3, 1, 0.85)
  else {
    const hi = t === T.WATER ? '#64a2e0' : '#9ad8f5'
    rect(hi, px + ((pos(h, 10, 0) + wave) % 10) + 1, py + 5 + pos(h, 3, 1), 4, 1, 0.75)
    if (Math.sin(tAll / 380 + h * 40) > 0.9) rect('#ffffff', px + pos(h, 12, 4) + 2, py + pos(h, 10, 5) + 3, 2, 1, 0.85)
    const f = 0.25 + 0.2 * Math.sin(tAll / 600 + h * 6)
    const shore = (a, b) => { const u = getT(a, b); return !WATERS.has(u) && u !== T.FALL }
    if (shore(x, y - 1)) rect('#e9f7ff', px, py, TS, 1, f)
    if (shore(x, y + 1)) rect('#e9f7ff', px, py + TS - 1, TS, 1, f)
    if (shore(x - 1, y)) rect('#e9f7ff', px, py, 1, TS, f)
    if (shore(x + 1, y)) rect('#e9f7ff', px + TS - 1, py, 1, TS, f)
  }
  if (wx === 'hujan') {
    const ph = (tAll / 520 + h * 7) % 3
    if (ph < 0.8) rect('#d6ecff', px + pos(h, 11, 6) + 2, py + pos(h, 11, 7) + 3, 3, 1, 0.55 * (1 - ph / 0.8))
  }
}

function drawAnimal(a) {
  const px = Math.round(a.x * TS), py = Math.round(a.y * TS), L = a.dir === 1
  const hop = a.moving ? Math.abs(Math.sin(a.t / 140 + a.ph)) * 2 : 0
  const fr = (Math.floor(a.t / 280) % 2)
  if (a.kind === 'ayam' && putSprite('an_ayam_0', px, py + 3 - hop, a.y + 0.3, L, 0.95)) return
  if (a.kind === 'domba' && putSprite('an_domba_0', px, py + 4 - hop, a.y + 0.3, L, 1.05)) return
  if (a.kind === 'sapi' && putSprite('an_sapi_0', px, py + 4 - hop, a.y + 0.3, L, 1.15)) return
  if (a.kind === 'bebek' && putSprite(`an_bebek_${fr}`, px, py + 3, a.y + 0.3, L, 0.95)) return
  if (a.kind === 'ikan' && putSprite(`an_ikan_${a.ph > 3 ? 0 : 1}`, px, py + 2, a.y + 0.3, L, 0.85)) return
  if (a.kind === 'kelinci' && putSprite(`an_kelinci_${a.moving ? fr : 0}`, px, py + 3 - hop, a.y + 0.3, L, 0.85)) return
  if (a.kind === 'burung' && putSprite(`an_burung_${fr}`, px, py + 3 - hop, a.y + 0.3, L, 0.85)) return
  if (a.kind === 'kupu' && putSprite(`an_kupu_${fr}`, px, py - 4, 200, L, 0.75)) return
}

function drawCharFallback(px, py, shirt, walk, moving, dir) {
  const f = moving ? Math.floor(walk) % 4 : 0
  rect('#000000', px + 3, py + 14, 10, 3, 0.25)
  rect('#2b2b3d', px + 4, py + 12 - (f === 1 ? 1 : 0), 3, 3)
  rect('#2b2b3d', px + 9, py + 12 - (f === 3 ? 1 : 0), 3, 3)
  rect(shirt, px + 3, py + 6, 10, 6)
  rect('#f2c6a0', px + 4, py + 1, 8, 6)
  rect('#3a2a1a', px + 4, py + 1, 8, 2)
}

function drawWork(n) {
  if (!n.act || n.moving || n.state === 'home') return
  const bx = n.x * TS, by = n.y * TS
  if (n.work === 'water') {
    const f = (tAll / 260) % 3
    rect('#8fd8ff', bx + 9, by - 7 + f * 3, 2, 2, 0.9)
  } else if (n.work === 'fish' && n.state === 'work' && n.fx !== undefined) {
    G.lineStyle(1, 0xdddddd, 0.8); G.beginPath(); G.moveTo(bx + 8, by - 2); G.lineTo(n.fx * TS, n.fy * TS); G.strokePath()
    rect('#ff4d4d', n.fx * TS - 1, n.fy * TS - 1, 2, 2)
  }
}

function animOk(a, x, y) {
  const tx = Math.floor(x), ty = Math.floor(y), t = getT(tx, ty)
  return a.mode === 1 ? (t === T.WATER || t === T.RIVER) : (openAt(tx, ty) && t !== T.FALL)
}
function fleeFrom(a) {
  const ang0 = Math.atan2(a.y - P.y, a.x - P.x)
  for (let k = 0; k < 6; k++) {
    const ang = ang0 + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.5, r = 2.8 + Math.random() * 1.8
    const tx = a.x + Math.cos(ang) * r, ty = a.y + Math.sin(ang) * r
    if (animOk(a, tx, ty)) { a.tx = tx; a.ty = ty; a.flee = true; a.dir = Math.abs(tx - a.x) > Math.abs(ty - a.y) ? (tx < a.x ? 1 : 2) : (ty < a.y ? 3 : 0); return }
  }
}
function updateAnimals(dt) {
  for (const a of ANIMALS) {
    a.t += dt
    if (a.mode !== 2 && a.kind !== 'ikan' && !a.flee && Math.hypot(a.x - P.x, a.y - P.y) < 2.2) fleeFrom(a)
    if (a.mode === 2) { a.x = a.hx + Math.sin(a.t / 1500 + a.ph) * 3; a.y = a.hy + Math.cos(a.t / 1100 + a.ph * 1.7) * 2; a.dir = Math.cos(a.t / 1500 + a.ph) < 0 ? 1 : 2; continue }
    if (a.tx === undefined) {
      a.moving = false; a.wait -= dt
      if (a.wait > 0) continue
      const ang = Math.random() * 6.283, r = Math.random() * Math.min(a.rad, 4.5)
      const tx = a.hx + Math.cos(ang) * r, ty = a.hy + Math.sin(ang) * r
      if (animOk(a, tx, ty)) { a.tx = tx; a.ty = ty } else a.wait = 350
      continue
    }
    const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy), s = (a.mode === 1 ? 0.45 : 0.72) * (a.flee ? 2.1 : 1) * dt / 1000
    if (d <= s) { a.x = a.tx; a.y = a.ty; a.tx = undefined; a.flee = false; a.wait = 1200 + Math.random() * 2800; continue }
    const nx = a.x + dx / d * s, ny = a.y + dy / d * s
    let moved = false
    if (animOk(a, nx, a.y)) { a.x = nx; moved = true }
    if (animOk(a, a.x, ny)) { a.y = ny; moved = true }
    if (!moved) { a.tx = undefined; a.flee = false; a.wait = 700; continue }
    a.moving = true
    a.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0)
  }
}

function glow(x, y, r, a) {
  for (let k = 4; k >= 1; k--) { G.fillStyle(0xffdc78, a / 4); G.fillCircle(x, y, (r * k) / 4) }
}

// ---------- STATUS PEMAIN, INPUT, HUD & PENGATURAN PERFORMA ----------
const keys = {}, joy = { x: 0, y: 0, on: false }
const P = { x: S(46.5), y: S(44.5), dir: 0, walk: 0, moving: false }
const camC = { x: P.x * TS, y: P.y * TS }
let talk = null, CAST = null, lastCastAt = 0, tAll = 0, saveT = 0, msgUntil = 0, lastHint = ''
let VW = 400, VH = 225, Z = 2

const solidAt = (x, y) => SOLID.has(getT(Math.floor(x), Math.floor(y)))
const blocked = (x, y, r) => solidAt(x - r, y - r) || solidAt(x + r, y - r) || solidAt(x - r, y + r) || solidAt(x + r, y + r)
try {
  const s = JSON.parse(localStorage.getItem('mp-world3') || 'null')
  if (s && s.tw === TW && s.th === TH && !blocked(s.x, s.y, 0.28)) { P.x = s.x; P.y = s.y }
} catch {}

const isOn = () => !!document.querySelector('[data-screen="dunia"]')?.classList.contains('on')
const hudEl = document.getElementById('worldHint')
const say = (text, color) => { if (!hudEl) return; hudEl.textContent = text; hudEl.style.color = color || ''; msgUntil = Date.now() + 3000; lastHint = '' }
const facing = () => { const [dx, dy] = DIRS[P.dir]; return [Math.floor(P.x) + dx, Math.floor(P.y) + dy] }
const savePos = () => { try { localStorage.setItem('mp-world3', JSON.stringify({ x: P.x, y: P.y, tw: TW, th: TH })) } catch {} }
const sfxOk = (k) => { if (typeof sfx === 'function') sfx(k) }
const npcNear = () => NPCS.find((q) => Math.hypot(q.x - P.x, q.y - P.y) < 1.8)
const shopNear = () => DOORS.find((d) => d.shop && P.x >= d.x0 - 0.8 && P.x <= d.x1 + 1.8 && Math.abs(P.y - (d.y + 1.2)) < 1.6)

addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase()
  if (!isOn()) return
  if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) return
  keys[k] = true
  if (k === ' ' || e.code === 'Space' || k === 'e') { e.preventDefault(); if (!e.repeat) act() }
})
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false })

const joyEl = document.getElementById('joy'), knob = document.getElementById('joyKnob')
let joyId = null, RAD = 50
function joyMove(e) {
  const r = joyEl.getBoundingClientRect()
  let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2)
  const d = Math.hypot(dx, dy), k = d > RAD ? RAD / d : 1
  dx *= k; dy *= k
  joy.x = dx / RAD; joy.y = dy / RAD; joy.on = true
  knob.style.transform = `translate(${dx}px, ${dy}px)`
}
const joyEnd = (e) => {
  if (e.pointerId !== joyId) return
  joyId = null; joy.on = false; joy.x = 0; joy.y = 0; knob.style.transform = ''
}
joyEl.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e) })
joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e) })
joyEl.addEventListener('pointerup', joyEnd)
joyEl.addEventListener('pointercancel', joyEnd)
const actBtnEl = document.getElementById('actBtn')
actBtnEl.addEventListener('pointerdown', (e) => { e.preventDefault(); act() })

// Pengaturan HUD & Performa
const HUD_KEY = 'mp-hud'
const hudCfg = { joy: 1, act: 1, mini: true, jx: 0, jy: 0, ax: 100, ay: 0 }
try { Object.assign(hudCfg, JSON.parse(localStorage.getItem(HUD_KEY) || 'null') || {}) } catch {}
// Nilai tersimpan yang rusak (0, kosong, teks) bikin joystick/tombol Aksi hilang: kembalikan ke batas aman
{
  const clampHud = (v, lo, hi, def) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def }
  hudCfg.joy = clampHud(hudCfg.joy, 0.6, 1.5, 1); hudCfg.act = clampHud(hudCfg.act, 0.6, 1.5, 1)
  hudCfg.jx = clampHud(hudCfg.jx, 0, 100, 0); hudCfg.jy = clampHud(hudCfg.jy, 0, 100, 0)
  hudCfg.ax = clampHud(hudCfg.ax, 0, 100, 100); hudCfg.ay = clampHud(hudCfg.ay, 0, 100, 0)
}
const hudJoy = document.getElementById('hudJoy'), hudAct = document.getElementById('hudAct'), hudMini = document.getElementById('hudMini')
const hudJx = document.getElementById('hudJx'), hudJy = document.getElementById('hudJy')
const hudAx = document.getElementById('hudAx'), hudAy = document.getElementById('hudAy')
function applyHud() {
  const land = matchMedia('(orientation:landscape) and (max-height:500px)').matches
  const js = Math.round((land ? 96 : 116) * hudCfg.joy), kn = Math.round(js * 50 / 120)
  joyEl.style.width = joyEl.style.height = js + 'px'
  knob.style.width = knob.style.height = kn + 'px'
  knob.style.left = knob.style.top = (js - kn) / 2 + 'px'
  RAD = js * 50 / 120
  const pad = 12, roomX = Math.max(0, innerWidth - js - pad * 2), roomY = Math.max(0, innerHeight - js - pad * 2)
  joyEl.style.left = pad + roomX * hudCfg.jx / 100 + 'px'
  joyEl.style.top = pad + roomY * (1 - hudCfg.jy / 100) + 'px'
  joyEl.style.right = joyEl.style.bottom = 'auto'
  const as = Math.round((land ? 64 : 74) * hudCfg.act)
  actBtnEl.style.width = actBtnEl.style.height = as + 'px'
  const aRoomX = Math.max(0, innerWidth - as - pad * 2), aRoomY = Math.max(0, innerHeight - as - pad * 2)
  actBtnEl.style.left = pad + aRoomX * hudCfg.ax / 100 + 'px'
  actBtnEl.style.top = pad + aRoomY * (1 - hudCfg.ay / 100) + 'px'
  actBtnEl.style.right = actBtnEl.style.bottom = 'auto'
}
const saveHud = () => { try { localStorage.setItem(HUD_KEY, JSON.stringify(hudCfg)) } catch {} }
if (hudJoy) { hudJoy.value = String(hudCfg.joy); hudJoy.onchange = () => { hudCfg.joy = Number(hudJoy.value); saveHud(); applyHud() } }
if (hudAct) { hudAct.value = String(hudCfg.act); hudAct.onchange = () => { hudCfg.act = Number(hudAct.value); saveHud(); applyHud() } }
if (hudMini) { hudMini.checked = hudCfg.mini !== false; hudMini.onchange = () => { hudCfg.mini = hudMini.checked; saveHud() } }
if (hudJx) { hudJx.value = String(hudCfg.jx); hudJx.oninput = () => { hudCfg.jx = Number(hudJx.value); saveHud(); applyHud() } }
if (hudJy) { hudJy.value = String(hudCfg.jy); hudJy.oninput = () => { hudCfg.jy = Number(hudJy.value); saveHud(); applyHud() } }
if (hudAx) { hudAx.value = String(hudCfg.ax); hudAx.oninput = () => { hudCfg.ax = Number(hudAx.value); saveHud(); applyHud() } }
if (hudAy) { hudAy.value = String(hudCfg.ay); hudAy.oninput = () => { hudCfg.ay = Number(hudAy.value); saveHud(); applyHud() } }
addEventListener('resize', applyHud); applyHud()

// Sinkronkan kontrol kualitas grafis & batas FPS di panel Pengaturan
const perfQualityEl = document.getElementById('perfQuality')
const perfFpsCapEl = document.getElementById('perfFpsCap')
const perfShadowsEl = document.getElementById('perfShadows')
const perfShowFpsEl = document.getElementById('perfShowFps')
const fpsBadgeEl = document.getElementById('fpsBadge')
if (window.WorldPerf) {
  const curP = window.WorldPerf.get()
  if (perfQualityEl) { perfQualityEl.value = curP.quality; perfQualityEl.onchange = () => window.WorldPerf.set({ quality: perfQualityEl.value }) }
  if (perfFpsCapEl) { perfFpsCapEl.value = String(curP.fpsCap); perfFpsCapEl.onchange = () => window.WorldPerf.set({ fpsCap: Number(perfFpsCapEl.value) }) }
  if (perfShadowsEl) { perfShadowsEl.checked = curP.shadows; perfShadowsEl.onchange = () => window.WorldPerf.set({ shadows: perfShadowsEl.checked }) }
  if (perfShowFpsEl) {
    perfShowFpsEl.checked = curP.showFps
    if (fpsBadgeEl) fpsBadgeEl.classList.toggle('hidden', !curP.showFps)
    perfShowFpsEl.onchange = () => {
      window.WorldPerf.set({ showFps: perfShowFpsEl.checked })
      if (fpsBadgeEl) fpsBadgeEl.classList.toggle('hidden', !perfShowFpsEl.checked)
    }
  }
}

// ---------- DIALOG NPC & AI TANYA BEBAS (Offline + Cloud LLM) ----------
function showTalk() {
  const tb = document.getElementById('talkBox')
  if (!talk) { tb.classList.add('hidden'); tb.innerHTML = ''; return }
  tb.classList.remove('hidden')
  
  // Posisi di dekat NPC
  const npc = NPCS.find(n => n.name === talk.name)
  if (npc) {
    const x = npc.x * TS, y = npc.y * TS
    // Di kanan, posisi vertikal dihitung dari tinggi layar yang terlihat (placeTalk), bukan dari bawah 100vh
    tb.style.right = '12px'
    tb.style.bottom = 'auto'
    tb.style.left = 'auto'
  } else {
    tb.style.left = '20px'
    tb.style.top = '20px'
  }

  const line = talk.lines[talk.i] || ''
  let html = `<div class="talk-content"><b style="color:${talk.color}">${escHtml(talk.name)}</b><p class="talk-text">${escHtml(line)}</p>`
  if (talk.choices?.length && talk.i >= talk.lines.length - 1) {
    html += '<div class="talk-choices">'
    for (const c of talk.choices) html += `<button class="btn">${escHtml(c.label)}</button>`
    html += '</div>'
  }
  html += '</div>'
  tb.innerHTML = html
  
  if (talk.choices?.length && talk.i >= talk.lines.length - 1) {
    const btns = tb.querySelectorAll('.talk-choices .btn')
    btns.forEach((b, i) => b.onclick = talk.choices[i].run)
  }
  placeTalk()
}
// Dialog NPC diletakkan di atas joystick dan tombol AKSI, dari tinggi layar yang benar-benar terlihat
function placeTalk() {
  const tb = document.getElementById('talkBox')
  if (!tb || tb.classList.contains('hidden') || !talk || !NPCS.find(n => n.name === talk.name)) return
  tb.style.bottom = 'auto'
  tb.style.top = Math.max(12, innerHeight - tb.offsetHeight - 160) + 'px'
}
addEventListener('resize', placeTalk)
function closeTalk() { talk = null; showTalk() }
function openTalk(n) {
  const stateTxt = { work: 'bekerja', social: 'ngobrol', shop: 'di dekat warung', stroll: 'jalan santai', home: 'istirahat di rumah' }[n.state] || 'santai'
  const greet = n.state === 'home' ? `Hoaam… aku sudah di rumah mau istirahat. Ada perlu apa?` : `Halo! Aku lagi ${stateTxt} nih.`
  const choices = [
    { label: '🤖 Tanya Bebas (AI)', run: () => askNpc(n) },
    { label: '🏪 Arah ke Warung', run: () => { window.setWorldGoal?.('toko'); closeTalk() } },
    { label: '✨ Arah ke Kolam Rahasia', run: () => { window.setWorldGoal?.('rahasia'); closeTalk() } },
    { label: 'Tutup', run: closeTalk },
  ]
  talk = { name: n.name, color: n.color, lines: [greet, ...n.lines.slice(0, 1)], i: 0, choices }
  showTalk()
}

async function askNpc(n) {
  const modeLabel = window.NPC_AI?.available ? 'AI Cloud' : 'AI Lokal Pintar'
  talk = { name: `${n.name} (${modeLabel})`, color: n.color, lines: ['Tanya apa saja soal toko, kolam rahasia, ikan, cuaca, atau tips!'], i: 0, choices: [{ label: 'Kembali', run: () => openTalk(n) }] }
  showTalk()
  const tb = document.getElementById('talkBox')
  const row = document.createElement('div')
  row.className = 'talk-ask'
  row.innerHTML = '<input maxlength="300" placeholder="Tanya sesuatu..."><button class="btn">Kirim</button>'
  tb.querySelector('.talk-content').appendChild(row)
  const input = row.querySelector('input'), btn = row.querySelector('button')
  input.focus()
  const send = async () => {
    const text = (input.value || '').trim()
    if (!text || row.dataset.busy) return
    row.dataset.busy = '1'
    btn.textContent = '…'
    // Coba Cloud LLM jika API key tersedia di server; jika tidak, pakai otak AI lokal (NPCBrain)
    if (window.NPC_AI?.available) {
      try {
        const r = await fetch('/api/npc/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ npc: n.name, text }) })
        const j = await r.json().catch(() => ({}))
        if (r.status === 200 && j.reply) { npcReply(j.reply, n); return }
      } catch {}
    }
    const local = window.NPCBrain
      ? window.NPCBrain.localChat(n, text, { weather: weatherNow(), period: periodOf(hourNow()), state: n.state })
      : { reply: n.lines[0] || 'Halo!' }
    if (local.gps && typeof window.setWorldGoal === 'function') window.setWorldGoal(local.gps)
    npcReply(local.reply, n)
  }
  btn.onclick = send
  input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); send() } }
}
function npcReply(text, n) {
  talk = { name: n.name, color: n.color, lines: [text], i: 0, choices: [{ label: 'Tanya lagi', run: () => askNpc(n) }, { label: 'Tutup', run: closeTalk }] }
  showTalk()
}

function breakRock(x, y) {
  const [dx, dy] = DIRS[P.dir]
  let n = 0
  for (let i = 0; i < 4 && getT(x + dx * i, y + dy * i) === T.ROCK; i++) {
    setT(x + dx * i, y + dy * i, T.GRASS)
    dropChunkAt(x + dx * i, y + dy * i)
    n++
  }
  buildMinimapBase()
  say(`Batu lumut pecah (${n})! Jalan ke Kolam Rahasia terbuka!`, 'var(--ok)')
}

// ---------- MEMANCING DI DUNIA ----------
function startCast(tx, ty) {
  const z = zoneAt(tx, ty)
  CAST = { ph: 'fly', t0: performance.now(), t1: 0, tx, ty, zone: z, res: null, wait: 1300 + Math.random() * 1400 }
  lastCastAt = Date.now()
  say(`Melempar pancing di ${z}...`, 'var(--mute)')
  sfxOk('cast')
  api('/api/cast', { habitat: window.FishingHabitat.at(tx, ty) })
    .then((r) => { if (CAST) CAST.res = r })
    .catch(() => { if (CAST) CAST.res = { status: 0, data: {} } })
}
function castError(r) {
  if (r.status === 409) return ['Hentikan Auto dahulu sebelum melempar manual.', 'var(--acc)']
  if (r.status === 429 && r.data.error === 'limit') return [`Batas harian ${r.data.max} lemparan habis. Reset tiap 4 jam.`, 'var(--acc)']
  if (r.status === 429) return ['Sabar, tunggu 3 detik.', 'var(--acc)']
  if (r.status === 401) return ['Sesi habis, silakan masuk lagi.', 'var(--bad)']
  if (r.status !== 200) return ['Gagal melempar. Coba lagi.', 'var(--bad)']
  return null
}
function endCast(r) {
  const z = CAST ? CAST.zone : ''
  CAST = null
  const err = castError(r)
  if (err) say(err[0], err[1])
  else if (!r.data.ok) { sfxOk('fail'); say(`Ikan di ${z} tidak menyambar kali ini.`, 'var(--mute)') }
  else {
    const it = r.data.item
    if (typeof playCatch === 'function') playCatch(it)
    say(`${it.name} (${it.rarity}) ${it.kg} kg dari ${z}, nilai ${usd(it.price)}`, 'var(--ok)')
  }
  if (typeof loadState === 'function') loadState()
}
function castTick(now) {
  const c = CAST
  if (!c || c.auto) return
  const el = now - c.t0
  if (c.res && c.res.status !== 200) return endCast(c.res)
  if (!c.res && el > 12000) { CAST = null; say('Koneksi lambat, lemparan dibatalkan.', 'var(--bad)'); return }
  if (c.ph === 'fly' && el > 420) c.ph = 'wait'
  if (c.ph === 'wait' && c.res && el > 420 + c.wait) {
    if (!c.res.data.ok) return endCast(c.res)
    c.ph = 'bite'; c.t1 = now
    say('Ada sambaran! Ketuk AKSI untuk menarik!', 'var(--acc)')
  } else if (c.ph === 'bite' && now - c.t1 > 1400) {
    c.ph = 'fail'; endCast({ data: { ok: false } })
    say('Ikan berhasil kabur!', 'var(--acc)')
  }
  else if (c.ph === 'reel' && now - c.t1 > 650 && c.res) endCast(c.res)
}
function reel() { if (CAST && CAST.ph === 'bite') { CAST.ph = 'reel'; CAST.t1 = performance.now() } }

function act() {
  if (window.WorldAuto?.running) { say('Auto aktif. Tekan Stop Auto dahulu.', 'var(--mute)'); return }
  if (CAST) { reel(); return }
  if (talk) {
    if (talk.i < talk.lines.length - 1) { talk.i++; showTalk() }
    else if (!talk.choices?.length) closeTalk()
        else if (talk.choices?.length && talk.i >= talk.lines.length - 1) { talk.choices[0].run(); return; }
    return
  }
  const n = npcNear()
  if (n) { openTalk(n); return }
  const sd = shopNear()
  if (sd) {
    say(`Selamat datang di ${sd.name}!`, 'var(--ok)')
    if (typeof openWorldShop === 'function') openWorldShop(true)
    return
  }
  const [fx, fy] = facing()
  const d = DOORS.find((q) => q.x === fx && q.y === fy)
  if (d) {
    if (d.shop) { say(`Selamat datang di ${d.name}!`, 'var(--ok)'); if (typeof openWorldShop === 'function') openWorldShop(true) }
    else say(`${d.name} — warga sedang beraktivitas atau beristirahat di dalam.`, 'var(--mute)')
    return
  }
  const tile = getT(fx, fy)
  if (tile === T.ROCK) { breakRock(fx, fy); return }
  if (WATERS.has(tile)) {
    if (Date.now() < lastCastAt + 3000) say('Sabar, tunggu 3 detik.', 'var(--acc)')
    else startCast(fx, fy)
    return
  }
  say('Hadap air untuk memancing, dekati Warung UMKM untuk belanja, atau sapa warga.', 'var(--mute)')
}

function hintFor() {
  if (CAST) return CAST.ph === 'bite' ? 'Ketuk AKSI untuk menarik!' : 'Menunggu sambaran...'
  const n = npcNear()
  if (n) return `AKSI: bicara dengan ${n.name}`
  const sd = shopNear()
  if (sd) return `AKSI: belanja di ${sd.name} (UMKM)`
  const [fx, fy] = facing()
  const d = DOORS.find((q) => q.x === fx && q.y === fy)
  if (d) return d.shop ? `AKSI: buka ${d.name}` : d.name
  const tile = getT(fx, fy)
  if (tile === T.ROCK) return 'AKSI: pecahkan batu lumut'
  if (WATERS.has(tile)) return 'AKSI: lempar pancing di ' + zoneAt(fx, fy)
  return zoneAt(Math.floor(P.x), Math.floor(P.y))
}

// ---------- SIANG MALAM, CUACA, CHUNK CACHE ----------
const hourNow = () => (Date.now() / 3600000 + 7) % 24
const weatherNow = () => {
  if (window.WorldWeather) return window.WorldWeather.id
  const b = Math.floor(Date.now() / 1200000)
  const h = Math.imul(b ^ 0x9e3779b9, 2654435761) >>> 0
  return ['cerah', 'cerah', 'berawan', 'hujan', 'berawan'][h % 5]
}
const DARK_KEY = [[0, 0.56], [4.5, 0.56], [6, 0.25], [7.5, 0.02], [16.5, 0.02], [17.8, 0.22], [19, 0.5], [24, 0.56]]
function darkAt(h) {
  for (let i = 1; i < DARK_KEY.length; i++) {
    const [h1, a1] = DARK_KEY[i], [h0, a0] = DARK_KEY[i - 1]
    if (h <= h1) return a0 + (a1 - a0) * (h - h0) / (h1 - h0)
  }
  return 0.56
}
const TINT_KEY = [[0, '#0e163e'], [5, '#1b2456'], [6.5, '#e8875a'], [8, '#ffd9a8'], [15.5, '#ffe2b0'], [17.3, '#f0884e'], [18.6, '#5a3a7a'], [20, '#1a2450'], [24, '#0e163e']]
function mixHex(a, b, k) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16)
  const ch = (s) => ((pa >> s) & 255) + ((((pb >> s) & 255) - ((pa >> s) & 255)) * k)
  return '#' + [16, 8, 0].map((s) => Math.round(ch(s)).toString(16).padStart(2, '0')).join('')
}
function tintAt(h) {
  for (let i = 1; i < TINT_KEY.length; i++) {
    const [h1, c1] = TINT_KEY[i], [h0, c0] = TINT_KEY[i - 1]
    if (h <= h1) return mixHex(c0, c1, (h - h0) / (h1 - h0))
  }
  return TINT_KEY[TINT_KEY.length - 1][1]
}
const periodOf = (h) => (h < 10.5 ? 0 : h < 14 ? 1 : h < 17 ? 2 : h < 19 ? 3 : 4)
const RAIN = Array.from({ length: 100 }, (_, i) => ({ x: (i * 37) % 800, y: (i * 53) % 600, v: 1.2 + (i % 4) * 0.4 }))

const CHUNKS = new Map(), CHMAX = 64
let chunkFrame = 0, scn = null
function buildChunk(cx, cy) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = CH * TS
  const c2 = cv.getContext('2d')
  c2.imageSmoothingEnabled = false
  c2.setTransform(1, 0, 0, 1, -cx * CH * TS, -cy * CH * TS)
  const save = G
  G = cgShim(c2)
  for (let y = cy * CH; y < Math.min(TH, cy * CH + CH); y++) for (let x = cx * CH; x < Math.min(TW, cx * CH + CH); x++) {
    const px = x * TS, py = y * TS
    drawGround(getT(x, y), x, y, px, py)
    const d = deco[y * TW + x]
    if (d) drawDeco(d, px, py, hv(x, y, 6))
  }
  G = save
  const key = 'chunk' + cx + '_' + cy
  scn.textures.addCanvas(key, cv)
  const img = scn.add.image(cx * CH * TS, cy * CH * TS, key).setOrigin(0, 0).setDepth(-10)
  uiCam.ignore(img)
  return { key, img, last: 0 }
}
function dropChunk(k) { const c = CHUNKS.get(k); c.img.destroy(); scn.textures.remove(c.key); CHUNKS.delete(k) }
function dropChunkAt(x, y) { const k = ((x / CH) | 0) + ',' + ((y / CH) | 0); if (CHUNKS.has(k)) dropChunk(k) }
function resetChunks() { if (!scn) return; for (const k of [...CHUNKS.keys()]) dropChunk(k) }
function syncChunks(vx0, vy0, vx1, vy1) {
  const f = ++chunkFrame
  for (let cy = (vy0 / CH) | 0; cy <= ((vy1 / CH) | 0); cy++) for (let cx = (vx0 / CH) | 0; cx <= ((vx1 / CH) | 0); cx++) {
    const k = cx + ',' + cy
    let c = CHUNKS.get(k)
    if (!c) {
      if (CHUNKS.size >= CHMAX) {
        let old = null
        for (const [kk, cc] of CHUNKS) if (cc.last < f - 1 && (!old || cc.last < old[1].last)) old = [kk, cc]
        if (old) dropChunk(old[0])
      }
      c = buildChunk(cx, cy); CHUNKS.set(k, c)
    }
    c.last = f; c.img.setVisible(true)
  }
  for (const [k, c] of CHUNKS) if (c.last !== f) c.img.setVisible(false)
}

// ---------- KEHIDUPAN DUNIA & GERAK HALUS (CORNER SLIDE) ----------
const PARTS = []
let stepLast = -1, pairCool = 0
const faceDir = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0))
const addPart = (p) => { const cap = Math.round(50 * (window.WorldPerf?.get().particles ?? 0.75)); if (PARTS.length < cap) PARTS.push(p) }
function npcBubble(n, kind, ms) { n.bub = kind; n.bubUntil = performance.now() + ms }

function move(dt) {
  P.moving = false
  let mx = 0, my = 0
  if (keys.arrowleft || keys.a) mx -= 1
  if (keys.arrowright || keys.d) mx += 1
  if (keys.arrowup || keys.w) my -= 1
  if (keys.arrowdown || keys.s) my += 1
  if (joy.on) { mx = joy.x; my = joy.y }
  const len = Math.hypot(mx, my)
  if (len > 0.15 && window.WorldAuto?.running) { window.WorldAuto.stop(); return }
  if (window.WorldAuto?.busy || CAST || len <= 0.15) return
  if (len > 1) { mx /= len; my /= len }
  if (Math.abs(mx) > Math.abs(my)) P.dir = mx < 0 ? 1 : 2
  else P.dir = my < 0 ? 3 : 0
  const sp = 4.6 * dt / 1000 * Math.min(1, len)
  const r = 0.26
  const nx = P.x + mx * sp
  if (!blocked(nx, P.y, r)) P.x = nx
  const ny = P.y + my * sp
  if (!blocked(P.x, ny, r)) P.y = ny
  P.moving = true
  P.walk += dt / 85
}

// NPC berjalan mengikuti keputusan Utility AI + Q-Learning (npc-brain.js) seperti Villager Minecraft
function updateNpcs(dt) {
  const hr = hourNow(), per = periodOf(hr), wx = weatherNow(), now = performance.now()
  for (const n of NPCS) {
    if (now >= n.nextThink) {
      n.nextThink = now + 9000 + Math.random() * 6000
      const act = window.NPCBrain ? window.NPCBrain.decide(n, { period: per, weather: wx, hour: hr }) : (per === 4 ? 'home' : 'work')
      if (act !== n.state) {
        n.state = act
        const targetSpot = act === 'home' ? n.home : (n.spots[act] || n.spots.work)
        n.gx = targetSpot[0] + 0.5; n.gy = targetSpot[1] + 0.5
        n.tx = undefined; n.stuck = 0
      }
    }
    const hasT = n.tx !== undefined
    const tx = hasT ? n.tx : n.gx, ty = hasT ? n.ty : n.gy
    const dx = tx - n.x, dy = ty - n.y, d = Math.hypot(dx, dy)
    if (d <= 0.1) {
      n.moving = false; n.act = true; n.stuck = 0
      if (hasT) n.tx = undefined
      n.wait -= dt
      if (n.wait <= 0) {
        if (n.state === 'home') { n.wait = 7000 + Math.random() * 6000; npcBubble(n, 'z', 1800); continue }
        n.wait = 2200 + Math.random() * 3200
        const ang = Math.random() * 6.283, r = 0.6 + Math.random() * 1.4
        const wx2 = n.gx + Math.cos(ang) * r, wy2 = n.gy + Math.sin(ang) * r
        if (!blocked(wx2, wy2, 0.28)) { n.tx = wx2; n.ty = wy2 }
      }
      continue
    }
    n.act = false
    const sp = (n.state === 'home' ? 1.45 : 1.05) * dt / 1000
    const k = Math.min(1, sp / d)
    const mx = n.x + dx * k, my = n.y + dy * k
    let moved = false
    if (!blocked(mx, n.y, 0.28)) { n.x = mx; moved = true }
    if (!blocked(n.x, my, 0.28)) { n.y = my; moved = true }
    n.moving = true
    n.dir = faceDir(dx, dy)
    n.walk += dt / 105
    if (moved) n.stuck = 0
    else if ((n.stuck += dt) > 1800) {
      n.stuck = 0
      if (hasT) n.tx = undefined
      else { n.x = n.gx; n.y = n.gy }
    }
  }
}

function updateSocial(dt) {
  const free = !talk && !CAST
  pairCool -= dt
  for (const n of NPCS) {
    const dP = Math.hypot(n.x - P.x, n.y - P.y)
    if (dP > 4) n.greeted = false
    if (dP < 3.2 && !n.moving) n.dir = faceDir(P.x - n.x, P.y - n.y)
    if (dP < 2.2 && !n.greeted) { n.greeted = true; if (free && !n.moving) npcBubble(n, '!', 1200) }
  }
  if (pairCool <= 0) for (let i = 0; i < NPCS.length; i++) for (let j = i + 1; j < NPCS.length; j++) {
    const a = NPCS[i], b = NPCS[j]
    if (a.moving || b.moving || Math.hypot(a.x - b.x, a.y - b.y) > 2.4) continue
    pairCool = 22000 + Math.random() * 14000
    npcBubble(a, '...', 2400); npcBubble(b, '...', 2400)
    a.dir = faceDir(b.x - a.x, b.y - a.y); b.dir = faceDir(a.x - b.x, a.y - b.y)
    return
  }
}

function drawBubble(n) {
  if (!n.bub || performance.now() > n.bubUntil) return
  const bx = Math.round(n.x * TS - 5), by = Math.round(n.y * TS - 22)
  rect('#f8f4e8', bx, by, 11, 7); rect('#f8f4e8', bx + 3, by + 7, 2, 2)
  if (n.bub === '!') { rect('#e0463a', bx + 5, by + 1, 1, 4); rect('#e0463a', bx + 5, by + 5, 1, 1) }
  else if (n.bub === 'z') { rect('#6f8fd8', bx + 4, by + 1, 3, 4) }
  else { const k = 1 + (Math.floor(tAll / 300) % 3); for (let i = 0; i < k; i++) rect('#4a4a55', bx + 2 + i * 3, by + 3, 1, 1) }
}

function updateLife(dt) {
  const s = dt / 1000
  if (P.moving) {
    const st = Math.floor(P.walk / 3), t = getT(Math.floor(P.x), Math.floor(P.y))
    if (st !== stepLast) {
      stepLast = st
      if (GROUND.has(t) || t === T.PATH) addPart({ x: P.x * TS + (st & 1 ? -3 : 3), y: P.y * TS + 6, vx: 0, vy: -4, life: 0.38, max: 0.38, c: '#e9e0c8', k: 0 })
    }
  }
  for (let i = PARTS.length - 1; i >= 0; i--) {
    const p = PARTS[i]
    p.life -= s
    if (p.life <= 0) { PARTS.splice(i, 1); continue }
    p.x += p.vx * s; p.y += p.vy * s
  }
}

function updateRemotes(dt) {
  const k = Math.min(1, dt / 130)
  for (const r of REMOTES) {
    const tx = r.nx * TW, ty = r.ny * TH
    if (r.x === undefined) { r.x = tx; r.y = ty; r.walk = 0 }
    r.x += (tx - r.x) * k; r.y += (ty - r.y) * k
    if (r.m) r.walk = (r.walk || 0) + dt / 90
  }
}

// ---------- RENDER LAYER DUNIA 2D ----------
function drawWorldLayer(vx0, vy0, vx1, vy1, wx) {
  G = worldG
  G.clear()
  spriteIdx = 0
  ensureFarmAnimalTex()
  ensureTownPropTex()
  if (ATLAS_OK) rebuildAtlasTextures()

  for (let y = vy0; y <= vy1; y++) for (let x = vx0; x <= vx1; x++) {
    const t = getT(x, y), px = x * TS, py = y * TS
    if (ANIM.has(t)) drawAnim(t, x, y, px, py, wx)
    if (TALL.has(t)) drawTall(t, x, y, px, py)
  }

  // Papan nama Warung UMKM di atas tenda
  for (const st of STANDS) {
    putSprite('pr_sign', (st.x + st.w / 2) * TS, (st.y + 0.5) * TS, st.y + 2, false, 1.05)
  }

  // Panah GPS di tanah sekitar pemain mengarah ke tujuan
  const goal = window.WorldGoal
  if (goal && goal.point) {
    const ang = Math.atan2(goal.point[1] - P.y, goal.point[0] - P.x)
    const gx = P.x * TS + Math.cos(ang) * 18, gy = P.y * TS + Math.sin(ang) * 18
    G.fillStyle(0xffd84d, 0.9)
    G.fillCircle(gx, gy, 3)
    G.fillStyle(0xffffff, 0.9)
    G.fillCircle(gx + Math.cos(ang) * 2, gy + Math.sin(ang) * 2, 1.5)
  }

  // Karakter pemain (sprite straw hat 4 arah!)
  const pStep = P.moving ? (Math.floor(P.walk) % 2) : 0
  if (!putSprite(`pl_${P.dir}_${pStep}`, P.x * TS, P.y * TS + 4, P.y + 0.25, false, 1.05)) {
    drawCharFallback(Math.round(P.x * TS - 8), Math.round(P.y * TS - 12), '#3a7bd5', P.walk, P.moving, P.dir)
  }
  // Garis pancing 2D saat melempar
  if (CAST) {
    G.lineStyle(1, 0xf2f6ff, 0.9)
    G.beginPath(); G.moveTo(P.x * TS, P.y * TS - 4); G.lineTo((CAST.tx + 0.5) * TS, (CAST.ty + 0.5) * TS); G.strokePath()
    rect(CAST.ph === 'bite' ? '#ffd84d' : '#ff4d4d', (CAST.tx + 0.5) * TS - 2, (CAST.ty + 0.5) * TS - 2, 4, 4)
  }

  // NPC warga desa
  for (const n of NPCS) {
    const nStep = n.moving ? (Math.floor(n.walk) % 2) : 0
    if (!putSprite(`npc_${n.idx}_${nStep}`, n.x * TS, n.y * TS + 4, n.y + 0.25, n.dir === 1, 1.05)) {
      drawCharFallback(Math.round(n.x * TS - 8), Math.round(n.y * TS - 12), n.color, n.walk, n.moving, n.dir)
    }
    drawWork(n)
    drawBubble(n)
  }

  // Pemain lain multiplayer
  for (const r of REMOTES) {
    if (r.x === undefined) continue
    drawCharFallback(Math.round(r.x * TS - 8), Math.round(r.y * TS - 12), REMOTE_PAL[(r.ci | 0) % REMOTE_PAL.length], r.walk || 0, r.m, r.d)
  }

  // Hewan
  for (const a of ANIMALS) {
    if (a.x < vx0 - 2 || a.x > vx1 + 2 || a.y < vy0 - 2 || a.y > vy1 + 2) continue
    drawAnimal(a)
  }

  for (const p of PARTS) rect(p.c, Math.round(p.x), Math.round(p.y), 2, 2, Math.min(1, p.life / p.max) * 0.55)

  const hr = hourNow(), dark = darkAt(hr)
  if (dark > 0.2) {
    for (const d of DOORS) glow(d.x * TS + 8, d.y * TS + 6, 26, 0.45)
    for (const l of LAMPS) glow(l.x * TS + 8, l.y * TS + 4, 30, 0.5)
    for (const f of FIREFLY) {
      const fx = f.x * TS + Math.sin(tAll / 700 + f.p) * 5, fy = f.y * TS + Math.cos(tAll / 900 + f.p) * 4
      G.fillStyle(0xe6ff78, 0.5 + 0.5 * Math.sin(tAll / 300 + f.p)); G.fillRect(fx, fy, 2, 2)
    }
  }
  finishSprites()
}

function drawUiLayer(wx) {
  G = uiG
  G.clear()
  const hr = hourNow(), dark = darkAt(hr)
  if (dark > 0.01 && !(window.MPW3 && window.MPW3.on)) rect(tintAt(hr), 0, 0, VW, VH, dark)
  if (wx !== 'cerah' && !(window.MPW3 && window.MPW3.on)) rect(wx === 'hujan' ? '#1e2840' : '#505a70', 0, 0, VW, VH, wx === 'hujan' ? 0.24 : 0.1)
  if (wx === 'hujan') {
    const rainCount = Math.round(RAIN.length * (window.WorldPerf?.get().particles ?? 0.75))
    for (let i = 0; i < rainCount; i++) {
      const d = RAIN[i]
      rect('#c8e1ff', d.x % VW, Math.floor((d.y + tAll * d.v * 0.08) % VH), 1, 5, 0.7)
    }
  }
  drawNewMinimap(hr)
}

// ---------- PHASER SCENE & FPS THROTTLE ----------
const cv = document.getElementById('worldCv')
let game = null, worldG = null, uiG = null, uiCam = null, fitKey = ''
let remoteTxts = [], lastRenderAt = 0, fpsFrames = 0, fpsLastAt = performance.now()

function fitCanvas(sc) {
  const land = matchMedia('(orientation:landscape) and (max-height:500px)').matches
  Z = Math.max(2, Math.round(Math.max(innerWidth, innerHeight) / 460))
  if (land) Z = 2
  const m = land ? 16 : 0
  VW = Math.max(1, Math.ceil(innerWidth - m)); VH = Math.max(1, Math.ceil(innerHeight - m))
  game.scale.resize(VW, VH)
  sc.cameras.main.setSize(VW, VH).setZoom(Z)
  uiCam.setSize(VW, VH)
}

function drawRemoteNames() {
  let i = 0
  for (const r of REMOTES) {
    if (r.x === undefined || i >= remoteTxts.length) continue
    remoteTxts[i++].setText(r.n || 'Pemain').setVisible(true).setPosition(Math.round(r.x * TS), Math.round(r.y * TS - 16))
  }
  for (; i < remoteTxts.length; i++) remoteTxts[i].setVisible(false)
}

class WorldScene extends Phaser.Scene {
  constructor() { super('dunia') }
  create() {
    scn = this
    this.game.config.transparent = true
    this.cameras.main.setBackgroundColor('rgba(0,0,0,0)').setRoundPixels(true)
    this.cameras.main.transparent = true
    worldG = this.add.graphics()
    uiG = this.add.graphics()
    remoteTxts = Array.from({ length: 8 }, () => this.add.text(0, 0, '', { fontFamily: 'monospace', fontSize: '8px', color: '#ffffff' }).setOrigin(0.5, 1).setAlpha(0.9).setVisible(false))
    uiCam = this.cameras.add(0, 0, VW, VH)
    uiCam.ignore(remoteTxts)
    uiCam.ignore(worldG)
    this.cameras.main.ignore([uiG])
    fitCanvas(this)
    if (ATLAS_OK) rebuildAtlasTextures()
  }
  update(time, delta) {
    if (!isOn() || document.hidden) return
    const perf = window.WorldPerf ? window.WorldPerf.get() : { frameMs: 16.6, showFps: false }
    if (time - lastRenderAt < perf.frameMs - 1.5) return
    const dt = Math.min(55, lastRenderAt ? (time - lastRenderAt) : delta)
    lastRenderAt = time
    tAll = time

    // Hitung FPS aktual bila badge aktif
    fpsFrames++
    if (time - fpsLastAt >= 1000) {
      if (fpsBadgeEl && perf.showFps) fpsBadgeEl.textContent = `${fpsFrames} FPS`
      fpsFrames = 0
      fpsLastAt = time
    }

    const key = innerWidth + 'x' + innerHeight
    if (key !== fitKey) { fitKey = key; fitCanvas(this) }

    move(dt)
    updateNpcs(dt)
    updateRemotes(dt)
    updateAnimals(dt)
    updateSocial(dt)
    updateLife(dt)
    castTick(performance.now())

    const auto = window.WorldAuto
    if (auto?.running && auto.target && !CAST) CAST = { auto: true, ph: 'wait', t0: performance.now(), tx: auto.target[0], ty: auto.target[1] }
    if (CAST?.auto && !auto?.running) CAST = null

    const hw = VW / (2 * Z), hh = VH / (2 * Z)
    camC.x = Math.min(Math.max(P.x * TS, hw), TW * TS - hw)
    camC.y = Math.min(Math.max(P.y * TS, hh), TH * TS - hh)
    this.cameras.main.centerOn(Math.round(camC.x * Z) / Z, Math.round(camC.y * Z) / Z)
    if (P.moving) { saveT += dt; if (saveT > 2000) { saveT = 0; savePos() } }

    const vx0 = Math.max(0, Math.floor((camC.x - hw) / TS)), vy0 = Math.max(0, Math.floor((camC.y - hh) / TS))
    const vx1 = Math.min(TW - 1, Math.floor((camC.x + hw) / TS)), vy1 = Math.min(TH - 1, Math.floor((camC.y + hh) / TS))
    const wx = weatherNow()

    if (window.MPW3 && window.MPW3.on) {
      if (!scn._bgOff) { const bg = this.cameras.main.backgroundColor; bg.alpha = 0; bg.alphaGL = 0; scn._bgOff = true }
      worldG.clear()
      spriteIdx = 0; finishSprites()
    } else {
      syncChunks(vx0, vy0, vx1, vy1)
      drawWorldLayer(vx0, vy0, vx1, vy1, wx)
    }
    drawUiLayer(wx)
    drawRemoteNames()

    if (Date.now() > msgUntil) {
      const hint = hintFor()
      if (hint !== lastHint) { lastHint = hint; if (hudEl) { hudEl.textContent = hint; hudEl.style.color = '' } }
    }
  }
}

game = new Phaser.Game({
  type: Phaser.CANVAS, canvas: cv, transparent: true, width: 400, height: 225, pixelArt: true, banner: false,
  audio: { noAudio: true }, input: false, scale: { mode: Phaser.Scale.NONE }, scene: [WorldScene],
})

window.MPW = {
  TW, TH, T, COL: MINI_C, getT, P, NPCS, ANIMALS, DOORS, HOUSES, STANDS, LAMPS, REMOTES, deco, prop, isOn, say, K: mapK,
  hourNow, darkAt,
  anchors: {
    danau: { id: 'danau', name: 'Danau Tenang', point: [S(30.5), S(38.5)] },
    sungai: { id: 'sungai', name: 'Sungai Jernih', point: [S(68.5), S(48.5)] },
    pantai: { id: 'pantai', name: 'Pantai Kampas', point: [S(110.5), S(44.5)] },
    rahasia: { id: 'rahasia', name: 'Kolam Rahasia', point: [S(84.5), S(65.5)] },
  },
  fishingTarget() { const [x, y] = facing(); return WATERS.has(getT(x, y)) ? { x, y, habitat: window.FishingHabitat.at(x, y) } : null },
  get CAST() { return CAST }, get VW() { return VW }, get VH() { return VH }, get WX() { return weatherNow() },
}
})()
