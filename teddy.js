/* =========================================================
   Teddy — a real-time 3D plush bear for the birthday site.
   Three.js (WebGL) + shell-rendered fur + GSAP animation.
   Talks to script.js through window.Teddy and DOM events:
     teddy:poke  — the bear was tapped (detail: {x, y})
     teddy:gift  — the present was tapped (detail: {x, y})
   ========================================================= */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const zone = document.getElementById('bearZone');
const canvas = document.getElementById('bear3d');
const bubble = document.getElementById('bubble');
const G = window.gsap || null;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const phoneMQ = matchMedia('(max-width: 760px)');
const touchy = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

function tween(target, vars) {
  if (G) return G.to(target, vars);
  const { duration, ease, delay, onComplete, repeat, yoyo, overwrite, ...rest } = vars;
  Object.assign(target, rest);
  if (onComplete) onComplete();
  return null;
}
const kill = (...t) => { if (G) t.forEach(x => G.killTweensOf(x)); };

/* ---------- Fur: shell texturing ---------- */
const FUR_VS = /* glsl */`
attribute float shell;
uniform float uLen, uTime, uWind, uClump;
uniform vec3 uGrav;
uniform vec4 uSpots[3];
varying vec3 vObj, vObjN, vN, vW;
varying float vH, vF;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void main() {
  vec3 n = normalize(normal);
  float f = 1.0;
  for (int i = 0; i < 3; i++) {
    if (uSpots[i].w > 0.0) f *= smoothstep(uSpots[i].w * 0.8, uSpots[i].w * 1.7, distance(position, uSpots[i].xyz));
  }
  vH = shell; vF = f; vObj = position; vObjN = n;
  float k = shell * shell;
  vec3 q = position * 11.0;
  vec3 clump = vec3(vnoise(q), vnoise(q + 17.3), vnoise(q + 41.7)) - 0.5;
  clump -= n * dot(clump, n);
  vec4 w = modelMatrix * vec4(position + n * uLen * shell * f + clump * uLen * k * uClump * f, 1.0);
  vec3 wind = vec3(sin(uTime * 1.7 + w.y * 9.0 + w.x * 5.0), 0.0, cos(uTime * 1.3 + w.x * 8.0 + w.z * 6.0)) * uWind;
  w.xyz += (uGrav + wind) * k * uLen * f;
  vN = normalize(mat3(modelMatrix) * n);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FUR_FS = /* glsl */`
uniform sampler2D uStrands;
uniform float uDensity, uSheen;
uniform vec3 uRoot, uTip, uKeyDir, uKeyCol, uRimDir, uRimCol, uSky, uGround;
varying vec3 vObj, vObjN, vN, vW;
varying float vH, vF;
void main() {
  vec3 an = abs(vObjN);
  vec2 uv = (an.x > an.y && an.x > an.z) ? vObj.yz : ((an.y > an.z) ? vObj.xz : vObj.xy);
  vec4 s = texture2D(uStrands, uv * uDensity);
  float h = vH, a = 1.0;
  if (h > 0.001) {
    if (vF < 0.2 || s.r < h) discard;
    float r = mix(0.95, 0.26, h / max(s.r, 0.001));
    a = 1.0 - smoothstep(r - 0.12, r + 0.12, s.g);
    if (a < 0.05) discard;
  }
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float ao = mix(0.38, 1.0, pow(h, 0.8));
  vec3 base = mix(uRoot, uTip, pow(h, 0.7)) * (0.86 + 0.28 * s.b);
  float wrapL = max(0.0, (dot(N, uKeyDir) + 0.55) / 1.55);
  vec3 T = normalize(N + vec3(0.0, -0.55, 0.0));
  float tdh = dot(T, normalize(uKeyDir + V));
  float spec = pow(sqrt(max(0.0, 1.0 - tdh * tdh)), 30.0) * uSheen * h;
  vec3 amb = mix(uGround, uSky, N.y * 0.5 + 0.5);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.6) * (0.35 + 0.65 * max(0.0, dot(N, uRimDir) * 0.6 + 0.4));
  vec3 col = base * (uKeyCol * wrapL + amb) * ao + uKeyCol * base * spec * 0.9 + uRimCol * rim * 0.5 * (0.4 + 0.6 * h);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function strandTexture() {
  const S = 256, C = 4, n = S / C, d = new Uint8Array(S * S * 4);
  for (let cy = 0; cy < n; cy++) for (let cx = 0; cx < n; cx++) {
    const h = 0.4 + 0.6 * Math.sqrt(Math.random());
    const ox = cx * C + C / 2 + (Math.random() - 0.5) * C * 0.5;
    const oy = cy * C + C / 2 + (Math.random() - 0.5) * C * 0.5;
    const tint = Math.random();
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) {
      const px = cx * C + x + 0.5, py = cy * C + y + 0.5;
      const dist = Math.min(1, Math.hypot(px - ox, py - oy) / (C * 0.55));
      const i = ((cy * C + y) * S + cx * C + x) * 4;
      d[i] = h * 255; d[i + 1] = dist * 255; d[i + 2] = tint * 255; d[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(d, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

function canvasTexture(size, paint) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  paint(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const eyeTexture = () => canvasTexture(128, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, '#040201'); gr.addColorStop(0.3, '#090503'); gr.addColorStop(0.38, '#2c160a');
  gr.addColorStop(0.6, '#5a3014'); gr.addColorStop(0.76, '#1f1007'); gr.addColorStop(1, '#100804');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
  g.globalAlpha = 0.25; g.strokeStyle = '#c98a3e';
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * Math.PI * 2, r0 = s * 0.2, r1 = s * rnd(0.3, 0.38);
    g.beginPath(); g.moveTo(s / 2 + Math.cos(a) * r0, s / 2 + Math.sin(a) * r0); g.lineTo(s / 2 + Math.cos(a) * r1, s / 2 + Math.sin(a) * r1); g.stroke();
  }
});

const giftTexture = () => canvasTexture(512, (g, s) => {
  g.fillStyle = '#fbf1e8'; g.fillRect(0, 0, s, s);
  g.strokeStyle = 'rgba(232,160,182,.28)'; g.lineWidth = 10;
  for (let x = -s; x < s * 2; x += 46) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + s, s); g.stroke(); }
  const heart = new Path2D('M0 5.5C-2.8 3.5-6 1.2-6-1.8A3.2 3.2 0 0 1 0-3.4A3.2 3.2 0 0 1 6-1.8C6 1.2 2.8 3.5 0 5.5Z');
  for (let y = 32; y < s; y += 64) for (let x = (y / 64) % 2 ? 32 : 0; x < s + 32; x += 64) {
    g.save(); g.translate(x, y); g.scale(2.4, 2.4); g.fillStyle = '#e48aa6'; g.fill(heart); g.restore();
  }
});

const shadowTexture = () => canvasTexture(256, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(70,40,24,.55)'); gr.addColorStop(0.35, 'rgba(70,40,24,.28)'); gr.addColorStop(1, 'rgba(70,40,24,0)');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
});

try { boot(); } catch (err) { console.warn('Teddy could not start:', err); }

function boot() {
  if (!zone || !canvas) return;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touchy ? 1.6 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor(0x000000, 0);
  const SHELLS = touchy || phoneMQ.matches ? 18 : 30;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  /* Lighting: warm key, pink rim, soft room fill */
  const KEY = V3(2.2, 3.6, 3.4).normalize(), RIM = V3(-2.6, 2.4, -2.8).normalize();
  const key = new THREE.DirectionalLight(0xffe4c8, 2.3); key.position.copy(KEY).multiplyScalar(5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffb3c6, 1.5); rim.position.copy(RIM).multiplyScalar(5); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0xfff3ea, 0x8a5a44, 0.55));

  const U = {
    uTime: { value: 0 }, uWind: { value: reduced ? 0 : 0.16 }, uGrav: { value: V3(0, -0.5, 0.08) },
    uStrands: { value: strandTexture() },
    uKeyDir: { value: KEY }, uKeyCol: { value: new THREE.Color(0xffe4c8).multiplyScalar(1.55) },
    uRimDir: { value: RIM }, uRimCol: { value: new THREE.Color(0xffb3c6).multiplyScalar(1.1) },
    uSky: { value: new THREE.Color(0xfff1e6).multiplyScalar(0.66) }, uGround: { value: new THREE.Color(0x7a5040).multiplyScalar(0.42) },
  };

  function fur(geo, o) {
    geo.computeBoundingSphere();
    const g = new THREE.InstancedBufferGeometry();
    if (geo.index) g.setIndex(geo.index);
    g.setAttribute('position', geo.attributes.position);
    g.setAttribute('normal', geo.attributes.normal);
    const N = o.shells || SHELLS;
    const sh = new Float32Array(N);
    for (let i = 0; i < N; i++) sh[i] = i / (N - 1);
    g.setAttribute('shell', new THREE.InstancedBufferAttribute(sh, 1));
    g.instanceCount = N;
    g.boundingSphere = geo.boundingSphere.clone(); g.boundingSphere.radius += o.len * 1.5;
    const spots = [0, 1, 2].map(i => (o.spots && o.spots[i]) ? new THREE.Vector4(...o.spots[i]) : new THREE.Vector4(0, 0, 0, 0));
    const m = new THREE.ShaderMaterial({
      uniforms: {
        ...U, uLen: { value: o.len }, uClump: { value: o.clump ?? 1.6 }, uDensity: { value: o.density || 1.75 }, uSheen: { value: o.sheen ?? 1 },
        uRoot: { value: new THREE.Color(o.root) }, uTip: { value: new THREE.Color(o.tip) }, uSpots: { value: spots },
      },
      vertexShader: FUR_VS, fragmentShader: FUR_FS, alphaToCoverage: true,
    });
    return new THREE.Mesh(g, m);
  }
  const ell = (rx, ry, rz, w = 96, h = 72) => new THREE.SphereGeometry(1, w, h).scale(rx, ry, rz);
  const velvet = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.95, sheen: 0.7, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xf3dcc8), envMapIntensity: 0.6 });
  const satin = new THREE.MeshPhysicalMaterial({ color: 0xe48aa6, roughness: 0.3, sheen: 0.8, sheenColor: new THREE.Color(0xffd9e5), clearcoat: 0.5, clearcoatRoughness: 0.25 });

  const FUR = { root: 0x3d2313, tip: 0xae7c4c, len: 0.078, density: 1.55, sheen: 1, clump: 1.25 };
  const MUZ = { root: 0x9a785a, tip: 0xf0dcc0, len: 0.028, density: 2.2, sheen: 0.7, clump: 0.7 };

  /* ---------- The bear ---------- */
  const bear = new THREE.Group(); scene.add(bear);
  const hop = new THREE.Group(); bear.add(hop);

  const bodyGeo = ell(0.5, 0.58, 0.45);
  {
    const p = bodyGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 0.58, t = clamp((0.25 - y) / 1.15, 0, 1), f = 1 + 0.18 * t * t * (3 - 2 * t);
      p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f);
    }
  }
  const body = fur(bodyGeo, FUR); body.position.set(0, 0.68, 0); hop.add(body);

  const HEAD_Y = 1.22;
  const headG = new THREE.Group(); headG.position.set(0, HEAD_Y, 0.02); hop.add(headG);
  const HEAD_C = V3(0, 0.36, 0.03);
  const EYE = [V3(-0.17, 0.46, 0.485), V3(0.17, 0.46, 0.485)];
  const head = fur(ell(0.53, 0.47, 0.48), { ...FUR, len: 0.066, spots: EYE.map(e => [e.x - HEAD_C.x, e.y - HEAD_C.y, e.z - HEAD_C.z, 0.085]) });
  head.position.copy(HEAD_C); headG.add(head);

  const MUZ_C = V3(0, 0.235, 0.415), NOSE = V3(0, 0.33, 0.617);
  const muzzle = fur(ell(0.235, 0.175, 0.205, 48, 36), { ...MUZ, spots: [[NOSE.x - MUZ_C.x, NOSE.y - MUZ_C.y, NOSE.z - MUZ_C.z, 0.07], [0, -0.03, 0.19, 0.075]] });
  muzzle.position.copy(MUZ_C); headG.add(muzzle);

  const noseGeo = ell(0.078, 0.056, 0.052, 32, 24);
  {
    const p = noseGeo.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0) p.setX(i, p.getX(i) * (1 + (y / 0.056) * 0.4)); }
  }
  const nose = new THREE.Mesh(noseGeo, new THREE.MeshPhysicalMaterial({ color: 0x24140c, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.2 }));
  nose.position.copy(NOSE); nose.rotation.x = -0.25; headG.add(nose);

  const thread = new THREE.MeshStandardMaterial({ color: 0x2a170d, roughness: 1 });
  const stitch = pts => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0065, 6), thread);
  headG.add(stitch([V3(0, 0.29, 0.614), V3(0, 0.25, 0.622), V3(0, 0.212, 0.622)]));
  for (const s of [-1, 1]) headG.add(stitch([V3(0, 0.212, 0.622), V3(s * 0.03, 0.186, 0.616), V3(s * 0.06, 0.19, 0.613), V3(s * 0.082, 0.212, 0.609)]));

  const eyeGeo = new THREE.SphereGeometry(0.058, 32, 24);
  {
    const p = eyeGeo.attributes.position, uv = eyeGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.058 * 0.5 + 0.5, p.getY(i) / 0.058 * 0.5 + 0.5);
  }
  const eyeMat = new THREE.MeshPhysicalMaterial({ map: eyeTexture(), roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8 });
  const eyes = EYE.map((p, i) => { const e = new THREE.Mesh(eyeGeo, eyeMat); e.position.copy(p); e.rotation.y = (i ? 1 : -1) * 0.22; headG.add(e); return e; });

  const LID_OPEN = -1.25, LID_SHUT = 1.5;
  const lidGeo = new THREE.SphereGeometry(0.066, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const lidMat = new THREE.MeshStandardMaterial({ color: 0x7a4d2c, roughness: 1, side: THREE.DoubleSide });
  const lids = EYE.map((p, i) => {
    const l = new THREE.Mesh(lidGeo, lidMat); l.position.copy(p); l.rotation.set(LID_OPEN, eyes[i].rotation.y, 0, 'YXZ'); headG.add(l); return l;
  });

  const earGeo = ell(0.17, 0.16, 0.075, 40, 30);
  {
    const p = earGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (p.getZ(i) <= 0) continue;
      const k = 1 - (p.getX(i) / 0.17) ** 2 - (p.getY(i) / 0.16) ** 2;
      if (k > 0) p.setZ(i, p.getZ(i) - 0.045 * k);
    }
  }
  const innerGeo = ell(0.108, 0.1, 0.028, 32, 24);
  const ears = [-1, 1].map(s => {
    const g = new THREE.Group(); g.position.set(s * 0.35, 0.68, -0.04); g.rotation.set(0, s * 0.2, -s * 0.28);
    const e = fur(earGeo, { ...FUR, len: 0.045, spots: [[0, 0, 0.03, 0.085]] }); e.position.y = 0.1; g.add(e);
    const inner = new THREE.Mesh(innerGeo, velvet(0xc9998a)); inner.position.set(0, 0.095, 0.045); g.add(inner);
    headG.add(g); return g;
  });

  const ARM_Y = 1.06;
  const armGeo = new THREE.CapsuleGeometry(0.135, 0.36, 16, 40);
  const padGeo = ell(0.078, 0.094, 0.03, 32, 24);
  const pawMat = velvet(0xc79f78);
  const arms = [-1, 1].map(s => {
    const g = new THREE.Group(); g.position.set(s * 0.4, ARM_Y, 0.05); hop.add(g);
    const a = fur(armGeo, { ...FUR, spots: [[0, -0.21, 0.125, 0.065]] }); a.position.set(0, -0.29, 0); g.add(a);
    const pad = new THREE.Mesh(padGeo, pawMat); pad.position.set(0, -0.5, 0.125); pad.rotation.x = -0.35; g.add(pad);
    return g;
  });

  const legGeo = new THREE.CapsuleGeometry(0.17, 0.3, 16, 40).rotateX(Math.PI / 2);
  const footGeo = ell(0.125, 0.15, 0.035, 32, 24);
  [-1, 1].forEach(s => {
    const g = new THREE.Group(); g.position.set(s * 0.25, 0.21, 0.1); g.rotation.y = s * 0.24; hop.add(g);
    const l = fur(legGeo, { ...FUR, spots: [[0, 0, 0.32, 0.1]] }); l.position.set(0, 0, 0.27); g.add(l);
    const f = new THREE.Mesh(footGeo, pawMat); f.position.set(0, 0, 0.6); g.add(f);
  });

  function makeBow() {
    const bow = new THREE.Group();
    const loopGeo = new THREE.TorusGeometry(0.075, 0.026, 14, 36);
    for (const s of [-1, 1]) {
      const l = new THREE.Mesh(loopGeo, satin); l.scale.set(1.3, 0.75, 0.55); l.position.set(s * 0.095, 0.01, 0); l.rotation.set(0.15, s * 0.35, s * 0.35); bow.add(l);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.15, 0.012), satin); tail.position.set(s * 0.05, -0.085, 0.01); tail.rotation.z = s * 0.4; bow.add(tail);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 20, 14), satin); knot.scale.set(1, 0.85, 0.7); bow.add(knot);
    return bow;
  }
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.04, 16, 72), satin);
  collar.rotation.x = Math.PI / 2; collar.scale.set(1.0, 0.92, 1); collar.position.set(0, 1.19, 0.02); hop.add(collar);
  const neckBow = makeBow(); neckBow.position.set(0, 1.18, 0.35); hop.add(neckBow);

  /* ---------- Heart cushion (plush) ---------- */
  const hs = new THREE.Shape();
  hs.moveTo(0, -0.5);
  hs.bezierCurveTo(0.1, -0.35, 0.55, -0.15, 0.55, 0.15);
  hs.bezierCurveTo(0.55, 0.42, 0.28, 0.55, 0, 0.32);
  hs.bezierCurveTo(-0.28, 0.55, -0.55, 0.42, -0.55, 0.15);
  hs.bezierCurveTo(-0.55, -0.15, -0.1, -0.35, 0, -0.5);
  const heartGeo = new THREE.ExtrudeGeometry(hs, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.11, bevelSize: 0.1, bevelSegments: 10, curveSegments: 40 });
  heartGeo.center(); heartGeo.scale(0.62, 0.62, 0.62);
  const heart = new THREE.Group(); hop.add(heart);
  heart.add(fur(heartGeo, { root: 0xa8435f, tip: 0xf09ab2, len: 0.03, density: 2.2, sheen: 0.8, clump: 0.8 }));

  /* ---------- Wrapped present ---------- */
  const gift = new THREE.Group(); hop.add(gift);
  const paper = new THREE.MeshPhysicalMaterial({ map: giftTexture(), roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  const rib = (w, h, d, x, y, z, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), satin); m.position.set(x, y, z); parent.add(m); };
  const box = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.34, 0.44, 4, 0.03), paper); box.position.y = 0.17; gift.add(box);
  rib(0.07, 0.342, 0.446, 0, 0.17, 0, gift); rib(0.446, 0.342, 0.07, 0, 0.17, 0, gift);
  const lidG = new THREE.Group(); lidG.position.set(0, 0.34, -0.24); gift.add(lidG);
  const lid = new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.1, 0.48, 4, 0.03), paper); lid.position.set(0, 0.05, 0.24); lidG.add(lid);
  rib(0.075, 0.104, 0.486, 0, 0.05, 0.24, lidG); rib(0.486, 0.104, 0.075, 0, 0.05, 0.24, lidG);
  const giftBow = makeBow(); giftBow.scale.setScalar(1.25); giftBow.rotation.x = -Math.PI / 2; giftBow.position.set(0, 0.12, 0.24); lidG.add(giftBow);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), new THREE.MeshBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.345; gift.add(glow);
  const giftLight = new THREE.PointLight(0xffd6a0, 0, 1.6, 2); giftLight.position.set(0, 0.55, 0); gift.add(giftLight);

  /* ---------- Balloons ---------- */
  const balloonGeo = new THREE.LatheGeometry(new THREE.SplineCurve([
    new THREE.Vector2(0.0001, -0.27), new THREE.Vector2(0.07, -0.25), new THREE.Vector2(0.15, -0.18), new THREE.Vector2(0.2, -0.05),
    new THREE.Vector2(0.205, 0.06), new THREE.Vector2(0.18, 0.16), new THREE.Vector2(0.12, 0.235), new THREE.Vector2(0.0001, 0.27),
  ]).getPoints(36), 48);
  const stringMat = new THREE.MeshStandardMaterial({ color: 0xf6efe6, roughness: 0.6 });
  const balloons = [[-0.62, 2.3, -0.55, 0xf2a3b9], [0.1, 2.58, -0.8, 0xf4dcc1], [0.7, 2.22, -0.5, 0xd99484]].map(([x, y, z, c], i) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.userData.y = y; bear.add(g);
    const mat = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.3, sheenColor: new THREE.Color(0xffffff), envMapIntensity: 1.25 });
    const m = new THREE.Mesh(balloonGeo, mat); m.scale.set(1.25, 1.35, 1.25); g.add(m);
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.045, 12), mat); knot.position.y = -0.38; knot.rotation.x = Math.PI; g.add(knot);
    const end = V3((i - 1) * 0.22 - x, 0.95 - y, -0.35 - z);
    const curve = new THREE.CatmullRomCurve3([V3(0, -0.4, 0), V3(end.x * 0.4 + 0.05, end.y * 0.45, end.z * 0.4), V3(end.x * 0.8 - 0.04, end.y * 0.8, end.z * 0.8), end]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.0028, 5), stringMat));
    return g;
  });

  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.2), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, toneMapped: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, 0.002, 0.15); bear.add(shadow);

  /* ---------- Poses ---------- */
  const REST_L = [-0.4, 0, -0.3], REST_R = [-0.4, 0, 0.3];
  const POSES = {
    rest: { pitch: 0.04 },
    up: { pitch: -0.34 },
    hug: { L: [-1.25, 0.25, 0.6], R: [-1.25, -0.25, -0.6], pitch: 0.1, heart: 'hug' },
    hold: { L: [-1.05, 0.15, 0.4], R: [-1.05, -0.15, -0.4], pitch: 0.16, gift: 'hold' },
    watch: { pitch: -0.12, yaw: 0.34 },
  };
  const PROP = {
    gift: { floor: { p: [0.95, 0, 0.42], r: [0, -0.45, 0], s: 1 }, hold: { p: [0, 0.44, 0.6], r: [0.05, 0, 0], s: 0.86 } },
    heart: { floor: { p: [-0.92, 0.33, 0.36], r: [-0.1, 0.5, 0.08], s: 1 }, hug: { p: [0, 0.86, 0.6], r: [0.18, 0, 0], s: 1 } },
  };
  const base = { yaw: 0, pitch: 0.04 }, look = { yaw: 0, pitch: 0 }, fxr = { pitch: 0, yaw: 0, roll: 0 };
  let poseName = 'rest', partyTimer = 0;
  const armsFree = () => !['hug', 'hold'].includes(poseName);
  const poseArms = () => { const P = POSES[poseName] || {}; return [P.L || REST_L, P.R || REST_R]; };

  function place(obj, t, d) {
    kill(obj.position, obj.rotation, obj.scale);
    const [px, py, pz] = t.p, [rx, ry, rz] = t.r;
    if (!d) { obj.position.set(px, py, pz); obj.rotation.set(rx, ry, rz); obj.scale.setScalar(t.s); return; }
    tween(obj.position, { x: px, y: py, z: pz, duration: d, ease: 'power2.inOut' });
    tween(obj.rotation, { x: rx, y: ry, z: rz, duration: d, ease: 'power2.inOut' });
    tween(obj.scale, { x: t.s, y: t.s, z: t.s, duration: d, ease: 'power2.inOut' });
  }
  function applyPose(name, d = 1.1) {
    poseName = POSES[name] ? name : 'rest';
    const P = POSES[poseName];
    const [L, R] = poseArms();
    kill(arms[0].rotation, arms[1].rotation, base);
    if (d) {
      tween(arms[0].rotation, { x: L[0], y: L[1], z: L[2], duration: d, ease: 'power2.inOut' });
      tween(arms[1].rotation, { x: R[0], y: R[1], z: R[2], duration: d, ease: 'power2.inOut' });
    } else { arms[0].rotation.set(...L); arms[1].rotation.set(...R); }
    let yaw = P.yaw || 0, pitch = P.pitch ?? 0.04;
    if (poseName === 'watch' && phoneMQ.matches) { yaw = 0; pitch = 0.22; }
    tween(base, { yaw, pitch, duration: d || 0.01, ease: 'power2.inOut' });
    place(gift, PROP.gift[P.gift || 'floor'], d);
    place(heart, PROP.heart[P.heart || 'floor'], d);
  }

  function wave() {
    if (!G || reduced || !armsFree()) return;
    const r = arms[1].rotation, R = poseArms()[1];
    kill(r);
    G.timeline()
      .to(r, { x: -0.35, y: -0.3, z: 2.5, duration: 0.5, ease: 'power2.out' })
      .to(r, { z: 2.05, duration: 0.24, ease: 'sine.inOut', yoyo: true, repeat: 5 })
      .to(r, { x: R[0], y: R[1], z: R[2], duration: 0.7, ease: 'power2.inOut' });
    G.to(fxr, { roll: -0.12, duration: 0.5, yoyo: true, repeat: 1, ease: 'sine.inOut' });
  }
  function hopOnce(h = 0.16) {
    if (!G || reduced) return;
    kill(hop.position);
    G.timeline()
      .to(hop.position, { y: h, duration: 0.2, ease: 'power2.out' }).to(hop.position, { y: 0, duration: 0.32, ease: 'bounce.out' })
      .to(hop.position, { y: h * 0.7, duration: 0.18, ease: 'power2.out' }).to(hop.position, { y: 0, duration: 0.3, ease: 'bounce.out' });
  }
  function celebrate() {
    if (!G) return;
    hopOnce();
    G.to(fxr, { roll: 0.14, duration: 0.18, yoyo: true, repeat: 3, ease: 'sine.inOut' });
    G.to(ears.map(e => e.rotation), { x: -0.25, duration: 0.12, yoyo: true, repeat: 3, ease: 'sine.inOut' });
    if (!armsFree() || reduced) return;
    const [L, R] = poseArms();
    kill(arms[0].rotation, arms[1].rotation);
    G.timeline().to(arms[0].rotation, { x: -0.25, y: 0, z: -2.55, duration: 0.28, ease: 'back.out(2)' })
      .to(arms[0].rotation, { x: L[0], y: L[1], z: L[2], duration: 0.6, ease: 'power2.inOut', delay: 0.6 });
    G.timeline().to(arms[1].rotation, { x: -0.25, y: 0, z: 2.55, duration: 0.28, ease: 'back.out(2)' })
      .to(arms[1].rotation, { x: R[0], y: R[1], z: R[2], duration: 0.6, ease: 'power2.inOut', delay: 0.6 });
  }
  function nod() { if (G && !reduced) G.to(fxr, { pitch: 0.2, duration: 0.18, yoyo: true, repeat: 1, ease: 'sine.inOut' }); }

  let bubbleTimer = 0;
  function say(text, ms = 4200) {
    if (!bubble || !text) return;
    bubble.textContent = text;
    bubble.classList.add('show');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => bubble.classList.remove('show'), ms);
  }

  let giftOpened = false;
  function openGift() {
    if (giftOpened) return Promise.resolve();
    giftOpened = true;
    return new Promise(res => {
      if (!G) { lidG.rotation.x = -2.1; glow.material.opacity = 0.85; giftLight.intensity = 2.6; res(); return; }
      G.timeline({ onComplete: res })
        .to(gift.rotation, { z: 0.07, duration: 0.08, yoyo: true, repeat: 5, ease: 'sine.inOut' })
        .to(lidG.rotation, { x: -2.1, duration: 0.75, ease: 'back.out(1.6)' })
        .to(lidG.position, { y: 0.42, duration: 0.75, ease: 'power2.out' }, '<')
        .to(glow.material, { opacity: 0.85, duration: 0.5 }, '<')
        .to(giftLight, { intensity: 2.6, duration: 0.6 }, '<')
        .add(() => { hopOnce(0.1); say('Surprise! This one is just for you.', 3600); }, '<');
    });
  }
  const giftScreen = () => {
    const p = new THREE.Vector3(); gift.getWorldPosition(p); p.y += 0.3; p.project(camera);
    const r = canvas.getBoundingClientRect();
    return { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (-p.y * 0.5 + 0.5) * r.height };
  };

  /* ---------- Teddy friends (separate plush bears; the main teddy is untouched) ---------- */
  const SHELLS_F = touchy || phoneMQ.matches ? 12 : 20;
  const hatTexture = (a, b) => canvasTexture(256, (g, sz) => {
    g.fillStyle = a; g.fillRect(0, 0, sz, sz);
    g.save(); g.translate(sz / 2, sz / 2); g.rotate(-0.6); g.fillStyle = b;
    for (let x = -sz; x < sz; x += 40) g.fillRect(x, -sz, 16, sz * 2);
    g.restore();
    g.fillStyle = '#e8c27a';
    for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(Math.random() * sz, Math.random() * sz, 3, 0, 7); g.fill(); }
  });
  const FRIENDS = [
    { name: 'Snowy', pos: [-1.22, 0, -0.95], rotY: 0.32, s: 0.9, fur: [0xb3a089, 0xf5eee3], muz: [0xd3c3ad, 0xfffaf2], pad: 0xe6d2bd, inner: 0xe8c4bd, lid: 0xd9c8b3, ribbon: 0xe48aa6, hat: ['#f6c9d6', '#fffaf4'], pom: [0xc9617f, 0xf6c3d1] },
    { name: 'Cocoa', pos: [1.22, 0, -0.95], rotY: -0.32, s: 0.95, fur: [0x1a0f09, 0x654029], muz: [0x8a6a50, 0xead3b6], pad: 0xb58c68, inner: 0xa47864, lid: 0x3b2518, ribbon: 0xd9b56b, hat: ['#4a2c1c', '#f3d9a8'], pom: [0xb08a45, 0xf5e2b2] },
    { name: 'Rosie', pos: [-1.75, 0, 0.5], rotY: 0.42, s: 0.62, fur: [0x9a4f63, 0xf1bfcd], muz: [0xd8a9b3, 0xfdebf0], pad: 0xf2cdd7, inner: 0xf5d2db, lid: 0xc68a9a, ribbon: 0xfff3ea, hat: ['#fff6ef', '#e48aa6'], pom: [0xb84d70, 0xf8c6d3] },
    { name: 'Honey', pos: [1.75, 0, 0.5], rotY: -0.42, s: 0.58, fur: [0x6e4318, 0xe2b066], muz: [0xc79f72, 0xfbe9c8], pad: 0xe6c69a, inner: 0xd8a78d, lid: 0x9a6a36, ribbon: 0xf3dcc1, hat: ['#e8b86b', '#fff6e8'], pom: [0xc98a3e, 0xfbe1a8] },
  ];
  let friends = null, friendsOn = false;

  function buildFriend(f, idx) {
    const FF = { root: f.fur[0], tip: f.fur[1], len: 0.078, density: 1.55, sheen: 1, clump: 1.25, shells: SHELLS_F };
    const root = new THREE.Group(); root.position.set(...f.pos); root.rotation.y = f.rotY; root.scale.setScalar(0.0001); root.visible = false; scene.add(root);
    const fsh = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.4), shadow.material); fsh.rotation.x = -Math.PI / 2; fsh.position.set(0, 0.003, 0.15); root.add(fsh);
    const fhop = new THREE.Group(); root.add(fhop);
    const fbody = fur(bodyGeo, FF); fbody.position.set(0, 0.68, 0); fhop.add(fbody);
    const fhead = new THREE.Group(); fhead.position.set(0, HEAD_Y, 0.02); fhop.add(fhead);
    const hd = fur(ell(0.53, 0.47, 0.48), { ...FF, len: 0.066, spots: EYE.map(e => [e.x - HEAD_C.x, e.y - HEAD_C.y, e.z - HEAD_C.z, 0.085]) }); hd.position.copy(HEAD_C); fhead.add(hd);
    const mz = fur(ell(0.235, 0.175, 0.205, 48, 36), { root: f.muz[0], tip: f.muz[1], len: 0.028, density: 2.2, sheen: 0.7, clump: 0.7, shells: SHELLS_F, spots: [[NOSE.x - MUZ_C.x, NOSE.y - MUZ_C.y, NOSE.z - MUZ_C.z, 0.07], [0, -0.03, 0.19, 0.075]] });
    mz.position.copy(MUZ_C); fhead.add(mz);
    const ns = new THREE.Mesh(noseGeo, nose.material); ns.position.copy(NOSE); ns.rotation.x = -0.25; fhead.add(ns);
    fhead.add(stitch([V3(0, 0.29, 0.614), V3(0, 0.25, 0.622), V3(0, 0.212, 0.622)]));
    for (const sd of [-1, 1]) fhead.add(stitch([V3(0, 0.212, 0.622), V3(sd * 0.03, 0.186, 0.616), V3(sd * 0.06, 0.19, 0.613), V3(sd * 0.082, 0.212, 0.609)]));
    const lidM = new THREE.MeshStandardMaterial({ color: f.lid, roughness: 1, side: THREE.DoubleSide });
    const flids = EYE.map((p, i) => {
      const e = new THREE.Mesh(eyeGeo, eyeMat); e.position.copy(p); e.rotation.y = (i ? 1 : -1) * 0.22; fhead.add(e);
      const l = new THREE.Mesh(lidGeo, lidM); l.position.copy(p); l.rotation.set(LID_OPEN, e.rotation.y, 0, 'YXZ'); fhead.add(l);
      return l;
    });
    const fears = [-1, 1].map(sd => {
      const g = new THREE.Group(); g.position.set(sd * 0.35, 0.68, -0.04); g.rotation.set(0, sd * 0.2, -sd * 0.28);
      const e = fur(earGeo, { ...FF, len: 0.045, spots: [[0, 0, 0.03, 0.085]] }); e.position.y = 0.1; g.add(e);
      const inner = new THREE.Mesh(innerGeo, velvet(f.inner)); inner.position.set(0, 0.095, 0.045); g.add(inner);
      fhead.add(g); return g;
    });
    const padM = velvet(f.pad);
    const farms = [-1, 1].map(sd => {
      const g = new THREE.Group(); g.position.set(sd * 0.4, ARM_Y, 0.05); g.rotation.set(...(sd < 0 ? REST_L : REST_R)); fhop.add(g);
      const a = fur(armGeo, { ...FF, spots: [[0, -0.21, 0.125, 0.065]] }); a.position.set(0, -0.29, 0); g.add(a);
      const pd = new THREE.Mesh(padGeo, padM); pd.position.set(0, -0.5, 0.125); pd.rotation.x = -0.35; g.add(pd);
      return g;
    });
    [-1, 1].forEach(sd => {
      const g = new THREE.Group(); g.position.set(sd * 0.25, 0.21, 0.1); g.rotation.y = sd * 0.24; fhop.add(g);
      const l = fur(legGeo, { ...FF, spots: [[0, 0, 0.32, 0.1]] }); l.position.set(0, 0, 0.27); g.add(l);
      const ft = new THREE.Mesh(footGeo, padM); ft.position.set(0, 0, 0.6); g.add(ft);
    });
    const ribM = new THREE.MeshPhysicalMaterial({ color: f.ribbon, roughness: 0.3, sheen: 0.8, sheenColor: new THREE.Color(0xffffff), clearcoat: 0.5, clearcoatRoughness: 0.25 });
    const col = new THREE.Mesh(collar.geometry, ribM); col.rotation.copy(collar.rotation); col.scale.copy(collar.scale); col.position.copy(collar.position); fhop.add(col);
    const bw = makeBow(); bw.traverse(o => { if (o.isMesh) o.material = ribM; }); bw.position.copy(neckBow.position); fhop.add(bw);
    const hat = new THREE.Group(); hat.position.set(0.06, 0.8, -0.02); hat.rotation.z = -0.22; fhead.add(hat);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.42, 48), new THREE.MeshPhysicalMaterial({ map: hatTexture(...f.hat), roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color(0xffffff) }));
    cone.position.y = 0.21; hat.add(cone);
    const pom = fur(ell(0.065, 0.065, 0.065, 32, 24), { root: f.pom[0], tip: f.pom[1], len: 0.03, density: 2.6, sheen: 0.8, clump: 0.8, shells: SHELLS_F }); pom.position.y = 0.43; hat.add(pom);
    const meshes = [];
    root.traverse(o => { if (o.isMesh && o !== fsh) { o.userData.friend = idx; meshes.push(o); } });
    return { ...f, root, hop: fhop, body: fbody, head: fhead, arms: farms, ears: fears, lids: flids, meshes, look: { yaw: 0, pitch: 0 }, fx: { pitch: 0, roll: 0 }, phase: Math.random() * 6.28 };
  }
  const ensureFriends = () => (friends = friends || FRIENDS.map(buildFriend));

  const HUG_ARMS = [[-1.25, 0.25, 0.75], [-1.25, -0.25, -0.75]], UP_ARMS = [[-0.25, 0, -2.5], [-0.25, 0, 2.5]];
  function friendArms(f, pose, d = 0.8) {
    const [L, R] = pose;
    kill(f.arms[0].rotation, f.arms[1].rotation);
    tween(f.arms[0].rotation, { x: L[0], y: L[1], z: L[2], duration: d, ease: 'power2.inOut' });
    tween(f.arms[1].rotation, { x: R[0], y: R[1], z: R[2], duration: d, ease: 'power2.inOut' });
  }
  function friendWave(f) {
    if (!G || reduced) return;
    const r = f.arms[1].rotation; kill(r);
    G.timeline().to(r, { x: -0.35, y: -0.3, z: 2.5, duration: 0.45, ease: 'power2.out' })
      .to(r, { z: 2.05, duration: 0.22, ease: 'sine.inOut', yoyo: true, repeat: 3 })
      .to(r, { x: REST_R[0], y: REST_R[1], z: REST_R[2], duration: 0.6, ease: 'power2.inOut' });
  }
  function friendHop(f, h = 0.14, delay = 0) {
    if (!G || reduced) return;
    kill(f.hop.position);
    G.timeline({ delay }).to(f.hop.position, { y: h, duration: 0.2, ease: 'power2.out' }).to(f.hop.position, { y: 0, duration: 0.32, ease: 'bounce.out' });
    G.to(f.fx, { roll: 0.14, duration: 0.18, yoyo: true, repeat: 1, ease: 'sine.inOut', delay });
  }
  function showFriends(on) {
    if (on === friendsOn) return;
    friendsOn = on;
    if (on) ensureFriends();
    if (!friends) return;
    friends.forEach((f, i) => {
      kill(f.root.scale);
      if (on) { f.root.visible = true; tween(f.root.scale, { x: f.s, y: f.s, z: f.s, duration: 0.9, delay: 0.3 + i * 0.18, ease: 'back.out(1.7)' }); }
      else tween(f.root.scale, { x: 0.0001, y: 0.0001, z: 0.0001, duration: 0.4, delay: i * 0.05, ease: 'power2.in', onComplete: () => { if (!friendsOn) f.root.visible = false; } });
    });
  }
  function meet(i, text) {
    const f = friends && friends[i];
    if (!f) return;
    friendHop(f); friendWave(f);
    say(`${f.name}: “${text}”`, 5200);
  }
  function hugAll(on) {
    if (friends) friends.forEach(f => {
      friendArms(f, on ? HUG_ARMS : [REST_L, REST_R], 0.6);
      tween(f.hop.rotation, { x: on ? 0.14 : 0, duration: 0.6, ease: 'power2.inOut' });
    });
    tween(hop.rotation, { x: on ? 0.1 : 0, duration: 0.6, ease: 'power2.inOut' });
  }
  function celebrateAll() {
    celebrate();
    if (!friends || !friendsOn || !G || reduced) return;
    friends.forEach((f, i) => {
      friendHop(f, 0.16, 0.12 * i);
      G.delayedCall(0.12 * i, () => friendArms(f, UP_ARMS, 0.25));
      G.delayedCall(0.12 * i + 0.95, () => friendArms(f, [REST_L, REST_R], 0.6));
    });
  }
  function photoPose() { wave(); if (friends) friends.forEach((f, i) => (i % 2 ? friendWave(f) : friendArms(f, UP_ARMS, 0.5))); }
  function photoRelax() { if (friends) friends.forEach(f => friendArms(f, [REST_L, REST_R], 0.8)); }
  function snapshot() {
    renderer.render(scene, camera);
    try { return canvas.toDataURL('image/png'); } catch (e) { return null; }
  }

  /* ---------- Camera framing (wider when the friends are here) ---------- */
  const FRAME = { W: 2.75, H: 3.05, cy: 1.38, cx: 0 };
  let wideCam = false;
  const frameFor = wide => {
    const ph = phoneMQ.matches;
    if (wide) return ph ? { W: 5.0, H: 3.05, cy: 1.34, cx: 0 } : { W: 4.75, H: 3.2, cy: 1.38, cx: 0 };
    return ph ? { W: 3.1, H: 3.35, cy: 1.47, cx: -0.4 } : { W: 2.75, H: 3.05, cy: 1.38, cx: 0 };
  };
  function reframe(wide, d = 1.2) {
    wideCam = wide;
    const t = frameFor(wide);
    kill(FRAME);
    if (d) tween(FRAME, { ...t, duration: d, ease: 'power2.inOut' }); else Object.assign(FRAME, t);
  }
  function updateCamera() {
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(FRAME.H / 2 / t, FRAME.W / 2 / (t * camera.aspect)) + 1.0;
    camera.position.set(FRAME.cx, FRAME.cy + 0.32, dist);
    camera.lookAt(FRAME.cx, FRAME.cy, 0);
  }
  if (phoneMQ.addEventListener) phoneMQ.addEventListener('change', () => reframe(wideCam, 0));

  /* ---------- Chapters ---------- */
  const who = () => (window.BDAY && window.BDAY.name) || '';
  const CH = {
    invite: { pose: 'rest', wave: true, line: n => `Happy birthday${n ? ', ' + n : ''}! I helped seal your envelope.` },
    stars: { pose: 'up', line: () => 'Look up. The stars came out just for you.' },
    reasons: { pose: 'hug', line: () => 'I’m hugging this heart for you. Every word is true.' },
    friends: { pose: 'rest', friends: true, wave: true, line: () => 'My friends came to celebrate you! Tap each of them.' },
    wishes: { pose: 'rest', line: () => 'Pick the wishes you want most!' },
    candles: { pose: 'watch', line: () => 'Quick, catch the candles before they land!' },
    cake: { pose: 'rest', line: () => 'Make a wish. I promise I won’t peek.' },
    hug: { pose: 'hug', friends: true, line: () => 'Everyone is ready. Hold the button for one big hug!' },
    gift: { pose: 'hold', line: () => (giftOpened ? 'Read it slowly. It’s all for you.' : 'I’ve been holding this for you. Tap it to open!') },
    photo: { pose: 'rest', friends: true, line: () => 'Everyone squeeze in for a birthday photo!' },
    finale: { pose: 'rest', friends: true, party: true, wave: true, line: n => `Happy birthday, my beloved${n ? ' ' + n : ''}!` },
  };
  let chTimers = [];
  function chapter(key) {
    const c = CH[key] || CH.invite;
    chTimers.forEach(clearTimeout); chTimers = [];
    clearInterval(partyTimer);
    applyPose(c.pose);
    showFriends(!!c.friends);
    hugAll(false);
    if (c.friends) photoRelax();
    reframe(!!c.friends);
    chTimers.push(setTimeout(() => say(c.line(who()), 4800), 700));
    if (c.wave) chTimers.push(setTimeout(wave, 1000));
    if (c.party) {
      chTimers.push(setTimeout(celebrateAll, 2600));
      if (!reduced) partyTimer = setInterval(celebrateAll, 4800);
    }
  }

  /* ---------- Interaction ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const giftMeshes = [], bearMeshes = [];
  gift.traverse(o => { if (o.isMesh && o !== glow) giftMeshes.push(o); });
  hop.traverse(o => { if (o.isMesh && !giftMeshes.includes(o) && o !== glow) bearMeshes.push(o); });
  function hit(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const pool = [...giftMeshes, ...bearMeshes];
    if (friends && friendsOn) friends.forEach(f => { if (f.root.visible) pool.push(...f.meshes); });
    const h = ray.intersectObjects(pool, false)[0];
    if (!h) return null;
    if (h.object.userData.friend != null) return { kind: 'friend', i: h.object.userData.friend };
    return { kind: giftMeshes.includes(h.object) ? 'gift' : 'bear' };
  }
  const POKES = ['Hehe, that tickles!', 'A birthday hug for you!', 'I love you beary much!', 'Yay, birthday time!'];
  canvas.addEventListener('pointerdown', e => {
    const what = hit(e);
    if (!what) return;
    const detail = { x: e.clientX, y: e.clientY };
    if (what.kind === 'friend') {
      friendHop(friends[what.i]);
      document.dispatchEvent(new CustomEvent('teddy:friend', { detail: { ...detail, i: what.i } }));
      return;
    }
    if (what.kind === 'gift' && poseName === 'hold' && !giftOpened) { document.dispatchEvent(new CustomEvent('teddy:gift', { detail })); return; }
    celebrate();
    say(POKES[(Math.random() * POKES.length) | 0], 2600);
    document.dispatchEvent(new CustomEvent('teddy:poke', { detail }));
  });
  canvas.addEventListener('pointermove', e => { canvas.style.cursor = hit(e) ? 'pointer' : 'default'; });

  const ptr = { x: 0, y: 0, t: -1e9 };
  addEventListener('pointermove', e => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.t = performance.now(); }, { passive: true });

  /* ---------- Life: blinking & ear twitches ---------- */
  function blink() {
    if (G && !reduced && !document.hidden) {
      const r = lids.map(l => l.rotation), tl = G.timeline();
      tl.to(r, { x: LID_SHUT, duration: 0.075, ease: 'power2.in' }).to(r, { x: LID_OPEN, duration: 0.15, ease: 'power2.out' });
      if (Math.random() < 0.22) tl.to(r, { x: LID_SHUT, duration: 0.07, ease: 'power2.in' }).to(r, { x: LID_OPEN, duration: 0.15, ease: 'power2.out' });
      if (friends && friendsOn) friends.forEach(f => {
        if (Math.random() < 0.55) {
          const fr = f.lids.map(l => l.rotation);
          G.timeline({ delay: rnd(0, 1.6) }).to(fr, { x: LID_SHUT, duration: 0.075, ease: 'power2.in' }).to(fr, { x: LID_OPEN, duration: 0.15, ease: 'power2.out' });
        }
      });
    }
    setTimeout(blink, rnd(2200, 5600));
  }
  function twitch() {
    if (G && !reduced && !document.hidden) {
      G.to(ears[Math.random() < 0.5 ? 0 : 1].rotation, { x: -0.32, duration: 0.09, yoyo: true, repeat: 1, ease: 'sine.inOut' });
      if (friends && friendsOn) {
        const f = friends[(Math.random() * friends.length) | 0];
        G.to(f.ears[Math.random() < 0.5 ? 0 : 1].rotation, { x: -0.32, duration: 0.09, yoyo: true, repeat: 1, ease: 'sine.inOut', delay: rnd(0.3, 1.4) });
      }
    }
    setTimeout(twitch, rnd(3500, 8000));
  }

  /* ---------- Layout & render ---------- */
  let rect = zone.getBoundingClientRect();
  function layout() {
    rect = zone.getBoundingClientRect();
    const w = Math.max(1, rect.width), h = Math.max(1, rect.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    updateCamera();
  }

  const headPos = new THREE.Vector3();
  let raf = 0, last = performance.now();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const t = now / 1000;
    U.uTime.value = t;
    const b = reduced ? 0 : Math.sin(t * 1.75);
    body.scale.set(1 + 0.009 * b, 1 + 0.014 * b, 1 + 0.012 * b);
    headG.position.y = HEAD_Y + 0.008 * b;
    arms.forEach(a => { a.position.y = ARM_Y + 0.006 * b; });

    let ly = 0, lp = 0;
    if (now - ptr.t < 5000) {
      headG.getWorldPosition(headPos); headPos.y += 0.4; headPos.project(camera);
      const hx = rect.left + (headPos.x * 0.5 + 0.5) * rect.width, hy = rect.top + (-headPos.y * 0.5 + 0.5) * rect.height;
      ly = clamp((ptr.x - hx) / innerWidth * 1.6, -0.6, 0.6);
      lp = clamp((ptr.y - hy) / innerHeight * 1.1, -0.35, 0.38);
    }
    const idleY = reduced ? 0 : Math.sin(t * 0.37) * 0.07 + Math.sin(t * 0.11) * 0.05;
    const idleP = reduced ? 0 : Math.sin(t * 0.29) * 0.03;
    const k = Math.min(1, dt * 3);
    look.yaw += (base.yaw + ly + idleY - look.yaw) * k;
    look.pitch += (base.pitch + lp + idleP - look.pitch) * k;
    headG.rotation.set(look.pitch + fxr.pitch, look.yaw + fxr.yaw, fxr.roll + (reduced ? 0 : Math.sin(t * 0.23) * 0.03), 'YXZ');

    if (friends && friendsOn) friends.forEach(f => {
      if (!f.root.visible) return;
      const fb = reduced ? 0 : Math.sin(t * 1.9 + f.phase);
      f.body.scale.set(1 + 0.009 * fb, 1 + 0.014 * fb, 1 + 0.012 * fb);
      f.head.position.y = HEAD_Y + 0.008 * fb;
      const ty = -f.root.rotation.y * 0.7 + ly * 0.5 + (reduced ? 0 : Math.sin(t * 0.41 + f.phase) * 0.12);
      const tp = 0.04 + lp * 0.5 + (reduced ? 0 : Math.sin(t * 0.33 + f.phase) * 0.04);
      f.look.yaw += (ty - f.look.yaw) * k;
      f.look.pitch += (tp - f.look.pitch) * k;
      f.head.rotation.set(f.look.pitch + f.fx.pitch, f.look.yaw, f.fx.roll + (reduced ? 0 : Math.sin(t * 0.27 + f.phase) * 0.04), 'YXZ');
    });
    if (!reduced) balloons.forEach((g, i) => { g.position.y = g.userData.y + Math.sin(t * 0.8 + i * 1.7) * 0.035; g.rotation.z = Math.sin(t * 0.6 + i) * 0.06; });
    updateCamera();
    renderer.render(scene, camera);
  }

  document.body.classList.add('has-bear');
  applyPose('rest', 0);
  reframe(false, 0);
  layout();
  if ('ResizeObserver' in window) new ResizeObserver(layout).observe(zone);
  addEventListener('resize', layout);
  dispatchEvent(new Event('resize'));
  raf = requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
  });
  setTimeout(blink, 1800);
  setTimeout(twitch, 3000);

  window.Teddy = { chapter, say, wave, celebrate, celebrateAll, nod, openGift, giftScreen, pose: applyPose, meet, hugAll, photoPose, photoRelax, snapshot };
  const q = window.__teddyQ || [];
  const lastChapter = [...q].reverse().find(([f]) => f === 'chapter');
  window.__teddyQ = [];
  chapter(lastChapter ? lastChapter[1][0] : 'invite');
}
