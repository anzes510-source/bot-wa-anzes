// Berita dan tren dari RSS publik (gratis, tanpa API key)
const FEEDS = {
  antara: { name: 'ANTARA', url: 'https://www.antaranews.com/rss/terkini.xml' },
  cnn: { name: 'CNN Indonesia', url: 'https://www.cnnindonesia.com/nasional/rss' },
  trends: { name: 'Tren Pencarian Google ID', url: 'https://trends.google.com/trending/rss?geo=ID' },
}

const clean = (s) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;|&#39;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .trim()

async function readFeed(source, limit) {
  const res = await fetch(source.url, {
    headers: { 'user-agent': 'Mozilla/5.0' },
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) throw new Error(`${source.name} status ${res.status}`)
  const xml = await res.text()
  const items = []
  for (const [, body] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const title = body.match(/<title>([\s\S]*?)<\/title>/)?.[1]
    const link = body.match(/<link>([\s\S]*?)<\/link>/)?.[1]
    if (title) items.push({ title: clean(title), link: link ? clean(link) : '' })
    if (items.length >= limit) break
  }
  return items
}

// Berita: ANTARA + CNN Indonesia, masing-masing beberapa judul
export async function fetchNews(perSource = 3) {
  const sections = []
  for (const key of ['antara', 'cnn']) {
    try {
      const items = await readFeed(FEEDS[key], perSource)
      if (items.length) sections.push({ name: FEEDS[key].name, items })
    } catch (error) {
      console.error('[NEWS]', FEEDS[key].name, 'Failed:', error.message)
    }
  }
  return sections
}

// Yang lagi ramai dicari di Indonesia (pengganti berita viral, karena TikTok tidak punya feed publik)
export async function fetchTrends(limit = 10) {
  return readFeed(FEEDS.trends, limit)
}
