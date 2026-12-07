// Dipanggil hanya setelah world.js memastikan tile sasaran adalah air.
// Semua ambang digeser mengikuti ukuran peta yang dipilih pemain (window.MPW.K),
// dibaca saat dipanggil karena MPW baru ada setelah world.js selesai memuat.
window.FishingHabitat = {
  at(x, y) {
    const K = (window.MPW && window.MPW.K) || 1
    const S = (v) => Math.round(v * K)
    if (x >= S(208)) return 'pantai'
    if (Math.abs(x - S(150)) <= 7 && Math.abs(y - S(120)) <= 6) return 'rahasia'
    if ((Math.abs(x - S(120)) <= 5) || (x >= S(140) && x <= S(158) && y >= S(26) && y <= S(36))) return 'sungai'
    if (((x - S(56)) / 18) ** 2 + ((y - S(56)) / 12) ** 2 <= 1.1) return 'danau'
    return null
  },
}
