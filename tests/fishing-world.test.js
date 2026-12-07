import test from 'node:test'
import assert from 'node:assert/strict'
import { worldWeather, habitatPool, habitatInfo, chooseHabitatFish } from '../src/fishing-world.js'

test('cuaca bersama stabil dalam periode dan mempunyai batas berikutnya', () => {
  const a = worldWeather(1200001), b = worldWeather(2399999)
  assert.equal(a.id, b.id)
  assert.equal(a.nextAt, 2400000)
  assert.equal(worldWeather(2400000).nextAt, 3600000)
  assert.equal(a.serverAt, 1200001)
})

test('Tuna tidak masuk danau dan Eclipse Koi memerlukan hujan di kolam rahasia', () => {
  const fishes = [{ name: 'Tuna' }, { name: 'Nila' }, { name: 'Eclipse Koi' }]
  assert.deepEqual(habitatPool(fishes, 'danau', 'cerah').map(f => f.name), ['Nila'])
  assert.deepEqual(habitatPool(fishes, 'rahasia', 'cerah'), [])
  assert.deepEqual(habitatPool(fishes, 'rahasia', 'hujan').map(f => f.name), ['Eclipse Koi'])
  assert.throws(() => habitatPool(fishes, 'palsu', 'cerah'), /habitat/)
  assert.throws(() => habitatPool(fishes, '__proto__', 'cerah'), /habitat/)
})

test('rarity tanpa kandidat tidak memakai ikan habitat lain', () => {
  assert.equal(chooseHabitatFish([{ name: 'Tuna' }], 'danau', 'hujan', () => 0), null)
})

test('bobot hujan meningkatkan peluang relatif Lele', () => {
  const fishes = [{ name: 'Lele' }, { name: 'Wader' }]
  assert.equal(chooseHabitatFish(fishes, 'sungai', 'cerah', () => 0.6).name, 'Wader')
  assert.equal(chooseHabitatFish(fishes, 'sungai', 'hujan', () => 0.6).name, 'Lele')
})

test('ikan rahasia eksklusif 1-2 jenis per lokasi, bukan kuota bersama', () => {
  const info = habitatInfo()
  const owners = new Map()
  for (const h of info) {
    assert.ok(h.secret.length >= 1 && h.secret.length <= 2, `${h.id} punya ${h.secret.length} ikan rahasia`)
    for (const name of h.secret) {
      assert.ok(!owners.has(name), `${name} muncul di ${owners.get(name)} dan ${h.id}`)
      owners.set(name, h.id)
    }
  }
})

test('katalog mencakup setiap ikan non-event tepat satu kali', async () => {
  const { readFile } = await import('node:fs/promises')
  const source = await readFile(new URL('../src/fishing.js', import.meta.url), 'utf8')
  const names = [...source.matchAll(/^\s+\['([^']+)', '(?:Common|Uncommon|Rare|Epic|Legendary|Mythic|Secret|Celestial)'/gm)]
    .map(m => m[1]).filter(n => n !== 'Suki Suki')
  const catalog = habitatInfo().flatMap(h => h.fish.map(f => f.name))
  assert.deepEqual([...catalog].sort(), names.sort())
})
