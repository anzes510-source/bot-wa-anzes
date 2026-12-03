// Dunia terbuka (tab Dunia): peta 2D luas, kamera ikut pemain, NPC, rumah, siang malam, cuaca,
// spot mancing (pakai API /api/cast yang sama dengan tab Mancing), kolam rahasia, dan joystick virtual.
(() => {
const TW = 96, TH = 64
const T = { GRASS: 0, GRASS2: 1, SAND: 2, WATER: 3, SHALLOW: 4, TREE: 5, WALL: 6, PATH: 7, PLANK: 8, FLOWER: 9, ROCK: 10, DOOR: 11, ROOF: 12 }
const SOLID = new Set([T.TREE, T.WALL, T.WATER, T.ROCK, T.ROOF])
const COL = ['#5fa84a', '#4f9a3e', '#e8d38a', '#2f6fb5', '#5aa6d8', '#1f5a2e', '#e8c9a0', '#b8925e', '#9a6a3e', '#5fa84a', '#8c8f99', '#6b3d1e', '#a33b3b']
const WEATHER = { cerah: 'Cerah', berawan: 'Berawan', hujan: 'Hujan' }
const DIRS = [[0, 1], [-1, 0], [1, 0], [0, -1]]
const map = new Uint8Array(TW * TH)
const DOORS = []
let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const inMap = (x, y) => x >= 0 && y >= 0 && x < TW && y < TH
const getT = (x, y) => (inMap(x, y) ? map[y * TW + x] : T.WATER)
const setT = (x, y, v) => { if (inMap(x, y)) map[y * TW + x] = v }
const ell = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2

function house(x, y, w, h) {
  for (let i = 0; i < w; i++) { setT(x + i, y, T.ROOF); setT(x + i, y + 1, T.ROOF) }
  for (let j = 2; j < h; j++) for (let i = 0; i < w; i++) setT(x + i, y + j, T.WALL)
  const dx = x + Math.floor(w / 2), dy = y + h - 1
  setT(dx, dy, T.DOOR)
  return { x: dx, y: dy }
}

// Peta dibuat dari seed tetap, jadi selalu sama setiap server start
function gen() {
  seed = 7
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    let v = rnd() < 0.12 ? T.GRASS2 : T.GRASS
    if (rnd() < 0.035) v = T.FLOWER
    setT(x, y, v)
  }
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    if (x >= 80) setT(x, y, T.WATER)
    else if (x >= 77) setT(x, y, T.SHALLOW)
    else if (x >= 70) setT(x, y, T.SAND)
    const dl = ell(x, y, 24, 34, 13, 9)
    if (dl <= 0.8) setT(x, y, T.WATER)
    else if (dl <= 1) setT(x, y, T.SHALLOW)
    const dp = ell(x, y, 64, 10, 6, 4)
    if (dp <= 0.55) setT(x, y, T.WATER)
    else if (dp <= 1.1) setT(x, y, T.ROCK)
    const forest = (x < 34 && y < 20) || (x >= 40 && x < 62 && y < 14)
    if (forest && getT(x, y) === T.GRASS || forest && getT(x, y) === T.GRASS2 || forest && getT(x, y) === T.FLOWER) {
      if (rnd() < 0.5) setT(x, y, T.TREE)
    }
  }
  for (let x = 36; x <= 62; x++) { setT(x, 31, T.PATH); setT(x, 32, T.PATH) }
  for (let y = 24; y <= 44; y++) { setT(48, y, T.PATH); setT(49, y, T.PATH) }
  const hs = [[38, 22, 8, 6, 'Toko Ikan', true], [53, 22, 6, 5, 'Rumah Pak Dodo', false], [37, 36, 6, 5, 'Rumah Bu Ani', false], [54, 38, 7, 6, 'Rumah Kakek', false]]
  for (const [x, y, w, h, name, shop] of hs) DOORS.push({ ...house(x, y, w, h), name, shop })
  for (let x = 68; x <= 81; x++) { setT(x, 43, T.PLANK); setT(x, 44, T.PLANK) }
}
gen()

function zoneAt(x, y) {
  if (ell(x, y, 64, 10, 6, 4) <= 1.6) return 'Kolam Rahasia'
  if (ell(x, y, 24, 34, 13, 9) <= 1.3) return 'Danau Tenang'
  if (x >= 68) return 'Pantai'
  if ((x < 34 && y < 20) || (x >= 40 && x < 62 && y < 14)) return 'Hutan'
  if (x >= 34 && x < 64 && y >= 20 && y < 46) return 'Desa Tepi Danau'
  return 'Padang Rumput'
}

const NPCS = [
  { x: 46, y: 29, name: 'Pak Ruli', color: '#e0a040', lines: ['Selamat datang di Desa Tepi Danau!', 'Toko ikan ada di rumah paling kiri atas. Hadap pintunya lalu tekan Aksi.', 'Ada kolam rahasia di utara. Batunya bisa dipecah dengan menghadapnya lalu tekan Aksi.'] },
  { x: 22, y: 44, name: 'Bu Sari', color: '#c060c0', lines: ['Lempar pancing dengan menghadap air lalu tekan Aksi.', 'Kalau sedang hujan, ikan kadang lebih banyak menyambar, lho.'] },
  { x: 72, y: 41, name: 'Kiki', color: '#40c0e0', lines: ['Ombaknya gede hari ini!', 'Dari dermaga kadang ada ikan besar muncul.'] },
]

// Posisi pemain: pakai posisi terakhir kalau masih bisa dijangkau
const P = { x: 50.5, y: 32.5, dir: 0, walk: 0, moving: false }
const keys = {}
const joy = { x: 0, y: 0, on: false }
let talk = null, lastCast = 0, busy = false, running = false, lastT = 0, tAll = 0, saveT = 0

const solidAt = (x, y) => SOLID.has(getT(Math.floor(x), Math.floor(y)))
const blocked = (x, y, r) => solidAt(x - r, y - r) || solidAt(x + r, y - r) || solidAt(x - r, y + r) || solidAt(x + r, y + r)
try {
  const s = JSON.parse(localStorage.getItem('mp-world') || 'null')
  if (s && !blocked(s.x, s.y, 0.3)) { P.x = s.x; P.y = s.y }
} catch {}

const isOn = () => !!document.querySelector('[data-screen="dunia"]')?.classList.contains('on')
let msgUntil = 0, lastHint = ''
const hudEl = document.getElementById('worldHint')
const say = (text) => { hudEl.textContent = text; msgUntil = Date.now() + 3500; lastHint = '' }
const facing = () => { const [dx, dy] = DIRS[P.dir]; return [Math.floor(P.x) + dx, Math.floor(P.y) + dy] }
const savePos = () => { try { localStorage.setItem('mp-world', JSON.stringify({ x: P.x, y: P.y })) } catch {} }

function move(dt) {
  let mx = 0, my = 0
  if (keys.arrowleft || keys.a) mx -= 1
  if (keys.arrowright || keys.d) mx += 1
  if (keys.arrowup || keys.w) my -= 1
  if (keys.arrowdown || keys.s) my += 1
  if (joy.on) { mx = joy.x; my = joy.y }
  const len = Math.hypot(mx, my)
  P.moving = len > 0.15
  if (!P.moving) return
  if (len > 1) { mx /= len; my /= len }
  if (Math.abs(mx) > Math.abs(my)) P.dir = mx < 0 ? 1 : 2
  else P.dir = my < 0 ? 3 : 0
  const sp = 4.2 * dt / 1000 * Math.min(1, len)
  const nx = P.x + mx * sp
  if (!blocked(nx, P.y, 0.3)) P.x = nx
  const ny = P.y + my * sp
  if (!blocked(P.x, ny, 0.3)) P.y = ny
  P.walk += dt / 90
}

function breakRock(x, y) {
  const [dx, dy] = DIRS[P.dir]
  let n = 0
  for (let i = 0; i < 4 && getT(x + dx * i, y + dy * i) === T.ROCK; i++) { setT(x + dx * i, y + dy * i, T.GRASS); n++ }
  say(`Batu pecah (${n}). Jalan rahasia terbuka!`, 'var(--ok)')
}

async function cast(zone) {
  if (busy || Date.now() < lastCast) return
  busy = true
  say(`Melempar pancing di ${zone}...`, 'var(--mute)')
  const r = await api('/api/cast', undefined, true)
  busy = false
  lastCast = Date.now() + 3000
  if (r.status === 429 && r.data.error === 'limit') say(`Batas harian ${r.data.max} lemparan sudah habis. Reset tiap 4 jam.`, 'var(--acc)')
  else if (r.status === 429) say('Sabar, tunggu 3 detik.', 'var(--acc)')
  else if (r.status === 401) say('Sesi habis, login ulang lewat !gamelogin.', 'var(--bad)')
  else if (r.status !== 200) say('Gagal melempar. Coba lagi.', 'var(--bad)')
  else if (!r.data.ok) say(`Ikan di ${zone} tidak menyambar kali ini.`, 'var(--mute)')
  else {
    const it = r.data.item
    if (typeof playCatch === 'function') playCatch(it)
    say(`${it.name} (${it.rarity}) ${it.kg} kg dari ${zone}, nilai ${usd(it.price)}`, 'var(--ok)')
  }
  if (typeof loadState === 'function') loadState()
}

// Tombol Aksi: bicara dengan NPC, masuk toko, pecah batu, atau lempar pancing ke air di depan
function act() {
  if (talk) { talk.i++; if (talk.i >= talk.lines.length) talk = null; showTalk(); return }
  const n = NPCS.find((q) => Math.hypot(q.x - P.x, q.y - P.y) < 1.7)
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
  if (tile === T.WATER || tile === T.SHALLOW) { cast(zoneAt(fx, fy)); return }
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
const RAD = 50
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
document.getElementById('actBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); act() })

// ---------- dialog NPC ----------
function showTalk() {
  const tb = document.getElementById('talkBox')
  if (!talk) { tb.classList.add('hidden'); return }
  tb.innerHTML = `<b style="color:${talk.color}">${talk.name}</b><p>${talk.lines[talk.i]}</p><span class="muted">Tekan AKSI untuk lanjut</span>`
  tb.classList.remove('hidden')
}

// ---------- render ----------
const cv = document.getElementById('worldCv')
const cx = cv.getContext('2d')
const VW = 320, VH = 176, TS = 16
const hourNow = () => (Date.now() / 3600000 + 7) % 24
const weatherW = () => ['cerah', 'cerah', 'berawan', 'hujan', 'berawan'][Math.floor(Date.now() / 7200000) % 5]
const RAIN = Array.from({ length: 48 }, (_, i) => ({ x: (i * 37) % VW, y: (i * 53) % VH, v: 0.6 + (i % 3) * 0.3 }))
const CLOUD = [0, 1, 2].map((i) => ({ y: 8 + i * 34, s: 0.5 + i * 0.2, o: i * 110 }))

function drawGrass(px, py, h) {
  cx.fillStyle = h % 2 ? '#58a044' : '#5fa84a'
  cx.fillRect(px, py, TS, TS)
  if (h % 5 === 0) { cx.fillStyle = '#6fb856'; cx.fillRect(px + 3, py + 5, 2, 2); cx.fillRect(px + 10, py + 11, 2, 1) }
}

function drawTile(t, x, y, px, py) {
  const h = (x * 73 + y * 151) % 97
  if (t === T.WATER || t === T.SHALLOW) {
    cx.fillStyle = t === T.WATER ? '#2f6fb5' : '#5aa6d8'
    cx.fillRect(px, py, TS, TS)
    cx.fillStyle = t === T.WATER ? '#5b94d6' : '#8cd0f0'
    const wave = Math.floor(tAll / 500)
    cx.fillRect(px + ((h + wave) % 10), py + 4 + (h % 3), 4, 1)
    cx.fillRect(px + ((h * 3 + wave) % 9), py + 11, 3, 1)
    return
  }
  if (t === T.SAND) { cx.fillStyle = '#e8d38a'; cx.fillRect(px, py, TS, TS); if (h % 4 === 0) { cx.fillStyle = '#d4bb73'; cx.fillRect(px + 5, py + 9, 2, 1) } return }
  if (t === T.TREE) {
    drawGrass(px, py, h)
    cx.fillStyle = '#6b3d1e'; cx.fillRect(px + 6, py + 10, 4, 6)
    cx.fillStyle = '#1f5a2e'; cx.fillRect(px + 2, py + 2, 12, 9); cx.fillRect(px + 4, py + 1, 8, 11)
    cx.fillStyle = '#2f7a3e'; cx.fillRect(px + 4, py + 3, 5, 3)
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
  if (t === T.PLANK) { cx.fillStyle = '#9a6a3e'; cx.fillRect(px, py, TS, TS); cx.fillStyle = '#6b3d1e'; for (let i = 0; i < TS; i += 4) cx.fillRect(px + i, py, 1, TS); return }
  if (t === T.ROCK) { cx.fillStyle = '#5d606b'; cx.fillRect(px, py, TS, TS); cx.fillStyle = '#8c8f99'; cx.fillRect(px + 2, py + 2, 10, 10); cx.fillStyle = '#b0b3bd'; cx.fillRect(px + 4, py + 3, 4, 2); return }
  drawGrass(px, py, h)
  if (t === T.FLOWER) { cx.fillStyle = ['#ff8fb0', '#ffe066', '#ffffff'][h % 3]; cx.fillRect(px + 4 + (h % 7), py + 5 + (h % 5), 2, 2); cx.fillRect(px + 10, py + 10, 2, 2) }
}

// Karakter 16x16 piksel. (px, py) = pojok kiri atas, kaki di bawah
function drawChar(px, py, shirt, walk, moving, dir) {
  const step = moving ? Math.floor(walk) % 2 : 0
  cx.fillStyle = 'rgba(0,0,0,.25)'; cx.fillRect(px + 3, py + 14, 10, 3)
  cx.fillStyle = '#2b2b3d'
  cx.fillRect(px + 4, py + 11 + step, 3, 3 - step)
  cx.fillRect(px + 9, py + 12 - step, 3, 2 + step)
  cx.fillStyle = shirt; cx.fillRect(px + 3, py + 6, 10, 6)
  cx.fillStyle = '#f2c6a0'; cx.fillRect(px + 4, py + 1, 8, 6)
  cx.fillStyle = '#3a2a1a'; cx.fillRect(px + 4, py + 1, 8, 2)
  if (dir === 3) cx.fillRect(px + 4, py + 3, 8, 4)
  else {
    cx.fillStyle = '#1a1a2a'
    if (dir === 0) { cx.fillRect(px + 6, py + 4, 1, 2); cx.fillRect(px + 9, py + 4, 1, 2) }
    else if (dir === 1) cx.fillRect(px + 5, py + 4, 1, 2)
    else cx.fillRect(px + 10, py + 4, 1, 2)
  }
}

// Teks bantuan di bawah layar: aksi yang bisa dilakukan dari posisi dan arah pemain
function hintFor() {
  const n = NPCS.find((q) => Math.hypot(q.x - P.x, q.y - P.y) < 1.7)
  if (n) return 'AKSI: bicara dengan ' + n.name
  const [fx, fy] = facing()
  const d = DOORS.find((q) => q.x === fx && q.y === fy)
  if (d) return d.shop ? 'AKSI: masuk ' + d.name : d.name + ' (tutup)'
  const tile = getT(fx, fy)
  if (tile === T.ROCK) return 'AKSI: pecahkan batu'
  if (tile === T.WATER || tile === T.SHALLOW) return 'AKSI: lempar pancing di ' + zoneAt(fx, fy)
  return zoneAt(Math.floor(P.x), Math.floor(P.y))
}

function drawWorld() {
  const camX = Math.round(Math.min(Math.max(P.x * TS - VW / 2, 0), TW * TS - VW))
  const camY = Math.round(Math.min(Math.max(P.y * TS - VH / 2, 0), TH * TS - VH))
  const sx = (x) => x * TS - camX
  const sy = (y) => y * TS - camY
  const x0 = Math.floor(camX / TS), y0 = Math.floor(camY / TS)
  const x1 = Math.min(TW - 1, Math.floor((camX + VW) / TS)), y1 = Math.min(TH - 1, Math.floor((camY + VH) / TS))
  cx.imageSmoothingEnabled = false
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) drawTile(getT(x, y), x, y, sx(x), sy(y))

  const list = NPCS.map((n) => ({ y: n.y, f: () => drawChar(sx(n.x + 0.5) - 8, sy(n.y + 0.5) - 12, n.color, 0, false, 0) }))
  list.push({ y: P.y, f: () => drawChar(sx(P.x) - 8, sy(P.y) - 12, '#3a7bd5', P.walk, P.moving, P.dir) })
  list.sort((a, b) => a.y - b.y).forEach((o) => o.f())

  const hr = hourNow(), wx = weatherW()
  const night = hr >= 19 || hr < 5
  const dusk = (hr >= 17 && hr < 19) || (hr >= 5 && hr < 7)
  const dark = night ? 0.5 : dusk ? 0.22 : 0
  if (dark) { cx.fillStyle = `rgba(12,18,52,${dark})`; cx.fillRect(0, 0, VW, VH) }
  if (night) for (const d of DOORS) { cx.fillStyle = 'rgba(255,210,100,.3)'; cx.fillRect(sx(d.x) - 4, sy(d.y) - 4, TS + 8, TS + 8) }
  if (wx === 'berawan' || wx === 'hujan') { cx.fillStyle = wx === 'hujan' ? 'rgba(40,50,70,.28)' : 'rgba(255,255,255,.06)'; cx.fillRect(0, 0, VW, VH) }
  if (wx === 'berawan') {
    cx.fillStyle = 'rgba(255,255,255,.22)'
    for (const c of CLOUD) { const x = Math.round(((c.o + tAll * 0.01 * c.s) % (VW + 80)) - 40); cx.fillRect(x, c.y, 44, 8); cx.fillRect(x + 8, c.y - 3, 22, 4) }
  }
  if (wx === 'hujan') { cx.fillStyle = '#bfe3ff'; for (const d of RAIN) cx.fillRect(d.x, Math.floor((d.y + tAll * d.v * 0.06) % VH), 1, 4) }

  const hh = Math.floor(hr), mm = Math.floor((hr - hh) * 60)
  const txt = `${zoneAt(Math.floor(P.x), Math.floor(P.y))}  ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} WIB  ${WEATHER[wx]}`
  cx.font = '8px monospace'; cx.textBaseline = 'top'
  const w = Math.ceil(cx.measureText(txt).width) + 8
  cx.fillStyle = 'rgba(10,8,24,.6)'; cx.fillRect(4, 4, w, 13)
  cx.fillStyle = '#ffffff'; cx.fillText(txt, 8, 7)
}

function frameW(ts) {
  requestAnimationFrame(frameW)
  const dt = Math.min(50, ts - (lastT || ts))
  lastT = ts; tAll = ts
  if (!isOn()) return
  move(dt)
  if (P.moving) { saveT += dt; if (saveT > 2000) { saveT = 0; savePos() } }
  drawWorld()
  if (Date.now() > msgUntil) {
    const hint = hintFor()
    if (hint !== lastHint) { lastHint = hint; hudEl.textContent = hint }
  }
}
requestAnimationFrame(frameW)

// JS_PART2_DONE
})();
