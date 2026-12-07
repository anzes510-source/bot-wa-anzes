// Posisi UI lokal: tidak butuh server, tidak menyentuh gameplay.
export const UI_LAYOUT_KEY = 'mpw-ui-layout-v1'

export const DEFAULT_LAYOUT = {
  talkTop: 12,
  talkSide: 12,
  talkMaxHeightPct: 60,
  mapOffsetX: 10,
  mapOffsetY: 10,
  worldBtnsOffset: 10,
  joyOffsetX: 18,
  joyOffsetY: 18,
  actOffsetX: 22,
  actOffsetY: 22,
}

export function clamp(n, min, max) {
  n = Number(n)
  if (!Number.isFinite(n)) return min
  if (n < min) return min
  if (n > max) return max
  return n
}

function num(v, def, min, max) {
  const n = Number(v)
  return Number.isFinite(n) ? clamp(n, min, max) : def
}

export function sanitizeLayout(input) {
  const d = DEFAULT_LAYOUT
  const o = input && typeof input === 'object' ? input : {}
  return {
    talkTop: num(o.talkTop ?? d.talkTop, d.talkTop, 0, 200),
    talkSide: num(o.talkSide ?? d.talkSide, d.talkSide, 0, 200),
    talkMaxHeightPct: num(o.talkMaxHeightPct ?? d.talkMaxHeightPct, d.talkMaxHeightPct, 25, 90),
    mapOffsetX: num(o.mapOffsetX ?? d.mapOffsetX, d.mapOffsetX, 0, 120),
    mapOffsetY: num(o.mapOffsetY ?? d.mapOffsetY, d.mapOffsetY, 0, 120),
    worldBtnsOffset: num(o.worldBtnsOffset ?? d.worldBtnsOffset, d.worldBtnsOffset, 0, 120),
    joyOffsetX: num(o.joyOffsetX ?? d.joyOffsetX, d.joyOffsetX, 0, 160),
    joyOffsetY: num(o.joyOffsetY ?? d.joyOffsetY, d.joyOffsetY, 0, 160),
    actOffsetX: num(o.actOffsetX ?? d.actOffsetX, d.actOffsetX, 0, 160),
    actOffsetY: num(o.actOffsetY ?? d.actOffsetY, d.actOffsetY, 0, 160),
  }
}

export function loadLayout(storage = globalThis.localStorage) {
  try {
    const raw = storage && storage.getItem(UI_LAYOUT_KEY)
    return sanitizeLayout(raw ? JSON.parse(raw) : {})
  } catch {
    return sanitizeLayout({})
  }
}

export function saveLayout(layout, storage = globalThis.localStorage) {
  const safe = sanitizeLayout(layout)
  try { if (storage) storage.setItem(UI_LAYOUT_KEY, JSON.stringify(safe)) } catch {}
  return safe
}

export function resetLayout(storage = globalThis.localStorage) {
  try { if (storage) storage.removeItem(UI_LAYOUT_KEY) } catch {}
  return sanitizeLayout({})
}

export function applyLayout(root = globalThis.document && globalThis.document.documentElement, layout = loadLayout()) {
  if (!root) return sanitizeLayout(layout)
  const s = sanitizeLayout(layout)
  root.style.setProperty('--talk-top', s.talkTop + 'px')
  root.style.setProperty('--talk-side', s.talkSide + 'px')
  root.style.setProperty('--talk-max-h', s.talkMaxHeightPct + 'dvh')
  root.style.setProperty('--map-off-x', s.mapOffsetX + 'px')
  root.style.setProperty('--map-off-y', s.mapOffsetY + 'px')
  root.style.setProperty('--world-btns-off', s.worldBtnsOffset + 'px')
  root.style.setProperty('--joy-off-x', s.joyOffsetX + 'px')
  root.style.setProperty('--joy-off-y', s.joyOffsetY + 'px')
  root.style.setProperty('--act-off-x', s.actOffsetX + 'px')
  root.style.setProperty('--act-off-y', s.actOffsetY + 'px')
  return s
}

try { applyLayout() } catch {}
globalThis.UI_LAYOUT = { clamp, sanitizeLayout, loadLayout, saveLayout, resetLayout, applyLayout, UI_LAYOUT_KEY, DEFAULT_LAYOUT }
