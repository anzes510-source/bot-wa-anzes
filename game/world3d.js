// Dunia 3D voxel (tab Dunia): three.js r160 dari game/vendor/three.module.js.
// Data peta, pemain, NPC, dan hewan dibaca dari world.js lewat window.MPW.
// Gameplay, HUD, peta kecil, memancing, dan siang malam tetap dari world.js (Phaser, di atas kanvas ini).
// Kalau WebGL tidak ada, api.on tetap false dan dunia 2D dipakai.
import * as THREE from '/vendor/three.module.js'

;(() => {
const api = window.MPW3 = { on: false }
if (!window.WorldGraphics3D) return
const D = window.MPW
const cv = document.getElementById('world3dCv')
if (!D || !cv) return
let renderer = null
try {
  renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'high-performance' })
} catch (e) { console.warn('WebGL tidak tersedia, dunia 2D dipakai', e); return }
renderer.setClearColor(0x000000, 0)
// batasi resolusi render di layar kecil supaya GPU ponsel tidak kepanasan
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, innerWidth < 820 ? 1.5 : 1.75))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.35

const { TW, TH, T, COL, P } = D
const REMOTE_PAL = ['#e07850', '#70c090', '#d07070', '#b0a0e0', '#e0c060', '#60b0d0', '#c08050', '#90c060']
const remoteF = new Map() // id pemain lain -> grup three.js
const CH = 8 // ukuran satu chunk dalam tile
const RAD2 = 22 * 22 // radius chunk yang digambar
const SKY = 0xe0f2ff
const scene = new THREE.Scene()
scene.fog = new THREE.FogExp2(SKY, 0.020) // atmosfer kabut yang lebih lembut, terang, dan lapang ala cozy indie RPG

// HemisphereLight: groundColor & skyColor lebih terang, natural, dan intensity ditingkatkan untuk penerangan merata
const ambientLight = new THREE.HemisphereLight(0xfffff4, 0xa8c484, 1.6)
scene.add(ambientLight)

// Ambient Fill Light: Mencegah area bayangan terlalu gelap (pitch black) dan mengangkat detail objek secara optimal
const fillLight = new THREE.AmbientLight(0xfffaec, 0.65)
scene.add(fillLight)

const sun = new THREE.DirectionalLight(0xfffff0, 2.1)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 0.5, far: 140 })
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.bias = -0.001
sun.shadow.normalBias = 0.03
scene.add(sun, sun.target)

const cam = new THREE.PerspectiveCamera(32, 1, 0.5, 300)

const BOX = new THREE.BoxGeometry(1, 1, 1), CONE = new THREE.ConeGeometry(0.5, 1, 7), CYL = new THREE.CylinderGeometry(0.4, 0.4, 1, 7)
const MATS = new Map()
const mat = (hex, roughness = 0.8, metalness = 0.1) => { 
  let key = hex + '_' + roughness + '_' + metalness
  let m = MATS.get(key)
  if (!m) { 
    m = new THREE.MeshStandardMaterial({ color: hex, roughness, metalness })
    MATS.set(key, m) 
  } 
  return m 
}
const WHITE = mat(0xffffff)
const WATER_MAT = new THREE.MeshStandardMaterial({ color: 0x2a7bc8, roughness: 0.08, metalness: 0.55, transparent: true, opacity: 0.85, clearcoat: 0.6, clearcoatRoughness: 0.15 })
const FLOWER_C = ['#ff7aa8', '#ffd84a', '#ffffff', '#b58cff', '#ff944d']
const MUSHROOM_C = ['#d9473a', '#e8833a', '#a0622d', '#b5563f']

// Tinggi tiap jenis tile
const HT = { 
  [T.WATER]: 0.3, [T.RIVER]: 0.3, [T.FALL]: 0.4, [T.SHALLOW]: 0.5, [T.SAND]: 0.7, 
  [T.PATH]: 0.85, [T.SOIL]: 0.9, [T.COBBLE]: 0.9, [T.ROCK]: 1.3, [T.FENCE]: 1.1, 
  [T.CLIFF]: 2.4, [T.WALL]: 2.2, [T.DOOR]: 2.2, [T.ROOF]: 2.8, [T.DOCK]: 0.85, [T.PLANK]: 0.85 
}
const TALL = new Set([T.TREE, T.PINE, T.BIRCH, T.BUSH, T.PROP])
const WATERS = new Set([T.WATER, T.RIVER, T.FALL])
const hOf = (t) => HT[t] ?? 1
const baseOf = (t) => (TALL.has(t) ? T.GRASS : t)
const groundY = (x, y) => hOf(baseOf(D.getT(Math.floor(x), Math.floor(y))))

// Hash deterministik dari posisi tile
const hr = (x, y, k) => { 
  let h = (x * 374761393 + y * 668265263 + k * 1442695041) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295 
}

// ---------- DUNIA 3D: InstancedMesh per Chunk dengan Kepadatan Detail Tinggi ----------
const chunks = []
function buildWorld() {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color()
  
  function fill(geo, material, list, skipOffset = false) {
    if (!list.length) return null
    const im = new THREE.InstancedMesh(geo, material, list.length)
    list.forEach(([px, py, pz, sx, sy, sz, hex], i) => {
      p.set(px, py, pz); s.set(sx, sy, sz); m.compose(p, q, s)
      im.setMatrixAt(i, m)
      c.set(hex)
      if (!skipOffset) {
        // Variasi warna natural procedural yang konsisten
        const n1 = hr(Math.floor(px * 12), Math.floor(pz * 12), 88)
        const n2 = hr(Math.floor(px * 12), Math.floor(pz * 12), 104)
        c.offsetHSL(0, (n1 - 0.5) * 0.1, (n2 - 0.5) * 0.08)
      }
      im.setColorAt(i, c)
    })
    im.instanceMatrix.needsUpdate = true
    if (im.instanceColor) im.instanceColor.needsUpdate = true
    im.castShadow = true; im.receiveShadow = true
    return im
  }

  for (let cy = 0; cy < TH / CH; cy++) for (let cx = 0; cx < TW / CH; cx++) {
    const boxes = [], sandBoxes = [], cones = [], water = [], decoBoxes = []
    
    for (let y = cy * CH; y < cy * CH + CH; y++) for (let x = cx * CH; x < cx * CH + CH; x++) {
      const t = D.getT(x, y), b = baseOf(t), hb = hOf(b)
      
      // Terrain / Ground base
      if (WATERS.has(t)) {
        water.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, COL[t] || '#3b8ed0'])
      } else if (b === T.SAND) {
        // Variasi warna pasir halus dengan hash/noise posisi & gradasi pasir basah di dekat air (T.WATER / T.SHALLOW)
        let nearWater = false
        for (let ny = y - 1; ny <= y + 1; ny++) {
          for (let nx = x - 1; nx <= x + 1; nx++) {
            const nt = D.getT(nx, ny)
            if (nt === T.WATER || nt === T.SHALLOW || nt === T.RIVER) {
              nearWater = true
              break
            }
          }
          if (nearWater) break
        }
        const bump = (hr(x, y, 7) - 0.5) * 0.03
        c.set(COL[T.SAND] || '#e8d38a')
        const n1 = hr(Math.floor(x * 1.8), Math.floor(y * 1.8), 73)
        const n2 = hr(Math.floor(x * 3.5), Math.floor(y * 3.5), 119)
        c.offsetHSL(0, (n1 - 0.5) * 0.07, (n2 - 0.5) * 0.06)
        if (nearWater) {
          // Gradasi pasir basah di dekat air: lebih gelap, kaya, dan bernuansa lembap
          c.offsetHSL(0, 0.04, -0.16)
        }
        sandBoxes.push([x + 0.5, (hb + bump) / 2, y + 0.5, 1, hb + bump, 1, '#' + c.getHexString()])
      } else {
        // Dasar tanah dengan variasi ketinggian tipis untuk menghilangkan kesan datar monoton
        const bump = (hr(x, y, 7) - 0.5) * 0.04
        boxes.push([x + 0.5, (hb + bump) / 2, y + 0.5, 1, hb + bump, 1, COL[b] || '#5aa548'])
      }

      // Kepadatan detail lingkungan ala Stardew Valley (rumput liar, bunga, jamur, batu kecil)
      const rVal = hr(x, y, 1)
      if (b === T.GRASS || b === T.GRASS2 || b === T.TGRASS) {
        if (rVal < 0.35) {
          // Reruntuhan rumput liar / semak kecil
          decoBoxes.push([x + 0.2 + hr(x, y, 2) * 0.6, hb + 0.1, y + 0.2 + hr(x, y, 3) * 0.6, 0.25, 0.2, 0.25, '#3f9a3a'])
        } else if (rVal > 0.85 && t === T.FLOWER) {
          // Kelompok bunga liar berwarna-warni
          for (let k = 0; k < 3; k++) {
            const fcol = FLOWER_C[(hr(x, y, 15 + k) * FLOWER_C.length) | 0]
            decoBoxes.push([x + 0.2 + hr(x, y, 4 + k) * 0.6, hb + 0.12, y + 0.2 + hr(x, y, 8 + k) * 0.6, 0.15, 0.22, 0.15, fcol])
          }
        } else if (rVal > 0.75 && rVal <= 0.82) {
          // Jamur hutan kecil
          const mcol = MUSHROOM_C[(hr(x, y, 30) * MUSHROOM_C.length) | 0]
          decoBoxes.push([x + 0.3 + hr(x, y, 31) * 0.4, hb + 0.1, y + 0.3 + hr(x, y, 32) * 0.4, 0.18, 0.2, 0.18, mcol])
        } else if (rVal > 0.68 && rVal <= 0.74) {
          // Batu kecil di padang rumput
          decoBoxes.push([x + 0.5, hb + 0.12, y + 0.5, 0.3, 0.2, 0.25, '#7a7f8c'])
        }
      }

      // Bangunan, Rumah, Pagar, Batu Besar, dan Dekorasi Desa
      if (t === T.WALL) {
        boxes.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, '#e8c9a0'])
        // Jendela / Detail dinding rumah
        if (hr(x, y, 44) < 0.5) {
          boxes.push([x + 0.5, hb / 2 + 0.2, y + 0.52, 0.35, 0.35, 0.08, '#3c2415']) // bingkai jendela
          boxes.push([x + 0.5, hb / 2 + 0.2, y + 0.54, 0.25, 0.25, 0.04, '#8fd8ff']) // kaca jendela bercahaya
        }
      } else if (t === T.ROOF) {
        boxes.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, '#b04a3c'])
        // Tambahkan cerobong asap pada atap tertentu
        if (hr(x, y, 55) < 0.15) {
          boxes.push([x + 0.5, hb + 0.6, y + 0.5, 0.3, 0.8, 0.3, '#5a4a3a'])
        }
      } else if (t === T.DOOR) {
        boxes.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, '#5a3418'])
        boxes.push([x + 0.5, hb / 2, y + 0.52, 0.6, 0.8, 0.1, '#3a200f']) // relung pintu
      } else if (t === T.FENCE) {
        boxes.push([x + 0.5, hb / 2, y + 0.5, 0.8, hb, 0.8, '#8a5a2b'])
      } else if (t === T.ROCK) {
        boxes.push([x + 0.5, hb / 2, y + 0.5, 0.85, hb * 0.9, 0.85, '#6b6f7a'])
        boxes.push([x + 0.3, hb + 0.2, y + 0.3, 0.4, 0.4, 0.4, '#8c909e'])
      } else if (t === T.DOCK || t === T.PLANK) {
        boxes.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, '#8a5a2e'])
        boxes.push([x + 0.5, hb + 0.05, y + 0.5, 0.9, 0.1, 0.9, '#6b3d1e'])
      }

      // Vegetasi Kaya (Pohon besar, pinus bertingkat, pohon birch, semak)
      if (t === T.PINE) {
        boxes.push([x + 0.5, hb + 0.5, y + 0.5, 0.25, 1.0, 0.25, '#5c3a21']) // batang pinus
        cones.push([x + 0.5, hb + 1.6, y + 0.5, 1.2, 1.4, 1.2, '#1b4a2b']) // kanopi bawah
        cones.push([x + 0.5, hb + 2.4, y + 0.5, 0.9, 1.1, 0.9, '#235c36']) // kanopi tengah
        cones.push([x + 0.5, hb + 3.1, y + 0.5, 0.55, 0.8, 0.55, '#2d7a46']) // puncak pinus
      } else if (t === T.TREE) {
        boxes.push([x + 0.5, hb + 0.5, y + 0.5, 0.28, 1.0, 0.28, '#6b4a2b']) // batang pohon
        boxes.push([x + 0.5, hb + 1.4, y + 0.5, 1.1, 1.0, 1.1, COL[T.TREE]]) // dedaunan utama
        boxes.push([x + 0.3, hb + 1.8, y + 0.4, 0.65, 0.6, 0.65, '#358a44']) // cabang rimbun 1
        boxes.push([x + 0.7, hb + 1.6, y + 0.6, 0.55, 0.5, 0.55, '#287337']) // cabang rimbun 2
        // Buah apel / dekorasi manis di pohon
        if (hr(x, y, 77) < 0.4) {
          boxes.push([x + 0.3, hb + 1.5, y + 0.3, 0.18, 0.18, 0.18, '#ff4d4d'])
          boxes.push([x + 0.7, hb + 1.7, y + 0.7, 0.18, 0.18, 0.18, '#ff4d4d'])
        }
      } else if (t === T.BIRCH) {
        boxes.push([x + 0.5, hb + 0.6, y + 0.5, 0.22, 1.2, 0.22, '#f0efe9']) // batang birch putih
        boxes.push([x + 0.5, hb + 1.6, y + 0.5, 0.95, 0.95, 0.95, COL[T.BIRCH]])
        boxes.push([x + 0.4, hb + 2.0, y + 0.4, 0.5, 0.5, 0.5, '#a3e87a'])
      } else if (t === T.BUSH) {
        boxes.push([x + 0.5, hb + 0.3, y + 0.5, 0.85, 0.6, 0.85, COL[T.BUSH]])
        boxes.push([x + 0.3, hb + 0.6, y + 0.4, 0.45, 0.35, 0.45, '#389448'])
        // Bunga kecil pada semak
        if (hr(x, y, 99) < 0.5) {
          boxes.push([x + 0.5, hb + 0.7, y + 0.5, 0.25, 0.2, 0.25, '#ff8fb0'])
        }
      } else if (t === T.PROP) {
        boxes.push([x + 0.5, hb + 0.45, y + 0.5, 0.65, 0.9, 0.65, COL[T.PROP]])
        boxes.push([x + 0.5, hb + 0.95, y + 0.5, 0.5, 0.25, 0.5, '#8a5a2b']) // detail atas prop/sumur/lampu
      }
    }

    const grp = new THREE.Group()
    if (boxes.length) grp.add(fill(BOX, WHITE, boxes))
    if (sandBoxes.length) grp.add(fill(BOX, WHITE, sandBoxes, true))
    if (decoBoxes.length) grp.add(fill(BOX, WHITE, decoBoxes))
    if (cones.length) grp.add(fill(CONE, WHITE, cones))
    let wim = null
    if (water.length) { 
      wim = fill(BOX, WATER_MAT, water)
      if (wim) { wim.castShadow = false; grp.add(wim) }
    }
    grp.visible = false
    scene.add(grp)
    chunks.push({ grp, x: cx * CH + CH / 2, y: cy * CH + CH / 2, water: wim })
  }
}

// ---------- KARAKTER & NPC: Model Voxel Detail Cozy RPG ----------
const DIR_ROT = [0, -Math.PI / 2, Math.PI / 2, Math.PI] // 0 bawah, 1 kiri, 2 kanan, 3 atas

function part(parent, hex, w, h, d, x, y, z) {
  const mesh = new THREE.Mesh(BOX, mat(hex, 0.7, 0.1))
  mesh.scale.set(w, h, d)
  mesh.position.set(x, y, z)
  mesh.castShadow = true; mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
function pivot(parent, x, y, z) { 
  const g = new THREE.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g 
}

function figure(shirtColor) {
  const g = new THREE.Group()
  
  // Kaki & Sepatu
  const legL = pivot(g, -0.12, 0.45, 0), legR = pivot(g, 0.12, 0.45, 0)
  part(legL, '#2b2b3d', 0.22, 0.45, 0.22, 0, -0.225, 0)
  part(legR, '#2b2b3d', 0.22, 0.45, 0.22, 0, -0.225, 0)
  part(legL, '#221a14', 0.24, 0.12, 0.26, 0, -0.43, 0.02) // sepatu kiri
  part(legR, '#221a14', 0.24, 0.12, 0.26, 0, -0.43, 0.02) // sepatu kanan
  
  // Badan / Torso & Sabuk
  part(g, shirtColor, 0.52, 0.52, 0.32, 0, 0.7, 0)
  const shBright = new THREE.Color(shirtColor).offsetHSL(0, 0.1, 0.12).getHexString()
  part(g, '#3b2b1e', 0.54, 0.09, 0.34, 0, 0.47, 0) // ikat pinggang kulit
  part(g, '#d4b05a', 0.12, 0.09, 0.03, 0, 0.47, 0.17) // gesper emas
  part(g, '#' + shBright, 0.16, 0.16, 0.02, -0.12, 0.78, 0.17) // saku baju
  part(g, '#ffffff', 0.18, 0.06, 0.02, 0, 0.94, 0.17) // kerah baju putih
  
  // Tangan & Lengan
  const armL = pivot(g, -0.34, 0.92, 0), armR = pivot(g, 0.34, 0.92, 0)
  part(armL, '#f2c6a0', 0.16, 0.45, 0.16, 0, -0.22, 0)
  part(armR, '#f2c6a0', 0.16, 0.45, 0.16, 0, -0.22, 0)
  part(armL, shirtColor, 0.2, 0.22, 0.2, 0, -0.1, 0) // lengan baju atas
  part(armR, shirtColor, 0.2, 0.22, 0.2, 0, -0.1, 0)
  
  // Kepala & Wajah Ekspresif
  part(g, '#f2c6a0', 0.42, 0.42, 0.42, 0, 1.15, 0)
  part(g, '#3a2a1a', 0.44, 0.14, 0.44, 0, 1.38, 0) // rambut cokelat rapi
  part(g, '#3a2a1a', 0.46, 0.12, 0.08, 0, 1.3, 0.21) // poni depan
  part(g, '#1a1008', 0.07, 0.09, 0.03, -0.1, 1.17, 0.21) // mata kiri
  part(g, '#1a1008', 0.07, 0.09, 0.03, 0.1, 1.17, 0.21) // mata kanan
  part(g, '#ffffff', 0.025, 0.03, 0.01, -0.085, 1.2, 0.22) // kilau mata
  part(g, '#ffffff', 0.025, 0.03, 0.01, 0.115, 1.2, 0.22)
  part(g, '#f08a8a', 0.08, 0.05, 0.01, -0.15, 1.1, 0.21) // pipi merona
  part(g, '#f08a8a', 0.08, 0.05, 0.01, 0.15, 1.1, 0.21)
  part(g, '#b5563f', 0.1, 0.025, 0.01, 0, 1.06, 0.21) // senyuman

  scene.add(g)
  return { g, legL, legR, armL, armR }
}

function pose(f, x, z, gy, dir, moving, walk) {
  f.g.position.set(x, gy, z)
  f.g.rotation.y = DIR_ROT[dir] || 0
  // Animasi berjalan natural atau idle bernapas
  const now = performance.now() / 200
  const sw = moving ? Math.sin(walk * 1.4) * 0.75 : Math.sin(now + x) * 0.04
  f.legL.rotation.x = sw
  f.legR.rotation.x = -sw
  f.armL.rotation.x = -sw * 0.7
  f.armR.rotation.x = sw * 0.7
}

function animalGroup(a) {
  const g = new THREE.Group()
  const ikanC = a.ph > 3 ? '#e8782a' : '#4a7ab0'
  if (a.kind === 'kupu') {
    part(g, '#ffb347', 0.3, 0.1, 0.22, 0, 0, 0)
    part(g, '#ff7aa8', 0.25, 0.05, 0.15, -0.15, 0.05, 0) // sayap kupu
    part(g, '#ff7aa8', 0.25, 0.05, 0.15, 0.15, 0.05, 0)
  } else if (a.kind === 'burung') { 
    part(g, '#7a6a55', 0.35, 0.3, 0.45, 0, 0, 0)
    part(g, '#f0a030', 0.12, 0.1, 0.12, 0, 0.05, 0.3) 
  } else if (a.kind === 'bebek') { 
    part(g, '#f4f4f4', 0.5, 0.3, 0.6, 0, 0, 0)
    part(g, '#2a8a4a', 0.25, 0.25, 0.25, 0, 0.22, 0.3) 
  } else if (a.kind === 'ikan') {
    part(g, ikanC, 0.3, 0.2, 0.65, 0, 0, 0)
  } else if (a.kind === 'kelinci') {
    part(g, '#c2a47e', 0.35, 0.35, 0.45, 0, 0.15, 0)
    part(g, '#c2a47e', 0.1, 0.25, 0.1, -0.1, 0.45, -0.1) // telinga
    part(g, '#c2a47e', 0.1, 0.25, 0.1, 0.1, 0.45, -0.1)
  } else if (a.kind === 'ayam') { 
    part(g, '#f5f0e0', 0.35, 0.35, 0.4, 0, 0.15, 0)
    part(g, '#d43a3a', 0.12, 0.12, 0.12, 0, 0.4, 0) 
  } else {
    part(g, '#ffffff', 0.25, 0.25, 0.25, 0, 0, 0)
  }
  scene.add(g)
  return g
}

// ---------- Sistem Pancing (Fishing Rod & Bobber) ----------
function castFx(f) {
  if (!f.rod) {
    const hand = pivot(f.armR, 0, -0.42, 0.05)
    hand.rotation.x = -0.5
    part(hand, '#7a5230', 0.06, 0.06, 1.3, 0, 0, 0.65) // joran
    part(hand, '#444a55', 0.1, 0.1, 0.16, 0, 0, 0.02) // reel
    f.tip = new THREE.Object3D(); f.tip.position.set(0, 0, 1.3); hand.add(f.tip)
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
  let arm = -1.3, bobPos = new THREE.Vector3(c.tx + 0.5, 0.35, c.ty + 0.5)
  if (c.ph === 'fly') {
    const p = Math.min(1, (now - c.t0) / 450), e = 1 - Math.pow(1 - p, 3)
    arm = 0.6 + (-1.3 - 0.6) * e
    f.armR.rotation.x = arm
    const tipW = f.tip.getWorldPosition(new THREE.Vector3())
    bobPos = tipW.clone().lerp(bobPos, e); bobPos.y += Math.sin(Math.PI * p) * 1.6
  } else if (c.ph === 'wait') {
    f.armR.rotation.x = arm
    bobPos.y += Math.sin(now / 400) * 0.03
  } else if (c.ph === 'bite') {
    const dip = (Math.floor(now / 120) % 2) * 0.2
    f.armR.rotation.x = arm
    f.rod.rotation.x = -0.5 + Math.sin(now / 60) * 0.06
    bobPos.y -= 0.1 + dip
  } else if (c.ph === 'reel' && c.t1) {
    const r = Math.min(1, (now - c.t1) / 700)
    f.armR.rotation.x = arm + 0.4 * r
    const tipW = f.tip.getWorldPosition(new THREE.Vector3())
    bobPos = bobPos.clone().lerp(tipW, r)
  }
  f.bob.position.copy(bobPos)
  const tipW = f.tip.getWorldPosition(new THREE.Vector3())
  const at = f.line.geometry.attributes.position
  at.setXYZ(0, tipW.x, tipW.y, tipW.z); at.setXYZ(1, bobPos.x, bobPos.y, bobPos.z); at.needsUpdate = true
}

// ---------- Awan & Partikel Cuaca / Atmosfer ----------
let W = 0, H = 0, playerF = null
const CLOUDS = []
function makeClouds() {
  const g = new THREE.PlaneGeometry(1, 1)
  g.rotateX(-Math.PI / 2)
  for (let k = 0; k < 6; k++) {
    const m = new THREE.MeshBasicMaterial({ color: 0x000818, transparent: true, opacity: 0, depthWrite: false })
    const mesh = new THREE.Mesh(g, m)
    mesh.scale.set(20 + k * 5, 1, 12 + (k % 2) * 4)
    mesh.position.y = 0.08
    mesh.renderOrder = 2
    scene.add(mesh)
    CLOUDS.push({ mesh, m, bx: (k * 47) % 240, bz: (k * 31) % 160, sp: 0.25 + k * 0.06 })
  }
}

function updateClouds(tt) {
  const wx = D.WX
  const op = wx === 'hujan' ? 0.18 : wx === 'berawan' ? 0.12 : 0
  for (const c of CLOUDS) {
    c.mesh.visible = op > 0
    c.m.opacity = op
    c.mesh.position.x = ((c.bx + tt * c.sp) % (D.TW + 60)) - 30
    c.mesh.position.z = ((c.bz + tt * c.sp * 0.4) % (D.TH + 60)) - 30
  }
}

// ---------- Main Loop Render ----------
let hidden = false
document.addEventListener('visibilitychange', () => { hidden = document.hidden })
function frame() {
  requestAnimationFrame(frame)
  if (hidden || !api.on || !D.isOn()) return
  const w = D.VW, h = D.VH
  if (w !== W || h !== H) { W = w; H = h; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix() }
  
  const tx = P.x, tz = P.y
  // Kamera cozy isometric perspective
  cam.position.set(tx, 14.5, tz + 10.5)
  cam.lookAt(tx, 0.7, tz)
  
  // Matahari dinamis mengikuti posisi pemain
  sun.position.set(tx - 32, 65, tz + 22)
  sun.target.position.set(tx, 0, tz)
  
  const tt = performance.now() / 1000
  for (const c of chunks) {
    const dx = c.x - tx, dz = c.y - tz
    c.grp.visible = dx * dx + dz * dz < RAD2
    // Animasi gelombang air yang natural dan lembut
    if (c.grp.visible && c.water) {
      c.water.position.y = Math.sin(tt * 2.0 + c.x * 0.8 + c.y * 0.6) * 0.035
    }
  }
  
  updateClouds(tt)
  
  if (!playerF) playerF = figure('#3a7bd5')
  pose(playerF, P.x, P.y, groundY(P.x, P.y), P.dir, P.moving, P.walk)
  castFx(playerF)
  
  for (const n of D.NPCS) {
    if (!n._f3) n._f3 = figure(n.color)
    pose(n._f3, n.x, n.y, groundY(n.x, n.y), n.dir, n.moving, n.walk)
  }

  // pemain lain (multiplayer): figur warna sesuai index warna dari server
  const seen = new Set()
  for (const r of D.REMOTES || []) {
    seen.add(r.id)
    let g = remoteF.get(r.id)
    if (!g) { g = figure(REMOTE_PAL[(r.ci | 0) % REMOTE_PAL.length]); remoteF.set(r.id, g) }
    const x = r.x === undefined ? r.nx * D.TW : r.x, y = r.y === undefined ? r.ny * D.TH : r.y
    pose(g, x, y, groundY(x, y), r.d, r.m, r.walk || 0)
  }
  for (const [id, g] of remoteF) if (!seen.has(id)) { scene.remove(g.g); remoteF.delete(id) } // g adalah wrapper; Group-nya di g.g
  
  for (const a of D.ANIMALS) {
    if (!a._m3) a._m3 = animalGroup(a)
    const y = a.mode === 2 ? 1.6 + Math.sin(a.t / 300) * 0.25 : a.mode === 1 ? 0.35 : 1
    a._m3.position.set(a.x, y, a.y)
    a._m3.rotation.y = DIR_ROT[a.dir] || 0
  }
  
  renderer.render(scene, cam)
}

try {
  buildWorld()
  makeClouds()
  api.on = true
  requestAnimationFrame(frame)
} catch (e) { console.warn('Dunia 3D gagal dibuat, dunia 2D dipakai', e); api.on = false }
})()
