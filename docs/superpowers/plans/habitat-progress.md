# SDD ledger — plan: docs/superpowers/plans/2026-12-05-habitat-map.md

Ruling: Kerjakan pada clone baru dengan branch feat/habitat-map, bukan worktree tambahan — tidak ada pekerjaan produk lokal sebelumnya — perubahan tetap terisolasi dari server dan checkout Windows.
Ruling: Tidak commit otomatis sesuai rencana penyerahan — reviewer memeriksa diff working tree termasuk berkas baru.
Pre-flight: Task 1 menghasilkan habitatPool/worldWeather, Task 2 mengonsumsinya. Task 2 memberi /api/world dan konteks auto, Task 3 mengonsumsinya.

- [x] Task 1: aturan habitat/cuaca. Tes awal gagal modul belum ada, kemudian 5/5 lulus.
- [x] Task 2: API dan auto server. Empat tes awal gagal pada fitur belum ada, kemudian integrasi lulus.
- [x] Task 3: map dan kontrol dunia. Tes mapping/kontrol awal gagal, kemudian lulus. Browser manual/auto/gerak/panel diperiksa.
- [x] Task 4: preview loopback lokal, viewport 320/390/768/1440 dan dokumentasi.

Ruling: Lengkapi vendor Phaser 3.90.0 dan Three r160 beserta lisensinya — HTML lama merujuk berkas yang tidak ada di clone, menghasilkan 404 dan dunia tidak jalan — menambah sekitar 2,4 MB aset.
Ruling: Grafis 2D menjadi bawaan dan 3D tetap pilihan — headless 3D terukur sekitar 566 ms per frame, 2D sekitar 39 ms pada sampel awal — visual awal berbeda dari 3D, hasil bukan benchmark HP fisik.
Ruling: Auto tetap berjalan pada habitat awal saat berganti tab; gerak karakter menghentikannya — mempertahankan perilaku auto server lama dan syarat user — menutup browser tidak otomatis menghentikan timer hingga batas/peralatan/restart.
Ruling: Preview memakai akun demo khusus tanpa sandi pada host 127.0.0.1, data di .local-demo — tidak menghubungkan WhatsApp atau data asli — jangan expose preview dengan reverse proxy/tunnel.
Final review: reviewer terpisah ses_db9c60dbfffexXIUTxT7MXpXfd menemukan dua race Important.
Final: fixed Stop paralel dan restart saat draining — tes Stop paralel RED→GREEN.
Final: fixed respons poll lama setelah Start/Stop — tes generation dan urutan respons RED→GREEN.
Final suite: node --test tests/*.test.js → 20/20 lulus, syntax check app/autofish lulus.
Tidak ada minor yang ditunda dari reviewer. Implementasi multiplayer dan stiker adalah tahap lain, belum dikerjakan.
