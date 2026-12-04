// Isi pesan !update (owner) diambil dari entri paling baru di changelog.json.
// Cara update: tambah entri baru di PALING ATAS array changelog.json (title + items). Tidak perlu ubah kode.
import { readFileSync } from 'node:fs'

const file = new URL('./changelog.json', import.meta.url)

export function latestUpdateText() {
  try {
    const list = JSON.parse(readFileSync(file, 'utf8'))
    const last = list[0]
    if (!last) return '📢 *Update Bot*\n\nBelum ada catatan update.'
    return ['📢 *Update Bot*', '', `*${last.title}*`, ...last.items.map((t) => `• ${t}`)].join('\n')
  } catch (err) {
    return '📢 *Update Bot*\n\nCatatan update gagal dibaca.'
  }
}
