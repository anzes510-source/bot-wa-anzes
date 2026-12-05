// Pengumuman ikan event Suki Suki ke grup aktif tiap periode 3 jam (WIB), saat spawn mulai.
import { listActiveGroups, loadAccess } from './access.js'
import { spawnInfo } from './fishing.js'

const fmtTime = (ms) =>
  new Date(ms).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' })

export function installSpawn(sock, { logger } = {}) {
  // Periode yang sedang jalan saat bot nyala tidak diumumkan ulang
  let lastPeriod = spawnInfo().period
  let busy = false
  setInterval(async () => {
    if (busy) return
    const sp = spawnInfo()
    if (!sp.active || sp.period === lastPeriod) return
    lastPeriod = sp.period
    busy = true
    try {
      await loadAccess()
      const text = `✨ *SUKI SUKI MUNCUL!*\n\nIkan Celestial paling langka muncul sampai ${fmtTime(sp.endsAt)} WIB.\nPeluangnya sangat kecil, naik kalau bonus rate kamu tinggi. Cuma 1 ekor per periode untuk seluruh grup. Ketik !fish sekarang!`
      const groups = listActiveGroups()
      for (const jid of groups) {
        await sock.sendMessage(jid, { text }).catch((err) => logger?.warn?.({ err: err.message }, 'SUKI SUKI kirim gagal'))
        await new Promise((r) => setTimeout(r, 1000))
      }
      console.log(`[SUKI SUKI] pengumuman terkirim ke ${groups.length} grup`)
    } catch (err) {
      console.log('[SUKI SUKI] error:', err.message)
    } finally {
      busy = false
    }
  }, 15000)
}
