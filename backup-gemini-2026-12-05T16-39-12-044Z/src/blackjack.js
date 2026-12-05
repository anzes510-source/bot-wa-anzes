// Blackjack lawan bandar (tanpa taruhan, tanpa saldo). Game disimpan di memori per user dan chat.
const SUITS = ['♠', '♥', '♦', '♣']
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const TTL = 10 * 60 * 1000
const games = new Map()

function newDeck() {
  const deck = []
  for (const s of SUITS) for (const r of RANKS) deck.push({ r, s })
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

function total(hand) {
  let sum = 0
  let aces = 0
  for (const c of hand) {
    if (c.r === 'A') { aces++; sum += 11 }
    else if (['J', 'Q', 'K'].includes(c.r)) sum += 10
    else sum += Number(c.r)
  }
  while (sum > 21 && aces > 0) { sum -= 10; aces-- }
  return sum
}

const show = (hand) => hand.map((c) => c.r + c.s).join(' ')

function clean() {
  const now = Date.now()
  for (const [k, g] of games) if (now - g.at > TTL) games.delete(k)
}

function status(g, hideDealer) {
  const dealer = hideDealer ? `${g.dealer[0].r}${g.dealer[0].s} ?` : `${show(g.dealer)} (total ${total(g.dealer)})`
  return `🃏 *BLACKJACK*\n\nKartu kamu: ${show(g.player)} (total ${total(g.player)})\nKartu bandar: ${dealer}\n\n!hit untuk tambah kartu, !stand untuk berhenti.`
}

// Bandar menarik kartu sampai total minimal 17, lalu hasil dihitung
function finish(key, g) {
  games.delete(key)
  while (total(g.dealer) < 17) g.dealer.push(g.deck.pop())
  const p = total(g.player)
  const d = total(g.dealer)
  const head = `🃏 *BLACKJACK*\n\nKartu kamu: ${show(g.player)} (total ${p})\nKartu bandar: ${show(g.dealer)} (total ${d})\n\n`
  let result
  if (p > 21) result = 'Kamu bust (lebih dari 21). Kamu kalah 😅'
  else if (d > 21) result = 'Bandar bust. Kamu menang! 🎉'
  else if (p > d) result = 'Kamu menang! 🎉'
  else if (p < d) result = 'Kamu kalah. Bandar lebih tinggi 😅'
  else result = 'Seri (push).'
  return head + result + '\n\nMain lagi: !blackjack'
}

function start(key) {
  clean()
  const existing = games.get(key)
  if (existing) return status(existing, true) + '\n\n_Kamu masih punya game yang belum selesai._'
  const deck = newDeck()
  const g = { deck, player: [deck.pop(), deck.pop()], dealer: [deck.pop(), deck.pop()], at: Date.now() }
  games.set(key, g)
  const pNat = total(g.player) === 21
  const dNat = total(g.dealer) === 21
  if (pNat || dNat) {
    if (pNat && dNat) return finish(key, g).replace('Seri (push).', 'Seri, dua-duanya BLACKJACK.')
    if (pNat) return finish(key, g).replace(/Kamu menang! 🎉|Seri \(push\)\.|Kamu kalah\. Bandar lebih tinggi 😅/, 'BLACKJACK! Kamu menang 🎉')
    return finish(key, g).replace(/Kamu kalah\. Bandar lebih tinggi 😅|Kamu menang! 🎉/, 'Bandar dapat BLACKJACK. Kamu kalah 😅')
  }
  return status(g, true)
}

function hit(key) {
  clean()
  const g = games.get(key)
  if (!g) return 'Belum ada game. Ketik !blackjack untuk mulai.'
  g.player.push(g.deck.pop())
  g.at = Date.now()
  if (total(g.player) > 21) return finish(key, g)
  if (total(g.player) === 21) return finish(key, g)
  return status(g, true)
}

function stand(key) {
  const g = games.get(key)
  if (!g) return 'Belum ada game. Ketik !blackjack untuk mulai.'
  return finish(key, g)
}

// Balas pesan blackjack. Selain command blackjack return null.
export function blackjackReply(key, text) {
  const cmd = String(text).trim().toLowerCase().split(/\s+/)[0]
  if (cmd === '!blackjack' || cmd === '!bj') return start(key)
  if (cmd === '!hit') return hit(key)
  if (cmd === '!stand') return stand(key)
  return null
}
