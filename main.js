import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sound } from './audio.js?v=15';
import { PLANETS, createPlanets } from './planets.js?v=19';

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const V3 = THREE.Vector3, deg = THREE.MathUtils.degToRad, clamp = THREE.MathUtils.clamp, $ = id => document.getElementById(id);
const ui = Object.fromEntries(['recline', 'reclineVal', 'autoCal', 'comfort', 'frame', 'music', 'quality', 'enterVR'].map(k => [k, $(k)]));

// ---------- 基本 ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight); renderer.setClearColor(0, 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local'); document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, .05, 9000); scene.add(camera);
const rig = new THREE.Group(); scene.add(rig);                      // 躺姿：以頭為支點傾斜整個世界
const universe = new THREE.Group(); rig.add(universe);              // 轉向時旋轉它
const ring = new THREE.Group(); universe.add(ring);                 // 星環座標：y 是星環面法線
ring.rotation.set(deg(-9), 0, deg(9), 'ZXY');                       // 使用者浮在星環上方，地平線略低於視線
ring.updateMatrix();

// 使用者繞著土星轉：土星固定在左前方，改變的是太陽與星空的方向，還有腳下流過的冰岩
const SUN0 = new V3(.93, .36, .10).normalize(), SUN = SUN0.clone(), SAT_R = 1000, SAT = new V3(-1113, -60, -1781), ORBIT = 2100;
let here = PLANETS.find(p => p.id === new URLSearchParams(location.search).get('p')) || PLANETS.find(p => p.id === 'saturn');   // 目前所在的星球
const SLOW = 2 * Math.PI * ORBIT / 5400, FAST = 2 * Math.PI * ORBIT / 180;   // 慢速 90 分鐘繞一圈（和真實太空站一樣）；高速 3 分鐘一圈
const manager = new THREE.LoadingManager(), texL = new THREE.TextureLoader(manager);
const tex = (f, srgb, rep) => { const t = texL.load('assets/' + f); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
const iceTex = tex('ice.jpg', false, true), satTex = tex('saturn.jpg', true, false), ringTex = tex('ring.png', true, false); satTex.wrapS = THREE.RepeatWrapping;

const G = {   // 共用 uniform
  uSun: { value: SUN }, uSat: { value: SAT.clone().normalize() }, uIce: { value: iceTex }, uInv: { value: new THREE.Matrix4() },
  uTime: { value: 0 }, uTravel: { value: new V3() }, uLift: { value: 0 }, uGlow: { value: 1 }, uTh: { value: 0 }, uCalm: { value: 1 },
  uPC: { value: SAT.clone() }, uPR: { value: SAT_R }, uShow: { value: 1 }, uC1: { value: new V3() }, uC2: { value: new V3() }, uC3: { value: new V3() }, uSss: { value: new V3() }, uPl: { value: new V3() }, uHz: { value: new V3() }, uDustC: { value: new V3() }, uGloss: { value: 1 },
  uPix: { value: 1000 }
};
const OUT = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
// 土星投下的影子：0 = 在影子裡
const SHADE = `uniform vec3 uPC; uniform float uPR,uShow; float satShade(vec3 P, vec3 sun){ vec3 L=(P-uPC)/uPR; float t=dot(-L,sun); return t>0. ? smoothstep(.95,1.04,length(L+sun*t)) : 1.; }`;

// ---------- 不規則岩體外形（火衛一、火衛二） ----------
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
uniform mat4 uInv; uniform float uTime, uBox, uLift; uniform vec3 uTravel, uSun; varying float vSh;
${SHADE}
varying vec3 vP, vO, vN, vC; flat varying vec4 vQ; varying float vHi, vTint;
vec3 rot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
void main(){
  vec3 c = iPS.xyz; float s = iPS.w; vec4 q = iQ;
  vHi = iHi;
  vec3 p = c + rot(q, position*s); vP = p; vSh = satShade(c, uSun); vN = normal; vQ = q; vC = (uInv*vec4(cameraPosition,1.)).xyz;
  vO = position*(.22 + .42*sqrt(iPS.w)) + iPS.w*7.3;
  vTint = fract(iPS.w*37.17);
  gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
const ROCK_F = `
uniform vec3 uSun, uSat; uniform sampler2D uIce; uniform float uBump, uGlow, uGloss; uniform vec3 uC1, uC2, uC3, uSss, uPl, uHz, uDustC; varying float vSh;
varying vec3 vP, vO, vN, vC; flat varying vec4 vQ; varying float vHi, vTint;
vec3 rot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
void main(){
  vec3 on = normalize(vN), w = pow(abs(on), vec3(4.)); w /= w.x+w.y+w.z;
  vec3 a = texture2D(uIce, vO.yz).rgb, b = texture2D(uIce, vO.zx).rgb, c = texture2D(uIce, vO.xy).rgb;
  vec2 A=a.xy*2.-1., B=b.xy*2.-1., C=c.xy*2.-1.;
  vec3 n = rot(vQ, normalize(on + uBump*(w.x*vec3(0.,A.x,A.y) + w.y*vec3(B.y,0.,B.x) + w.z*vec3(C.x,C.y,0.))));
  float h = dot(w, vec3(a.b,b.b,c.b));
  vec3 V = normalize(vC - vP); float nl = dot(n,uSun), nv = max(dot(n,V),0.);
  float sh = vSh;
  vec3 alb = mix(uC1, uC2, smoothstep(.25,.78,h));
  alb *= mix(vec3(1.), uC3, smoothstep(.55,1.,vTint)*.75);
  float ao = .55+.45*smoothstep(.35,.65,h);
  float wrap = max((nl+.22)/1.22,0.);                      // 柔化明暗交界
  vec3 col = alb*vec3(1.05,.95,.80)*wrap*sh*1.12;
  col += uSss*pow(clamp(nl*.5+.5,0.,1.),2.5)*.75*sh*(1.-max(nl,0.));      // 冰的透光
  float back = pow(max(dot(-V,uSun),0.),4.); col += uDustC*back*pow(1.-nv,2.)*1.4*sh;
  vec3 H = normalize(uSun+V); float gl = smoothstep(.55,.8,h);
  col += vec3(1.,.97,.9)*(pow(max(dot(n,H),0.),60.)*(.25+1.5*gl))*step(0.,nl)*sh*uGloss;
  col += alb*ao*uPl*.30*uGlow*pow(clamp(dot(n,uSat)*.5+.5,0.,1.),2.);           // 土星反光
  col += alb*ao*uPl*.08*uGlow*clamp(.5-.5*n.y,0.,1.) + alb*vec3(.030,.040,.062)*(.6+.4*n.y); // 星環反光、星光
  col += vec3(1.,.80,.50)*vHi*(.05+1.0*pow(1.-nv,2.5));
  gl_FragColor = vec4(col,1.);
  ${OUT}
}`;
function rockMat(field, box, bump = .5) { return new THREE.ShaderMaterial({ defines: field ? { FIELD: 1 } : {}, uniforms: { ...G, uBox: { value: box || 1 }, uBump: { value: bump } }, vertexShader: ROCK_V, fragmentShader: ROCK_F }); }
function instanced(geo, n, dynamic) {
  const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.attributes.position = geo.attributes.position; g.attributes.normal = geo.attributes.normal;
  for (const [k, s] of [['iPS', 4], ['iQ', 4], ['iHi', 1]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); if (dynamic) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
  g.instanceCount = n; return g;
}

// ---------- 土星 ----------
const RP = `const float RI=1.236, RO=2.327; vec4 ringAt(sampler2D t, float r){ float u=(r-RI)/(RO-RI); return (u<0.||u>1.)?vec4(0.):texture2D(t,vec2(u,.5)); }`;
const saturn = new THREE.Mesh(new THREE.SphereGeometry(1, 112, 56), new THREE.ShaderMaterial({ uniforms: { ...G, map: { value: satTex }, rt: { value: ringTex } },
  vertexShader: `uniform mat4 uInv; varying vec3 vL,vC; varying vec2 vU; void main(){ vL=vec3(position.x,position.y*.902,position.z); vU=uv; vC=(uInv*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(vL,1.); }`,
  fragmentShader: `uniform vec3 uSun; uniform float uTh; uniform sampler2D map,rt; varying vec3 vL,vC; varying vec2 vU; ${RP}
  void main(){ vec3 n=normalize(vec3(vL.x,vL.y/(.902*.902),vL.z)), V=normalize(vC-(vL*${SAT_R}.+vec3(${SAT.x}.,${SAT.y}.,${SAT.z}.)));
    float nl=dot(n,uSun), nv=max(dot(n,V),0.); vec3 c=texture2D(map,vec2(vU.x+uTh,vU.y)).rgb;
    float t=-vL.y/uSun.y, sh=1.; if(t>0.){ vec3 q=vL+uSun*t; sh=1.-ringAt(rt,length(q.xz)).a*.85; }      // 星環投在土星上的影子
    float lit=smoothstep(-.06,.10,nl)*(.12+.88*max(nl,0.));
    vec3 col=c*lit*sh*1.02*mix(vec3(1.),vec3(1.,.78,.55),1.-smoothstep(0.,.35,nl));
    col*=mix(.55,1.,pow(nv,.45)); col+=vec3(.95,.78,.52)*pow(1.-nv,4.)*max(nl+.1,0.)*.35;
    col+=vec3(1.,.62,.28)*pow(1.-nv,7.)*pow(max(dot(-V,uSun),0.),6.)*.9*smoothstep(-.45,.0,nl);   // 逆光時大氣邊緣的金環
    col+=c*vec3(.9,.8,.65)*.018*smoothstep(.0,.5,abs(vL.y));                                             // 夜面的星環反光
    gl_FragColor=vec4(col,1.); ${OUT} }` }));
const sunObj = {}; saturn.position.copy(SAT); saturn.scale.setScalar(SAT_R); saturn.renderOrder = 3; ring.add(saturn);

const sheet = new THREE.Mesh(new THREE.RingGeometry(SAT_R * 1.236, SAT_R * 2.327, 256, 8).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...G, rt: { value: ringTex } }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
  vertexShader: `varying vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform vec3 uSun; uniform sampler2D rt; varying vec3 vL; ${RP}
  float h1(float n){ return fract(sin(n*12.9898)*43758.5453); } float n1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(h1(i),h1(i+1.),f)-.5; }
  void main(){ float r=length(vL.xz)/${SAT_R}.; vec4 c=ringAt(rt,r); vec3 P=vL+vec3(${SAT.x}.,${SAT.y}.,${SAT.z}.); float d=length(P);
    float fw=fwidth(r), k=0., A=.5; for(float q=180.;q<9000.;q*=2.6){ k+=A*n1(r*q+q)*(1.-smoothstep(.25,.8,fw*q)); A*=.72; }   // 近看才分得出的細環，只沿半徑方向變化
    float a=c.a*clamp(1.+k*.55,0.,1.25);
    float t=dot(-vL,uSun); float s=length(vL+uSun*t); float sh=t>0.?smoothstep(${SAT_R * .93}.,${SAT_R * .99}.,s):1.;   // 土星投在星環上的影子
    gl_FragColor=vec4(c.rgb*vec3(1.08,1.,.89)*1.45*(sh*.97+.03)*(1.+k*.42),min(a,1.)); ${OUT} }` }));
sheet.position.copy(SAT); sheet.renderOrder = 5; sheet.frustumCulled = false; ring.add(sheet);

// ---------- 其他八顆星球、衛星、太空站、近處的大岩體 ----------
const planets = createPlanets({ renderer, G, OUT, ring, saturnMap: satTex });
const station = (() => {   // 地球：遠處同軌道的太空站（簡化模型）
  const g = new THREE.Group(), M = c => new THREE.MeshLambertMaterial({ color: c }), white = M(0xd9dcdf), gold = M(0xb07c3a), blue = M(0x26345c), box = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); }, cyl = (r, l, x, y, z, ax) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, 20), white); if (ax === 'z') o.rotation.x = Math.PI / 2; if (ax === 'x') o.rotation.z = Math.PI / 2; o.position.set(x, y, z); g.add(o); };
  box(66, 1.4, 1.4, 0, 1.8, 0, white); for (const x of [-31, -23, 23, 31]) for (const s of [-1, 1]) { box(5.4, .12, 15, x, 1.8, s * 9.4, blue); box(.35, .3, 16, x, 1.8, s * 9, gold); } for (const x of [-9, 9]) box(3.2, 7.5, .15, x, -2.4, -1.2, white);
  cyl(2.1, 13, 0, -.8, 3, 'z'); cyl(2.1, 9, 0, -.8, -9, 'z'); cyl(2, 11, 0, -.8, 11, 'z'); cyl(2, 8, 5.4, -.8, 9, 'x'); cyl(2, 9, -5.8, -.8, 9, 'x'); cyl(1.4, 6, 0, -4.2, 1, 'y'); const l = new THREE.DirectionalLight(0xfff4e0, 3.2), a = new THREE.HemisphereLight(0xdfe6f2, 0x9fb2d0, .9); ring.add(l, l.target, a); g.userData = { l, a }; g.position.set(255, 62, -470); g.rotation.set(.35, .7, .12); g.traverse(o => o.frustumCulled = false); ring.add(g); return g;
})();
const crag = [0, 1].map(k => { const m = new THREE.Mesh(instanced(rockGeo(16, 700 + k * 9), 1, true), rockMat(false, 1, .22)); m.frustumCulled = false; m.renderOrder = 1; ring.add(m); return m; });   // 火星：火衛一、火衛二
function dress(p) {   // 換上某顆星球的物件、顏色與光
  here = p; const id = p.id; for (const [u, k] of [['uC1', 'c1'], ['uC2', 'c2'], ['uC3', 'c3'], ['uSss', 'sss'], ['uPl', 'pl'], ['uHz', 'hz'], ['uDustC', 'dust']]) if (p[k]) G[u].value.copy(p[k]);
  G.uGloss.value = p.gloss ?? 1; G.uPC.value.copy(p.C); G.uSat.value.copy(p.C).normalize(); theta = p.th0 || 0;
  station.visible = !!p.station; crag.forEach(m => m.visible = !!p.rocks); sunObj.u.uD.value = Math.max(.11, p.sun); sunObj.u.uK.value = p.glare; planets.load(p); setLevel(level); $('where').textContent = p.name; $('fact').textContent = p.fact; document.querySelectorAll('#planets button').forEach(b => b.classList.toggle('on', b.dataset.p === id));
}

// ---------- 太陽：圓面照真實視角大小，外圍是平滑的眩光 ----------
sunObj.u = { uD: { value: .53 }, uK: { value: 1 }, uA: { value: 1 }, uG: { value: 1 } };
sunObj.s = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: sunObj.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec2 vQ; void main(){ vQ=position.xy; vec4 mv=modelViewMatrix*vec4(0.,0.,0.,1.); mv.xy+=position.xy*2331.; gl_Position=projectionMatrix*mv; }',
  fragmentShader: 'uniform float uD,uK,uA,uG; varying vec2 vQ; void main(){ float l=length(vQ), a=l*25., e=max(0.,a-uD*.5); float disc=smoothstep(uD*.5+.04,uD*.5-.04,a), g=uK*(.16/(e*e*3.+.14)+.10*exp(-e*.55)+.022*exp(-e*.16))*(1.-smoothstep(.55,1.,l)); gl_FragColor=vec4((vec3(1.)*disc*1.5+mix(vec3(1.,.93,.82),vec3(1.),exp(-e))*g*uG)*uA,1.); }' }));
sunObj.s.frustumCulled = false; sunObj.s.renderOrder = 4; ring.add(sunObj.s);

// ---------- 遠方星空：一般天空球（備援）＋ WebXR 立方體圖層 ----------
const skyQ = new THREE.Quaternion(); { const ra = deg(266.4), de = deg(-29), gc = new V3(Math.cos(de) * Math.cos(ra), Math.sin(de), -Math.cos(de) * Math.sin(ra)); skyQ.setFromUnitVectors(gc, new V3(.42, .52, -.74).normalize()); }
const FACES = ['px', 'nx', 'py', 'ny', 'pz', 'nz'], skyImgs = [], cubeTex = new THREE.CubeTexture([], undefined, undefined, undefined, THREE.LinearFilter, THREE.LinearMipmapLinearFilter);
const skyReady = Promise.all(FACES.map((f, i) => fetch(`assets/sky_${f}.jpg`).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(b => createImageBitmap(b)).then(b => { const c = document.createElement('canvas'); c.width = c.height = b.width; const g = c.getContext('2d'); g.filter = 'brightness(.82) contrast(1.16)'; g.drawImage(b, 0, 0); b.close(); return createImageBitmap(c); }).then(b => skyImgs[i] = b))).then(() => { cubeTex.images = skyImgs; cubeTex.needsUpdate = true; }).catch(e => console.error('星空載入失敗', e));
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
  return { m, draw(lines, size) { const g = c.getContext('2d'); g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(8,11,15,.8)'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 28); g.fill(); g.fillStyle = '#f0e6d6'; const F = s => g.font = `600 ${s}px "Noto Sans TC","Microsoft JhengHei",sans-serif`; F(size); F(Math.floor(size * Math.min(1, (w - 70) / Math.max(...lines.map(l => g.measureText(l).width))))); g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((l, i) => g.fillText(l, w / 2, h * (i + .5) / lines.length + 3)); t.needsUpdate = true; } }; }
const toast = panel(1024, 150, .52, .076), stat = panel(900, 260, .36, .104), info = panel(1024, 230, .52, .117); info.m.position.set(0, .10, -1); toast.m.position.set(0, -.06, -1); stat.m.position.set(0, -.27, -1); let toastEnd = 0, infoEnd = 0;
function tell(p) { info.draw([p.name, p.fact], 62); info.m.visible = true; infoEnd = performance.now() + 6500; }
function say(s, sec = 2.2) { toast.draw([s], 58); toast.m.visible = true; toastEnd = performance.now() + sec * 1000; }

// ---------- 畫質：先減遠方，再減中距離，最後才降邊緣解析度 ----------
let level = 0; const LV = [[1, 1, .25], [.65, .8, .5], [.35, .5, .9]];
function setLevel(l) { level = l; const [, , fov] = LV[l]; if (renderer.xr.isPresenting) renderer.xr.setFoveation(fov); }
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
  constructor(id) { this.id = id; this.p = new V3(); this.d = new V3(0, 0, -1); this.q = new THREE.Quaternion(); this.pv = new V3(); this.lp = null; this.i = -1; this.hover = -1; this.dist = 0; this.rel = new THREE.Quaternion(); this.lq = new THREE.Quaternion(); this.trig = false; this.pull = false; this.on = false; this.src = null; this.ray = null; this.pullHum = 0; this.orb = 0; this.mini = this.carry = -1; }
  grab() { this.trig = true; if (this.orb) { BTN[this.orb - 1].act(); this.buzz(.5, 60); return; } if (this.mini >= 0) { this.carry = this.mini; this.carryT = 0; this.carryR = null; this.buzz(.4, 40); return; } }
  drop() { this.trig = false; if (this.carry >= 0) { const c = this.carry; this.carry = -1; if (this === mouse) goTo(PLANETS[c]); else say('抓住小星球，往自己拉近就出發', 3); } }
  buzz(v, ms) { this.src?.gamepad?.hapticActuators?.[0]?.pulse?.(clamp(v, 0, 1), ms); }
}
const hands = [new Hand(0), new Hand(1), new Hand(2)], mouse = hands[2];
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
cv.addEventListener('pointerdown', e => { sound.start(ui.music.checked); setPtr(e); cv.setPointerCapture(e.pointerId); aimMouse(); pickFor(mouse); if (mouse.orb || mouse.mini >= 0) mouse.grab(); else dragging = { x: e.clientX, y: e.clientY }; });
cv.addEventListener('pointermove', e => { setPtr(e); if (dragging) { look.yaw += (e.clientX - dragging.x) * .003; look.pitch = clamp(look.pitch + (e.clientY - dragging.y) * .003, -1.5, 1.5); dragging = { x: e.clientX, y: e.clientY }; } });
const up = () => { mouse.drop(); dragging = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => ptrIn = false);
addEventListener('keydown', e => { if (/SELECT|INPUT/.test(e.target.tagName) && e.target.type !== 'checkbox') return; if (e.repeat) return; keys.add(e.code); if (e.code === 'KeyP') toggleDock(); if (/^Digit[1-9]$/.test(e.code)) goTo(PLANETS[+e.code[5] - 1]); if (e.code === 'KeyR') recenter(); if (e.code === 'Space') { e.preventDefault(); setGear(!fast); } if (e.code === 'KeyW') setGear(true); if (e.code === 'KeyS') setGear(false); if (e.code === 'KeyF') toggleStat(); if (e.code === 'KeyG') { showSky = !showSky; say(showSky ? '背景圖：開' : '背景圖：關'); } if (e.code === 'KeyH') toggleFrame(); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); up(); });
function toggleStat() { stat.m.visible = !stat.m.visible; } function toggleFrame() { ui.frame.checked = !ui.frame.checked; frame.visible = ui.frame.checked; }
function aimMouse() { rc.setFromCamera(ptr, camera); mouse.p.copy(rc.ray.origin).applyMatrix4(G.uInv.value); mouse.d.copy(rc.ray.direction).transformDirection(G.uInv.value); camera.getWorldQuaternion(mouse.q).premultiply(ringQInv); }
const pickFor = h => {
  h.orb = 0; h.mini = -1; if (h.carry >= 0) return; let best = .062;
  { const near = o => { o.getWorldPosition(T2).applyMatrix4(G.uInv.value).sub(h.p); return T2.length() < .07 ? 0 : T2.angleTo(h.d); };
    BTN.forEach((b, i) => { const a = near(b.o); if (a < best) { best = a; h.orb = i + 1; } }); if (dockOn) planets.minis.forEach((m, i) => { const a = near(m); if (a < best) { best = a; h.orb = 0; h.mini = i; } }); }
};

// ---------- 慢速／高速 ----------
let trip = null, tripA = 0, zoom = 1, fast = false, gear = 0, speed = SLOW, theta = 0, shade = 1;
function setGear(f) { if (f === fast || trip) return; fast = f; say(f ? `高速：繞著${here.name}飛行` : '慢速：靜靜漂浮'); drawGear(); }
// 膝前的速度球：指著它扣扳機、捏合或點一下就切換
const orb = new THREE.Mesh(new THREE.TorusGeometry(.021, .0022, 10, 48), new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: .75, depthWrite: false, toneMapped: false })); orb.position.set(.13, -.44, -.77); orb.rotation.x = -.45; orb.renderOrder = 10; rig.add(orb);
const orbTex = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 96; return new THREE.CanvasTexture(c); })(), orbLab = new THREE.Mesh(new THREE.PlaneGeometry(.24, .045), new THREE.MeshBasicMaterial({ map: orbTex, transparent: true, depthWrite: false, toneMapped: false })); orbLab.position.set(0, -.055, 0); orbLab.renderOrder = 10; orb.add(orbLab);
const orbDot = new THREE.Mesh(new THREE.SphereGeometry(.0085, 16, 12), orb.material); orbDot.renderOrder = 10; orb.add(orbDot);
function drawGear() { const g = orbTex.image.getContext('2d'); g.clearRect(0, 0, 512, 96); g.font = '600 46px "Noto Sans TC","Microsoft JhengHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f3dcbc'; g.fillText(fast ? '高速 · 點我放慢' : '慢速 · 點我加速', 256, 50); orbTex.colorSpace = THREE.SRGBColorSpace; orbTex.needsUpdate = true; orb.material.color.set(fast ? 0x9fd0ff : 0xffc98a); $('gear').textContent = fast ? '切換成慢速漂浮' : '切換成高速飛行'; }
drawGear(); $('gear').onclick = e => { sound.start(ui.music.checked); setGear(!fast); e.currentTarget.blur(); };
// 選星球的按鈕：小星球加一圈環
const pick = new THREE.Mesh(new THREE.SphereGeometry(.013, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: .75, depthWrite: false, toneMapped: false })); { const t = new THREE.Mesh(new THREE.TorusGeometry(.022, .0016, 8, 40).rotateX(1.25), pick.material); t.renderOrder = 10; pick.add(t); } pick.position.set(-.13, -.44, -.77); pick.rotation.x = -.45; pick.renderOrder = 10; rig.add(pick);
const pickLab = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d'); g.font = '600 46px "Noto Sans TC","Microsoft JhengHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f3dcbc'; g.fillText('選星球', 256, 50); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(orbLab.geometry, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); m.position.set(0, -.055, 0); m.renderOrder = 10; pick.add(m); return m; })();
const BTN = [{ o: orb, act: () => setGear(!fast) }, { o: pick, act: () => toggleDock() }];

// ---------- 小星球選單：抓住一顆、往自己拉近就出發 ----------
let dockOn = false, dockA = 0; const DR = .042, slots = planets.minis.map((_, i) => { const a = (i - 4) * .165; return new V3(Math.sin(a) * .86, -.22 - .02 * Math.cos((i - 4) * .6), -Math.cos(a) * .86); });
const dockLab = planets.minis.map((g, i) => { const c = document.createElement('canvas'); c.width = 256; c.height = 72; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(.105, .0295), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); m.renderOrder = 11; const x = c.getContext('2d'); x.font = '600 42px "Noto Sans TC","Microsoft JhengHei",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(8,10,16,.62)'; x.beginPath(); x.roundRect(38, 6, 180, 60, 30); x.fill(); x.fillStyle = '#f6e7cf'; x.fillText(PLANETS[i].name, 128, 38); g.position.copy(slots[i]); m.position.copy(slots[i]).add(T1.set(0, -.072, 0)); m.lookAt(0, m.position.y, 0); rig.add(g, m); return m; });
function toggleDock(v = !dockOn) { if (trip) return; dockOn = v; if (v) say('抓住小星球，往自己拉近就出發', 3.5); }
function tickDock(dt) {
  dockA += ((dockOn ? 1 : 0) - dockA) * (1 - Math.exp(-dt * 7)); const show = dockA > .01;
  planets.minis.forEach((g, i) => {
    g.visible = dockLab[i].visible = show; if (!show) { g.position.copy(slots[i]); return; } const h = hands.find(h => h.carry === i), hot = h || hands.some(h => h.mini === i), u = g.userData.ball.material.uniforms, me = PLANETS[i] === here;
    if (h) { h.carryT += dt; camera.getWorldPosition(T1).applyMatrix4(G.uInv.value); const d = T1.distanceTo(h.p); h.carryR ??= d; T2.copy(h.d).multiplyScalar(h === mouse ? .8 : .15).add(h.p).applyMatrix4(ring.matrixWorld); rig.worldToLocal(T2); if (h !== mouse && h.carryT > .15 && (h.carryR - d > .07)) { h.carry = -1; h.buzz(.7, 120); goTo(PLANETS[i]); } } else T2.copy(slots[i]);
    g.position.lerp(T2, 1 - Math.exp(-dt * (h ? 14 : 6))); g.rotation.y += dt * (hot ? .9 : .25); g.scale.setScalar(DR * dockA * (g.userData.s = (g.userData.s || 1) + ((hot ? 1.3 : 1) - (g.userData.s || 1)) * (1 - Math.exp(-dt * 10)))); u.uA.value = dockA * (me ? .45 : 1); u.uHi.value += ((hot ? 1 : 0) - u.uHi.value) * (1 - Math.exp(-dt * 10)); if (g.userData.ring) g.userData.ring.material.opacity = u.uA.value; dockLab[i].material.opacity = dockA * (me ? .5 : hot ? 1 : .8);
  });
}

// ---------- 星際航行：原本的星球遠去 → 星光從兩側流過 → 新星球由小變大 ----------
const streaks = (() => { const n = 180, R = rng(21), p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = R() * 6.28, r = 16 + 46 * Math.sqrt(R()), z = R() * 300; for (const k of [0, 1]) { p.set([Math.cos(a) * r, Math.sin(a) * r, z], (i * 2 + k) * 3); e[i * 2 + k] = k; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1)); const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: { uW: { value: 0 }, uS: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float e; uniform float uW,uS; varying float vA; void main(){ vec3 p=position; float z=mod(p.z+uW,300.)-150.; vA=uS*(1.-abs(z)/150.)*(1.-e*.9); p.z=z-e*(2.+16.*uS); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }', fragmentShader: 'varying float vA; void main(){ gl_FragColor=vec4(vec3(.72,.84,1.)*vA,1.); }' })); m.frustumCulled = false; m.visible = false; m.renderOrder = 8; ring.add(m); return m; })();
function goTo(p) { if (trip) return; if (p === here) { say('你就在' + p.name); return; } if (fast) { fast = false; drawGear(); } dockOn = false; trip = { to: p, t: 0, s: 0 }; say('前往' + p.name, 3); streaks.quaternion.setFromUnitVectors(T1.set(0, 0, -1), here.T); }
function tickTrip(dt) {
  const ez = x => x * x * (3 - 2 * x); planets.tickBake();
  if (trip) { trip.t += dt; trip.s += dt;
    if (trip.st === undefined) { zoom = Math.pow(1 - ez(Math.min(1, trip.s / 2.2)), 2); tripA = ez(Math.min(1, trip.s / 1.6)); if (trip.s >= 2.2) { skyB.premultiply(Q1.setFromAxisAngle(here.A, -theta)); dress(trip.to); skyB.premultiply(Q1.setFromAxisAngle(here.A, theta)); trip.st = 1; trip.s = 0; } }
    else if (trip.st === 1) { zoom = 0; tripA = 1; if (trip.s > 1.4 && !planets.busy()) { trip.st = 2; trip.s = 0; } }
    else { const x = Math.min(1, trip.s / 3); zoom = 1 - Math.pow(1 - x, 3); tripA = 1 - ez(Math.min(1, trip.s / 2)); if (x >= 1) { tell(here); trip = null; tripA = 0; zoom = 1; } }
  } else if (planets.busy()) zoom = 0; else zoom += (1 - zoom) * (1 - Math.exp(-dt * 3));
  const u = streaks.material.uniforms; streaks.visible = tripA > .01; u.uS.value = tripA * (ui.comfort.checked ? .35 : .6); u.uW.value += dt * tripA * (ui.comfort.checked ? 45 : 80);
}
const skyB = new THREE.Quaternion();
const ringQ = ring.quaternion, ringQi = ringQ.clone().invert();
function travel(dt) {
  gear = clamp(gear + (fast ? 1 : -1) * dt / (ui.comfort.checked ? 9 : 5), 0, 1); const e = gear * gear * (3 - 2 * gear);
  speed = SLOW * Math.pow(FAST / SLOW, e); tickTrip(dt); tickDock(dt); G.uTravel.value.addScaledVector(here.T, speed * dt); G.uLift.value = 34 * e; G.uCalm.value = 1 - e;
  theta += dt * (speed / ORBIT + (shade < .5 ? deg(1) * (1 - e) : 0));                       // 慢速時若停在土星影子裡，光線會自己慢慢回來
  SUN.copy(SUN0).applyAxisAngle(here.A, -theta); sunObj.s.position.copy(SUN).multiplyScalar(5000); sunObj.u.uA.value = 1 - tripA; G.uShow.value = zoom * zoom; G.uPR.value = Math.max(1, here.R * zoom); G.uTh.value = theta / 6.2832;
  sky.quaternion.copy(ringQ).multiply(Q1.setFromAxisAngle(here.A, -theta)).multiply(skyB).multiply(ringQi).multiply(skyQ);
  saturn.position.y = sheet.position.y = SAT.y - G.uLift.value;
  const isSat = here.id === 'saturn'; saturn.visible = sheet.visible = isSat && zoom > .002; saturn.scale.setScalar(SAT_R * Math.max(zoom, .001)); sheet.scale.setScalar(Math.max(zoom, .001)); planets.update(theta, zoom, G.uLift.value);
  if (here.rocks) here.rocks.forEach((r, i) => { const a = crag[i].geometry.attributes, h = G.uTime.value * r.w; a.iPS.array.set([r.p[0], r.p[1] - G.uLift.value, r.p[2], r.s * zoom]); a.iQ.array.set([Math.sin(h) * .3, Math.sin(h) * .95, 0, Math.cos(h)]); a.iPS.needsUpdate = a.iQ.needsUpdate = true; });
  if (here.station) { station.scale.setScalar(Math.max(.001, zoom)); station.userData.l.position.copy(SUN); station.userData.l.intensity = 3.2 * shade; station.rotation.z = .12 + .05 * Math.sin(G.uTime.value * .05); }
  T1.copy(here.C).multiplyScalar(-1 / G.uPR.value); const t = -T1.dot(SUN); shade = t > 0 ? THREE.MathUtils.smoothstep(T1.addScaledVector(SUN, t).length(), .95, 1.04) : 1; sunObj.u.uG.value += (shade - sunObj.u.uG.value) * (1 - Math.exp(-dt * 6));
  G.uGlow.value = .12 + .88 * THREE.MathUtils.smoothstep(-G.uSat.value.dot(SUN), -.8, .7);    // 土星朝向我們的那面有多亮
  renderer.toneMappingExposure += (1.05 + .75 * (1 - shade) - renderer.toneMappingExposure) * (1 - Math.exp(-dt * .8));
  orb.scale.setScalar(1 + .10 * Math.sin(G.uTime.value * 1.3) + (hands.some(h => h.orb === 1) ? .35 : 0)); sound.speed(Math.max(e, tripA));
  [orbLab, pickLab].forEach((l, i) => { const show = hands.some(h => h.orb === i + 1) || G.uTime.value < 25 ? 1 : 0; l.material.opacity += (show - l.material.opacity) * (1 - Math.exp(-dt * 4)); const o = BTN[i].o.material; o.opacity += ((show || dockOn ? .75 : .16) - o.opacity) * (1 - Math.exp(-dt * 3)); });   // 沒指著時淡到幾乎看不見 pick.scale.setScalar(hands.some(h => h.orb === 2) ? 1.35 : 1); pick.children[0].rotation.y += dt * .4; orbDot.scale.setScalar(.5 + 1.1 * gear);
}

const ringQInv = new THREE.Quaternion(), prev = {}; let shipYaw = 0, shipPitch = 0, bothPinch = 0;
function updateHands(dt, fr) {
  const inXR = renderer.xr.isPresenting;
  for (const h of hands) {
    if (h === mouse) { h.on = !inXR; if (inXR) continue; aimMouse(); }
    else { if (!h.on || !inXR) { h.on = h.on && inXR; continue; } bareHand(h, fr); h.obj.updateWorldMatrix(true, false); M4b.multiplyMatrices(G.uInv.value, h.obj.matrixWorld).decompose(h.p, h.q, S1); h.d.set(0, 0, -1).applyQuaternion(h.q); }
    if (h.lp) h.pv.lerp(T1.copy(h.p).sub(h.lp).divideScalar(Math.max(dt, .004)), .5); else h.pv.set(0, 0, 0); h.lp = (h.lp || new V3()).copy(h.p);
    const was = h.orb * 10 + h.mini; if (h === mouse && (!ptrIn || dragging)) { h.orb = 0; h.mini = -1; } else pickFor(h);
    if ((h.orb || h.mini >= 0) && was !== h.orb * 10 + h.mini) h.buzz(.08, 12);
    if (h.ray) { h.ray.scale.z = 1.2; h.ray.material.opacity = dockOn || h.orb ? .9 : .14; }
  }
  const empty = hands.slice(0, 2).every(h => h.on && h.src?.hand && h.trig && !h.orb && h.carry < 0 && h.mini < 0); bothPinch = empty ? bothPinch + dt : 0; if (bothPinch > 1.5) { bothPinch = -99; recenter(); }
}
const dz = v => Math.abs(v) < .15 ? 0 : (v - Math.sign(v) * .15) / .85;
function readSticks(dt) {
  let yaw = 0, pit = 0, thr = 0; const s = renderer.xr.getSession();
  if (s) for (const src of s.inputSources) { const g = src.gamepad; if (!g || src.hand) continue; const x = dz(g.axes[2] ?? 0), y = dz(g.axes[3] ?? 0), h = src.handedness;
    if (h === 'right') thr -= y; else { yaw += x; pit -= y; }
    for (const [b, f] of [[3, h === 'right' ? toggleStat : toggleFrame], [4, recenter], [5, toggleDock]]) { const d = !!g.buttons[b]?.pressed; if (d && !prev[h + b]) f(undefined); prev[h + b] = d; } }
  yaw += keys.has('KeyD') - keys.has('KeyA'); pit += keys.has('KeyQ') - keys.has('KeyZ'); if (thr > .5) setGear(true); else if (thr < -.5) setGear(false);
  const c = ui.comfort.checked, k = c ? .22 : .5; shipYaw -= clamp(yaw, -1, 1) * k * dt; shipPitch = clamp(shipPitch + clamp(pit, -1, 1) * k * dt, -1.2, 1.2);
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
const fps = { n: 0, t: 0, now: 0, min: 0, worst: 0, low: 0, warm: 4 }; let last = performance.now();
function update(dt, fr) {
  const now = performance.now(); G.uTime.value += dt;
  if (calAt) { if (now > calAt) { calAt = 0; recenter(); } else { const c = Math.ceil((calAt - now) / 1000); if (c !== lastCount) { lastCount = c; say(`放鬆，看向舒服的方向…${c}`, 1.2); } } }
  readSticks(dt); universe.quaternion.setFromEuler(new THREE.Euler(shipPitch, shipYaw, 0, 'YXZ')).invert();
  if (!renderer.xr.isPresenting) camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
  scene.updateMatrixWorld(); G.uInv.value.copy(ring.matrixWorld).invert(); ring.getWorldQuaternion(ringQInv).invert();
  travel(dt);
  updateHands(dt, fr);
  if (sound.ctx) { sound.tick(); sound.listener(camera.matrixWorld); }
  if (now > toastEnd) toast.m.visible = false; if (now > infoEnd) info.m.visible = false;
}
function countFps(dt) {
  fps.n++; fps.t += dt; fps.worst = Math.max(fps.worst, dt); if (fps.t < 1) return; fps.now = fps.n / fps.t; fps.min = 1 / fps.worst; fps.n = fps.t = fps.worst = 0; if (fps.warm > 0) fps.warm--;
  if (stat.m.visible) stat.draw([`${fps.now.toFixed(0)} 格／秒（最慢一格 ${fps.min.toFixed(0)}）`, `畫質 ${['高', '中', '低'][level]} · 三角形 ${(renderer.info.render.triangles / 1000).toFixed(0)}K`, `背景 ${cube?.drawn ? '系統圖層' : '天空球'} · 時速 ${(speed * 3.6).toFixed(0)} 公里`], 46);
  if (xr && ui.quality.value === 'auto' && fps.warm <= 0) { fps.low = fps.now < 68 ? fps.low + 1 : 0; if (fps.low >= 3 && level < 2) { setLevel(level + 1); fps.low = 0; fps.warm = 3; } }
}
renderer.setAnimationLoop((_, fr) => {
  const now = performance.now(), raw = (now - last) / 1000; last = now; const dt = Math.min(raw, .05);
  const h = renderer.xr.isPresenting ? (renderer.xr.getBaseLayer()?.textureHeight || renderer.xr.getBaseLayer()?.framebufferHeight || 2100) : innerHeight * renderer.getPixelRatio(); G.uPix.value = h * (renderer.xr.isPresenting ? .5 : .65);
  update(dt, fr); tickSky(fr); renderer.render(scene, camera); countFps(raw);
});
dress(here); $('planets').append(...PLANETS.map(p => { const b = document.createElement('button'); b.textContent = p.name; b.dataset.p = p.id; b.className = p === here ? 'on' : ''; b.onclick = () => { sound.start(ui.music.checked); goTo(p); b.blur(); }; return b; }));
window.__ring = { PLANETS, planets, goTo, toggleDock, get here() { return here; }, get trip() { return trip; }, get zoom() { return zoom; }, get dockOn() { return dockOn; }, BTN, hands, mouse, renderer, scene, camera, ring, G, look, update, fps, setLevel, sound, THREE, setGear, get speed() { return speed; }, get theta() { return theta; }, set theta(v) { theta = v; }, get shade() { return shade; }, set gear(v) { gear = v; }, get cube() { return cube; }, set sky(v) { showSky = v; } };
