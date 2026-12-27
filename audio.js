// 背景音樂沿用舊版（全部即時合成、沒有音檔）；新增：碰撞聲會取目前和弦的音高，並從碰撞位置發出
const hz = m => 440 * Math.pow(2, (m - 69) / 12), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const CHORDS = [[45, 57, 60, 64, 67, 71], [41, 57, 60, 64, 67], [43, 55, 59, 62, 67, 71], [40, 55, 59, 62, 67], [38, 53, 57, 60, 64], [48, 55, 59, 64, 67]];
const BELLS = [57, 60, 62, 64, 67, 69, 72, 74, 76];
export class Sound {
  constructor() { this.ctx = null; this.M = null; this.cur = 0; this.last = 0; this.hits = 0; }
  start(music) {
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext(), len = ctx.sampleRate * 6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
      const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination); this.out = comp;
      this.rev = ctx.createConvolver(); this.rev.buffer = ir; const wet = ctx.createGain(); wet.gain.value = .8; this.rev.connect(wet).connect(comp);
      const nb = this.noise = ctx.createBuffer(1, ctx.sampleRate * .25, ctx.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 6);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.music(music);
  }
  music(on) {
    const ctx = this.ctx; if (!ctx) return; const t = ctx.currentTime;
    if (!on) { if (this.M) { const m = this.M; m.master.gain.setTargetAtTime(0, t, .6); setTimeout(() => { m.osc.forEach(o => o.stop()); m.master.disconnect(); }, 4000); this.M = null; } return; }
    if (this.M) return;
    const master = ctx.createGain(); master.gain.value = 0; master.gain.setTargetAtTime(.9, t, 3);
    const dry = ctx.createGain(); dry.gain.value = .35; master.connect(dry).connect(this.out); master.connect(this.rev);
    const delay = ctx.createDelay(2); delay.delayTime.value = .84; const fb = ctx.createGain(); fb.gain.value = .4; delay.connect(fb).connect(delay); const o2 = ctx.createGain(); o2.gain.value = .45; delay.connect(o2).connect(master);
    const osc = [];
    for (const [m, v] of [[33, .10], [40, .05]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); o.frequency.value = hz(m); g.gain.value = v; l.frequency.value = .03 + Math.random() * .03; lg.gain.value = v * .5;
      l.connect(lg).connect(g.gain); o.connect(g).connect(master); o.start(); l.start(); osc.push(o, l);
    }
    this.M = { master, delay, osc, nextChord: t + .5, nextBell: t + 9, chord: 0 };
  }
  // 高速時的低沉風聲：很輕，只用來感覺「正在移動」
  speed(e) {
    const ctx = this.ctx; if (!ctx) return;
    if (!this.air) { const len = ctx.sampleRate * 4, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0); let y = 0; for (let i = 0; i < len; i++) { y = y * .985 + (Math.random() * 2 - 1) * .05; d[i] = y * Math.min(1, i / 9000, (len - i) / 9000) ; }
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; s.loop = true; f.type = 'lowpass'; f.frequency.value = 160; g.gain.value = 0; s.connect(f).connect(g).connect(this.rev); s.start(); this.air = { f, g }; }
    this.air.g.gain.setTargetAtTime(.22 * e, ctx.currentTime, .5); this.air.f.frequency.setTargetAtTime(160 + 320 * e, ctx.currentTime, .5);
  }
  tick() {
    const M = this.M, ctx = this.ctx; if (!M) return; const now = ctx.currentTime, D = 18;
    if (M.nextChord < now - 5) M.nextChord = now + .2; if (M.nextBell < now - 5) M.nextBell = now + 2;
    while (M.nextChord < now + 1) { this.cur = M.chord; this.pad(M, M.nextChord, CHORDS[M.chord], D * 1.7); let n; do n = Math.floor(Math.random() * CHORDS.length); while (n === M.chord); M.chord = n; M.nextChord += D; }
    while (M.nextBell < now + 1) { this.bell(M, M.nextBell, BELLS[Math.floor(Math.random() * BELLS.length)], .5); M.nextBell += 8 + Math.random() * 12; }
  }
  pad(M, t, notes, dur) {
    const ctx = this.ctx, g = ctx.createGain(), lp = ctx.createBiquadFilter(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + dur * .4); g.gain.linearRampToValueAtTime(0, t + dur);
    lp.Q.value = .6; lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(700 + Math.random() * 700, t + dur * .5); lp.frequency.linearRampToValueAtTime(300, t + dur); lp.connect(g).connect(M.master);
    notes.forEach((m, i) => { const pan = ctx.createStereoPanner(), v = ctx.createGain(); pan.pan.value = i ? Math.random() * 1.6 - .8 : 0; v.gain.value = .05 / notes.length * (i ? 1 : 2.2); v.connect(pan).connect(lp);
      for (const det of i ? [-7, 7] : [0]) { const o = ctx.createOscillator(); o.type = i ? 'sawtooth' : 'triangle'; o.frequency.value = hz(m); o.detune.value = det; o.connect(v); o.start(t); o.stop(t + dur + .1); } });
  }
  bell(M, t, m, vel) {
    const ctx = this.ctx, g = ctx.createGain(), pan = ctx.createStereoPanner(); pan.pan.value = Math.random() * 1.4 - .7; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.045 * vel, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + 5); g.connect(pan); pan.connect(M.master); pan.connect(M.delay);
    for (const [k, a] of [[1, 1], [2.76, .25], [5.4, .08]]) { const o = ctx.createOscillator(), v = ctx.createGain(); o.frequency.value = hz(m) * k; v.gain.value = a; o.connect(v).connect(g); o.start(t); o.stop(t + 5.1); }
  }
  // pos：世界座標；size：公尺；rel：相對速度
  // mine：是不是使用者造成的。自然發生的碰撞聲很輕、慢慢浮現，也沒有撞擊的雜音
  hit(pos, size, rel, mine = true) {
    const scale = mine ? .7 : .28, rise = mine ? .006 : .12;
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime; if (t - this.last < .05) return; this.last = t; this.hits++;
    const ch = CHORDS[this.cur], note = ch[1 + Math.floor(Math.random() * (ch.length - 1))] + (size < .15 ? 24 : size < .5 ? 12 : size < 1.2 ? 0 : -12);
    const vol = clamp(rel / 2.5, .08, 1) * (size < .15 ? .10 : .16) * scale, dur = clamp(.9 + size * 1.6, .9, 3.5);
    const P = ctx.createPanner(); P.panningModel = 'HRTF'; P.distanceModel = 'inverse'; P.refDistance = 2.5; P.rolloffFactor = .8; P.positionX.value = pos.x; P.positionY.value = pos.y; P.positionZ.value = pos.z;
    const send = ctx.createGain(); send.gain.value = .5; P.connect(this.out); P.connect(send).connect(this.rev);
    for (const [k, a, d] of [[1, 1, 1], [2.32, .45, .6], [4.25, .22, .35], [6.63, .1, .2]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hz(note) * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a, t + rise); g.gain.exponentialRampToValueAtTime(.0001, t + dur * d); o.connect(g).connect(P); o.start(t); o.stop(t + dur * d + .02); }
    const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = this.noise; bp.type = 'bandpass'; bp.frequency.value = clamp(2600 / (.4 + size), 300, 5200); bp.Q.value = .8; ng.gain.value = mine ? vol * .5 : 0; n.connect(bp).connect(ng).connect(P); n.start(t);
    setTimeout(() => { P.disconnect(); send.disconnect(); }, (dur + .3) * 1000);
  }
  listener(m) { const ctx = this.ctx; if (!ctx) return; const L = ctx.listener, e = m.elements; if (!L.positionX) return; const s = (p, v) => p.setTargetAtTime(v, ctx.currentTime, .02); s(L.positionX, e[12]); s(L.positionY, e[13]); s(L.positionZ, e[14]); s(L.forwardX, -e[8]); s(L.forwardY, -e[9]); s(L.forwardZ, -e[10]); s(L.upX, e[4]); s(L.upY, e[5]); s(L.upZ, e[6]); }
}
