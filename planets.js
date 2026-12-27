// 九大行星＋月球。水星、金星、地球、月球、火星、木星用真實星球圖（Solar System Scope，CC BY 4.0），切成小塊分批載入；
// 天王星、海王星、冥王星與其他衛星由程式繪製。圖載不到時，也會退回程式繪製。
import * as THREE from 'three';
const V3 = THREE.Vector3, rad = Math.PI / 180, col = (r, g, b) => new V3(r, g, b);

// az：在正前方偏左幾度；el：仰角；R：半徑（使用者距球心固定 2100）；face：一開始面向你的 [緯度, 經度]
// 衛星 deg、太陽 sun：從這個距離看過去的真實視角大小（度），圓面最小 0.11 度以免看不到
// air／warm：有沒有大氣、晨昏線泛不泛紅；沒有大氣的星球明暗交界是銳利的灰黑
export const PLANETS = [
  { id: 'mercury', name: '水星', fact: '離太陽最近，幾乎沒有大氣可以保溫', az: 26, el: -14, R: 1000, face: [5, 40], th0: -.75, bump: 2.6, img: 8192, relief: .9, sun: 1.38, glare: 1.5 },
  { id: 'venus', name: '金星', fact: '整顆被硫酸雲包住，地表約攝氏 465 度', az: 8, el: -37, R: 1440, face: [0, 0], bump: 0, img: 4096, sun: .74, glare: 1.2, air: 1, warm: .35, atm: col(.26, .23, .18), shell: .016 },
  { id: 'earth', name: '地球', fact: '你的家：太空站大約 90 分鐘就繞它一圈', az: 6, el: -35, R: 1400, face: [14, 116], th0: -.50, bump: 0, night: 1, img: 8192, sun: .53, glare: 1, air: 1, warm: 1, atm: col(.20, .42, .82), shell: .018, station: true,
    moons: [{ kind: 'luna', deg: .52, az: 28, el: 25, d: 4200 }] },
  { id: 'moon', name: '月球', fact: '永遠用同一面朝向地球，繞到背面時會看見地球落下又升起', az: 27, el: -14, R: 1040, face: [4, 26], th0: -.35, bump: 2.2, img: 8192, relief: .20, sun: .53, glare: 1,
    moons: [{ kind: 'earth', deg: 1.9, sky: true, d: 4200 }] },
  { id: 'mars', name: '火星', fact: '紅色來自岩石裡的氧化鐵，也就是鐵鏽', az: 20, el: -24, R: 1230, face: [-16, -66], bump: 2.4, img: 8192, relief: .75, sun: .35, glare: .85, air: .35, warm: 0, atm: col(.26, .22, .20), shell: .008,
    c1: col(.13, .12, .11), c2: col(.27, .24, .21), c3: col(.9, .85, .8), sss: col(0, 0, 0), pl: col(1, .62, .42), hz: col(0, 0, 0), gloss: 0, dust: col(.3, .3, .3),
    rocks: [{ p: [330, 170, -560], s: 2.1, w: .01 }, { p: [900, 420, -900], s: .7, w: -.008 }] },
  { id: 'jupiter', name: '木星', fact: '太陽系最大的行星，大紅斑是比地球還大的風暴', az: 30, el: -5, R: 1430, face: [-16, -56], th0: .4, bump: 0, img: 4096, sun: .10, glare: .6, air: 1, warm: .15, atm: col(.10, .09, .08),
    moons: [{ kind: 'io', deg: .66, az: 21, el: 12, d: 3000 }, { kind: 'europa', deg: .32, az: 29, el: 15, d: 3600 }, { kind: 'ganymede', deg: .31, az: 39, el: 19, d: 4200 }, { kind: 'callisto', deg: .20, az: 53, el: 24, d: 4800 }] },
  { id: 'saturn', name: '土星', fact: '星環主要是水冰，小的像沙，大的像房子', az: 32, el: -1.64, R: 1000, sun: .056, glare: .5, sea: true,
    c1: col(.46, .42, .37), c2: col(.80, .75, .67), c3: col(.88, .80, .70), sss: col(.05, .05, .05), pl: col(1, .84, .62), hz: col(.44, .40, .34), gloss: .35, dust: col(.8, .8, .8) },
  { id: 'uranus', name: '天王星', fact: '幾乎躺著自轉，所以星環看起來是直立的', az: 27, el: 3, R: 960, face: [48, 0], roll: 72, th0: .35, bump: 0, sun: .028, glare: .4, air: 1, warm: 0, ring: 'uranus', atm: col(.14, .20, .20), shell: .008,
    moons: [{ kind: 'europa', deg: .49, az: 27, el: 20, d: 3000 }] },
  { id: 'neptune', name: '海王星', fact: '真實顏色和天王星很像，只稍微藍一點', az: 28, el: -6, R: 800, face: [-30, -28], roll: 24, th0: .4, bump: 0, sun: .018, glare: .34, air: 1, warm: 0, ring: 'neptune', atm: col(.12, .19, .24), shell: .008,
    moons: [{ kind: 'triton', deg: .53, az: 28, el: 19, d: 3000 }] },
  { id: 'pluto', name: '冥王星', fact: '2006 年改列矮行星，心形平原是一大片氮冰', az: 25, el: -10, R: 860, face: [6, 180], th0: .35, bump: 2.0, sun: .013, glare: .3, air: .1, warm: 0, atm: col(.07, .10, .16), shell: .014,
    moons: [{ kind: 'charon', deg: 4.2, az: 24, el: 13, d: 3200 }] },
];
for (const p of PLANETS) {
  const a = p.az * rad, e = p.el * rad; p.C = p.id === 'saturn' ? new V3(-1113, -60, -1781) : new V3(-Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).multiplyScalar(2100);
  p.T = new V3(-p.C.z, 0, p.C.x).normalize(); p.A = p.T.clone().cross(p.C).normalize();   // 飛行方向、公轉軸
  p.Cv = p.C.clone(); p.far = [Math.min(p.az, 9), p.id === 'saturn' ? 3 : 4];   // 拉遠時，星球慢慢移到視野中央
  for (const m of p.moons || []) { if (m.sky) { m.r = m.d * Math.tan(m.deg * rad / 2); continue; } const x = m.az * rad, y = m.el * rad; m.dir = [Math.sin(x) * Math.cos(y), Math.sin(y), -Math.cos(x) * Math.cos(y)]; m.r = m.d * Math.tan(m.deg * rad / 2); }
  p.air ??= 0; p.warm ??= 0; p.atm ??= col(0, 0, 0); p.shell ??= 0;
}

// ---------- 地球的陸地輪廓與城市（手工描的簡化經緯度） ----------
const LAND = ['-168,66 -156,71 -141,70 -128,70 -115,68 -108,68 -95,68 -94,72 -85,70 -81,67 -87,64 -94,61 -94,58 -88,56.5 -82,55 -80,51.5 -79,54.5 -77,57 -78,62 -73,62 -69,59 -64,60 -61,56 -56,52.5 -60,50 -66,50 -70,47.5 -65,48.5 -64,46 -61,46 -65,43.5 -70,43.5 -70,41.5 -74,40.5 -75.5,37 -76,35 -81,31.5 -80,27 -80.5,25.2 -82.5,28 -84,30 -89.5,30 -94,29.5 -97.5,27 -97.5,22 -95.5,18.7 -91,18.6 -90.3,21 -87,21.5 -88,17.5 -88,15.8 -83.5,15 -83.7,11 -81,8.8 -77.5,8.6 -78,7.2 -80,7.3 -83,8.3 -86,11.5 -88,13.2 -92,14.5 -95,16 -101,17.5 -105.5,20 -106,23 -109.5,26.5 -112.5,30 -114.7,31.5 -113,28.5 -110,23.5 -112,25 -115,28.5 -117,32.5 -120.6,34.6 -122.5,37.5 -124.3,40.4 -124,46.5 -123,49 -128,51.5 -131,55 -135,58.5 -140,60 -147,61 -152,59.5 -158,56.5 -163,55 -158,58.5 -162,59.5 -165,62 -161,64.3 -166,64.5',
  '-73,78 -60,82 -32,83.5 -18,80 -20,73 -25,70 -33,67.5 -40,65 -43,60 -49,61.5 -53,66.5 -54,70 -60,76', '-80,73.5 -72,71.5 -62,66.5 -66,62.5 -72,64 -73,68 -88,71', '-117,73 -105,73 -102,69 -115,69.2', '-90,77 -78,76.5 -62,82.5 -90,82', '-85,22 -80,23.2 -74.3,20.4 -77.5,19.8 -82,22', '-74.4,18.5 -73,19.9 -68.5,18.6 -71.5,17.8',
  '-77.5,8.6 -75,11 -72,12.2 -68,11.2 -62,10.7 -57,6 -51.5,4.2 -50,0 -44,-2.5 -39,-3 -35.2,-5.5 -35,-9 -39,-13 -39,-18 -41,-22 -45,-23.5 -48.5,-26 -49,-29 -53,-33.7 -58.4,-34 -57,-37 -62,-39 -65,-41 -64,-43 -67.5,-46 -66,-48 -69,-51 -68.5,-53 -65.5,-55 -71,-54 -75,-50 -75.5,-46.5 -73.5,-42 -73.5,-37 -71.5,-32 -70.3,-24 -70.3,-18.3 -76,-14 -79,-8 -81.3,-5 -80,-2.5 -80,1 -77.3,4 -77.5,7',
  '-6,35.8 0,36 10,37.3 11,34 15.5,32.3 20,31 20,32.7 25,31.7 32,31.2 34.3,28 37,22 39,15.5 43,12.2 44.5,10.5 51.2,12 48,5 42,-1.5 39,-6 40.6,-12 40,-16 35,-20 35.5,-24 32.6,-28 28,-33 20,-34.8 18.3,-33 15,-27 11.8,-18 13.7,-11 12,-5.5 9,-1 9.6,4 5,5.6 2,6.3 -4,5.2 -8,4.4 -13,8.5 -16.7,12.5 -17.4,14.8 -16.2,19 -17,21.5 -13,27.7 -9.7,30 -9,33', '49.3,-12 50.4,-16 47,-25 44,-25 43.4,-21.5 44.4,-16.2',
  '-9,37 -9.3,43.2 -1.5,43.5 -1.2,46 -4.7,48.4 1.6,50.2 4.5,52.5 8.5,53.8 8.2,57 10.6,57.6 10.5,54.5 14,54 19,54.4 21,57 24,57.3 23.5,59.2 30,60 22.5,60 21.4,62.5 25.4,65 22,65.7 17.3,62 18.8,60 16.5,56.5 12.9,55.5 11,59 7,58 5,61.5 12,66 18,69.5 25.7,71 31,70.3 41,67 40,65 35,64.3 44,66.2 54,68.5 60.5,69.8 68,68.5 67,72 73,71.5 73,68 80,72.5 87,75 104,77.7 113,73.7 127,73 140,72.5 160,69.8 171,69.5 180,68.8 180,65.3 177.5,64.7 179,62.5 170,60 163.5,59.8 162,57.5 163,55.8 156.7,51 155.6,56 164,61.5 156,61.5 152,59 142,59.2 135.3,54.7 141,52.5 140.4,48 135,43.3 130.5,42.3 127.5,39.7 129.4,36.5 126.3,34.4 126.7,37.5 124.8,39.6 121,38.9 121.5,40.8 118,39 122.5,37.2 119.3,35 121.8,31.5 121.5,28.5 118.5,24.6 113.5,22.2 108,21.5 105.8,19 109,12.8 107,10.5 105,8.7 105,10.5 101,12.7 99.5,10 103.4,4 103.6,1.4 101,3 98.3,8 98.7,12 97.5,16.8 94.3,16 92,21.5 87,21.5 80.3,15.8 80,11.5 77.5,8 74.8,13 72.7,19.5 70.3,21 67,24.8 57.2,25.6 54.5,26.6 50,30.2 48,30 51.5,25.5 52,24.2 56.4,26 59.7,22.5 55,17 45,12.9 42.7,16.5 39,21.5 35,28 35,31.5 36,36.7 31,36.5 27.5,37 26.3,40 31,41.2 36.5,41.3 41.5,41.7 37.5,45 39,47.2 35,46.2 33.5,44.5 32.5,46.2 28.8,44.5 28,41.7 23.5,40.5 23.5,37.5 21.5,37 19.5,41 14,45.2 12.4,44.3 18.5,40 16,38 12.3,41.8 8.7,44.3 3.2,43 0,39.5 -2,36.8 -5.5,36', '-180,68.8 -170,66 -173,64.4 -180,65.3',
  '-5.5,50.2 1.3,51.3 0,53.5 -2,56 -3,58.5 -5.5,57.5 -3.5,54.5 -4.5,53', '-10,52 -6.3,52.3 -6,54.8 -9.5,54.2', '-24,65.5 -18,66.3 -14,65 -19,63.5', '130.9,34 135,35.6 137,37.2 140,40.5 141.5,41.3 142,39.5 140.8,36 137,34.6 135.5,33.6', '140.2,42 141.8,45.4 145.3,43.4 143.2,42', '129.8,33 131.8,33.4 131,31.2 130.2,31.4', '120,23 121,24.9 121.6,25.4 122,24.8 120.9,21.8', '120,16 121,18.5 122.2,18.3 121.6,14 124,12.8 120.6,13.9', '122,7 125.4,9.8 126.4,7 125.4,5.7', '108.7,19.5 110.9,20 110.2,18.3', '143,54 144.5,49 142,46', '109,1.5 113,3.2 117,7 119,5 117.5,1 116,-4 111,-3.3', '95.3,5.6 98,4.3 103.5,-1 106,-3.2 105.7,-5.8 102,-4', '105.3,-6.8 108.5,-6.7 114.4,-7.8 114.4,-8.7 108,-7.8', '119.5,-5.5 120.8,-3 123,-1 121,.8 125,1.5 120,1.2 119,-3', '131,-.8 135,-3.3 141,-2.6 147,-6 150.5,-10.5 146,-8.6 142.5,-9.3 138,-8.3 133,-4', '79.8,8 81.2,8.5 81.8,7 80.3,6',
  '113.7,-22.5 114,-26.5 115.7,-32 115,-34.3 118,-35 123.5,-34 129,-31.7 134.5,-33 137.8,-32.6 138.3,-35.6 140.5,-38 146.4,-39 150,-37.3 153.2,-31 153.4,-25 149,-20.5 146,-18.5 145.3,-15 142.5,-10.8 141.5,-14 140.8,-17.5 135.5,-14.9 136.7,-12.2 131,-12.2 129.5,-14.9 125,-15 122.2,-18', '144.7,-40.8 148.3,-41 147,-43.6 145.4,-42.5', '173,-34.6 178.4,-37.7 175.3,-41.5 173.8,-39.3', '172.7,-40.6 174.3,-41.7 170.5,-46 167,-46.3 168.5,-44', '-180,-78 -150,-77 -120,-74 -100,-73 -75,-73 -65,-66 -58,-63.5 -62,-70 -62,-75 -40,-78 -20,-73 0,-70 30,-69.5 55,-66.5 90,-66.5 115,-66.5 140,-66.8 165,-71 165,-78 180,-78 180,-90 -180,-90'];
const LAKE = ['47,45 51,47 53,45 50.5,41 54,37 49,37.5', '-92,47 -84,46.5 -88,48.7', '-87.6,42 -86.5,46 -85.2,45.5 -86.3,42', '-84,46 -80,45 -82,43.2'];
const CITY = '121.5,25,3 120.3,22.7,2 120.7,24.1,2 139.7,35.7,6 135.5,34.7,4 136.9,35.2,3 130.4,33.6,2 141.3,43,1 127,37.5,5 129,35.2,3 116.4,39.9,5 117.2,39.1,3 121.5,31.2,6 120,30.3,3 114.1,22.5,6 113.3,23.1,5 104,30.7,3 106.5,29.6,3 114.3,30.6,3 108.9,34.3,2 123.4,41.8,2 126.6,45.8,1 121,14.6,4 106.8,-6.2,5 112.7,-7.3,3 103.8,1.3,3 101.7,3.1,3 100.5,13.8,4 106.7,10.8,3 105.8,21,3 96.2,16.8,1 90.4,23.8,4 88.4,22.6,4 77.2,28.6,6 72.9,19.1,5 80.3,13.1,3 77.6,13,3 78.5,17.4,3 72.6,23,3 74.3,31.5,3 67,24.9,3 51.4,35.7,3 55.3,25.2,3 46.7,24.7,3 50.6,26.2,2 44.4,33.3,2 35,32,3 31.2,30,6 31,31,3 30,31.2,2 29,41,4 32.9,39.9,2 37.6,55.8,5 30.3,59.9,3 30.5,50.5,2 21,52.2,2 19,50.2,2 13.4,52.5,3 7,51.4,5 4.5,52,5 4.4,50.9,4 2.3,48.9,5 -0.1,51.5,5 -1.8,53,4 -3.7,40.4,3 2.2,41.4,3 9.2,45.5,4 12.5,41.9,2 14.3,40.8,2 8.7,50.1,3 11.6,48.1,2 16.4,48.2,2 18,59.3,2 10.7,59.9,1 24.9,60.2,1 -9.1,38.7,2 23.7,38,2 3.4,6.5,4 7.5,9,1 -0.2,5.6,2 36.8,-1.3,2 28,-26.2,4 31,-29.8,2 18.4,-33.9,2 3,36.7,2 -7.6,33.6,2 -74,40.7,6 -75.2,40,4 -77,38.9,4 -71.1,42.4,3 -87.6,41.9,5 -83,42.3,3 -79.4,43.7,3 -73.6,45.5,2 -84.4,33.7,3 -80.2,25.8,4 -82.4,28,3 -95.4,29.8,4 -96.8,32.8,4 -90.2,38.6,2 -93.3,45,2 -105,39.7,2 -112,33.4,3 -118.2,34,6 -117.1,32.7,3 -122.3,37.8,4 -122.3,47.6,3 -99.1,19.4,5 -103.3,20.7,2 -100.3,25.7,2 -74.1,4.6,2 -66.9,10.5,2 -77,-12,3 -70.7,-33.5,3 -58.4,-34.6,5 -46.6,-23.5,6 -43.2,-22.9,4 -43.9,-19.9,2 -38.5,-13,2 -34.9,-8,2 -47.9,-15.8,2 151.2,-33.9,4 145,-37.8,4 153,-27.5,2 115.9,-31.9,2 138.6,-34.9,1 174.8,-36.9,1';
function earthMask() {   // 紅：陸地　綠：城市燈光
  const W = 2048, H = 1024, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c.getContext('2d'); }, a = mk(), b = mk();
  const X = l => (l + 180) / 360 * W, Y = l => (90 - l) / 180 * H, poly = (s, f) => { a.fillStyle = f; a.beginPath(); s.split(' ').forEach((q, i) => { const [x, y] = q.split(',').map(Number); i ? a.lineTo(X(x), Y(y)) : a.moveTo(X(x), Y(y)); }); a.fill(); };
  a.fillStyle = '#000'; a.fillRect(0, 0, W, H); LAND.forEach(s => poly(s, '#f00')); LAKE.forEach(s => poly(s, '#000'));
  b.fillStyle = '#000'; b.fillRect(0, 0, W, H); b.filter = 'blur(3px)'; b.drawImage(a.canvas, 0, 0); b.filter = 'none'; b.globalCompositeOperation = 'lighter';
  for (const s of CITY.split(' ')) { const [x, y, w] = s.split(',').map(Number), r = 4 + w * 2.2, g = b.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r); g.addColorStop(0, `rgba(0,255,0,${.35 + w * .08})`); g.addColorStop(.25, `rgba(0,255,0,${.07 + w * .025})`); g.addColorStop(1, 'rgba(0,255,0,0)'); b.fillStyle = g; b.fillRect(X(x) - r, Y(y) - r, r * 2, r * 2); }
  const t = new THREE.CanvasTexture(b.canvas); t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
}

// ---------- 表面產生器 ----------
const BAKE = `precision highp float; varying vec2 vU; uniform sampler2D uMask;
vec3 h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float vn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); i+=100.;
  return mix(mix(mix(h3(i).x,h3(i+vec3(1,0,0)).x,f.x),mix(h3(i+vec3(0,1,0)).x,h3(i+vec3(1,1,0)).x,f.x),f.y),mix(mix(h3(i+vec3(0,0,1)).x,h3(i+vec3(1,0,1)).x,f.x),mix(h3(i+vec3(0,1,1)).x,h3(i+vec3(1,1,1)).x,f.x),f.y),f.z); }
const mat3 M=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);
float fbm(vec3 p,int n){ float s=0.,a=.5,t=0.; for(int i=0;i<9;i++){ if(i>=n) break; s+=a*vn(p); t+=a; a*=.5; p=M*p*2.03+7.1; } return s/t; }
float rid(vec3 p,int n){ float s=0.,a=.5,t=0.; for(int i=0;i<8;i++){ if(i>=n) break; s+=a*(1.-abs(vn(p)*2.-1.)); t+=a; a*=.5; p=M*p*2.05+3.7; } return s/t; }
vec2 cra(vec3 d,float s,float keep){ vec3 p=d*s,i=floor(p); vec2 o=vec2(0.);          // x 高低　y 亮色噴濺
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 c=i+vec3(x,y,z),h=h3(c+100.); if(h.z>keep) continue; vec3 q=c+.2+.6*h; if(abs(length(q)-s)>.6) continue; float r=.14+.34*h.x*h.x; q=normalize(q)*s; float e=length(p-q)/r, fd=1.-smoothstep(1.5,2.1,e);
    if(e<2.1){ o.x+=fd*(e<1.?(e*e-1.)*.75+.25*smoothstep(.75,1.,e):.25*exp(-(e-1.)*3.5))*r*2.4; o.y+=fd*step(.86,h.y)*exp(-e*1.1)*(.6+.8*vn(normalize(p-q+.001)*9.)); } }
  return o; }
vec3 dirOf(vec2 u){ float lo=(u.x-.5)*6.2831853,la=(u.y-.5)*3.1415927; return vec3(cos(la)*cos(lo),sin(la),-cos(la)*sin(lo)); }
float blob(vec2 ll,vec2 c,vec2 r){ vec2 q=ll-c; q.x=mod(q.x+180.,360.)-180.; q/=r; return exp(-dot(q,q)); }
vec4 surf(vec3 d,vec2 ll);
void main(){ vec3 d=dirOf(vU); gl_FragColor=clamp(surf(d,vec2((vU.x-.5)*360.,(vU.y-.5)*180.)),0.,1.); }
`;
const CR = `vec2 k=cra(d,4.,.8)+cra(d,9.,.75)*.6+cra(d,21.,.7)*.35+cra(d,48.,.7)*.18; `;
const SURF = {
  mercury: `${CR} float f=fbm(d*3.,6),g=fbm(d*24.,5); vec3 c=mix(vec3(.36,.33,.31),vec3(.60,.55,.50),f*.7+g*.4-.05); c+=k.x*.16; c=mix(c,vec3(.86,.83,.79),clamp(k.y,0.,1.)*.6); return vec4(c,.5+k.x*.42+(g-.5)*.12);`,
  venus: `float s=1.5*abs(d.y); vec3 q=vec3(d.x*cos(s)-d.z*sin(s),d.y,d.x*sin(s)+d.z*cos(s)); vec3 w=vec3(fbm(q*2.2,5),fbm(q*2.2+9.,5),fbm(q*2.2+17.,5))-.5; float f=fbm(q*vec3(1.6,6.,1.6)+w*2.2,7), g=fbm(q*vec3(5.,22.,5.)+w*4.,5);
    vec3 c=mix(vec3(.86,.79,.64),vec3(.95,.91,.80),smoothstep(.25,.75,f*.75+g*.25)); c=mix(c,vec3(.94,.90,.80),smoothstep(.75,.98,abs(d.y))*.6); return vec4(c,.5);`,
  earth: `vec2 w=(vec2(fbm(d*9.,6),fbm(d*9.+31.,6))-.5)*vec2(.018,.026); vec4 m=texture2D(uMask,vU+w); float land=smoothstep(.40,.56,m.r+(fbm(d*46.,4)-.5)*.42), la=abs(ll.y), n=fbm(d*7.,6), h=rid(d*6.+2.,6);
    float dry=max(max(blob(ll,vec2(8.,23.),vec2(27.,9.)),blob(ll,vec2(47.,25.),vec2(13.,10.))),max(blob(ll,vec2(133.,-25.),vec2(15.,8.)),max(blob(ll,vec2(85.,41.),vec2(28.,7.)),max(blob(ll,vec2(62.,33.),vec2(13.,8.)),max(blob(ll,vec2(-110.,33.),vec2(9.,9.)),max(blob(ll,vec2(20.,-24.),vec2(8.,7.)),blob(ll,vec2(-69.,-28.),vec2(4.,16.))))))));
    dry=smoothstep(.28,.62,dry+(n-.5)*.5); vec3 g=mix(vec3(.10,.24,.09),vec3(.30,.36,.17),smoothstep(8.,40.,la+(n-.5)*26.)); g=mix(g,vec3(.20,.27,.17),smoothstep(46.,58.,la)); g=mix(g,vec3(.50,.47,.38),smoothstep(60.,71.,la+(n-.5)*14.));
    vec3 c=mix(g,mix(vec3(.70,.53,.33),vec3(.86,.74,.52),n),dry); c*=.62+.50*h*smoothstep(.3,.8,n+.2)+.34*fbm(d*70.,5);
    float mt=max(blob(ll,vec2(86.,32.),vec2(14.,5.)),max(blob(ll,vec2(-71.,-22.),vec2(3.5,30.)),max(blob(ll,vec2(-113.,46.),vec2(7.,14.)),blob(ll,vec2(10.,46.5),vec2(5.,1.6))))); c=mix(c,vec3(.95),smoothstep(.62,.86,mt*.65+h*.42)*.85);
    float ice=max(smoothstep(-62.,-67.,ll.y),max(blob(ll,vec2(-41.,74.),vec2(17.,11.))*1.6,smoothstep(73.,80.,ll.y+(n-.5)*8.))); vec3 sea=mix(vec3(.015,.075,.21),vec3(.03,.13,.30),fbm(d*3.,4)); sea=mix(sea,vec3(.07,.36,.44),smoothstep(.10,.42,m.r)*.75);
    c=mix(sea,c,land); c=mix(c,vec3(.93,.96,.99),clamp(ice,0.,1.)*max(land,smoothstep(76.,84.,la+(n-.5)*9.))); float sp=smoothstep(.34,.60,vn(d*430.)*vn(M*d*490.+3.)), lt=pow(m.g,1.7)*(.35+1.1*sp)+.55*sp*smoothstep(.45,.75,vn(d*85.))*smoothstep(.015,.22,m.g)+.22*smoothstep(.50,.68,vn(d*380.)*vn(M*d*430.+9.))*smoothstep(.42,.6,fbm(d*10.+5.,4))*step(la,58.)*(1.-dry); return vec4(c,lt*land*(1.-ice));`,
  clouds: `vec3 w=vec3(fbm(d*2.6,5),fbm(d*2.6+11.,5),fbm(d*2.6+23.,5))-.5; float f=fbm(d*vec3(3.4,4.6,3.4)+w*3.2,9), g=fbm(d*22.+w*9.,8), la=abs(ll.y); float b=.16*exp(-pow((ll.y-6.)/9.,2.))+.17*exp(-pow((la-52.)/15.,2.))-.13*exp(-pow((la-24.)/9.,2.));
    float c=smoothstep(.52,.76,f*.70+g*.30+b); c*=.72+.28*smoothstep(.35,.65,fbm(d*60.+w*12.,6)); return vec4(vec3(c),1.);`,
  mars: `${CR} float f=fbm(d*2.6+4.,7),g=fbm(d*18.,6); vec3 c=mix(vec3(.56,.36,.24),vec3(.80,.60,.43),smoothstep(.3,.7,f*.6+g*.4)); float dk=max(blob(ll,vec2(69.,10.),vec2(9.,14.)),max(blob(ll,vec2(-25.,-28.),vec2(42.,11.))*.85,max(blob(ll,vec2(-155.,-32.),vec2(38.,9.))*.8,max(blob(ll,vec2(110.,-20.),vec2(40.,8.))*.75,blob(ll,vec2(-30.,48.),vec2(26.,9.))*.7)))); c=mix(c,vec3(.31,.23,.19),smoothstep(.30,.62,dk+(f-.5)*.9+(g-.5)*.5)*.85);
    c=mix(c,vec3(.82,.66,.50),blob(ll,vec2(70.,-43.),vec2(15.,10.))*.8); float south=smoothstep(12.,-18.,ll.y); k*=mix(.25,1.,south);
    vec2 v=vec2(ll.x+62.,ll.y+9.+2.6*sin((ll.x+70.)*.09)+(fbm(d*24.,6)-.5)*5.); float along=smoothstep(33.,22.,abs(v.x)), wd=1.1+1.7*exp(-pow((v.x-2.)/11.,2.)), val=along*smoothstep(wd*1.25,wd*.6,abs(v.y)); val=max(val,along*.8*smoothstep(.8,.3,abs(v.y-3.6-vn(d*22.)*2.))*smoothstep(20.,8.,abs(v.x)));
    vec2 ch=vec2(ll.x+90.,ll.y+6.); float nl=smoothstep(8.,3.,length(ch))*smoothstep(.55,.72,rid(d*42.,4)); val=max(val,nl*.6); c=mix(c,vec3(.33,.20,.14),val*.6); float vo=0.,cal=0.; vec4 V[4]; V[0]=vec4(-134.,18.6,5.6,1.); V[1]=vec4(-120.,-9.,3.6,.7); V[2]=vec4(-113.,1.,3.4,.7); V[3]=vec4(-104.,11.5,3.6,.7);
    for(int i=0;i<4;i++){ float r=length((ll-V[i].xy)*vec2(cos(V[i].y*.01745),1.))/V[i].z; vo+=V[i].w*smoothstep(1.,.1,r); cal+=smoothstep(.20,.13,r); } c=mix(c,vec3(.74,.55,.40),clamp(vo,0.,1.)*.5); c=mix(c,vec3(.42,.22,.14),cal*.7);
    c+=k.x*.10; float pol=max(smoothstep(78.,82.,ll.y+(g-.5)*7.),smoothstep(-83.,-86.,ll.y+(g-.5)*6.)); c=mix(c,vec3(.95,.93,.92),pol); return vec4(c,.5+k.x*.34-val*.40+vo*.26-cal*.14+(g-.5)*.16);`,
  jupiter: `float L=ll.y; vec3 e=vec3(d.x*3.,d.y*16.,d.z*3.); float w=fbm(e*1.3,5)-.5; vec2 s=vec2(mod(ll.x-18.+180.,360.)-180.,L+22.); float rr=length(s/vec2(7.2,4.1))+w*.22, sw=exp(-rr*rr*.45); float ang=atan(s.y/4.1,s.x/7.2); L+=w*3.0+(fbm(vec3(d.x*9.,d.y*30.,d.z*9.)+w*5.,6)-.5)*3.4*(1.-sw); L+=sw*s.y*.35;
    float b=.5+.5*sin(L*.42+.8)+.35*sin(L*.93+2.1)+.22*sin(L*1.9+.4); float belt=smoothstep(8.,10.,L)*smoothstep(19.,15.,L)+smoothstep(-7.,-9.,L)*smoothstep(-20.,-17.,L)*.95+.45*smoothstep(26.,28.,L)*smoothstep(33.,31.,L)+.5*smoothstep(-29.,-31.,L)*smoothstep(-37.,-35.,L);
    vec3 c=mix(vec3(.88,.84,.77),vec3(.75,.67,.58),clamp(b*.62,0.,1.)); float tb=fbm(vec3(d.x*14.,L*.9,d.z*14.)+w*3.,6); c=mix(c,mix(vec3(.47,.34,.25),vec3(.70,.56,.44),tb*1.5-.25),clamp(belt,0.,1.)*.94); c=mix(c,vec3(.92,.89,.83),smoothstep(.60,.78,tb)*.35); c*=.86+.28*fbm(vec3(d.x*34.,L*2.4,d.z*34.)+w*9.,6); c=mix(c,vec3(.55,.53,.53),smoothstep(42.,72.,abs(ll.y))*.75); c=mix(c,vec3(.95,.92,.86),exp(-pow(L/4.5,2.))*.45);
    float sp=fbm(vec3(cos(ang+rr*.8)*.9,sin(ang+rr*.8)*.9,rr*3.6)+w*2.,7); c=mix(c,vec3(.90,.86,.79),smoothstep(1.55,1.12,rr)*.6); c=mix(c,mix(vec3(.62,.41,.32),vec3(.80,.62,.51),sp*1.1-.05),smoothstep(1.06,.88,rr));
    for(int i=0;i<7;i++){ vec2 q=vec2(mod(ll.x-float(i)*23.-60.+180.,360.)-180.,ll.y+33.5+sin(float(i)*2.)*.8)/vec2(2.6,1.8); c=mix(c,vec3(.97,.94,.89),smoothstep(1.,.6,length(q))*.85); } return vec4(c,.5);`,
  uranus: `float f=fbm(vec3(d.x*2.,d.y*9.,d.z*2.),5); vec3 c=mix(vec3(.62,.80,.83),vec3(.75,.88,.88),smoothstep(-.2,.95,d.y)); c+=(f-.5)*.025; c=mix(c,vec3(.86,.97,.96),smoothstep(.78,.99,d.y)*.55); c+=smoothstep(.70,.80,fbm(vec3(d.x*7.,d.y*30.,d.z*7.),5))*.02; return vec4(c,.5);`,
  neptune: `float w=fbm(vec3(d.x*3.,d.y*10.,d.z*3.),5)-.5, L=ll.y+w*7.; vec3 c=mix(vec3(.47,.68,.80),vec3(.57,.76,.85),.5+.5*sin(L*.16+1.)); c=mix(c,vec3(.42,.62,.76),smoothstep(45.,80.,abs(L))*.7); c+=(fbm(vec3(d.x*8.,d.y*40.,d.z*8.),5)-.5)*.045; vec2 s=vec2(mod(ll.x+16.+180.,360.)-180.,ll.y+20.)/vec2(13.,6.2); float r=length(s); c=mix(c,vec3(.33,.52,.68),smoothstep(1.2,.6,r)*.5);
    float wh=smoothstep(.60,.74,fbm(vec3(d.x*7.,d.y*52.,d.z*7.)+w*2.,6)); float zone=exp(-pow((ll.y+31.)/5.,2.))+.8*exp(-pow((ll.y-26.)/6.,2.))+.7*smoothstep(1.6,1.2,r)*smoothstep(.95,1.2,r)*step(s.y,0.); c=mix(c,vec3(.85,.92,.96),clamp(wh*zone,0.,.55)*(.35+.5*fbm(d*46.,5))); return vec4(c,.5);`,
  pluto: `${CR} float f=fbm(d*3.2,7),g=fbm(d*20.,6); vec3 c=mix(vec3(.60,.47,.37),vec3(.86,.77,.66),f*.7+g*.45-.08); c=mix(c,vec3(.82,.69,.48),smoothstep(45.,78.,ll.y)*.7); float bd=exp(-pow((ll.y+10.+(f-.5)*26.)/15.,2.)); bd+=(fbm(d*13.,8)-.5)*.55; c=mix(c,vec3(.35,.25,.20),smoothstep(.46,.70,bd)*(.72+.3*g)); c*=.90+.20*fbm(d*62.,6); k+=cra(d,96.,.65)*.10;
    vec2 q=vec2(mod(ll.x-184.+180.,360.)-180.,ll.y-13.)/vec2(17.5,19.)+(vec2(fbm(d*8.,5),fbm(d*8.+5.,5))-.5)*.15+(vec2(fbm(d*34.,5),fbm(d*34.+5.,5))-.5)*.07; q.y-=.05; q*=1.12; float z=q.x*q.x+q.y*q.y-1.,ht=z*z*z-q.x*q.x*q.y*q.y*q.y+.26*max(0.,1.-abs(q.x)/.30)*smoothstep(.45,1.1,q.y), he=smoothstep(.05,-.06,ht); float cell=rid(d*36.,3); vec3 hc=mix(vec3(.97,.92,.83),vec3(.88,.79,.67),smoothstep(0.,.9,q.x)*(.4+f*.8)); hc*=.80+.26*fbm(d*11.,6)+.05*fbm(d*50.,4)+.02*smoothstep(.55,.8,cell); c=mix(c+k.x*.12,hc,he); return vec4(c,mix(.5+k.x*.36+(g-.5)*.2,.44+(cell-.5)*.008,he));`,
  luna: `${CR} float f=fbm(d*4.,6); float mr=max(max(blob(ll,vec2(-18.,34.),vec2(20.,14.)),blob(ll,vec2(18.,27.),vec2(12.,10.))),max(blob(ll,vec2(30.,8.),vec2(14.,11.)),max(blob(ll,vec2(-48.,12.),vec2(18.,26.)),blob(ll,vec2(-22.,-18.),vec2(15.,9.))))); vec3 c=mix(vec3(.66,.65,.63),vec3(.80,.79,.77),f); c=mix(c,vec3(.36,.36,.38),smoothstep(.35,.62,mr+(f-.5)*.6)); c+=k.x*.10; vec2 t=(ll-vec2(-11.,-43.)); float r=length(t); c=mix(c,vec3(.93),clamp(exp(-r/16.)*(.4+.9*vn(vec3(atan(t.y,t.x)*5.,1.,2.))),0.,.8)); return vec4(c,.5+k.x*.36);`,
  io: `float f=fbm(d*4.,6); vec3 c=mix(vec3(.78,.67,.42),vec3(.92,.87,.66),f*1.3-.15); c=mix(c,vec3(.72,.36,.14),smoothstep(.55,.72,fbm(d*3.+8.,5))*.6); c=mix(c,vec3(.93,.92,.84),smoothstep(.58,.72,fbm(d*5.+3.,5))*.6); vec2 k=cra(d,7.,.45); c=mix(c,vec3(.16,.11,.08),smoothstep(-.35,-.60,k.x)); return vec4(c,.5);`,
  europa: `float f=fbm(d*3.,5); float l=max(smoothstep(.93,.985,1.-abs(vn(d*3.+fbm(d*5.,3))*2.-1.)),smoothstep(.94,.99,1.-abs(vn(d*6.+4.)*2.-1.))*.7); vec3 c=mix(vec3(.82,.78,.70),vec3(.95,.94,.92),f); c=mix(c,vec3(.52,.33,.22),l*.7); return vec4(c,.5-l*.1);`,
  ganymede: `${CR} float f=fbm(d*2.6,6); vec3 c=mix(vec3(.38,.33,.28),vec3(.70,.66,.60),smoothstep(.42,.56,f)); c+=k.x*.1; c=mix(c,vec3(.93),clamp(k.y,0.,1.)*.7); return vec4(c,.5+k.x*.3);`,
  callisto: `${CR} float g=fbm(d*14.,5); vec3 c=vec3(.33,.29,.25)*(.7+.6*g); c=mix(c,vec3(.86,.83,.78),clamp(k.y*.9+smoothstep(.2,.45,k.x)*.3,0.,1.)); return vec4(c,.5+k.x*.3);`,
  charon: `${CR} float f=fbm(d*4.,6); vec3 c=mix(vec3(.50,.49,.48),vec3(.70,.69,.67),f); c=mix(c,vec3(.48,.34,.27),smoothstep(52.,76.,ll.y+(f-.5)*24.)*.85); float v=smoothstep(4.5,1.5,abs(ll.y-4.+(vn(d*9.)-.5)*13.)); c*=1.-v*.28; c+=k.x*.12; return vec4(c,.5+k.x*.34-v*.16);`,
  triton: `float f=fbm(d*3.,6),g=rid(d*22.,5); vec3 c=mix(vec3(.90,.78,.72),vec3(.72,.78,.80),smoothstep(-15.,15.,ll.y+(f-.5)*30.)); c*=.82+.25*g; c=mix(c,vec3(.45,.38,.36),smoothstep(.66,.78,fbm(vec3(d.x*9.,d.y*26.,d.z*9.),5))*step(ll.y,-5.)*.6); return vec4(c,.4+g*.2);`,
};

export function createPlanets({ renderer, G, OUT, ring, saturnMap }) {
  // --- 畫表面 ---
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(); quad.frustumCulled = false; qs.add(quad); let mask = null; const mats = {}, queue = [];
  const mat = k => { if ((k === 'earth') && !mask) mask = earthMask(); return mats[k] ??= new THREE.ShaderMaterial({ uniforms: { uMask: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: BAKE + `vec4 surf(vec3 d,vec2 ll){ ${SURF[k]} }` }); };
  function target(w) { const t = new THREE.WebGLRenderTarget(w, w / 2, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping }); t.texture.anisotropy = 4; return t; }
  function strip(job, rows) {   // 每格只畫幾列，VR 裡才不會卡住
    const { rt, kind } = job, H = rt.height, old = renderer.getRenderTarget(), xr = renderer.xr.enabled, m = mat(kind); m.uniforms.uMask.value = mask; quad.material = m; renderer.xr.enabled = false;
    const h = Math.min(rows, H - job.y); rt.scissor.set(0, job.y, rt.width, h); rt.scissorTest = true; rt.texture.generateMipmaps = job.y + h >= H; const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(rt); renderer.render(qs, cam); renderer.setRenderTarget(old); renderer.autoClear = ac; renderer.xr.enabled = xr; job.y += h; return job.y >= H;
  }
  const bake = (kind, w, main = true) => { const rt = target(w), job = { kind, rt, y: 0, main }; const i = queue.findIndex(j => !j.main); main && i >= 0 ? queue.splice(i, 0, job) : queue.push(job); return rt; }, busy = () => loading > 0 || queue.some(j => j.main);
  function tickBake(budget = 65536) { while (queue.length && budget > 0) { const j = queue[0]; if (j.op) { if (put(j)) queue.shift(); budget -= j.rows ? j.rows * j.rt.width : 65536; continue; } const rows = Math.max(4, Math.floor(budget / j.rt.width)); const y = j.y; if (strip(j, rows)) queue.shift(); budget -= (j.y - y || rows) * j.rt.width; } return queue.length; }

  // --- 真實星球圖：小塊下載、解碼後，每格最多貼一塊 ---
  const DIR = 'assets/p/', V = '?v=1', maxT = Math.min(8192, renderer.capabilities.maxTextureSize), cache = new Map(); let loading = 0, token = 0;
  let busyDL = 0; const waitDL = [];
  const pull = async u => { if (busyDL >= 6) await new Promise(r => waitDL.push(r)); else busyDL++; try { for (let i = 0; ; i++) try { const r = await fetch(DIR + u + V); if (!r.ok) throw new Error(u + ' ' + r.status); const b = await r.blob(), n = new DataView(await b.slice(0, 4).arrayBuffer()).getUint32(0, true); return { b, at: 4 + n, idx: JSON.parse(await b.slice(4, 4 + n).text()) }; } catch (e) { if (i >= 3) throw e; await new Promise(r => setTimeout(r, 400 * 2 ** i)); } } finally { const n = waitDL.shift(); if (n) n(); else busyDL--; } };   // 同時最多 6 個，斷線自動重試 3 次
  // 小圖打包成 .bin：開頭是目錄，後面接各張圖
  const packs = new Map(), packOf = u => { const [a, b] = u.split(/[_.]/); return b === 's' ? 'small' : /mercury|moon/.test(a) ? a + (/^[23]\d/.test(b) ? 2 : 1) : a; };
  const bmp = async u => { const k = packOf(u); if (!packs.has(k)) { const q = pull(k + '.bin'); packs.set(k, q); q.catch(() => packs.delete(k)); } const { b, at, idx } = await packs.get(k), [o, n] = idx[u]; return b.slice(at + o, at + o + n, 'image/webp'); };
  const dec = b => createImageBitmap(b, { imageOrientation: 'flipY', colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const files = p => { const g = id => Array.from({ length: 16 }, (_, i) => `${id}_${i >> 2}${i & 3}.webp`); return p.img ? [p.id + '_c.webp', ...(p.bump || p.night ? [p.id + '_a.webp'] : []), ...(p.img === 8192 ? g(p.id) : [p.id + '_l.webp']), ...(p.night ? g('clouds') : [])] : []; };
  function prefetch(p) { const keep = new Set(['small', ...files(p).map(packOf)]); for (const [k] of packs) if (!keep.has(k)) packs.delete(k); for (const [k] of cache) if (!files(p).includes(k)) cache.delete(k); for (const f of files(p)) if (!cache.has(f)) { const q = bmp(f); q.catch(() => cache.delete(f)); cache.set(f, q); } }
  const texOf = (b, one) => { const t = new THREE.Texture(b); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; if (one) t.format = THREE.RedFormat; t.needsUpdate = true; return t; };
  const copyM = {}, copyMat = k => copyM[k] ??= new THREE.ShaderMaterial({ uniforms: { a: { value: null }, b: { value: null }, h: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: k === 'tile' ? 'uniform sampler2D a; varying vec2 vU; void main(){ gl_FragColor=vec4(texture2D(a,vU).r,0.,0.,1.); }'
      : k === 'pair' ? 'uniform sampler2D a,b; uniform float h; varying vec2 vU; void main(){ gl_FragColor=vec4(texture2D(a,vU).rgb,mix(.5,texture2D(b,vU).r,h)); }'
      : BAKE.replace('vec4 surf(vec3 d,vec2 ll);', 'uniform sampler2D a; uniform float h; vec4 surf(vec3 d,vec2 ll);') + `vec4 surf(vec3 d,vec2 ll){ float e=smoothstep(.05,.35,cos(ll.y*.01745)); vec3 q=vec3(d.x*30.,d.y*120.,d.z*30.); vec2 w=(vec2(fbm(q,5),fbm(q*1.1+9.,5))-.5)*vec2(.0034,.0016)*h; float l=texture2D(a,vU+w).r;
        float s=texture2D(a,vU+w+vec2(0.,.0012)).r-texture2D(a,vU+w-vec2(0.,.0012)).r, n=fbm(vec3(d.x*95.,d.y*420.,d.z*95.)+l*7.,5)-.5; return vec4(clamp(l*(1.+n*e*h*(.10+min(abs(s)*2.2,.22))),0.,1.),0.,0.,1.); }` }); // 4K 原圖放大時，補上順著雲帶流動的細紋
  function put(j) {   // 貼一塊
    const rt = j.rt, old = renderer.getRenderTarget(), xr = renderer.xr.enabled, ac = renderer.autoClear, m = copyMat(j.op), [x, y, w, h] = j.box.map(v => Math.round(v)); m.uniforms.a.value = j.a; m.uniforms.b.value = j.b || null; m.uniforms.h.value = j.h ?? 0; quad.material = m; renderer.xr.enabled = false; renderer.autoClear = false;
    const rows = j.rows ? Math.min(j.rows, h - j.y) : h, last = !j.rows || j.y + rows >= h; rt.viewport.set(x, y, w, h); rt.scissor.set(x, y + (j.rows ? j.y : 0), w, rows); rt.scissorTest = true; rt.left -= last ? 1 : 0; rt.texture.generateMipmaps = rt.left === 0;
    renderer.setRenderTarget(rt); renderer.render(qs, cam); renderer.setRenderTarget(old); renderer.autoClear = ac; renderer.xr.enabled = xr; rt.viewport.set(0, 0, rt.width, rt.height); if (j.rows) j.y += rows; if (last) { for (const t of [j.a, j.b]) if (t && !j.keep) { t.image?.close?.(); t.dispose(); } } return last;
  }
  const gray = (w, parts) => { const t = new THREE.WebGLRenderTarget(w, w / 2, { depthBuffer: false, generateMipmaps: false, format: THREE.RedFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping }); t.texture.anisotropy = 8; t.left = parts; return t; };
  const add = j => { const i = queue.findIndex(q => !q.main); i >= 0 ? queue.splice(i, 0, j) : queue.push(j); };
  async function photo(p, u) {   // 整顆換成真實圖；任何一塊失敗就退回程式繪製
    const me = token, W = maxT, col = target(Math.min(4096, maxT)), det = gray(W, p.img === 8192 ? 16 : 1), cl = p.night ? gray(W, 16) : null, mine = [col, det, ...(cl ? [cl] : [])]; col.left = 1; col.texture.anisotropy = 8; loading++; prefetch(p);
    const get = async f => dec(await (cache.get(f) || bmp(f))), grid = (id, rt) => Promise.all(Array.from({ length: 16 }, async (_, i) => { const b = await get(`${id}_${i >> 2}${i & 3}.webp`); if (me !== token) { b.close(); return; } add({ op: 'tile', rt, a: texOf(b, true), box: [(i & 3) * W / 4, (3 - (i >> 2)) * W / 8, W / 4, W / 8], main: true }); }));
    try {
      const al = p.bump || p.night, [c, a] = await Promise.all([get(p.id + '_c.webp'), al ? get(p.id + '_a.webp') : null]); if (me !== token) throw 0;
      add({ op: 'pair', rt: col, a: texOf(c), b: a && texOf(a, true), h: a ? 1 : 0, box: [0, 0, col.width, col.height], main: true });
      if (p.img === 8192) await grid(p.id, det); else { const b = await get(p.id + '_l.webp'); if (me !== token) { b.close(); throw 0; } const t = texOf(b, true); t.wrapS = THREE.RepeatWrapping; add({ op: 'flow', rt: det, a: t, h: p.id === 'jupiter' ? 1 : .35, box: [0, 0, W, W / 2], rows: 64, y: 0, main: true }); }
      if (cl) await grid('clouds', cl); if (me !== token) throw 0;
      rts.push(...mine); u.map.value = col.texture; u.det.value = det.texture; u.uDet.value = 1; if (cl) u.uCl.value = cl.texture; u.uBumpP.value = p.bump ? p.relief : 0;
    } catch (e) {
      if (me === token) { console.warn('星球圖載入失敗，改用程式繪製', e); for (let i = queue.length; i--;) if (mine.includes(queue[i].rt)) queue.splice(i, 1); paint(p, u); } mine.forEach(t => t.dispose());
    }
    if (me === token) loading = 0;
  }
  function paint(p, u) { const big = bake(p.id === 'moon' ? 'luna' : p.id, Math.min(4096, maxT)); rts.push(big); u.map.value = big.texture; u.uDet.value = 0; u.uBumpP.value = p.bump; if (p.night) { const c = bake('clouds', Math.min(4096, maxT)); rts.push(c); u.uCl.value = c.texture; } }
  // 小圖：選單小星球、衛星用；整個過程共用，不重複下載
  const smalls = {}, smallTex = id => { if (smalls[id]) return smalls[id]; const t = new THREE.Texture(); t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; t.userData.ok = bmp(id + '_s.webp').then(dec).then(b => { t.image = b; t.needsUpdate = true; return true; }).catch(e => { console.warn(e); return false; }); return smalls[id] = t; };

  // --- 星球材質 ---
  const VS = `uniform mat4 uInv; uniform mat3 uRot; varying vec3 vO,vP,vC; varying vec2 vU; uniform vec3 uCen; uniform float uRad; void main(){ vO=position; vU=uv; vP=uCen+uRot*position*uRad; vC=(uInv*vec4(cameraPosition,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
  const FS = `uniform sampler2D map,uCl,det; uniform float uDet; uniform mat3 uRot; uniform vec3 uSun,uAtm,uCen,uHost; uniform float uAir,uWarm,uBumpP,uNight,uTime,uRad,uHostR; varying vec3 vO,vP,vC; varying vec2 vU; uniform float uFade;
  void main(){ vec3 o=normalize(vO), V=normalize(vC-vP), E=normalize(cross(vec3(0.,1.,0.),o)+vec3(1e-5)), N=cross(o,E); vec4 t=texture2D(map,vU); if(uDet>.5) t.rgb=clamp(t.rgb*clamp(texture2D(det,vU).r/max(dot(t.rgb,vec3(.299,.587,.114)),.012),0.,3.),0.,1.); vec3 c=pow(t.rgb,vec3(2.2)); vec3 on=o; float px=mix(.0006,.00042,uDet);
    if(uBumpP>0.){ float hu=texture2D(map,vU+vec2(px,0.)).a-texture2D(map,vU-vec2(px,0.)).a, hv=texture2D(map,vU+vec2(0.,px*2.)).a-texture2D(map,vU-vec2(0.,px*2.)).a; vec3 sl=uBumpP*(E*hu/max(.2,length(o.xz))+N*hv); on=normalize(o-sl/(1.+uDet*1.6*length(sl))); }
    vec3 n=normalize(uRot*on), g=normalize(uRot*o); float nl=dot(n,uSun), gl=dot(g,uSun), nv=max(dot(g,V),0.); float cl=0., sea=0.;
    if(uNight>.5){ vec2 cu=vU+vec2(uTime*.00022,0.); cl=texture2D(uCl,cu).r; float cs=texture2D(uCl,cu+vec2(.0022,-.0016)).r; sea=mix(smoothstep(.02,.10,c.b-c.r),smoothstep(1.7,3.2,c.b/max(c.r,.0008))*step(c.g,.09),uDet)*(1.-cl); c*=1.-.45*cs*(1.-cl); c=mix(c,vec3(.94,.96,1.),cl*.93); }
    float lit=mix(smoothstep(-.012,.03,gl)*pow(max(nl,0.),.72), smoothstep(-.07,.12,gl)*(.10+.90*max(nl,0.)), uAir); float sh=1.;
    if(uHostR>0.){ vec3 L=(vP-uHost)/uHostR; float q=dot(-L,uSun); sh=q>0.?smoothstep(.95,1.04,length(L+uSun*q)):1.; }              // 衛星進入母星影子
    vec3 warm=mix(vec3(1.),mix(vec3(1.,.62,.38),vec3(1.),smoothstep(.0,.30,gl)),uWarm); vec3 col=c*lit*warm*.92*sh;
    col+=vec3(1.,.92,.78)*sea*(pow(max(dot(n,normalize(uSun+V)),0.),260.)*mix(.8,.20,uDet)+pow(max(dot(n,normalize(uSun+V)),0.),40.)*.06)*step(0.,gl);                                              // 海面反光
    if(uNight>.5) col+=vec3(1.,.66,.30)*t.a*1.15*(1.-cl*.8)*smoothstep(.04,-.14,gl);                                                  // 夜面城市燈光
    float rim=1.-nv, cloud=step(.9,uAir)*(1.-uNight); col*=mix(1.,mix(.34,1.,pow(nv,.55)),cloud); col+=uAtm*(pow(rim,3.6)*.34*(1.-cloud)+.025)*smoothstep(-.18,.25,gl)*sh; col+=uAtm*pow(rim,8.)*pow(max(dot(-V,uSun),0.),5.)*.8*smoothstep(-.5,.0,gl);
    col+=c*vec3(.55,.68,1.)*mix(.004,.018,uNight); gl_FragColor=vec4(col*uFade,1.); ${OUT} }`;
  const SH = `uniform vec3 uSun,uAtm,uCen; uniform float uRad,uThick,uFade,uNight; varying vec3 vP,vC; varying vec3 vO; void main(){ vec3 d=normalize(vP-vC), oc=uCen-vC; float t=dot(oc,d); vec3 q=vC+d*t-uCen; float b=length(q)/uRad; if(b<.985) discard; float a=exp(-max(b-1.,0.)/(uThick*.30))*smoothstep(1.+uThick,1.,b)*smoothstep(mix(.997,.985,uNight),1.001,b)*mix(.35,1.,uNight); vec3 g=normalize(q); float day=smoothstep(-.30,.35,dot(g,uSun)); float back=pow(max(dot(d,uSun),0.),6.)*smoothstep(-.7,.1,dot(g,uSun)); gl_FragColor=vec4(uAtm*a*(day*.30+back*.8)*uFade,1.); ${OUT} }`;
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  const sphere = new THREE.SphereGeometry(1, 128, 80), small = new THREE.SphereGeometry(1, 40, 28), Q1 = new THREE.Quaternion(), M4 = new THREE.Matrix4(), v = new V3();
  function body(tex, geo, bump) {
    const u = { ...G, map: { value: tex }, uCl: { value: black }, det: { value: black }, uDet: { value: 0 }, uRot: { value: new THREE.Matrix3() }, uCen: { value: new V3() }, uRad: { value: 1 }, uAtm: { value: new V3() }, uBumpP: { value: bump }, uNight: { value: 0 }, uHost: { value: new V3() }, uHostR: { value: 0 }, uFade: { value: 1 }, uThick: { value: .02 }, uAir: { value: 0 }, uWarm: { value: 0 } };
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS })); m.frustumCulled = false; m.renderOrder = 3; m.userData.q0 = new THREE.Quaternion(); ring.add(m); return m;
  }
  function pose(m, c, r, q) { m.position.copy(c); m.scale.setScalar(r); m.quaternion.copy(q); const u = m.material.uniforms; u.uCen.value.copy(c); u.uRad.value = r; u.uRot.value.setFromMatrix4(M4.makeRotationFromQuaternion(q)); }
  // 讓表面某個經緯度正對使用者
  function facing([lat, lon], toUser, up, roll = 0) {
    const la = lat * rad, lo = lon * rad, n = new V3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)), basis = (z, y) => { const x = y.clone().cross(z).normalize(), yy = z.clone().cross(x); return new THREE.Quaternion().setFromRotationMatrix(M4.makeBasis(x, yy, z)); };
    const q = basis(toUser, up).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), roll * rad)); return q.multiply(basis(n, new V3(0, 1, 0)).invert());
  }
  const main = body(black, sphere, 0), shell = new THREE.Mesh(sphere, new THREE.ShaderMaterial({ uniforms: main.material.uniforms, vertexShader: VS.replace('position*uRad', 'position*uRad*1.08').replace('vec4(position,1.)', 'vec4(position*1.08,1.)'), fragmentShader: SH, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); shell.frustumCulled = false; shell.renderOrder = 4.2; main.add(shell);
  // 天王星、海王星的細環
  const bands = { uranus: [[1.637, .0005, .5], [1.652, .0005, .4], [1.666, .0005, .45], [1.75, .0006, .5], [1.786, .0006, .5], [1.863, .0005, .4], [1.89, .0006, .5], [2.0, .0024, .5]], neptune: [[1.69, .02, .05], [2.15, .002, .30], [2.54, .002, .36]] };
  const thin = new THREE.Mesh(new THREE.RingGeometry(1.55, 2.62, 256, 4).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...G, uB: { value: Array.from({ length: 8 }, () => new V3()) }, uCol: { value: new V3() }, uFade: main.material.uniforms.uFade }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform vec3 uB[8],uCol; uniform float uFade; varying vec3 vL; void main(){ float r=length(vL.xz),a=0.,w=fwidth(r); for(int i=0;i<8;i++){ vec3 b=uB[i]; if(b.z>0.){ float s=max(b.y,w*1.2); a+=b.z*min(1.,b.y/w*1.2+.12)*smoothstep(s,s*.3,abs(r-b.x)); } } a+=.004*smoothstep(1.56,1.64,r)*smoothstep(2.05,1.98,r); gl_FragColor=vec4(uCol*uFade,clamp(a,0.,1.)*uFade); ${OUT} }` })); thin.frustumCulled = false; thin.renderOrder = 5; main.add(thin);
  const moons = []; let cur = null, rts = [];

  function load(p) {   // 換星球：清掉舊貼圖，排入新貼圖
    for (let i = queue.length; i--;) if (queue[i].main) queue.splice(i, 1); token++; loading = 0; rts.forEach(r => r.dispose()); rts = []; for (const m of moons) { ring.remove(m.mesh); m.mesh.material.dispose(); } moons.length = 0; cur = p; main.visible = false; if (p.id === 'saturn') return;
    const u = main.material.uniforms; u.uDet.value = 0; u.map.value = u.det.value = black; u.uNight.value = p.night || 0; u.uAir.value = p.air; u.uWarm.value = p.warm; u.uAtm.value.copy(p.atm); u.uThick.value = p.shell || .02; shell.visible = p.shell > 0; u.uCl.value = black;
    if (p.img) photo(p, u); else paint(p, u);
    const toUser = p.C.clone().negate().normalize(); main.userData.q0.copy(facing(p.face, toUser, p.A, p.roll)); thin.visible = !!p.ring; if (p.ring) { bands[p.ring].concat(Array(8).fill([0, 0, 0])).slice(0, 8).forEach((b, i) => thin.material.uniforms.uB.value[i].set(...b)); thin.material.uniforms.uCol.value.copy(p.ring === 'uranus' ? new V3(.34, .34, .35) : new V3(.36, .35, .34)); }
    for (const c of p.moons || []) { const real = { luna: 'moon', earth: 'earth' }[c.kind]; let tx; if (real) tx = smallTex(real); else { const rt = bake(c.kind, 1024); rts.push(rt); tx = rt.texture; } const mesh = body(tx, small, real || c.kind === 'io' ? 0 : 1.6), d = c.sky ? new V3(1, 0, 0).applyQuaternion(main.userData.q0) : new V3(...c.dir).normalize(); if (c.kind === 'earth') { const w = mesh.material.uniforms; w.uAir.value = 1; w.uAtm.value.set(.20, .42, .82); } mesh.userData.q0.copy(facing(c.kind === 'earth' ? [14, 118] : [6, 0], d.clone().negate(), new V3(0, 1, 0))); moons.push({ mesh, d, dist: c.d, r: c.r, sky: c.sky }); }
  }
  const QS = new THREE.Quaternion(), YA = new V3(0, 1, 0), turn = new THREE.Quaternion(), n0 = new V3(), n1 = new V3();
  function update(theta, k, lift, z, spin = 0) {   // k：0 = 遠到看不見，1 = 抵達
    const on = cur && cur.id !== 'saturn' && !busy() && k > .002; main.visible = !!on; Q1.setFromAxisAngle(cur.A, -theta);
    if (on) { turn.setFromUnitVectors(n0.copy(cur.C).normalize(), n1.copy(cur.Cv).normalize()); v.copy(cur.Cv); v.y -= lift; pose(main, v, cur.R * k, turn.multiply(Q1).multiply(main.userData.q0).multiply(QS.setFromAxisAngle(YA, spin))); }
    moons.forEach((m, i) => { m.mesh.visible = !!on; if (!on) return; const a = m.sky ? theta : .30 * Math.sin(theta * (.5 + i * .13)); v.copy(m.d).applyAxisAngle(cur.A, -a).multiplyScalar(m.dist); pose(m.mesh, v, m.r * z, m.sky ? turn.copy(Q1).multiply(m.mesh.userData.q0) : m.mesh.userData.q0); const u = m.mesh.material.uniforms; u.uHost.value.copy(cur.C); u.uHostR.value = m.sky ? 0 : cur.R * z; });
  }
  // --- 小星球 ---
  const minis = PLANETS.map(p => {
    const sat = p.id === 'saturn', t = sat ? saturnMap : p.img ? smallTex(p.id) : bake(p.id, 512, false).texture, g = new THREE.Group(), u = { map: { value: t }, uL: { value: new V3(.55, .55, .63).normalize() }, uHi: { value: 0 }, uAt: { value: p.atm }, uSq: { value: sat ? 0 : 1 }, uA: { value: 0 } };
    const m = new THREE.Mesh(small, new THREE.ShaderMaterial({ uniforms: u, transparent: true, vertexShader: 'varying vec3 vN,vV; varying vec2 vU; void main(){ vU=uv; vec4 p=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
      fragmentShader: `uniform sampler2D map; uniform vec3 uL,uAt; uniform float uHi,uSq,uA; varying vec3 vN,vV; varying vec2 vU; void main(){ vec3 c=texture2D(map,vU).rgb; c=mix(c,pow(c,vec3(2.2)),uSq); float l=max(dot(vN,uL),0.), r=pow(1.-max(dot(vN,vV),0.),2.5); gl_FragColor=vec4(c*(.16+1.25*l)+uAt*r*.5+vec3(1.,.82,.55)*r*uHi*1.4,uA); ${OUT} }` })); m.renderOrder = 11; g.add(m);
    if (sat) { m.scale.set(.72, .65, .72); const r = new THREE.Mesh(new THREE.RingGeometry(.92, 1.5, 64).rotateX(-1.2), new THREE.MeshBasicMaterial({ color: 0xcdb78f, side: THREE.DoubleSide, transparent: true, opacity: 0 })); r.renderOrder = 11; g.add(r); g.userData.ring = r; }
    g.userData.ball = m; g.userData.p = p; return g;
  });
  return { load, prefetch, update, tickBake, minis, busy, main };
}
