// The driver's own tag. Reuse the plate UVs and its hood lamp on every car.
// The lower half of the same sheet holds the original Torval lettering
// and small brushed-metal trim level badge. Repaint only on a car swap.
import { CanvasTexture, SRGBColorSpace } from 'three';

const MARKS = {
  'pickup-crew': ['ATL 404', 'FULTON', '4x4', [0, .656, 1.25, .626]],
  'v8-coupe': ['V8  285', 'DEKALB', 'GT 8', [.957, .536, .798, .591]],
  saloon: ['GA  400', 'FULTON', 'T6', [.991, .508, .766, .571]],
  crossover: ['OAK 85', 'DEKALB', 'AWD', [1.054, .527, .774, .599]],
};

export function plateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  const map = new CanvasTexture(canvas);
  map.name = 'Atlanta · vehicle tag';
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  ctx.textAlign = 'center';
  function lettering(title, size, width, y, color) {
    ctx.save();
    ctx.font = '900 ' + size + 'px Arial, sans-serif';
    ctx.translate(192, y);
    ctx.scale(width / Math.max(1, ctx.measureText(title).width), 1);
    ctx.fillStyle = '#fff';
    ctx.fillText(title, 0, 1.8);
    ctx.fillStyle = color;
    ctx.fillText(title, 0, 0);
    ctx.restore();
  }
  function write(id) {
    const [number, county, trim, layout] = MARKS[id] || MARKS['pickup-crew'];
    ctx.clearRect(0,0,384,384);
    ctx.fillStyle = '#171a1f';
    ctx.fillRect(0, 0, 384, 192);
    const ink = ctx.createLinearGradient(0, 0, 0, 192);
    for (const [y, col] of [[0, '#849497'], [.18, '#f4fafc'], [.56, '#fffff8'], [1, '#c8c8ac']]) ink.addColorStop(y, col);
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.roundRect(7, 6, 370, 180, 12);
    ctx.fill();
    ctx.strokeStyle = '#9ca49a';
    ctx.lineWidth = 2;
    ctx.stroke();
    // A pale peach watermark between the groups of letters.
    ctx.fillStyle = '#f5b77c';
    ctx.beginPath();
    ctx.arc(192, 99, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#56825a';
    ctx.beginPath();
    ctx.ellipse(207, 62, 21, 6, -.52, 0, Math.PI * 2);
    ctx.fill();
    for (const x of [54, 330]) {
      for (const y of [25, 168]) {
        ctx.fillStyle = '#27373c';
        ctx.fillRect(x - 9, y - 4, 18, 10);
        ctx.fillStyle = '#d3d2c5';
        ctx.fillRect(x - 5, y - 4, 10, 8);
      }
    }
    ctx.fillStyle = '#e48642';
    ctx.fillRect(308, 149, 42, 28);
    lettering('GEORGIA', 30, 164, 35, '#653924');
    lettering(county, 23, 122, 177, '#294a33');
    lettering(number, 129, 325, 139, '#0b1723');
    // Alpha gives the silhouette of each letter. Shade the bevels in
    // the shader from its position on the tail panel.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 56px Arial, sans-serif';
    for (let i=0; i<6; i++) ctx.fillText('TORVAL'[i], 42+i*60, 260);
    ctx.save();
    ctx.transform(1,0,-.2,1,55,256);
    ctx.fillStyle = '#d51e12';
    ctx.fillRect(32,48,24,58);
    ctx.fillStyle = '#fc7828';
    ctx.fillRect(64,48,12,58);
    ctx.font = '900 80px Arial, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(trim,180,105);
    ctx.restore();
    map.needsUpdate = true;
    return layout;
  }
  return { map, write };
}
