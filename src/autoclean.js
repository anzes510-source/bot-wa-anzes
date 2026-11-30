import { readFile, rename, writeFile } from 'node:fs/promises'

// Hapus pesan otomatis di satu grup: setiap LIMIT pesan, semua pesan yang tercatat dihapus,
// kecuali perintah !fishauto dari member. Pesan bot (termasuk gambar) ikut dihapus.
export const CLEAN_GROUP = '120363414336123006@g.us'
const LIMIT = 500
const DELAY_MS = 150
const KEEP = /^!fishauto\b/i
const file = new URL('./autoclean.json', import.meta.url)

let pending = []
let loaded = false
let busy = false
const seen = new Set()

const textOf = (m) =>
  m?.message?.conversation ||
  m?.message?.extendedTextMessage?.text ||
  m?.message?.imageMessage?.caption ||
  m?.message?.videoMessage?.caption ||
  ''

async function load() {
  if (loaded) return
  loaded = true
  try {
    pending = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    pending = []
  }
}

// Penulisan diantre dan lewat file sementara, supaya data tidak tercampur saat dua penulisan bersamaan
let saving = Promise.resolve()
const tmpFile = new URL('./autoclean.json.tmp', import.meta.url)
function save() {
  const data = JSON.stringify(pending)
  saving = saving.then(() => writeFile(tmpFile, data)).then(() => rename(tmpFile, file))
  return saving
}

function remember(id) {
  if (seen.has(id)) return false
  seen.add(id)
  if (seen.size > 3000) seen.delete(seen.values().next().value)
  return true
}

async function track(sock, logger, key) {
  if (!key?.id || key.remoteJid !== CLEAN_GROUP) return
  if (!remember(key.id)) return
  await load()
  pending.push({ remoteJid: key.remoteJid, fromMe: !!key.fromMe, id: key.id, participant: key.participant || undefined })
  await save()
  if (pending.length >= LIMIT && !busy) cleanup(sock, logger)
}

// Hapus daftar pesan satu per satu. Yang gagal dicoba ulang (maks 3 kali), supaya tidak ada pesan yang terlewat
async function deleteAll(sock, list) {
  let ok = 0
  const retry = []
  for (const key of list) {
    const { tries = 0, ...dk } = key
    try {
      await sock.sendMessage(CLEAN_GROUP, { delete: dk })
      ok++
    } catch {
      if (tries < 3) retry.push({ ...dk, tries: tries + 1 })
    }
    await new Promise((r) => setTimeout(r, DELAY_MS))
  }
  return { ok, fail: list.length - ok, retry }
}

async function cleanup(sock, logger) {
  busy = true
  const list = pending
  pending = []
  await save()
  const { ok, fail, retry } = await deleteAll(sock, list)
  if (retry.length) {
    await load()
    pending.push(...retry)
    await save()
  }
  console.log(`[AUTOCLEAN] ${LIMIT} pesan tercapai, hapus ${ok} pesan, gagal ${fail}, dicoba ulang ${retry.length}`)
  busy = false
}

// Hapus semua pesan yang tercatat di grup bermain (dipanggil lewat !hapussemuapesan dari owner)
export async function clearGroup(sock) {
  if (busy) return { busy: true }
  busy = true
  await load()
  const list = pending
  pending = []
  await save()
  const { ok, fail, retry } = await deleteAll(sock, list)
  if (retry.length) {
    pending.push(...retry)
    await save()
  }
  busy = false
  console.log(`[AUTOCLEAN] hapus semua: ${ok} pesan, gagal ${fail}, dicoba ulang ${retry.length}`)
  return { ok, fail }
}

export function installAutoClean(sock, { logger } = {}) {
  // Catat pesan yang dikirim bot ke grup (teks, gambar, stiker)
  const original = sock.sendMessage.bind(sock)
  sock.sendMessage = async (jid, content, ...rest) => {
    const result = await original(jid, content, ...rest)
    if (jid === CLEAN_GROUP && !content?.delete && result?.key) {
      await track(sock, logger, result.key).catch(() => {})
    }
    return result
  }

  // Catat pesan masuk dari member di grup
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return
    for (const msg of messages) {
      if (msg.key?.remoteJid !== CLEAN_GROUP) continue
      if (!KEEP.test(textOf(msg).trim())) {
        await track(sock, logger, msg.key).catch(() => {})
      } else {
        remember(msg.key.id)
      }
    }
  })

  console.log(`[AUTOCLEAN] aktif di grup ${CLEAN_GROUP}, batas ${LIMIT} pesan`)
}
