import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestWaWebVersion,
  Browsers,
} from '@whiskeysockets/baileys'
import pino from 'pino'
import { readFileSync } from 'fs'
import qrcode from 'qrcode-terminal'
import { installSound } from './sound.js'
import { ALLOWED, MY_NUMBER, bare, isAllowedJids } from './src/config.js'
import { installMessageHandler } from './src/message-handler.js'
import { installAutoClean } from './src/autoclean.js'
import { installSpawn } from './src/spawn.js'
import { installRawDebug } from './src/raw-debug.js'
import { startGameApi } from './src/game-api.js'
import { startFreeLLMAPI, stopFreeLLMAPI } from './src/freellmapi.js'

const logger = pino({ level: 'silent' })
const originalInfo = console.info.bind(console)
console.info = (...args) => {
  if (typeof args[0] === 'string' && /^(Closing|Opening) session/.test(args[0])) return
  originalInfo(...args)
}

installRawDebug()
startGameApi({ logger: null })
startFreeLLMAPI()

// Notifikasi ke semua grup aktif (allowed-groups.json) saat bot nyala dan saat bot berhenti (restart dari panel juga lewat sinyal berhenti)
const NOTIF_GROUPS = JSON.parse(readFileSync(new URL('./src/allowed-groups.json', import.meta.url), 'utf8'))
let currentSock = null
let sockOpen = false
let announcedUp = false
let shuttingDown = false

const NOTIF_ON = false // false = notif "Bot nyala" dan "Bot mati" dimatikan

async function notifyGroups(text) {
  if (!NOTIF_ON || !currentSock || !sockOpen) return
  const results = await Promise.allSettled(
    NOTIF_GROUPS.map((jid) =>
      Promise.race([
        currentSock.sendMessage(jid, { text }),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000)),
      ])
    )
  )
  const failed = results.filter((r) => r.status === 'rejected').length
  console.log(`[NOTIF] ${text} terkirim ke ${NOTIF_GROUPS.length - failed}/${NOTIF_GROUPS.length} grup`)
}

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, async () => {
    if (shuttingDown) return
    shuttingDown = true
    stopFreeLLMAPI()
    await notifyGroups('Bot mati')
    process.exit(0)
  })
}

let pairingAsked = false

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('./auth')
  // Versi WhatsApp Web terbaru. Kalau gagal ambil, Baileys pakai versi bawaannya.
  const { version } = await fetchLatestWaWebVersion().catch(() => ({ version: undefined }))
  const msgStore = new Map()
  const sock = makeWASocket({
    version,
    auth: state,
    browser: Browsers.ubuntu('Chrome'),
    logger,
    getMessage: async (key) => msgStore.get(key.id),
  })

  currentSock = sock
  sockOpen = false

  const sound = installSound(sock, {
    logger,
    isAllowedJids,
    msgStore,
    defaultNumber: MY_NUMBER,
  })
  installMessageHandler(sock, { logger, msgStore, ...sound })
  installAutoClean(sock, { logger })
  installSpawn(sock, { logger })
  sock.ev.on('creds.update', saveCreds)

  // Login tanpa QR: kode pairing 8 digit dicetak di console (WhatsApp > Perangkat tertaut > Tautkan dengan nomor telepon)
  if (!state.creds.registered && !pairingAsked) {
    pairingAsked = true
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(MY_NUMBER)
        console.log(`[PAIRING] Kode pairing: ${code}`)
        console.log('[PAIRING] WhatsApp > Perangkat tertaut > Tautkan dengan nomor telepon, masukkan kode ini.')
      } catch (e) {
        console.log('[PAIRING] Gagal minta kode:', e?.message)
      }
    }, 3000)
  }


  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log('Scan this QR code in WhatsApp > Linked Devices:')
      qrcode.generate(qr, { small: true })
    }

    if (connection === 'open') {
      sockOpen = true
      console.log('Connected as', sock.user.id)
      try {
        const lid = await sock.signalRepository?.lidMapping?.getLIDForPN?.(`${MY_NUMBER}@s.whatsapp.net`)
        if (lid) {
          ALLOWED.add(bare(lid))
          console.log('[ALLOWED] Your LID:', bare(lid))
        }
      } catch {}
      if (!announcedUp) {
        announcedUp = true
        notifyGroups('Bot nyala')
      }
    }

    if (connection === 'close') {
      sockOpen = false
      const code = lastDisconnect?.error?.output?.statusCode
      if (!state.creds.registered && code === 408) {
        console.log('[PAIRING] Kode kedaluwarsa sebelum dimasukkan. Jalankan ulang app untuk kode baru.')
      } else if (code !== DisconnectReason.loggedOut) {
        console.log(`Connection closed (kode ${code ?? '-'}: ${lastDisconnect?.error?.message ?? '-'}). Reconnecting...`)
        start()
      } else {
        console.log('Logged out. Remove the auth folder and scan a new QR code.')
      }
    }
  })
}

start()