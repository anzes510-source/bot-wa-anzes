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
  trophy: gridSvg(12, 12, (x, y) => { if (y <= 1 && x >= 2 && x <= 9) return OUT; if (x >= 1 && x <= 10 && y >= 2 && y <= 6) return (x === 1 || x === 10 || y === 6) ? OUT : (x + y) % 3 === 0 ? '#fff3a0' : '#ffc53d'; if (x >= 4 && x <= 7 && y >= 7 && y <= 8) return OUT; if (y >= 9 && x >= 3 && x <= 8) return y === 9 ? OUT : '#8a5a00'; return null }),
  book: gridSvg(12, 12, (x, y) => { if (x === 0 || x === 11 || y === 0 || y === 11) return '#2a1a0a'; if (x === 1) return '#6b3f0c'; if (x === 10 && y >= 8) return '#d9423a'; if (x >= 3 && x <= 9 && y >= 2 && y <= 9) return y % 3 === 0 ? '#c9b58a' : '#f2e4bf'; return '#8a4f1f' }),
}

/* ---------- fishdex: semua jenis ikan (sama dengan FISH_LIST di src/fishing.js) ---------- */
const FISHDEX = [
  ['Lele', 'Common', 0.3, 2.5], ['Nila', 'Common', 0.3, 2], ['Gurame', 'Common', 0.5, 4], ['Mujair', 'Common', 0.2, 1.5], ['Sepat', 'Common', 0.1, 0.6],
  ['Patin', 'Common', 0.8, 6], ['Belut', 'Common', 0.2, 1], ['Wader', 'Common', 0.05, 0.3], ['Fugu Gadi', 'Common', 0.2, 1.5],
  ['Koi', 'Uncommon', 0.5, 8], ['Tuna', 'Uncommon', 3, 40], ['Kakap Merah', 'Uncommon', 1, 12], ['Bandeng Jumbo', 'Uncommon', 1, 6], ['Baronang', 'Uncommon', 0.5, 3], ['Fih', 'Uncommon', 0.5, 4],
  ['Swordfish', 'Rare', 5, 60], ['Golden Carp', 'Rare', 2, 15], ['Barracuda', 'Rare', 4, 30], ['Arwana Emas', 'Rare', 1, 10], ['Mahi-Mahi', 'Rare', 3, 25], ['Penyu Kampas', 'Rare', 2, 15],
  ['Great White Shark', 'Epic', 80, 600], ['Giant Ray', 'Epic', 30, 300], ['Oarfish', 'Epic', 15, 120], ['Hammerhead Shark', 'Epic', 40, 250], ['Blonde Merah', 'Epic', 20, 200], ['Bari Hitam', 'Epic', 30, 250],
  ['Golden Dragon Fish', 'Legendary', 80, 350], ['Azure Marlin', 'Legendary', 60, 300], ['Crystal Narwhal', 'Legendary', 100, 400],
  ['Leviathan', 'Mythic', 100, 500], ['Celestial Whale', 'Mythic', 200, 800], ['Ikan Karbu', 'Mythic', 100, 400],
  ['Void Serpent', 'Secret', 150, 900], ['Eclipse Koi', 'Secret', 50, 200], ['Hiu Hantu Cokro', 'Secret', 50, 300],
  ['Raja Danau', 'Secret', 80, 400], ['Naga Banyu', 'Secret', 60, 350],
  ['Ikan Candra RGB', 'Celestial', 20, 150], ['Uget Boyolali', 'Celestial', 20, 150], ['Suki Suki', 'Celestial', 50, 300],
]
// gambar ikan per jenis (sprites.js), locked = bayangan untuk yang belum ditangkap
function fishArt(name, rarity, locked) {
  return gridSvg(24, 14, locked ? spriteSilhouette(name) : spriteCell(name))
}
const PER_KG = { Common: 0.02, Uncommon: 0.08, Rare: 0.25, Epic: 0.75, Legendary: 2, Mythic: 5, Secret: 15, Celestial: 35 }
const DEX_COL = {
  Common: ['#8fb8c9', '#d7f6ff', '#3a6a8a'], Uncommon: ['#7be495', '#e0ffe8', '#2a7a4a'], Rare: ['#4fc3ff', '#d6f3ff', '#1f5f8a'], Epic: ['#b06bff', '#ecd6ff', '#5a2a8a'],
  Legendary: ['#ffb84d', '#fff3b0', '#b34a00'], Mythic: ['#ff5f8a', '#ffd1e0', '#8a1f4a'], Secret: ['#ffd84d', '#ffffff', '#8a6a00'], Celestial: ['#8fb4ff', '#ffffff', '#3a2a8a'],
}
const SILHOUETTE = ['#16203a', '#16203a', '#16203a']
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
const OWN_BADGE = '<span class="gown">OWNED</span>'

/* ---------- audio: musik chiptune dibuat di browser, tanpa file ---------- */
let actx = null, master = null, analyser = null, sfxBus = null, bgmSrc = null
const bgm = document.getElementById('bgm')
function ctx() {
  if (!actx) {
    actx = new (window.AudioContext || window.webkitAudioContext)()
    master = actx.createGain(); master.connect(actx.destination)
    analyser = actx.createAnalyser(); analyser.fftSize = 64; master.connect(analyser)
    sfxBus = actx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(actx.destination)
    if (bgm) { bgmSrc = actx.createMediaElementSource(bgm); bgmSrc.connect(master) }
  }
  if (actx.state === 'suspended') actx.resume()
  syncMusicVolume()
  return actx
}
function syncMusicVolume() {
  if (!bgm) return
  bgm.volume = Math.min(1, Math.max(0, (cfg.music ? cfg.vol : 0) / 100))
  master && (master.gain.value = 1)
}
function tone(freq, t, dur, type, vol, dest) {
  const o = actx.createOscillator(), g = actx.createGain()
  o.type = type; o.frequency.value = freq
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + 0.02)
}
function startMusic() {
  if (!cfg.music || !bgm) return
  ctx()
  syncMusicVolume()
  if (bgm.paused) bgm.play().catch(() => {}) // browser bisa menolak sebelum ada sentuhan
}
function stopMusic() { if (bgm) bgm.pause() }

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
// suasana tempat (ombak, angin, burung) dihapus: backsound memakai file game/assets/audio/backsound.mp3.

/* ---------- pengaturan ---------- */
function applySettings() {
  $('musicOn').checked = cfg.music; $('vol').value = cfg.vol; $('sfxOn').checked = cfg.sfx
  if (cfg.music && !$('game').classList.contains('hidden')) startMusic()
  if (!cfg.music) stopMusic()
  $('musicToggle').textContent = cfg.music ? 'Nyala' : 'Mati'
  $('trackInfo').textContent = cfg.music ? 'Backsound desa (mp3)' : 'Musik mati'
}
$('gearBtn').onclick = () => { $('settings').classList.remove('hidden'); ctx() }
$('closeSet').onclick = () => $('settings').classList.add('hidden')
$('nameSave').onclick = async () => {
  const r = await api('/api/name', { name: $('nameIn').value })
  if (r.status === 200) {
    $('nameIn').value = r.data.name
    $('nameMsg').textContent = 'Nama tersimpan.'
    pollRank()
  } else {
    $('nameMsg').textContent = r.data.error === 'length' ? 'Nama harus 2-20 karakter.' : 'Gagal menyimpan nama.'
  }
}
$('logoutBtn').onclick = async () => {
  await api('/api/logout', {})
  if (rankSrc) { rankSrc.close(); rankSrc = null }
  if (rankTimer) { clearInterval(rankTimer); rankTimer = null }
  rankData = null
  $('settings').classList.add('hidden')
  $('loginMsg').textContent = 'Kamu sudah keluar.'
  await loadState()
}
$('settings').onclick = (e) => { if (e.target.id === 'settings') $('settings').classList.add('hidden') }
$('musicOn').onchange = (e) => { cfg.music = e.target.checked; saveCfg(); applySettings(); if (cfg.music) startMusic() }
$('vol').oninput = (e) => { cfg.vol = Number(e.target.value); saveCfg(); applySettings() }
$('sfxOn').onchange = (e) => { cfg.sfx = e.target.checked; saveCfg() }
// ukuran peta: dibaca world.js saat halaman dimuat, jadi ganti = muat ulang
const mapSel = $('mapSize')
mapSel.value = localStorage.getItem('mp-map') || 'kecil'
mapSel.onchange = () => {
  localStorage.setItem('mp-map', mapSel.value)
  showMsg(`Ukuran peta: ${mapSel.options[mapSel.selectedIndex].text}. Memuat ulang…`, 'var(--acc)')
  setTimeout(() => location.reload(), 400)
}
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

/* ---------- scene #scene lama dihapus: memancing dan suasana hanya di dunia (world.js) ---------- */
function sceneSplash() {}

/* ---------- papan peringkat: data dari /api/leaderboard/stream (real-time), cadangan polling ---------- */
let rankData = null, rankSrc = null, rankTimer = null
// Avatar pixel dari ID pemain (simetris 4 kolom), tiap pemain punya pola dan warna sendiri
function avatarSvg(id) {
  const bits = parseInt(String(id).slice(0, 8), 16) >>> 0
  const hue = bits % 360
  const on = (x, y) => ((bits >>> ((x < 4 ? x : 7 - x) * 8 + y)) & 1) === 1
  return gridSvg(8, 8, (x, y) => (on(x, y) ? `hsl(${hue} 70% 55%)` : null))
}
function rankCard(r, isMe) {
  const pct = Math.round((r.progress || 0) * 100)
  const best = r.best ? `<span class="rk-best rar-${esc(r.best.rarity)}">${esc(r.best.name)}</span>` : '<span class="muted">belum ada ikan</span>'
  const cls = 'rk-card' + (isMe ? ' me' : '') + (r.rank <= 3 ? ' top t' + r.rank : '')
  return `<div class="${cls}"><div class="rk-pos">${r.rank}</div><div class="rk-av">${avatarSvg(r.id)}</div>`
    + `<div class="rk-body"><div class="rk-top"><b class="rk-name">${esc(r.name)}${isMe ? ' <i>(kamu)</i>' : ''}</b><span class="rk-lv">Lv ${r.level}</span></div>`
    + `<div class="rk-xp"><div style="width:${pct}%"></div></div>`
    + `<div class="rk-stat"><span>XP ${r.xp}</span><span>${r.species} jenis</span><span>${r.kg} kg</span><span>${usd(r.money)}</span></div>`
    + `<div class="rk-bestrow">${best}</div></div></div>`
}
function renderRank() {
  const d = rankData
  if (!d) { $('rankList').innerHTML = '<p class="muted">Memuat papan peringkat...</p>'; return }
  setBind('rankShort', d.me ? `#${d.me.rank} dari ${d.total}` : `${d.total} pemain`)
  $('rankInfo').textContent = `${d.total} pemancing · update otomatis`
  $('rankMe').innerHTML = d.me ? `<div class="rk-label">Posisi kamu</div>${rankCard(d.me, true)}` : '<p class="muted">Kamu belum punya progres. Lempar pancing dulu!</p>'
  $('rankList').innerHTML = d.rows.length ? d.rows.map((r) => rankCard(r, !!d.me && d.me.id === r.id)).join('') : '<p class="muted">Belum ada pemancing.</p>'
}
function setRank(d) { rankData = d; renderRank() }
async function pollRank() {
  const r = await api('/api/leaderboard')
  if (r.status === 200) setRank(r.data)
}
function startRank() {
  if (rankSrc || !window.EventSource) return
  rankSrc = new EventSource('/api/leaderboard/stream')
  rankSrc.addEventListener('board', (e) => setRank(JSON.parse(e.data)))
  rankTimer ??= setInterval(pollRank, 20000) // cadangan kalau stream tertahan proxy
  pollRank()
}

/* ---------- navigasi layar ---------- */
function go(name) {
  const w = $('wipe'); w.classList.remove('run'); void w.offsetWidth; w.classList.add('run')
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.dataset.screen === name))
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === name || (name === 'rank' && b.dataset.tab === 'profil')))
  if (name === 'dex') renderDex()
  if (name === 'rank') renderRank()
}
document.querySelectorAll('[data-tab]').forEach((el) => { el.onclick = () => go(el.dataset.tab) })

/* ---------- toko hanya di dalam dunia ---------- */
function openWorldShop(open) {
  const panel = $('worldShop')
  panel.classList.toggle('hidden', !open)
  if (open) { loadShop(); $('closeShop').focus() }
}
$('closeShop').onclick = () => openWorldShop(false)
$('worldSet').onclick = () => { $('settings').classList.remove('hidden'); ctx() }
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('worldShop').classList.contains('hidden')) openWorldShop(false)
})

/* ---------- status pemain ---------- */
async function loadState() {
  const { status, data } = await api('/api/state')
  if (status === 401) {
    $('login').classList.remove('hidden'); $('game').classList.add('hidden'); stopMusic(); return false
  }
  $('login').classList.add('hidden')
  $('game').classList.remove('hidden')
  startMusic()
  lastState = data
  $('nameIn').value = data.name || ''
  setBind('money', usd(data.money))
  setBind('level', 'Lv ' + data.level)
  setBind('bait', `${data.gear.bait} / ${data.gear.super}`)
  setBind('event', data.event.active ? 'AKTIF' : 'belum')
  $('xpFill').style.width = Math.floor((data.levelProgress || 0) * 100) + '%'
  $('xpTxt').textContent = data.levelProgress >= 1 ? 'Level maksimal' : `Total ${data.levelTotal} ikan · level ${data.level + 1} butuh ${data.levelNext - data.levelTotal} ikan lagi`
  loadShop()
  renderBag(data.groups)
  renderDex()
  renderAch()
  startRank()
  return true
}

// Tas: kartu ikan per jenis, data sama dengan inventory (groups)
function renderBag(groups) {
  const inv = $('inv')
  inv.innerHTML = ''
  let total = 0, kg = 0
  for (const g of groups) { total += g.count; kg += g.kg }
  $('bagKinds').textContent = groups.length
  $('bagTotal').textContent = total
  $('bagKg').textContent = (Math.round(kg * 10) / 10) + ' kg'
  if (!groups.length) { inv.innerHTML = '<p class="muted bag-empty">Belum ada ikan. Lempar dulu!</p>'; return }
  for (const g of groups) {
    const card = document.createElement('div')
    card.className = 'fcard rar-' + g.rarity
    card.innerHTML = `<span class="fcnt">x${g.count}</span><div class="fart">${fishArt(g.name, g.rarity, false)}</div><div class="fname">${esc(g.name)}</div><div class="frar">${esc(g.rarity)}</div>`
    card.onclick = () => openInv(g)
    inv.appendChild(card)
  }
}

// Pencapaian: dihitung dari state pemain yang sudah ada (tanpa simpan di server)
const ACHIEVEMENTS = [
  { name: 'Umpan Pertama', desc: 'Tangkap 1 ikan', ok: (d) => d.total >= 1 },
  { name: 'Tangan Terampil', desc: 'Tangkap 25 ikan', ok: (d) => d.total >= 25 },
  { name: 'Juragan Ikan', desc: 'Tangkap 100 ikan', ok: (d) => d.total >= 100 },
  { name: 'Berat 50 Kg', desc: 'Kumpulkan 50 kg ikan', ok: (d) => d.kg >= 50 },
  { name: 'Penjelajah Dex', desc: 'Temukan 50% fishdex', ok: (d) => d.found * 2 >= FISHDEX.length },
  { name: 'Kolektor Lengkap', desc: 'Temukan semua ikan', ok: (d) => d.found >= FISHDEX.length },
  { name: 'Pemburu Langka', desc: 'Dapat ikan Legendary ke atas', ok: (d) => d.rare },
  { name: 'Level 5', desc: 'Capai level 5', ok: (d) => d.level >= 5 },
]
function renderAch() {
  const s = lastState
  if (!s) return
  const groups = s.groups || []
  const d = {
    total: s.levelTotal || 0,
    level: s.level || 1,
    kg: groups.reduce((a, g) => a + g.kg, 0),
    found: FISHDEX.filter((f) => groups.some((g) => g.name === f[0])).length,
    rare: groups.some((g) => ['Legendary', 'Mythic', 'Secret', 'Celestial'].includes(g.rarity)),
  }
  const done = ACHIEVEMENTS.filter((a) => a.ok(d)).length
  $('achCount').textContent = `${done} / ${ACHIEVEMENTS.length}`
  $('achList').innerHTML = ACHIEVEMENTS.map((a) => {
    const ok = a.ok(d)
    return `<div class="ach${ok ? ' done' : ''}"><b>${esc(a.name)}</b><span>${esc(a.desc)}</span><i>${ok ? '✓ tercapai' : 'belum'}</i></div>`
  }).join('')
}

// Fishdex: ikan yang sudah pernah ditangkap berwarna, yang belum jadi bayangan
function renderDex() {
  const have = new Map((lastState?.groups || []).map((g) => [g.name, g]))
  const found = FISHDEX.filter((f) => have.has(f[0])).length
  $('dexCount').textContent = `${found} / ${FISHDEX.length} ditemukan`
  $('dexBar').style.width = Math.round(found / FISHDEX.length * 100) + '%'
  setBind('dexShort', `${found}/${FISHDEX.length}`)
  const grid = $('dexGrid')
  grid.innerHTML = ''
  for (const f of FISHDEX) {
    const [name, rarity] = f
    const g = have.get(name)
    const tile = document.createElement('div')
    tile.className = `dex-tile rar-${rarity}` + (g ? '' : ' locked')
    tile.innerHTML = `<div class="dex-art">${fishArt(name, rarity, !g)}</div><div class="dex-name">${g ? esc(name) : '???'}</div><div class="dex-rar">${esc(rarity)}${g ? ' · x' + g.count : ''}</div>`
    tile.onclick = () => openDexItem(f, g)
    grid.appendChild(tile)
  }
}
function openDexItem([name, rarity, min, max], g) {
  const art = `<div class="dexbig">${fishArt(name, rarity, !g)}</div>`
  if (!g) return openDetail('???', art + kv('Rarity', rarity) + '<p class="muted">Belum pernah kamu tangkap. Terus mancing!</p>')
  openDetail(name, art + kv('Rarity', rarity) + kv('Jumlah', g.count + ' ekor') + kv('Total berat', g.kg + ' kg') + kv('Berat', min + ' – ' + max + ' kg') + kv('Harga', usd(PER_KG[rarity]) + ' per kg'))
}

let toastT = 0, msgT = 0
function showMsg(text, color) {
  // sudah tidak ada kotak pesan di tab Mancing; pakai notifikasi bawah layar dan balon dunia
  const t = $('toast')
  t.textContent = text
  t.style.color = color || 'var(--txt)'
  t.style.display = 'block'
  clearTimeout(toastT)
  toastT = setTimeout(() => { t.style.display = 'none' }, 2600)
  if (window.MPW?.isOn()) window.MPW.say(text, color || 'var(--txt)')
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
  openDetail(g.name, kv('Rarity', g.rarity) + kv('Jumlah', g.count + ' ekor') + kv('Total berat', Math.round(g.kg * 10) / 10 + ' kg') + kv('Rata-rata', Math.round(g.kg / g.count * 10) / 10 + ' kg')
    + `<div class="sellRow"><input id="sellQty" type="number" min="1" max="${g.count}" value="1"><button id="sellBtn" class="btn">Jual</button></div>`)
  $('sellBtn').onclick = async () => {
    const b = $('sellBtn')
    b.disabled = true
    const r = await api('/api/sell', { name: g.name, qty: Number($('sellQty').value) })
    $('detail').classList.add('hidden')
    if (r.status === 200) { sfx('sell'); showMsg(`Terjual ${r.data.count} ekor ${r.data.name}. Dapat ${usd(r.data.total)}.`, 'var(--ok)') }
    else showMsg('Gagal jual. Jumlah ikan kamu kurang atau coba lagi.', 'var(--bad)')
    await loadState()
  }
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
    tile.className = 'gtile' + (it.owned ? ' owned' : '') + (it.rarity ? ' rar-' + it.rarity : '')
    tile.innerHTML = (ITEM_ART[it.id] || ITEM_ART.auto) + (it.owned ? OWN_BADGE : (it.stock > 0 ? `<span class="gbadge">${it.stock}</span>` : ''))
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
async function doAuth(path) {
  ctx()
  const r = await api(path, { username: $('user').value.trim().toLowerCase(), password: $('pass').value })
  if (r.status === 200) { $('loginMsg').textContent = ''; $('pass').value = ''; await loadState(); return }
  const msg = {
    429: 'Terlalu banyak percobaan. Tunggu 10 menit.',
    409: 'Username sudah dipakai.',
    400: 'Username 3-16 huruf, angka atau _. Sandi minimal 6 karakter.',
    401: 'Username atau sandi salah.',
  }
  $('loginMsg').textContent = msg[r.status] || 'Gagal. Coba lagi.'
}
$('loginBtn').onclick = () => doAuth('/api/login')
$('regBtn').onclick = () => doAuth('/api/register')

$('jimatBtn').onclick = async () => {
  const r = await api('/api/jimat', {})
  if (r.status === 200) showMsg('Jimat aktif 30 menit.', 'var(--ok)')
  else if (r.status === 409) showMsg(`Jimat masih aktif, sisa ${Math.ceil(r.data.left / 60000)} menit.`, 'var(--acc)')
  else showMsg('Stok Jimat kamu habis. Beli di shop dulu.', 'var(--bad)')
  await loadState()
}

/* ---------- auto fishing di game ---------- */
let autoOn = false
async function autoRequest(path, body) {
  window.AutoSync.changed()
  try { return await api(path, body) }
  finally { window.AutoSync.changed() }
}
function setAuto(on) { autoOn = on }
async function pollAuto() {
  const ticket = window.AutoSync.ticket()
  const { status, data } = await api('/api/auto')
  if (status !== 200 || !window.AutoSync.accept(ticket)) return
  if (data.running !== autoOn) setAuto(data.running)
  window.dispatchEvent(new CustomEvent('world-auto', { detail: data }))
  for (const it of data.items || []) {
    playCatch(it)
    showMsg(`Auto: ${it.name} (${it.rarity}) ${it.kg} kg, nilai ${usd(it.price)}`, 'var(--ok)')
    if (window.MPW?.isOn()) window.MPW.say(`Auto: ${it.name} (${it.rarity}) ${it.kg} kg`, 'var(--ok)')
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
  sceneSplash()
  if (BIG_RARITY.includes(it.rarity)) jumpFish(F.col, it.name)
  sfx('catch:' + it.rarity)
  if (!F.label) return
  const b = $('banner')
  b.innerHTML = ''
  const art = document.createElement('div'); art.style.cssText = 'width:96px;margin:0 auto 6px'; art.innerHTML = fishArt(it.name, it.rarity, false)
  const t1 = document.createElement('div'); t1.style.cssText = `font-size:24px;color:${F.col[0]}`; t1.textContent = F.label + '!'
  const t2 = document.createElement('div'); t2.style.cssText = 'font-size:14px;color:#fff;margin-top:4px'; t2.textContent = `${it.name} · ${it.kg} kg`
  b.append(art, t1, t2)
  b.classList.remove('hidden'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''
  clearTimeout(bannerT); bannerT = setTimeout(() => b.classList.add('hidden'), F.ms)
}
// ikan besar loncat (pixel) untuk Legendary ke atas, lewat dari kiri ke kanan dengan cipratan air
const BIG_RARITY = ['Legendary', 'Mythic', 'Secret', 'Celestial']
let jumpers = []
const fishCache = new Map()
function fishCellsFor(name) {
  if (fishCache.has(name)) return fishCache.get(name)
  const f = spriteCell(name), list = []
  for (let y = 0; y < 14; y++) for (let x = 0; x < 24; x++) { const c = f(x, y); if (c) list.push({ x, y, c }) }
  fishCache.set(name, list)
  return list
}
function jumpFish(col, name) { jumpers.push({ t0: performance.now(), ms: 2600, col, name, stage: 0 }) }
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
    for (const c of fishCellsFor(J.name)) {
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
    const host = document.querySelector('.world-wrap')
    if (host) host.style.transform = `translate(${(Math.random() - 0.5) * shake}px, ${(Math.random() - 0.5) * shake}px)`
    shake *= 0.88
    if (shake < 0.5) { shake = 0; if (host) host.style.transform = '' }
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
