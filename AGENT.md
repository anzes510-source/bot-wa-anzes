# Bot WA (WhatsSound) + Game Mancing Pixel
- Entry: index.js, Node.js 20, ESM. Online = log "Connected as ...". Semua file di root, jangan dipindah ke subfolder.
- Session WA di auth/, jangan dihapus kecuali pairing ulang. 405 = versi WA Web lama. 408 saat belum terdaftar = jalankan ulang. 429/rate-overlimit = hentikan, tunggu berjam-jam.
- Handler utama: src/message-handler.js. Command grup: src/groupfeatures.js (command baru wajib masuk CMD_CATEGORY). Menu: src/menu.js.
- Owner = ALLOWED di src/config.js atau fromMe (src/access.js). Tutup bot: src/botpause.js. Grup aktif: src/allowed-groups.json.
- src/games.js dan src/streak.js JANGAN diubah tanpa tanya. Ekonomi Dollar ($), kurs Rp10.000 = $1, format src/money.js.
- MANCING: src/fishing.js, data src/fishing.json. JANGAN tulis/hapus saat bot jalan atau tes; tes pakai env FISHING_DATA_FILE.
- Lain: src/shop.js, src/autofish.js, src/gacha.js, src/media.js (stiker), src/inventory-card.js dan src/catch-card.js (gambar WA), src/autoclean.js (limit 100 kecuali !fishauto), src/changelog.json (!update).
- Known: handler legacy 'kick' tanpa ! masih ada. Selisih migrasi saldo ~$4 (belum diputuskan).
- Panel Standard, subdomain leon.kiospanel.my.id ke port 12255. GitHub: jangan backup otomatis.
- Backup: backup-sebelum-*/ di root. Jangan backup GitHub: auth/, game-accounts.json, game-sessions.json, tools/.
## Game web (Mancing Pixel)
- AKSI saat dialog di baris terakhir menjalankan choices[0]. Belum diubah, perlu persetujuan.
## APK Android
- Folder apk/: id.kiospanel.mancingpixel, label "Mancing di Kampas", WebView ke https://leon.kiospanel.my.id/. Build: `sh apk/build.sh`. JDK dan SDK di tools/.
## AI di bot
- !ai (owner): src/openrouter-cmd.js, OpenRouter. Kunci dan model di .env (OPENROUTER_API_KEY, OPENROUTER_MODEL).
- !aicode (owner): src/ai-agent.js, agen tanpa shell, maks 30 langkah. Coba FreeLLMAPI (model "auto") dulu, lalu OpenRouter. Backup src/ dan game/ ke backup-aicode-<waktu>/ sebelum edit. games.js dan streak.js ditolak. Log: [AICODE] langkah N.
- !gemini (owner): src/gemini-cmd.js, jalankan gemini-ai.sh (key di .gemini/.env, shell ditolak).
## FreeLLMAPI (freellmapi/)
- Jalan dari index.js lewat src/freellmapi.js, listen 127.0.0.1:23852 (bukan PORT panel). Bot pakai http://127.0.0.1:23852/v1.
- Sandi dashboard di freellmapi/.env, jangan ditampilkan. Key provider: mistral, cohere, groq, google, cloudflare.
- Model "auto" sering jatuh ke cohere. Peringatan config REQUEST_ANALYTICS_* belum ada di freellmapi/.env (tidak menghentikan).
- Pencapaian (8 badge): ACHIEVEMENTS dan renderAch() di game/app.js, dihitung dari /api/state di sisi klien. Panel #achList di layar Fishdex (index.html). Tidak disimpan di server. Belum dites di HP.
- Tampilan dirapikan (kartu flat, border tipis 1px, tanpa bayangan kaku). Cache sekarang style.css?v=revamp4. Backup: backup-sebelum-tampilan-rapi/game/.
- Anti spoiler: src/antispoiler.js (data src/antispoiler.json, per grup). Perintah !spoiler on/off/tambah/hapus/daftar (admin grup/owner, kategori admin). Pesan member yang memuat kata spoiler dihapus di message-handler.js (blok AUTO DELETE SPOILER). Daftar bawaan (DEFAULT_WORDS, sekitar 1150 frasa:
- !hapus10 (admin grup/owner): hapus 10 pesan terakhir yang tercatat sejak bot jalan (rememberRecent, maks 30 per grup). Bot harus jadi admin grup agar bisa hapus pesan. Backup: backup-sebelum-antispoiler/.
- !igf <link post IG> (kategori unduh): ambil foto post Instagram lewat thumbnail yt-dlp (downloadInstagramPhoto di src/social.js). yt-dlp tidak mengunduh foto, carousel hanya 1 gambar. Backup: backup-sebelum-igfoto/src/. Belum dites di WhatsApp.
- Anti spoiler: tambahan 'abu' dan 'meledak' ada di BASE_WORDS (src/antispoiler.js). Backup: backup-sebelum-abu/.
- Mute: src/muted-members.json per grup, !lock/!unlock bisa pakai nomor (tanpa mention). Nomor +62 813-1748-6721 sudah dimasukkan manual ke grup 120363042296661419@g.us.
