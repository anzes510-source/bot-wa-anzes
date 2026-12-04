// Dunia 3D voxel (tab Dunia): three.js r160 dari game/vendor/three.module.js.
// Data peta, pemain, NPC, dan hewan dibaca dari world.js lewat window.MPW.
// Gameplay, HUD, peta kecil, memancing, dan siang malam tetap dari world.js (Phaser, di atas kanvas ini).
// Kalau WebGL tidak ada, api.on tetap false dan dunia 2D dipakai.
import * as THREE from '/vendor/three.module.js'

;(() => {
const api = window.MPW3 = { on: false }
const D = window.MPW
const cv = document.getElementById('world3dCv')
if (!D || !cv) return
let renderer = null
try {
  renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: false, powerPreference: 'low-power' })
} catch (e) { console.warn('WebGL tidak tersedia, dunia 2D dipakai', e); return }
renderer.setClearColor(0x000000, 0)
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap

const { TW, TH, T, COL, P } = D
const CH = 8 // ukuran satu chunk dalam tile (sama dengan world.js)
const RAD2 = 20 * 20 // chunk di dalam radius 20 tile ikut digambar (sama dengan versi yang sudah dites)
const SKY = 0xbfe6ff
const scene = new THREE.Scene()
scene.fog = new THREE.Fog(SKY, 16, 34) // kabut tipis supaya tepi dunia tidak terlihat tiba-tiba
const cam = new THREE.PerspectiveCamera(32, 1, 0.5, 300)
scene.add(new THREE.HemisphereLight(0xdfefff, 0x4a6a3a, 1.0))
const sun = new THREE.DirectionalLight(0xfff4e0, 1.5)
sun.castShadow = true
sun.shadow.mapSize.set(1024, 1024)
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 120 })
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.bias = -0.0015
sun.shadow.normalBias = 0.02
scene.add(sun, sun.target)

const BOX = new THREE.BoxGeometry(1, 1, 1), CONE = new THREE.ConeGeometry(0.5, 1, 7)
const MATS = new Map()
const mat = (hex) => { let m = MATS.get(hex); if (!m) { m = new THREE.MeshLambertMaterial({ color: hex }); MATS.set(hex, m) } return m }
const WHITE = mat(0xffffff) // warna per instance diambil dari setColorAt
const WATER_MAT = new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 90, specular: 0x7fb4e0 }) // air mengkilap
const FLOWER_C = ['#ff7aa8', '#ffd84a', '#ffffff', '#b58cff']

// tinggi tiap jenis tile (tile biasa = 1)
const HT = { [T.WATER]: 0.3, [T.RIVER]: 0.3, [T.FALL]: 0.4, [T.SHALLOW]: 0.5, [T.SAND]: 0.7, [T.PATH]: 0.85, [T.SOIL]: 0.9, [T.COBBLE]: 0.9, [T.ROCK]: 1.3, [T.FENCE]: 1.1, [T.CLIFF]: 2.4, [T.WALL]: 2.2, [T.DOOR]: 2.2, [T.ROOF]: 2.6 }
const TALL = new Set([T.TREE, T.PINE, T.BIRCH, T.BUSH, T.PROP]) // objek tinggi, berdiri di atas tanah rumput
const WATERS = new Set([T.WATER, T.RIVER, T.FALL]) // air: dibuat terpisah supaya bisa bergelombang
const hOf = (t) => HT[t] ?? 1
const baseOf = (t) => (TALL.has(t) ? T.GRASS : t)
const groundY = (x, y) => hOf(baseOf(D.getT(Math.floor(x), Math.floor(y))))
// angka acak tetap dari posisi tile (sama setiap kali dibuka)
const hr = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295 }

// ---------- dunia: satu grup per chunk, dihidupkan hanya yang dekat pemain ----------
const chunks = []
function buildWorld() {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color()
  function fill(geo, material, list) {
    const im = new THREE.InstancedMesh(geo, material, list.length)
    list.forEach(([px, py, pz, sx, sy, sz, hex], i) => {
      p.set(px, py, pz); s.set(sx, sy, sz); m.compose(p, q, s)
      im.setMatrixAt(i, m); im.setColorAt(i, c.set(hex))
    })
    im.instanceMatrix.needsUpdate = true
    im.castShadow = true; im.receiveShadow = true
    return im
  }
  for (let cy = 0; cy < TH / CH; cy++) for (let cx = 0; cx < TW / CH; cx++) {
    const boxes = [], cones = [], water = [] // entri: [x, y, z, sx, sy, sz, warna]
    for (let y = cy * CH; y < cy * CH + CH; y++) for (let x = cx * CH; x < cx * CH + CH; x++) {
      const t = D.getT(x, y), b = baseOf(t), hb = hOf(b)
      if (WATERS.has(t)) water.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, COL[t] || '#3b8ed0'])
      else boxes.push([x + 0.5, hb / 2, y + 0.5, 1, hb, 1, COL[b] || '#5aa548'])
      // rumput kecil dan bunga di tanah
      if ((b === T.GRASS || b === T.GRASS2 || b === T.TGRASS) && hr(x, y, 1) < 0.3)
        boxes.push([x + 0.15 + hr(x, y, 2) * 0.7, hb + 0.08, y + 0.15 + hr(x, y, 3) * 0.7, 0.12, 0.16, 0.12, '#3f9a3a'])
      if (t === T.FLOWER) for (let k = 0; k < 3; k++)
        boxes.push([x + 0.2 + hr(x, y, 4 + k) * 0.6, hb + 0.07, y + 0.2 + hr(x, y, 8 + k) * 0.6, 0.12, 0.14, 0.12, FLOWER_C[(hr(x, y, 12 + k) * 4) | 0]])
      if (t === T.PINE) {
        boxes.push([x + 0.5, hb + 0.4, y + 0.5, 0.22, 0.8, 0.22, '#6b4a2b'])
        cones.push([x + 0.5, hb + 1.6, y + 0.5, 1.1, 1.6, 1.1, COL[T.PINE]])
        cones.push([x + 0.5, hb + 2.5, y + 0.5, 0.7, 0.9, 0.7, COL[T.PINE]])
      } else if (t === T.TREE) {
        boxes.push([x + 0.5, hb + 0.4, y + 0.5, 0.22, 0.8, 0.22, '#6b4a2b'])
        boxes.push([x + 0.5, hb + 1.25, y + 0.5, 1.0, 0.9, 1.0, COL[T.TREE]])
        boxes.push([x + 0.5, hb + 1.8, y + 0.5, 0.6, 0.4, 0.6, COL[T.TREE]])
      } else if (t === T.BIRCH) {
        boxes.push([x + 0.5, hb + 0.55, y + 0.5, 0.2, 1.1, 0.2, '#e8e4d8'])
        boxes.push([x + 0.5, hb + 1.5, y + 0.5, 0.8, 0.8, 0.8, COL[T.BIRCH]])
      } else if (t === T.BUSH) {
        boxes.push([x + 0.5, hb + 0.25, y + 0.5, 0.8, 0.5, 0.8, COL[T.BUSH]])
        boxes.push([x + 0.3, hb + 0.55, y + 0.6, 0.35, 0.2, 0.35, COL[T.BUSH]])
      } else if (t === T.PROP) {
        boxes.push([x + 0.5, hb + 0.45, y + 0.5, 0.6, 0.9, 0.6, COL[T.PROP]])
      }
    }
    const grp = new THREE.Group()
    if (boxes.length) grp.add(fill(BOX, WHITE, boxes))
    if (cones.length) grp.add(fill(CONE, WHITE, cones))
    let wim = null
    if (water.length) { wim = fill(BOX, WATER_MAT, water); wim.castShadow = false; grp.add(wim) }
    grp.visible = false
    scene.add(grp)
    chunks.push({ grp, x: cx * CH + CH / 2, y: cy * CH + CH / 2, water: wim })
  }
}

// ---------- karakter dan hewan: balok sederhana ----------
const DIR_ROT = [0, -Math.PI / 2, Math.PI / 2, Math.PI] // 0 bawah, 1 kiri, 2 kanan, 3 atas
function part(parent, hex, w, h, d, x, y, z) {
  const mesh = new THREE.Mesh(BOX, mat(hex)); mesh.scale.set(w, h, d); mesh.position.set(x, y, z)
  mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh
}
function pivot(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g }
function figure(shirt) {
  const g = new THREE.Group()
  const legL = pivot(g, -0.12, 0.45, 0), legR = pivot(g, 0.12, 0.45, 0)
  part(legL, '#2b2b3d', 0.22, 0.45, 0.22, 0, -0.225, 0); part(legR, '#2b2b3d', 0.22, 0.45, 0.22, 0, -0.225, 0)
  part(legL, '#221a14', 0.24, 0.1, 0.26, 0, -0.43, 0.02); part(legR, '#221a14', 0.24, 0.1, 0.26, 0, -0.43, 0.02) // sepatu
  part(g, shirt, 0.5, 0.5, 0.3, 0, 0.7, 0)
  const armL = pivot(g, -0.33, 0.92, 0), armR = pivot(g, 0.33, 0.92, 0)
  part(armL, '#f2c6a0', 0.16, 0.45, 0.16, 0, -0.22, 0); part(armR, '#f2c6a0', 0.16, 0.45, 0.16, 0, -0.22, 0)
  part(g, '#f2c6a0', 0.4, 0.4, 0.4, 0, 1.15, 0)
  part(g, '#3a2a1a', 0.42, 0.12, 0.42, 0, 1.38, 0) // rambut
  part(g, '#2a1a10', 0.07, 0.09, 0.03, -0.1, 1.17, 0.205); part(g, '#2a1a10', 0.07, 0.09, 0.03, 0.1, 1.17, 0.205) // mata
  scene.add(g)
  return { g, legL, legR, armL, armR }
}
function pose(f, x, z, gy, dir, moving, walk) {
  f.g.position.set(x, gy, z); f.g.rotation.y = DIR_ROT[dir] || 0
  const sw = moving ? Math.sin(walk * 1.3) * 0.7 : 0
  f.legL.rotation.x = sw; f.legR.rotation.x = -sw
  f.armL.rotation.x = -sw * 0.6; f.armR.rotation.x = sw * 0.6
}
function animalGroup(a) {
  const g = new THREE.Group()
  const ikanC = a.ph > 3 ? '#e8782a' : '#4a7ab0'
  if (a.kind === 'kupu') part(g, '#ffb347', 0.3, 0.1, 0.22, 0, 0, 0)
  else if (a.kind === 'burung') { part(g, '#7a6a55', 0.35, 0.3, 0.45, 0, 0, 0); part(g, '#f0a030', 0.12, 0.1, 0.12, 0, 0.05, 0.3) }
  else if (a.kind === 'bebek') { part(g, '#f4f4f4', 0.5, 0.3, 0.6, 0, 0, 0); part(g, '#2a8a4a', 0.25, 0.25, 0.25, 0, 0.22, 0.3) }
  else if (a.kind === 'ikan') part(g, ikanC, 0.3, 0.2, 0.65, 0, 0, 0)
  else if (a.kind === 'kelinci') part(g, '#c2a47e', 0.35, 0.35, 0.45, 0, 0.15, 0)
  else if (a.kind === 'ayam') { part(g, '#f5f0e0', 0.35, 0.35, 0.4, 0, 0.15, 0); part(g, '#d43a3a', 0.12, 0.12, 0.12, 0, 0.4, 0) }
  else part(g, '#ffffff', 0.2, 0.2, 0.2, 0, 0, 0)
  scene.add(g)
  return g
}

// ---------- ukuran layar, kamera, dan loop gambar ----------
let W = 0, H = 0, playerF = null
function frame() {
  requestAnimationFrame(frame)
  if (!api.on || !D.isOn()) return
  const w = D.VW, h = D.VH
  if (w !== W || h !== H) { W = w; H = h; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix() }
  // kamera dari atas-belakang, lurus sejajar sumbu dunia: tombol kiri/kanan = kiri/kanan di layar
  const tx = P.x, tz = P.y
  cam.position.set(tx, 15, tz + 11); cam.lookAt(tx, 0.8, tz)
  // matahari ikut pemain supaya bayangan selalu ada di sekitar layar
  sun.position.set(tx - 30, 60, tz + 20); sun.target.position.set(tx, 0, tz)
  const tt = performance.now() / 1000
  for (const c of chunks) {
    const dx = c.x - tx, dz = c.y - tz
    c.grp.visible = dx * dx + dz * dz < RAD2
    if (c.grp.visible && c.water) c.water.position.y = Math.sin(tt * 1.6 + c.x * 0.7 + c.y * 0.5) * 0.03 // air bergelombang pelan
  }
  if (!playerF) playerF = figure('#3a7bd5')
  pose(playerF, P.x, P.y, groundY(P.x, P.y), P.dir, P.moving, P.walk)
  for (const n of D.NPCS) {
    if (!n._f3) n._f3 = figure(n.color)
    pose(n._f3, n.x, n.y, groundY(n.x, n.y), n.dir, n.moving, n.walk)
  }
  for (const a of D.ANIMALS) {
    if (!a._m3) a._m3 = animalGroup(a)
    const y = a.mode === 2 ? 1.6 + Math.sin(a.t / 300) * 0.2 : a.mode === 1 ? 0.35 : 1
    a._m3.position.set(a.x, y, a.y); a._m3.rotation.y = DIR_ROT[a.dir] || 0
  }
  renderer.render(scene, cam)
}

try {
  buildWorld()
  api.on = true
  requestAnimationFrame(frame)
} catch (e) { console.warn('Dunia 3D gagal dibuat, dunia 2D dipakai', e); api.on = false }
})()
