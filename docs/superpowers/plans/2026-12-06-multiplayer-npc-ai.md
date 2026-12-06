# Multiplayer + NPC Hybrid AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pemain bisa melihat satu sama lain secara realtime di Dunia (WebSocket), dan NPC memakai Behavior Engine offline dengan opsi tanya-bebas via LLM bila ada API key.

**Architecture:** Server game-api yang sama menyediakan upgrade WebSocket `/ws` (paket `ws` 8.23.0 sudah ada di node_modules via Baileys). Posisi dikirim dinormalisasi 0..1 sehingga peta Kecil/Sedang/Besar (mapK) tetap kompatibel antar pemain. Klien merender pemain lain dengan smoothing di world.js (2D) dan world3d.js. NPC: rumah malam + bubble + dialog; `/api/npc/chat` meneruskan pertanyaan ke OpenRouter/Gemini hanya bila API key ada, kalau tidak klien memakai jawaban scripted.

**Tech Stack:** Node ESM, `ws`, vanilla JS klien (script klasik, bukan modul, untuk game/*.js), Phaser CANVAS, three r160.

**Spec:** permintaan user 6 Des 2026: "ya 1 dan pastikan dapet bermain multi player" (Opsi 1 = NPC hibrida: Behavior Engine + LLM opsional dengan API key).

## Global Constraints
- Tidak commit/push/deploy tanpa izin user (semua langkah tanpa `git commit`).
- `src/games.js` dan `src/streak.js` tidak boleh diubah.
- Server 4 GB / HP: maks 24 pemain, snapshot 8 Hz JSON, payload WS maks 512 B, tanpa dependensi baru selain memakai `ws` yang sudah ada.
- Posisi pemain TIDAK divalidasi gameplay (tetap kosmetik); sinyal dibatasi rate.
- Kredensial tidak pernah ditulis ke file atau jawaban.

## Review Focus
- Klien dengan mapK berbeda (Kecil vs Besar): posisi teman harus tetap masuk akal -> uji normalisasi di test multiplayer.
- WS tanpa sesi/cookie: harus ditolak -> test kode 4401.
- Flood pesan WS: koneksi ditutup -> test rate limit.
- OPENROUTER/GEMINI key tidak ada: `/api/npc/chat` menjawab 503 {ai:false} dan klien tetap punya jawaban scripted -> test + uji browser.
- Tab disembunyikan: loop klien berhenti mengirim saat `document.hidden` (hemat baterai), koneksi tetap.

---

### Task 1: Hub multiplayer server (`src/multiplayer.js`)

**Files:**
- Create: `src/multiplayer.js`
- Test: `tests/multiplayer.test.js`

**Interfaces:**
- Produces: `attachMultiplayer(server, { sessionKey, getName, maxPlayers = 24 })` — sessionKey(req)->key|null, getName(key)->Promise<string>. Path upgrade: `/ws`. Pesan klien `{t:'p', nx, ny, d, m}` (nx/ny 0..1, d 0..3, m 0/1). Broadcast per 125 ms: `{t:'s', ps:[[id,ci,nx,ny,d,m],...]}`; join `{t:'j', id, n, ci}` (termasuk diri sendiri); leave `{t:'l', id}`; `hi {t:'hi', id}` saat connect. Tanpa cookie: ditolak kode 4401. Flood >30 pesan/dtk: ditutup 1008. Origin header yang host-nya beda dari Host: ditolak.

- [ ] Step 1: Tulis test `tests/multiplayer.test.js`: (a) dua klien ber-cookie lihat satu sama lain (snapshot berisi id lawan dan posisi terkirim), (b) ws tanpa cookie ditolak 4401, (c) flood ditutup, (d) koordinat dinormalisasi clamp 0..1. Server start dengan `startGameApi({host:'127.0.0.1', preview:true})` + env file sementara, cookie didapat dari GET `/` (preview auto-session), ws connect dengan header Cookie.
- [ ] Step 2: Jalankan `node --test tests/multiplayer.test.js` — FAIL (modul belum ada).
- [ ] Step 3: Implement `src/multiplayer.js` sesuai interfaces (WebSocketServer noServer + handler 'upgrade', heartbeat 30 dtk, interval 125 ms hanya saat ada pemain).
- [ ] Step 4: `node --test tests/multiplayer.test.js` — PASS.

### Task 2: NPC AI bridge + route (`src/npc-ai.js`, `src/game-api.js`)

**Files:**
- Create: `src/npc-ai.js`
- Modify: `src/game-api.js` (import, route `/api/npc/chat`, `/api/world` + `npcAi`, panggil `attachMultiplayer` di `startGameApi`)
- Test: `tests/npc-ai.test.js`

**Interfaces:**
- Consumes: `envValue`, `DEFAULT_MODEL` dari `src/openrouter-cmd.js`; `playerName(key)` dari `src/fishing.js`; `attachMultiplayer` dari Task 1.
- Produces: `npcAiAvailable(): boolean` (OPENROUTER_API_KEY atau GEMINI_API_KEY/GOOGLE_API_KEY); `npcChat({npc, text, weather, period}): Promise<{reply}|{error}>`; `sanitizeInput(s): string` (maks 300 char, buang kontrol chars). Persona server-side `PERSONAS` untuk 5 NPC world.js: Pak Ruli, Bu Sari, Kiki, Pak Dodo, Kakek Tono. Route: POST `/api/npc/chat` {npc,text} -> 200 {reply, ai:true} | 503 {error:'noai'} | 429 {error:'many'}; batas 10 req/menit per key, jeda 1,5 dtk. `/api/world` menambah field `npcAi: npcAiAvailable()`.

- [ ] Step 1: Test `tests/npc-ai.test.js`: sanitizeInput memotong 300 char & menghapus kontrol; npcAiAvailable false tanpa key (hapus env sementara); npcChat tanpa key -> {error:'noai'}; route 503 saat tak ada key; 429 setelah 11 request cepat (stub fetch bila key ada tidak memungkinkan — route test hanya jalur no-key).
- [ ] Step 2: Jalankan test — FAIL.
- [ ] Step 3: Implement `src/npc-ai.js` (OpenRouter chat/completions, fallback Gemini generateContent, timeout 15 dtk, max_tokens 160, prompt persona singkat bahasa Indonesia) + wire `src/game-api.js`.
- [ ] Step 4: `node --test tests/npc-ai.test.js` dan `node --test tests/*.test.js` — PASS semua.

### Task 3: Klien multiplayer (`game/mp.js`, `game/world.js`, `game/world3d.js`, `game/index.html`)

**Files:**
- Create: `game/mp.js` (script klasik, set `window.MPRemote`)
- Modify: `game/index.html` (script tag setelah world.js), `game/world.js` (render remote, smoothing, minimap, ekspor REMOTES), `game/world3d.js` (gambar remote sebagai figure warna)

**Interfaces:**
- Consumes: WS `/ws`, snapshot Task 1; `MPW.TW/TH/P` dari world.js.
- Produces: `window.MPRemote = { remotes: [...], others: <jumlah>, name }`; item remote `{id, ci, nx, ny, d, m, x, y}` (x,y sudah dikonversi ke tile peta lokal). world.js mendaftarkan `window.MPW.REMOTES = MPRemote.remotes`. Badge `#mpCount` di `.world-btns` (teks "Pemain: N", hidden saat 1).

- [ ] Step 1: `game/mp.js`: connect `ws(s)://host/ws` (cookie ikut otomatis), onmessage hi/j/l/s, simpan nama join, smoothing dilakukan world.js; kirim `{t:'p',...}` tiap 120 ms hanya saat berubah dan tab terlihat; reconnect 3 dtk.
- [ ] Step 2: world.js: (a) di ents loop tambah remote `drawChar(..., PAL[ci], walk?, m, d)` + nama via Phaser text kecil (pool maks 8, hanya remote terlihat, font 8px monospace, alpha 0.85); (b) minimap: titik `#8fd4ff` untuk remote; (c) ekspor `REMOTES`; (d) `#mpCount` diupdate dari MPRemote.others.
- [ ] Step 3: world3d.js: iterasi `D.REMOTES`, buat `figure()` warna PAL per ci, pose seperti NPC.
- [ ] Step 4: index.html: `<script src="/mp.js?v=mp1"></script>` sebelum world.js; elemen `<span id="mpCount" class="btn ghost mp-count" hidden>Pemain: 1</span>` di `.world-btns`.
- [ ] Step 5: Verifikasi manual: `node preview-local.js` + dua klien (tab browser + client ws node) — remote terlihat bergerak, mpCount bertambah.

### Task 4: NPC pulang + minimap besar + stand toko (`game/world.js`)

**Files:**
- Modify: `game/world.js`

**Detail:**
- Rumah malam: setelah gen, `n.home` = pintu rumah non-shop (round-robin). `updateNpcs`: periode 4 target = home, tanpa wander; sampai di rumah: sesekali bubble 'z' (drawBubble kind baru), lampu pintu sudah ada lewat glow malam.
- Minimap: `miniRect` kecil 64 -> `VW<600 ? 84 : 104`, y ponsel 98 tetap; peta besar tak berubah.
- Stand UMKM: di `drawWorldLayer`, untuk pintu toko gambar awanin strip merah-putih pada baris dinding di atas pintu + tiang dan meja di 2 tile depan.

- [ ] Step 1: Implement ketiganya di world.js (satu file).
- [ ] Step 2: `node --check game/world.js` PASS; tes penuh `node --test tests/*.test.js` PASS.
- [ ] Step 3: Browser: malam (jam WIB nyata atau biarkan) NPC berdiri di depan rumah; minimap lebih besar; toko tampak seperti stand; screenshot `docs/world-mp.png`.

### Task 5: Uji akhir + dokumentasi

**Files:**
- Modify: `docs/habitat-map-testing.md`

- [ ] Step 1: Uji dua pemain sungguhan: preview + klien ws node (login via /api/login demo) bergerak; browser menampilkan nama + pergerakan; tutup klien -> remote hilang, mpCount turun.
- [ ] Step 2: Uji "Tanya bebas" tanpa API key: opsi tak muncul (npcAi false), dialog scripted tetap jalan; dengan key tiruan di env: 503 -> toast fallback, tanpa crash.
- [ ] Step 3: Semua tes `node --test tests/*.test.js` PASS; ukur memori server proses preview (< ~90 MB RSS).
- [ ] Step 4: Perbarui `docs/habitat-map-testing.md` (multiplayer, NPC AI, batasan yang belum diuji: banyak pemain nyata, jaringan lambat).
- [ ] Step 5: Laporan ke user tanpa commit.

## Self-Review
- Spec (Opsi 1 + multiplayer) -> Task 1-3 multiplayer, Task 2+4 NPC. Gap: tidak ada sinkronisasi NPC antar klien (diterima, NPC deterministik per jam+cuaca; dicatat di docs). Ikan/toko tetap per-pemain (data akun), bukan shared world — sesuai batasan data pemain.
- Tipe konsisten: attachMultiplayer/npcChat/sanitizeInput/MPRemote sesuai antar task.
- Review Focus tiap item punya test atau uji manual di Task 5.
