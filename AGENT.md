# Bot WA (WhatsSound) + Game Mancing Pixel
- Entry: index.js, Node.js 20, ESM. Online = log "Connected as ...". Semua file di root, jangan dipindah ke subfolder.
- Session WA di auth/, jangan dihapus kecuali pairing ulang. Pairing: kode ke MY_NUMBER, tampil [PAIRING]. 405 = versi WA Web lama (fetchLatestWaWebVersion). 408 saat belum terdaftar = jalankan ulang.
- Handler utama: src/message-handler.js, send(jid, content, replyTo). Command grup: src/groupfeatures.js (CMD_CATEGORY, command baru wajib masuk). Menu: src/menu.js.
- Owner = ALLOWED di src/config.js atau fromMe (isOwner di src/access.js). Tutup bot: src/botpause.js. Grup aktif: src/allowed-groups.json.
- src/games.js dan src/streak.js JANGAN diubah tanpa tanya. Gacha: src/gacha.js. Ekonomi Dollar ($), kurs Rp10.000 = $1, format src/money.js.
- MANCING: src/fishing.js, data src/fishing.json. JANGAN tulis/hapus saat bot jalan atau tes; tes pakai env FISHING_DATA_FILE. Key `${jid}|${sender}`, key khusus __shop, __meta, __event, akun web web|username.
- SHOP src/shop.js, AUTO FISHING src/autofish.js, batas harian reset tiap 4 jam WIB. EVENT SUKI SUKI di src/fishing.js + src/spawn.js.
- GAMBAR WA: src/inventory-card.js, src/catch-card.js. STIKER: src/media.js. !sound belum dites di WA.
- Lain: src/aura.js, src/tiktok.js, src/social.js (bin/yt-dlp), !banaudio. AUTOCLEAN src/autoclean.js limit 100 kecuali !fishauto. !update: src/changelog.json.
- !gemini <perintah> (owner saja): src/gemini-cmd.js, dipanggil dari message-handler.js sebelum !tutupbot. Menjalankan gemini-ai.sh (API key di .gemini/.env, model gemini-3.5-flash-lite, approval auto_edit, perintah shell ditolak). Sebelum jalan, src/ dan game/ dicadangkan ke backup-gemini-<waktu>/. Tidak masuk CMD_CATEGORY karena owner-only.
- Known: handler legacy 'kick' tanpa ! masih ada. Selisih migrasi saldo ~$4 (belum diputuskan).
- Panel Standard, subdomain leon.kiospanel.my.id ke port 12255. GitHub: jangan backup otomatis.
- Backup: backup-sebelum-*/ di root. Jangan backup GitHub: auth/, game-accounts.json, game-sessions.json, tools/.

## Game web (Mancing Pixel)
- Folder game/: index.html, style.css, app.js (tab Mancing, Tas, Shop), world.js (tab Dunia, Phaser), world3d.js (3D, module), sprites.js, sw.js, vendor/. Dibaca ulang tiap request. Perubahan src/game-api.js butuh restart.
- Login HANYA akun web: /api/register, /api/login. Akun di game-accounts.json (scrypt). Sesi gsid 180 hari di game-sessions.json.
- API src/game-api.js: /api/state, /api/shop, /api/buy, /api/jimat, /api/sell, /api/cast, /api/auto(/start|/stop), /api/inventory.png, /api/name, /api/leaderboard (+/stream), /api/logout.
- Nama pemain: renamePlayer()/playerName() di src/fishing.js, belum dites end-to-end. Papan peringkat: globalLeaderboard() di src/fishing.js.
- FISHDEX dan PER_KG di app.js disalin dari src/fishing.js; ikan baru update manual (juga SPR_ART di sprites.js, FISH_LIST di fishing.js).
- DUNIA: peta 240x160 tile, TS 16, CH 8. Logika di world.js (gen(), startCast/endCast, siang malam, NPC/hewan 2D). WebGL ada: world3d.js (chunk 8x8, radius 20 tile), Phaser transparan di atasnya. Hook window.MPW dan window.MPW3.on. Saat 3D aktif, gambar 2D tanah dilewati.
- Mode 3D belum dites di browser/HP. Awan 3D: bayangan saat berawan/hujan (makeClouds/updateClouds). Hook window.MPW.WX.
- Overlay malam (darkAt, alpha 0.62) memang desain, bukan bug. Cache script: world.js?v=world19, world3d.js?v=w3d7.
- Backup: backup-sebelum-awan-3d/game/ (terbaru), backup-sebelum-detail-3d/game/.

## APK Android
- Folder apk/: id.kiospanel.mancingpixel, label "Mancing di Kampas", WebView ke https://leon.kiospanel.my.id/. Build: `sh apk/build.sh` -> mancing-di-kampas.apk. JDK dan SDK di tools/.
- !ai <pertanyaan> (owner saja): src/openrouter-cmd.js, memanggil OpenRouter. Key OPENROUTER_API_KEY dan model OPENROUTER_MODEL di .env (default baidu/ernie-5.5-flash-preview:free). Dipanggil dari message-handler.js sebelum !tutupbot.
- !aicode <perintah> (owner saja): src/ai-agent.js, agen AI lewat OpenRouter dengan tool list/read/search/edit/write file (tanpa shell). Sebelum edit pertama, src/ dan game/ dibackup ke backup-aicode-<waktu>/. Tulis .json, src/games.js, src/streak.js ditolak. Cek syntax node --check sebelum file dianggap tersimpan. Model dari OPENROUTER_MODEL, cadangan openrouter/free.

## AI di bot
- !ai (owner): src/openrouter-cmd.js, OpenRouter. Key OPENROUTER_API_KEY dan model OPENROUTER_MODEL di .env.
- !aicode (owner): src/ai-agent.js, agen dengan tool list/read/search/edit/write (tanpa shell). Coba FreeLLMAPI (model "auto") dulu, kalau gagal baru OpenRouter (OPENROUTER_MODEL, lalu openrouter/free). Kunci FreeLLMAPI diambil saat jalan: login pakai FREELLMAPI_ADMIN_PASSWORD di freellmapi/.env, lalu getFreeKey(). Backup ke backup-aicode-<waktu>/ sebelum edit pertama. Tulis .json, src/games.js, src/streak.js ditolak. Cek node --check sebelum file dianggap tersimpan.

## FreeLLMAPI (freellmapi/, repo tashfeenahmed/freellmapi)
- Jalan otomatis dari index.js lewat src/freellmapi.js, listen 127.0.0.1:23852 (env FREELLMAPI_PORT, dibaca di freellmapi/server/src/lib/config.ts). Bukan PORT panel. Dashboard hanya lokal, tidak terbuka dari internet. Bot pakai http://127.0.0.1:23852/v1.
- Akun dashboard: anzes510@gmail.com (dibuat lewat POST /api/auth/setup). Sandi di freellmapi/.env (FREELLMAPI_ADMIN_PASSWORD, tidak boleh ditampilkan).
- Key provider masuk lewat POST /api/keys: mistral, cohere, groq, google. Cloudflare belum (format account_id:token, butuh Account ID).
- Chain "Coding" (profile id 2) aktif, routing strategy priority. Urutan: codestral-latest, mistral-code-latest, codestral-2508, north-mini-code-1-0, command-a-03-2025, gemini-2.5-flash.
- API: login POST /api/auth/login, lalu Bearer token ke /api/*. Kunci /v1: GET /api/settings/api-key. Tes /v1/chat/completions model "auto" sudah jalan.
