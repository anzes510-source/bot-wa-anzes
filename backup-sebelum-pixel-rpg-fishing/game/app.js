/* Mancing Pixel: logika game. Endpoint /api/* tidak berubah, tampilan pixel RPG. */
const $ = (id) => document.getElementById(id)
const cfg = JSON.parse(localStorage.getItem('mp-set') || '{"music":true,"vol":40,"sfx":true}')
const saveCfg = () => localStorage.setItem('mp-set', JSON.stringify(cfg))
let busy = false, cooldownUntil = 0, lastState = null, lastShop = null
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const kv = (k, v) => `<div class="row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`
const usd = (n) => '$' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })
const api = async (path, body, post) => {
  const isPost = post || body !== undefined
  const r = await fetch(path, {
    method: isPost ? 'POST' : 'GET',
    headers: isPost ? { 'Content-Type': 'application/json' } : {},
    body: isPost ? JSON.stringify(body || {}) : undefined,
    credentials: 'same-origin',
  })
  const data = await r.json().catch(() => ({}))
  return { status: r.status, data }
}
function setBind(k, v) { document.querySelectorAll(`[data-bind="${k}"]`).forEach((el) => { el.textContent = v }) }

/* ---------- gambar pixel: semua sprite digambar dari sel warna ---------- */
const OUT = '#12121c'
// sel(x,y) mengembalikan warna, atau null untuk kosong
function gridSvg(w, h, cell) {
  let rects = ''
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = cell(x, y)
    if (c) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`
  }
  return `<svg viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${rects}</svg>`
}
// gambar sprite langsung ke canvas, satu sel = size piksel
function paintGrid(cv, w, h, cell, size) {
  const g = cv.getContext('2d')
  g.clearRect(0, 0, cv.width, cv.height)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = cell(x, y)
    if (c) { g.fillStyle = c; g.fillRect(x * size, y * size, size, size) }
  }
}
const inEllipse = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
// ikan 24x14: ekor di kiri, sirip punggung, badan lonjong, mata di kanan
function fishCell(col) {
  const base = col[0], hi = col[1] || '#ffffff', dk = col[2] || '#3a6a8a'
  const solid = (x, y) => inEllipse(x, y, 12, 7, 10, 5) || (x >= 1 && x <= 5 && Math.abs(y - 7) <= x * 0.9 + 0.5) || (x >= 8 && x <= 14 && y >= 2 && y <= 3) || (y === 1 && x >= 10 && x <= 12)
  return (x, y) => {
    if (x === 20 && y === 6) return '#1a1a1a'
    if (x === 19 && y === 6) return '#ffffff'
    if (!solid(x, y)) return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => solid(x + dx, y + dy)) ? OUT : null
    if (x <= 5 && !inEllipse(x, y, 12, 7, 10, 5)) return dk
    if (y <= 4) return hi
    if (y >= 9) return dk
    return base
  }
}
// pendekar pemancing 16x16 untuk avatar dan profil
function heroCell(x, y) {
  if (y <= 2 && x >= 5 && x <= 10) return '#e0a040'
  if (y >= 3 && y <= 4 && x >= 2 && x <= 13) return y === 4 ? '#b07a22' : '#f2c27a'
  if (Math.hypot(x - 7.5, y - 8.5) <= 3.3) return (y === 8 && (x === 6 || x === 9)) ? '#1a1a2a' : '#f7c58f'
  if (y >= 13 && x >= 3 && x <= 12) return (x >= 7 && x <= 8) ? '#24527f' : '#2f6fb0'
  return null
}
function bagCell(x, y) {
  if (y === 1 && x >= 3 && x <= 8) return OUT
  if (y === 2 && (x === 3 || x === 8)) return OUT
  if (y >= 4 && y <= 10 && x >= 1 && x <= 10) {
    if (y === 4 || y === 10 || x === 1 || x === 10) return OUT
    return (x + y) % 5 === 0 ? '#e0a060' : '#c07a3a'
  }
  return null
}
// ikon bar bawah dan koin
const ICONS = {
  coin: gridSvg(8, 8, (x, y) => { const d = Math.hypot(x - 3.5, y - 3.5); if (d > 3.7) return null; if (d > 2.9) return '#8a5a00'; return x + y < 6 ? '#fff3a0' : '#ffc53d' }),
  fish: gridSvg(24, 14, fishCell(['#48cae4', '#d7f6ff', '#1f6f8b'])),
  shop: gridSvg(12, 12, (x, y) => { if (y < 4) return x % 2 ? '#ffffff' : '#d9423a'; if (x === 0 || x === 11) return '#5a3a1f'; if (y >= 8 && x >= 4 && x <= 7) return '#5a3a1f'; return '#f2d3a2' }),
  bag: gridSvg(12, 12, bagCell),
  hero: gridSvg(16, 16, heroCell),
}
// bola berbayang untuk item shop
const ballShade = (cx, cy, base, hi, dk) => (x, y) => {
  if (Math.hypot(x - (cx - 2), y - (cy - 2)) < 1.1) return '#ffffff'
  const s = (x - cx) + (y - cy)
  return s < -3 ? hi : s > 3 ? dk : base
}
const ball = (cx, cy, r, base, hi, dk) => ({ inside: (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r, shade: ballShade(cx, cy, base, hi, dk) })
// gambar item 16x16: bagian digambar berurutan, tepinya diberi garis gelap
function pixelArt(parts) {
  return gridSvg(16, 16, (x, y) => {
    let col = null
    for (const p of parts) {
      if (!p.inside(x, y)) continue
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !p.inside(x + dx, y + dy))
      col = edge ? OUT : p.shade(x, y)
    }
    return col
  })
}
// pancing: batang diagonal + gulungan (reel) + tali kail
const rodArt = (wood, woodHi, woodDk, reel, reelHi, reelDk) => pixelArt([
  { inside: (x, y) => x >= 1 && x <= 14 && y >= 1 && y <= 14 && Math.abs(x + y - 15) <= 1, shade: (x, y) => (x + y < 15 ? woodHi : x + y > 15 ? woodDk : wood) },
  { inside: (x, y) => x === 14 && y >= 2 && y <= 7, shade: () => '#dfe8f5' },
  ball(8, 10.5, 3.2, reel, reelHi, reelDk),
])
const ITEM_ART = {
  auto: rodArt('#a0703a', '#d19a5a', '#6b4522', '#b8c2d0', '#eef3fa', '#6f7d92'),
  premium: rodArt('#f0c040', '#fff1a0', '#b07c12', '#7ee8fa', '#e6fbff', '#2fa7c8'),
  legend: rodArt('#ff7a1a', '#ffb36b', '#b34a00', '#ffd34d', '#fff3b0', '#b8860b'),
  umpan: pixelArt([
    ball(3.5, 11.5, 2.6, '#ff7aa0', '#ffc2d4', '#c23b6a'),
    ball(7, 9.5, 2.6, '#ff7aa0', '#ffc2d4', '#c23b6a'),
    ball(10.5, 11.5, 2.6, '#ff7aa0', '#ffc2d4', '#c23b6a'),
    ball(13.5, 9, 2.4, '#ff7aa0', '#ffc2d4', '#c23b6a'),
  ]),
  super: pixelArt([ball(7.5, 7.5, 6.5, '#7a5cff', '#c7b8ff', '#3b2a9e')]),
  jimat: pixelArt([
    { inside: (x, y) => x >= 7 && x <= 8 && y >= 11 && y <= 15, shade: () => '#2a8f4c' },
    ball(5, 5, 3.6, '#3ec46d', '#9af0bb', '#1e7a3c'),
    ball(11, 5, 3.6, '#3ec46d', '#9af0bb', '#1e7a3c'),
    ball(5, 11, 3.6, '#3ec46d', '#9af0bb', '#1e7a3c'),
    ball(11, 11, 3.6, '#3ec46d', '#9af0bb', '#1e7a3c'),
  ]),
}
const CHECK_SVG = '<svg class="gcheck" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#2ecc71"/><path d="M6 12.5 l4 4 l8 -9" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>'

/* ---------- audio: musik chiptune dibuat di browser, tanpa file ---------- */
let actx = null, master = null, musicTimer = null, step = 0, nextT = 0
const LEAD = [523,0,659,784,880,784,659,0, 587,0,698,880,988,880,698,0]
const BASS = [131,0,131,0,175,0,175,0, 110,0,110,0,147,0,147,0]
let sfxBus = null, ambOn = false, analyser = null
function ctx() {
  if (!actx) {
    actx = new (window.AudioContext || window.webkitAudioContext)()
    master = actx.createGain(); master.connect(actx.destination)
    analyser = actx.createAnalyser(); analyser.fftSize = 64; master.connect(analyser)
    sfxBus = actx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(actx.destination)
  }
  if (actx.state === 'suspended') actx.resume()
  master.gain.value = cfg.music ? cfg.vol / 100 * 0.35 : 0
  return actx
}
function tone(freq, t, dur, type, vol, dest) {
  const o = actx.createOscillator(), g = actx.createGain()
  o.type = type; o.frequency.value = freq
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + 0.02)
}
function scheduler() {
  const beat = 60 / 132 / 2
  while (nextT < actx.currentTime + 0.2) {
    const i = step % 16
    if (LEAD[i]) tone(LEAD[i], nextT, beat * 0.9, 'triangle', 0.5)
    if (BASS[i]) tone(BASS[i], nextT, beat * 0.9, 'square', 0.25)
    nextT += beat; step++
  }
}
function startMusic() {
  if (!cfg.music) return
  ctx(); if (musicTimer) return
  nextT = actx.currentTime + 0.05
  musicTimer = setInterval(scheduler, 50)
  startAmbient()
}
function stopMusic() { clearInterval(musicTimer); musicTimer = null; if (master) master.gain.value = 0 }
// suara tangkapan sesuai rarity: makin langka makin panjang dan meriah
const CATCH_SFX = {
  Common: (t, b) => { tone(660, t, 0.1, 'square', 0.2, b); tone(990, t + 0.1, 0.18, 'square', 0.2, b) },
  Uncommon: (t, b) => { tone(784, t, 0.12, 'triangle', 0.3, b); tone(988, t + 0.12, 0.2, 'triangle', 0.3, b) },
  Rare: (t, b) => [660, 880, 990, 1320].forEach((f, i) => tone(f, t + i * 0.09, 0.2, 'triangle', 0.3, b)),
  Epic: (t, b) => {
    [523, 659, 784, 1047].forEach((f, i) => { tone(f, t + i * 0.08, 0.35, 'triangle', 0.3, b); tone(f * 2, t + i * 0.08, 0.25, 'sine', 0.12, b) })
    tone(1568, t + 0.36, 0.5, 'sine', 0.25, b)
  },
  Legendary: (t, b) => {
    [392, 494, 587, 784].forEach((f, i) => tone(f, t + i * 0.1, 0.6, 'sawtooth', 0.12, b))
    ;[784, 988, 1175, 1568].forEach((f, i) => tone(f, t + 0.45 + i * 0.07, 0.8, 'triangle', 0.3, b))
  },
  Mythic: (t, b) => {
    [523, 659, 784].forEach((f, i) => tone(f, t + i * 0.1, 0.5, 'triangle', 0.3, b))
    for (let i = 0; i < 8; i++) tone(1046 + i * 140, t + 0.4 + i * 0.05, 0.35, 'sine', 0.12, b)
  },
  Secret: (t, b) => {
    [220, 262, 311, 392].forEach((f, i) => tone(f, t + i * 0.12, 0.9, 'sawtooth', 0.1, b))
    tone(784, t + 0.6, 1.4, 'sine', 0.25, b); tone(932, t + 0.6, 1.4, 'sine', 0.15, b)
  },
  Celestial: (t, b) => {
    for (let i = 0; i < 10; i++) tone(1400 + Math.random() * 2000, t + i * 0.06, 0.3, 'sine', 0.15, b)
    ;[523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, t + 0.7 + i * 0.1, 1.2, 'triangle', 0.25, b))
  },
}
function sfx(kind) {
  if (!cfg.sfx) return
  ctx()
  const t = actx.currentTime, b = sfxBus
  if (kind.startsWith('catch:')) return (CATCH_SFX[kind.slice(6)] || CATCH_SFX.Common)(t, b)
  if (kind === 'cast') { tone(300, t, 0.25, 'sine', 0.3, b); tone(180, t + 0.12, 0.3, 'sine', 0.2, b) }
  if (kind === 'fail') { tone(220, t, 0.2, 'sawtooth', 0.15, b) }
  if (kind === 'sell') { tone(880, t, 0.08, 'triangle', 0.3, b); tone(1320, t + 0.08, 0.14, 'triangle', 0.3, b) }
}
// suasana tempat: ombak pelan, angin tipis, dan kicau burung acak. Ikut tombol musik dan volume.
function startAmbient() {
  if (ambOn || !actx) return
  ambOn = true
  const n = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate)
  const d = n.getChannelData(0)
  let last = 0
  for (let i = 0; i < d.length; i++) { last = (last + (Math.random() * 2 - 1) * 0.02) / 1.02; d[i] = Math.max(-1, Math.min(1, last * 3.5)) }
  const waveSrc = actx.createBufferSource(); waveSrc.buffer = n; waveSrc.loop = true
  const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700
  const wave = actx.createGain(); wave.gain.value = 0.35
  const lfo = actx.createOscillator(); lfo.frequency.value = 0.12
  const lfoG = actx.createGain(); lfoG.gain.value = 0.25
  lfo.connect(lfoG); lfoG.connect(wave.gain); lfo.start()
  waveSrc.connect(lp); lp.connect(wave); wave.connect(master); waveSrc.start()
  const windSrc = actx.createBufferSource(); windSrc.buffer = n; windSrc.loop = true
  const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1200; bp.Q.value = 0.5
  const wind = actx.createGain(); wind.gain.value = 0.06
  windSrc.connect(bp); bp.connect(wind); wind.connect(master); windSrc.start()
  setInterval(birds, 2500)
}
function birds() {
  if (!actx || !cfg.music || actx.state !== 'running' || Math.random() < 0.5) return
  const t = actx.currentTime + 0.05, n = 1 + Math.floor(Math.random() * 3)
  for (let i = 0; i < n; i++) {
    const f = 2200 + Math.random() * 1200, s = t + i * 0.16
    const o = actx.createOscillator(), g = actx.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * 1.4, s + 0.08); o.frequency.exponentialRampToValueAtTime(f * 0.9, s + 0.14)
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.12, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.16)
    o.connect(g); g.connect(master); o.start(s); o.stop(s + 0.18)
  }
}

/* ---------- pengaturan ---------- */
function applySettings() {
  $('musicOn').checked = cfg.music; $('vol').value = cfg.vol; $('sfxOn').checked = cfg.sfx
  if (cfg.music && musicTimer === null && !$('game').classList.contains('hidden')) startMusic()
  if (!cfg.music) stopMusic()
  if (master) master.gain.value = cfg.music ? cfg.vol / 100 * 0.35 : 0
  $('musicToggle').textContent = cfg.music ? 'Nyala' : 'Mati'
  $('trackInfo').textContent = cfg.music ? 'Chiptune, ombak, angin, burung' : 'Musik mati, suasana juga diam'
}
$('gearBtn').onclick = () => { $('settings').classList.remove('hidden'); ctx() }
$('closeSet').onclick = () => $('settings').classList.add('hidden')
$('settings').onclick = (e) => { if (e.target.id === 'settings') $('settings').classList.add('hidden') }
$('musicOn').onchange = (e) => { cfg.music = e.target.checked; saveCfg(); applySettings(); if (cfg.music) startMusic() }
$('vol').oninput = (e) => { cfg.vol = Number(e.target.value); saveCfg(); applySettings() }
$('sfxOn').onchange = (e) => { cfg.sfx = e.target.checked; saveCfg() }
$('musicToggle').onclick = () => { cfg.music = !cfg.music; saveCfg(); applySettings(); if (cfg.music) { ctx(); startMusic() } }

// grafik batang musik: pakai data asli dari analyser, idle kalau musik mati
const eqCv = $('eq'), eqX = eqCv.getContext('2d'), eqData = new Uint8Array(32)
function drawEq() {
  requestAnimationFrame(drawEq)
  const w = eqCv.width, h = eqCv.height, bars = 24, gap = 4, bw = (w - gap * (bars - 1)) / bars
  const on = cfg.music && analyser
  if (on) analyser.getByteFrequencyData(eqData)
  eqX.clearRect(0, 0, w, h)
  for (let i = 0; i < bars; i++) {
    const v = on ? eqData[i + 2] / 255 : 0.08 + 0.04 * Math.sin(Date.now() / 600 + i)
    const bh = Math.max(4, v * h)
    eqX.fillStyle = on ? (i % 2 ? '#ffb84d' : '#48cae4') : '#34496a'
    eqX.fillRect(i * (bw + gap), h - bh, bw, bh)
  }
}
requestAnimationFrame(drawEq)

/* ---------- scene pixel: langit, matahari, awan, danau, dermaga, pendekar, pancing ---------- */
const cv = $('scene'), ctxC = cv.getContext('2d')
ctxC.imageSmoothingEnabled = false
const W = 160, H = 100, WATER = 50
let t = 0, bobbing = 0
const clouds = [{ x: 12, y: 10, s: 1 }, { x: 70, y: 18, s: 1.3 }, { x: 124, y: 6, s: 0.8 }]
function px(x, y, w, h, c) { ctxC.fillStyle = c; ctxC.fillRect(Math.round(x), Math.round(y), w, h) }
function frame() {
  t += 1
  ctxC.setTransform(2, 0, 0, 2, 0, 0) // satu piksel logis = 2 piksel layar
  for (let y = 0; y < WATER; y += 3) {
    const k = y / WATER
    px(0, y, W, 3, `rgb(${Math.round(110 + 60 * k)},${Math.round(190 + 30 * k)},240)`)
  }
  // matahari berdenyut
  const sunY = 11 + Math.sin(t / 60) * 0.8
  px(132, sunY - 2, 16, 4, '#fff3b0'); px(136, sunY - 6, 8, 12, '#ffe27a'); px(134, sunY - 4, 12, 8, '#ffe27a')
  // awan bergerak
  for (const c of clouds) {
    c.x += 0.1 * c.s; if (c.x > W + 20) c.x = -24
    px(c.x, c.y, 20 * c.s, 5 * c.s, '#ffffff'); px(c.x + 4, c.y - 3, 10 * c.s, 4 * c.s, '#ffffff')
  }
  // gunung
  px(0, 34, 44, 16, '#4f8a6e'); px(30, 30, 36, 20, '#3f7a5e'); px(92, 32, 68, 18, '#4f8a6e')
  px(44, 30, 4, 2, '#eef6ff'); px(46, 32, 2, 2, '#eef6ff')
  // pohon di tepi kanan
  px(136, 40, 3, 8, '#5a3a1f'); px(132, 34, 11, 8, '#2f7a3e')
  px(150, 42, 3, 6, '#5a3a1f'); px(146, 37, 11, 7, '#3a8f4a')
  // air dengan gelombang
  for (let y = WATER; y < H; y += 3) px(0, y, W, 3, y < WATER + 6 ? '#3c9ad0' : '#2b7ab0')
  for (let x = 0; x < W; x += 8) {
    const y = WATER + Math.round(Math.sin((x + t * 0.8) / 6) * 1.5)
    px(x, y, 5, 1, '#9fd9f5')
  }
  // ikan di bawah air lewat pelan
  const fsx = 96 + ((t * 0.35) % 60)
  px(fsx, 72 + Math.sin(t / 20) * 2, 10, 3, 'rgba(10,50,90,.35)')
  // rumput air di tepi kiri
  px(0, 46, 2, 8, '#3f7a3e'); px(4, 48, 2, 6, '#3f7a3e')
  // dermaga
  px(2, 56, 40, 3, '#7a4f2b'); px(2, 58, 40, 1, '#5a3a1f')
  px(5, 59, 2, 8, '#5a3a1f'); px(37, 59, 2, 8, '#5a3a1f')
  // pendekar di dermaga
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = heroCell(x, y)
    if (c) px(10 + x, 40 + y, 1, 1, c)
  }
  // pancing
  const tipX = 84, tipY = 18 + Math.sin(t / 25) * 1
  const bobY = WATER - 2 + Math.sin(t / 6) * (bobbing ? 2.5 : 1)
  ctxC.strokeStyle = '#4a3320'; ctxC.lineWidth = 1.2
  ctxC.beginPath(); ctxC.moveTo(26, 46); ctxC.lineTo(tipX, tipY); ctxC.stroke()
  ctxC.strokeStyle = 'rgba(255,255,255,.75)'; ctxC.lineWidth = 0.5
  ctxC.beginPath(); ctxC.moveTo(tipX, tipY); ctxC.lineTo(tipX, bobY); ctxC.stroke()
  px(tipX - 1, bobY, 3, 2, '#e74c3c'); px(tipX - 1, bobY + 2, 3, 1, '#ffffff')
  if (bobbing) px(tipX - 4 + Math.random() * 8, WATER + 3 + Math.random() * 6, 1, 1, '#ffffff')
  requestAnimationFrame(frame)
}
frame()

/* ---------- navigasi layar ---------- */
function go(name) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.dataset.screen === name))
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === name))
  if (name === 'shop') loadShop()
}
document.querySelectorAll('[data-tab]').forEach((el) => { el.onclick = () => go(el.dataset.tab) })

/* ---------- status pemain ---------- */
let lastInvSig = ''
async function loadState() {
  const { status, data } = await api('/api/state')
  if (status === 401) {
    $('login').classList.remove('hidden'); $('game').classList.add('hidden'); stopMusic(); return false
  }
  $('login').classList.add('hidden')
  $('game').classList.remove('hidden')
  startMusic()
  lastState = data
  setBind('money', usd(data.money))
  setBind('level', 'Lv ' + data.level)
  setBind('bait', `${data.gear.bait} / ${data.gear.super}`)
  setBind('event', data.event.active ? 'AKTIF' : 'belum')
  $('xpFill').style.width = Math.floor((data.levelProgress || 0) * 100) + '%'
  $('xpTxt').textContent = data.levelProgress >= 1 ? 'Level maksimal' : `Total ${data.levelTotal} ikan · level ${data.level + 1} butuh ${data.levelNext - data.levelTotal} ikan lagi`
  loadShop()
  const sig = JSON.stringify([data.money, data.groups])
  if (sig !== lastInvSig) { lastInvSig = sig; $('invImg').src = '/api/inventory.png?v=' + Date.now() }
  const inv = $('inv')
  inv.innerHTML = ''
  if (!data.groups.length) inv.innerHTML = '<div class="muted" style="margin-top:8px">Belum ada ikan. Lempar dulu!</div>'
  for (const g of data.groups) {
    const row = document.createElement('div')
    row.className = 'inv-item'
    row.innerHTML = `<span class="tap">${esc(g.name)} <span class="muted">x${g.count}</span></span>`
    const qty = document.createElement('input')
    qty.type = 'number'; qty.min = 1; qty.max = g.count; qty.value = 1
    qty.style.width = '56px'
    const sell = document.createElement('button')
    sell.textContent = 'Jual'
    sell.className = 'ghost'
    sell.onclick = async () => {
      sell.disabled = true
      const r = await api('/api/sell', { name: g.name, qty: Number(qty.value) })
      if (r.status === 200) { sfx('sell'); showMsg(`Terjual ${r.data.count} ekor ${r.data.name}. Dapat ${usd(r.data.total)}.`, 'var(--ok)') }
      else showMsg('Gagal jual. Jumlah ikan kamu kurang atau coba lagi.', 'var(--bad)')
      await loadState()
    }
    row.append(qty, sell)
    row.firstElementChild.onclick = () => openInv(g)
    inv.appendChild(row)
  }
  return true
}

let toastT = 0, msgT = 0
function showMsg(text, color) {
  const d = document.createElement('div')
  d.style.color = color || 'var(--txt)'
  d.className = 'pop'
  d.textContent = text
  $('msg').innerHTML = ''
  $('msg').appendChild(d)
  // juga tampil sebagai notifikasi di bawah layar, supaya tetap terlihat dari layar mana pun
  const t = $('toast')
  t.textContent = text
  t.style.color = color || 'var(--txt)'
  t.style.display = 'block'
  clearTimeout(toastT)
  toastT = setTimeout(() => { t.style.display = 'none' }, 2600)
}

/* ---------- detail saat diketuk: stat, ikan, item shop ---------- */
function openDetail(title, html) { $('dTitle').textContent = title; $('dBody').innerHTML = html; $('detail').classList.remove('hidden') }
$('dClose').onclick = () => $('detail').classList.add('hidden')
$('detail').onclick = (e) => { if (e.target.id === 'detail') $('detail').classList.add('hidden') }
function openStat(k) {
  const s = lastState
  if (!s) return
  const g = s.gear
  if (k === 'money') return openDetail('Uang ikan', kv('Saldo', usd(s.money)) + '<p class="muted">Dapat dari jual ikan. Dipakai buat beli di shop.</p>')
  if (k === 'level') {
    const pct = Math.min(100, Math.floor((s.levelProgress || 0) * 100))
    const sisa = s.levelProgress >= 1 ? 'Level maksimal' : `Menuju level ${s.level + 1}: ${s.levelNext - s.levelTotal} ikan lagi`
    return openDetail('Level', kv('Level', s.level) + kv('Total ikan ditangkap', s.levelTotal) + `<div style="margin:10px 0;background:#0a1422;border-radius:6px;height:12px;overflow:hidden"><div style="height:100%;width:${pct}%;background:var(--ok)"></div></div><p class="muted">${pct}% · ${sisa}</p>`)
  }
  if (k === 'bait') return openDetail('Umpan / Super', kv('Umpan', g.bait) + kv('Super', g.super) + '<p class="muted">Dipakai saat melempar. Beli lagi di shop.</p>')
  if (k === 'event') return openDetail('Event Suki Suki', kv('Status', s.event.active ? 'Aktif' : 'Belum') + `<p class="muted">Ikan ${esc(s.event.fish)} muncul tiap 3 jam (WIB) selama 30 menit.</p>`)
  if (k === 'jimat') return openDetail('Jimat', kv('Sisa aktif', g.jimatLeft > 0 ? Math.ceil(g.jimatLeft / 60000) + ' menit' : 'Tidak aktif') + kv('Stok', lastShop ? lastShop.gear.jimat : '-') + '<p class="muted">Jimat aktif 30 menit. Pakai lewat tombol Pakai di layar Shop.</p>')
  if (k === 'gearList') return openDetail('Perlengkapan', kv('Pancing Auto', g.auto ? (g.autoBroken ? 'Rusak' : 'Punya') : 'Belum') + kv('Pancing Premium', g.premium ? 'Punya' : 'Belum') + kv('Pancing Legend', g.legend ? 'Punya' : 'Belum'))
}
document.querySelectorAll('[data-k]').forEach((el) => { el.onclick = () => openStat(el.dataset.k) })
function openInv(g) {
  openDetail(g.name, kv('Rarity', g.rarity) + kv('Jumlah', g.count + ' ekor') + kv('Total berat', Math.round(g.kg * 10) / 10 + ' kg') + kv('Rata-rata', Math.round(g.kg / g.count * 10) / 10 + ' kg') + '<p class="muted">Jual lewat kolom Jual di layar Tas.</p>')
}
function openShopItem(it) {
  const act = it.owned ? '<button disabled>Dimiliki</button>' : (it.permanent ? '' : '<input id="bQty" type="number" min="1" max="' + it.stock + '" value="1" style="width:60px">') + (it.owned ? '' : '<button id="bBuy" class="ghost"' + (it.stock < 1 ? ' disabled' : '') + '>Beli</button>')
  openDetail(it.name, `<div class="gbig">${ITEM_ART[it.id] || ITEM_ART.auto}</div>` + kv('Harga', usd(it.price) + (it.unit ? ' ' + it.unit : '')) + kv('Stok', it.stock) + kv('Status', it.owned ? 'Dimiliki (permanen)' : 'Belum dimiliki') + `<p class="muted">${it.permanent ? 'Sekali beli, berlaku permanen.' : 'Bisa beli beberapa sekaligus sesuai stok. Restock tiap 24 jam.'}</p><div class="row" style="border:0;justify-content:flex-end;gap:8px">${act}</div>`)
  const b = $('bBuy')
  if (b) b.onclick = () => buyShop(it, b)
}

/* ---------- shop: petak ikon, ketuk untuk detail ---------- */
async function loadShop() {
  const { status, data } = await api('/api/shop')
  if (status !== 200) return
  lastShop = data
  $('restock').textContent = 'Restock ' + new Date(data.restockAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' WIB'
  const g = data.gear
  setBind('jimat', g.jimatLeft > 0 ? `aktif ${Math.ceil(g.jimatLeft / 60000)} mnt` : `stok ${g.jimat}`)
  setBind('jimatStok', g.jimat)
  setBind('gearList', g.autoBroken ? 'Auto rusak' : 'lengkap')
  const grid = document.createElement('div')
  grid.className = 'gshop'
  for (const it of data.items) {
    const tile = document.createElement('div')
    tile.className = 'gtile' + (it.owned ? ' owned' : '')
    tile.innerHTML = (ITEM_ART[it.id] || ITEM_ART.auto) + (it.owned ? CHECK_SVG : (it.stock > 0 ? `<span class="gbadge">${it.stock}</span>` : ''))
    tile.onclick = () => openShopItem(it)
    grid.appendChild(tile)
  }
  $('shop').innerHTML = ''
  $('shop').appendChild(grid)
}
const buyError = (e) => ({
  money: 'Uang ikan kurang.', stock: 'Stok habis, tunggu restock.', owned: 'Sudah kamu miliki.', need: 'Harus punya Pancing Premium dulu.', dailylimit: 'Batas beli harian sudah habis.', save: 'Gagal menyimpan. Coba lagi.',
}[e.error] || 'Gagal membeli. Coba lagi.')
async function buyShop(it, b) {
  b.disabled = true
  const q = $('bQty')
  const r = await api('/api/buy', { id: it.id, qty: it.permanent ? 1 : Number(q ? q.value : 1) })
  if (r.status === 200) { sfx('sell'); showMsg(`Membeli ${r.data.qty} ${r.data.name}. Sisa uang ${usd(r.data.money)}.`, 'var(--ok)') }
  else showMsg(buyError(r.data), 'var(--bad)')
  $('detail').classList.add('hidden')
  await loadState()
}

/* ---------- login dan aksi ---------- */
$('loginBtn').onclick = async () => {
  ctx()
  const r = await api('/api/login', { code: $('code').value.trim() })
  if (r.status === 200) { $('loginMsg').textContent = ''; await loadState() }
  else $('loginMsg').textContent = r.status === 429 ? 'Terlalu banyak percobaan. Tunggu 10 menit.' : 'Kode salah atau sudah kadaluarsa.'
}
$('pwBtn').onclick = async () => {
  ctx()
  const r = await api('/api/login-pw', { password: $('pw').value })
  if (r.status === 200) { $('loginMsg').textContent = ''; $('pw').value = ''; await loadState() }
  else $('loginMsg').textContent = r.status === 429 ? 'Terlalu banyak percobaan. Tunggu 10 menit.' : 'Password salah.'
}

$('castBtn').onclick = async () => {
  if (busy || Date.now() < cooldownUntil) return
  ctx()
  busy = true
  $('castBtn').disabled = true
  bobbing = 1
  sfx('cast')
  const r = await api('/api/cast', undefined, true)
  busy = false
  cooldownUntil = Date.now() + 3000
  if (r.status === 429 && r.data.error === 'limit') showMsg(`Batas harian ${r.data.max} lemparan sudah habis. Reset tiap 4 jam.`, 'var(--acc)')
  else if (r.status === 429) showMsg('Sabar, tunggu 3 detik.', 'var(--acc)')
  else if (r.status !== 200) showMsg('Gagal melempar. Coba lagi.', 'var(--bad)')
  else if (!r.data.ok) { sfx('fail'); showMsg('Ikan tidak menyambar kali ini.', 'var(--mute)') }
  else {
    const it = r.data.item
    playCatch(it)
    showMsg(`${it.name} (${it.rarity}) ${it.kg} kg, nilai ${usd(it.price)}`, 'var(--ok)')
  }
  $('castBtn').disabled = false
  bobbing = 0
  await loadState()
}

$('jimatBtn').onclick = async () => {
  const r = await api('/api/jimat', {})
  if (r.status === 200) showMsg('Jimat aktif 30 menit.', 'var(--ok)')
  else if (r.status === 409) showMsg(`Jimat masih aktif, sisa ${Math.ceil(r.data.left / 60000)} menit.`, 'var(--acc)')
  else showMsg('Stok Jimat kamu habis. Beli di shop dulu.', 'var(--bad)')
  await loadState()
}

/* ---------- auto fishing di game ---------- */
let autoOn = false
function setAuto(on) { autoOn = on; $('autoBtn').textContent = on ? 'Stop' : 'Auto' }
$('autoBtn').onclick = async () => {
  ctx()
  if (autoOn) {
    const r = await api('/api/auto/stop', {})
    setAuto(false)
    showMsg(`Auto berhenti. Total tangkapan: ${r.data.catches || 0} ikan.`, 'var(--mute)')
    return
  }
  const r = await api('/api/auto/start', {})
  if (r.status === 200) { setAuto(true); showMsg('Auto Fishing jalan. Ikan akan muncul otomatis.', 'var(--ok)') }
  else if (r.data.error === 'need') showMsg('Beli Auto Fishing dulu di shop.', 'var(--acc)')
  else if (r.data.error === 'broken') showMsg('Pancing auto kamu patah. Beli lagi di shop.', 'var(--bad)')
  else showMsg('Gagal mulai Auto. Coba lagi.', 'var(--bad)')
}
async function pollAuto() {
  const { status, data } = await api('/api/auto')
  if (status !== 200) return
  if (data.running !== autoOn) setAuto(data.running)
  for (const it of data.items || []) {
    playCatch(it)
    showMsg(`Auto: ${it.name} (${it.rarity}) ${it.kg} kg, nilai ${usd(it.price)}`, 'var(--ok)')
  }
  if (data.items && data.items.length) await loadState()
}
setInterval(pollAuto, 3000)

/* ---------- efek tangkapan: makin langka makin heboh ---------- */
const FX = {
  Common: { n: 14, col: ['#9fd9f5', '#ffffff'], flash: 0, shake: 0, ms: 0, label: '' },
  Uncommon: { n: 24, col: ['#7be495', '#d7ffe0'], flash: 0.1, shake: 0, ms: 0, label: '' },
  Rare: { n: 50, col: ['#4fc3ff', '#b8ecff', '#ffffff'], flash: 0.2, shake: 2, ms: 1400, label: 'RARE' },
  Epic: { n: 80, col: ['#b06bff', '#e0b3ff', '#ff7ad9'], flash: 0.3, shake: 4, ms: 1900, label: 'EPIC' },
  Legendary: { n: 120, col: ['#ffd84d', '#fff3b0', '#ff9d3d'], flash: 0.45, shake: 6, ms: 2600, label: 'LEGENDARY' },
  Mythic: { n: 150, col: ['#ff5f8a', '#ffd1e0', '#7ad7ff', '#c3ff7a'], flash: 0.55, shake: 8, ms: 3000, label: 'MYTHIC' },
  Secret: { n: 150, col: ['#ffd84d', '#ffffff', '#c0a6ff'], flash: 0.6, shake: 8, ms: 3200, label: 'SECRET' },
  Celestial: { n: 150, col: ['#8fb4ff', '#ffffff', '#ffe27a', '#c0a6ff'], flash: 0.7, shake: 10, ms: 3600, label: 'CELESTIAL' },
}
const fx = $('fx'), fxc = fx.getContext('2d')
let parts = [], flash = 0, shake = 0, bannerT = 0
function resizeFx() { fx.width = innerWidth; fx.height = innerHeight }
addEventListener('resize', resizeFx); resizeFx()
function playCatch(it) {
  const F = FX[it.rarity] || FX.Common
  const cx = innerWidth / 2, cy = innerHeight * 0.32
  for (let i = 0; i < F.n; i++) {
    const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * (F.n > 60 ? 9 : 5)
    parts.push({ x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, life: 1, c: F.col[i % F.col.length], r: 2 + Math.random() * 3 })
  }
  flash = F.flash; shake = F.shake
  if (BIG_RARITY.includes(it.rarity)) jumpFish(F.col)
  sfx('catch:' + it.rarity)
  if (!F.label) return
  const b = $('banner')
  b.innerHTML = ''
  const t1 = document.createElement('div'); t1.style.cssText = `font-size:24px;color:${F.col[0]}`; t1.textContent = F.label + '!'
  const t2 = document.createElement('div'); t2.style.cssText = 'font-size:14px;color:#fff;margin-top:4px'; t2.textContent = `${it.name} · ${it.kg} kg`
  b.append(t1, t2)
  b.classList.remove('hidden'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''
  clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.add('hidden'), F.ms)
}
// ikan besar loncat (pixel) untuk Legendary ke atas, lewat dari kiri ke kanan dengan cipratan air
const BIG_RARITY = ['Legendary', 'Mythic', 'Secret', 'Celestial']
let jumpers = []
const fishCache = new Map()
function fishCellsFor(col) {
  if (fishCache.has(col[0])) return fishCache.get(col[0])
  const f = fishCell(col), list = []
  for (let y = 0; y < 14; y++) for (let x = 0; x < 24; x++) { const c = f(x, y); if (c) list.push({ x, y, c }) }
  fishCache.set(col[0], list)
  return list
}
function jumpFish(col) { jumpers.push({ t0: performance.now(), ms: 2600, col, stage: 0 }) }
function waterSplash(x, y, col) {
  for (let i = 0; i < 60; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, sp = 3 + Math.random() * 7
    parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, c: col[i % col.length], r: 3 + Math.random() * 4 })
  }
}
function drawJumpers() {
  const now = performance.now(), W = fx.width, H = fx.height
  const cell = Math.max(6, Math.min(W, H) / 70), FW = 24 * cell, FH = 14 * cell
  const span = W + FW * 2, waterY = H * 0.85
  jumpers = jumpers.filter((J) => now - J.t0 < J.ms)
  for (const J of jumpers) {
    const p = (now - J.t0) / J.ms
    const x = -FW + p * span
    const y = waterY - Math.sin(Math.PI * p) * H * 0.6
    const ang = Math.atan2(-Math.cos(Math.PI * p) * Math.PI * H * 0.6, span)
    if (J.stage === 0 && p > 0.04) { J.stage = 1; waterSplash(x, waterY, J.col) }
    if (J.stage === 1 && p > 0.96) { J.stage = 2; waterSplash(x, waterY, J.col) }
    fxc.save(); fxc.translate(x, y); fxc.rotate(ang)
    for (const c of fishCellsFor(J.col)) {
      fxc.fillStyle = c.c
      fxc.fillRect(-FW / 2 + c.x * cell, -FH / 2 + c.y * cell, cell + 0.5, cell + 0.5)
    }
    fxc.restore()
  }
}
function fxFrame() {
  fxc.clearRect(0, 0, fx.width, fx.height)
  if (flash > 0) { fxc.fillStyle = `rgba(255,255,255,${flash})`; fxc.fillRect(0, 0, fx.width, fx.height); flash = Math.max(0, flash - 0.03) }
  for (const p of parts) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life -= 0.02
    fxc.globalAlpha = Math.max(0, p.life); fxc.fillStyle = p.c; fxc.fillRect(p.x, p.y, p.r, p.r)
  }
  fxc.globalAlpha = 1
  drawJumpers()
  parts = parts.filter((p) => p.life > 0)
  if (shake > 0) {
    cv.style.transform = `translate(${(Math.random() - 0.5) * shake}px, ${(Math.random() - 0.5) * shake}px)`
    shake *= 0.88
    if (shake < 0.5) { shake = 0; cv.style.transform = '' }
  }
  requestAnimationFrame(fxFrame)
}
fxFrame()

/* ---------- mulai ---------- */
// browser hanya mengizinkan suara setelah ada sentuhan pengguna: buka audio di sentuhan pertama
const unlockAudio = () => { ctx(); if (cfg.music) startMusic() }
addEventListener('pointerdown', unlockAudio)
addEventListener('keydown', unlockAudio)
document.querySelectorAll('[data-ico]').forEach((el) => { el.innerHTML = ICONS[el.dataset.ico] || '' })
paintGrid($('avatar'), 16, 16, heroCell, 1)
paintGrid($('avatarBig'), 16, 16, heroCell, 1)
paintGrid($('logoFish'), 24, 14, fishCell(['#48cae4', '#d7f6ff', '#1f6f8b']), 2)
applySettings()
loadState()
