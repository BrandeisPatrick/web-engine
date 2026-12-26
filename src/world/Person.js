// Person: make a rigged character model read as a person: the hero the player walks, or a few figures near the camera.
// (A city's crowd is another module: People.js, the Blender people kit in one multi-draw.)
//
//   const model = gltf.instantiate();                       // a GLB with a skinned mesh and clips (core/Assets)
//   finishPerson(model, { height: 1.8 });                   // 1.8 m tall, feet at y = 0, people lighting, culling bounds
//   model.rotation.y = Math.PI;                             // the GLBs face +Z, the engine's forward is -Z
//   scene.add(new THREE.Group().add(model));
//
//   // a crowd: one look per person, one draw call of contact shadows for all of them
//   const look = personVariety(rand);                       // { height, build, clothes: { top, legs } }
//   finishPerson(model, { height: 1.72 * look.height, build: look.build, clothes: look.clothes });
//   const shadows = new ContactShadows({ parent: scene, max: 16 });
//   shadows.add(holder, model);                             // holder: the object the game moves; model: has the feet
//   // per frame, after the mixers: shadows.update((x, z) => world.getGroundHeight(x, z));
//
//   // a face that lives, and more clips (a people GLB and its sex's clip library, loaded like any glTF)
//   const face = new PersonFace(model);                     // per frame after the mixer: face.update(dt, camera.position)
//   const clips = personClips(gltf, clipsGltf);             // WalkCasual, Wait, Texting, Talk, ... fitted to this person
//
// finishPerson(model, opts) does, in this order:
//   smooth    faceted meshes get smooth normals: faces round a point are averaged unless they meet at more than
//             `crease` radians, so a low-poly body shades as a body while a shoe sole keeps its edge. Skin weights and
//             topology are not touched. 'auto' (default) leaves a mesh alone when its normals are smooth already
//   merge     flat-coloured, untextured parts that share one skeleton (a low-poly character exported with one
//             material per colour) become ONE vertex-coloured SkinnedMesh: one draw call. `recolour` maps a material
//             name to a colour first ({ Shirt: 0x334455 }). Textured models are left as they are
//   light     personLight on every material (below)
//   clothes   { top, legs }: each { hue (radians), sat, tint (colour) } recolours the cloth of a baked person (the
//             `_people` vertex attribute of tools/bake-avatars.mjs: r = cloth on the upper body, g = on the legs,
//             b = ambient occlusion). Clones the materials, so every person can differ; skin, hair and shoes stay
//   height    scales the model so its current pose is `height` metres tall, feet at y = 0, centred on x / z;
//             `build` (default 1) widens or narrows it (x and z) without changing the height
//   bounds    a bounding sphere round the skinned pose (radius * 1.3) so three can frustum-cull the person: skinned
//             meshes are otherwise drawn (and skinned) off screen too. `cull: false` keeps frustumCulled off
//   shadows   every mesh casts and receives (castShadow / receiveShadow: false to change), except alpha-tested hair
//             cards, which do not cast: their shadow is not worth a second draw and a depth program of its own
//   hair      'hash': alpha-tested hair cards switch to hashed alpha (soft edges under TAA; the material of the file,
//             so every clone shares it); default 'test' keeps the alpha test
// It returns { model, height, materials, meshes }. Call it before the model goes into the scene (materials are
// replaced: the engine's clustered-light and G-buffer hooks classify a material when its object is added).
//
// personLight(material, { wrap, rim, ambient, ao }): what makes a figure read at dusk. A cloth-and-skin figure lit by
// plain Lambert goes black a few degrees past the terminator and melts into a dark street. The patch adds, per direct
// light (the sun, lamps, clustered lights: everything that goes through RE_Direct, shadowed like the light itself):
// `wrap` (light reaches past the terminator, a little warmer on skin) and `rim` (a soft bright edge where the surface
// turns away from the eye, strongest against the light: the figure separates from what is behind it); `ambient` lifts
// the sky light the figure receives (and gives it the same soft edge), `ao` scales the baked occlusion. MeshStandard /
// Physical materials only; idempotent; returns the uniforms ({ uPeople: Vector4 (wrap, rim, ambient, ao) }).
//
// ContactShadows: one InstancedMesh of ground quads, a soft blob under each person and a tighter one under each foot
// that fades as the foot lifts; they follow the feet bones. add(holder, model, { radius, feet: [left, right] }) ->
// index (the feet default to the bones named ...Foot with L / R); remove(index); update(ground, eye?) per frame with a
// height (number) or (x, z) => y (with `eye` {x, z}: people beyond `feetRange` m, 30, get still foot blobs, no bone
// lookups); opacity (0..1); dispose(). One draw call, no texture, no allocation per update.
//
// The people bake's packed map (tools/bake-avatars.mjs; the material's userData.people.normalRoughness, from the glTF
// extras): personLight then rebuilds the normal's z from R / G, reads the roughness from B (inside the chunks, so a
// G-buffer stores both), softens the normal on skin and gives the glossy eyes a catchlight.
//
// personClips(person, library) -> AnimationClip[]: the shared clip library (people/clips-m.glb, clips-f.glb: walk
// styles, idles, waiting, texting, a phone call, talking, listening) fitted to one baked person: the root's motion
// scaled to its legs and lifted by its `floor` per clip (feet on the ground), `userData.speed` scaled the same way.
//
// PersonFace(model, { rand, glance }): the face of a baked person (its eye, eyelid and jaw bones): update(dt,
// lookTarget, { talk }) after the mixer each frame: blinks, saccades, a look at a world point (eyes lead, the upper
// spine, neck and head follow, clamped and smoothed, ignored behind the person; `glance`: now and then rather than all
// the time), a talking jaw; rest(). BLINK_OFFSET: the lids' travel.
//
// personVariety(rand) -> { height (0.95..1.05), build (0.94..1.07), clothes } from a () => 0..1 generator: muted
// street colours for the top and the legs. smoothNormals(geometry, crease) and mergePersonParts(root, recolour) are
// exported for other uses. Imports three only (and BufferGeometryUtils); nothing here touches WebGL.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Default look of personLight: see the file header. */
export const DEFAULT_PERSON_LIGHT = { wrap: 0.45, rim: 0.9, ambient: 0.25, ao: 1 };

// ------------------------------------------------------------------------------------------------ normals
/**
 * Smooth normals for a faceted geometry: every vertex takes the angle-weighted mean of the faces that meet at its
 * position (whatever vertex they use) and lie within `crease` radians of its own faces. Positions, indices and skin
 * attributes are unchanged. Returns the mean change of a normal in radians (0 for a mesh that was smooth already).
 * @param {THREE.BufferGeometry} geometry
 * @param {number} [crease=1.15]  faces meeting at a sharper angle keep a hard edge (radians; about 66 degrees)
 * @param {boolean} [write=true]  false: only measure
 */
export function smoothNormals(geometry, crease = 1.15, write = true) {
  const P = geometry.attributes.position, I = geometry.index, n = P.count;
  const tris = (I ? I.count : n) / 3, at = (k) => (I ? I.getX(k) : k);
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3()), q = 4096 / Math.max(size.x, size.y, size.z, 1e-9);
  // vertices at one position form a group
  const groupOf = new Uint32Array(n), keys = new Map();
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(P.getX(i) * q)},${Math.round(P.getY(i) * q)},${Math.round(P.getZ(i) * q)}`;
    let g = keys.get(key); if (g === undefined) { g = keys.size; keys.set(key, g); }
    groupOf[i] = g;
  }
  // unit face normals; per position group the faces that meet there, each weighted by its corner angle (so the split
  // of a quad into triangles does not tilt the result)
  const fn = new Float32Array(tris * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const groupFaces = Array.from({ length: keys.size }, () => []), groupAngles = Array.from({ length: keys.size }, () => []), own = new Float32Array(n * 3);
  const corner = [0, 0, 0];
  for (let t = 0; t < tris; t++) {
    corner[0] = at(t * 3); corner[1] = at(t * 3 + 1); corner[2] = at(t * 3 + 2);
    a.fromBufferAttribute(P, corner[0]); b.fromBufferAttribute(P, corner[1]).sub(a); c.fromBufferAttribute(P, corner[2]).sub(a); b.cross(c);
    if (b.lengthSq() === 0) continue; // a degenerate face has no normal
    b.normalize(); fn[t * 3] = b.x; fn[t * 3 + 1] = b.y; fn[t * 3 + 2] = b.z;
    for (let k = 0; k < 3; k++) {
      const i = corner[k];
      a.fromBufferAttribute(P, i); _v.fromBufferAttribute(P, corner[(k + 1) % 3]).sub(a); c.fromBufferAttribute(P, corner[(k + 2) % 3]).sub(a);
      const angle = _v.angleTo(c);
      own[i * 3] += b.x * angle; own[i * 3 + 1] += b.y * angle; own[i * 3 + 2] += b.z * angle;
      groupFaces[groupOf[i]].push(t); groupAngles[groupOf[i]].push(angle);
    }
  }
  const N = geometry.attributes.normal, out = new Float32Array(n * 3), cos = Math.cos(crease);
  let change = 0, counted = 0;
  for (let i = 0; i < n; i++) {
    a.set(own[i * 3], own[i * 3 + 1], own[i * 3 + 2]);
    if (a.lengthSq() === 0) { if (N) { out[i * 3] = N.getX(i); out[i * 3 + 1] = N.getY(i); out[i * 3 + 2] = N.getZ(i); } continue; }
    a.normalize(); b.set(0, 0, 0);
    const faces = groupFaces[groupOf[i]], angles = groupAngles[groupOf[i]];
    for (let k = 0; k < faces.length; k++) {
      const t = faces[k];
      c.set(fn[t * 3], fn[t * 3 + 1], fn[t * 3 + 2]);
      if (c.dot(a) >= cos) b.addScaledVector(c, angles[k]);
    }
    if (b.lengthSq() === 0) b.copy(a); else b.normalize();
    out[i * 3] = b.x; out[i * 3 + 1] = b.y; out[i * 3 + 2] = b.z;
    if (N) { c.fromBufferAttribute(N, i); const l = c.length(); if (l > 0) { change += Math.acos(Math.min(1, Math.max(-1, c.dot(b) / l))); counted++; } }
  }
  if (write) geometry.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return counted ? change / counted : Math.PI;
}

// ------------------------------------------------------------------------------------------------ one draw call
/**
 * GLTFLoader splits a multi-material skinned mesh into sibling SkinnedMeshes (one per material) on one skeleton:
 * merge the untextured ones into ONE SkinnedMesh with vertex colours, so a flat-coloured person is one draw call.
 * `recolour` maps a material name to a colour (hex / THREE.Color); the others keep theirs. Returns the merged meshes.
 * @param {THREE.Object3D} root
 * @param {Record<string, THREE.ColorRepresentation>} [recolour]
 */
export function mergePersonParts(root, recolour = {}) {
  const byParent = new Map(), merged = [];
  root.traverse((o) => {
    if (!o.isSkinnedMesh || Array.isArray(o.material) || o.material.map) return;
    if (!byParent.has(o.parent)) byParent.set(o.parent, []);
    byParent.get(o.parent).push(o);
  });
  const c = new THREE.Color();
  for (const [parent, parts] of byParent) {
    // (a skinning-safe clone gives each part its own Skeleton object over the same bones: compare the bones)
    const first = parts[0], sameBones = (p) => p.skeleton.bones.length === first.skeleton.bones.length && p.skeleton.bones.every((b, i) => b === first.skeleton.bones[i]);
    if (parts.length < 2 || !parts.every(sameBones)) continue;
    const geos = parts.map((p) => {
      const g = p.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'skinIndex', 'skinWeight'].includes(k)) g.deleteAttribute(k);
      const n = g.attributes.position.count, col = new Float32Array(n * 3);
      if (recolour[p.material.name] !== undefined) c.set(recolour[p.material.name]); else c.copy(p.material.color);
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return g;
    });
    const geometry = mergeGeometries(geos, false);
    if (!geometry) continue;
    const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, name: 'person' }));
    mesh.name = first.name; mesh.position.copy(first.position); mesh.quaternion.copy(first.quaternion); mesh.scale.copy(first.scale);
    mesh.bind(first.skeleton, first.bindMatrix);
    for (const p of parts) parent.remove(p);
    parent.add(mesh);
    merged.push(mesh);
  }
  return merged;
}

// ------------------------------------------------------------------------------------------------ light
const LIGHT_FROM = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}';
const LIGHT_TO = /* glsl */`reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	#ifdef PEOPLE_LIGHT
	{ // world/Person.js personLight: uPeople = (wrap, rim, ambient, ao)
		float pNL = dot( geometryNormal, directLight.direction );
		float pWrap = saturate( ( pNL + uPeople.x ) / ( 1.0 + uPeople.x ) ) - saturate( pNL );
		float pEdge = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );
		float pToward = saturate( dot( - geometryViewDir, directLight.direction ) );
		float pRim = pEdge * saturate( pNL + 0.6 ) * ( 0.35 + 0.65 * pToward ) * uPeople.y;
		reflectedLight.directDiffuse += directLight.color * ( BRDF_Lambert( material.diffuseColor ) * pWrap * mix( vec3( 1.0 ), vec3( 1.0, 0.5, 0.36 ), pSkin * 0.7 )
			+ pRim * ( material.diffuseColor * 0.5 + 0.02 ) );
	}
	#endif
}`;
const FRAG_PARS = /* glsl */`
uniform vec4 uPeople;
float pSkin = 0.0;
vec4 pNR = vec4( 0.5, 0.5, 1.0, 1.0 );
#ifdef PEOPLE_MASK
	uniform mat3 uPeopleTop;
	uniform mat3 uPeopleLegs;
	varying vec3 vPeople;
#endif
`;
const FRAG_COLOUR = /* glsl */`
#ifdef PEOPLE_MASK
	diffuseColor.rgb = mix( diffuseColor.rgb, max( uPeopleTop * diffuseColor.rgb, vec3( 0.0 ) ), vPeople.r );
	diffuseColor.rgb = mix( diffuseColor.rgb, max( uPeopleLegs * diffuseColor.rgb, vec3( 0.0 ) ), vPeople.g );
	pSkin = 1.0 - saturate( vPeople.r + vPeople.g );
#endif
`;
const FRAG_END = /* glsl */`
{
	float pEdgeA = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );
	float pAO = 1.0;
	#ifdef PEOPLE_MASK
		pAO = mix( 1.0, vPeople.b, uPeople.w );
	#endif
	reflectedLight.indirectDiffuse *= ( 1.0 + uPeople.z + pEdgeA * uPeople.y ) * pAO;
	reflectedLight.directDiffuse *= mix( 1.0, pAO, 0.5 );
	#ifdef PEOPLE_NR
	{ // catchlights: the glossiest texels (the eyes' cornea, roughness under 0.3 from the bake's map) mirror a small light
	  // just above the viewer, as eyes do in any lit street; scaled by the light the face receives
		float pEye = smoothstep( 0.34, 0.18, roughnessFactor ) * pSkin;
		if ( pEye > 0.0 ) {
			vec3 pR = reflect( - geometryViewDir, normal );
			float pC = pow( saturate( dot( pR, normalize( vec3( - 0.3, 0.45, 1.0 ) ) ) ), 120.0 );
			float pLit = dot( reflectedLight.indirectDiffuse + reflectedLight.directDiffuse, vec3( 0.333 ) );
			reflectedLight.directSpecular += pC * pEye * clamp( 0.35 + pLit * 10.0, 0.35, 2.5 );
		}
	}
	#endif
}
`;

// the packed normal / roughness map (tools/bake-avatars.mjs): roughness from B, the normal's z rebuilt from R / G, the
// normal softened on skin (pores read as plastic at full strength). Inlined into the (possibly G-buffer patched)
// chunks before their tails, so the G-buffer stores the mapped roughness and normal too
const NR_ROUGH = 'float roughnessFactor = roughness;';
const NR_ROUGH_TO = /* glsl */`float roughnessFactor = roughness;
#if defined( PEOPLE_NR ) && defined( USE_NORMALMAP )
	pNR = texture2D( normalMap, vNormalMapUv );
	roughnessFactor *= pNR.b;
#endif`;
const NR_MAP = 'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;';
const NR_MAP_TO = /* glsl */`vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef PEOPLE_NR
		mapN = vec3( pNR.xy * 2.0 - 1.0, 0.0 );
		mapN.z = sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) );
		mapN.xy *= 1.0 - 0.25 * pSkin;
	#endif`;

/**
 * Light a material as a clothed figure (wrap, rim, lifted sky light; see the file header). Patches a
 * MeshStandardMaterial / MeshPhysicalMaterial in place, chaining its own onBeforeCompile and cache key; idempotent.
 * @param {THREE.Material} material
 * @param {boolean|Partial<typeof DEFAULT_PERSON_LIGHT>} [opts=true]  false: nothing
 * @param {{ mask?: boolean, normalRoughness?: boolean }} [o]  mask: the mesh has the `_people` attribute (cloth tints
 *   and baked occlusion); normalRoughness: the normal map is the people bake's packed one (R / G normal, B roughness;
 *   default: the material's userData.people.normalRoughness, which the bake's glTF extras set)
 * @returns {{ uPeople: { value: THREE.Vector4 }, uPeopleTop: { value: THREE.Matrix3 }, uPeopleLegs: { value: THREE.Matrix3 } }|null}
 */
export function personLight(material, opts = true, { mask = false, normalRoughness } = {}) {
  if (!opts || !material || !material.isMeshStandardMaterial) return null;
  if (material.userData.personLight) return material.userData.personLight;
  const f = { ...DEFAULT_PERSON_LIGHT, ...(opts === true ? {} : opts) };
  const U = {
    uPeople: { value: new THREE.Vector4(f.wrap, f.rim, f.ambient, f.ao) },
    uPeopleTop: { value: new THREE.Matrix3() }, uPeopleLegs: { value: new THREE.Matrix3() },
  };
  material.userData.personLight = U;
  material.defines = { ...(material.defines || {}), PEOPLE_LIGHT: '' };
  if (mask) material.defines.PEOPLE_MASK = '';
  const nr = normalRoughness ?? !!(material.userData.people && material.userData.people.normalRoughness);
  if (nr) material.defines.PEOPLE_NR = '';
  const prev = material.onBeforeCompile;
  const ownKey = material.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey ? material.customProgramCacheKey : null;
  const prevSrc = prev ? prev.toString() : '';
  material.onBeforeCompile = function (sh, renderer) {
    if (prev) prev.call(this, sh, renderer);
    Object.assign(sh.uniforms, U);
    const chunk = THREE.ShaderChunk.lights_physical_pars_fragment;
    if (!chunk.includes(LIGHT_FROM)) { console.warn('[Person] the lighting anchor is missing in this three.js: people are lit as plain materials'); return; }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n#ifdef PEOPLE_MASK\n\tattribute vec4 _people;\n\tvarying vec3 vPeople;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef PEOPLE_MASK\n\tvPeople = _people.rgb;\n#endif');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
      .replace('#include <lights_physical_pars_fragment>', chunk.replace(LIGHT_FROM, LIGHT_TO))
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_COLOUR}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAG_END}`);
    if (nr) {
      const rough = THREE.ShaderChunk.roughnessmap_fragment, nmap = THREE.ShaderChunk.normal_fragment_maps;
      if (!rough.includes(NR_ROUGH) || !nmap.includes(NR_MAP)) { console.warn('[Person] the normal-map anchors are missing in this three.js: the packed normal map is read as a plain one'); return; }
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', rough.replace(NR_ROUGH, NR_ROUGH_TO))
        .replace('#include <normal_fragment_maps>', nmap.replace(NR_MAP, NR_MAP_TO));
    }
  };
  material.customProgramCacheKey = function () { return (ownKey ? ownKey.call(this) : prevSrc) + (nr ? '|people-light-v2-nr' : '|people-light-v1'); };
  material.needsUpdate = true;
  return U;
}

const LUMA = [0.2126, 0.7152, 0.0722];
/**
 * A colour matrix for cloth: rotate the hue by `hue` radians about the grey axis, scale the saturation by `sat`, then
 * multiply by `tint`. Identity for { hue: 0, sat: 1, tint: white }.
 * @param {{ hue?: number, sat?: number, tint?: THREE.ColorRepresentation }} [o]
 * @param {THREE.Matrix3} [target]
 */
export function clothMatrix(o = {}, target = new THREE.Matrix3()) {
  const hue = o.hue ?? 0, sat = o.sat ?? 1, t = new THREE.Color(o.tint ?? 0xffffff);
  const c = Math.cos(hue), s = Math.sin(hue), k = 1 / 3, q = Math.sqrt(k);
  // rotation about (1, 1, 1) / sqrt(3) (Rodrigues), rows r0..r2
  const R = [
    c + k * (1 - c), k * (1 - c) - q * s, k * (1 - c) + q * s,
    k * (1 - c) + q * s, c + k * (1 - c), k * (1 - c) - q * s,
    k * (1 - c) - q * s, k * (1 - c) + q * s, c + k * (1 - c),
  ];
  // saturation: S = luma + sat * (I - luma)
  const m = new Array(9), tint = [t.r, t.g, t.b];
  for (let r = 0; r < 3; r++) for (let col = 0; col < 3; col++) {
    let v = 0;
    for (let j = 0; j < 3; j++) v += (LUMA[j] * (1 - sat) + (r === j ? sat : 0)) * R[j * 3 + col];
    m[r * 3 + col] = v * tint[r];
  }
  return target.set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8]);
}

/** A person's variation from a () => 0..1 generator: height and build factors and muted street colours for the clothes. */
export function personVariety(rand = Math.random) {
  const pick = (a) => a[Math.min(a.length - 1, (rand() * a.length) | 0)];
  const height = 0.95 + rand() * 0.1, build = 0.94 + rand() * 0.13;
  // tops: mostly as photographed or a shade of it, some turned to another hue; legs: darker or lighter, hue kept
  const top = pick([
    {}, {}, {}, { tint: 0xc4c6cc }, { tint: 0x8d8f96 }, { hue: 0.5, sat: 0.8 }, { hue: -0.6, sat: 0.85 }, { hue: 2.1, sat: 0.5, tint: 0xd8d8d8 },
    { hue: -2.0, sat: 0.55, tint: 0xcfcfcf }, { sat: 0.25, tint: 0xa0a0a6 }, { hue: 1.1, sat: 0.7 },
  ]);
  const legs = pick([{}, {}, { tint: 0xa9acb4 }, { tint: 0x80838a }, { sat: 0.3, tint: 0x9a9a9a }, { hue: 0.25, sat: 0.7, tint: 0xc4c0b8 }, { sat: 0.5, tint: 0xd6d2cc }]);
  return { height, build, clothes: { top, legs } };
}

// ------------------------------------------------------------------------------------------------ finishPerson
const _box = new THREE.Box3(), _v = new THREE.Vector3(), _m = new THREE.Matrix4();

/**
 * @typedef {object} FinishPersonOptions
 * @property {number} [height]  metres: scale the model to this height, feet at y = 0, centred on x / z
 * @property {number} [build=1]  x / z scale on top of the fit (0.94 slim .. 1.07 broad)
 * @property {boolean} [merge=true]  merge flat-coloured parts on one skeleton into one vertex-coloured mesh
 * @property {Record<string, THREE.ColorRepresentation>} [recolour]  material name -> colour, for the merged parts
 * @property {'auto'|boolean} [smooth='auto']  smooth normals on faceted meshes
 * @property {number} [crease=1.15]  radians: sharper edges stay hard
 * @property {boolean|Partial<typeof DEFAULT_PERSON_LIGHT>} [light=true]  personLight on the materials
 * @property {{ top?: object, legs?: object }} [clothes]  cloth colours of a baked person (clothMatrix options); clones the materials
 * @property {THREE.ColorRepresentation} [tint]  multiplies the base colour of textured materials without a cloth mask (clones them)
 * @property {boolean} [castShadow=true]
 * @property {boolean} [receiveShadow=true]
 * @property {boolean} [cull=true]  bounding spheres round the pose, frustum culling on
 * @property {'test'|'hash'} [hair='test']  alpha-tested hair cards: 'test' keeps the file's alpha test (hard edges, any
 *   anti-aliasing); 'hash' switches them to hashed alpha (Material.alphaHash), soft edges under TAA (grainy without it)
 */

/**
 * Finish a character model as a person (see the file header for each step). Call it on a clone that is not in the
 * scene yet.
 * @param {THREE.Object3D} model  holds the SkinnedMeshes (e.g. `gltf.instantiate()`)
 * @param {FinishPersonOptions} [o]
 * @returns {{ model: THREE.Object3D, height: number, materials: THREE.Material[], meshes: THREE.Mesh[] }}
 */
export function finishPerson(model, o = {}) {
  const { merge = true, smooth = 'auto', crease = 1.15, light = true, castShadow = true, receiveShadow = true, cull = true, hair = 'test' } = o;
  // normals first, on the file's geometries: clones share them, so a geometry is measured and smoothed once however
  // many people are made from it (the merge below copies the result)
  if (smooth) model.traverse((m) => {
    const g = m.isMesh && m.geometry;
    if (!g || g.attributes._people || g.userData.personSmooth) return;
    g.userData.personSmooth = true;
    if (smooth === true || smoothNormals(g, crease, false) > 0.1) smoothNormals(g, crease);
  });
  if (merge) for (const m of mergePersonParts(model, o.recolour || {})) m.geometry.userData.personSmooth = true;
  const meshes = [], materials = [], owned = new Map();
  model.traverse((m) => { if (m.isMesh) meshes.push(m); });
  for (const mesh of meshes) {
    const masked = !!mesh.geometry.attributes._people;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    // hair cards (alpha-tested) cast nothing worth a second shadow draw and its own depth program
    const cards = list.some((m) => m.alphaTest > 0 || m.alphaHash);
    mesh.castShadow = castShadow && !cards; mesh.receiveShadow = receiveShadow;
    // soft hair edges: hashed alpha (TAA resolves the noise into coverage); the file's material, switched once
    if (cards && hair === 'hash') for (const m of list) if (m.alphaTest > 0) { m.userData.peopleAlphaTest = m.alphaTest; m.alphaHash = true; m.alphaTest = 0; m.needsUpdate = true; }
    const out = list.map((src) => {
      // this person's own copy when its colours differ from the file's; otherwise the shared material, patched once
      const own = !!(o.clothes && masked) || (o.tint !== undefined && !masked && !!src.map);
      let mat = own ? owned.get(src) : src;
      if (!mat) {
        mat = src.clone(); owned.set(src, mat);
        delete mat.userData.personLight; // (clone() copies defines and userData but not the patch)
        if (mat.defines) { delete mat.defines.PEOPLE_LIGHT; delete mat.defines.PEOPLE_MASK; delete mat.defines.PEOPLE_NR; }
        if (!masked) mat.color.multiply(_c.set(o.tint));
      }
      if (mat.isMeshStandardMaterial) {
        // converted FBX characters come with metalness 0.4 on cloth, skin and hair: they mirror the sky as grey
        mat.metalness = 0; if (mat.roughness < 0.6) mat.roughness = 0.78;
        const U = personLight(mat, light, { mask: masked });
        if (U && own && masked) { clothMatrix(o.clothes.top, U.uPeopleTop.value); clothMatrix(o.clothes.legs, U.uPeopleLegs.value); }
      }
      if (!materials.includes(mat)) materials.push(mat);
      return mat;
    });
    mesh.material = Array.isArray(mesh.material) ? out : out[0];
  }
  // fit: the current pose's bounds (the bones' world matrices first, or skinned bounds are wrong)
  let height = 0;
  model.updateMatrixWorld(true);
  for (const mesh of meshes) if (mesh.isSkinnedMesh) mesh.boundingBox = null; // (recomputed from this pose below)
  _box.setFromObject(model);
  if (!_box.isEmpty()) {
    if (model.parent) _box.applyMatrix4(_m.copy(model.parent.matrixWorld).invert());
    height = _box.max.y - _box.min.y;
    if (o.height && height > 1e-6) {
      // scale about the model's origin, then put the box's centre over x = z = 0 and its floor on y = 0
      const k = o.height / height, b = (o.build ?? 1) * k, p = model.position;
      _box.getCenter(_v);
      const nx = -(_v.x - p.x) * b, ny = -(_box.min.y - p.y) * k, nz = -(_v.z - p.z) * b;
      model.scale.set(model.scale.x * b, model.scale.y * k, model.scale.z * b);
      p.set(nx, ny, nz);
      height = o.height;
      model.updateMatrixWorld(true);
    }
  }
  for (const mesh of meshes) {
    if (!cull) { mesh.frustumCulled = false; continue; }
    if (mesh.isSkinnedMesh) { mesh.computeBoundingSphere(); mesh.boundingSphere.radius *= 1.3; mesh.boundingBox = null; }
    mesh.frustumCulled = true;
  }
  return { model, height, materials, meshes };
}
const _c = new THREE.Color();

// ------------------------------------------------------------------------------------------------ shared clips
const _clipCache = new WeakMap();
/**
 * The clips of a clip library (people/clips-<sex>.glb of tools/bake-avatars.mjs) fitted to one baked person: tracks of
 * bones the person lacks dropped, the root's translation scaled by the person's legs over the library's and lifted by
 * the person's `floor` for that clip (feet on the ground), `userData.speed` (m/s the cycle covers) scaled the same way.
 * Cached per (person, library): every clone of a person shares the clips. Returns [] for a library or person without
 * the bake's extras.
 * @param {{ scene: THREE.Object3D }} person  a loaded people GLB (core/Assets gltf value or GLTFLoader result)
 * @param {{ scene: THREE.Object3D, animations: THREE.AnimationClip[] }} library
 * @returns {THREE.AnimationClip[]}
 */
export function personClips(person, library) {
  const info = person && person.scene && person.scene.userData.person, lib = library && library.scene && library.scene.userData.peopleClips;
  if (!info || !lib) return [];
  let per = _clipCache.get(person.scene);
  if (!per) _clipCache.set(person.scene, (per = new WeakMap()));
  const hit = per.get(library.scene);
  if (hit) return hit;
  const names = new Set(); person.scene.traverse((o) => { if (o.name) names.add(o.name); });
  const k = info.legs && lib.legs ? info.legs / lib.legs : 1, floors = info.floor || {};
  const fallback = Object.values(floors).length ? Object.values(floors).reduce((a, b) => a + b, 0) / Object.values(floors).length : 0;
  const rootTrack = `${lib.root}.position`;
  const out = library.animations.map((clip) => {
    const tracks = [];
    for (const t of clip.tracks) {
      if (!names.has(t.name.slice(0, t.name.lastIndexOf('.')))) continue;
      if (t.name !== rootTrack) { tracks.push(t); continue; }
      const r = t.clone(), v = r.values, lift = floors[clip.name] ?? fallback;
      for (let i = 0; i < v.length; i += 3) { v[i] *= k; v[i + 1] = v[i + 1] * k + lift; v[i + 2] *= k; }
      tracks.push(r);
    }
    const c = new THREE.AnimationClip(clip.name, clip.duration, tracks);
    c.userData = { ...(clip.userData || {}), speed: ((clip.userData && clip.userData.speed) || 0) * k };
    return c;
  });
  per.set(library.scene, out);
  return out;
}

// ------------------------------------------------------------------------------------------------ the face
/** The eyelid bones' offsets at a full blink, metres in the head bone's frame (measured on the library's talk clips). */
export const BLINK_OFFSET = { top: [-0.0113, 0.0029, 0], bottom: [0.0035, -0.0009, 0] };
const _fq = new THREE.Quaternion(), _fq2 = new THREE.Quaternion(), _fq3 = new THREE.Quaternion(), _fv = new THREE.Vector3(), _fv2 = new THREE.Vector3(), _fv3 = new THREE.Vector3();
const _fp = new THREE.Vector3(), _fm = new THREE.Matrix4(), _fs = new THREE.Vector3(), _fUp = new THREE.Vector3(0, 1, 0), _fZ = new THREE.Vector3(0, 0, 1);
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * A face that lives on a baked person (the eye, eyelid and jaw bones tools/bake-avatars.mjs keeps; a model without them
 * still gets the head turn): blinks every 2-6 s, small eye saccades, and a look at a world point that the eyes lead
 * and the head and neck follow (spread over the upper spine, neck and head, clamped to 70 degrees of yaw and 35 of
 * pitch, smoothed; a point behind the person is ignored). `talk` (0..1) moves the jaw as in speech. Run update() each
 * frame AFTER the AnimationMixer: the head turn is added to the clip's pose (a frame without a mixer update does not
 * add it twice). About 10 matrix-free bone updates: cheap, but give it to the people near the camera only.
 *
 *   const face = new PersonFace(model, { rand });
 *   face.update(dt, lookTarget /* world Vector3 or null *\/, { talk: 0 });
 *   face.rest();   // eyes, lids and jaw back to rest (when a far person stops being updated)
 */
export class PersonFace {
  /**
   * @param {THREE.Object3D} model  the person (finishPerson's model; facing +Z inside)
   * @param {{ rand?: () => number, blink?: boolean, saccades?: boolean, glance?: boolean }} [o]  glance: look at the
   *   target in glances (1.5-3.5 s, then 2-6 s away) instead of all the time
   */
  constructor(model, o = {}) {
    this.model = model; this.rand = o.rand || Math.random;
    this.blinkOn = o.blink !== false; this.saccadesOn = o.saccades !== false;
    this.glance = !!o.glance; this._attT = 0; this._att = false;
    const find = (re) => { let b = null; model.traverse((x) => { if (!b && x.isBone && re.test(x.name)) b = x; }); return b; };
    this.head = find(/Head$/); this.neck = find(/Neck$/); this.spine = find(/Spine2$/);
    this.eyes = [find(/LEye$/), find(/REye$/)].filter(Boolean);
    this.lids = [[find(/LEyeBlinkTop$/), 'top'], [find(/REyeBlinkTop$/), 'top'], [find(/LEyeBlinkBottom$/), 'bottom'], [find(/REyeBlinkBottom$/), 'bottom']].filter((l) => l[0]);
    this.jaw = find(/MJaw$/);
    this.chain = [[this.spine, 0.15, 0], [this.neck, 0.35, 0.4], [this.head, 0.5, 0.6]].filter((c) => c[0]);
    this._base = this.chain.map(() => new THREE.Quaternion()); this._out = this.chain.map(() => new THREE.Quaternion().set(2, 2, 2, 2));
    // rest of the bones no clip moves
    this._eyeRest = this.eyes.map((e) => e.quaternion.clone());
    this._lidRest = this.lids.map(([l]) => l.position.clone());
    this._jawRest = this.jaw ? this.jaw.quaternion.clone() : null;
    // the face's forward (+Z of the person) in the head's and each eye's frame, from the bind pose
    let skinned = null; model.traverse((x) => { if (!skinned && x.isSkinnedMesh) skinned = x; });
    const bindDir = (bone) => {
      const i = skinned ? skinned.skeleton.bones.indexOf(bone) : -1;
      if (i < 0) return new THREE.Vector3(0, 0, 1);
      _fm.copy(skinned.skeleton.boneInverses[i]).invert().decompose(_fp, _fq, _fs);
      return new THREE.Vector3(0, 0, 1).applyQuaternion(_fq.invert()).normalize();
    };
    this._headFwd = this.head ? bindDir(this.head) : new THREE.Vector3(0, 0, 1);
    this._eyeFwd = this.eyes.map(bindDir);
    this._eyeOff = this.eyes.map(() => new THREE.Quaternion());
    // state
    this.yaw = 0; this.pitch = 0; this.eyeYaw = 0; this.eyePitch = 0;
    this.blink = 0; this._blinkT = 0.5 + this.rand() * 3; this._blinkPhase = -1;
    this._sacT = 0; this._sacYaw = 0; this._sacPitch = 0; this._jawT = this.rand() * 10; this._jaw = 0;
  }

  /** Eyes, lids and jaw back to rest (the head turn goes with the next mixer update). */
  rest() {
    this.eyes.forEach((e, i) => e.quaternion.copy(this._eyeRest[i]));
    this.lids.forEach(([l], i) => l.position.copy(this._lidRest[i]));
    if (this.jaw) this.jaw.quaternion.copy(this._jawRest);
    this.yaw = this.pitch = this.blink = 0;
    this._matrices();
  }

  /** Facial bones with matrixAutoUpdate off (a crowd saves their matrix work while no face runs): recompose them. */
  _matrices() {
    for (const e of this.eyes) if (!e.matrixAutoUpdate) e.updateMatrix();
    for (const [l] of this.lids) if (!l.matrixAutoUpdate) l.updateMatrix();
    if (this.jaw && !this.jaw.matrixAutoUpdate) this.jaw.updateMatrix();
  }

  /** The person-space (model local) rotation and position of a bone's parent chain down to `bone`. */
  _space(bone, q, p) {
    const list = [];
    for (let b = bone; b && b.isBone; b = b.parent) list.push(b);
    q.identity(); p.set(0, 0, 0);
    for (let i = list.length - 1; i >= 0; i--) { p.add(_fv3.copy(list[i].position).applyQuaternion(q)); q.multiply(list[i].quaternion); }
    q.normalize(); // (16-bit clip keys are not quite unit length)
    // the bones' root sits under the person node (identity in a baked person); other models: its transform as well
    const top = list[list.length - 1].parent;
    if (top && top !== this.model) { _fq3.copy(top.quaternion); q.premultiply(_fq3); p.applyQuaternion(_fq3).add(top.position); }
  }

  /**
   * @param {number} dt
   * @param {THREE.Vector3|null} [target]  world point to look at (null: ahead, with saccades)
   * @param {{ talk?: number }} [o]
   */
  update(dt, target = null, o = {}) {
    if (!this.head || dt <= 0) return this;
    const R = this.rand;
    if (this.glance) { // attention comes and goes
      this._attT -= dt;
      if (this._attT <= 0) { this._att = !this._att; this._attT = this._att ? 1.5 + R() * 2 : 2 + R() * 4; }
      if (!this._att) target = null;
    }
    // ---- the chain's base pose: the mixer's, or (no mixer update since the last call) the one remembered
    this.chain.forEach(([b], i) => {
      if (b.quaternion.equals(this._out[i])) b.quaternion.copy(this._base[i]); else this._base[i].copy(b.quaternion);
    });
    // ---- where to look, as yaw / pitch offsets from the clip's head direction (person space)
    const first = this.chain[0][0];
    this._space(first.parent, _fq, _fp); // parent of the chain
    const parentQ = _fq.clone(), parentP = _fp.clone();
    this._space(this.head, _fq2, _fp);
    const headQ = _fq2.clone(), headP = _fp.clone();
    const F = _fv.copy(this._headFwd).applyQuaternion(headQ); // the clip's face direction
    let yawGoal = 0, pitchGoal = 0;
    if (target) {
      this.model.updateWorldMatrix(true, false);
      const t = _fv2.copy(target).applyMatrix4(_fm.copy(this.model.matrixWorld).invert());
      t.sub(_fp.copy(headP).addScaledVector(_fUp, 0.08)).normalize(); // from between the eyes
      const yawT = Math.atan2(t.x, t.z), yawF = Math.atan2(F.x, F.z);
      if (Math.abs(yawT) < 1.75) { // in front of the body (person +Z), not behind it
        yawGoal = THREE.MathUtils.clamp(wrapAngle(yawT - yawF), -1.22, 1.22);
        pitchGoal = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(t.y, -1, 1)) - Math.asin(THREE.MathUtils.clamp(F.y, -1, 1)), -0.6, 0.45);
      }
    }
    const kh = 1 - Math.exp(-dt * 4.5);
    this.yaw += (yawGoal - this.yaw) * kh; this.pitch += (pitchGoal - this.pitch) * kh;
    // ---- the head turn, spread over the chain (each a rotation in person space about the bone's own pivot)
    const right = _fv2.crossVectors(F, _fUp); if (right.lengthSq() < 1e-6) right.set(-1, 0, 0); right.normalize();
    const P = parentQ;
    this.chain.forEach(([b, wy, wp], i) => {
      _fq3.setFromAxisAngle(_fUp, this.yaw * wy).multiply(_fq2.setFromAxisAngle(right, this.pitch * wp));
      // local' = inv(P) * R * P * local
      const inv = _fq2.copy(P).invert();
      b.quaternion.premultiply(_fq.copy(inv).multiply(_fq3).multiply(P)).normalize();
      P.multiply(b.quaternion).normalize();
      this._out[i].copy(b.quaternion);
    });
    // ---- eyes: lead the head to the target (what the head did not cover), or saccades
    this._sacT -= dt;
    if (this._sacT <= 0) { this._sacT = 0.4 + R() * 2.2; this._sacYaw = this.saccadesOn ? (R() - 0.5) * 0.3 : 0; this._sacPitch = this.saccadesOn ? (R() - 0.5) * 0.12 : 0; }
    const ey = THREE.MathUtils.clamp(target ? yawGoal - this.yaw : this._sacYaw, -0.45, 0.45), ep = THREE.MathUtils.clamp(target ? pitchGoal - this.pitch : this._sacPitch, -0.3, 0.25);
    const ke = 1 - Math.exp(-dt * 30);
    this.eyeYaw += (ey - this.eyeYaw) * ke; this.eyePitch += (ep - this.eyePitch) * ke;
    if (this.eyes.length) {
      // the gaze in person space: the head's new face direction turned by the eyes' yaw / pitch
      const headNow = P; // after the head
      const d = _fv.copy(this._headFwd).applyQuaternion(headNow);
      const rgt = _fv3.crossVectors(d, _fUp).normalize();
      d.applyAxisAngle(_fUp, this.eyeYaw).applyAxisAngle(rgt, this.eyePitch);
      this.eyes.forEach((e, i) => {
        const eyeW = _fq.copy(headNow).multiply(this._eyeRest[i]);
        const local = _fv2.copy(d).applyQuaternion(eyeW.invert());
        this._eyeOff[i].setFromUnitVectors(this._eyeFwd[i], local.normalize());
        e.quaternion.copy(this._eyeRest[i]).multiply(this._eyeOff[i]);
      });
    }
    // ---- blinks (and the top lid follows the gaze down)
    if (this.blinkOn) {
      this._blinkT -= dt;
      if (this._blinkPhase < 0 && this._blinkT <= 0) { this._blinkPhase = 0; this._blinkT = 2 + R() * 4; if (R() < 0.15) this._blinkT = 0.35; }
      if (this._blinkPhase >= 0) {
        this._blinkPhase += dt;
        const p = this._blinkPhase; // close 0.07 s, hold 0.04 s, open 0.13 s
        this.blink = p < 0.07 ? p / 0.07 : p < 0.11 ? 1 : Math.max(0, 1 - (p - 0.11) / 0.13);
        if (p > 0.24) { this._blinkPhase = -1; this.blink = 0; }
      }
    }
    const down = Math.max(0, -this.eyePitch) * 0.9;
    this.lids.forEach(([l, which], i) => {
      const off = BLINK_OFFSET[which], b = which === 'top' ? Math.min(1, this.blink + down) : this.blink;
      l.position.copy(this._lidRest[i]); l.position.x += off[0] * b; l.position.y += off[1] * b; l.position.z += off[2] * b;
    });
    // ---- jaw: speech-like opening while talking
    if (this.jaw) {
      this._jawT += dt * (5 + R() * 3);
      const talk = o.talk || 0, open = talk > 0 ? talk * Math.max(0, Math.sin(this._jawT) * 0.6 + Math.sin(this._jawT * 2.3) * 0.4) * 0.12 : 0;
      this._jaw += (open - this._jaw) * (1 - Math.exp(-dt * 18));
      this.jaw.quaternion.copy(this._jawRest).multiply(_fq.setFromAxisAngle(_fZ, this._jaw));
    }
    this._matrices();
    return this;
  }
}

// ------------------------------------------------------------------------------------------------ contact shadows
const SHADOW_VS = /* glsl */`
attribute vec4 aFeet;
attribute vec3 aFade;
varying vec2 vP;
varying vec4 vFeet;
varying vec3 vFade;
void main() {
	vP = position.xz; vFeet = aFeet; vFade = aFade;
	vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
	gl_Position = projectionMatrix * mvPosition;
}`;
const SHADOW_FS = /* glsl */`
uniform float uOpacity;
varying vec2 vP;
varying vec4 vFeet;
varying vec3 vFade;
float pBlob( vec2 d, vec2 s ) { d /= s; return exp( - dot( d, d ) ); }
void main() {
	// the body: wide and soft; the feet: tight, long along the facing (the quad's z), fading as the foot lifts
	float body = 0.5 * pBlob( vP, vec2( 0.46 ) );
	float left = 0.85 * vFade.x * pBlob( vP - vFeet.xy, vec2( 0.2, 0.34 ) );
	float right = 0.85 * vFade.y * pBlob( vP - vFeet.zw, vec2( 0.2, 0.34 ) );
	float a = 1.0 - ( 1.0 - body ) * ( 1.0 - left ) * ( 1.0 - right );
	a *= smoothstep( 1.0, 0.7, length( vP ) ) * uOpacity * vFade.z;
	if ( a < 0.004 ) discard;
	gl_FragColor = vec4( 0.0, 0.0, 0.0, a );
}`;
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _im = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);
const _f0 = new THREE.Vector3(), _f1 = new THREE.Vector3();

/** Soft ground shadows under a crowd, following each person's feet: one draw call (see the file header). */
export class ContactShadows {
  /**
   * @param {object} [o]
   * @param {THREE.Object3D} [o.parent]  where the mesh goes (the scene)
   * @param {number} [o.max=32]  people at most
   * @param {number} [o.opacity=0.7]
   * @param {number} [o.radius=0.6]  metres: half the size of a person's quad (the body blob is about half of it)
   * @param {number} [o.lift=0.015]  metres above the ground (no z-fighting)
   */
  constructor(o = {}) {
    this.max = o.max ?? 32; this.radius = o.radius ?? 0.6; this.lift = o.lift ?? 0.015;
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this._feet = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4);
    this._fade = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3);
    this._feet.setUsage(THREE.DynamicDrawUsage); this._fade.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aFeet', this._feet); g.setAttribute('aFade', this._fade);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: o.opacity ?? 0.7 } }, vertexShader: SHADOW_VS, fragmentShader: SHADOW_FS,
      transparent: true, depthWrite: false, toneMapped: false,
    });
    /** The InstancedMesh (one instance per person; count follows add / remove). */
    this.mesh = new THREE.InstancedMesh(g, this.material, this.max);
    this.mesh.name = 'contactShadows'; this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.people = [];
    if (o.parent) o.parent.add(this.mesh);
  }

  get opacity() { return this.material.uniforms.uOpacity.value; }
  set opacity(v) { this.material.uniforms.uOpacity.value = v; }

  /**
   * Shadow a person. holder: the object whose position and heading the game sets; model: where the feet are looked up.
   * @param {THREE.Object3D} holder
   * @param {THREE.Object3D} [model=holder]
   * @param {{ radius?: number, feet?: [THREE.Object3D, THREE.Object3D] }} [o]
   * @returns {number} the person's index (for remove), or -1 when the pool is full
   */
  add(holder, model = holder, o = {}) {
    if (this.people.length >= this.max) return -1;
    let feet = o.feet || null;
    if (!feet) {
      const found = [];
      model.traverse((b) => { if (b.isBone && /foot/i.test(b.name) && !/pole|target|ik/i.test(b.name)) found.push(b); });
      const side = (re) => found.find((b) => re.test(b.name));
      feet = [side(/(^|[^a-z])l([^a-z]|$)|left/i), side(/(^|[^a-z])r([^a-z]|$)|right/i)];
      if (!feet[0] || !feet[1]) feet = null;
    }
    // the feet's height above the holder in the standing pose (the ankle is not on the ground)
    let rest = 0;
    if (feet) { holder.updateWorldMatrix(true, true); const y0 = _p.setFromMatrixPosition(holder.matrixWorld).y; rest = Math.min(_p.setFromMatrixPosition(feet[0].matrixWorld).y, _p.setFromMatrixPosition(feet[1].matrixWorld).y) - y0; }
    this.people.push({ holder, feet, rest, radius: o.radius ?? this.radius, visible: true });
    this.mesh.count = this.people.length;
    return this.people.length - 1;
  }

  /** Stop shadowing person `index` (the last person takes its slot: indices above it shift by that swap). */
  remove(index) {
    if (index < 0 || index >= this.people.length) return;
    this.people[index] = this.people[this.people.length - 1]; this.people.pop();
    this.mesh.count = this.people.length;
  }

  /**
   * Follow the people. Call once per frame after the animation mixers and after the holders moved.
   * @param {number|((x: number, z: number) => number)} [ground=0]  ground height under a person
   * @param {{ x: number, z: number }|null} [eye=null]  the viewer: people farther than `feetRange` metres (30) keep
   *   still foot blobs beside the body's (their feet bones are not looked up: a crowd saves the matrix walks)
   */
  update(ground = 0, eye = null) {
    const feet = this._feet.array, fade = this._fade.array, im = this.mesh.instanceMatrix.array, far2 = (this.feetRange ?? 30) ** 2;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i], h = p.holder;
      h.updateWorldMatrix(true, false);
      h.matrixWorld.decompose(_p, _q, _s);
      let x = _p.x, z = _p.z; const hy = _p.y, r = p.radius;
      const yaw = _e.setFromQuaternion(_q, 'YXZ').y, c = Math.cos(yaw), s = Math.sin(yaw);
      const track = p.feet && (!eye || (x - eye.x) ** 2 + (z - eye.z) ** 2 < far2);
      if (track) { // the body's blob sits between the feet (a clip may carry the body off the holder)
        p.feet[0].updateWorldMatrix(true, false); p.feet[1].updateWorldMatrix(true, false);
        _f0.setFromMatrixPosition(p.feet[0].matrixWorld); _f1.setFromMatrixPosition(p.feet[1].matrixWorld);
        x = (_f0.x + _f1.x) / 2; z = (_f0.z + _f1.z) / 2;
      }
      const gy = typeof ground === 'function' ? ground(x, z) : ground;
      // off the ground (a jump): the whole shadow fades and the feet let go
      const air = Math.max(0, hy - gy), whole = h.visible && p.visible ? Math.max(0, 1 - air / 1.2) : 0;
      _im.compose(_p.set(x, gy + this.lift, z), _q.setFromAxisAngle(_up, yaw), _s.set(r, 1, r)).toArray(im, i * 16);
      for (let f = 0; f < 2; f++) {
        let fx = (f ? 0.09 : -0.09) / r, fz = 0, lift = 0;
        if (track) {
          const ft = f ? _f1 : _f0, dx = ft.x - x, dz = ft.z - z;
          fx = (dx * c - dz * s) / r; fz = (dx * s + dz * c) / r; // into the quad's frame (rotated by yaw about y)
          lift = Math.max(0, ft.y - gy - p.rest);
        }
        feet[i * 4 + f * 2] = fx; feet[i * 4 + f * 2 + 1] = fz;
        fade[i * 3 + f] = Math.max(0, 1 - lift / 0.22);
      }
      fade[i * 3 + 2] = whole;
    }
    this._feet.needsUpdate = true; this._fade.needsUpdate = true; this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() { if (this.mesh.parent) this.mesh.parent.remove(this.mesh); this.mesh.geometry.dispose(); this.material.dispose(); }
}
