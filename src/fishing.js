// Sistem mancing: rarity ikan, berat acak, harga jual, cooldown per user, koleksi permanen di src/fishing.json.
// Uang ikan disimpan per user di file ini (belum ada sistem saldo lain di project).
import { readFile, writeFile } from 'node:fs/promises'
import { bare } from './config.js'
import { BOOST, JIMAT_MS, RESTOCK_MS, SHOP, STOCK_START } from './shop.js'
import { auraKinds } from './aura.js'

const file = new URL('./fishing.json', import.meta.url)
const COOLDOWN_MS = 3000
const SCALE = 10000 // peluang dalam satuan 1/10000

// Gagal 20% (2000). Sisanya 80% dibagi rarity: Common 40%, Uncommon 20%, Rare 11,2%, Epic 5,6%, Legendary 2,4%, Mythic 0,72%, Secret 0,08%, Celestial 0,01%.
const FAIL_CHANCE = 2000
export const RARITIES = [
  { name: 'Common', emoji: '🐟', chance: 4000 },
  { name: 'Uncommon', emoji: '🐠', chance: 2000 },
  { name: 'Rare', emoji: '🐡', chance: 1120 },
  { name: 'Epic', emoji: '🦈', chance: 560 },
  { name: 'Legendary', emoji: '🐉', chance: 240 },
  { name: 'Mythic', emoji: '🌌', chance: 72 },
  { name: 'Secret', emoji: '👑', chance: 8 },
  { name: 'Celestial', emoji: '🌠', chance: 1 },
]

// [nama, rarity, berat min kg, berat max kg, harga per kg (Rp)]
// Harga per kg sudah diturunkan 10x (dibanding versi awal) supaya sebanding dengan harga item shop.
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
  ['Ikan Candra RGB', 'Celestial', 20, 150, 5000000],
  ['Uget Boyolali', 'Celestial', 20, 150, 5000000],
]
export const FISH = FISH_LIST.map(([name, rarity, min, max, perKg]) => ({ name, rarity, min, max, perKg }))
const RARITY_INDEX = Object.fromEntries(RARITIES.map((r, i) => [r.name, i]))
const rarityOf = (name) => RARITIES.find((r) => r.name === name)
const rupiah = (n) => 'Rp' + Math.round(n).toLocaleString('id-ID')

let data = null
async function load() {
  if (data) return data
  try {
    data = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    data = {}
  }
  return data
}
async function save() {
  await writeFile(file, JSON.stringify(data, null, 2))
}
// Perlengkapan per user (Pancing Premium, Auto Fishing, Umpan Gacor, Jimat). Disimpan di entry yang sama dengan uang dan ikan.
const newGear = () => ({ premium: false, auto: false, bait: 0, jimat: 0, jimatUntil: 0 })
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
  if (now < s.restockAt) return created
  const steps = Math.floor((now - s.restockAt) / RESTOCK_MS) + 1
  s.restockAt += steps * RESTOCK_MS
  s.stock = { ...STOCK_START }
  return true
}

const cooldowns = new Map()
let seq = 0
const newId = () => (Date.now().toString(36) + (seq++).toString(36)).toUpperCase()

// Bonus dari perlengkapan aktif: pengali untuk rarity Uncommon ke atas, plus Jimat untuk Rare ke atas
export function boostOf(gear, now = Date.now()) {
  let mult = 1
  if (gear.bait > 0) mult += BOOST.umpan
  if (gear.premium) mult += BOOST.premium
  return { mult: Math.min(mult, BOOST.maxMult), jimat: gear.jimatUntil > now }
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
export async function fish(key, name) {
  const now = Date.now()
  if (now - (cooldowns.get(key) || 0) < COOLDOWN_MS) return { cooldown: true }
  cooldowns.set(key, now)

  await load()
  const entry = entryOf(key)
  const boost = boostOf(entry.gear, now)
  const baitUsed = entry.gear.bait > 0
  if (baitUsed) entry.gear.bait -= 1

  const rarity = pickRarity(boost)
  if (!rarity) {
    if (baitUsed) await save()
    return { ok: false, baitUsed, bait: entry.gear.bait }
  }
  const pool = FISH.filter((f) => f.rarity === rarity.name)
  const f = pool[Math.floor(Math.random() * pool.length)]
  const kg = Math.round((f.min + Math.random() * (f.max - f.min)) * 10) / 10
  const item = { id: newId(), name: f.name, rarity: f.rarity, kg, price: Math.round(kg * f.perKg), at: now }

  entry.catches.push(item)
  if (name) entry.name = name
  await save()
  return { ok: true, item, emoji: rarity.emoji, boost, baitUsed, bait: entry.gear.bait }
}

// Pancing Auto Fishing patah: kepemilikan Auto Fishing dicabut, user harus beli lagi di shop. Ikan yang sudah ada tidak dihapus.
export async function breakAutoRod(key) {
  await load()
  const entry = entryOf(key)
  if (!entry.gear.auto) return false
  entry.gear.auto = false
  await save()
  return true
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
  return { money: data[key]?.money || 0, groups: list }
}

// Ringkasan koleksi untuk ditambahkan ke !inventory
export async function fishInventoryText(key) {
  await load()
  const entry = entryOf(key)
  if (!entry.catches.length) return `🐟 *KOLEKSI IKAN*\nUang ikan: ${rupiah(entry.money)}\nBelum ada ikan. Ketik !fish.`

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
    `Uang ikan: ${rupiah(entry.money)}`,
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

// Jual ikan: pakai ID tangkapan (satu ikan) atau nama ikan (semua ikan jenis itu)
export async function sellFish(key, arg) {
  await load()
  const entry = entryOf(key)
  const q = arg.trim().toLowerCase()
  if (!q) return { error: 'empty' }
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

  const ids = new Set(sold.map((c) => c.id))
  entry.catches = entry.catches.filter((c) => !ids.has(c.id))
  const total = sold.reduce((s, c) => s + c.price, 0)
  entry.money += total
  await save()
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
    `Harga: ${rupiah(f.perKg)} per KG`,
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
      who: entry.name || bare(key.split('|')[1]),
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

// Shop: beli item dengan Uang ikan. Cek saldo dan kurangi saldo dalam satu blok sinkron (setelah await load), jadi tidak bisa terpotong dua kali.
export async function buyItem(key, id, qty = 1) {
  const def = SHOP[id]
  if (!def) return { error: 'none' }
  const flag = id === 'auto' || id === 'premium' ? id : null // item permanen
  const n = flag ? 1 : Math.max(1, Math.min(100, Math.floor(qty) || 1))
  await load()
  if (refreshStock()) await save()
  const entry = entryOf(key)
  const gear = entry.gear
  if (flag && gear[flag]) return { error: 'owned' }
  const left = data.__shop.stock[id]
  if (left < n) return { error: 'stock', left, need: n, restockAt: data.__shop.restockAt }
  const total = def.price * n
  if (entry.money < total) return { error: 'money', need: total, money: entry.money }

  entry.money -= total
  data.__shop.stock[id] -= n
  if (flag) gear[flag] = true
  else if (id === 'umpan') gear.bait += n
  else gear.jimat += n
  await save()
  return { ok: true, name: def.name, qty: n, total, money: entry.money, stockLeft: data.__shop.stock[id] }
}

// Owner !give: memberi item shop ke member tanpa bayar dan tanpa mengurangi stok toko
export async function giveShopItem(key, id, qty = 1) {
  const def = SHOP[id]
  if (!def) return { error: 'none' }
  const flag = id === 'auto' || id === 'premium' ? id : null // item permanen
  const n = flag ? 1 : Math.max(1, Math.min(99, Math.floor(qty) || 1))
  await load()
  const gear = entryOf(key).gear
  if (flag) gear[flag] = true
  else if (id === 'umpan') gear.bait += n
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
    premium: gear.premium,
    bait: gear.bait,
    jimat: gear.jimat,
    jimatLeft: Math.max(0, gear.jimatUntil - now),
    boost: boostOf(gear, now),
  }
}
