// Mini game sederhana yang langsung dijawab (tanpa taruhan dan tanpa poin asli)
const pick = (list) => list[Math.floor(Math.random() * list.length)]

const SUIT = ['batu', 'gunting', 'kertas']
const BEATS = { batu: 'gunting', gunting: 'kertas', kertas: 'batu' }
const SLOT_SYMBOLS = ['🍒', '🍋', '🔔', '⭐', '7️⃣']

export function playGame(text) {
  const [cmd, arg] = String(text).trim().toLowerCase().split(/\s+/)

  if (cmd === '!dadu') {
    return `🎲 Dadu kamu: ${1 + Math.floor(Math.random() * 6)}`
  }

  if (cmd === '!koin') {
    return `🪙 Hasilnya: ${pick(['Gambar', 'Angka'])}`
  }

  if (cmd === '!suit') {
    if (!SUIT.includes(arg)) return 'Pakai: !suit batu / gunting / kertas'
    const bot = pick(SUIT)
    let result = 'Seri!'
    if (BEATS[arg] === bot) result = 'Kamu menang! 🎉'
    else if (BEATS[bot] === arg) result = 'Kamu kalah. 😅'
    return `Kamu: ${arg}\nBot: ${bot}\n${result}`
  }

  if (cmd === '!tebakangka') {
    const target = Math.floor(Math.random() * 10) + 1
    const n = Number(arg)
    if (!Number.isInteger(n) || n < 1 || n > 10) {
      return 'Tebak angka 1-10 dengan !tebakangka <angka>'
    }
    return n === target
      ? `Benar! Angkanya ${target}. 🎉`
      : `Salah, angkanya ${target}. Coba lagi!`
  }

  if (cmd === '!slot') {
    const reels = [pick(SLOT_SYMBOLS), pick(SLOT_SYMBOLS), pick(SLOT_SYMBOLS)]
    const line = `🎰 | ${reels.join(' | ')} |`
    const win = reels[0] === reels[1] && reels[1] === reels[2]
    return `${line}\n${win ? 'Jackpot! Tiga simbol sama. 🎉' : 'Belum beruntung, coba lagi!'}`
  }

  return null
}
