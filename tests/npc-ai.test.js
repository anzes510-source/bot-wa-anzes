// Uji jembatan NPC AI: bersih input, deteksi key, fallback tanpa key, dan route rate-limit.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = await mkdtemp(join(tmpdir(), 'npcai-test-'))
process.env.FISHING_DATA_FILE = join(dir, 'fish.json')
process.env.GAME_ACCOUNTS_FILE = join(dir, 'accounts.json')
process.env.GAME_SESSIONS_FILE = join(dir, 'sessions.json')
process.env.PORT = '0'
delete process.env.OPENROUTER_API_KEY
delete process.env.GEMINI_API_KEY
delete process.env.GOOGLE_API_KEY
const { startGameApi } = await import('../src/game-api.js')
const { npcAiAvailable, npcChat, sanitizeInput, PERSONAS } = await import('../src/npc-ai.js')

const server = startGameApi({ host: '127.0.0.1', preview: true })
if (!server.listening) await new Promise((resolve) => server.once('listening', resolve))
const port = server.address().port
const base = `http://127.0.0.1:${port}`
test.after(() => new Promise((resolve) => server.close(resolve)))

const cookieOf = async () => {
  const r = await fetch(base + '/', { redirect: 'manual' })
  return (r.headers.get('set-cookie') || '').split(';')[0]
}
const register = async (u) => {
  const r = await fetch(base + '/api/register', { method: 'POST', body: JSON.stringify({ username: u, password: 'test-only-password' }) })
  return (r.headers.get('set-cookie') || '').split(';')[0]
}

test('sanitizeInput memotong 300 karakter dan membuang karakter kendali', () => {
  assert.equal(sanitizeInput('a'.repeat(400)).length, 300)
  assert.equal(sanitizeInput('halo\u0007dunia\n'), 'halo dunia')
  assert.equal(sanitizeInput(123), '123')
  assert.equal(sanitizeInput(''), '')
})

test('persona tersedia untuk kelima warga desa', () => {
  for (const n of ['Pak Ruli', 'Bu Sari', 'Kiki', 'Pak Dodo', 'Kakek Tono']) {
    assert.ok(PERSONAS[n] && PERSONAS[n].length > 10, `persona ${n} kosong`)
  }
})

test('tanpa API key: aiAvailable false dan npcChat menolak dengan noai', async () => {
  assert.equal(npcAiAvailable(), false)
  const r = await npcChat({ npc: 'Pak Ruli', text: 'mau mancing di mana?' })
  assert.equal(r.error, 'noai')
  assert.equal(r.reply, undefined)
})

test('dengan OPENROUTER_API_KEY tiruan: npcChat bertanya ke endpoint chat/completions', async (t) => {
  process.env.OPENROUTER_API_KEY = 'key-uji'
  t.after(() => { delete process.env.OPENROUTER_API_KEY })
  let captured = null
  t.mock.method(globalThis, 'fetch', async (url, opt) => {
    captured = { url: String(url), body: JSON.parse(opt.body), auth: opt.headers.Authorization }
    return new Response(JSON.stringify({ choices: [{ message: { content: ' Coba ke danau, Nak. ' } }] }), { status: 200 })
  })
  const r = await npcChat({ npc: 'Pak Ruli', text: 'mau mancing di mana?', weather: 'hujan', period: 'pagi' })
  assert.equal(r.reply, 'Coba ke danau, Nak.')
  assert.ok(captured.url.includes('openrouter.ai/api/v1/chat/completions'))
  assert.equal(captured.auth, 'Bearer key-uji')
  assert.equal(captured.body.messages[0].role, 'system')
  assert.ok(captured.body.messages[0].content.includes('Pak Ruli'))
  assert.ok(captured.body.messages[1].content.includes('mau mancing di mana?'))
  assert.ok(captured.body.messages[1].content.includes('hujan'))
})

test('fetch yang gagal menghasilkan error upstream, bukan crash', async (t) => {
  process.env.OPENROUTER_API_KEY = 'key-uji'
  t.after(() => { delete process.env.OPENROUTER_API_KEY })
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('putus') })
  const r = await npcChat({ npc: 'Kiki', text: 'halo' })
  assert.equal(r.error, 'upstream')
})

test('route /api/npc/chat: tanpa key 503, teks kosong 400, dan quota 429', async () => {
  const c1 = await register('npcai_one')
  const r1 = await fetch(base + '/api/npc/chat', { method: 'POST', headers: { cookie: c1 }, body: JSON.stringify({ npc: 'Pak Ruli', text: 'halo' }) })
  assert.equal(r1.status, 503)
  assert.equal((await r1.json()).error, 'noai')

  const c2 = await register('npcai_two')
  const rEmpty = await fetch(base + '/api/npc/chat', { method: 'POST', headers: { cookie: c2 }, body: JSON.stringify({ npc: 'Pak Ruli', text: '   ' }) })
  assert.equal(rEmpty.status, 400) // teks kosong ditolak tanpa menghabiskan kuota
  // banjir 11 permintaan cepat -> semua ditahan, terakhir tetap 429
  let last = null
  for (let i = 0; i < 11; i++) {
    last = await fetch(base + '/api/npc/chat', { method: 'POST', headers: { cookie: c2 }, body: JSON.stringify({ npc: 'Pak Ruli', text: 'halo ' + i }) })
  }
  assert.equal(last.status, 429)
  assert.equal((await last.json()).error, 'many')

  const rNoLogin = await fetch(base + '/api/npc/chat', { method: 'POST', body: JSON.stringify({ npc: 'x', text: 'x' }) })
  assert.equal(rNoLogin.status, 401)
})

test('/api/world membawa flag npcAi', async () => {
  const r = await fetch(base + '/api/world', { headers: { cookie: await cookieOf() } })
  const j = await r.json()
  assert.equal(j.npcAi, false)
})
