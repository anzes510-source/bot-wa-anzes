(() => {
  let enabled = false
  try { enabled = localStorage.getItem('mp-graphics3d') === 'on' } catch {}
  window.WorldGraphics3D = enabled

  const isMobile = typeof innerWidth !== 'undefined' && innerWidth < 720
  const DEF_PERF = {
    quality: isMobile ? 'low' : 'medium', // low | medium | high
    fpsCap: isMobile ? 30 : 60,           // 30 | 45 | 60
    shadows: !isMobile,
    showFps: false,
  }
  const perf = { ...DEF_PERF }
  try {
    const saved = JSON.parse(localStorage.getItem('mp-perf') || 'null')
    if (saved && typeof saved === 'object') Object.assign(perf, saved)
  } catch {}

  const PRESETS = {
    low: { dpr: 0.85, shadowSize: 0, shadows: false, chunkRad: 13, particles: 0.4, aa: false, waterAnim: true },
    medium: { dpr: 1.15, shadowSize: 512, shadows: true, chunkRad: 18, particles: 0.75, aa: true, waterAnim: true },
    high: { dpr: 1.5, shadowSize: 1024, shadows: true, chunkRad: 24, particles: 1.0, aa: true, waterAnim: true },
  }

  window.WorldPerf = {
    get() {
      const p = PRESETS[perf.quality] || PRESETS.medium
      return {
        ...perf,
        dpr: Math.min(typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1, p.dpr),
        shadowSize: perf.shadows ? p.shadowSize : 0,
        shadowsOn: Boolean(perf.shadows && p.shadows),
        chunkRad: p.chunkRad,
        particles: p.particles,
        aa: p.aa,
        frameMs: 1000 / Math.max(20, Math.min(60, Number(perf.fpsCap) || 30)),
      }
    },
    set(patch) {
      Object.assign(perf, patch)
      try { localStorage.setItem('mp-perf', JSON.stringify(perf)) } catch {}
      if (typeof dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        dispatchEvent(new CustomEvent('perf-changed', { detail: this.get() }))
      }
    },
  }

  const button = document.getElementById('graphicsBtn')
  if (button) {
    button.textContent = enabled ? 'Grafis: 3D' : 'Grafis: 2D Ringan'
    button.setAttribute('aria-label', enabled ? 'Ganti ke grafis 2D ringan' : 'Ganti ke grafis 3D voxel')
    button.onclick = () => {
      try { localStorage.setItem('mp-graphics3d', enabled ? 'off' : 'on'); location.reload() } catch {}
    }
  }
})()
