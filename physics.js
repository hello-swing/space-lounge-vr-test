// 冰岩物理：球形碰撞、旋轉、大塊牽引小塊、吸引、抓取。座標都在「星環座標」，使用者頭部在原點。
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class IceWorld {
  constructor(n, front = [0, 0, -1], seed = 11) {
    this.n = n; this.R = rng(seed); this.front = front; this.view = front;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.w = new Float32Array(n * 3);
    this.q = new Float32Array(n * 4); this.r = new Float32Array(n); this.m = new Float32Array(n);
    this.age = new Float32Array(n).fill(9); this.held = new Uint8Array(n);
    this.events = []; this.nextNudge = 9; this.t = 0;
    const R = this.R;
    for (let i = 0; i < n; i++) {
      const k = i / n;   // 30% 小、50% 中、20% 大
      this.r[i] = k < .3 ? .04 + .11 * R() : k < .85 ? .15 + .38 * R() * R() : .55 + 1.6 * R() * R();
      this.m[i] = Math.max(.002, this.r[i] ** 3 * 4);
    }
    for (let i = n - 1; i >= 0; i--) {   // 大的先放
      for (let tries = 0; tries < 60; tries++) { this.place(i, true); if (!this.overlaps(i)) break; }
      const a = R() * 6.28, b = Math.acos(2 * R() - 1), h = R() * 3.14;
      this.q.set([Math.sin(h) * Math.sin(b) * Math.cos(a), Math.sin(h) * Math.sin(b) * Math.sin(a), Math.sin(h) * Math.cos(b), Math.cos(h)], i * 4);
    }
  }
  home(i) { const r = this.r[i]; return r < .15 ? 3.5 : r < .6 ? 11 : 21; }
  overlaps(i) {
    const { p, r } = this;
    for (let j = i + 1; j < this.n; j++) { const s = r[i] + r[j], x = p[i * 3] - p[j * 3], y = p[i * 3 + 1] - p[j * 3 + 1], z = p[i * 3 + 2] - p[j * 3 + 2]; if (x * x + y * y + z * z < s * s * 1.2) return true; }
    return false;
  }
  // initial：開場分布；否則在外圍補進新的（沿前進方向優先）
  place(i, initial, dir = null) {
    const R = this.R, r = this.r[i], H = this.home(i);
    let x, y, z, d;
    do { x = R() * 2 - 1; y = R() * 2 - 1; z = R() * 2 - 1; d = Math.hypot(x, y, z); } while (d > 1 || d < .01);
    x /= d; y /= d; z /= d;
    const f = initial ? this.front : dir;
    if (f) { const w = initial ? (r < .6 ? 1.0 : .7) : 1.2; x += f[0] * w; y += f[1] * w; z += f[2] * w; d = Math.hypot(x, y, z) || 1; x /= d; y /= d; z /= d; }
    if (r > .5 && (x * this.view[0] + y * this.view[1] + z * this.view[2]) > .9) return this.place(i, initial, dir);   // 正前方留給土星
    const near = r < .15 ? .9 : r < .6 ? 2.2 : 6.5;
    const D = initial ? near + r + (H * 1.15 - near) * R() ** 1.3 : Math.min(24, H * (1.0 + .25 * R()) * (1 + (this.fs || 0) * .4));   // 飄得越快，補在越前面
    this.p.set([x * D, y * D * .8, z * D], i * 3);
    const s = .06;
    this.v.set([(R() - .5) * s, (R() - .5) * s, (R() - .5) * s], i * 3);
    const ws = .5 / (1 + r * 2);
    this.w.set([(R() - .5) * ws, (R() - .5) * ws, (R() - .5) * ws], i * 3);
    this.age[i] = initial ? 9 : 0;
  }
  // env: { flow:[x,y,z] 使用者移動速度, attract:[{p,d}], push:[{p,v,r}], hold:[{i,t}] }
  step(dt, env) {
    const { p, v, w, q, r, m, n, held, age } = this; this.events.length = 0; this.t += dt;
    if (env.view) this.view = env.view; const vw = this.view, [fx, fy, fz] = env.flow, fs = this.fs = Math.hypot(fx, fy, fz);
    held.fill(0); for (const h of env.hold) held[h.i] = 1;
    const kv = 1 - Math.exp(-dt * .05), kw = Math.exp(-dt * .02);
    const big = []; for (let i = 0; i < n; i++) if (r[i] > 1.1) big.push(i);

    for (let i = 0; i < n; i++) {
      const a = i * 3; age[i] += dt;
      if (held[i]) continue;
      p[a] -= fx * dt; p[a + 1] -= fy * dt; p[a + 2] -= fz * dt;
      let x = p[a], y = p[a + 1], z = p[a + 2], d = Math.hypot(x, y, z) || 1e-4, ax = 0, ay = 0, az = 0;
      const H = this.home(i);
      const behind = fs > .8 && (x * fx + y * fy + z * fz) / fs < 0;   // 飄移時，落到身後的早點補回前方
      if (d > (behind ? H * 1.3 : Math.max(27, H * 1.7))) { this.place(i, false, fs > .8 ? [fx / fs, fy / fs, fz / fs] : null); continue; }
      if (d > H && fs < .8) { const k = .02 * (d - H) / d; ax -= x * k; ay -= y * k; az -= z * k; }
      // 中大型岩石慢慢讓開視線正中央，土星才不會一直被擋住
      if (r[i] > .5) { const c = (x * vw[0] + y * vw[1] + z * vw[2]) / d; if (c > .9) { const sx = x / d - vw[0] * c, sy = y / d - vw[1] * c, sz = z / d - vw[2] * c, k = .035 / (Math.hypot(sx, sy, sz) + .05); ax += sx * k; ay += sy * k; az += sz * k; } }
      // 頭部周圍留白，避免岩石貼臉
      const clear = .55 + r[i] * 1.25;
      if (d < clear) { const vn = (v[a] * x + v[a + 1] * y + v[a + 2] * z) / d, k = ((clear - d) * 5 + (vn < 0 ? -vn * 4 : 0)) / d; ax += x * k; ay += y * k; az += z * k; }
      // 大塊的微弱引力
      for (const j of big) if (j !== i) { const b = j * 3, dx = p[b] - x, dy = p[b + 1] - y, dz = p[b + 2] - z, e = dx * dx + dy * dy + dz * dz; if (e < 49) { const g = .0035 * m[j] / Math.max(e, r[j] * r[j]) / Math.sqrt(e + .01); ax += dx * g; ay += dy * g; az += dz * g; } }
      let pulled = false;
      for (const A of env.attract) {
        const hx = x - A.p[0], hy = y - A.p[1], hz = z - A.p[2], hd = Math.hypot(hx, hy, hz) || 1e-3;
        if (hd > 22 || ((hx * A.d[0] + hy * A.d[1] + hz * A.d[2]) / hd < .55 && hd > 2.5)) continue;
        const tx = A.p[0] + A.d[0] * 1.8 - x, ty = A.p[1] + A.d[1] * 1.8 - y, tz = A.p[2] + A.d[2] * 1.8 - z, td = Math.hypot(tx, ty, tz) || 1e-3;
        const s = 3.4 / (1 + r[i] * 3.5) * Math.min(1, td / .6) / td;
        ax += tx * s; ay += ty * s; az += tz * s;
        const sw = .7 / (1 + td);   // 繞著手旋轉，像小漩渦
        ax += (A.d[1] * tz - A.d[2] * ty) * sw; ay += (A.d[2] * tx - A.d[0] * tz) * sw; az += (A.d[0] * ty - A.d[1] * tx) * sw;
        pulled = true;
      }
      if (pulled) { const c = Math.exp(-dt * .9); v[a] *= c; v[a + 1] *= c; v[a + 2] *= c; }
      v[a] += ax * dt + (.008 * z / 10 - v[a]) * kv; v[a + 1] += ay * dt - v[a + 1] * kv; v[a + 2] += az * dt - v[a + 2] * kv;
      w[a] *= kw; w[a + 1] *= kw; w[a + 2] *= kw;
    }
    for (const h of env.hold) {   // 抓取：用速度追目標，碰到別的岩石仍會撞開
      const a = h.i * 3, k = Math.min(14, 14 / (1 + m[h.i] * .12));
      let x = (h.t[0] - p[a]) * k, y = (h.t[1] - p[a + 1]) * k, z = (h.t[2] - p[a + 2]) * k; const s = Math.hypot(x, y, z), c = s > 14 ? 14 / s : 1;
      v[a] = x * c; v[a + 1] = y * c; v[a + 2] = z * c;
    }
    // 手撥開
    for (const h of env.push) for (let i = 0; i < n; i++) {
      if (held[i]) continue; const a = i * 3, x = p[a] - h.p[0], y = p[a + 1] - h.p[1], z = p[a + 2] - h.p[2], s = r[i] + h.r, e = x * x + y * y + z * z;
      if (e >= s * s) continue; const d = Math.sqrt(e) || 1e-3, nx = x / d, ny = y / d, nz = z / d;
      const vn = (v[a] - h.v[0]) * nx + (v[a + 1] - h.v[1]) * ny + (v[a + 2] - h.v[2]) * nz;
      if (vn < 0) { const j = -vn * 1.3 / (1 + m[i] * .4); v[a] += nx * j; v[a + 1] += ny * j; v[a + 2] += nz * j; if (-vn > .15) this.events.push({ i, j: -1, hand: h.id, x: p[a] - nx * r[i], y: p[a + 1] - ny * r[i], z: p[a + 2] - nz * r[i], rel: -vn, size: r[i] }); }
    }
    for (let i = 0; i < n * 3; i++) p[i] += v[i] * dt;

    // 兩兩碰撞（200 顆 ≈ 2 萬對，每格成本很低）
    for (let i = 0; i < n; i++) {
      const a = i * 3, xi = p[a], yi = p[a + 1], zi = p[a + 2], ri = r[i];
      for (let j = i + 1; j < n; j++) {
        const b = j * 3, s = (ri + r[j]) * .93, x = p[b] - xi; if (x > s || x < -s) continue;
        const y = p[b + 1] - yi; if (y > s || y < -s) continue; const z = p[b + 2] - zi, e = x * x + y * y + z * z; if (e >= s * s) continue;
        this.collide(i, j, x, y, z, Math.sqrt(e) || 1e-3, s);
      }
    }
    for (let i = 0; i < n; i++) {
      const a = i * 3, b = i * 4, x = w[a] * dt * .5, y = w[a + 1] * dt * .5, z = w[a + 2] * dt * .5, X = q[b], Y = q[b + 1], Z = q[b + 2], W = q[b + 3];
      const nx = X + x * W + y * Z - z * Y, ny = Y + y * W + z * X - x * Z, nz = Z + z * W + x * Y - y * X, nw = W - x * X - y * Y - z * Z, l = 1 / Math.hypot(nx, ny, nz, nw);
      q[b] = nx * l; q[b + 1] = ny * l; q[b + 2] = nz * l; q[b + 3] = nw * l;
    }
    if (this.t > this.nextNudge) this.nudge();
    if (this.t > (this.nextFill || 0)) { this.nextFill = this.t + .06; this.refill(); }
  }
  collide(i, j, x, y, z, d, s) {
    const { p, v, w, r, m, held } = this, a = i * 3, b = j * 3, nx = x / d, ny = y / d, nz = z / d;
    const ia = 1 / (m[i] * (held[i] ? 30 : 1)), ib = 1 / (m[j] * (held[j] ? 30 : 1)), it = ia + ib, pen = (s - d) * .6 / it;
    p[a] -= nx * pen * ia; p[a + 1] -= ny * pen * ia; p[a + 2] -= nz * pen * ia; p[b] += nx * pen * ib; p[b + 1] += ny * pen * ib; p[b + 2] += nz * pen * ib;
    // 接觸點相對速度（含自轉）
    const cx = w[a] * r[i] + w[b] * r[j], cy = w[a + 1] * r[i] + w[b + 1] * r[j], cz = w[a + 2] * r[i] + w[b + 2] * r[j];
    let rx = v[b] - v[a], ry = v[b + 1] - v[a + 1], rz = v[b + 2] - v[a + 2]; const vn = rx * nx + ry * ny + rz * nz; if (vn >= 0) return;
    const J = -(1 + .55) * vn / it;
    rx -= vn * nx + (cy * nz - cz * ny); ry -= vn * ny + (cz * nx - cx * nz); rz -= vn * nz + (cx * ny - cy * nx);
    const vt = Math.hypot(rx, ry, rz) || 1e-6, Jt = Math.min(.35 * J, vt / (it * 3.5)), tx = -rx / vt * Jt, ty = -ry / vt * Jt, tz = -rz / vt * Jt;
    const Ix = J * nx + tx, Iy = J * ny + ty, Iz = J * nz + tz;
    v[a] -= Ix * ia; v[a + 1] -= Iy * ia; v[a + 2] -= Iz * ia; v[b] += Ix * ib; v[b + 1] += Iy * ib; v[b + 2] += Iz * ib;
    const ka = 2.5 / r[i] * ia, kb = 2.5 / r[j] * ib, ox = ny * tz - nz * ty, oy = nz * tx - nx * tz, oz = nx * ty - ny * tx;
    w[a] -= ox * ka; w[a + 1] -= oy * ka; w[a + 2] -= oz * ka; w[b] -= ox * kb; w[b + 1] -= oy * kb; w[b + 2] -= oz * kb;
    for (const c of [a, b]) { const s = Math.hypot(w[c], w[c + 1], w[c + 2]); if (s > 6) { w[c] *= 6 / s; w[c + 1] *= 6 / s; w[c + 2] *= 6 / s; } }
    if (vn < -.12) this.events.push({ i, j, x: p[a] + nx * r[i], y: p[a + 1] + ny * r[i], z: p[a + 2] + nz * r[i], rel: -vn, size: Math.min(r[i], r[j]) });
  }
  // 視野前方的岩石不夠時，把背後看不到的移到前方外圍（從零放大出現），避免越玩越空
  refill() {
    const { p, r, n, held } = this, f = this.view, cls = [[0, .15, .45], [.15, .55, .5], [.55, 9, .45]];
    for (const [lo, hi, want] of cls) {
      let tot = 0, front = 0, far = -1, fd = 0;
      for (let i = 0; i < n; i++) { if (r[i] < lo || r[i] >= hi) continue; tot++; const a = i * 3, d = Math.hypot(p[a], p[a + 1], p[a + 2]) || 1, c = (p[a] * f[0] + p[a + 1] * f[1] + p[a + 2] * f[2]) / d; if (c > .62) front++; else if (c < .3 && !held[i] && d > fd) { fd = d; far = i; } }
      if (front < tot * want && far >= 0) {
        let k = 0; do { this.place(far, false, f); const a = far * 3, d = Math.hypot(p[a], p[a + 1], p[a + 2]); if ((p[a] * f[0] + p[a + 1] * f[1] + p[a + 2] * f[2]) / d > .62) break; } while (++k < 12);
        const a = far * 3, s = .8 + .2 * this.R(), d = .55 + .45 * s; for (let c = 0; c < 3; c++) p[a + c] *= d;
      }
    }
  }
  // 沒人互動時也會發生的小事件：讓前方一顆緩緩撞向另一顆
  nudge() {
    this.nextNudge = this.t + 14 + this.R() * 14; const { p, v, r, n } = this, f = this.front;
    const ok = []; for (let i = 0; i < n; i++) { const a = i * 3, d = Math.hypot(p[a], p[a + 1], p[a + 2]); if (r[i] > .2 && d > 3 && d < 15 && (p[a] * f[0] + p[a + 1] * f[1] + p[a + 2] * f[2]) / d > .6) ok.push(i); }
    if (ok.length < 2) return; const j = ok[Math.floor(this.R() * ok.length)]; let best = -1, bd = 1e9;
    for (const i of ok) if (i !== j) { const d = Math.hypot(p[i * 3] - p[j * 3], p[i * 3 + 1] - p[j * 3 + 1], p[i * 3 + 2] - p[j * 3 + 2]); if (d < bd) { bd = d; best = i; } }
    const a = best * 3, b = j * 3; for (let k = 0; k < 3; k++) v[a + k] = v[b + k] + (p[b + k] - p[a + k]) / bd * .7;
  }
  pick(o, d, maxAng = .05) {
    let best = -1, bs = 1e9; const { p, r, n } = this;
    for (let i = 0; i < n; i++) {
      const a = i * 3, x = p[a] - o[0], y = p[a + 1] - o[1], z = p[a + 2] - o[2], e = Math.hypot(x, y, z);
      if (e < r[i] + .09) return i;
      const t = x * d[0] + y * d[1] + z * d[2]; if (t < .1 || t > 24) continue;
      const off = Math.max(0, Math.sqrt(Math.max(0, e * e - t * t)) - r[i]) / t; if (off > maxAng) continue;
      const s = off * 40 + t * .12; if (s < bs) { bs = s; best = i; }
    }
    return best;
  }
}
