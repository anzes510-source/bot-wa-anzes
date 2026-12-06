// Pemetaan tile air ke habitat memancing, diselaraskan dengan peta ringkas 128x88 di world.js.
// Semua ambang mengikuti skala peta pemain (window.MPW.K).
window.FishingHabitat = {
  at(x, y) {
    const K = (window.MPW && window.MPW.K) || 1
    const S = (v) => Math.round(v * K)
    if (x >= S(104)) return 'pantai'
    if (Math.abs(x - S(84)) <= 6 && Math.abs(y - S(70)) <= 5) return 'rahasia'
    if (Math.abs(x - S(68)) <= 5 || (x >= S(78) && x <= S(90) && y >= S(14) && y <= S(23))) return 'sungai'
    if (((x - S(30)) / 13) ** 2 + ((y - S(30)) / 9) ** 2 <= 1.15) return 'danau'
    return null
  },
}
