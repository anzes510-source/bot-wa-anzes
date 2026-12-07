# Web Admin Tanpa Nomor + No-Login Admin Lokal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Akun admin web `web-admin|local` tanpa nomor telepon + no-login admin lokal; orang lain tetap ketentuan.

**Architecture:** Tambah `ADMIN_KEY`, `GAME_ADMIN_NO_LOGIN`, `isLocal`, `adminNoLogin`, `currentKey` di `src/game-api.js`. `currentKey` = `sessionKey` dulu; kalau tidak ada sesi dan `adminNoLogin(req)`, `ADMIN_KEY`. `isLocal` hanya `req.socket.remoteAddress`. Pairing WhatsApp tidak disentuh.

**Tech Stack:** Node.js ESM, `node:test`, `node --test`, tidak dependensi baru.

**Spec:** `/home/ikandilinux/Unduhan/bot-wa-anzes-overhaul/bot-wa-anzes/docs/superpowers/specs/2026-12-06-web-admin-no-phone-design.md`

## Global Constraints

- Node.js 20+.
- `ADMIN_KEY=process.env.GAME_ADMIN_KEY || 'web-admin|local'`.
- `GAME_ADMIN_NO_LOGIN !== '0'`. Default aktif. `GAME_ADMIN_NO_LOGIN=0` mematikan.
- No-login admin hanya `isLocal`. Local `127.0.0.1`, `::1`, `::ffff:127.0.0.1`. Tidak `x-forwarded-for`.
- `sessionKey` valid tetap menang. Session `key` tidak diubah. `gsid` 64-hex, `HttpOnly`, `SameSite=Lax`, 180 hari. `game-sessions.json` tidak ditulis untuk admin no-login.
- Orang lain tetap `401 {error:'login'}`, `/api/register`, `/api/login`, `USER_RE`, `password`, `429`, `failsByIp`. `key=web|username`. `web-admin|local` tidak bisa dibuat `/api/register`.
- `/api/register`, `/api/login`, `/api/logout` tetap sebelum `currentKey`. `/api/logout` tetap hapus `gsid`.
- Tidak mengubah `src/games.js`, `src/streak.js`, `src/fishing.js`, `src/access.js`, `src/config.js`, `src/fishing.json`, `.env`, `auth/`, `game-accounts.json`, `game-sessions.json`. Tidak `MY_NUMBER`. Tidak endpoint admin baru. Tidak mencetak secret.
- Perubahan `game-api.js`, restart `node index.js`.

## Review Focus

- **remote no session** → `currentKey=null`, `401`, orang lain tidak dapat admin.
- **`x-forwarded-for: 127.0.0.1` dari remote** → tetap `401`, tidak memalsukan local.
- **local admin no session** → `ADMIN_KEY`, tidak `gsid`, tidak `game-sessions.json`.
- **`GAME_ADMIN_NO_LOGIN=0`** → local admin no-login mati, `401`.
- **valid session + local** → session `key` tidak ditimpa admin.
- **`/api/register` `admin`** → tidak bisa menghasilkan `web-admin|local`; remote tetap aturan.

---

### Task 1: `currentKey` + `isLocal` + `adminNoLogin`

**Files:**
- Modify: `/home/ikandilinux/Unduhan/bot-wa-anzes-overhaul/bot-wa-anzes/src/game-api.js`
- Create: `/home/ikandilinux/Unduhan/bot-wa-anzes-overhaul/bot-wa-anzes/tests/web-admin-no-login.test.js`

**Interfaces:**
- Consumes: `sessionKey(req)`, `req.socket.remoteAddress`, `req.headers`.
- Produces: `ADMIN_KEY`, `isLocal(req)`, `adminNoLogin(req)`, `currentKey(req)`. `currentKey` returns `string|null`. `isLocal` boolean. `adminNoLogin` boolean.

- [ ] **Step 1: Write failing test** `tests/web-admin-no-login.test.js`. Import `currentKey`, `isLocal`, `adminNoLogin`, `ADMIN_KEY`. `game-api.js` hanya `startGameApi` diexport; impor tidak membuka server. Cases Review Focus: remote no session, remote `x-forwarded-for`, local no session, `GAME_ADMIN_NO_LOGIN=0`, `GAME_ADMIN_KEY`. **Valid session + local:** karena `sessions` tidak diinject, uji `loadSessions`? Jangan menebak. Ruling: cover `sessionKey` precedence di integration `/api/login`, **atau** `export` `sessions` untuk test. Pilih **integration `/api/login`** dengan `GAME_SESSIONS_FILE`+`GAME_ACCOUNTS_FILE` temp dan server `startGameApi({host:'127.0.0.1'})`, jangan `web-admin`.

- [ ] **Step 2: Run `node --test tests/web-admin-no-login.test.js`, expect FAIL (exports missing).**

- [ ] **Step 3: Implement minimal in `game-api.js`.** `const socket = req.socket && req.socket.remoteAddress`. `isLocal`. `adminNoLogin`. `currentKey`. `const key = currentKey(req); if (!key) ...`. **Do not** use `ipOf`. No code printing.

- [ ] **Step 4: Run test PASS + `node --test tests/` full suite.**

### Task 2: Route integration + restart + verification

**Files:**
- Modify: `src/game-api.js` only if needed.
- Test: reuse `tests/web-admin-no-login.test.js`, `node --test tests/`.

- [ ] **Step 1:** Confirm `/api/register`, `/api/login`, `/api/logout` still before `currentKey`. Confirm no `x-forwarded-for` in `isLocal`. Confirm `game-sessions.json` not created by admin no-login.

- [ ] **Step 2:** `attachMultiplayer(server, { sessionKey: currentKey, getName: playerName, maxPlayers: ... })` supaya `/ws` tidak menolak admin no-login; `currentKey` tetap `sessionKey` dulu. Restart bot `node index.js`. `node --check src/game-api.js`.

- [ ] **Step 3:** `curl` local `GET /api/state` no `gsid` → 200 (not claim full game data). Remote cannot be tested from same machine unless bound non-local; test `x-forwarded-for` remote header + remote `socket` unit. `POST /api/register` rules unaffected. **No claim WhatsApp `Connected as`.**
