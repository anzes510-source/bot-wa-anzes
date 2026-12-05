// Perintah owner !gemini: menjalankan Gemini CLI (gemini-ai.sh di root) untuk mengerjakan tugas coding di project.
// Sebelum Gemini jalan, folder src/ dan game/ dicadangkan ke backup-gemini-<waktu>/ di root.
import { execFile } from 'node:child_process'
import { cp, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const MODEL = 'gemini-3.5-flash-lite'
const TIMEOUT_MS = 10 * 60 * 1000

async function backupBeforeRun() {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const dir = `${ROOT}backup-gemini-${stamp}`
  await mkdir(dir, { recursive: true })
  await cp(`${ROOT}src`, `${dir}/src`, { recursive: true })
  await cp(`${ROOT}game`, `${dir}/game`, { recursive: true })
  return dir
}

function cleanOutput(raw) {
  const drop = /^(Warning:|Ripgrep|Loaded cached|Ignore file|Gemini CLI is not running|\s*at |Quota exceeded|Please retry)/i
  const lines = String(raw)
    .replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')
    .split('\n')
    .filter((l) => l.trim() && !drop.test(l.trim()))
  let out = lines.join('\n').trim()
  if (out.length > 3500) out = out.slice(0, 3500) + '\n...(dipotong)'
  return out
}

export async function runGemini(prompt) {
  let backup = ''
  try {
    backup = await backupBeforeRun()
  } catch (err) {
    return `Gagal membuat backup, Gemini tidak dijalankan: ${err.message}`
  }
  const task = `${prompt}\n\nAturan: jangan ubah folder auth/, file .env, game-accounts.json, game-sessions.json, dan folder tools/ atau backup-*.\nAturan hemat: jangan baca seluruh folder game/ atau src/. Baca hanya file yang berkaitan dengan tugas, maksimal 5 file, dan cari bagian yang perlu dengan pencarian teks, jangan baca file besar secara penuh.`
  return new Promise((resolve) => {
    execFile(
      'sh',
      [`${ROOT}gemini-ai.sh`, '-m', MODEL, '--approval-mode', 'auto_edit', '-p', task],
      { cwd: ROOT, timeout: TIMEOUT_MS, maxBuffer: 20 * 1024 * 1024 },
      (err, stdout, stderr) => {
        const body = cleanOutput(stdout) || cleanOutput(stderr)
        if (err && !body) {
          resolve(`Gemini gagal dijalankan: ${err.killed ? 'waktu habis' : err.message}`)
          return
        }
        resolve(`${body || 'Gemini selesai tanpa jawaban.'}\n\nBackup sebelum edit: ${backup.replace(ROOT, '')}`)
      },
    )
  })
}
