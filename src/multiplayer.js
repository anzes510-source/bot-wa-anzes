// Hub multiplayer ringan di server game yang sama: klien terhubung ke ws(s)://host/ws
// dengan cookie sesi yang sama seperti halaman game. Posisi dikirim dinormalisasi 0..1
// supaya pemain dengan ukuran peta berbeda (Kecil/Sedang/Besar) tetap kompatibel.
// Hanya posisi dan nama yang disiarkan; saldo, tas, dan tangkapan tetap data akun masing-masing.
import { WebSocketServer } from 'ws'

const TICK_MS = 125 // siaran posisi 8x per detik
const MAX_MSG_PER_SEC = 30 // lebih dari itu dianggap flood
const HEARTBEAT_MS = 30000
const MAX_PLAYERS_DEFAULT = 24 // aman untuk server 4 GB

const num01 = (v) => {
  v = Number(v)
  if (!Number.isFinite(v)) return 0
  return v < 0 ? 0 : v > 1 ? 1 : v
}

export function attachMultiplayer(server, { sessionKey, getName, maxPlayers = MAX_PLAYERS_DEFAULT } = {}) {
  if (typeof sessionKey !== 'function') return null
  const wss = new WebSocketServer({ noServer: true, maxPayload: 512 })
  const players = new Map() // ws -> state
  let nextId = 1
  let tick = null

  const broadcast = (obj) => {
    const s = JSON.stringify(obj)
    for (const [ws] of players) if (ws.readyState === 1) { try { ws.send(s) } catch {} }
  }

  const startTick = () => {
    if (tick) return
    tick = setInterval(() => {
      if (players.size === 0) { clearInterval(tick); tick = null; return }
      const ps = []
      for (const st of players.values()) ps.push([st.id, st.ci, st.nx, st.ny, st.d, st.m])
      broadcast({ t: 's', ps })
    }, TICK_MS)
    if (tick.unref) tick.unref()
  }

  server.on('upgrade', (req, socket, head) => {
    let path = '/'
    try { path = new URL(req.url, 'http://x').pathname } catch {}
    if (path !== '/ws') return socket.destroy() // jangan gantungkan socket dari scanner
    const deny = (code, text) => {
      socket.write(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`)
      socket.destroy()
    }
    // harus punya sesi game yang sah (cookie gsid)
    const key = sessionKey(req)
    if (!key) return deny(401, 'Unauthorized')
    // klien browser harus berasal dari host yang sama (anti situs lain memakai cookie)
    const origin = String(req.headers.origin || '')
    if (origin) {
      try { if (new URL(origin).host !== String(req.headers.host || '')) return socket.destroy() } catch { return socket.destroy() }
    }
    if (players.size >= maxPlayers) return deny(503, 'Service Unavailable')
    wss.handleUpgrade(req, socket, head, (ws) => {
      const id = nextId++
      const ci = id % 8
      const st = { id, ci, name: 'Pemancing', nx: 0.5, ny: 0.5, d: 0, m: 0, alive: true, nMsg: 0, nWin: Date.now() + 1000 }
      // pembersihan dipasang sebelum await apa pun: klien bisa pergi saat nama masih dimuat
      let added = false
      ws.on('error', () => {})
      ws.on('pong', () => { st.alive = true })
      ws.on('close', () => {
        if (!added) return
        players.delete(ws)
        if (players.size === 0 && tick) { clearInterval(tick); tick = null }
        broadcast({ t: 'l', id })
      })
      // nama tampilan dimuat dari data akun; kalau klien sudah pergi, jangan jadikan pemain hantu
      Promise.resolve(getName(key)).then((nm) => {
        if (added || ws.readyState !== 1) return
        st.name = String(nm || 'Pemancing')
        if (st.name.length > 24) st.name = st.name.slice(0, 24)
        added = true
        players.set(ws, st)
        try { ws.send(JSON.stringify({ t: 'hi', id })) } catch {}
        // daftar nama pemain yang sudah ada, supaya klien baru tahu siapa mereka
        try { ws.send(JSON.stringify({ t: 'r', ps: [...players.values()].filter((p) => p.id !== id).map((p) => [p.id, p.name, p.ci]) })) } catch {}
        broadcast({ t: 'j', id, n: st.name, ci })
        ws.on('message', (raw) => {
          const now = Date.now()
          if (now > st.nWin) { st.nWin = now + 1000; st.nMsg = 0 }
          if (++st.nMsg > MAX_MSG_PER_SEC) { try { ws.close(1008, 'flood') } catch {} return }
          let m
          try { m = JSON.parse(String(raw)) } catch { return }
          if (!m || m.t !== 'p') return
          st.nx = num01(m.nx)
          st.ny = num01(m.ny)
          const d = Math.floor(Number(m.d))
          st.d = Number.isFinite(d) && d >= 0 && d <= 3 ? d : 0
          st.m = m.m ? 1 : 0
        })
        startTick()
      }).catch(() => {})
    })
  })

  const hb = setInterval(() => {
    for (const [ws, st] of players) {
      if (!st.alive) { ws.terminate(); continue }
      st.alive = false
      try { ws.ping() } catch {}
    }
  }, HEARTBEAT_MS)
  if (hb.unref) hb.unref()

  return { count: () => players.size, maxPlayers }
}
