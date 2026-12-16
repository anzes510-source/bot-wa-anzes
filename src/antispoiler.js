// Anti spoiler per grup. Pesan member yang memuat kata spoiler langsung dihapus.
// Pengaturan disimpan di src/antispoiler.json, key = Group JID.
import { readFile, writeFile } from 'node:fs/promises'

const file = new URL('./antispoiler.json', import.meta.url)
const BASE_WORDS = [
  'abu', 'meledak', 'spoiler', 'endingnya', 'bocoran ending',
  'battleworld', 'incursion', 'stark solutions', 'tony stark bangun', 'pod stark',
  'doctor strange franklin', 'franklin richards', 'human torch incursion',
  'tahta doom', 'doom di tahta', 'doom sendirian', 'doom selamat', 'doom menang',
  'sole survivor', 'doom ambil kekuatan loki', 'kekuatan loki doom',
  'dunia patchwork', 'semua realitas hancur', 'universe runtuh', 'multiverse runtuh',
  'penghapusan memori', 'hapus ingatan', 'orang mati bangkit',
  'doctor doom menang', 'doom bunuh', 'steve rogers doom', 'istri dan anak doom',
  'genosha magneto', 'magneto genosha', 'spider-man tobey', 'wolverine hugh jackman',
  'charles xavier mati', 'bucky mati', 'shuri mati', 'loki mati', 'mystique mati', 'nightcrawler mati',
  'thor valhalla', 'thor mati', 'ghost rider dikendalikan', 'ghost rider ryan gosling',
  'secret wars', 'secret wars 2027', 'avengers kalah', 'avengers menang di kastil',
  'kastil doom', 'bocoran avengers doomsday', 'script bocor', 'naskah bocor',
  'bocoran film', 'bocoran avengers', 'bocoran doom', 'bocoran plot', 'bocoran cerita',
  'bocoran akhir', 'bocor ending', 'film bocor', 'plot bocor', 'cerita bocor',
  'mati', 'metong', 'meninggal',
  'bucky metong', 'bucky meninggal', 'buck mati', 'buck metong', 'buck meninggal',
  'buc mati', 'buc metong', 'buc meninggal',
  'doom eksekusi bucky', 'eksekusi bucky', 'doom bunuh istri', 'steve rogers endgame time travel',
  'tobey maguire spider-man doomsday', 'hugh jackman wolverine doomsday', 'ian mckellen magneto genosha',
  'chris hemsworth valhalla', 'ryan gosling ghost rider dikendalikan', 'doom serap kekuatan loki',
  'doom absorb loki', 'naskah 19 halaman', 'script doomsday bocor', 'doom kastil avengers',
  'avengers kalah di kastil doom', 'dunia battleworld doom', 'bocoran doomsday', 'spoiler doomsday',
  'spoiler alert', 'ending explained', 'ending doomsday', 'doomsday ending', 'akhir doomsday', 'akhir cerita',
  'post credit', 'post credit scene', 'mid credit', 'mid credit scene', 'cameo terbesar', 'cameo rahasia',
  'kematian bucky', 'bucky tewas', 'bucky gugur', 'bucky dibunuh', 'buck tewas', 'buc tewas',
  'thor gugur', 'thor tewas', 'pahlawan gugur', 'pahlawan tewas', 'karakter mati', 'karakter baru mati',
  'tewas di akhir', 'gugur di akhir', 'mati di akhir', 'dibunuh doom', 'dikhianati', 'pengkhianatan besar',
  'kembali dari kematian', 'hidup lagi', 'dihidupkan lagi', 'bangkit dari kematian', 'plot twist', 'twist ending',
  'perang multiverse', 'universe lain', 'timeline baru', 'dunia kiamat', 'kiamat multiverse',
  'doom menang', 'doom kalah', 'doom mati', 'doom tewas', 'doom bangkit',
  'tony stark mati', 'tony stark tewas', 'tony stark gugur', 'tony stark kembali', 'tony stark hidup lagi', 'tony stark dikhianati',
  'steve rogers mati', 'steve rogers tewas', 'steve rogers gugur', 'steve rogers kembali', 'steve rogers jadi villain', 'steve rogers hidup lagi',
  'thor mati di akhir', 'thor hidup lagi', 'thor kembali', 'thor jadi villain',
  'loki mati di akhir', 'loki hidup lagi', 'loki kembali', 'loki jadi villain', 'loki pengkhianat',
  'wanda mati', 'wanda tewas', 'wanda gugur', 'wanda jadi villain', 'wanda kembali',
  'magneto mati', 'magneto tewas', 'magneto kembali', 'magneto bergabung doom',
  'wolverine mati', 'wolverine tewas', 'wolverine gugur', 'wolverine kembali', 'wolverine bergabung doom',
  'spider-man mati', 'spider-man tewas', 'spider-man gugur', 'spider-man kembali', 'spider-man bergabung doom',
  'ghost rider mati', 'ghost rider tewas', 'ghost rider kembali',
  'mystique tewas', 'mystique kembali', 'shuri tewas', 'shuri gugur', 'shuri kembali',
  'charles xavier tewas', 'charles xavier gugur', 'charles xavier kembali', 'charles xavier hidup lagi',
  'hulk mati', 'hulk tewas', 'hulk gugur', 'hulk kembali', 'hulk jadi villain',
  'captain america mati', 'captain america tewas', 'captain america gugur', 'captain america kembali',
  'iron man mati', 'iron man tewas', 'iron man gugur', 'iron man kembali',
  'black panther mati', 'black panther tewas', 'black panther gugur', 'black panther kembali',
  'sentry mati', 'sentry tewas', 'sentry kembali',
  'reed richards mati', 'reed richards tewas', 'reed richards kembali', 'reed richards bergabung doom',
  'franklin richards mati', 'franklin richards tewas', 'franklin richards kembali',
  'kang mati', 'kang tewas', 'kang kembali', 'kang bergabung doom',
  'galactus mati', 'galactus tewas', 'galactus kembali',
  'silver surfer mati', 'silver surfer tewas', 'silver surfer kembali',
  'cable mati', 'cable tewas', 'cable kembali', 'deadpool mati', 'deadpool tewas', 'deadpool kembali',
  'namor mati', 'namor tewas', 'namor kembali', 'namor bergabung doom',
  'starlord mati', 'starlord tewas', 'starlord kembali',
  'hawkeye mati', 'hawkeye tewas', 'hawkeye gugur', 'hawkeye kembali',
  'black widow mati', 'black widow tewas', 'black widow gugur', 'black widow kembali',
  'vision mati', 'vision tewas', 'vision gugur', 'vision kembali',
  'scarlet witch mati', 'scarlet witch tewas', 'scarlet witch kembali', 'scarlet witch jadi villain',
  'hela mati', 'hela tewas', 'hela kembali', 'nick fury mati', 'nick fury tewas', 'nick fury kembali',
  'sandman mati', 'sandman tewas', 'sandman kembali', 'venom mati', 'venom tewas', 'venom kembali', 'venom bergabung doom',
  'doctor strange mati', 'doctor strange tewas', 'doctor strange kembali', 'doctor strange jadi villain',
  'victor von doom mati', 'victor von doom tewas', 'victor von doom menang', 'victor von doom kalah', 'victor von doom kembali',
  'avengers mati', 'avengers tewas', 'avengers gugur', 'avengers kembali', 'avengers kalah', 'avengers menang',
  'x-men mati', 'x-men tewas', 'x-men kembali', 'x-men bergabung doom',
  'fantastic four mati', 'fantastic four tewas', 'fantastic four kembali',
  'mati semua', 'tewas semua', 'gugur semua', 'kembali semua', 'hidup lagi semua', 'semua pahlawan mati', 'semua pahlawan tewas',
  'semua karakter mati', 'banyak karakter mati', 'banyak yang mati', 'banyak yang tewas',
  'lompatan waktu', 'lompat waktu', 'time jump', 'lompatan ruang waktu', 'lompat ruang waktu', 'lompatan dimensi',
  'lima tahun kemudian', '5 tahun kemudian', 'lima tahun setelahnya', 'sepuluh tahun kemudian', '10 tahun kemudian',
  'bertahun tahun kemudian', 'kembali ke masa lalu', 'mesin waktu', 'time travel', 'realitas lain',
  'timeline alternatif', 'alternate timeline', 'universe alternatif', 'versi alternatif', 'versi lain dirinya',
  'bangkit lagi', 'muncul lagi di akhir', 'sosok misterius di akhir', 'adegan setelah credit', 'setelah credit', 'sebelum credit',
]

// Frasa tambahan = nama karakter + kejadian (40 x 25 = 1000 frasa)
const CHARACTERS = [
  'doom', 'bucky', 'steve rogers', 'tony stark', 'thor', 'loki', 'wanda', 'magneto', 'wolverine', 'spider-man',
  'ghost rider', 'mystique', 'shuri', 'charles xavier', 'hulk', 'captain america', 'iron man', 'black panther', 'sentry', 'reed richards',
  'franklin richards', 'kang', 'galactus', 'silver surfer', 'cable', 'deadpool', 'namor', 'starlord', 'hawkeye', 'black widow',
  'vision', 'scarlet witch', 'hela', 'nick fury', 'sandman', 'venom', 'doctor strange', 'nightcrawler', 'jean grey', 'quicksilver',
  'ant-man', 'wasp', 'falcon', 'winter soldier', 'bruce banner', 'peter parker', 'miles morales', 'gamora', 'drax', 'rocket',
  'groot', 'mantis', 'nebula', 'okoye', 'valkyrie', 'captain marvel', 'moon knight', 'daredevil', 'punisher', 'taskmaster',
  'yelena', 'kingpin', 'ultron', 'red skull', 'thanos', 'mephisto', 'mister fantastic', 'invisible woman', 'human torch', 'ben grimm',
  'cyclops', 'rogue', 'gambit', 'iceman', 'colossus', 'juggernaut', 'apocalypse', 'bishop', 'psylocke', 'mr fantastic',
  'hobgoblin', 'carnage', 'sabretooth', 'emma frost', 'jubilee', 'gwen stacy', 'green goblin', 'doctor octopus', 'electro', 'mysterio',
  'vulture', 'kraven', 'mockingbird', 'wong', 'war machine', 'rhodey', 'pepper potts', 'maria hill', 'phil coulson', 'heimdall',
  'odin', 'sif', 'surtur', 'adam warlock', 'ronan', 'yondu', 'agatha', 'hulkbuster', 'happy hogan', 'ancient one',
  'she-hulk', 'moon girl', 'hellcat', 'ms marvel', 'kamala khan', 'mr sinister', 'sebastian shaw', 'jessica jones', 'luke cage', 'iron fist',
  'matt murdock', 'frank castle', 'sam wilson', 'bucky barnes', 'kate bishop', 'clint barton', 'natasha romanoff', 'pietro maximoff', 'ororo munroe', 'james howlett',
  'wade wilson', 'peter quill', 'aunt may', 'j jonah jameson', 'ned leeds', 'eddie brock', 'carol danvers', 'monica rambeau', 'stephen strange', 'christine palmer',
  'shang-chi', 'blade eric brooks', 'morbius', 'ghost spider', 'spider-woman', 'silk', 'spider-gwen', 'sentinel', 'uatu', 'the watcher',
  'korg', 'jane foster', 'thor odinson', 'sylvie', 'mobius', 'ravonna', 'he who remains', 'kang conqueror', 'immortus', 'hulk smart',
  'bruce', 'natasha', 'clint', 'pietro', 'peter', 'stephen', 'sam', 'matt', 'frank', 'luke',
]
const EVENTS = [
  'mati', 'tewas', 'gugur', 'meninggal', 'wafat', 'dibunuh', 'terbunuh', 'kembali', 'hidup lagi', 'bangkit',
  'dibangkitkan', 'jadi villain', 'berkhianat', 'dikhianati', 'bergabung doom', 'dikendalikan', 'dihipnotis', 'berkorban', 'dikorbankan', 'selamat',
  'menang', 'kalah', 'hilang', 'lenyap', 'musnah',
  'menghilang', 'pergi selamanya', 'berubah jadi villain', 'tumbang', 'meledak', 'dikalahkan',
]
const DEFAULT_WORDS = [...new Set([
  ...BASE_WORDS,
  ...CHARACTERS.flatMap((c) => EVENTS.map((e) => `${c} ${e}`)),
])]

let store = null
async function load() {
  if (store) return
  try {
    store = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    store = {}
  }
}

async function save() {
  await writeFile(file, JSON.stringify(store, null, 2))
}

// Huruf kecil, tanda baca jadi spasi. Dibungkus spasi supaya cocok per kata utuh.
function normalize(text) {
  return ' ' + String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '
}

function configOf(jid) {
  return store[jid] || { enabled: false, words: [], removed: [] }
}

// Daftar aktif = daftar bawaan + kata tambahan grup, dikurangi kata yang dihapus admin
function activeWords(cfg) {
  const removed = cfg.removed || []
  return [...new Set([...DEFAULT_WORDS, ...(cfg.words || [])])].filter((w) => !removed.includes(w))
}

// Toleran typo: huruf berulang dianggap satu (tewass -> tewas), dan kata panjang (6+ huruf) boleh beda 1 huruf (kembli -> kembali)
function tokens(s) {
  return String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean)
}
function collapse(s) {
  return s.replace(/(.)\1+/g, '$1')
}
function oneEditApart(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false
  if (a.length < b.length) [a, b] = [b, a]
  let i = 0, j = 0, diff = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue }
    if (++diff > 1) return false
    if (a.length === b.length) j++
    i++
  }
  return diff + (a.length - i) + (b.length - j) <= 1
}
function tokenMatch(t, p) {
  if (t === p || collapse(t) === collapse(p)) return true
  return p.length >= 6 && oneEditApart(t, p)
}
function phraseMatch(hay, pt) {
  for (let i = 0; i + pt.length <= hay.length; i++) {
    let ok = true
    for (let j = 0; j < pt.length && ok; j++) ok = tokenMatch(hay[i + j], pt[j])
    if (ok) return true
  }
  return false
}

export async function isSpoiler(jid, text) {
  await load()
  const cfg = store[jid]
  if (!cfg?.enabled || !text) return false
  const hay = tokens(text)
  return activeWords(cfg).some((w) => phraseMatch(hay, tokens(w)))
}

const USAGE = 'Pakai:\n!spoiler on / off\n!spoiler tambah kata1, kata2\n!spoiler hapus kata1, kata2\n!spoiler daftar'

// Perintah !spoiler (dipanggil setelah cek admin di message-handler). Balasannya berupa teks.
export async function spoilerCommand(jid, text) {
  await load()
  const parts = String(text).trim().split(/\s+/)
  const sub = (parts[1] || '').toLowerCase()
  const rest = parts.slice(2).join(' ')
  const cfg = configOf(jid)
  const count = activeWords(cfg).length

  if (sub === 'on' || sub === 'off') {
    cfg.enabled = sub === 'on'
    store[jid] = cfg
    await save()
    return cfg.enabled
      ? '🛡️ Anti spoiler AKTIF di grup ini.'
      : '⛔ Anti spoiler NONAKTIF di grup ini.'
  }

  if (sub === 'tambah' || sub === 'hapus') {
    const list = rest.split(',').map((w) => normalize(w).trim()).filter(Boolean)
    if (!list.length) return `Tulis kata yang mau di${sub === 'tambah' ? 'tambah' : 'hapus'}, pisahkan dengan koma.\nContoh: !spoiler ${sub} kata1, kata2`
    cfg.removed = cfg.removed || []
    cfg.words = cfg.words || []
    if (sub === 'tambah') {
      for (const w of list) {
        cfg.removed = cfg.removed.filter((x) => x !== w)
        if (!DEFAULT_WORDS.includes(w) && !cfg.words.includes(w)) cfg.words.push(w)
      }
    } else {
      for (const w of list) {
        cfg.words = cfg.words.filter((x) => x !== w)
        if (DEFAULT_WORDS.includes(w) && !cfg.removed.includes(w)) cfg.removed.push(w)
      }
    }
    store[jid] = cfg
    await save()
    return `Daftar spoiler diperbarui (${activeWords(cfg).length} kata).`
  }

  if (sub === 'daftar') {
    return `🛡️ Anti spoiler: ${cfg.enabled ? 'AKTIF' : 'NONAKTIF'} (${count} kata).`
  }

  return USAGE
}
