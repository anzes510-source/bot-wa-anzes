import test from 'node:test'
import assert from 'node:assert/strict'
import { clamp, sanitizeLayout, loadLayout, saveLayout, resetLayout, DEFAULT_LAYOUT, UI_LAYOUT_KEY } from '../game/ui-layout.js'

test('clamp', () => {
  assert.equal(clamp(5, 0, 10), 5)
  assert.equal(clamp(-1, 0, 10), 0)
  assert.equal(clamp(99, 0, 10), 10)
  assert.equal(clamp('x', 0, 10), 0)
  assert.equal(clamp(NaN, 0, 10), 0)
})

test('sanitizeLayout tolerates bad input', () => {
  assert.deepEqual(sanitizeLayout(null), DEFAULT_LAYOUT)
  assert.deepEqual(sanitizeLayout({}), DEFAULT_LAYOUT)
  const s = sanitizeLayout({ talkTop: 9999, talkSide: -5, talkMaxHeightPct: 200, joyOffsetX: 'x', extra: 1 })
  assert.equal(s.talkTop, 200)
  assert.equal(s.talkSide, 0)
  assert.equal(s.talkMaxHeightPct, 90)
  assert.equal(s.joyOffsetX, DEFAULT_LAYOUT.joyOffsetX)
})

test('localStorage bad json fallback + save + reset', () => {
  const mem = { store: {}, getItem(k) { return this.store[k] ?? null }, setItem(k, v) { this.store[k] = String(v) }, removeItem(k) { delete this.store[k] } }
  mem.store[UI_LAYOUT_KEY] = '{bad json'
  assert.deepEqual(loadLayout(mem), DEFAULT_LAYOUT)
  saveLayout({ talkTop: 40, talkSide: 8 }, mem)
  assert.equal(loadLayout(mem).talkTop, 40)
  assert.equal(loadLayout(mem).talkSide, 8)
  resetLayout(mem)
  assert.deepEqual(loadLayout(mem), DEFAULT_LAYOUT)
})
