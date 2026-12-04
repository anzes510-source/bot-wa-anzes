// Server kecil untuk game pixel mancing (folder game/). Data progres diambil dan diubah lewat fungsi
// di src/fishing.js yang sama dengan command WhatsApp, jadi saldo, ikan dan batas harian tetap satu.
// Login: member ketik !gamelogin di grup, bot kirim kode 6 digit lewat chat pribadi, kode berlaku 5 menit.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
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
const SESSION_MS = 180 * 24 * 3600000 // login tahan 180 hari, cukup sekali login di HP
const SESSION_FILE = fileURLToPath(new URL('../game-sessions.json', import.meta.url)) // sesi disimpan supaya tidak hilang saat bot restart
const codes = new Map() // kode -> { key, exp }
const sessions = new Map() // token -> { key, exp }

function loadSessions() {
  try {
    const o = JSON.parse(readFileSync(SESSION_FILE, 'utf8'))
    for (const [t, s] of Object.entries(o)) if (s && s.exp > Date.now()) sessions.set(t, s)
  } catch {}
}

function saveSessions() {
  const o = {}
  for (const [t, s] of sessions) if (s.exp > Date.now()) o[t] = s
  try { writeFileSync(SESSION_FILE, JSON.stringify(o)) } catch (err) { console.log('[GAME] simpan sesi gagal:', err.message) }
}
loadSessions()

// Akun web (username + sandi). Pemain web terpisah dari pemain WA: key = web|username, data mulai dari nol.
const ACCOUNTS_FILE = fileURLToPath(new URL('../game-accounts.json', import.meta.url))
let accounts = {}
try { accounts = JSON.parse(readFileSync(ACCOUNTS_FILE, 'utf8')) } catch {}
const USER_RE = /^[a-z0-9_]{3,16}$/
function saveAccounts() {
  try { writeFileSync(ACCOUNTS_FILE, JSON.stringify(accounts)) } catch (err) { console.log('[GAME] simpan akun gagal:', err.message) }
}
function hashPass(pass, salt) { return scryptSync(pass, salt, 64).toString('hex') }
function checkPass(pass, acc) {
  const h = Buffer.from(hashPass(pass, acc.salt), 'hex')
  const want = Buffer.from(acc.hash, 'hex')
  return h.length === want.length && timingSafeEqual(h, want)
}
function startSession(res, key) {
  const token = randomBytes(32).toString('hex')
  sessions.set(token, { key, exp: Date.now() + SESSION_MS })
  saveSessions()
  res.setHeader('Set-Cookie', `gsid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MS / 1000}`)
}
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
  // daftar akun web baru
  if (path === '/api/register' && req.method === 'POST') {
    const { username, password } = await readBody(req).catch(() => ({}))
    const u = String(username || '').trim().toLowerCase()
    const p = String(password || '')
    if (!USER_RE.test(u)) return sendJson(res, 400, { error: 'username' })
    if (p.length < 6 || p.length > 100) return sendJson(res, 400, { error: 'password' })
    if (accounts[u]) return sendJson(res, 409, { error: 'taken' })
    const salt = randomBytes(16).toString('hex')
    accounts[u] = { salt, hash: hashPass(p, salt), key: `web|${u}` }
    saveAccounts()
    startSession(res, accounts[u].key)
    return sendJson(res, 200, { ok: true })
  }

  // masuk: pakai username + sandi (web), atau kode dari !gamelogin (WA, lama)
  if (path === '/api/login' && req.method === 'POST') {
    const ip = ipOf(req)
    const f = failsByIp.get(ip)
    if (f && f.reset > Date.now() && f.n >= 10) return sendJson(res, 429, { error: 'many' })
    const body = await readBody(req).catch(() => ({}))
    let key = null
    if (body.username !== undefined) {
      const acc = accounts[String(body.username || '').trim().toLowerCase()]
      if (acc && checkPass(String(body.password || ''), acc)) key = acc.key
    } else {
      const c = codes.get(String(body.code || '').trim())
      if (c && c.exp >= Date.now()) { codes.delete(String(body.code).trim()); key = c.key }
    }
    if (!key) {
      const cur = failsByIp.get(ip) && failsByIp.get(ip).reset > Date.now() ? failsByIp.get(ip) : { n: 0, reset: Date.now() + 10 * 60000 }
      cur.n += 1
      failsByIp.set(ip, cur)
      return sendJson(res, 401, { error: 'badcode' })
    }
    startSession(res, key)
    return sendJson(res, 200, { ok: true })
  }

  // logout: hapus sesi di server dan cookie di browser
  if (path === '/api/logout' && req.method === 'POST') {
    const m = (req.headers.cookie || '').match(/(?:^|;\s*)gsid=([a-f0-9]{64})/)
    if (m) sessions.delete(m[1])
    saveSessions()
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
