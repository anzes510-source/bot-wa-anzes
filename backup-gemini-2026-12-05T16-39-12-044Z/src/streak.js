// Streak absen harian per member (per chat). Streak padam kalau 2 hari berturut-turut tidak absen.
import { readFile, writeFile } from 'node:fs/promises'

const file = new URL('./streak.json', import.meta.url)
let data = null

async function load() {
  if (data) return data
  try {
    data = JSON.parse(await readFile(file, 'utf8'))
  } catch {
    data = {}
  }
  return data
}

async function save() {
  await writeFile(file, JSON.stringify(data, null, 2))
}

// Tanggal hari ini di zona WIB, format YYYY-MM-DD
const todayWib = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })

// Selisih hari antara dua tanggal YYYY-MM-DD
const dayDiff = (a, b) => Math.round((Date.UTC(...b.split('-').map((v, i) => i === 1 ? v - 1 : +v)) -
  Date.UTC(...a.split('-').map((v, i) => i === 1 ? v - 1 : +v))) / 86400000)

// Streak aktif saat ini (0 kalau sudah padam)
function activeCount(entry, today) {
  if (!entry?.last) return 0
  return dayDiff(entry.last, today) <= 2 ? entry.count : 0
}

export async function absen(key) {
  await load()
  const today = todayWib()
  const entry = data[key]
  if (entry?.last === today) {
    return { status: 'sudah', count: entry.count }
  }
  const broken = Boolean(entry?.last) && activeCount(entry, today) === 0
  const count = activeCount(entry, today) + 1
  data[key] = { last: today, count }
  await save()
  return { status: 'ok', count, broken }
}

export async function streak(key) {
  await load()
  const today = todayWib()
  const entry = data[key]
  const count = activeCount(entry, today)
  const absenToday = entry?.last === today
  return { count, absenToday, missedYesterday: count > 0 && !absenToday && dayDiff(entry.last, today) === 2 }
}
