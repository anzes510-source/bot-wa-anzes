# Bot WA (WhatsSound) + Game Mancing Pixel
- Entry: index.js (MAIN_FILE), Node.js 20, ESM. Reconnect otomatis saat "Connection closed". Online = log "Connected as ...".
- Semua file di root, jangan dipindah ke subfolder. Session di auth/, jangan dihapus kecuali pairing ulang.
- LOGIN WA: kode pairing ke MY_NUMBER 3 detik setelah socket dibuat (kalau auth/ belum terdaftar), tampil [PAIRING]. Kode cepat kedaluwarsa: pindahkan auth/ ke backup-sebelum-*/ lalu restart. 515 setelah pairing normal. 405 = versi WA Web lama (fetchLatestWaWebVersion). 408 saat belum terdaftar = jalankan ulang. Kode diminta sekali per run (pairingAsked).
- Handler utama: src/message-handler.js, send(jid, content, replyTo). Gate kategori grup baris 244-254.
- Command per grup: src/groupfeatures.js (CMD_CATEGORY). Command baru wajib masuk CMD_CATEGORY. Menu: src/menu.js.
- Owner = ALLOWED di src/config.js atau fromMe (isOwner di src/access.js). Tutup bot: src/botpause.js. Grup aktif: src/allowed-groups.json.
- src/games.js dan src/streak.js JANGAN diubah tanpa tanya. Gacha: src/gacha.js. Ekonomi Dollar ($), kurs Rp10.000 = $1, format src/money.js.
- MANCING: src/fishing.js, data src/fishing.json. JANGAN tulis/hapus saat bot jalan atau tes. Tes pakai salinan lewat env FISHING_DATA_FILE. Key `${jid}|${sender}`, key khusus __shop, __meta, __event, akun web web|username.
- SHOP src/shop.js, AUTO FISHING src/autofish.js. BATAS HARIAN reset tiap 4 jam WIB. EVENT SUKI SUKI di src/fishing.js + src/spawn.js.
- GAMBAR WA: src/inventory-card.js, src/catch-card.js. STIKER: src/media.js. !sound belum dites di WA.
- Lain: src/aura.js, src/tiktok.js, src/social.js (bin/yt-dlp), !banaudio. AUTOCLEAN src/autoclean.js LIMIT 100, kecuali !fishauto. !update: src/changelog.json.
- Known: handler legacy 'kick' tanpa ! masih ada. Selisih migrasi saldo ~$4 (belum diputuskan).
- Panel Standard, subdomain leon.kiospanel.my.id ke port 12255. GitHub: jangan backup otomatis.
- Backup: backup-sebelum-*/ di root. Jangan backup GitHub: auth/, game-accounts.json, game-sessions.json, tools/.

## Game web (Mancing Pixel)
- Folder game/: index.html, style.css, app.js (tab Mancing, Tas, Shop), world.js (tab Dunia, Phaser), world3d.js (tanah dan objek 3D, module), sprites.js, sw.js, vendor/phaser.min.js, vendor/three.module.js (r160). Dibaca ulang tiap request. Perubahan src/game-api.js butuh restart.
- Login HANYA akun web: /api/register, /api/login. Akun di game-accounts.json (scrypt). Sesi gsid 180 hari, di game-sessions.json.
- API src/game-api.js: /api/state, /api/shop, /api/buy, /api/jimat, /api/sell, /api/cast, /api/auto(/start|/stop), /api/inventory.png, /api/name, /api/leaderboard (+/stream), /api/logout.
- NAMA PEMAIN: Pengaturan (#nameIn), renamePlayer()/playerName() di src/fishing.js. Belum dites end-to-end.
- Papan peringkat: globalLeaderboard() di src/fishing.js. FISHDEX dan PER_KG di app.js disalin dari src/fishing.js; ikan baru update manual (juga SPR_ART di sprites.js, FISH_LIST di fishing.js).
- DUNIA: peta 240x160 tile, TS 16, CH 8. world.js berisi logika, HUD, peta kecil, memancing (startCast/endCast ke /api/cast), siang malam, dan NPC/hewan 2D. Kalau WebGL ada, world3d.js menggambar tanah dan objek voxel (chunk 8x8, radius 20 tile) dan Phaser jadi transparan di atasnya. Hook: window.MPW (dari world.js), window.MPW3.on (true saat 3D aktif). Saat 3D aktif, gambar 2D tanah dilewati.
- Mode 3D BELUM dites di browser atau HP. Belum ada di 3D: sinar pancing, kilau air, kabut, lampu malam, dekorasi kecil (deco).
- Zona dan tile: lihat gen() di world.js. Jalan utama y=79-80. NPC berjadwal: NPC_DEF di gen(), updateNpcs ikut jam WIB. Hewan: spawn() mode 0 darat, 1 air, 2 terbang.
- Backup: backup-sebelum-dunia-hidup-v6/game/ (sebelum 3D), backup-sebelum-jitter/game/ (v5).

## APK Android
- Folder apk/: package id.kiospanel.mancingpixel, label "Mancing di Kampas", WebView ke https://leon.kiospanel.my.id/.
- Build: `sh apk/build.sh` -> mancing-di-kampas.apk di root. JDK dan SDK di tools/.
- Fix layar gelap (dunia): warna latar kamera Phaser (#2f6fb5) menutupi dunia 3D. Di world.js update() sekarang alpha latar kamera dibuat 0 saat window.MPW3.on. Backup: backup-sebelum-fix-layar-gelap/game/ (world.js, index.html). Cache script: world.js?v=world14.
- Overlay malam (darkAt, DARK_KEY di world.js) sampai alpha 0.62 memang desain siang malam WIB, bukan bug.
- Kamera 3D (world3d.js frame) sekarang lurus: cam.position (tx, 15, tz+11), bukan serong, supaya tombol kiri/kanan sejajar dengan layar. Backup sebelumnya: backup-sebelum-fix-gerak/game/. Versi script world3d.js?v=w3d2.
- Dunia 3D (world3d.js) sekarang punya bayangan, kabut, air bergelombang, rumput dan bunga kecil, dan figure karakter dengan kaki dan lengan berayun. Script v=w3d3. Backup sebelumnya: backup-sebelum-detail-3d/game/world3d.js. Belum dites di browser/HP.
- Awan 3D (w3d7, world18): saat MPW3 aktif, bercak awan 2D di drawUiLayer dilewati. Bayangan awan 3D (makeClouds/updateClouds di world3d.js) berjalan di dunia saat berawan/hujan, opacity 0.1/0.16. Hook baru: window.MPW.WX (cuaca). Backup: backup-sebelum-awan-3d/game/.
