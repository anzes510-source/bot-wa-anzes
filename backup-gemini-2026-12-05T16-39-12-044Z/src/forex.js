// Analisis forex sederhana dari kurs referensi harian ECB (Frankfurter v2, tanpa API key)
const CURRENCIES = ['EUR', 'GBP', 'JPY', 'AUD', 'IDR', 'SGD', 'CNY', 'MYR']
const MAIN_PAIRS = [['EUR', 'USD'], ['GBP', 'USD'], ['USD', 'JPY'], ['AUD', 'USD'], ['USD', 'IDR']]
const DAYS = 14

// u[X] = jumlah unit X per 1 USD (USD = 1)
async function fetchUnits() {
  const to = new Date()
  const from = new Date(Date.now() - DAYS * 86400000)
  const iso = (d) => d.toISOString().slice(0, 10)
  const url = `https://api.frankfurter.dev/v2/rates?base=USD&quotes=${CURRENCIES.join(',')}&from=${iso(from)}&to=${iso(to)}`
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`Frankfurter status ${res.status}`)
  const rows = await res.json()
  const byDate = new Map()
  for (const r of rows) {
    if (!byDate.has(r.date)) byDate.set(r.date, { USD: 1 })
    byDate.get(r.date)[r.quote] = r.rate
  }
  // Hanya hari yang punya semua mata uang
  return [...byDate.entries()]
    .filter(([, u]) => CURRENCIES.every((c) => u[c]))
    .sort(([a], [b]) => a.localeCompare(b))
}

const fmt = (n) => n.toLocaleString('en-US', {
  minimumFractionDigits: n >= 1000 ? 0 : n >= 10 ? 2 : 4,
  maximumFractionDigits: n >= 1000 ? 0 : n >= 10 ? 2 : 4,
})
const pct = (n) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`

function analyze(base, quote, days) {
  // Harga 1 base dalam quote = u[quote] / u[base]
  const series = days.map(([, u]) => u[quote] / u[base])
  const n = series.length
  const last = series[n - 1]
  const d1 = (last / series[n - 2] - 1) * 100
  const w = (last / series[Math.max(0, n - 8)] - 1) * 100
  const sma7 = series.slice(-7).reduce((a, b) => a + b, 0) / Math.min(7, n)
  const above = last > sma7

  const trend = w > 0.3 ? 'naik' : w < -0.3 ? 'turun' : 'datar'
  let signal = '⚪ belum jelas (sideways)'
  if (above && w > 0.3) signal = '🟢 cenderung menguat'
  else if (!above && w < -0.3) signal = '🔴 cenderung melemah'

  return [
    `*${base}/${quote}* ${fmt(last)}`,
    `   1 hari: ${pct(d1)} | 7 hari: ${pct(w)}`,
    `   Tren: ${trend} | harga ${above ? 'di atas' : 'di bawah'} rata-rata 7 hari`,
    `   Sinyal: ${signal}`,
  ].join('\n')
}

const ALL = ['USD', ...CURRENCIES]

// Satu baris ringkas per pair: harga, perubahan 1 hari dan 7 hari
function compact(base, quote, days) {
  const series = days.map(([, u]) => u[quote] / u[base])
  const n = series.length
  const last = series[n - 1]
  const d1 = (last / series[n - 2] - 1) * 100
  const w = (last / series[Math.max(0, n - 8)] - 1) * 100
  return `*${base}/${quote}* ${fmt(last)} | 1 hari ${pct(d1)} | 7 hari ${pct(w)}`
}

// arg kosong = pair utama, satu pair seperti eurusd / eur/usd / usd-idr, atau satu kode seperti usd (semua pair dengannya)
export async function fetchForex(arg = '') {
  let pairs = MAIN_PAIRS
  let compactMode = false
  if (arg) {
    const code = arg.trim().toUpperCase()
    if (ALL.includes(code)) {
      pairs = ALL.filter((c) => c !== code).map((q) => [code, q])
      compactMode = true
    } else {
      const m = code.match(/^([A-Z]{3})\s*[\/\-\s]?\s*([A-Z]{3})$/)
      const ok = m && [m[1], m[2]].every((c) => ALL.includes(c))
      if (!ok) return { error: `Pair belum didukung. Contoh: !forex eurusd, !forex usdidr, atau !forex usd. Yang tersedia: ${ALL.join(', ')}.` }
      pairs = [[m[1], m[2]]]
    }
  }

  const days = await fetchUnits()
  if (days.length < 8) throw new Error('data kurs kurang')
  const lastDate = days[days.length - 1][0]
  const body = compactMode
    ? pairs.map(([b, q]) => compact(b, q, days)).join('\n')
    : pairs.map(([b, q]) => analyze(b, q, days)).join('\n\n')
  return {
    text: `*💱 ANALISIS FOREX*\nData kurs ECB per ${lastDate}\n\n${body}\n\n` +
      '_Analisis teknikal sederhana dari data harian, bukan saran beli/jual. Data ECB diperbarui sekali sehari pada hari kerja. Trading itu berisiko._',
  }
}
