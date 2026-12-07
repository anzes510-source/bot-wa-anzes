// Uji klien multiplayer (game/mp.js) tanpa browser: WebSocket tiruan + vm sandbox.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

class FakeWS {
  constructor(url) {
    this.url = url
    this.readyState = 0
    this.sent = []
    FakeWS.last = this
    FakeWS.opened += 1
    setTimeout(() => { this.readyState = 1; this.onopen && this.onopen() }, 0)
  }
  send(m) { this.sent.push(String(m)) }
  close() { this.readyState = 3; this.onclose && this.onclose() }
}
FakeWS.opened = 0

const sandboxTimers = new Set()
test.after(() => { for (const id of sandboxTimers) { clearInterval(id); clearTimeout(id) } })

async function boot() {
  FakeWS.opened = 0
  const els = {}
  const track = (make, clear) => (fn, ms, ...rest) => { const id = make(fn, ms, ...rest); sandboxTimers.add(id); return id }
  const sandbox = {
    window: {},
    WebSocket: FakeWS,
    location: { protocol: 'http:', host: 'uji.test' },
    document: { hidden: false, getElementById: (id) => (els[id] = els[id] || { textContent: '', hidden: true }) },
    setTimeout: track(setTimeout),
    clearTimeout,
    setInterval: track(setInterval),
    clearInterval,
  }
  const code = await readFile(new URL('../game/mp.js', import.meta.url), 'utf8')
  vm.runInNewContext(code, sandbox)
  await new Promise((r) => setTimeout(r, 10)) // tunggu koneksi tiruan terbuka
  return { MP: sandbox.window.MPRemote, els, sandbox }
}

const setPos = (sb, x, y) => { sb.window.MPW = { P: { x, y, dir: 2, moving: true }, TW: 240, TH: 160 } }

test('mp.js terhubung ke /ws host yang sama dan menerima identitas', async () => {
  const { MP } = await boot()
  assert.ok(MP, 'window.MPRemote ada')
  assert.equal(MP.remotes.length, 0)
  assert.equal(FakeWS.last.url, 'ws://uji.test/ws')
  MP.handle('{"t":"hi","id":7}')
  assert.equal(MP.on, true)
  assert.equal(MP.id, 7)
})

test('snapshot memuat pemain lain dengan nama, tanpa diri sendiri', async () => {
  const { MP, els } = await boot()
  MP.handle('{"t":"hi","id":7}')
  MP.handle('{"t":"j","id":8,"n":"Budi","ci":3}')
  MP.handle('{"t":"s","ps":[[7,1,0.1,0.1,0,0],[8,3,0.5,0.25,1,1]]}')
  assert.equal(MP.remotes.length, 1)
  const r = MP.remotes[0]
  assert.equal(r.id, 8)
  assert.equal(r.n, 'Budi')
  assert.equal(r.ci, 3)
  assert.equal(r.nx, 0.5)
  assert.equal(r.ny, 0.25)
  assert.equal(r.d, 1)
  assert.equal(r.m, 1)
  assert.equal(MP.others, 1)
  assert.equal(els.mpCount.textContent, 'Pemain: 2')
  assert.equal(els.mpCount.hidden, false)
  // pemain pergi
  MP.handle('{"t":"l","id":8}')
  assert.equal(MP.remotes.length, 0)
  assert.equal(MP.others, 0)
  assert.equal(els.mpCount.hidden, true)
})

test('daftar nama (r) melengkapi pemain yang bergabung lebih dulu', async () => {
  const { MP } = await boot()
  MP.handle('{"t":"hi","id":7}')
  MP.handle('{"t":"s","ps":[[8,3,0.5,0.25,1,1]]}')
  assert.equal(MP.remotes[0].n, '')
  MP.handle('{"t":"r","ps":[[8,"Budi",3],[7,"Aku",1]]}')
  assert.equal(MP.remotes[0].n, 'Budi')
  assert.equal(MP.name, 'Aku')
})

test('posisi sendiri dikirim dinormalisasi hanya saat berubah dan tab terlihat', async () => {
  const { MP, sandbox } = await boot()
  const ws = FakeWS.last
  MP.handle('{"t":"hi","id":7}')
  setPos(sandbox, 60, 32)
  MP.flushSend()
  MP.flushSend() // tidak berubah -> tidak dikirim dua kali
  const sent = ws.sent.filter((m) => m.includes('"t":"p"'))
  assert.equal(sent.length, 1)
  assert.ok(sent[0].includes('"nx":0.25'), sent[0])
  assert.ok(sent[0].includes('"ny":0.2'), sent[0])
  // bergerak -> dikirim lagi
  setPos(sandbox, 120, 64)
  MP.flushSend()
  assert.equal(ws.sent.filter((m) => m.includes('"t":"p"')).length, 2)
  // tab tersembunyi -> tidak dikirim
  sandbox.document.hidden = true
  setPos(sandbox, 30, 30)
  MP.flushSend()
  assert.equal(ws.sent.filter((m) => m.includes('"t":"p"')).length, 2)
})

test('pesan rusak tidak merusak klien dan nama sendiri ikut tercatat', async () => {
  const { MP } = await boot()
  MP.handle('{"t":"hi","id":7}')
  MP.handle('bukan json')
  MP.handle('{"t":"asal"}')
  MP.handle('{"t":"j","id":7,"n":"Aku Sendiri","ci":1}')
  assert.equal(MP.name, 'Aku Sendiri')
  assert.equal(MP.remotes.length, 0)
  assert.equal(MP.others, 0)
})

test('koneksi bisu (tidak ada pesan) ditutup dan dicoba ulang', async () => {
  const { MP } = await boot()
  MP.handle('{"t":"hi","id":7}')
  assert.equal(MP.on, true)
  // lima detik tanpa pesan apa pun: socket dianggap mati
  MP.lastMsgAt -= 6000
  MP.checkAlive()
  assert.equal(MP.on, false)
  // pesan apa pun yang datang menyegarkan penanda waktu
  MP.handle('{"t":"hi","id":9}')
  const before = MP.lastMsgAt
  await new Promise((r) => setTimeout(r, 30))
  MP.checkAlive()
  assert.equal(MP.on, true)
  assert.ok(MP.lastMsgAt >= before)
})
