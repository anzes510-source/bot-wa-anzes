import { readFile, writeFile } from 'node:fs/promises'
import { ALLOWED, bare, chatJids } from './config.js'

// Nomor yang diberi izin pakai bot di chat pribadi (selain owner)
const accessFile = new URL('./allowed-users.json', import.meta.url)
const granted = new Set()
// Grup yang sudah diaktifkan owner: semua member boleh pakai bot di sana
const groupFile = new URL('./allowed-groups.json', import.meta.url)
const groups = new Set()
let accessLoaded = false

export async function loadAccess() {
  if (accessLoaded) return
  try {
    for (const number of JSON.parse(await readFile(accessFile, 'utf8'))) granted.add(String(number))
  } catch {
    // File belum ada, mulai dengan daftar kosong
  }
  try {
    for (const jid of JSON.parse(await readFile(groupFile, 'utf8'))) groups.add(String(jid))
  } catch {
    // File belum ada, mulai dengan daftar kosong
  }
  accessLoaded = true
}

async function saveAccess() {
  await writeFile(accessFile, JSON.stringify([...granted], null, 2))
}

async function saveGroups() {
  await writeFile(groupFile, JSON.stringify([...groups], null, 2))
}

// Owner: akun bot sendiri (fromMe) atau nomor di ALLOWED
export function isOwner(key) {
  if (key.fromMe) return true
  return chatJids(key).some((jid) => jid && ALLOWED.has(bare(jid)))
}

// Chat pribadi: owner atau nomor yang sudah diberi izin
export function isGranted(key) {
  if (isOwner(key)) return true
  return chatJids(key).some((jid) => jid && granted.has(bare(jid)))
}

// Grup: hanya yang sudah diaktifkan owner
export function isGroupActive(jid) {
  return groups.has(String(jid))
}

// Daftar semua grup yang sudah diaktifkan (untuk broadcast !update)
export function listActiveGroups() {
  return [...groups]
}

export async function activateGroup(jid) {
  await loadAccess()
  groups.add(String(jid))
  await saveGroups()
}

export async function deactivateGroup(jid) {
  await loadAccess()
  groups.delete(String(jid))
  await saveGroups()
}

export async function grantUser(number) {
  await loadAccess()
  granted.add(String(number))
  await saveAccess()
}

export async function revokeUser(number) {
  await loadAccess()
  granted.delete(String(number))
  await saveAccess()
}

export function listGranted() {
  return [...granted]
}
