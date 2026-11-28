// People on the sidewalks: clones of the people GLBs (samples/public/people, baked from the Microsoft Rocketbox avatars
// by tools/bake-people.mjs: textured, clothed adults with normal and roughness maps, one or two draw calls each),
// finished by the engine's world/People.js (cloth colours, height and build per person, the wrap / rim light a figure
// needs at night, culling bounds) with soft contact shadows under their feet (one draw call for everyone).
//
// Behaviour. Each person has a role (in fixed shares, shuffled), kept across respawns: most walk, in a walk style and
// pace of their own (the clip library people/clips-<sex>.glb: casual, brisk, slow, strolling, cool; the cycle plays at
// the speed it was made for, so feet do not slide), now and then stop to look around, and at a block's end turn round
// smoothly (or first wait at the kerb, facing the road, as if for the lights: a crossing is not modelled). Others
// stand: waiting at the kerb, texting or on a call (a phone in the hand, its screen lit), or in pairs talking (one
// talks while the other listens, then they swap; a crowd of eight or more has a pair). Walkers keep about 0.6 m from
// everyone (they step aside to pass, side by side, or fall in behind someone slower). The people near the player
// blink, glance at the player's car as it passes and look at whom they talk to (world/People.js PersonFace).
// Transitions are cross-faded.
//
// Cost. The mixer runs every frame within 16 m of the player, every 2nd frame to 32 m, every 3rd to 55 m, every 4th
// beyond, every 8th when the person was not drawn last frame (off screen; on a frame without a mixer update the bones'
// matrices are not recomposed); bodies cast sun shadows within 30 m only (the contact shadows ground everyone, their
// feet tracked within 30 m); the face runs for the six nearest within 9 m.
//
// Where. They walk the sidewalk lines of the named streets around the player (a line ends at the kerb of a crossing
// street, and steps back off asphalt where the world's surfaceAt says so) and respawn ahead of / around the player
// when they fall more than `keep` metres behind; they step clear of the player's car when it comes onto the sidewalk at
// them: aside, away from its path, within the sidewalk; one it would still reach steps out of the scene (respawned out
// of the way). Nobody is ever shown being hit, and nothing reacts to an impact. More avatars can arrive after the start
// (loadMore): they replace repeated ones as those respawn out of sight. The low-poly CC0 Quaternius characters
// (samples/public/nyc/models) still work as sources (walk and idle only). Seeded, so bench poses reproduce.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { roadStyle, finishPerson, personVariety, personClips, PersonFace, ContactShadows } from '@vibe/engine/world';

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/**
 * The people GLBs (samples/public/people/<id>.glb), men and women alternating: load the first n for a smaller crowd
 * (the first eight with the world, the rest later: Pedestrians.loadMore).
 */
export const PEOPLE = ['man-grey-jacket', 'woman-leather-jacket', 'man-blazer', 'woman-dark-jacket', 'man-hooded-jacket', 'woman-blazer', 'man-denim-jacket', 'woman-beige-jacket',
  'man-navy-suit', 'woman-black-suit', 'man-grey-hoodie', 'woman-blue-blouse', 'man-hi-vis', 'woman-white-sweater', 'man-older-vest', 'woman-skirt-suit',
  'man-police', 'woman-pink-blouse', 'man-grey-suit', 'woman-sports', 'man-older-shirt', 'man-plaid-shirt'];
/** The clip libraries (people/<id>.glb): load them with the people; a source list may hold them (they are told apart). */
export const PEOPLE_CLIPS = ['clips-m', 'clips-f'];

const clip = (anims, key) => anims.find((a) => a.name.toLowerCase().endsWith(key)) || anims.find((a) => a.name.toLowerCase().includes(key)) || null;
const COATS = [0x2a3446, 0x3d342c, 0x55282c, 0x26392f, 0x34383f, 0x6a5a48, 0x1c1f25, 0x7a3a2a, 0x3c4a5e, 0x8a8478];
const TROUSERS = [0x1c1e24, 0x2b3040, 0x38302a, 0x242838, 0x41454d];
// walk styles (library clip names; Walk is the person's own) and their weights
const WALKS = [['Walk', 3], ['WalkCasual', 3], ['WalkFast', 2], ['WalkSlow', 1.4], ['WalkStroll', 0.8], ['WalkCool', 1]];
const STOPS = ['LookAround', 'LookAround2', 'Idle2', 'Wait'];
const ROLES = [['walk', 0.6], ['wait', 0.1], ['text', 0.08], ['phone', 0.06], ['pair', 0.16]];
const FACE_BONE = /(?:LEye|REye|EyeBlinkTop|EyeBlinkBottom|MJaw)$/;
const TURN_RATE = 4.2;   // rad/s at most when turning round
const PASS = 0.62;       // metres walkers keep to each other's side
const _v = new THREE.Vector3(), _look = new THREE.Vector3();

/**
 * A clone of a glTF character as a person `height` metres tall with its feet at 0, facing -Z inside a holder group.
 * A baked person (tools/bake-people.mjs) takes its clothes, height and build from `look` (world personVariety); a
 * low-poly one its coat / trouser colours or tint from the generator R. hair: 'hash' for soft hair edges under TAA.
 * @returns {{ holder: THREE.Group, model: THREE.Object3D, scale: number }}  scale: the fit over the file's own height
 */
export function clonePerson(src, height, look, R, hair = 'test') {
  const model = SkeletonUtils.clone(src.gltf.scene), baked = src.gltf.scene.userData.person || null;
  let fit;
  if (baked) fit = finishPerson(model, { height: (height || baked.height) * look.height, build: look.build, clothes: look.clothes, hair });
  else {
    const coat = COATS[(R() * COATS.length) | 0], trousers = TROUSERS[(R() * TROUSERS.length) | 0];
    const tint = src.textured ? new THREE.Color().setHSL(0.05 + R() * 0.08, 0.12, 0.3 + R() * 0.2) : undefined;
    fit = finishPerson(model, { height: height * look.height, recolour: { Shirt: coat, Suit: coat, Pants: trousers, Socks: 0x1a1a1a }, tint });
  }
  const holder = new THREE.Group(), view = new THREE.Group();
  view.rotation.y = Math.PI; view.add(model); holder.add(view); // the GLBs face +Z, the holder's forward is -Z
  return { holder, model, scale: baked ? fit.height / baked.height : 1 };
}

// a phone: dark body and a lit screen, held in the right hand (shared geometry and materials)
let _phone = null;
function phoneParts() {
  if (_phone) return _phone;
  const body = new THREE.BoxGeometry(0.072, 0.148, 0.009), screen = new THREE.PlaneGeometry(0.064, 0.136).translate(0, 0, 0.0047);
  _phone = {
    body, screen,
    bodyMat: new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.35, metalness: 0.2, name: 'phone' }),
    screenMat: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.72, 1.0).multiplyScalar(1.6), name: 'phone-screen' }),
  };
  return _phone;
}

export class Pedestrians {
  /**
   * o: { scene, world, sources ([{ gltf, height, textured }]: loaded glTFs; a baked person needs only `gltf`; the clip
   * libraries may be among them), count, center (Vector3-like), radius (m of sidewalk lines kept), keep (m behind
   * before a respawn), seed, postfx (track velocity), shadowOpacity (the contact shadows, 0.8) }
   */
  constructor(o) {
    this.R = rng(o.seed ?? 4711);
    this.world = o.world; this.keep = o.keep ?? 85; this.postfx = o.postfx || null;
    this.hair = this.postfx && this.postfx.get && this.postfx.get('aa') === 'taa' ? 'hash' : 'test'; // soft hair under TAA
    this.people = [];
    this.group = new THREE.Group(); this.group.name = 'pedestrians';
    o.scene.add(this.group);
    // sidewalk lines: both sides of every named street with a sidewalk, within `radius` of the centre
    const segs = this.segs = [];
    const C = o.center, R2 = (o.radius ?? 450) ** 2;
    // junctions: a map point shared by two roads or more, and the half width of the widest carriageway through it
    const roads = o.world.data.roads, jkey = (p) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`, through = new Map();
    roads.forEach((r, ri) => {
      if (!r || !r.p || r.p.length < 2 || r.b) return;
      const st = roadStyle(r);
      if (st.minor && !st.drivable) return;
      for (const p of r.p) { const k = jkey(p); let e = through.get(k); if (!e) through.set(k, (e = [])); if (!e.some((x) => x[0] === ri)) e.push([ri, st.hw]); }
    });
    // how far from a vertex the sidewalk line of road ri stops: at the kerb of the widest other road crossing there
    const trim = (p, ri) => { const e = through.get(jkey(p)); let w = 0; if (e) for (const [rj, hw] of e) if (rj !== ri) w = Math.max(w, hw); return Math.max(4, w + 0.8); };
    roads.forEach((r, ri) => {
      if (!r || !r.p || r.p.length < 2 || r.b) return;
      const st = roadStyle(r);
      if (st.minor || !st.sidewalk) return;
      const off = st.hw + st.sidewalk * 0.55;
      for (let i = 0; i < r.p.length - 1; i++) {
        const a = r.p[i], b = r.p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L < 8 || ((a[0] + b[0]) / 2 - C.x) ** 2 + ((a[1] + b[1]) / 2 - C.z) ** 2 > R2) continue;
        // trim the ends so people turn at the kerb of a crossing street rather than walking into the junction
        const t0 = trim(a, ri), t1 = trim(b, ri);
        if (L - t0 - t1 < 3) continue;
        const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
        for (const side of [-1, 1]) {
          const ox = -tz * off * side, oz = tx * off * side;
          // n: away from the road; lo / hi: how far a person may step off the line toward the kerb / the wall
          segs.push({ ax: a[0] + ox + tx * t0, az: a[1] + oz + tz * t0, tx, tz, len: L - t0 - t1, nx: -tz * side, nz: tx * side,
            lo: -Math.max(0, st.sidewalk * 0.55 - 0.45), hi: Math.max(0, st.sidewalk * 0.45 - 0.35) });
        }
      }
    });
    // and off the asphalt where the map says so (a crossing at a node the roads do not share, a corner's kerb return):
    // each end steps in until the line is on paving, up to 8 m; a line on asphalt all along is dropped
    if (typeof o.world.surfaceAt === 'function') {
      const out = {}, paved = (g, s) => o.world.surfaceAt(g.ax + g.tx * s, g.az + g.tz * s, out).tag !== 'asphalt';
      for (let i = segs.length - 1; i >= 0; i--) {
        const g = segs[i];
        let a = 0, b = g.len;
        while (a < Math.min(8, g.len) && !paved(g, a)) a += 0.5;
        while (b > Math.max(a, g.len - 8) && !paved(g, b)) b -= 0.5;
        if (b - a < 3) { segs.splice(i, 1); continue; }
        g.ax += g.tx * a; g.az += g.tz * a; g.len = b - a;
      }
    }
    const n = segs.length ? o.count : 0;
    // sources: [{ gltf, height, textured }]: baked people (height optional: the file's), low-poly characters, and the
    // clip libraries; the legacy man / woman pair still works
    const all = o.sources || [o.man && { gltf: o.man, height: 1.76 }, o.woman && { gltf: o.woman, height: 1.66, textured: true }].filter(Boolean);
    this.libs = {};
    for (const s of all) { const lib = s.gltf.scene && s.gltf.scene.userData.peopleClips; if (lib) this.libs[lib.sex] = s.gltf; }
    this.sources = all.filter((s) => !(s.gltf.scene && s.gltf.scene.userData.peopleClips));
    this.sources.forEach((s) => this._prepare(s));
    this.shadows = n && this.sources.length ? new ContactShadows({ parent: this.group, max: n, opacity: o.shadowOpacity ?? 0.8 }) : null;
    this._ground = (x, z) => this.world.getGroundHeight(x, z);
    // roles in fixed shares (ROLES; a crowd of eight or more has a pair talking), shuffled; pairs take two places
    const roles = [];
    if (this.sources.length && this._hasLibrary()) {
      const share = Object.fromEntries(ROLES), groups = [];
      const pairs = n >= 8 ? Math.max(1, Math.round(n * share.pair / 2)) : 0;
      for (let k = 0; k < pairs; k++) groups.push(['pair', 'pair2']);
      for (const r of ['wait', 'text', 'phone']) for (let k = Math.round(n * share[r]) || (r === 'text' && n >= 6 ? 1 : 0); k > 0; k--) groups.push([r]);
      while (groups.reduce((s, x) => s + x.length, 0) < n) groups.push(['walk']);
      for (let i = groups.length - 1; i > 0; i--) { const j = (this.R() * (i + 1)) | 0; [groups[i], groups[j]] = [groups[j], groups[i]]; }
      for (const g of groups) if (roles.length + g.length <= n) roles.push(...g);
    } else if (this.sources.length) for (let i = 0; i < n; i++) roles.push(this.R() < 0.18 ? 'wait' : 'walk'); // low-poly: walk / idle
    this._frame = 0;
    for (let i = 0; i < roles.length; i++) {
      const p = this._makePerson(this.sources[i % this.sources.length], roles[i]);
      if (roles[i] === 'pair2') { const a = this.people[this.people.length - 1]; a.partner = p; p.partner = a; p.role = 'pair'; p.follower = true; }
      this.people.push(p);
    }
    this._t = 0;
  }

  _hasLibrary() { return !!(this.libs.m || this.libs.f); }

  /** The clips of a source by name: its own (Idle, Walk, Run) and its sex's library fitted to it. */
  _prepare(S) {
    if (S.clips) return S;
    const anims = S.gltf.animations || [], info = S.gltf.scene.userData.person;
    const lib = info ? this.libs[info.sex] || this.libs[/^woman/i.test(S.gltf.scene.children[0] && S.gltf.scene.children[0].name) ? 'f' : 'm'] || null : null;
    S.clips = {};
    for (const c of [...anims, ...(lib ? personClips(S.gltf, lib) : [])]) S.clips[c.name] = c;
    // the legacy names: '_walk' / '|idle' (Quaternius) map to Walk / Idle
    if (!S.clips.Walk) { const w = clip(anims, '_walk') || clip(anims, 'walk') || clip(anims, 'walking'); if (w) S.clips.Walk = w; }
    if (!S.clips.Idle) { const w = clip(anims, '|idle') || clip(anims, '_idle') || clip(anims, 'idle'); if (w) S.clips.Idle = w; }
    S.baked = !!info;
    return S;
  }

  _makePerson(S, role) {
    const R = this.R;
    const { holder, model, scale } = clonePerson(S, S.height, personVariety(R), R, this.hair);
    this.group.add(holder);
    const p = {
      holder, model, scale, src: S, role, mixer: new THREE.AnimationMixer(model), actions: {}, cur: null, prev: null, curName: '',
      seg: 0, s: 0, dir: 1, off: 0, lane: 0, yaw: 0, yawGoal: 0, state: 'walk', timer: 0, nextStop: 8 + R() * 30, speedMul: 1,
      walk: 'Walk', pace: 1, cycle: 1.3, speed: 0, partner: null, follower: false, talking: false, phone: null,
      acc: 0, phase: (R() * 8) | 0, seen: -1, face: null, faceOn: false, glance: 0, glanceCool: R() * 3, x: 0, z: 0,
      meshes: [], bones: [], auto: true,
    };
    // a walk style of its own (only the clips this source has)
    let total = 0; const ok = WALKS.filter(([w]) => S.clips[w]);
    for (const [, w] of ok) total += w;
    let u = R() * total; for (const [w, wt] of ok) { if (u < wt) { p.walk = w; break; } u -= wt; }
    p.pace = 0.9 + R() * 0.2;
    // the ground speed the walk cycle covers at this person's size (baked people carry it; 1.4 / 1.25 m/s for the
    // low-poly man / woman): the person walks at 0.9 to 1.1 of it and the cycle is played at that rate
    const wc = S.clips[p.walk];
    p.cycle = ((wc && wc.userData && wc.userData.speed) || (S.textured ? 1.25 : 1.4)) * scale;
    model.traverse((m) => {
      if (m.isMesh) { p.meshes.push(m); m.onBeforeRender = () => { p.seen = this._frame; }; }
      if (m.isBone && FACE_BONE.test(m.name)) { m.matrixAutoUpdate = false; m.updateMatrix(); } // only PersonFace moves them
      else if (m.isBone) p.bones.push(m);
    });
    if ((role === 'text' || role === 'phone') && S.baked) this._givePhone(p);
    if (this.shadows) this.shadows.add(holder, model);
    if (this.postfx) holder.traverse((m) => { if (m.isMesh) this.postfx.track(m); });
    this._start(p, 0);
    return p;
  }

  _givePhone(p) {
    let hand = null; p.model.traverse((b) => { if (!hand && b.isBone && /R_Hand$/.test(b.name)) hand = b; });
    if (!hand) return;
    const P = phoneParts(), phone = new THREE.Group();
    phone.add(new THREE.Mesh(P.body, P.bodyMat), new THREE.Mesh(P.screen, P.screenMat));
    // in the hand bone's frame (Bip01: x from the wrist along the fingers, y out of the palm): lying in the palm, its
    // long side along the fingers, the screen out of the palm (toward the eyes in Texting, the cheek in Phone: fitted
    // to where the clips hold the right hand)
    const Y = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0.8, 0.55).normalize(), X = new THREE.Vector3().crossVectors(Y, Z);
    phone.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    phone.position.set(0.07, 0, 0).addScaledVector(Z, 0.02);
    hand.add(phone);
    phone.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } });
    p.phone = phone;
  }

  /** The clip that a person's current activity plays, its time scale. */
  _play(p, name, fade = 0.45, timeScale = 1) {
    const c = p.src.clips[name] || p.src.clips.Idle || p.src.clips.Walk;
    if (!c) return;
    let a = p.actions[c.name];
    if (!a) a = p.actions[c.name] = p.mixer.clipAction(c);
    a.timeScale = timeScale;
    if (a === p.cur) return;
    if (p.prev && p.prev !== a && p.prev !== p.cur) p.prev.stop();
    a.reset(); a.setEffectiveWeight(1); a.play();
    if (p.cur && fade > 0) a.crossFadeFrom(p.cur, fade, false); else if (p.cur) p.cur.stop();
    p.prev = p.cur; p.cur = a; p.curName = name;
  }

  /** Bones recomposed from their position / quaternion each frame (on), or left as they are (off: no mixer update). */
  _auto(p, on) { for (const b of p.bones) b.matrixAutoUpdate = on; p.auto = on; }

  /** A role's first activity (also after a respawn); `time`: where in the clip it starts. */
  _start(p, time) {
    const R = this.R;
    if (!p.auto) this._auto(p, true);
    for (const a of Object.values(p.actions)) a.stop();
    p.cur = p.prev = null; p.speedMul = 1; p.glance = 0;
    if (p.role === 'walk') { p.state = 'walk'; this._play(p, p.walk, 0, p.pace); p.speed = p.cycle * p.pace; }
    else {
      p.state = 'stand'; p.speed = 0; p.timer = 4 + R() * 8;
      const first = { wait: R() < 0.5 ? 'Wait' : 'LookAround', text: 'Texting', phone: 'Phone', pair: p.follower ? 'Listen' : 'Talk' }[p.role] || 'Idle';
      this._play(p, first, 0);
      p.talking = first.startsWith('Talk');
    }
    if (p.cur && time) { p.cur.time = time % p.cur.getClip().duration; }
    // stopping the actions put the bones back in the bind pose: pose them now (the next mixer step may be frames away)
    p.mixer.update(0); p.acc = 0;
    if (p.face && p.faceOn) { p.face.rest(); p.faceOn = false; }
  }

  /** Put person p (and a pair's partner) on a random sidewalk point between dMin and dMax metres from (x, z). */
  _place(p, x, z, dMin, dMax) {
    if (p.follower) return; // placed with its partner
    const R = this.R, S = this.segs, C = this._cand || (this._cand = []);
    // the sidewalk lines that reach within dMax: on a district-wide set of lines (Atlanta: 3900 over 2.8 km) forty
    // random picks almost never land near (x, z), and everyone was put somewhere else in the city every frame
    C.length = 0;
    for (let i = 0; i < S.length; i++) {
      const g = S[i], mx = g.ax + g.tx * g.len * 0.5 - x, mz = g.az + g.tz * g.len * 0.5 - z, r = dMax + g.len * 0.5;
      if (mx * mx + mz * mz < r * r) C.push(i);
    }
    const N = C.length;
    for (let k = 0; k < 40; k++) {
      const i = N ? C[(R() * N) | 0] : (R() * S.length) | 0, g = S[i];
      let s = R() * g.len;
      // standers wait near a block's end, at the kerb; pairs need room for two
      if (p.role === 'wait') s = R() < 0.5 ? Math.min(g.len, 0.6 + R() * 1.5) : Math.max(0, g.len - 0.6 - R() * 1.5);
      if (p.role === 'pair' && g.len < 3) continue;
      if (p.role === 'pair') s = Math.min(g.len - 0.6, Math.max(0.6, s));
      const px = g.ax + g.tx * s, pz = g.az + g.tz * s, d = Math.hypot(px - x, pz - z);
      if (k < 39 && (d < dMin || d > dMax)) continue;
      if (k < 30 && this._crowded(p, px, pz, p.role === 'pair' ? 1.6 : 1.0)) continue;
      p.seg = i; p.s = s; p.dir = R() < 0.5 ? 1 : -1;
      p.lane = g.lo * 0.6 + (g.hi * 0.6 - g.lo * 0.6) * R(); p.off = p.lane;
      const along = Math.atan2(-g.tx * p.dir, -g.tz * p.dir);
      if (p.role === 'walk') p.yaw = along;
      else if (p.role === 'wait') { p.off = g.lo * 0.8; p.yaw = Math.atan2(g.nx, g.nz) + (R() - 0.5) * 0.6; } // facing the road
      else if (p.role === 'pair') {
        const q = p.partner; p.off = q.off = g.hi * 0.45 + g.lo * 0.1; p.dir = 1;
        q.seg = i; q.s = s + 0.55; p.s = s - 0.55; q.dir = -1;
        p.yaw = Math.atan2(-g.tx, -g.tz) + (R() - 0.5) * 0.4; q.yaw = Math.atan2(g.tx, g.tz) + (R() - 0.5) * 0.4;
        q.yawGoal = q.yaw; q.lane = q.off;
      } else p.yaw = along + (R() - 0.5) * 1.2 + (R() < 0.4 ? Math.PI / 2 * (R() < 0.5 ? 1 : -1) : 0);
      p.yawGoal = p.yaw;
      return;
    }
  }

  /** Someone (other than p and its partner) stands or walks within r metres of (x, z). */
  _crowded(p, x, z, r) {
    for (const q of this.people) if (q !== p && q !== p.partner && (q.x - x) ** 2 + (q.z - z) ** 2 < r * r) return true;
    return false;
  }

  /** Spread everyone around (x, z) (load, respawn key, bench). */
  scatter(x, z, seed) {
    if (seed !== undefined) this.R = rng(seed);
    for (const p of this.people) { p.x = p.z = 1e9; }
    for (const p of this.people) {
      this._place(p, x, z, 4, 70);
      this._start(p, this.R() * 8);
      this._pos(p);
    }
    this.update(0, x, z);
  }

  /** World position of p from its sidewalk coordinates (into p.x / p.z). */
  _pos(p) {
    const g = this.segs[p.seg];
    p.x = g.ax + g.tx * p.s + g.nx * p.off; p.z = g.az + g.tz * p.s + g.nz * p.off;
  }

  /**
   * Walk everyone on, around (x, z) (the player). car: the player's car or null, { x, z, fx, fz (forward), hl, hw (half
   * length / width), speed (m/s) }: who stands in its path steps aside (see the header); the people near it glance at it.
   */
  update(dt, x, z, car = null) {
    const S = this.segs;
    if (!S.length) return;
    this._frame++;
    const R = this.R;
    for (const p of this.people) this._pos(p);
    for (const p of this.people) {
      let g = S[p.seg];
      if (car && dt > 0) { this._clear(p, g, car, dt); g = S[p.seg]; }
      if (dt > 0) this._behave(p, g, dt, R);
      if ((p.x - x) ** 2 + (p.z - z) ** 2 > this.keep * this.keep && !p.follower) {
        this._place(p, x, z, 30, 70);
        if (p.partner) this._start(p.partner, R() * 8);
        this._start(p, R() * 8);
        this._swapModel(p);
      }
      this._pos(p);
    }
    // place, animate (rate by distance and visibility), shadows near only
    const nearList = this._near || (this._near = []);
    nearList.length = 0;
    for (const p of this.people) {
      const h = p.holder, d = Math.hypot(p.x - x, p.z - z);
      h.position.set(p.x, this.world.getGroundHeight(p.x, p.z), p.z);
      h.rotation.y = p.yaw;
      const cast = d < 30;
      if (p.meshes[0] && p.meshes[0].castShadow !== cast) for (const m of p.meshes) m.castShadow = cast && !(m.material && m.material.alphaTest > 0);
      if (dt > 0) {
        p.acc += dt;
        const rate = this._frame - p.seen > 1 && d > 8 ? 8 : d < 16 ? 1 : d < 32 ? 2 : d < 55 ? 3 : 4;
        const run = (this._frame + p.phase) % rate === 0 || p.acc > 0.5;
        // a frame without a mixer update leaves the bones' local matrices as they were: skip recomposing them
        if (run !== p.auto) this._auto(p, run);
        if (run) { p.mixer.update(p.acc); p.acc = 0; }
        if (d < 9 && p.src.baked) nearList.push([d, p]);
        else if (p.faceOn) { p.face.rest(); p.faceOn = false; }
      }
    }
    // faces of the nearest few: blink, glance at the car / player, look at a partner
    if (dt > 0) {
      nearList.sort((a, b) => a[0] - b[0]);
      for (let i = 0; i < nearList.length; i++) {
        const p = nearList[i][1];
        if (i >= 6) { if (p.faceOn) { p.face.rest(); p.faceOn = false; } continue; }
        if (!p.face) p.face = new PersonFace(p.model, { rand: R });
        p.faceOn = true;
        let target = null;
        p.glanceCool -= dt; p.glance -= dt;
        if (p.glance <= 0 && p.glanceCool <= 0) { p.glanceCool = 2 + R() * 4; if (R() < 0.55) p.glance = 1 + R() * 1.8; }
        if (p.glance > 0) target = _look.set(car ? car.x : x, this.world.getGroundHeight(x, z) + (car ? 1.15 : 1.6), car ? car.z : z);
        else if (p.partner && p.state === 'stand') { const q = p.partner; target = _look.set(q.x, q.holder.position.y + 1.6 * q.scale, q.z); }
        p.face.update(dt, target, { talk: p.talking ? 1 : 0 });
      }
    }
    if (this.shadows) { const e = this._eye || (this._eye = { x: 0, z: 0 }); e.x = x; e.z = z; this.shadows.update(this._ground, e); }
  }

  /** One person's behaviour for dt: walking with stops, turns at block ends, avoiding others; standers' clip changes. */
  _behave(p, g, dt, R) {
    p.timer -= dt;
    if (p.state === 'stand') {
      if (p.role === 'pair' && !p.follower && p.timer <= 0) { // swap who talks
        p.timer = 4 + R() * 6;
        const a = p.talking ? p : p.partner, b = a === p ? p.partner : p;
        this._play(a, R() < 0.5 ? 'Listen' : 'Listen2'); a.talking = false;
        this._play(b, R() < 0.5 ? 'Talk' : 'Talk2'); b.talking = true;
      } else if ((p.role === 'wait') && p.timer <= 0) {
        p.timer = 6 + R() * 10; this._play(p, ['Wait', 'LookAround', 'LookAround2', 'Idle2'][(R() * 4) | 0], 0.6);
      } else if (p.role === 'walk' && p.timer <= 0) { // the end of a stop
        if (p.after === 'turn') { p.dir = -p.dir; p.yawGoal = Math.atan2(-g.tx * p.dir, -g.tz * p.dir); }
        p.state = 'walk'; this._play(p, p.walk, 0.5, p.pace);
      }
      this._turn(p, dt);
      return;
    }
    // ---- walking
    const along = Math.atan2(-g.tx * p.dir, -g.tz * p.dir);
    if (p.state === 'walk') p.yawGoal = along;
    const err = Math.abs(Math.atan2(Math.sin(p.yawGoal - p.yaw), Math.cos(p.yawGoal - p.yaw)));
    this._turn(p, dt);
    // turning round: step in place, slower cycle; then on
    const turning = err > 0.5;
    if (p.cur) p.cur.timeScale = p.pace * (turning ? 0.55 : Math.max(0.6, p.speedMul));
    if (!turning) p.s += p.speed * p.speedMul * p.dir * dt;
    if (p.s < 0 || p.s > g.len) { // the end of the block: turn round, or first wait at the kerb, facing the road
      p.s = Math.max(0, Math.min(g.len, p.s));
      if (this._hasLibrary() && R() < 0.35) {
        p.state = 'stand'; p.after = 'turn'; p.timer = 2 + R() * 4; p.yawGoal = Math.atan2(g.nx, g.nz);
        this._play(p, R() < 0.5 ? 'Wait' : 'LookAround', 0.5);
      } else { p.dir = -p.dir; p.yawGoal = Math.atan2(-g.tx * p.dir, -g.tz * p.dir) + (R() < 0.5 ? 1e-3 : -1e-3); }
      return;
    }
    // a short stop now and then
    p.nextStop -= dt;
    if (p.nextStop <= 0) {
      p.nextStop = 15 + R() * 35;
      if (this._hasLibrary() && R() < 0.3) { p.state = 'stand'; p.after = null; p.timer = 2.5 + R() * 4; this._play(p, STOPS[(R() * STOPS.length) | 0], 0.5); return; }
    }
    this._avoid(p, g, dt);
  }

  /** Turn p's heading toward its goal (at most TURN_RATE, eased). */
  _turn(p, dt) {
    const d = Math.atan2(Math.sin(p.yawGoal - p.yaw), Math.cos(p.yawGoal - p.yaw));
    const step = Math.sign(d) * Math.min(Math.abs(d), TURN_RATE * dt, Math.abs(d) * (1 - Math.exp(-8 * dt)) + 0.4 * dt);
    p.yaw += step;
  }

  /** A walker keeps PASS metres from the people ahead: steps aside to pass (keeping right of someone coming), or falls in behind. */
  _avoid(p, g, dt) {
    const fx = g.tx * p.dir, fz = g.tz * p.dir, rx = -fz, rz = fx; // forward / right on the ground
    const nSide = rx * g.nx + rz * g.nz; // + : my right is away from the road
    let shift = 0, slow = 1, slower = 1;
    for (const q of this.people) {
      if (q === p) continue;
      const dx = q.x - p.x, dz = q.z - p.z;
      if (dx * dx + dz * dz > 16) continue;
      const along = dx * fx + dz * fz, lat = dx * rx + dz * rz; // lat > 0: they are on my right
      if (along < -0.3 || along > 3 || Math.abs(lat) >= PASS) continue;
      const qg = this.segs[q.seg], same = q.state === 'walk' && (qg.tx * fx + qg.tz * fz) * q.dir > 0.5; // walking my way
      // pass on the side away from them; someone straight ahead (coming at me, or standing): keep right
      const need = Math.abs(lat) < 0.08 ? PASS - lat : lat > 0 ? lat - PASS : lat + PASS; // my move to the right
      if (Math.abs(need) > Math.abs(shift)) shift = need;
      if (same && q.speed * q.speedMul < p.speed * p.speedMul && along < 1.6) slower = Math.min(slower, Math.max(0.5, (q.speed * q.speedMul) / Math.max(0.1, p.speed)));
      if (along > -0.1 && along < 0.7 && Math.abs(lat) < 0.42) slow = Math.min(slow, 0.45); // too close: wait a step
    }
    // the shift is along my right, the sidewalk offset along n (away from the road)
    const sgn = nSide >= 0 ? 1 : -1, want = shift ? p.off + shift * sgn : p.lane;
    const goal = Math.max(g.lo, Math.min(g.hi, want));
    // no room on the sidewalk to step round: fall in behind someone slower, or slow down for someone standing
    if (Math.abs(want - goal) > 0.2) slow = Math.min(slow, slower < 1 ? slower : 0.6);
    p.off += Math.max(-1.1 * dt, Math.min(1.1 * dt, goal - p.off));
    p.speedMul += (slow - p.speedMul) * (1 - Math.exp(-4 * dt));
  }

  /** Step person p (on segment g) out of the car's path: aside within the sidewalk, or out of the scene if it would still reach them. */
  _clear(p, g, car, dt) {
    const px = g.ax + g.tx * p.s + g.nx * p.off, pz = g.az + g.tz * p.s + g.nz * p.off;
    const rx = px - car.x, rz = pz - car.z, along = rx * car.fx + rz * car.fz, lat = rx * -car.fz + rz * car.fx;
    const ahead = car.hl + 1.5 + car.speed * 1.2;
    let goal = 0;
    if (car.speed > 0.5 && along > -car.hl - 1 && along < ahead && Math.abs(lat) < car.hw + 1.4) {
      // away from the car's centre line: the sidewalk direction (n) that grows |lat|
      const away = (lat >= 0 ? 1 : -1) * (g.nx * -car.fz + g.nz * car.fx);
      goal = away >= 0 ? g.hi : g.lo;
    }
    if (goal) p.off += Math.max(-3.5 * dt, Math.min(3.5 * dt, goal - p.off)); // quick aside (walkers drift back to their lane in _avoid)
    if (Math.abs(along) < car.hl + 0.5 && Math.abs(lat) < car.hw + 0.45) { // it would reach them
      const q = p.follower ? p.partner : p;
      this._place(q, car.x, car.z, 40, 70);
      this._start(q, this.R() * 8); if (q.partner) this._start(q.partner, this.R() * 8);
    }
  }

  /**
   * Load more people after the start, one at a time (assets: core/Assets with the gltf loader; ids: people GLB ids;
   * url(id) -> the file's URL as the assets resolve it). Each new avatar replaces a repeated one when that person next
   * respawns out of sight. Resolves when all have loaded (failures are skipped with a warning).
   */
  async loadMore(assets, ids, url = (id) => `${id}.glb`) {
    for (const id of ids) {
      const key = `person-${id}`;
      try {
        if (assets.status(key) === null) assets.add(key, { type: 'gltf', url: url(id), weight: 1 });
        const gltf = await assets.loadOne(key);
        if (gltf && !this.sources.some((s) => s.gltf === gltf)) { const S = this._prepare({ gltf }); this.sources.push(S); (this._fresh || (this._fresh = [])).push(S); }
      } catch (e) { console.warn(`[pedestrians] ${id} failed to load`, e); }
    }
    return this.sources.length;
  }

  /** On a respawn: a newly loaded avatar takes the place of one that appears more than once. */
  _swapModel(p) {
    if (!this._fresh || !this._fresh.length || !p.src.baked) return;
    if (this.people.filter((q) => q.src === p.src).length < 2) return;
    const S = this._fresh.shift(), R = this.R;
    const i = this.people.indexOf(p), si = this.shadows ? this.shadows.people.findIndex((e) => e.holder === p.holder) : -1;
    const keep = { role: p.role, partner: p.partner, follower: p.follower, seg: p.seg, s: p.s, dir: p.dir, off: p.off, lane: p.lane, yaw: p.yaw, yawGoal: p.yawGoal };
    if (this.postfx && this.postfx.untrack) p.holder.traverse((m) => { if (m.isMesh) this.postfx.untrack(m); });
    this.group.remove(p.holder);
    p.mixer.stopAllAction();
    p.model.traverse((m) => { if (m.isSkinnedMesh && m.skeleton) m.skeleton.dispose(); });
    if (si >= 0) this.shadows.remove(si);
    const q = this._makePerson(S, keep.role);
    Object.assign(q, keep);
    if (q.partner) q.partner.partner = q;
    this._start(q, R() * 8);
    this.people[i] = q;
  }
}
