// Klasemen liga tertinggi tiap negara dari ESPN (endpoint publik, tanpa API key)
export const STANDING_LEAGUES = {
  laliga: { code: 'esp.1', name: 'La Liga (Spanyol)' },
  inggris: { code: 'eng.1', name: 'Premier League (Inggris)' },
  belanda: { code: 'ned.1', name: 'Eredivisie (Belanda)' },
  jerman: { code: 'ger.1', name: 'Bundesliga (Jerman)' },
  italia: { code: 'ita.1', name: 'Serie A (Italia)' },
}

const stat = (entry, name) => entry.stats.find((s) => s.name === name)?.value ?? 0

export async function fetchStandings(key) {
  const league = STANDING_LEAGUES[key]
  const res = await fetch(`https://site.api.espn.com/apis/v2/sports/soccer/${league.code}/standings`, {
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw new Error(`ESPN status ${res.status}`)
  const data = await res.json()
  const entries = data.children?.[0]?.standings?.entries || []
  if (!entries.length) throw new Error('klasemen kosong')

  const rows = entries
    .map((e) => ({
      rank: stat(e, 'rank'),
      team: e.team.abbreviation || e.team.shortDisplayName || e.team.displayName,
      p: stat(e, 'gamesPlayed'),
      w: stat(e, 'wins'),
      d: stat(e, 'ties'),
      l: stat(e, 'losses'),
      gd: stat(e, 'pointDifferential'),
      pts: stat(e, 'points'),
    }))
    .sort((a, b) => a.rank - b.rank)

  const lines = rows.map((r) => {
    const gd = r.gd > 0 ? `+${r.gd}` : `${r.gd}`
    return `${String(r.rank).padStart(2)}. ${r.team.padEnd(4)} ${String(r.p).padStart(2)} ${String(r.w).padStart(2)} ${String(r.d).padStart(2)} ${String(r.l).padStart(2)} ${gd.padStart(4)} ${String(r.pts).padStart(3)}`
  })
  return { name: league.name, header: ' #  Tim   M  W  D  L  GD Pts', lines }
}
