import test from 'node:test'
import assert from 'node:assert/strict'
import { currentKey, isLocal, adminNoLogin, ADMIN_KEY, sessions } from '../src/game-api.js'

const LOCALS = ['127.0.0.1', '::1', '::ffff:127.0.0.1']

function req(addr, headers = {}) {
  return { headers, socket: { remoteAddress: addr } }
}

test('ADMIN_KEY web-admin lokal tidak pakai nomor telepon', () => {
  assert.equal(ADMIN_KEY, 'web-admin|local')
  assert.ok(!ADMIN_KEY.includes('628'))
  assert.ok(!ADMIN_KEY.includes('MY_NUMBER'))
})

test('isLocal hanya socket remoteAddress, bukan x-forwarded-for', () => {
  for (const a of LOCALS) assert.equal(isLocal(req(a)), true, a)
  assert.equal(isLocal(req('203.0.113.10')), false)
  assert.equal(isLocal(req('203.0.113.10', { 'x-forwarded-for': '127.0.0.1' })), false)
  assert.equal(isLocal(req('::ffff:203.0.113.10', { 'x-forwarded-for': '::1' })), false)
})

test('admin no-login lokal hanya kalau GAME_ADMIN_NO_LOGIN bukan 0', () => {
  const prev = process.env.GAME_ADMIN_NO_LOGIN
  try {
    process.env.GAME_ADMIN_NO_LOGIN = '1'
    assert.equal(adminNoLogin(req('127.0.0.1')), true)
    assert.equal(adminNoLogin(req('203.0.113.10', { 'x-forwarded-for': '127.0.0.1' })), false)
    process.env.GAME_ADMIN_NO_LOGIN = '0'
    assert.equal(adminNoLogin(req('127.0.0.1')), false)
  } finally {
    if (prev === undefined) delete process.env.GAME_ADMIN_NO_LOGIN
    else process.env.GAME_ADMIN_NO_LOGIN = prev
  }
})

test('currentKey remote tanpa sesi null; local admin web-admin|local; orang lain 401 siap', () => {
  const prev = process.env.GAME_ADMIN_NO_LOGIN
  try {
    delete process.env.GAME_ADMIN_NO_LOGIN
    assert.equal(currentKey(req('203.0.113.10')), null)
    assert.equal(currentKey(req('203.0.113.10', { 'x-forwarded-for': '127.0.0.1' })), null)
    assert.equal(currentKey(req('127.0.0.1')), ADMIN_KEY)
    assert.equal(currentKey(req('::1')), ADMIN_KEY)
    process.env.GAME_ADMIN_NO_LOGIN = '0'
    assert.equal(currentKey(req('127.0.0.1')), null)
  } finally {
    if (prev === undefined) delete process.env.GAME_ADMIN_NO_LOGIN
    else process.env.GAME_ADMIN_NO_LOGIN = prev
  }
})

test('sesi gsid valid tidak ditimpa admin; sessionKey menang', () => {
  const prev = process.env.GAME_ADMIN_NO_LOGIN
  const token = 'a'.repeat(64)
  try {
    delete process.env.GAME_ADMIN_NO_LOGIN
    sessions.set(token, { key: 'web|someone', exp: Date.now() + 60000 })
    const local = req('127.0.0.1', { cookie: `gsid=${token}` })
    assert.equal(currentKey(local), 'web|someone')
    const remote = req('203.0.113.10', { cookie: `gsid=${token}` })
    assert.equal(currentKey(remote), 'web|someone')
  } finally {
    sessions.delete(token)
    if (prev === undefined) delete process.env.GAME_ADMIN_NO_LOGIN
    else process.env.GAME_ADMIN_NO_LOGIN = prev
  }
})
