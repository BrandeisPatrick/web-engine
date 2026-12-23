// The player's car in the city demos: ONE seam, createPlayerCar(def, game), for every way a city makes its car.
//   - an engine car: def { id, type, color, spec?, gearbox?, engine? } -> an HD body from the engine
//     (createCarVisual(type)) on a VehicleController (def.spec, else the body's own spec), smoothed between fixed
//     steps, with its own Gearbox, EngineAudio voice (def.engine), skid marks and smoke (TyreFx), lamps on the
//     clustered lights (desktop) or one spot light (phones), and the knocks, camera shake and rumble of a hit
//   - a city's own car: def { id, create(game) } (Miami's hero car, car.js), any object with the same interface
// The interface the kit drives (city-game.js): root, vc (the VehicleController), spec ({ length, width }), state (what
// the chase rig reads), gearbox; drive(input) once a frame, fixedUpdate(dt), update(dt, alpha, darkness),
// reset(x, y, z, heading), dispose(); optional knock(hit, loose) (a loose prop hit at `hit` m/s), afterRig(dt),
// afterRender(), quiet() (bench captures), motor (its EngineAudio).
// The cars modelled in Blender (samples/public/vehicles/<type>/) are vehicle types once loaded: loadCarModels(types)
// registers them (VehicleModel.js); the kit runs it before the world (the traffic draws them) and the player's car.
import * as THREE from 'three';
import { PoseInterpolator } from '@vibe/engine/core';
import { VehicleController, Gearbox } from '@vibe/engine/physics';
import { TyreFx } from '@vibe/engine/render';
import { EngineAudio } from '@vibe/engine/audio';
import { createCarVisual, loadVehicleModel } from '@vibe/engine/world';

const PLAYER = new Set(['pickup-crew', 'saloon', 'crossover', 'coupe']); // cars with a level of their own for the driven car (player.glb): the desktop draws it
const later = new Set(); // Blender cars registered without the level the driven car is drawn with (nobody drives them yet)
let desk = true;
/**
 * Register the Blender cars among these vehicle types (their files in samples/public/vehicles/<type>/). driven: the
 * type the player starts in. A phone (desktop false) loads only that car's hero level (the traffic draws the others'
 * mid and far levels); the desktop loads every hero level, and the player level of the driven car where it has one
 * (PLAYER). The level a car was left without loads when it is picked (heroLoad).
 */
export const loadCarModels = (types = [], driven = null, desktop = desk) => Promise.all(types.map((type) => {
  desk = desktop;
  const mine = !driven || driven === type, player = desk && mine && !!driven && PLAYER.has(type);
  if (desk ? PLAYER.has(type) && !player : !mine) later.add(type); else later.delete(type);
  return loadVehicleModel(type, { base: `${import.meta.env.BASE_URL}vehicles/`, hero: desk || mine, player });
}));
/** The load of the level a car is driven with when loadCarModels left it out, else null (nothing to wait for). */
export const heroLoad = (type) => (later.has(type) ? loadCarModels([type], type) : null);

/** The car a def describes, made for this game (synchronous: a car can be swapped from a settings change). */
export function createPlayerCar(def, game) {
  return def.create ? def.create(game) : new EngineCar(def, game);
}

const _hp = new THREE.Vector3(), _ha = new THREE.Vector3(), _lp = new THREE.Vector3(), _aim = new THREE.Vector3(), _at = new THREE.Vector3();

const HEADLIGHTS = {
  spot: { slope: 0.061, inner: 0.275, outer: 0.5, intensity: 520, decay: 1.6 },
  cluster: { slope: 0.06, inner: 0.36, outer: 0.55, rgb: [180, 170, 154], near: 0 },
};
const REAR = { slope: .3, inner: 1, outer: 1.45, running: .5, braking: 2.5, reach: 5, setback: .25 };

class EngineCar {
  constructor(def, game) {
    const { scene, postfx, physics } = game;
    this.def = def; this.id = def.id; this.game = game;
    this.visual = createCarVisual(def.type, { color: def.color, shadowOpacity: 0.9 });
    this.root = this.visual.root;
    this.spec = def.spec || this.visual.spec;
    this.vc = new VehicleController(this.spec);
    this.smooth = new PoseInterpolator(this.vc);
    this.gearbox = new Gearbox(def.gearbox);
    this.motor = new EngineAudio({ bus: game.audio, ...def.engine, idle: this.gearbox.o.idle, redline: this.gearbox.o.redline });
    this.tyres = new TyreFx({ scene, atmosphere: game.atmo, lift: 0.04 });
    this.physics = physics;
    this.controls = { throttle: 0, brake: 0, steer: 0, handbrake: false }; // what vc.step() reads
    this.throttle = 0;
    this.state = { velocity: this.vc.velocity, speedKmh: 0, grounded: true, wheelSlip: 0, accel: this.vc.localAccel };
    this.hitCool = 0; this.knockCool = 0;
    scene.add(this.root);
    if (postfx) postfx.track(this.root);
    // phones: the headlights as one real spot light between the lamps (docs/HOWTO.md "Headlights"), always in the
    // scene (a light that comes and goes changes every lit material's program) and dark while the car is hidden; a
    // desktop tier that switches its lamps with the hour (the kit's lampSwitch) has it by day, hidden after dark
    // (its headlights are then a cluster spot, clusterLamps; both light sets are compiled under the loading bar)
    this.headlights = game.city?.headlights || HEADLIGHTS;
    if ((!game.world.clustered || game.lampSwitch) && !game.headSpot) {
      const { inner, outer, decay } = this.headlights.spot;
      game.headSpot = new THREE.SpotLight(0xfff0dc, 0, 70, outer, 1 - inner / outer, decay);
      scene.add(game.headSpot, game.headSpot.target);
    }
    this.headSpot = game.headSpot || null;
  }

  reset(x, y, z, heading) {
    this.vc.reset(_at.set(x, y, z), heading, this.physics);
    this.smooth.snap(); this.smooth.apply(this.root, 1);
    this.state.velocity = this.vc.velocity; this.state.accel = this.vc.localAccel;
    this.gearbox.reset(); this.tyres.clear();
  }

  drive(input) {
    const c = this.controls;
    this.throttle = input.throttle; c.brake = input.brake; c.steer = input.steer; c.handbrake = input.handbrake;
  }

  fixedUpdate(dt) {
    const c = this.vc, G = this.game;
    this.smooth.save();
    this.controls.throttle = this.throttle * (1 - this.gearbox.cut); // less the gearbox's torque cut at an upshift
    c.step(dt, this.controls, this.physics);
    this.hitCool -= dt; this.knockCool -= dt;
    if (c.impact > 3 && this.hitCool <= 0) { // a hit (m/s into a wall, a pole or a car): a knock, a camera shake and a rumble
      const k = Math.min(1, c.impact / 14);
      G.sfx.play(c.impact > 8 ? 'impact.metal' : 'impact.thud', { at: this.root, gain: 0.3 + 0.7 * k }); G.rig.addTrauma(Math.min(0.6, c.impact / 15));
      G.input.map.gamepad.rumble(0.3 + 0.7 * k, 140 + 200 * k); this.hitCool = 0.25;
    }
  }

  /** A cone, drum or barrier knocked (LooseProps.couple): a hollow knock (a thud for a barrier) and a light rumble. */
  knock(hit, loose) {
    if (hit <= 1 || this.knockCool > 0) return;
    const G = this.game;
    G.sfx.play(loose.hitType === 'barrier' ? 'impact.thud' : 'impact.wood', { at: loose.hitPosition, gain: Math.min(1, 0.25 + hit / 15), rate: 1.25 });
    G.rig.addTrauma(0.05); G.input.map.gamepad.rumble(0.15, 60); this.knockCool = 0.08;
  }

  update(dt, alpha, darkness) {
    const c = this.vc, body = this.root;
    this.smooth.apply(body, alpha);
    this.visual.update(dt, c, { darkness }); // wheels roll, steer and ride; brake / reverse / head lamps
    this.tyres.update(dt, c, body);
    const s = this.state; s.speedKmh = c.speed * 3.6; s.grounded = c.grounded; s.wheelSlip = c.wheelSlip;
    if (this.headSpot) this.headSpot.visible = !this.game.lampsClustered;
    if (this.headSpot) {
      const f = -this.spec.length / 2 - 0.05, beam = this.headlights.spot;
      body.updateMatrixWorld();
      this.headSpot.position.copy(_hp.set(0, 0.62, f).applyMatrix4(body.matrixWorld));
      this.headSpot.target.position.copy(_ha.set(0, 0.62 - 20 * beam.slope, f - 20).applyMatrix4(body.matrixWorld));
      this.headSpot.intensity = beam.intensity * Math.min(1, Math.max(0, (darkness - 0.12) / 0.45));
    }
    this.motor.update(dt, this.gearbox.update(dt, c, this.throttle)); // revs, load and shifts from the gearbox
  }

  /**
   * Desktop (CityLights): the two head lamps as ONE spot from the middle of the nose at twice the intensity (a spot is
   * shaded on every pixel its bounding sphere covers; the pair cost twice as much and their beams overlap from a few
   * metres on), reach 60 m; the tail lamps a small red glow each, brighter on the brake, a wide spot facing back
   * (a point light would light the inside of a pickup's open bed). Returns n.
   */
  clusterLamps(cl, n) {
    const R = this.root;
    if (!R.visible) return n;
    R.updateMatrixWorld();
    const tail = this.headlights.rear || REAR;
    const L = this.spec.length / 2, hw = this.spec.width / 2 - 0.3, tk = tail.running + tail.braking * this.visual.lamps.brake;
    _lp.set(0, 0.65, -L - 0.05).applyMatrix4(R.matrixWorld);
    const { slope, inner, outer, rgb, near } = this.headlights.cluster;
    _aim.set(0, -slope, -1).transformDirection(R.matrixWorld);
    cl.setSpot(n++, _lp.x, _lp.y, _lp.z, 60, rgb[0], rgb[1], rgb[2], 2, _aim.x, _aim.y, _aim.z, Math.cos(inner), Math.cos(outer), near);
    _aim.set(0, -tail.slope, 1).transformDirection(R.matrixWorld);
    for (const side of [-1, 1]) {
      _lp.set(side * hw, 0.85, L + tail.setback).applyMatrix4(R.matrixWorld);
      cl.setSpot(n++, _lp.x, _lp.y, _lp.z, tail.reach, tk, 0.02 * tk, 0.01 * tk, 2, _aim.x, _aim.y, _aim.z, Math.cos(tail.inner), Math.cos(tail.outer));
    }
    return n;
  }

  hide() { this.root.visible = false; if (this.headSpot) this.headSpot.intensity = 0; }

  dispose() {
    const { scene, postfx } = this.game;
    scene.remove(this.root); if (postfx) postfx.untrack(this.root);
    this.visual.dispose(); this.tyres.dispose(); this.motor.dispose();
  }
}
