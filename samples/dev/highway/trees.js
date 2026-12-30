// Crossed, locally painted foliage. The transition needs only one forest
// texture and a handful of triangles per tree even with a long sightline.
import * as T from 'three';
import { paint, random } from './art.js';

export function trees() {
  const rng = random(919);
  const map = paint(1536, 768, ctx => {
    function stroke(x, y, u, v, width, shade) {
      ctx.lineWidth = width; ctx.strokeStyle = shade;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(u, v); ctx.stroke();
    }
    function spray(x, y, w, h, shades) {
      for (let i = 0; i < 95; i++) {
        const t = rng() * 6.283, r = Math.sqrt(rng()), a = x + Math.sin(t) * w * r, b = y + Math.cos(t) * h * r;
        const hue = Math.max(0, Math.min(3, Math.floor((1 - Math.cos(t) * r) * 1.42 + rng())));
        ctx.fillStyle = shades[hue];
        ctx.beginPath(); ctx.ellipse(a, b, 2 + rng() * 6, 2 + rng() * 5, t, 0, 6.29); ctx.fill();
      }
    }
    for (let type = 0; type < 4; type++) {
      ctx.save(); ctx.translate(192 + type * 384, 0); ctx.beginPath(); ctx.rect(-190, 0, 380, 768); ctx.clip();
      const palm = type === 3;
      for (let y = 0; y < 730; y += 17) {
        const x = palm ? 17 * Math.sin(y * .0045) : 0, w = 7 + .018 * y;
        stroke(x, y, x, y + 20, w, '#423a30'); stroke(x + w * .32, y, x + w * .32, y + 20, w * .28, '#94735a');
      }
      if (palm) {
        for (let i = 0; i < 21; i++) {
          const scale = (i % 2 ? -1 : 1) * (.38 + rng() * .64);
          const h = 35 + rng() * 112;
          for (let k = 0; k < 48; k++) {
            const t = k / 48, x = 8 + t * scale * 171, y = 144 - h * Math.sin(t * 2.96) + t * 48;
            const c = ['#1c4232', '#395430', '#708044', '#919553'][i % 4];
            stroke(x, y, x + 15 * scale, y + (18 + rng() * 41) * (1 - t * .7), 3, c);
            stroke(x, y, x + 3, y - 11, 3, c);
          }
        }
        ctx.clearRect(-16, 0, 30, 67);
      } else if (type === 2) {
        const colours = ['#263729', '#42532b', '#757d36', '#9d9948'];
        ctx.clearRect(-10, 0, 20, 45);
        for (let j = 0; j < 90; j++) {
          const a = rng() * 6.283, r = Math.sqrt(rng()), x = Math.sin(a) * r * 138, y = 283 + Math.cos(a) * r * 209;
          stroke(0, 545, x, y, rng() * 5 + 2, '#3f3d2c');
          spray(x, y, 34 + rng() * 24, 45 + rng() * 29, colours);
        }
      } else {
        const colours = type ? ['#202e27', '#324636', '#4b5d38', '#717744'] : ['#17282b', '#2a4036', '#425d41', '#63764f'];
        for (let j = 0; j < 170; j++) {
          const t = rng(), y = 22 + t * (type ? 613 : 536);
          const x = (j % 2 ? -1 : 1) * (10 + t * 137) * (.4 + .6 * rng());
          stroke(0, y, x, y + 23, 5, '#263328');
          spray(x * .69, y + 14, Math.abs(x) * .39 + 12, 14 + 14 * t, colours);
        }
      }
      ctx.restore();
    }
  });
  return new T.MeshBasicMaterial({ map, alphaTest: .42, side: T.DoubleSide, vertexColors: true });
}

export class Grove {
  position = []; uv = []; tint = []; index = [];
  add(p, rng, palm, low = false) {
    const type = palm ? 3 : Math.floor(rng() * 3);
    const height = low ? 1.75 + 3.3 * rng() : 7 + 13 * rng();
    const width = low ? height * 1.31 : height * [ .24, .28, .42, .33 ][type], angle = rng() * .5;
    const lo = (type + .006) / 4, hi = (type + .994) / 4;
    const shade = .57 + rng() * .62;
    for (const a of [angle, angle + 1.57]) {
      const x = width * Math.cos(a), z = width * Math.sin(a), n = this.position.length / 3;
      for (const t of [0, 1]) for (const side of [-1, 1]) {
        this.position.push(p.x + x * side, p.y + height * t, p.z + z * side);
        this.uv.push(side === 1 ? hi : lo, t);
        const v = shade * (.51 + .76 * t);
        this.tint.push(v, v * .93, v * .85);
      }
      this.index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  }
  mesh(material) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.tint, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    geometry.setIndex(this.index);
    return new T.Mesh(geometry, material);
  }
}
