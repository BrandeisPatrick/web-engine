// One granite outcrop inside the park loop. Positions in the same frame as the road bake.
// The cliff has a steep north face and a longer, wooded descent to the south.
import * as THREE from 'three';

const X = 11391, Z = -2622, RX = 347, RZ = 242;
export const insidePark = (x, z) => ((x - X) / 485) ** 2 + ((z - Z) / 413) ** 2 < 1;
const ridge = (a) => 1 + 0.048 * Math.sin(3 * a + 0.3) + 0.023 * Math.sin(6 * a) + 0.012 * Math.cos(9 * a);
const tau = Math.PI * 2;
const local = (a, r) => {
  const x = Math.cos(a) * RX * r, z = Math.sin(a) * RZ * r;
  return [X + x * 0.982 - z * 0.19, Z + x * 0.19 + z * 0.982];
};

// Fine quartz speckle on the coarse mineral veins. Mipmaps keep a distant summit steady in motion.
function granite() {
  const n = 256, pixels = new Uint8Array(n * n * 4);
  let seed = 501;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const t = (seed = seed * 16807 % 2147483647) / 2147483647;
    const u = tau * i / n, v = tau * j / n, y = v + 0.38 * Math.sin(u) + 0.064 * Math.sin(4 * u + v);
    const q = 203 + 13 * Math.cos(y * 3) + 8 * Math.cos(y * 7 + u) + 9 * Math.sin(3 * u + 2 * v)
      + 6 * Math.sin(11 * u - y * 13) + (t < 0.065 ? -73 : 32 * t - 12);
    const k = (j * n + i) * 4;
    pixels[k] = pixels[k + 1] = pixels[k + 2] = Math.min(255, q);
    pixels[k + 3] = 255;
  }
  const m = new THREE.DataTexture(pixels, n, n);
  m.wrapS = m.wrapT = THREE.RepeatWrapping;
  m.generateMipmaps = true; m.minFilter = THREE.LinearMipmapLinearFilter; m.magFilter = THREE.LinearFilter;
  m.needsUpdate = true;
  return m;
}

export function graniteDome({ offset, colliders }) {
  const geo = new THREE.BufferGeometry(), xyz = [], uv = [], colors = [], ix = [];
  const N = 144, R = 40, rock = new THREE.Color(), warm = new THREE.Color(0xc5bcac), grey = new THREE.Color(0x757680);
  const moss = new THREE.Color(0x4f5935);
  let seed = 115;
  for (let j = 0; j <= R; j++) for (let i = 0; i <= N; i++) {
    const a = i % N / N * tau, t = j / R, s = Math.sin(a);
    const r = Math.sin(t * Math.PI * 0.5) * ridge(a);
    const [x, z] = local(a, r), u = x - X, v = z - Z;
    const fissure = 0.5 + 0.5 * Math.sin(21 * a + t * 1.1 + 2.3 * Math.sin(4 * a));
    const vein = 0.5 + 0.5 * Math.cos(91 * a + 1.5 * Math.sin(3 * t + a * 14) + 0.6 * Math.cos(11 * a));
    const y = 122 * Math.pow(Math.max(0, Math.cos(t * Math.PI * 0.5)), 1.19 + s * 0.36)
      + (1 - t) * (u * 0.08 - v * 0.035) - 5
      + (3.8 * Math.sin(u * 0.033 + v * 0.014) + 2 * Math.sin(v * 0.094 - u * 0.049) + 2.4 * vein) * t;
    const streak = 0.47 * vein + 0.53 * fissure;
    const shade = (seed = seed * 16807 % 2147483647) / 2147483647;
    rock.copy(warm).lerp(grey, 0.11 + 0.85 * streak * t).multiplyScalar(0.81 + 0.31 * shade);
    rock.lerp(moss, THREE.MathUtils.smoothstep(30 - y + 38 * s + 17 * streak, 0, 52));
    xyz.push(u, y, v); colors.push(rock.r, rock.g, rock.b);
    uv.push(i * 13 / N, t * 5.5);
    if (j && i) {
      const k = j * (N + 1) + i, p = k - N - 1;
      ix.push(p - 1, k, k - 1);
      if (j > 1) ix.push(p - 1, p, k);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(ix); geo.computeVertexNormals();
  // Both edges of the texture seam share one normal and the crown is a single smooth point.
  const n = geo.getAttribute('normal');
  for (let i = 0; i <= N; i++) n.setXYZ(i, 0, 1, 0);
  for (let j = 1; j <= R; j++) {
    const a = j * (N + 1), b = a + N;
    const m = new THREE.Vector3().fromBufferAttribute(n, a).add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize();
    n.setXYZ(a, m.x, m.y, m.z); n.setXYZ(b, m.x, m.y, m.z);
  }
  const map = granite();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, map, bumpMap: map, bumpScale: 0.32 }));
  mesh.name = 'Stone Mountain • granite dome';
  mesh.position.set(X - offset.x, 0, Z - offset.z);
  mesh.receiveShadow = mesh.castShadow = true;
  // Keep vehicles out of the cliff. The ring lies well inside the park road.
  for (let i = 0; i < 360; i++) {
    const a = tau * i / 360, [x, z] = local(a, ridge(a));
    const [u, v] = local(a + tau / 360, ridge(a + tau / 360));
    colliders.add(Math.min(x, u) - offset.x - 0.4, -2, Math.max(x, u) - offset.x + 0.4, 18,
      Math.min(z, v) - offset.z - 0.4, Math.max(z, v) - offset.z + 0.4, 1);
  }
  return mesh;
}

export function parkTrees(map) {
  let seed = 7167;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 3400; i++) {
    const a = rnd() * tau;
    const [x, z] = local(a, ridge(a) + 0.01 + 0.68 * rnd());
    if (Math.abs(x - 11215) < 75 && z < -2935) continue;
    map.trees.push([x, z, 'wood']);
  }
}
