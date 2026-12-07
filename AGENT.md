# Bot WA (WhatsSound) + Game Mancing Pixel
- Entry: index.js, Node.js 20, ESM. Online = log "Connected as ...". Semua file di root, jangan dipindah ke subfolder.
- Session WA di auth/, jangan dihapus kecuali pairing ulang. 405 = versi WA Web lama (fetchLatestWaWebVersion). 408 saat belum terdaftar = jalankan ulang. 429/rate-overlimit = hentikan, tunggu berjam-jam.
- Handler utama: src/message-handler.js, send(jid, content, replyTo). Command grup: src/groupfeatures.js (CMD_CATEGORY, command baru wajib masuk). Menu: src/menu.js.
- Owner = ALLOWED di src/config.js atau fromMe (isOwner di src/access.js). Tutup bot: src/botpause.js. Grup aktif: src/allowed-groups.json.
- src/games.js dan src/streak.js JANGAN diubah tanpa tanya. Gacha: src/gacha.js. Ekonomi Dollar ($), kurs Rp10.000 = $1, format src/money.js.
- MANCING: src/fishing.js, data src/fishing.json. JANGAN tulis/hapus saat bot jalan atau tes; tes pakai env FISHING_DATA_FILE. Key `${jid}|${sender}`, key khusus __shop, __meta, __event, akun web web|username.
- SHOP src/shop.js, AUTO FISHING src/autofish.js, batas harian reset tiap 4 jam WIB. EVENT SUKI SUKI di src/fishing.js + src/spawn.js.
- GAMBAR WA: src/inventory-card.js, src/catch-card.js. STIKER: src/media.js. !sound belum dites di WA.
- Lain: src/aura.js, src/tiktok.js, src/social.js (bin/yt-dlp), !banaudio. AUTOCLEAN src/autoclean.js limit 100 kecuali !fishauto. !update: src/changelog.json.
- !gemini <perintah> (owner): src/gemini-cmd.js, jalankan gemini-ai.sh (key di .gemini/.env, shell ditolak). Backup src/ dan game/ ke backup-gemini-<waktu>/.
- Known: handler legacy 'kick' tanpa ! masih ada. Selisih migrasi saldo ~$4 (belum diputuskan).
- Panel Standard, subdomain leon.kiospanel.my.id ke port 12255. GitHub: jangan backup otomatis.
- Backup: backup-sebelum-*/ di root. Jangan backup GitHub: auth/, game-accounts.json, game-sessions.json, tools/.

## Game web (Mancing Pixel)
- Folder game/: index.html, style.css, app.js (Mancing, Tas, Shop), world.js (Dunia, Phaser), world3d.js (3D, module), sprites.js, sw.js, vendor/. Dibaca ulang tiap request. Perubahan src/game-api.js butuh restart.
- Login HANYA akun web: /api/register, /api/login. Akun di game-accounts.json (scrypt). Sesi gsid 180 hari di game-sessions.json.
- API src/game-api.js: /api/state, /api/shop, /api/buy, /api/jimat, /api/sell, /api/cast, /api/auto(/start|/stop), /api/inventory.png, /api/name, /api/leaderboard (+/stream), /api/logout.
- Nama pemain renamePlayer()/playerName() dan papan globalLeaderboard() di src/fishing.js, belum dites end-to-end.
- FISHDEX dan PER_KG di app.js disalin dari src/fishing.js; ikan baru update manual (juga SPR_ART di sprites.js, FISH_LIST di fishing.js).
- DUNIA: peta 240x160 tile, TS 16, CH 8. Logika di world.js. world3d.js (chunk 8x8, radius 20 tile), Phaser transparan di atasnya. Hook window.MPW dan window.MPW3.on. Mode 3D belum dites di HP. Overlay malam (alpha 0.62) memang desain.
- Cache script: world.js?v=world19, world3d.js?v=w3d7. Backup terbaru: backup-sebelum-awan-3d/game/.

## APK Android
- Folder apk/: id.kiospanel.mancingpixel, label "Mancing di Kampas", WebView ke https://leon.kiospanel.my.id/. Build: `sh apk/build.sh` -> mancing-di-kampas.apk. JDK dan SDK di tools/.

## AI di bot
- !ai (owner): src/openrouter-cmd.js, OpenRouter. OPENROUTER_API_KEY dan OPENROUTER_MODEL di .env (default baidu/ernie-5.5-flash-preview:free).
- !aicode (owner): src/ai-agent.js, agen dengan tool list/read/search/edit/write (tanpa shell), maks 30 langkah. Coba FreeLLMAPI (model "auto") dulu; sekali gagal, sisa langkah pakai OpenRouter (OPENROUTER_MODEL, lalu openrouter/free). Kunci FreeLLMAPI diambil saat jalan (getFreeKey, sandi di freellmapi/.env).
- !aicode aturan: backup src/ dan game/ ke backup-aicode-<waktu>/ sebelum edit pertama. Tulis .json hanya game/*.json dan src/changelog.json. src/games.js dan src/streak.js ditolak. Cek node --check sebelum file tersimpan.
- !aicode jawaban (perbaikan): riwayat dipangkas di atas 60000 karakter (trimMessages), jawaban tanpa tool diminta ulang maks 2x, temperature 0.2, max_tokens 4000. Log per langkah: [AICODE] langkah N via <model>. Backup: backup-sebelum-aicode-perbaikan-jawaban/.

## FreeLLMAPI (freellmapi/, repo tashfeenahmed/freellmapi)
- Jalan dari index.js lewat src/freellmapi.js, listen 127.0.0.1:23852 (env FREELLMAPI_PORT). Bukan PORT panel. Dashboard hanya lokal. Bot pakai http://127.0.0.1:23852/v1.
- Akun dashboard: anzes510@gmail.com. Sandi di freellmapi/.env (FREELLMAPI_ADMIN_PASSWORD, jangan ditampilkan).
- Key provider: mistral, cohere, groq (2 key), google, cloudflare (format account_id:token).
- Chain "Coding" (profile id 2), routing priority: codestral-latest, mistral-code-latest, codestral-2508, north-mini-code-1-0, command-a-03-2025, gemini-2.5-flash. Model "auto" sering jatuh ke cohere.
- API: login POST /api/auth/login, lalu Bearer token ke /api/*. Kunci /v1: GET /api/settings/api-key.
- Peringatan config (tidak menghentikan): REQUEST_ANALYTICS_MAX_ROWS dan REQUEST_ANALYTICS_RETENTION_DAYS belum ada di freellmapi/.env.
