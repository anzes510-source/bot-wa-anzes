// Pengaturan kategori command per grup. Disimpan di src/group-features.json, key = Group JID.
// Kategori yang belum tercatat dianggap AKTIF, jadi grup lama tidak berubah.
import { readFile, writeFile } from 'node:fs/promises'

const file = new URL('./group-features.json', import.meta.url)
export const CATEGORIES = ['admin', 'info', 'rpg', 'crafting', 'unduh', 'forex', 'games']

// Semua command (dan alias) yang masuk kategori. Command owner/internal tidak ada di sini, jadi tidak dibatasi.
const CMD_CATEGORY = {
  '!admin': 'admin', '!lock': 'admin', '!unlock': 'admin', '!kick': 'admin', '!demote': 'admin',
  '!tutup': 'admin', '!buka': 'admin', '!banaudio': 'admin', '!unbanaudio': 'admin', '!spoiler': 'admin', '!hapus10': 'admin',
  '!info': 'info', '!berita': 'info', '!viral': 'info', '!ping': 'info',
  '!rpg': 'rpg', '!absen': 'rpg', '!streak': 'rpg', '!gacha': 'rpg', '!inventory': 'rpg', '!iteminfo': 'rpg',
  '!fish': 'rpg', '!fishdex': 'rpg', '!level': 'rpg', '!fishinfo': 'rpg', '!fishleaderboard': 'rpg', '!jualikan': 'rpg', '!colongikan': 'rpg',
  '!pancing': 'rpg', '!shop': 'rpg', '!shopinfo': 'rpg', '!buy': 'rpg', '!use': 'rpg', '!fishauto': 'rpg', // !fishstop sengaja tidak dibatasi, supaya auto selalu bisa dihentikan
  '!crafting': 'crafting', '!stiker': 'crafting', '!sound': 'crafting', '!asticker': 'crafting', '!audio': 'crafting', '!mp3': 'crafting',
  '!unduh': 'unduh', '!ttv': 'unduh', '!tta': 'unduh', '!ig': 'unduh', '!igf': 'unduh', '!yt': 'unduh', '!yta': 'unduh',
  '!forex': 'forex',
  '!games': 'games', '!dadu': 'games', '!koin': 'games', '!suit': 'games', '!tebakangka': 'games', '!slot': 'games',
  '!blackjack': 'games', '!bj': 'games', '!hit': 'games', '!stand': 'games', '!roast': 'games',
}

// Kategori dari kata pertama pesan (atau caption media). Null kalau bukan command yang dibatasi.
export function categoryOf(text) {
  const word = String(text).trim().toLowerCase().split(/\s+/)[0] || ''
  if (/^!info(ucl|laliga|inggris|belanda)$/.test(word) || /^!klasemen/.test(word)) return 'info'
  if (word === 'kick') return 'admin' // handler lama tanpa tanda !
  return CMD_CATEGORY[word] || null
}

let store = null
export async function loadGroupFeatures() {
  if (store) return
  try {
    store = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    store = {}
  }
}

async function save() {
  await writeFile(file, JSON.stringify(store, null, 2))
}

export function isCategoryOn(jid, cat) {
  return store?.[jid]?.[cat] !== false
}

export async function setCategory(jid, cat, on) {
  store ??= {}
  store[jid] = { ...(store[jid] || {}), [cat]: on }
  await save()
}

export async function setAllCategories(jid, on) {
  store ??= {}
  store[jid] = Object.fromEntries(CATEGORIES.map((c) => [c, on]))
  await save()
}

export function featuresText(jid) {
  return CATEGORIES.map((c) => `${isCategoryOn(jid, c) ? '✅ AKTIF' : '⛔ NONAKTIF'}  !${c}`).join('\n')
}
