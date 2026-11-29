// Sistem menu kategori. Hanya teks, tanpa AI.
// Yang ditampilkan hanya command yang sudah ada. Hak akses tiap command tetap dicek di message-handler.js.

const MAIN = [
  '🤖 *BOT WHATSAPP MENU*',
  '',
  '👑 !admin',
  '📰 !info',
  '🎮 !RPG',
  '🎨 !crafting',
  '📥 !unduh',
  '📈 !forex',
  '🎯 !games',
  '',
  'Ketik nama kategori untuk melihat fiturnya.',
].join('\n')

const ADMIN = [
  '👑 *ADMIN*',
  '',
  '• !lock @member — bungkam member',
  '• !unlock @member — buka bungkam',
  '• !kick @member — keluarkan member',
  '• !demote @member — cabut admin',
  '• !tutup — hanya admin bisa chat',
  '• !buka — semua bisa chat lagi',
  '• !banaudio — blokir audio/stiker (balas pesannya)',
  '• !unbanaudio — buka blokir (balas pesannya)',
].join('\n')

const OWNER = [
  '🔐 *OWNER*',
  '',
  '• !aktifgrup / !nonaktifgrup — aktifkan grup',
  '• !izin / !cabut / !daftarizin — izin chat pribadi',
  '• !give @member <item> [jumlah] — kirim item (gacha atau shop: auto, umpan, premium, jimat)',
  '• !tutupbot / !bukabot — bot diam atau aktif lagi',
  '• !hapussemuapesan — hapus semua pesan di grup bermain bot',
  '',
  '*Fitur per grup (di grup)*',
  '• !groupfitur — lihat status fitur grup',
  '• !enablefitur / !disablefitur <kategori>',
  '• !fiturall / !fiturnone — semua aktif / nonaktif',
].join('\n')

const INFO = [
  '📰 *INFO*',
  '',
  '⚽ *Bola*',
  '• !infoucl — skor & jadwal',
  '• !infolaliga — skor & jadwal',
  '• !infoinggris — skor & jadwal',
  '• !infobelanda — skor & jadwal',
  '• !klasemenlaliga / !klasemeninggris / !klasemenbelanda / !klasemenjerman / !klasemenitalia',
  '',
  '📰 *Berita*',
  '• !berita — berita terkini',
  '',
  '🔥 *Viral*',
  '• !viral — yang lagi ramai di Indonesia',
  '',
  '• !ping — cek bot hidup',
].join('\n')

const RPG = [
  '🎮 *RPG*',
  '',
  '📅 *1. Daily Activity*',
  '• !absen — absen harian',
  '• !streak — lihat streak kamu',
  '_Tiket gacha dapat tiap 7 hari streak._',
  '',
  '🎁 *2. Gacha & Inventory*',
  '• !gacha — pakai 1 tiket gacha',
  '• !inventory — lihat tiket, item, dan ikan',
  '• !iteminfo [id] — info item gacha',
  '• 🫂 Peluk Ikan — item penjaga ikan dari !colongikan (dari gacha, trial 2 hari)',
  '_Item perlindungan dipakai otomatis._',
  '',
  '🎣 *3. Fishing System*',
  '• !fish — mancing ikan (3 detik)',
  '• !jualikan <nama / ID / semua / rarity> — jual ikan (contoh: !jualikan semua, !jualikan common)',
  '',
  '🛒 *4. Fishing Shop*',
  '• !pancing — lihat perlengkapan memancing',
  '• !shop — toko perlengkapan memancing',
  '• !shopinfo <item> — info item toko',
  '• !buy <item> [jumlah] — beli item toko',
  '• !use jimat — aktifkan Jimat Keberuntungan',
  '',
  '⚡ *5. Special Action*',
  '• !fishauto — auto memancing (perlu Auto Fishing)',
  '• !fishstop — hentikan auto memancing',
  '• !colongikan @member — curi satu ikan (1 jam sekali, butuh 🩲 Sempak Akbar Maling dari !fish)',
  '',
  '📖 *6. Information*',
  '• !fishdex — katalog ikan',
  '• !fishinfo <nama ikan> — detail ikan',
  '• !fishleaderboard — ranking pemancing',
].join('\n')

const CRAFTING = [
  '🎨 *CRAFTING*',
  '',
  '• !stiker — foto + caption !stiker jadi stiker',
  '• !sound — video + caption !sound jadi stiker bersuara',
  '• !ASticker — GIF/video + caption !ASticker, lalu kirim audio',
  '• !audio — cek status !ASticker',
  '• !mp3 — video + caption !mp3 jadi mp3',
].join('\n')

const UNDUH = [
  '📥 *UNDUH*',
  '',
  '• !ttv <link> — video TikTok',
  '• !tta <link> — audio TikTok',
  '• !ig <link> — video Instagram',
  '• !yt <link> — video YouTube',
  '• !yta <link> — audio YouTube',
].join('\n')

const FOREX = [
  '📈 *FOREX*',
  '',
  '• !forex — kurs pasangan utama',
  '• !forex <pair> — contoh: !forex usdidr',
  '• !forex <mata uang> — contoh: !forex usd',
  '',
  '_Mata uang: USD, EUR, GBP, JPY, AUD, IDR, SGD, CNY, MYR_',
  '',
  '_Data kurs harian ECB, bukan saran beli/jual._',
].join('\n')

const GAMES = [
  '🎯 *GAMES*',
  '',
  '• !dadu — lempar dadu',
  '• !koin — lempar koin',
  '• !suit batu/gunting/kertas',
  '• !tebakangka <1-10>',
  '• !slot — mesin slot',
  '• !blackjack — main blackjack lawan bandar',
  '• !hit / !stand — ambil kartu / berhenti',
  '• !roast @member — roasting (di grup)',
].join('\n')

const CATEGORY = {
  '!admin': ADMIN,
  '!owner': OWNER,
  '!info': INFO,
  '!rpg': RPG,
  '!crafting': CRAFTING,
  '!unduh': UNDUH,
  '!forex': FOREX,
  '!games': GAMES,
}

// Daftar kategori untuk menu grup (urutan sama dengan MAIN)
const MENU_ITEMS = [
  ['admin', '👑', '!admin'],
  ['info', '📰', '!info'],
  ['rpg', '🎮', '!RPG'],
  ['crafting', '🎨', '!crafting'],
  ['unduh', '📥', '!unduh'],
  ['forex', '📈', '!forex'],
  ['games', '🎯', '!games'],
]

// Menu grup: hanya kategori yang aktif di grup itu. isOn(cat) dari groupfeatures.js.
function groupMenu(isOn) {
  const lines = MENU_ITEMS.filter(([cat]) => isOn(cat)).map(([, emoji, name]) => `┃ ${emoji} ${name}`)
  if (!lines.length) return '🤖 *ANZES BOT*\n\nSemua fitur di grup ini sedang nonaktif.'
  return ['🤖 *ANZES BOT*', '', '╭━━━「 MENU 」', ...lines, '╰━━━━━━━━━━'].join('\n')
}

// Balas teks menu kalau pesan adalah !menu, !help, atau nama kategori. Selain itu null.
// isOn: opsional, dipanggil di grup untuk menyaring kategori yang nonaktif.
export function menuFor(text, isOn) {
  const cmd = String(text).trim().toLowerCase()
  if (cmd === '!menu' || cmd === '!help') return isOn ? groupMenu(isOn) : MAIN
  return Object.hasOwn(CATEGORY, cmd) ? CATEGORY[cmd] : null
}
