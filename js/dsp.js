// DEAP SLEAP — sound engine (AudioWorklet). Port of the iPhone app's generators.
// Binaural beat with drift, single tone (continuous or pulsed), brown/pink/white noise,
// and the live atmosphere: calm pad, singing bowls, ocean, rain, thunder.

class Pink {
  constructor() { this.b = new Float64Array(7); }
  next(w) {
    const b = this.b;
    b[0] = 0.99886 * b[0] + w * 0.0555179; b[1] = 0.99332 * b[1] + w * 0.0750759;
    b[2] = 0.969 * b[2] + w * 0.153852;    b[3] = 0.8665 * b[3] + w * 0.3104856;
    b[4] = 0.55 * b[4] + w * 0.5329522;    b[5] = -0.7616 * b[5] - w * 0.016898;
    const o = (b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + w * 0.5362) * 0.08;
    b[6] = w * 0.115926; return o;
  }
}
const ease = x => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x)));
const TWO_PI = Math.PI * 2;

class Binaural {
  constructor(sr) {
    Object.assign(this, { sr, leftHz: 90, rightHz: 94, volume: 0.25, enabled: false, driftOn: false,
      driftMode: 'wander', driftMin: 1.5, driftMax: 8, driftPace: 6, pitchWander: 10, resetDrift: true,
      liveL: 90, liveR: 94, pL: 0, pR: 0, fL: 90, fR: 94, gain: 0, t: 0, dFrom: 4, phase0: 0,
      segFrom: 4, segTo: 4, segT0: 0, segDur: 60, hasSeg: false, cFrom: 0, cTo: 0, cT0: 0, cDur: 60, cHas: false });
    this.kF = 1 - Math.exp(-1 / (0.05 * sr)); this.kG = 1 - Math.exp(-1 / (0.4 * sr));
  }
  newSeg(from, lowerQuarter) {
    const lo = this.driftMin, hi = lowerQuarter ? this.driftMin + (this.driftMax - this.driftMin) * 0.25 : this.driftMax;
    this.segFrom = from; this.segTo = lo + Math.random() * (hi - lo); this.segT0 = this.t;
    this.segDur = Math.max(10, this.driftPace * 60 * (0.6 + Math.random() * 0.8)); this.hasSeg = true;
  }
  carrierOffset() {
    const span = Math.max(5, this.pitchWander);
    if (!this.cHas || this.t - this.cT0 >= this.cDur) {
      this.cFrom = this.cHas ? this.cTo : 0;
      let to = (Math.random() * 2 - 1) * span;
      if (Math.abs(to - this.cFrom) < 5) {
        to = this.cFrom + (to >= this.cFrom ? 5 : -5);
        if (Math.abs(to) > span) to = this.cFrom + (to > this.cFrom ? -5 : 5);
      }
      this.cTo = Math.min(span, Math.max(-span, to)); this.cT0 = this.t;
      this.cDur = Math.max(12, this.driftPace * 60 * (0.5 + Math.random())); this.cHas = true;
    }
    return this.cFrom + (this.cTo - this.cFrom) * ease((this.t - this.cT0) / this.cDur);
  }
  driftBeat() {
    const m = this.driftMode;
    if (m === 'sweep') {
      const w = Math.PI / Math.max(30, this.driftPace * 60);
      return this.driftMin + (this.driftMax - this.driftMin) * (0.5 - 0.5 * Math.cos(this.phase0 + this.t * w));
    }
    if (m === 'descend') {
      const total = this.driftPace * 240;
      if (this.t < total) {
        const start = this.dFrom > this.driftMin ? this.dFrom : this.driftMax;
        return start + (this.driftMin - start) * ease(this.t / total);
      }
      if (!this.hasSeg || this.t - this.segT0 >= this.segDur) this.newSeg(this.hasSeg ? this.segTo : this.driftMin, true);
    } else {
      if (!this.hasSeg) this.newSeg(this.dFrom, false);
      else if (this.t - this.segT0 >= this.segDur) this.newSeg(this.segTo, false);
    }
    const v = this.segFrom + (this.segTo - this.segFrom) * ease((this.t - this.segT0) / this.segDur);
    return m === 'wander' ? v : Math.min(this.driftMax, Math.max(0.1, v));
  }
  render(n, L, R) {
    const left = this.leftHz, right = this.rightHz;
    let tR = right, tL = left;
    if (this.driftOn) {
      if (this.resetDrift) {
        this.resetDrift = false; this.t = 0; this.hasSeg = false; this.cHas = false;
        this.dFrom = Math.abs(this.fR - this.fL);
        const span = Math.max(0.0001, this.driftMax - this.driftMin);
        const r = Math.min(1, Math.max(0, (this.dFrom - this.driftMin) / span));
        this.phase0 = Math.acos(1 - 2 * r);
      }
      this.t += n / this.sr;
      const dir = right >= left ? 1 : -1;
      tL = Math.max(20, left + this.carrierOffset());
      tR = Math.max(20, tL + dir * Math.max(0.1, this.driftBeat()));
    }
    this.liveL = tL; this.liveR = tR;
    const gT = this.enabled ? this.volume * 0.5 : 0;
    if (gT === 0 && this.gain < 1e-5) { this.gain = 0; return; }
    const sr = this.sr, kF = this.kF, kG = this.kG;
    for (let i = 0; i < n; i++) {
      this.fL += (tL - this.fL) * kF; this.fR += (tR - this.fR) * kF; this.gain += (gT - this.gain) * kG;
      this.pL += TWO_PI * this.fL / sr; if (this.pL >= TWO_PI) this.pL -= TWO_PI;
      this.pR += TWO_PI * this.fR / sr; if (this.pR >= TWO_PI) this.pR -= TWO_PI;
      L[i] += Math.sin(this.pL) * this.gain; R[i] += Math.sin(this.pR) * this.gain;
    }
  }
}

const CHORD_LEVEL = 0.75, TONE_IN_CHORDS = 0.45;
class Tone {
  constructor(sr) {
    Object.assign(this, { hz: 528, volume: 0.2, enabled: false, pulse: true, bpm: 70, duty: 0.4, warm: false, chords: false, chordVol: 0.6, chordMode: 'gen', cg: 0,
      lit: false, p: 0, f: 528, env: 0, gain: 0, beatPos: 0, was: false });
    // chord mode: I IV vi ii V IV, tuned to whatever frequency the tone is on
    this.sr = sr; this.voices = []; this.chordLeft = 0; this.cycle = []; this.cycleN = 0; this.chordName = '';
    this.kAtt = 1 - Math.exp(-1 / (1.4 * sr)); this.kRel = 1 - Math.exp(-1 / (0.9 * sr));
    this.cLPL = 0; this.cLPR = 0; this.cLP2L = 0; this.cLP2R = 0; this.cLPk = 1 - Math.exp(-2 * Math.PI * 1100 / sr);
    this.dt = 1 / sr;
    this.kF = 1 - Math.exp(-1 / (0.03 * sr)); this.kG = 1 - Math.exp(-1 / (0.2 * sr));
    this.kA = 1 - Math.exp(-1 / (0.004 * sr)); this.kR = 1 - Math.exp(-1 / (0.015 * sr));
  }
  // Generative chord mode: chords from the major key built on the tone's own frequency, chosen one at a time with
  // gentle voice-leading, so the progression keeps wandering and never settles into a loop.
  nextChord() {
    const SC = [0, 2, 4, 5, 7, 9, 11], NAMES = ['I', 'ii', 'iii', 'IV', 'V', 'vi'];
    // where each chord likes to go next (degree index -> weights over I ii iii IV V vi)
    const MOVES = [[0, 3, 2, 5, 4, 5], [2, 0, 1, 4, 5, 3], [2, 2, 0, 4, 2, 5], [5, 4, 2, 0, 4, 4], [5, 3, 2, 4, 0, 5], [3, 5, 3, 5, 3, 0]];
    let d, kind = '';
    if (this.chordMode === 'classic') {
      // classic: I IV vi ii V IV, back to I; after the first pass the middle chords reshuffle
      if (!this.cycle.length) {
        const mid = [3, 5, 1, 4, 3];
        if (this.cycleN++ > 0) for (let i = mid.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mid[i], mid[j]] = [mid[j], mid[i]]; }
        this.cycle = [0, ...mid];
      }
      d = this.cycle.shift();
    } else {
      const prev = this.deg == null ? 0 : this.deg;
      this.recent = this.recent || [];
      let w = MOVES[prev].map((x, k) => x * (this.recent.includes(k) ? 0.35 : 1));
      if (this.deg == null) w = [1, 0, 0, 0, 0, 0];
      let pick = Math.random() * w.reduce((a, b) => a + b); d = 0;
      while (pick > w[d]) { pick -= w[d]; d++; }
      this.recent.push(d); if (this.recent.length > 3) this.recent.shift();
      // colour: plain, add9, 7th, sus2, sus4, 6 — picked fresh every time
      const kinds = d === 4 ? ['', 'sus4', 'add9', 'sus2'] : ['', 'add9', '7', 'sus2', '6', 'add9'];
      kind = kinds[Math.floor(Math.random() * kinds.length)];
    }
    this.deg = d;
    const deg = k => SC[(d + k) % 7] + 12 * Math.floor((d + k) / 7);
    let tones = [deg(0), deg(2), deg(4)];
    if (kind === 'sus2') tones[1] = deg(1); if (kind === 'sus4') tones[1] = deg(3);
    if (kind === '7') tones.push(deg(6)); if (kind === 'add9') tones.push(deg(1) + 12); if (kind === '6') tones.push(deg(5));
    this.chordName = NAMES[d] + (kind === '7' && (d === 0 || d === 3) ? 'maj7' : kind);
    for (const v of this.voices) if (v.on) { v.on = false; v.rel = 0; v.envAt = v.env; }
    // key centre: the tone's frequency moved by octaves to 65–130 Hz
    let key = this.hz; while (key >= 130) key /= 2; while (key < 65) key *= 2;
    const f = st => key * Math.pow(2, st / 12);
    // bass: chord root kept low and supportive (55–110 Hz). Upper voices sit around a centre that follows the
    // tone's frequency (higher tone, higher chords: 174 Hz -> ~190, 528 Hz -> ~300, 963 Hz -> ~430), spread low-mid to mid-high
    let bass = f(tones[0]); while (bass >= 110) bass /= 2; while (bass < 55) bass *= 2;
    const home = Math.min(440, Math.max(180, 110 + this.hz * 0.36));
    const centre = this.centre || home, upper = [];
    const pcs = tones.slice(1).concat([tones[0] + 12]);
    for (const st of pcs) {
      let fr = f(st); while (fr > centre * 1.42) fr /= 2; while (fr < centre / 1.42) fr *= 2;
      upper.push(fr);
    }
    this.centre = home * 0.7 + (upper.reduce((a, b) => a + b, 0) / upper.length) * 0.3;
    this.cLPk = 1 - Math.exp(-2 * Math.PI * Math.min(3200, Math.max(1800, home * 6)) / this.sr);
    const all = [bass, ...upper];
    all.forEach((fr, k) => this.voices.push({ ratio: fr / this.hz, ph: [Math.random(), Math.random(), Math.random()], env: 0, age: 0, on: true, rel: 0, envAt: 0,
      pan: k === 0 ? 0.5 : 0.25 + 0.5 * ((k - 1) / Math.max(1, all.length - 2)), amp: k === 0 ? 0.5 : 0.34 }));
    this.chordLeft = this.chordMode === 'classic' ? 11 + Math.random() * 3 : 14 + Math.random() * 8;
  }
  renderChords(n, L, R) {
    if (this.chords && this.enabled) {
      this.chordLeft -= n * this.dt;
      if (this.chordLeft <= 0 || !this.voices.some(v => v.on)) this.nextChord();
    } else {
      for (const v of this.voices) if (v.on) { v.on = false; v.rel = 0; v.envAt = v.env; }
      this.deg = null; this.recent = []; this.centre = 0; this.chordName = ''; this.cycle = []; this.cycleN = 0;
    }
    if (!this.voices.length) return;
    const dt = this.dt, sr = this.sr, det = [0.9975, 1, 1.0025], cgT = this.enabled && this.chords ? this.chordVol * CHORD_LEVEL : 0;
    const ATT = 7 * sr, REL = 10 * sr;
    for (let i = 0; i < n; i++) {
      let l = 0, r = 0;
      this.cg += (cgT - this.cg) * this.kG; const g = this.cg;
      for (const v of this.voices) {
        // slow S-curves: about 7 s to swell in, 10 s to fade away
        if (v.on) { v.age++; v.env = v.age >= ATT ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * v.age / ATT); }
        else { v.rel++; v.env = v.rel >= REL ? 0 : v.envAt * (0.5 + 0.5 * Math.cos(Math.PI * v.rel / REL)); }
        if (v.env <= 0) continue;
        const f = this.f * v.ratio; let s = 0;
        for (let d = 0; d < 3; d++) {
          v.ph[d] += f * det[d] * dt; if (v.ph[d] >= 1) v.ph[d] -= 1;
          const ph = TWO_PI * v.ph[d]; s += Math.sin(ph) + 0.2 * Math.sin(2 * ph) + 0.05 * Math.sin(3 * ph);
        }
        s *= v.env * v.amp / 3; l += s * (1 - v.pan); r += s * v.pan;
      }
      // warm: two gentle low-pass stages
      this.cLPL += (l - this.cLPL) * this.cLPk; this.cLPR += (r - this.cLPR) * this.cLPk;
      this.cLP2L += (this.cLPL - this.cLP2L) * this.cLPk; this.cLP2R += (this.cLPR - this.cLP2R) * this.cLPk;
      L[i] += this.cLP2L * g; R[i] += this.cLP2R * g;
    }
    this.voices = this.voices.filter(v => v.on || v.env > 1e-5);
  }
  render(n, L, R) {
    const on = this.enabled;
    if (on && !this.was) { this.beatPos = 0; this.env = 0; }
    this.was = on;
    // with chord mode on the tone sits back inside the chords; its own volume still sets how far
    const gT = on ? this.volume * 0.4 * (this.chords ? TONE_IN_CHORDS : 1) : 0;
    if (gT === 0 && this.gain < 1e-5 && !this.voices.length && !(on && this.chords)) { this.gain = 0; this.lit = false; this.cg = 0; return; }
    const period = 60 / Math.max(1, this.bpm);
    const onLen = Math.max(0.04, period * Math.min(0.95, Math.max(0.05, this.duty)));
    for (let i = 0; i < n; i++) {
      this.f += (this.hz - this.f) * this.kF; this.gain += (gT - this.gain) * this.kG;
      this.beatPos += this.dt; if (this.beatPos >= period) this.beatPos %= period;
      const eT = this.pulse ? (this.beatPos < onLen ? 1 : 0) : 1;
      this.env += (eT - this.env) * (eT > this.env ? this.kA : this.kR);
      this.p += this.f * this.dt; if (this.p >= 1) this.p -= 1;
      const s = this.warm ? (1 - 4 * Math.abs(this.p - 0.5)) : Math.sin(TWO_PI * this.p);
      const v = s * this.env * this.gain; L[i] += v; R[i] += v;
    }
    this.lit = this.env > 0.5;
    this.renderChords(n, L, R);
  }
}

class Noise {
  constructor(sr) {
    Object.assign(this, { brown: 0, pink: 0, white: 0, gB: 0, gP: 0, gW: 0, bL: 0, bR: 0, pkL: new Pink(), pkR: new Pink() });
    this.kG = 1 - Math.exp(-1 / (0.5 * sr));
  }
  render(n, L, R) {
    const tB = this.brown, tP = this.pink, tW = this.white, k = this.kG;
    if (tB + tP + tW === 0 && this.gB + this.gP + this.gW < 1e-5) { this.gB = this.gP = this.gW = 0; return; }
    for (let i = 0; i < n; i++) {
      this.gB += (tB - this.gB) * k; this.gP += (tP - this.gP) * k; this.gW += (tW - this.gW) * k;
      const wl = Math.random() * 2 - 1, wr = Math.random() * 2 - 1;
      this.bL = (this.bL + 0.02 * wl) / 1.02; this.bR = (this.bR + 0.02 * wr) / 1.02;
      L[i] += wl * 0.25 * this.gW + this.bL * 3.2 * this.gB + this.pkL.next(wl) * this.gP;
      R[i] += wr * 0.25 * this.gW + this.bR * 3.2 * this.gB + this.pkR.next(wr) * this.gP;
    }
  }
}

class Atmos {
  constructor(sr) {
    this.sr = sr; this.dt = 1 / sr;
    this.vol = [0, 0, 0, 0, 0]; this.g = [0, 0, 0, 0, 0];   // pad, bowls, ocean, rain, thunder
    this.kG = 1 - Math.exp(-1 / (1.5 * sr)); this.kGlide = 1 - Math.exp(-1 / (4 * sr)); this.kAtt = 1 - Math.exp(-1 / (0.35 * sr));
    this.t = 0;
    this.chords = [[73.42, 146.83, 220, 277.18, 329.63], [61.74, 123.47, 185, 220, 329.63], [49, 98, 146.83, 220, 277.18], [55, 110, 164.81, 246.94, 329.63]];
    this.detune = [0.9965, 1, 1.0035]; this.chordIdx = 0; this.nextChord = 0;
    this.vf = [73.42, 146.83, 220, 277.18, 329.63]; this.vp = new Float64Array(15); this.padL = 0; this.padR = 0;
    this.pitches = [110, 146.83, 164.81, 220, 246.94, 293.66, 329.63]; this.ratios = [1, 2.71, 5.15, 8.4];
    this.partialAmp = [1, 0.45, 0.2, 0.07]; this.bDec = [9, 4.5, 2, 0.9].map(d => Math.exp(-1 / (d * sr)));
    this.bF = new Float64Array(6); this.bA = new Float64Array(24); this.bP = new Float64Array(24);
    this.bPan = new Float64Array(6).fill(0.5); this.bShim = new Float64Array(6).fill(2); this.bSlot = 0; this.bNext = 0;
    this.oPkL = new Pink(); this.oPkR = new Pink(); this.oL = 0; this.oR = 0; this.wPhase = 0; this.wLen = 9;
    this.rLPL = 0; this.rLPR = 0; this.dropL = 0; this.dropR = 0;
    Object.assign(this, { thNext: 0, thEnv: 0, thPeak: 1, thDecay: 0.9999, thAttack: false, thBrL: 0, thBrR: 0,
      thLPL: 0, thLPR: 0, thLP2L: 0, thLP2R: 0, crack: 0, crLPL: 0, crLPR: 0, rollF: 0.5 });
  }
  strike() {
    const s = this.bSlot; this.bSlot = (this.bSlot + 1) % 6;
    this.bF[s] = this.pitches[Math.floor(Math.random() * this.pitches.length)];
    const vel = 0.55 + Math.random() * 0.45;
    for (let q = 0; q < 4; q++) { this.bA[s * 4 + q] = this.partialAmp[q] * vel; this.bP[s * 4 + q] = 0; }
    this.bPan[s] = 0.2 + Math.random() * 0.6; this.bShim[s] = 1.2 + Math.random() * 3.5;
  }
  render(n, L, R) {
    const v = this.vol, g = this.g;
    if (v[0] + v[1] + v[2] + v[3] + v[4] === 0 && g[0] + g[1] + g[2] + g[3] + g[4] < 1e-5) {
      g.fill(0); this.t += n * this.dt; return;
    }
    const sr = this.sr, dt = this.dt, kG = this.kG;
    if (this.t >= this.nextChord) { this.chordIdx = (this.chordIdx + 1) % 4; this.nextChord = this.t + 16 + Math.random() * 10; }
    const target = this.chords[this.chordIdx];
    const cutoff = 750 + 550 * Math.sin(TWO_PI * 0.021 * this.t);
    const aPad = 1 - Math.exp(-TWO_PI * cutoff / sr);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 5; k++) g[k] += (v[k] - g[k]) * kG;
      let l = 0, r = 0;
      const t = this.t;
      if (g[0] > 1e-5) {
        let pl = 0, pr = 0;
        for (let vo = 0; vo < 5; vo++) {
          this.vf[vo] += (target[vo] - this.vf[vo]) * this.kGlide;
          const swell = 0.6 + 0.4 * Math.sin(TWO_PI * (0.045 + 0.013 * vo) * t + vo * 1.7);
          const pan = 0.2 + 0.15 * vo;
          for (let d = 0; d < 3; d++) {
            const k = vo * 3 + d;
            this.vp[k] += this.vf[vo] * this.detune[d] * dt; if (this.vp[k] >= 1) this.vp[k] -= 1;
            const ph = TWO_PI * this.vp[k];
            const s = (Math.sin(ph) + 0.3 * Math.sin(2 * ph) + 0.12 * Math.sin(3 * ph)) * swell;
            const p = Math.min(1, Math.max(0, pan + (d - 1) * 0.25));
            pl += s * (1 - p); pr += s * p;
          }
        }
        this.padL += (pl - this.padL) * aPad; this.padR += (pr - this.padR) * aPad;
        l += this.padL * 0.07 * g[0]; r += this.padR * 0.07 * g[0];
      }
      if (g[1] > 1e-5) {
        if (t >= this.bNext) { this.strike(); this.bNext = t + 5 + Math.random() * 8; }
        for (let s = 0; s < 6; s++) {
          if (this.bF[s] <= 0) continue;
          let vv = 0;
          for (let q = 0; q < 4; q++) {
            const k = s * 4 + q, a = this.bA[k];
            if (a < 1e-5) continue;
            this.bP[k] += this.bF[s] * this.ratios[q] * dt; if (this.bP[k] >= 1) this.bP[k] -= 1;
            vv += Math.sin(TWO_PI * this.bP[k]) * a; this.bA[k] = a * this.bDec[q];
          }
          vv *= 1 + 0.22 * Math.sin(TWO_PI * this.bShim[s] * t);
          l += vv * (1 - this.bPan[s]) * 0.3 * g[1]; r += vv * this.bPan[s] * 0.3 * g[1];
        }
      }
      if (g[2] > 1e-5) {
        this.wPhase += dt / this.wLen;
        if (this.wPhase >= 1) { this.wPhase -= 1; this.wLen = 7 + Math.random() * 6; }
        const env = w => (w < 0.35 ? (w / 0.35) ** 2 : Math.exp(-(w - 0.35) * 4.5));
        const eL = env(this.wPhase), eR = env((this.wPhase + 0.06) % 1);
        this.oL += (this.oPkL.next(Math.random() * 2 - 1) - this.oL) * (0.012 + 0.09 * eL);
        this.oR += (this.oPkR.next(Math.random() * 2 - 1) - this.oR) * (0.012 + 0.09 * eR);
        l += this.oL * (0.2 + eL) * 1.4 * g[2]; r += this.oR * (0.2 + eR) * 1.4 * g[2];
      }
      if (g[3] > 1e-5) {
        const wl = Math.random() * 2 - 1, wr = Math.random() * 2 - 1;
        this.rLPL += (wl - this.rLPL) * 0.12; this.rLPR += (wr - this.rLPR) * 0.12;
        if (Math.random() < 0.0008) this.dropL = 0.5 + Math.random() * 0.5;
        if (Math.random() < 0.0008) this.dropR = 0.5 + Math.random() * 0.5;
        this.dropL *= 0.993; this.dropR *= 0.993;
        l += ((wl - this.rLPL) * 0.1 + this.rLPL * 0.09 + wl * this.dropL * 0.3) * 1.3 * g[3];
        r += ((wr - this.rLPR) * 0.1 + this.rLPR * 0.09 + wr * this.dropR * 0.3) * 1.3 * g[3];
      }
      if (g[4] > 1e-5) {
        if (t >= this.thNext) {
          this.thAttack = true; this.thPeak = 0.55 + Math.random() * 0.45;
          this.thDecay = Math.exp(-1 / ((5 + Math.random() * 6) * sr));
          this.crack = Math.random() < 0.45 ? 1 : 0; this.rollF = 0.25 + Math.random() * 0.8;
          this.thNext = t + 16 + Math.random() * 32;
        }
        if (this.thAttack) { this.thEnv += (this.thPeak - this.thEnv) * this.kAtt; if (this.thEnv >= this.thPeak * 0.97) this.thAttack = false; }
        else this.thEnv *= this.thDecay;
        const wl = Math.random() * 2 - 1, wr = Math.random() * 2 - 1;
        this.thBrL = (this.thBrL + 0.02 * wl) / 1.02; this.thBrR = (this.thBrR + 0.02 * wr) / 1.02;
        this.thLPL += (this.thBrL - this.thLPL) * 0.03; this.thLP2L += (this.thLPL - this.thLP2L) * 0.03;
        this.thLPR += (this.thBrR - this.thLPR) * 0.03; this.thLP2R += (this.thLPR - this.thLP2R) * 0.03;
        const amp = 0.08 + this.thEnv * (0.6 + 0.4 * Math.sin(TWO_PI * this.rollF * t));
        this.crack *= 0.99985;
        this.crLPL += (wl - this.crLPL) * 0.25; this.crLPR += (wr - this.crLPR) * 0.25;
        l += (this.thLP2L * amp * 8 + this.crLPL * this.crack * this.thEnv * 0.12) * g[4];
        r += (this.thLP2R * amp * 8 + this.crLPR * this.crack * this.thEnv * 0.12) * g[4];
      }
      L[i] += Math.tanh(l); R[i] += Math.tanh(r);
      this.t += dt;
    }
  }
}


// ================================================================= Soundscape rooms, all generated live
class SVF {
  constructor() { this.ic1 = 0; this.ic2 = 0; this.a1 = 1; this.a2 = 0; this.a3 = 0; }
  set(f, q, sr) { const g = Math.tan(Math.PI * Math.min(f, sr * 0.45) / sr), k = 1 / q; this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2; }
  run(x) { const v3 = x - this.ic2, v1 = this.a1 * this.ic1 + this.a2 * v3, v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - this.ic1; this.ic2 = 2 * v2 - this.ic2; this.bp = v1; this.lp = v2; return v1; }
}
class Verb {   // small Freeverb-style hall
  constructor(sr, size = 0.86, damp = 0.4) {
    const s = sr / 44100, C = [1116, 1188, 1277, 1356, 1422, 1491], AP = [556, 441, 341];
    this.c = [0, 1].map(ch => C.map(n => ({ b: new Float32Array(Math.round((n + ch * 23) * s)), i: 0, f: 0 })));
    this.a = [0, 1].map(ch => AP.map(n => ({ b: new Float32Array(Math.round((n + ch * 23) * s)), i: 0 })));
    this.fb = size; this.d = damp;
  }
  run(x, ch) {
    let o = 0; x *= 0.03;
    for (const c of this.c[ch]) { const y = c.b[c.i]; c.f = y * (1 - this.d) + c.f * this.d; c.b[c.i] = x + c.f * this.fb; if (++c.i >= c.b.length) c.i = 0; o += y; }
    for (const a of this.a[ch]) { const y = a.b[a.i]; a.b[a.i] = o + y * 0.5; if (++a.i >= a.b.length) a.i = 0; o = y - o; }
    return o;
  }
}
const THIN = (() => {   // a thin, soft saw: six harmonics, rolled off
  const t = new Float32Array(2049);
  for (let i = 0; i <= 2048; i++) { let v = 0; for (let k = 1; k <= 6; k++) v += Math.sin(TWO_PI * k * i / 2048) / (k * k * 0.6 + k * 0.4); t[i] = v * 0.75; }
  return t;
})();
const thin = p => { const x = p * 2048, i = x | 0; return THIN[i] + (THIN[i + 1] - THIN[i]) * (x - i); };
class Drops {   // tiny decaying sine blips: raindrops, bubbles
  constructor(sr, n = 64) { this.sr = sr; this.p = Array.from({ length: n }, () => ({ a: 0, f: 0, ph: 0, d: 0, r: 1, pan: 0.5 })); this.i = 0; this.o = [0, 0]; }
  spawn(f, amp, dur, pan, rise) { const v = this.p[this.i++ % this.p.length]; v.a = amp; v.f = f; v.ph = 0; v.d = Math.exp(-1 / (dur * this.sr)); v.r = rise; v.pan = pan; }
  tick() {
    let l = 0, r = 0;
    for (const v of this.p) {
      if (v.a < 1e-5) continue;
      v.ph += v.f / this.sr; if (v.ph >= 1) v.ph -= 1; v.f *= v.r;
      const s = Math.sin(TWO_PI * v.ph) * v.a; v.a *= v.d; l += s * (1 - v.pan); r += s * v.pan;
    }
    this.o[0] = l; this.o[1] = r; return this.o;
  }
}
const SINT = (() => { const t = new Float32Array(4097); for (let i = 0; i <= 4096; i++) t[i] = Math.sin(TWO_PI * i / 4096); return t; })();
const sinT = p => { const x = p * 4096, i = x | 0; return SINT[i] + (SINT[i + 1] - SINT[i]) * (x - i); };
class Grains {   // short Hann-shaped bursts of band-passed noise: the texture of moving water and rain
  constructor(sr, n) { this.sr = sr; this.g = Array.from({ length: n }, () => ({ f: new SVF(), len: 0, pos: 0, amp: 0, pan: 0.5 })); this.i = 0; this.o = [0, 0]; }
  spawn(fc, q, dur, amp, pan) {
    const v = this.g[this.i++ % this.g.length];
    v.f.set(fc, q, this.sr); v.f.ic1 = v.f.ic2 = 0; v.len = Math.max(8, Math.round(dur * this.sr)); v.pos = 0; v.amp = amp; v.pan = pan;
  }
  tick() {
    let l = 0, r = 0;
    for (const v of this.g) {
      if (v.pos >= v.len) continue;
      const w = Math.sin(Math.PI * v.pos / v.len), y = v.f.run(Math.random() * 2 - 1) * w * w * v.amp;
      v.pos++; l += y * (1 - v.pan); r += y * v.pan;
    }
    this.o[0] = l; this.o[1] = r; return this.o;
  }
}
class Nylon {   // soft nylon-string pluck: eight harmonics, each fading on its own, plucked near the bridge-free middle
  constructor(sr) { this.sr = sr; this.f = 0; this.ph = new Float64Array(8); this.a = new Float64Array(8); this.d = new Float64Array(8); this.att = 1; this.pan = 0.5; this.on = false; this.attK = 0.06; }
  pluck(f, vel) {
    this.f = f; this.on = true; this.att = 0;
    const T = 3.2 * Math.min(1.6, Math.max(0.6, 160 / f));
    for (let k = 0; k < 8; k++) {
      const h = k + 1;
      this.a[k] = vel * Math.abs(Math.sin(Math.PI * h * 0.21)) / Math.pow(h, 1.35);
      this.d[k] = Math.exp(-1 / ((T / (1 + 0.75 * k)) * this.sr)); this.ph[k] = 0;
    }
  }
  tick() {
    if (!this.on) return 0;
    this.att += (1 - this.att) * this.attK;
    let s = 0, alive = false;
    for (let k = 0; k < 8; k++) {
      if (this.a[k] < 3e-5) continue; alive = true;
      this.ph[k] += this.f * (k + 1) / this.sr; if (this.ph[k] >= 1) this.ph[k] -= 1;
      s += sinT(this.ph[k]) * this.a[k]; this.a[k] *= this.d[k];
    }
    if (!alive) this.on = false;
    return s * this.att;
  }
}
const GUITAR = [   // D major, two bars each: Dmaj9  Gmaj9  Bm11  Gmaj9  Dmaj9  Asus2
  [73.42, [146.83, 220, 277.18, 329.63, 369.99]], [98, [146.83, 185, 220, 246.94, 293.66]],
  [123.47, [185, 220, 293.66, 329.63, 369.99]], [98, [146.83, 185, 220, 246.94, 293.66]],
  [73.42, [146.83, 220, 277.18, 329.63, 369.99]], [110, [164.81, 220, 246.94, 329.63, 369.99]]
];
const PATTERN = ['B', 1, 2, 3, 'B', 2, 4, 1];

const PADG = 1.55, STARG = 11, STARWET = 1.3;
class Room {
  constructor(sr) {
    this.sr = sr; this.dt = 1 / sr; this.t = 0;
    this.name = null; this.next = null; this.paused = false; this.vol = 0.8; this.gain = 0;
    this.kG = 1 - Math.exp(-1 / (1.2 * sr)); this.kFast = 1 - Math.exp(-1 / (0.25 * sr));
    this.at = new Atmos(sr); this.verb = new Verb(sr); this.tL = new Float32Array(128); this.tR = new Float32Array(128);
    this.reset();
  }
  set(m) { if ('name' in m) this.next = m.name; if ('paused' in m) this.paused = m.paused; if ('vol' in m) this.vol = m.vol; }
  reset() {
    const sr = this.sr;
    this.at = new Atmos(sr); this.verb = new Verb(sr);
    // Sleep: thin pad, A sus2, barely moving
    // deep: A1, E2, A2, B2, E3
    // between deep and airy: A2 E3 A3 B3 E4
    this.pad = [[110, 0.26], [164.81, 0.42], [220, 0.4], [246.94, 0.28], [329.63, 0.2]].map(([f, a], i) =>
      ({ f, a, ph: [Math.random(), Math.random()], br: Math.random() * 6, pan: [0.5, 0.35, 0.65, 0.3, 0.7][i] }));
    this.padLP = [0, 0, 0, 0]; this.padHP = [0, 0]; this.padAge = 0; this.starLP = new Float64Array(8); this.starK = 1 - Math.exp(-TWO_PI * 450 / sr); this.starVerb = new Verb(sr, 0.975, 0.65);
    // shooting stars: a faint run of soft high plucks every 30–90 s
    this.stars = Array.from({ length: 6 }, () => { const n = new Nylon(sr); n.attK = 0.0012; return n; }); this.starIdx = 0; this.starQ = []; this.starNext = 8 + Math.random() * 8;
    // Spa: guitar + river
    this.strings = Array.from({ length: 7 }, () => new Nylon(sr)); this.sNext = 1; this.sIdx = 0; this.step = 0; this.chord = 0; this.gtLP = [0, 0];
    // rain
    this.rainG = new Grains(sr, 48); this.rainPk = [new Pink(), new Pink()]; this.rainF = [new SVF(), new SVF()]; this.rainLo = [0, 0, 0, 0];
    this.rainF[0].set(3200, 0.45, sr); this.rainF[1].set(3000, 0.45, sr); this.rainInt = 0.8; this.rainIntT = 0.8; this.rainNext = 0;
    this.rainHi = [0, 0, 0, 0]; this.rainVerb = new Verb(sr); this.one = new Float32Array(2); this.rainK = 1 - Math.exp(-TWO_PI * 3000 / sr);
    // meditation: deeper, softer, filtered bowls with an occasional slow cloud of reverb and air
    this.mb = []; this.mbNext = 0.5; this.mLP = [0, 0, 0, 0]; this.cloud = 0; this.cloudT = 0; this.cloudNext = 25 + Math.random() * 25;
    this.mVerb = new Verb(sr, 0.93, 0.6); this.air = [new SVF(), new SVF()]; this.airPk = [new Pink(), new Pink()]; this.airF = 420;
    // Sound bath: sustaining bowls
    this.sb = []; this.sbNext = 0;
    // Wind
    this.wf = [new SVF(), new SVF()]; this.wh = [new SVF(), new SVF()]; this.gust = [0.4, 0.4]; this.gT = [0.5, 0.5]; this.gNext = [0, 0]; this.wBr = [0, 0]; this.wLP = [0, 0, 0, 0]; this.wK = 1 - Math.exp(-TWO_PI * 650 / sr);
    this.oLP = [0, 0, 0, 0]; this.oK = 1 - Math.exp(-TWO_PI * 1300 / sr);
    this.cnt = 0;
  }
  sleep(i, l, r) {
    const t = this.t;
    let L = 0, R = 0;
    for (const v of this.pad) {
      const amp = v.a * (0.88 + 0.12 * Math.sin(TWO_PI * 0.017 * t + v.br));
      for (let d = 0; d < 2; d++) { v.ph[d] += v.f * (d ? 1.0013 : 0.9987) * this.dt; if (v.ph[d] >= 1) v.ph[d] -= 1; }
      const s = (thin(v.ph[0]) + thin(v.ph[1])) * 0.5 * amp;
      L += s * (1 - v.pan); R += s * v.pan;
    }
    // heavily filtered top (about 175 Hz, slowly breathing) and the lowest rumble trimmed below ~90 Hz
    const k = 1 - Math.exp(-TWO_PI * (175 + 18 * Math.sin(TWO_PI * 0.011 * t)) / this.sr), P = this.padLP, H = this.padHP;
    P[0] += (L - P[0]) * k; P[1] += (R - P[1]) * k; P[2] += (P[0] - P[2]) * k; P[3] += (P[1] - P[3]) * k;
    const kh = 0.0118; H[0] += (P[2] - H[0]) * kh; H[1] += (P[3] - H[1]) * kh;
    // slow swell in: about 9 seconds on a smooth curve
    const ATT = 9 * this.sr, sw = this.padAge >= ATT ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * this.padAge++ / ATT);
    let yl = (P[2] - H[0]) * PADG * sw, yr = (P[3] - H[1]) * PADG * sw;
    // shooting star: one soft, high note every 30–90 s that rings for 7–9 s and fades very slowly
    if (t >= this.starNext) {
      const notes = [1318.51, 987.77, 880, 659.25, 493.88];
      this.bell = { f: notes[Math.floor(Math.random() * notes.length)], ph: 0, ph2: 0, age: 0, dur: (7 + Math.random() * 2) * this.sr,
        pan: 0.25 + Math.random() * 0.5, amp: 0.8 + Math.random() * 0.2 };
      { const q = this.bell.f / 450; this.bell.amp *= (1 + q * q) * (1 + q * q) / 23.3; }   // even out the filter, so every note is equally faint
      this.starNext = t + 30 + Math.random() * 60;
    }
    let sl = 0, sr = 0;
    const b = this.bell;
    if (b && b.age < b.dur) {
      const x = b.age / b.dur, att = Math.min(1, b.age / (0.02 * this.sr));
      const env = att * (0.5 + 0.5 * Math.cos(Math.PI * x)) * (1 - 0.35 * x);   // long, slow fade to nothing
      b.ph += b.f * this.dt; if (b.ph >= 1) b.ph -= 1; b.ph2 += b.f * 2.76 * this.dt; if (b.ph2 >= 1) b.ph2 -= 1;
      const y = (sinT(b.ph) + 0.12 * sinT(b.ph2) * (1 - x)) * env * b.amp * 0.12;
      sl = y * (1 - b.pan); sr = y * b.pan; b.age++;
    }
    // bury the plucks: four low-pass stages around 450 Hz, so only a soft, round "boop" is left
    const S = this.starLP, ks = this.starK;
    S[0] += (sl - S[0]) * ks; S[2] += (S[0] - S[2]) * ks; S[4] += (S[2] - S[4]) * ks; S[6] += (S[4] - S[6]) * ks;
    S[1] += (sr - S[1]) * ks; S[3] += (S[1] - S[3]) * ks; S[5] += (S[3] - S[5]) * ks; S[7] += (S[5] - S[7]) * ks;
    sl = S[6] * STARG; sr = S[7] * STARG;
    // the plucks live almost entirely in their own huge, dark reverb: far away
    const wetIn = yl + yr, far = sl + sr;
    l[i] += yl + sl * 0.05 + this.verb.run(wetIn, 0) * 0.55 + this.starVerb.run(far, 0) * STARWET;
    r[i] += yr + sr * 0.05 + this.verb.run(wetIn, 1) * 0.55 + this.starVerb.run(far, 1) * STARWET;
  }

  spa(i, l, r) {
    const t = this.t;
    if (t >= this.sNext) {
      const [bass, notes] = GUITAR[this.chord], p = PATTERN[this.step % 8];
      if (p === 'B' || Math.random() > 0.2) {
        const s = this.strings[this.sIdx++ % this.strings.length];
        s.pluck(p === 'B' ? bass : notes[Math.min(notes.length - 1, p)], p === 'B' ? 0.5 : 0.28 + Math.random() * 0.14);
        s.pan = p === 'B' ? 0.5 : 0.3 + Math.random() * 0.4;
      }
      this.step++; if (this.step % 16 === 0) this.chord = (this.chord + 1) % GUITAR.length;
      this.sNext = t + 0.62 + (Math.random() - 0.5) * 0.05 + (this.step % 8 === 0 ? 0.25 : 0);
    }
    let gl = 0, gr = 0;
    for (const s of this.strings) if (s.on) { const y = s.tick(); gl += y * (1 - s.pan); gr += y * s.pan; }
    this.gtLP[0] += (gl - this.gtLP[0]) * 0.22; this.gtLP[1] += (gr - this.gtLP[1]) * 0.22;
    gl = this.gtLP[0] * 0.42; gr = this.gtLP[1] * 0.42;
    // under the guitar: the ocean (rendered per block) and a little of the soft rain, both kept low
    const z = this.one; z[0] = z[1] = 0;
    this.rain(0, z, z.subarray(1));
    const rl = z[0] * 0.12, rr = z[1] * 0.12;
    l[i] += gl + rl + this.verb.run(gl + gr, 0) * 0.45;
    r[i] += gr + rr + this.verb.run(gl + gr, 1) * 0.45;
  }
  rain(i, l, r) {
    const t = this.t;
    if (t >= this.rainNext) { this.rainIntT = 0.6 + Math.random() * 0.4; this.rainNext = t + 8 + Math.random() * 10; }
    this.rainInt += (this.rainIntT - this.rainInt) * (1 / (4 * this.sr));
    const I = this.rainInt;
    // countless tiny ticks, some medium drops on leaves, the odd heavier one close by
    if (Math.random() < 1400 * I / this.sr) this.rainG.spawn(2500 + Math.random() * 6000, 1.2, 0.0012 + Math.random() * 0.002, 0.12 + Math.random() * 0.22, Math.random());
    if (Math.random() < 110 * I / this.sr) this.rainG.spawn(700 + Math.random() * 1800, 1.6, 0.004 + Math.random() * 0.008, 0.25 + Math.random() * 0.3, Math.random());
    if (Math.random() < 6 / this.sr) this.rainG.spawn(350 + Math.random() * 500, 1.4, 0.012 + Math.random() * 0.02, 0.5 + Math.random() * 0.3, 0.2 + Math.random() * 0.6);
    const d = this.rainG.tick(), Lo = this.rainLo;
    for (let c = 0; c < 2; c++) {
      const wn = this.rainPk[c].next(Math.random() * 2 - 1);
      this.rainF[c].run(wn);
      Lo[c] += (wn - Lo[c]) * 0.03; Lo[c + 2] += (Lo[c] - Lo[c + 2]) * 0.03;
      const y = (this.rainF[c].bp * 0.55 + Lo[c + 2] * 0.3) * (0.7 + 0.3 * I) + d[c] * 0.6;
      // gentle two-pole low-pass (~3 kHz) takes the digital edge off
      const H = this.rainHi, k = this.rainK;
      H[c] += (y - H[c]) * k; H[c + 2] += (H[c] - H[c + 2]) * k;
      const z = H[c + 2] * 1.15;
      (c ? r : l)[i] += z + this.rainVerb.run(z, c) * 0.3;
    }
  }
  meditation(i, l, r) {
    const t = this.t;
    if (t >= this.mbNext) {
      const P = [55, 73.42, 82.41, 98, 110, 123.47, 146.83];
      this.mb.push({ f: P[Math.floor(Math.random() * P.length)], vel: 0.35 + Math.random() * 0.25, pan: 0.25 + Math.random() * 0.5,
        shim: 1 + Math.random() * 2.5, ph: new Float64Array(4), a: null, age: 0 });
      this.mbNext = t + 7 + Math.random() * 8;
    }
    if (t >= this.cloudNext) { this.cloudT = 1; this.cloudEnd = t + 10 + Math.random() * 8; this.cloudNext = t + 45 + Math.random() * 50; }
    if (this.cloudT && t >= this.cloudEnd) this.cloudT = 0;
    this.cloud += (this.cloudT - this.cloud) * (1 / ((this.cloudT ? 7 : 11) * this.sr));
    const R = [1, 2.71, 5.15, 8.4], A = [1, 0.3, 0.09, 0.025], D = [14, 7, 3, 1.4];
    let L = 0, Rr = 0;
    for (const v of this.mb) {
      if (!v.a) v.a = A.map(x => x * v.vel);
      const att = Math.min(1, v.age / (0.025 * this.sr)); v.age++;
      let s = 0;
      for (let q = 0; q < 4; q++) {
        v.ph[q] += v.f * R[q] * this.dt; if (v.ph[q] >= 1) v.ph[q] -= 1;
        s += Math.sin(TWO_PI * v.ph[q]) * v.a[q]; v.a[q] *= Math.exp(-1 / (D[q] * this.sr));
      }
      s *= att * (1 + 0.15 * Math.sin(TWO_PI * v.shim * t));
      L += s * (1 - v.pan); Rr += s * v.pan;
    }
    if ((this.cnt & 4095) === 0) this.mb = this.mb.filter(v => v.a == null || v.a[0] > 1e-4);
    // somber: two-pole low-pass around 650 Hz
    const k = 1 - Math.exp(-TWO_PI * 650 / this.sr), M = this.mLP;
    M[0] += (L - M[0]) * k; M[1] += (Rr - M[1]) * k; M[2] += (M[0] - M[2]) * k; M[3] += (M[1] - M[3]) * k;
    const yl = M[2] * 0.5, yr = M[3] * 0.5;
    // the cloud: the bowls bloom into a long dark reverb while a soft air swells under them, then both fade
    if ((this.cnt & 63) === 0) { this.airF = 300 + 260 * this.cloud + 60 * Math.sin(TWO_PI * 0.05 * t); this.air[0].set(this.airF, 0.9, this.sr); this.air[1].set(this.airF * 1.08, 0.9, this.sr); }
    const c2 = this.cloud * this.cloud;
    for (let c = 0; c < 2; c++) {
      const y = c ? yr : yl;
      const air = 0;
      const wet = this.mVerb.run((yl + yr) * (0.25 + 1.4 * c2), c);
      (c ? r : l)[i] += y + wet * 0.9 + air;
    }
  }
  soundBath(i, l, r) {
    const t = this.t;
    if (t >= this.sbNext && this.sb.length < 6) {
      const P = [98, 110, 130.81, 146.83, 164.81, 196, 220];
      const f = P[Math.floor(Math.random() * P.length)];
      this.sb.push({ f, t0: t, dur: 26 + Math.random() * 14, pan: 0.2 + Math.random() * 0.6, amp: 0.6 + Math.random() * 0.4,
        beat: 0.6 + Math.random() * 1.6, wob: 0.2 + Math.random() * 0.25, ph: new Float64Array(6) });
      this.sbNext = t + (this.sb.length < 2 ? 4 : 9 + Math.random() * 7);
    }
    const R = [1, 2.71, 5.15], A = [1, 0.26, 0.09];
    let L = 0, Rr = 0;
    for (const v of this.sb) {
      const age = t - v.t0;
      const env = age < 6 ? 0.5 - 0.5 * Math.cos(Math.PI * age / 6) : age < v.dur ? 1 : Math.exp(-(age - v.dur) / 4);
      let s = 0;
      for (let q = 0; q < 3; q++) for (let d = 0; d < 2; d++) {
        const k = q * 2 + d; v.ph[k] += (v.f * R[q] + d * v.beat * (q + 1)) * this.dt; if (v.ph[k] >= 1) v.ph[k] -= 1;
        s += Math.sin(TWO_PI * v.ph[k]) * A[q] * 0.5;
      }
      s *= env * v.amp * (1 + 0.12 * Math.sin(TWO_PI * v.wob * t + v.f));
      L += s * (1 - v.pan); Rr += s * v.pan;
      v.dead = age > v.dur + 30;
    }
    if ((this.cnt & 1023) === 0) this.sb = this.sb.filter(v => !v.dead);
    L *= 0.2; Rr *= 0.2;
    l[i] += L + this.verb.run(L + Rr, 0) * 0.6; r[i] += Rr + this.verb.run(L + Rr, 1) * 0.6;
  }
  wind(i, l, r) {
    const t = this.t, upd = (this.cnt & 31) === 0, out = [0, 0];
    for (let c = 0; c < 2; c++) {
      if (t >= this.gNext[c]) { this.gT[c] = 0.1 + Math.random() * 0.9; this.gNext[c] = t + 5 + Math.random() * 8; }
      this.gust[c] += (this.gT[c] - this.gust[c]) * (1 / (3.5 * this.sr));
      const g = this.gust[c] * (0.85 + 0.15 * Math.sin(TWO_PI * 0.07 * t + c * 2));
      if (upd) { this.wf[c].set(130 + 540 * g, 1.1, this.sr); this.wh[c].set((130 + 540 * g) * 2.2, 7, this.sr); }
      const w = Math.random() * 2 - 1;
      this.wBr[c] = (this.wBr[c] + 0.02 * w) / 1.02;
      const raw = this.wf[c].run(w) * (0.15 + 0.85 * g) * 0.5 + this.wh[c].run(w) * g * g * 0.03 + this.wBr[c] * 1.1 * (0.3 + 0.7 * g);
      // muffled, as if outside the window: two gentle low-pass stages
      const P = this.wLP; P[c] += (raw - P[c]) * this.wK; P[c + 2] += (P[c] - P[c + 2]) * this.wK;
      out[c] = P[c + 2] * 0.8;
    }
    l[i] += out[0]; r[i] += out[1];
  }
  render(n, L, R) {
    const switching = this.next !== this.name;
    if (switching) {
      if (this.gain < 2e-3 || !this.name) {
        this.name = this.next; this.reset();
        this.at.vol = { Ocean: [0, 0, 0.7, 0, 0], Spa: [0, 0, 0.38, 0, 0] }[this.name] || [0, 0, 0, 0, 0];
        this.at.g = this.at.vol.slice();
      }
    }
    const target = this.name && this.next === this.name && !this.paused ? this.vol : 0;
    if (!this.name) { this.gain = 0; return; }
    if (target === 0 && this.gain < 1e-5 && this.next === this.name) return;
    if (this.tL.length < n) { this.tL = new Float32Array(n); this.tR = new Float32Array(n); }
    const l = this.tL, r = this.tR; l.fill(0, 0, n); r.fill(0, 0, n);
    const nm = this.name;
    if (nm === 'Ocean') {
      this.at.render(n, l, r); this.t += n * this.dt; this.cnt += n;
      // darker, calmer waves: two gentle low-pass stages
      const P = this.oLP, k = this.oK;
      for (let i = 0; i < n; i++) {
        P[0] += (l[i] - P[0]) * k; P[2] += (P[0] - P[2]) * k; l[i] = P[2] * 1.1;
        P[1] += (r[i] - P[1]) * k; P[3] += (P[1] - P[3]) * k; r[i] = P[3] * 1.1;
      }
    }
    else {
      if (nm === 'Spa') this.at.render(n, l, r);
      const fn = nm === 'Sleep' ? this.sleep : nm === 'Spa' ? this.spa : nm === 'Rain' ? this.rain : nm === 'Meditation' ? this.meditation : nm === 'Sound Bath' ? this.soundBath : nm === 'Wind' ? this.wind : null;
      for (let i = 0; i < n; i++) { if (fn) fn.call(this, i, l, r); this.t += this.dt; this.cnt++; }
    }
    for (let i = 0; i < n; i++) {
      this.gain += (target - this.gain) * (switching ? this.kFast : this.kG);
      L[i] += Math.tanh(l[i]) * this.gain; R[i] += Math.tanh(r[i]) * this.gain;
    }
  }
}

class DeapProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bin = new Binaural(sampleRate); this.tone = new Tone(sampleRate);
    this.noise = new Noise(sampleRate); this.atmos = new Atmos(sampleRate); this.room = new Room(sampleRate);
    this.frame = 0;
    this.port.onmessage = e => {
      const m = e.data;
      if (m.bin) { Object.assign(this.bin, m.bin); if ('driftOn' in m.bin || 'driftMode' in m.bin || 'driftPace' in m.bin) this.bin.resetDrift = true; }
      if (m.binReset) this.bin.resetDrift = true;
      if (m.tone) { const was = this.tone.chordMode; Object.assign(this.tone, m.tone); if (was !== this.tone.chordMode) { this.tone.cycle = []; this.tone.cycleN = 0; this.tone.deg = null; this.tone.recent = []; this.tone.chordLeft = 0; } }
      if (m.noise) Object.assign(this.noise, m.noise);
      if (m.atmos) this.atmos.vol = m.atmos.slice();
      if (m.room) this.room.set(m.room);
    };
  }
  process(_in, outputs) {
    const out = outputs[0];
    const L = out[0], R = out[1] || out[0];
    const n = L.length;
    this.bin.render(n, L, R); this.tone.render(n, L, R);
    this.noise.render(n, L, R); this.atmos.render(n, L, R); this.room.render(n, L, R);
    if (++this.frame % 8 === 0) this.port.postMessage({ liveL: this.bin.liveL, liveR: this.bin.liveR, lit: this.tone.lit, chord: this.tone.chordName });
    return true;
  }
}
registerProcessor('deap', DeapProcessor);

