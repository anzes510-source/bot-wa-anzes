(() => {
  const world = window.MPW
  if (!world) return
  const button = document.getElementById('worldAutoBtn')
  const panel = document.getElementById('habitatPanel')
  const guide = document.getElementById('habitatBtn')
  const list = document.getElementById('habitatList')
  const badge = document.getElementById('worldWeather')
  const names = { cerah: 'Cerah', berawan: 'Mendung', hujan: 'Hujan' }
  let catalog = [], offset = 0, goal = null, loading = false, lastFetch = 0
  const auto = window.WorldAuto = { running: false, habitat: null, target: null, busy: false, stop }

  function updateAuto(data) {
    auto.running = !!data.running
    auto.habitat = data.habitat || null
    if (!auto.running) auto.target = null
    button.textContent = auto.running ? 'Stop Auto' : 'Auto di sini'
    button.setAttribute('aria-pressed', String(auto.running))
    if (typeof setAuto === 'function') setAuto(auto.running)
  }
  addEventListener('world-auto', e => { if (!auto.busy) updateAuto(e.detail) })

  async function stop() {
    if (auto.busy) return
    auto.busy = true
    button.disabled = true
    try {
      const r = await autoRequest('/api/auto/stop', {})
      if (r.status !== 200) throw new Error('stop')
      updateAuto({ running: false })
      world.say('Auto berhenti. Kamu bisa berjalan lagi.', 'var(--mute)')
    } catch { world.say('Gagal menghentikan Auto. Periksa koneksi dan coba lagi.', 'var(--bad)') }
    finally { auto.busy = false; button.disabled = false }
  }
  button.onclick = async () => {
    if (auto.busy) return
    if (auto.running) return stop()
    if (world.CAST) { world.say('Selesaikan lemparan manual dahulu.', 'var(--acc)'); return }
    const target = world.fishingTarget()
    if (!target?.habitat) { world.say('Hadap air di dermaga, sungai, atau kolam untuk Auto.', 'var(--acc)'); return }
    auto.busy = true
    button.disabled = true
    try {
      const r = await autoRequest('/api/auto/start', { habitat: target.habitat })
      if (r.status !== 200) {
        const errors = { need: 'Beli Pancing Auto di toko dahulu.', broken: 'Pancing Auto rusak. Beli lagi di toko.', auto_running: 'Auto sudah aktif. Tekan Stop dahulu.' }
        world.say(errors[r.data.error] || 'Gagal mulai Auto. Coba lagi.', 'var(--acc)')
        if (r.status === 409) updateAuto({ running: true, habitat: r.data.habitat })
        return
      }
      auto.target = [target.x, target.y]
      updateAuto({ running: true, habitat: target.habitat })
      world.say('Auto aktif di perairan ini. Bergerak akan menghentikan Auto.', 'var(--ok)')
    } catch { world.say('Koneksi terputus. Periksa status Auto sebelum mencoba lagi.', 'var(--bad)') }
    finally { auto.busy = false; button.disabled = false }
  }
  function openGuide(open) {
    panel.classList.toggle('hidden', !open)
    guide.setAttribute('aria-expanded', String(open))
    if (open) document.getElementById('closeHabitat').focus()
    else guide.focus()
  }
  guide.onclick = () => openGuide(panel.classList.contains('hidden'))
  document.getElementById('closeHabitat').onclick = () => openGuide(false)
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panel.classList.contains('hidden')) openGuide(false)
  })
  function renderCatalog() {
    list.replaceChildren()
    const shopDoor = world.DOORS?.find(d => d.shop)
    if (shopDoor) {
      const article = document.createElement('article')
      const title = document.createElement('h3')
      title.textContent = 'Toko Ikan'
      const hint = document.createElement('p')
      hint.textContent = 'Pintu rumah paling kiri di jalan utama • belanja umpan, pancing, dan jimat'
      const nav = document.createElement('button')
      nav.className = 'btn ghost'
      nav.textContent = 'Tandai tujuan'
      nav.onclick = () => { goal = { name: 'Toko Ikan', point: [shopDoor.x, shopDoor.y] }; window.WorldGoal = goal; openGuide(false) }
      article.append(title, hint, nav)
      list.append(article)
    }
    for (const h of catalog) {
      const article = document.createElement('article')
      const title = document.createElement('h3')
      title.textContent = h.name
      const hint = document.createElement('p')
      hint.textContent = h.hint
      const fish = document.createElement('p')
      fish.className = 'habitat-fish'
      fish.textContent = h.fish.map(f => `${f.name}${f.weather.length < 3 ? ` (${f.weather.map(w => names[w]).join('/')})` : ''}`).join(' · ')
      const nav = document.createElement('button')
      nav.className = 'btn ghost'
      nav.textContent = 'Tandai tujuan'
      // titik GPS memakai koordinat peta di layar ini, bukan koordinat server
      nav.onclick = () => { goal = { ...h, point: world.anchors?.[h.id]?.point || h.point }; window.WorldGoal = goal; openGuide(false) }
      article.append(title, hint, fish, nav)
      list.append(article)
    }
  }
  async function refresh() {
    if (loading) return
    loading = true
    try {
      const r = await api('/api/world')
      if (r.status !== 200) return
      window.WorldWeather = r.data.weather
      // server memberi tahu apakah fitur tanya-bebas NPC (LLM) tersedia (butuh API key di server)
      window.NPC_AI = { available: !!r.data.npcAi }
      offset = r.data.weather.serverAt - Date.now()
      catalog = r.data.habitats
      world.habitatCatalog = () => catalog
      renderCatalog()
      lastFetch = Date.now()
    } catch { badge.textContent = 'Cuaca: koneksi terputus' }
    finally { loading = false }
  }
  function tick() {
    if (!world.isOn() || document.hidden) return
    const wx = window.WorldWeather
    if (!wx || Date.now() - lastFetch > 60000 || Date.now() + offset >= wx.nextAt) refresh()
    if (!wx) return
    const left = Math.max(0, Math.ceil((wx.nextAt - Date.now() - offset) / 60000))
    let text = `${names[wx.id]} · ganti ${left} mnt`
    // penanda bisa dipasang dari panel habitat maupun dari dialog NPC
    const g = window.WorldGoal || goal
    if (g) {
      const dx = g.point[0] - world.P.x, dy = g.point[1] - world.P.y
      const distance = Math.round(Math.hypot(dx, dy))
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '→' : '←') : (dy > 0 ? '↓' : '↑')
      text += ` | ${dir} ${g.name} ${distance} petak`
    }
    badge.textContent = text
  }
  setInterval(tick, 1000)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); pollAuto() } })
})()
