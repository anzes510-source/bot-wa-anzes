// Auto Fishing: memancing otomatis tiap 12 detik per user. Timer hanya di memori, jadi restart bot menghentikan semuanya (tidak jalan liar).
// Satu user hanya punya satu sesi. Setiap tangkapan langsung dikirim sebagai notifikasi (sederhana untuk Common/Uncommon, spesial untuk Rare ke atas).
// Hasil tetap lewat fish() di fishing.js, jadi inventory, rarity, berat, harga, dan bonus perlengkapan sama dengan !fish manual.
import { fish, breakAutoRod } from './fishing.js'
import { isBotPaused } from './botpause.js'
import { ANNOUNCE_RARITY } from './catch-card.js'
import { fmtUsd } from './money.js'
import { validHabitat } from './fishing-world.js'

export const AUTO_INTERVAL_MS = 12000
// Interval Auto Fishing khusus game web (WA tetap 12 detik)
export const GAME_AUTO_INTERVAL_MS = 3000
// Peluang pancing patah per lemparan Auto Fishing (0,2%). Hanya Auto Fishing, manual tidak terpengaruh.
export const AUTO_BREAK_CHANCE = 0.002
const running = new Map() // key -> { timer, busy, pending, stopped, catches, rare, startedAt, notify }

// Gaya notifikasi per rarity. Common dan Uncommon tidak punya gaya khusus (tampilan sederhana).
const STYLE = {
  Rare: { title: '🎣 NICE CATCH!', line: '━━━━━━━━━━━━━━━━' },
  Epic: { title: '🔥 EPIC CATCH!', line: '🔥🔥🔥🔥🔥🔥🔥🔥', note: 'Ikan epic, tangkapan yang bernilai tinggi!' },
  Legendary: { title: '✨ LEGENDARY CATCH!', line: '✨✨✨✨✨✨✨✨', note: 'Tangkapan legendaris, jarang sekali!' },
  Mythic: { title: '🌟 MYTHIC CATCH!', line: '🌌🌌🌌🌌🌌🌌🌌🌌', note: 'Hanya sedikit pemancing yang pernah mendapatkannya.' },
  Secret: { title: '👑 SECRET CATCH!', line: '👑👑👑👑👑👑👑👑', note: 'Ikan rahasia! Peluangnya sangat kecil.' },
  Celestial: { title: '🌠 CELESTIAL CATCH!', line: '🌠🌠🌠🌠🌠🌠🌠🌠', note: 'Ikan langit, peluangnya paling kecil dari semua rarity.' },
}
const RARE_PLUS = Object.keys(STYLE)

// Teks notifikasi satu tangkapan. Data nama, rarity, berat, dan harga diambil dari item asli.
export function catchText(item) {
  const info = [
    `🐟 Mendapatkan: ${item.name}`,
    `⭐ Rarity: ${item.rarity}`,
    `⚖️ Berat: ${item.kg.toFixed(1)} kg`,
    `💰 Harga jual: ${fmtUsd(item.price)}`,
  ]
  const style = STYLE[item.rarity]
  if (!style) return ['🎣 AUTO FISHING', '', ...info].join('\n')
  const lines = [style.line, style.title, style.line, '', ...info]
  if (style.note) lines.push('', style.note)
  return lines.join('\n')
}

export const isAutoRunning = (key) => running.has(key)
export const autoHabitat = (key) => running.get(key)?.habitat || null

// notify(text) dipanggil untuk tiap tangkapan dan saat berhenti (rekap). Mengembalikan false kalau sudah berjalan.
// intervalMs opsional: default 12 detik (WA). Game web memakai GAME_AUTO_INTERVAL_MS (3 detik).
export function startAuto(key, notify, announce, onItem, intervalMs = AUTO_INTERVAL_MS, { habitat } = {}) {
  if (habitat !== undefined && !validHabitat(habitat)) throw new Error('habitat tidak dikenal')
  if (running.has(key)) return false
  const st = { timer: null, busy: false, pending: null, stopped: false, catches: 0, rare: 0, startedAt: Date.now(), notify, announce, onItem, habitat }
  st.timer = setInterval(() => {
    if (st.busy || st.stopped) return
    if (isBotPaused()) {
      stopAuto(key, 'Bot sedang ditutup (!tutupbot), Auto Fishing dihentikan.').catch(() => {})
      return
    }
    st.busy = true
    st.pending = tick(key, st).finally(() => { st.busy = false })
  }, intervalMs)
  running.set(key, st)
  return true
}

// Satu kali mancing. Error ditangkap di sini supaya timer tidak crash. Notifikasi hanya untuk tangkapan yang sudah masuk inventory.
async function tick(key, st) {
  let r
  try {
    r = await fish(key, undefined, { limited: true, habitat: st.habitat })
  } catch (err) {
    console.log('[AUTOFISH] error:', err.message)
    return
  }
  if (!r || r.cooldown) return
  if (r.limit) {
    // Sama seperti stopAuto di bawah: tidak di-await dari dalam tick
    stopAuto(key, `🎣 Batas mancing harian (${r.max} lemparan) sudah habis. Batas reset tiap 4 jam (WIB), coba lagi nanti.`).catch(() => {})
    return
  }
  if (r.ok && r.item) {
    st.catches += 1
    if (st.onItem) st.onItem(r.item)
    if (RARE_PLUS.includes(r.item.rarity)) st.rare += 1
    if (st.notify) await st.notify(catchText(r.item)).catch((err) => console.log('[AUTOFISH] kirim notifikasi gagal:', err.message))
    if (st.announce && ANNOUNCE_RARITY.includes(r.item.rarity)) await st.announce(r.item).catch((err) => console.log('[AUTOFISH] pengumuman gagal:', err.message))
  }
  // Pancing bisa patah di setiap lemparan (berhasil atau gagal)
  if (Math.random() < AUTO_BREAK_CHANCE) {
    try {
      await breakAutoRod(key)
    } catch (err) {
      console.log('[AUTOFISH] patah gagal disimpan:', err.message)
    }
    // Tidak di-await: stopAuto menunggu tick ini selesai, jadi bisa deadlock kalau di-await di sini
    stopAuto(key, '💥 PANCINGMU PATAH!\nAuto Fishing dihentikan. Beli lagi di !shop (!buy auto) untuk memancing otomatis lagi.').catch(() => {})
  }
}

// Berhenti: timer dimatikan, proses yang sedang jalan ditunggu selesai (supaya tidak ada tangkapan setelah rekap), lalu rekap dikirim.
export async function stopAuto(key, reason = null) {
  const st = running.get(key)
  if (!st) return null
  if (st.stopPromise) return st.stopPromise
  st.stopped = true
  clearInterval(st.timer)
  // Tetap tercatat selama draining: Stop paralel menunggu tick yang sama,
  // dan Start tidak boleh menggantikan sesi yang hadiahnya belum tersimpan.
  st.stopPromise = (async () => {
    if (st.pending) await st.pending.catch(() => {})
    const lines = ['🛑 AUTO FISHING BERHENTI', '', `🎣 Total tangkapan: ${st.catches} ikan.`]
    if (st.rare > 0) lines.push(`✨ Ikan langka: ${st.rare} ikan.`)
    if (reason) lines.push('', reason)
    if (st.notify) await st.notify(lines.join('\n')).catch((err) => console.log('[AUTOFISH] kirim rekap gagal:', err.message))
    running.delete(key)
    return { catches: st.catches, rare: st.rare }
  })()
  return st.stopPromise
}
