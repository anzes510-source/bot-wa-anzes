# Bot WA (WhatsSound)
- Entry: index.js (MAIN_FILE), Node.js 20, ESM. Reconnect otomatis saat "Connection closed". Online = log "Connected as ...".
- Semua file di root, jangan dipindah ke subfolder. Session di auth/, jangan dihapus kecuali pairing ulang.
- LOGIN: index.js minta kode pairing ke MY_NUMBER 3 detik setelah socket dibuat (kalau auth/ belum terdaftar), tampil [PAIRING]. Logged out: pindahkan auth/ ke backup-sebelum-*/ lalu restart. Kode 515 setelah pairing normal. Kode 405 = versi WA Web lama (fetchLatestWaWebVersion).
- Handler utama: src/message-handler.js, send(jid, content, replyTo). Setelah edit cek import baris 1-30.
- Command per grup: src/groupfeatures.js (CMD_CATEGORY: admin, info, rpg, crafting, unduh, forex, games). Command baru wajib masuk CMD_CATEGORY. Menu: src/menu.js.
- Owner = ALLOWED di src/config.js atau fromMe (isOwner di src/access.js). Tutup bot: src/botpause.js. Grup aktif: src/allowed-groups.json.
- src/games.js dan src/streak.js JANGAN diubah tanpa tanya. Gacha: src/gacha.js.
- Ekonomi Dollar ($), kurs Rp10.000 = $1, format di src/money.js.
- MANCING: src/fishing.js, data src/fishing.json. JANGAN tulis/hapus saat bot jalan atau tes. Tes pakai salinan lewat env FISHING_DATA_FILE.
- Key data = `${jid}|${sender}`. Gear: {premium, legend, auto, autoBroken, bait, super, jimat, jimatUntil}.
- SHOP src/shop.js: auto $15.000, umpan $5, super $25, premium $5.000, legend $30.000, jimat $1.000. Restock 24 jam.
- AUTO FISHING src/autofish.js: startAuto(key, notify, announce, onItem, intervalMs). WA 12 detik, game web 3 detik.
- BATAS HARIAN reset tiap 4 jam WIB, 300 lemparan. Level: LEVEL_MAX 50, !level. Jual: !jualikan <nama|ID|semua|rarity> [jumlah].
- EVENT SUKI SUKI: EVENT_FISH di src/fishing.js, periode 3 jam WIB, spawn 30 menit, pengumuman src/spawn.js.
- GAMBAR WA: src/inventory-card.js (sharp, font DejaVu): !inventory, !shop, !pancing, !shopinfo, !level, !fishdex, !fishleaderboard. Pengumuman tangkapan: src/catch-card.js.
- Lain: !fishleaderboard, src/aura.js, src/tiktok.js, src/media.js, src/social.js (bin/yt-dlp), !banaudio. STIKER: foto caption !stiker. Video caption !stiker, !sound, atau !ASticker. AUTOCLEAN src/autoclean.js LIMIT 100, grup CLEAN_GROUP, kecuali !fishauto. !hapussemuapesan (owner). !update: kirim entri atas src/changelog.json, tanpa restart.
- Known: !ping membalas "kontol". Handler legacy 'kick' tanpa ! masih ada. Leaderboard menampilkan ID LID mentah. Migrasi saldo selisih ~$4.
- Belum dites di WhatsApp: Suki Suki, batas 4 jam, Umpan Super, Legendaris, !shop, !buy, !use jimat, !fishauto, !fishstop, pancing patah, Epic, autoclean 100, aura, TikTok, !update, !level, stiker, !jualikan jumlah, !gamelogin.
- Perubahan Suki Suki, !jualikan jumlah, shop dan Auto game web belum aktif di bot yang jalan: perlu restart (menunggu persetujuan).
- Panel Standard, subdomain leon.kiospanel.my.id ke port 12255. Backup sebelum perubahan: backup-sebelum-*/.

## Game web (Mancing Pixel)
- Folder game/: index.html (struktur 4 layar: mancing, shop, tas, profil + navigasi bawah .tabbar), style.css, app.js. Dibaca ulang tiap request, perubahan HTML/CSS/JS tanpa restart. Perubahan src/game-api.js butuh restart.
- API src/game-api.js: startGameApi di index.js, port PORT/SERVER_PORT/12255. Login !gamelogin di grup, kode 6 digit via DM (5 menit), sesi cookie gsid 24 jam. Tanpa login 401.
- Endpoint: /api/state, /api/shop, /api/buy, /api/jimat, /api/sell, /api/cast, /api/auto, /api/auto/start, /api/auto/stop, /api/inventory.png (kartu tas, #invImg). /api/shop.png tidak dipakai UI.
- app.js: go(name) pindah layar (.screen[data-screen], .tab[data-tab]). setBind(key) isi [data-bind]. [data-k] buka detail (openStat). Gambar pixel: gridSvg, paintGrid, fishCell (ikan loncat, logo, ikon), heroCell (avatar), ITEM_ART (item shop), ICONS (ikon bar bawah). Ikan loncat untuk Legendary ke atas (BIG_RARITY, jumpFish, drawJumpers).
- Musik: sfxBus, unlockAudio, drawEq dari analyser (#eq).
- Backup: backup-sebelum-redesign-rpg/ (index.html lama berisi logika inline), backup-sebelum-art-pixel/.
- Redesign RPG sudah dipasang dan lolos cek sintaks, HTTP 200, dan semua id cocok. Belum dites di browser.
