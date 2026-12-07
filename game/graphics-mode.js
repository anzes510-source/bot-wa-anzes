(() => {
  let enabled = false
  try { enabled = localStorage.getItem('mp-graphics3d') === 'on' } catch {}
  window.WorldGraphics3D = enabled
  const button = document.getElementById('graphicsBtn')
  button.textContent = enabled ? 'Grafis: 3D' : 'Grafis: Ringan'
  button.setAttribute('aria-label', enabled ? 'Ganti ke grafis ringan' : 'Ganti ke grafis 3D, lebih berat')
  button.onclick = () => {
    try { localStorage.setItem('mp-graphics3d', enabled ? 'off' : 'on'); location.reload() } catch {}
  }
})()
