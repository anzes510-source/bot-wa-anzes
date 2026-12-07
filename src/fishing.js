// Sistem mancing: rarity ikan, berat acak, harga jual, cooldown per user, koleksi permanen di src/fishing.json.
// Uang ikan disimpan per user di file ini (belum ada sistem saldo lain di project).
import { readFile, rename, writeFile } from 'node:fs/promises'
import { EventEmitter } from 'node:events'
import { fileURLToPath } from 'node:url'
import { bare } from './config.js'
import { BOOST, JIMAT_MS, RESTOCK_MS, SHOP, STOCK_START } from './shop.js'
import { auraKinds } from './aura.js'
import { fmtRate, fmtUsd, OLD_RATE_IDR, round2 } from './money.js'
import { validHabitat, worldWeather, chooseHabitatFish } from './fishing-world.js'

// FISHING_DATA_FILE hanya dipakai untuk tes (data salinan). Di bot biasa memakai src/fishing.json.
const file = process.env.FISHING_DATA_FILE || fileURLToPath(new URL('./fishing.json', import.meta.url))
const COOLDOWN_MS = 3000
const DAILY_CAST_LIMIT = 300 // maks lemparan !fish manual per member per periode reset (4 jam, WIB). Auto Fishing tidak dihitung di sini
const RESET_HOURS = 4 // batas harian di-reset tiap 4 jam
const DAILY_BUY_LIMIT = { umpan: 20, super: 10, jimat: 5 } // maks pembelian item habis-pakai per member per hari (WIB)
const todayWib = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
// Nomor periode reset (blok 4 jam, WIB = UTC+7 tanpa DST)
const periodWib = (now = Date.now()) => Math.floor((now + 7 * 3600000) / (RESET_HOURS * 3600000))
// Hitungan batas per member, otomatis di-reset tiap 4 jam (WIB)
function dailyOf(entry) {
  const today = `p${periodWib()}`
  if (entry.daily?.day !== today) entry.daily = { day: today, casts: 0, buys: {} }
  return entry.daily
}
const SCALE = 10000 // peluang dalam satuan 1/10000

// Gagal 20% (2000). Sisanya 80% dibagi rarity: Common 40%, Uncommon 20%, Rare 11,2%, Epic 5,6%, Legendary 0,6%, Mythic 0,15%, Secret 0,02%, Celestial 0,01%.
const FAIL_CHANCE = 2000
export const RARITIES = [
  { name: 'Common', emoji: '🐟', chance: 4000 },
  { name: 'Uncommon', emoji: '🐠', chance: 2000 },
  { name: 'Rare', emoji: '🐡', chance: 1120 },
  { name: 'Epic', emoji: '🦈', chance: 560 },
  { name: 'Legendary', emoji: '🐉', chance: 60 },
  { name: 'Mythic', emoji: '🌌', chance: 15 },
  { name: 'Secret', emoji: '👑', chance: 2 },
  { name: 'Celestial', emoji: '🌠', chance: 1 },
]

// [nama, rarity, berat min kg, berat max kg, kolom lama harga (Rp), tidak dipakai lagi]
// Harga per kg ikut rarity (PER_KG), dalam Dollar.
const FISH_LIST = [
  ['Lele', 'Common', 0.3, 2.5, 600],
  ['Nila', 'Common', 0.3, 2, 700],
  ['Gurame', 'Common', 0.5, 4, 800],
  ['Mujair', 'Common', 0.2, 1.5, 500],
  ['Sepat', 'Common', 0.1, 0.6, 550],
  ['Patin', 'Common', 0.8, 6, 650],
  ['Belut', 'Common', 0.2, 1, 900],
  ['Wader', 'Common', 0.05, 0.3, 400],
  ['Fugu Gadi', 'Common', 0.2, 1.5, 300],
  ['Koi', 'Uncommon', 0.5, 8, 2500],
  ['Tuna', 'Uncommon', 3, 40, 2000],
  ['Kakap Merah', 'Uncommon', 1, 12, 2200],
  ['Bandeng Jumbo', 'Uncommon', 1, 6, 1800],
  ['Baronang', 'Uncommon', 0.5, 3, 2100],
  ['Fih', 'Uncommon', 0.5, 4, 2000],
  ['Swordfish', 'Rare', 5, 60, 6000],
  ['Golden Carp', 'Rare', 2, 15, 7000],
  ['Barracuda', 'Rare', 4, 30, 4500],
  ['Arwana Emas', 'Rare', 1, 10, 9000],
  ['Mahi-Mahi', 'Rare', 3, 25, 5500],
  ['Penyu Kampas', 'Rare', 2, 15, 7000],
  ['Great White Shark', 'Epic', 80, 600, 15000],
  ['Giant Ray', 'Epic', 30, 300, 12000],
  ['Oarfish', 'Epic', 15, 120, 13000],
  ['Hammerhead Shark', 'Epic', 40, 250, 15000],
  ['Blonde Merah', 'Epic', 20, 200, 13000],
  ['Bari Hitam', 'Epic', 30, 250, 14000],
  ['Golden Dragon Fish', 'Legendary', 80, 350, 40000],
  ['Azure Marlin', 'Legendary', 60, 300, 35000],
  ['Crystal Narwhal', 'Legendary', 100, 400, 45000],
  ['Leviathan', 'Mythic', 100, 500, 80000],
  ['Celestial Whale', 'Mythic', 200, 800, 75000],
  ['Ikan Karbu', 'Mythic', 100, 400, 60000],
  ['Void Serpent', 'Secret', 150, 900, 2000000],
  ['Eclipse Koi', 'Secret', 50, 200, 1500000],
  ['Hiu Hantu Cokro', 'Secret', 50, 300, 2000000],
  ['Raja Danau', 'Secret', 80, 400, 2000000],
  ['Naga Banyu', 'Secret', 60, 350, 2000000],
  ['Ikan Candra RGB', 'Celestial', 20, 150, 5000000],
  ['Uget Boyolali', 'Celestial', 20, 150, 5000000],
  ['Suki Suki', 'Celestial', 50, 300, 5000000],
]
// Harga jual per KG (Dollar). Semua ikan dalam satu rarity harganya sama.
export const PER_KG = { Common: 0.02, Uncommon: 0.08, Rare: 0.25, Epic: 0.75, Legendary: 2, Mythic: 5, Secret: 15, Celestial: 35 }
export const FISH = FISH_LIST.map(([name, rarity, min, max]) => ({ name, rarity, min, max, perKg: PER_KG[rarity] }))
// Nilai jual satu tangkapan (angka asli, belum dibulatkan)
export const fishValue = (c) => c.kg * (PER_KG[c.rarity] ?? 0)
const RARITY_INDEX = Object.fromEntries(RARITIES.map((r, i) => [r.name, i]))
const rarityOf = (name) => RARITIES.find((r) => r.name === name)

// Uang dalam Dollar. Migrasi Rupiah -> Dollar dijalankan sekali. Penandanya ada di key __meta.economy di fishing.json, jadi tidak terulang setelah restart.
export const USD_MARK = 'usd-v1'
// Saldo lama (Rupiah) dibagi kurs 10.000 lalu dibulatkan ke bawah. Mengubah objek di tempat. Kembalian true kalau migrasi dilakukan.
export function migrateToUsd(obj) {
  if (obj.__meta?.economy === USD_MARK) return false
  for (const [key, e] of Object.entries(obj)) {
    if (key.startsWith('__') || !e || typeof e !== 'object') continue
    if (typeof e.money === 'number') e.money = Math.floor(e.money / OLD_RATE_IDR)
  }
  obj.__meta = { ...(obj.__meta || {}), economy: USD_MARK, rate: OLD_RATE_IDR, migratedAt: new Date().toISOString() }
  return true
}

let data = null
let loading = null
async function load() {
  if (data) return data
  loading ??= readAndMigrate().catch((err) => {
    loading = null
    throw err
  })
  return loading
}
async function readAndMigrate() {
  let raw = null
  try {
    raw = await readFile(file, 'utf8')
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
  }
  // File rusak tidak ditimpa (lempar error), supaya data tidak hilang
  const obj = raw ? JSON.parse(raw) : {}
  if (obj.__meta?.economy !== USD_MARK) {
    if (raw) await writeFile(`${file}.sebelum-usd-${Date.now()}.bak`, raw, { flag: 'wx' }) // backup sebelum migrasi
    migrateToUsd(obj)
    data = obj
    await save()
    console.log('[EKONOMI] Migrasi saldo Rupiah -> Dollar selesai (kurs Rp10.000 = $1).')
  }
  data = obj
  return data
}
// Penulisan antre satu per satu dan atomik (tulis ke .tmp lalu ganti), supaya file tidak rusak saat dua perintah menyimpan bersamaan
let saveChain = Promise.resolve()
// Setiap data berhasil disimpan, event 'change' dikirim. Dipakai papan peringkat real-time di game/ (game-api.js)
export const dataEvents = new EventEmitter()
dataEvents.setMaxListeners(0)
function save() {
  const run = saveChain.then(async () => {
    const tmp = `${file}.tmp`
    await writeFile(tmp, JSON.stringify(data, null, 2))
    await rename(tmp, file)
    dataEvents.emit('change')
  })
  saveChain = run.catch(() => {})
  return run
}
// Perlengkapan per user (Pancing Premium, Auto Fishing, Umpan Gacor, Jimat). Disimpan di entry yang sama dengan uang dan ikan.
const newGear = () => ({ premium: false, auto: false, autoBroken: false, legend: false, bait: 0, super: 0, jimat: 0, jimatUntil: 0 })
const entryOf = (key) => {
  data[key] ??= { money: 0, catches: [] }
  data[key].gear ??= newGear()
  return data[key]
}

// Stok toko (satu untuk semua member) disimpan di key __shop. Key ini tidak berawalan chatJid, jadi tidak ikut leaderboard.
// Semua stok kembali ke STOCK_START setiap RESTOCK_MS. Kembalian true kalau data stok baru dibuat atau di-restock (perlu save).
function refreshStock(now = Date.now()) {
  const created = !data.__shop
  data.__shop ??= { restockAt: now + RESTOCK_MS, stock: { ...STOCK_START } }
  const s = data.__shop
  // Item baru di shop: isi stok awalnya kalau belum ada di data lama
  let patched = false
  for (const k of Object.keys(STOCK_START)) if (s.stock[k] === undefined) { s.stock[k] = STOCK_START[k]; patched = true }
  if (now < s.restockAt) return created || patched
  const steps = Math.floor((now - s.restockAt) / RESTOCK_MS) + 1
  s.restockAt += steps * RESTOCK_MS
  s.stock = { ...STOCK_START }
  return true
}

const cooldowns = new Map()
let seq = 0
const newId = () => (Date.now().toString(36) + (seq++).toString(36)).toUpperCase()

// Bonus dari perlengkapan aktif: pengali untuk rarity Uncommon ke atas, plus Jimat untuk Rare ke atas
// Item level dipakai otomatis: level L = L item, tiap item menambah rate. Di luar batas maxMult, jadi tidak tertutup cap.
export const LEVEL_MAX = 50
export const LEVEL_BONUS = 0.008
export function boostOf(gear, now = Date.now(), level = 1) {
  let mult = 1
  if (gear.super > 0) mult += BOOST.super
  else if (gear.bait > 0) mult += BOOST.umpan
  if (gear.legend) mult += BOOST.legend
  if (gear.premium) mult += BOOST.premium
  return { mult: Math.min(mult, BOOST.maxMult) + level * LEVEL_BONUS, jimat: gear.jimatUntil > now }
}

// Tabel peluang rarity (satuan 1/10000). Gagal tetap 20%. Common menyerap selisihnya, jadi total tetap sama.
function rarityTable(boost) {
  const table = RARITIES.map((r, i) => {
    if (i === 0) return 0
    let w = r.chance * boost.mult
    if (boost.jimat && i >= RARITY_INDEX.Rare) w *= BOOST.jimat
    return w
  })
  table[0] = SCALE - FAIL_CHANCE - table.reduce((s, w) => s + w, 0)
  return table
}

function pickRarity(boost) {
  const table = rarityTable(boost)
  let roll = Math.random() * SCALE
  if (roll < FAIL_CHANCE) return null
  roll -= FAIL_CHANCE
  for (let i = 0; i < RARITIES.length; i++) {
    if (roll < table[i]) return RARITIES[i]
    roll -= table[i]
  }
  return RARITIES[0]
}

// Satu kali mancing = paling banyak satu tangkapan. Cooldown diset sebelum acak, jadi spam tidak bisa dobel reward.
// Umpan Gacor dipakai 1 tiap lemparan (berhasil atau gagal). Kalau umpan habis, rate kembali normal.
export async function fish(key, name, { limited = false, habitat } = {}) {
  if (habitat !== undefined && !validHabitat(habitat)) throw new Error('habitat tidak dikenal')
  const now = Date.now()
  if (now - (cooldowns.get(key) || 0) < COOLDOWN_MS) return { cooldown: true }
  cooldowns.set(key, now)

  await load()
  const entry = entryOf(key)
  const daily = dailyOf(entry)
  if (limited && daily.casts >= DAILY_CAST_LIMIT) return { limit: true, max: DAILY_CAST_LIMIT }
  daily.casts += 1
  const boost = boostOf(entry.gear, now, levelInfo(caughtOf(entry)).level)
  const superUsed = entry.gear.super > 0
  if (superUsed) entry.gear.super -= 1
  const baitUsed = !superUsed && entry.gear.bait > 0
  if (baitUsed) entry.gear.bait -= 1

  let rarity = pickRarity(boost)
  if (!rarity) {
    await save()
    return { ok: false, baitUsed, bait: entry.gear.bait, superUsed, super: entry.gear.super }
  }
  // Suki Suki: selama spawn aktif, tiap tangkapan berhasil punya peluang eventChance dapat Suki Suki
  const sp = spawnInfo(now)
  const claimed = sp.active && data.__event?.period !== sp.period && Math.random() < eventChance(boost.mult)
  if (claimed) {
    rarity = rarityOf('Celestial')
    data.__event = { period: sp.period, by: key, at: now }
  }
  const pool = claimed
    ? FISH.filter((f) => f.name === EVENT_FISH)
    : FISH.filter((f) => f.rarity === rarity.name && f.name !== EVENT_FISH)
  const weather = habitat ? worldWeather(now).id : null
  const f = habitat && !claimed
    ? chooseHabitatFish(pool, habitat, weather)
    : pool[Math.floor(Math.random() * pool.length)]
  if (!f) {
    await save()
    return { ok: false, baitUsed, bait: entry.gear.bait, superUsed, super: entry.gear.super }
  }
  const kg = Math.round((f.min + Math.random() * (f.max - f.min)) * 10) / 10
  const item = { id: newId(), name: f.name, rarity: f.rarity, kg, price: kg * f.perKg, at: now }
  if (habitat) { item.habitat = habitat; item.weather = weather }

  entry.caught = (entry.caught ?? entry.catches.length) + 1
  entry.catches.push(item)
  if (name) entry.name = name
  await save()
  return { ok: true, item, emoji: rarity.emoji, boost, baitUsed, bait: entry.gear.bait, superUsed, super: entry.gear.super }
}

// Pancing Auto Fishing patah: kepemilikan Auto Fishing dicabut, user harus beli lagi di shop. Ikan yang sudah ada tidak dihapus.
export async function breakAutoRod(key) {
  await load()
  const entry = entryOf(key)
  if (!entry.gear.auto) return false
  entry.gear.auto = false
  entry.gear.autoBroken = true // tetap tercatat sampai member beli Auto Fishing lagi
  await save()
  return true
}

// Ikan event Suki Suki (Celestial): muncul di awal tiap periode SPAWN_HOURS (WIB) selama SPAWN_MS. Tidak ikut pool acak.
export const EVENT_FISH = 'Suki Suki'
export const SPAWN_MS = 30 * 60000
export const SPAWN_HOURS = 3
// Peluang Suki Suki per tangkapan berhasil saat spawn: dasar 0,1%, naik 0,2 per 1 mult di atas 1 (mult 1,45 ≈ 9,1%).
// Maksimal 1 Suki Suki per periode spawn di seluruh grup (data.__event).
export const EVENT_BASE = 0.001
export const eventChance = (mult) => Math.min(0.5, EVENT_BASE + Math.max(0, mult - 1) * 0.2)
export function spawnInfo(now = Date.now()) {
  const period = Math.floor((now + 7 * 3600000) / (SPAWN_HOURS * 3600000))
  const start = period * SPAWN_HOURS * 3600000 - 7 * 3600000
  return { period, start, endsAt: start + SPAWN_MS, active: now - start < SPAWN_MS }
}

// Level memancing: total ikan yang pernah ditangkap (entry.caught, tidak berkurang saat ikan dijual). Level L butuh 5*L*(L-1) ikan.
const caughtOf = (e) => e.caught ?? (e.catches || []).length
export function levelInfo(total) {
  let level = 1
  while (level < LEVEL_MAX && 5 * (level + 1) * level <= total) level++
  const cur = 5 * level * (level - 1)
  if (level >= LEVEL_MAX) return { level, total, cur, next: cur, progress: 1, max: true }
  const next = 5 * (level + 1) * level
  return { level, total, cur, next, progress: (total - cur) / (next - cur), max: false }
}

export async function levelText(key) {
  await load()
  const info = levelInfo(caughtOf(data[key] || { catches: [] }))
  const filled = Math.round(info.progress * 10)
  const bar = '█'.repeat(filled) + '░'.repeat(10 - filled)
  return ['🎖 *FISHING LEVEL*', `Level: ${info.level}`, `Total ikan ditangkap: ${info.total}`, '', `${bar} ${Math.floor(info.progress * 100)}%`, `Menuju level ${info.level + 1}: ${info.next - info.total} ikan lagi`].join('\n')
}

// Data level untuk kartu gambar !level (tidak mengubah data mancing)
export async function levelInfoFor(key) {
  await load()
  return levelInfo(caughtOf(data[key] || { catches: [] }))
}

// Data koleksi untuk kartu gambar !inventory: uang dan jenis ikan (dikelompokkan per nama, rarity tertinggi dulu)
export async function fishCollection(key) {
  await load()
  const catches = data[key]?.catches || []
  const groups = {}
  for (const c of catches) {
    const g = (groups[c.name] ??= { name: c.name, rarity: c.rarity, count: 0, kg: 0, ids: [] })
    g.count += 1
    g.kg += c.kg
    g.ids.push(c.id)
  }
  const list = Object.values(groups).sort((a, b) => RARITY_INDEX[b.rarity] - RARITY_INDEX[a.rarity] || a.name.localeCompare(b.name))
  return { money: data[key]?.money || 0, groups: list, level: levelInfo(caughtOf(data[key] || { catches: [] })).level }
}

// Ringkasan koleksi untuk ditambahkan ke !inventory
export async function fishInventoryText(key) {
  await load()
  const entry = entryOf(key)
  if (!entry.catches.length) return `🐟 *KOLEKSI IKAN*\nUang ikan: ${fmtUsd(entry.money)}\nBelum ada ikan. Ketik !fish.`

  const groups = {}
  for (const c of entry.catches) {
    const g = (groups[c.name] ??= { name: c.name, rarity: c.rarity, count: 0, kg: 0 })
    g.count += 1
    g.kg += c.kg
  }
  const sorted = Object.values(groups).sort((a, b) => RARITY_INDEX[b.rarity] - RARITY_INDEX[a.rarity] || a.name.localeCompare(b.name))
  const totalKg = entry.catches.reduce((s, c) => s + c.kg, 0)
  const rarest = entry.catches.reduce((best, c) => (RARITY_INDEX[c.rarity] > RARITY_INDEX[best.rarity] ? c : best))
  const recent = entry.catches.slice(-20).map((c) => `• ${c.id} | ${c.kg} KG | ${c.name}`)

  return [
    '🐟 *KOLEKSI IKAN*',
    `Uang ikan: ${fmtUsd(entry.money)}`,
    '',
    ...sorted.map((g) => `${rarityOf(g.rarity).emoji} ${g.name} (${g.rarity.toUpperCase()}) x${g.count} — total ${g.kg.toFixed(1)} KG`),
    '',
    `Total berat: ${totalKg.toFixed(1)} KG dari ${entry.catches.length} ikan`,
    `Paling langka: ${rarityOf(rarest.rarity).emoji} ${rarest.name} (${rarest.rarity.toUpperCase()})`,
    '',
    `Tangkapan terakhir (ID | berat):${entry.catches.length > 20 ? ` (20 dari ${entry.catches.length})` : ''}`,
    ...recent,
  ].join('\n')
}

// Jual ikan: pakai ID tangkapan (satu ikan), nama ikan (semua ikan jenis itu) atau nama ikan + jumlah (contoh: Great White Shark 3, ikan tertua dulu)
export async function sellFish(key, arg) {
  await load()
  const entry = entryOf(key)
  let q = arg.trim().toLowerCase()
  if (!q) return { error: 'empty' }
  let want = 0
  const m = q.match(/^(.+?)\s+(\d+)$/)
  if (m) {
    q = m[1].trim()
    want = Number(m[2])
    if (want < 1) return { error: 'none' }
  }
  // Semua ikan, atau semua ikan satu rarity (contoh: semua, common, epic)
  const rarity = RARITIES.find((r) => r.name.toLowerCase() === q)
  let sold
  let label
  if (q === 'semua' || q === 'all') {
    sold = entry.catches.slice()
    label = 'semua ikan'
  } else if (rarity) {
    sold = entry.catches.filter((c) => c.rarity === rarity.name)
    label = `ikan ${rarity.name} (semua)`
  } else {
    sold = entry.catches.filter((c) => c.id.toLowerCase() === q)
    if (!sold.length) sold = entry.catches.filter((c) => c.name.toLowerCase() === q)
    label = sold.length ? sold[0].name : ''
  }
  if (!sold.length) return { error: 'none' }
  if (want) {
    if (sold.length < want) return { error: 'short', have: sold.length, name: label }
    sold = sold.slice(0, want)
  }

  // Total dihitung dari berat x harga per KG (angka asli), dibulatkan hanya di hasil akhir
  const ids = new Set(sold.map((c) => c.id))
  const total = round2(sold.reduce((s, c) => s + fishValue(c), 0))
  const snap = { catches: entry.catches, money: entry.money }
  entry.catches = entry.catches.filter((c) => !ids.has(c.id))
  entry.money = round2(entry.money + total)
  try {
    await save()
  } catch {
    entry.catches = snap.catches
    entry.money = snap.money
    return { error: 'save' }
  }
  return { count: sold.length, total, money: entry.money, name: label }
}

export function fishInfoText(arg) {
  const q = arg.trim().toLowerCase()
  const f = FISH.find((x) => x.name.toLowerCase() === q)
  if (!f) return null
  const r = rarityOf(f.rarity)
  return [
    `${r.emoji} *${f.name.toUpperCase()}*`,
    `Rarity: ${f.rarity.toUpperCase()}`,
    `Berat: ${f.min} – ${f.max} KG`,
    `Harga: ${fmtRate(f.perKg)} per KG`,
  ].join('\n')
}

export function fishdexText() {
  const lines = ['📖 *FISHDEX*']
  for (const r of RARITIES.slice().reverse()) {
    const list = FISH.filter((f) => f.rarity === r.name)
    lines.push('', `${r.emoji} *${r.name.toUpperCase()}*`, ...list.map((f) => `• ${f.name} (${f.min}–${f.max} KG)`))
  }
  lines.push('', 'Detail: !fishinfo <nama ikan>')
  return lines.join('\n')
}

// Simpan nama WhatsApp pemain (pushName) di entri yang sudah ada, untuk ditampilkan di leaderboard. Tidak membuat entri baru.
export async function setPlayerName(key, name) {
  if (!name) return
  await load()
  const e = data[key]
  if (!e || e.name === name) return
  e.name = name
  await save()
}

// Nama tampil pemain web, diatur dari menu Pengaturan di game. 2-20 karakter, tanpa karakter kontrol.
export async function renamePlayer(key, name) {
  const clean = String(name || '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()
  if (clean.length < 2 || clean.length > 20) return { error: 'length' }
  await load()
  entryOf(key).name = clean
  await save()
  return { ok: true, name: clean }
}

// Nama pemain untuk ditampilkan. Akun web tanpa nama memakai username.
export async function playerName(key) {
  await load()
  return String(data[key]?.name || (key.startsWith('web|') ? key.slice(4) : 'Pemancing'))
}

// Ranking pemancing di satu grup/chat: jenis ikan terbanyak, lalu rarity terbaik, lalu jumlah ikan.
// Dipakai juga oleh gambar !fishleaderboard (inventory-card.js). kg = total berat semua ikan pemain.
export async function fishLeaderboardRows(chatJid) {
  await load()
  const rows = []
  for (const [key, entry] of Object.entries(data)) {
    if (!key.startsWith(`${chatJid}|`) || !entry.catches?.length) continue
    const species = new Set(entry.catches.map((c) => c.name))
    const best = entry.catches.reduce((b, c) => (RARITY_INDEX[c.rarity] > RARITY_INDEX[b.rarity] ? c : b))
    rows.push({
      who: entry.name || `Pemancing ${playerId(key).slice(0, 6)}`,
      species: species.size,
      total: entry.catches.length,
      kg: entry.catches.reduce((s, c) => s + c.kg, 0),
      bestRank: RARITY_INDEX[best.rarity],
      best,
      auras: auraKinds(entry.catches.map((c) => c.rarity)),
    })
  }
  rows.sort((a, b) => b.species - a.species || b.bestRank - a.bestRank || b.total - a.total)
  return rows
}

// ID pemain untuk tampilan (hash dari kunci, jadi nomor WA / LID tidak ikut tampil)
export const playerId = (key) => {
  let h = 2166136261
  for (const ch of String(key)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) }
  return (h >>> 0).toString(16).padStart(8, '0')
}

// Papan peringkat global semua grup: level, lalu total ikan (XP), lalu kekayaan. Data langsung dari data pemain yang sama dengan command WA.
export async function globalLeaderboard() {
  await load()
  const rows = []
  for (const [key, e] of Object.entries(data)) {
    if (key.startsWith('__') || !key.includes('|') || !e || typeof e !== 'object') continue
    const catches = e.catches || []
    const xp = caughtOf(e)
    const money = round2(Number(e.money) || 0)
    if (!xp && !money && !catches.length) continue
    const info = levelInfo(xp)
    const best = catches.length ? catches.reduce((b, c) => (RARITY_INDEX[c.rarity] > RARITY_INDEX[b.rarity] ? c : b)) : null
    rows.push({
      id: playerId(key),
      name: String(e.name || (key.startsWith('web|') ? key.slice(4) : 'Pemancing')).slice(0, 30),
      level: info.level,
      xp,
      next: info.next,
      progress: Math.round(info.progress * 1000) / 1000,
      money,
      species: new Set(catches.map((c) => c.name)).size,
      kg: Math.round(catches.reduce((s, c) => s + c.kg, 0) * 10) / 10,
      best: best ? { name: best.name, rarity: best.rarity } : null,
    })
  }
  rows.sort((a, b) => b.level - a.level || b.xp - a.xp || b.money - a.money)
  return rows.map((r, i) => ({ rank: i + 1, ...r }))
}

export async function fishLeaderboardText(chatJid) {
  const rows = await fishLeaderboardRows(chatJid)
  if (!rows.length) return '🏆 Belum ada yang memancing di sini. Ketik !fish.'
  const lines = rows.slice(0, 10).map((r, i) =>
    `${i + 1}. ${r.who} — ${r.species} jenis, ${r.total} ikan, terbaik ${rarityOf(r.best.rarity).emoji} ${r.best.name}`)
  return ['🏆 *FISHING LEADERBOARD*', '', ...lines].join('\n')
}

// Colong ikan: 30% berhasil, 1 jam cooldown per pencuri. Ikan acak dari target dipindah ke pencuri (ID tetap).
const stealCooldowns = new Map()
const STEAL_COOLDOWN_MS = 60 * 60 * 1000
const STEAL_CHANCE = 3000 // 30% dari 10000

export async function stealFish(thiefKey, victimKeys) {
  const now = Date.now()
  const last = stealCooldowns.get(thiefKey) || 0
  if (now - last < STEAL_COOLDOWN_MS) return { cooldown: Math.ceil((STEAL_COOLDOWN_MS - (now - last)) / 60000) }

  await load()
  const victimKey = victimKeys.find((k) => data[k]?.catches?.length)
  if (!victimKey) return { empty: true }

  stealCooldowns.set(thiefKey, now)
  if (Math.random() * SCALE >= STEAL_CHANCE) return { ok: false }

  const victim = data[victimKey]
  const [item] = victim.catches.splice(Math.floor(Math.random() * victim.catches.length), 1)
  entryOf(thiefKey).catches.push(item)
  await save()
  return { ok: true, item }
}

// Shop: beli item dengan Uang ikan (Dollar). Cek stok dan saldo, lalu potong saldo, kurangi stok, dan tambah inventori
// dalam satu blok sinkron (setelah await load), jadi tidak bisa terpotong dua kali.
// txId = id pesan WhatsApp: pesan yang sama yang terkirim ulang tidak diproses dua kali. Kalau simpan gagal, semua perubahan dikembalikan.
const recentTx = new Map()
const TX_TTL_MS = 10 * 60 * 1000
export async function buyItem(key, id, qty = 1, txId = null) {
  const def = SHOP[id]
  if (!def) return { error: 'none' }
  const now = Date.now()
  for (const [k, t] of recentTx) if (now - t > TX_TTL_MS) recentTx.delete(k)
  if (txId) {
    if (recentTx.has(txId)) return { error: 'duplicate' }
    recentTx.set(txId, now)
  }
  const fail = (result) => {
    if (txId) recentTx.delete(txId)
    return result
  }
  const flag = def.permanent ? id : null // item permanen: selalu 1, tidak bisa dibeli ulang
  const n = flag ? 1 : qty
  if (!Number.isSafeInteger(n) || n < 1) return fail({ error: 'qty' })
  await load()
  if (refreshStock()) await save()
  const entry = entryOf(key)
  const gear = entry.gear
  if (flag && gear[flag]) return fail({ error: 'owned' })
  if (id === 'legend' && !gear.premium) return fail({ error: 'need', need: 'Pancing Premium' })
  if (DAILY_BUY_LIMIT[id]) {
    const used = dailyOf(entry).buys[id] || 0
    if (used + n > DAILY_BUY_LIMIT[id]) return fail({ error: 'dailylimit', max: DAILY_BUY_LIMIT[id], used })
  }
  const left = data.__shop.stock[id]
  if (left < n) return fail({ error: 'stock', left, need: n, restockAt: data.__shop.restockAt })
  const total = round2(def.price * n)
  if (entry.money < total) return fail({ error: 'money', need: total, money: entry.money, short: round2(total - entry.money) })

  const snap = { money: entry.money, stock: left, gear: { ...gear } }
  entry.money = round2(entry.money - total)
  data.__shop.stock[id] = left - n
  const d = dailyOf(entry)
  const prevBuys = d.buys[id] || 0
  d.buys[id] = prevBuys + n
  if (flag) { gear[flag] = true; if (flag === 'auto') gear.autoBroken = false }
  else if (id === 'umpan') gear.bait += n
  else if (id === 'super') gear.super = (gear.super || 0) + n
  else gear.jimat += n
  try {
    await save()
  } catch {
    entry.money = snap.money
    data.__shop.stock[id] = snap.stock
    Object.assign(gear, snap.gear)
    d.buys[id] = prevBuys
    return fail({ error: 'save' })
  }
  return { ok: true, name: def.name, qty: n, price: def.price, total, money: entry.money, stockLeft: data.__shop.stock[id] }
}

// Owner !give: memberi item shop ke member tanpa bayar dan tanpa mengurangi stok toko
export async function giveShopItem(key, id, qty = 1) {
  const def = SHOP[id]
  if (!def) return { error: 'none' }
  const flag = def.permanent ? id : null // item permanen
  const n = flag ? 1 : Math.max(1, Math.min(99, Math.floor(qty) || 1))
  await load()
  const gear = entryOf(key).gear
  if (flag) { gear[flag] = true; if (flag === 'auto') gear.autoBroken = false }
  else if (id === 'umpan') gear.bait += n
  else if (id === 'super') gear.super = (gear.super || 0) + n
  else gear.jimat += n
  await save()
  return { ok: true, name: def.name, qty: n, permanent: !!flag }
}

// Pakai Jimat Keberuntungan: aktif 30 menit, tidak bisa menumpuk dengan Jimat yang masih aktif
export async function useJimat(key) {
  await load()
  const gear = entryOf(key).gear
  const now = Date.now()
  if (gear.jimatUntil > now) return { error: 'active', left: gear.jimatUntil - now }
  if (gear.jimat < 1) return { error: 'none' }
  gear.jimat -= 1
  gear.jimatUntil = now + JIMAT_MS
  await save()
  return { ok: true }
}

// Status perlengkapan member untuk !pancing dan kepemilikan untuk !shop
export async function gearStatus(key) {
  await load()
  if (refreshStock()) await save()
  const gear = entryOf(key).gear
  const now = Date.now()
  return {
    stock: { ...data.__shop.stock },
    restockAt: data.__shop.restockAt,
    money: entryOf(key).money,
    auto: gear.auto,
    autoBroken: !!gear.autoBroken,
    premium: gear.premium,
    legend: gear.legend,
    bait: gear.bait,
    super: gear.super || 0,
    jimat: gear.jimat,
    jimatLeft: Math.max(0, gear.jimatUntil - now),
    boost: boostOf(gear, now, levelInfo(caughtOf(entryOf(key))).level),
  }
}

// Saat modul dimuat: migrasi saldo dijalankan sekali di awal (bukan menunggu perintah pertama)
export const economyReady = load().catch((err) => console.log('[EKONOMI] gagal memuat fishing.json:', err.message))
