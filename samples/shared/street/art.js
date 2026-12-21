// Lettering, textile, stone and display textures for the Peachtree models. Draw once, at the tier's
// resolution. Tiles are addressed in pixels on the master. The white bottom-right corner is for solid paint.
import * as THREE from 'three';

const gold = '#e7c085', paper = '#fff1ce', teal = '#103940', claret = '#572332', navy = '#1b2f52', pine = '#205550';
const serif = 'Georgia, serif', sans = 'Arial, sans-serif';

export function streetArt(desk) {
  const canvas = document.createElement('canvas'), tiles = {}, scale = desk ? 1 : 0.5, w0 = 2048, h0 = 2304;
  canvas.width = w0 * scale; canvas.height = h0 * scale;
  const g = canvas.getContext('2d', { alpha: false });
  g.scale(scale, scale);
  const fill = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  fill('white', 0, 0, w0, h0);
  function tile(id, x, y, w, h, bg, paint) {
    const e = 5;
    tiles[id] = { u0: (x + e) / w0, v0: 1 - (y + h - e) / h0, u1: (x + w - e) / w0, v1: 1 - (y + e) / h0 };
    g.save(); g.translate(x, y);
    g.beginPath(); g.rect(0, 0, w, h); g.clip(); fill(bg, 0, 0, w, h);
    paint(w, h); g.restore();
  }
  function word(str, x, y, px, color = paper, family = sans, weight = 'bold', max = 2000) {
    g.fillStyle = color; g.font = weight + ' ' + px + 'px ' + family;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(str, x, y, max);
  }
  function border(x, y, w, h, color = gold, line = 3) {
    g.strokeStyle = color; g.lineWidth = line; g.strokeRect(x, y, w, h);
  }
  function circle(x, y, r, color, line = 0) {
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2);
    if (line) { g.strokeStyle = color; g.lineWidth = line; g.stroke(); }
    else { g.fillStyle = color; g.fill(); }
  }
  function crest(x, y, radius, letter) {
    circle(x, y, radius, gold, 5);
    if (letter === 'R') circle(x, y, radius * 0.88, gold, 2);
    word(letter, x - 2, y + radius * 0.07, radius * 1.22, paper, serif, letter === 'R' ? 'italic' : 'normal');
  }
  function gradient(x, y, w, h, a, b, c) {
    const grad = g.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, a); grad.addColorStop(0.52, b); grad.addColorStop(1, c);
    fill(grad, x, y, w, h);
  }
  let seed = 7051;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const pick = (values) => values[Math.floor(random() * values.length)];
  for (const [i, [id, bg]] of [['RONDELLE', teal], ['WHITLOCK', claret]].entries()) {
    tile(id, i * 1024, 0, 1024, 128, bg, () => {
      word([...id].join('  '), 512, 70, 91, paper, serif, 'normal', 833);
      for (const x of [45, 979]) { fill(gold, x - 30, 62, 60, 4); circle(x, 64, 8, gold); }
    });
    tile(id[0], i * 256, 128, 256, 256, bg, () => crest(128, 128, 101, id[0]));
  }
  tile('hotelBanner', 512, 128, 256, 512, teal, () => {
    border(17, 17, 222, 478);
    crest(128, 130, 81, 'R');
    word('T H E', 128, 271, 27, gold); word('RONDELLE', 128, 319, 37, paper, serif, 'normal', 202);
    word('H O T E L', 128, 366, 26, gold, sans, 'normal');
    for (let k = -2; k <= 2; k++) circle(128 + 28 * k, 440, 6, gold);
  });
  tile('valet', 768, 128, 256, 256, teal, () => {
    border(15, 15, 226, 226); crest(128, 75, 40, 'R');
    word('V A L E T', 128, 155, 38, paper, serif); word('P A R K I N G', 128, 201, 20, gold);
  });
  tile('hotelDoors', 1024, 128, 512, 512, '#261d18', () => {
    gradient(0, 0, 512, 512, '#251c1a', '#b68355', '#543e35');
    for (let i = 0; i < 18; i++) fill('#261e1b60', 28 * i, 0, 3, 512);
    for (const x of [55, 300]) {
      fill('#292627', x, 90, 152, 422);
      gradient(x + 6, 96, 140, 415, '#6e5a48', '#a88c67', '#453729');
      fill('#45372b', x + 75, 96, 2, 415);
      fill('#ffd28b', x + 52, 63, 48, 10);
    }
    for (let i = 0; i < 4; i++) circle(256, 207 + 16 * i, 4, i === 1 ? gold : '#312524');
  });
  tile('curtain', 1536, 128, 512, 512, '#432e28', () => {
    gradient(0, 0, 512, 512, '#7e5239', '#edc78d', '#704334');
    for (let i = 0; i < 512; i++) {
      const v = Math.pow(Math.sin(i * 0.055), 2) * 0.22 + Math.pow(Math.sin(i * 0.16), 2) * 0.08;
      fill('rgba(39,22,20,' + v + ')', i, 0, 1, 512);
    }
    fill('#311f1e50', 0, 0, 512, 34);
  });
  tile('wood', 0, 384, 512, 256, '#a96440', () => {
    for (let i = 0; i < 1100; i++) fill(pick(['#2c1b1618', '#ffe3ac12']), random() * 550 - 70, random() * 256, random() * 185, 1 + random() * 3);
    for (let j = 1; j < 8; j++) { fill('#522f26', 0, 32 * j, 512, 2); fill('#c08b64', 0, 32 * j + 2, 512, 1); }
  });
  tile('brass', 768, 384, 256, 256, gold, () => {
    gradient(0, 0, 256, 256, '#d0a464', '#f9d999', '#b48048');
    for (let i = 0; i < 250; i++) fill('#70441516', random() * 270 - 30, random() * 256, 105, 1);
  });

  // Detailed back walls sit behind actual shelves, joinery, lights and display glazing.
  const spines = ['#753b32', '#edd09a', '#e9a765', '#d77237', '#638582', '#233c47', '#982a2c', '#819464'];
  tile('books', 0, 640, 512, 512, '#251d19', () => {
    for (let row = 0; row < 5; row++) {
      const base = 96 + 100 * row;
      for (let x = 6; x < 502;) {
        const h = 55 + Math.floor(random() * 29), w = 8 + Math.floor(random() * 14), color = pick(spines);
        fill(color, x, base - h, w, h); fill('#ffffff44', x, base - h + 3, 2, h - 4);
        for (const y of [7, 13, h - 11]) fill('#ffd799ad', x + 1, base - y, w - 3, 2);
        if (w > 14) fill('#40261d99', x + 3, base - h * 0.64, w - 6, 12);
        x += w + 1;
      }
      fill('#9b633d', 0, base, 512, 7); fill('#ffc477', 0, base, 512, 2);
      gradient(0, base - 96, 512, 95, '#251b16af', '#462b1608', '#2414076e');
    }
  });
  tile('coffee', 512, 640, 512, 512, '#53382c', () => {
    for (let k = 0; k < 21; k++) fill('#3e2a25', k * 25, 0, 3, 512);
    fill('#122728', 47, 55, 418, 183); border(46, 54, 420, 185, '#ca925f', 6);
    word('HOUSE  ROASTS', 256, 88, 24);
    for (const [i, name] of ['Espresso', 'Cappuccino', 'Flat white', 'Cold brew'].entries()) {
      word(name, 161, 123 + i * 27, 19, paper, serif, 'italic'); word(['3.00', '4.25', '4.25', '4.00'][i], 387, 123 + i * 27, 17);
    }
    for (const y of [330, 425]) {
      for (let x = 14; x < 483; x += 32) {
        const h = 44 + random() * 26;
        fill(pick(['#b87b40', '#d6994e', '#f5debd', '#9a4635']), x, y - h, 25, h);
        fill('#f6e5be', x + 4, y - h + 15, 17, 20); fill('#352925', x + 5, y - h + 22, 15, 4);
      }
      fill('#261d17', 0, y, 512, 15); fill('#ffc275', 0, y, 512, 4);
    }
    gradient(0, 0, 512, 512, '#291f1b99', '#291f1b05', '#291f1b77');
  });
  tile('menu', 1024, 640, 256, 512, '#1d2c2b', () => {
    border(15, 16, 226, 480, paper, 2);
    word('Today', 128, 84, 57, paper, serif, 'italic'); fill(gold, 50, 130, 156, 3);
    word('I C E D', 128, 176, 23, gold); word('LATTE', 128, 218, 44); word('4.50', 128, 267, 31, gold, serif, 'italic');
    word('Fresh rolls', 128, 350, 33, paper, serif, 'italic'); word('3.25', 128, 396, 31, gold);
    word('•   •   •', 128, 446, 22);
  });
  // Painted fascias and hanging signs. The shop colours and motifs follow names.json and logos.js.
  const shops = [
    ['COPPERPOT', '#b4612f', 'COFFEE'], ['FOLIO & FERN', pine, 'BOOKS'], ['PORCHLIGHT', navy, 'COFFEE'],
    ['HOPVINE', '#242520', 'TAPROOM'], ['SCOOP STREET', '#f6a5c0', 'CREAMERY'], ['GLAZEWORKS', '#cdb4e6', 'DONUTS'],
  ];
  for (const [i, [id, field, type]] of shops.entries()) {
    const color = i > 3 ? '#462c2a' : paper, accent = i > 3 ? '#78354e' : gold;
    tile(id, i < 4 ? 1280 : 768, i < 4 ? 640 + i * 128 : 1536 + (i - 4) * 128, 768, 128, field, () => {
      const caption = ['C O P P E R P O T', 'Folio & Fern', id, 'H O P V I N E', 'Scoop Street', 'glazeworks'][i];
      word(caption, 384, 51, 76, color, i === 2 || i === 5 ? sans : serif, i === 1 || i === 4 ? 'bold italic' : 'bold', 686);
      word([...type].join('  '), 384, 103, 24, accent);
      for (const x of [111, 509]) fill(accent, x, 100, 148, 2);
    });
    tile(id + '-blade', 768 + 128 * i, 1792, 128, 256, field, () => {
      border(11, 11, 106, 234, color, 2);
      // A copper pot, a printer's italic, a lantern, a hop cone, ice cream, a glazed ring.
      if (i === 0) {
        circle(93, 80, 12, paper, 5); fill(paper, 38, 65, 49, 38); fill(paper, 35, 57, 55, 5);
        fill(paper, 57, 50, 13, 8); fill(paper, 28, 56, 7, 19); fill(paper, 33, 71, 9, 9);
      } else if (i === 1) word('&', 64, 82, 82, gold, serif, 'italic');
      else if (i === 2) {
        circle(64, 50, 10, gold, 3); fill(gold, 39, 59, 50, 5); fill(gold, 39, 106, 50, 5);
        for (const x of [44, 59, 74]) fill(paper, x, 66, 10, 38);
      } else if (i === 3) {
        for (let k = 0; k < 4; k++) for (const s of [-1, 1]) {
          g.save(); g.translate(64 + 11 * s, 100 - 15 * k); g.rotate(s * 0.67);
          g.beginPath(); g.ellipse(0, 0, 9, 16, 0, 0, Math.PI * 2); g.fillStyle = gold; g.fill();
          g.strokeStyle = field; g.lineWidth = 2; g.stroke(); g.restore();
        }
      } else if (i === 4) {
        for (let k = 0; k < 44; k++) fill('#9a543e', 44 + k * 0.45, 74 + k, 40 - 0.9 * k, 1);
        circle(64, 61, 24, paper); circle(64, 37, 7, '#ab343d');
      } else {
        circle(64, 78, 31, color); circle(64, 76, 26, '#ff7fa8'); circle(64, 77, 10, field);
        for (let k = 0; k < 9; k++) fill(paper, 61 + 20 * Math.cos(k * 0.7), 75 + 19 * Math.sin(k * 0.7), 6, 3);
      }
      word(type, 64, 156, 24, color, sans, 'bold', 91);
      for (const x of [44, 64, 84]) circle(x, 206, 3, accent);
    });
  }
  tile('bar', 1536, 1536, 512, 256, '#2c1f16', () => {
    for (let y = 101; y < 241; y += 120) {
      for (let x = 14; x < 489; x += 30) {
        const c = pick(['#63452c', '#996137', '#567156', '#374d49']), h = 39 + random() * 22;
        fill(c, x, y - h, 22, h); fill(c, x + 6, y - h - 23, 10, 24);
        fill(gold, x + 5, y - h - 24, 12, 6);
        fill(pick([paper, gold, '#ce7b46']), x + 1, y - 32, 20, 25);
        fill('#683123', x + 4, y - 26, 14, 5); fill('#ffdeb666', x + 2, y - h + 2, 3, h - 3);
      }
      fill('#d78c3b', 0, y, 512, 9); fill('#ffda79', 0, y, 512, 3);
    }
  });
  tile('flavours', 1536, 1792, 512, 192, '#fff1ce', () => {
    border(16, 15, 480, 162, '#a45f64');
    word('Fresh daily', 256, 56, 50, '#9b4653', serif, 'italic');
    for (const [i, text] of ['Peach', 'Pecan', 'Vanilla', 'Lemon'].entries()) {
      circle(88 + i * 112, 107, 19, ['#e59058', '#926042', '#eaca92', '#efc036'][i]);
      word(text, 88 + i * 112, 151, 22, '#693c3a', serif);
    }
  });
  for (const [i, [title, field, caption]] of [
    ['WEEKEND', '#953d30', 'THE  MARKET  ISSUE'], ['ARTS', navy, 'AFTER  HOURS'], ['DOWNTOWN', pine, 'CITY  WALKS'],
  ].entries()) {
    tile('news' + i, 256 * i, 1152, 256, 384, '#ecdfc5', () => {
      fill(field, 0, 0, 256, 72);
      word(title, 128, 43, 42, paper, serif, 'bold', 222);
      word(caption, 128, 96, 16, field);
      gradient(14, 116, 228, 129, '#de915a', '#ffca81', '#c6573b');
      circle(170, 167, 33, paper);
      for (let j = 0; j < 16; j++) {
        const h = 26 + random() * 70;
        fill(field, 14 + 14 * j, 245 - h, 16, h);
        for (let k = 0; k < 5; k++) if (k * 12 + 18 < h) fill(gold, 17 + j * 14, 229 - k * 12, 6, 5);
      }
      for (let j = 0; j < 3; j++) for (let k = 0; k < 13; k++) fill('#6a5e4c', 16 + j * 76, 262 + k * 8, 52 + random() * 18, 3);
    });
  }
  tile('parking', 768, 1152, 256, 384, navy, () => {
    circle(128, 119, 79, paper, 9); word('P', 129, 126, 132);
    word('2 HR', 128, 253, 57); word('PAY HERE', 128, 328, 37, gold);
  });
  tile('park', 1024, 1152, 1024, 256, '#173f34', () => {
    border(17, 17, 990, 222, '#e0b970', 4);
    word('WOODRUFF PARK', 508, 112, 99, paper, serif, 'normal', 899);
    word('D O W N T O W N    •    A T L A N T A', 512, 197, 29, gold);
  });
  tile('canopy', 1024, 1408, 1024, 128, navy, () => {
    word('P E A C H T R E E    S T R E E T', 512, 68, 48, paper);
  });
  tile('concert', 0, 1536, 384, 512, '#df7749', () => {
    circle(192, 281, 146, '#f8c977'); circle(192, 284, 109, '#162e38'); circle(192, 284, 50, '#db6e4b');
    for (let i = 0; i < 8; i++) circle(192, 284, 61 + i * 6, '#3b5b5a', 2);
    word('MUSIC', 192, 59, 91, '#142932'); word('I N   T H E   P A R K', 192, 124, 31);
    fill('#162e38', 0, 421, 384, 91);
    word('F R I D A Y S   A T   6', 192, 467, 27, gold);
  });
  tile('map', 384, 1536, 384, 512, '#e7dfc1', () => {
    fill(pine, 0, 0, 384, 84); word('PEACHTREE', 192, 45, 40);
    for (let i = 0; i < 6; i++) for (let k = 0; k < 7; k++) {
      fill(k === 4 && i === 2 ? '#82a157' : '#c3b798', 14 + i * 61, 93 + k * 52, 51, 42);
      fill('#d8ceb3', 19 + i * 61, 99 + k * 52, 29, 15);
    }
    fill('#b64630', 188, 94, 9, 358);
    for (const y of [131, 238, 345]) { circle(192, y, 17, '#b64630'); circle(192, y, 10, paper); }
    word('P A R K   W A L K', 192, 477, 25, pine);
  });
  tile('open', 1536, 1984, 128, 64, '#4f2423', () => {
    border(10, 10, 108, 44, '#ff9974', 3);
    word('O P E N', 64, 33, 31, '#ffdf99', sans, 'bold', 94);
  });
  tile('hours', 1664, 1984, 192, 64, teal, () => {
    word('H O U R S', 96, 19, 18, gold); word('DAILY   10 AM – 9 PM', 96, 43, 21, paper, sans, 'bold', 165);
  });
  tile('bus', 1856, 1984, 160, 64, '#0c323b', () => {
    fill('#ef9a40', 6, 5, 48, 54);
    word('12', 30, 34, 33, '#123236');
    word('CITY', 103, 22, 22);
    word('LOOP', 103, 44, 22, gold);
  });
  // A changeable letter board, enamel signs and two bills for the Lyric's evening programme.
  const garnet = '#771e29', coral = '#f54c40';
  tile('lyric', 0, 2048, 640, 128, garnet, () => {
    border(12, 10, 616, 108, gold, 5);
    for (const x of [87, 553]) for (let i = 0; i < 3; i++) {
      const w = 90 - 18 * Math.abs(i - 1);
      fill(gold, x - w / 2, 46 + i * 17, w, 5);
    }
    word('L Y R I C', 321, 72, 99, paper, serif, 'bold', 345);
  });
  tile('marquee', 0, 2176, 640, 128, '#ffebb0', () => {
    for (const y of [12, 64, 116]) fill('#be986a', 0, y, 640, 2);
    word('SOUTHBOUND   •   7:00', 320, 41, 42, '#201a1d');
    word('M O O N   R I S E   •   9 : 3 0', 320, 93, 35, '#201a1d');
  });
  tile('lyric-blade', 640, 2048, 128, 256, garnet, () => {
    for (const x of [17, 111]) fill(gold, x, 15, 3, 226);
    [...'LYRIC'].forEach((l, i) => word(l, 64, 41 + 45 * i, 49));
  });
  for (let i = 0; i < 2; i++) tile('film' + i, 768 + i * 192, 2048, 192, 256, i ? '#102c43' : '#e8b153', () => {
    circle(96, 115, 74, i ? paper : coral);
    if (i) {
      circle(73, 91, 62, '#102c43');
      for (let j = 0; j < 46; j++) circle(13 + random() * 167, 14 + random() * 124, 0.7 + random() * 1.6, paper);
    } else for (let j = 0; j < 9; j++) fill('#e8b153', 0, 112 + j * 8, 192, 2 + 0.36 * j);
    for (let j = 0; j <= 11; j++) {
      const h = 24 + random() * 58;
      fill(i ? '#071622' : '#442532', j * 16, 187 - h, 16, h);
      for (let k = 0; k < 4; k++) fill(gold, j * 16 + 4, 192 - h + 5 * k, 3, 2);
    }
    fill(i ? '#071622' : '#442532', 0, 185, 192, 71);
    word(i ? 'MOON RISE' : 'SOUTHBOUND', 96, 204, 27, paper, serif, 'bold', 161);
    word(i ? 'A  N I G H T  S T O R Y' : 'T H E  L A S T  T R A I N', 96, 233, 11, gold);
  });
  tile('garage', 1152, 2048, 512, 128, navy, () => {
    fill('#f09046', 8, 8, 110, 112);
    circle(63, 64, 43, paper, 5); word('P', 63, 69, 78);
    word('C E N T E R', 313, 39, 35, gold);
    word('PARKING', 313, 88, 59, paper);
  });
  tile('tickets', 1152, 2176, 256, 128, claret, () => {
    border(9, 9, 238, 110, gold, 4);
    word('B O X   O F F I C E', 128, 39, 23, gold);
    word('TICKETS', 128, 81, 42, paper, serif);
  });
  tile('gate', 1408, 2176, 256, 128, navy, () => {
    word('GATE', 128, 42, 36);
    fill(gold, 26, 67, 204, 3); word('CLOSED', 128, 94, 30, gold);
  });
  tile('shutter', 1664, 2048, 320, 256, '#151d23', () => {
    for (let y = 0; y < 256; y += 14) {
      gradient(0, y, 320, 10, '#4f5b5f', '#8f9898', '#394145');
      for (let j = 0; j < 21; j++) fill('#282f35', j * 16, y + 3, 12, 3);
    }
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = desk ? 8 : 4;
  map.name = 'Peachtree street artwork';
  return { map, tiles };
}
