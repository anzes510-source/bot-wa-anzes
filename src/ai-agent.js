// Perintah owner !aicode: agen AI lewat OpenRouter yang bisa baca, cari, dan ubah file project (tanpa shell).
// Sebelum file pertama diubah, src/ dan game/ dibackup ke backup-aicode-<waktu>/ di root.
import { readFile, writeFile, readdir, stat, mkdir, cp, rm } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { envValue, DEFAULT_MODEL, FALLBACK_MODEL } from './openrouter-cmd.js'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const API_URL = 'https://openrouter.ai/api/v1/chat/completions'
// FreeLLMAPI (gratis, chain Coding) di localhost. Dipakai dulu, OpenRouter hanya kalau ini gagal.
const FREE_URL = 'http://127.0.0.1:23852/v1/chat/completions'
const FREE_API = 'http://127.0.0.1:23852/api'
const FREE_EMAIL = 'anzes510@gmail.com'
const FREE_MODEL = 'auto'
let freeKeyCache = ''
const MAX_STEPS = 30
const MAX_RESULT = 8000
const HIDE = new Set(['node_modules', '.git', 'auth', 'tools'])
const READ_DENY = /(^|\/)(\.env|auth|tools|node_modules|\.git)(\/|$)|(^|\/)(game-accounts|game-sessions)\.json$|(^|\/)backup-[^/]*(\/|$)/
let running = false

function resolvePath(rel) {
  const clean = String(rel ?? '').trim().replace(/\\/g, '/').replace(/^\/+/, '')
  const full = resolve(ROOT, clean)
  const back = relative(ROOT, full).split(sep).join('/')
  if (back === '..' || back.startsWith('../') || isAbsolute(back)) throw new Error('path di luar project')
  if (back && READ_DENY.test(back)) throw new Error(`path ditolak: ${back}`)
  return { full, back }
}

function checkWritable(back) {
  if (!back) throw new Error('path kosong')
  if (/(^|\/)(games|streak)\.js$/.test(back)) throw new Error('src/games.js dan src/streak.js tidak boleh diubah')
  if (back.endsWith('.json') && back !== 'src/changelog.json' && !/^game\/[^/]+\.json$/.test(back)) throw new Error('file .json tidak boleh diubah lewat AI')
}

function checkJs(file) {
  return new Promise((resolveCheck) => {
    execFile(process.execPath, ['--check', file], { timeout: 20000 }, (err, _out, stderr) => {
      resolveCheck(err ? String(stderr).split('\n').slice(0, 5).join('\n') : '')
    })
  })
}

async function ensureBackup(state) {
  if (state.backup) return
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const dir = `${ROOT}backup-aicode-${stamp}`
  await mkdir(dir, { recursive: true })
  await cp(`${ROOT}src`, `${dir}/src`, { recursive: true })
  if (existsSync(`${ROOT}game`)) await cp(`${ROOT}game`, `${dir}/game`, { recursive: true })
  state.backup = dir.replace(ROOT, '')
}

async function writeChecked(back, full, content, state) {
  checkWritable(back)
  await ensureBackup(state)
  const old = existsSync(full) ? await readFile(full, 'utf8') : null
  await mkdir(dirname(full), { recursive: true })
  await writeFile(full, content)
  if (/\.m?c?js$/.test(back)) {
    const err = await checkJs(full)
    if (err) {
      if (old === null) await rm(full, { force: true })
      else await writeFile(full, old)
      throw new Error(`syntax error, perubahan dibatalkan:\n${err}`)
    }
  }
  if (!state.changed.includes(back)) state.changed.push(back)
  return `tersimpan: ${back}`
}

async function listFiles({ path = '' }) {
  const { full, back } = resolvePath(path)
  const entries = await readdir(full, { withFileTypes: true })
  return entries
    .filter((e) => !HIDE.has(e.name) && !READ_DENY.test(`${back ? back + '/' : ''}${e.name}`))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 200)
    .map((e) => (e.isDirectory() ? `${e.name}/` : e.name))
    .join('\n') || '(kosong)'
}

async function readFileTool({ path, offset = 1, limit = 200 }) {
  const { full, back } = resolvePath(path)
  const lines = (await readFile(full, 'utf8')).split('\n')
  const start = Math.max(1, Number(offset) || 1)
  const count = Math.min(Math.max(1, Number(limit) || 200), 300)
  const part = lines.slice(start - 1, start - 1 + count)
  const body = part.map((l, i) => `${start + i}\t${l}`).join('\n')
  return `${back} (baris ${start}-${start + part.length - 1} dari ${lines.length})\n${body}`
}

async function searchFiles({ query, path = '' }) {
  const needle = String(query || '')
  if (!needle) return 'query kosong'
  const { full, back } = resolvePath(path)
  const hits = []
  async function walk(dir, rel) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      if (hits.length >= 40) return
      if (HIDE.has(e.name)) continue
      const r = rel ? `${rel}/${e.name}` : e.name
      if (READ_DENY.test(r)) continue
      const p = `${dir}/${e.name}`
      if (e.isDirectory()) await walk(p, r)
      else if (/\.(m?js|ts|tsx|jsx|json|md|html|css|sh|txt|yml|yaml|xml|svg|webmanifest)$/.test(e.name) && (await stat(p)).size <= 400000) {
        const lines = (await readFile(p, 'utf8')).split('\n')
        lines.forEach((l, i) => {
          if (hits.length < 40 && l.includes(needle)) hits.push(`${r}:${i + 1}: ${l.trim().slice(0, 160)}`)
        })
      }
    }
  }
  await walk(full, back)
  return hits.join('\n') || 'tidak ketemu'
}

async function editFile({ path, old_text, new_text }, state) {
  const { full, back } = resolvePath(path)
  if (!old_text) throw new Error('old_text kosong')
  const text = await readFile(full, 'utf8')
  const count = text.split(old_text).length - 1
  if (count !== 1) throw new Error(`old_text ditemukan ${count} kali, harus tepat 1`)
  return writeChecked(back, full, text.replace(old_text, () => String(new_text ?? '')), state)
}

async function writeFileTool({ path, content }, state) {
  const { full, back } = resolvePath(path)
  return writeChecked(back, full, String(content ?? ''), state)
}

async function runTool(name, args, state) {
  try {
    let out
    if (name === 'list_files') out = await listFiles(args)
    else if (name === 'read_file') out = await readFileTool(args)
    else if (name === 'search_files') out = await searchFiles(args)
    else if (name === 'edit_file') out = await editFile(args, state)
    else if (name === 'write_file') out = await writeFileTool(args, state)
    else throw new Error(`tool tidak dikenal: ${name}`)
    return String(out).slice(0, MAX_RESULT)
  } catch (err) {
    return `ERROR: ${err.message}`.slice(0, MAX_RESULT)
  }
}

const TOOLS = [
  { type: 'function', function: { name: 'list_files', description: 'Daftar isi folder project. path kosong = root.', parameters: { type: 'object', properties: { path: { type: 'string' } } } } },
  { type: 'function', function: { name: 'read_file', description: 'Baca file dengan nomor baris. offset mulai 1, limit maksimal 300.', parameters: { type: 'object', properties: { path: { type: 'string' }, offset: { type: 'integer' }, limit: { type: 'integer' } }, required: ['path'] } } },
  { type: 'function', function: { name: 'search_files', description: 'Cari teks di file project, hasil maksimal 40 baris.', parameters: { type: 'object', properties: { query: { type: 'string' }, path: { type: 'string' } }, required: ['query'] } } },
  { type: 'function', function: { name: 'edit_file', description: 'Ganti old_text dengan new_text di file. old_text harus tepat satu kali di file.', parameters: { type: 'object', properties: { path: { type: 'string' }, old_text: { type: 'string' }, new_text: { type: 'string' } }, required: ['path', 'old_text', 'new_text'] } } },
  { type: 'function', function: { name: 'write_file', description: 'Buat file baru atau tulis ulang seluruh file. Pakai edit_file untuk perubahan kecil.', parameters: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] } } },
]

// Buang isi hasil tool yang lama kalau riwayat terlalu besar, supaya model tidak bingung dan tidak kehabisan konteks.
function trimMessages(messages) {
  const size = () => messages.reduce((n, m) => n + String(m.content || '').length, 0)
  for (let i = 2; i < messages.length - 6 && size() > 60000; i++) {
    if (messages[i].role === 'tool' && String(messages[i].content).length > 300) {
      messages[i].content = '(hasil lama dihapus, baca ulang file kalau perlu)'
    }
  }
}

// Ambil kunci unified FreeLLMAPI: login pakai sandi di freellmapi/.env, lalu baca /api/settings/api-key
async function getFreeKey() {
  if (freeKeyCache) return freeKeyCache
  try {
    const env = await readFile(`${ROOT}freellmapi/.env`, 'utf8')
    const pass = (env.match(/^FREELLMAPI_ADMIN_PASSWORD=(.*)$/m)?.[1] || '').trim().replace(/^["']|["']$/g, '')
    if (!pass) return ''
    const login = await fetch(`${FREE_API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: FREE_EMAIL, password: pass }),
    })
    if (!login.ok) return ''
    const session = await login.json()
    const token = session.token || session.sessionToken || ''
    const res = await fetch(`${FREE_API}/settings/api-key`, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) return ''
    freeKeyCache = (await res.json()).apiKey || ''
    return freeKeyCache
  } catch {
    return ''
  }
}

async function callModel(key, model, messages, url = API_URL) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 120 * 1000)
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, tools: TOOLS, max_tokens: 4000, temperature: 0.2 }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) return { error: data?.error?.message || `HTTP ${res.status}` }
    const msg = data?.choices?.[0]?.message
    if (!msg) return { error: 'jawaban kosong' }
    return { msg }
  } catch (err) {
    return { error: err.name === 'AbortError' ? 'waktu habis' : err.message }
  } finally {
    clearTimeout(timer)
  }
}

async function systemPrompt() {
  let notes = ''
  try { notes = (await readFile(`${ROOT}AGENT.md`, 'utf8')).slice(0, 3500) } catch {}
  return `Kamu agen coding untuk bot WhatsApp Node.js (ESM) di folder ini. Kamu hanya punya tool list_files, read_file, search_files, edit_file, write_file. Kamu tidak bisa menjalankan perintah atau restart.
Aturan:
- Baca bagian file yang relevan dulu, jangan menebak isi file. Edit sekecil mungkin, ikuti pola kode yang sudah ada.
- Jangan ubah src/games.js, src/streak.js, file .json (kecuali game/*.json dan src/changelog.json), auth/, .env, tools/, data pemain.
- Folder game/ adalah frontend web game (HTML, CSS, JS, sprites). Boleh diubah sesuai permintaan, ikuti pola yang sudah ada.
- Setelah mengubah file, cek ulang bagian yang diubah dengan read_file.
- Jawaban akhir singkat, bahasa Indonesia, sebutkan apa yang diubah.
Catatan project:
${notes}`
}

function summary(state) {
  const lines = []
  if (state.changed.length) lines.push(`File diubah: ${state.changed.join(', ')}`)
  if (state.backup) lines.push(`Backup: ${state.backup}`)
  if (state.changed.length) lines.push('Perlu restart panel agar perubahan berlaku.')
  return lines.length ? `\n\n${lines.join('\n')}` : ''
}

export async function runAiAgent(task) {
  if (running) return 'Masih ada pekerjaan AI agen yang berjalan, tunggu selesai dulu.'
  const key = envValue('OPENROUTER_API_KEY')
  const freeKey = await getFreeKey()
  if (!freeKey && !key) return 'FreeLLMAPI belum siap dan OPENROUTER_API_KEY belum diisi di .env.'
  running = true
  const primary = envValue('OPENROUTER_MODEL') || DEFAULT_MODEL
  const state = { backup: '', changed: [] }
  const messages = [{ role: 'system', content: await systemPrompt() }, { role: 'user', content: task }]
  try {
    let final = ''
    let useFree = !!freeKey
    let used = 0
    let nudges = 0
    for (let step = 0; step < MAX_STEPS; step++) {
      trimMessages(messages)
      let via = ''
      let r = { error: 'FreeLLMAPI tidak siap' }
      if (useFree) {
        via = 'FreeLLMAPI'
        r = await callModel(freeKey, FREE_MODEL, messages, FREE_URL)
        // Sekali FreeLLMAPI gagal, sisa langkah di perintah ini langsung pakai OpenRouter
        if (r.error) useFree = false
      }
      if (r.error && key) { via = primary; r = await callModel(key, primary, messages) }
      if (r.error && key) { via = FALLBACK_MODEL; r = await callModel(key, FALLBACK_MODEL, messages) }
      if (r.error) return `AI gagal dijawab: ${r.error}${summary(state)}`
      console.log(`[AICODE] langkah ${step + 1} via ${via}`)
      const msg = r.msg
      const text = String(msg.content || '').trim()
      if (!msg.tool_calls?.length) {
        // Jawaban tanpa tool: kalau belum pernah pakai tool, atau model menulis panggilan tool sebagai teks, minta ulang (maks 2x)
        const fakeCall = /\b(list_files|read_file|search_files|edit_file|write_file)\s*[({]/.test(text)
        if ((used === 0 || fakeCall) && nudges < 2) {
          nudges++
          messages.push({ role: 'assistant', content: text || null })
          messages.push({ role: 'user', content: 'Kamu belum memakai tool dengan benar. Gunakan tool call (bukan teks) untuk membaca file yang relevan, lalu jawab.' })
          continue
        }
        final = text
        break
      }
      messages.push({ role: 'assistant', content: msg.content || null, tool_calls: msg.tool_calls })
      for (const call of msg.tool_calls) {
        let args = {}
        try { args = JSON.parse(call.function?.arguments || '{}') } catch {}
        used++
        const result = await runTool(call.function?.name, args, state)
        messages.push({ role: 'tool', tool_call_id: call.id, content: result })
      }
    }
    if (!final) final = 'Batas langkah tercapai, pekerjaan dihentikan sebelum selesai.'
    return (final.length > 2500 ? final.slice(0, 2500) + '...' : final) + summary(state)
  } finally {
    running = false
  }
}
