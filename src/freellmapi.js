// Menjalankan FreeLLMAPI (folder freellmapi/) sebagai proses anak di port internal 23852.
// Hanya listen di 127.0.0.1, jadi tidak terbuka ke internet. Bot memakainya lewat http://127.0.0.1:23852/v1.
// Port ini sengaja tidak memakai PORT dari panel (12255) supaya tidak bentrok dengan bot.
import { spawn } from 'child_process'
import { existsSync } from 'fs'
import { fileURLToPath } from 'url'
import path from 'path'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'freellmapi')
const ENTRY = path.join(ROOT, 'server', 'dist', 'index.js')
export const FREELLMAPI_PORT = '23852'

let child = null
let stopping = false

function forward(stream, tag) {
  let buf = ''
  stream.on('data', (chunk) => {
    buf += chunk.toString()
    let i
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trimEnd()
      buf = buf.slice(i + 1)
      if (line) console.log(`[FREELLMAPI${tag}] ${line}`)
    }
  })
}

export function startFreeLLMAPI() {
  if (!existsSync(ENTRY)) {
    console.log('[FREELLMAPI] server/dist/index.js belum ada, jalankan build dulu. Lewati.')
    return
  }
  child = spawn(process.execPath, [ENTRY], {
    cwd: ROOT,
    env: {
      ...process.env,
      FREELLMAPI_PORT,
      FREELLMAPI_HOST: '127.0.0.1',
      HOST: '127.0.0.1',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  forward(child.stdout, '')
  forward(child.stderr, ' ERR')
  console.log(`[FREELLMAPI] jalan di http://127.0.0.1:${FREELLMAPI_PORT} (pid ${child.pid})`)
  child.on('exit', (code) => {
    child = null
    if (stopping) return
    console.log(`[FREELLMAPI] berhenti (kode ${code}). Coba nyalakan lagi 15 detik lagi.`)
    setTimeout(startFreeLLMAPI, 15000)
  })
}

export function stopFreeLLMAPI() {
  stopping = true
  if (child) child.kill('SIGTERM')
}
