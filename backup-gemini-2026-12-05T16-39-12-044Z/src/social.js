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

// kind: 'video' (mp4) atau 'audio' (mp3). Mengembalikan { kind, buffer }
export async function downloadSocial(kind, url) {
  const base = join(tmpdir(), randomUUID())
  const common = [
    '--no-playlist', '--no-warnings', '--no-progress',
    '--max-filesize', '60M',
    // klien android menghindari blokir "bukan bot" dari IP server
    '--extractor-args', 'youtube:player_client=android',
    '-o', `${base}.%(ext)s`,
    '--print', 'after_move:filepath',
  ]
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
