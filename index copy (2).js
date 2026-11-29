import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from '@whiskeysockets/baileys'
import pino from 'pino'
import qrcode from 'qrcode-terminal'
import { installSound } from './sound.js'
import { ALLOWED, MY_NUMBER, bare, isAllowedJids } from './src/config.js'
import { installMessageHandler } from './src/message-handler.js'
import { installRawDebug } from './src/raw-debug.js'

const logger = pino({ level: 'silent' })
const originalInfo = console.info.bind(console)
console.info = (...args) => {
  if (typeof args[0] === 'string' && /^(Closing|Opening) session/.test(args[0])) return
  originalInfo(...args)
}

installRawDebug()

// Notifikasi ke owner saat bot nyala dan saat bot berhenti (restart dari panel juga lewat sinyal berhenti)
const OWNER_JID = `${MY_NUMBER}@s.whatsapp.net`
const wibNow = () => new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'medium', timeStyle: 'medium' }) + ' WIB'
let currentSock = null
let sockOpen = false
let announcedUp = false
let shuttingDown = false

async function notifyOwner(text) {
  if (!currentSock || !sockOpen) return
  try {
    await Promise.race([
      currentSock.sendMessage(OWNER_JID, { text }),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000)),
    ])
    console.log('[NOTIF] terkirim:', text.split('\n')[0])
  } catch (err) {
    console.log('[NOTIF] gagal:', err.message)
  }
}

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, async () => {
    if (shuttingDown) return
    shuttingDown = true
    await notifyOwner(`🔴 Bot mati (${sig})\n${wibNow()}`)
    process.exit(0)
  })
}

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('./auth')
  const { version } = await fetchLatestBaileysVersion()
  const msgStore = new Map()
  const sock = makeWASocket({
    version,
    auth: state,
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
  sock.ev.on('creds.update', saveCreds)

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
        notifyOwner(`🟢 Bot nyala\n${wibNow()}`)
      }
    }

    if (connection === 'close') {
      sockOpen = false
      const code = lastDisconnect?.error?.output?.statusCode
      if (code !== DisconnectReason.loggedOut) {
        console.log('Connection closed. Reconnecting...')
        start()
      } else {
        console.log('Logged out. Remove the auth folder and scan a new QR code.')
      }
    }
  })
}

start()