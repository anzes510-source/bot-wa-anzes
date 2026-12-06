// Otak AI & Machine Learning lokal untuk NPC warga desa (Utility AI + Q-Learning ringan + NLP lokal).
// Berjalan 100% di browser tanpa API key; bila server memiliki GEMINI_API_KEY / OPENROUTER_API_KEY,
// world.js otomatis memakai LLM server dan jatuh kembali ke otak lokal ini bila offline.
(() => {
  const ACTIONS = ['work', 'social', 'shop', 'stroll', 'home']

  // Bobot Q-Learning awal (state = period_weather -> preferensi aksi tiap warga)
  function initBrain(npc) {
    const q = {}
    for (let p = 0; p < 5; p++) {
      for (const w of ['cerah', 'berawan', 'hujan']) {
        const k = `${p}_${w}`
        q[k] = {
          work: (p === 0 || p === 2) && w !== 'hujan' ? 0.85 : 0.25,
          social: p === 1 ? 0.8 : 0.3,
          shop: p === 1 || p === 2 ? 0.55 : 0.15,
          stroll: w === 'cerah' && p < 3 ? 0.6 : 0.15,
          home: p >= 4 ? 1.4 : (p === 3 ? 0.85 : (w === 'hujan' ? 0.92 : 0.05)),
        }
      }
    }
    return {
      q,
      energy: 0.9,
      social: 0.5,
      state: 'work',
      mood: 'senang',
      memory: [],
      lastDecisionAt: 0,
      alpha: 0.18, // learning rate
    }
  }

  // Pilih aksi NPC menggunakan Utility AI + epsilon-greedy Q-learning seperti villager Minecraft
  function decide(npc, ctx) {
    if (!npc.brain) npc.brain = initBrain(npc)
    const b = npc.brain
    const { period, weather, hour } = ctx
    const isNight = period === 4 || hour >= 19 || hour < 5.5
    const isDusk = period === 3 || (hour >= 17.5 && hour < 19)

    // Aturan keras Minecraft villager: malam atau hujan deras -> pulang ke rumah / berteduh
    if (isNight) {
      b.state = 'home'
      b.mood = 'mengantuk'
      b.energy = Math.min(1, b.energy + 0.08)
      return 'home'
    }
    if (weather === 'hujan') {
      b.state = npc.name === 'Kiki' ? 'shop' : 'home'
      b.mood = 'berteduh'
      return b.state
    }

    const key = `${period}_${weather}`
    const row = b.q[key] || (b.q[key] = { work: 0.5, social: 0.4, shop: 0.3, stroll: 0.3, home: 0.2 })

    // Hitung skor utilitas gabungan (Q-value + kebutuhan internal)
    const scores = {
      work: row.work + (b.energy > 0.4 ? 0.25 : -0.2),
      social: row.social + (1 - b.social) * 0.45,
      shop: row.shop + (period === 1 ? 0.25 : 0),
      stroll: row.stroll + (b.energy * 0.2),
      home: row.home + (isDusk ? 0.8 : 0) + (1 - b.energy) * 0.6,
    }

    // Epsilon-greedy eksplorasi (12%) agar pola hidup tidak kaku
    let chosen = 'work'
    if (Math.random() < 0.12) {
      chosen = ACTIONS[(Math.random() * ACTIONS.length) | 0]
    } else {
      let best = -99
      for (const a of ACTIONS) {
        if (scores[a] > best) { best = scores[a]; chosen = a }
      }
    }

    // Pembaruan Q-value sederhana berdasarkan kecocokan aksi dengan waktu & energi
    const reward = (chosen === 'home' && isDusk) || (chosen === 'work' && (period === 0 || period === 2)) || (chosen === 'social' && period === 1) ? 0.9 : 0.45
    row[chosen] = row[chosen] + b.alpha * (reward - row[chosen])

    if (chosen === 'work') { b.energy = Math.max(0.2, b.energy - 0.06); b.mood = 'semangat' }
    else if (chosen === 'social') { b.social = Math.min(1, b.social + 0.25); b.mood = 'ramah' }
    else if (chosen === 'home') { b.energy = Math.min(1, b.energy + 0.15); b.mood = 'santai' }
    else { b.mood = 'tenang' }

    b.state = chosen
    return chosen
  }

  // Klasifikasi intent lokal (TF-IDF keyword scoring) untuk tanya-bebas offline tanpa API key
  const INTENTS = [
    { id: 'toko', keys: ['toko', 'warung', 'umkm', 'beli', 'jual', 'umpan', 'pancing', 'jimat', 'belanja', 'shop', 'harga', 'alat'] },
    { id: 'rahasia', keys: ['rahasia', 'secret', 'kolam', 'batu', 'pecah', 'tersembunyi', 'langka', 'void', 'eclipse', 'mistis'] },
    { id: 'danau', keys: ['danau', 'nila', 'gurame', 'koi', 'raja danau', 'dermaga desa'] },
    { id: 'sungai', keys: ['sungai', 'lele', 'patin', 'belut', 'air terjun', 'naga banyu', 'jembatan'] },
    { id: 'pantai', keys: ['pantai', 'laut', 'tuna', 'hiu', 'ombak', 'pasir', 'pantai kampas', 'cokro'] },
    { id: 'cuaca', keys: ['cuaca', 'hujan', 'cerah', 'mendung', 'angin', 'jam', 'malam', 'siang', 'pagi', 'sore'] },
    { id: 'rumah', keys: ['rumah', 'pulang', 'tidur', 'jadwal', 'aktivitas', 'lagi apa', 'ngapain', 'sibuk'] },
    { id: 'tips', keys: ['tips', 'cara', 'mancing', 'auto', 'level', 'uang', 'duit', 'kaya', 'bantu', 'pemula'] },
    { id: 'sapa', keys: ['halo', 'hai', 'hei', 'pagi', 'siang', 'sore', 'malam', 'apa kabar', 'siapa', 'nama'] },
  ]

  const STYLE = {
    'Pak Ruli': { prefix: 'Wah, ', suffix: ' Jangan lupa mampir alun-alun ya!' },
    'Bu Sari': { prefix: 'Nak, ', suffix: ' Hati-hati di jalan ya.' },
    'Kiki': { prefix: 'Yo! ', suffix: ' Gas terus mancingnya!' },
    'Pak Dodo': { prefix: 'Hmm, ', suffix: ' Sabar itu kunci pemancing sejati.' },
    'Kakek Tono': { prefix: 'Hehe, ', suffix: ' Begitulah cerita desa ini sejak dulu.' },
  }

  function localChat(npc, rawText, ctx) {
    const text = String(rawText || '').toLowerCase().trim()
    const { weather = 'cerah', period = 0, state = 'work' } = ctx || {}
    const st = STYLE[npc.name] || { prefix: '', suffix: '' }

    let bestId = 'default', bestScore = 0
    for (const it of INTENTS) {
      let sc = 0
      for (const k of it.keys) if (text.includes(k)) sc += k.length > 4 ? 2 : 1
      if (sc > bestScore) { bestScore = sc; bestId = it.id }
    }

    if (npc.brain) {
      npc.brain.memory.push(bestId)
      if (npc.brain.memory.length > 5) npc.brain.memory.shift()
    }

    const wxLabel = weather === 'hujan' ? 'hujan' : weather === 'berawan' ? 'mendung' : 'cerah'
    const actLabel = {
      work: 'lagi sibuk kerja di sekitar sini',
      social: 'lagi ngobrol santai sama warga lain',
      shop: 'lagi lihat-lihat di dekat Warung Ikan UMKM',
      stroll: 'lagi jalan santai menikmati angin desa',
      home: 'sudah pulang ke rumah buat istirahat',
    }[state] || 'lagi bersantai'

    if (bestId === 'toko') {
      return {
        reply: `${st.prefix}Warung Toko Ikan UMKM ada di alun-alun desa, tendanya merah putih! Dekati meja warung lalu tekan AKSI buat beli umpan, pancing, atau jimat. GPS aku arahkan ke sana ya!`,
        gps: 'toko',
      }
    }
    if (bestId === 'rahasia') {
      return {
        reply: `${st.prefix}Kolam Rahasia tersembunyi di hutan tenggara. Hadap batu lumut yang retak lalu tekan AKSI buat memecahkannya! Ikan rahasia cuma ada 1–2 jenis per lokasi, jadi sabar ya.`,
        gps: 'rahasia',
      }
    }
    if (bestId === 'danau') {
      return {
        reply: `${st.prefix}Danau Tenang ada di barat laut desa. Cocok buat Nila, Gurame, Koi, dan kalau beruntung saat cerah ada Raja Danau! GPS aku tandai ke dermaga danau.`,
        gps: 'danau',
      }
    }
    if (bestId === 'sungai') {
      return {
        reply: `${st.prefix}Sungai Jernih ada di timur desa dekat jembatan kayu. Kalau lagi hujan, Lele dan Naga Banyu sering muncul di sana!`,
        gps: 'sungai',
      }
    }
    if (bestId === 'pantai') {
      return {
        reply: `${st.prefix}Pantai Kampas di ujung timur punya ikan laut gede kayak Tuna, Swordfish, sampai Hiu Hantu Cokro pas hujan! Ikuti jalur GPS ke dermaga timur.`,
        gps: 'pantai',
      }
    }
    if (bestId === 'cuaca') {
      return {
        reply: `${st.prefix}Sekarang cuacanya ${wxLabel}. Pas hujan ikan sungai dan Kolam Rahasia makin aktif, sementara pas cerah ikan danau dan pantai lebih ramai.${st.suffix}`,
      }
    }
    if (bestId === 'rumah') {
      return {
        reply: `${st.prefix}Aku sekarang ${actLabel}. Kami warga desa punya jadwal harian—kalau sudah petang atau hujan deras kami langsung pulang ke rumah masing-masing.${st.suffix}`,
      }
    }
    if (bestId === 'tips') {
      return {
        reply: `${st.prefix}Hadap air lalu tekan AKSI buat melempar kail, dan tekan AKSI lagi pas ada sambaran! Pakai fitur GPS di atas buat cari Warung UMKM atau kolam ikan langka.${st.suffix}`,
      }
    }
    if (bestId === 'sapa') {
      return {
        reply: `${st.prefix}halo! Aku ${npc.name}, sekarang ${actLabel}. Mau aku tunjukkan jalan ke Warung UMKM, Danau, atau Kolam Rahasia? Tulis saja ya!`,
      }
    }
    return {
      reply: `${st.prefix}aku ${npc.name} (${actLabel}). Cuaca sedang ${wxLabel}. Coba tanya soal "toko", "kolam rahasia", "ikan", atau "cuaca" biar aku bisa bantu arahkan GPS!`,
    }
  }

  window.NPCBrain = { initBrain, decide, localChat }
})()
