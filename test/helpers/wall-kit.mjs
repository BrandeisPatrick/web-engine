// The retaining-wall kit in Node (world/WallKit.js loadWallKit without its pictures): with it a cutting's walls and the
// barriers at their feet are laid as a game lays them (MapWorld o.walls), colliders and all.
import fs from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export async function wallKit() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  // (in the place of three's own WebP plugin, which would be asked first and decode)
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(null) }));
  const b = fs.readFileSync(new URL('../../samples/public/roadside/wall-kit.glb', import.meta.url));
  const gltf = await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''), pieces = {}, mats = {};
  for (const node of gltf.scene.children) {
    const [name, far] = node.userData.name.split('.'), level = [];
    node.traverse((m) => { if (m.isMesh) { level.push({ geo: m.geometry, mat: m.material.name }); mats[m.material.name] = m.material; } });
    (pieces[name] ||= { meta: node.userData })[far ? 'far' : 'near'] = level;
  }
  return { pieces, mats };
}
