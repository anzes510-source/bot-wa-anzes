// Uji hub multiplayer: dua pemain saling melihat, tanpa sesi ditolak, flood ditutup, koordinat dipotong 0..1.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { WebSocket } from 'ws'

const dir = await mkdtemp(join(tmpdir(), 'mp-test-'))
process.env.FISHING_DATA_FILE = join(dir, 'fish.json')
process.env.GAME_ACCOUNTS_FILE = join(dir, 'accounts.json')
process.env.GAME_SESSIONS_FILE = join(dir, 'sessions.json')
process.env.PORT = '0'
const { startGameApi } = await import('../src/game-api.js')

const server = startGameApi({ host: '127.0.0.1', preview: true })
if (!server.listening) await new Promise((resolve) => server.once('listening', resolve))
const port = server.address().port
const base = `http://127.0.0.1:${port}`

const sockets = new Set()
test.after(async () => {
  for (const ws of sockets) { try { ws.terminate() } catch {} }
  await new Promise((resolve) => server.close(resolve))
})

const openWs = async (cookie) => new Promise((resolve, reject) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, cookie ? { headers: { Cookie: cookie } } : {})
  sockets.add(ws)
  const msgs = []
  ws.msgs = msgs
  // kolektor permanen: pesan yang datang sebelum waitMsg dipanggil tidak boleh hilang
  ws.on('message', (raw) => { try { msgs.push(JSON.parse(String(raw))) } catch {} })
  ws.waitMsg = (pred, ms = 2500) => new Promise((res, rej) => {
    const t = setTimeout(() => { clearInterval(iv); rej(new Error('ws timeout')) }, ms)
    const iv = setInterval(() => {
      const found = msgs.find(pred)
      if (found) { clearTimeout(t); clearInterval(iv); res(found) }
    }, 15)
  })
  ws.once('open', () => resolve(ws))
  ws.once('error', reject)
})

const cookieOf = async () => {
  const r = await fetch(base + '/', { redirect: 'manual' })
  return (r.headers.get('set-cookie') || '').split(';')[0]
}

const closeWs = (ws) => new Promise((res) => { if (ws.readyState === WebSocket.OPEN) ws.once('close', res), ws.close(); else res() })

test('dua pemain ber-sesi saling melihat posisi dan nama', async () => {
  const cookie = await cookieOf()
  const a = await openWs(cookie)
  const b = await openWs(cookie)
  const hiA = await a.waitMsg((m) => m.t === 'hi')
  const hiB = await b.waitMsg((m) => m.t === 'hi')
  assert.notEqual(hiA.id, hiB.id)
  // join mengirim nama tampilan
  const j = await a.waitMsg((m) => m.t === 'j' && m.id === hiB.id)
  assert.equal(typeof j.n, 'string')
  assert.ok(j.n.length > 0)
  // klien yang datang belakangan menerima daftar nama pemain yang sudah ada
  // akun web|demo baru belum punya nama tersimpan -> nama tampilan = 'demo'
  const roster = await b.waitMsg((m) => m.t === 'r' && (m.ps || []).some((p) => p[0] === hiA.id && p[1].length > 0))
  assert.ok(roster.ps.some((p) => p[0] === hiA.id && p[1] === 'demo'))
  // posisi A sampai ke B, ter-normalisasi
  a.send(JSON.stringify({ t: 'p', nx: 0.25, ny: 0.75, d: 2, m: 1 }))
  const s = await b.waitMsg((m) => m.t === 's' && m.ps.some((p) => p[0] === hiA.id && p[2] === 0.25 && p[3] === 0.75))
  const row = s.ps.find((p) => p[0] === hiA.id)
  assert.equal(row[2], 0.25)
  assert.equal(row[3], 0.75)
  assert.equal(row[4], 2)
  await closeWs(a)
  await closeWs(b)
})

test('koordinat di luar batas dipotong ke 0..1', async () => {
  const cookie = await cookieOf()
  const a = await openWs(cookie)
  const b = await openWs(cookie)
  const hiA = await a.waitMsg((m) => m.t === 'hi')
  await b.waitMsg((m) => m.t === 'hi')
  a.send(JSON.stringify({ t: 'p', nx: 5, ny: -3, d: 9, m: 1 }))
  const s = await b.waitMsg((m) => m.t === 's' && m.ps.some((p) => p[0] === hiA.id && p[2] === 1 && p[3] === 0))
  const row = s.ps.find((p) => p[0] === hiA.id)
  assert.equal(row[2], 1)
  assert.equal(row[3], 0)
  assert.ok(row[4] >= 0 && row[4] <= 3)
  await closeWs(a)
  await closeWs(b)
})

test('pesan palsu dan flood menutup koneksi', async () => {
  const cookie = await cookieOf()
  const a = await openWs(cookie)
  await a.waitMsg((m) => m.t === 'hi')
  const closed = new Promise((res) => a.once('close', (code) => res(code)))
  for (let i = 0; i < 60; i++) a.send(JSON.stringify({ t: 'p', nx: 0.1, ny: 0.1, d: 0, m: 1 }))
  const code = await closed
  assert.equal(code, 1008)
  // payload bukan json tidak merusak server
  const b = await openWs(await cookieOf())
  await b.waitMsg((m) => m.t === 'hi')
  b.send('bukan json')
  b.send(JSON.stringify({ t: 'asal' }))
  await new Promise((r) => setTimeout(r, 200))
  assert.equal(b.readyState, WebSocket.OPEN)
  await closeWs(b)
})

test('koneksi tanpa sesi ditolak saat upgrade', async () => {
  const denied = new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`)
    ws.once('unexpected-response', (_req, res) => resolve(res.statusCode))
    ws.once('open', () => resolve('open'))
  })
  assert.equal(await denied, 401)
})

test('pemain pergi diumumkan ke yang tersisa', async () => {
  const cookie = await cookieOf()
  const a = await openWs(cookie)
  const b = await openWs(cookie)
  const hiB = await b.waitMsg((m) => m.t === 'hi')
  await a.waitMsg((m) => m.t === 'hi')
  await a.waitMsg((m) => m.t === 'j' && m.id === hiB.id)
  await closeWs(b)
  const l = await a.waitMsg((m) => m.t === 'l' && m.id === hiB.id)
  assert.equal(l.id, hiB.id)
  await closeWs(a)
})

// ---- server telanjang untuk perilaku hub yang sulit dicapai lewat server game ----
import { createServer as mkServer } from 'node:http'
import net from 'node:net'
import { attachMultiplayer } from '../src/multiplayer.js'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

test('klien yang pergi saat nama dimuat tidak meninggalkan slot hantu', async (t) => {
  const srv = mkServer()
  const made = []
  t.after(async () => {
    for (const w of made) { try { w.terminate() } catch {} }
    srv.closeAllConnections?.()
    await new Promise((r) => srv.close(r))
  })
  const hub = attachMultiplayer(srv, {
    sessionKey: () => 'web|uji',
    getName: async () => { await sleep(250); return 'Lambat' },
  })
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  const port = srv.address().port
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`)
  made.push(ws)
  await new Promise((r) => ws.on('open', r))
  ws.terminate() // pergi di tengah await getName
  await sleep(400)
  assert.equal(hub.count(), 0) // sebelum perbaikan: 1 selamanya
  // klien berikutnya tidak melihat hantu di roster
  const ws2 = new WebSocket(`ws://127.0.0.1:${port}/ws`)
  made.push(ws2)
  ws2.on('message', () => {})
  await new Promise((r) => ws2.on('open', r))
  await sleep(350)
  assert.equal(hub.count(), 1)
})

const rawUp = (port, path, headers = {}) => new Promise((resolve) => {
  const s = net.connect(port, '127.0.0.1', () => {
    const h = Object.entries({
      Host: `127.0.0.1:${port}`, Connection: 'Upgrade', Upgrade: 'websocket',
      'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==', 'Sec-WebSocket-Version': 13, ...headers,
    }).map(([k, v]) => `${k}: ${v}`).join('\r\n')
    s.write(`GET ${path} HTTP/1.1\r\n${h}\r\n\r\n`)
  })
  let out = ''
  s.on('data', (d) => { out += String(d) })
  s.on('close', () => resolve({ closed: true, out }))
  s.on('error', () => resolve({ closed: true, out }))
  setTimeout(() => { resolve({ closed: false, out }); s.destroy() }, 1200)
})

test('upgrade selain /ws ditutup, origin asing ditolak, pemain melebihi maks ditolak', async (t) => {
  const srv = mkServer()
  const made = []
  t.after(async () => {
    for (const w of made) { try { w.terminate() } catch {} }
    srv.closeAllConnections?.()
    await new Promise((r) => srv.close(r))
  })
  const hub = attachMultiplayer(srv, { sessionKey: () => 'web|uji', getName: async () => 'X', maxPlayers: 2 })
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  const port = srv.address().port

  // path selain /ws harus ditutup server, bukan digantung
  const other = await rawUp(port, '/lain')
  assert.equal(other.closed, true)

  // origin beda host -> socket ditutup tanpa 101
  const evil = await rawUp(port, '/ws', { Origin: 'http://jahat.example' })
  assert.equal(evil.closed, true)
  assert.ok(!evil.out.includes('101'))

  // isi sampai maks 2 pemain, pemain ke-3 ditolak 503
  const mk = () => new Promise((res, rej) => {
    const w = new WebSocket(`ws://127.0.0.1:${port}/ws`)
    w.on('open', () => res(w))
    w.on('error', rej)
  })
  const c1 = await mk(), c2 = await mk()
  made.push(c1, c2)
  const third = new WebSocket(`ws://127.0.0.1:${port}/ws`)
  const code = await new Promise((res) => third.once('unexpected-response', (_r, s) => res(s.statusCode)))
  assert.equal(code, 503)
})
