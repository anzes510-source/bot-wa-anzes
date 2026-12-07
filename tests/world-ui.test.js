import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

test('pemetaan tile air membedakan danau, sungai, pantai dan kolam', async () => {
  const code = await readFile(new URL('../game/habitats.js', import.meta.url), 'utf8')
  const sandbox = { window: {} }
  vm.runInNewContext(code, sandbox)
  const at = sandbox.window.FishingHabitat.at
  assert.equal(at(56, 56), 'danau')
  assert.equal(at(120, 90), 'sungai')
  assert.equal(at(220, 80), 'pantai')
  assert.equal(at(150, 120), 'rahasia')
  assert.equal(at(149, 31), 'sungai')
  assert.equal(at(84, 79), null)
})

test('kontrol habitat dan auto terpasang di tab Dunia', async () => {
  const html = await readFile(new URL('../game/index.html', import.meta.url), 'utf8')
  for (const id of ['worldAutoBtn', 'habitatBtn', 'habitatPanel', 'worldWeather']) {
    assert.ok(html.includes(`id="${id}"`), id)
  }
  assert.ok(html.includes('/habitats.js'))
  assert.ok(html.includes('/world-habitat.js'))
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
  button.onclick()
  assert.equal(store.get('mp-graphics3d'), 'on')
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
