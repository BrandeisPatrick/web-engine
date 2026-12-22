// Signs, boards and printed panels of the roadside stores. Painted once at load
// into one square atlas, half size on phones. The white bottom-right corner is
// for solid paint, as in the other street atlases.
import * as THREE from 'three';
import { STORES, SERVICES, FUEL } from './brands.js';

const S = 1024;
const sans = 'Futura, "Avenir Next", "Trebuchet MS", Arial, sans-serif',
  heavy = '"Avenir Next", "Trebuchet MS", Arial, sans-serif',
  serif = 'Rockwell, "American Typewriter", Georgia, serif',
  round = '"Arial Rounded MT Bold", "Avenir Next", Arial, sans-serif',
  script = '"Apple Chancery", "Snell Roundhand", "Brush Script MT", Georgia, serif';

export function storeArt(desk) {
  const canvas = document.createElement('canvas'), tiles = {}, scale = desk ? 1 : 0.5;
  canvas.width = canvas.height = S * scale;
  const g = canvas.getContext('2d', { alpha: false });
  g.scale(scale, scale);
  const fill = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  fill('#ffffff', 0, 0, S, S);
  function tile(id, x, y, w, h, bg, paint) {
    const e = 3;
    if (tiles[id] || x + w > S || y + h > S) throw Error('Store artwork does not fit ' + id);
    tiles[id] = { u0: (x + e) / S, v0: 1 - (y + h - e) / S, u1: (x + w - e) / S, v1: 1 - (y + e) / S };
    g.save(); g.translate(x, y);
    g.beginPath(); g.rect(0, 0, w, h); g.clip(); fill(bg, 0, 0, w, h);
    paint(w, h); g.restore();
  }
  function word(str, x, y, px, color, family = sans, style = 'bold', max = 2000, align = 'center') {
    g.fillStyle = color; g.font = `${style} ${px}px ${family}`;
    g.textAlign = align; g.textBaseline = 'middle'; g.fillText(str, x, y, max);
  }
  const shape = (points, color) => {
    g.beginPath(); points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath();
    g.fillStyle = color; g.fill();
  };
  const disc = (x, y, r, color) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = color; g.fill(); };
  function pane(x, y, w, h, r, color, line = 0) {
    g.beginPath(); g.moveTo(x + r, y);
    for (const [a, b, c, d] of [[x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y], [x, y, x + w, y]]) g.arcTo(a, b, c, d, r);
    g.closePath();
    if (line) { g.strokeStyle = color; g.lineWidth = line; g.stroke(); } else { g.fillStyle = color; g.fill(); }
  }

  // ---- marks, on a square of the given size
  const marks = {
    lodestar(x, y, k, c) {
      const p = [[0, -1], [0.17, -0.17], [1, 0], [0.17, 0.17], [0, 1], [-0.17, 0.17], [-1, 0], [-0.17, -0.17]];
      shape(p.map(([u, v]) => [x + u * k, y + v * k]), c[1]);
      for (const i of [0, 2, 4, 6]) shape([[x, y], ...[p[i], p[i + 1]].map(([u, v]) => [x + u * k, y + v * k])], c[2]);
    },
    trailhead(x, y, k, c) {
      pane(x - 0.85 * k, y, 0.72 * k, 1.05 * k, 3, c[2]); pane(x + 0.02 * k, y - 1.05 * k, 0.72 * k, 1.05 * k, 3, c[2]);
    },
    // Four sails round a pin.
    merriday(x, y, k, color, pin) {
      for (let i = 0; i < 4; i++) {
        g.save(); g.translate(x, y); g.rotate(i * Math.PI / 2);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -k); g.quadraticCurveTo(0.95 * k, -0.95 * k, 0.86 * k, -0.2 * k); g.closePath();
        g.fillStyle = color; g.fill(); g.restore();
      }
      disc(x, y, k * 0.15, pin);
    },
    // A camp kettle: bail handle, lid, body and spout.
    pinekettle(x, y, k, color, back) {
      g.strokeStyle = color; g.lineWidth = k * 0.1; g.beginPath(); g.arc(x, y - 0.2 * k, 0.56 * k, Math.PI * 1.06, Math.PI * 1.94); g.stroke();
      shape([[x - 0.46 * k, y - 0.2 * k], [x + 0.46 * k, y - 0.2 * k], [x + 0.72 * k, y + 0.72 * k], [x - 0.72 * k, y + 0.72 * k]], color);
      shape([[x + 0.5 * k, y + 0.25 * k], [x + 1.02 * k, y - 0.22 * k], [x + 1.12 * k, y - 0.08 * k], [x + 0.62 * k, y + 0.55 * k]], color);
      pane(x - 0.36 * k, y - 0.34 * k, 0.72 * k, 0.12 * k, 2, color); disc(x, y - 0.4 * k, 0.09 * k, color);
      shape([[x, y - 0.1 * k], [x + 0.26 * k, y + 0.5 * k], [x - 0.26 * k, y + 0.5 * k]], back);
    },
  };

  // ---- the filling stations: canopy lettering, the head of the pole sign, and prices
  const write = {
    lodestar(w, h, c, k) { marks.lodestar(h * 0.62, h / 2, h * 0.36, c); word('LODESTAR', h * 1.1, h * 0.54, h * 0.6 * k, c[1], sans, 'italic bold', w - h * 1.3, 'left'); },
    amberway(w, h, c, k) {
      word('amberway', w / 2, h * 0.5, h * 0.72 * k, c[1], heavy, 'italic 900', w * 0.84);
      const all = g.measureText('amberway').width, part = g.measureText('amber').width, fit = Math.min(1, w * 0.84 / all);
      g.save(); g.beginPath(); g.rect(w / 2 - all * fit / 2 - 4, 0, part * fit + 5, h); g.clip();
      word('amberway', w / 2, h * 0.5, h * 0.72 * k, c[2], heavy, 'italic 900', w * 0.84); g.restore();
      fill(c[0], 0, h * 0.6, w, h * 0.035); fill(c[0], 0, h * 0.69, w, h * 0.025);
    },
    trailhead(w, h, c, k) { marks.trailhead(h * 0.62, h / 2, h * 0.32, c); word('TRAILHEAD', h * 1.12, h * 0.54, h * 0.62 * k, c[1], '"DIN Condensed", "Arial Narrow", Arial, sans-serif', 'bold', w - h * 1.3, 'left'); },
  };
  FUEL.forEach((id, i) => {
    const c = STORES[id].colours;
    tile(id, 0, i * 64, 512, 64, c[0], (w, h) => write[id](w, h, c, 1));
    tile(id + '-head', 512 + (i % 2) * 256, i < 2 ? 0 : 864, 256, 128, c[0], (w, h) => {
      if (id === 'amberway') { write[id](w, h, c, 0.62); fill(c[2], 0, 0, w, 9); fill(c[2], 0, h - 9, w, 9); return; }
      marks[id](w / 2, 44, id === 'lodestar' ? 36 : 25, c); word(STORES[id].name, w / 2, 103, 32, c[1], sans, id === 'lodestar' ? 'italic bold' : 'bold', 226);
    });
  });
  tile('prices', 768, 128, 256, 192, '#101416', () => {
    for (const [i, [name, price]] of [['REGULAR', '3.09'], ['PLUS', '3.49'], ['DIESEL', '3.79']].entries()) {
      const y = 33 + i * 63;
      word(name, 12, y, 22, '#f4f0e4', heavy, 'bold', 96, 'left');
      pane(112, y - 26, 134, 52, 4, '#050707'); word(price, 171, y + 3, 47, i === 2 ? '#7fe08a' : '#ffb347', '"Menlo", "Courier New", monospace', 'bold', 112);
      word('9', 236, y - 12, 18, i === 2 ? '#7fe08a' : '#ffb347', heavy);
      if (i) fill('#2b3236', 8, y - 32, 240, 2);
    }
  });
  // One face of a dispenser: screen, card slot, three grades, two nozzles.
  tile('pump', 512, 128, 128, 192, '#e6e7e4', () => {
    fill('#22282b', 10, 10, 108, 52); fill('#bfe0d2', 16, 15, 96, 19); word('$ 24.18', 64, 25, 15, '#123027', '"Menlo", monospace'); fill('#a8cbd6', 16, 39, 45, 17); fill('#41494d', 67, 39, 45, 17);
    for (const [i, c] of ['#d8d9d2', '#d9b14a', '#3c8d58'].entries()) { pane(14 + i * 35, 70, 30, 21, 4, c); word(['87', '91', 'D'][i], 29 + i * 35, 81, 14, '#1c2124', heavy); }
    for (const x of [8, 76]) { fill('#1a1f22', x, 101, 44, 80); pane(x + 10, 110, 24, 13, 3, x < 40 ? '#2a2f31' : '#33794c'); fill('#3a4145', x + 17, 121, 10, 34); g.strokeStyle = '#0c0e10'; g.lineWidth = 5; g.beginPath(); g.arc(x + 22, 158, 13, 0, Math.PI); g.stroke(); }
    fill('#8b9296', 0, 184, 128, 8);
  });
  tile('ice', 640, 128, 64, 96, '#dcecf3', () => { word('ICE', 32, 26, 27, '#1d5f9e', heavy, '900'); for (const y of [44, 68]) { fill('#8fb4c6', 5, y, 26, 22); fill('#8fb4c6', 33, y, 26, 22); fill('#c9e0ea', 7, y + 2, 22, 18); fill('#c9e0ea', 35, y + 2, 22, 18); } });
  tile('poster-a', 704, 128, 64, 96, '#f2c14e', () => { word('2 for', 32, 21, 17, '#7b1e22', heavy); word('$3', 32, 51, 40, '#7b1e22', heavy, '900'); fill('#7b1e22', 8, 76, 48, 12); });
  tile('poster-b', 640, 224, 64, 96, '#24423f', () => { word('HOT', 32, 20, 20, '#ffe5b0', heavy, '900'); disc(32, 56, 19, '#e98f3f'); disc(32, 56, 11, '#6a3a1f'); word('FRESH', 32, 85, 13, '#ffe5b0', heavy); });
  tile('poster-c', 704, 224, 64, 96, '#ffffff', () => { fill('#c5202b', 0, 0, 64, 40); word('SALE', 32, 21, 22, '#ffffff', heavy, '900', 58); fill('#e4d2c2', 10, 50, 44, 36); fill('#b98c72', 20, 58, 24, 28); });
  tile('stopwell', 0, 192, 384, 64, STORES.stopwell.colours[0], (w, h) => {
    const c = STORES.stopwell.colours; word('ST PWELL', w / 2, 35, 47, c[1], heavy, '900', 336);
    const all = Math.min(336, g.measureText('ST PWELL').width), a = g.measureText('ST').width; const x = w / 2 - all / 2 + a + 13;
    disc(x, 34, 17, c[2]); disc(x, 34, 7, c[0]);
  });
  tile('enter', 384, 192, 128, 32, '#f4f1e8', () => { word('OPEN 24 HRS', 64, 17, 17, '#7b1e22', heavy, '900', 118); });
  tile('clearance', 384, 224, 128, 32, '#f2c230', () => { for (let i = -1; i < 9; i++) shape([[i * 32, 32], [i * 32 + 16, 0], [i * 32 + 30, 0], [i * 32 + 14, 32]], '#22272a'); fill('#f2c230', 22, 5, 84, 22); word("9' - 0\"", 64, 17, 17, '#22272a', heavy, '900'); });

  // ---- the coffee house: carved plaque, word sign, menu
  const pine = STORES.pinekettle.colours;
  tile('pinekettle', 0, 256, 512, 80, pine[0], (w, h) => { word('PINE  KETTLE', w / 2, h * 0.53, 52, pine[1], serif, 'bold', 440); });
  tile('kettle', 0, 336, 160, 160, pine[0], () => { pane(9, 9, 142, 142, 10, pine[2], 5); marks.pinekettle(76, 66, 36, pine[1], pine[0]); word('PINE KETTLE', 80, 121, 17, pine[1], serif, 'bold', 118); word('COFFEE HOUSE', 80, 138, 10, pine[2], heavy, 'bold', 118); });
  const menu = (accent, ink, title, foods) => () => {
    word(title, 128, 17, 18, accent, heavy, '900'); fill(accent, 10, 31, 236, 2);
    for (let i = 0; i < 3; i++) {
      const x = 8 + i * 82; pane(x, 38, 76, 48, 4, foods[i]); disc(x + 38, 62, 15, i === 1 ? '#f3dfb4' : '#8b5130'); disc(x + 38, 59, 10, i === 1 ? '#b1552d' : '#e9c58f');
      for (let j = 0; j < 4; j++) { fill(ink, x + 3, 95 + j * 14, 42 - (j * 7 + i * 5) % 16, 4); fill(accent, x + 58, 95 + j * 14, 15, 4); }
    }
  };
  tile('menu-coffee', 160, 336, 256, 160, '#1d2a25', menu(pine[2], pine[1], 'ORDER HERE', ['#3f5a4c', '#5a4634', '#40564f']));
  tile('menu-burger', 416, 336, 256, 160, '#1b1b1b', menu('#ffb400', '#ffffff', 'ORDER HERE', ['#5a2320', '#574215', '#3b3b3b']));
  tile('drive', 768, 864, 128, 64, '#f4ead2', () => { word('DRIVE', 46, 22, 21, '#23302b', heavy, '900', 80); word('THRU', 46, 44, 21, '#23302b', heavy, '900', 80); shape([[92, 12], [120, 32], [92, 52], [92, 40], [82, 40], [82, 24], [92, 24]], '#b8622a'); });
  tile('slats', 672, 336, 96, 160, '#a96f42', () => {
    let seed = 91; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 12; i++) { fill(['#b27a4a', '#9b6238', '#bd8655', '#a56c40'][Math.floor(rnd() * 4)], i * 8, 0, 7, 160); fill('#4e2f1c', i * 8 + 7, 0, 1.4, 160); for (let k = 0; k < 7; k++) fill('#5b361f30', i * 8 + rnd() * 6, rnd() * 160, 1, 20 + rnd() * 50); }
  });

  // ---- the red discount store
  const red = STORES.merriday.colours;
  tile('merriday', 512, 496, 512, 128, red[0], (w, h) => { marks.merriday(66, 64, 43, red[1], red[0]); word('merriday', 134, 66, 88, red[1], round, 'bold', 354, 'left'); });
  tile('pinwheel', 768, 336, 160, 160, '#f5f3ee', () => marks.merriday(80, 80, 64, red[0], '#f5f3ee'));
  tile('merriday-white', 0, 496, 512, 128, '#f5f3ee', () => { marks.merriday(66, 64, 43, red[0], '#f5f3ee'); word('merriday', 134, 66, 88, red[0], round, 'bold', 354, 'left'); });
  tile('departments', 0, 624, 512, 40, '#f5f3ee', () => { word('HOME        GROCERY        PHARMACY        GARDEN', 256, 21, 21, red[0], heavy, 'bold', 490); });
  tile('return', 928, 336, 96, 160, red[0], () => { word('CART', 48, 26, 25, '#fff', heavy, '900'); word('RETURN', 48, 52, 19, '#fff', heavy, '900'); g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.moveTo(16, 82); g.lineTo(28, 82); g.lineTo(38, 120); g.lineTo(74, 120); g.lineTo(82, 90); g.lineTo(31, 90); g.stroke(); disc(43, 135, 6, '#fff'); disc(70, 135, 6, '#fff'); });

  // ---- burgers, prescriptions, groceries and the small shops
  const amber = STORES.smashline.colours;
  tile('smashline', 0, 664, 512, 96, amber[1], (w) => { word('smashline', w / 2, 42, 72, amber[0], sans, 'italic bold', 440); shape([[72, 80], [444, 80], [441, 91], [69, 91]], amber[2]); });
  tile('smash', 512, 624, 160, 136, amber[0], () => { word('smash', 80, 42, 47, amber[1], sans, 'italic bold', 140); word('line', 80, 84, 47, amber[1], sans, 'italic bold', 140); shape([[22, 116], [140, 116], [138, 126], [20, 126]], amber[2]); });
  const sage = STORES.sagebrook.colours;
  tile('sagebrook', 672, 624, 352, 72, sage[0], (w, h) => {
    word('sagebr', 26, h * 0.52, 47, sage[1], heavy, '600', 178, 'left'); const x = 26 + Math.min(178, g.measureText('sagebr').width);
    g.lineWidth = 6; for (const [i, c] of [sage[1], sage[2]].entries()) { g.strokeStyle = c; g.beginPath(); g.arc(x + 17 + i * 21, h * 0.55, 13, 0, Math.PI * 2); g.stroke(); } word('k', x + 56, h * 0.52, 47, sage[1], heavy, '600', 40, 'left');
  });
  tile('pharmacy', 672, 696, 352, 64, '#f6f7f2', () => { word('PHARMACY', 176, 34, 38, sage[0], heavy, '900', 320); });
  const plum = STORES.sweetgum.colours;
  tile('sweetgum', 0, 760, 512, 104, plum[0], (w) => { word('Sweetgum', w / 2, 47, 72, plum[1], script, 'bold', 420); g.strokeStyle = plum[2]; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(110, 88); g.quadraticCurveTo(230, 72, 330, 90); g.stroke(); });
  tile('market', 512, 760, 256, 52, '#f7ecd6', () => { word('FRESH MARKET', 128, 28, 27, plum[0], heavy, '900', 232); });
  tile('produce', 768, 760, 256, 104, '#4d3a2b', () => {
    const c = ['#c23b2c', '#e3a93a', '#6f9a3d', '#d9772f', '#8a4a6a']; for (let i = 0; i < 5; i++) { fill('#7d6047', 4 + i * 50, 24, 46, 72); for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) disc(12 + i * 50 + x * 14 + (y % 2) * 5, 34 + y * 14, 8, c[(i + (x * y) % 2) % 5]); } fill('#f7ecd6', 0, 0, 256, 18); word('FARM PICKED TODAY', 128, 10, 13, plum[0], heavy, '900', 230);
  });
  tile('awning', 512, 812, 256, 52, '#ffffff', () => { for (let i = 0; i < 8; i++) fill(i % 2 ? '#f6efe0' : plum[0], i * 32, 0, 32, 52); });
  SERVICES.forEach((name, i) => tile(name, (i % 2) * 256, 864 + Math.floor(i / 2) * 48, 256, 48, ['#214f6b', '#8c3f5f', '#2f6b4a', '#c7782a'][i], () => word(name, 128, 26, 29, '#fff8e8', heavy, '900', 232)));

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = desk ? 8 : 4; map.name = 'Roadside store signs';
  return { map, tiles };
}
