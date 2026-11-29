// Auto Fishing: memancing otomatis tiap 5 detik per user. Timer hanya di memori, jadi restart bot menghentikan semuanya (tidak jalan liar).
// Satu user hanya punya satu timer. Hasil tidak dikirim per ikan (biar tidak spam), ringkasannya dikirim saat berhenti.
import { fish } from './fishing.js'
import { isBotPaused } from './botpause.js'

export const AUTO_INTERVAL_MS = 5000
const running = new Map() // key -> { timer, busy, catches, startedAt, notify }

export const isAutoRunning = (key) => running.has(key)

// notify(text) dipanggil saat auto berhenti (ringkasan). Mengembalikan false kalau sudah berjalan.
export function startAuto(key, notify) {
  if (running.has(key)) return false
  const st = { timer: null, busy: false, catches: 0, startedAt: Date.now(), notify }
  st.timer = setInterval(async () => {
    if (st.busy) return
    if (isBotPaused()) return stopAuto(key, 'Bot sedang ditutup (!tutupbot), Auto Fishing dihentikan.')
    st.busy = true
    try {
      const r = await fish(key)
      if (r.ok) st.catches += 1
    } catch (err) {
      console.log('[AUTOFISH] error:', err.message)
    } finally {
      st.busy = false
    }
  }, AUTO_INTERVAL_MS)
  running.set(key, st)
  return true
}

export async function stopAuto(key, reason = 'Auto Fishing dihentikan.') {
  const st = running.get(key)
  if (!st) return null
  clearInterval(st.timer)
  running.delete(key)
  const minutes = Math.max(1, Math.round((Date.now() - st.startedAt) / 60000))
  const text = `🛑 ${reason}\nTangkapan selama auto: ${st.catches} ikan (± ${minutes} menit). Lihat hasilnya dengan !inventory.`
  if (st.notify) await st.notify(text).catch((err) => console.log('[AUTOFISH] kirim ringkasan gagal:', err.message))
  return { catches: st.catches }
}
