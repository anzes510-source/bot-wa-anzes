// Preview hanya game: tidak mengimpor index.js atau membuka koneksi WhatsApp.
import { mkdir, writeFile, access, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const dir = fileURLToPath(new URL('./.local-demo/', import.meta.url))
await mkdir(dir, { recursive: true })
process.env.FISHING_DATA_FILE = `${dir}fishing.json`
process.env.GAME_ACCOUNTS_FILE = `${dir}accounts.json`
process.env.GAME_SESSIONS_FILE = `${dir}sessions.json`
process.env.PORT = process.env.PORT || '12256'
const demoMoney = 1000000
try { await access(process.env.FISHING_DATA_FILE) }
catch {
  await writeFile(process.env.FISHING_DATA_FILE, JSON.stringify({
    __meta: { economy: 'usd-v1' },
    'web|demo': { name: 'Pemancing Demo', money: demoMoney, catches: [], gear: {
      auto: true, autoBroken: false, premium: false, legend: false, bait: 30, super: 0, jimat: 2, jimatUntil: 0,
    } },
  }))
}
// Akun demo selalu punya uang banyak untuk mencoba isi toko dan peta.
try {
  const raw = JSON.parse(await readFile(process.env.FISHING_DATA_FILE, 'utf8'))
  if (raw['web|demo'] && raw['web|demo'].money < demoMoney) {
    raw['web|demo'].money = demoMoney
    await writeFile(process.env.FISHING_DATA_FILE, JSON.stringify(raw))
  }
} catch {}

const { startGameApi } = await import('./src/game-api.js')
// 0.0.0.0 = bisa diakses dari komputer lain di jaringan WiFi yang sama (hanya LAN, bukan internet)
startGameApi({ host: '0.0.0.0', preview: true })
console.log(`Preview data demo: http://127.0.0.1:${process.env.PORT}`)
