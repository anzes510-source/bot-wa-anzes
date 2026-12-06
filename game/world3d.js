// Dunia 3D Cozy Voxel v10: three.js r160 dengan tekstur piksel prosedural, Warung UMKM 3D,
// rumah beratap pelana jelas, tanaman kebun, hewan detail, panah GPS 3D, siang-malam, dan kontrol FPS/kualitas.
import * as THREE from '/vendor/three.module.js'

;(() => {
const api = window.MPW3 = { on: false }
if (!window.WorldGraphics3D) return
const D = window.MPW
const cv = document.getElementById('world3dCv')
if (!D || !cv) return

let perf = window.WorldPerf ? window.WorldPerf.get() : { dpr: 1.15, shadowSize: 512, shadowsOn: true, chunkRad: 18, aa: true, frameMs: 16.6 }
let renderer = null
try {
  renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: perf.aa, powerPreference: 'default' })
} catch (e) { console.warn('WebGL tidak tersedia, dunia 2D dipakai', e); return }
renderer.setClearColor(0x000000, 0)
renderer.setPixelRatio(perf.dpr)
renderer.shadowMap.enabled = perf.shadowsOn
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.2

const { TW, TH, T, COL, P } = D
const REMOTE_PAL = ['#e07850', '#70c090', '#d07070', '#b0a0e0', '#e0c060', '#60b0d0', '#c08050', '#90c060']
const remoteF = new Map()
const CH = 8
let rad2 = perf.chunkRad * perf.chunkRad

const scene = new THREE.Scene()
scene.fog = new THREE.FogExp2(0xd8eefc, 0.018)

const hemi = new THREE.HemisphereLight(0xfffdf2, 0x86ad6e, 1.35)
const amb = new THREE.AmbientLight(0xfff8e6, 0.45)
const sun = new THREE.DirectionalLight(0xfffbe8, 1.85)
sun.castShadow = perf.shadowsOn
if (perf.shadowsOn) {
  sun.shadow.mapSize.set(perf.shadowSize || 512, perf.shadowSize || 512)
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 0.5, far: 110 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.001
  sun.shadow.normalBias = 0.03
}
scene.add(hemi, amb, sun, sun.target)
const cam = new THREE.PerspectiveCamera(34, 1, 0.5, 220)

addEventListener('perf-changed', (e) => {
  perf = e.detail || perf
  rad2 = perf.chunkRad * perf.chunkRad
  renderer.setPixelRatio(perf.dpr)
  renderer.shadowMap.enabled = perf.shadowsOn
  sun.castShadow = perf.shadowsOn
})

// ---------- GENERATOR TEKSTUR PIKSEL TAJAM (Anti-Prototype!) ----------
function makeTex(drawFn, size = 32) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  g.imageSmoothingEnabled = false
  drawFn(g, size)
  const tex = new THREE.CanvasTexture(c)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

const TEX_GRASS = makeTex((g, s) => {
  g.fillStyle = '#5da84b'; g.fillRect(0, 0, s, s)
  const cols = ['#4d963c', '#6eb85a', '#438534', '#7ac766']
  for (let i = 0; i < 42; i++) {
    g.fillStyle = cols[i % cols.length]
    g.fillRect((i * 19) % (s - 2), (i * 13) % (s - 2), 2, 2)
  }
})
const TEX_PATH = makeTex((g, s) => {
  g.fillStyle = '#c89e66'; g.fillRect(0, 0, s, s)
  for (let i = 0; i < 36; i++) {
    g.fillStyle = i % 2 ? '#b38850' : '#dbba82'
    g.fillRect((i * 17) % (s - 2), (i * 23) % (s - 2), 3, 2)
  }
})
const TEX_SAND = makeTex((g, s) => {
  g.fillStyle = '#edd892'; g.fillRect(0, 0, s, s)
  for (let i = 0; i < 30; i++) {
    g.fillStyle = i % 2 ? '#dcc47c' : '#f7eab4'
    g.fillRect((i * 11) % (s - 2), (i * 19) % (s - 2), 2, 1)
  }
})
const TEX_COBBLE = makeTex((g, s) => {
  g.fillStyle = '#8b8880'; g.fillRect(0, 0, s, s)
  for (let y = 0; y < s; y += 8) for (let x = 0; x < s; x += 8) {
    const ox = (y % 16 === 0) ? 0 : 4
    g.fillStyle = (x + y) % 16 === 0 ? '#aba89e' : '#9c998f'
    g.fillRect((x + ox) % s, y + 1, 6, 6)
  }
})
const TEX_SOIL = makeTex((g, s) => {
  g.fillStyle = '#734b2a'; g.fillRect(0, 0, s, s)
  for (let y = 2; y < s; y += 6) {
    g.fillStyle = '#5c3a1f'; g.fillRect(0, y, s, 2)
    g.fillStyle = '#875c38'; g.fillRect(0, y + 2, s, 1)
  }
})
const TEX_PLANK = makeTex((g, s) => {
  g.fillStyle = '#9c6a3c'; g.fillRect(0, 0, s, s)
  for (let y = 0; y < s; y += 8) {
    g.fillStyle = '#6e4522'; g.fillRect(0, y, s, 1)
    g.fillStyle = '#b47f4d'; g.fillRect(0, y + 1, s, 2)
  }
})
const TEX_AWNING = makeTex((g, s) => {
  for (let x = 0; x < s; x += 4) {
    g.fillStyle = (x / 4) % 2 === 0 ? '#d93d36' : '#f7f2e4'
    g.fillRect(x, 0, 4, s)
  }
})
const TEX_ROOF_RED = makeTex((g, s) => {
  g.fillStyle = '#b8463a'; g.fillRect(0, 0, s, s)
  for (let y = 0; y < s; y += 6) {
    g.fillStyle = '#8a2f26'; g.fillRect(0, y, s, 1)
    g.fillStyle = '#cf5c4c'; g.fillRect(0, y + 1, s, 1)
  }
})
const TEX_ROOF_BLUE = makeTex((g, s) => {
  g.fillStyle = '#4e6d94'; g.fillRect(0, 0, s, s)
  for (let y = 0; y < s; y += 6) {
    g.fillStyle = '#364d6b'; g.fillRect(0, y, s, 1)
    g.fillStyle = '#688ab5'; g.fillRect(0, y + 1, s, 1)
  }
})
const TEX_WALL = makeTex((g, s) => {
  g.fillStyle = '#ecd5b0'; g.fillRect(0, 0, s, s)
  g.fillStyle = '#7a4f2b'
  g.fillRect(0, 0, s, 3); g.fillRect(0, s - 3, s, 3)
  g.fillRect(0, 0, 3, s); g.fillRect(s - 3, 0, 3, s)
})

const BOX = new THREE.BoxGeometry(1, 1, 1)
const CONE = new THREE.ConeGeometry(0.55, 1, 7)
const CYL = new THREE.CylinderGeometry(0.38, 0.45, 1, 7)
const PRISM = new THREE.CylinderGeometry(0.5, 0.5, 1, 3)

const MATS = new Map()
const mat = (hex, roughness = 0.78, metalness = 0.06, mapTex = null) => {
  const key = `${hex}_${roughness}_${metalness}_${mapTex ? mapTex.id : 0}`
  let m = MATS.get(key)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness, map: mapTex || null })
    MATS.set(key, m)
  }
  return m
}
const WHITE_MAT = mat(0xffffff, 0.85, 0.04)
const GRASS_MAT = mat(0xffffff, 0.9, 0.02, TEX_GRASS)
const PATH_MAT = mat(0xffffff, 0.92, 0.02, TEX_PATH)
const SAND_MAT = mat(0xffffff, 0.88, 0.02, TEX_SAND)
const COBBLE_MAT = mat(0xffffff, 0.85, 0.05, TEX_COBBLE)
const SOIL_MAT = mat(0xffffff, 0.95, 0.0, TEX_SOIL)
const PLANK_MAT = mat(0xffffff, 0.82, 0.04, TEX_PLANK)
const AWNING_MAT = mat(0xffffff, 0.7, 0.05, TEX_AWNING)
const ROOF_RED_MAT = mat(0xffffff, 0.75, 0.06, TEX_ROOF_RED)
const ROOF_BLUE_MAT = mat(0xffffff, 0.75, 0.06, TEX_ROOF_BLUE)
const WALL_MAT = mat(0xffffff, 0.82, 0.02, TEX_WALL)
const WATER_MAT = new THREE.MeshStandardMaterial({ color: 0x2e86d4, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.86 })
const GLOW_WIN_MAT = new THREE.MeshStandardMaterial({ color: 0x8fd8ff, emissive: 0xffc85a, emissiveIntensity: 0.15, roughness: 0.2 })
const LAMP_GLOW_MAT = new THREE.MeshStandardMaterial({ color: 0xfff0b0, emissive: 0xffd056, emissiveIntensity: 0.4, roughness: 0.3 })

const HT = {
  [T.WATER]: 0.3, [T.RIVER]: 0.32, [T.FALL]: 0.4, [T.SHALLOW]: 0.48, [T.SAND]: 0.68,
  [T.PATH]: 0.86, [T.SOIL]: 0.88, [T.COBBLE]: 0.9, [T.ROCK]: 1.25, [T.FENCE]: 1.0,
  [T.CLIFF]: 2.4, [T.DOCK]: 0.88, [T.PLANK]: 0.88,
}
const TALL = new Set([T.TREE, T.PINE, T.BIRCH, T.PALM, T.BUSH, T.PROP])
const WATERS = new Set([T.WATER, T.RIVER, T.FALL])
const BUILDING_TILES = new Set([T.WALL, T.ROOF, T.DOOR, T.STAND_ROOF, T.STAND_CTR])
const hOf = (t) => HT[t] ?? 1.0
const baseOf = (t) => (TALL.has(t) || BUILDING_TILES.has(t) ? T.GRASS : t)
const groundY = (x, y) => hOf(baseOf(D.getT(Math.floor(x), Math.floor(y))))
const hr = (x, y, k) => {
  let h = (x * 374761393 + y * 668265263 + k * 1442695041) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

// ---------- BANGUNAN 3D NYATA: RUMAH BERATAP PELANA & STAND WARUNG UMKM ----------
function addBox(parent, material, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(BOX, material)
  m.scale.set(w, h, d)
  m.position.set(x, y, z)
  if (rx || ry || rz) m.rotation.set(rx, ry, rz)
  m.castShadow = true; m.receiveShadow = true
  parent.add(m)
  return m
}

function buildArchitecture() {
  // 1. Rumah Warga dengan atap pelana miring jelas, cerobong, pintu teras, dan jendela menyala saat malam
  for (const ho of D.HOUSES || []) {
    const g = new THREE.Group()
    const cx = ho.x + ho.w / 2, cz = ho.y + ho.h / 2
    const bw = ho.w - 0.3, bd = ho.h - 0.5, bh = 2.1
    const baseY = 1.0
    // Fondasi batu
    addBox(g, COBBLE_MAT, bw + 0.25, 0.35, bd + 0.25, cx, baseY + 0.17, cz)
    // Dinding rumah
    addBox(g, WALL_MAT, bw, bh, bd, cx, baseY + 0.35 + bh / 2, cz)
    // Atap pelana (prisma segitiga horizontal)
    const roofM = new THREE.Mesh(PRISM, ho.roofStyle === 1 ? ROOF_BLUE_MAT : ROOF_RED_MAT)
    roofM.rotation.z = Math.PI / 2
    roofM.rotation.x = Math.PI / 6
    roofM.scale.set(bd * 0.92, bw + 0.7, bd * 0.92)
    roofM.position.set(cx, baseY + 0.35 + bh + 0.65, cz)
    roofM.castShadow = true; roofM.receiveShadow = true
    g.add(roofM)
    // Cerobong asap
    addBox(g, mat('#6a584a'), 0.45, 1.1, 0.45, ho.x + 1.1, baseY + bh + 1.4, ho.y + 1.0)
    // Pintu kayu depan
    const dx = ho.dx + 0.5, dz = cz + bd / 2 + 0.04
    addBox(g, mat('#5c3418'), 0.9, 1.35, 0.12, dx, baseY + 1.02, dz)
    addBox(g, mat('#ffd84d', 0.3, 0.7), 0.1, 0.1, 0.08, dx + 0.26, baseY + 1.0, dz + 0.06)
    // Dua jendela depan rapi
    for (const wx of [cx - bw * 0.32, cx + bw * 0.32]) {
      addBox(g, mat('#4a2c16'), 0.72, 0.68, 0.1, wx, baseY + 1.45, dz)
      addBox(g, GLOW_WIN_MAT, 0.54, 0.5, 0.08, wx, baseY + 1.45, dz + 0.04)
    }
    scene.add(g)
  }

  // 2. Stand UMKM Warung Toko Ikan: tenda merah putih miring, 4 tiang kayu, meja display ikan & toples umpan!
  for (const st of D.STANDS || []) {
    const g = new THREE.Group()
    const cx = st.x + st.w / 2, cz = st.y + 1.0, baseY = 0.9
    // Lantai kayu teras stand
    addBox(g, PLANK_MAT, st.w + 0.2, 0.18, 2.2, cx, baseY + 0.09, cz + 0.1)
    // 4 tiang kayu sudut
    for (const px of [st.x + 0.2, st.x + st.w - 0.2]) {
      for (const pz of [st.y + 0.15, st.y + 1.85]) {
        addBox(g, mat('#6e4220'), 0.18, 2.35, 0.18, px, baseY + 1.25, pz)
      }
    }
    // Tenda miring merah-putih UMKM
    addBox(g, AWNING_MAT, st.w + 0.6, 0.14, 2.5, cx, baseY + 2.55, cz + 0.05, 0.22, 0, 0)
    // Papan nama "TOKO" di atas depan tenda
    addBox(g, mat('#5c3418'), 1.8, 0.5, 0.12, cx, baseY + 2.85, st.y + 1.95)
    addBox(g, mat('#f7e2a8'), 1.55, 0.34, 0.14, cx, baseY + 2.85, st.y + 1.98)
    // Meja etalase UMKM depan
    addBox(g, PLANK_MAT, st.w - 0.3, 0.85, 0.72, cx, baseY + 0.55, st.y + 1.55)
    // Kotak es display ikan segar (kiri)
    addBox(g, mat('#d8f0ff'), 1.05, 0.22, 0.5, st.x + 0.9, baseY + 1.08, st.y + 1.55)
    addBox(g, mat('#3ca4e0'), 0.38, 0.14, 0.18, st.x + 0.75, baseY + 1.22, st.y + 1.55)
    addBox(g, mat('#f08a3a'), 0.36, 0.14, 0.18, st.x + 1.15, baseY + 1.22, st.y + 1.55)
    // Toples umpan warna-warni (kanan)
    addBox(g, mat('#ff7aa0'), 0.25, 0.32, 0.25, st.x + st.w - 1.15, baseY + 1.12, st.y + 1.55)
    addBox(g, mat('#8668f0'), 0.25, 0.36, 0.25, st.x + st.w - 0.75, baseY + 1.14, st.y + 1.55)
    // Peti kayu & lentera gantung hangat
    addBox(g, mat('#a8723a'), 0.55, 0.5, 0.55, st.x + 0.55, baseY + 0.38, st.y + 0.5)
    addBox(g, LAMP_GLOW_MAT, 0.26, 0.32, 0.26, cx, baseY + 2.15, st.y + 1.8)
    scene.add(g)
  }
}

// ---------- DUNIA CHUNK TERRAIN, VEGETASI, & TANAMAN KEBUN ----------
const chunks = []
function buildWorld() {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color()
  function fill(geo, material, list, colored = true) {
    if (!list.length) return null
    const im = new THREE.InstancedMesh(geo, material, list.length)
    list.forEach(([px, py, pz, sx, sy, sz, hex], i) => {
      p.set(px, py, pz); s.set(sx, sy, sz); m.compose(p, q, s)
      im.setMatrixAt(i, m)
      if (colored && hex) { c.set(hex); im.setColorAt(i, c) }
    })
    im.instanceMatrix.needsUpdate = true
    if (im.instanceColor) im.instanceColor.needsUpdate = true
    im.castShadow = true; im.receiveShadow = true
    return im
  }

  for (let cy = 0; cy < Math.ceil(TH / CH); cy++) for (let cx = 0; cx < Math.ceil(TW / CH); cx++) {
    const grass = [], path = [], sand = [], cobble = [], soil = [], plank = []
    const boxes = [], cones = [], cyls = [], water = [], lamps = []

    for (let y = cy * CH; y < Math.min(TH, cy * CH + CH); y++) for (let x = cx * CH; x < Math.min(TW, cx * CH + CH); x++) {
      const t = D.getT(x, y), b = baseOf(t), hb = hOf(b)
      if (WATERS.has(t)) {
        water.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, COL[t] || '#2e86d4'])
      } else if (b === T.PATH) {
        path.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, '#ffffff'])
      } else if (b === T.SAND) {
        let nearW = false
        for (let dy = -1; dy <= 1 && !nearW; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nt = D.getT(x + dx, y + dy)
          if (nt === T.WATER || nt === T.SHALLOW) { nearW = true; break }
        }
        sand.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, nearW ? '#d4bc7a' : '#ffffff'])
      } else if (b === T.COBBLE) {
        cobble.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, '#ffffff'])
      } else if (b === T.SOIL) {
        soil.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, '#ffffff'])
      } else if (b === T.DOCK || b === T.PLANK) {
        plank.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, '#ffffff'])
      } else if (b === T.GRASS || b === T.GRASS2 || b === T.TGRASS || b === T.FLOWER) {
        const tint = b === T.GRASS2 ? '#eaf5e4' : '#ffffff'
        grass.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, tint])
        if (t === T.FLOWER) {
          boxes.push([x + 0.35, hb + 0.14, y + 0.4, 0.14, 0.24, 0.14, '#ffe066'])
          boxes.push([x + 0.68, hb + 0.14, y + 0.65, 0.14, 0.22, 0.14, '#ff7aa8'])
        }
      } else {
        boxes.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, COL[b] || '#6b6f7a'])
      }

      // Tanaman kebun 3D nyata di atas T.SOIL
      const dc = D.deco ? D.deco[y * TW + x] : 0
      if (t === T.SOIL && dc >= 13 && dc <= 18) {
        if (dc === 13) { boxes.push([x + 0.5, hb + 0.18, y + 0.5, 0.22, 0.25, 0.22, '#f08a2a']); boxes.push([x + 0.5, hb + 0.38, y + 0.5, 0.28, 0.22, 0.28, '#4ea846']) }
        else if (dc === 14) { boxes.push([x + 0.5, hb + 0.18, y + 0.5, 0.28, 0.24, 0.28, '#a85cc8']); boxes.push([x + 0.5, hb + 0.36, y + 0.5, 0.3, 0.18, 0.3, '#52b44c']) }
        else if (dc === 15) { boxes.push([x + 0.5, hb + 0.42, y + 0.5, 0.18, 0.72, 0.18, '#5aa844']); boxes.push([x + 0.62, hb + 0.48, y + 0.5, 0.14, 0.26, 0.14, '#ffd84a']) }
        else if (dc === 16) { boxes.push([x + 0.5, hb + 0.32, y + 0.5, 0.42, 0.48, 0.42, '#429a42']); boxes.push([x + 0.65, hb + 0.38, y + 0.65, 0.14, 0.14, 0.14, '#e04236']) }
        else if (dc === 17) { boxes.push([x + 0.5, hb + 0.2, y + 0.5, 0.48, 0.32, 0.48, '#6ec458']) }
        else { boxes.push([x + 0.5, hb + 0.42, y + 0.5, 0.14, 0.72, 0.14, '#4e9e42']); boxes.push([x + 0.5, hb + 0.85, y + 0.5, 0.38, 0.38, 0.12, '#ffd83a']) }
      }

      // Pagar, batu lumut, pohon, palem, prop
      if (t === T.FENCE) {
        boxes.push([x + 0.5, hb + 0.25, y + 0.5, 0.22, 0.75, 0.22, '#7a4f26'])
        boxes.push([x + 0.5, hb + 0.45, y + 0.5, 0.96, 0.14, 0.12, '#966538'])
      } else if (t === T.ROCK) {
        boxes.push([x + 0.5, hb + 0.2, y + 0.5, 0.82, 0.75, 0.82, '#7b808e'])
        boxes.push([x + 0.45, hb + 0.55, y + 0.45, 0.48, 0.22, 0.48, '#5da84b']) // lumut atas batu
      } else if (t === T.PINE) {
        cyls.push([x + 0.5, hb + 0.5, y + 0.5, 0.32, 1.0, 0.32, '#5c3a21'])
        cones.push([x + 0.5, hb + 1.5, y + 0.5, 1.35, 1.3, 1.35, '#1e5834'])
        cones.push([x + 0.5, hb + 2.3, y + 0.5, 1.0, 1.1, 1.0, '#2a7244'])
        cones.push([x + 0.5, hb + 2.95, y + 0.5, 0.62, 0.85, 0.62, '#3a8c56'])
      } else if (t === T.TREE) {
        cyls.push([x + 0.5, hb + 0.55, y + 0.5, 0.35, 1.1, 0.35, '#6b4226'])
        boxes.push([x + 0.5, hb + 1.5, y + 0.5, 1.25, 1.0, 1.25, '#2f823e'])
        boxes.push([x + 0.4, hb + 2.05, y + 0.45, 0.82, 0.62, 0.82, '#46a44e'])
        if (hr(x, y, 77) < 0.45) boxes.push([x + 0.2, hb + 1.45, y + 0.85, 0.16, 0.16, 0.16, '#e84840'])
      } else if (t === T.BIRCH) {
        cyls.push([x + 0.5, hb + 0.6, y + 0.5, 0.28, 1.2, 0.28, '#f0eee6'])
        boxes.push([x + 0.5, hb + 1.65, y + 0.5, 1.1, 0.95, 1.1, '#8ecc58'])
      } else if (t === T.PALM) {
        cyls.push([x + 0.5, hb + 0.9, y + 0.5, 0.28, 1.8, 0.28, '#9a6b3c'])
        boxes.push([x + 0.5, hb + 1.9, y + 0.5, 1.55, 0.24, 0.4, '#4ea848'])
        boxes.push([x + 0.5, hb + 1.9, y + 0.5, 0.4, 0.24, 1.55, '#5cb852'])
        boxes.push([x + 0.5, hb + 1.72, y + 0.5, 0.32, 0.22, 0.32, '#6b4222']) // kelapa
      } else if (t === T.BUSH) {
        boxes.push([x + 0.5, hb + 0.3, y + 0.5, 0.85, 0.6, 0.85, '#348440'])
        boxes.push([x + 0.45, hb + 0.58, y + 0.45, 0.5, 0.32, 0.5, '#4aa452'])
      } else if (t === T.PROP) {
        const k = D.prop ? D.prop[y * TW + x] : 0
        if (k === 2) {
          boxes.push([x + 0.5, hb + 0.75, y + 0.5, 0.16, 1.5, 0.16, '#3e4250'])
          lamps.push([x + 0.5, hb + 1.65, y + 0.5, 0.36, 0.38, 0.36, '#fff2b0'])
        } else if (k === 1) { // sumur desa
          cyls.push([x + 0.5, hb + 0.4, y + 0.5, 1.1, 0.8, 1.1, '#8c909c'])
          boxes.push([x + 0.5, hb + 1.35, y + 0.5, 1.0, 0.35, 0.9, '#b04238'])
        } else if (k === 11) { // payung pantai
          cyls.push([x + 0.5, hb + 0.65, y + 0.5, 0.1, 1.3, 0.1, '#e8e8ee'])
          cones.push([x + 0.5, hb + 1.4, y + 0.5, 1.5, 0.45, 1.5, '#e84848'])
        } else {
          boxes.push([x + 0.5, hb + 0.35, y + 0.5, 0.68, 0.68, 0.68, '#9c6838'])
        }
      }
    }

    const grp = new THREE.Group()
    if (grass.length) grp.add(fill(BOX, GRASS_MAT, grass))
    if (path.length) grp.add(fill(BOX, PATH_MAT, path, false))
    if (sand.length) grp.add(fill(BOX, SAND_MAT, sand))
    if (cobble.length) grp.add(fill(BOX, COBBLE_MAT, cobble, false))
    if (soil.length) grp.add(fill(BOX, SOIL_MAT, soil, false))
    if (plank.length) grp.add(fill(BOX, PLANK_MAT, plank, false))
    if (boxes.length) grp.add(fill(BOX, WHITE_MAT, boxes))
    if (cones.length) grp.add(fill(CONE, WHITE_MAT, cones))
    if (cyls.length) grp.add(fill(CYL, WHITE_MAT, cyls))
    if (lamps.length) grp.add(fill(BOX, LAMP_GLOW_MAT, lamps, false))
    let wim = null
    if (water.length) { wim = fill(BOX, WATER_MAT, water); if (wim) { wim.castShadow = false; grp.add(wim) } }
    grp.visible = false
    scene.add(grp)
    chunks.push({ grp, x: cx * CH + CH / 2, y: cy * CH + CH / 2, water: wim })
  }
}

// ---------- KARAKTER, HEWAN DETAIL, PANCING & PANAH GPS 3D ----------
const DIR_ROT = [0, -Math.PI / 2, Math.PI / 2, Math.PI]
function part(parent, hex, w, h, d, x, y, z) {
  const mesh = new THREE.Mesh(BOX, mat(hex, 0.72, 0.08))
  mesh.scale.set(w, h, d); mesh.position.set(x, y, z)
  mesh.castShadow = true; mesh.receiveShadow = true
  parent.add(mesh); return mesh
}
function pivot(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g }

function figure(shirtColor, hatColor = null) {
  const g = new THREE.Group()
  const legL = pivot(g, -0.12, 0.44, 0), legR = pivot(g, 0.12, 0.44, 0)
  part(legL, '#2b3248', 0.21, 0.44, 0.21, 0, -0.22, 0)
  part(legR, '#2b3248', 0.21, 0.44, 0.21, 0, -0.22, 0)
  part(g, shirtColor, 0.5, 0.52, 0.3, 0, 0.7, 0)
  part(g, '#4a321e', 0.52, 0.08, 0.32, 0, 0.48, 0)
  const armL = pivot(g, -0.33, 0.9, 0), armR = pivot(g, 0.33, 0.9, 0)
  part(armL, '#f2c6a0', 0.15, 0.44, 0.15, 0, -0.22, 0)
  part(armR, '#f2c6a0', 0.15, 0.44, 0.15, 0, -0.22, 0)
  part(armL, shirtColor, 0.18, 0.2, 0.18, 0, -0.1, 0)
  part(armR, shirtColor, 0.18, 0.2, 0.18, 0, -0.1, 0)
  part(g, '#f2c6a0', 0.4, 0.4, 0.4, 0, 1.15, 0)
  if (hatColor) {
    part(g, hatColor, 0.68, 0.08, 0.68, 0, 1.36, 0) // topi jerami/caping
    part(g, hatColor, 0.44, 0.16, 0.44, 0, 1.46, 0)
  } else {
    part(g, '#3a2a1a', 0.44, 0.15, 0.44, 0, 1.36, 0)
  }
  part(g, '#1a1008', 0.06, 0.08, 0.03, -0.1, 1.16, 0.2)
  part(g, '#1a1008', 0.06, 0.08, 0.03, 0.1, 1.16, 0.2)
  scene.add(g)
  return { g, legL, legR, armL, armR }
}

function pose(f, x, z, gy, dir, moving, walk) {
  f.g.position.set(x, gy, z)
  f.g.rotation.y = DIR_ROT[dir] || 0
  const sw = moving ? Math.sin(walk * 1.4) * 0.72 : Math.sin(performance.now() / 320 + x) * 0.04
  f.legL.rotation.x = sw; f.legR.rotation.x = -sw
  f.armL.rotation.x = -sw * 0.7; f.armR.rotation.x = sw * 0.7
}

function animalGroup(a) {
  const g = new THREE.Group()
  if (a.kind === 'ayam') {
    part(g, '#f8f5ea', 0.34, 0.3, 0.42, 0, 0.18, 0)
    part(g, '#f8f5ea', 0.22, 0.22, 0.22, 0, 0.36, 0.16)
    part(g, '#dc3c36', 0.08, 0.12, 0.14, 0, 0.5, 0.18) // jengger merah
    part(g, '#f0a430', 0.08, 0.08, 0.12, 0, 0.34, 0.3) // paruh
  } else if (a.kind === 'domba') {
    part(g, '#f4f2ec', 0.52, 0.42, 0.65, 0, 0.3, 0)
    part(g, '#3a3430', 0.26, 0.24, 0.26, 0, 0.4, 0.38)
  } else if (a.kind === 'sapi') {
    part(g, '#f4f4f4', 0.6, 0.52, 0.85, 0, 0.38, 0)
    part(g, '#2a2624', 0.62, 0.26, 0.32, 0, 0.42, 0.08) // belang sapi
    part(g, '#f4f4f4', 0.34, 0.32, 0.32, 0, 0.52, 0.5)
  } else if (a.kind === 'bebek') {
    part(g, '#f6f6f4', 0.42, 0.26, 0.56, 0, 0.06, 0)
    part(g, '#288848', 0.22, 0.24, 0.22, 0, 0.24, 0.24)
    part(g, '#f0a430', 0.12, 0.07, 0.14, 0, 0.22, 0.38)
  } else if (a.kind === 'ikan') {
    const ic = a.ph > 3 ? '#ee7c30' : '#4a96e0'
    part(g, ic, 0.22, 0.18, 0.54, 0, 0, 0)
    part(g, ic, 0.08, 0.2, 0.2, 0, 0, -0.34) // ekor
  } else if (a.kind === 'kelinci') {
    part(g, '#d2b48c', 0.32, 0.28, 0.4, 0, 0.14, 0)
    part(g, '#d2b48c', 0.08, 0.24, 0.08, -0.08, 0.38, 0.1)
    part(g, '#d2b48c', 0.08, 0.24, 0.08, 0.08, 0.38, 0.1)
  } else if (a.kind === 'kupu') {
    part(g, '#ffb84d', 0.36, 0.05, 0.22, 0, 0, 0)
  } else {
    part(g, '#88725a', 0.28, 0.24, 0.38, 0, 0.12, 0)
  }
  scene.add(g)
  return g
}

// Panah GPS 3D mengambang di dekat pemain
const gps3d = new THREE.Group()
const gpsCone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 6), new THREE.MeshStandardMaterial({ color: 0xffd84d, emissive: 0xffa820, emissiveIntensity: 0.6 }))
gpsCone.rotation.x = Math.PI / 2
gps3d.add(gpsCone)
gps3d.visible = false
scene.add(gps3d)

function castFx(f) {
  if (!f.rod) {
    const hand = pivot(f.armR, 0, -0.4, 0.05)
    hand.rotation.x = -0.5
    part(hand, '#7a5230', 0.05, 0.05, 1.25, 0, 0, 0.62)
    f.tip = new THREE.Object3D(); f.tip.position.set(0, 0, 1.25); hand.add(f.tip)
    f.rod = hand
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3))
    f.line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xf5f5f5 }))
    f.line.frustumCulled = false; f.line.visible = false; scene.add(f.line)
    f.bob = new THREE.Group()
    part(f.bob, '#ffffff', 0.12, 0.12, 0.12, 0, 0, 0)
    part(f.bob, '#ff4d4d', 0.12, 0.12, 0.12, 0, 0.09, 0)
    f.bob.visible = false; scene.add(f.bob)
  }
  const c = D.CAST
  f.line.visible = !!c; f.bob.visible = !!c
  if (!c) return
  const now = performance.now()
  let arm = -1.25, bobPos = new THREE.Vector3(c.tx + 0.5, 0.36, c.ty + 0.5)
  if (c.ph === 'fly') {
    const p = Math.min(1, (now - c.t0) / 420), e = 1 - Math.pow(1 - p, 3)
    arm = 0.5 + (-1.25 - 0.5) * e
    f.armR.rotation.x = arm
    const tipW = f.tip.getWorldPosition(new THREE.Vector3())
    bobPos = tipW.clone().lerp(bobPos, e); bobPos.y += Math.sin(Math.PI * p) * 1.4
  } else if (c.ph === 'wait') {
    f.armR.rotation.x = arm; bobPos.y += Math.sin(now / 380) * 0.03
  } else if (c.ph === 'bite') {
    f.armR.rotation.x = arm; bobPos.y -= 0.12 + (Math.floor(now / 120) % 2) * 0.18
  } else if (c.ph === 'reel' && c.t1) {
    const r = Math.min(1, (now - c.t1) / 650)
    f.armR.rotation.x = arm + 0.4 * r
    const tipW = f.tip.getWorldPosition(new THREE.Vector3())
    bobPos = bobPos.clone().lerp(tipW, r)
  }
  f.bob.position.copy(bobPos)
  const tipW = f.tip.getWorldPosition(new THREE.Vector3())
  const at = f.line.geometry.attributes.position
  at.setXYZ(0, tipW.x, tipW.y, tipW.z); at.setXYZ(1, bobPos.x, bobPos.y, bobPos.z); at.needsUpdate = true
}

// ---------- MAIN LOOP DENGAN BATAS FPS ANTI-PANAS ----------
let W = 0, H = 0, playerF = null, hidden = false, last3d = 0
document.addEventListener('visibilitychange', () => { hidden = document.hidden })

function frame(now) {
  requestAnimationFrame(frame)
  if (hidden || !api.on || !D.isOn()) return
  if (now - last3d < perf.frameMs - 1.5) return
  last3d = now

  const w = D.VW, h = D.VH
  if (w !== W || h !== H) { W = w; H = h; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix() }

  // Pencahayaan siang-malam dinamis di 3D
  const dark = D.darkAt ? D.darkAt(D.hourNow()) : 0.05
  const nightK = Math.min(1, dark / 0.56)
  sun.intensity = 1.9 - nightK * 1.35
  hemi.intensity = 1.35 - nightK * 0.85
  GLOW_WIN_MAT.emissiveIntensity = 0.15 + nightK * 1.5
  LAMP_GLOW_MAT.emissiveIntensity = 0.35 + nightK * 1.8
  scene.fog.color.setHex(nightK > 0.5 ? 0x162244 : (D.WX === 'hujan' ? 0x6a7c96 : 0xd8eefc))

  const tx = P.x, tz = P.y
  cam.position.set(tx, 13.5, tz + 10.0)
  cam.lookAt(tx, 0.8, tz)
  sun.position.set(tx - 24, 52, tz + 18)
  sun.target.position.set(tx, 0, tz)

  const tt = now / 1000
  for (const c of chunks) {
    const dx = c.x - tx, dz = c.y - tz
    c.grp.visible = dx * dx + dz * dz < rad2
    if (c.grp.visible && c.water) c.water.position.y = Math.sin(tt * 2.1 + c.x * 0.6 + c.y * 0.5) * 0.032
  }

  if (!playerF) playerF = figure('#3a7bd5', '#eec05c')
  pose(playerF, P.x, P.y, groundY(P.x, P.y), P.dir, P.moving, P.walk)
  castFx(playerF)

  // Panah GPS 3D mengarah ke tujuan
  const goal = window.WorldGoal
  if (goal && goal.point) {
    const ang = Math.atan2(goal.point[1] - P.y, goal.point[0] - P.x)
    gps3d.visible = true
    gps3d.position.set(P.x + Math.cos(ang) * 1.4, groundY(P.x, P.y) + 0.8 + Math.sin(tt * 4) * 0.12, P.y + Math.sin(ang) * 1.4)
    gps3d.rotation.y = Math.atan2(Math.cos(ang), Math.sin(ang))
  } else {
    gps3d.visible = false
  }

  const NPC_HATS = ['#cea85c', null, '#de4a44', '#805c3a', null]
  for (const n of D.NPCS) {
    if (!n._f3) n._f3 = figure(n.color, NPC_HATS[n.idx] || null)
    pose(n._f3, n.x, n.y, groundY(n.x, n.y), n.dir, n.moving, n.walk)
  }

  const seen = new Set()
  for (const r of D.REMOTES || []) {
    seen.add(r.id)
    let g = remoteF.get(r.id)
    if (!g) { g = figure(REMOTE_PAL[(r.ci | 0) % REMOTE_PAL.length], '#eec05c'); remoteF.set(r.id, g) }
    const x = r.x === undefined ? r.nx * D.TW : r.x, y = r.y === undefined ? r.ny * D.TH : r.y
    pose(g, x, y, groundY(x, y), r.d, r.m, r.walk || 0)
  }
  for (const [id, g] of remoteF) if (!seen.has(id)) { scene.remove(g.g); remoteF.delete(id) }

  for (const a of D.ANIMALS) {
    if (!a._m3) a._m3 = animalGroup(a)
    const y = a.mode === 2 ? 1.6 + Math.sin(a.t / 300) * 0.25 : a.mode === 1 ? 0.35 : groundY(a.x, a.y)
    a._m3.position.set(a.x, y, a.y)
    a._m3.rotation.y = DIR_ROT[a.dir] || 0
  }

  renderer.render(scene, cam)
}

try {
  buildWorld()
  buildArchitecture()
  api.on = true
  requestAnimationFrame(frame)
} catch (e) { console.warn('Dunia 3D gagal dibuat, dunia 2D dipakai', e); api.on = false }
})()
