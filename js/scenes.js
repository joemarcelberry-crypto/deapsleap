// DEAP SLEAP — live visuals (Canvas 2D port of the app's scenes).
// Every motion is a whole number of cycles per 3 minutes; each new cycle is nudged by the music's mood.

const LOOP = 180;
const TAU = Math.PI * 2;
const lp = (t, k) => TAU * k * t / LOOP;
const lap = (t, k, o) => { const x = k * t / LOOP + o; return x - Math.floor(x); };
function rnd(i, s) {
  let x = (Math.imul(i, 73856093) ^ Math.imul(s, 19349663) ^ 0x5bd1e995) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); x = Math.imul(x ^ (x >>> 16), 0x45d9f3b); x ^= x >>> 16;
  return ((x >>> 0) % 100000) / 100000;
}
const C = (r, g, b, a = 1) => `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${Math.max(0, Math.min(1, a))})`;

export const Meter = { level: 0, mood: 0.3 };

function cycleVar(t, salt) {
  const c = t / LOOP, n = Math.floor(c), f = c - n;
  const a = 0.75 * rnd(n - 1, salt) + 0.25 * Meter.mood, b = 0.75 * rnd(n, salt) + 0.25 * Meter.mood;
  const k = Math.min(1, f / 0.14), s = k * k * (3 - 2 * k);
  return a + (b - a) * s;
}
function camera(ctx, w, h, t, amt = 1) {
  const v = cycleVar(t, 901);
  const rot = amt * (0.035 * Math.sin(lp(t, 1) + v * 2) + 0.012 * Math.sin(lp(t, 5)));
  const sc = 1.06 + amt * (0.035 * Math.sin(lp(t, 2) + 1) + 0.012 * Math.sin(lp(t, 7)));
  const dx = amt * w * (0.015 * Math.sin(lp(t, 3)) + 0.008 * Math.sin(lp(t, 11)));
  const dy = amt * h * 0.012 * Math.sin(lp(t, 4) + 2);
  ctx.translate(w / 2 + dx, h / 2 + dy); ctx.rotate(rot); ctx.scale(sc, sc); ctx.translate(-w / 2, -h / 2);
}
function fillBg(ctx, w, h, stops) {
  if (typeof stops === 'string') { ctx.fillStyle = stops; ctx.fillRect(-w, -h, w * 3, h * 3); return; }
  const g = ctx.createLinearGradient(0, 0, 0, h);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  ctx.fillStyle = g; ctx.fillRect(-w, -h, w * 3, h * 3);
}
function glow(ctx, x, y, r, stops) {
  if (r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}
function dot(ctx, x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
function glossy(ctx, x, y, r, base, dark, rim) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x - r * 0.35, y - r * 0.4, r * 1.5);
  g.addColorStop(0, base); g.addColorStop(1, dark);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = rim; ctx.lineWidth = Math.max(1, r * 0.03); ctx.globalAlpha *= 0.55;
  ctx.beginPath(); ctx.arc(x, y, r * 0.985, 0, TAU); ctx.stroke(); ctx.globalAlpha /= 0.55;
  const hx = x - r * 0.24, hy = y - r * 0.5;
  ctx.save(); ctx.translate(hx, hy); ctx.scale(1, 0.58);
  glow(ctx, 0, 0, r * 0.34, [[0, 'rgba(255,255,255,0.75)'], [1, 'rgba(255,255,255,0)']]);
  ctx.restore();
}

// Offscreen layer for blurred passes (one blur per layer, like the app).
const layers = new Map();
function blurLayer(ctx, blur, draw) {
  const cv = ctx.canvas, key = cv;
  let off = layers.get(key);
  if (!off || off.width !== cv.width || off.height !== cv.height) {
    off = document.createElement('canvas'); off.width = cv.width; off.height = cv.height; layers.set(key, off);
  }
  const o = off.getContext('2d');
  o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, off.width, off.height);
  o.setTransform(ctx.getTransform()); o.globalCompositeOperation = ctx.globalCompositeOperation;
  draw(o);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const dpr = ctx.getTransform().a || 1;
  ctx.filter = `blur(${blur * (window.devicePixelRatio || 1)}px)`;
  ctx.drawImage(off, 0, 0); ctx.filter = 'none'; ctx.restore();
}
function stroke(ctx, path, col, lw) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(path); }

// ---------------------------------------------------------------- Gold swirl
function goldSwirl(ctx, w, h, t, level) {
  fillBg(ctx, w, h, '#000'); camera(ctx, w, h, t);
  const cx = w / 2, cy = h / 2, R = Math.min(w * 0.44, h * 0.21), v = cycleVar(t, 11);
  [[0.08, 0.45, [0.10, 0.45, 0.50], 0.42], [0.92, 0.5, [0.45, 0.18, 0.55], 0.40], [0.85, 0.18, [0.35, 0.12, 0.45], 0.25]].forEach(([nx, ny, c, rad]) => {
    const x = nx * w + 20 * Math.sin(lp(t, 2) + nx * 7), y = ny * h + 30 * Math.sin(lp(t, 3) + ny * 5);
    const r = rad * w * (1 + 0.08 * Math.sin(lp(t, 4) + nx * 5));
    glow(ctx, x, y, r, [[0, C(...c, 0.26 + 0.1 * v)], [1, C(...c, 0)]]);
  });
  const gold = [new Path2D(), new Path2D(), new Path2D()], acc = [new Path2D(), new Path2D(), new Path2D()];
  [[0, cy - 0.2 * h, 1], [1, cy + 0.2 * h, -1]].forEach(([vi, vyB, dir]) => {
    const vy = vyB + 10 * Math.sin(lp(t, 3) + vi * 3);
    for (let i = 0; i < 80; i++) {
      const k = i + vi * 1000;
      const rb = R * (0.12 + 0.88 * rnd(k, 1)) * (1 + 0.05 * Math.sin(lp(t, 2 + (i % 5)) + i));
      const arc = 1.4 + 2.4 * rnd(k, 2) + 0.5 * Math.sin(lp(t, 3 + (i % 4)) + k);
      const cyc = 6 + Math.round(13 * (1 - rb / R));
      const th0 = rnd(k, 3) * TAU + dir * lp(t, cyc);
      const p = rnd(k, 6) > 0.12 ? gold[Math.min(2, Math.floor(rnd(k, 5) * 3))] : acc[Math.min(2, Math.floor(rnd(k, 9) * 3))];
      for (let j = 0; j <= 26; j++) {
        const s = j / 26, r = rb * (1 - (0.3 + 0.12 * v) * s), th = th0 + dir * s * arc;
        const x = cx + r * Math.cos(th), y = vy + r * Math.sin(th) * 0.86;
        j ? p.lineTo(x, y) : p.moveTo(x, y);
      }
    }
  });
  const weave = new Path2D();
  for (let i = 0; i < 36; i++) {
    const a = h * 0.4 * (0.8 + 0.4 * rnd(i, 11)), u0 = rnd(i, 12) * TAU + lp(t, 7 + (i % 3)), off = 10 * (rnd(i, 13) - 0.5);
    for (let j = 0; j <= 40; j++) {
      const u = u0 + 1.8 * j / 40, d = 1 + Math.sin(u) ** 2;
      const x = cx + a * Math.sin(u) * Math.cos(u) / d * 1.25 + off, y = cy + a * Math.cos(u) / d;
      j ? weave.lineTo(x, y) : weave.moveTo(x, y);
    }
  }
  const beam = new Path2D(); beam.moveTo(-40, cy);
  for (let x = -40; x <= w + 40; x += 5) beam.lineTo(x, cy + 3 * Math.sin(x * 0.05 + lp(t, 86)) + 2 * Math.sin(x * 0.013 - lp(t, 31)));
  const gc = [[1, 0.70, 0.30], [1, 0.76, 0.38], [1, 0.82, 0.48]], ac = [[0.3, 0.9, 0.95], [0.95, 0.35, 0.85], [0.62, 0.45, 1]], lw = [0.7, 1.3, 2.1];
  ctx.globalCompositeOperation = 'lighter';
  blurLayer(ctx, 6, o => {
    for (let b = 0; b < 3; b++) { stroke(o, gold[b], C(...gc[b], 0.45), lw[b] * 2.5); stroke(o, acc[b], C(...ac[b], 0.45), lw[b] * 2.5); }
    stroke(o, beam, C(1, 0.8, 0.5, 0.8), 6);
  });
  for (let b = 0; b < 3; b++) { stroke(ctx, gold[b], C(...gc[b], 0.35 + 0.15 * b + level * 0.15), lw[b]); stroke(ctx, acc[b], C(...ac[b], 0.55), lw[b]); }
  stroke(ctx, weave, C(1, 0.75, 0.4, 0.22), 0.8);
  stroke(ctx, beam, C(1, 0.92, 0.75, 0.9), 1.6);
  const pulse = 1 + 0.08 * Math.sin(lp(t, 18)) + 0.04 * Math.sin(lp(t, 7)) + level * 0.3, cr = w * 0.22 * pulse;
  glow(ctx, cx, cy, cr, [[0, C(1, 0.95, 0.82)], [0.5, C(1, 0.75, 0.4, 0.5)], [1, C(1, 0.75, 0.4, 0)]]);
  [[0.04, [0.3, 0.9, 1]], [0.96, [0.95, 0.4, 0.9]]].forEach(([ex, c]) => {
    glow(ctx, ex * w, cy, w * 0.09 * (1 + 0.2 * Math.sin(lp(t, 9) + ex * 4)), [[0, C(...c, 0.7)], [1, C(...c, 0)]]);
  });
  for (let i = 0; i < 160; i++) {
    const rr = w * 0.05 + w * 0.45 * rnd(i, 21);
    const th = rnd(i, 22) * TAU + lp(t, (3 + Math.round(9 * rnd(i, 23))) * (i % 2 ? 1 : -1));
    const tw = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(lp(t, 20 + Math.round(40 * rnd(i, 26))) + i));
    dot(ctx, cx + rr * Math.cos(th), cy + rr * Math.sin(th) * 1.6, 0.8 + 1.8 * rnd(i, 25), C(1, 0.86, 0.6, tw));
  }
}

// ---------------------------------------------------------------- Ink
function ink(ctx, w, h, t, level) {
  fillBg(ctx, w, h, [C(0.03, 0.08, 0.12), C(0.01, 0.03, 0.05)]); camera(ctx, w, h, t);
  const v = cycleVar(t, 21);
  for (let i = 0; i < 90; i++) {
    const tw = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(lp(t, 15 + Math.round(30 * rnd(i, 3))) + i));
    dot(ctx, rnd(i, 1) * w, rnd(i, 2) * h, 0.9, C(1, 1, 1, 0.35 * tw));
  }
  blurLayer(ctx, 26, o => {
    o.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 34; i++) {
      const coral = i % 3 !== 0, ax = 0.15 + 0.7 * rnd(i, 11), ay = 0.05 + 0.5 * rnd(i, 12);
      const k1 = 1 + Math.round(3 * rnd(i, 13)), k2 = 2 + Math.round(3 * rnd(i, 14));
      const x = w * (ax + 0.12 * Math.sin(lp(t, k1) + i) + 0.05 * Math.sin(lp(t, k2 + 3) + i * 2));
      const y = h * (ay + 0.08 * Math.cos(lp(t, k2) + i) + 0.03 * Math.sin(lp(t, k1 + 5)));
      const r = w * (0.08 + 0.14 * rnd(i, 15)) * (1 + 0.25 * Math.sin(lp(t, k1 + 2) + i) + level * 0.2);
      const c = coral ? [0.95, 0.45 + 0.1 * v, 0.35] : [0.15, 0.45, 0.55];
      glow(o, x, y, r, [[0, C(...c, coral ? 0.32 : 0.28)], [1, C(...c, 0)]]);
    }
  });
  const wisp = new Path2D();
  for (let i = 0; i < 26; i++) {
    const y0 = h * (0.05 + 0.5 * rnd(i, 31)), x0 = w * rnd(i, 32), len = w * (0.2 + 0.4 * rnd(i, 33));
    for (let j = 0; j <= 24; j++) {
      const s = j / 24, x = x0 + len * (s - 0.5) + 30 * Math.sin(lp(t, 2 + (i % 4)) + s * 4), y = y0 + 40 * Math.sin(s * 5 + lp(t, 3 + (i % 5)) + i);
      j ? wisp.lineTo(x, y) : wisp.moveTo(x, y);
    }
  }
  stroke(ctx, wisp, C(0.55, 0.8, 0.85, 0.1), 1);
  const sx = w * (0.55 + 0.03 * Math.sin(lp(t, 2))), sy = h * (0.4 + 0.02 * Math.sin(lp(t, 3) + 1));
  const sr = w * 0.13 * (1 + 0.04 * Math.sin(lp(t, 9)) + level * 0.08);
  const teth = new Path2D(); teth.moveTo(sx, sy + sr * 0.9);
  let tipX = sx, tipY = sy;
  for (let j = 1; j <= 40; j++) {
    const s = j / 40, y = sy + sr * 0.9 + s * h * 0.42, x = sx + 18 * s * Math.sin(lp(t, 4) + s * 6) + 8 * Math.sin(lp(t, 11) + s * 13);
    teth.lineTo(x, y); tipX = x; tipY = y;
  }
  stroke(ctx, teth, C(0.95, 0.5, 0.42, 0.85), 2);
  const drop = 0.5 + 0.5 * Math.sin(lp(t, 6));
  glossy(ctx, sx + (tipX - sx) * 0.3, sy + (tipY - sy) * (0.5 + 0.2 * drop), w * 0.018, C(1, 0.6, 0.5), C(0.6, 0.15, 0.12), '#fff');
  glow(ctx, sx, sy, sr * 1.6, [[0.5, C(1, 0.5, 0.4, 0.35)], [1, C(1, 0.5, 0.4, 0)]]);
  glossy(ctx, sx, sy, sr, C(0.98, 0.45, 0.35), C(0.45, 0.07, 0.08), C(1, 0.8, 0.7));
  const inner = new Path2D();
  for (let j = 0; j <= 60; j++) {
    const s = j / 60, a = lp(t, 8) + s * 9, r = sr * 0.65 * s, x = sx + r * Math.cos(a), y = sy + r * Math.sin(a) * 0.8;
    j ? inner.lineTo(x, y) : inner.moveTo(x, y);
  }
  stroke(ctx, inner, C(1, 0.75, 0.65, 0.35), 1.2);
}

// ---------------------------------------------------------------- Coral sphere poster
function coral(ctx, w, h, t, level) {
  fillBg(ctx, w, h, C(0.04, 0.06, 0.11)); camera(ctx, w, h, t, 0.6);
  const v = cycleVar(t, 31), peach = [1, 0.78, 0.62], cor = [0.98, 0.42, 0.38], navy = [0.25, 0.35, 0.65];
  const cy = h * 0.5, ax = w * (0.33 + 0.02 * Math.sin(lp(t, 2)));
  const arcP = new Path2D();
  arcP.arc(ax, cy, w * 0.3, Math.PI / 2, Math.PI, false);
  arcP.lineTo(ax - w * 0.3, h * 0.12); arcP.lineTo(ax - w * 0.12, h * 0.12); arcP.lineTo(ax - w * 0.12, cy);
  arcP.arc(ax, cy, w * 0.12, Math.PI, Math.PI / 2, true); arcP.closePath();
  const ag = ctx.createLinearGradient(0, h * 0.12, 0, cy + w * 0.3); ag.addColorStop(0, C(...peach)); ag.addColorStop(1, C(...cor));
  ctx.fillStyle = ag; ctx.fill(arcP);
  const bx = ax - w * 0.12, bw = w * 0.3;
  for (let i = 0; i < 60; i++) {
    if (Math.sin(lp(t, 5) + i * 0.7 + v * 3) <= -0.2) continue;
    ctx.fillStyle = C(...(i % 3 === 0 ? navy : i % 3 === 1 ? cor : peach), 0.75);
    ctx.fillRect(bx, h * 0.12 + i * h * 0.006, bw * (0.5 + 0.5 * Math.sin(lp(t, 3 + (i % 4)) + i)), h * 0.0035);
  }
  for (let i = 0; i < 34; i++) {
    ctx.fillStyle = C(...peach, 0.18 + 0.2 * (0.5 + 0.5 * Math.sin(lp(t, 7) + i * 0.4)));
    ctx.fillRect(bx + bw + i * w * 0.006, h * 0.12, 0.8, cy - h * 0.12);
  }
  const rcx = w * 0.68;
  for (let i = 0; i < 16; i++) {
    const f = lap(t, 9, i / 16), r = w * (0.08 + 0.42 * f);
    ctx.strokeStyle = C(...(i % 2 ? cor : navy), 0.5 * (1 - f)); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(rcx, cy, r, 0, TAU); ctx.stroke();
  }
  for (let i = 0; i < 420; i++) {
    const f = lap(t, 4 + Math.round(6 * rnd(i, 41)), rnd(i, 42));
    const y = cy + (rnd(i, 43) - 0.5) * h * 0.25 * (0.3 + f) + 10 * Math.sin(lp(t, 6) + f * 8);
    ctx.fillStyle = C(...(i % 4 === 0 ? navy : cor), 0.7 * (1 - f) + 0.1);
    ctx.fillRect(w * (0.35 + 0.7 * f), y, 1.3, 1.3);
  }
  const sr = w * 0.17 * (1 + 0.05 * Math.sin(lp(t, 8)) + level * 0.06), scx = w * (0.5 + 0.02 * Math.sin(lp(t, 3)));
  const tail = w * (0.25 + 0.2 * (0.5 + 0.5 * Math.sin(lp(t, 2) + v)));
  const d = new Path2D(), a70 = 70 * Math.PI / 180;
  d.arc(scx, cy, sr, -a70, a70, true);
  d.quadraticCurveTo(scx + sr * 0.9, cy + sr * 0.25, scx + sr + tail, cy + 2);
  d.quadraticCurveTo(scx + sr * 0.9, cy - sr * 0.25, scx + sr * Math.cos(-a70), cy + sr * Math.sin(-a70));
  d.closePath();
  const dg = ctx.createLinearGradient(scx - sr, cy - sr, scx + sr, cy + sr);
  dg.addColorStop(0, C(...navy)); dg.addColorStop(0.5, C(...cor)); dg.addColorStop(1, C(...peach));
  ctx.fillStyle = dg; ctx.fill(d);
  const shift = Math.floor(lap(t, 90, 0) * 7);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 500; i++) ctx.fillRect(rnd(i + shift, 51) * w, rnd(i, 52) * h, 1, 1);
  glossy(ctx, w * 0.14 + 10 * Math.sin(lp(t, 4)), h * 0.25, w * 0.025, C(...navy), C(0.08, 0.1, 0.2), C(...cor));
  glossy(ctx, w * 0.2, h * 0.62 + 12 * Math.sin(lp(t, 5)), w * 0.012, C(...cor), C(0.4, 0.08, 0.08), C(...peach));
}

// ---------------------------------------------------------------- Cells
function cells(ctx, w, h, t, level, white) {
  fillBg(ctx, w, h, '#000'); camera(ctx, w, h, t);
  const v = cycleVar(t, white ? 41 : 42);
  const line = white ? [0.88, 0.92, 0.95] : [0.62, 0.8, 1], fc = white ? [0.6, 0.68, 0.72] : [0.25, 0.42, 0.7];
  const count = white ? 7 : 10;
  for (let i = 0; i < count; i++) {
    ctx.globalCompositeOperation = 'lighter';
    const ox = 0.18 + 0.64 * rnd(i, 61), oy = 0.2 + 0.6 * rnd(i, 62);
    const k1 = 1 + Math.round(2 * rnd(i, 63)), k2 = 1 + Math.round(3 * rnd(i, 64));
    const cx = w * (ox + 0.08 * Math.sin(lp(t, k1) + i * 1.7)), cy = h * (oy + 0.05 * Math.cos(lp(t, k2) + i));
    const r = w * (white ? 0.2 : 0.15) * (0.7 + 0.5 * rnd(i, 65)) * (1 + 0.06 * Math.sin(lp(t, k1 + 4) + i) + level * 0.05);
    const mem = new Path2D();
    for (let j = 0; j <= 72; j++) {
      const a = j / 72 * TAU;
      const wob = 1 + 0.05 * Math.sin(3 * a + lp(t, 5 + (i % 3)) + i) + 0.03 * Math.sin(5 * a - lp(t, 7 + (i % 4))) + 0.02 * v * Math.sin(7 * a + lp(t, 11));
      const x = cx + r * wob * Math.cos(a), y = cy + r * wob * Math.sin(a) * 0.92;
      j ? mem.lineTo(x, y) : mem.moveTo(x, y);
    }
    const mg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r); mg.addColorStop(0, C(...fc, 0.05)); mg.addColorStop(1, C(...fc, 0.18));
    ctx.fillStyle = mg; ctx.fill(mem);
    blurLayer(ctx, white ? 8 : 4, o => stroke(o, mem, C(...line, white ? 0.6 : 0.35), white ? 4 : 3));
    stroke(ctx, mem, C(...line, 0.7), 1.2);
    const mesh = new Path2D();
    for (let m = 0; m < (white ? 18 : 26); m++) {
      const id = i * 100 + m, a1 = rnd(id, 66) * TAU + lp(t, 2 + (m % 3)) * 0.3, a2 = a1 + 0.6 + 1.6 * rnd(id, 67);
      const r1 = r * (0.3 + 0.65 * rnd(id, 68)), r2 = r * (0.3 + 0.65 * rnd(id, 69));
      const p1x = cx + r1 * Math.cos(a1), p1y = cy + r1 * Math.sin(a1), p2x = cx + r2 * Math.cos(a2), p2y = cy + r2 * Math.sin(a2);
      mesh.moveTo(p1x, p1y); mesh.quadraticCurveTo(cx + (p1x - cx + p2x - cx) * 0.2, cy + (p1y - cy + p2y - cy) * 0.2, p2x, p2y);
    }
    stroke(ctx, mesh, C(...line, white ? 0.12 : 0.16), 0.6);
    if (white) {
      const fz = new Path2D();
      for (let j = 0; j < 90; j++) {
        const a = j / 90 * TAU, l = r * (0.04 + 0.06 * (0.5 + 0.5 * Math.sin(j * 3.7 + lp(t, 9))));
        fz.moveTo(cx + r * Math.cos(a), cy + r * Math.sin(a) * 0.92);
        fz.lineTo(cx + (r + l) * Math.cos(a + 0.05), cy + (r + l) * Math.sin(a + 0.05) * 0.92);
      }
      stroke(ctx, fz, C(...line, 0.35), 0.7);
    }
    ctx.globalCompositeOperation = 'source-over';
    const nx = cx + r * 0.15 * Math.sin(lp(t, 3) + i), ny = cy + r * 0.12 * Math.cos(lp(t, 4) + i), nr = r * (0.32 + 0.08 * Math.sin(lp(t, 6) + i));
    if (white) {
      ctx.strokeStyle = C(...line, 0.75); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(nx, ny, nr, 0, TAU); ctx.stroke();
      glow(ctx, nx, ny, nr, [[0, 'rgba(255,255,255,0.18)'], [1, 'rgba(255,255,255,0)']]);
      ctx.strokeStyle = C(...line, 0.5); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(nx + nr * 0.3, ny - nr * 0.2, nr * 0.25, 0, TAU); ctx.stroke();
    } else glossy(ctx, nx, ny, nr, C(0.32, 0.48, 0.75), C(0.06, 0.12, 0.25), C(...line));
  }
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 70; i++) {
    dot(ctx, w * lap(t, 1 + Math.round(2 * rnd(i, 71)), rnd(i, 72)), h * rnd(i, 73) + 20 * Math.sin(lp(t, 3) + i), 1 + 1.5 * rnd(i, 74), C(...line, 0.25));
  }
}

// ---------------------------------------------------------------- Gold geometry
function geometry(ctx, w, h, t, level) {
  fillBg(ctx, w, h, C(0.02, 0.015, 0.03)); camera(ctx, w, h, t, 0.5);
  const v = cycleVar(t, 51), gold = [1, 0.76, 0.42], cx = w / 2, cy = h / 2, R = Math.min(w, h) * 0.47;
  ctx.globalCompositeOperation = 'lighter';
  blurLayer(ctx, 40, o => {
    for (let i = 0; i < 10; i++) {
      const a = rnd(i, 81) * TAU + lp(t, 1 + (i % 3));
      dot(o, cx + R * 0.7 * Math.cos(a), cy + R * 0.9 * Math.sin(a), w * 0.15, C(0.6, 0.45, 0.3, 0.1));
    }
  });
  for (let i = 0; i < 14; i++) {
    const r = R * (0.35 + 0.65 * i / 13) * (1 + 0.01 * Math.sin(lp(t, 4) + i));
    const rot = lp(t, (i % 5) - 2) + i;
    ctx.strokeStyle = C(...gold, 0.18 + 0.12 * (0.5 + 0.5 * Math.sin(lp(t, 6) + i)));
    if (i % 3 === 1) { ctx.setLineDash([2, 6 + i]); ctx.lineDashOffset = rot * 20; ctx.lineWidth = 0.8; } else { ctx.setLineDash([]); ctx.lineWidth = 0.7; }
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
  }
  ctx.setLineDash([]);
  const lat = new Path2D();
  for (let s = 0; s < 72; s++) {
    const a = s / 72 * TAU + lp(t, 1) * 0.5;
    lat.moveTo(cx + R * 0.35 * Math.cos(a), cy + R * 0.35 * Math.sin(a));
    lat.lineTo(cx + R * 0.95 * Math.cos(a + 0.4), cy + R * 0.95 * Math.sin(a + 0.4));
  }
  stroke(ctx, lat, C(...gold, 0.07), 0.5);
  ctx.strokeStyle = C(...gold, 0.55); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx, cy - R * 1.05); ctx.lineTo(cx, cy + R * 1.05); ctx.stroke();
  const ey = cy - R * 0.62;
  for (let i = 0; i < 9; i++) {
    ctx.strokeStyle = C(...gold, 0.25 + 0.04 * i); ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(cx, ey, R * (0.06 + 0.022 * i) * (1 + 0.03 * Math.sin(lp(t, 7) - i * 0.5)), 0, TAU); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  glow(ctx, cx, ey, R * 0.06, [[0, C(0.05, 0.04, 0.12)], [1, C(0.25, 0.2, 0.45)]]);
  ctx.globalCompositeOperation = 'lighter';
  const rib = new Path2D();
  for (let i = 0; i < 12; i++) {
    const amp = R * (0.25 + 0.35 * rnd(i, 82)) * (1 + 0.1 * v), ph = rnd(i, 83) * TAU + lp(t, 2 + (i % 4)), fr = 1.5 + 2 * rnd(i, 84);
    for (let j = 0; j <= 80; j++) {
      const s = j / 80, y = cy - R * 0.6 + s * R * 1.5, x = cx + amp * Math.sin(s * fr * TAU + ph) * (0.3 + 0.7 * Math.sin(s * Math.PI));
      j ? rib.lineTo(x, y) : rib.moveTo(x, y);
    }
  }
  blurLayer(ctx, 5, o => stroke(o, rib, C(...gold, 0.35), 3));
  stroke(ctx, rib, C(...gold, 0.45), 0.9);
  for (let i = 0; i < 5; i++) {
    const y = cy - R * 0.2 + i * R * 0.24 + 6 * Math.sin(lp(t, 5) + i), r = R * 0.012 * (1 + 0.5 * (0.5 + 0.5 * Math.sin(lp(t, 12 + i))));
    glow(ctx, cx, y, r * 4, [[0, C(...gold, 0.6)], [1, C(...gold, 0)]]);
  }
  const sr = R * 0.22 * (1 + 0.12 * Math.sin(lp(t, 15)) + 0.05 * Math.sin(lp(t, 4)) + level * 0.35);
  glow(ctx, cx, cy, sr, [[0, '#fff'], [0.45, C(...gold, 0.6)], [1, C(...gold, 0)]]);
  ctx.strokeStyle = C(...gold, 0.7); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R * 0.1, 0, TAU); ctx.stroke();
  for (let i = 0; i < 140; i++) {
    const a = rnd(i, 85) * TAU + lp(t, Math.round(1 + 4 * rnd(i, 86))), rr = R * (0.2 + 0.9 * rnd(i, 87));
    const tw = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(lp(t, 20 + Math.round(30 * rnd(i, 88))) + i));
    dot(ctx, cx + rr * Math.cos(a), cy + rr * Math.sin(a), 1 + rnd(i, 89), C(...gold, 0.6 * tw));
  }
}

// ---------------------------------------------------------------- Ocean
function ocean(ctx, w, h, t, level) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.5); sky.addColorStop(0, C(0.01, 0.03, 0.09)); sky.addColorStop(1, C(0.05, 0.12, 0.24));
  ctx.fillStyle = sky; ctx.fillRect(-w, -h, w * 3, h * 3);
  camera(ctx, w, h, t, 0.5);
  const v = cycleVar(t, 61);
  for (let i = 0; i < 70; i++) {
    const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(lp(t, 15 + Math.round(35 * rnd(i, 3))) + i));
    dot(ctx, rnd(i, 1) * w, rnd(i, 2) * h * 0.42, 0.8, C(1, 1, 1, 0.5 * tw));
  }
  const mx = w * (0.7 + 0.02 * Math.sin(lp(t, 1))), my = h * (0.2 + 0.01 * Math.sin(lp(t, 2)));
  glow(ctx, mx, my, 130, [[0, C(1, 1, 1, 0.22 + level * 0.12)], [1, C(1, 1, 1, 0)]]);
  glossy(ctx, mx, my, 24, C(0.96, 0.96, 1), C(0.7, 0.72, 0.82), '#fff');
  for (let i = 0; i < 40; i++) {
    const y = h * (0.48 + 0.5 * rnd(i, 91)), len = 10 + 40 * rnd(i, 92), x = mx + (rnd(i, 93) - 0.5) * 80 + 14 * Math.sin(lp(t, 10 + (i % 7)) + i);
    ctx.fillStyle = C(1, 1, 1, 0.25 * (0.5 + 0.5 * Math.sin(lp(t, 13 + (i % 11)) + i))); ctx.fillRect(x - len / 2, y, len, 1.2);
  }
  for (let i = 0; i < 8; i++) {
    const f = i / 7, baseY = h * (0.47 + 0.45 * f * f);
    const amp = (3 + 24 * f) * (1 + 0.15 * Math.sin(lp(t, 2) + f * 3) + level * 0.6 + 0.2 * v);
    const k = TAU / (w * (1.5 - 0.9 * f)), c1 = 5 + i * 2, c2 = 9 + i * 3;
    const wave = new Path2D(), crest = new Path2D();
    wave.moveTo(-40, h + 40);
    for (let x = -40, j = 0; x <= w + 40; x += 6, j++) {
      const y = baseY + amp * Math.sin(k * x + lp(t, c1) + i * 1.3) + amp * 0.35 * Math.sin(k * 2.3 * x - lp(t, c2) + i) + amp * 0.15 * Math.sin(k * 4.1 * x + lp(t, c1 + c2));
      wave.lineTo(x, y); j ? crest.lineTo(x, y) : crest.moveTo(x, y);
    }
    wave.lineTo(w + 40, h + 40); wave.closePath();
    const g = ctx.createLinearGradient(0, baseY - amp, 0, h);
    g.addColorStop(0, C(0.05 + 0.07 * f, 0.17 + 0.24 * f, 0.3 + 0.22 * f)); g.addColorStop(1, C(0.01, 0.04, 0.09));
    ctx.fillStyle = g; ctx.fill(wave);
    stroke(ctx, crest, C(1, 1, 1, 0.06 + 0.3 * f), 0.8 + 1.6 * f);
  }
}

// ---------------------------------------------------------------- Rain / Storm
function drawRain(ctx, w, h, t, level, storm) {
  const count = storm ? 280 : 230;
  const slant = (storm ? 0.28 : 0.08) + (storm ? 0.1 : 0.06) * Math.sin(lp(t, 2)) + 0.03 * Math.sin(lp(t, 7));
  const ls = [new Path2D(), new Path2D(), new Path2D()];
  for (let i = 0; i < count; i++) {
    const depth = rnd(i, 3), b = Math.min(2, Math.floor(depth * 3)), len = 10 + 28 * depth, span = h + len;
    const falls = Math.round(180 * (520 + 760 * depth) * (storm ? 1.25 : 1) / span);
    const y = lap(t, falls, rnd(i, 2)) * span - len;
    let x = rnd(i, 1) * (w + 120) - 60 + y * slant; x = (x % (w + 120)) - 60;
    ls[b].moveTo(x, y); ls[b].lineTo(x + len * slant, y + len);
  }
  for (let b = 0; b < 3; b++) stroke(ctx, ls[b], C(0.75, 0.82, 0.95, 0.12 + 0.15 * b + level * 0.12), 0.6 + 0.45 * b);
  for (let i = 0; i < 40; i++) {
    const ph = lap(t, Math.round(180 / (0.6 + rnd(i, 5) * 0.9)), rnd(i, 6)), x = rnd(i, 4) * w, r = 2 + 10 * ph;
    ctx.strokeStyle = C(1, 1, 1, 0.22 * (1 - ph)); ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.ellipse(x, h * 0.94, r, r * 0.25, 0, 0, TAU); ctx.stroke();
  }
  const g = ctx.createLinearGradient(0, h * 0.75, 0, h);
  g.addColorStop(0, C(0.6, 0.7, 0.85, 0)); g.addColorStop(1, C(0.6, 0.7, 0.85, 0.12 + 0.05 * Math.sin(lp(t, 3))));
  ctx.fillStyle = g; ctx.fillRect(-50, h * 0.75, w + 100, h * 0.3);
}
function rain(ctx, w, h, t, level) {
  fillBg(ctx, w, h, [C(0.05, 0.07, 0.11), C(0.1, 0.14, 0.2)]); camera(ctx, w, h, t, 0.3);
  drawRain(ctx, w, h, t, level, false);
}
const PERIOD = 7.5;
function segment(t) { return Math.floor(t / LOOP) * 100 + Math.floor((t % LOOP) / PERIOD); }
function flash(t) {
  const seg = segment(t);
  if (rnd(seg, 7) <= 0.25) return 0;
  const d = t - (Math.floor(t / PERIOD) * PERIOD + 1.5 + rnd(seg, 8) * 4);
  if (d < 0 || d > 0.9) return 0;
  if (d < 0.07) return 1; if (d < 0.14) return 0.25; if (d < 0.24) return 0.85;
  return Math.exp(-(d - 0.24) * 7);
}
function storm(ctx, w, h, t, level) {
  const fl = flash(t);
  fillBg(ctx, w, h, [C(0.04, 0.05, 0.08), C(0.09, 0.1, 0.14)]); camera(ctx, w, h, t, 0.4);
  blurLayer(ctx, 34, o => {
    for (let i = 0; i < 16; i++) {
      const cw = w * (0.45 + 0.5 * rnd(i, 11)), ch = h * (0.1 + 0.1 * rnd(i, 12));
      const x = lap(t, 1 + Math.round(2 * rnd(i, 13)), rnd(i, 14)) * (w + cw) - cw * 0.5;
      const y = h * (0.02 + 0.42 * rnd(i, 15)) + 15 * Math.sin(lp(t, 3) + i);
      const lit = 0.22 + 0.18 * rnd(i, 16) + level * 0.08 + fl * 0.55;
      o.fillStyle = C(lit * 0.85, lit * 0.88, lit); o.beginPath();
      o.ellipse(x, y + ch / 2, cw / 2, ch * (1 + 0.15 * Math.sin(lp(t, 4) + i)) / 2, 0, 0, TAU); o.fill();
    }
  });
  if (fl > 0.25) {
    const seg = segment(t), p = new Path2D();
    let x = w * (0.2 + 0.6 * rnd(seg, 21)), y = h * 0.18; p.moveTo(x, y);
    for (let j = 0; y < h * (0.55 + 0.2 * rnd(seg, 22)); j++) { x += (rnd(seg * 31 + j, 23) - 0.5) * 44; y += 14 + 22 * rnd(seg * 31 + j, 24); p.lineTo(x, y); }
    stroke(ctx, p, C(0.75, 0.8, 1, 0.35 * fl), 9); stroke(ctx, p, C(1, 1, 1, fl), 2);
  }
  drawRain(ctx, w, h, t, level, true);
  if (fl > 0) { ctx.fillStyle = C(0.8, 0.85, 1, 0.22 * fl); ctx.fillRect(-100, -100, w + 200, h + 200); }
}

// ---------------------------------------------------------------- River
function river(ctx, w, h, t, level) {
  fillBg(ctx, w, h, [C(0.03, 0.08, 0.1), C(0.06, 0.18, 0.2), C(0.03, 0.08, 0.1)]); camera(ctx, w, h, t, 0.4);
  const v = cycleVar(t, 71);
  blurLayer(ctx, 1.2, o => {
    for (let i = 0; i < 70; i++) {
      const y0 = h * (0.12 + 0.76 * rnd(i, 31)), len = 60 + 180 * rnd(i, 32), span = w + len;
      const laps = Math.round(180 * (40 + 90 * rnd(i, 33)) / span), x0 = lap(t, laps, rnd(i, 34)) * span - len;
      const wav = 6 * (1 + level * 0.5 + 0.3 * v), p = new Path2D();
      for (let x = x0; x <= x0 + len; x += 8) { const y = y0 + wav * Math.sin(x * 0.012 + i + lp(t, 17)); x === x0 ? p.moveTo(x, y) : p.lineTo(x, y); }
      stroke(o, p, C(0.7, 0.95, 0.95, 0.08 + 0.22 * rnd(i, 35)), 1 + 1.5 * rnd(i, 36));
    }
  });
  for (let i = 0; i < 35; i++) {
    const tw = Math.max(0, Math.sin(lp(t, 30 + Math.round(60 * rnd(i, 41))) + i * 2.1));
    dot(ctx, lap(t, 2 + Math.round(3 * rnd(i, 42)), rnd(i, 44)) * w, h * (0.15 + 0.7 * rnd(i, 43)), 1.2, C(1, 1, 1, 0.7 * tw * tw));
  }
  [[true, 1], [false, -1]].forEach(([top, sign]) => {
    const base = top ? -60 : h + 60, p = new Path2D(); p.moveTo(-60, base);
    for (let x = -60; x <= w + 70; x += 10) p.lineTo(x, base + sign * (60 + h * 0.08 + 14 * Math.sin(x * 0.02 + (top ? 0 : 2) + lp(t, 1)) + 8 * Math.sin(x * 0.051)));
    p.lineTo(w + 70, base); p.closePath(); ctx.fillStyle = C(0.01, 0.03, 0.03); ctx.fill(p);
  });
}

// ---------------------------------------------------------------- Wind
function wind(ctx, w, h, t, level) {
  fillBg(ctx, w, h, [C(0.07, 0.07, 0.1), C(0.14, 0.13, 0.16)]); camera(ctx, w, h, t, 0.6);
  blurLayer(ctx, 26, o => {
    for (let i = 0; i < 22; i++) {
      const mw = w * (0.4 + 0.6 * rnd(i, 51)), mh = 24 + 70 * rnd(i, 52), span = w + mw;
      const laps = Math.max(1, Math.round(180 * (18 + 50 * rnd(i, 53)) / span));
      const x = lap(t, laps, rnd(i, 54)) * span - mw, y = h * rnd(i, 55) + 20 * Math.sin(lp(t, 9) + i);
      o.fillStyle = C(0.8, 0.78, 0.85, 0.05 + 0.1 * rnd(i, 56) + level * 0.05);
      o.beginPath(); o.roundRect ? o.roundRect(x, y, mw, mh, mh / 2) : o.rect(x, y, mw, mh); o.fill();
    }
  });
}

export const SCENES = {
  swirl: goldSwirl, ink, coral, blueCells: (c, w, h, t, l) => cells(c, w, h, t, l, false),
  whiteCells: (c, w, h, t, l) => cells(c, w, h, t, l, true), geometry, ocean, rain, storm, river, wind
};
export const ROOM_SCENE = {
  Sleep: 'geometry', Meditation: 'swirl', Spa: 'ink', 'Sound Bath': 'coral', Ocean: 'ocean', Rain: 'rain',
  Thunderstorm: 'storm', River: 'river', Wind: 'wind', Birds: 'blueCells', Forest: 'whiteCells'
};

/** Draw one frame of a scene into a canvas sized to its box. */
export function drawScene(canvas, name, t, level = 0) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.filter = 'none'; ctx.setLineDash([]);
  ctx.save();
  (SCENES[name] || goldSwirl)(ctx, w, h, t, level);
  ctx.restore();
}

/** Run a scene live in a canvas; returns a stop function. */
export function runScene(canvas, getName, getLevel) {
  let raf = 0, alive = true;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frame = () => {
    if (!alive) return;
    const t = (performance.now() / 1000 + 1000) % (LOOP * 40);
    drawScene(canvas, getName(), reduce ? 37 : t, getLevel ? getLevel() : 0);
    raf = requestAnimationFrame(frame);
  };
  frame();
  return () => { alive = false; cancelAnimationFrame(raf); };
}
