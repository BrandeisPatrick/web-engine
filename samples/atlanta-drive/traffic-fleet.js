// Fictional Atlanta traffic. All five use the kit's shared materials, wheel
// meshes, turn signals and brake-light channels, at all three distances.
import { VM, addTrafficType, registerCarVariant } from '@vibe/engine/world';

const graphite = { c: [0.031, 0.039, 0.047], rough: 0.42, metal: 0.44 };
const bright = { c: [0.84, 0.93, 1], rough: 0.1, metal: 0.24, lamp: 1, cc: 1 };
const green = { c: [0.006, 0.6, 0.51], rough: 0.31, metal: 0.17, cc: 1 };
const iris = { c: [0.006, 0.026, 0.049], rough: 0.05, metal: 0.35, cc: 1 };
const alloy = { c: [0.43, 0.455, 0.48], rough: 0.34, metal: 0.78, cc: 0.16, tex:14, ts:6 };
const satin = { c: [0.29, 0.32, 0.35], rough: 0.46, metal: 0.69 };

// A light guide inside a red lens, a dark surround and a pale reverse
// strip. Profile coordinates are in metres. They follow the recesses in
// the existing rear end and use the same stop light signal as the cells.
const garnet = { c:[.19,.002,.004], rough:.16, metal:.23, cc:1, lamp:2.38 };
const smoked = { c:[.014,.003,.006], rough:.13, metal:.19, cc:.8 };
const guide = { c:[.93,.038,.009], rough:.19, metal:.14, cc:.78, lamp:2 };

function pair(b,z,points,width,m) {
  for(const d of [-1,1])for(let j=1;j<points.length;j++){
    const [x,y]=points[j-1], [x1,y1]=points[j];
    const k=width/(2*Math.hypot(x1-x,y1-y));
    const u=(y1-y)*k, v=(x-x1)*k;
    b.quad([d*(x-u),y-v,z],[d*(x+u),y+v,z],[d*(x1+u),y1+v,z],[d*(x1-u),y1-v,z],m,[0,0,1]);
  }
}

function optics(b,z,profile,lower,light,level) {
  if(level==='far') return;
  pair(b,z+.008,profile,.069,smoked);
  pair(b,z+.011,profile,.046,garnet);
  pair(b,z+.013,profile,.021,guide);
  pair(b,z+.009,lower,.023,satin);
  if(level==='hd'){
    pair(b,z+.012,lower,.009,VM.chrome);
    pair(b,z+.014,light,.011,guide);
  }
}

// Short hood, panoramic roof and a continuous arc to the hatch.
const fastback = {
  electric: true, L: 4.76, W: 1.88, H: 1.44, WB: 2.92, ohF: 0.84, track: 1.615,
  wheelR: 0.352, wheelW: 0.238, rim: 'dark', panorama: true,
  top: [[0,0.63],[0.014,0.72],[0.055,0.79],[0.16,0.88],[0.282,0.967],[0.387,1.265],
    [0.466,1.404],[0.54,1.44],[0.64,1.405],[0.73,1.32],[0.88,1.078],[0.967,1.015],[1,0.9]],
  zones: { cowl: 0.282, roofF: 0.455, roofR: 0.66, deck: 0.9 },
  side: [[0.297,0.538],[0.553,0.763],[0.776,0.826]], seams: [0.285,0.546,0.782],
  belt: [0.925,1.022], roofW: 0.78,
};

function fastbackTrim(b, s, level) {
  const z = s.L / 2, far = level === 'far';
  b.box(0, .847, z + .004, 1.412, .061, .015, smoked);
  b.box(0, .848, z + .015, .88, .017, .01, guide);
  if (far) return;
  optics(b,z+.01,[[.432,.848],[.729,.845],[.821,.783],[.735,.713],[.585,.719]],
    [[.438,.77],[.624,.765]],[[.49,.8],[.698,.799],[.757,.773]],level);
  b.box(0,.894,z-.041,1.266,.021,.12,graphite,{pitch:-.036});
  b.box(0,.335,z+.042,1.36,.074,.035,graphite);
  for (const side of [-1,1]) {
    b.box(side * 0.66, 0.36, z - 0.013, 0.18, 0.025, 0.033, VM.tail);
    if(level==='hd') for(const x of [.29,.49])b.box(side*x,.303,z+.043,.019,.082,.089,graphite,{pitch:-.18});
  }
}

const shuttle = {
  L: 4.82, W: 1.935, H: 1.66, Hc: 2.04, WB: 2.95, ohF: 0.847, wheelR: 0.362,
  track: 1.65, electric: true, roofRails: false,
  top: [[0,0.72],[0.012,0.83],[0.085,0.92],[0.21,0.99],[0.25,1.046],[0.355,1.405],
    [0.437,1.62],[0.55,1.66],[0.728,1.635],[0.854,1.537],[0.968,1.195],[1,1.04]],
  zones: { cowl: 0.249, roofF: 0.42, roofR: 0.82, deck: 0.97 },
  side: [[0.269,0.517],[0.531,0.749],[0.77,0.88]], seams: [0.259,0.524,0.757],
};

function robotaxi(b, s, level) {
  const far = level === 'far', hd = level === 'hd', z = s.L / 2;
  // Weatherproof roof saddle, spinning scanner with two return windows,
  // side cameras and matching turquoise direction bands on the door sills.
  const drum = (x, y, z, height, radius, mat, n) =>
    b.tube([[x,y,z],[x,y+height,z]], radius, n, mat, { caps: true });
  b.box(0, 1.655, 0.16, 1.28, 0.078, 0.585, VM.white);
  drum(0,1.67,0.16,0.12,0.288,VM.white,far ? 8 : 16);
  drum(0,1.786,0.16,0.18,0.224,iris,hd ? 24 : 12);
  drum(0,1.967,0.16,0.066,0.228,VM.white,hd ? 24 : 12);
  b.box(0,0.565,z+0.055,1.33,0.024,0.009,green);
  optics(b,z,[[.474,.953],[.819,.953],[.84,.92],[.825,.845],[.524,.845]],
    [[.382,.886],[.563,.886]],[[.603,.9],[.776,.9]],level);
  if(!far){
    b.box(0,1.012,z+.004,.961,.035,.012,graphite);
    b.box(0,1.012,z+.014,.253,.021,.012,green);
    b.box(0,.698,z+.012,1.23,.041,.036,graphite);
    b.box(0,.709,z+.03,.97,.011,.009,alloy);
  }
  if (hd) {
    drum(0,1.797,0.16,0.018,0.226,green,24);
    drum(0,1.879,0.16,0.014,0.226,graphite,24);
  }
  for (const side of [-1,1]) {
    const x = side * 0.598;
    b.box(x,1.743,0.055,0.175,0.133,0.39,VM.white);
    b.box(x,1.75,-0.148,0.146,0.095,0.036,iris);
    b.box(side * 0.968,0.61,0.072,0.011,0.062,1.84,green);
    if (far) continue;
    for (const d of [-1,1]) {
      const exit = side * 0.954;
      b.box(exit,0.989,d*1.53,0.109,0.21,0.291,VM.white);
      b.box(side*1.013,1.014,d*1.53,0.025,0.098,0.238,iris);
      if (hd) for (const delta of [-0.053,0.053]) {
        b.tube([[side*1.02,1.03,d*1.53+delta],[side*1.032,1.03,d*1.53+delta]],0.034,12,VM.rimDark,{caps:true});
      }
    }
    b.box(side*0.295,0.77,-z,0.175,0.036,0.022,green);
    for (const d of [-1,1]) b.box(x,1.729,0.131+d*0.258,0.099,0.044,0.026,iris);
    if (hd) b.box(side*0.46,0.83,z-0.009,0.196,0.029,0.026,VM.tail);
  }
}

const pickup = {
  L: 5.66, W: 2.05, H: 1.835, WB: 3.57, ohF: 1.035, wheelR: 0.42, wheelW: 0.283,
  track: 1.75, rim: 'dark', electric: true,
};

function pickupPlate(b,z,dir) {
  const prev=b.uv;
  b.box(0,.518,z+dir*.05,.353,.191,.024,VM.trimGloss);
  // TexBuilder uses slot 8 for a licence plate. Face each label outwards.
  b.uv=([x,y],id)=>id===8 ? [dir*x/.305+.5,(y-.518)/.152+.5,0] : null;
  b.box(0,.518,z+dir*.068,.305,.152,.006,{...VM.plate,tex:8,ts:1});
  b.uv=prev;
}

function tailgate(b,z,hd) {
  const seam=VM.seam, normal=[0,0,1];
  // A pressed central face set between two shallow folds. Each reveal
  // has a real change of normal so the highlight travels across it.
  b.box(0,.874,z+.007,1.828,.494,.015,seam);
  const face=(x,y,d)=>[x,y,z+d];
  const side=.897, inset=.768;
  const at=(x,y)=>face(x,y,.024);
  b.quad(at(-inset,.715),at(inset,.715),at(side,1.10),at(-side,1.10),alloy,normal);
  for(const d of [-1,1]){
    b.quad(face(d*side,.647,.016),at(d*inset,.715),at(d*side,1.10),face(d*side,1.10,.016),alloy,[d*.085,-.032,.996]);
    b.box(d*.926,.889,z+.012,.041,.475,.012,graphite);
    b.box(d*.933,.901,z+.021,.012,.385,.008,satin);
    b.box(d*.743,.665,z+.038,.205,.018,.086,graphite);
    b.box(d*.723,.538,z+.045,.273,.074,.024,VM.trimGloss);
    b.box(d*.723,.538,z+.060,.198,.024,.013,guide);
    if(!hd)continue;
    for(const x of [.352,.576,.898])
      b.tube([[d*x,.505,z+.04],[d*x,.505,z+.049]],.016,8,VM.black,{caps:true});
    for(let j=0;j<5;j++)b.box(d*(.663+.033*j),.677,z+.043,.016,.006,.06,satin);
    b.box(d*.832,1.048,z+.027,.045,.061,.018,VM.trimGloss);
  }
  b.quad(face(-side,.647,.016),face(side,.647,.016),at(inset,.715),at(-inset,.715),alloy,[0,-.117,.993]);
  b.box(0,1.022,z+.039,.356,.055,.034,VM.trimGloss);
  b.box(0,1.028,z+.058,.27,.009,.008,satin);
  b.box(0,1.013,z+.062,.049,.029,.009,iris);
  b.box(0,.372,z+.005,.211,.073,.113,graphite);
  b.box(0,.372,z+.066,.094,.046,.012,VM.black);
  if(!hd)return;
  // A small embossed three-stroke badge and an upper edge to the step.
  for(let i=0;i<3;i++) b.box(.58+i*.052,.815,z+.03,.029,.066,.009,i===0?graphite:satin,{roll:-.49});
  b.box(0,.625,z+.027,1.598,.015,.039,satin);
}

// Folded sheet panels. Each cross section carries the sill, shoulder and roof.
// The covered load bed follows the rising belt line back to the cab.
function foldedTruck(b, s, level) {
  const far = level === 'far', hd = level === 'hd';
  const front = -s.L / 2, rear = -front, xf = front + s.ohF, xr = xf + s.WB;
  const slope = (a,b) => {
    const l = Math.hypot(a,b);
    return [0,a/l,b/l];
  };
  const roof = z => z <= -0.34 ? 1.015 + (z-front) * 0.82 / 2.49 : 1.835 - (z+0.34) * 0.56 / 3.17;
  const belt = z => 0.976 + (z-front) * 0.049;
  const w = z => 1.016 - Math.max(0, -z-2)*0.092 - Math.max(0, z-2.39)*0.065;
  const edge = z => w(z) - 0.037 - (roof(z) - belt(z)) * 0.198;
  function deck(a, c, mat) {
    const p = (z, sign) => [sign * edge(z),roof(z),z];
    b.quad(p(a,-1),p(a,1),p(c,1),p(c,-1),mat,slope(c-a,roof(a)-roof(c)));
  }
  deck(front,-2,alloy);
  deck(-2,-1.93,graphite);
  deck(-1.93,-0.34,iris);
  deck(-0.34,0.963,VM.trimGloss);
  deck(0.963,1.02,alloy);
  deck(1.02,2.39,graphite);
  deck(2.39,rear,graphite);
  b.box(0,0.54,0,1.57,0.345,s.L-0.044,VM.under);
  b.box(0,0.76,0,1.51,0.379,s.L-0.014,VM.liner);
  const cuts = [front,-2,-1.93,-1.68,-0.34,-0.178,-0.109,0.963,1.02,2.39,rear];
  for (const side of [-1,1]) {
    const normal = [side,0,0], windowNormal = [side*0.981,0.194,0];
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i-1], c = cuts[i];
      const point = (z, h) => {
        const t = h / (roof(z)-belt(z));
        return [side * (w(z)*(1-t) + edge(z)*t),belt(z)+h,z];
      };
      const high = z => point(z,roof(z)-belt(z)), low = z => point(z,0);
      const glass = i===4 || i===5 || i===7;
      const trim = i===3 || i===6;
      b.quad(low(a),low(c),high(c),high(a),glass ? iris : trim ? VM.trimGloss : alloy,windowNormal);
      if (!far && glass) {
        b.tube([high(a),high(c)],0.022,5,alloy);
        b.tube([low(a),low(c)],0.018,5,graphite);
      }
    }
    const lower = z => {
      const d = Math.min(Math.abs(z-xf), Math.abs(z-xr));
      return d >= 0.552 ? 0.456 : d > 0.31 ? 0.496 + (0.552-d)*1.86 : 0.946;
    };
    const stations = [front,-2.48,2.39,rear];
    for (const axle of [xf,xr]) for (const d of [-0.552,-0.31,0.31,0.552]) stations.push(axle+d);
    stations.sort((a,c)=>a-c);
    for (let i = 1; i < stations.length; i++) {
      const a = stations[i-1], c = stations[i];
      const low = z => [side*(w(z)-0.026),lower(z),z], high = z => [side*w(z),belt(z),z];
      b.quad(low(a),low(c),high(c),high(a),alloy,normal);
      b.quad(low(a),low(c),[side*0.766,lower(c),c],[side*0.766,lower(a),a],VM.liner,[0,-1,0]);
    }
    for (const axle of [xf,xr]) {
      const band = (z,y) => [side*(w(z)+0.008),y,z];
      const arch = [[-0.593,0.428],[-0.52,0.75],[-0.314,0.976],[0.315,0.976],[0.516,0.74],[0.59,0.428]];
      for (let j=1; j<arch.length; j++) {
        const [a,h] = arch[j-1], [c,k] = arch[j];
        const inner = (d,v) => band(axle+d*0.846, v-(v-0.42)*0.15);
        b.quad(band(axle+a,h),band(axle+c,k),inner(c,k),inner(a,h),graphite,normal);
      }
    }
    b.box(side*0.975,0.44,0,0.112,0.109,2.428,graphite);
    for (const axle of [xf,xr]) b.box(side*0.747,0.691,axle,0.081,0.54,1.095,VM.liner);
    if (far) continue;
    for (const z of [-1.165,-0.136,1.064]) {
      b.tube([[side*0.995,0.494,z],[side*1.019,belt(z)-0.005,z]],0.006,4,VM.seam);
    }
    for (const z of [-0.315,0.876]) b.box(side*1.016,belt(z)-0.076,z,0.014,0.031,0.158,graphite);
    b.box(side*1.078,1.152,-1.168,0.211,0.115,0.113,graphite,{yaw:side*0.28});
    b.box(side*1.086,1.152,-1.104,0.149,0.075,0.013,VM.chrome,{yaw:side*0.28});
    b.box(side*0.884,0.795,front-0.012,0.072,0.052,0.027,VM.amber);
    b.box(side*0.942,1.107,rear+0.015,0.064,0.123,0.034,VM.amber);
    b.tube([[side*1.018,1.107,-0.115],[side*1.018,1.217,2.38]],0.006,5,satin);
  }
  if (hd) for (let i=0; i<19; i++) {
    const z = 1.073 + i*0.091;
    b.box(0,roof(z)+0.003,z,1.788,0.009,0.013,VM.rimDark,{pitch:0.177});
  }
  for (const end of [-1,1]) {
    const z = rear*end, h = roof(z);
    b.box(0,(0.475+h)*0.5,z-end*0.055,2*w(z)-0.048,h-0.475,0.114,alloy);
    b.box(0,0.512,z-end*0.027,2*w(z)-0.018,0.22,0.136,graphite);
    b.box(0,h-0.085,z+end*0.011,2*w(z)-0.049,0.107,0.018,VM.black);
    b.box(0,h-0.072,z+end*0.024,2*w(z)-0.084,0.047,0.016,end<0 ? bright : VM.tail);
    if (!far) {
      pickupPlate(b,z,end);
      if (end > 0) tailgate(b,z,hd);
      else for (const side of [-1,1]) b.box(side*0.723,0.538,z-.047,.245,.047,.015,VM.head);
    }
  }
}

// An everyday long-tail family saloon and a small city hatch.
const family = {
  L: 4.87, WB: 2.855, W: 1.85, H: 1.455, roofW: 0.744,
  top: [[0,0.665],[0.022,0.754],[0.076,0.805],[0.25,0.905],[0.315,0.963],[0.428,1.328],
    [0.494,1.441],[0.596,1.455],[0.679,1.427],[0.755,1.271],[0.856,1.019],[0.971,0.976],[1,0.856]],
  zones: { cowl: 0.315, roofF: 0.46, roofR: 0.697, deck: 0.856 },
};
const city = {
  L: 4.03, W: 1.739, H: 1.504, WB: 2.551, track: 1.498, ohF: 0.827, wheelR: 0.307,
  top: [[0,0.648],[0.025,0.786],[0.148,0.867],[0.273,0.976],[0.44,1.426],[0.561,1.504],
    [0.807,1.472],[0.903,1.392],[0.979,1.16],[1,0.972]],
  zones: { cowl: 0.273, roofF: 0.44, roofR: 0.895, deck: 0.979 },
  side: [[0.304,0.578],[0.584,0.853]], seams: [0.284,0.581,0.859],
};
function compactTrim(b,s,level) {
  const z = s.L/2, hatch = s.L < 4.4;
  if (hatch) {
    b.box(0,1.427,1.717,1.305,0.049,0.249,graphite,{pitch:0.12});
    optics(b,z,[[.389,.931],[.685,.938],[.736,.913],[.729,.826],[.53,.824]],
      [[.38,.875],[.536,.875]],[[.55,.883],[.684,.884]],level);
    if(level!=='far'){
      b.box(0,.973,z-.01,.944,.041,.041,graphite);
      b.box(0,.955,z+.019,.22,.021,.018,satin);
      b.box(0,.671,z+.059,1.254,.049,.027,graphite);
      for (const d of [-1,1]) b.box(d*.639,.552,z+.039,.137,.032,.021,garnet);
    }
  } else {
    b.box(0,.829,z+.004,.924,.026,.017,alloy);
    optics(b,z,[[.186,.799],[.625,.783],[.792,.794],[.697,.691],[.615,.684]],
      [[.424,.715],[.572,.716]],[[.4,.752],[.63,.745]],level);
    if (level !== 'far') for (const side of [-1,1]) {
      b.box(.66*side,.405,z+.036,.193,.022,.025,garnet);
      b.box(0.64*side,0.433,-z-0.021,0.184,0.048,0.032,graphite);
      b.box(0.64*side,0.433,-z-0.038,0.116,0.022,0.01,bright);
    }
  }
}

export const metroMix = {
  'arc-ev': 0.12, 'fold-ev': 0.043, 'orbit-cab': 0.062, 'kiri-sedan': 0.136, 'nori-hatch': 0.085,
};

let registered = false;
export function registerMetroFleet() {
  if (registered) return;
  registerCarVariant('arc-ev','sedan',fastback,fastbackTrim);
  registerCarVariant('fold-ev','pickup',pickup,foldedTruck,true);
  registerCarVariant('orbit-cab','suv',shuttle,robotaxi);
  registerCarVariant('kiri-sedan','sedan',family,compactTrim);
  registerCarVariant('nori-hatch','hatchback',city,compactTrim);
  addTrafficType('arc-ev',{ amax: 2.45 });
  addTrafficType('fold-ev',{ amax: 2.18 });
  addTrafficType('orbit-cab',{ amax: 1.74, pal: 'white' });
  addTrafficType('kiri-sedan',{ amax: 2.06 });
  addTrafficType('nori-hatch',{ amax: 1.96 });
  registered = true;
}
