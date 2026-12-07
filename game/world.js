// Dunia terbuka (tab Dunia) v5: Phaser 3 (game/vendor/phaser.min.js).
// Lingkungan: hutan, sungai, air terjun, pantai, desa dengan kebun dan lampu, jalan setapak.
// Tanah diam dicache per chunk (canvas) supaya ringan di Android. Yang bergerak (air, rumput, pohon, hewan, cahaya) digambar tiap frame.
// Joystick, AKSI, dialog NPC, memancing (/api/cast), toko, dan tas tetap seperti sebelumnya.
(() => {
// Ukuran peta bisa dipilih pemain (Kecil/Sedang/Besar). Semua titik penting digeser
// dengan S(), ukuran rumah/danau/kolam tetap, jadi desa makin lapang tanpa merusak bentuk.
const MAP_SCALE = { kecil: 1, sedang: 1.35, besar: 1.7 }
let mapK = 1
try { mapK = MAP_SCALE[localStorage.getItem('mp-map')] || 1 } catch {}
const S = (v) => Math.round(v * mapK)
const TW = S(240), TH = S(160), TS = 16, CH = 8 // CH = ukuran satu chunk cache dalam tile
const T = { GRASS: 0, GRASS2: 1, SAND: 2, WATER: 3, SHALLOW: 4, TREE: 5, WALL: 6, PATH: 7, PLANK: 8, FLOWER: 9, ROCK: 10, DOOR: 11, ROOF: 12, RIVER: 13, FENCE: 14, DOCK: 15, PINE: 16, TGRASS: 17, BUSH: 18, BIRCH: 19, PROP: 20, CLIFF: 21, FALL: 22, SOIL: 23, COBBLE: 24 }
const SOLID = new Set([T.TREE, T.PINE, T.BIRCH, T.BUSH, T.WALL, T.WATER, T.ROCK, T.ROOF, T.RIVER, T.FENCE, T.PROP, T.CLIFF, T.FALL])
const TALL = new Set([T.TREE, T.PINE, T.BIRCH, T.BUSH, T.PROP]) // objek tinggi: digambar di lapisan objek, diurutkan dari atas ke bawah
const WATERS = new Set([T.WATER, T.SHALLOW, T.RIVER])
const ANIM = new Set([T.WATER, T.SHALLOW, T.RIVER, T.FALL, T.TGRASS]) // tile yang bergerak
const GROUND = new Set([T.GRASS, T.GRASS2, T.FLOWER, T.TGRASS, T.SAND])
const ROADABLE = new Set([T.GRASS, T.GRASS2, T.FLOWER, T.TGRASS, T.SAND, T.TREE, T.PINE, T.BIRCH, T.BUSH, T.PATH])
const ZONES = ['Padang Rumput', 'Desa Tepi Danau', 'Danau Tenang', 'Sungai Jernih', 'Pantai', 'Hutan Pinus', 'Hutan Tua', 'Kolam Rahasia']
const DIRS = [[0, 1], [-1, 0], [1, 0], [0, -1]] // 0 bawah, 1 kiri, 2 kanan, 3 atas
const WX_NAME = { cerah: 'Cerah', berawan: 'Mendung', hujan: 'Hujan' }
const ROAD = S(79) // jalan utama di baris 79-80
const map = new Uint8Array(TW * TH), zone = new Uint8Array(TW * TH)
const deco = new Uint8Array(TW * TH) // dekorasi kecil di atas tanah (jamur, bunga, pakis, tanaman kebun)
const prop = new Uint8Array(TW * TH) // jenis objek padat (sumur, lampu, bangku, dll), dipakai bila tile = T.PROP
const DOORS = [], NPCS = [], FIREFLY = [], ANIMALS = [], LAMPS = [], FLOCK = []
const REMOTES = window.MPRemote ? window.MPRemote.remotes : [] // pemain lain (multiplayer)
const REMOTE_PAL = ['#e07850', '#70c090', '#d07070', '#b0a0e0', '#e0c060', '#60b0d0', '#c08050', '#90c060']
const inMap = (x, y) => x >= 0 && y >= 0 && x < TW && y < TH
const getT = (x, y) => (inMap(x, y) ? map[y * TW + x] : T.WATER)
const setT = (x, y, v) => { if (inMap(x, y)) map[y * TW + x] = v }
const zoneAt = (x, y) => (inMap(x, y) ? ZONES[zone[y * TW + x]] : ZONES[2])
const ell = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
const riverX = (y) => S(120) + Math.round(3 * Math.sin(y / 10))
// acak deterministik dari posisi: peta selalu sama setiap server start
const hv = (x, y, s = 0) => { let h = Math.imul(x + 1013 * s + 17, 374761393) ^ Math.imul(y + 7 * s + 3, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
// noise halus: bercak besar untuk pola rumput, bunga, dan hutan
const patch = (x, y, s, k) => { const gx = x / k, gy = y / k, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy; const a = hv(ix, iy, s), b = hv(ix + 1, iy, s), c = hv(ix, iy + 1, s), d = hv(ix + 1, iy + 1, s); const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v }
// angka bulat 0..n-1 dari nilai acak (untuk posisi kecil di dalam tile)
const pos = (h, n, k = 0) => ((((h + k * 0.137) * 1009) % 1) * n) | 0
const openAt = (x, y) => { const t = getT(x, y); return !SOLID.has(t) && !WATERS.has(t) }
const nbr = (x, y, f) => DIRS.some(([dx, dy]) => f(x + dx, y + dy))

// rumah: atap dua baris, dinding, pintu di tengah bawah
function house(x, y, w, h, name, shop) {
  for (let i = 0; i < w; i++) { setT(x + i, y, T.ROOF); setT(x + i, y + 1, T.ROOF) }
  for (let j = 2; j < h; j++) for (let i = 0; i < w; i++) setT(x + i, y + j, T.WALL)
  const dx = x + Math.floor(w / 2), dy = y + h - 1
  setT(dx, dy, T.DOOR)
  DOORS.push({ x: dx, y: dy, name, shop })
}
// jalan setapak: hanya menimpa tanah dan pohon, tidak menimpa air, tebing, atau bangunan
function road(x, y) {
  if (!inMap(x, y) || !ROADABLE.has(getT(x, y))) return
  setT(x, y, T.PATH); prop[y * TW + x] = 0
}
// objek padat (sumur, lampu, bangku, tong, dll) hanya di tanah kosong
function put(x, y, kind, force) {
  if (!inMap(x, y)) return
  const t = getT(x, y)
  if (!force && !GROUND.has(t)) return
  if (force && (WATERS.has(t) || t === T.FALL || t === T.CLIFF)) return
  setT(x, y, T.PROP); prop[y * TW + x] = kind
  if (kind === 2) LAMPS.push({ x, y })
}
// pagar kotak dengan celah masuk (gate)
function fence(x0, y0, x1, y1, gate) {
  for (let x = x0; x <= x1; x++) { setT(x, y0, T.FENCE); setT(x, y1, T.FENCE) }
  for (let y = y0; y <= y1; y++) { setT(x0, y, T.FENCE); setT(x1, y, T.FENCE) }
  if (gate) setT(gate[0], gate[1], T.PATH)
}
function soil(x0, y0, x1, y1) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) setT(x, y, T.SOIL) }
// tile tempat berdiri yang paling dekat dari (x, y)
function freeNear(x, y) {
  for (let r = 0; r <= 3; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const a = x + dx, b = y + dy
    if (openAt(a, b) && getT(a, b) !== T.DOOR && !prop[b * TW + a]) return [a, b]
  }
  return [x, y]
}
// hewan kecil: mode 0 darat, 1 air (danau, sungai, pantai), 2 terbang (kupu-kupu)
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

// Peta dibuat dari posisi tetap (hash), jadi selalu sama setiap server start
function gen() {
  // 1. dasar: bercak rumput, bunga, dan rumput tinggi
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    let v = patch(x, y, 1, 9) > 0.56 ? T.GRASS2 : T.GRASS
    if (patch(x, y, 2, 6) > 0.66 && hv(x, y, 4) < 0.18) v = T.FLOWER
    else if (v === T.GRASS && patch(x, y, 3, 5) > 0.6) v = T.TGRASS
    setT(x, y, v)
  }
  // 2. zona (yang khusus dicek dulu)
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const i = y * TW + x
    if (ell(x, y, S(150), S(120), 8, 7) <= 1.2) zone[i] = 7
    else if (x >= S(186)) { zone[i] = 4; setT(x, y, T.SAND) }
    else if (ell(x, y, S(56), S(56), 19, 13) <= 1.2) zone[i] = 2
    else if (x >= S(44) && x < S(108) && y >= S(62) && y < S(98)) zone[i] = 1
    else if (x < S(60) && y < S(40)) zone[i] = 5
    else if (x >= S(140) && x < S(200) && y < S(50)) zone[i] = 6
    else if (x < S(70) && y >= S(112)) zone[i] = 6
    else zone[i] = 0
  }
  // 3. air: danau dengan tepi pasir, laut di timur, kolam rahasia
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const d = ell(x, y, S(56), S(56), 17, 11)
    if (d <= 0.8) setT(x, y, T.WATER)
    else if (d <= 1) setT(x, y, T.SHALLOW)
    else if (d <= 1.22 && GROUND.has(getT(x, y))) setT(x, y, T.SAND)
    if (x >= S(214)) setT(x, y, T.WATER)
    else if (x >= S(212)) setT(x, y, T.SHALLOW)
    const p = ell(x, y, S(150), S(120), 6, 5)
    if (p <= 0.5) setT(x, y, T.WATER)
    else if (p <= 1.1) setT(x, y, T.ROCK)
  }
  // air terjun: tebing batu di utara kolam hutan tua, air jatuh ke kolam
  for (let y = S(20); y <= S(25); y++) for (let x = S(141); x <= S(157); x++) setT(x, y, T.CLIFF)
  for (let x = S(141); x <= S(157); x++) setT(x, S(26), T.ROCK)
  for (let y = S(26); y <= S(27); y++) for (let x = S(147); x <= S(150); x++) setT(x, y, T.FALL)
  for (let y = S(28); y <= S(35); y++) for (let x = S(141); x <= S(157); x++) {
    const e = ell(x, y, S(148.5), S(31), 5.5, 3)
    if (e <= 1) setT(x, y, T.WATER)
    else if (e <= 1.2) setT(x, y, T.SHALLOW)
  }
  // 4. pohon, semak, dan batu sesuai zona, dengan bercak kosong supaya tidak rata
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const g = getT(x, y), z = zone[y * TW + x]
    if (g !== T.GRASS && g !== T.GRASS2 && g !== T.FLOWER && g !== T.TGRASS) continue
    const r = hv(x, y, 5), pt = patch(x, y, 7, 10)
    if (z === 5) { if (pt < 0.66 && r < 0.6) setT(x, y, T.PINE); else if (r < 0.01) setT(x, y, T.ROCK) }
    else if (z === 6) { if (patch(x, y, 8, 12) > 0.5 && r < 0.3) setT(x, y, T.BIRCH); else if (pt < 0.7 && r < 0.42) setT(x, y, T.TREE) }
    else if (z === 0) { if (r < 0.012) setT(x, y, T.TREE); else if (patch(x, y, 9, 7) > 0.64 && r < 0.3) setT(x, y, T.BUSH); else if (r > 0.992) setT(x, y, T.ROCK) }
    else if (z === 2 || z === 7) { if (r < 0.05) setT(x, y, T.BUSH) }
  }
  // 5. sungai Jernih mengalir dari utara ke selatan
  for (let y = 0; y < TH; y++) { const c = riverX(y); for (let x = c - 1; x <= c + 1; x++) { setT(x, y, T.RIVER); zone[y * TW + x] = 3 } }
  // 6. desa: toko ikan dan tiga rumah warga, semua menghadap jalan utama
  house(S(74), S(68), 8, 6, 'Toko Ikan', true)
  house(S(88), S(68), 6, 5, 'Rumah Pak Dodo', false)
  house(S(100), S(70), 6, 5, 'Rumah Bu Ani', false)
  house(S(112), S(68), 7, 6, 'Rumah Kakek', false)
  // 7. jalan setapak: jalan utama, cabang ke tiap area, dan jalan dari pintu ke jalan utama
  for (let x = S(8); x < S(212); x++) for (const y of [ROAD, ROAD + 1]) road(x, y)
  for (let y = S(8); y < ROAD; y++) for (const x of [S(30), S(31)]) road(x, y)
  for (let y = 0; y < ROAD; y++) for (const x of [S(160), S(161)]) road(x, y)
  for (let y = ROAD + 2; y < TH; y++) for (const x of [S(40), S(41)]) road(x, y)
  for (let y = ROAD + 2; y < S(114); y++) for (const x of [S(149), S(150)]) road(x, y)
  for (let y = S(81); y < S(112); y++) for (const x of [S(180), S(181)]) road(x, y)
  for (let y = S(68); y < ROAD; y++) for (const x of [S(56), S(57)]) road(x, y)
  for (let x = S(152); x <= S(160); x++) for (const y of [S(36), S(37)]) road(x, y)
  for (const d of DOORS) for (let y = d.y + 1; y < ROAD; y++) road(d.x, y)
  // jembatan di sungai dan dermaga di pantai
  const ca = riverX(ROAD), cb = riverX(ROAD + 1)
  for (let x = Math.min(ca, cb) - 1; x <= Math.max(ca, cb) + 1; x++) for (const y of [ROAD, ROAD + 1]) setT(x, y, T.PLANK)
  for (let x = S(208); x <= S(221); x++) for (const y of [ROAD, ROAD + 1]) setT(x, y, T.DOCK)
  // Dermaga danau, jalur air terjun, dan pos pemancing pantai.
  for (let y = S(64); y <= S(69); y++) for (const x of [S(56), S(57)]) setT(x, y, T.DOCK)
  for (let x = S(148); x <= S(160); x++) road(x, S(37))
  house(S(196), S(67), 7, 6, 'Pos Pemancing Pantai', true)
  for (let y = S(73); y < ROAD; y++) road(S(199), y)
  house(S(64), S(83), 7, 5, 'Balai Pemancing', false)
  for (let y = S(81); y <= S(82); y++) road(S(67), y)
  for (const [x, y] of [[55, 69], [118, 85], [207, 78], [149, 113]]) put(S(x), S(y), 2, true)
  // 8. desa: plaza sumur, pagar, dan kebun
  for (let y = S(62); y <= S(66); y++) for (let x = S(94); x <= S(98); x++) if (GROUND.has(getT(x, y))) setT(x, y, T.COBBLE)
  for (let x = S(84); x <= S(86); x++) setT(x, S(74), T.FENCE)
  fence(S(61), S(69), S(70), S(78), [S(65), S(78)]) // kebun barat
  fence(S(121), S(66), S(132), S(76), [S(121), S(74)]) // kebun timur
  soil(S(62), S(70), S(69), S(77))
  soil(S(122), S(67), S(131), S(75))
  for (let x = S(116); x <= S(120); x++) road(x, S(74)) // jalan kecil ke kebun timur
  // 9. objek: sumur, lampu, bangku, tong, peti, dan dekorasi lain
  put(S(96), S(64), 1, true)
  for (const x of [59, 76, 97, 109, 123]) put(S(x), S(78), 2)
  for (const x of [84, 96, 112, 140]) put(S(x), S(82), 3)
  put(S(82), S(73), 7); put(S(83), S(74), 8); put(S(94), S(73), 10); put(S(120), S(70), 9); put(S(62), S(81), 6)
  put(S(203), S(82), 11); put(S(192), S(88), 5); put(S(196), S(74), 5)
  put(S(34), S(30), 5); put(S(12), S(20), 4); put(S(48), S(14), 4); put(S(170), S(20), 4); put(S(180), S(30), 5); put(S(40), S(92), 4)
  // 10. dekorasi kecil: tanaman kebun, jamur, bunga, pakis, kerang, dan teratai
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const i = y * TW + x, t = getT(x, y), z = zone[i], h = hv(x, y, 13), g = hv(x, y, 14)
    if (t === T.SOIL) { if (h < 0.42) deco[i] = 13 + ((g * 4) | 0); continue }
    if (t === T.SAND) { if (h < 0.03) deco[i] = 10; continue }
    if (WATERS.has(t) || t === T.FALL) {
      if (t === T.SHALLOW && h < 0.3 && nbr(x, y, (a, b) => openAt(a, b))) deco[i] = 12
      else if (t === T.WATER && h < 0.03 && nbr(x, y, (a, b) => openAt(a, b))) deco[i] = 11
      continue
    }
    if (!GROUND.has(t)) continue
    if (h < 0.4 && nbr(x, y, (a, b) => getT(a, b) === T.RIVER)) { deco[i] = 12; continue }
    if (z === 5) { if (h < 0.09 && patch(x, y, 15, 6) > 0.45) deco[i] = 4; else if (h < 0.03) deco[i] = 1 + ((g * 2) | 0); else if (h < 0.06) deco[i] = 17 }
    else if (z === 6) { if (h < 0.03) deco[i] = 2; else if (h < 0.07) deco[i] = 4; else if (h < 0.1) deco[i] = 19; else if (h < 0.13) deco[i] = 17 }
    else if (z === 0 || z === 7) { if (patch(x, y, 11, 7) > 0.6 && h < 0.13) deco[i] = 5 + ((g * 3) | 0); else if (h < 0.1) deco[i] = 9; else if (h < 0.14) deco[i] = 8; else if (h < 0.16) deco[i] = 3; else if (h < 0.18) deco[i] = 19 }
    else if (z === 1) { if (h < 0.12) deco[i] = 9; else if (h < 0.2) deco[i] = 5 + ((g * 3) | 0); else if (h < 0.22) deco[i] = 8 }
    else if (z === 2) { if (h < 0.07) deco[i] = 9; else if (h < 0.12) deco[i] = 8 }
  }
  // 11. NPC: tiap orang punya lokasi untuk pagi (m), siang (n), sore (a), petang (e), malam (z)
  const NPC_DEF = [
    { name: 'Pak Ruli', color: '#e0a040', work: 'rake', spots: [[96, 67], [96, 83], [84, 76], [102, 77], [93, 77]], lines: ['Selamat datang di Desa Tepi Danau!', 'Toko ikan ada di rumah paling kiri, di tepi jalan utama. Hadap pintunya lalu tekan Aksi.', 'Dari jalan utama, belok ke selatan di dekat ujung timur. Di sana ada kolam rahasia. Batunya dipecah dengan menghadapnya lalu tekan Aksi.'] },
    { name: 'Bu Sari', color: '#c060c0', work: 'water', spots: [[63, 72], [84, 83], [66, 76], [91, 75], [99, 75]], lines: ['Lempar pancing dengan menghadap air lalu tekan Aksi.', 'Kalau sedang hujan, ikan kadang lebih banyak menyambar, lho.'] },
    { name: 'Kiki', color: '#40c0e0', work: 'guard', spots: [[205, 82], [210, 78], [202, 84], [204, 78], [196, 84]], lines: ['Ombaknya gede hari ini!', 'Dari dermaga kadang ada ikan besar muncul.'] },
    { name: 'Pak Dodo', color: '#8fbf5a', work: 'fish', spots: [[118, 88], [110, 86], [118, 84], [91, 76], [89, 74]], lines: ['Sungai ini jernih sekali. Ikan Nila suka di pinggir batu.', 'Mau mancing di sungai? Hadap airnya lalu tekan Aksi.'] },
    { name: 'Kakek Tono', color: '#b0b0c8', work: 'none', spots: [[56, 70], [140, 83], [146, 106], [126, 79], [112, 76]], lines: ['Dulu kolam rahasia itu penuh ikan emas.', 'Hati-hati, kalau hujan jalan ke hutan bisa licin.'] },
  ]
  const homes = DOORS.filter((d) => !d.shop)
  let ni = 0
  for (const d of NPC_DEF) {
    d.spots = d.spots.map(([x, y]) => freeNear(S(x), S(y)))
    if (homes.length) { const hd = homes[ni++ % homes.length]; d.home = freeNear(hd.x, hd.y + 1) || [hd.x, hd.y + 1] }
    const s0 = d.spots[0]
    Object.assign(d, { x: s0[0] + 0.5, y: s0[1] + 0.5, gx: s0[0] + 0.5, gy: s0[1] + 0.5, per: -1, wait: 1000 + hv(s0[0], s0[1], 40) * 2000, dir: 0, walk: 0, moving: false, act: false, stuck: 0, tx: undefined, ty: undefined })
    if (d.work === 'fish') for (let fx = s0[0]; fx < TW; fx++) if (WATERS.has(getT(fx, s0[1]))) { d.fx = fx + 0.5; d.fy = s0[1] + 0.5; break }
    NPCS.push(d)
  }
  // 12. hewan kecil di danau, sungai, pantai, hutan, dan desa
  spawn('bebek', 3, S(56), S(56), 8, 1)
  spawn('ikan', 8, S(56), S(56), 12, 1)
  spawn('ikan', 3, S(148.5), S(31), 4, 1)
  spawn('ikan', 4, S(121), S(88), 4, 1)
  spawn('ikan', 4, S(224), S(84), 6, 1)
  spawn('kelinci', 5, S(28), S(58), 10, 0)
  spawn('kelinci', 4, S(102), S(104), 12, 0)
  spawn('kelinci', 3, S(150), S(112), 8, 0)
  spawn('ayam', 4, S(96), S(74), 5, 0)
  spawn('burung', 5, S(20), S(24), 10, 0)
  spawn('burung', 4, S(184), S(100), 12, 0)
  spawn('kupu', 14, S(110), S(50), 60, 2)
  for (let i = 0; i < 60; i++) FIREFLY.push({ x: 4 + hv(i, 1, 30) * (TW - 8), y: 4 + hv(i, 2, 31) * (TH - 8), p: hv(i, 3, 32) * 6 })
  FLOCK.push({ y: S(30), sp: 20, off: 0 }, { y: S(42), sp: 14, off: 400 })
}
gen()

// peta kecil: digambar sekali ke kanvas, lalu dipakai sebagai tekstur Phaser
const MINI_C = { 0: '#5aa548', 1: '#4f9a3c', 2: '#e8d38a', 3: '#2f6fb5', 4: '#5aa6d8', 5: '#2a6a36', 6: '#e8c9a0', 7: '#b8925e', 8: '#9a6a3e', 9: '#6fb856', 10: '#7a7a7a', 11: '#5a3216', 12: '#a33b3b', 13: '#3a7fc2', 14: '#8a5a2b', 15: '#8a5a2b', 16: '#14462a', 17: '#63a84f', 18: '#2b6b34', 19: '#8fc85a', 20: '#7a4e26', 21: '#4a4d5a', 22: '#3d4252', 23: '#7a5a3a', 24: '#9b988f' }
const mmCv = document.createElement('canvas')
mmCv.width = TW; mmCv.height = TH
const mmCx = mmCv.getContext('2d')
for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) { mmCx.fillStyle = MINI_C[getT(x, y)] || '#000'; mmCx.fillRect(x, y, 1, 1) }

// ---------- gambar: tanah (dicache per chunk), objek tinggi, animasi, dan hewan ----------
let G = null // target gambar: worldG (Phaser) atau canvas chunk (shim)
const rect = (c, x, y, w, h, a) => { G.fillStyle(parseInt(c.slice(1), 16), a ?? 1); G.fillRect(x, y, w, h) }
const cgShim = (ctx) => ({
  fillStyle(c, a) { ctx.fillStyle = '#' + c.toString(16).padStart(6, '0'); ctx.globalAlpha = a },
  fillRect(x, y, w, h) { ctx.fillRect(x, y, w, h) },
  drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) { ctx.globalAlpha = 1; ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) },
})

// ---------- aset nyata (Kenney CC0): Tiny Town 16 px + Tiny Farm untuk hewan ----------
const TOWN = new Image(), FARM = new Image()
TOWN.src = '/assets/tiny-town.png'
FARM.src = '/assets/tiny-farm.png'
let TOWN_OK = false, FARM_OK = false
TOWN.onload = () => { TOWN_OK = true; resetChunks() }
FARM.onload = () => { FARM_OK = true }
// hanya bisa dipakai saat menggambar chunk (canvas). Phaser Graphics tidak punya drawImage.
const blit = (img, r, c, px, py, gap) => {
  if (!G.drawImage) return false
  G.drawImage(img, c * (16 + gap), r * (16 + gap), 16, 16, px, py, 16, 16)
  return true
}
const town = (r, c, px, py) => TOWN_OK && blit(TOWN, r, c, px, py, 1)
const farm = (r, c, px, py) => FARM_OK && blit(FARM, r, c, px, py, 0)

// angin: -1..1, dipakai untuk goyang rumput, pohon, dan pakis
const windAt = (x, y) => Math.sin(tAll / 900 + x * 0.45 + y * 0.2) * 0.6 + Math.sin(tAll / 2300 - x * 0.1) * 0.4

function grassBase(px, py, h, alt) {
  rect(alt ? '#4f9a3c' : '#5aa548', px, py, TS, TS)
  rect(h < 0.5 ? '#65b355' : '#4c9238', px + pos(h, 12, 1) + 2, py + pos(h, 12, 3) + 2, 3, 2)
  rect('#3f8430', px + pos(h, 11, 5) + 2, py + pos(h, 11, 7) + 3, 2, 1)
}

// tanah dan objek diam: digambar sekali ke chunk
function drawGround(t, x, y, px, py) {
  const h = hv(x, y, 6)
  if (t === T.GRASS || t === T.GRASS2 || t === T.TGRASS) {
    if (!town(0, h < 0.2 ? 1 : 0, px, py)) grassBase(px, py, h, t === T.GRASS2)
    // bintik rumput per tile memecah kesan kotak-kotak pada tileset
    const g1 = hv(x, y, 26), g2 = hv(x, y, 27)
    rect(t === T.GRASS2 ? '#4a9236' : '#52a042', px + pos(g1, 12, 1) + 2, py + pos(g1, 12, 4) + 2, 2, 1, 0.5)
    if (g2 < 0.4) rect('#3f8a30', px + pos(g2, 12, 7) + 2, py + pos(g2, 12, 9) + 3, 1, 2, 0.45)
  }
  else if (t === T.FLOWER) {
    if (!town(0, 2, px, py)) {
      grassBase(px, py, h, false)
      for (let k = 0; k < 3; k++) rect(['#ff8fb0', '#ffe066', '#ffffff', '#c59cff'][pos(h, 4, k)], px + pos(h, 12, k + 2) + 2, py + pos(h, 12, k + 5) + 2, 2, 2)
    }
  }
  else if (t === T.SAND) {
    if (!town(2, 1, px, py)) { rect('#e8d38a', px, py, TS, TS); rect('#d4bb73', px + pos(h, 12, 1) + 2, py + pos(h, 12, 3) + 2, 3, 1); rect('#f3e6aa', px + pos(h, 10, 5) + 3, py + pos(h, 10, 7) + 4, 2, 1) }
    const s1 = hv(x, y, 28)
    rect('#cdb072', px + pos(s1, 12, 2) + 2, py + pos(s1, 12, 6) + 2, 2, 1, 0.5)
    if (s1 < 0.5) rect('#f7ecc0', px + pos(s1, 12, 8) + 2, py + pos(s1, 11, 9) + 3, 1, 1, 0.6)
  }
  else if (t === T.WATER) { rect('#2f6fb5', px, py, TS, TS); rect('#2a64a6', px + pos(h, 11, 2) + 2, py + pos(h, 12, 4) + 2, 4, 1); rect('#3a7cc2', px + pos(h, 10, 8) + 1, py + pos(h, 11, 9) + 5, 3, 1) }
  else if (t === T.SHALLOW) { rect('#5aa6d8', px, py, TS, TS); rect('#7cc1e6', px + pos(h, 12, 1) + 2, py + pos(h, 12, 3) + 2, 3, 1); if (h < 0.25) rect('#e8d38a', px + 1, py + 12, 5, 3, 0.45) }
  else if (t === T.RIVER) { rect('#3a7fc2', px, py, TS, TS); rect('#2f6fb0', px + pos(h, 11, 2) + 2, py + pos(h, 12, 4) + 2, 4, 1) }
  else if (t === T.FALL) { rect('#3d4252', px, py, TS, TS); rect('#2c3040', px, py + 12, TS, 4); rect('#5a6078', px + 2, py + 2, 3, 2) }
  else if (t === T.PATH) {
    if (!town(2, 1, px, py)) {
      rect('#b8925e', px, py, TS, TS)
      rect('#a97f4c', px + pos(h, 12, 1) + 2, py + pos(h, 12, 3) + 2, 2, 1); rect('#c9a474', px + pos(h, 10, 6) + 3, py + pos(h, 10, 2) + 3, 3, 1)
    }
    // sedikit lebih gelap dari pasir pantai, plus butiran
    rect('#8d6a3e', px, py, TS, TS, 0.1)
    const p1 = hv(x, y, 29)
    rect('#9c7748', px + pos(p1, 12, 3) + 2, py + pos(p1, 12, 5) + 3, 3, 1, 0.4)
    if (p1 < 0.45) rect('#cbb083', px + pos(p1, 12, 9) + 2, py + pos(p1, 12, 8) + 2, 1, 1, 0.5)
    // tepi jalan lebih gelap bila bersebelahan dengan rumput
    if (GROUND.has(getT(x, y - 1))) rect('#8d6a3e', px, py, TS, 1)
    if (GROUND.has(getT(x, y + 1))) rect('#8d6a3e', px, py + TS - 1, TS, 1)
    if (GROUND.has(getT(x - 1, y))) rect('#8d6a3e', px, py, 1, TS)
    if (GROUND.has(getT(x + 1, y))) rect('#8d6a3e', px + TS - 1, py, 1, TS)
  }
  else if (t === T.COBBLE) { if (!town(10, 6, px, py)) { rect('#9b988f', px, py, TS, TS); rect('#7d7a72', px, py + 7, TS, 1); rect('#7d7a72', px, py + 15, TS, 1); rect('#7d7a72', px + (y & 1 ? 4 : 11), py, 1, 7); rect('#7d7a72', px + (y & 1 ? 11 : 4), py + 8, 1, 7); rect('#b5b2a8', px + 2 + (h > 0.5 ? 6 : 0), py + 2, 4, 2) } }
  else if (t === T.PLANK || t === T.DOCK) {
    const dock = t === T.DOCK
    rect(dock ? '#8a5a2e' : '#9a6a3e', px, py, TS, TS)
    // papan disusun mendatar supaya terbaca sebagai titian, bukan pagar
    for (let i = 0; i < TS; i += 4) {
      rect('#6b3d1e', px, py + i, TS, 1)
      rect(dock ? '#9a6a3a' : '#aa7a4a', px + (i & 4 ? 0 : 2), py + i + 1, TS - 2, 1, 0.5)
    }
    rect('#6b3d1e', px + (y & 1 ? 5 : 11), py, 1, TS)
    if (dock) { rect('#5a3418', px, py, TS, 1); rect('#5a3418', px, py + TS - 1, TS, 1) }
  }
  else if (t === T.WALL) {
    // bata 6,1 sebagai dinding, 7,0 sesekali jadi jendela, 6,0 di ujung kiri sebagai tiang
    const win = hv(x, y, 9) < 0.28, edge = getT(x - 1, y) !== T.WALL && getT(x - 1, y) !== T.ROOF
    if (!town(win ? 7 : (edge ? 6 : 6), win ? 0 : (edge ? 0 : 1), px, py)) {
      rect('#e8c9a0', px, py, TS, TS); rect('#d9b48a', px, py, TS, 1); rect('#b8925e', px, py + TS - 2, TS, 2); rect('#d6b08a', px + TS - 1, py, 1, TS - 2)
      if (h < 0.5) { rect('#8a5a2b', px + 3, py + 4, 10, 1); rect('#4fc3ff', px + 4, py + 5, 8, 5); rect('#ffffff', px + 7, py + 5, 1, 5); rect('#ff8fb0', px + 4, py + 10, 2, 1); rect('#ff8fb0', px + 9, py + 10, 2, 1) }
    }
  }
  else if (t === T.ROOF) {
    const top = getT(x, y - 1) !== T.ROOF, bot = getT(x, y + 1) !== T.ROOF
    if (!town(top ? 4 : (bot ? 4 : 5), top ? 4 : (bot ? 5 : 4), px, py)) { rect(h < 0.5 ? '#a33b3b' : '#b04a3c', px, py, TS, TS); rect('#7a2828', px, py + (y & 1 ? 4 : 9), TS, 1); rect('#7a2828', px + ((x & 1) ? 0 : 8), py + (y & 1 ? 0 : 4), 1, 4); rect('#c8603f', px + 2, py + 1, 4, 1) } }
  else if (t === T.DOOR) { if (!town(7, 3, px, py)) { rect('#5a3418', px, py, TS, TS); rect('#8c5a2b', px + 3, py + 2, 10, 14); rect('#6b3d1e', px + 3, py + 8, 10, 1); rect('#ffd84d', px + 10, py + 9, 2, 2) } }
  else if (t === T.FENCE) {
    if (!town(0, 0, px, py)) grassBase(px, py, h, false)
    if (!town(3, 9, px, py)) {
      rect('#8a5a2b', px + 1, py + 4, 2, 12); rect('#8a5a2b', px + 13, py + 4, 2, 12)
      rect('#8a5a2b', px, py + 6, 16, 2); rect('#8a5a2b', px, py + 11, 16, 2)
      rect('#6b3d1e', px + 1, py + 13, 2, 1); rect('#6b3d1e', px + 13, py + 13, 2, 1)
    }
  }
  else if (t === T.ROCK) { rect('#5d606b', px, py, TS, TS); rect('#8c8f99', px + 2, py + 2, 10, 10); rect('#b0b3bd', px + 4, py + 3, 4, 2); if (h < 0.3) rect('#4f8a3c', px + 9, py + 9, 3, 2) }
  else if (t === T.CLIFF) { rect('#4a4d5a', px, py, TS, TS); rect('#565a68', px, py + ((y % 3) * 5) + 2, TS, 2); rect('#3a3d48', px + pos(h, 10, 2) + 2, py, 1, 6) }
  else if (t === T.SOIL) {
    rect(h < 0.5 ? '#7c5533' : '#75502f', px, py, TS, TS)
    for (let k = 0; k < 4; k++) {
      const fx = pos(h, 9, k) + 2, fy = pos(h, 12, k + 2) + 2
      rect('#5c3d24', px + fx, py + fy, 4, 1)
      rect('#8f6540', px + fx + 1, py + fy + 4, 2, 1)
    }
    if (getT(x, y - 1) !== T.SOIL) rect('#5c3d24', px, py, TS, 2)
    if (getT(x - 1, y) !== T.SOIL) rect('#5c3d24', px, py, 2, TS)
  }
  else if (TALL.has(t)) { if (!town(0, h < 0.35 ? 1 : 0, px, py)) grassBase(px, py, h, false); if (t !== T.PROP) rect('#0b3a1a', px + 2, py + 12, 12, 3, 0.22) }
  else grassBase(px, py, h, false)
}

// dekorasi diam (jamur, bunga, batu, tanaman kebun, dll). Pakis dan ilalang digambar di drawDecoAnim
function drawDeco(d, px, py, h) {
  if (d === 1 || d === 2) {
    const cap = d === 1 ? '#d9473a' : '#a0622d'
    for (let k = 0; k < (d === 1 ? 1 : 3); k++) {
      const bx = px + 3 + k * 4 + pos(h, 2, k) * 2, by = py + 9 + (k % 2) * 3
      rect('#f3e6c8', bx + 1, by + 2, 2, 3); rect(cap, bx, by, 4, 2); rect('#ffffff', bx + 1, by, 1, 1)
    }
  }
  else if (d === 3) { rect('#8c8f99', px + 4, py + 9, 7, 4); rect('#b0b3bd', px + 5, py + 9, 3, 1); rect('#5d606b', px + 4, py + 12, 7, 1) }
  else if (d >= 5 && d <= 7) {
    const c = d === 5 ? '#e8506a' : d === 6 ? '#7ab4ff' : '#ffd84d'
    for (let k = 0; k < 3; k++) { const fx = px + 2 + pos(h, 12, k), fy = py + 3 + pos(h, 8, k + 3); rect('#3f8a36', fx, fy + 2, 1, 3); rect(c, fx - 1, fy, 3, 2); rect('#fff6c0', fx, fy, 1, 1) }
  }
  else if (d === 8) { for (let k = 0; k < 3; k++) rect(k & 1 ? '#6bbf4f' : '#4f9a3c', px + pos(h, 11, k + 1) + 2, py + pos(h, 11, k + 4) + 3, 2, 2) }
  else if (d === 9) { rect('#3f8a36', px + 5, py + 8, 1, 5); rect('#3f8a36', px + 7, py + 6, 1, 7); rect('#3f8a36', px + 9, py + 9, 1, 4) }
  else if (d === 10) { rect('#fff0e0', px + 6, py + 10, 4, 2); rect('#f0a0b0', px + 7, py + 10, 2, 1) }
  else if (d === 11) { rect('#3f9a4a', px + 3, py + 7, 10, 5); rect('#3f9a4a', px + 5, py + 5, 6, 9); rect('#2f7a36', px + 6, py + 8, 4, 1) }
  else if (d === 13) { rect('#5fae48', px + 3, py + 6, 10, 7); rect('#7bc85a', px + 5, py + 4, 6, 3); rect('#3f8a36', px + 7, py + 8, 2, 2) }
  else if (d === 14) { for (let k = 0; k < 3; k++) { rect('#4f9a3c', px + 4 + k * 4, py + 4, 1, 6); rect('#3f8a36', px + 3 + k * 4, py + 4, 1, 2); rect('#f08a2a', px + 3 + k * 4, py + 10, 3, 2) } }
  else if (d === 15) { rect('#4f9a3c', px + 3, py + 6, 10, 6); rect('#e04a3a', px + 4, py + 7, 2, 2); rect('#e04a3a', px + 9, py + 9, 2, 2); rect('#e04a3a', px + 6, py + 10, 2, 2) }
  else if (d === 16) { rect('#7bd06a', px + 7, py + 9, 1, 4); rect('#7bd06a', px + 5, py + 8, 2, 1); rect('#7bd06a', px + 8, py + 8, 2, 1) }
  else if (d === 17) { rect('#d9833a', px + 3, py + 5, 2, 1); rect('#b5542a', px + 9, py + 10, 2, 1); rect('#c9a04a', px + 6, py + 3, 2, 1); rect('#d9833a', px + 12, py + 7, 2, 1) }
  else if (d === 19) { rect('#4f9a3c', px + 7, py + 8, 1, 6); rect('#ffffff', px + 6, py + 5, 3, 3); rect('#ffe066', px + 7, py + 6, 1, 1) }
}

// objek tinggi (pohon, semak, benda kebun), digambar tiap frame agar bisa bergoyang dan tertutup karakter sesuai kedalaman
function drawTall(t, x, y, px, py) {
  const h = hv(x, y, 7), sw = windAt(x, y) * 1.4 | 0
  if (t === T.TREE) {
    rect('#6b3d1e', px + 6, py + 8, 4, 8)
    const c = h < 0.5 ? '#1f5a2e' : '#2a6a36'
    rect(c, px + 1 + sw, py - 4, 14, 10); rect(c, px + 3 + sw, py - 7, 10, 4); rect(c, px + 5 + sw, py - 9, 6, 2)
    rect('#3f8f47', px + 3 + sw, py - 6, 5, 3); rect('#3f8f47', px + 8 + sw, py - 3, 3, 2)
    rect('#14401f', px + 2 + sw, py + 4, 12, 2)
    if (h > 0.7) rect('#e8506a', px + 10 + sw, py - 1, 1, 1)
  }
  else if (t === T.PINE) {
    rect('#5a3418', px + 7, py + 10, 2, 6)
    rect('#14462a', px + 2 + sw, py + 5, 12, 5); rect('#14462a', px + 4 + sw, py + 1, 8, 4); rect('#14462a', px + 6 + sw, py - 3, 4, 4)
    rect('#1f6038', px + 3 + sw, py + 6, 3, 1); rect('#1f6038', px + 5 + sw, py + 2, 3, 1); rect('#1f6038', px + 6 + sw, py - 2, 2, 1)
  }
  else if (t === T.BIRCH) {
    rect('#ece8dc', px + 6, py + 4, 3, 12); rect('#3a3a3a', px + 6, py + 7, 1, 1); rect('#3a3a3a', px + 7, py + 12, 1, 1)
    const c = h < 0.5 ? '#8fc85a' : '#a2d46a'
    rect(c, px + 2 + sw, py - 4, 12, 8); rect(c, px + 4 + sw, py - 6, 8, 2); rect('#6fae48', px + 3 + sw, py + 2, 10, 2); rect('#c6ea8a', px + 5 + sw, py - 3, 3, 2)
  }
  else if (t === T.BUSH) {
    rect('#2b6b34', px + 1, py + 4, 14, 10); rect('#2b6b34', px + 3, py + 2, 10, 3)
    rect('#3f8f47', px + 4 + sw, py + 5, 4, 2); rect('#3f8f47', px + 9, py + 8, 3, 2)
    if (h < 0.25) { rect('#e8506a', px + 6, py + 7, 2, 2); rect('#e8506a', px + 10, py + 10, 2, 2) }
  }
  else if (t === T.PROP) drawProp(prop[y * TW + x], px, py)
}

function drawProp(k, px, py) {
  if (k === 1) { // sumur
    rect('#8a8f99', px + 2, py + 7, 12, 8); rect('#a8adb7', px + 2, py + 7, 12, 1); rect('#5d606b', px + 2, py + 14, 12, 1)
    rect('#1d3f6e', px + 4, py + 9, 8, 3); rect('#6b3d1e', px + 3, py + 1, 2, 7); rect('#6b3d1e', px + 11, py + 1, 2, 7)
    rect('#a33b3b', px + 1, py - 1, 14, 3); rect('#7a2828', px + 1, py + 2, 14, 1); rect('#8a5a2b', px + 7, py + 3, 2, 4)
  }
  else if (k === 2) { // lampu jalan
    rect('#4a4a55', px + 7, py + 3, 2, 12); rect('#3a3a45', px + 5, py + 14, 6, 2)
    rect('#3a3a45', px + 4, py - 2, 8, 2); rect('#ffe08a', px + 5, py, 6, 5); rect('#fff6c8', px + 6, py + 1, 4, 3)
  }
  else if (k === 3) { // bangku
    rect('#8a5a2b', px + 1, py + 8, 14, 2); rect('#8a5a2b', px + 1, py + 5, 14, 1); rect('#6b3d1e', px + 2, py + 10, 2, 4); rect('#6b3d1e', px + 12, py + 10, 2, 4)
  }
  else if (k === 4) { // tunggul
    rect('#6b3d1e', px + 3, py + 7, 10, 7); rect('#c8a06a', px + 4, py + 6, 8, 2); rect('#a8803f', px + 6, py + 7, 4, 1)
  }
  else if (k === 5) { // batang kayu tumbang
    rect('#6b3d1e', px + 1, py + 8, 14, 5); rect('#8a5a2b', px + 1, py + 8, 14, 1); rect('#d8b07a', px + 1, py + 9, 2, 3); rect('#5a3418', px + 3, py + 11, 10, 1)
  }
  else if (k === 6) { // papan petunjuk
    rect('#6b3d1e', px + 7, py + 5, 2, 11); rect('#c79a5a', px + 2, py + 1, 12, 6); rect('#7a4e26', px + 2, py + 1, 12, 1)
    rect('#5a3418', px + 4, py + 3, 8, 1); rect('#5a3418', px + 4, py + 5, 5, 1)
  }
  else if (k === 7) { // tong
    rect('#8a5a2b', px + 3, py + 4, 10, 11); rect('#a36f3a', px + 4, py + 4, 8, 1); rect('#4a4a55', px + 3, py + 7, 10, 1); rect('#4a4a55', px + 3, py + 12, 10, 1)
  }
  else if (k === 8) { // peti kayu
    rect('#b58a4a', px + 2, py + 5, 12, 10); rect('#7a4e26', px + 2, py + 5, 12, 1); rect('#7a4e26', px + 2, py + 14, 12, 1); rect('#7a4e26', px + 7, py + 5, 2, 10)
  }
  else if (k === 9) { // bal jerami
    rect('#e0b84a', px + 2, py + 6, 12, 8); rect('#b8922e', px + 2, py + 9, 12, 1); rect('#f2d670', px + 4, py + 7, 4, 1)
  }
  else if (k === 10) { // kotak surat
    rect('#6b3d1e', px + 7, py + 7, 2, 9); rect('#c83a3a', px + 4, py + 2, 8, 5); rect('#7a2828', px + 4, py + 6, 8, 1); rect('#ffd84d', px + 12, py + 3, 1, 3)
  }
  else if (k === 11) { // kursi penjaga pantai
    rect('#e8e8e8', px + 3, py + 8, 2, 8); rect('#e8e8e8', px + 11, py + 8, 2, 8); rect('#e04a4a', px + 2, py + 4, 12, 4); rect('#ffffff', px + 2, py + 2, 12, 2); rect('#e04a4a', px + 4, py + 2, 2, 2); rect('#e04a4a', px + 10, py + 2, 2, 2)
  }
}

// animasi tile air, rumput, dan air terjun (digambar tiap frame)
function drawAnim(t, x, y, px, py, wx) {
  const h = hv(x, y, 6)
  if (t === T.TGRASS) {
    const w = windAt(x, y), sw = w * 1.2 | 0
    rect('#3f8a36', px + 3 + sw, py + 8, 1, 5); rect('#3f8a36', px + 7 + (sw >> 1), py + 6, 1, 7); rect('#3f8a36', px + 11 - sw, py + 9, 1, 4)
    if (w > 0.7) rect('#9bd877', px + 5 + sw, py + 3, 1, 2, 0.8)
    return
  }
  if (t === T.FALL) {
    const s = (tAll / 30 + h * 40 + x) % 16
    rect('#e8f6ff', px + (x & 1 ? 4 : 10), py + s, 1, 4, 0.7)
    if (y === 27) rect('#f2fbff', px, py + 12 + (Math.sin(tAll / 200 + x) > 0 ? 1 : 0), TS, 3, 0.75)
    return
  }
  // air: ombak, kilau matahari, buih di tepi, dan tetes hujan
  const wave = Math.floor(tAll / 500)
  if (t === T.RIVER) rect('#8cd0f0', px + 2 + pos(h, 11, 2), py + ((tAll / 70 + h * 16) % 16), 3, 1, 0.9)
  else {
    const hi = t === T.WATER ? '#5b94d6' : '#8cd0f0'
    rect(hi, px + ((pos(h, 10, 0) + wave) % 10) + 1, py + 4 + pos(h, 3, 1), 4, 1)
    rect(hi, px + ((pos(h, 9, 3) + wave * 3) % 9) + 2, py + 11, 3, 1)
    if (Math.sin(tAll / 380 + h * 40) > 0.92) rect('#ffffff', px + pos(h, 12, 4) + 2, py + pos(h, 10, 5) + 3, 2, 1, 0.85)
    const f = 0.25 + 0.25 * Math.sin(tAll / 600 + h * 6)
    const shore = (a, b) => { const u = getT(a, b); return !WATERS.has(u) && u !== T.FALL }
    if (shore(x, y - 1)) rect('#e9f7ff', px, py, TS, 1, f)
    if (shore(x, y + 1)) rect('#e9f7ff', px, py + TS - 1, TS, 1, f)
    if (shore(x - 1, y)) rect('#e9f7ff', px, py, 1, TS, f)
    if (shore(x + 1, y)) rect('#e9f7ff', px + TS - 1, py, 1, TS, f)
  }
  if (wx === 'hujan') { const ph = (tAll / 520 + h * 7) % 3; if (ph < 0.9) rect('#d6ecff', px + pos(h, 11, 6) + 2, py + pos(h, 11, 7) + 3, 3, 1, 0.6 * (1 - ph / 0.9)) }
}

// pakis dan ilalang di tepi air: bergoyang mengikuti angin
function drawDecoAnim(d, x, y, px, py) {
  const h = hv(x, y, 6), sw = windAt(x, y) * 1.5 | 0
  if (d === 4) {
    rect('#2f7d3a', px + 1 + sw, py + 9, 6, 2); rect('#2f7d3a', px + 9 - sw, py + 9, 6, 2)
    rect('#3c8e44', px + 3 + sw, py + 6, 4, 3); rect('#3c8e44', px + 9 - sw, py + 6, 4, 3)
    rect('#4a9e4e', px + 6, py + 4 + (sw & 1), 4, 2)
    return
  }
  for (let k = 0; k < 3; k++) {
    const bx = px + 3 + k * 5 + Math.round(sw * (k + 1) / 2), by = py + 2 + pos(h, 3, k)
    rect('#5a8a3a', bx, by, 1, py + 15 - by)
    if (k === 1) rect('#6a4a2a', bx - 1, by, 3, 3)
  }
}

// hewan kecil. Diberi bentuk sederhana, arah hadap, dan lompatan saat berjalan
const KUPU_C = ['#ffb347', '#7ab4ff', '#ff7ab0', '#fff27a']
// ayam dan bebek memakai sprite Tiny Farm; yang lain tetap piksel prosedural
const ANIMAL_TEX = { ayam: [10, 2] }
const animalImgs = new Map()
function animalImage(a) {
  const spec = ANIMAL_TEX[a.kind]
  if (!spec || !FARM_OK || !scn) return null
  const key = 'an_' + a.kind
  if (!scn.textures.exists(key)) {
    const c = document.createElement('canvas'); c.width = c.height = 16
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false
    g.drawImage(FARM, spec[1] * 16, spec[0] * 16, 16, 16, 0, 0, 16, 16)
    scn.textures.addCanvas(key, c)
  }
  let img = a._img
  if (!img) { img = a._img = scn.add.image(0, 0, key).setOrigin(0.5, 1).setDepth(-1); uiCam.ignore(img); animalImgs.set(a, img) }
  return img
}
function drawAnimal(a) {
  const px = Math.round(a.x * TS), py = Math.round(a.y * TS), L = a.dir === 1
  const hop = a.moving ? Math.abs(Math.sin(a.t / 140 + a.ph)) * 2 : 0
  const spr = animalImage(a)
  if (spr) { spr.setPosition(px, py + 3 - hop).setFlipX(L).setVisible(true); return }
  if (a.kind === 'kupu') {
    const w = 1 + Math.abs(Math.sin(a.t / 70)) * 2, c = KUPU_C[(a.ph * 10 | 0) % 4]
    rect(c, px - w, py - 2, w, 2); rect(c, px, py - 2, w, 2); rect('#2a2a2a', px, py - 2, 1, 3)
  }
  else if (a.kind === 'burung') {
    rect('#7a6a55', px - 2, py - 3 - hop, 4, 3); rect('#7a6a55', px + (L ? -3 : 1), py - 5 - hop, 2, 2)
    rect('#f0a030', px + (L ? -4 : 3), py - 4 - hop, 1, 1); rect('#c08040', px - 1, py, 1, 2)
  }
  else if (a.kind === 'bebek') {
    rect('#f4f4f4', px - 4, py - 2, 8, 4); rect('#2a8a4a', px + (L ? -5 : 3), py - 5, 3, 3)
    rect('#f0a030', px + (L ? -7 : 5), py - 3, 2, 1); rect('#cfe9ff', px - 6, py + 2, 12, 1, 0.5)
  }
  else if (a.kind === 'ikan') {
    const jump = (a.t + a.ph * 1000) % 9000 < 250
    rect(a.ph > 3 ? '#e8782a' : '#4a7ab0', px - 3, py - 1, 6, 3); rect('#3a5a8a', px + (L ? 3 : -4), py - 1, 1, 3)
    if (jump) { rect('#dff4ff', px - 3, py - 4, 6, 1, 0.8); rect('#dff4ff', px - 1, py - 6, 2, 2, 0.8) }
  }
  else if (a.kind === 'kelinci') {
    rect('#c2a47e', px - 3, py - 4 - hop, 6, 5); rect('#c2a47e', px + (L ? -3 : 1), py - 8 - hop, 1, 4); rect('#c2a47e', px + (L ? -1 : 2), py - 8 - hop, 1, 4)
    rect('#222222', px + (L ? -2 : 2), py - 5 - hop, 1, 1); rect('#ffffff', px + (L ? 3 : -4), py - 3, 1, 1)
  }
  else if (a.kind === 'ayam') {
    rect('#f5f0e0', px - 3, py - 4, 6, 5); rect('#f5f0e0', px + (L ? -4 : 2), py - 7, 3, 3); rect('#d43a3a', px + (L ? -4 : 2), py - 9, 2, 2)
    rect('#f0a030', px + (L ? -5 : 4), py - 6, 1, 1); rect('#e0a040', px - 1, py + 1, 1, 2)
  }
}

// kerja NPC: menyiram, memancing, dan menyapu
function drawWork(n) {
  if (!n.act || n.moving) return
  const bx = n.x * TS, by = n.y * TS
  if (n.work === 'water') {
    const f = (tAll / 260) % 3
    rect('#8fd8ff', bx + 10, by - 8 + f * 3, 2, 2, 0.9); rect('#8fd8ff', bx + 13, by - 4 + f * 2, 1, 2, 0.8)
  }
  else if (n.work === 'rake') { rect('#6b3d1e', bx + 12, by - 6, 1, 9); rect('#8a5a2b', bx + 10, by + 3, 5, 1) }
  else if (n.work === 'fish' && n.per === 0 && n.fx !== undefined) {
    G.lineStyle(1, 0xdddddd, 0.8); G.beginPath(); G.moveTo(bx + 10, by - 2); G.lineTo(n.fx * TS, n.fy * TS); G.strokePath()
    rect('#ff4d4d', n.fx * TS - 1, n.fy * TS - 1, 2, 2)
  }
}

// gerak hewan: darat berjalan di tanah, air di air, kupu-kupu melayang di sekitar titik asalnya
function animOk(a, x, y) {
  const tx = Math.floor(x), ty = Math.floor(y), t = getT(tx, ty)
  return a.mode === 1 ? (t === T.WATER || t === T.RIVER) : (openAt(tx, ty) && t !== T.FALL)
}
function updateAnimals(dt) {
  for (const a of ANIMALS) {
    a.t += dt
    if (a.mode !== 2 && a.kind !== 'ikan' && !a.flee && Math.hypot(a.x - P.x, a.y - P.y) < 2.4) fleeFrom(a)
    if (a.mode === 2) { a.x = a.hx + Math.sin(a.t / 1500 + a.ph) * 3; a.y = a.hy + Math.cos(a.t / 1100 + a.ph * 1.7) * 2; a.dir = Math.cos(a.t / 1500 + a.ph) < 0 ? 1 : 2; continue }
    if (a.tx === undefined) {
      a.moving = false; a.wait -= dt
      if (a.wait > 0) continue
      const ang = Math.random() * 6.283, r = Math.random() * Math.min(a.rad, 5)
      const tx = a.hx + Math.cos(ang) * r, ty = a.hy + Math.sin(ang) * r
      if (animOk(a, tx, ty)) { a.tx = tx; a.ty = ty } else a.wait = 300
      continue
    }
    const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy), s = (a.mode === 1 ? 0.45 : 0.7) * (a.flee ? 2.2 : 1) * dt / 1000
    if (d <= s) { a.x = a.tx; a.y = a.ty; a.tx = undefined; a.flee = false; a.wait = 1200 + Math.random() * 3000; continue }
    const nx = a.x + dx / d * s, ny = a.y + dy / d * s
    let moved = false
    if (animOk(a, nx, a.y)) { a.x = nx; moved = true }
    if (animOk(a, a.x, ny)) { a.y = ny; moved = true }
    if (!moved) { a.tx = undefined; a.flee = false; a.wait = 800; continue }
    a.moving = true
    a.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0)
  }
}

// cahaya lembut: lingkaran bertumpuk, makin ke tengah makin terang
function glow(x, y, r, a) {
  for (let k = 6; k >= 1; k--) { G.fillStyle(0xffdc78, a / 6); G.fillCircle(x, y, (r * k) / 6) }
}

// karakter 16x16 piksel dengan animasi jalan dan napas saat diam. (px, py) = pojok kiri atas
function drawChar(px, py, shirt, walk, moving, dir) {
  const f = moving ? Math.floor(walk) % 4 : 0
  const legL = f === 1 ? 1 : 0, legR = f === 3 ? 1 : 0
  const bob = moving ? 0 : -(Math.floor(tAll / 600) % 2)
  rect('#000000', px + 3, py + 14, 10, 3, 0.25)
  rect('#2b2b3d', px + 4, py + 12 - legL, 3, 3)
  rect('#2b2b3d', px + 9, py + 12 - legR, 3, 3)
  rect(shirt, px + 3, py + 6 + bob, 10, 6)
  rect('#f2c6a0', px + 2, py + 7 + bob + (f === 1 ? 1 : 0), 1, 3)
  rect('#f2c6a0', px + 13, py + 7 + bob + (f === 3 ? 1 : 0), 1, 3)
  rect('#f2c6a0', px + 4, py + 1 + bob, 8, 6)
  rect('#3a2a1a', px + 4, py + 1 + bob, 8, 2)
  if (dir === 3) rect('#3a2a1a', px + 4, py + 3 + bob, 8, 4)
  else {
    if (dir === 0) { rect('#1a1a2a', px + 6, py + 4 + bob, 1, 2); rect('#1a1a2a', px + 9, py + 4 + bob, 1, 2) }
    else if (dir === 1) rect('#1a1a2a', px + 5, py + 4 + bob, 1, 2)
    else rect('#1a1a2a', px + 10, py + 4 + bob, 1, 2)
  }
}

// ---------- status pemain, input, HUD (sama seperti versi sebelumnya) ----------
const keys = {}, joy = { x: 0, y: 0, on: false }
const P = { x: S(84.5), y: S(79.5), dir: 0, walk: 0, moving: false }
const camC = { x: P.x * TS, y: P.y * TS } // pusat kamera dalam piksel dunia
let talk = null, CAST = null, lastCastAt = 0, tAll = 0, saveT = 0, msgUntil = 0, lastHint = ''
let VW = 400, VH = 225, Z = 2 // VW/VH = ukuran layar (piksel CSS), Z = skala tampilan

const solidAt = (x, y) => SOLID.has(getT(Math.floor(x), Math.floor(y)))
const blocked = (x, y, r) => solidAt(x - r, y - r) || solidAt(x + r, y - r) || solidAt(x - r, y + r) || solidAt(x + r, y + r)
try {
  const s = JSON.parse(localStorage.getItem('mp-world2') || 'null')
  if (s && !blocked(s.x, s.y, 0.3)) { P.x = s.x; P.y = s.y }
} catch {}

const isOn = () => !!document.querySelector('[data-screen="dunia"]')?.classList.contains('on')
const hudEl = document.getElementById('worldHint')
const say = (text, color) => { hudEl.textContent = text; hudEl.style.color = color || ''; msgUntil = Date.now() + 3000; lastHint = '' }
const facing = () => { const [dx, dy] = DIRS[P.dir]; return [Math.floor(P.x) + dx, Math.floor(P.y) + dy] }
const savePos = () => { try { localStorage.setItem('mp-world2', JSON.stringify({ x: P.x, y: P.y })) } catch {} }
const sfxOk = (k) => { if (typeof sfx === 'function') sfx(k) }
const npcNear = () => NPCS.find((q) => Math.hypot(q.x - P.x, q.y - P.y) < 1.7)

// ---------- input: keyboard, joystick virtual, tombol AKSI ----------
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase()
  if (!isOn()) return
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
  joyId = null; joy.on = false; joy.x = 0; joy.y = 0
  knob.style.transform = ''
}
joyEl.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e) })
joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e) })
joyEl.addEventListener('pointerup', joyEnd)
joyEl.addEventListener('pointercancel', joyEnd)
const actBtnEl = document.getElementById('actBtn')
actBtnEl.addEventListener('pointerdown', (e) => { e.preventDefault(); act() })

// pengaturan HUD (disimpan di perangkat): ukuran joystick, ukuran tombol Aksi, posisi joystick, peta kecil
const HUD_KEY = 'mp-hud'
const hudCfg = { joy: 1, act: 1, mini: true, jx: 0, jy: 0, ax: 100, ay: 0 } // jx/ax: 0 kiri..100 kanan, jy/ay: 0 bawah..100 atas
try { Object.assign(hudCfg, JSON.parse(localStorage.getItem(HUD_KEY) || 'null') || {}) } catch {}
const hudJoy = document.getElementById('hudJoy'), hudAct = document.getElementById('hudAct'), hudMini = document.getElementById('hudMini')
const hudJx = document.getElementById('hudJx'), hudJy = document.getElementById('hudJy')
const hudAx = document.getElementById('hudAx'), hudAy = document.getElementById('hudAy')
function applyHud() {
  const land = matchMedia('(orientation:landscape) and (max-height:500px)').matches // ukuran dasar mengikuti CSS
  const js = Math.round((land ? 100 : 120) * hudCfg.joy), kn = Math.round(js * 50 / 120)
  joyEl.style.width = joyEl.style.height = js + 'px'
  knob.style.width = knob.style.height = kn + 'px'
  knob.style.left = knob.style.top = (js - kn) / 2 + 'px'
  RAD = js * 50 / 120
  // posisi joystick digeser sesuai pengaturan, tetap di dalam layar
  const pad = 10, roomX = Math.max(0, innerWidth - js - pad * 2), roomY = Math.max(0, innerHeight - js - pad * 2)
  joyEl.style.left = pad + roomX * hudCfg.jx / 100 + 'px'
  joyEl.style.top = pad + roomY * (1 - hudCfg.jy / 100) + 'px'
  joyEl.style.right = joyEl.style.bottom = 'auto'
  const as = Math.round((land ? 64 : 76) * hudCfg.act)
  actBtnEl.style.width = actBtnEl.style.height = as + 'px'
  // posisi tombol Aksi juga bisa digeser (bawaan: kanan bawah)
  const aRoomX = Math.max(0, innerWidth - as - pad * 2), aRoomY = Math.max(0, innerHeight - as - pad * 2)
  actBtnEl.style.left = pad + aRoomX * hudCfg.ax / 100 + 'px'
  actBtnEl.style.top = pad + aRoomY * (1 - hudCfg.ay / 100) + 'px'
  actBtnEl.style.right = actBtnEl.style.bottom = 'auto'
}
const saveHud = () => { try { localStorage.setItem(HUD_KEY, JSON.stringify(hudCfg)) } catch {} }
hudJoy.value = String(hudCfg.joy); hudAct.value = String(hudCfg.act); hudMini.checked = hudCfg.mini !== false
hudJx.value = String(hudCfg.jx); hudJy.value = String(hudCfg.jy)
hudAx.value = String(hudCfg.ax); hudAy.value = String(hudCfg.ay)
hudJx.addEventListener('input', () => { hudCfg.jx = +hudJx.value; saveHud(); applyHud() })
hudJy.addEventListener('input', () => { hudCfg.jy = +hudJy.value; saveHud(); applyHud() })
hudAx.addEventListener('input', () => { hudCfg.ax = +hudAx.value; saveHud(); applyHud() })
hudAy.addEventListener('input', () => { hudCfg.ay = +hudAy.value; saveHud(); applyHud() })
hudJoy.addEventListener('change', () => { hudCfg.joy = +hudJoy.value; saveHud(); applyHud() })
hudAct.addEventListener('change', () => { hudCfg.act = +hudAct.value; saveHud(); applyHud() })
hudMini.addEventListener('change', () => { hudCfg.mini = hudMini.checked; saveHud() })
addEventListener('resize', () => { applyHud(); fitKey = '' })
applyHud()
document.getElementById('worldSet').addEventListener('click', () => document.getElementById('gearBtn').click())

// ---------- aksi, dialog NPC, memancing ----------
function showTalk() {
  const tb = document.getElementById('talkBox')
  if (!talk) { tb.classList.add('hidden'); tb.replaceChildren(); return }
  const last = talk.i >= talk.lines.length - 1
  const opts = last ? (talk.choices || []) : []
  const e = window.escHtml || ((s) => String(s)) // balasan AI dan nama adalah teks dinamis: loloskan
  tb.innerHTML = `<b style="color:${talk.color}">${e(talk.name)}</b><p>${e(talk.lines[talk.i])}</p>` +
    (opts.length
      ? `<div class="talk-choices">${opts.map((c, i) => `<button class="btn ghost" data-c="${i}">${c.label}</button>`).join('')}</div>`
      : `<span class="muted">Tekan AKSI untuk lanjut</span>`)
  tb.querySelectorAll('button[data-c]').forEach((b) => { b.onclick = () => { const c = opts[+b.dataset.c]; if (c) c.run() } })
  tb.classList.remove('hidden')
}

// ---------- dialog NPC: sapaan mengikuti jam + cuaca, pilihan seperti penduduk desa ----------
const ARAH = ['pagi', 'siang', 'sore', 'petang', 'malam']
function greetOf(n) {
  const per = periodOf(hourNow()), w = weatherNow()
  const salam = ['Selamat pagi', 'Selamat siang', 'Selamat sore', 'Selamat petang', 'Selamat malam'][per]
  const cuaca = w === 'hujan' ? 'Hujan turun, ikan biasanya lebih aktif.' : w === 'berawan' ? 'Mendung begini enak buat mancing.' : 'Langit cerah hari ini.'
  return `${salam}! ${per === 4 ? 'Aku sebentar lagi pulang ke rumah.' : cuaca}`
}
function arahKe(tx, ty) {
  const dx = tx - P.x, dy = ty - P.y
  const ns = dy < -4 ? 'utara' : dy > 4 ? 'selatan' : ''
  const ew = dx < -4 ? 'barat' : dx > 4 ? 'timur' : ''
  const d = ns && ew ? `${ns}-${ew}` : ns || ew || 'dekat sini'
  return { d, jauh: Math.round(Math.hypot(dx, dy)) }
}
function infoMancing() {
  const A = window.MPW?.anchors || {}
  let best = null
  for (const id in A) {
    const [x, y] = A[id].point, d = Math.hypot(x - P.x, y - P.y)
    if (!best || d < best.d) best = { id, d, name: A[id].name }
  }
  if (!best) return 'Coba tanya lagi nanti, ya.'
  const cat = window.MPW?.habitatCatalog?.() || []
  const h = cat.find((c) => c.id === best.id)
  const wx = weatherNow()
  const fish = h?.fish || []
  const cocok = fish.filter((f) => f.weather.includes(wx)).map((f) => f.name)
  const nama = (cocok.length ? cocok : fish.map((f) => f.name)).slice(0, 3)
  const a = arahKe(A[best.id].point[0], A[best.id].point[1])
  const cuaca = wx === 'hujan' ? 'Saat hujan, ikan yang aktif biasanya yang jarang muncul.' : wx === 'berawan' ? 'Mendung bikin ikan berani naik ke permukaan.' : 'Saat cerah, ikan lebih suka tempat yang agak teduh.'
  return `${best.name} ada di ${a.d} (${a.jauh} langkah). ${cuaca}${nama.length ? ` Yang sering muncul: ${nama.join(', ')}.` : ''}`
}
function openTalk(n) {
  const shop = DOORS.find((d) => d.shop)
  const choices = []
  if (shop) {
    choices.push({ label: 'Tandai toko', run: () => {
      const a = arahKe(shop.x, shop.y)
      window.WorldGoal = { name: 'Toko Ikan', point: [shop.x, shop.y] }
      npcReply(`Toko ada di ${a.d}, sekitar ${a.jauh} langkah. Tandanya sudah kuberi di peta.`)
    } })
  }
  choices.push({ label: 'Info mancing', run: () => npcReply(infoMancing()) })
  if (window.NPC_AI && window.NPC_AI.available) choices.push({ label: 'Tanya bebas', run: () => askNpc(n) })
  choices.push({ label: 'Sampai jumpa', run: () => npcReply('Hati-hati di jalan, ya.') })
  const extra = n.lines.filter((l) => l !== n.lines[0]).slice(0, 1)
  talk = { name: n.name, color: n.color, lines: [greetOf(n), ...(extra.length ? extra : n.lines.slice(0, 1))], i: 0, choices }
  showTalk()
}
function closeTalk() { talk = null; showTalk() }
// tanya bebas: pertanyaan bebas diteruskan ke server; tanpa API key pilihan ini tidak muncul
async function askNpc(n) {
  talk = { name: n.name, color: n.color, lines: ['Tanya apa sama ' + n.name.split(' ')[0] + '?'], i: 0, choices: [{ label: 'Batal', run: () => openTalk(n) }] }
  showTalk()
  const tb = document.getElementById('talkBox')
  const row = document.createElement('div')
  row.className = 'talk-ask'
  row.innerHTML = '<input maxlength="300" placeholder="Tulis pertanyaan…"><button class="btn alt">Kirim</button>'
  tb.appendChild(row)
  const input = row.querySelector('input'), btn = row.querySelector('button')
  input.focus()
  const send = async () => {
    const text = (input.value || '').trim()
    if (!text || row.dataset.busy) return
    row.dataset.busy = '1'
    btn.textContent = '…'
    try {
      const r = await fetch('/api/npc/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ npc: n.name, text }) })
      const j = await r.json().catch(() => ({}))
      npcReply(r.status === 200 && j.reply ? j.reply : 'Sinyal ke penduduk lain sedang gangguan. Coba lagi nanti, ya.')
    } catch { npcReply('Koneksi terputus. Coba lagi nanti, ya.') }
  }
  btn.onclick = send
  input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); send() } }
}
function npcReply(text) {
  talk = { name: talk.name, color: talk.color, lines: [text], i: 0, choices: [{ label: 'Tutup', run: closeTalk }] }
  showTalk()
}

function breakRock(x, y) {
  const [dx, dy] = DIRS[P.dir]
  let n = 0
  for (let i = 0; i < 4 && getT(x + dx * i, y + dy * i) === T.ROCK; i++) {
    setT(x + dx * i, y + dy * i, T.GRASS); dropChunkAt(x + dx * i, y + dy * i); n++
  }
  say(`Batu pecah (${n}). Jalan rahasia terbuka!`, 'var(--ok)')
}

// Lemparan dihitung server lewat /api/cast. Di dunia, hasilnya ditunggu sambil animasi:
// pancing terbang, menunggu, ada sambaran (!), lalu ditarik (AKSI atau otomatis).
function startCast(tx, ty) {
  const z = zoneAt(tx, ty)
  CAST = { ph: 'fly', t0: performance.now(), t1: 0, tx, ty, zone: z, res: null, wait: 1400 + Math.random() * 1600 }
  lastCastAt = Date.now()
  say(`Melempar pancing di ${z}...`, 'var(--mute)')
  sfxOk('cast')
  api('/api/cast', { habitat: window.FishingHabitat.at(tx, ty) })
    .then((r) => { if (CAST) CAST.res = r })
    .catch(() => { if (CAST) CAST.res = { status: 0, data: {} } })
}

function castError(r) {
  if (r.status === 409) return ['Hentikan Auto dahulu sebelum melempar manual.', 'var(--acc)']
  if (r.status === 429 && r.data.error === 'limit') return [`Batas harian ${r.data.max} lemparan sudah habis. Reset tiap 4 jam.`, 'var(--acc)']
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
  if (!c) return
  if (c.auto) return
  const el = now - c.t0
  if (c.res && c.res.status !== 200) return endCast(c.res)
  // server tidak membalas (sinyal jelek): lepas kunci gerak supaya karakter tidak macet
  if (!c.res && el > 12000) { CAST = null; say('Koneksi lambat, lemparan dibatalkan. Coba lagi.', 'var(--bad)'); return }
  if (c.ph === 'fly' && el > 450) c.ph = 'wait'
  if (c.ph === 'wait' && c.res && el > 450 + c.wait) {
    if (!c.res.data.ok) return endCast(c.res)
    c.ph = 'bite'; c.t1 = now
    say('Ada sambaran! Ketuk AKSI untuk menarik!', 'var(--acc)')
  } else if (c.ph === 'bite' && now - c.t1 > 1400) { c.ph = 'reel'; c.t1 = now }
  else if (c.ph === 'reel' && now - c.t1 > 700 && c.res) endCast(c.res)
}

function reel() {
  if (CAST && CAST.ph === 'bite') { CAST.ph = 'reel'; CAST.t1 = performance.now() }
}

// Tombol Aksi: bicara NPC, masuk toko, pecah batu, lempar atau tarik pancing
function act() {
  if (window.WorldAuto?.running) { say('Auto aktif. Tekan Stop Auto untuk menarik pancing.', 'var(--mute)'); return }
  if (CAST) { reel(); return }
  if (talk) {
    if (talk.i < talk.lines.length - 1) { talk.i++; showTalk() }
    else if (!talk.choices?.length) closeTalk()
    return
  }
  const n = npcNear()
  if (n) { openTalk(n); return }
  const [fx, fy] = facing()
  const d = DOORS.find((q) => q.x === fx && q.y === fy)
  if (d) {
    if (d.shop) { say('Selamat datang di Toko Ikan!', 'var(--ok)'); if (typeof openWorldShop === 'function') openWorldShop(true) }
    else say(`${d.name} tertutup. Tidak ada orang di dalam.`, 'var(--mute)')
    return
  }
  const tile = getT(fx, fy)
  if (tile === T.ROCK) { breakRock(fx, fy); return }
  if (WATERS.has(tile)) {
    if (Date.now() < lastCastAt + 3000) say('Sabar, tunggu 3 detik.', 'var(--acc)')
    else startCast(fx, fy)
    return
  }
  say('Tidak ada yang bisa dilakukan di sini.', 'var(--mute)')
}

function hintFor() {
  if (CAST) return CAST.ph === 'bite' ? 'Ketuk AKSI untuk menarik!' : 'Menunggu sambaran...'
  const n = npcNear()
  if (n) return 'AKSI: bicara dengan ' + n.name
  const [fx, fy] = facing()
  const d = DOORS.find((q) => q.x === fx && q.y === fy)
  if (d) return d.shop ? 'AKSI: masuk ' + d.name : d.name + ' (tutup)'
  const tile = getT(fx, fy)
  if (tile === T.ROCK) return 'AKSI: pecahkan batu'
  if (WATERS.has(tile)) return 'AKSI: lempar pancing di ' + zoneAt(fx, fy)
  return zoneAt(Math.floor(P.x), Math.floor(P.y))
}

// ---------- siang malam, cuaca, dan warna langit ----------
const hourNow = () => (Date.now() / 3600000 + 7) % 24
// cuaca berganti tiap 20 menit, pilihannya tetap dari waktu (sama untuk semua pemain)
const weatherNow = () => {
  if (window.WorldWeather) return window.WorldWeather.id
  const b = Math.floor(Date.now() / 1200000)
  const h = Math.imul(b ^ 0x9e3779b9, 2654435761) >>> 0
  return ['cerah', 'cerah', 'berawan', 'hujan', 'berawan'][h % 5]
}
// kegelapan layar per jam WIB, dihaluskan antar titik
const DARK_KEY = [[0, 0.62], [4.5, 0.62], [6, 0.3], [7.5, 0.04], [16.5, 0.04], [17.8, 0.25], [19, 0.55], [24, 0.62]]
function darkAt(h) {
  for (let i = 1; i < DARK_KEY.length; i++) {
    const [h1, a1] = DARK_KEY[i], [h0, a0] = DARK_KEY[i - 1]
    if (h <= h1) return a0 + (a1 - a0) * (h - h0) / (h1 - h0)
  }
  return 0.62
}
// warna kabut cahaya per jam: fajar oranye, sore kemerahan, malam biru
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
const periodOf = (h) => (h < 10.5 ? 0 : h < 14 ? 1 : h < 17 ? 2 : h < 19 ? 3 : 4) // pagi, siang, sore, petang, malam
const RAIN = Array.from({ length: 120 }, (_, i) => ({ x: (i * 37) % 800, y: (i * 53) % 600, v: 1.2 + (i % 4) * 0.4 }))
const CLOUD = [0, 1, 2, 3].map((i) => ({ y: 18 + i * 42, s: 0.4 + i * 0.15, o: i * 170, w: 70 + i * 24 }))

// ---------- cache tanah per chunk: tiap chunk digambar sekali ke canvas, lalu jadi gambar Phaser ----------
const CHUNKS = new Map(), CHMAX = 90
let chunkFrame = 0, scn = null
function buildChunk(cx, cy) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = CH * TS
  const c2 = cv.getContext('2d')
  c2.imageSmoothingEnabled = false
  c2.setTransform(1, 0, 0, 1, -cx * CH * TS, -cy * CH * TS) // koordinat dunia langsung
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
// pemecahan batu mengubah tile, jadi chunk-nya digambar ulang
function dropChunkAt(x, y) { const k = ((x / CH) | 0) + ',' + ((y / CH) | 0); if (CHUNKS.has(k)) dropChunk(k) }
// tileset baru selesai dimuat: chunk lama (masih gambar prosedural) digambar ulang
function resetChunks() { if (!scn) return; for (const k of [...CHUNKS.keys()]) dropChunk(k) }
function syncChunks(vx0, vy0, vx1, vy1) {
  const f = ++chunkFrame
  for (let cy = (vy0 / CH) | 0; cy <= ((vy1 / CH) | 0); cy++) for (let cx = (vx0 / CH) | 0; cx <= ((vx1 / CH) | 0); cx++) {
    const k = cx + ',' + cy
    let c = CHUNKS.get(k)
    if (!c) {
      if (CHUNKS.size >= CHMAX) { // buang chunk yang paling lama tidak terlihat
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

// ---------- kehidupan dunia: gelembung bicara, debu, daun, bayangan ikan, dan obrolan warga ----------
const PARTS = [] // partikel kecil: debu (k 0) dan daun atau kelopak melayang (k 1), koordinat dunia piksel
const FISHS = [] // bayangan ikan di air yang dalam, bergerak pelan di sekitar titik asalnya
const LEAF_C = ['#d9833a', '#b5542a', '#c9a04a', '#8fc85a'], PETAL_C = ['#ff8fb0', '#fff6c0', '#c59cff']
const AMB = {
  'Pak Ruli': ['Pagi ini segar sekali.', 'Rumput cepat tumbuh kalau habis hujan.', 'Hati-hati, jalannya licin.'],
  'Bu Sari': ['Airnya tenang hari ini.', 'Sudah makan belum?', 'Ikan suka naik kalau sore.'],
  'Kiki': ['Ombaknya pas buat main ombak.', 'Dari dermaga, ikan besar kadang muncul.'],
  'Pak Dodo': ['Ikan nila suka di pinggir batu.', 'Bebek itu cepat sekali lari kalau didekati.'],
  'Kakek Tono': ['Dulu aku sering mancing di sini.', 'Jangan lupa istirahat, Nak.'],
}
const AMB_RAIN = 'Hujan begini bikin adem.'
for (let y = 1; y < TH - 1; y++) for (let x = 1; x < TW - 1; x++) {
  if (FISHS.length >= 60 || !WATERS.has(getT(x, y)) || hv(x, y, 21) > 0.035) continue
  if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !WATERS.has(getT(x + dx, y + dy)))) continue
  FISHS.push({ ox: x + 0.5, oy: y + 0.5, ph: hv(x, y, 22) * 6.28, r: 0.3 + hv(x, y, 23) * 0.4, s: 0.5 + hv(x, y, 24) * 0.6 })
}
let pairCool = 0, stepLast = -1
const faceDir = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0))
const addPart = (p) => { if (PARTS.length < 70) PARTS.push(p) }
// hewan darat dan bebek lari menjauh bila pemain mendekat (ikan tidak)
function fleeFrom(a) {
  const ang0 = Math.atan2(a.y - P.y, a.x - P.x)
  for (let k = 0; k < 6; k++) {
    const ang = ang0 + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.5, r = 3 + Math.random() * 2
    const tx = a.x + Math.cos(ang) * r, ty = a.y + Math.sin(ang) * r
    if (animOk(a, tx, ty)) { a.tx = tx; a.ty = ty; a.flee = true; a.dir = Math.abs(tx - a.x) > Math.abs(ty - a.y) ? (tx < a.x ? 1 : 2) : (ty < a.y ? 3 : 0); return }
  }
}
// gelembung di atas kepala: '...' saat bicara, '!' saat warga menyadari pemain
function npcBubble(n, kind, ms) { n.bub = kind; n.bubUntil = performance.now() + ms }
function updateSocial(dt) {
  const now = performance.now(), free = !talk && !CAST
  pairCool -= dt
  for (const n of NPCS) {
    if (n.cool === undefined) n.cool = 3000 + Math.random() * 6000
    n.cool -= dt
    const dP = Math.hypot(n.x - P.x, n.y - P.y)
    if (dP > 4) n.greeted = false
    if (dP < 3.5 && !n.moving) n.dir = faceDir(P.x - n.x, P.y - n.y) // menoleh ke pemain
    if (dP < 2.2 && !n.greeted) { n.greeted = true; if (free && !n.moving) npcBubble(n, '!', 1200) }
    if (!free || n.moving || dP > 3 || n.cool > 0) continue
    n.cool = 9000 + Math.random() * 8000
    npcBubble(n, '...', 2200)
    const lines = weatherNow() === 'hujan' && Math.random() < 0.5 ? [AMB_RAIN] : (AMB[n.name] || [])
    if (lines.length) say(`${n.name}: "${lines[(Math.random() * lines.length) | 0]}"`, n.color)
  }
  // dua warga yang sedang diam dan berdekatan saling menyapa
  if (pairCool <= 0) for (let i = 0; i < NPCS.length; i++) for (let j = i + 1; j < NPCS.length; j++) {
    const a = NPCS[i], b = NPCS[j]
    if (a.moving || b.moving || Math.hypot(a.x - b.x, a.y - b.y) > 2.2) continue
    pairCool = 25000 + Math.random() * 15000
    npcBubble(a, '...', 2500); npcBubble(b, '...', 2500)
    a.dir = faceDir(b.x - a.x, b.y - a.y); b.dir = faceDir(a.x - b.x, a.y - b.y)
    return
  }
}
function drawBubble(n) {
  if (!n.bub || performance.now() > n.bubUntil) return
  const bx = Math.round(n.x * TS - 5), by = Math.round(n.y * TS - 22)
  rect('#f8f4e8', bx, by, 11, 7); rect('#f8f4e8', bx + 3, by + 7, 2, 2)
  if (n.bub === '!') { rect('#e0463a', bx + 5, by + 1, 1, 4); rect('#e0463a', bx + 5, by + 5, 1, 1) }
  else if (n.bub === 'z') { rect('#9fb4d8', bx + 5, by + 1, 3, 3); rect('#9fb4d8', bx + 5, by + 4, 1, 1); if (Math.floor(tAll / 400) % 2) rect('#9fb4d8', bx + 7, by - 1, 2, 2) }
  else { const k = 1 + (Math.floor(tAll / 300) % 3); for (let i = 0; i < k; i++) rect('#4a4a55', bx + 2 + i * 3, by + 3, 1, 1) }
}
// daun dari pohon dan kelopak dari bunga di dekat pemain, serta debu saat berjalan di tanah
function updateLife(dt) {
  const s = dt / 1000
  if (P.moving) {
    const st = Math.floor(P.walk / 3), gx = Math.floor(P.x), gy = Math.floor(P.y), t = getT(gx, gy)
    if (st !== stepLast) { stepLast = st; if (GROUND.has(t) || t === T.PATH) addPart({ x: P.x * TS + (st & 1 ? -3 : 3), y: P.y * TS + 6, vx: 0, vy: -4, life: 0.4, max: 0.4, c: '#e9e0c8', k: 0 }) }
  }
  if (Math.random() < 0.06) {
    const x = Math.floor(P.x) + ((Math.random() * 24) | 0) - 12, y = Math.floor(P.y) + ((Math.random() * 16) | 0) - 8
    const t = getT(x, y), r = Math.random()
    if (t === T.TREE || t === T.BIRCH) addPart({ x: x * TS + 4 + r * 8, y: y * TS + 2, vx: 0, vy: 0, life: 3.5, max: 3.5, c: LEAF_C[(r * 4) | 0], k: 1, ph: r * 6.28 })
    else if (t === T.FLOWER && r < 0.5) addPart({ x: x * TS + 8, y: y * TS + 4, vx: 0, vy: 0, life: 3, max: 3, c: PETAL_C[(r * 6) % 3 | 0], k: 1, ph: r * 6.28 })
  }
  for (let i = PARTS.length - 1; i >= 0; i--) {
    const p = PARTS[i]
    p.life -= s
    if (p.life <= 0) { PARTS.splice(i, 1); continue }
    if (p.k === 1) { p.ph += s * 2; p.x += (Math.sin(p.ph) * 6 + windAt(Math.floor(p.x / TS), Math.floor(p.y / TS)) * 10) * s; p.y += 9 * s }
    else { p.x += p.vx * s; p.y += p.vy * s }
  }
}
function drawParts() {
  for (const p of PARTS) rect(p.c, Math.round(p.x), Math.round(p.y), 2, 2, Math.min(1, p.life / p.max) * (p.k ? 0.9 : 0.5))
}
// bayangan ikan yang berenang pelan di air, hanya yang terlihat di layar
function drawFishShadows(vx0, vy0, vx1, vy1) {
  for (const f of FISHS) {
    if (f.ox < vx0 - 1 || f.ox > vx1 + 1 || f.oy < vy0 - 1 || f.oy > vy1 + 1) continue
    const a = tAll / 1000 * f.s + f.ph
    const x = f.ox + Math.cos(a) * f.r, y = f.oy + Math.sin(a * 0.7) * f.r * 0.6
    const flip = Math.cos(a) < 0
    rect('#1d4f8a', Math.round(x * TS - 3), Math.round(y * TS - 1), 5, 2, 0.35)
    rect('#1d4f8a', Math.round(x * TS + (flip ? 2 : -4)), Math.round(y * TS - 1), 2, 2, 0.35)
  }
}

// ---------- gerak pemain, NPC berjadwal ----------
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
  if (window.WorldAuto?.busy) return
  if (CAST || len <= 0.15) return
  if (len > 1) { mx /= len; my /= len }
  if (Math.abs(mx) > Math.abs(my)) P.dir = mx < 0 ? 1 : 2
  else P.dir = my < 0 ? 3 : 0
  const sp = 4.2 * dt / 1000 * Math.min(1, len)
  const nx = P.x + mx * sp
  if (!blocked(nx, P.y, 0.3)) P.x = nx
  const ny = P.y + my * sp
  if (!blocked(P.x, ny, 0.3)) P.y = ny
  P.moving = true
  P.walk += dt / 90
}

// NPC pindah ke lokasi sesuai jam (pagi di kerja, siang istirahat, malam pulang), lalu berkeliling kecil di sekitar lokasi itu
function updateNpcs(dt) {
  const per = periodOf(hourNow())
  for (const n of NPCS) {
    // malam (periode 4) warga pulang ke depan rumahnya sendiri
    if (n.per !== per) { n.per = per; const s = per === 4 && n.home ? n.home : n.spots[per]; n.gx = s[0] + 0.5; n.gy = s[1] + 0.5; n.tx = undefined; n.stuck = 0 }
    const hasT = n.tx !== undefined
    const tx = hasT ? n.tx : n.gx, ty = hasT ? n.ty : n.gy
    const dx = tx - n.x, dy = ty - n.y, d = Math.hypot(dx, dy)
    if (d <= 0.08) {
      n.moving = false; n.act = true; n.stuck = 0
      if (hasT) n.tx = undefined
      n.wait -= dt
      if (n.wait <= 0) {
        n.wait = per === 4 ? 9000 + Math.random() * 9000 : 2000 + Math.random() * 3000
        if (per === 4) { npcBubble(n, 'z', 1600); continue } // sudah pulang: istirahat di depan rumah
        const ang = Math.random() * 6.283, r = 0.6 + Math.random() * 1.2
        const wx = n.gx + Math.cos(ang) * r, wy = n.gy + Math.sin(ang) * r
        if (!blocked(wx, wy, 0.3)) { n.tx = wx; n.ty = wy }
      }
      continue
    }
    n.act = false
    const s = 0.95 * dt / 1000, k = Math.min(1, s / d)
    const mx = n.x + dx * k, my = n.y + dy * k
    let moved = false
    if (!blocked(mx, n.y, 0.3)) { n.x = mx; moved = true }
    if (!blocked(n.x, my, 0.3)) { n.y = my; moved = true }
    n.moving = true
    n.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0)
    n.walk += dt / 110
    if (moved) n.stuck = 0
    else if ((n.stuck += dt) > 2000) { // macet: batalkan titik kecil, atau langsung ke lokasi
      n.stuck = 0
      if (hasT) n.tx = undefined
      else { n.x = n.gx; n.y = n.gy }
    }
  }
}

// pemain lain: posisi target dari server (0..1), digeser halus supaya tidak patah-patah
function updateRemotes(dt) {
  const k = Math.min(1, dt / 130)
  for (const r of REMOTES) {
    const tx = r.nx * TW, ty = r.ny * TH
    if (r.x === undefined) { r.x = tx; r.y = ty; r.walk = 0 }
    r.x += (tx - r.x) * k
    r.y += (ty - r.y) * k
    if (r.m) r.walk = (r.walk || 0) + dt / 90
  }
}

// nama pemain lain: teks Phaser kecil di atas kepala, pool tetap supaya tidak buat objek tiap frame
function drawRemoteNames() {
  let i = 0
  for (const r of REMOTES) {
    if (r.x === undefined) continue
    if (i >= remoteTxts.length) break
    remoteTxts[i++].setText(r.n || 'Pemain').setVisible(true).setPosition(Math.round(r.x * TS), Math.round(r.y * TS - 17))
  }
  for (; i < remoteTxts.length; i++) remoteTxts[i].setVisible(false)
}

// ---------- gambar lapisan dunia: objek, karakter, hewan, cahaya ----------
function drawFlocks() {
  if (darkAt(hourNow()) > 0.2 || weatherNow() === 'hujan') return
  for (const f of FLOCK) {
    const x = ((tAll * f.sp / 1000 + f.off) % (TW * TS + 120)) - 60, y = f.y * TS
    for (const [ox, oy] of [[0, 0], [-5, -2], [5, -2], [-10, -4], [10, -4]]) rect('#3a3530', x + ox, y + oy + Math.round(Math.sin(tAll / 200 + ox)), 2, 1)
  }
}

function drawWorldLayer(vx0, vy0, vx1, vy1, wx) {
  G = worldG
  G.clear()
  const ents = []
  for (let y = vy0; y <= vy1; y++) for (let x = vx0; x <= vx1; x++) {
    const t = getT(x, y), i = y * TW + x, px = x * TS, py = y * TS
    if (ANIM.has(t)) drawAnim(t, x, y, px, py, wx)
    if (deco[i] === 4 || deco[i] === 12) drawDecoAnim(deco[i], x, y, px, py)
    if (TALL.has(t)) ents.push({ sy: y + 1, x, y, t })
  }
  // warung toko ikan: awanin merah-putih, tiang, meja, dan papan nama supaya terlihat seperti stand UMKM
  const sd = DOORS.find((d) => d.shop)
  if (sd && sd.y >= 2) {
    const ax = (sd.x - 1) * TS, ay = (sd.y - 1) * TS
    for (let k = 0; k < 24; k++) rect((k >> 1) % 2 ? '#e8e4d8' : '#d9423a', ax + k * 2, ay + 7, 2, 9)
    rect('#f2e8c8', sd.x * TS + 2, ay + 8, 12, 7)
    rect('#5a3a1f', sd.x * TS + 3, ay + 9, 10, 5)
    rect('#7a5230', sd.x * TS - 6, sd.y * TS + 3, 2, 11)
    rect('#7a5230', sd.x * TS + 20, sd.y * TS + 3, 2, 11)
    rect('#9a6a40', sd.x * TS - 6, sd.y * TS + 9, 28, 4)
  }
  drawFishShadows(vx0, vy0, vx1, vy1)
  // bayangan awan bergerak di tanah saat mendung atau hujan.
  // Tepi dibuat berlapis supaya tidak terlihat seperti kotak gelap.
  if (wx !== 'cerah') for (let k = 0; k < 4; k++) {
    const cx = ((tAll * 0.01 * (k + 1) + k * 300) % (TW * TS + 400)) - 200
    const cy = S(220) + k * S(390), a = wx === 'hujan' ? 0.055 : 0.032
    rect('#000018', cx, cy, 260, 150, a)
    rect('#000018', cx + 30, cy - 22, 200, 194, a)
    rect('#000018', cx + 60, cy - 40, 140, 230, a * 0.8)
  }
  for (const n of NPCS) ents.push({ sy: n.y + 0.2, npc: n })
  for (const r of REMOTES) if (r.x !== undefined) ents.push({ sy: r.y + 0.2, remote: r })
  ents.push({ sy: P.y + 0.2, player: true })
  for (const a of ANIMALS) if (a.mode !== 2) ents.push({ sy: a.y + 0.3, animal: a })
  ents.sort((a, b) => a.sy - b.sy)
  for (const e of ents) {
    if (e.npc) { const n = e.npc; drawChar(Math.round(n.x * TS - 8), Math.round(n.y * TS - 12), n.color, n.walk, n.moving, n.dir); drawWork(n); drawBubble(n) }
    else if (e.remote) { const r = e.remote; drawChar(Math.round(r.x * TS - 8), Math.round(r.y * TS - 12), REMOTE_PAL[(r.ci | 0) % REMOTE_PAL.length], r.walk || 0, r.m, r.d) }
    else if (e.player) drawChar(Math.round(P.x * TS - 8), Math.round(P.y * TS - 12), '#3a7bd5', P.walk, P.moving, P.dir)
    else if (e.animal) drawAnimal(e.animal)
    else drawTall(e.t, e.x, e.y, e.x * TS, e.y * TS)
  }
  drawParts()
  const hr = hourNow(), dark = darkAt(hr)
  // hewan terbang dan kawanan burung di atas segalanya
  if (dark < 0.2) for (const a of ANIMALS) if (a.mode === 2) drawAnimal(a)
  drawFlocks()
  // kabut tipis di danau saat pagi dan hujan
  if ((hr > 4.5 && hr < 9) || wx === 'hujan') for (let k = 0; k < 3; k++) {
    const fx = S(620) + ((tAll * 0.01 + k * 140) % S(600))
    rect('#dfe9f5', fx, S(700) + k * S(90), 180, 28, 0.1)
  }
  if (dark > 0.2) {
    for (const d of DOORS) glow(d.x * TS + 8, d.y * TS + 6, 30, 0.45)
    for (const l of LAMPS) glow(l.x * TS + 8, l.y * TS + 4, 34, 0.5)
    for (const f of FIREFLY) {
      const fx = f.x * TS + Math.sin(tAll / 700 + f.p) * 5, fy = f.y * TS + Math.cos(tAll / 900 + f.p) * 4
      G.fillStyle(0xe6ff78, 0.5 + 0.5 * Math.sin(tAll / 300 + f.p)); G.fillRect(fx, fy, 2, 2)
    }
  }
}

// layar: kegelapan dan warna langit, awan, hujan, label jam dan cuaca, peta kecil (tidak ikut kamera)
function drawUiLayer(wx) {
  G = uiG
  G.clear()
  const hr = hourNow(), dark = darkAt(hr)
  if (dark > 0.01) rect(tintAt(hr), 0, 0, VW, VH, dark)
  if (wx !== 'cerah') rect(wx === 'hujan' ? '#1e2840' : '#505a70', 0, 0, VW, VH, wx === 'hujan' ? 0.28 : 0.12)
  // saat dunia 3D aktif, bercak awan datar ini dilewati (terlihat jelek di atas dunia 3D); bayangan awan dibuat di world3d.js
  if ((wx === 'berawan' || wx === 'hujan') && !(window.MPW3 && window.MPW3.on)) {
    for (const c of CLOUD) {
      const x = Math.round(((c.o + tAll * 0.012 * c.s) % (VW + c.w * 2)) - c.w)
      rect('#000014', x, c.y, c.w, 9, wx === 'hujan' ? 0.16 : 0.1)
      rect('#000014', x + 8, c.y - 4, c.w - 22, 5, wx === 'hujan' ? 0.16 : 0.1)
    }
  }
  if (wx === 'hujan') for (const d of RAIN) rect('#c8e1ff', d.x % VW, Math.floor((d.y + tAll * d.v * 0.07) % VH), 1, 5, 0.75)

  // label lokasi, jam WIB, cuaca
  const hh = Math.floor(hr), mm = Math.floor((hr - hh) * 60)
  const txt = `${zoneAt(Math.floor(P.x), Math.floor(P.y))}  ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} WIB  ${WX_NAME[wx]}${bigMap ? '  (ketuk untuk tutup)' : ''}`
  hudTxt.setText(txt)
  rect('#0a0818', 4, 4, Math.ceil(hudTxt.width) + 10, 15, 0.6)

  // peta kecil di pojok kiri atas (ketuk = peta besar): titik putih = pemain, kuning = NPC
  miniImg.setVisible(!!hudCfg.mini)
  miniG.clear()
  if (bigMap) rect('#0a0818', 0, 0, VW, VH, 0.72)
  if (hudCfg.mini) {
    const m = miniRect()
    miniImg.setPosition(m.x, m.y).setDisplaySize(m.w, m.h)
    G = miniG
    for (const n of NPCS) rect('#ffe36b', m.x + Math.floor(n.x / TW * m.w), m.y + Math.floor(n.y / TH * m.h), 1, 1)
    for (const r of REMOTES) if (r.x !== undefined) rect('#8fd4ff', m.x + Math.floor(r.x / TW * m.w), m.y + Math.floor(r.y / TH * m.h), 2, 2)
    const goal = window.WorldGoal
    if (goal) {
      const gx = m.x + Math.floor(goal.point[0] / TW * m.w), gy = m.y + Math.floor(goal.point[1] / TH * m.h)
      rect('#ff5f5f', gx - 1, gy - 1, 3, 3); rect('#ffffff', gx, gy, 1, 1)
    }
    rect('#ffffff', m.x + Math.floor(P.x / TW * m.w) - 1, m.y + Math.floor(P.y / TH * m.h) - 1, 3, 3)
    G.lineStyle(1, 0xffffff, 0.7)
    G.strokeRect(m.x - 0.5, m.y - 0.5, m.w + 1, m.h + 1)
    G = uiG
  }
}

// suara lingkungan: hujan (noise lembut) dan jangkrik saat malam. Memakai audio yang sudah ada di app.js
let rainSrc = null, rainGain = null, envT = 0
function envSound(now) {
  if (now - envT < 1500) return
  envT = now
  if (typeof actx === 'undefined' || !actx || !cfg.music || actx.state !== 'running' || !isOn()) return
  const wx = weatherNow()
  if (wx === 'hujan' && !rainSrc) {
    const buf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate), d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    rainSrc = actx.createBufferSource(); rainSrc.buffer = buf; rainSrc.loop = true
    const hp = actx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800
    rainGain = actx.createGain(); rainGain.gain.value = 0
    rainSrc.connect(hp); hp.connect(rainGain); rainGain.connect(master); rainSrc.start()
  }
  if (rainGain) rainGain.gain.setTargetAtTime(wx === 'hujan' ? 0.05 : 0, actx.currentTime, 0.8)
  if (darkAt(hourNow()) > 0.3 && Math.random() < 0.35) {
    const t = actx.currentTime + 0.05, n = 2 + ((Math.random() * 3) | 0)
    for (let i = 0; i < n; i++) tone(4200 + Math.random() * 400, t + i * 0.09, 0.05, 'sine', 0.03)
  }
}

// ---------- Phaser: scene, kamera, ukuran layar ----------
const cv = document.getElementById('worldCv')
let game = null, worldG = null, uiG = null, miniG = null, hudTxt = null, miniImg = null, uiCam = null, fitKey = ''
let remoteTxts = []
let bigMap = false // peta kecil sedang diperbesar (ketuk peta kecil untuk membuka, ketuk lagi untuk menutup)

// posisi dan ukuran peta: kecil di pojok kiri atas, atau besar di tengah layar
function miniRect() {
  if (bigMap) {
    const w = Math.max(64, Math.min(VW - 24, Math.round((VH - 40) * TW / TH))), h = Math.round(w * TH / TW)
    return { x: Math.round((VW - w) / 2), y: Math.round((VH - h) / 2), w, h }
  }
  // di ponsel peta kecil digeser ke bawah baris tombol dan indikator GPS
  const mw = VW < 600 ? 84 : 104
  return { x: 4, y: VW < 600 ? 98 : 24, w: mw, h: Math.round(mw * TH / TW) }
}

// canvas mengisi layar. Skala (Z) dipilih supaya tetap tajam dan terbaca di HP maupun PC
function fitCanvas(sc) {
  const land = matchMedia('(orientation:landscape) and (max-height:500px)').matches
  // zoom harus bilangan bulat: zoom pecahan (1.5) membuat piksel pixel art berukuran 1 dan 2 layar yang bergantian saat kamera bergerak
  Z = Math.max(2, Math.round(Math.max(innerWidth, innerHeight) / 480))
  if (land) Z = 2
  const m = land ? 16 : 0 // landscape: jarak 8px dari tepi layar
  VW = Math.max(1, Math.ceil(innerWidth - m)); VH = Math.max(1, Math.ceil(innerHeight - m))
  game.scale.resize(VW, VH)
  sc.cameras.main.setSize(VW, VH).setZoom(Z)
  uiCam.setSize(VW, VH)
}

class WorldScene extends Phaser.Scene {
  constructor() { super('dunia') }
  create() {
    scn = this
    // kanvas Phaser transparan supaya dunia 3D (world3d.js) tampil di belakangnya
    this.game.config.transparent = true
    this.cameras.main.setBackgroundColor('rgba(0,0,0,0)').setRoundPixels(true)
    this.cameras.main.transparent = true
    worldG = this.add.graphics()
    uiG = this.add.graphics()
    this.textures.addCanvas('mini', mmCv)
    miniImg = this.add.image(4, 24, 'mini').setOrigin(0, 0).setDisplaySize(64, Math.round(64 * TH / TW))
    miniG = this.add.graphics()
    hudTxt = this.add.text(9, 8, '', { fontFamily: 'monospace', fontSize: '10px', color: '#ffffff' })
    remoteTxts = Array.from({ length: 8 }, () => this.add.text(0, 0, '', { fontFamily: 'monospace', fontSize: '8px', color: '#ffffff' }).setOrigin(0.5, 1).setAlpha(0.9).setVisible(false))
    uiCam = this.cameras.add(0, 0, VW, VH)
    uiCam.ignore(remoteTxts) // nama hanya untuk kamera dunia, bukan kamera UI (hindari label dobel)
    uiCam.ignore(worldG)
    this.cameras.main.ignore([uiG, miniImg, miniG, hudTxt])
    fitCanvas(this)
    // ketuk peta kecil = buka peta besar; ketuk di mana saja saat peta besar = tutup
    cv.addEventListener('pointerdown', (e) => {
      if (!isOn()) return
      const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * VW / r.width, y = (e.clientY - r.top) * VH / r.height
      if (bigMap) { bigMap = false; return }
      if (!hudCfg.mini) return
      const m = miniRect()
      if (x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h) bigMap = true
    })
  }
  update(time, delta) {
    if (!isOn()) return
    const key = innerWidth + 'x' + innerHeight
    if (key !== fitKey) { fitKey = key; fitCanvas(this) }
    tAll = time
    const dt = Math.min(50, delta)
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
    // kamera mengikuti pemain dengan halus, tetap di dalam peta
    const hw = VW / (2 * Z), hh = VH / (2 * Z)
    const tx = Math.min(Math.max(P.x * TS, hw), TW * TS - hw)
    const ty = Math.min(Math.max(P.y * TS, hh), TH * TS - hh)
    // kamera langsung mengikuti pemain tanpa lag (lerp membuat dunia seperti bergerak tersendat-sendat), dibulatkan ke piksel layar
    camC.x = tx; camC.y = ty
    this.cameras.main.centerOn(Math.round(camC.x * Z) / Z, Math.round(camC.y * Z) / Z)
    if (P.moving) { saveT += dt; if (saveT > 2000) { saveT = 0; savePos() } }
    const vx0 = Math.max(0, Math.floor((camC.x - hw) / TS)), vy0 = Math.max(0, Math.floor((camC.y - hh) / TS))
    const vx1 = Math.min(TW - 1, Math.floor((camC.x + hw) / TS)), vy1 = Math.min(TH - 1, Math.floor((camC.y + hh) / TS))
    const wx = weatherNow()
    // saat dunia 3D aktif, tanah dan objek digambar oleh world3d.js; di sini hanya dibersihkan
    if (window.MPW3 && window.MPW3.on) {
      // warna latar kamera Phaser harus transparan, kalau tidak dia menutupi dunia 3D di belakangnya
      if (!scn._bgOff) { const bg = this.cameras.main.backgroundColor; bg.alpha = 0; bg.alphaGL = 0; scn._bgOff = true }
      worldG.clear()
      for (const img of animalImgs.values()) img.setVisible(false)
    }
    else { syncChunks(vx0, vy0, vx1, vy1); drawWorldLayer(vx0, vy0, vx1, vy1, wx) }
    drawUiLayer(wx)
    drawRemoteNames()
    envSound(performance.now())
    if (Date.now() > msgUntil) {
      const hint = hintFor()
      if (hint !== lastHint) { lastHint = hint; hudEl.textContent = hint; hudEl.style.color = '' }
    }
  }
}

game = new Phaser.Game({
  type: Phaser.CANVAS, canvas: cv, transparent: true, width: 400, height: 225, pixelArt: true, banner: false,
  audio: { noAudio: true }, input: false, scale: { mode: Phaser.Scale.NONE }, scene: [WorldScene]
})
// data untuk world3d.js (hanya dibaca; logika tetap di sini)
window.MPW = { TW, TH, T, COL: MINI_C, getT, P, NPCS, ANIMALS, DOORS, REMOTES, isOn, say, K: mapK,
  anchors: {
    danau: { id: 'danau', name: 'Danau Tenang', point: [S(56), S(66)] },
    sungai: { id: 'sungai', name: 'Sungai Jernih', point: [S(120), S(86)] },
    pantai: { id: 'pantai', name: 'Pantai Kampas', point: [S(216), S(79)] },
    rahasia: { id: 'rahasia', name: 'Kolam Rahasia', point: [S(150), S(116)] },
  },
  fishingTarget() { const [x, y] = facing(); return WATERS.has(getT(x, y)) ? { x, y, habitat: window.FishingHabitat.at(x, y) } : null },
  get CAST() { return CAST }, get VW() { return VW }, get VH() { return VH }, get WX() { return weatherNow() } }
})()
