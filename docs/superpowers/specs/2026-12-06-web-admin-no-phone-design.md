# Web Admin Tanpa Nomor + No-Login Admin Lokal Design

**Intent:** Kamu (admin) tidak perlu pairing pakai nomor telepon untuk akun web dan tidak perlu login game untuk akses lokal. Orang lain tetap sesuai ketentuan saat ini.

**Goal:** Tambah admin web `web-admin|local`, tidak dihubungkan `MY_NUMBER`, no-login hanya untuk admin lokal. Orang lain tidak dapat kecuali.

**Non-goals:** Tidak menghapus pairing WhatsApp; `auth/` tidak disentuh; tidak membuat endpoint admin baru; tidak menurunkan aturan orang lain; tidak mengubah `src/games.js`, `src/streak.js`, `src/fishing.js`, `src/access.js`, `src/config.js`, `game-accounts.json`, `game-sessions.json`, `game-sessions`, `game-accounts`, `.env`, `src/fishing.json`.

## Current state

`game-api.js`: `const key = sessionKey(req); if (!key) return sendJson(res,401,{error:'login'})`. `/api/register`, `/api/login`, `/api/logout`. `gsid` 64-hex `HttpOnly SameSite=Lax`, `SESSION_MS=180*24*3600000`. `key=web|username`, `USER_RE=^[a-z0-9_]{3,16}$`, `game-accounts.json`, `game-sessions.json`, scrypt. `ipOf` membaca `x-forwarded-for`, **tidak dipakai untuk keamanan admin**. `GAME_URL`, `GAME_PASSWORD`, `GAME_KEY` hanya `.env`, tidak dibaca. `MY_NUMBER` pairing WhatsApp terpisah. `isOwner` WhatsApp terpisah.

## Constraints

- Admin web **tidak pakai nomor telepon**, tidak dihubungkan `MY_NUMBER`.
- `ADMIN_KEY = process.env.GAME_ADMIN_KEY || 'web-admin|local'`. Reserve: registrasi `/api/register` hanya `web|`, tidak bisa membuat `web-admin|local`.
- No-login admin **hanya** `GAME_ADMIN_NO_LOGIN !== '0'` **dan** request admin lokal.
- **Local** = `req.socket.remoteAddress` `127.0.0.1`, `::1`, `::ffff:127.0.0.1`. **Tidak** memakai `x-forwarded-for`. `X-Forwarded-For` dari client diabaikan.
- Orang lain (non-admin / remote) tetap `sessionKey` + `401`, `/api/register`, `/api/login`, aturan `USER_RE`, `password`, `429`, `failsByIp`, `gsid`. `POST /api/logout` tetap.
- Admin no-login tidak membuat sesi `gsid`, tidak menulis `game-sessions.json`. `key=ADMIN_KEY`. Tidak mencetak sandi/token. `auth/creds.json` tidak disentuh.
- Perubahan `game-api.js`, restart proses `node index.js`.
- Bahasa Indonesia. Tidak klaim `Connected as` pairing.

## Approaches considered

1. **Localhost exemption (non-admin)** — ditolak, terlalu lebar, tidak “akun khusus admin”.
2. **Web admin no phone + admin still login** — lebih aman tapi bukan A.
3. **Pilihan A: web-admin `web-admin|local`, no-login admin lokal, orang lain tetap** — dipilih.
4. **Web-only tanpa pairing WA** — ditolak, bot WA mati.

## Approved design

- `currentKey(req)`: `const session = sessionKey(req); if (session) return session; if (adminNoLogin(req)) return ADMIN_KEY; return null;`
- `adminNoLogin(req)`: `GAME_ADMIN_NO_LOGIN !== '0' && isLocal(req)`. Karena kamu admin lokal; orang lain remote tidak. Admin no-login tidak butuh `gsid`. (Admin lokal = admin.)
- `isLocal(req)`: socket only.
- ganti `const key = sessionKey(req); if (!key) ...` dengan `const key = currentKey(req); if (!key) ...`. `/api/register`, `/api/login`, `/api/logout` **sebelum** `currentKey` tetap.
- `/api/register`: reject `u === 'admin'`? Tidak cukup; reject key collision. Karena key selalu `web|`, tidak bisa `web-admin|local`. Reserve `web-admin|`. Jangan ubah `USER_RE` untuk orang lain. Admin tidak perlu akun `admin`.
- `GET /api/state` dan API lain pakai `key` = `ADMIN_KEY`. Tidak menambah admin-only route.
- Pairing WA terpisah. **Tidak** `MY_NUMBER=''`. **Tidak** `fetchLatestWaWebVersion` etc.
