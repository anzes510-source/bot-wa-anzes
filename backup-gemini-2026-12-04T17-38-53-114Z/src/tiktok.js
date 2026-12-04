import { scrapeVideo, downloadBuffer } from '@kazedevid/tiktok-sup'
import { videoToMp3 } from './media.js'

const TIKTOK_URL = /https?:\/\/[^\s]*tiktok\.com\/[^\s]+/i
const MAX_PHOTOS = 20

// Mengembalikan null kalau pesan bukan perintah !ttv / !tta
export async function handleTikTok(text) {
  const [cmd, ...rest] = String(text).trim().split(/\s+/)
  const lower = cmd?.toLowerCase()
  if (lower !== '!ttv' && lower !== '!tta') return null

  const match = rest.join(' ').match(TIKTOK_URL)
  if (!match) {
    return { kind: 'usage', text: lower === '!ttv'
      ? 'Pakai: !ttv <link video TikTok>'
      : 'Pakai: !tta <link video TikTok>' }
  }

  try {
    const post = await scrapeVideo(match[0])
    if (lower === '!ttv') {
      if (post.isPhoto && post.photos?.length) {
        const urls = post.photos.slice(0, MAX_PHOTOS)
        const buffers = []
        for (const url of urls) {
          buffers.push(await downloadBuffer(url, post.sessionCookies))
        }
        return { kind: 'photos', buffers, total: post.photos.length }
      }
      if (!post.downloadBuffer) throw new Error('NO_VIDEO')
      return { kind: 'video', buffer: await post.downloadBuffer() }
    }
    if (!post.downloadAudioBuffer) throw new Error('NO_AUDIO')
    const raw = await post.downloadAudioBuffer()
    return { kind: 'audio', buffer: await videoToMp3(raw) }
  } catch (error) {
    console.error('[TIKTOK] Failed:', error)
    return { kind: 'error', text: 'Gagal mengunduh dari TikTok. Pastikan link benar dan videonya tidak privat.' }
  }
}
