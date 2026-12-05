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
  renderer = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, powerPreference: 'low-power' })
} catch (e) { console.warn('WebGL tidak tersedia, dunia 2D dipakai', e); return }
renderer.setClearColor(0x000000, 0)
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap

const { TW, TH, T, COL, P } = D
const CH = 8 // ukuran satu chunk dalam tile (sama dengan world.js)
const RAD2 = 20 * 20 // chunk di dalam radius 20 tile ikut digambar (sama dengan versi yang sudah dites)
const SKY = 0xbfe6ff
const scene = new THREE.Scene()
scene.fog = new THREE.Fog(SKY, 20, 45) // kabut diperhalus dengan transisi langit dan jarak pandang optimal
const cam = new THREE.PerspectiveCamera(32, 1, 0.5, 300)
scene.add(new THREE.HemisphereLight(0xebf3ff, 0x556b3f, 0.9)) // seimbangkan pencahayaan hemisphere
const sun = new THREE.DirectionalLight(0xfff8ee, 1.6) // cahaya matahari lebih natural
sun.castShadow = true
sun.shadow.mapSize.set(1024, 1024)
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 120 })
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.bias = -0.0015
sun.shadow.normalBias = 0.02
scene.add(sun, sun.target)

const BOX = new THREE.BoxGeometry(1, 1, 1), CONE = new THREE.ConeGeometry(0.5, 1, 7)
const MATS = new Map()
const mat = (hex) => { let m = MATS.get(hex); if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8, metalness: 0.1 }); MATS.set(hex, m) } return m }
const WHITE = mat(0xffffff) // warna per instance diambil dari setColorAt
const WATER_MAT = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.2 }) // air mengkilap dengan standard material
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
      im.setMatrixAt(i, m)
      c.set(hex)
      // Variasi warna natural procedural yang konsisten (tidak acak setiap frame)
      const n1 = hr(Math.floor(px * 10), Math.floor(pz * 10), 99)
      const n2 = hr(Math.floor(px * 10), Math.floor(pz * 10), 101)
      c.offsetHSL(0, (n1 - 0.5) * 0.08, (n2 - 0.5) * 0.07)
      im.setColorAt(i, c)
    })
    im.instanceMatrix.needsUpdate = true
    if (im.instanceColor) im.instanceColor.needsUpdate = true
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
  part(legL, '#f4f4f4', 0.1, 0.02, 0.02, 0, -0.39, 0.16); part(legR, '#f4f4f4', 0.1, 0.02, 0.02, 0, -0.39, 0.16) // tali sepatu
  part(legR, '#23233a', 0.12, 0.1, 0.02, 0, -0.12, 0.115) // saku celana
  part(g, shirt, 0.5, 0.5, 0.3, 0, 0.7, 0)
  const sh = new THREE.Color(shirt).offsetHSL(0, 0, 0.1).getHexString()
  part(g, '#3b2b1e', 0.52, 0.09, 0.32, 0, 0.47, 0) // ikat pinggang
  part(g, '#d4b05a', 0.1, 0.08, 0.02, 0, 0.47, 0.165) // gesper
  part(g, '#' + sh, 0.14, 0.14, 0.02, -0.12, 0.78, 0.16) // saku baju
  part(g, '#f4f4f4', 0.16, 0.05, 0.02, 0, 0.94, 0.16) // kerah
  part(g, '#f4f4f4', 0.03, 0.03, 0.01, 0, 0.82, 0.16); part(g, '#f4f4f4', 0.03, 0.03, 0.01, 0, 0.7, 0.16) // kancing baju
  const armL = pivot(g, -0.33, 0.92, 0), armR = pivot(g, 0.33, 0.92, 0)
  part(armL, '#f2c6a0', 0.16, 0.45, 0.16, 0, -0.22, 0); part(armR, '#f2c6a0', 0.16, 0.45, 0.16, 0, -0.22, 0)
  part(armL, shirt, 0.2, 0.2, 0.2, 0, -0.1, 0); part(armR, shirt, 0.2, 0.2, 0.2, 0, -0.1, 0) // lengan baju
  part(armL, '#8a8f99', 0.18, 0.08, 0.18, 0, -0.36, 0) // jam tangan
  part(g, '#f2c6a0', 0.4, 0.4, 0.4, 0, 1.15, 0)
  part(g, '#3a2a1a', 0.42, 0.12, 0.42, 0, 1.38, 0) // rambut
  part(g, '#2a1a10', 0.07, 0.09, 0.03, -0.1, 1.17, 0.205); part(g, '#2a1a10', 0.07, 0.09, 0.03, 0.1, 1.17, 0.205) // mata
  part(g, '#ffffff', 0.025, 0.03, 0.01, -0.085, 1.2, 0.214); part(g, '#ffffff', 0.025, 0.03, 0.01, 0.115, 1.2, 0.214) // kilau mata
  part(g, '#3a2a1a', 0.44, 0.1, 0.06, 0, 1.3, 0.2) // poni
  part(g, '#f2c6a0', 0.05, 0.1, 0.1, -0.22, 1.15, 0); part(g, '#f2c6a0', 0.05, 0.1, 0.1, 0.22, 1.15, 0) // telinga
  part(g, '#e9b48c', 0.05, 0.07, 0.04, 0, 1.13, 0.21) // hidung
  part(g, '#f08a8a', 0.08, 0.05, 0.01, -0.15, 1.1, 0.205); part(g, '#f08a8a', 0.08, 0.05, 0.01, 0.15, 1.1, 0.205) // pipi
  part(g, '#b5563f', 0.1, 0.025, 0.01, 0, 1.06, 0.205) // mulut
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

// ---------- pancing: gagang di tangan kanan, ayunan saat melempar, tali dan pelampung ----------
function castFx(f) {
  if (!f.rod) {
    const hand = pivot(f.armR, 0, -0.42, 0.05) // tangan kanan
    hand.rotation.x = -0.5
    part(hand, '#7a5230', 0.06, 0.06, 1.3, 0, 0, 0.65) // batang pancing
    part(hand, '#444a55', 0.1, 0.1, 0.16, 0, 0, 0.02) // gulungan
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
  if (!c) return // tanpa lemparan, tangan memakai ayunan jalan biasa
  const now = performance.now()
  let arm = -1.3, bobPos = new THREE.Vector3(c.tx + 0.5, 0.35, c.ty + 0.5)
  if (c.ph === 'fly') {
    const p = Math.min(1, (now - c.t0) / 450), e = 1 - Math.pow(1 - p, 3)
    arm = 0.6 + (-1.3 - 0.6) * e // ayun dari belakang ke depan
    f.armR.rotation.x = arm
    const tipW = f.tip.getWorldPosition(new THREE.Vector3())
    bobPos = tipW.clone().lerp(bobPos, e); bobPos.y += Math.sin(Math.PI * p) * 1.6
  } else if (c.ph === 'wait') {
    f.armR.rotation.x = arm
    bobPos.y += Math.sin(now / 400) * 0.03
  } else if (c.ph === 'bite') {
    const dip = (Math.floor(now / 120) % 2) * 0.2
    f.armR.rotation.x = arm
    f.rod.rotation.x = -0.5 + Math.sin(now / 60) * 0.06 // gagang bergetar
    bobPos.y -= 0.1 + dip
  } else if (c.ph === 'reel' && c.t1) {
    const r = Math.min(1, (now - c.t1) / 700)
    f.armR.rotation.x = arm + 0.4 * r // tarik ke belakang sedikit
    const tipW = f.tip.getWorldPosition(new THREE.Vector3())
    bobPos = bobPos.clone().lerp(tipW, r)
  }
  f.bob.position.copy(bobPos)
  const tipW = f.tip.getWorldPosition(new THREE.Vector3())
  const at = f.line.geometry.attributes.position
  at.setXYZ(0, tipW.x, tipW.y, tipW.z); at.setXYZ(1, bobPos.x, bobPos.y, bobPos.z); at.needsUpdate = true
}

// ---------- ukuran layar, kamera, dan loop gambar ----------
let W = 0, H = 0, playerF = null
// bayangan awan di tanah saat mendung atau hujan: bercak gelap yang pelan-pelan berjalan di dunia (bukan ikut kamera)
const CLOUDS = []
function makeClouds() {
  const g = new THREE.PlaneGeometry(1, 1)
  g.rotateX(-Math.PI / 2)
  for (let k = 0; k < 5; k++) {
    const m = new THREE.MeshBasicMaterial({ color: 0x000818, transparent: true, opacity: 0, depthWrite: false })
    const mesh = new THREE.Mesh(g, m)
    mesh.scale.set(18 + k * 4, 1, 11 + (k % 2) * 4)
    mesh.position.y = 0.06
    mesh.renderOrder = 2
    scene.add(mesh)
    CLOUDS.push({ mesh, m, bx: (k * 53) % 240, bz: (k * 37) % 160, sp: 0.3 + k * 0.07 })
  }
}
function updateClouds(tt) {
  const wx = D.WX
  const op = wx === 'hujan' ? 0.16 : wx === 'berawan' ? 0.1 : 0
  for (const c of CLOUDS) {
    c.mesh.visible = op > 0
    c.m.opacity = op
    c.mesh.position.x = ((c.bx + tt * c.sp) % (D.TW + 60)) - 30
    c.mesh.position.z = ((c.bz + tt * c.sp * 0.4) % (D.TH + 60)) - 30
  }
}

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
  updateClouds(tt)
  if (!playerF) playerF = figure('#3a7bd5')
  pose(playerF, P.x, P.y, groundY(P.x, P.y), P.dir, P.moving, P.walk)
  castFx(playerF)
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
  makeClouds()
  api.on = true
  requestAnimationFrame(frame)
} catch (e) { console.warn('Dunia 3D gagal dibuat, dunia 2D dipakai', e); api.on = false }
})()
