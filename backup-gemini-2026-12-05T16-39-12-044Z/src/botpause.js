import { readFile, writeFile } from 'node:fs/promises'

// Status bot tertutup (owner !tutupbot / !bukabot). Disimpan supaya tetap setelah restart.
const pauseFile = new URL('./bot-paused.json', import.meta.url)
let paused = false
let pauseLoaded = false

export async function loadBotPause() {
  if (pauseLoaded) return
  try {
    paused = Boolean(JSON.parse(await readFile(pauseFile, 'utf8')).paused)
  } catch {
    // File belum ada, bot dalam keadaan buka
  }
  pauseLoaded = true
}

export const isBotPaused = () => paused

export async function setBotPaused(value) {
  paused = value
  await writeFile(pauseFile, JSON.stringify({ paused: value }, null, 2))
}
