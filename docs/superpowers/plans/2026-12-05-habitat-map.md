# Habitat Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Memperbaiki map dan menghubungkan habitat/cuaca dengan manual serta auto fishing dunia.

**Architecture:** Modul aturan murni dipakai server untuk menentukan kandidat ikan. API memberi informasi habitat dan cuaca ke browser. Dunia yang ada diperluas tanpa mengganti renderer.

**Tech Stack:** JavaScript ESM, Node.js, HTML/CSS, Phaser yang sudah ada.

**Spec:** `docs/superpowers/specs/2026-12-05-habitat-map-design.md`

## Global Constraints
- Tetap JavaScript ESM, Node.js, HTML/CSS, Phaser dan renderer yang ada.
- Jangan mengubah `src/games.js` atau `src/streak.js`.
- Semua tes data memakai `FISHING_DATA_FILE` sementara.
- Tidak push, deploy, atau mengirim WhatsApp nyata.
- Server RAM 4096 MB, tidak menjanjikan kapasitas atau FPS sebelum pengukuran.

## Review Focus
- Habitat tidak dikenal: ditolak sebelum data berubah.
- Cuaca berganti ketika auto berjalan: tick berikutnya memakai cuaca baru.
- Pool rarity kosong: lemparan gagal tanpa ikan dari habitat lain.
- Auto ganda atau Stop berulang: satu timer dan tidak ada hadiah setelah stop selesai.
- Kontrol sentuh, resize dan reconnect: tombol tidak menutup joystick dan status sesuai server.

---

### Task 1: Aturan habitat dan cuaca
**Files:** buat `src/fishing-world.js`, `tests/fishing-world.test.js`.

**Interfaces:** `worldWeather(now = Date.now()) -> { id, nextAt, serverAt }`; `habitatPool(fishes, habitat, weather) -> fish[]`; `habitatInfo() -> object[]`.

- [ ] Tulis tes `weather_is_shared_and_changes_on_boundary`, `every_non_event_fish_has_habitat`, `tuna_never_in_lake`, `eclipse_koi_requires_rain_and_secret_pond`, `unknown_habitat_is_rejected`, `empty_rarity_pool_stays_empty`.
- [ ] Jalankan `node --test tests/fishing-world.test.js`, pastikan gagal karena modul belum tersedia.
- [ ] Implementasikan tabel lengkap habitat untuk ikan yang ada, syarat cuaca, serta bobot spesies. Pakai algoritme periode 20 menit yang sudah ada sebagai dasar.
- [ ] Jalankan tes hingga lulus. Periksa tidak ada perubahan data asli dengan `git diff --stat`.

### Task 2: Integrasi tangkapan server
**Files:** ubah `src/fishing.js`, `src/autofish.js`, `src/game-api.js`; buat `tests/fishing-world-api.test.js`.

**Interfaces:** perluas opsi `fish(key, name, { limited, habitat })`; perluas argumen terakhir `startAuto` dengan opsi konteks habitat tanpa mengubah pemanggil WA lama. Endpoint `GET /api/world` mengembalikan cuaca dan katalog habitat. `/api/cast` dan `/api/auto/start` menerima habitat opsional yang divalidasi sebelum mutasi.

- [ ] Tulis tes integrasi untuk input salah tanpa mutasi, tangkapan manual sesuai habitat, tick auto memakai cuaca terkini, pool kosong, event global, kompatibilitas pemanggil tanpa habitat, serta start/stop berulang.
- [ ] Jalankan tes dengan path data sementara dan pastikan gagal pada fitur baru.
- [ ] Implementasikan validasi, konteks auto, dan pemilihan ikan server-side. Cuaca dari request tidak dipercaya. Pertahankan mekanisme event dan perlengkapan.
- [ ] Jalankan seluruh tes, termasuk jalur lama yang tersedia. Pastikan pengujian tidak menyalakan bot WhatsApp.

### Task 3: Perbaikan map dan auto dalam dunia
**Files:** ubah `game/world.js`, `game/app.js`, `game/index.html`, `game/style.css`, dan versi cache `game/sw.js` jika dibutuhkan.

**Interfaces:** dunia mengirim ID habitat dari tile air yang dihadapi. UI auto menggunakan status server yang sudah ada dan menyertakan habitat dunia ketika mulai. Informasi habitat/cuaca dari `/api/world`.

- [ ] Buat pemeriksaan gagal untuk ID kontrol auto dunia, pemetaan lokasi air, serta pengiriman konteks habitat.
- [ ] Tambahkan akses dermaga, rambu lokasi, panel ikan setempat, cuaca dan waktu pergantian. Jangan mengubah ukuran dunia atau menutup jalan lama.
- [ ] Tambahkan Auto/Stop, hasil tangkapan di map, animasi pancing saat auto aktif, dan stop sebelum bergerak. Tangani request gagal tanpa menampilkan status palsu.
- [ ] Uji browser viewport desktop dan ponsel: login akun demo terisolasi, navigasi air, auto/stop, resize, reconnect, dan tab tersembunyi.
- [ ] Ukur frame time dan memori lokal sebelum/sesudah pada kondisi sama. Catat jika perangkat fisik atau server produksi belum diuji.

### Task 4: Penyerahan
**Files:** buat `docs/habitat-map-testing.md`.
- [ ] Catat hasil tes nyata, batas anti-cheat lokasi tahap ini, dan daftar fitur tahap berikutnya.
- [ ] Periksa diff untuk data sensitif, data pemain, dan file yang tidak terkait.
- [ ] Serahkan perubahan lokal beserta petunjuk preview. Jangan commit/push otomatis.

## Status
Rancangan dan rencana tersedia untuk diperiksa. Implementasi belum dimulai.
