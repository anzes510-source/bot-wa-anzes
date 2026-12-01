// Katalog shop mancing (4 item) dan konstanta bonus. Hanya data, tidak menyimpan apa pun.
// Uang yang dipakai adalah Uang ikan dalam Dollar ($) (money di src/fishing.json). Kepemilikan disimpan di fishing.js.
import { fmtUsd } from './money.js'

export const SHOP = {
  auto: {
    name: 'Auto Fishing',
    price: 15000,
    unit: '',
    permanent: true,
    icon: 'bolt',
    rarity: 'Legendary',
    aliases: ['auto', 'autofishing', 'fishauto'],
    desc: 'Memancing otomatis tiap 12 detik. Wajib dibeli dulu. Mulai: !fishauto, berhenti: !fishstop.',
  },
  umpan: {
    name: 'Umpan Gacor',
    price: 5,
    unit: '/ umpan',
    permanent: false,
    icon: 'bait',
    rarity: 'Uncommon',
    aliases: ['umpan', 'umpangacor'],
    desc: 'Menaikkan peluang ikan rarity tinggi. Dipakai otomatis, 1 umpan habis tiap memancing.',
  },
  premium: {
    name: 'Pancing Premium',
    price: 5000,
    unit: '',
    permanent: true,
    icon: 'rod',
    rarity: 'Epic',
    aliases: ['premium', 'pancing', 'pancingpremium'],
    desc: 'Bonus peluang ikan rarity tinggi, permanen. Tidak mengubah cooldown mancing.',
  },
  super: {
    name: 'Umpan Super',
    price: 25,
    unit: '/ umpan',
    permanent: false,
    icon: 'bait',
    rarity: 'Epic',
    aliases: ['super', 'umpansuper'],
    desc: 'Bonus peluang ikan rarity tinggi paling besar. Dipakai sebelum Umpan Gacor, 1 umpan habis tiap memancing.',
  },
  legend: {
    name: 'Pancing Legendaris',
    price: 30000,
    unit: '',
    permanent: true,
    icon: 'rod',
    rarity: 'Legendary',
    aliases: ['legend', 'legendaris', 'pancinglegendaris'],
    desc: 'Bonus peluang ikan rarity tinggi lebih besar, permanen. Wajib punya Pancing Premium dulu.',
  },
  jimat: {
    name: 'Jimat Keberuntungan',
    price: 1000,
    unit: '/ jimat',
    permanent: false,
    icon: 'charm',
    rarity: 'Rare',
    aliases: ['jimat', 'jimatkeberuntungan'],
    desc: 'Bonus kecil peluang ikan Rare ke atas selama 30 menit. Aktifkan: !use jimat.',
  },
}
export const SHOP_ORDER = ['auto', 'umpan', 'super', 'premium', 'legend', 'jimat']

// Bonus rate. Pengali dihitung per lemparan dan dibatasi (BOOST.maxMult), supaya ikan langka tidak melonjak.
export const BOOST = {
  umpan: 0.2, // + pengali saat masih ada Umpan Gacor
  super: 0.3, // + pengali saat masih ada Umpan Super (menggantikan Umpan Gacor)
  premium: 0.1, // + pengali karena Pancing Premium
  legend: 0.15, // + pengali karena Pancing Legendaris
  maxMult: 1.5, // batas pengali gabungan untuk rarity Uncommon ke atas
  jimat: 1.1, // pengali tambahan untuk Rare ke atas saat Jimat aktif
}
export const JIMAT_MS = 30 * 60 * 1000

// Stok toko: jumlah awal tiap item. Semua stok kembali ke jumlah awal setiap 24 jam (RESTOCK_MS).
// Stok sebenarnya disimpan di fishing.json (key __shop) lewat fishing.js.
export const STOCK_START = { auto: 15, umpan: 100, super: 30, premium: 30, legend: 10, jimat: 50 }
export const RESTOCK_MS = 24 * 60 * 60 * 1000

// Label waktu restock untuk teks dan gambar, zona WIB (Asia/Jakarta)
export function restockLabel(ms) {
  return new Date(ms).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' WIB'
}

// Teks !shopinfo untuk satu item
export function shopInfoText(id) {
  const d = SHOP[id]
  return [
    `🛒 *${d.name.toUpperCase()}*`,
    `Harga: ${fmtUsd(d.price)}${d.unit ? ' ' + d.unit : ''}`,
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
