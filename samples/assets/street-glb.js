// The library shows one placement of each street model. Convert its packed draws into
// ordinary glTF meshes, in metres, without the studio or game shaders. Only on download.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

// Each printed face occupies one atlas rectangle. Crop just the signs belonging to this
// piece, so a book cart or a lamp never carries all the shop windows with it.
function artwork({ map, tiles }) {
  const source = map.image, corners = new Map(), maps = new Map();
  const key = (u, v) => Math.round(u * 8192) + 16384 * Math.round(v * 8192);
  for (const [id, { u0, u1, v0, v1 }] of Object.entries(tiles)) {
    for (const u of [u0, u1]) for (const v of [v0, v1]) corners.set(key(u, v), { id, u: +(u === u1), v: +(v === v1) });
  }
  return {
    at: (u, v) => corners.get(key(u, v)),
    map(id) {
      if (!id) return null;
      if (maps.has(id)) return maps.get(id);
      const { u0, u1, v0, v1 } = tiles[id], c = document.createElement('canvas');
      c.width = Math.round((u1 - u0) * source.width); c.height = Math.round((v1 - v0) * source.height);
      c.getContext('2d').drawImage(source, u0 * source.width, (1 - v1) * source.height,
        c.width, c.height, 0, 0, c.width, c.height);
      const t = new THREE.CanvasTexture(c);
      t.name = id; t.colorSpace = THREE.SRGBColorSpace;
      maps.set(id, t);
      return t;
    },
  };
}

export function streetObject(kit, name) {
  const root = new THREE.Group(), art = artwork(kit.art);
  root.name = name;
  for (const { batch, id } of kit.draws) {
    const range = batch.getGeometryRangeAt(batch.getGeometryIdAt(id));
    const { vertexStart: start, vertexCount: n, indexStart, indexCount } = range;
    const { position, normal, color, uv, aFinish } = batch.geometry.attributes;
    const transparent = batch.material.transparent;
    const g = new THREE.BufferGeometry(), groups = new Map();
    // Expand the game's signed 8-bit normals to unit float vectors for standard glTF readers.
    for (const [key, a] of Object.entries({ position, normal, color })) {
      const dst = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
      for (let i = 0; i < n; i++) dst.setXYZ(i, a.getX(i + start), a.getY(i + start), a.getZ(i + start));
      g.setAttribute(key, dst);
    }
    g.normalizeNormals();
    const coords = new THREE.BufferAttribute(new Float32Array(2 * n), 2);
    for (let i = 0; i < n; i++) {
      const p = art.at(uv.getX(i + start), uv.getY(i + start));
      if (p) coords.setXY(i, p.u, p.v);
    }
    g.setAttribute('uv', coords);
    // Finish is constant on a face except for the fountain's moving glints. Freeze those
    // at a moderate brightness and retain the solid colours in the vertex data.
    const index = batch.geometry.index;
    for (let k = indexStart; k < indexStart + indexCount; k += 3) {
      const j = index.getX(k), tile = art.at(uv.getX(j), uv.getY(j))?.id;
      const roughness = aFinish.getX(j), metalness = aFinish.getY(j);
      const glow = aFinish.getW(j) > 0.99 ? 0.41 : aFinish.getW(j) + aFinish.getZ(j) * 4 * kit.clock.value;
      const tint = new THREE.Color().fromBufferAttribute(color, j);
      const key = [tile, roughness, metalness, glow, glow && tint.getHex()].join('/');
      if (!groups.has(key)) {
        const map = art.map(tile);
        const material = new THREE.MeshStandardMaterial(transparent
          ? { transparent, opacity: batch.material.opacity, roughness: 0.31, metalness: 0.12, vertexColors: true }
          : { map, roughness, metalness, vertexColors: true, emissive: tint, emissiveIntensity: glow, emissiveMap: glow ? map : null });
        material.name = tile || (transparent ? 'Glass' : glow ? 'Lighting' : metalness > 0.5 ? 'Metal' : 'Paint');
        groups.set(key, { material, indices: [] });
      }
      groups.get(key).indices.push(j - start, index.getX(k + 1) - start, index.getX(k + 2) - start);
    }
    const order = [], materials = [];
    for (const { material, indices } of groups.values()) {
      g.addGroup(order.length, indices.length, materials.length);
      materials.push(material);
      for (const i of indices) order.push(i);
    }
    g.setIndex(order);
    const mesh = new THREE.Mesh(g, materials);
    mesh.name = (transparent ? 'Glass ' : 'Structure ') + (id + 1);
    batch.getMatrixAt(id, mesh.matrix);
    mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    root.add(mesh);
  }
  return root;
}

export function streetGLB(kit, name) {
  return new GLTFExporter().parseAsync(streetObject(kit, name), { binary: true });
}
