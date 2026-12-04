# Bot WA (WhatsSound)
- Entry: index.js (MAIN_FILE), Node.js 20, ESM. Reconnect otomatis saat "Connection closed". Online = log "Connected as ...".
- Semua file di root, jangan dipindah ke subfolder. Session di auth/, jangan dihapus kecuali pairing ulang.
- LOGIN WA: index.js minta kode pairing ke MY_NUMBER 3 detik setelah socket dibuat (kalau auth/ belum terdaftar), tampil [PAIRING]. Kode cepat kedaluwarsa: pindahkan auth/ ke backup-sebelum-*/ lalu restart. Kode 515 setelah pairing normal. Kode 405 = versi WA Web lama (fetchLatestWaWebVersion).
- Handler utama: src/message-handler.js, send(jid, content, replyTo). Gate kategori grup di baris 244-254.
- Command per grup: src/groupfeatures.js (CMD_CATEGORY: admin, info, rpg, crafting, unduh, forex, games). Command baru wajib masuk CMD_CATEGORY. Menu: src/menu.js.
- Owner = ALLOWED di src/config.js atau fromMe (isOwner di src/access.js). Tutup bot: src/botpause.js. Grup aktif: src/allowed-groups.json.
- src/games.js dan src/streak.js JANGAN diubah tanpa tanya. Gacha: src/gacha.js. Ekonomi Dollar ($), kurs Rp10.000 = $1, format di src/money.js.
- MANCING: src/fishing.js, data src/fishing.json. JANGAN tulis/hapus saat bot jalan atau tes. Tes pakai salinan lewat env FISHING_DATA_FILE. Key data = `${jid}|${sender}`.
- SHOP src/shop.js, AUTO FISHING src/autofish.js. BATAS HARIAN reset tiap 4 jam WIB. EVENT SUKI SUKI di src/fishing.js + src/spawn.js.
- GAMBAR WA: src/inventory-card.js (sharp, font DejaVu), pengumuman tangkapan src/catch-card.js.
- STIKER: src/media.js. Batas stiker animasi WA ~500 KB. Stiker video wajib flag isAnimated (message-handler.js isAnimatedWebp). Backup: backup-sebelum-stiker/, backup-sebelum-isanimated/, backup-sebelum-sound-fix/, backup-sebelum-audio-terpisah/. !sound belum dites di WA.
- Lain: src/aura.js, src/tiktok.js, src/social.js (bin/yt-dlp), !banaudio. AUTOCLEAN src/autoclean.js LIMIT 100, grup CLEAN_GROUP, kecuali !fishauto. !update: kirim entri atas src/changelog.json.
- Known: handler legacy 'kick' tanpa ! masih ada. Migrasi saldo selisih ~$4 (belum diputuskan pengguna). !ping membalas "pong".
- Panel Standard, subdomain leon.kiospanel.my.id ke port 12255. GitHub: jangan backup otomatis.

## Game web (Mancing Pixel)
- Folder game/ (index.html, style.css, app.js, world.js, sprites.js, sw.js, manifest.json). Dibaca ulang tiap request. Perubahan src/game-api.js butuh restart.
- Login game HANYA lewat !gamelogin di grup: kode 6 digit via DM (5 menit), sesi cookie gsid 24 jam. Tanpa login 401.
- API src/game-api.js: /api/state, /api/shop, /api/buy, /api/jimat, /api/sell, /api/cast, /api/auto(/start|/stop), /api/inventory.png, /api/leaderboard (+/stream SSE), /api/logout.
- Papan peringkat: src/fishing.js globalLeaderboard(). FISHDEX dan PER_KG di app.js disalin dari src/fishing.js; ikan baru harus diupdate manual (juga SPR_ART di sprites.js, FISH_LIST di fishing.js).
- TAB DUNIA v2 (open world): game/world.js ditulis ulang. Peta 120x80 tile, TS 16, viewport 400x225 (canvas #worldCv, CSS aspect 16/9). Peta dari seed tetap di gen().
- Zona: Padang Rumput, Desa Tepi Danau, Danau Tenang, Sungai Jernih (jembatan y 49-50), Pantai (x>=96, laut x>=104, dermaga x 102-110), Hutan Pinus, Hutan Tua, Kolam Rahasia (batu dipecah lalu masuk).
- Memancing di dunia: startCast() memanggil /api/cast, animasi fly-wait-bite-reel, endCast() menampilkan hasil. Tombol AKSI, Spasi, atau E.
- Siang malam (darkAt, jam WIB), cuaca per 20 menit (cerah/berawan/hujan), kunang-kunang malam, NPC berjalan (Pak Ruli, Bu Sari, Kiki, Pak Dodo, Kakek Tono). Toko Ikan masuk ke tab Shop.
- Posisi pemain di localStorage mp-world. Style di style.css bagian "tab Dunia" dan media landscape.
- Backup sebelum rombakan: backup-sebelum-rombak-open-world/ (game/ dan src/game-api.js). Belum dites di browser atau HP landscape (baru cek syntax dan HTTP 200).

## APK Android
- Folder apk/: package id.kiospanel.mancingpixel, label "Mancing di Kampas", WebView ke https://leon.kiospanel.my.id/.
- Build: `sh apk/build.sh` -> mancing-di-kampas.apk di root. JDK dan SDK di tools/ (jangan di-backup GitHub).
- Backup: backup-sebelum-*/ di root.
- Pairing: index.js sekarang minta kode HANYA sekali per run (flag pairingAsked). Kode 408 saat belum terdaftar = app berhenti loop, jalankan ulang untuk kode baru. Sebelumnya setiap reconnect minta kode baru sampai logout.
- Sesi lama yang logout dipindah ke backup-sebelum-logout-*/ dan backup-sebelum-pairing-gagal-*/ (jangan dihapus).
- LOGIN GAME TAHAN LAMA: sesi gsid berlaku 180 hari (SESSION_MS di src/game-api.js), disimpan di game-sessions.json (diabaikan GitHub, jangan dibackup). Backup: backup-sebelum-login-tahan-lama/. Logout menghapus sesi dari file.
- LOGIN WEB AKUN: daftar/masuk pakai username + sandi (/api/register, /api/login dengan username). Akun di game-accounts.json (scrypt, gitignore + abaikan GitHub). Key pemain web = web|username, terpisah dari data WA (src/fishing.json tidak disentuh). Kode !gamelogin masih berfungsi untuk pemain WA (/api/login dengan code). Backup: backup-sebelum-akun-sandi/.
