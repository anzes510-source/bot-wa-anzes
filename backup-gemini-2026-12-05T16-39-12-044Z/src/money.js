// Uang bot dalam Dollar ($). Kurs internal: $1 = Rp10.000 (hanya dipakai saat migrasi dari Rupiah).
// File ini berisi formatter (tampilan saja) dan dua parser yang terpisah:
// - parseQty: jumlah barang (angka biasa, bukan singkatan K/M/B)
// - parseMoney: nominal uang (boleh pakai K/M/B)
// Perhitungan selalu memakai angka asli. Formatter tidak boleh dipakai untuk menghitung.

export const OLD_RATE_IDR = 10000 // dipakai sekali saat migrasi saldo Rupiah -> Dollar
export const MAX_QTY = 1000000

// Pembulatan ke 2 desimal. Dipakai hanya pada hasil akhir transaksi.
export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

// Format tampilan: $100, $999, $1K, $10K, $1M, $1B. Tanpa desimal.
// Pengecualian: nilai di bawah $1 tampil dengan 2 desimal (contoh $0.04), supaya hasil jual ikan kecil tidak tampil $0.
export function fmtUsd(n) {
  const v = Number(n) || 0
  const sign = v < 0 ? '-' : ''
  const a = Math.abs(v)
  if (a < 1) return `${sign}$${(Math.floor(a * 100) / 100).toFixed(2)}`
  if (a >= 1e9) return `${sign}$${Math.floor(a / 1e9)}B`
  if (a >= 1e6) return `${sign}$${Math.floor(a / 1e6)}M`
  if (a >= 1e3) return `${sign}$${Math.floor(a / 1e3)}K`
  return `${sign}$${Math.floor(a)}`
}

// Harga satuan (harga per KG ikan, harga per umpan). Bilangan bulat pakai fmtUsd, pecahan tampil 2 desimal.
export function fmtRate(n) {
  return Number.isInteger(n) ? fmtUsd(n) : `$${Number(n).toFixed(2)}`
}

// Jumlah barang: hanya angka positif. Kosong, negatif, desimal, huruf, atau 0 ditolak (null).
export function parseQty(raw, max = MAX_QTY) {
  const s = String(raw ?? '').trim()
  if (!/^\d+$/.test(s)) return null
  const n = Number(s)
  if (!Number.isSafeInteger(n) || n < 1 || n > max) return null
  return n
}

// Nominal uang: angka dengan koma atau titik, boleh diikuti K, M, atau B (contoh: 25K, 1.5M).
// Hasil berupa angka asli dibulatkan ke bawah 2 desimal. Negatif, kosong, atau tidak valid -> null.
export function parseMoney(raw) {
  const s = String(raw ?? '').trim().toUpperCase().replace(/\$/g, '').replace(/,/g, '.')
  const m = /^(\d+(?:\.\d+)?)([KMB]?)$/.exec(s)
  if (!m) return null
  const mult = { '': 1, K: 1e3, M: 1e6, B: 1e9 }[m[2]]
  const n = Math.floor(Number(m[1]) * mult * 100) / 100
  return Number.isFinite(n) && n >= 0 ? n : null
}
