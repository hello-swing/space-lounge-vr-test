import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { IceWorld, rng } from './physics.js?v=7';
import { Sound } from './audio.js?v=7';

const V3 = THREE.Vector3, deg = THREE.MathUtils.degToRad, clamp = THREE.MathUtils.clamp, $ = id => document.getElementById(id);
const ui = Object.fromEntries(['recline', 'reclineVal', 'autoCal', 'comfort', 'frame', 'music', 'sfx', 'quality', 'enterVR'].map(k => [k, $(k)]));

// ---------- 基本 ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight); renderer.setClearColor(0, 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local'); document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, .05, 9000); scene.add(camera);
const rig = new THREE.Group(); scene.add(rig);                      // 躺姿：以頭為支點傾斜整個世界
const universe = new THREE.Group(); rig.add(universe);              // 轉向時旋轉它
const ring = new THREE.Group(); universe.add(ring);                 // 星環座標：y 是星環面法線
ring.rotation.set(deg(-7), 0, deg(17), 'ZXY');                      // 星環斜斜橫過視野，地平線略低於視線
ring.updateMatrix(); const FRONT = new V3(0, 0, -1).applyQuaternion(ring.quaternion.clone().invert());

const SUN = new V3(.80, .36, .38).normalize(), SAT_R = 1000, SAT = new V3(-430, -60, -2055);
const manager = new THREE.LoadingManager(), texL = new THREE.TextureLoader(manager);
const tex = (f, srgb, rep) => { const t = texL.load('assets/' + f); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
const iceTex = tex('ice.jpg', false, true), satTex = tex('saturn.jpg', true, false), ringTex = tex('ring.png', true, false); satTex.wrapS = THREE.RepeatWrapping;

const G = {   // 共用 uniform
  uSun: { value: SUN }, uSat: { value: SAT.clone().normalize() }, uIce: { value: iceTex }, uInv: { value: new THREE.Matrix4() },
  uTime: { value: 0 }, uTravel: { value: new V3() }, uFlow: { value: new V3(0, 0, -1) }, uWake: { value: 0 },
  uOcc: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0)) }, uPix: { value: 1000 }
};
const OUT = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;

// ---------- 冰岩外形 ----------
function rockGeo(detail, seed) {
  const g0 = new THREE.IcosahedronGeometry(1, detail); g0.deleteAttribute('uv'); g0.deleteAttribute('normal');
  const g = mergeVertices(g0, 1e-4), R = rng(seed), P = g.attributes.position, v = new V3(), cuts = [], waves = [];
  for (let i = 0; i < 11; i++) cuts.push([new V3().randomDirection().set(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize(), .70 + .26 * R()]);
  for (let i = 0; i < 14; i++) waves.push([new V3(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).multiplyScalar(i < 6 ? 4 : 11), R() * 6.28, i < 6 ? .045 : .012]);
  const sx = 1.08, sy = .78 + .2 * R(), sz = .88 + .15 * R();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).normalize(); let r = 1.02;
    for (const [n, k] of cuts) { const d = v.dot(n); if (d > .05) { const c = k / d; if (c < r + .08) { const h = clamp(.5 + .5 * (r - c) / .08, 0, 1); r = r + (c - r) * h - .08 * h * (1 - h); } } }   // 平滑削面，像崩裂的冰塊
    for (const [k, ph, a] of waves) r += a * Math.sin(v.dot(k) + ph);
    P.setXYZ(i, v.x * r * sx, v.y * r * sy, v.z * r * sz);
  }
  g.computeVertexNormals(); return g;
}
const ROCK_V = `
attribute vec4 iPS, iQ; attribute float iHi;
uniform mat4 uInv; uniform float uTime, uBox, uSlabLo, uSlabHi, uWake; uniform vec3 uTravel, uFlow;
varying vec3 vP, vO, vN, vC; flat varying vec4 vQ; varying float vHi, vTint;
vec3 rot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
void main(){
  vec3 c = iPS.xyz; float s = iPS.w; vec4 q = iQ;
#ifdef FIELD
  // 環繞使用者循環的岩石場：全部在 GPU 上移動
  c.xz = mod(c.xz - uTravel.xz + uBox, 2.*uBox) - uBox;
  c += .7*sin(uTime*.05*vec3(1.,.8,1.2) + iHi*vec3(40.,70.,90.));
  float fade = 1.-smoothstep(uBox*.78, uBox*.98, max(abs(c.x), abs(c.z)));
  float along = dot(c, uFlow), beh = -along; vec3 perp = c - uFlow*along; float pd = length(perp)+.01;
  c += perp/pd * uWake*20.*exp(-max(beh,0.)/110.)*smoothstep(-6.,14.,beh)*exp(-pd/26.);   // 尾流：身後被撥開，再慢慢合攏
  float d = length(c)+.01, hollow = 25. + s*2.4; c *= max(d, hollow + d*.12)/d;           // 手邊留給物理岩石
  s *= fade; float an = uTime*iQ.w*.5; q = vec4(normalize(iQ.xyz)*sin(an), cos(an)); vHi = 0.;
#else
  vHi = iHi;
#endif
  vec3 p = c + rot(q, position*s); vP = p; vN = normal; vQ = q; vC = (uInv*vec4(cameraPosition,1.)).xyz;
#ifdef FIELD
  vO = position*.42 + iPS.w*7.3;
#else
  vO = position*(.22 + .42*sqrt(iPS.w)) + iPS.w*7.3;
#endif
  vTint = fract(iPS.w*37.17);
  gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
const ROCK_F = `
uniform vec3 uSun, uSat; uniform sampler2D uIce; uniform vec4 uOcc[8]; uniform float uBump;
varying vec3 vP, vO, vN, vC; flat varying vec4 vQ; varying float vHi, vTint;
vec3 rot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
void main(){
  vec3 on = normalize(vN), w = pow(abs(on), vec3(4.)); w /= w.x+w.y+w.z;
  vec3 a = texture2D(uIce, vO.yz).rgb, b = texture2D(uIce, vO.zx).rgb, c = texture2D(uIce, vO.xy).rgb;
  vec2 A=a.xy*2.-1., B=b.xy*2.-1., C=c.xy*2.-1.;
  vec3 n = rot(vQ, normalize(on + uBump*(w.x*vec3(0.,A.x,A.y) + w.y*vec3(B.y,0.,B.x) + w.z*vec3(C.x,C.y,0.))));
  float h = dot(w, vec3(a.b,b.b,c.b));
  vec3 V = normalize(vC - vP); float nl = dot(n,uSun), nv = max(dot(n,V),0.);
  float sh = 1.;                                            // 大冰岩把影子投在別的冰岩上
#ifndef FIELD
  for(int i=0;i<8;i++){ vec4 o=uOcc[i]; vec3 e=o.xyz-vP; float t=dot(e,uSun); if(t>o.w*1.15 && t<30.){ float d=length(e-uSun*t); sh*=smoothstep(o.w*.72, o.w*1.02+t*.012, d); } }
#endif
  vec3 alb = mix(vec3(.42,.42,.43), vec3(.84,.88,.92), smoothstep(.30,.72,h));
  alb *= mix(vec3(1.), vec3(.80,.70,.58), smoothstep(.55,1.,vTint)*.75);
  float ao = .55+.45*smoothstep(.35,.65,h);
  vec3 col = alb*max(nl,0.)*sh*1.7;
  col += vec3(.16,.32,.46)*pow(clamp(nl*.5+.5,0.,1.),2.5)*.75*sh*(1.-max(nl,0.));      // 冰的透光
  float back = pow(max(dot(-V,uSun),0.),4.); col += vec3(.65,.82,1.)*back*pow(1.-nv,2.)*1.6*sh;
  vec3 H = normalize(uSun+V); float gl = smoothstep(.55,.8,h);
  col += vec3(1.,.97,.9)*(pow(max(dot(n,H),0.),60.)*(.25+1.5*gl))*step(0.,nl)*sh;
  col += alb*ao*vec3(1.,.80,.55)*.16*pow(clamp(dot(n,uSat)*.5+.5,0.,1.),2.);           // 土星反光
  col += alb*ao*vec3(.75,.7,.62)*.05*clamp(.5-.5*n.y,0.,1.) + alb*vec3(.010,.013,.020); // 星環反光、星光
  col += vec3(.30,.75,1.)*vHi*(.05+1.1*pow(1.-nv,2.5));
  gl_FragColor = vec4(col,1.);
  ${OUT}
}`;
const DUMMY = { uBox: { value: 1 }, uSlabLo: { value: 0 }, uSlabHi: { value: 0 } };
function rockMat(field, box, bump = .85) { return new THREE.ShaderMaterial({ defines: field ? { FIELD: 1 } : {}, uniforms: { ...G, ...DUMMY, uBox: { value: box || 1 }, uBump: { value: bump } }, vertexShader: ROCK_V, fragmentShader: ROCK_F }); }
function instanced(geo, n, dynamic) {
  const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.attributes.position = geo.attributes.position; g.attributes.normal = geo.attributes.normal;
  for (const [k, s] of [['iPS', 4], ['iQ', 4], ['iHi', 1]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); if (dynamic) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
  g.instanceCount = n; return g;
}

// ---------- 手邊：200 顆真實物理 ----------
const N = 200, world = new IceWorld(N, FRONT.toArray());
// 小、中、大分別用不同精細度：大塊近看圓順，小塊省三角形
const NEAR = [[0, 60, 1, 4], [60, 170, 2, 4], [170, 200, 3, 9]].flatMap(([from, to, shapes, detail], L) => Array.from({ length: shapes }, (_, k) => {
  const ids = []; for (let i = from + k; i < to; i += shapes) ids.push(i);
  const m = new THREE.Mesh(instanced(rockGeo(detail, 101 + L * 10 + k), ids.length, true), rockMat(false)); m.frustumCulled = false; m.renderOrder = 0; m.userData.ids = ids; ring.add(m); return m;
}));const hi = new Float32Array(N), hiT = new Float32Array(N);
function syncNear() {
  const { p, q, r, age } = world;
  for (const m of NEAR) {
    const g = m.geometry.attributes, ids = m.userData.ids;
    for (let s = 0; s < ids.length; s++) { const i = ids[s], f = clamp(age[i] / 1.6, 0, 1), sc = r[i] * f * f * (3 - 2 * f);
      g.iPS.array.set([p[i * 3], p[i * 3 + 1], p[i * 3 + 2], sc], s * 4); g.iQ.array.set([q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]], s * 4); g.iHi.array[s] = hi[i] * Math.min(1, .45 / r[i]); }
    g.iPS.needsUpdate = g.iQ.needsUpdate = g.iHi.needsUpdate = true;
  }
}
// ---------- 中、遠：立體岩石場 ----------
function field(count, box, detail, seed, size, lo, hiY, pow) {
  const R = rng(seed), g = instanced(rockGeo(detail, seed), count, false), a = g.attributes;
  for (let i = 0; i < count; i++) {
    a.iPS.array.set([(R() * 2 - 1) * box, hiY - (hiY - lo) * Math.pow(R(), pow), (R() * 2 - 1) * box, size(R)], i * 4);
    a.iQ.array.set([R() - .5, R() - .5, R() - .5, (R() < .5 ? -1 : 1) * (.02 + .10 * R())], i * 4); a.iHi.array[i] = R();
  }
  const m = new THREE.Mesh(g, rockMat(true, box)); m.frustumCulled = false; m.renderOrder = 1; m.userData.full = count; ring.add(m); return m;
}
const MID = [0, 1].map(k => field(170, 115, 2, 211 + k, R => .25 + 2.4 * R() ** 4, -46, 20, .62));
const FAR = [0, 1].map(k => field(420, 430, 1, 311 + k, R => .8 + 6.5 * R() ** 4, -62, 14, .45));
const GIANT = field(6, 620, 8, 415, R => 13 + 15 * R(), -70, 40, .8);

// 更遠：冰粒
const GRAIN = 9000, grains = (() => {
  const R = rng(5), g = new THREE.BufferGeometry(), a = new Float32Array(GRAIN * 4);
  for (let i = 0; i < GRAIN; i++) a.set([(R() * 2 - 1) * 1300, -60 + (R() + R() - 1) * 14 + (R() < .15 ? R() * 40 : 0), (R() * 2 - 1) * 1300, .5 + 2.6 * R() ** 5], i * 4);
  g.setAttribute('position', new THREE.BufferAttribute(a.filter((_, i) => i % 4 < 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(a.filter((_, i) => i % 4 === 3), 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: G, transparent: true, depthWrite: false,
    vertexShader: `attribute float aS; uniform vec3 uTravel; uniform float uPix; varying float vA; void main(){ vec3 p=position; p.xz=mod(p.xz-uTravel.xz+1300.,2600.)-1300.; float d=length(p); vec4 mv=modelViewMatrix*vec4(p,1.); float s=aS*uPix/max(-mv.z,1.); vA=smoothstep(120.,330.,d)*(1.-smoothstep(950.,1290.,d))*min(1.,s*.8); gl_PointSize=clamp(s,1.,14.); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying float vA; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; gl_FragColor=vec4(vec3(1.05,.98,.88)*(.35+.65*smoothstep(-.6,.8,q.x-q.y*.6)),vA*.85);${OUT}}` }));
  m.frustumCulled = false; m.renderOrder = 6; ring.add(m); return m;
})();

// ---------- 土星 ----------
const RP = `const float RI=1.236, RO=2.327; vec4 ringAt(sampler2D t, float r){ float u=(r-RI)/(RO-RI); return (u<0.||u>1.)?vec4(0.):texture2D(t,vec2(u,.5)); }`;
const saturn = new THREE.Mesh(new THREE.SphereGeometry(1, 112, 56), new THREE.ShaderMaterial({ uniforms: { ...G, map: { value: satTex }, rt: { value: ringTex } },
  vertexShader: `uniform mat4 uInv; varying vec3 vL,vC; varying vec2 vU; void main(){ vL=vec3(position.x,position.y*.902,position.z); vU=uv; vC=(uInv*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(vL,1.); }`,
  fragmentShader: `uniform vec3 uSun; uniform sampler2D map,rt; varying vec3 vL,vC; varying vec2 vU; ${RP}
  void main(){ vec3 n=normalize(vec3(vL.x,vL.y/(.902*.902),vL.z)), V=normalize(vC-(vL*${SAT_R}.+vec3(${SAT.x}.,${SAT.y}.,${SAT.z}.)));
    float nl=dot(n,uSun), nv=max(dot(n,V),0.); vec3 c=texture2D(map,vU).rgb;
    float t=-vL.y/uSun.y, sh=1.; if(t>0.){ vec3 q=vL+uSun*t; sh=1.-ringAt(rt,length(q.xz)).a*.85; }      // 星環投在土星上的影子
    float lit=smoothstep(-.06,.10,nl)*(.12+.88*max(nl,0.));
    vec3 col=c*lit*sh*1.3*mix(vec3(1.),vec3(1.,.78,.55),1.-smoothstep(0.,.35,nl));
    col*=mix(.55,1.,pow(nv,.45)); col+=vec3(.95,.78,.52)*pow(1.-nv,4.)*max(nl+.1,0.)*.35;
    col+=c*vec3(.9,.8,.65)*.018*smoothstep(.0,.5,abs(vL.y));                                             // 夜面的星環反光
    gl_FragColor=vec4(col,1.); ${OUT} }` }));
saturn.position.copy(SAT); saturn.scale.setScalar(SAT_R); saturn.renderOrder = 3; ring.add(saturn);

const sheet = new THREE.Mesh(new THREE.RingGeometry(SAT_R * 1.236, SAT_R * 2.327, 256, 8).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...G, rt: { value: ringTex } }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
  vertexShader: `varying vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 uSun,uTravel; uniform sampler2D rt,uIce; varying vec3 vL; ${RP}
  void main(){ float r=length(vL.xz)/${SAT_R}.; vec4 c=ringAt(rt,r); vec3 P=vL+vec3(${SAT.x}.,${SAT.y}.,${SAT.z}.); float d=length(P);
    vec2 g=P.xz+uTravel.xz; float gr=texture2D(uIce,g*.0061).b*.6+texture2D(uIce,g*.027).b*.4; float near=1.-smoothstep(300.,1100.,d);
    float a=c.a*smoothstep(110.,520.,d); a*=mix(1.,smoothstep(.45,.75,gr)*1.25,near);
    float t=dot(-vL,uSun); float s=length(vL+uSun*t); float sh=t>0.?smoothstep(${SAT_R * .93}.,${SAT_R * .99}.,s):1.;   // 土星投在星環上的影子
    gl_FragColor=vec4(c.rgb*vec3(1.12,1.,.86)*1.9*(sh*.97+.03)*(.8+.4*gr),min(a,1.)); ${OUT} }` }));
sheet.position.copy(SAT); sheet.renderOrder = 5; sheet.frustumCulled = false; ring.add(sheet);

// ---------- 太陽、近處冰塵 ----------
{ const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), gr = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  for (const [a, b] of [[0, 'rgba(255,255,255,1)'], [.035, 'rgba(255,255,250,1)'], [.06, 'rgba(255,240,215,.42)'], [.2, 'rgba(255,220,180,.12)'], [1, 'rgba(255,200,150,0)']]) gr.addColorStop(a, b); g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })); s.position.copy(SUN).multiplyScalar(5000); s.scale.setScalar(2100); s.renderOrder = 4; ring.add(s); }
const dust = (() => { const n = 700, R = rng(9), g = new THREE.BufferGeometry(), a = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) a[i] = (R() * 2 - 1) * 9; g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: G, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform vec3 uTravel; uniform float uPix,uTime; varying float vA; void main(){ vec3 p=mod(position-uTravel+.25*sin(uTime*.1+position.zxy*3.)+9.,18.)-9.; float d=length(p); vec4 mv=modelViewMatrix*vec4(p,1.); float s=.006*uPix/max(-mv.z,.2); float tw=pow(.5+.5*sin(uTime*(.6+fract(position.x))+position.y*40.),6.); vA=smoothstep(.5,1.4,d)*(1.-smoothstep(5.,9.,d))*(.12+.7*tw); gl_PointSize=clamp(s,1.5,6.); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying float vA; void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vec3(.9,.95,1.),vA*(1.-smoothstep(.1,.5,r))); }` })); m.frustumCulled = false; m.renderOrder = 8; ring.add(m); return m; })();

// ---------- 碎冰與冰霧 ----------
const NC = 260, chips = new THREE.Mesh(instanced(rockGeo(0, 77), NC, true), rockMat(false, 1, .3)), chip = { p: new Float32Array(NC * 3), v: new Float32Array(NC * 3), l: new Float32Array(NC), s: new Float32Array(NC), k: 0 };
chips.frustumCulled = false; ring.add(chips); for (let i = 0; i < NC; i++) chips.geometry.attributes.iQ.array[i * 4 + 3] = 1;
const NP = 40, puff = { k: 0, l: new Float32Array(NP), s: new Float32Array(NP) }, puffs = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 3), 3)); g.setAttribute('aL', new THREE.BufferAttribute(new Float32Array(NP * 2), 2));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: G, transparent: true, depthWrite: false, vertexShader: `attribute vec2 aL; uniform float uPix; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); float g=1.-aL.x; vA=aL.x*aL.x*.30; gl_PointSize=min(aL.x>0.?aL.y*(.6+2.6*g)*uPix/max(-mv.z,.3):0.,420.); gl_Position=projectionMatrix*mv; }`, fragmentShader: `varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(.85,.92,1.,vA*pow(max(1.-r,0.),2.)); }` })); m.frustumCulled = false; m.renderOrder = 7; ring.add(m); return m; })();
function burst(e) {
  const n = Math.min(26, Math.round(3 + e.rel * 7 * (1 + e.size)));
  for (let k = 0; k < n; k++) { const i = chip.k = (chip.k + 1) % NC, u = Math.random() * 2 - 1, a = Math.random() * 6.28, c = Math.sqrt(1 - u * u), sp = e.rel * (.25 + .8 * Math.random());
    chip.p.set([e.x, e.y, e.z], i * 3); chip.v.set([c * Math.cos(a) * sp, u * sp, c * Math.sin(a) * sp], i * 3); chip.l[i] = 1; chip.s[i] = (.008 + .03 * Math.random()) * (.6 + Math.min(e.size, 1.5)); }
  const i = puff.k = (puff.k + 1) % NP; puffs.geometry.attributes.position.array.set([e.x, e.y, e.z], i * 3); puffs.geometry.attributes.position.needsUpdate = true; puff.l[i] = 1; puff.s[i] = .25 + Math.min(e.size, 1.5) * .8;
}
function tickBurst(dt) {
  const a = chips.geometry.attributes; for (let i = 0; i < NC; i++) { if (chip.l[i] > 0) { chip.l[i] -= dt / 5; for (let k = 0; k < 3; k++) chip.p[i * 3 + k] += chip.v[i * 3 + k] * dt; }
    const s = Math.max(0, chip.l[i]); a.iPS.array.set([chip.p[i * 3], chip.p[i * 3 + 1], chip.p[i * 3 + 2], chip.s[i] * Math.min(1, s * 3)], i * 4); const h = (1 - s) * 9 + i; a.iQ.array.set([Math.sin(h) * .6, Math.sin(h) * .8, 0, Math.cos(h)], i * 4); }
  a.iPS.needsUpdate = a.iQ.needsUpdate = true;
  const L = puffs.geometry.attributes.aL; for (let i = 0; i < NP; i++) { puff.l[i] = Math.max(0, puff.l[i] - dt / 1.6); L.array[i * 2] = puff.l[i]; L.array[i * 2 + 1] = puff.s[i]; } L.needsUpdate = true;
}

// ---------- 遠方星空：一般天空球（備援）＋ WebXR 立方體圖層 ----------
const skyQ = new THREE.Quaternion(); { const ra = deg(266.4), de = deg(-29), gc = new V3(Math.cos(de) * Math.cos(ra), Math.sin(de), -Math.cos(de) * Math.sin(ra)); skyQ.setFromUnitVectors(gc, new V3(.42, .52, -.74).normalize()); }
const FACES = ['px', 'nx', 'py', 'ny', 'pz', 'nz'], skyImgs = [], cubeTex = new THREE.CubeTexture([], undefined, undefined, undefined, THREE.LinearFilter, THREE.LinearMipmapLinearFilter);
const skyReady = Promise.all(FACES.map((f, i) => fetch(`assets/sky_${f}.jpg`).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(b => createImageBitmap(b)).then(b => skyImgs[i] = b))).then(() => { cubeTex.images = skyImgs; cubeTex.needsUpdate = true; }).catch(e => console.error('星空載入失敗', e));
const sky = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ uniforms: { map: { value: cubeTex } }, side: THREE.BackSide, depthWrite: false,
  vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position*100.,1.); gl_Position=p.xyww; }`, fragmentShader: `uniform samplerCube map; varying vec3 vD; void main(){ gl_FragColor=vec4(textureCube(map,vD).rgb,1.); }` }));
sky.quaternion.copy(skyQ); sky.frustumCulled = false; sky.renderOrder = 3.5; universe.add(sky);
let cube = null, showSky = true;
async function setupSkyLayer(s) {
  if (new URLSearchParams(location.search).get('sky') === 'mesh') return;
  try {
    const base = renderer.xr.getBaseLayer(), gl = renderer.getContext(); await skyReady;
    if (skyImgs.length < 6 || !s.renderState.layers?.length || !(window.XRProjectionLayer && base instanceof XRProjectionLayer) || xr !== s) return;
    const b = renderer.xr.getBinding(), size = skyImgs[0].width, layer = b.createCubeLayer({ space: renderer.xr.getReferenceSpace(), viewPixelWidth: size, viewPixelHeight: size, layout: 'mono', isStatic: true });
    s.updateRenderState({ layers: [layer, base] }); cube = { layer, b, gl, drawn: false };
  } catch (e) { console.warn('天空圖層無法使用，改用天空球', e); cube = null; }
}
const wq = new THREE.Quaternion();
function tickSky(frame) {
  if (cube && frame) {
    const { layer, b, gl } = cube;
    try {
      if (!cube.drawn || layer.needsRedraw) {
        const sub = b.getSubImage(layer, frame); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_CUBE_MAP, sub.colorTexture); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        for (let i = 0; i < 6; i++) gl.texSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, skyImgs[i]);
        renderer.resetState(); cube.drawn = true;
      }
      sky.getWorldQuaternion(wq); layer.orientation = new DOMPointReadOnly(wq.x, wq.y, wq.z, wq.w);
    } catch (e) { console.warn('天空圖層失敗，改用天空球', e); cube.layer.destroy?.(); xr?.updateRenderState({ layers: [renderer.xr.getBaseLayer()] }); cube = null; }
  }
  const layerOn = !!cube?.drawn; sky.visible = showSky && !layerOn; renderer.setClearAlpha(layerOn ? 0 : 1);
}

// ---------- 座艙框（預設隱藏） ----------
const frame = new THREE.Group(); { const m = new THREE.MeshBasicMaterial({ color: 0x15181c }), a = new THREE.Mesh(new THREE.TorusGeometry(1, .02, 8, 64, Math.PI), m), b = new THREE.Mesh(new THREE.TorusGeometry(.9, .026, 8, 80), m); a.position.set(0, -.45, -.8); b.rotation.x = Math.PI / 2; b.position.y = -.5; frame.add(a, b); frame.visible = false; rig.add(frame); }
ui.frame.onchange = () => frame.visible = ui.frame.checked;

// ---------- 文字提示與格數 ----------
function panel(w, h, pw, ph) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); m.renderOrder = 20; m.visible = false; camera.add(m);
  return { m, draw(lines, size) { const g = c.getContext('2d'); g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(8,11,15,.8)'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 28); g.fill(); g.fillStyle = '#f0e6d6'; g.font = `600 ${size}px "Noto Sans TC","Microsoft JhengHei",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((l, i) => g.fillText(l, w / 2, h * (i + .5) / lines.length + 3)); t.needsUpdate = true; } }; }
const toast = panel(1024, 150, .52, .076), stat = panel(900, 260, .36, .104); toast.m.position.set(0, -.12, -1); stat.m.position.set(0, -.27, -1); let toastEnd = 0;
function say(s, sec = 2.2) { toast.draw([s], 58); toast.m.visible = true; toastEnd = performance.now() + sec * 1000; }

// ---------- 畫質：先減遠方，再減中距離，最後才降邊緣解析度 ----------
let level = 0; const LV = [[1, 1, .25], [.65, .8, .5], [.35, .5, .9]];
function setLevel(l) { level = l; const [f, m, fov] = LV[l]; for (const o of FAR) o.geometry.instanceCount = Math.round(o.userData.full * f); for (const o of MID) o.geometry.instanceCount = Math.round(o.userData.full * m); grains.geometry.setDrawRange(0, GRAIN * f); if (renderer.xr.isPresenting) renderer.xr.setFoveation(fov); }
ui.quality.onchange = () => setLevel(ui.quality.value === 'auto' ? 0 : +ui.quality.value);

// ---------- 躺姿校正 ----------
let calibrated = false, calAt = 0, lastCount = 0; const look = { yaw: 0, pitch: 0 };
function applyRecline() { ui.reclineVal.textContent = ui.recline.value + '°'; if (!calibrated) { rig.rotation.set(deg(+ui.recline.value), 0, 0, 'YXZ'); look.pitch = rig.rotation.x; } }
ui.recline.oninput = applyRecline; applyRecline();
function recenter() {
  if (!renderer.xr.isPresenting) { look.yaw = 0; look.pitch = rig.rotation.x; shipYaw = shipPitch = 0; say('視角已重設'); return; }
  const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'), p = clamp(e.x, deg(-20), deg(80)); rig.position.copy(camera.position); rig.rotation.set(p, e.y, 0, 'YXZ'); calibrated = true; shipYaw = shipPitch = 0;
  ui.recline.value = Math.round(THREE.MathUtils.radToDeg(p)); ui.reclineVal.textContent = ui.recline.value + '°'; say(`已對準視線（仰角 ${ui.recline.value}°）`);
}

// ---------- 手：手把、徒手、滑鼠共用 ----------
const sound = new Sound(); ui.music.onchange = () => { if (ui.music.checked) sound.start(true); else sound.music(false); };
const rayGeo = new THREE.BufferGeometry().setFromPoints([new V3(0, 0, -.04), new V3(0, 0, -1)]); rayGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array([.55, .8, 1, 0, 0, 0]), 3));
class Hand {
  constructor(id) { this.id = id; this.p = new V3(); this.d = new V3(0, 0, -1); this.q = new THREE.Quaternion(); this.pv = new V3(); this.lp = null; this.i = -1; this.hover = -1; this.dist = 0; this.rel = new THREE.Quaternion(); this.lq = new THREE.Quaternion(); this.trig = false; this.pull = false; this.on = false; this.src = null; this.ray = null; this.pullHum = 0; }
  grab() { this.trig = true; if (this.hover < 0) return; const i = this.i = this.hover, a = i * 3; if (hands.some(h => h !== this && h.i === i)) { this.i = -1; return; }
    this.dist = Math.hypot(world.p[a] - this.p.x, world.p[a + 1] - this.p.y, world.p[a + 2] - this.p.z); this.rel.copy(this.q).invert().multiply(new THREE.Quaternion().fromArray(world.q, i * 4)); this.lq.copy(this.q); stats.grabs++; this.buzz(.35, 40); }
  drop() { this.trig = false; const i = this.i; if (i < 0) return; const a = i * 3, s = Math.hypot(world.v[a], world.v[a + 1], world.v[a + 2]), k = s > .35 ? Math.min(1.35, 11 / s) : 1; for (let c = 0; c < 3; c++) world.v[a + c] *= k; this.i = -1; this.buzz(.2, 25); }
  buzz(v, ms) { this.src?.gamepad?.hapticActuators?.[0]?.pulse?.(clamp(v, 0, 1), ms); }
}
const hands = [new Hand(0), new Hand(1), new Hand(2)], mouse = hands[2], stats = { grabs: 0, hits: 0 };
const ctrlMat = new THREE.MeshBasicMaterial({ color: 0x5b6875 });
[0, 1].forEach(k => {
  const c = renderer.xr.getController(k), h = hands[k]; scene.add(c); h.obj = c;
  h.ray = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })); h.ray.renderOrder = 9; c.add(h.ray);
  h.body = new THREE.Mesh(new THREE.CapsuleGeometry(.014, .07, 4, 10).rotateX(Math.PI / 2), ctrlMat); h.body.position.z = .04; c.add(h.body);
  h.joints = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), ctrlMat, 25); h.joints.visible = false; h.joints.frustumCulled = false; scene.add(h.joints);
  c.addEventListener('connected', e => { h.src = e.data; h.on = true; h.lp = null; }); c.addEventListener('disconnected', () => { h.drop(); h.on = h.pull = false; h.src = null; h.joints.visible = false; });
  c.addEventListener('selectstart', () => h.grab()); c.addEventListener('selectend', () => h.drop()); c.addEventListener('squeezestart', () => h.pull = true); c.addEventListener('squeezeend', () => h.pull = false);
});
const JN = ['wrist', ...['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'], ...['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger'].flatMap(f => ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(s => f + '-' + s))];
const M4 = new THREE.Matrix4(), M4b = new THREE.Matrix4(), T1 = new V3(), T2 = new V3(), S1 = new V3(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
function bareHand(h, fr) {
  const H = h.src?.hand; h.joints.visible = !!H; h.body.visible = !H; if (!H || !fr) return; const ref = renderer.xr.getReferenceSpace(), P = {};
  JN.forEach((n, i) => { const j = H.get(n), pose = j && fr.getJointPose(j, ref); if (pose) { const o = pose.transform.position; P[n] = o; M4.makeTranslation(o.x, o.y, o.z).scale(S1.setScalar((pose.radius || .008) * .9)); } else M4.makeScale(0, 0, 0); h.joints.setMatrixAt(i, M4); }); h.joints.instanceMatrix.needsUpdate = true;
  const w = P.wrist; if (!w) { h.pull = false; return; } const dist = n => P[n] ? Math.hypot(P[n].x - w.x, P[n].y - w.y, P[n].z - w.z) : 1; const f = (dist('middle-finger-tip') + dist('ring-finger-tip') + dist('pinky-finger-tip')) / 3; h.pull = h.i < 0 && (h.pull ? f < .105 : f < .088);
}

// 電腦操作
const keys = new Set(), ptr = new THREE.Vector2(0, 0), rc = new THREE.Raycaster(); let dragging = null, ptrIn = false;
const cv = renderer.domElement; const setPtr = e => { ptr.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); ptrIn = true; };
cv.addEventListener('pointerdown', e => { sound.start(ui.music.checked); setPtr(e); cv.setPointerCapture(e.pointerId); aimMouse(); mouse.hover = pickFor(mouse, .02); if (mouse.hover >= 0) mouse.grab(); else dragging = { x: e.clientX, y: e.clientY }; });
cv.addEventListener('pointermove', e => { setPtr(e); if (dragging) { look.yaw += (e.clientX - dragging.x) * .003; look.pitch = clamp(look.pitch + (e.clientY - dragging.y) * .003, -1.5, 1.5); dragging = { x: e.clientX, y: e.clientY }; } });
const up = () => { mouse.drop(); dragging = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => ptrIn = false);
cv.addEventListener('wheel', e => { e.preventDefault(); if (mouse.i >= 0) mouse.dist = clamp(mouse.dist * (e.deltaY > 0 ? .9 : 1.1), .8, 20); }, { passive: false });
addEventListener('keydown', e => { if (/SELECT|INPUT/.test(e.target.tagName) && e.target.type !== 'checkbox') return; if (e.repeat) return; keys.add(e.code); if (e.code === 'KeyR') recenter(); if (e.code === 'KeyF') toggleStat(); if (e.code === 'KeyG') { showSky = !showSky; say(showSky ? '背景圖：開' : '背景圖：關'); } if (e.code === 'KeyH') toggleFrame(); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); up(); });
function toggleStat() { stat.m.visible = !stat.m.visible; } function toggleFrame() { ui.frame.checked = !ui.frame.checked; frame.visible = ui.frame.checked; }
function aimMouse() { rc.setFromCamera(ptr, camera); mouse.p.copy(rc.ray.origin).applyMatrix4(G.uInv.value); mouse.d.copy(rc.ray.direction).transformDirection(G.uInv.value); camera.getWorldQuaternion(mouse.q).premultiply(ringQInv); }
const pickFor = (h, ang) => world.pick(h.p.toArray(), h.d.toArray(), ang);

const ringQInv = new THREE.Quaternion(), prev = {}; let shipYaw = 0, shipPitch = 0, drift = .35, bothPinch = 0;
function updateHands(dt, fr) {
  const inXR = renderer.xr.isPresenting;
  for (const h of hands) {
    if (h === mouse) { h.on = !inXR; if (inXR) { if (h.i >= 0) h.drop(); h.pull = false; continue; } aimMouse(); h.pull = keys.has('KeyE'); }
    else { if (!h.on || !inXR) { h.on = h.on && inXR; continue; } bareHand(h, fr); h.obj.updateWorldMatrix(true, false); M4b.multiplyMatrices(G.uInv.value, h.obj.matrixWorld).decompose(h.p, h.q, S1); h.d.set(0, 0, -1).applyQuaternion(h.q); }
    if (h.lp) h.pv.lerp(T1.copy(h.p).sub(h.lp).divideScalar(Math.max(dt, .004)), .5); else h.pv.set(0, 0, 0); h.lp = (h.lp || new V3()).copy(h.p);
    const was = h.hover; h.hover = h.i >= 0 ? -1 : (h === mouse && (!ptrIn || dragging)) ? -1 : pickFor(h, h === mouse ? .02 : .05);
    if (h.hover >= 0 && h.hover !== was) h.buzz(.08, 12); if (h.pull && Math.random() < dt * 14) h.buzz(.12, 18);
    if (h.i >= 0) {
      const r = world.r[h.i], near = h === mouse ? 1.3 + r * 1.6 : .35 + r * 1.5; if (r < .5 && h !== mouse || h.dist < near) h.dist += (near - h.dist) * (1 - Math.exp(-dt * 3.5));   // 小的收到手邊，大的留在原距離
      Q1.copy(h.q).multiply(h.rel); Q1.toArray(world.q, h.i * 4); Q2.copy(h.lq).invert().premultiply(h.q); const s = Q2.w < 0 ? -1 : 1; for (const [c, k] of [[0, 'x'], [1, 'y'], [2, 'z']]) world.w[h.i * 3 + c] = clamp(2 * s * Q2[k] / Math.max(dt, .004), -5, 5);
    }
    h.lq.copy(h.q); if (h.ray) { const L = h.i >= 0 ? h.dist : h.hover >= 0 ? Math.hypot(world.p[h.hover * 3] - h.p.x, world.p[h.hover * 3 + 1] - h.p.y, world.p[h.hover * 3 + 2] - h.p.z) : 1.2; h.ray.scale.z = L; }
  }
  const empty = hands.slice(0, 2).every(h => h.on && h.src?.hand && h.trig && h.i < 0); bothPinch = empty ? bothPinch + dt : 0; if (bothPinch > 1.5) { bothPinch = -99; recenter(); }
}
const dz = v => Math.abs(v) < .15 ? 0 : (v - Math.sign(v) * .15) / .85;
function readSticks(dt) {
  let yaw = 0, pit = 0, thr = 0; const s = renderer.xr.getSession();
  if (s) for (const src of s.inputSources) { const g = src.gamepad; if (!g || src.hand) continue; const x = dz(g.axes[2] ?? 0), y = dz(g.axes[3] ?? 0), h = src.handedness;
    if (h === 'right') thr -= y; else { yaw += x; pit -= y; }
    for (const [b, f] of [[3, toggleFrame], [4, recenter], [5, toggleStat]]) { const d = !!g.buttons[b]?.pressed; if (d && !prev[h + b]) f(); prev[h + b] = d; } }
  yaw += keys.has('KeyD') - keys.has('KeyA'); pit += keys.has('KeyQ') - keys.has('KeyZ'); thr += keys.has('KeyW') - keys.has('KeyS');
  const c = ui.comfort.checked, k = c ? .22 : .5; shipYaw -= clamp(yaw, -1, 1) * k * dt; shipPitch = clamp(shipPitch + clamp(pit, -1, 1) * k * dt, -1.2, 1.2); drift = clamp(drift + clamp(thr, -1, 1) * dt * 1.8, 0, c ? 4 : 9);
}

// ---------- 進入 VR ----------
let xr = null, noLayers = false; const b = ui.enterVR;
(async () => {
  if (!navigator.xr) { b.textContent = '這個瀏覽器不支援 VR（可用滑鼠預覽）'; return; }
  if (!await navigator.xr.isSessionSupported('immersive-vr').catch(() => false)) { b.textContent = '未偵測到 VR 頭盔（可用滑鼠預覽）'; return; }
  b.disabled = false; b.textContent = '進入 VR';
  b.onclick = async () => {
    if (xr) { xr.end(); return; } sound.start(ui.music.checked); let opened = null;
    try {
      const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: [...(noLayers ? [] : ['layers']), 'hand-tracking', 'local-floor'] }); opened = s;
      renderer.xr.setFramebufferScaleFactor(1.2); await renderer.xr.setSession(s); xr = s; b.textContent = '離開 VR'; setLevel(ui.quality.value === 'auto' ? 0 : +ui.quality.value); fps.warm = 4;
      if (s.supportedFrameRates?.includes?.(72)) s.updateTargetFrameRate(72).catch(() => {}); else if (s.supportedFrameRates && [...s.supportedFrameRates].includes(72)) s.updateTargetFrameRate(72).catch(() => {});
      calibrated = false; rig.position.set(0, 0, 0); applyRecline(); if (ui.autoCal.checked) calAt = performance.now() + 3000; lastCount = 0;
      s.addEventListener('end', () => { xr = null; cube = null; b.textContent = '進入 VR'; calibrated = false; calAt = 0; rig.position.set(0, 0, 0); applyRecline(); camera.position.set(0, 0, 0); });
      setupSkyLayer(s);
    } catch (e) { console.error(e); opened?.end?.().catch(() => {}); if (opened && !noLayers) { noLayers = true; b.textContent = '請再按一次進入 VR'; } else b.textContent = '無法進入 VR：' + e.message; }
  };
})();
$('toggle').onclick = () => $('toggle').textContent = $('ui').classList.toggle('min') ? '+' : '–';
addEventListener('resize', () => { if (renderer.xr.isPresenting) return; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------- 主迴圈 ----------
const fps = { n: 0, t: 0, now: 0, min: 0, worst: 0, low: 0, warm: 4 }; let last = performance.now(), acc = 0; const flow = new V3(), gaze = FRONT.clone(), pos = new V3();
const STEP = 1 / 72, occIdx = [...world.r.keys()].sort((a, c) => world.r[c] - world.r[a]).slice(0, 24);
function simulate(dt) {
  const env = { flow: flow.toArray(), view: gaze.toArray(), attract: [], push: [], hold: [] };
  for (const h of hands) { if (!h.on) continue; if (h.pull) env.attract.push({ p: h.p.toArray(), d: h.d.toArray() }); if (h.i >= 0) env.hold.push({ i: h.i, t: T1.copy(h.d).multiplyScalar(h.dist).add(h.p).toArray() }); else if (h !== mouse) env.push.push({ id: h.id, p: h.p.toArray(), v: h.pv.toArray(), r: .07 }); }
  world.step(dt, env);
  for (const e of world.events) { stats.hits++; if (e.rel > .2) burst(e); if (ui.sfx.checked) sound.hit(pos.set(e.x, e.y, e.z).applyMatrix4(ring.matrixWorld), e.size, e.rel);
    for (const h of hands) if (h.id === e.hand || (h.i >= 0 && (h.i === e.i || h.i === e.j))) h.buzz(.25 + e.rel * .4, 45 + Math.min(80, e.size * 60)); }
}
function update(dt, fr) {
  const now = performance.now(); G.uTime.value += dt;
  if (calAt) { if (now > calAt) { calAt = 0; recenter(); } else { const c = Math.ceil((calAt - now) / 1000); if (c !== lastCount) { lastCount = c; say(`放鬆，看向舒服的方向…${c}`, 1.2); } } }
  readSticks(dt); universe.quaternion.setFromEuler(new THREE.Euler(shipPitch, shipYaw, 0, 'YXZ')).invert();
  if (!renderer.xr.isPresenting) camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
  scene.updateMatrixWorld(); G.uInv.value.copy(ring.matrixWorld).invert(); ring.getWorldQuaternion(ringQInv).invert();
  // 沿船頭方向飄移，但保持在星環面上
  flow.set(0, 0, -1).applyQuaternion(rig.quaternion).applyQuaternion(ringQInv); gaze.copy(flow); flow.y = 0; flow.normalize(); G.uFlow.value.copy(flow); flow.multiplyScalar(drift);
  G.uTravel.value.addScaledVector(flow, dt); G.uWake.value += (clamp(drift / 3, .08, 1) - G.uWake.value) * (1 - Math.exp(-dt * .6));
  updateHands(dt, fr);
  acc = Math.min(acc + dt, STEP * 3); while (acc >= STEP - 1e-5) { simulate(STEP); acc -= STEP; }
  hiT.fill(0); for (const h of hands) { if (h.hover >= 0) hiT[h.hover] = .7; if (h.i >= 0) hiT[h.i] = .35; } for (let i = 0; i < N; i++) hi[i] += (hiT[i] - hi[i]) * (1 - Math.exp(-dt * 12));
  const occ = occIdx.map(i => { const a = i * 3, x = world.p[a], y = world.p[a + 1], z = world.p[a + 2]; return [i, Math.hypot(x, y, z) - world.r[i] * 3]; }).sort((a, c) => a[1] - c[1]); for (let k = 0; k < 8; k++) { const i = occ[k][0], a = i * 3; G.uOcc.value[k].set(world.p[a], world.p[a + 1], world.p[a + 2], world.r[i] * .9); }
  syncNear(); tickBurst(dt); if (sound.ctx) { sound.tick(); sound.listener(camera.matrixWorld); }
  if (now > toastEnd) toast.m.visible = false;
}
function countFps(dt) {
  fps.n++; fps.t += dt; fps.worst = Math.max(fps.worst, dt); if (fps.t < 1) return; fps.now = fps.n / fps.t; fps.min = 1 / fps.worst; fps.n = fps.t = fps.worst = 0; if (fps.warm > 0) fps.warm--;
  if (stat.m.visible) stat.draw([`${fps.now.toFixed(0)} 格／秒（最慢一格 ${fps.min.toFixed(0)}）`, `物件等級 ${['最多', '中', '少'][level]} · 三角形 ${(renderer.info.render.triangles / 1000).toFixed(0)}K`, `背景 ${cube?.drawn ? '系統圖層' : '天空球'} · 碰撞 ${stats.hits}`], 46);
  if (xr && ui.quality.value === 'auto' && fps.warm <= 0) { fps.low = fps.now < 68 ? fps.low + 1 : 0; if (fps.low >= 3 && level < 2) { setLevel(level + 1); fps.low = 0; fps.warm = 3; } }
}
renderer.setAnimationLoop((_, fr) => {
  const now = performance.now(), raw = (now - last) / 1000; last = now; const dt = Math.min(raw, .05);
  const h = renderer.xr.isPresenting ? (renderer.xr.getBaseLayer()?.textureHeight || renderer.xr.getBaseLayer()?.framebufferHeight || 2100) : innerHeight * renderer.getPixelRatio(); G.uPix.value = h * (renderer.xr.isPresenting ? .5 : .65);
  update(dt, fr); tickSky(fr); renderer.render(scene, camera); countFps(raw);
});
setLevel(0); window.__ring = { world, hands, mouse, stats, renderer, scene, camera, ring, G, look, update, fps, setLevel, sound, THREE, get drift() { return drift; }, set drift(v) { drift = v; }, get cube() { return cube; }, set sky(v) { showSky = v; } };
