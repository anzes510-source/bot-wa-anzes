import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = await mkdtemp(join(tmpdir(), 'habitat-test-'))
process.env.FISHING_DATA_FILE = join(dir, 'fish.json')
process.env.GAME_ACCOUNTS_FILE = join(dir, 'accounts.json')
process.env.GAME_SESSIONS_FILE = join(dir, 'sessions.json')
process.env.PORT = '0'
const { fish, fishCollection } = await import('../src/fishing.js')
const { startGameApi } = await import('../src/game-api.js')
const { startAuto, stopAuto, autoHabitat } = await import('../src/autofish.js')
const { worldWeather } = await import('../src/fishing-world.js')

test('habitat salah ditolak sebelum koleksi dan cooldown berubah', async () => {
  await assert.rejects(fish('web|invalid', null, { habitat: 'palsu' }), /habitat/)
  const r = await fish('web|invalid', null)
  assert.equal(r.cooldown, undefined)
})

test('tangkapan habitat tidak bocor dan pemanggil lama tetap bekerja', async t => {
  t.mock.method(Math, 'random', () => 0.4)
  const r = await fish('web|lake', null, { habitat: 'danau' })
  assert.equal(r.ok, true)
  assert.equal(r.item.habitat, 'danau')
  assert.ok(['Nila', 'Gurame', 'Mujair', 'Sepat'].includes(r.item.name))
  const legacy = await fish('web|legacy')
  assert.equal(legacy.ok, true)
  assert.equal(legacy.item.habitat, undefined)
})

test('auto mempertahankan habitat, mencegah timer ganda, stop idempoten', async () => {
  assert.equal(startAuto('web|auto', null, null, null, 60000, { habitat: 'sungai' }), true)
  assert.equal(autoHabitat('web|auto'), 'sungai')
  assert.equal(startAuto('web|auto', null, null, null, 60000, { habitat: 'pantai' }), false)
  assert.equal(autoHabitat('web|auto'), 'sungai')
  await stopAuto('web|auto')
  assert.equal(autoHabitat('web|auto'), null)
  assert.equal(await stopAuto('web|auto'), null)
})

test('pool kosong menghasilkan gagal tanpa hadiah', async t => {
  t.mock.method(Math, 'random', () => 0.4)
  const r = await fish('web|empty', null, { habitat: 'rahasia' })
  assert.equal(r.ok, false)
  assert.equal((await fishCollection('web|empty')).groups.length, 0)
})

test('event Suki Suki tetap satu klaim global walau habitat berbeda', async t => {
  const { spawnInfo } = await import('../src/fishing.js')
  const active = spawnInfo(1800000000000).start + 1000
  t.mock.method(Date, 'now', () => active)
  let calls = 0
  t.mock.method(Math, 'random', () => ++calls === 2 ? 0 : 0.4)
  const a = await fish('web|event1', null, { habitat: 'danau' })
  const b = await fish('web|event2', null, { habitat: 'sungai' })
  assert.equal(a.item.name, 'Suki Suki')
  assert.notEqual(b.item?.name, 'Suki Suki')
})

test('auto membaca ulang cuaca setiap tick dan stop menunggu tangkapan selesai', async t => {
  let now = 1800000000000
  const firstWeather = worldWeather(now).id
  let next = now + 1200000
  while (worldWeather(next).id === firstWeather) next += 1200000
  t.mock.method(Date, 'now', () => now)
  t.mock.method(Math, 'random', () => 0.4)
  const items = []
  let deliver
  const waitItem = () => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('auto tick timeout')), 2000)
    deliver = item => { clearTimeout(timeout); resolve(item) }
  })
  let received = waitItem()
  startAuto('web|ticks', null, null, item => { items.push(item); deliver(item) }, 25, { habitat: 'sungai' })
  t.after(() => stopAuto('web|ticks'))
  const a = await received
  assert.equal(a.weather, firstWeather)
  now = next
  received = waitItem()
  const b = await received
  assert.equal(b.weather, worldWeather(next).id)
  assert.notEqual(a.weather, b.weather)
  await stopAuto('web|ticks')
  const count = items.length
  now += 10000
  await new Promise(resolve => setTimeout(resolve, 60))
  assert.equal(items.length, count)
})

test('Stop paralel menunggu tick sama dan restart ditolak selama draining', async t => {
  t.mock.method(Math, 'random', () => 0.4)
  let release, started
  const entered = new Promise(resolve => { started = resolve })
  const gate = new Promise(resolve => { release = resolve })
  let calls = 0
  startAuto('web|drain', async () => {
    if (++calls === 1) { started(); await gate }
  }, null, null, 25, { habitat: 'danau' })
  await entered
  let done = false
  const first = stopAuto('web|drain')
  const second = stopAuto('web|drain').then(r => { done = true; return r })
  await new Promise(resolve => setTimeout(resolve, 10))
  const early = done
  const restarted = startAuto('web|drain', null, null, null, 60000)
  release()
  await Promise.all([first, second])
  await stopAuto('web|drain')
  assert.equal(restarted, false)
  assert.equal(early, false)
  assert.equal(done, true)
})

test('preview hanya dapat diaktifkan pada loopback', () => {
  assert.throws(() => startGameApi({ preview: true }), /loopback/)
})

test('preview lokal masuk tanpa sandi dan memakai akun demo', async t => {
  const server = startGameApi({ host: '127.0.0.1', preview: true })
  if (!server.listening) await new Promise(resolve => server.once('listening', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const r = await fetch(`http://127.0.0.1:${server.address().port}/`, { redirect: 'manual' })
  assert.equal(r.status, 302)
  assert.ok(r.headers.get('set-cookie').includes('HttpOnly'))
})

test('API memberi cuaca server, katalog dan menolak habitat palsu', async t => {
  const server = startGameApi({ host: '127.0.0.1' })
  if (!server.listening) await new Promise(resolve => server.once('listening', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = `http://127.0.0.1:${server.address().port}`
  const auth = await fetch(base + '/api/register', { method: 'POST', body: JSON.stringify({ username: 'habitat_tester', password: 'test-only-password' }) })
  assert.equal(auth.status, 200)
  const cookie = auth.headers.get('set-cookie').split(';')[0]
  const info = await fetch(base + '/api/world', { headers: { cookie } })
  assert.equal(info.status, 200)
  const world = await info.json()
  assert.equal(world.habitats.length, 4)
  assert.ok(world.weather.nextAt > world.weather.serverAt)
  const before = await fishCollection('web|habitat_tester')
  for (const path of ['/api/cast', '/api/auto/start']) {
    const r = await fetch(base + path, { method: 'POST', headers: { cookie }, body: JSON.stringify({ habitat: 'palsu' }) })
    assert.equal(r.status, 400)
    assert.equal((await r.json()).error, 'habitat')
  }
  assert.deepEqual(await fishCollection('web|habitat_tester'), before)
})

test.after(async () => {
  await stopAuto('web|auto')
  await rm(dir, { recursive: true, force: true })
})
