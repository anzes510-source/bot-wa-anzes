// Gacha reward streak: tiket, item, dan inventory per member (per chat). Disimpan permanen di src/gacha.json.
import { readFile, writeFile } from 'node:fs/promises'

const file = new URL('./gacha.json', import.meta.url)
const STREAK_REWARD_EVERY = 7

export const ITEMS = {
  antilock: { name: '🛡️ Anti Lock', rarity: 'Legendary', weight: 5, desc: 'Kebal dari perintah admin !lock. Aktif selama item ini ada di inventory.' },
  antikick: { name: '🔓 Anti Kick', rarity: 'Epic', weight: 15, desc: 'Kebal dari perintah admin !kick. Aktif selama item ini ada di inventory.' },
  antidemote: { name: '👑 Anti Demote', rarity: 'Rare', weight: 30, desc: 'Kebal dari perintah admin !demote. Aktif selama item ini ada di inventory.' },
  luckycharm: { name: '🍀 Lucky Charm', rarity: 'Common', weight: 50, desc: 'Item koleksi, belum punya efek.' },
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
  data[key] ??= { tickets: 0, items: {}, milestone: 0 }
  return data[key]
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
  entry.items[id] = (entry.items[id] || 0) + 1
  await save()
  return { id, ...ITEMS[id], tickets: entry.tickets }
}

export async function getInventory(key) {
  await load()
  const entry = entryOf(key)
  return { tickets: entry.tickets, items: entry.items }
}

// Memberi item langsung (untuk tes owner). Masuk ke semua kunci yang diberikan.
export async function grantItem(keys, itemId, amount = 1) {
  await load()
  for (const k of [...new Set(keys.filter(Boolean))]) {
    const entry = entryOf(k)
    entry.items[itemId] = (entry.items[itemId] || 0) + amount
  }
  await save()
}

// True kalau salah satu kunci (id member yang mungkin) punya item ini
export async function hasItem(keys, itemId) {
  await load()
  return keys.filter(Boolean).some((k) => (data[k]?.items?.[itemId] || 0) > 0)
}
