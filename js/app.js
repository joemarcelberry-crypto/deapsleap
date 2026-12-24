import { Meter, drawScene, runScene, ROOM_SCENE } from './scenes.js?v=20261224i';
const BUILD = '20261224i';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = {
  get(k, d) { try { const v = localStorage.getItem('deap:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('deap:' + k, JSON.stringify(v)); } catch {} }
};

// ------------------------------------------------------------------ state
const S = Object.assign({
  bin: { enabled: false, leftHz: 140, rightHz: 146, volume: 0.25, driftOn: false, driftMode: 'wander', driftMin: 1.5, driftMax: 8, driftPace: 6, pitchWander: 10 },
  tone: { enabled: false, hz: 528, volume: 0.2, pulse: true, bpm: 60, duty: 0.4, warm: true },
  noise: { brown: 0, pink: 0, white: 0 },
  atmos: [0, 0, 0, 0, 0],
  master: 0.85, roomVol: 0.8, timer: 0, fade: 10
}, store.get('state', {}));
if (S.tone.chords == null) S.tone.chords = false;
if (S.tone.chordVol == null) S.tone.chordVol = 0.6;
if (!S.tone.chordMode) S.tone.chordMode = 'gen';
if (S.roomVol == null) S.roomVol = 0.8;
const save = () => store.set('state', S);

const ROOMS = ['Sleep', 'Meditation', 'Spa', 'Sound Bath', 'Ocean', 'Rain', 'Wind'];
const KIND = {
  Sleep: 'Thin synth pad', Meditation: 'Digital bowls', Spa: 'Guitar, ocean & rain', 'Sound Bath': 'Sustaining bowls',
  Ocean: 'Digital ocean', Rain: 'Digital rain', Wind: 'Rising wind'
};
const BLURB = {
  Sleep: 'One thin, still pad that barely moves', Meditation: 'Soft bowls, struck slowly', Spa: 'Soft guitar over a quiet sea and gentle rain',
  'Sound Bath': 'Bowls that swell and sustain', Ocean: 'Slow waves rolling in', Rain: 'Steady, gentle rain',
  Wind: 'Wind that rises and falls'
};

// ------------------------------------------------------------------ audio engine
const A = {
  ctx: null, node: null, master: null, analyser: null, ready: null, room: null,
  live: { l: S.bin.leftHz, r: S.bin.rightHz, lit: false }
};
// Phones only allow sound that starts inside the tap itself, so this runs synchronously on every touch, click or key,
// before anything waits: it creates and resumes the audio context and asks iOS to treat
// this as media playback (so the ring/silent switch doesn't mute it).
// iPhones mute web audio when the ring/silent switch is on silent. A silent, looping audio element started from a
// tap moves the page into "media playback" mode, so the sound engine is heard even with the switch on silent.
let keepAlive = null;
function silentLoop() {
  if (keepAlive) return keepAlive;
  const sr = 8000, n = sr, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  keepAlive = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' })));
  keepAlive.loop = true; keepAlive.playsInline = true; keepAlive.setAttribute('playsinline', ''); keepAlive.volume = 0.01;
  return keepAlive;
}
function unlockAudio(e) {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  if (!e || e.type !== 'pointerdown') { try { const k = silentLoop(); if (k.paused) k.play().catch(() => {}); } catch {} }
  if (!A.ctx) {
    try { A.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' }); }
    catch { A.ctx = new (window.AudioContext || window.webkitAudioContext)(); }
  }
  if (A.ctx.state !== 'running') {
    A.ctx.resume().catch(() => {});
    try { const s = A.ctx.createBufferSource(); s.buffer = A.ctx.createBuffer(1, 1, 22050); s.connect(A.ctx.destination); s.start(0); } catch {}
  }
}
['pointerdown', 'touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, unlockAudio, { capture: true, passive: true }));
window.__deapLevel = () => Meter.level;

function initAudio() {
  if (A.ready) return A.ready;
  A.ready = (async () => {
    unlockAudio();
    const ctx = A.ctx;
    await ctx.audioWorklet.addModule('js/dsp.js?v=' + BUILD);
    A.master = ctx.createGain(); A.master.gain.value = S.master;
    A.fade = ctx.createGain();
    A.analyser = ctx.createAnalyser(); A.analyser.fftSize = 1024;
    A.master.connect(A.fade); A.fade.connect(A.analyser); A.analyser.connect(ctx.destination);
    A.node = new AudioWorkletNode(ctx, 'deap', { numberOfInputs: 0, outputChannelCount: [2] });
    A.node.connect(A.master);
    A.node.port.onmessage = e => { A.live.l = e.data.liveL; A.live.r = e.data.liveR; A.live.lit = e.data.lit; A.live.chord = e.data.chord; };
    pushAll();
    meterLoop();
  })();
  return A.ready;
}
const send = m => A.node && A.node.port.postMessage(m);
function pushAll() { send({ bin: { ...S.bin } }); send({ tone: { ...S.tone } }); send({ noise: { ...S.noise } }); send({ atmos: S.atmos }); }
async function resume() { await initAudio(); if (A.ctx.state !== 'running') await A.ctx.resume(); setTimeout(render, 0); }

function meterLoop() {
  const buf = new Float32Array(A.analyser.fftSize);
  const tick = () => {
    A.analyser.getFloatTimeDomainData(buf);
    let s = 0; for (let i = 0; i < buf.length; i += 2) s += buf[i] * buf[i];
    const v = Math.min(1, Math.sqrt(s / (buf.length / 2)) * 4);
    Meter.level += (v - Meter.level) * (v > Meter.level ? 0.25 : 0.06);
    Meter.mood += (v - Meter.mood) * 0.0004;
    updateLive();
    requestAnimationFrame(tick);
  };
  tick();
}

let chime;
async function playChime() {
  await resume();
  try {
    if (!chime) { const r = await fetch('media/begin.mp3'); chime = await A.ctx.decodeAudioData(await r.arrayBuffer()); }
    // seven semitones down, darker and softer: the door into deep sleep
    const s = A.ctx.createBufferSource(), g = A.ctx.createGain(), lp = A.ctx.createBiquadFilter(), lp2 = A.ctx.createBiquadFilter();
    s.buffer = chime; s.playbackRate.value = Math.pow(2, -7 / 12);
    lp.type = lp2.type = 'lowpass'; lp.frequency.value = 900; lp2.frequency.value = 1400; lp.Q.value = 0.5; lp2.Q.value = 0.5;
    g.gain.value = 0.75;
    s.connect(lp); lp.connect(lp2); lp2.connect(g); g.connect(A.fade); s.start();
  } catch {}
}

// ------------------------------------------------------------------ rooms (generated live in the sound engine)
const roomOn = () => !!A.room && !A.room.paused;
async function startRoom(name) {
  await resume();
  stopLab();
  if (A.room && A.room.name !== name) stopRoom();
  if (A.room && A.room.name === name) { if (A.room.paused) roomToggle(); return; }
  A.room = { name, paused: false };
  send({ room: { name, paused: false, vol: S.roomVol } });
  mediaSession(); render();
}
function stopRoom() {
  if (!A.room) return;
  send({ room: { name: null } }); A.room = null; render();
}
function roomToggle() { if (!A.room) return; A.room.paused = !A.room.paused; send({ room: { paused: A.room.paused } }); render(); }

// ------------------------------------------------------------------ session timer
let timerEnd = 0, timerFading = false, timerId = 0;
function setTimer(min) {
  S.timer = min; save(); timerEnd = min ? Date.now() + min * 60000 : 0; timerFading = false;
  if (A.fade) { A.fade.gain.cancelScheduledValues(A.ctx.currentTime); A.fade.gain.setTargetAtTime(1, A.ctx.currentTime, 0.3); }
  render();
}
function timerTick() {
  const el = $('#timerLeft');
  if (!timerEnd) { el.textContent = ''; return; }
  const left = timerEnd - Date.now();
  if (left <= 0) { timerEnd = 0; stopAll(); A.fade && A.fade.gain.setValueAtTime(1, A.ctx.currentTime + 0.05); el.textContent = ''; render(); return; }
  const fadeMs = S.fade * 60000;
  if (!timerFading && left <= fadeMs && A.fade) {
    timerFading = true;
    A.fade.gain.setValueAtTime(A.fade.gain.value, A.ctx.currentTime);
    A.fade.gain.linearRampToValueAtTime(0.0001, A.ctx.currentTime + left / 1000);
  }
  const m = Math.ceil(left / 60000), h = Math.floor(m / 60);
  el.textContent = (h ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`) + (timerFading ? ' · fading' : '');
}
function labOn() { return S.bin.enabled || S.tone.enabled || S.atmos.some(v => v > 0) || S.noise.brown + S.noise.pink + S.noise.white > 0; }
function anythingOn() { return S.bin.enabled || S.tone.enabled || S.atmos.some(v => v > 0) || S.noise.brown + S.noise.pink + S.noise.white > 0 || roomOn(); }
function stopAll() {
  S.bin.enabled = false; S.tone.enabled = false; S.atmos = [0, 0, 0, 0, 0]; S.noise = { brown: 0, pink: 0, white: 0 };
  pushAll(); stopRoom(); save(); syncControls(); render();
}

function mediaSession() {
  if (!('mediaSession' in navigator)) return;
  const R = A.room;
  navigator.mediaSession.metadata = new MediaMetadata({ title: R ? R.name : 'Frequency Lab', artist: 'DEAP SLEAP', album: R ? 'Soundscapes' : 'Frequencies' });
  try {
    navigator.mediaSession.setActionHandler('play', () => { A.ctx.resume(); if (A.room && A.room.paused) roomToggle(); render(); });
    navigator.mediaSession.setActionHandler('pause', () => { if (roomOn()) roomToggle(); else A.ctx.suspend(); render(); });
  } catch {}
}
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => wakeLock = null); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch {}
}

// ------------------------------------------------------------------ controls
function knob(el) {
  const min = +el.dataset.min, max = +el.dataset.max, step = +(el.dataset.step || 1), key = el.dataset.bind;
  const out = $('output', el), input = el.parentElement.querySelector('input[type=number]');
  const get = () => getPath(key), set = v => {
    v = Math.min(max, Math.max(min, Math.round(v / step) * step)); setPath(key, +v.toFixed(2)); show(); changed(key);
  };
  const show = () => {
    const v = get(), f = (v - min) / (max - min);
    el.style.setProperty('--f', f); el.setAttribute('aria-valuenow', v);
    if (out) out.textContent = fmt(v, step); if (input && document.activeElement !== input) input.value = v;
  };
  el.tabIndex = 0; el.setAttribute('role', 'slider'); el.setAttribute('aria-valuemin', min); el.setAttribute('aria-valuemax', max);
  let y0 = 0, v0 = 0;
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); y0 = e.clientY; v0 = get(); el.classList.add('drag'); });
  el.addEventListener('pointermove', e => {
    if (!el.hasPointerCapture(e.pointerId)) return;
    const range = max - min, sens = e.shiftKey ? 1200 : 260;
    set(v0 + (y0 - e.clientY) / sens * range);
  });
  el.addEventListener('pointerup', () => el.classList.remove('drag'));
  el.addEventListener('wheel', e => { e.preventDefault(); set(get() - Math.sign(e.deltaY) * step * (e.shiftKey ? 1 : 5)); }, { passive: false });
  el.addEventListener('keydown', e => {
    const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); set(get() + d * step * (e.shiftKey ? 10 : 1)); }
  });
  if (input) input.addEventListener('change', () => set(+input.value));
  el._show = show; show();
}
const fmt = (v, step) => step < 1 ? (+v).toFixed(step < 0.1 ? 2 : 1) : String(Math.round(v));
function getPath(k) { return k.split('.').reduce((o, p) => o[p], S); }
function setPath(k, v) { const p = k.split('.'), last = p.pop(); p.reduce((o, q) => o[q], S)[last] = v; }

// Only one thing plays at a time: starting anything in the Lab stops the soundscape, and a soundscape stops the Lab.
function stopLab() {
  if (!labOn()) return;
  S.bin.enabled = false; S.tone.enabled = false; S.atmos = [0, 0, 0, 0, 0]; S.noise = { brown: 0, pink: 0, white: 0 };
  pushAll(); save(); syncControls();
}
const LAB = new Set(['bin', 'tone', 'noise', 'atmos']);
function changed(key) {
  const [grp] = key.split('.');
  if (LAB.has(grp) && A.room && labOn()) stopRoom();
  if (grp === 'bin') send({ bin: { ...S.bin } });
  else if (grp === 'tone') send({ tone: { ...S.tone } });
  else if (grp === 'noise') send({ noise: { ...S.noise } });
  else if (grp === 'atmos') send({ atmos: S.atmos });
  else if (key === 'master' && A.master) A.master.gain.setTargetAtTime(S.master, A.ctx.currentTime, 0.05);
  else if (key === 'roomVol') send({ room: { vol: S.roomVol } });
  if (key === 'bin.leftHz' || key === 'bin.rightHz') { $$('.band-chip').forEach(c => c.classList.remove('on')); }
  save(); render();
}

function bindRanges() {
  $$('input[type=range][data-bind]').forEach(r => {
    const k = r.dataset.bind, out = r.parentElement.querySelector('output');
    const show = () => { r.value = getPath(k); r.style.setProperty('--f', (r.value - r.min) / (r.max - r.min)); if (out) out.textContent = r.dataset.fmt ? fmtCustom(r.dataset.fmt, +r.value) : r.value; };
    r.addEventListener('input', async () => { await resume(); setPath(k, +r.value); show(); changed(k); });
    r._show = show; show();
  });
  $$('[data-toggle]').forEach(b => {
    const k = b.dataset.toggle;
    b.addEventListener('click', async () => { await resume(); setPath(k, !getPath(k)); changed(k); syncControls(); });
  });
  $$('[data-set]').forEach(b => b.addEventListener('click', async () => {
    await resume();
    const [k, v] = b.dataset.set.split('='); setPath(k, isNaN(+v) ? v : +v); changed(k); syncControls();
  }));
}
function fmtCustom(f, v) {
  if (f === 'pct') return Math.round(v * 100) + '%';
  if (f === 'hz') return v.toFixed(1) + ' Hz';
  if (f === 'min') return v + ' min';
  return v;
}
function syncControls() {
  $$('.knob').forEach(k => k._show && k._show());
  $$('input[type=range][data-bind]').forEach(r => r._show && r._show());
  $$('[data-toggle]').forEach(b => { const on = !!getPath(b.dataset.toggle); b.setAttribute('aria-pressed', on); });
  $$('[data-set]').forEach(b => { const [k, v] = b.dataset.set.split('='); b.classList.toggle('on', String(getPath(k)) === v); });
  $('#driftBody').hidden = !S.bin.driftOn;
  $('#toneBpmRow').hidden = !S.tone.pulse;
  $('#chordInfo').hidden = !S.tone.chords;
  $('#timerSel').value = String(S.timer && timerEnd ? S.timer : 0);
}

function updateLive() {
  const l = S.bin.driftOn && S.bin.enabled ? A.live.l : S.bin.leftHz, r = S.bin.driftOn && S.bin.enabled ? A.live.r : S.bin.rightHz;
  const beat = Math.abs(r - l);
  $('#beatHz').textContent = beat.toFixed(1);
  $('#beatBand').textContent = bandOf(beat);
  $('#liveL').textContent = l.toFixed(1); $('#liveR').textContent = r.toFixed(1);
  $('#toneLamp').classList.toggle('lit', S.tone.enabled && (!S.tone.pulse || A.live.lit));
  const ch = S.tone.enabled && S.tone.chords ? A.live.chord || '' : '';
  const cn = $('#chordNow'); if (cn && cn.textContent !== (ch || '—')) cn.textContent = ch || '—';
  timerTick();
}
function bandOf(b) { return b < 0.5 ? 'Sub-delta' : b < 4 ? 'Delta · deep sleep' : b < 8 ? 'Theta · drift, dreams' : b < 13 ? 'Alpha · calm focus' : b < 30 ? 'Beta · alert' : 'Gamma'; }

// ------------------------------------------------------------------ views
let roomStopScene = null;
function render() {
  const playing = anythingOn();
  $('#sessionBar').classList.toggle('active', playing);
  $('#nowName').textContent = A.room ? A.room.name : (S.bin.enabled || S.tone.enabled || S.atmos.some(v => v) ? 'Frequency Lab' : 'Nothing playing');
  $('#nowSub').textContent = A.room ? KIND[A.room.name] + (A.room.paused ? ' · paused' : ' · live') : layersText();
  const barPlaying = A.room ? roomOn() && A.ctx.state === 'running' : labOn() && A.ctx && A.ctx.state === 'running';
  $('#roomPlay').setAttribute('aria-label', barPlaying ? 'Pause' : 'Play');
  $('#roomPlay').classList.toggle('paused', !barPlaying);
  $('#roomPlayIn').classList.toggle('paused', !(A.room && A.room.name === $('#room').dataset.room && roomOn()));
  $$('.tile').forEach(t => t.classList.toggle('playing', roomOn() && A.room.name === t.dataset.room));
  const rv = $('#room');
  if (!rv.hidden) {
    const name = rv.dataset.room;
    $('#roomState').textContent = A.room && A.room.name === name ? (A.room.paused ? 'Paused' : 'Playing · generated live') : '';
  }
  keepAwake(playing);
  if (A.ctx && 'mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
}
function layersText() {
  const on = [];
  if (S.bin.enabled) on.push('binaural'); if (S.tone.enabled) on.push(S.tone.hz + ' Hz' + (S.tone.chords ? ' chords' : ''));
  ['pad', 'bowls', 'ocean', 'rain', 'thunder'].forEach((n, i) => S.atmos[i] > 0 && on.push(n));
  if (S.noise.brown + S.noise.pink + S.noise.white > 0) on.push('noise');
  return on.join(' · ') || 'Press play on any layer';
}

function buildTiles() {
  const grid = $('#tiles'); grid.innerHTML = '';
  ROOMS.forEach(name => {
    const b = document.createElement('button');
    b.className = 'tile'; b.dataset.room = name;
    b.innerHTML = `<canvas aria-hidden="true"></canvas><span class="tile-meta"><span class="tile-kind">${KIND[name]}</span><span class="tile-name">${name}</span><span class="tile-blurb">${BLURB[name]}</span></span><span class="tile-eq" aria-hidden="true"><i></i><i></i><i></i></span>`;
    b.addEventListener('click', () => openRoom(name));
    grid.appendChild(b);
  });
  requestAnimationFrame(drawTiles);
}
function drawTiles() { $$('.tile').forEach((t, i) => drawScene($('canvas', t), ROOM_SCENE[t.dataset.room], 37 + i * 11, 0)); }

function openRoom(name) {
  const rv = $('#room'); rv.dataset.room = name; rv.hidden = false;
  $('#roomTitle').textContent = name; $('#roomBlurb').textContent = BLURB[name];
  $('#roomShapeCard').hidden = true;
  $('#roomShapeNote').textContent = 'Generated live, so it never repeats.';
  document.body.classList.add('in-room');
  roomStopScene && roomStopScene();
  roomStopScene = runScene($('#roomCanvas'), () => ROOM_SCENE[name], () => Meter.level);
  startRoom(name);
  render();
  $('#roomClose').focus();
}
function closeRoom() {
  $('#room').hidden = true; document.body.classList.remove('in-room');
  roomStopScene && roomStopScene(); roomStopScene = null; render();
}

// ------------------------------------------------------------------ landing + app shell
const INTRO = ['swirl', 'geometry', 'ink', 'coral', 'blueCells', 'ocean'];
function heroLoop() {
  const a = $('#heroA'), b = $('#heroB');
  let idx = 0, stopA = runScene(a, () => INTRO[idx % INTRO.length], () => Meter.level), stopB = null;
  setInterval(() => {
    if (document.hidden || $('#app').classList.contains('open')) return;
    const next = idx + 1;
    stopB = runScene(b, () => INTRO[next % INTRO.length], () => Meter.level);
    b.classList.add('show');
    setTimeout(() => {
      idx = next; stopA(); stopA = runScene(a, () => INTRO[idx % INTRO.length], () => Meter.level);
      b.classList.remove('show'); setTimeout(() => { stopB && stopB(); stopB = null; }, 50);
    }, 3600);
  }, 12000);
}

function openApp(tab) {
  $('#app').classList.add('open'); $('#app').hidden = false; document.body.classList.add('app-open');
  showTab(tab || store.get('tab', 'lab'));
  requestAnimationFrame(() => { drawTiles(); syncControls(); });
}
function closeApp() { $('#app').classList.remove('open'); document.body.classList.remove('app-open'); setTimeout(() => { if (!$('#app').classList.contains('open')) $('#app').hidden = true; }, 400); }
function showTab(t) {
  store.set('tab', t);
  $$('.tab').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  $$('.panel').forEach(p => p.hidden = p.id !== 'panel-' + t);
  if (t === 'scapes') requestAnimationFrame(drawTiles);
}

async function boot() {
  $$('.knob').forEach(knob);
  bindRanges(); buildTiles(); syncControls(); render(); heroLoop();
  $$('[data-begin]').forEach(b => b.addEventListener('click', async () => { playChime(); openApp(b.dataset.begin || undefined); }));
  $('#appClose').addEventListener('click', closeApp);
  $$('.tab').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  $('#roomClose').addEventListener('click', closeRoom);
  $('#roomPlay').addEventListener('click', async () => {
    await initAudio();
    if (A.room) { if (A.ctx.state !== 'running') await A.ctx.resume(); roomToggle(); }
    else if (A.ctx.state === 'running' && labOn()) await A.ctx.suspend();
    else await A.ctx.resume();
    render();
  });
  $('#roomPlayIn').addEventListener('click', async () => { await resume(); const n = $('#room').dataset.room; if (A.room && A.room.name === n) roomToggle(); else startRoom(n); });
  $('#roomShape').addEventListener('click', () => { const c = $('#roomShapeCard'); c.hidden = !c.hidden; });
  $('#stopAll').addEventListener('click', stopAll);
  $('#timerSel').addEventListener('change', async e => { await resume(); setTimer(+e.target.value); });
  $('#driftReset').addEventListener('click', () => send({ binReset: true }));
  $$('[data-band]').forEach(b => b.addEventListener('click', async () => {
    await resume();
    const beat = +b.dataset.band; S.bin.rightHz = +(S.bin.leftHz + beat).toFixed(1); S.bin.enabled = true; stopRoom();
    send({ bin: { ...S.bin } }); save(); syncControls(); render();
    $$('[data-band]').forEach(x => x.classList.toggle('on', x === b));
  }));
  $$('[data-solf]').forEach(b => b.addEventListener('click', async () => {
    await resume(); S.tone.hz = +b.dataset.solf; S.tone.enabled = true; stopRoom(); send({ tone: { ...S.tone } }); save(); syncControls(); render();
  }));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (!$('#room').hidden) closeRoom(); else if ($('#app').classList.contains('open')) closeApp(); }
  });
  addEventListener('resize', () => { clearTimeout(boot._r); boot._r = setTimeout(drawTiles, 200); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  setInterval(timerTick, 1000);
  if (location.hash === '#lab' || location.hash === '#soundscapes') openApp(location.hash === '#lab' ? 'lab' : 'scapes');
}
boot();
