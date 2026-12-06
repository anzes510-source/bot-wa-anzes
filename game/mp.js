// Multiplayer ringan: satu dunia, satu server. Klien terhubung ke ws(s)://host/ws
// dengan cookie sesi yang sama seperti halaman game. Posisi dikirim dinormalisasi 0..1
// supaya pemain dengan ukuran peta berbeda (Kecil/Sedang/Besar) tetap selaras.
// world.js membaca MPRemote.remotes untuk menggambar pemain lain (2D) dan world3d.js untuk 3D.
;(() => {
  const remotes = [] // { id, ci, n, nx, ny, d, m, seen }
  const names = {} // id -> nama tampilan
  const MP = (window.MPRemote = { remotes, names, others: 0, id: null, name: '', on: false, v: 3, lastMsgAt: 0, handle, flushSend, checkAlive })

  let ws = null
  let retry = 0
  let retryT = 0
  let lastSent = ''
  const PAL_N = 8
  const SILENCE_MS = 5000 // tanpa pesan selama ini, socket dianggap mati (koneksi setengah hidup)

  const countEl = () => document.getElementById('mpCount')
  function updateCount() {
    MP.others = remotes.length
    const el = countEl()
    if (el) {
      el.textContent = 'Pemain: ' + (remotes.length + 1)
      el.hidden = remotes.length === 0
    }
  }

  function drop(id) {
    const i = remotes.findIndex((r) => r.id === id)
    if (i >= 0) remotes.splice(i, 1)
    delete names[id]
  }

  function handle(raw) {
    let m
    try { m = JSON.parse(String(raw)) } catch { return }
    if (!m || typeof m !== 'object') return
    MP.lastMsgAt = Date.now()
    if (m.t === 'hi') { MP.id = m.id; MP.on = true; return }
    if (m.t === 'r' && Array.isArray(m.ps)) {
      for (const p of m.ps) {
        if (!Array.isArray(p)) continue
        names[p[0]] = String(p[1] || '').slice(0, 24)
        if (p[0] === MP.id) MP.name = names[p[0]]
        else { const r = remotes.find((x) => x.id === p[0]); if (r) r.n = names[p[0]] }
      }
      return
    }
    if (m.t === 'j') {
      names[m.id] = String(m.n || '').slice(0, 24)
      if (m.id === MP.id) { MP.name = names[m.id]; return }
      let r = remotes.find((x) => x.id === m.id)
      if (!r) {
        r = { id: m.id, ci: m.ci | 0, n: names[m.id], nx: 0.5, ny: 0.5, d: 0, m: 0, seen: Date.now() }
        remotes.push(r)
      } else r.n = names[m.id]
      updateCount()
      return
    }
    if (m.t === 'l') { drop(m.id); updateCount(); return }
    if (m.t === 's' && Array.isArray(m.ps)) {
      const now = Date.now()
      for (const p of m.ps) {
        if (!Array.isArray(p) || p[0] === MP.id) continue
        let r = remotes.find((x) => x.id === p[0])
        if (!r) {
          r = { id: p[0], ci: p[1] | 0, n: names[p[0]] || '', nx: p[2], ny: p[3], d: p[4], m: p[5], seen: now }
          remotes.push(r)
        }
        r.ci = p[1] | 0
        r.nx = p[2]
        r.ny = p[3]
        r.d = p[4]
        r.m = p[5]
        r.n = names[p[0]] || r.n || ''
        r.seen = now
      }
      // buang pemain yang sudah lama tidak disiarkan (pengaman kalau pesan 'l' hilang)
      for (let i = remotes.length - 1; i >= 0; i--) if (now - remotes[i].seen > 5000) { remotes.splice(i, 1) }
      updateCount()
    }
  }

  // satu siklus pengiriman posisi; dipanggil interval 120 ms dan oleh pengujian
  function flushSend() {
    if (!ws || ws.readyState !== 1 || !MP.on || document.hidden) return
    const w = window.MPW
    if (!w || !w.P) return
    const nx = Math.min(1, Math.max(0, w.P.x / w.TW))
    const ny = Math.min(1, Math.max(0, w.P.y / w.TH))
    const msg = JSON.stringify({ t: 'p', nx: +nx.toFixed(4), ny: +ny.toFixed(4), d: w.P.dir | 0, m: w.P.moving ? 1 : 0 })
    if (msg === lastSent) return
    lastSent = msg
    try { ws.send(msg) } catch {}
  }
  setInterval(flushSend, 120)

  function connect() {
    if (ws && (ws.readyState === 0 || ws.readyState === 1)) return
    let url = ''
    try { url = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws' } catch { return }
    let sock
    try { sock = new WebSocket(url) } catch { return schedule() }
    ws = sock
    sock.onopen = () => { retry = 0; MP.lastMsgAt = Date.now() }
    sock.onmessage = (e) => handle(e.data)
    sock.onclose = () => { MP.on = false; MP.id = null; remotes.length = 0; lastSent = ''; updateCount(); schedule() }
    sock.onerror = () => {}
  }
  // waspada koneksi bisu: server menyiar tiap 125 ms, jadi diam lama berarti socket setengah mati
  function checkAlive() {
    if (!MP.on || !ws) return
    if (Date.now() - (MP.lastMsgAt || 0) > SILENCE_MS) { lastSent = ''; try { ws.close() } catch {} }
  }
  setInterval(checkAlive, 2000)
  function schedule() {
    clearTimeout(retryT)
    retryT = setTimeout(connect, Math.min(10000, 3000 * ++retry))
  }
  connect()
  MP.PAL_N = PAL_N
})()
