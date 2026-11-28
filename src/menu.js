// Sistem menu kategori. Hanya teks, tanpa AI.
// Yang ditampilkan hanya command yang sudah ada. Hak akses tiap command tetap dicek di message-handler.js.

const MAIN = [
  '🤖 *BOT WHATSAPP MENU*',
  '',
  '╭━━━「 MAIN MENU 」',
  '┃',
  '┃ 👑 !admin',
  '┃ 📰 !info',
  '┃ 🎮 !RPG',
  '┃ 🎨 !crafting',
  '┃ 📥 !unduh',
  '┃ 📈 !forex',
  '┃ 🎯 !games',
  '┃',
  '╰━━━━━━━━━━━━',
  '',
  'Ketik command kategori untuk melihat semua fitur di dalamnya.',
].join('\n')

const ADMIN = [
  '👑 *MENU ADMIN*',
  '_Khusus admin grup. Bot harus jadi admin untuk kick, demote, dan hapus pesan._',
  '',
  '*👥 Member*',
  '• !lock @member — bungkam member',
  '• !unlock @member — buka bungkam member',
  '• !kick @member — keluarkan member',
  '• !demote @member — cabut status admin member',
  '',
  '*🏠 Grup*',
  '• !tutup — hanya admin yang bisa chat',
  '• !buka — semua member bisa chat lagi',
  '• !banaudio — (balas audio/stiker) blokir & hapus kiriman sama',
  '• !unbanaudio — (balas audio/stiker) buka blokir',
  '',
  '*🔑 Owner bot*',
  '• !aktifgrup / !nonaktifgrup — aktifkan bot di grup',
  '• !izin / !cabut / !daftarizin — atur akses chat pribadi',
  '• !give @member <item> [jumlah] — beri item gacha',
].join('\n')

const INFO = [
  '📰 *MENU INFO*',
  '',
  '⚽ *Info Bola*',
  '• !infoucl — skor & jadwal 7 hari (Liga Champions)',
  '• !infolaliga — skor & jadwal 7 hari (La Liga)',
  '• !infoinggris — skor & jadwal 7 hari (Liga Inggris)',
  '• !infobelanda — skor & jadwal 7 hari (Liga Belanda)',
  '• !klasemenlaliga / !klasemeninggris / !klasemenbelanda / !klasemenjerman / !klasemenitalia — klasemen liga',
  '',
  '📰 *Info Berita*',
  '• !berita — berita terkini dari ANTARA & CNN Indonesia',
  '',
  '🔥 *Info Viral*',
  '• !viral — yang lagi ramai dicari di Indonesia',
  '',
  '🏓 *Lainnya*',
  '• !ping — cek bot hidup',
].join('\n')

const RPG = [
  '🎮 *MENU RPG*',
  '',
  '📅 *Absen & Gacha*',
  '• !absen — absen harian, catat streak',
  '• !streak — lihat streak kamu (padam kalau 2 hari tidak absen)',
  '• !gacha — pakai 1 tiket (tiap 7 hari streak dapat 1 tiket)',
  '• !inventory — lihat tiket, item, dan ikan kamu',
  '• !iteminfo [id] — info item gacha dan peluangnya',
  '',
  '🎣 *Mancing*',
  '• !mancing / !fish — mancing ikan (cooldown 3 detik)',
  '• !fishdex — katalog semua ikan',
  '• !fishinfo <nama ikan> — detail ikan',
  '• !fishleaderboard — ranking pemancing di grup ini',
  '• !jualikan <nama / ID> — jual ikan jadi uang',
  '',
  '🛡️ Item Anti Lock, Anti Kick, dan Anti Demote dipakai otomatis saat ada yang mencoba !lock, !kick, atau !demote ke kamu.',
].join('\n')

const CRAFTING = [
  '🎨 *MENU CRAFTING*',
  '',
  '🖼️ *Stiker & Media*',
  '• !stiker — kirim foto dengan caption !stiker, jadi stiker',
  '• !sound — kirim video dengan caption !sound, jadi stiker bersuara',
  '• !ASticker — kirim GIF/video dengan caption !ASticker, lalu kirim audio tanpa caption',
  '• !audio — cek apakah bot menunggu audio untuk !ASticker',
  '• !mp3 — kirim video dengan caption !mp3, jadi file mp3',
].join('\n')

const UNDUH = [
  '📥 *MENU UNDUH*',
  '',
  '• !ttv <link> — video TikTok',
  '• !tta <link> — audio TikTok (mp3)',
  '• !ig <link> — video Instagram',
  '• !yt <link> — video YouTube',
  '• !yta <link> — audio YouTube (mp3)',
  '',
  '_Pesan perintah dihapus otomatis setelah hasil terkirim (bot harus admin)._',
].join('\n')

const FOREX = [
  '📈 *MENU FOREX*',
  '',
  '• !forex — kurs pasangan utama (EUR/USD, GBP/USD, USD/JPY, AUD/USD, USD/IDR)',
  '• !forex <pair> — satu pasangan, contoh: !forex eurusd atau !forex usdidr',
  '',
  'Mata uang: USD, EUR, GBP, JPY, AUD, IDR, SGD, CNY, MYR.',
  '_Data kurs ECB harian, bukan saran beli/jual._',
].join('\n')

const GAMES = [
  '🎯 *MENU GAMES*',
  '',
  '• !dadu — lempar dadu',
  '• !koin — lempar koin',
  '• !suit batu/gunting/kertas — main suit lawan bot',
  '• !tebakangka <1-10> — tebak angka dari bot',
  '• !slot — putar mesin slot (hiburan, tanpa taruhan)',
  '• !roast @member — roasting pedas (di grup)',
].join('\n')

const CATEGORY = {
  '!admin': ADMIN,
  '!info': INFO,
  '!rpg': RPG,
  '!crafting': CRAFTING,
  '!unduh': UNDUH,
  '!forex': FOREX,
  '!games': GAMES,
}

// Balas teks menu kalau pesan adalah !menu, !help, atau nama kategori. Selain itu null.
export function menuFor(text) {
  const cmd = String(text).trim().toLowerCase()
  if (cmd === '!menu' || cmd === '!help') return MAIN
  return Object.hasOwn(CATEGORY, cmd) ? CATEGORY[cmd] : null
}
