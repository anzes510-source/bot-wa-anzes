const PERIOD = 20 * 60000
// Ikan rahasia (rarity Secret) hanya 1-2 jenis per lokasi. Peluangnya per lemparan
// dari tabel rarity global (0,02%), bukan kuota harian yang bisa habis.
// Titik koordinat diselaraskan dengan peta ringkas 128x88 di game/world.js.
const HABITATS = [
  { id: 'danau', name: 'Danau Tenang', hint: 'Dermaga desa barat laut • air tawar', point: [30, 38], fish: [
    ['Nila'], ['Gurame'], ['Mujair'], ['Sepat'], ['Koi'], ['Golden Carp'],
    ['Golden Dragon Fish', ['cerah', 'berawan']], ['Ikan Candra RGB', ['cerah']],
    ['Raja Danau', ['cerah', 'berawan']],
  ] },
  { id: 'sungai', name: 'Sungai Jernih', hint: 'Jembatan sungai & air terjun utara', point: [68, 48], fish: [
    ['Lele'], ['Patin'], ['Belut'], ['Wader'], ['Fih'], ['Arwana Emas'],
    ['Blonde Merah'], ['Ikan Karbu', ['hujan']],
    ['Naga Banyu', ['hujan']],
  ] },
  { id: 'pantai', name: 'Pantai Kampas', hint: 'Dermaga timur • ikan laut', point: [110, 44], fish: [
    ['Fugu Gadi'], ['Tuna'], ['Kakap Merah'], ['Bandeng Jumbo'], ['Baronang'],
    ['Swordfish'], ['Barracuda'], ['Mahi-Mahi'], ['Penyu Kampas'],
    ['Great White Shark'], ['Giant Ray'], ['Oarfish'], ['Hammerhead Shark'],
    ['Azure Marlin', ['cerah', 'berawan']], ['Crystal Narwhal', ['hujan']],
    ['Leviathan', ['hujan']], ['Celestial Whale', ['berawan']],
    ['Hiu Hantu Cokro', ['hujan']],
  ] },
  { id: 'rahasia', name: 'Kolam Rahasia', hint: 'Tenggara hutan • pecahkan batu lumut untuk masuk', point: [84, 65], fish: [
    ['Bari Hitam'], ['Void Serpent', ['berawan', 'hujan']],
    ['Eclipse Koi', ['hujan']], ['Uget Boyolali', ['hujan']],
  ] },
]
const SECRET = new Set(['Void Serpent', 'Eclipse Koi', 'Hiu Hantu Cokro', 'Raja Danau', 'Naga Banyu'])

export function worldWeather(now = Date.now()) {
  const block = Math.floor(now / PERIOD)
  const hash = Math.imul(block ^ 0x9e3779b9, 2654435761) >>> 0
  return { id: ['cerah', 'cerah', 'berawan', 'hujan', 'berawan'][hash % 5], nextAt: (block + 1) * PERIOD, serverAt: now }
}

export function validHabitat(id) {
  return HABITATS.some(h => h.id === id)
}

export function habitatInfo() {
  return HABITATS.map(h => ({
    ...h,
    point: [...h.point],
    secret: h.fish.filter(([name]) => SECRET.has(name)).map(([name]) => name),
    fish: h.fish.map(([name, weather]) => ({ name, weather: weather || ['cerah', 'berawan', 'hujan'], secret: SECRET.has(name) })),
  }))
}

export function habitatPool(fishes, habitat, weather) {
  const h = HABITATS.find(h => h.id === habitat)
  if (!h) throw new Error('habitat tidak dikenal')
  return fishes.filter(f => h.fish.some(([name, allowed]) => name === f.name && (!allowed || allowed.includes(weather))))
}

function weatherWeight(name, weather) {
  if (weather === 'hujan' && ['Lele', 'Belut', 'Patin'].includes(name)) return 2
  if (weather === 'cerah' && ['Tuna', 'Baronang', 'Nila'].includes(name)) return 1.5
  return 1
}

export function chooseHabitatFish(fishes, habitat, weather, random = Math.random) {
  const pool = habitatPool(fishes, habitat, weather)
  if (!pool.length) return null
  let roll = random() * pool.reduce((sum, f) => sum + weatherWeight(f.name, weather), 0)
  for (const fish of pool) {
    roll -= weatherWeight(fish.name, weather)
    if (roll < 0) return fish
  }
  return pool.at(-1)
}
