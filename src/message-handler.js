import { readFile, writeFile } from 'node:fs/promises'
import { downloadMediaMessage } from '@whiskeysockets/baileys'
import { bare, chatJids, isAllowedJids, learnLid } from './config.js'
import { imageToSticker, videoToMp3, videoToParts, videoToSticker } from './media.js'
import { playGame } from './games.js'
import { handleTikTok } from './tiktok.js'
import { downloadInstagramPhoto, downloadInstagramPhotos, downloadSocial, SOCIAL_URL } from './social.js'
import { randomRoast } from './roast.js'
import { fetchNews, fetchTrends } from './news.js'
import { fetchScores } from './scores.js'
import { absen, streak } from './streak.js'
import { fetchForex } from './forex.js'
import { ITEMS, drawGacha, getInventory, grantItem, rewardStreak, useItem } from './gacha.js'
import { buyItem, giveShopItem, fish, fishCollection, fishInfoText, fishLeaderboardRows, fishLeaderboardText, fishdexText, fishValue, gearStatus, levelInfoFor, sellFish, setPlayerName, stealFish, useJimat } from './fishing.js'
import { renderInventoryCard, renderGear, renderShop, renderShopInfo, renderFishdex, renderLeaderboard, renderLevel } from './inventory-card.js'
import { SHOP, SHOP_ORDER, findShopItem, restockLabel, shopInfoText } from './shop.js'
import { fmtRate, fmtUsd, parseQty } from './money.js'
import { ANNOUNCE_RARITY, catchImage } from './catch-card.js'
import { isAutoRunning, startAuto, stopAuto } from './autofish.js'
import { fetchStandings, STANDING_LEAGUES } from './standings.js'
import { menuFor } from './menu.js'
import { blackjackReply } from './blackjack.js'
import { isBotPaused, loadBotPause, setBotPaused } from './botpause.js'
import { CATEGORIES, categoryOf, featuresText, isCategoryOn, loadGroupFeatures, setAllCategories, setCategory } from './groupfeatures.js'
import { isSpoiler, spoilerCommand } from './antispoiler.js'
import { CLEAN_GROUP, clearGroup } from './autoclean.js'
import { latestUpdateText } from './update-notes.js'
import { activateGroup, deactivateGroup, grantUser, isGranted, isGroupActive, isOwner, listActiveGroups, listGranted, loadAccess, revokeUser } from './access.js'
import { runGemini } from './gemini-cmd.js'
import { runOpenRouter } from './openrouter-cmd.js'
import { runAiAgent } from './ai-agent.js'

// Stiker WebP animasi harus diberi flag isAnimated, kalau tidak WhatsApp menampilkannya sebagai diam (Baileys tidak mendeteksi sendiri)
function isAnimatedWebp(buf) {
  return buf.length >= 21 &&
    buf.toString('latin1', 0, 4) === 'RIFF' &&
    buf.toString('latin1', 8, 12) === 'WEBP' &&
    buf.toString('latin1', 12, 16) === 'VP8X' &&
    (buf[20] & 0x02) !== 0
}

export function installMessageHandler(sock, { logger, msgStore, sendRaw, buildSoundSticker }) {
  const sentIds = new Set()
  const pendingVisuals = new Map()
const mutedMembers = new Map()
const muteFile = new URL('./muted-members.json', import.meta.url)
let muteLoaded = false

async function loadMutedMembers() {
  if (muteLoaded) return

  try {
    const data = JSON.parse(await readFile(muteFile, 'utf8'))
    for (const [jid, members] of Object.entries(data)) {
      mutedMembers.set(jid, new Set(members))
    }
  } catch {
    // File belum ada, mulai dengan daftar kosong
  }

  muteLoaded = true
}

async function saveMutedMembers() {
  const data = Object.fromEntries(
    [...mutedMembers].map(([jid, members]) => [jid, [...members]])
  )
  await writeFile(muteFile, JSON.stringify(data, null, 2))
}

  const bannedAudio = new Set()
  const bannedFile = new URL('./banned-audio.json', import.meta.url)
  let bannedLoaded = false

  async function loadBannedAudio() {
    if (bannedLoaded) return
    try {
      for (const hash of JSON.parse(await readFile(bannedFile, 'utf8'))) bannedAudio.add(hash)
    } catch {
      // File belum ada, mulai dengan daftar kosong
    }
    bannedLoaded = true
  }

  async function saveBannedAudio() {
    await writeFile(bannedFile, JSON.stringify([...bannedAudio], null, 2))
  }

  // Sidik jari file audio/stiker dari WhatsApp (sama untuk file yang sama)
  function mediaHash(message) {
    const node = message?.audioMessage || message?.stickerMessage || message?.documentMessage
    return node?.fileSha256 ? Buffer.from(node.fileSha256).toString('base64') : null
  }

  // Pesan yang sedang diproses: balasan dikirim sebagai reply ke pesan perintah
  let currentMsg = null

  const send = async (jid, content, replyTo = null) => {
    const target = replyTo || (currentMsg && currentMsg.key.remoteJid === jid ? currentMsg : null)
    const quoted = target ? { quoted: target } : undefined
    // Kalau balasan dengan kutipan gagal (pesan asal tidak bisa dikutip), kirim ulang tanpa kutipan supaya bot tidak crash
    const result = await sock.sendMessage(jid, content, quoted).catch((err) => {
      if (!quoted) throw err
      console.warn('[SEND] kutipan gagal, kirim tanpa kutipan:', err?.message)
      return sock.sendMessage(jid, content)
    })
    if (result?.key?.id) {
      sentIds.add(result.key.id)
      if (result.message) msgStore.set(result.key.id, result.message)
    }
    return result
  }

  const download = (message) => downloadMediaMessage(message, 'buffer', {}, {
    logger,
    reuploadRequest: sock.updateMediaMessage,
  })

  const deleteSource = async (jid, key) => {
    if (!key) return
    try {
      await sock.sendMessage(jid, { delete: key })
    } catch (error) {
      console.error('[DELETE] Failed:', error.message)
    }
  }

  async function sendSoundSticker(jid, visualBuffer, visualExt, audioBuffer = null) {
    const { webp, ogg, seconds } = await videoToParts(visualBuffer, audioBuffer, visualExt)
    console.log('[SOUND] WebP:', (webp.length / 1024).toFixed(0), 'KB | OGG:',
      (ogg.length / 1024).toFixed(0), 'KB | duration metadata:', seconds, 's')
    const result = await send(jid, { sticker: webp, isAnimated: true })
    console.log('[SOUND] Sent | id:', result?.key?.id)
    if (ogg?.length) {
      const audio = await send(jid, { audio: ogg, mimetype: 'audio/ogg; codecs=opus', ptt: true, seconds })
      console.log('[SOUND] Audio sent | id:', audio?.key?.id)
    }
  }

  // Simpan kunci pesan terakhir per grup, dipakai perintah !hapus10
  const recentKeys = new Map()
  const rememberRecent = (jid, key) => {
    const list = recentKeys.get(jid) || []
    list.push({ remoteJid: jid, fromMe: !!key.fromMe, id: key.id, participant: key.participant || undefined })
    if (list.length > 30) list.shift()
    recentKeys.set(jid, list)
  }

  sock.ev.on('messages.upsert', async ({ messages }) => {
    for (const msg of messages) {
      if (sentIds.has(msg.key.id)) continue
      currentMsg = msg

      learnLid(msg.key)
      if (!isAllowedJids(chatJids(msg.key))) {
        console.log('[IGNORED] chat:', msg.key.remoteJid, '| alt:', msg.key.remoteJidAlt)
        continue
      }
      if (!msg.message) continue
      if (msg.key.remoteJid?.endsWith('@g.us')) rememberRecent(msg.key.remoteJid, msg.key)

      const jid = msg.key.remoteJid
      const message = msg.message
      const text = message.conversation || message.extendedTextMessage?.text || ''
      const sender = msg.key.participant || msg.key.participantAlt || ''
      const pairKey = `${jid}|${sender}`

// AKSES: grup yang sudah diaktifkan owner (semua member boleh), chat pribadi hanya owner/nomor izin
      await loadAccess()
      const isGroup = jid.endsWith('@g.us')
      const firstWord = text.trim().toLowerCase().split(/\s+/)[0]

      if (isGroup && ['!aktifgrup', '!nonaktifgrup'].includes(firstWord)) {
        if (!isOwner(msg.key)) {
          await send(jid, { text: 'Hanya owner bot yang bisa mengatur grup.' })
          continue
        }
        if (firstWord === '!aktifgrup') {
          await activateGroup(jid)
          await send(jid, { text: 'Grup ini sudah diaktifkan. Semua member bisa pakai bot di sini.' })
        } else {
          await deactivateGroup(jid)
          await send(jid, { text: 'Grup ini dinonaktifkan. Bot tidak merespon lagi di sini.' })
        }
        continue
      }

      // TUTUP / BUKA BOT (owner saja). Saat tertutup, bot tidak merespon siapa pun kecuali !bukabot dari owner
      await loadBotPause()
      const botCmd = text.trim().toLowerCase()
      if (botCmd === '!hapussemuapesan') {
        if (!isOwner(msg.key)) continue
        if (jid !== CLEAN_GROUP) {
          await send(jid, { text: 'Perintah ini hanya bisa dipakai di grup bermain bot.' })
          continue
        }
        const result = await clearGroup(sock)
        if (result.busy) await send(jid, { text: 'Penghapusan sedang berjalan, coba lagi sebentar.' })
        continue
      }
      // !update: owner kirim info update bot (isi di update-notes.js) ke semua grup aktif
      if (text.trim().toLowerCase() === '!update') {
        if (!isOwner(msg.key)) continue
        const body = latestUpdateText()
        const targets = listActiveGroups()
        let sent = 0
        for (const gid of targets) {
          try {
            await send(gid, { text: body })
            sent++
          } catch (err) {
            logger?.warn?.({ err }, `[UPDATE] gagal kirim ke ${gid}`)
          }
          await new Promise((r) => setTimeout(r, 1000))
        }
        await send(jid, { text: `Update terkirim ke ${sent} dari ${targets.length} grup.` })
        continue
      }
      // !gemini: owner saja, Gemini CLI mengerjakan tugas coding di project
      if (firstWord === '!gemini') {
        console.log('[GEMINI] perintah masuk | chat:', jid, '| owner:', isOwner(msg.key))
        if (!isOwner(msg.key)) continue
        const prompt = text.trim().slice('!gemini'.length).trim()
        if (!prompt) {
          await send(jid, { text: 'Format: !gemini <perintah>\nContoh: !gemini tambah perintah !halo yang balas Halo!' })
          continue
        }
        await send(jid, { text: 'Gemini sedang mengerjakan, tunggu sebentar...' })
        const reply = await runGemini(prompt)
        await send(jid, { text: reply })
        continue
      }
      // !aicode: owner saja, agen AI bisa baca dan ubah file project (dibackup dulu)
      if (firstWord === '!aicode') {
        if (!isOwner(msg.key)) continue
        const task = text.trim().slice('!aicode'.length).trim()
        if (!task) {
          await send(jid, { text: 'Format: !aicode <perintah>\nContoh: !aicode tambah perintah !halo yang balas Halo!' })
          continue
        }
        await send(jid, { text: 'AI agen sedang mengerjakan, bisa beberapa menit...' })
        const reply = await runAiAgent(task)
        await send(jid, { text: reply })
        continue
      }
      // !ai: owner saja, tanya AI lewat OpenRouter
      if (firstWord === '!ai') {
        if (!isOwner(msg.key)) continue
        const prompt = text.trim().slice('!ai'.length).trim()
        if (!prompt) {
          await send(jid, { text: 'Format: !ai <pertanyaan>\nContoh: !ai jelaskan apa itu bot WA' })
          continue
        }
        await send(jid, { text: 'AI sedang menjawab, tunggu sebentar...' })
        const reply = await runOpenRouter(prompt)
        await send(jid, { text: reply })
        continue
      }
      if (botCmd === '!tutupbot' || botCmd === '!bukabot') {
        if (!isOwner(msg.key)) continue
        if (botCmd === '!tutupbot') {
          if (isBotPaused()) {
            await send(jid, { text: 'Bot sudah tertutup.' })
          } else {
            await setBotPaused(true)
            await send(jid, { text: 'Bot ditutup. Tidak ada perintah yang dijawab sampai owner ketik !bukabot.' })
          }
        } else if (!isBotPaused()) {
          await send(jid, { text: 'Bot sudah terbuka.' })
        } else {
          await setBotPaused(false)
          await send(jid, { text: 'Bot dibuka lagi. Ketik !menu untuk melihat fitur.' })
        }
        continue
      }
      if (isBotPaused()) continue

      const allowed = isGroup ? isGroupActive(jid) : isGranted(msg.key)
      if (!allowed) {
        console.log('[NO ACCESS]', isGroup ? jid : sender)
        continue
      }

      // PENGATURAN FITUR PER GRUP (owner saja)
      await loadGroupFeatures()
      if (['!groupfitur', '!enablefitur', '!disablefitur', '!fiturall', '!fiturnone'].includes(firstWord)) {
        if (!isOwner(msg.key)) {
          await send(jid, { text: 'Hanya owner bot yang bisa mengatur fitur grup.' })
          continue
        }
        if (!isGroup) {
          await send(jid, { text: 'Pengaturan fitur dilakukan di grup yang mau diatur.' })
          continue
        }
        const arg = text.trim().toLowerCase().split(/\s+/)[1]?.replace(/^!/, '') || ''
        if (firstWord === '!groupfitur') {
          await send(jid, { text: `⚙️ *FITUR GRUP INI*\n\n${featuresText(jid)}` })
        } else if (firstWord === '!fiturall' || firstWord === '!fiturnone') {
          const on = firstWord === '!fiturall'
          await setAllCategories(jid, on)
          await send(jid, { text: on ? 'Semua fitur diaktifkan di grup ini.' : 'Semua fitur dinonaktifkan di grup ini.' })
        } else if (!CATEGORIES.includes(arg)) {
          await send(jid, { text: `Pakai: ${firstWord} <kategori>\nKategori: ${CATEGORIES.join(', ')}` })
        } else {
          const on = firstWord === '!enablefitur'
          await setCategory(jid, arg, on)
          await send(jid, { text: `${on ? '✅ Diaktifkan' : '⛔ Dinonaktifkan'}: !${arg} di grup ini.` })
        }
        continue
      }

      // CEK FITUR PER GRUP: kategori yang nonaktif tidak dijalankan di grup itu (berlaku juga untuk owner)
      if (isGroup) {
        const gateText = text || message.videoMessage?.caption || message.imageMessage?.caption || message.documentMessage?.caption || ''
        const cat = categoryOf(gateText)
        if (cat && !isCategoryOn(jid, cat)) {
          // Kata tanpa "!" (handler kick lama) diam saja, supaya chat biasa tidak dibalas
          if (gateText.trim().startsWith('!')) {
            await send(jid, { text: '⛔ FITUR TIDAK TERSEDIA\n\nMaaf, fitur ini tidak diaktifkan untuk grup ini.\n\nSilakan gunakan fitur yang tersedia di grup ini.' })
          }
          continue
        }
      }

// ANTI SPOILER: !spoiler untuk atur (admin grup / owner), pesan member yang memuat kata spoiler dihapus
      if (isGroup && firstWord === '!spoiler') {
        const metadata = await sock.groupMetadata(jid).catch(() => null)
        const adminIds = (metadata?.participants || []).filter(p => p.admin === 'admin' || p.admin === 'superadmin').map(p => p.id)
        const senderIds = [msg.key.participant, msg.key.participantAlt].filter(Boolean)
        if (!isOwner(msg.key) && !senderIds.some(id => adminIds.includes(id))) {
          await send(jid, { text: 'Hanya admin grup yang bisa mengatur anti spoiler.' })
          continue
        }
        await send(jid, { text: await spoilerCommand(jid, text) })
        continue
      }

// HAPUS 10 PESAN TERAKHIR (admin grup / owner)
      if (isGroup && firstWord === '!hapus10') {
        const metadata = await sock.groupMetadata(jid).catch(() => null)
        const adminIds = (metadata?.participants || []).filter(p => p.admin === 'admin' || p.admin === 'superadmin').map(p => p.id)
        const senderIds = [msg.key.participant, msg.key.participantAlt].filter(Boolean)
        if (!isOwner(msg.key) && !senderIds.some(id => adminIds.includes(id))) {
          await send(jid, { text: 'Hanya admin grup yang bisa pakai perintah ini.' })
          continue
        }
        const targets = (recentKeys.get(jid) || []).filter(k => k.id !== msg.key.id).slice(-10)
        let done = 0
        for (const key of targets) {
          try {
            await sock.sendMessage(jid, { delete: key })
            done++
          } catch (error) {
            console.error('[HAPUS10] Failed:', error.message)
          }
        }
        recentKeys.set(jid, [])
        await send(jid, { text: `Menghapus ${done} pesan terakhir.` })
        continue
      }

// AUTO DELETE MUTED MEMBER MESSAGES
      if (jid.endsWith('@g.us')) {
        await loadMutedMembers()

        const groupMuted = mutedMembers.get(jid)
        const senderKeys = [msg.key.participant, msg.key.participantAlt].filter(Boolean)
        const isMuted = senderKeys.some(id => groupMuted?.has(id))

        if (isMuted) {
          try {
            await sock.sendMessage(jid, {
              delete: msg.key
            })
            console.log('[MUTE] Deleted message from:', sender)
          } catch (error) {
            console.error('[MUTE] Delete failed:', error)
          }
          continue
        }
      }

// AUTO DELETE SPOILER (teks dan caption)
      if (isGroup && !msg.key.fromMe && !text.trim().startsWith('!')) {
        const spoilerText = text || message.imageMessage?.caption || message.videoMessage?.caption || message.documentMessage?.caption || ''
        if (await isSpoiler(jid, spoilerText)) {
          await deleteSource(jid, msg.key)
          console.log('[SPOILER] Deleted from:', sender)
          continue
        }
      }

// AUTO DELETE BANNED AUDIO / STIKER
      if (jid.endsWith('@g.us')) {
        await loadBannedAudio()
        const hash = mediaHash(message)
        if (hash && bannedAudio.has(hash)) {
          await deleteSource(jid, msg.key)
          console.log('[BANNED AUDIO] Deleted from:', sender)
          continue
        }
      }

// ATUR IZIN (owner saja)
      const accessCmd = text.trim().toLowerCase().split(/\s+/)
      if (['!izin', '!cabut', '!daftarizin'].includes(accessCmd[0])) {
        if (!isOwner(msg.key)) {
          await send(jid, { text: 'Hanya owner bot yang bisa mengatur izin.' })
          continue
        }
        const number = (accessCmd[1] || '').replace(/\D/g, '')
        if (accessCmd[0] === '!daftarizin') {
          const list = listGranted()
          await send(jid, { text: list.length
            ? 'Nomor yang punya izin:\n' + list.map((n) => '• ' + n).join('\n')
            : 'Belum ada nomor yang diberi izin.' })
        } else if (!number) {
          await send(jid, { text: `Pakai: ${accessCmd[0]} 628xxxxxxxxxx` })
        } else if (accessCmd[0] === '!izin') {
          await grantUser(number)
          await send(jid, { text: `Nomor ${number} sekarang bisa pakai bot.` })
        } else {
          await revokeUser(number)
          await send(jid, { text: `Izin nomor ${number} dicabut.` })
        }
        continue
      }

// BAN / UNBAN AUDIO / STIKER (balas pesannya, admin saja)
      if (jid.endsWith('@g.us') && ['!banaudio', '!unbanaudio'].includes(text.trim().toLowerCase())) {
        const command = text.trim().toLowerCase()
        const metadata = await sock.groupMetadata(jid)
        const admins = metadata.participants
          .filter(p => p.admin === 'admin' || p.admin === 'superadmin')
          .map(p => p.id)
        const senderIds = [msg.key.participant, msg.key.participantAlt].filter(Boolean)

        if (!senderIds.some(id => admins.includes(id))) {
          await send(jid, { text: 'Hanya admin grup yang bisa menggunakan perintah ini.' })
          continue
        }

        const ctx = message.extendedTextMessage?.contextInfo
        const hash = ctx?.quotedMessage ? mediaHash(ctx.quotedMessage) : null

        if (!hash) {
          await send(jid, { text: `Balas audio atau stiker yang mau di-${command === '!banaudio' ? 'ban' : 'buka'}, lalu ketik ${command}.` })
          continue
        }

        await loadBannedAudio()
        if (command === '!banaudio') {
          bannedAudio.add(hash)
          await saveBannedAudio()
          await deleteSource(jid, { remoteJid: jid, id: ctx.stanzaId, participant: ctx.participant, fromMe: false })
          await send(jid, { text: 'Audio/stiker dibanned. Kiriman yang sama bakal langsung dihapus.' })
        } else {
          bannedAudio.delete(hash)
          await saveBannedAudio()
          await send(jid, { text: 'Audio/stiker dibuka lagi.' })
        }
        continue
      }

// LOCK / UNLOCK MEMBER
      await loadMutedMembers()

      if (jid.endsWith('@g.us') &&
          (text.trim().toLowerCase().startsWith('!lock') ||
           text.trim().toLowerCase().startsWith('!unlock'))) {

        const command = text.trim().toLowerCase().split(/\s+/)[0]
        const metadata = await sock.groupMetadata(jid)

        const senderIds = [
          msg.key.participant,
          msg.key.participantAlt
        ].filter(Boolean)

        const admins = metadata.participants
          .filter(p => p.admin === 'admin' || p.admin === 'superadmin')
          .map(p => p.id)

        if (!senderIds.some(id => admins.includes(id))) {
          await send(jid, { text: 'Hanya admin yang bisa menggunakan perintah ini.' })
          continue
        }

        let target = message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]

        if (!target) {
          // Tanpa mention: cocokkan nomor yang diketik (mis. !lock +62 813-1748-6721 atau 0813...)
          let digits = text.trim().replace(/^!(un)?lock/i, '').replace(/\D/g, '')
          if (digits.startsWith('0')) digits = '62' + digits.slice(1)
          if (digits.length >= 8) {
            const hit = metadata.participants.find(p =>
              [p.id, p.phoneNumber].filter(Boolean).some(id => id.split('@')[0].replace(/\D/g, '') === digits)
            )
            if (hit) target = hit.phoneNumber || hit.id
          }
        }

        if (!target) {
          await send(jid, { text: `Gunakan ${command} @member atau ${command} <nomor>` })
          continue
        }

        const targetParticipant = metadata.participants.find(p =>
          p.id === target || p.phoneNumber === target
        )

        if (!targetParticipant) {
          await send(jid, { text: 'Member tidak ditemukan.' })
          continue
        }

        if (targetParticipant.admin) {
          await send(jid, { text: 'Admin tidak bisa dikunci.' })
          continue
        }

        const lockTargetKeys = [targetParticipant.id, targetParticipant.phoneNumber, target]
          .filter(Boolean).map((id) => `${jid}|${id}`)
        if (command === '!lock' && await useItem(lockTargetKeys, 'antilock')) {
          await send(jid, { text: '🛡️ Target dilindungi Anti Lock! Perintah dibatalkan.' })
          continue
        }

        if (!mutedMembers.has(jid)) {
          mutedMembers.set(jid, new Set())
        }

        const groupMuted = mutedMembers.get(jid)

        if (command === '!lock') {
          ;[targetParticipant.id, targetParticipant.phoneNumber].filter(Boolean).forEach(id => groupMuted.add(id))
          await saveMutedMembers()
          await send(jid, { text: 'Member berhasil dibungkam.' })
        } else {
          ;[targetParticipant.id, targetParticipant.phoneNumber].filter(Boolean).forEach(id => groupMuted.delete(id))
          await saveMutedMembers()
          await send(jid, { text: 'Member berhasil dibuka bungkamnya.' })
        }

        continue
      }

// KICK / DEMOTE MEMBER (admin saja, kebal kalau punya item Anti Kick / Anti Demote)
      if (jid.endsWith('@g.us') && ['!kick', '!demote'].includes(text.trim().toLowerCase().split(/\s+/)[0])) {
        const command = text.trim().toLowerCase().split(/\s+/)[0]
        const metadata = await sock.groupMetadata(jid)
        const admins = metadata.participants
          .filter(p => p.admin === 'admin' || p.admin === 'superadmin')
          .map(p => p.id)
        const senderIds = [msg.key.participant, msg.key.participantAlt].filter(Boolean)

        if (!senderIds.some(id => admins.includes(id))) {
          await send(jid, { text: 'Hanya admin grup yang bisa menggunakan perintah ini.' })
          continue
        }

        const target = message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
        if (!target) {
          await send(jid, { text: `Gunakan ${command} @member` })
          continue
        }

        const targetParticipant = metadata.participants.find(p =>
          p.id === target || p.phoneNumber === target
        )
        if (!targetParticipant) {
          await send(jid, { text: 'Member tidak ditemukan.' })
          continue
        }

        const targetKeys = [targetParticipant.id, targetParticipant.phoneNumber, target]
          .filter(Boolean).map((id) => `${jid}|${id}`)

        if (command === '!kick') {
          if (targetParticipant.admin) {
            await send(jid, { text: 'Admin tidak bisa di-kick.' })
            continue
          }
          if (await useItem(targetKeys, 'antikick')) {
            await send(jid, { text: '🔓 Target dilindungi Anti Kick! Perintah dibatalkan.' })
            continue
          }
          try {
            await sock.groupParticipantsUpdate(jid, [targetParticipant.id], 'remove')
            await send(jid, { text: 'Member dikeluarkan dari grup.' })
          } catch (error) {
            console.error('[KICK] Failed:', error.message)
            await send(jid, { text: 'Gagal mengeluarkan member. Pastikan bot jadi admin grup.' })
          }
        } else {
          if (!targetParticipant.admin) {
            await send(jid, { text: 'Target bukan admin.' })
            continue
          }
          if (await useItem(targetKeys, 'antidemote')) {
            await send(jid, { text: '👑 Target dilindungi Anti Demote! Perintah dibatalkan.' })
            continue
          }
          try {
            await sock.groupParticipantsUpdate(jid, [targetParticipant.id], 'demote')
            await send(jid, { text: 'Status admin member dicabut.' })
          } catch (error) {
            console.error('[DEMOTE] Failed:', error.message)
            await send(jid, { text: 'Gagal mencabut admin. Pastikan bot jadi admin grup.' })
          }
        }
        continue
      }

// TUTUP / BUKA GRUP (hanya admin yang bisa chat)
      if (jid.endsWith('@g.us') && ['!tutup', '!buka'].includes(text.trim().toLowerCase())) {
        const metadata = await sock.groupMetadata(jid)
        const admins = metadata.participants
          .filter(p => p.admin === 'admin' || p.admin === 'superadmin')
          .map(p => p.id)

        if (!admins.includes(sender)) {
          await send(jid, { text: 'Hanya admin grup yang bisa menggunakan perintah ini.' })
          continue
        }

        const botJid = sock.user.id.split(':')[0]
        const botLid = sock.user.lid?.split(':')[0]
        const botAdmin = metadata.participants.find(p => {
          const participantId = p.id.split('@')[0]
          return participantId === botJid || participantId === botLid
        })

        if (!botAdmin || !botAdmin.admin) {
          await send(jid, { text: 'Bot harus menjadi admin grup.' })
          continue
        }

        const closing = text.trim().toLowerCase() === '!tutup'
        try {
          await sock.groupSettingUpdate(jid, closing ? 'announcement' : 'not_announcement')
          await send(jid, { text: closing
            ? 'Grup ditutup. Hanya admin yang bisa kirim pesan. Ketik !buka untuk membuka lagi.'
            : 'Grup dibuka. Semua member bisa kirim pesan lagi.' })
        } catch (error) {
          console.error('[GROUP] Setting failed:', error)
          await send(jid, { text: 'Gagal mengubah pengaturan grup.' })
        }
        continue
      }

// KICK MEMBER

      if (text.trim().toLowerCase().startsWith('kick')) {
        if (!jid.endsWith('@g.us')) {
          await send(jid, { text: 'Perintah ini hanya bisa digunakan di grup.' })
          continue
        }

        const metadata = await sock.groupMetadata(jid)
        const admins = metadata.participants
          .filter(p => p.admin === 'admin' || p.admin === 'superadmin')
          .map(p => p.id)

        if (!admins.includes(sender)) {
          await send(jid, { text: 'Hanya admin grup yang bisa menggunakan perintah ini.' })
          continue
        }

      const botJid = sock.user.id.split(':')[0]
const botLid = sock.user.lid?.split(':')[0]

const botAdmin = metadata.participants.find(p => {
  const participantId = p.id.split('@')[0]
  return participantId === botJid || participantId === botLid
})

if (!botAdmin || !botAdmin.admin) {
  await send(jid, { text: 'Bot harus menjadi admin grup.' })
  continue
}

        const target = msg.message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]

        if (!target) {
          await send(jid, { text: 'Gunakan: kick @tag' })
          continue
        }

        const targetParticipant = metadata.participants.find(p =>
          p.id === target || p.id.split('@')[0] === target.split('@')[0]
        )

        if (!targetParticipant) {
          await send(jid, { text: 'Member tidak ditemukan.' })
          continue
        }

        if (targetParticipant.admin) {
          await send(jid, { text: 'Tidak bisa mengeluarkan admin grup.' })
          continue
        }

        try {
          await sock.groupParticipantsUpdate(jid, [targetParticipant.id], 'remove')
          await send(jid, { text: 'Member berhasil dikeluarkan.' })
        } catch (error) {
          console.error('[KICK] Failed:', error)
          await send(jid, { text: 'Gagal mengeluarkan member.' })
        }

        continue
      }

      if (text.trim().toLowerCase() === '!audio') {
        if (pendingVisuals.has(pairKey)) {
          await send(jid, { text: 'agk nunggu audio. kirim audio e disini;dak pake caption.' })
        } else {
          await send(jid, { text: 'I don’t have a visual waiting. Send a GIF or video with the caption !ASticker first.' })
        }
        continue
      }

      const gameReply = playGame(text)
      if (gameReply) {
        await send(jid, { text: gameReply })
        continue
      }

      const bjReply = blackjackReply(`${jid}|${sender || jid}`, text)
      if (bjReply) {
        await send(jid, { text: bjReply })
        continue
      }

      if (/^!igf\b/i.test(text.trim())) {
        const link = text.match(SOCIAL_URL)
        if (!link) {
          await send(jid, { text: 'Pakai: !igf <link post Instagram>' })
          continue
        }
        await send(jid, { text: 'sabar, lagi ambil foto' })
        try {
          let buffers
          try {
            buffers = await downloadInstagramPhotos(link[0])
          } catch (galleryErr) {
            console.error('[IGF] gallery-dl gagal, pakai thumbnail:', galleryErr?.message || galleryErr)
            buffers = [(await downloadInstagramPhoto(link[0])).buffer]
          }
          for (let i = 0; i < buffers.length; i++) {
            await send(jid, { image: buffers[i], mimetype: 'image/jpeg', caption: buffers.length > 1 ? `${i + 1}/${buffers.length}` : undefined })
          }
        } catch (err) {
          console.error('[IGF] Failed:', err?.message || err)
          await send(jid, { text: 'Gagal ambil foto. Pastikan post-nya berisi foto dan akunnya publik.' })
        }
        continue
      }

      if (/^!(ig|yta|yt)\b/i.test(text.trim())) {
        const cmd = text.trim().split(/\s+/)[0].toLowerCase()
        const link = text.match(SOCIAL_URL)
        if (!link) {
          await send(jid, { text: cmd === '!ig' ? 'Pakai: !ig <link Instagram>'
            : cmd === '!yt' ? 'Pakai: !yt <link YouTube>'
              : 'Pakai: !yta <link YouTube>' })
          continue
        }
        const isAudio = cmd === '!yta'
        await send(jid, { text: isAudio ? 'sabar, lagi ambil audio' : 'sabar, lagi unduh video' })
        try {
          const result = await downloadSocial(isAudio ? 'audio' : 'video', link[0])
          if (result.kind === 'audio') {
            await send(jid, { audio: result.buffer, mimetype: 'audio/mpeg', fileName: 'audio.mp3' })
          } else {
            await send(jid, { video: result.buffer, mimetype: 'video/mp4' })
          }
          await deleteSource(jid, msg.key)
        } catch (error) {
          console.error('[SOCIAL] Failed:', error.message)
          await send(jid, { text: 'Gagal mengunduh. Pastikan link benar, tidak privat, dan ukuran di bawah 60 MB.' })
        }
        continue
      }

      if (/^!tt[va]\b/i.test(text.trim())) {
        const wantsVideo = /^!ttv\b/i.test(text.trim())
        const isUsage = !/tiktok\.com\//i.test(text)
        if (isUsage) {
          await send(jid, { text: wantsVideo ? 'Pakai: !ttv <link video TikTok>' : 'Pakai: !tta <link video TikTok>' })
          continue
        }
        await send(jid, { text: wantsVideo ? 'sabar, lagi unduh video/foto TikTok' : 'sabar, lagi ambil audio TikTok' })
        const result = await handleTikTok(text)
        if (result.kind === 'video') {
          await send(jid, { video: result.buffer, mimetype: 'video/mp4' })
        } else if (result.kind === 'audio') {
          await send(jid, { audio: result.buffer, mimetype: 'audio/mpeg', fileName: 'tiktok-audio.mp3' })
        } else if (result.kind === 'photos') {
          for (let i = 0; i < result.buffers.length; i++) {
            const caption = i === 0 && result.total > result.buffers.length
              ? `Foto TikTok: ${result.buffers.length} dari ${result.total} foto pertama`
              : undefined
            await send(jid, { image: result.buffers[i], caption })
          }
        } else {
          await send(jid, { text: result.text })
        }
        if (result.kind === 'video' || result.kind === 'audio' || result.kind === 'photos') await deleteSource(jid, msg.key)
        continue
      }

      if (text.trim().toLowerCase() === '!berita') {
        await send(jid, { text: 'sabar, lagi ambil berita terkini' })
        try {
          const sections = await fetchNews(3)
          if (!sections.length) throw new Error('kosong')
          const body = sections.map((s) => `*📰 ${s.name}*\n` + s.items.map((n, i) => `${i + 1}. ${n.title}\n   ${n.link}`).join('\n\n')).join('\n\n────────────\n\n')
          await send(jid, { text: '*BERITA TERKINI*\n\n' + body })
        } catch (error) {
          console.error('[NEWS] Failed:', error.message)
          await send(jid, { text: 'Gagal ambil berita sekarang. Coba lagi nanti.' })
        }
        continue
      }

      const scoreMatch = text.trim().toLowerCase().match(/^!info(ucl|laliga|inggris|belanda)$/)
      if (scoreMatch) {
        await send(jid, { text: 'sabar, lagi ambil skor' })
        try {
          const { name, lines, upcoming } = await fetchScores(scoreMatch[1])
          const body = lines.length ? lines.join('\n\n') : 'Hari ini tidak ada pertandingan.'
          const next = upcoming.length ? `\n\n*JADWAL 7 HARI KE DEPAN*\n\n${upcoming.join('\n\n')}` : ''
          await send(jid, { text: `*⚽ ${name.toUpperCase()}*\n\n${body}${next}` })
        } catch (error) {
          console.error('[SCORE] Failed:', error.message)
          await send(jid, { text: 'Gagal ambil skor sekarang. Coba lagi nanti.' })
        }
        continue
      }

      if (text.trim().toLowerCase() === '!viral') {
        await send(jid, { text: 'sabar, lagi ambil yang lagi viral' })
        try {
          const items = await fetchTrends(10)
          if (!items.length) throw new Error('kosong')
          await send(jid, { text: '*🔥 LAGI VIRAL DI INDONESIA*\n\n' + items.map((n, i) => `${i + 1}. ${n.title}`).join('\n') })
        } catch (error) {
          console.error('[VIRAL] Failed:', error.message)
          await send(jid, { text: 'Gagal ambil yang viral sekarang. Coba lagi nanti.' })
        }
        continue
      }

      if (/^!roast\b/i.test(text.trim())) {
        const target = message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
        if (!isGroup) {
          await send(jid, { text: 'Fitur !roast hanya bisa di grup.' })
          continue
        }
        if (!target) {
          await send(jid, { text: 'Pakai: !roast @member' })
          continue
        }
        await send(jid, { text: `@${bare(target)} ${randomRoast()}`, mentions: [target] })
        continue
      }

      // !owner hanya untuk owner. Non-owner diabaikan seperti command tidak dikenal.
      const ownerMenuBlocked = String(text).trim().toLowerCase() === '!owner' && !isOwner(msg.key)
      const menuReply = ownerMenuBlocked ? null : menuFor(text, isGroup ? (cat) => isCategoryOn(jid, cat) : undefined)
      if (menuReply) {
        await send(jid, { text: menuReply })
        continue
      }

      if (text.trim() === '!ping') {
        await send(jid, { text: 'pong' })
        continue
      }

      // Balas salam
      const salam = text.trim().toLowerCase()
      if (['hallo', 'halo', 'hello', 'hi', 'hallo!', 'halo!', 'hello!', 'hi!'].includes(salam)) {
        await send(jid, { text: salam.charAt(0).toUpperCase() + salam.slice(1) })
        continue
      }

      const streakCmd = text.trim().toLowerCase().split(/\s+/)[0]
      if (streakCmd === '!absen') {
        const r = await absen(`${jid}|${sender || jid}`)
        if (r.status === 'sudah') {
          await send(jid, { text: `Kamu sudah absen hari ini. Streak kamu: ${r.count} hari 🔥` })
        } else {
          const got = await rewardStreak(`${jid}|${sender || jid}`, r.count)
          const note = (r.broken ? '\nStreak sebelumnya padam, mulai lagi dari 1.' : '') +
            (got ? `\n🎟️ Reward streak 7 hari! Kamu dapat ${got} tiket gacha. Pakai !gacha.` : '')
          await send(jid, { text: `✅ Absen tercatat! Streak kamu: ${r.count} hari 🔥${note}` })
        }
        continue
      }

      const standingMatch = text.trim().toLowerCase().match(/^!klasemen(laliga|inggris|belanda|jerman|italia)$/)
      if (standingMatch) {
        await send(jid, { text: 'sabar, lagi ambil klasemen' })
        try {
          const { name, header, lines } = await fetchStandings(standingMatch[1])
          await send(jid, { text: `*🏆 KLASEMEN ${name.toUpperCase()}*\n\`\`\`\n${header}\n${lines.join('\n')}\n\`\`\`\n_M=main, W/D/L=menang/seri/kalah, GD=selisih gol_` })
        } catch (error) {
          console.error('[STANDINGS] Failed:', error.message)
          await send(jid, { text: 'Gagal ambil klasemen sekarang. Coba lagi nanti.' })
        }
        continue
      }

      if (streakCmd === '!give') {
        if (!isOwner(msg.key)) {
          await send(jid, { text: 'Hanya owner bot yang bisa memakai !give.' })
          continue
        }
        const parts = text.trim().toLowerCase().split(/\s+/)
        const mentioned = message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
        const self = !mentioned && !!(ITEMS[parts[1]] || SHOP[parts[1]]) // !give <item> [jumlah] = ke diri sendiri
        const itemId = self ? parts[1] : parts[2]
        const amount = Math.min(Math.max(parseInt((self ? parts[2] : parts[3]) || '1', 10) || 1, 1), 99)
        const target = self ? (sender || jid) : mentioned
        const itemList = [...Object.keys(SHOP), ...Object.keys(ITEMS)].join(', ')
        if (!target || (!ITEMS[itemId] && !SHOP[itemId])) {
          await send(jid, { text: `Pakai: !give @member <item> [jumlah]\nAtau ke diri sendiri: !give <item> [jumlah]\nItem: ${itemList}` })
          continue
        }
        const metadata = await sock.groupMetadata(jid).catch(() => null)
        const member = metadata?.participants.find(p => p.id === target || p.phoneNumber === target)
        if (SHOP[itemId]) {
          const keys = [target, member?.id, member?.phoneNumber].map((id) => id && `${jid}|${id}`).filter(Boolean)
          for (const k of [...new Set(keys)]) await giveShopItem(k, itemId, amount)
          await send(jid, { text: `🎁 ${SHOP[itemId].name} x${SHOP[itemId].permanent ? 1 : amount} diberikan ke member${SHOP[itemId].permanent ? ' (permanen)' : ''}.` })
          continue
        }
        await grantItem([target, member?.id, member?.phoneNumber].map((id) => id && `${jid}|${id}`), itemId, amount)
        await send(jid, { text: `🎁 ${ITEMS[itemId].name} x${amount} diberikan ke member (trial ${ITEMS[itemId].days} hari per unit).` })
        continue
      }

      if (streakCmd === '!colongikan') {
        const thiefKey = `${jid}|${sender || jid}`
        const target = message.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
        if (!target) {
          await send(jid, { text: 'Pakai: !colongikan @member' })
          continue
        }
        const metadata = isGroup ? await sock.groupMetadata(jid).catch(() => null) : null
        const member = metadata?.participants.find(p => p.id === target || p.phoneNumber === target)
        if (target === sender || member?.id === sender || member?.phoneNumber === sender) {
          await send(jid, { text: 'Tidak bisa mencuri dari diri sendiri.' })
          continue
        }
        const victimKeys = [target, member?.id, member?.phoneNumber].filter(Boolean).map((id) => `${jid}|${id}`)
        const inv = await getInventory(thiefKey)
        if (!inv.items.sempakmaling) {
          await send(jid, { text: 'Kamu butuh 🩲 Sempak Akbar Maling untuk mencuri. Dapatnya dari !fish.' })
          continue
        }
        if (await useItem(victimKeys, 'pelukikan')) {
          await useItem([thiefKey], 'sempakmaling')
          await send(jid, { text: '🫂 Ikan itu dijaga Peluk Ikan. Curianmu gagal dan item penjaganya habis 1 unit.' })
          continue
        }
        const r = await stealFish(thiefKey, victimKeys)
        if (!r.cooldown && !r.empty) await useItem([thiefKey], 'sempakmaling')
        if (r.cooldown) {
          await send(jid, { text: `🦹 Tunggu ${r.cooldown} menit lagi sebelum mencuri lagi.` })
        } else if (r.empty) {
          await send(jid, { text: 'Dia belum punya ikan untuk dicolong.' })
        } else if (!r.ok) {
          await send(jid, { text: '🦹 Gagal mencuri, ikannya aman. Cooldown 1 jam tetap berlaku.' })
        } else {
          await send(jid, { text: `🦹 Berhasil! Kamu mencuri ${r.item.name} (${r.item.kg} KG) dari ${bare(target)}.\nIkan itu sekarang ada di inventory kamu.` })
        }
        continue
      }

      if (['!fish', '!fishdex', '!fishinfo', '!fishleaderboard', '!jualikan'].includes(streakCmd)) {
        const fishKey = `${jid}|${sender || jid}`
        const arg = text.trim().slice(streakCmd.length).trim()
        await setPlayerName(fishKey, msg.pushName)

        if (streakCmd === '!fish') {
          const r = await fish(fishKey, msg.pushName, { limited: true })
          if (r.limit) {
            await send(jid, { text: `🎣 Batas mancing harian kamu (${r.max} lemparan) sudah habis. Batas reset tiap 4 jam, coba lagi nanti.` })
          } else if (r.cooldown) {
            await send(jid, { text: '🎣 Sabar, tunggu 3 detik sebelum mancing lagi!' })
          } else if (!r.ok) {
            await send(jid, { text: '🎣 Ikan tidak menyambar kail kali ini. Coba lagi!' })
          } else {
            const f = r.item
            await send(jid, { text: `🎣 *FISHING RESULT*\n\nSelamat! Kamu mendapatkan:\n\n${r.emoji} ${f.name.toUpperCase()}\nRarity: ${f.rarity.toUpperCase()}\nBerat: ${f.kg} KG\nHarga: ${fmtUsd(fishValue(f))}\nID: ${f.id}\n\nIkan berhasil ditambahkan ke inventory!${r.baitUsed ? `\n🪱 Umpan Gacor tersisa: ${r.bait}` : ''}${r.superUsed ? `\n✨ Umpan Super tersisa: ${r.super}` : ''}` })
            if (ANNOUNCE_RARITY.includes(f.rarity)) {
              const ca = await catchImage({ name: msg.pushName || bare(sender || jid), item: f }).catch((err) => { console.log('[CATCH] render gagal:', err.message); return null })
              if (ca) await send(jid, ca)
            }
            if (Math.random() < 0.02) {
              await grantItem([fishKey], 'pelukikan', 1)
              await send(jid, { text: '🫂 Bonus! Kamu juga dapat *Peluk Ikan*. Item ini menjaga ikanmu dari !colongikan (trial 2 hari).' })
            }
            if (Math.random() < 0.02) {
              await grantItem([fishKey], 'sempakmaling', 1)
              await send(jid, { text: '🩲 Bonus! Kamu juga dapat *Sempak Akbar Maling*. Pakai !colongikan @member untuk mencuri ikan orang.' })
            }
          }
        } else if (streakCmd === '!fishdex') {
          try {
            const png = await renderFishdex({ name: msg.pushName || bare(sender || jid) })
            await send(jid, { image: png })
          } catch (err) {
            console.log('[FISHDEX] render gagal:', err.message)
            await send(jid, { text: fishdexText() })
          }
        } else if (streakCmd === '!fishinfo') {
          if (!arg) {
            await send(jid, { text: 'Pakai: !fishinfo <nama ikan>. Lihat daftar di !fishdex.' })
          } else {
            const info = fishInfoText(arg)
            await send(jid, { text: info || 'Ikan tidak ditemukan. Lihat daftar di !fishdex.' })
          }
        } else if (streakCmd === '!fishleaderboard') {
          try {
            // Data dari fishLeaderboardRows (fishing.json, sama dengan ranking teks lama)
            const rows = await fishLeaderboardRows(jid)
            const png = await renderLeaderboard({ name: msg.pushName || bare(sender || jid), rows })
            await send(jid, { image: png })
          } catch (err) {
            console.log('[LEADERBOARD] render gagal:', err.message)
            await send(jid, { text: 'Maaf, gambar leaderboard gagal dibuat. Coba lagi sebentar lagi.' })
          }
        } else {
          if (!arg) {
            await send(jid, { text: 'Pakai: !jualikan <nama ikan> [jumlah], !jualikan <ID tangkapan>, !jualikan semua, atau !jualikan <rarity> (contoh: !jualikan Great White Shark 3)' })
          } else {
            const r = await sellFish(fishKey, arg)
            if (r.error === 'save') {
              await send(jid, { text: 'Penjualan gagal disimpan. Ikan dan uang kamu tidak berubah, coba lagi.' })
            } else if (r.error === 'short') {
              await send(jid, { text: `Ikan ${r.name} kamu cuma ${r.have} ekor. Cek dengan !inventory.` })
            } else if (r.error) {
              await send(jid, { text: 'Ikan itu tidak ada di inventory kamu. Cek dengan !inventory.' })
            } else {
              await send(jid, { text: `💰 Terjual ${r.count} ekor ${r.name}.\nDapat: ${fmtUsd(r.total)}\nUang ikan kamu: ${fmtUsd(r.money)}` })
            }
          }
        }
        continue
      }

      if (['!pancing', '!shop', '!shopinfo', '!buy', '!use', '!fishauto', '!fishstop'].includes(streakCmd)) {
        const gearKey = `${jid}|${sender || jid}`
        await setPlayerName(gearKey, msg.pushName)
        const args = text.trim().split(/\s+/).slice(1)
        const arg = args.join(' ')
        const who = msg.pushName || bare(sender || jid)

        if (streakCmd === '!pancing' || streakCmd === '!shop') {
          try {
            // Gambar dari data yang sama dengan !inventory (uang, umpan, jimat, dan kepemilikan dari fishing.json)
            const st = await gearStatus(gearKey)
            const png = streakCmd === '!shop'
              ? await renderShop({ name: who, st })
              : await renderGear({ name: who, st, running: isAutoRunning(gearKey) })
            await send(jid, { image: png })
          } catch (err) {
            console.log('[SHOP] render gagal:', err.message)
            await send(jid, { text: 'Maaf, gambar gagal dibuat. Coba lagi sebentar lagi.' })
          }
        } else if (streakCmd === '!shopinfo') {
          const id = findShopItem(arg)
          if (!id) {
            await send(jid, { text: `Pakai: !shopinfo <nama item>\nPilihan: ${SHOP_ORDER.map((i) => SHOP[i].aliases[0]).join(', ')}` })
          } else {
            try {
              const st = await gearStatus(gearKey)
              await send(jid, { image: await renderShopInfo({ name: who, id, st }) })
            } catch (err) {
              // Kalau render gagal, bot tetap kirim info dalam teks
              console.log('[SHOPINFO] render gagal:', err.message)
              await send(jid, { text: shopInfoText(id) })
            }
          }
        } else if (streakCmd === '!buy') {
          // Jumlah barang (angka biasa) dipisah dari nama item. Angka terakhir dianggap jumlah kalau ada nama item di depannya.
          let qty = 1
          let qtyGiven = false
          if (args.length > 1 && /^[-+]?[\d.,]+$/.test(args.at(-1))) {
            qtyGiven = true
            qty = parseQty(args.pop())
          }
          const id = findShopItem(args.join(' '))
          if (!id) {
            await send(jid, { text: `Item tidak ditemukan. Pilihan: ${SHOP_ORDER.map((i) => SHOP[i].aliases[0]).join(', ')}\nContoh: !buy umpan 5` })
          } else if (qty === null) {
            await send(jid, { text: 'Jumlah tidak valid. Tulis angka bulat positif, contoh: !buy umpan 5' })
          } else if (SHOP[id].permanent && qtyGiven) {
            await send(jid, { text: `${SHOP[id].name} adalah item permanen, cukup ketik !buy ${SHOP[id].aliases[0]} (satu kali).` })
          } else {
            const r = await buyItem(gearKey, id, qty, msg.key.id)
            if (r.error === 'duplicate') {
              // Pesan yang sama sudah diproses sebelumnya, tidak ada yang dikirim ulang
            } else if (r.error === 'owned') await send(jid, { text: `${SHOP[id].name} sudah kamu miliki (permanen).` })
            else if (r.error === 'stock') await send(jid, { text: `Stok ${SHOP[id].name} tidak cukup.\nDiminta: ${qty}\nStok tersisa: ${r.left}\nRestock berikutnya: ${restockLabel(r.restockAt)}` })
            else if (r.error === 'need') await send(jid, { text: `Kamu harus punya ${r.need} dulu sebelum membeli ${SHOP[id].name}.` })
            else if (r.error === 'dailylimit') await send(jid, { text: `Batas pembelian ${SHOP[id].name} ${r.max} pcs per periode. Sudah dibeli ${r.used}. Batas reset tiap 4 jam (WIB).` })
            else if (r.error === 'money') await send(jid, { text: `❌ Saldo tidak cukup.\nHarga total: ${fmtUsd(r.need)}\nSaldo kamu: ${fmtUsd(r.money)}\nKekurangan: ${fmtUsd(r.short)}\nJual ikan dengan !jualikan.` })
            else if (r.error === 'save') await send(jid, { text: 'Pembelian gagal disimpan. Saldo dan stok tidak berubah, coba lagi.' })
            else if (r.error) await send(jid, { text: 'Pembelian tidak bisa diproses. Cek jumlah dan nama item.' })
            else await send(jid, { text: `🛒 PEMBELIAN BERHASIL!\n\nItem: ${r.name}\nJumlah: ${r.qty}\nHarga: ${fmtRate(r.price)}/pcs\nTotal: ${fmtUsd(r.total)}\nSaldo tersisa: ${fmtUsd(r.money)}` })
          }
        } else if (streakCmd === '!use') {
          if (findShopItem(arg) !== 'jimat') {
            await send(jid, { text: 'Pakai: !use jimat. Hanya Jimat Keberuntungan yang diaktifkan dengan !use.' })
          } else {
            const r = await useJimat(gearKey)
            if (r.error === 'active') await send(jid, { text: `Jimat masih aktif, sisa ${Math.ceil(r.left / 60000)} menit. Jimat tidak bisa ditumpuk.` })
            else if (r.error === 'none') await send(jid, { text: 'Kamu belum punya Jimat Keberuntungan. Beli di !shop.' })
            else await send(jid, { text: '🍀 Jimat Keberuntungan aktif 30 menit. Peluang ikan Rare ke atas naik. Cek dengan !pancing.' })
          }
        } else if (streakCmd === '!fishauto') {
          const st = await gearStatus(gearKey)
          if (!st.auto && st.autoBroken) await send(jid, { text: '💥 Pancing Auto Fishing kamu patah, jadi tidak bisa dipakai.\nBeli lagi di !shop (!buy auto) dulu.' })
          else if (!st.auto) await send(jid, { text: 'Kamu belum punya Auto Fishing. Beli dulu di !shop (!buy auto).' })
          else if (isAutoRunning(gearKey)) await send(jid, { text: 'Auto Fishing kamu sudah berjalan. Hentikan dengan !fishstop.' })
          else {
            const origin = currentMsg // pesan !fishauto asli, semua notifikasi sesi ini dibalas ke sini
            startAuto(gearKey, (t) => send(jid, { text: t }, origin), async (item) => {
              const ca = await catchImage({ name: msg.pushName || bare(sender || jid), item })
              if (ca) await send(jid, ca, origin)
            })
            await send(jid, { text: '🎣 Auto Fishing dimulai. Memancing otomatis tiap 12 detik. Hentikan dengan !fishstop.' })
          }
        } else if (streakCmd === '!fishstop') {
          // Ringkasan dikirim oleh stopAuto sendiri
          const r = await stopAuto(gearKey)
          if (!r) await send(jid, { text: 'Auto Fishing kamu tidak sedang berjalan.' })
        }
        continue
      }

      if (streakCmd === '!gacha') {
        const item = await drawGacha(`${jid}|${sender || jid}`)
        if (!item) {
          await send(jid, { text: 'Kamu belum punya tiket gacha. Dapat 1 tiket tiap streak 7 hari (!absen).' })
        } else {
          await send(jid, { text: `🎰 *GACHA!*\nKamu dapat: ${item.name} (${item.rarity})\n${item.desc}\n\nSisa tiket: ${item.tickets}` })
        }
        continue
      }

      if (streakCmd === '!level') {
        try {
          const info = await levelInfoFor(`${jid}|${sender || jid}`)
          const png = await renderLevel({ name: msg.pushName || bare(sender || jid), info })
          await send(jid, { image: png })
        } catch (err) {
          console.log('[LEVEL] render gagal:', err.message)
          await send(jid, { text: 'Maaf, gambar level gagal dibuat. Coba lagi sebentar lagi.' })
        }
        continue
      }

      if (streakCmd === '!inventory') {
        const invKey = `${jid}|${sender || jid}`
        try {
          // Satu gambar berisi seluruh inventory member. Kalau render gagal, bot kirim pesan singkat, tidak berhenti.
          const inv = await getInventory(invKey)
          const fishCol = await fishCollection(invKey)
          const png = await renderInventoryCard({ name: msg.pushName || bare(sender || jid), inv, fish: fishCol })
          await send(jid, { image: png })
        } catch (err) {
          console.log('[INVENTORY] render gagal:', err.message)
          await send(jid, { text: 'Maaf, gambar inventory gagal dibuat. Coba lagi sebentar lagi.' })
        }
        continue
      }

      if (streakCmd === '!iteminfo') {
        const arg = (text.trim().toLowerCase().split(/\s+/)[1] || '')
        if (arg && !ITEMS[arg]) {
          await send(jid, { text: `Item tidak ditemukan. Pilihan: ${Object.keys(ITEMS).join(', ')}` })
          continue
        }
        const ids = arg ? [arg] : Object.keys(ITEMS)
        const body = ids.map((id) => `${ITEMS[id].name} (${ITEMS[id].rarity})\nID: ${id} | Peluang: ${ITEMS[id].weight}%\nTrial: ${ITEMS[id].days} hari\n${ITEMS[id].desc}`).join('\n\n')
        await send(jid, { text: `ℹ️ *INFO ITEM*\n\n${body}` })
        continue
      }

      if (streakCmd === '!forex') {
        const arg = text.trim().split(/\s+/).slice(1).join(' ')
        await send(jid, { text: 'sabar, lagi ambil kurs' })
        try {
          const r = await fetchForex(arg)
          await send(jid, { text: r.error || r.text })
        } catch (error) {
          console.error('[FOREX] Failed:', error.message)
          await send(jid, { text: 'Gagal ambil data forex sekarang. Coba lagi nanti.' })
        }
        continue
      }

      if (streakCmd === '!streak') {
        const r = await streak(`${jid}|${sender || jid}`)
        let info = 'Kamu belum punya streak aktif. Ketik !absen untuk mulai.'
        if (r.count) {
          const hint = r.absenToday
            ? ' (sudah absen hari ini)'
            : r.missedYesterday
              ? '\n⚠️ Kamu belum absen kemarin. Absen hari ini supaya streak tidak padam.'
              : '\nAbsen hari ini untuk lanjut streak.'
          info = `🔥 Streak kamu: ${r.count} hari${hint}`
        }
        await send(jid, { text: info })
        continue
      }

      const video = message.videoMessage
      const document = message.documentMessage
      const image = message.imageMessage
      const documentName = document?.fileName || ''
      const isAudioDocument = Boolean(document && (
        document.mimetype?.toLowerCase().startsWith('audio/') ||
        /\.(aac|amr|flac|m4a|mp3|oga|ogg|opus|wav|weba)$/i.test(documentName)
      ))
      const audio = message.audioMessage || (isAudioDocument ? document : null)
      const visualDocument = document && (
        document.mimetype?.toLowerCase() === 'image/gif' ||
        document.mimetype?.toLowerCase().startsWith('video/')
      ) ? document : null
      const visualGifImage = image?.mimetype?.toLowerCase() === 'image/gif' ? image : null
      const caption = video?.caption || visualDocument?.caption || visualGifImage?.caption || ''
      const callout = caption.trim().toLowerCase()
      const wantsEmbeddedSound = callout.startsWith('!sound')
      const wantsSeparateAudio = callout.startsWith('!asticker')

      if (video && (video.caption || '').trim().toLowerCase().startsWith('!mp3')) {
        try {
          await send(jid, { text: 'sabar, lagi ekstrak audio jadi mp3' })
          const mp3 = await videoToMp3(await download(msg))
          await send(jid, { audio: mp3, mimetype: 'audio/mpeg', fileName: 'audio.mp3' })
        } catch (error) {
          console.error('[MP3] Failed:', error)
          await send(jid, { text: error?.message === 'NO_AUDIO'
            ? 'Video ini tidak punya audio.'
            : 'Gagal membuat mp3. Coba video lain.' })
        }
        continue
      }

      if (image && !visualGifImage && (image.caption || '').trim().toLowerCase().startsWith('!stiker')) {
        try {
          await send(jid, { text: 'sabar, stiker lagi dibuat' })
          const webp = await imageToSticker(await download(msg))
          await send(jid, { sticker: webp })
          await deleteSource(jid, msg.key)
        } catch (error) {
          console.error('[IMAGE STICKER] Failed:', error)
          await send(jid, { text: 'Gagal membuat stiker. Coba foto lain.' })
        }
        continue
      }

      if (audio) {
        const pending = pendingVisuals.get(pairKey)
        if (!pending) continue
        pendingVisuals.delete(pairKey)
        if (Date.now() - pending.createdAt > 5 * 60 * 1000) {
          await send(jid, { text: 'That visual expired. Send it again with the caption !ASticker, then send your audio.' })
          continue
        }

        try {
          await send(jid, { text: 'sabar gik buet audio stiker k' })
          const audioBuffer = await download(msg)
          await sendSoundSticker(jid, pending.visualBuffer, pending.visualExt, audioBuffer)
          await deleteSource(jid, msg.key)
          await deleteSource(jid, pending.key)
        } catch (error) {
          console.error('[SOUND] Failed:', error)
          const response = error?.message === 'BAD_AUDIO_DURATION'
            ? 'I couldn’t read that audio file. Try another one.'
            : error?.message === 'BAD_VISUAL_DURATION'
              ? 'I couldn’t read the GIF/video duration. Try another visual.'
              : error?.message === 'MEDIA_TOO_SHORT'
                ? 'That GIF/video or audio is too short to make a sticker.'
                : 'Couldn’t make the sound sticker. Try another GIF/video or audio file.'
          await send(jid, { text: response })
        }
        continue
      }

      const isGifDocument = visualDocument?.mimetype?.toLowerCase() === 'image/gif'
      const isVisual = Boolean(video || ((wantsEmbeddedSound || wantsSeparateAudio) && (visualDocument || visualGifImage)))
      if (!isVisual) continue
      // Video tanpa caption command (!stiker, !sound, !ASticker) diabaikan, tidak jadi stiker otomatis
      if (video && !callout.startsWith('!stiker') && !wantsEmbeddedSound && !wantsSeparateAudio) continue

      try {
        if (video && (video.seconds || 0) > 20) {
          await send(jid, { text: 'vidio panjang igak. minimal 20 detik, tulong.' })
          continue
        }

        if (wantsSeparateAudio) {
          const visualBuffer = await download(msg)
          const visualExt = isGifDocument || visualGifImage ? '.gif' : '.mp4'
          pendingVisuals.set(pairKey, { visualBuffer, visualExt, createdAt: Date.now(), key: msg.key })
          await send(jid, { text: 'Visual siap. kirim audio e. waktu sampai 5 menit pantek.' })
          continue
        }

        if (wantsEmbeddedSound) {
          if (!video) {
            await send(jid, { text: 'The !sound option needs a video with audio. Use !ASticker to pair a separate audio file.' })
            continue
          }
          await send(jid, { text: 'sabar agk ekstrak ' })
          await sendSoundSticker(jid, await download(msg))
          await deleteSource(jid, msg.key)
          continue
        }

        if (!video) continue
        await send(jid, { text: 'stiker k jadi' })
        const webp = await videoToSticker(await download(msg))
        const animated = isAnimatedWebp(webp)
        console.log('[STICKER] Size:', (webp.length / 1024).toFixed(0), 'KB | animated:', animated)
        await send(jid, { sticker: webp, isAnimated: animated })
        await deleteSource(jid, msg.key)
      } catch (error) {
        console.error('[MEDIA] Failed:', error)
        const response = error?.message === 'NO_AUDIO'
          ? 'This video has no audio track. Use !ASticker if you want to pair separate audio.'
          : error?.message === 'BAD_VISUAL_DURATION'
            ? 'I couldn’t read the video duration. Try another video.'
            : error?.message === 'MEDIA_TOO_SHORT'
              ? 'That video is too short to make a sticker.'
              : 'Couldn’t make the sticker. Try another video.'
        await send(jid, { text: response })
      }
    }
  })
}
