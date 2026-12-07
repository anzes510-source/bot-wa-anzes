# Dunia Mancing Pixel

Semua kegiatan ikan sekarang terjadi di dalam **Dunia**: mancing, toko, tas, fishdex, dan peta. Tab Mancing dan Shop sudah dihapus dari antarmuka.

## Menjalankan
```bash
cd /home/ikandilinux/Unduhan/bot-wa-anzes
npm install --ignore-scripts
node preview-local.js
```

Buka http://127.0.0.1:12256. Preview otomatis masuk sebagai Pemancing Demo tanpa sandi. Data hanya di `.local-demo/` (diabaikan Git). Preview hanya mendengarkan loopback dan tidak memulai bot WhatsApp. Jangan diekspos lewat tunnel. Mode produksi tetap `node index.js`.

## Yang berubah

### Peta dan navigasi
- Ukuran peta bisa dipilih di **Atur**: Kecil, Sedang, Besar. Pilihan disimpan di `localStorage` (`mp-map`) dan halaman dimuat ulang. Posisi desa, danau, sungai, pantai, dan kolam rahasia ikut digeser tanpa mengubah ukuran bangunan.
- **Peta & Ikan** menampilkan 4 habitat. Tombol **Tandai tujuan** memasang penanda merah di peta kecil dan menampilkan arah serta jarak di indikator cuaca kanan atas (tetap terlihat di ponsel).
- NPC juga bisa menunjukkan arah toko lewat pilihan dialog.

### Toko di dalam Dunia
- Hadap pintu rumah paling kiri di jalan utama, tekan **AKSI**. Panel toko muncul langsung di atas dunia, berisi 6 barang, stok, restock, dan jimat.
- Harga **Auto Fishing 3.000**. Akun demo punya 1.000.000 koin dan diisi ulang setiap preview dijalankan.
- Tidak ada lagi layar Shop terpisah.

### Aset
- 2D memakai tileset **Kenney Tiny Town** dan **Tiny Farm** (CC0): rumput, tanah, jalan, rumah, jendela, pintu, atap, pagar, tambak, dan ayam. Bila gambar gagal dimuat, gambar prosedural lama tetap dipakai.
- 3D tetap gaya voxel dengan pohon pinus bertingkat, pohon buah, birch, semak, rumah beratap, dan karakter blok. Pilihan **Grafis: 3D** ada di bar atas, bawaan Ringan.
- Backsound baru: `game/assets/audio/backsound.mp3` (2 menit 59 detik), loop, lewat AudioContext yang sama dengan efek suara.

### NPC
- 5 penduduk dengan jadwal pagi, siang, sore, petang, malam. Mereka berjalan ke titik kegiatan, diam sejenak, bersuara sesuai cuaca.
- **Malam hari tiap warga pulang** ke depan pintu rumahnya masing-masing, berdiri tenang dengan gelembung "z" sesekali; lampu pintu menyala otomatis saat gelap.
- Tekan **AKSI** di dekat NPC: sapaan mengikuti jam dan cuaca, lalu muncul pilihan **Tandai toko**, **Info mancing**, dan **Sampai jumpa**. Info mancing memakai data habitat dan cuaca dari server, bukan tebakan klien.
- **Tanya bebas (AI hibrida)**: bila server punya `OPENROUTER_API_KEY` atau `GEMINI_API_KEY`/`GOOGLE_API_KEY`, muncul pilihan **Tanya bebas** untuk bertanya apa saja ke warga. Tanpa key, pilihan itu tidak muncul dan semua dialog tetap jalan dari aturan lokal. Batas 10 pesan per menit per akun, jeda 1,5 detik.

### Multiplayer
- Satu dunia untuk semua yang buka halaman game: posisi disiarkan lewat WebSocket `ws(s)://host/ws` di server yang sama (8x per detik, hanya posisi dan nama, bukan data akun).
- Pemain lain digambar dengan warna tubuh berbeda + nama di atas kepala (2D dan 3D), titik biru muda di peta kecil, dan badge **Pemain: N** di kanan atas.
- Posisi dikirim ternormalisasi 0..1 sehingga pemain dengan ukuran peta berbeda (Kecil/Sedang/Besar) tetap selaras; berganti tab tidak mengirim posisi; koneksi terputus dicoba ulang otomatis.
- Batas 24 pemain (ubah lewat `MP_MAX_PLAYERS`), koneksi tanpa sesi ditolak 401, flood ditutup 1008, situs lain tidak bisa memakai cookie (cek Origin).
- Posisi karakter tidak memengaruhi hasil ikan; habitat dan tangkapan tetap divalidasi server per akun.

### Kontrol
- AKSI default di kanan bawah, joystick di kiri bawah. Ukuran dan posisi keduanya bisa diubah di **Atur** (termasuk tombol Aksi kiri-kanan dan bawah-atas).
- Di ponsel, baris tombol atas bisa digeser mendatar supaya tidak menutupi layar.

## Pengujian 6 Desember 2026
- `node --test tests/*.test.js`: 39/39 lulus. Tambahan baru: 5 uji hub multiplayer server (dua pemain saling lihat, clamp koordinat, flood ditutup, tanpa sesi 401, leave diumumkan, roster nama), 4 uji klien `game/mp.js` di vm (snapshot, nama, kirim posisi normalisasi, tab tersembunyi), 7 uji `src/npc-ai.js` + route (sanitize, persona, noai, OpenRouter mock, upstream gagal, 503/400/429, flag `/api/world`).
- Multiplayer uji dua klien nyata: pemain kedua via klien ws Node (login demo) + browser. Keduanya saling melihat, nama **Pemancing Demo** tampil, badge **Pemain: 2**, titik biru di peta kecil, terlihat di 2D dan 3D. Pemain keluar → terhapus otomatis, koneksi putus menyambung ulang sendiri, dan koneksi setengah-hidup (bisu >5 detik) ditutup + dicoba ulang otomatis.
- **Tanya bebas** diuji dua arah: tanpa key pilihan tersembunyi; dengan `OPENROUTER_API_KEY` tiruan pilihan muncul, kirim pertanyaan → upstream menolak → pesan cadangan rapi tanpa crash (`docs/npc-ask.png`). Dengan key asli, balasan datang dari LLM.
- Toko kini tampak seperti stand UMKM: awanin merah-putih, papan nama, tiang, dan meja di depan pintu (`docs/shop-stand.png`).
- Minimap diperbesar: 84 px di ponsel, 104 px di desktop, memantau pemain, warga, pemain lain, dan tujuan GPS (`docs/mp-mobile.png`, `docs/mp-duo.png`).
- Proses preview terukur ±79 MB RSS dengan multiplayer aktif — aman untuk server 4 GB.
- Screenshot: `mp-duo.png` (dua pemain 2D), `mp-3d.png` (dua pemain 3D), `mp-mobile.png` (ponsel), `shop-stand.png`, `npc-ask.png`.

## Batasan
- Angka FPS headless bukan benchmark ponsel. Mode 3D jauh lebih berat daripada 2D; tetap opt-in. Belum diuji di Android/iOS fisik atau server 4 GB yang benar-benar dipakai bersama; batas 24 pemain dihitung dari ukuran payload (±1 KB/s per klien), bukan uji beban nyata.
- Multiplayer hanya menampilkan posisi; NPC tidak disinkronkan antar klien (masing-masing menghitung jadwal yang sama dari jam + cuaca server, jadi kira-kira selaras). Tidak ada chat antar pemain.
- Posisi pemain tidak divalidasi server; bisa saja pemain lain terlihat berdiri di air jika peta berbeda ukuran. Hasil ikan tetap ditentukan server per akun.
- Pulang malam NPC diuji lewat logika kode, belum diamati visual langsung saat jam malam WIB.
- **Tanya bebas** memerlukan `OPENROUTER_API_KEY` atau `GEMINI_API_KEY` di `.env` server; tanpa itu fitur AI tidak aktif dan dialog memakai jawaban scripted.
- Auto tetap berjalan di habitat awal setelah tab ditutup, sampai dihentikan, batas habis, pancing patah, atau proses restart.
- Aset 3D belum memakai model GLB; masih voxel prosedural.
- Tidak mengubah `src/games.js`, `src/streak.js`, atau data pemain asli. Tidak commit/push.

## Sumber aset
- Kenney Tiny Town & Tiny Farm, CC0, disalin ke `game/assets/`.
- Phaser 3.90.0 dan three r160 ada di `game/vendor/`, lisensi disertakan.
- Backsound dari berkas pengguna `WhatsApp Audio 2026-12-05 at 21.17.16.mpeg`.
