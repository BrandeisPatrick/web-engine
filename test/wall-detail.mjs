// The facade wall-detail patch (src/world/WallDetail.js enableWallDetail), headless. Checks
//   - every anchor it looks for is in the engine's facade shader (Buildings.js createFacadeMaterials): no part warns
//     itself off, on both materials (the merged shells and the instanced window units); this fails when the facade
//     shader's text changes under the patch, so the change is seen here rather than as a quietly missing feature;
//   - the parts land where they must: the anti-tiling fetches replace the PBR fetches, the wall / roof surface runs
//     before diffuseColor takes fCol, the relief and the glass canyon after the lights and the AO, before totalDiffuse;
//   - a missing anchor warns (console.warn naming it) and leaves the rest working;
//   - the tiers: the mobile path has no anti-tiling, scan contrast or sill streaks; the cache keys differ;
//   - an unpatched material set is unchanged; the earlier onBeforeCompile (the engine's) still runs first;
//   - the uniforms follow a (fake) Atmosphere when its version changes, the ground under the camera when it moves;
//   - dominantAxis: the footprints' edge direction mod 90 degrees.
// The picture is checked in the browser (atlanta-drive / miami-drive captures; GLSL compiles only there).
import * as THREE from 'three';
import { createFacadeMaterials } from '../src/world/Buildings.js';
import { enableWallDetail, dominantAxis } from '../src/world/WallDetail.js';
import { WIN_RECTS } from '../src/world/FacadeTextures.js';

let failures = 0;
const results = [];
function check(name, ok, detail = '') {
  if (!ok) failures++;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `   (${detail})` : ''}`);
  return ok;
}
const warns = [];
const origWarn = console.warn;
console.warn = (...a) => { warns.push(a.join(' ')); };
const compile = (mat, frag = THREE.ShaderLib.physical.fragmentShader) => {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: frag };
  mat.onBeforeCompile(sh, null);
  return sh;
};
const fakeTex = { albedo: null, data: null };
const fakePbr = { albedo: null, normal: null, sizes: [2.5, 2, 1.9, 2, 2.71, 3, 2, 1.8, 1, 1.12, 3, 20, 2, 2, 0.6] };

// ---- the reference: the engine's materials without the patch
const plain = createFacadeMaterials(fakeTex, fakePbr);
const ref = compile(plain.facade);
const refKey = plain.facade.customProgramCacheKey();

// ---- desktop
const mats = createFacadeMaterials(fakeTex, fakePbr);
warns.length = 0;
const wd = enableWallDetail(mats, { tier: 'desktop' });
check('returns uniforms and update()', wd && wd.uniforms && typeof wd.update === 'function');
for (const [name, m] of [['facade', mats.facade], ['windows', mats.windows]]) {
  warns.length = 0;
  const sh = compile(m);
  const f = sh.fragmentShader;
  check(`${name}: no anchor missing`, warns.length === 0, warns.join(' | '));
  check(`${name}: the engine's patch ran first (FRAG_MAIN in place)`, f.includes('float fModeF = floor(vInfo.w / 64.0 + 0.001);'));
  check(`${name}: head declared after <common>`, f.indexOf('uniform vec4 uWdA;') > f.indexOf('#include <common>') && f.indexOf('uniform vec4 uWdA;') < f.indexOf('float fHash(vec2 p)'));
  check(`${name}: anti-tiling replaces the PBR fetches`, !f.includes('vec4 fPA = texture(uPA, vec3(fWu, fPbrF));') && f.includes('textureGrad(uPA, vec3(fWu + oa, fPbrF), wdDx, wdDy)'));
  const iSurf = f.indexOf('float hsW = vWPos.y - vWall.x;'), iCol = f.indexOf('diffuseColor.rgb *= fCol;');
  check(`${name}: walls / roofs before diffuseColor takes fCol`, iSurf > 0 && iSurf < iCol && f.includes('fPi == WD_ROOF_LAYER'));
  const iLight = f.indexOf('float wdAng'), iTot = f.indexOf('vec3 totalDiffuse'), iAO = f.indexOf('float aoI = mix(1.0, fAO, 0.85);');
  check(`${name}: relief and glass after the AO, before totalDiffuse`, iAO > 0 && iLight > iAO && iLight < iTot);
  check(`${name}: occupancy in the three glass kinds`, (f.match(/wdLitAt\(/g) || []).length === 4, String((f.match(/wdLitAt\(/g) || []).length));
  check(`${name}: desktop defines`, ['WD_WALLS', 'WD_CONTRAST', 'WD_SILLS', 'WD_RELIEF', 'WD_GLASS', 'WD_ROOFS', 'WD_DETAIL'].every((d) => f.includes(`#define ${d}\n`)));
  check(`${name}: uniforms merged`, sh.uniforms.uWdA && sh.uniforms.uWdOpp && sh.uniforms.uWdNt && sh.uniforms.uWdNt.value.length === 16 && sh.uniforms.uWdWin.value.length === 2 * WIN_RECTS.length && f.includes(`#define WD_WIN_RECTS ${2 * WIN_RECTS.length}`));
  check(`${name}: cache key extends the engine's`, m.customProgramCacheKey() !== refKey && m.customProgramCacheKey().startsWith(name === 'facade' ? refKey : 'roadster-facade-win'));
}
check('unpatched set unchanged', compile(plain.facade).fragmentShader === ref.fragmentShader && plain.facade.customProgramCacheKey() === refKey);
warns.length = 0;
enableWallDetail(mats, {});
check('a second call warns and does not stack', warns.some((w) => w.includes('already enabled')) && (compile(mats.facade).fragmentShader.match(/uniform vec4 uWdA;/g) || []).length === 1);

// ---- mobile
const mm = createFacadeMaterials(fakeTex, fakePbr);
const wm = enableWallDetail(mm, { tier: 'mobile' });
warns.length = 0;
const fm = compile(mm.facade).fragmentShader;
check('mobile: no anchor missing', warns.length === 0, warns.join(' | '));
check('mobile: no anti-tiling, contrast, sills or roof detail', fm.includes('vec4 fPA = texture(uPA, vec3(fWu, fPbrF));') && !fm.includes('#define WD_CONTRAST') && !fm.includes('#define WD_SILLS') && !fm.includes('#define WD_DETAIL'));
check('mobile: walls, relief, glass, roofs still on', ['WD_WALLS', 'WD_RELIEF', 'WD_GLASS', 'WD_ROOFS'].every((d) => fm.includes(`#define ${d}\n`)));
check('mobile and desktop programs differ', mm.facade.customProgramCacheKey() !== mats.facade.customProgramCacheKey());
check('mobile options', wm.options.tier === 'mobile' && wm.options.noTile === 0);

// ---- a missing anchor: warned by name, the rest still applies
const mx = createFacadeMaterials(fakeTex, fakePbr);
enableWallDetail(mx, {});
warns.length = 0;
const fx = compile(mx.facade, THREE.ShaderLib.physical.fragmentShader.replace('vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;', 'vec3 totalDiffuse = reflectedLight.indirectDiffuse + reflectedLight.directDiffuse;')).fragmentShader;
check('missing anchor: warned, named', warns.length === 1 && warns[0].includes('totalDiffuse'), warns.join(' | '));
check('missing anchor: the other parts still in', fx.includes('float hsW = vWPos.y - vWall.x;') && !fx.includes('float wdAng'));

// ---- parts off
const mo = createFacadeMaterials(fakeTex, fakePbr);
enableWallDetail(mo, { glass: false, roofs: false, occupancy: false, relief: 0 });
const fo = compile(mo.facade).fragmentShader;
check('parts off: no glass / roofs / relief defines, no occupancy', !fo.includes('#define WD_GLASS') && !fo.includes('#define WD_ROOFS') && !fo.includes('#define WD_RELIEF') && !fo.includes('wdLitAt(uv'));

// ---- uniforms follow the atmosphere and the camera
const atmo = {
  version: 1, sunDir: new THREE.Vector3(0.6, 0.2, -0.77).normalize(), lightDir: new THREE.Vector3(0.6, 0.2, -0.77).normalize(),
  sun: { color: new THREE.Color(1, 0.8, 0.6), intensity: 3 }, sunColor: new THREE.Color(1, 0.8, 0.6),
  hemi: { isHemisphereLight: true, color: new THREE.Color(0.5, 0.6, 0.8), groundColor: new THREE.Color(0.4, 0.35, 0.3), intensity: 1, visible: true },
  horizon: new THREE.Color(0.5, 0.55, 0.6), scene: { children: [], environmentIntensity: 0.8 },
  sky: { material: { uniforms: { uTwGlow: { value: new THREE.Color(0.75, 0.28, 0.07) }, uAfterglow: { value: 0 } } } },
};
const camera = new THREE.PerspectiveCamera(); camera.position.set(10, 2, 5); camera.updateMatrixWorld();
const world = { getGroundHeight: (x) => x * 0.1, data: { buildings: [] } };
const ma = createFacadeMaterials(fakeTex, fakePbr);
const wa = enableWallDetail(ma, { atmosphere: atmo, camera, world });
const U = wa.uniforms;
const amb0 = U.uWdAmb.value.clone(), key0 = U.uWdKey.value.clone();
check('ambient from the hemisphere and the horizon', amb0.x > 0.2 && amb0.z > 0.2, amb0.toArray().map((v) => v.toFixed(3)).join(','));
check('key light radiance and direction', Math.abs(key0.x - 3 / Math.PI) < 1e-6 && U.uWdKeyD.value.distanceTo(atmo.lightDir) < 1e-6);
check('sky leans toward the low sun', U.uWdSky.value.x > 0.1 && U.uWdSky.value.y > 0.8);
check('ground under the camera', Math.abs(U.uWdLit.value.w - 1) < 1e-9, String(U.uWdLit.value.w));
atmo.sun.intensity = 0.5; atmo.version++;
check('a new time re-reads the light', Math.abs(U.uWdKey.value.x - 0.5 / Math.PI) < 1e-6);
camera.position.set(50, 2, 5); camera.updateMatrixWorld();
check('a moved camera re-reads the ground', Math.abs(U.uWdLit.value.w - 5) < 1e-9);
check('night / lit share / gain from the facade uniforms', U.uWdLit.value.y === ma.uniforms.uLitFrac.value && U.uWdLit.value.z === ma.uniforms.uWinGain.value);

// ---- setEnabled: every strength to 0 and back, without a recompile
const keyBefore = ma.facade.customProgramCacheKey();
const a0 = U.uWdA.value.clone(), b0 = U.uWdB.value.clone();
wa.setEnabled(false);
check('setEnabled(false): strengths 0, glass and occupancy off', U.uWdA.value.lengthSq() === 0 && U.uWdB.value.lengthSq() === 0 && U.uWdOpp.value.x === 0 && U.uWdOcc.value === 0 && !wa.enabled);
wa.setEnabled(false);
wa.setEnabled(true);
check('setEnabled(true): back as they were', U.uWdA.value.equals(a0) && U.uWdB.value.equals(b0) && U.uWdOpp.value.x === 22 && U.uWdOcc.value === 1 && wa.enabled);
check('setEnabled: same program', ma.facade.customProgramCacheKey() === keyBefore);

// ---- anti-tiling axes per role, and a game's override
const ntD = enableWallDetail(createFacadeMaterials(fakeTex, fakePbr), {}).uniforms.uWdNt.value;
const ntO = enableWallDetail(createFacadeMaterials(fakeTex, fakePbr), { noTileAxes: { concrete_rough: 3 } }).uniforms.uWdNt.value;
check('anti-tiling: bricks along u only, coursed / panel roles none, stucco both', ntD[0] === 1 && ntD[3] === 0 && ntD[4] === 0 && ntD[5] === 3 && ntD[11] === 3, ntD.join(','));
check('anti-tiling: noTileAxes overrides a role', ntO[4] === 3 && ntO[0] === 1);

// ---- the roof axis
const sq = (cx, cz, a, s) => ({ p: [[-s, -s], [s, -s], [s, s], [-s, s]].map(([x, z]) => [cx + x * Math.cos(a) - z * Math.sin(a), cz + x * Math.sin(a) + z * Math.cos(a)]) });
const a30 = dominantAxis([sq(0, 0, 0.3, 10), sq(50, 0, 0.3 + Math.PI / 2, 8), sq(100, 0, 1.2, 3)]);
check('dominantAxis: the longest edges win, mod 90 degrees', Math.abs(a30 - 0.3) < 0.08, a30.toFixed(3));
check('dominantAxis: nothing -> 0', dominantAxis([]) === 0 && dominantAxis(null) === 0);
const ax = enableWallDetail(createFacadeMaterials(fakeTex, fakePbr), { world: { data: { buildings: [sq(0, 0, 0.3, 10)] } } }).uniforms.uWdRoofAx.value;
check('the roof axis from the map when none is given', Math.abs(Math.atan2(ax.y, ax.x) - 0.3) < 0.02, Math.atan2(ax.y, ax.x).toFixed(3));
const ax2 = enableWallDetail(createFacadeMaterials(fakeTex, fakePbr), { roofs: { axis: 0.7 } }).uniforms.uWdRoofAx.value;
check('roofs.axis wins', Math.abs(Math.atan2(ax2.y, ax2.x) - 0.7) < 1e-6);

console.warn = origWarn;
console.log(results.join('\n'));
console.log(failures ? `\n${failures} wall-detail check(s) FAILED` : '\nwall-detail: all checks passed');
process.exit(failures ? 1 : 0);
