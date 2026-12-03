// Server kecil untuk game pixel mancing (folder game/). Data progres diambil dan diubah lewat fungsi
// di src/fishing.js yang sama dengan command WhatsApp, jadi saldo, ikan dan batas harian tetap satu.
// Login: member ketik !gamelogin di grup, bot kirim kode 6 digit lewat chat pribadi, kode berlaku 5 menit.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { extname, normalize, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fish, gearStatus, fishCollection, levelInfoFor, sellFish, fishValue, spawnInfo, EVENT_FISH, buyItem, useJimat, globalLeaderboard, playerId, dataEvents } from './fishing.js'
import { SHOP, SHOP_ORDER, JIMAT_MS } from './shop.js'
import { startAuto, stopAuto, isAutoRunning, GAME_AUTO_INTERVAL_MS } from './autofish.js'
import { getInventory } from './gacha.js'
import { renderInventoryCard, renderShop } from './inventory-card.js'

try { process.loadEnvFile() } catch {} // baca .env (GAME_PASSWORD, GAME_KEY) kalau belum dimuat
export const GAME_URL = process.env.GAME_URL || 'https://leon.kiospanel.my.id'
const GAME_DIR = fileURLToPath(new URL('../game/', import.meta.url))
const CODE_MS = 5 * 60000
const SESSION_MS = 24 * 3600000
const codes = new Map() // kode -> { key, exp }
const sessions = new Map() // token -> { key, exp }
const failsByIp = new Map() // ip -> { n, reset }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/manifest+json; charset=utf-8' }

const autoQueue = new Map() // key -> [item] tangkapan Auto Fishing yang belum dikirim ke halaman game

// Dipanggil dari !gamelogin. Satu kode aktif per member, kode lama dihapus.
export function issueLoginCode(key) {
  for (const [c, v] of codes) if (v.key === key) codes.delete(c)
  let code
  do code = String(100000 + Math.floor(Math.random() * 900000))
  while (codes.has(code))
  codes.set(code, { key, exp: Date.now() + CODE_MS })
  return code
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', (c) => {
      raw += c
      if (raw.length > 2000) reject(new Error('too big'))
    })
    req.on('end', () => {
      try { resolve(raw ? JSON.parse(raw) : {}) } catch { reject(new Error('json')) }
    })
    req.on('error', reject)
  })
}

function sessionKey(req) {
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)gsid=([a-f0-9]{64})/)
  const s = m && sessions.get(m[1])
  if (!s || s.exp < Date.now()) return null
  return s.key
}

function ipOf(req) {
  return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim()
}

async function serveStatic(req, res) {
  const path = new URL(req.url, 'http://x').pathname
  const name = path === '/' ? 'index.html' : path.slice(1)
  const file = normalize(join(GAME_DIR, name))
  if (!file.startsWith(GAME_DIR) || !TYPES[extname(file)]) return sendJson(res, 404, { error: 'notfound' })
  try {
    const data = await readFile(file)
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)], 'Cache-Control': 'no-cache' })
    res.end(data)
  } catch {
    sendJson(res, 404, { error: 'notfound' })
  }
}

// Isi papan peringkat: 100 teratas plus baris pemain yang sedang login (kalau di luar 100 besar)
async function leaderboardPayload(myId) {
  const rows = await globalLeaderboard()
  const me = rows.find((r) => r.id === myId) || null
  return { at: Date.now(), total: rows.length, rows: rows.slice(0, 100), me }
}

async function handleApi(req, res, path) {
  if (path === '/api/login' && req.method === 'POST') {
    const ip = ipOf(req)
    const f = failsByIp.get(ip)
    if (f && f.reset > Date.now() && f.n >= 10) return sendJson(res, 429, { error: 'many' })
    const { code } = await readBody(req).catch(() => ({}))
    const c = codes.get(String(code || '').trim())
    if (!c || c.exp < Date.now()) {
      const cur = failsByIp.get(ip) && failsByIp.get(ip).reset > Date.now() ? failsByIp.get(ip) : { n: 0, reset: Date.now() + 10 * 60000 }
      cur.n += 1
      failsByIp.set(ip, cur)
      return sendJson(res, 401, { error: 'badcode' })
    }
    codes.delete(String(code).trim())
    const token = randomBytes(32).toString('hex')
    sessions.set(token, { key: c.key, exp: Date.now() + SESSION_MS })
    res.setHeader('Set-Cookie', `gsid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`)
    return sendJson(res, 200, { ok: true })
  }

  // Login cadangan tanpa WhatsApp: password dari .env (GAME_PASSWORD) masuk ke progres GAME_KEY
  if (path === '/api/login-pw' && req.method === 'POST') {
    const ip = ipOf(req)
    const f = failsByIp.get(ip)
    if (f && f.reset > Date.now() && f.n >= 10) return sendJson(res, 429, { error: 'many' })
    const { password } = await readBody(req).catch(() => ({}))
    const want = process.env.GAME_PASSWORD || ''
    const got = String(password || '')
    const ok = want.length >= 8 && process.env.GAME_KEY && got.length === want.length
      && timingSafeEqual(Buffer.from(got), Buffer.from(want))
    if (!ok) {
      const cur = failsByIp.get(ip) && failsByIp.get(ip).reset > Date.now() ? failsByIp.get(ip) : { n: 0, reset: Date.now() + 10 * 60000 }
      cur.n += 1
      failsByIp.set(ip, cur)
      return sendJson(res, 401, { error: 'badpw' })
    }
    const token = randomBytes(32).toString('hex')
    sessions.set(token, { key: process.env.GAME_KEY, exp: Date.now() + SESSION_MS })
    res.setHeader('Set-Cookie', `gsid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`)
    return sendJson(res, 200, { ok: true })
  }

  // logout: hapus sesi di server dan cookie di browser
  if (path === '/api/logout' && req.method === 'POST') {
    const m = (req.headers.cookie || '').match(/(?:^|;\s*)gsid=([a-f0-9]{64})/)
    if (m) sessions.delete(m[1])
    res.setHeader('Set-Cookie', 'gsid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0')
    return sendJson(res, 200, { ok: true })
  }

  const key = sessionKey(req)
  if (!key) return sendJson(res, 401, { error: 'login' })

  // kartu inventory sama dengan !inventory di WA (gambar PNG)
  if (path === '/api/inventory.png' && req.method === 'GET') {
    try {
      const [inv, fish] = await Promise.all([getInventory(key), fishCollection(key)])
      const png = await renderInventoryCard({ name: 'Pemain Mancing', inv, fish })
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' })
      return res.end(png)
    } catch (err) {
      console.log('[GAME] kartu inventory gagal:', err.message)
      return sendJson(res, 500, { error: 'render' })
    }
  }

  // kartu shop sama dengan !shop di WA (gambar PNG)
  if (path === '/api/shop.png' && req.method === 'GET') {
    try {
      const st = await gearStatus(key)
      const png = await renderShop({ name: 'Pemain Mancing', st })
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' })
      return res.end(png)
    } catch (err) {
      console.log('[GAME] kartu shop gagal:', err.message)
      return sendJson(res, 500, { error: 'render' })
    }
  }

  if (path === '/api/state' && req.method === 'GET') {
    const [g, col, lv] = await Promise.all([gearStatus(key), fishCollection(key), levelInfoFor(key)])
    return sendJson(res, 200, {
      money: g.money,
      level: lv.level,
      levelTotal: lv.total,
      levelNext: lv.next,
      levelProgress: lv.progress,
      gear: { auto: g.auto, autoBroken: g.autoBroken, premium: g.premium, legend: g.legend, bait: g.bait, super: g.super, jimatLeft: g.jimatLeft },
      event: { active: spawnInfo().active, fish: EVENT_FISH },
      groups: col.groups.map((x) => ({ name: x.name, rarity: x.rarity, count: x.count, kg: Math.round(x.kg * 10) / 10 })),
    })
  }

  if (path === '/api/leaderboard' && req.method === 'GET') {
    return sendJson(res, 200, await leaderboardPayload(playerId(key)))
  }

  // Papan peringkat real-time: server kirim data baru tiap ada perubahan progres pemain (Server-Sent Events)
  if (path === '/api/leaderboard/stream' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
    const myId = playerId(key)
    let last = ''
    let timer = null
    const push = async () => {
      try {
        const text = JSON.stringify(await leaderboardPayload(myId))
        if (text === last || res.writableEnded) return
        last = text
        res.write(`event: board\ndata: ${text}\n\n`)
      } catch (err) {
        console.log('[GAME] papan peringkat gagal:', err.message)
      }
    }
    const onChange = () => { clearTimeout(timer); timer = setTimeout(push, 400) }
    dataEvents.on('change', onChange)
    const ping = setInterval(() => res.write(': ping\n\n'), 25000)
    req.on('close', () => { clearTimeout(timer); clearInterval(ping); dataEvents.off('change', onChange) })
    await push()
    return
  }

  if (path === '/api/cast' && req.method === 'POST') {
    const r = await fish(key, null, { limited: true })
    if (r.limit) return sendJson(res, 429, { error: 'limit', max: r.max })
    if (r.cooldown) return sendJson(res, 429, { error: 'cooldown' })
    if (!r.ok) return sendJson(res, 200, { ok: false, bait: r.bait, super: r.super })
    const it = r.item
    return sendJson(res, 200, {
      ok: true,
      item: { name: it.name, rarity: it.rarity, kg: it.kg, price: Math.round(fishValue(it) * 100) / 100, id: it.id, emoji: r.emoji },
      bait: r.bait,
      super: r.super,
    })
  }

  if (path === '/api/sell' && req.method === 'POST') {
    const { name, qty } = await readBody(req).catch(() => ({}))
    const arg = `${String(name || '').slice(0, 60)}${Number(qty) > 0 ? ` ${Math.floor(Number(qty))}` : ''}`
    const r = await sellFish(key, arg)
    if (r.error) return sendJson(res, 400, { error: r.error, have: r.have })
    return sendJson(res, 200, { count: r.count, total: r.total, money: r.money, name: r.name })
  }

  if (path === '/api/auto' && req.method === 'GET') {
    const items = autoQueue.get(key) || []
    autoQueue.set(key, [])
    return sendJson(res, 200, {
      running: isAutoRunning(key),
      items: items.map((it) => ({ name: it.name, rarity: it.rarity, kg: it.kg, price: Math.round(fishValue(it) * 100) / 100 })),
    })
  }

  if (path === '/api/auto/start' && req.method === 'POST') {
    const g = await gearStatus(key)
    if (!g.auto) return sendJson(res, 400, { error: 'need' })
    if (g.autoBroken) return sendJson(res, 400, { error: 'broken' })
    autoQueue.set(key, [])
    startAuto(key, null, null, (item) => {
      const q = autoQueue.get(key) || []
      q.push(item)
      autoQueue.set(key, q.slice(-30))
    }, GAME_AUTO_INTERVAL_MS)
    return sendJson(res, 200, { ok: true, running: true })
  }

  if (path === '/api/auto/stop' && req.method === 'POST') {
    const r = await stopAuto(key)
    return sendJson(res, 200, { running: false, catches: r ? r.catches : 0, rare: r ? r.rare : 0 })
  }

  if (path === '/api/shop' && req.method === 'GET') {
    const g = await gearStatus(key)
    const owned = { auto: g.auto, premium: g.premium, legend: g.legend }
    return sendJson(res, 200, {
      money: g.money,
      restockAt: g.restockAt,
      items: SHOP_ORDER.map((id) => {
        const d = SHOP[id]
        return { id, name: d.name, price: d.price, unit: d.unit, permanent: d.permanent, rarity: d.rarity, desc: d.desc, stock: g.stock[id], owned: d.permanent ? !!owned[id] : null }
      }),
      gear: { bait: g.bait, super: g.super, jimat: g.jimat, jimatLeft: g.jimatLeft, autoBroken: g.autoBroken },
    })
  }

  if (path === '/api/buy' && req.method === 'POST') {
    const { id, qty } = await readBody(req).catch(() => ({}))
    if (!SHOP[id]) return sendJson(res, 400, { error: 'none' })
    const r = await buyItem(key, id, Math.max(1, Math.floor(Number(qty) || 1)))
    if (r.error) return sendJson(res, 400, r)
    return sendJson(res, 200, r)
  }

  if (path === '/api/jimat' && req.method === 'POST') {
    const r = await useJimat(key)
    if (r.error === 'active') return sendJson(res, 409, { error: 'active', left: r.left })
    if (r.error) return sendJson(res, 400, { error: r.error })
    return sendJson(res, 200, { ok: true, minutes: Math.round(JIMAT_MS / 60000) })
  }

  sendJson(res, 404, { error: 'notfound' })
}

export function startGameApi({ logger } = {}) {
  const port = Number(process.env.PORT || process.env.SERVER_PORT || 12255)
  const server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://x').pathname
      if (path.startsWith('/api/')) await handleApi(req, res, path)
      else await serveStatic(req, res)
    } catch (err) {
      console.log('[GAME] error:', err.message)
      if (!res.headersSent) sendJson(res, 500, { error: 'server' })
    }
  })
  server.on('error', (err) => console.log('[GAME] server gagal:', err.message))
  server.listen(port, '0.0.0.0', () => console.log(`[GAME] halaman game di port ${port}`))
  return server
}
