// Gacha reward streak: tiket, item (dengan masa trial), dan inventory per member (per chat). Disimpan permanen di src/gacha.json.
import { readFile, writeFile } from 'node:fs/promises'

const file = new URL('./gacha.json', import.meta.url)
const STREAK_REWARD_EVERY = 7
const DAY = 86400000

// days = masa trial per unit item (hari)
export const ITEMS = {
  antilock: { name: '🛡️ Anti Lock', rarity: 'Legendary', weight: 5, days: 3, desc: 'Kebal dari !lock. Sekali pakai: habis setelah memblokir 1 perintah, atau kalau trial habis.' },
  antikick: { name: '🔓 Anti Kick', rarity: 'Epic', weight: 15, days: 5, desc: 'Kebal dari !kick. Sekali pakai: habis setelah memblokir 1 perintah, atau kalau trial habis.' },
  antidemote: { name: '👑 Anti Demote', rarity: 'Rare', weight: 30, days: 7, desc: 'Kebal dari !demote. Sekali pakai: habis setelah memblokir 1 perintah, atau kalau trial habis.' },
  // weight 0 = tidak keluar dari gacha, hanya didapat dari !fish
  sempakmaling: { name: '🩲 Sempak Akbar Maling', rarity: 'Epic', weight: 0, days: 7, desc: 'Syarat !colongikan. Tiap kali dipakai untuk mencuri, 1 unit habis.' },
  pelukikan: { name: '🫂 Peluk Ikan', rarity: 'Rare', weight: 15, days: 2, desc: 'Jaga ikan kamu dari !colongikan. Tiap kali memblokir 1 curian, 1 unit habis.' },
  luckycharm: { name: '🍀 Lucky Charm', rarity: 'Common', weight: 50, days: 14, desc: 'Item koleksi, belum punya efek.' },
}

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

const entryOf = (key) => {
  data[key] ??= { tickets: 0, items: {}, expiry: {}, milestone: 0 }
  data[key].expiry ??= {}
  return data[key]
}

// Menambah item dengan masa trial. Kalau trial sudah habis, hitungan dimulai dari nol lagi.
function grant(entry, itemId, amount) {
  const now = Date.now()
  if ((entry.expiry[itemId] || 0) <= now) entry.items[itemId] = 0
  const base = Math.max(now, entry.expiry[itemId] || 0)
  entry.expiry[itemId] = base + ITEMS[itemId].days * DAY * amount
  entry.items[itemId] = (entry.items[itemId] || 0) + amount
}

// Dipanggil setelah !absen berhasil. Memberi 1 tiket tiap kelipatan 7 hari streak, hanya sekali per pencapaian.
export async function rewardStreak(key, count) {
  await load()
  const entry = entryOf(key)
  if (count === 1 && entry.milestone > 0) entry.milestone = 0 // streak baru dimulai, pencapaian lama tidak berlaku lagi
  const milestone = Math.floor(count / STREAK_REWARD_EVERY)
  if (milestone <= entry.milestone) return 0
  const added = milestone - entry.milestone
  entry.milestone = milestone
  entry.tickets += added
  await save()
  return added
}

export async function drawGacha(key) {
  await load()
  const entry = entryOf(key)
  if (entry.tickets < 1) return null
  const total = Object.values(ITEMS).reduce((sum, i) => sum + i.weight, 0)
  let roll = Math.random() * total
  let id = Object.keys(ITEMS).at(-1)
  for (const [itemId, item] of Object.entries(ITEMS)) {
    roll -= item.weight
    if (roll < 0) { id = itemId; break }
  }
  entry.tickets -= 1
  grant(entry, id, 1)
  await save()
  return { id, ...ITEMS[id], tickets: entry.tickets }
}

// Item yang masih aktif saja: { id: { count, left } } dengan left = sisa milidetik trial
export async function getInventory(key) {
  await load()
  const entry = entryOf(key)
  const now = Date.now()
  const items = {}
  for (const [id, count] of Object.entries(entry.items)) {
    const left = (entry.expiry[id] || 0) - now
    if (count > 0 && left > 0) items[id] = { count, left }
  }
  return { tickets: entry.tickets, items }
}

// Memberi item langsung (untuk tes owner). Masuk ke semua kunci yang diberikan.
export async function grantItem(keys, itemId, amount = 1) {
  await load()
  for (const k of [...new Set(keys.filter(Boolean))]) {
    grant(entryOf(k), itemId, amount)
  }
  await save()
}

// Cek item aktif (masih trial dan jumlahnya > 0). Kalau ada, pakai 1 unit: item habis setelah memblokir perintah admin.
export async function useItem(keys, itemId) {
  await load()
  const now = Date.now()
  const holders = [...new Set(keys.filter(Boolean))].filter((k) =>
    (data[k]?.expiry?.[itemId] || 0) > now && (data[k]?.items?.[itemId] || 0) > 0)
  if (!holders.length) return false
  for (const k of holders) data[k].items[itemId] -= 1
  await save()
  return true
}
