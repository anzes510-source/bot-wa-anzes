/* Sprite pixel per jenis ikan: 24x14, menghadap kanan. Tiap ikan punya bentuk, palet, dan ciri sendiri.
   Palet: [warna badan, sisi atas (hi), sisi bawah (dk), sirip (fin), aksen]. Dipakai dari app.js (gridSvg, OUT di sana). */
const SPR_OUT = '#12121c'
const SPR_FALLBACK = ['#8fb8c9', '#d7f6ff', '#3a6a8a', '#3a6a8a', '#ffffff']
const SPR_RGB = ['#ff5f8a', '#ffd84d', '#7aff8a', '#4fc3ff', '#b06bff']
const SPR_HEART = new Set(['11,5', '13,5', '10,6', '11,6', '12,6', '13,6', '14,6', '11,7', '12,7', '13,7', '12,8'])
const SPR_E = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
// ekor: makin ke kiri makin lebar (bentuk kipas)
const SPR_TAIL = (x, y, len, k) => x >= 0 && x <= len && Math.abs(y - 7) <= 1 + (len - x) * k

// setiap bentuk mengembalikan 'b' (badan), 'f' (sirip), 'a' (aksen) atau null (kosong)
const SPR_SHAPES = {
  round: (x, y) => (SPR_E(x, y, 12, 7, 10, 5) ? 'b' : SPR_TAIL(x, y, 5, 0.9) ? 'f' : null),
  deep: (x, y) => (SPR_E(x, y, 12, 7, 9, 6) ? 'b' : SPR_TAIL(x, y, 4, 1.1) ? 'f' : null),
  slim: (x, y) => (SPR_E(x, y, 12, 7, 10, 3.6) ? 'b' : SPR_TAIL(x, y, 3, 0.7) ? 'f' : null),
  torpedo: (x, y) => {
    if (SPR_E(x, y, 12, 7, 11, 3.6)) return 'b'
    if ((y >= 2 && y <= 3 && x >= 9 && x <= 13) || SPR_TAIL(x, y, 3, 1)) return 'f'
    return null
  },
  bill: (x, y) => SPR_SHAPES.torpedo(x, y) || (x >= 20 && x <= 23 && (y === 6 || y === 7) ? 'a' : null),
  shark: (x, y) => {
    if (SPR_E(x, y, 12, 7, 10, 3.8)) return 'b'
    if ((y >= 1 && y <= 3 && x >= 10 && x <= 12 - (y - 1)) || SPR_TAIL(x, y, 4, 1)) return 'f'
    return null
  },
  hammer: (x, y) => {
    if ((x >= 19 && x <= 21 && y >= 2 && y <= 11) || SPR_E(x, y, 11, 7, 9, 3.6)) return 'b'
    return SPR_TAIL(x, y, 3, 1) ? 'f' : null
  },
  ray: (x, y) => {
    if (Math.abs(x - 12) / 11 + Math.abs(y - 7) / 5.2 <= 1) return 'b'
    return x >= 0 && x <= 1 && y === 7 ? 'f' : null
  },
  eel: (x, y) => {
    const c = 7 + 2 * Math.sin(x * 0.5), th = x < 4 ? 0.6 + x * 0.35 : 1.8
    return x >= 0 && x <= 23 && Math.abs(y - c) <= th ? 'b' : null
  },
  whale: (x, y) => (SPR_E(x, y, 11, 7, 10, 6) ? 'b' : SPR_TAIL(x, y, 2, 2) ? 'f' : null),
  koi: (x, y) => {
    if (SPR_E(x, y, 12, 7, 10, 5)) return 'b'
    if ((x >= 6 && x <= 16 && (y === 0 || y === 1)) || (x >= 7 && x <= 15 && (y === 12 || y === 13)) || SPR_TAIL(x, y, 5, 0.9)) return 'f'
    return null
  },
  puffer: (x, y) => (SPR_E(x, y, 11, 7, 6, 6) ? 'b' : SPR_TAIL(x, y, 3, 1) ? 'f' : null),
  dragon: (x, y) => {
    if (SPR_E(x, y, 12, 7, 10, 3.4)) return 'b'
    if ((x === 22 && y === 8) || (x === 23 && y === 9)) return 'a'
    if ((x >= 3 && x <= 17 && y === 2) || (x >= 4 && x <= 16 && y === 1 && x % 3 !== 0) || SPR_TAIL(x, y, 3, 1)) return 'f'
    return null
  },
  narwhal: (x, y) => {
    if (SPR_E(x, y, 12, 7, 9, 5)) return 'b'
    if (x >= 18 && x <= 23 && y === 8) return 'a'
    return SPR_TAIL(x, y, 5, 0.9) ? 'f' : null
  },
  turtle: (x, y) => {
    if (SPR_E(x, y, 10, 7, 7, 5) || SPR_E(x, y, 20, 7, 2.2, 1.7)) return 'b'
    if ((x >= 6 && x <= 9 && (y === 12 || y === 13)) || (x >= 13 && x <= 16 && (y === 0 || y === 1)) || (x >= 0 && x <= 1 && y === 7)) return 'f'
    return null
  },
  arwana: (x, y) => {
    if (SPR_E(x, y, 12, 7, 11, 2.8)) return 'b'
    if ((y === 2 || y === 12) && x >= 3 && x <= 20) return 'f'
    return SPR_TAIL(x, y, 2, 1.2) ? 'f' : null
  },
  catfish: (x, y) => {
    if (SPR_E(x, y, 13, 7, 9, 4)) return 'b'
    if (x >= 22 && x <= 23 && y === 10) return 'a'
    if ((x >= 6 && x <= 15 && y === 12) || SPR_TAIL(x, y, 3, 1)) return 'f'
    return null
  },
  // belut, ular laut, ikan laut panjang: badan bergelombang
  eelLong: (x, y) => SPR_SHAPES.eel(x, y),
}

// nama ikan (sama dengan FISH_LIST di src/fishing.js) -> [bentuk, palet, ciri]
const SPR_ART = {
  // Common
  'Lele': ['catfish', ['#8a7a6a', '#c9b9a6', '#4a3e34', '#5c5040', '#f2efe6'], null],
  'Nila': ['round', ['#6aa6a0', '#c8ece4', '#2f6b5e', '#3f7d70', '#2f6b5e'], 'stripe'],
  'Gurame': ['deep', ['#7fa34a', '#d4e6a0', '#4a6a24', '#6a8f35', '#4a6a24'], 'stripe'],
  'Mujair': ['round', ['#c48a58', '#f0c9a0', '#7a4a24', '#a86a3a', '#6a3a14'], 'spot'],
  'Sepat': ['slim', ['#b8c8d8', '#eef4fa', '#6c7e92', '#8aa0b4', '#4a5a6a'], 'belly'],
  'Patin': ['catfish', ['#c8c2b8', '#f0ece4', '#7a746a', '#a8a196', '#7a746a'], null],
  'Belut': ['eelLong', ['#4a3a2a', '#8a6a4a', '#241a10', '#4a3a2a', '#8a6a4a'], null],
  'Wader': ['slim', ['#a0b0b8', '#e6eef2', '#5a6a72', '#7a8a92', '#3a4a52'], 'spot'],
  'Fugu Gadi': ['puffer', ['#c8b24a', '#f5ec9a', '#7a6a1a', '#e0cc5a', '#4a3c0a'], 'spot'],
  // Uncommon
  'Koi': ['koi', ['#f08a3a', '#fff0e0', '#c0501a', '#fff0e0', '#d7261e'], 'spot'],
  'Tuna': ['torpedo', ['#3a5a8a', '#a8c4e8', '#1a2c48', '#2a4a7a', '#a8c4e8'], 'belly'],
  'Kakap Merah': ['deep', ['#e0483a', '#ffb0a0', '#8a1a14', '#c0302a', '#ffffff'], 'spot'],
  'Bandeng Jumbo': ['slim', ['#8fc0d8', '#f2fbff', '#3a6a7a', '#6ea4b8', '#3a6a7a'], 'belly'],
  'Baronang': ['deep', ['#d8b060', '#fff0c0', '#7a5a20', '#b8903a', '#5a3a10'], 'stripe'],
  'Fih': ['round', ['#6fd0c0', '#d0fff4', '#2a7a6a', '#4aa090', '#2a7a6a'], 'belly'],
  // Rare
  'Swordfish': ['bill', ['#3a4a6a', '#c8d4e8', '#1a2238', '#4a5a7a', '#8a9ab8'], 'belly'],
  'Golden Carp': ['round', ['#ffc23a', '#fff0a0', '#b07a10', '#e8a820', '#b07a10'], 'spot'],
  'Barracuda': ['torpedo', ['#8fa0a8', '#eef4f8', '#3a4a52', '#6a7a82', '#3a4a52'], 'stripe'],
  'Arwana Emas': ['arwana', ['#e8b030', '#fff0b0', '#9a6a10', '#f5c040', '#f5c040'], null],
  'Mahi-Mahi': ['torpedo', ['#58c86a', '#e8ff8a', '#2a7a3a', '#f0d040', '#f0d040'], null],
  'Penyu Kampas': ['turtle', ['#6a8a3a', '#b8d088', '#3a5020', '#8aa050', '#e8d070'], 'shell'],
  // Epic
  'Great White Shark': ['shark', ['#8a9aa8', '#e8eef4', '#3a4a58', '#6a7a88', '#f4f8fb'], 'belly'],
  'Giant Ray': ['ray', ['#4a6a9a', '#b0c8e8', '#1a2a48', '#3a5a8a', '#e8f0ff'], 'spot'],
  'Oarfish': ['eel', ['#c0c8d8', '#ffffff', '#6a7288', '#e04a6a', '#e04a6a'], 'spike'],
  'Hammerhead Shark': ['hammer', ['#7a8a98', '#d8e0e8', '#3a4450', '#5a6878', '#3a4450'], 'belly'],
  'Blonde Merah': ['round', ['#e85a3a', '#ffb090', '#8a2414', '#f0c040', '#f0c040'], 'mane'],
  'Bari Hitam': ['deep', ['#2a2a34', '#7a7a8a', '#0a0a12', '#3a3a48', '#6a6a7a'], 'stripe'],
  // Legendary
  'Golden Dragon Fish': ['dragon', ['#ffb84d', '#fff3b0', '#b34a00', '#ff7a1a', '#fff3b0'], 'spot'],
  'Azure Marlin': ['bill', ['#2a7ad8', '#9ad8ff', '#0e3a8a', '#3a9ae8', '#a0d0ff'], 'stripe'],
  'Crystal Narwhal': ['narwhal', ['#bfe8f8', '#ffffff', '#5a9ac0', '#9ad4f0', '#7ad0ff'], 'spot'],
  // Mythic
  'Leviathan': ['eel', ['#5a2a8a', '#b07ad8', '#2a1040', '#c05ac8', '#ffd84d'], 'spike'],
  'Celestial Whale': ['whale', ['#3a5aa8', '#9ac0ff', '#1a2a60', '#5a7ad0', '#ffffff'], 'star'],
  'Ikan Karbu': ['deep', ['#8a3a2a', '#e88a5a', '#3a1a10', '#b8502a', '#ffd04a'], 'spot'],
  // Secret
  'Void Serpent': ['eel', ['#1a0a2a', '#5a2a8a', '#050208', '#3a1a5a', '#ff4ad8'], 'glow'],
  'Eclipse Koi': ['koi', ['#1a1a2a', '#e8e0ff', '#050510', '#3a3a5a', '#ffd84d'], 'spot'],
  'Hiu Hantu Cokro': ['shark', ['#c8d8f0', '#ffffff', '#7a8ab0', '#a8b8d8', '#ffffff'], 'ghost'],
  'Raja Danau': ['deep', ['#3a7a4a', '#b8f0c8', '#1a3a22', '#d8b03a', '#ffe27a'], 'spot'],
  'Naga Banyu': ['dragon', ['#2a7a8a', '#a8f0ff', '#0e3a48', '#3ac0c8', '#d8fbff'], 'stripe'],
  // Celestial
  'Ikan Candra RGB': ['round', ['#ff5fd0', '#ffffff', '#5f5fff', '#7af0ff', '#ffffff'], 'rgb'],
  'Uget Boyolali': ['catfish', ['#6a5a9a', '#c8b8f0', '#2a2050', '#8a7ab8', '#ffd84d'], 'spot'],
  'Suki Suki': ['round', ['#8fb4ff', '#ffffff', '#3a2a8a', '#c0a6ff', '#ff6a9a'], 'heart'],
}

function spriteParts(name) {
  const [shape, pal, deco] = SPR_ART[name] || ['round', SPR_FALLBACK, null]
  return { shapeFn: SPR_SHAPES[shape] || SPR_SHAPES.round, pal, deco }
}
// sel (x,y) untuk ikan berwarna
function spriteCell(name) {
  const { shapeFn, pal, deco } = spriteParts(name)
  const [base, hi, dk, fin, acc] = pal
  const outCol = deco === 'glow' ? acc : SPR_OUT
  return (x, y) => {
    const k = shapeFn(x, y)
    if (k === 'b') {
      if (x === 20 && y === 6) return '#1a1a1a'
      if (x === 19 && y === 6) return '#ffffff'
      if (deco === 'ghost') return (x + y) % 2 ? base : hi
      if (deco === 'rgb') return SPR_RGB[x % SPR_RGB.length]
      let c = y <= 4 ? hi : y >= 9 ? dk : base
      if (deco === 'stripe' && x % 5 === 2 && y >= 4 && y <= 10) c = dk
      else if (deco === 'spot' && (x * 7 + y * 5) % 11 === 0) c = acc
      else if (deco === 'star' && (x * 5 + y * 3) % 13 === 0) c = acc
      else if (deco === 'belly' && y >= 9) c = hi
      else if (deco === 'mane' && x >= 14 && y <= 4) c = acc
      else if (deco === 'heart' && SPR_HEART.has(x + ',' + y)) c = acc
      else if (deco === 'shell' && x <= 16 && x % 4 === 1 && y % 3 === 1) c = acc
      return c
    }
    if (k === 'f') return fin
    if (k === 'a') return acc
    // sel kosong di tepi tubuh jadi garis gelap (atau duri untuk ciri spike)
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => shapeFn(x + dx, y + dy))
    if (!near) return null
    if (deco === 'spike' && (x + y) % 3 === 0) return acc
    return outCol
  }
}
// bayangan untuk ikan yang belum ditangkap
function spriteSilhouette(name) {
  const { shapeFn } = spriteParts(name)
  return (x, y) => (shapeFn(x, y) ? '#16203a' : null)
}
