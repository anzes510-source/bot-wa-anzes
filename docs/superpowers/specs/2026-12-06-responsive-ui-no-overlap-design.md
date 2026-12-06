# Responsive UI + No Overlap + Adjustable Positions

**Intent:** Chat NPC tidak bertumpuk dengan map/UI lain; semua elemen responsif di semua perangkat; posisi tombol bisa diatur.

**Approved direction:** Pilihan 1 + responsif semua perangkat. Tidak hanya CSS-only; ada pengaturan posisi aman.

## Current

`#talkBox.talk` `position:absolute top left right`, no `z-index`, no `max-height`, no `overflow`. `.minimap-wrap z4`, `.expanded z10`, `.gps-hud z4`, `.world-btns z3`, `.hint z3`, `#joy`, `.actbtn`, `.fps`, `.world-shop z9`, `#habitatPanel z8`, `#settings/#detail z9`, `.tabbar z6`, `#toast z8`. Mobile `@600px`. `escHtml`. 

## Constraints

- Chat NPC `#talkBox` `z-index` tinggi + `max-height` + `overflow:auto`, `max-width`, `box-sizing`, `pointer-events`, `overscroll-behavior`. `.talk-choices`/`.talk-ask` tidak keluar. Chat tidak di atas `#settings`/`.world-shop`/`.minimap-wrap.expanded` (lebih tinggi) dan tidak bertumpuk default.
- **Responsif semua perangkat**: `100dvh`, `100vw`, `safe-area-inset-*`, `touch-action`, `min()`/`clamp()`, `max-width`, `overflow`, `@media` `(max-width:600px)`, `(orientation:landscape)`, `(pointer:coarse)`. Tidak ubah canvas/`worldCv`, `world3dCv`, `multiplayer`, `fishing`. 
- **Posisi bisa diatur**: CSS variabel + `localStorage`, per `key`. Persist. `reset`. Nilai `clamp`. Tidak menulis secret. 
- **Default tidak saling bertimpa** + `ResizeObserver` + safe-area. Tidak bisa menjamin tidak bertumpuk jika user sengaja menaruh sama posisi; ada `reset` + **no-overlap auto**? Pilihan user. 

## Approaches

1. **Responsif + `z-index` + scroll + localStorage slider + no-overlap default** — dipilih.
2. **CSS-only variabel** — lebih kecil, tidak ada UI atur.
3. **Drag edit mode** — kuat, kompleks.
4. **Collision avoidance otomatis** — tidak bisa jamin semua, berat.

## Non-goals

Tidak redesign total. Tidak ubah gameplay. Tidak `game-api`. Tidak ubah `src/games.js`, `src/streak.js`. `world.js` hanya kalau perlu pastikan `#talkBox` + tombol diisi; CSS utama `style.css`, JS `game/ui-layout.js` + `app.js`. 

## Verification

`node --test tests/world-ui.test.js`, `node --test tests/mp-client.test.js`, `node --check game/world.js game/app.js`. Browser `http://127.0.0.1:12255` `world-ui.test`, screenshots. **Belum diklaim diuji semua device sebelum browser.**
