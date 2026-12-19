import { execFile } from 'node:child_process'
import { readdir, readFile, unlink } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const YTDLP = fileURLToPath(new URL('../bin/yt-dlp', import.meta.url))
export const SOCIAL_URL = /https?:\/\/(?:[\w-]+\.)?(?:instagram\.com|youtube\.com|youtu\.be)\/\S+/i

function run(args) {
  return new Promise((resolve, reject) => {
    execFile(YTDLP, args, { timeout: 300000, maxBuffer: 10 * 1024 * 1024 }, (error, stdout) => {
      if (error) return reject(error)
      resolve(String(stdout).trim())
    })
  })
}

const GALLERY = fileURLToPath(new URL('../bin/gallery-dl', import.meta.url))

// Semua foto post Instagram (carousel) lewat gallery-dl, maks 10 foto.
// Mengembalikan array buffer. Melempar error kalau tidak ada foto.
export async function downloadInstagramPhotos(url) {
  const dir = join(tmpdir(), randomUUID())
  await new Promise((resolve, reject) => {
    execFile(GALLERY, ['-D', dir, '--range', '1-10', '--no-mtime', '-q', url],
      { timeout: 300000, maxBuffer: 10 * 1024 * 1024 }, (error) => error ? reject(error) : resolve())
  })
  const files = (await readdir(dir).catch(() => []))
    .filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f)).sort()
  if (!files.length) throw new Error('gallery-dl tidak menghasilkan foto')
  const buffers = []
  for (const f of files) {
    const p = join(dir, f)
    buffers.push(await readFile(p))
    await unlink(p).catch(() => {})
  }
  return buffers
}

// Foto post Instagram: yt-dlp tidak mengunduh foto, jadi ambil thumbnail (gambar terbesar).
// Mengembalikan { kind: 'photo', buffer }
export async function downloadInstagramPhoto(url) {
  const base = join(tmpdir(), randomUUID())
  await run([
    '--no-playlist', '--no-warnings', '--no-progress',
    '--skip-download', '--write-thumbnail', '--ignore-no-formats-error',
    '-o', `${base}.%(ext)s`, url,
  ])
  const name = base.split('/').pop()
  const found = (await readdir(tmpdir())).find((f) => f.startsWith(name + '.') && /\.(jpg|jpeg|png|webp)$/i.test(f))
  if (!found) throw new Error('foto tidak ditemukan di post ini')
  const filePath = join(tmpdir(), found)
  try {
    return { kind: 'photo', buffer: await readFile(filePath) }
  } finally {
    await unlink(filePath).catch(() => {})
  }
}

// kind: 'video' (mp4) atau 'audio' (mp3). Mengembalikan { kind, buffer }
// YouTube (termasuk Shorts) dicoba lewat beberapa klien; klien pertama yang berhasil dipakai.
const YT_CLIENTS = ['android', 'tv_embedded', 'web_safari']

export async function downloadSocial(kind, url) {
  const isYouTube = /youtube\.com|youtu\.be/i.test(url)
  const clients = isYouTube ? YT_CLIENTS : [null]
  let lastError
  for (const client of clients) {
    try {
      return await downloadSocialOnce(kind, url, client)
    } catch (error) {
      lastError = error
      console.error(`[SOCIAL] klien ${client || 'default'} gagal:`, error.message)
    }
  }
  throw lastError
}

async function downloadSocialOnce(kind, url, client) {
  const base = join(tmpdir(), randomUUID())
  const common = [
    '--no-playlist', '--no-warnings', '--no-progress',
    '--max-filesize', '60M',
    '-o', `${base}.%(ext)s`,
    '--print', 'after_move:filepath',
  ]
  // klien android menghindari blokir "bukan bot" dari IP server
  if (client) common.push('--extractor-args', `youtube:player_client=${client}`)
  const args = kind === 'audio'
    ? ['-x', '--audio-format', 'mp3', '-f', 'bestaudio/best', ...common, url]
    : ['-f', 'best[height<=720][ext=mp4]/best[height<=720]/best', ...common, url]

  let filePath = await run(args)
  if (!filePath) {
    // yt-dlp tidak mencetak path: cari file hasilnya dari nama acak tadi
    const name = base.split('/').pop()
    const found = (await readdir(tmpdir())).find((f) => f.startsWith(name + '.'))
    if (!found) throw new Error('yt-dlp tidak menghasilkan file')
    filePath = join(tmpdir(), found)
  }
  try {
    const buffer = await readFile(filePath)
    return { kind, buffer }
  } finally {
    await unlink(filePath).catch(() => {})
  }
}
