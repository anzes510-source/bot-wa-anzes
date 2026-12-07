# Dunia memancing: map, habitat, dan cuaca

## Tujuan
Memperbaiki tab Dunia terlebih dahulu: lokasi memancing terasa berbeda, cuaca mengubah ikan yang tersedia, dan auto fishing dapat dipakai tanpa meninggalkan map.

## Batasan
- Tetap JavaScript ESM, Node.js, HTML/CSS, Phaser dan renderer yang ada.
- Jangan mengubah `src/games.js` atau `src/streak.js`.
- Jangan memakai atau menulis data pemain asli dalam pengujian. Gunakan `FISHING_DATA_FILE` sementara.
- Jangan push, deploy, login WhatsApp, atau mengirim pesan nyata tanpa izin.
- Server sasaran RAM 4096 MB. Kapasitas 30 pemain bersamaan adalah target pengujian tahap multiplayer, bukan jaminan.
- Tidak menyalin aset Fish It. Tidak melatih model atau menambah renderer berat.

## Pendekatan
1. Memperluas map yang ada, mempertahankan cache chunk dan kontrol sentuh. Pilihan yang direkomendasikan karena bangunan, hewan, NPC, serta dua renderer sudah tersedia.
2. Membangun ulang dunia 3D. Tidak dipilih untuk tahap ini karena memperbesar pekerjaan dan risiko kompatibilitas perangkat.

## Lingkup tahap pertama
### Peta
Pertahankan koordinat dan progres lama. Perjelas empat tujuan: Danau Tenang, Sungai Jernih, Pantai, Kolam Rahasia. Tambahkan dermaga yang bisa dicapai, jalur dari desa, papan nama, serta panel habitat dan petunjuk ikan. Air terjun dimasukkan ke habitat sungai dengan penamaan yang jelas.

Tambahan bangunan atau dekorasi tidak boleh menutup jalur, pintu, dermaga, maupun akses air. Hewan yang sudah ada dipertahankan. Jangan menambah jumlah hewan tanpa mengukur dampaknya.

### Aturan ikan
Keputusan perancangan:
- Danau: ikan air tawar, misalnya Nila, Gurame, Mujair dan Koi.
- Sungai: Lele, Patin, Wader dan Belut.
- Pantai: Tuna, Kakap Merah, Baronang dan ikan laut besar.
- Kolam Rahasia: ikan fantasi pilihan, termasuk Eclipse Koi.
- Seluruh ikan non-event harus mempunyai habitat eksplisit. Tidak ada fallback ke seluruh ikan.
- Rarity tetap diundi dari tabel lama. Jika hasil rarity tidak mempunyai kandidat yang tersedia pada habitat/cuaca itu, lemparan gagal, bukan otomatis menjadi ikan umum.
- Cuaca menjadi syarat beberapa spesies dan pengali bobot relatif spesies lain. Probabilitas aktual harus dijelaskan sebagai rancangan game, bukan angka dari Fish It.
- Event Suki Suki tetap mengikuti batas klaim global yang ada dan didokumentasikan sebagai pengecualian event.
- Aturan WhatsApp lama tidak berubah tanpa konteks dunia.

### Cuaca
Server menentukan cuaca bersama setiap 20 menit. Tahap awal memakai tiga cuaca yang renderer sudah kenal: cerah, berawan, hujan. Browser menerima waktu server dan waktu pergantian agar jam perangkat tidak menentukan peluang.

Contoh aturan yang diusulkan: Lele lebih berbobot ketika hujan, Tuna lebih berbobot ketika cerah, Eclipse Koi hanya tersedia ketika hujan di Kolam Rahasia. Daftar habitat lengkap tampil di panel informasi.

### Auto fishing di map
Tombol Auto/Stop tersedia pada tab Dunia. Pemain menghadap air ketika memulai, menggunakan perlengkapan Auto yang sudah ada. Server menyimpan konteks perairan dan menghitung ulang cuaca pada setiap tick.

Auto tidak mengabaikan cooldown, batas lemparan, umpan, atau pancing patah. Hasil ditampilkan di map dan masuk tas lewat fungsi yang sama dengan manual. Berpindah tempat menghentikan auto dunia terlebih dahulu. Keluar tab tidak boleh diam-diam mengganti habitat. Status dipulihkan dari server setelah reconnect.

### Validasi dan keamanan
Input habitat salah ditolak sebelum cooldown, umpan, atau koleksi berubah. Browser tidak boleh mengirim cuaca maupun nama hadiah sebagai keputusan server.

Pembatasan penting: validasi habitat saja belum membuktikan posisi pemain. Sampai posisi dan gerak divalidasi oleh server pada tahap multiplayer, fitur ini tidak boleh diklaim sebagai anti-cheat lokasi.

## Tahap berikutnya
Multiplayer posisi bersama, chat/emote, validasi gerak, dan uji beban. Setelah itu telusuri jalur stiker yang memberikan tautan dan ukur konversi serta pengiriman WhatsApp. Mancing dengan tantangan tarik server-side juga tahap terpisah, karena kode sekarang memberikan hadiah sebelum animasi tarik selesai.

## Kriteria penerimaan
Aturan habitat dan cuaca berlaku sama untuk manual dan auto dunia. Ikan laut tidak muncul di danau. UI Dunia dapat memulai dan menghentikan auto, menunjukkan cuaca dan habitat, serta tetap dapat dipakai lewat sentuhan dan keyboard. Semua tes memakai data terisolasi. Pengujian browser dilakukan pada viewport ponsel dan desktop. FPS, memori dan batas kapasitas dilaporkan berdasarkan pengukuran, tidak dijanjikan sebelum diuji.
