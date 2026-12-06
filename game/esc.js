// Pelolos HTML untuk teks dinamis (balasan NPC AI, nama pemain lain) supaya kotak dialog
// tidak bisa disuntik lewat <img onerror=...> dsb. Dipakai world.js sebelum innerHTML.
;(() => {
  const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
  window.escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => MAP[c])
})()
