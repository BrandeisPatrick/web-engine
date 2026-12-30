// Paint the road surface, signs and sky locally so the transition does not
// compete with the destination for a second map or external texture downloads.
import * as T from 'three';

export function random(seed) {
  return () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
}

export function paint(width, height, draw) {
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export function asphalt(lighting) {
  const map = paint(1024, 768, (ctx, w, h) => {
    const rng = random(823);
    const image = ctx.createImageData(w, h);
    for (let x = 0; x < w; x++) {
      const lane = Math.cos((x / w * 16 - 8) * Math.PI / 1.9);
      const tyre = Math.pow(Math.cos((x / w * 16 - 8) * Math.PI / 1.9), 2);
      const stripe = rng() * 7 + lane * 3 + tyre * 5;
      for (let y = 0; y < h; y++) {
        const k = (y * w + x) * 4, v = 68 + stripe + rng() * 26;
        image.data[k] = v; image.data[k + 1] = v + 3; image.data[k + 2] = v + 9; image.data[k + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    for (const p of [-5.8, -1.9, 1.9, 5.8]) {
      const x = w / 2 + p * w / 16, edge = Math.abs(p) > 4;
      ctx.fillStyle = p < -4 ? '#ffd05a' : '#eeeadd';
      ctx.fillRect(x - 5, 0, 10, edge ? h : h * .31);
      ctx.fillStyle = '#fff9ce';
      ctx.fillRect(x - 3, h * .54, 6, 8);
      if (edge) {
        ctx.fillStyle = '#22273166';
        for (let i = 0; i < h; i += 24) ctx.fillRect(x + Math.sign(p) * 27 - 11, i, 22, 8);
      }
    }
    for (const x of [133, 379, 618, 859]) {
      ctx.fillStyle = '#21263160'; ctx.fillRect(x, 0, 2, h);
    }
    const shade = ctx.createLinearGradient(0, 0, w, 0);
    shade.addColorStop(0, '#080f1faf'); shade.addColorStop(.12, '#161b2411'); shade.addColorStop(.9, '#0000'); shade.addColorStop(1, '#10172266');
    ctx.fillStyle = shade; ctx.fillRect(0, 0, w, h);
  });
  map.wrapS = map.wrapT = T.RepeatWrapping; map.anisotropy = 8;
  const material = new T.MeshStandardMaterial({ map, roughness: .75 });
  // The road UVs retain the station along the curve. Paint a pool below
  // each pair of street lamps and a low beam ahead of the player's car
  // without allocating a set of shadow maps or lighting the opposite lane.
  material.onBeforeCompile = shader => {
    shader.uniforms.roadLights = lighting;
    shader.fragmentShader = 'uniform vec3 roadLights;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float lamp = 1. - abs(fract(vMapUv.y * .25 + .5) * 2. - 1.);
      float side = abs(fract(vMapUv.x) - .5);
      float along = vMapUv.y * 12. - roadLights.y;
      float across = (vMapUv.x - .5) * 16. - roadLights.x;
      float beam = 1. - smoothstep(.28, 1., abs(across) / max(1., 1.6 + along * .25));
      beam *= smoothstep(2., 5., along) * (1. - smoothstep(13., 52., along));
      outgoingLight += roadLights.z * diffuseColor.rgb * (
        vec3(1.,.63,.30) * smoothstep(.18,1.,lamp) * (.28 + 1.7 * side) +
        vec3(.88,.92,1.) * beam * 1.42);
      #include <opaque_fragment>`);
  };
  return material;
}

export function sign(trip, last) {
  const map = paint(1024, 384, (g, w, h) => {
    g.fillStyle = '#073e39'; g.fillRect(0, 0, w, h);
    g.fillStyle = last ? '#08694f' : '#0d635c'; g.fillRect(4, 4, w - 8, h - 8);
    g.lineWidth = 9; g.strokeStyle = '#e7eddf';
    g.beginPath(); g.roundRect(13, 13, w - 26, h - 26, 17); g.stroke();
    g.fillStyle = '#173787'; g.beginPath(); g.moveTo(64, 80);
    g.lineTo(114, 60); g.lineTo(161, 73); g.lineTo(213, 60); g.lineTo(257, 80);
    g.quadraticCurveTo(257, 223, 161, 250); g.quadraticCurveTo(64, 223, 64, 80);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#b13b40'; g.fillRect(69, 86, 182, 40);
    g.fillStyle = 'white'; g.textAlign = 'center'; g.font = 'bold 26px sans-serif';
    g.fillText('INTERSTATE', 161, 116);
    g.font = 'bold 90px sans-serif'; g.fillText(trip.number, 161, 211);
    g.font = 'bold 52px sans-serif';
    g.fillText(last ? 'CITY LIMITS' : 'THROUGH TRAFFIC', 619, 106);
    g.font = 'bold 127px sans-serif'; g.fillText(trip.to.name, 621, 248, 690);
    for (const x of [166, 512, 858]) {
      g.beginPath(); g.moveTo(x - 19, 278); g.lineTo(x + 19, 278); g.lineTo(x + 19, 304);
      g.lineTo(x + 44, 304); g.lineTo(x, 347); g.lineTo(x - 44, 304); g.lineTo(x - 19, 304); g.closePath(); g.fill();
    }
  });
  map.anisotropy = 4;
  return new T.MeshBasicMaterial({ map });
}

export function contact() {
  const map = paint(128, 128, ctx => {
    const grad = ctx.createRadialGradient(64, 64, 29, 64, 64, 64);
    grad.addColorStop(0, '#070b13f5'); grad.addColorStop(.56, '#070b13a4'); grad.addColorStop(1, '#070b1300');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 128, 128);
  });
  return new T.MeshBasicMaterial({ map, depthWrite: false, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 });
}

// Blend the departure and destination lighting over the whole journey.
// Free driving uses each map's default. A themed drive has its own hour.
export function atmosphere(scene, startHour, endHour) {
  const light = { Morning: -.95, Sunrise: -.1, 'Late sun': 0, Sunset: .24, Dusk: .72, Evening: .85, Night: 1 };
  const start = light[startHour] ?? 0, end = light[endHour] ?? 0;
  const phase = { value: start }, drift = { value: 0 };
  const rng = random(77);
  const noise = new T.DataTexture(Uint8Array.from({ length: 128 * 128 }, () => rng() * 255), 128, 128, T.RedFormat);
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.minFilter = noise.magFilter = T.LinearFilter; noise.needsUpdate = true;
  const sky = new T.Mesh(new T.SphereGeometry(1350, 34, 16), new T.ShaderMaterial({
    uniforms: { noiseMap: { value: noise }, phase, drift }, side: T.BackSide, depthWrite: false,
    vertexShader: `varying vec3 dir;
    void main() {
      dir = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
    }`,
    fragmentShader: `uniform sampler2D noiseMap;
    uniform float phase, drift;
    varying vec3 dir;
    void main() {
      vec3 d = normalize(dir);
      vec3 sun = normalize(vec3(-.31,.122 - .331 * phase,-1.));
      float a = length(d - sun);
      float h = max(0.,d.y);
      vec3 blue = mix(vec3(.55,.61,.75),vec3(.065,.19,.43),smoothstep(.05,.54,h));
      vec3 col = mix(vec3(.99,.69,.42),blue,smoothstep(0.,.22,h));
      vec2 p = d.xz / (.1+h) * vec2(.058,.085) + vec2(drift,0.);
      float cloud = texture2D(noiseMap,p).r*.55 + texture2D(noiseMap,p*2.45).r*.26
        + texture2D(noiseMap,p*5.7).r*.13 + texture2D(noiseMap,p*13.).r*.06;
      col = mix(col, mix(vec3(.99,.72,.56),vec3(.62,.67,.82),smoothstep(.13,.41,h)),
        smoothstep(.5,.72,cloud)*smoothstep(.015,.135,h)*.82);
      float dark = smoothstep(.23,.98,phase);
      col = mix(col,col.bgr * vec3(.66,.97,1.24),max(-phase,0.) * .68);
      col = mix(col, col * vec3(.012,.021,.065) + vec3(.012,.013,.028)*exp(-h*6.),dark);
      col += vec3(1.,.48,.13) * (.46*exp(-a*5.)+1.5*exp(-a*21.)) * (1.-dark);
      col = mix(col,vec3(1.,.97,.76), (1.-smoothstep(.018,.021,a))*smoothstep(-.03,.006,d.y));
      gl_FragColor = vec4(col,1.);
      #include <colorspace_fragment>
    }`,
  }));
  sky.renderOrder = -10;
  scene.add(sky);
  scene.fog = new T.FogExp2(0xf3c79e, .00225);
  const sun = new T.DirectionalLight(0xffd09a, 3.5);
  sun.position.set(-.50, .31, -.83);
  const fill = new T.HemisphereLight(0xfff5ff, 0xb8998a, 1.36);
  scene.add(sun, fill);
  const env = paint(512, 256, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    for (const [k, c] of [[0, '#4171a7'], [.35, '#a6cce8'], [.485, '#ffddaa'], [.511, '#534944'], [.62, '#342d2c'], [1, '#585357']]) sky.addColorStop(k, c);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i++) { ctx.fillStyle = '#37363c'; ctx.fillRect(i, 129, 1, -rng() * 13); }
  });
  env.mapping = T.EquirectangularReflectionMapping;
  scene.environment = env;
  const haze = scene.fog.color.clone(), late = new T.Color(0x273452), early = new T.Color(0xb6d8ed);
  return { sky, update(state, length) {
    const t = T.MathUtils.smoothstep(state.s / length, 0, 1);
    const k = phase.value = start + (end - start) * t;
    drift.value = state.elapsed * .00016;
    const dark = T.MathUtils.smoothstep(k, .23, .98), day = Math.max(0, -k);
    scene.fog.color.copy(haze).lerp(early, day).lerp(late, dark);
    scene.environmentIntensity = 1 - dark * .87;
    sun.position.y = .31 - .32 * k;
    sun.intensity = 3.5 * (1 - T.MathUtils.smoothstep(k, .05, .76));
    sun.color.setRGB(1, .63 + .23 * day, .32 + .4 * day);
    fill.intensity = 1.36 - 1.09 * dark;
    fill.color.setRGB(1 - .56 * dark, .91 - .32 * dark, 1);
    return dark;
  } };
}
