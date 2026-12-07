import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

test('pemetaan tile air membedakan danau, sungai, pantai dan kolam (peta ringkas 128x88)', async () => {
  const code = await readFile(new URL('../game/habitats.js', import.meta.url), 'utf8')
  const sandbox = { window: {} }
  vm.runInNewContext(code, sandbox)
  const at = sandbox.window.FishingHabitat.at
  assert.equal(at(30, 30), 'danau')
  assert.equal(at(68, 48), 'sungai')
  assert.equal(at(112, 44), 'pantai')
  assert.equal(at(84, 70), 'rahasia')
  assert.equal(at(84, 19), 'sungai')
  assert.equal(at(46, 44), null)
})

test('kontrol habitat, GPS, minimap baru, dan performa terpasang di tab Dunia tanpa tab mancing/toko', async () => {
  const html = await readFile(new URL('../game/index.html', import.meta.url), 'utf8')
  for (const id of ['worldAutoBtn', 'habitatBtn', 'habitatPanel', 'worldWeather', 'minimapWrap', 'minimapCv', 'gpsHud', 'gpsQuickBtn', 'gpsMenu', 'perfQuality', 'perfFpsCap']) {
    assert.ok(html.includes(`id="${id}"`), id)
  }
  assert.ok(!html.includes('data-tab="mancing"'), 'tab mancing harus dihapus')
  assert.ok(!html.includes('data-tab="toko"'), 'tab toko harus dihapus')
  assert.ok(html.includes('/habitats.js'))
  assert.ok(html.includes('/world-habitat.js'))
  assert.ok(html.includes('/npc-brain.js'))
})

test('renderer yang direferensikan HTML tersedia secara lokal', async () => {
  for (const name of ['phaser.min.js', 'three.module.js']) {
    const code = await readFile(new URL(`../game/vendor/${name}`, import.meta.url), 'utf8')
    assert.ok(code.length > 10000, name)
  }
})

test('mode grafis awal ringan dan mode 3D merupakan pilihan pengguna', async () => {
  const source = await readFile(new URL('../game/graphics-mode.js', import.meta.url), 'utf8')
  const store = new Map()
  const button = { textContent: '', setAttribute() {} }
  const sandbox = { window: {}, document: { getElementById: () => button }, localStorage: { getItem: k => store.get(k), setItem: (k, v) => store.set(k, v) }, location: { reload() {} } }
  vm.runInNewContext(source, sandbox)
  assert.equal(sandbox.window.WorldGraphics3D, false)
  assert.ok(sandbox.window.WorldPerf && typeof sandbox.window.WorldPerf.get === 'function')
  button.onclick()
  assert.equal(store.get('mp-graphics3d'), 'on')
})

test('NPCBrain mengarahkan warga pulang saat malam dan menjawab pertanyaan toko dengan GPS', async () => {
  const source = await readFile(new URL('../game/npc-brain.js', import.meta.url), 'utf8')
  const sandbox = { window: {} }
  vm.runInNewContext(source, sandbox)
  const brain = sandbox.window.NPCBrain
  const npc = { name: 'Pak Ruli', brain: brain.initBrain({ name: 'Pak Ruli' }) }
  assert.equal(brain.decide(npc, { period: 4, weather: 'cerah', hour: 21 }), 'home')
  const ans = brain.localChat(npc, 'di mana toko umpan?', { weather: 'cerah', period: 1, state: 'work' })
  assert.equal(ans.gps, 'toko')
  assert.ok(ans.reply.toLowerCase().includes('warung'))
})

test('poll lama tidak boleh menimpa perubahan Auto terbaru', async () => {
  const source = await readFile(new URL('../game/auto-sync.js', import.meta.url), 'utf8')
  const sandbox = { window: {} }
  vm.runInNewContext(source, sandbox)
  const sync = sandbox.window.AutoSync
  const old = sync.ticket()
  sync.changed()
  assert.equal(sync.accept(old), false)
  const a = sync.ticket(), b = sync.ticket()
  assert.equal(sync.accept(b), true)
  assert.equal(sync.accept(a), false)
  const during = sync.ticket()
  sync.changed()
  assert.equal(sync.accept(during), false)
})
