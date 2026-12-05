// Perintah owner !ai: tanya AI lewat OpenRouter (API key OPENROUTER_API_KEY, model OPENROUTER_MODEL di .env).
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
export const DEFAULT_MODEL = 'baidu/ernie-5.5-flash-preview:free'
const TIMEOUT_MS = 90 * 1000

// Baca .env sendiri, supaya tidak bergantung pada dotenv
export function envValue(name) {
  if (process.env[name]) return process.env[name]
  const file = `${ROOT}.env`
  if (!existsSync(file)) return ''
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (m && m[1] === name) return m[2].replace(/^["']|["']$/g, '')
  }
  return ''
}

// Model cadangan kalau model utama gagal (free model sering error sementara)
export const FALLBACK_MODEL = 'openrouter/free'

export async function runOpenRouter(prompt) {
  const key = envValue('OPENROUTER_API_KEY')
  if (!key) return 'OPENROUTER_API_KEY belum diisi di .env.'
  const model = envValue('OPENROUTER_MODEL') || DEFAULT_MODEL
  const first = await askModel(key, model, prompt)
  if (!first.error) return first.text
  const second = await askModel(key, FALLBACK_MODEL, prompt)
  return second.error ? `AI gagal dijawab: ${first.error}` : second.text
}

async function askModel(key, model, prompt) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 800,
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      return { error: data?.error?.message || `HTTP ${res.status}` }
    }
    let out = String(data?.choices?.[0]?.message?.content || '').trim()
    if (!out) return { error: 'model selesai tanpa jawaban' }
    if (out.length > 3500) out = out.slice(0, 3500) + '\n...(dipotong)'
    return { text: out }
  } catch (err) {
    return { error: err.name === 'AbortError' ? 'waktu habis' : err.message }
  } finally {
    clearTimeout(timer)
  }
}
