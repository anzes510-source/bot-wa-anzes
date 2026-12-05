// Skor pertandingan hari ini dan jadwal 7 hari ke depan dari ESPN (endpoint publik, tanpa API key)
export const LEAGUES = {
  ucl: { code: 'uefa.champions', name: 'Liga Champions (UCL)' },
  laliga: { code: 'esp.1', name: 'La Liga' },
  inggris: { code: 'eng.1', name: 'Liga Inggris (Premier League)' },
  belanda: { code: 'ned.1', name: 'Liga Belanda (Eredivisie)' },
}

const UPCOMING_DAYS = 7
const UPCOMING_MAX = 5

const wib = (iso) => new Date(iso).toLocaleTimeString('id-ID', {
  timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit',
}) + ' WIB'

const dayLabel = (iso) => new Date(iso).toLocaleDateString('id-ID', {
  timeZone: 'Asia/Jakarta', weekday: 'short', day: 'numeric', month: 'short',
})

// Tanggal YYYYMMDD untuk hari ke-n dari sekarang (zona WIB)
function dateParam(offset) {
  const d = new Date(Date.now() + offset * 86400000 + 7 * 3600000)
  return d.toISOString().slice(0, 10).replace(/-/g, '')
}

async function getEvents(code, date) {
  const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${code}/scoreboard` + (date ? `?dates=${date}` : '')
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!res.ok) throw new Error(`ESPN status ${res.status}`)
  const data = await res.json()
  return data.events || []
}

export async function fetchScores(key) {
  const league = LEAGUES[key]
  const today = await getEvents(league.code)

  const lines = today.map((e) => {
    const c = e.competitions[0]
    const home = c.competitors.find((t) => t.homeAway === 'home')
    const away = c.competitors.find((t) => t.homeAway === 'away')
    const state = e.status.type.state
    const score = `${home.score ?? 0} - ${away.score ?? 0}`
    const teams = `${home.team.displayName} ${score} ${away.team.displayName}`
    if (state === 'in') return `🔴 ${e.status.type.shortDetail}\n   ${teams}`
    if (state === 'post') return `✅ Selesai\n   ${teams}`
    return `🕒 ${wib(e.date)}\n   ${home.team.displayName} vs ${away.team.displayName}`
  })

  // Jadwal yang akan datang: ambil per hari, gagal satu hari tidak membatalkan semuanya
  const days = await Promise.all(
    Array.from({ length: UPCOMING_DAYS }, (_, i) => getEvents(league.code, dateParam(i + 1)).catch(() => []))
  )
  const seen = new Set(today.map((e) => e.id))
  const upcoming = days.flat()
    .filter((e) => e.status.type.state === 'pre' && !seen.has(e.id) && (seen.add(e.id), true))
    .sort((a, b) => new Date(a.date) - new Date(b.date))
    .slice(0, UPCOMING_MAX)
    .map((e) => {
      const c = e.competitions[0]
      const home = c.competitors.find((t) => t.homeAway === 'home')
      const away = c.competitors.find((t) => t.homeAway === 'away')
      return `📅 ${dayLabel(e.date)}, ${wib(e.date)}\n   ${home.team.displayName} vs ${away.team.displayName}`
    })

  return { name: league.name, lines, upcoming }
}
