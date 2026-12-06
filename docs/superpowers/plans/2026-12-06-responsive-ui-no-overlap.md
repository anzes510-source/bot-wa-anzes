# Responsive UI + No Overlap + Adjustable Positions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** NPC chat tidak bertumpuk map/UI; responsif semua perangkat; posisi elemen bisa diatur & persist.

**Architecture:** `style.css` safe-area responsif + `z-index` + scroll; `game/ui-layout.js` `localStorage`, CSS vars, `clamp`, `ResizeObserver`, `applyLayout`, `reset`. `world.js` pakai `#talkBox`. 

**Tech Stack:** Vanilla JS ESM, CSS, `node:test`, tidak dependensi baru.

**Spec:** `/home/ikandilinux/Unduhan/bot-wa-anzes-overhaul/bot-wa-anzes/docs/superpowers/specs/2026-12-06-responsive-ui-no-overlap-design.md`

## Global Constraints

- `#talkBox` `z-index` tinggi (di bawah `#settings`/`.world-shop`/`.minimap-wrap.expanded`), `max-height`, `overflow:auto`, `overscroll-behavior`, `max-width`, `box-sizing`. `.talk-choices`+`.talk-ask`. 
- Default tidak saling bertimpa; user `reset`. Tidak jamin kalau user sengaja menaruh sama. 
- `localStorage`, `clamp`, safe-area. `100dvh`, `100vw`, `env(safe-area-inset-*)`. `(max-width:600px)`, `(orientation:landscape)`, `(pointer:coarse)`. `touch-action`. 
- Tidak ubah `game-api`, `src/games.js`, `src/streak.js`, `src/fishing.js`, gameplay, `worldCv`, `world3dCv`, `multiplayer`, `world.js` logika NPC (hanya `showTalk` minimal kalau perlu). 
- Browser test `http://127.0.0.1:12255`. **Belum diklaim semua device** sampai screenshot.

## Review Focus

- **NPC chat + map expanded** → chat tidak tertimpa; map expanded lebih tinggi/z. 
- **small phone + safe-area** → tidak keluar layar. 
- **landscape kecil** → tidak bertumpuk default. 
- **touch coarse** → tombol `touch-action`, scroll. 
- **localStorage rusak** → fallback default, tidak crash. 

---

### Task 1: Responsive `.talk` + z-index + scroll + safe layout

**Files:** `game/style.css`. **Test:** `node --test tests/world-ui.test.js`. 

- [ ] RED test `#talkBox`/`.talk` z-index/scroll/max-height/safe. 
- [ ] CSS `.talk`, `@media`. 

### Task 2: `game/ui-layout.js` + `app.js` + Settings

**Files:** create `game/ui-layout.js`, modify `app.js`, `index.html`, `style.css`. `localStorage`, CSS vars, `clamp`, `ResizeObserver`, reset. 

- [ ] RED test `clamp`, storage bad, apply, reset. 

### Task 3: Browser verification

- `node --check game/world.js game/app.js game/ui-layout.js`, `node --test tests/world-ui.test.js tests/mp-client.test.js`. screenshots. Not claim semua device.
