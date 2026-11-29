// Katalog shop mancing (4 item) dan konstanta bonus. Hanya data, tidak menyimpan apa pun.
// Uang yang dipakai adalah Uang ikan (money di src/fishing.json). Kepemilikan disimpan di fishing.js.
export const SHOP = {
  auto: {
    name: 'Auto Fishing',
    price: 50000000,
    unit: '',
    permanent: true,
    icon: 'bolt',
    rarity: 'Legendary',
    aliases: ['auto', 'autofishing', 'fishauto'],
    desc: 'Memancing otomatis tiap 12 detik. Wajib dibeli dulu. Mulai: !fishauto, berhenti: !fishstop.',
  },
  umpan: {
    name: 'Umpan Gacor',
    price: 100000,
    unit: '/ umpan',
    permanent: false,
    icon: 'bait',
    rarity: 'Uncommon',
    aliases: ['umpan', 'umpangacor'],
    desc: 'Menaikkan peluang ikan rarity tinggi. Dipakai otomatis, 1 umpan habis tiap memancing.',
  },
  premium: {
    name: 'Pancing Premium',
    price: 10000000,
    unit: '',
    permanent: true,
    icon: 'rod',
    rarity: 'Epic',
    aliases: ['premium', 'pancingpremium'],
    desc: 'Bonus peluang ikan rarity tinggi, permanen. Tidak mengubah cooldown mancing.',
  },
  jimat: {
    name: 'Jimat Keberuntungan',
    price: 1000000,
    unit: '/ jimat',
    permanent: false,
    icon: 'charm',
    rarity: 'Rare',
    aliases: ['jimat', 'jimatkeberuntungan'],
    desc: 'Bonus kecil peluang ikan Rare ke atas selama 30 menit. Aktifkan: !use jimat.',
  },
}
export const SHOP_ORDER = ['auto', 'umpan', 'premium', 'jimat']

// Bonus rate. Pengali dihitung per lemparan dan dibatasi (BOOST.maxMult), supaya ikan langka tidak melonjak.
export const BOOST = {
  umpan: 0.2, // + pengali saat masih ada umpan
  premium: 0.1, // + pengali karena Pancing Premium
  maxMult: 1.3, // batas pengali gabungan untuk rarity Uncommon ke atas
  jimat: 1.1, // pengali tambahan untuk Rare ke atas saat Jimat aktif
}
export const JIMAT_MS = 30 * 60 * 1000

// Teks !shopinfo untuk satu item
export function shopInfoText(id) {
  const d = SHOP[id]
  return [
    `🛒 *${d.name.toUpperCase()}*`,
    `Harga: Rp${d.price.toLocaleString('id-ID')}${d.unit ? ' ' + d.unit : ''}`,
    `Jenis: ${d.permanent ? 'Permanen (sekali beli)' : 'Habis pakai'}`,
    `Fungsi: ${d.desc}`,
    `Beli: !buy ${d.aliases[0]}`,
  ].join('\n')
}

// Cari item dari teks (nama, alias, tanpa spasi, huruf kecil). Null kalau tidak ada.
export function findShopItem(query) {
  const q = String(query || '').toLowerCase().replace(/\s+/g, '')
  if (!q) return null
  return SHOP_ORDER.find((id) => id === q || SHOP[id].aliases.includes(q)) || null
}
