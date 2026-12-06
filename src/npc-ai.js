// Jembatan NPC "tanya bebas": pertanyaan pemain diteruskan ke LLM (OpenRouter dulu, lalu Gemini)
// hanya bila API key tersedia. Tanpa key, klien memakai jawaban scripted dari game/world.js,
// jadi game tetap jalan penuh offline. Key dibaca dari process.env atau .env (lewat envValue).
import { envValue, DEFAULT_MODEL } from './openrouter-cmd.js'

const TIMEOUT_MS = 15000
const GEMINI_MODEL = 'gemini-2.0-flash'

// Watak tiap warga; nama harus sama dengan NPCS di game/world.js.
export const PERSONAS = {
  'Pak Ruli': 'Petani sawah yang ramah, suka memberi tahu arah toko ikan dan jalan ke kolam rahasia.',
  'Bu Sari': 'Ibu tukang kebun yang periang, hafal soal cuaca dan umpan, suka menyebut orang "Nak".',
  Kiki: 'Anak muda penjaga dermaga pantai, cepat, ceria, hobi ngobrol soal ombak dan ikan besar.',
  'Pak Dodo': 'Nelayan sungai yang tenang, jago soal ikan air tawar dan tempat ikan persembunyian.',
  'Kakek Tono': 'Kakek cerita, dulu pemancing legendaris, suka bercerita masa lalu dan menasihati hati-hati.',
}

export function npcAiAvailable() {
  return Boolean(envValue('OPENROUTER_API_KEY') || envValue('GEMINI_API_KEY') || envValue('GOOGLE_API_KEY'))
}

export function sanitizeInput(s) {
  return String(s ?? '')
    // buang karakter kendali kecuali baris baru yang diubah spasi
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F\n\r\t]+/g, ' ')
    .trim()
    .slice(0, 300)
}

async function postJson(url, headers, body) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(url, { method: 'POST', signal: controller.signal, headers, body: JSON.stringify(body) })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) return { error: data?.error?.message || `HTTP ${res.status}` }
    return { data }
  } catch (err) {
    return { error: err.name === 'AbortError' ? 'waktu habis' : err.message }
  } finally {
    clearTimeout(timer)
  }
}

const tidy = (s) => String(s || '').replace(/^["'\s]+|["'\s]+$/g, '').slice(0, 320)

// Balas satu pertanyaan pemain sebagai tokoh NPC. Selalu selesai dalam ~15 detik.
export async function npcChat({ npc, text, weather = 'cerah', period = 'pagi' }) {
  const name = PERSONAS[npc] ? npc : 'Warga Desa'
  const persona = PERSONAS[name] || 'Warga desa nelayan yang ramah.'
  const q = sanitizeInput(text)
  if (!q) return { error: 'empty' }
  const sys = `Kamu ${name}, warga Desa Tepi Danau di game memancing pixel. Watak: ${persona} ` +
    'Jawab sebagai tokoh itu: hangat, sederhana, bahasa Indonesia santai, maksimal 40 kata, tanpa emoji, tanpa tanda kutip pembuka. Jangan sebut dirimu AI atau model.'
  const user = `Cuaca sekarang: ${weather}. Waktu: ${period}. Pertanyaan pemain: ${q}`

  const orKey = envValue('OPENROUTER_API_KEY')
  if (orKey) {
    const model = envValue('OPENROUTER_MODEL') || DEFAULT_MODEL
    const r = await postJson('https://openrouter.ai/api/v1/chat/completions',
      { Authorization: `Bearer ${orKey}`, 'Content-Type': 'application/json' },
      { model, messages: [{ role: 'system', content: sys }, { role: 'user', content: user }], max_tokens: 160 })
    const reply = tidy(r.data?.choices?.[0]?.message?.content)
    if (reply) return { reply }
  }

  const gKey = envValue('GEMINI_API_KEY') || envValue('GOOGLE_API_KEY')
  if (gKey) {
    const r = await postJson(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${gKey}`,
      { 'Content-Type': 'application/json' },
      {
        systemInstruction: { parts: [{ text: sys }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { maxOutputTokens: 160, temperature: 0.9 },
      })
    const parts = r.data?.candidates?.[0]?.content?.parts
    const reply = tidy(Array.isArray(parts) ? parts.map((p) => p.text).join(' ') : '')
    if (reply) return { reply }
  }

  return { error: orKey || gKey ? 'upstream' : 'noai' }
}
