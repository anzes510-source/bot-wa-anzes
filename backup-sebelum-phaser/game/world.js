// Dunia terbuka (tab Dunia) v3: layar penuh, peta 240x160 tile, kamera mengikuti pemain,
// joystick virtual, animasi, siang malam, cuaca, memancing langsung di dunia (memakai /api/cast yang sama dengan tab Mancing).
(() => {
const TW = 240, TH = 160, TS = 16
let VW = 400, VH = 225, Z = 2, DPR = 1 // VW/VH = ukuran layar dalam piksel dunia, Z = skala tampilan
const T = { GRASS: 0, GRASS2: 1, SAND: 2, WATER: 3, SHALLOW: 4, TREE: 5, WALL: 6, PATH: 7, PLANK: 8, FLOWER: 9, ROCK: 10, DOOR: 11, ROOF: 12, RIVER: 13, FENCE: 14, DOCK: 15, PINE: 16, TGRASS: 17, BUSH: 18 }
const SOLID = new Set([T.TREE, T.PINE, T.WALL, T.WATER, T.ROCK, T.ROOF, T.RIVER, T.FENCE, T.BUSH])
const WATERS = new Set([T.WATER, T.SHALLOW, T.RIVER])
const ZONES = ['Padang Rumput', 'Desa Tepi Danau', 'Danau Tenang', 'Sungai Jernih', 'Pantai', 'Hutan Pinus', 'Hutan Tua', 'Kolam Rahasia']
const DIRS = [[0, 1], [-1, 0], [1, 0], [0, -1]] // 0 bawah, 1 kiri, 2 kanan, 3 atas
const WX_NAME = { cerah: 'Cerah', berawan: 'Berawan', hujan: 'Hujan' }
const ROAD = 79 // jalan utama di baris 79-80
const map = new Uint8Array(TW * TH), zone = new Uint8Array(TW * TH)
const DOORS = [], NPCS = [], FIREFLY = []
let seed = 11
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const inMap = (x, y) => x >= 0 && y >= 0 && x < TW && y < TH
const getT = (x, y) => (inMap(x, y) ? map[y * TW + x] : T.WATER)
const setT = (x, y, v) => { if (inMap(x, y)) map[y * TW + x] = v }
const zoneAt = (x, y) => (inMap(x, y) ? ZONES[zone[y * TW + x]] : ZONES[2])
const ell = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
const riverX = (y) => 120 + Math.round(3 * Math.sin(y / 10))

// rumah: atap dua baris, dinding, pintu di tengah bawah
function house(x, y, w, h, name, shop) {
  for (let i = 0; i < w; i++) { setT(x + i, y, T.ROOF); setT(x + i, y + 1, T.ROOF) }
  for (let j = 2; j < h; j++) for (let i = 0; i < w; i++) setT(x + i, y + j, T.WALL)
  const dx = x + Math.floor(w / 2), dy = y + h - 1
  setT(dx, dy, T.DOOR)
  DOORS.push({ x: dx, y: dy, name, shop })
}

// Peta dibuat dari seed tetap, jadi selalu sama setiap server start
function gen() {
  seed = 11
  // dasar rumput, bunga, rumput tinggi
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    let v = rnd() < 0.12 ? T.GRASS2 : T.GRASS
    if (rnd() < 0.035) v = T.FLOWER
    else if (v === T.GRASS && rnd() < 0.05) v = T.TGRASS
    setT(x, y, v)
  }
  // zona (yang khusus dicek dulu)
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const i = y * TW + x
    if (ell(x, y, 150, 120, 8, 7) <= 1.2) zone[i] = 7
    else if (x >= 186) { zone[i] = 4; setT(x, y, T.SAND) }
    else if (ell(x, y, 56, 56, 19, 13) <= 1.2) zone[i] = 2
    else if (x >= 44 && x < 108 && y >= 62 && y < 98) zone[i] = 1
    else if (x < 60 && y < 40) zone[i] = 5
    else if (x >= 140 && x < 200 && y < 50) zone[i] = 6
    else if (x < 70 && y >= 112) zone[i] = 6
    else zone[i] = 0
  }
  // air: danau, laut di timur, kolam rahasia dengan cincin batu
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const d = ell(x, y, 56, 56, 17, 11)
    if (d <= 0.8) setT(x, y, T.WATER)
    else if (d <= 1) setT(x, y, T.SHALLOW)
    if (x >= 214) setT(x, y, T.WATER)
    else if (x >= 212) setT(x, y, T.SHALLOW)
    const p = ell(x, y, 150, 120, 6, 5)
    if (p <= 0.5) setT(x, y, T.WATER)
    else if (p <= 1.1) setT(x, y, T.ROCK)
  }
  // pohon: pinus di barat laut, pohon lebat di timur laut dan selatan, semak dan batu di padang
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const g = getT(x, y), z = zone[y * TW + x]
    if (g !== T.GRASS && g !== T.GRASS2 && g !== T.FLOWER && g !== T.TGRASS) continue
    const r = rnd()
    if (z === 5 && r < 0.55) setT(x, y, T.PINE)
    else if (z === 6 && r < 0.5) setT(x, y, T.TREE)
    else if (z === 0 && r < 0.02) setT(x, y, T.TREE)
    else if (z === 0 && r < 0.04) setT(x, y, T.BUSH)
    else if (z === 0 && r < 0.052) setT(x, y, T.ROCK)
  }
  // sungai Jernih mengalir dari utara ke selatan
  for (let y = 0; y < TH; y++) {
    const c = riverX(y)
    for (let x = c - 1; x <= c + 1; x++) { setT(x, y, T.RIVER); zone[y * TW + x] = 3 }
  }
  // jalan utama dari barat ke pantai, lalu jalan cabang ke hutan dan kolam
  for (let x = 8; x < 212; x++) for (const y of [ROAD, ROAD + 1]) {
    if (!WATERS.has(getT(x, y))) setT(x, y, T.PATH)
  }
  for (let y = 8; y < ROAD; y++) for (const x of [30, 31]) setT(x, y, T.PATH) // ke hutan pinus
  for (let y = 0; y < ROAD; y++) for (const x of [160, 161]) setT(x, y, T.PATH) // ke hutan tua
  for (let y = ROAD + 2; y < TH; y++) for (const x of [40, 41]) setT(x, y, T.PATH) // ke hutan selatan
  for (let y = ROAD + 2; y < 114; y++) for (const x of [149, 150]) setT(x, y, T.PATH) // ke kolam rahasia
  // jembatan di sungai dan dermaga di pantai
  const ca = riverX(ROAD), cb = riverX(ROAD + 1)
  for (let x = Math.min(ca, cb) - 1; x <= Math.max(ca, cb) + 1; x++) for (const y of [ROAD, ROAD + 1]) setT(x, y, T.PLANK)
  for (let x = 208; x <= 221; x++) for (const y of [ROAD, ROAD + 1]) setT(x, y, T.DOCK)
  // rumah: toko ikan dan tiga rumah warga, semua menghadap jalan utama
  house(74, 68, 8, 6, 'Toko Ikan', true)
  house(88, 68, 6, 5, 'Rumah Pak Dodo', false)
  house(100, 70, 6, 5, 'Rumah Bu Ani', false)
  house(112, 68, 7, 6, 'Rumah Kakek', false)
  // jalan kecil dari pintu ke jalan utama
  for (const d of DOORS) for (let y = d.y + 1; y < ROAD; y++) setT(d.x, y, T.PATH)
  // pagar di pekarangan
  for (let x = 84; x <= 86; x++) setT(x, 74, T.FENCE)
  for (let i = 0; i < 60; i++) FIREFLY.push({ x: 4 + rnd() * 232, y: 4 + rnd() * 152, p: rnd() * 6 })
  NPCS.push(
    { x: 80.5, y: 77.5, hx: 80, hy: 77, r: 3, name: 'Pak Ruli', color: '#e0a040', lines: ['Selamat datang di Desa Tepi Danau!', 'Toko ikan ada di rumah paling kiri, di tepi jalan utama. Hadap pintunya lalu tekan Aksi.', 'Dari jalan utama, belok ke selatan di dekat ujung timur. Di sana ada kolam rahasia. Batunya dipecah dengan menghadapnya lalu tekan Aksi.'] },
    { x: 64.5, y: 74.5, hx: 64, hy: 74, r: 2, name: 'Bu Sari', color: '#c060c0', lines: ['Lempar pancing dengan menghadap air lalu tekan Aksi.', 'Kalau sedang hujan, ikan kadang lebih banyak menyambar, lho.'] },
    { x: 207.5, y: 76.5, hx: 207, hy: 76, r: 2, name: 'Kiki', color: '#40c0e0', lines: ['Ombaknya gede hari ini!', 'Dari dermaga kadang ada ikan besar muncul.'] },
    { x: 112.5, y: 84.5, hx: 112, hy: 84, r: 2, name: 'Pak Dodo', color: '#8fbf5a', lines: ['Sungai ini jernih sekali. Ikan Nila suka di pinggir batu.', 'Mau mancing di sungai? Hadap airnya lalu tekan Aksi.'] },
    { x: 146.5, y: 110.5, hx: 146, hy: 110, r: 3, name: 'Kakek Tono', color: '#b0b0c8', lines: ['Dulu kolam rahasia itu penuh ikan emas.', 'Hati-hati, kalau hujan jalan ke hutan bisa licin.'] },
  )
  for (const n of NPCS) Object.assign(n, { dir: 0, walk: 0, moving: false, wait: 800 + rnd() * 2000 })
}
gen()

// peta kecil: gambar seluruh peta sekali di kanvas terpisah, lalu dipakai tiap frame
const MINI_C = { 0: '#5a9a4a', 1: '#4f8f42', 2: '#e0cf8a', 3: '#2a6fb0', 4: '#5aa8d8', 5: '#2e6b33', 6: '#c9b89a', 7: '#b89b6a', 8: '#8a5a2b', 9: '#6fa45a', 10: '#7a7a7a', 11: '#5a3216', 12: '#a04a3a', 13: '#3a86c8', 14: '#8a6a40', 15: '#7a4e26', 16: '#245c3a', 17: '#6aa84f', 18: '#3f7d3f' }
const mmCv = document.createElement('canvas')
mmCv.width = TW; mmCv.height = TH
const mmCx = mmCv.getContext('2d')
for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) { mmCx.fillStyle = MINI_C[getT(x, y)] || '#000'; mmCx.fillRect(x, y, 1, 1) }
const keys = {}, joy = { x: 0, y: 0, on: false }
const P = { x: 84.5, y: 79.5, dir: 0, walk: 0, moving: false }
const cam = { x: 0, y: 0 }
let talk = null, CAST = null, lastCastAt = 0, tAll = 0, lastT = 0, saveT = 0, msgUntil = 0, lastHint = ''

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

// canvas mengisi seluruh layar. Skala piksel (Z) dipilih supaya gambar tetap tajam dan terbaca di HP maupun PC
const cv = document.getElementById('worldCv')
const cx = cv.getContext('2d')
function fitCanvas() {
  // landscape: skala lebih kecil (lebih banyak dunia terlihat) dan ada jarak 8px dari tepi layar
  const land = matchMedia('(orientation:landscape) and (max-height:500px)').matches
  Z = land ? 1.5 : Math.max(2, Math.round(Math.max(innerWidth, innerHeight) / 480))
  const m = land ? 16 : 0
  cv.width = Math.ceil((innerWidth - m) / Z); cv.height = Math.ceil((innerHeight - m) / Z)
  VW = cv.width; VH = cv.height
  cx.imageSmoothingEnabled = false
}
fitCanvas()
window.addEventListener('resize', fitCanvas)
cam.x = P.x * TS - VW / 2; cam.y = P.y * TS - VH / 2

function move(dt) {
  P.moving = false
  let mx = 0, my = 0
  if (keys.arrowleft || keys.a) mx -= 1
  if (keys.arrowright || keys.d) mx += 1
  if (keys.arrowup || keys.w) my -= 1
  if (keys.arrowdown || keys.s) my += 1
  if (joy.on) { mx = joy.x; my = joy.y }
  const len = Math.hypot(mx, my)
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

// NPC berjalan pelan di sekitar rumahnya
function updateNpcs(dt) {
  for (const n of NPCS) {
    if (n.tx === undefined) {
      n.moving = false
      n.wait -= dt
      if (n.wait > 0) continue
      const a = Math.random() * Math.PI * 2, d = Math.random() * n.r
      const tx = n.hx + 0.5 + Math.cos(a) * d, ty = n.hy + 0.5 + Math.sin(a) * d
      if (blocked(tx, ty, 0.3)) n.wait = 400
      else { n.tx = tx; n.ty = ty }
      continue
    }
    const dx = n.tx - n.x, dy = n.ty - n.y, d = Math.hypot(dx, dy), s = 1.1 * dt / 1000
    if (d <= s) { n.x = n.tx; n.y = n.ty; n.tx = undefined; n.wait = 1800 + Math.random() * 3000; continue }
    n.x += dx / d * s; n.y += dy / d * s
    n.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0)
    n.moving = true
    n.walk += dt / 110
  }
}

function breakRock(x, y) {
  const [dx, dy] = DIRS[P.dir]
  let n = 0
  for (let i = 0; i < 4 && getT(x + dx * i, y + dy * i) === T.ROCK; i++) { setT(x + dx * i, y + dy * i, T.GRASS); n++ }
  say(`Batu pecah (${n}). Jalan rahasia terbuka!`, 'var(--ok)')
}

// ---------- memancing di dunia ----------
// Lemparan dihitung server lewat /api/cast. Di dunia, hasilnya ditunggu sambil animasi:
// pancing terbang, menunggu, ada sambaran (!), lalu ditarik (AKSI atau otomatis).
function startCast(tx, ty) {
  const z = zoneAt(tx, ty)
  CAST = { ph: 'fly', t0: performance.now(), t1: 0, tx, ty, zone: z, res: null, wait: 1400 + Math.random() * 1600 }
  lastCastAt = Date.now()
  say(`Melempar pancing di ${z}...`, 'var(--mute)')
  sfxOk('cast')
  api('/api/cast', undefined, true)
    .then((r) => { if (CAST) CAST.res = r })
    .catch(() => { if (CAST) CAST.res = { status: 0, data: {} } })
}

function castError(r) {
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
  const el = now - c.t0
  if (c.res && c.res.status !== 200) return endCast(c.res)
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
  if (CAST) { reel(); return }
  if (talk) { talk.i++; if (talk.i >= talk.lines.length) talk = null; showTalk(); return }
  const n = npcNear()
  if (n) { talk = { name: n.name, color: n.color, lines: n.lines, i: 0 }; showTalk(); return }
  const [fx, fy] = facing()
  const d = DOORS.find((q) => q.x === fx && q.y === fy)
  if (d) {
    if (d.shop) { say('Selamat datang di Toko Ikan!', 'var(--ok)'); if (typeof go === 'function') go('shop') }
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

// ---------- input ----------
window.addEventListener('keydown', (e) => {
  if (!isOn()) return
  const k = e.key.toLowerCase()
  if (!['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'a', 's', 'd', ' ', 'e', 'enter'].includes(k)) return
  e.preventDefault()
  keys[k] = true
  if (!e.repeat && (k === ' ' || k === 'e' || k === 'enter')) act()
})
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false })

const joyEl = document.getElementById('joy'), knob = document.getElementById('joyKnob')
let joyId = null
let RAD = 50
function joyMove(e) {
  const r = joyEl.getBoundingClientRect()
  const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2)
  const d = Math.hypot(dx, dy)
  const k = d ? Math.min(d, RAD) / d : 0
  const ux = dx * k, uy = dy * k
  knob.style.transform = `translate(${ux}px, ${uy}px)`
  joy.x = ux / RAD
  joy.y = uy / RAD
  joy.on = true
}
joyEl.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e) })
joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e) })
const joyEnd = (e) => {
  if (e.pointerId !== joyId) return
  joyId = null
  joy.on = false; joy.x = 0; joy.y = 0
  knob.style.transform = 'translate(0px, 0px)'
}
joyEl.addEventListener('pointerup', joyEnd)
joyEl.addEventListener('pointercancel', joyEnd)
const actBtnEl = document.getElementById('actBtn')
actBtnEl.addEventListener('pointerdown', (e) => { e.preventDefault(); act() })

// pengaturan HUD (disimpan di perangkat): ukuran joystick, ukuran tombol Aksi, peta kecil
const HUD_KEY = 'mp-hud'
const hudCfg = { joy: 1, act: 1, mini: true, jx: 0, jy: 0 } // jx: 0 kiri..100 kanan, jy: 0 bawah..100 atas
try { Object.assign(hudCfg, JSON.parse(localStorage.getItem(HUD_KEY) || 'null') || {}) } catch {}
const hudJoy = document.getElementById('hudJoy'), hudAct = document.getElementById('hudAct'), hudMini = document.getElementById('hudMini')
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
}
hudJoy.value = String(hudCfg.joy); hudAct.value = String(hudCfg.act); hudMini.checked = hudCfg.mini !== false
const hudJx = document.getElementById('hudJx'), hudJy = document.getElementById('hudJy')
hudJx.value = String(hudCfg.jx); hudJy.value = String(hudCfg.jy)
hudJx.addEventListener('input', () => { hudCfg.jx = +hudJx.value; saveHud(); applyHud() })
hudJy.addEventListener('input', () => { hudCfg.jy = +hudJy.value; saveHud(); applyHud() })
const saveHud = () => { try { localStorage.setItem(HUD_KEY, JSON.stringify(hudCfg)) } catch {} }
hudJoy.addEventListener('change', () => { hudCfg.joy = +hudJoy.value; saveHud(); applyHud() })
hudAct.addEventListener('change', () => { hudCfg.act = +hudAct.value; saveHud(); applyHud() })
hudMini.addEventListener('change', () => { hudCfg.mini = hudMini.checked; saveHud() })
window.addEventListener('resize', applyHud)
applyHud()
document.getElementById('worldSet').addEventListener('click', () => document.getElementById('gearBtn').click())

// ---------- dialog NPC ----------
function showTalk() {
  const tb = document.getElementById('talkBox')
  if (!talk) { tb.classList.add('hidden'); return }
  tb.innerHTML = `<b style="color:${talk.color}">${talk.name}</b><p>${talk.lines[talk.i]}</p><span class="muted">Tekan AKSI untuk lanjut</span>`
  tb.classList.remove('hidden')
}

// ---------- render ----------
const hourNow = () => (Date.now() / 3600000 + 7) % 24
// cuaca berganti tiap 20 menit, pilihannya tetap dari waktu (sama untuk semua pemain)
const weatherNow = () => {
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
const RAIN = Array.from({ length: 120 }, (_, i) => ({ x: (i * 37) % 800, y: (i * 53) % 600, v: 1.2 + (i % 4) * 0.4 }))
const CLOUD = [0, 1, 2, 3].map((i) => ({ y: 18 + i * 42, s: 0.4 + i * 0.15, o: i * 170, w: 70 + i * 24 }))

function drawGrass(px, py, h) {
  cx.fillStyle = h % 2 ? '#58a044' : '#5fa84a'
  cx.fillRect(px, py, TS, TS)
  if (h % 5 === 0) { cx.fillStyle = '#6fb856'; cx.fillRect(px + 3, py + 5, 2, 2); cx.fillRect(px + 10, py + 11, 2, 1) }
}
function drawPlank(px, py, dock) {
  cx.fillStyle = dock ? '#8a5a2e' : '#9a6a3e'
  cx.fillRect(px, py, TS, TS)
  cx.fillStyle = '#6b3d1e'
  for (let i = 0; i < TS; i += 4) cx.fillRect(px + i, py, 1, TS)
  if (dock) { cx.fillStyle = '#5a3418'; cx.fillRect(px, py, TS, 1); cx.fillRect(px, py + TS - 1, TS, 1) }
}

function drawTile(t, x, y, px, py) {
  const h = (x * 73 + y * 151) % 97
  if (t === T.WATER || t === T.SHALLOW || t === T.RIVER) {
    cx.fillStyle = t === T.WATER ? '#2f6fb5' : t === T.RIVER ? '#3a7fc2' : '#5aa6d8'
    cx.fillRect(px, py, TS, TS)
    cx.fillStyle = t === T.WATER ? '#5b94d6' : '#8cd0f0'
    if (t === T.RIVER) {
      // arus sungai: garis turun ke selatan
      cx.fillRect(px + 2 + (h % 10), py + ((tAll / 70 + h) % 16), 3, 1)
    } else {
      const wave = Math.floor(tAll / 500)
      cx.fillRect(px + ((h + wave) % 10), py + 4 + (h % 3), 4, 1)
      cx.fillRect(px + ((h * 3 + wave) % 9), py + 11, 3, 1)
    }
    return
  }
  if (t === T.SAND) { cx.fillStyle = '#e8d38a'; cx.fillRect(px, py, TS, TS); if (h % 4 === 0) { cx.fillStyle = '#d4bb73'; cx.fillRect(px + 5, py + 9, 2, 1) } return }
  if (t === T.TREE) {
    drawGrass(px, py, h)
    const sw = Math.round(Math.sin(tAll / 900 + x * 0.7) * 0.6)
    cx.fillStyle = '#6b3d1e'; cx.fillRect(px + 6, py + 10, 4, 6)
    cx.fillStyle = '#1f5a2e'; cx.fillRect(px + 2 + sw, py + 2, 12, 9); cx.fillRect(px + 4 + sw, py + 1, 8, 11)
    cx.fillStyle = '#2f7a3e'; cx.fillRect(px + 4 + sw, py + 3, 5, 3)
    return
  }
  if (t === T.PINE) {
    drawGrass(px, py, h)
    cx.fillStyle = '#5a3418'; cx.fillRect(px + 7, py + 11, 2, 5)
    cx.fillStyle = '#14462a'; cx.fillRect(px + 3, py + 7, 10, 4); cx.fillRect(px + 4, py + 3, 8, 4); cx.fillRect(px + 6, py + 1, 4, 2)
    cx.fillStyle = '#1f6038'; cx.fillRect(px + 4, py + 3, 3, 1); cx.fillRect(px + 3, py + 7, 2, 1)
    return
  }
  if (t === T.BUSH) {
    drawGrass(px, py, h)
    cx.fillStyle = '#2b6b34'; cx.fillRect(px + 2, py + 5, 12, 9); cx.fillRect(px + 4, py + 3, 8, 3)
    cx.fillStyle = '#3f8f47'; cx.fillRect(px + 4, py + 6, 4, 2)
    return
  }
  if (t === T.TGRASS) {
    drawGrass(px, py, h)
    const sw = Math.round(Math.sin(tAll / 700 + x) * 0.5)
    cx.fillStyle = '#3f8a36'; cx.fillRect(px + 3 + sw, py + 8, 1, 5); cx.fillRect(px + 7, py + 6, 1, 7); cx.fillRect(px + 11 - sw, py + 9, 1, 4)
    return
  }
  if (t === T.WALL) {
    cx.fillStyle = '#e8c9a0'; cx.fillRect(px, py, TS, TS)
    cx.fillStyle = '#b8925e'; cx.fillRect(px, py + TS - 2, TS, 2)
    if (h % 2 === 0) { cx.fillStyle = '#4fc3ff'; cx.fillRect(px + 4, py + 5, 8, 5); cx.fillStyle = '#ffffff'; cx.fillRect(px + 7, py + 5, 1, 5) }
    return
  }
  if (t === T.ROOF) { cx.fillStyle = '#a33b3b'; cx.fillRect(px, py, TS, TS); cx.fillStyle = '#7a2828'; cx.fillRect(px, py + (y % 2 ? 4 : 10), TS, 1); return }
  if (t === T.DOOR) { cx.fillStyle = '#6b3d1e'; cx.fillRect(px, py, TS, TS); cx.fillStyle = '#8c5a2b'; cx.fillRect(px + 3, py + 2, 10, 14); cx.fillStyle = '#ffd84d'; cx.fillRect(px + 10, py + 9, 2, 2); return }
  if (t === T.PATH) { cx.fillStyle = '#b8925e'; cx.fillRect(px, py, TS, TS); cx.fillStyle = '#9a6a3e'; cx.fillRect(px + (h % 11), py + (h % 7) + 3, 2, 1); return }
  if (t === T.PLANK) { drawPlank(px, py, false); return }
  if (t === T.DOCK) { drawPlank(px, py, true); return }
  if (t === T.FENCE) {
    drawGrass(px, py, h)
    cx.fillStyle = '#8a5a2b'; cx.fillRect(px + 1, py + 4, 2, 12); cx.fillRect(px + 13, py + 4, 2, 12)
    cx.fillRect(px, py + 6, 16, 2); cx.fillRect(px, py + 11, 16, 2)
    return
  }
  if (t === T.ROCK) { cx.fillStyle = '#5d606b'; cx.fillRect(px, py, TS, TS); cx.fillStyle = '#8c8f99'; cx.fillRect(px + 2, py + 2, 10, 10); cx.fillStyle = '#b0b3bd'; cx.fillRect(px + 4, py + 3, 4, 2); return }
  drawGrass(px, py, h)
  if (t === T.FLOWER) { cx.fillStyle = ['#ff8fb0', '#ffe066', '#ffffff'][h % 3]; cx.fillRect(px + 4 + (h % 7), py + 5 + (h % 5), 2, 2); cx.fillRect(px + 10, py + 10, 2, 2) }
}

// Karakter 16x16 piksel dengan animasi jalan (4 frame) dan napas saat diam.
// (px, py) = pojok kiri atas, kaki di bawah
function drawChar(px, py, shirt, walk, moving, dir) {
  const f = moving ? Math.floor(walk) % 4 : 0
  const legL = f === 1 ? 1 : 0, legR = f === 3 ? 1 : 0
  const bob = moving ? 0 : -(Math.floor(tAll / 600) % 2)
  cx.fillStyle = 'rgba(0,0,0,.25)'; cx.fillRect(px + 3, py + 14, 10, 3)
  cx.fillStyle = '#2b2b3d'
  cx.fillRect(px + 4, py + 12 - legL, 3, 3)
  cx.fillRect(px + 9, py + 12 - legR, 3, 3)
  cx.fillStyle = shirt; cx.fillRect(px + 3, py + 6 + bob, 10, 6)
  cx.fillStyle = '#f2c6a0'
  cx.fillRect(px + 2, py + 7 + bob + (f === 1 ? 1 : 0), 1, 3)
  cx.fillRect(px + 13, py + 7 + bob + (f === 3 ? 1 : 0), 1, 3)
  cx.fillRect(px + 4, py + 1 + bob, 8, 6)
  cx.fillStyle = '#3a2a1a'; cx.fillRect(px + 4, py + 1 + bob, 8, 2)
  if (dir === 3) cx.fillRect(px + 4, py + 3 + bob, 8, 4)
  else {
    cx.fillStyle = '#1a1a2a'
    if (dir === 0) { cx.fillRect(px + 6, py + 4 + bob, 1, 2); cx.fillRect(px + 9, py + 4 + bob, 1, 2) }
    else if (dir === 1) cx.fillRect(px + 5, py + 4 + bob, 1, 2)
    else cx.fillRect(px + 10, py + 4 + bob, 1, 2)
  }
}

function glow(x, y, r, a) {
  const g = cx.createRadialGradient(x, y, 1, x, y, r)
  g.addColorStop(0, `rgba(255,220,120,${a})`); g.addColorStop(1, 'rgba(255,220,120,0)')
  cx.fillStyle = g; cx.fillRect(x - r, y - r, r * 2, r * 2)
}

// Pancing dan pelampung: terbang ke target, mengapung, lalu naik-turun saat ada sambaran
function drawRod(sx, sy) {
  const c = CAST
  const hx = sx(P.x) + (P.dir === 1 ? -7 : P.dir === 2 ? 7 : 0), hy = sy(P.y) - 3
  const p = c.ph === 'fly' ? Math.min(1, (performance.now() - c.t0) / 450) : 1
  const tx = sx(c.tx + 0.5), ty = sy(c.ty + 0.5)
  const arc = c.ph === 'fly' ? Math.sin(Math.PI * p) * 14 : 0
  const bx = hx + (tx - hx) * p, by = hy + (ty - hy) * p - arc
  const bite = c.ph === 'bite' || c.ph === 'reel'
  const dip = bite ? (Math.floor(tAll / 120) % 2) * 3 : 0
  cx.strokeStyle = 'rgba(245,245,245,.75)'; cx.lineWidth = 1
  cx.beginPath(); cx.moveTo(hx, hy); cx.lineTo(bx, by + dip); cx.stroke()
  if (p >= 1 && (c.ph === 'wait' || c.ph === 'bite')) {
    const r = ((tAll % 1200) / 1200) * 9 + 3
    cx.strokeStyle = `rgba(255,255,255,${(1 - (r - 3) / 9) * 0.6})`
    cx.beginPath(); cx.ellipse(bx, by + 2, r, r * 0.4, 0, 0, Math.PI * 2); cx.stroke()
  }
  cx.fillStyle = '#ff4d4d'; cx.fillRect(bx - 1, by - 2 + dip, 3, 2)
  cx.fillStyle = '#ffffff'; cx.fillRect(bx - 1, by + dip, 3, 2)
  if (c.ph === 'bite') {
    cx.fillStyle = '#ffd84d'; cx.fillRect(bx - 1, by - 13 + dip, 3, 6); cx.fillRect(bx - 1, by - 5 + dip, 3, 2)
  }
}

function drawWorld() {
  const camX = Math.round(cam.x), camY = Math.round(cam.y)
  const sx = (x) => x * TS - camX
  const sy = (y) => y * TS - camY
  const x0 = Math.max(0, Math.floor(camX / TS)), y0 = Math.max(0, Math.floor(camY / TS))
  const x1 = Math.min(TW - 1, Math.floor((camX + VW) / TS)), y1 = Math.min(TH - 1, Math.floor((camY + VH) / TS))
  cx.imageSmoothingEnabled = false
  cx.fillStyle = '#2f6fb5'; cx.fillRect(0, 0, VW, VH)
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) drawTile(getT(x, y), x, y, sx(x), sy(y))

  // karakter diurutkan dari atas ke bawah supaya yang di depan menutupi yang di belakang
  const list = NPCS.map((n) => ({ y: n.y, f: () => drawChar(sx(n.x) - 8, sy(n.y) - 12, n.color, n.walk, n.moving, n.dir) }))
  list.push({ y: P.y, f: () => drawChar(sx(P.x) - 8, sy(P.y) - 12, '#3a7bd5', P.walk, P.moving, P.dir) })
  list.sort((a, b) => a.y - b.y).forEach((o) => o.f())
  if (CAST) drawRod(sx, sy)

  // siang malam dan cahaya
  const hr = hourNow(), dark = darkAt(hr), wx = weatherNow()
  if (dark > 0.01) { cx.fillStyle = `rgba(14,22,62,${dark})`; cx.fillRect(0, 0, VW, VH) }
  if (dark > 0.2) {
    for (const d of DOORS) glow(sx(d.x) + 8, sy(d.y) + 6, 30, 0.45)
    glow(sx(78), sy(74), 36, 0.3)
    for (const f of FIREFLY) {
      const fx = sx(f.x) + Math.sin(tAll / 700 + f.p) * 5, fy = sy(f.y) + Math.cos(tAll / 900 + f.p) * 4
      if (fx < -10 || fy < -10 || fx > VW + 10 || fy > VH + 10) continue
      cx.fillStyle = `rgba(230,255,120,${0.5 + 0.5 * Math.sin(tAll / 300 + f.p)})`
      cx.fillRect(fx, fy, 2, 2)
    }
  }
  if (wx === 'berawan' || wx === 'hujan') {
    cx.fillStyle = wx === 'hujan' ? 'rgba(30,40,64,.28)' : 'rgba(255,255,255,.04)'
    cx.fillRect(0, 0, VW, VH)
    cx.fillStyle = wx === 'hujan' ? 'rgba(0,0,20,.16)' : 'rgba(0,0,20,.1)'
    for (const c of CLOUD) {
      const x = Math.round(((c.o + tAll * 0.012 * c.s) % (VW + c.w * 2)) - c.w)
      cx.fillRect(x, c.y, c.w, 9); cx.fillRect(x + 8, c.y - 4, c.w - 22, 5)
    }
  }
  if (wx === 'hujan') {
    cx.fillStyle = 'rgba(200,225,255,.75)'
    for (const d of RAIN) cx.fillRect(d.x % VW, Math.floor((d.y + tAll * d.v * 0.07) % VH), 1, 5)
  }

  // HUD kecil: lokasi, jam WIB, cuaca
  const hh = Math.floor(hr), mm = Math.floor((hr - hh) * 60)
  const txt = `${zoneAt(Math.floor(P.x), Math.floor(P.y))}  ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} WIB  ${WX_NAME[wx]}`
  cx.font = '10px monospace'; cx.textBaseline = 'top'
  const w = Math.ceil(cx.measureText(txt).width) + 10
  cx.fillStyle = 'rgba(10,8,24,.6)'; cx.fillRect(4, 4, w, 15)
  cx.fillStyle = '#ffffff'; cx.fillText(txt, 9, 8)

  // peta kecil di pojok kiri atas: titik putih = pemain, titik kuning = NPC
  if (hudCfg.mini) {
    const mx = 4, my = 24, mw = 64, mh = Math.round(64 * TH / TW)
    cx.imageSmoothingEnabled = false
    cx.drawImage(mmCv, 0, 0, TW, TH, mx, my, mw, mh)
    cx.fillStyle = '#ffe36b'
    for (const n of NPCS) cx.fillRect(mx + Math.floor(n.x / TW * mw), my + Math.floor(n.y / TH * mh), 1, 1)
    cx.fillStyle = '#ffffff'
    cx.fillRect(mx + Math.floor(P.x / TW * mw) - 1, my + Math.floor(P.y / TH * mh) - 1, 3, 3)
    cx.strokeStyle = 'rgba(255,255,255,.7)'
    cx.strokeRect(mx - 0.5, my - 0.5, mw + 1, mh + 1)
  }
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

function frame(ts) {
  requestAnimationFrame(frame)
  const dt = Math.min(50, ts - (lastT || ts))
  lastT = ts; tAll = ts
  if (!isOn()) return
  move(dt)
  updateNpcs(dt)
  castTick(performance.now())
  // kamera mengikuti pemain dengan halus, tetap di dalam peta
  const tx = Math.min(Math.max(P.x * TS - VW / 2, 0), TW * TS - VW)
  const ty = Math.min(Math.max(P.y * TS - VH / 2, 0), TH * TS - VH)
  const k = Math.min(1, dt / 90)
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k
  if (P.moving) { saveT += dt; if (saveT > 2000) { saveT = 0; savePos() } }
  drawWorld()
  if (Date.now() > msgUntil) {
    const hint = hintFor()
    if (hint !== lastHint) { lastHint = hint; hudEl.textContent = hint; hudEl.style.color = '' }
  }
}
requestAnimationFrame(frame)
})()
