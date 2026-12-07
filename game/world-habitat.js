(() => {
  const world = window.MPW
  if (!world) return
  const button = document.getElementById('worldAutoBtn')
  const panel = document.getElementById('habitatPanel')
  const guide = document.getElementById('habitatBtn')
  const list = document.getElementById('habitatList')
  const badge = document.getElementById('worldWeather')
  const gpsHud = document.getElementById('gpsHud')
  const gpsArrow = document.getElementById('gpsArrow')
  const gpsName = document.getElementById('gpsName')
  const gpsDist = document.getElementById('gpsDist')
  const gpsClear = document.getElementById('gpsClear')
  const gpsQuickBtn = document.getElementById('gpsQuickBtn')
  const gpsMenu = document.getElementById('gpsMenu')
  const closeGpsMenu = document.getElementById('closeGpsMenu')

  const names = { cerah: 'Cerah', berawan: 'Mendung', hujan: 'Hujan' }
  let catalog = [], offset = 0, goal = null, loading = false, lastFetch = 0
  const auto = window.WorldAuto = { running: false, habitat: null, target: null, busy: false, stop }

  function setWorldGoal(target) {
    if (!target || target === 'off') {
      goal = null
      window.WorldGoal = null
      if (gpsHud) gpsHud.classList.add('hidden')
      return
    }
    if (typeof target === 'string') {
      if (target === 'toko') {
        const sd = world.DOORS?.find(d => d.shop)
        if (sd) target = { id: 'toko', name: sd.name || 'Warung Toko Ikan', point: [sd.x + 0.5, sd.y + 0.5] }
      } else if (world.anchors?.[target]) {
        target = { ...world.anchors[target] }
      } else {
        return
      }
    }
    goal = target
    window.WorldGoal = goal
    updateGpsHud()
    world.say(`GPS aktif menuju ${goal.name}!`, 'var(--ok)')
  }
  window.setWorldGoal = setWorldGoal

  function updateGpsHud() {
    const g = window.WorldGoal || goal
    if (!gpsHud) return
    if (!g) { gpsHud.classList.add('hidden'); return }
    const dx = g.point[0] - world.P.x
    const dy = g.point[1] - world.P.y
    const dist = Math.hypot(dx, dy)
    if (dist <= 2.6) {
      world.say(`Sampai di ${g.name}!`, 'var(--ok)')
      setWorldGoal(null)
      return
    }
    const deg = Math.atan2(dy, dx) * 180 / Math.PI
    gpsHud.classList.remove('hidden')
    gpsName.textContent = g.name
    gpsDist.textContent = `${Math.round(dist)} petak`
    gpsArrow.style.transform = `rotate(${deg.toFixed(1)}deg)`
  }

  if (gpsClear) gpsClear.onclick = () => setWorldGoal(null)
  function toggleGpsMenu(open) {
    if (!gpsMenu) return
    gpsMenu.classList.toggle('hidden', !open)
    if (gpsQuickBtn) gpsQuickBtn.setAttribute('aria-expanded', String(open))
  }
  if (gpsQuickBtn) gpsQuickBtn.onclick = () => toggleGpsMenu(gpsMenu.classList.contains('hidden'))
  if (closeGpsMenu) closeGpsMenu.onclick = () => toggleGpsMenu(false)
  if (gpsMenu) {
    gpsMenu.querySelectorAll('[data-gps]').forEach((btn) => {
      btn.onclick = () => {
        setWorldGoal(btn.dataset.gps)
        toggleGpsMenu(false)
      }
    })
  }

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
        const errors = { need: 'Beli Pancing Auto di Warung Toko UMKM dahulu.', broken: 'Pancing Auto rusak. Beli lagi di warung.', auto_running: 'Auto sudah aktif. Tekan Stop dahulu.' }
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
    if (e.key === 'Escape') {
      if (!panel.classList.contains('hidden')) openGuide(false)
      if (gpsMenu && !gpsMenu.classList.contains('hidden')) toggleGpsMenu(false)
    }
  })

  function renderCatalog() {
    list.replaceChildren()
    const shopDoor = world.DOORS?.find(d => d.shop)
    if (shopDoor) {
      const article = document.createElement('article')
      const title = document.createElement('h3')
      title.textContent = '🏪 Warung Toko Ikan UMKM'
      const hint = document.createElement('p')
      hint.textContent = 'Stand tenda merah-putih di alun-alun desa • belanja umpan, pancing, dan jimat'
      const nav = document.createElement('button')
      nav.className = 'btn'
      nav.textContent = 'Arahkan GPS'
      nav.onclick = () => { setWorldGoal('toko'); openGuide(false) }
      article.append(title, hint, nav)
      list.append(article)
    }
    for (const h of catalog) {
      const article = document.createElement('article')
      const title = document.createElement('h3')
      const secCount = (h.secret || []).length
      title.textContent = `${h.name} (${secCount} Secret)`
      const hint = document.createElement('p')
      hint.textContent = h.hint
      const fish = document.createElement('p')
      fish.className = 'habitat-fish'
      fish.textContent = h.fish.map(f => `${f.secret ? '★ ' : ''}${f.name}${f.weather.length < 3 ? ` (${f.weather.map(w => names[w]).join('/')})` : ''}`).join(' · ')
      const nav = document.createElement('button')
      nav.className = 'btn ghost'
      nav.textContent = 'Arahkan GPS'
      nav.onclick = () => { setWorldGoal({ ...h, point: world.anchors?.[h.id]?.point || h.point }); openGuide(false) }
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
    updateGpsHud()
    const wx = window.WorldWeather
    if (!wx || Date.now() - lastFetch > 60000 || Date.now() + offset >= wx.nextAt) refresh()
    if (!wx) return
    const left = Math.max(0, Math.ceil((wx.nextAt - Date.now() - offset) / 60000))
    badge.textContent = `${names[wx.id]} · ganti ${left} mnt`
  }
  setInterval(tick, 350)
  refresh()
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refresh(); pollAuto() } })
})()
