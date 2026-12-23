// All sounds are built live from layers (thump, slap, wet squelch, droplets, room echo), so there is nothing to download.
let ac, master, room, noise, mute = false; export const setMute = m => { mute = m; };
export function build(ctx) { // also used to check the mix offline
  ac = ctx; const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = .003; comp.release.value = .16;
  master = ac.createGain(); master.gain.value = 1.55; const lim = ac.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08; const trim = ac.createGain(); trim.gain.value = .82; master.connect(comp).connect(lim).connect(trim).connect(ac.destination);
  const sr = ac.sampleRate; noise = ac.createBuffer(1, sr * 2, sr); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = sr * .45 | 0, ir = ac.createBuffer(2, n, sr); for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { lp += (Math.random() * 2 - 1 - lp) * .35; b[i] = lp * (1 - i / n) ** 3.2; } }
  room = ac.createConvolver(); room.buffer = ir; const wet = ac.createGain(); wet.gain.value = .5; room.connect(wet).connect(comp);
}
let live = null; const bank = new Map();
export function unlock() { if (!live) { live = new (window.AudioContext || window.webkitAudioContext)(); build(live); graph = [ac, master, room, noise]; setTimeout(render, 50); } if (live.state !== 'running') live.resume?.(); }
let graph; const use = g => { [ac, master, room, noise] = g; };
function out(pan, wet) { const g = ac.createGain(); let node = g; if (pan && ac.createStereoPanner) { node = ac.createStereoPanner(); node.pan.value = pan; g.connect(node); } node.connect(master); if (wet) { const s = ac.createGain(); s.gain.value = wet; node.connect(s).connect(room); } return g; }
function env(g, t, a, v, dur) { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(Math.max(.0004, v * .012), t + dur); g.gain.linearRampToValueAtTime(0, t + dur + .015); }
function tone(type, f0, f1, dur, vol, at = 0, o = {}) {
  if (!ac || mute) return; const t = ac.currentTime + at, s = ac.createOscillator(), g = out(o.pan, o.wet ?? .15); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + (o.bend || dur)); env(g, t, o.a || .003, vol, dur);
  if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t); f.frequency.exponentialRampToValueAtTime(o.lp * .4, t + dur); s.connect(f).connect(g); } else s.connect(g); s.start(t); s.stop(t + dur + .02);
}
function hiss(kind, f0, f1, dur, vol, at = 0, o = {}) {
  if (!ac || mute) return; const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = out(o.pan, o.wet ?? .2); s.buffer = noise; f.type = kind; f.Q.value = o.q || 1; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, o.a || .004, vol * (kind === 'bandpass' ? 1.5 * Math.sqrt(o.q || 1) : 1), dur); s.connect(f).connect(g); s.start(t, Math.random()); s.stop(t + dur + .02);
}
const rnd = (a, b) => a + Math.random() * (b - a);
function squelch(at, f, v, o) { hiss('bandpass', f * 1.5, f * .45, .13, v, at, { q: 5, ...o }); hiss('bandpass', f * .6, f * 1.1, .09, v * .6, at + .05, { q: 7, ...o }); }
function drops(n, at, o) { for (let i = 0; i < n; i++) { const f = rnd(700, 1500); tone('sine', f, f * .5, .05, .09, at + rnd(0, .28), { wet: .5, ...o }); } }
const bell = (f, dur, v, at = 0, o = {}) => [[1, 1], [2.01, .5], [2.76, .35], [5.4, .18]].forEach(([k, a]) => tone('sine', f * k, f * k * .998, dur / Math.sqrt(k), v * a, at, { wet: .4, ...o }));
export const raw = {
  throw(w = 'tomato', pan = 0) { const k = { melon: .6, egg: 1.25, corn: 1.6 }[w] || 1; hiss('bandpass', 380 * k, 1900 * k, .2, .5, 0, { q: 1.6, a: .05, pan }); hiss('highpass', 3000, 6000, .1, .1, .03, { pan }); if (w === 'corn') tone('triangle', 260, 1100, .06, .3); if (w === 'chilli') hiss('bandpass', 900, 3400, .3, .25, 0, { q: .8, a: .08 }); if (w === 'melon') tone('sine', 120, 210, .16, .4); },
  come(w, pan) { hiss('bandpass', 500, 2600, .34, .7, 0, { q: 2.5, a: .28, pan }); },
  splat(w = 'tomato', o = {}) {
    const v = o.far ? .45 : 1, big = w === 'melon'; tone('sine', big ? 150 : 210, big ? 40 : 58, big ? .34 : .2, 1.1 * v, 0, o); tone('triangle', big ? 230 : 330, 90, .1, .5 * v, 0, o); hiss('lowpass', 2600, 300, big ? .3 : .2, .9 * v, .004, o); hiss('highpass', 1600, 900, .035, .7 * v, 0, o);
    if (w === 'egg') [0, .025, .06].forEach(t => hiss('highpass', 3800, 2400, .02, .5 * v, t, o)); if (big) [0, .04, .07, .11].forEach(t => hiss('bandpass', rnd(900, 1600), 400, .05, .6 * v, t, { q: 3, ...o }));
    if (w === 'corn') for (let i = 0; i < 7; i++) tone('triangle', rnd(500, 900), 200, .03, .2 * v, .02 + i * .022, o); squelch(.01, big ? 520 : 820, .9 * v, o); squelch(.08, big ? 380 : 610, .6 * v, o); drops(o.far ? 2 : 5, .08, o); if (w === 'chilli') hiss('bandpass', 700, 2600, .5, .35 * v, .03, { q: .7, a: .1, ...o });
  },
  mark() { hiss('highpass', 5200, 4000, .022, .8); tone('sine', 1850, 1500, .08, .65, 0, { wet: .1 }); tone('triangle', 920, 760, .05, .25); },
  head() { hiss('highpass', 6000, 5000, .02, .5); bell(1960, .38, .34); tone('triangle', 980, 940, .07, .25); },
  kill(n = 1) { const r = 262 * 2 ** ([0, 2, 4, 7, 9][Math.min(4, n - 1)] / 12); tone('sine', 110, 40, .3, .8); [1, 1.5, 2].forEach((k, i) => tone('sawtooth', r * k, r * k, .42, .16, i * .055, { lp: 2600, wet: .5 })); bell(r * 4, .7, .26, .16); hiss('highpass', 3000, 8000, .3, .1, .1, { a: .15 }); },
  shieldUp() { [220, 330, 495].forEach((f, i) => tone('sine', f, f * 1.5, .28, .2, i * .02, { a: .06, wet: .5 })); hiss('bandpass', 900, 4200, .24, .25, 0, { a: .12, q: 1.4 }); tone('triangle', 130, 180, .12, .4); },
  shieldDown() { tone('triangle', 440, 190, .2, .4, 0, { wet: .4 }); hiss('bandpass', 2400, 700, .14, .15); },
  block() { tone('sine', 150, 52, .26, .9); hiss('bandpass', 2600, 1200, .05, .7, 0, { q: 1.5 }); [211, 347, 563, 812, 1190].forEach((f, i) => tone('triangle', f, f * .992, .75 - i * .1, .24 - i * .03, 0, { wet: .5 })); },
  parry() { raw.block(); bell(1320, .9, .34, .03); hiss('bandpass', 900, 5200, .3, .3, .04, { a: .05 }); },
  broke() { for (let i = 0; i < 9; i++) bell(rnd(1500, 3600), .22, .09, i * .02); hiss('highpass', 2600, 1200, .35, .5); tone('sine', 180, 60, .2, .5); },
  storm() { hiss('lowpass', 160, 2400, 1.3, .6, 0, { a: .8, wet: .5 }); [98, 147, 196, 294].forEach((f, i) => tone('sawtooth', f, f * 1.5, 1.1, .11, i * .05, { lp: 1800, a: .5, wet: .5 })); tone('sine', 95, 40, .7, .7, .9); },
  sizzle() { hiss('highpass', 4800, 3200, .4, .22, 0, { a: .05 }); for (let i = 0; i < 4; i++) hiss('highpass', 6000, 4000, .015, .3, rnd(0, .3)); },
  honk() { [[310, 0], [392, .15]].forEach(([f, t]) => { tone('sawtooth', f, f * .94, .15, .22, t, { lp: 1800 }); tone('sawtooth', f * 1.01, f * .95, .15, .16, t, { lp: 1500 }); }); },
  dodge() { hiss('bandpass', 420, 3600, .2, .6, 0, { a: .06, q: 1.2, pan: -.5 }); hiss('bandpass', 3000, 700, .16, .3, .1, { pan: .5 }); },
  foil() { for (let i = 0; i < 8; i++) hiss('highpass', rnd(3000, 7000), 4000, .03, .35, i * .028 + rnd(0, .015)); bell(740, .4, .16, .12); },
  puff() { hiss('lowpass', 1300, 160, .6, 1.1, 0, { a: .02, wet: .4 }); tone('sine', 110, 50, .2, .5); },
  hurt() { tone('sine', 130, 48, .22, .8); tone('sawtooth', 210, 92, .2, .2, 0, { lp: 900 }); },
  heart() { tone('sine', 72, 42, .13, .7, 0, { wet: 0 }); tone('sine', 64, 38, .13, .5, .17, { wet: 0 }); },
  dead() { [392, 330, 262, 196].forEach((f, i) => tone('sawtooth', f, f * .95, .3, .16, i * .16, { lp: 1500, wet: .5 })); tone('sine', 90, 30, .8, .6, .1); },
  empty() { hiss('highpass', 2500, 2000, .02, .4); tone('square', 160, 120, .04, .1); },
  reload(w) { hiss('bandpass', 900, 1700, .11, .4, 0, { q: 1.5 }); hiss('bandpass', 1500, 800, .09, .35, .13, { q: 2 }); if (w === 'melon') tone('sine', 140, 90, .12, .5, .1); if (w === 'corn') tone('triangle', 420, 300, .05, .2, .14); },
  ready() { hiss('highpass', 3600, 3000, .02, .35); tone('triangle', 640, 960, .1, .5, .02); },
  crate() { [523, 784, 1046, 1568].forEach((f, i) => bell(f, .5, .17, i * .06)); hiss('highpass', 4000, 9000, .4, .1, 0, { a: .2 }); },
  drop() { bell(880, .5, .2); bell(1175, .6, .2, .13); }, caw() { [0, .2].forEach(t => { tone('sawtooth', 620, 380, .16, .2, t, { lp: 2400, a: .02 }); hiss('bandpass', 1400, 900, .15, .25, t, { q: 3 }); }); },
  tick() { tone('sine', 880, 860, .07, .35); hiss('highpass', 5000, 4000, .015, .25); }, go() { [392, 523, 784].forEach(f => tone('sawtooth', f, f, .5, .15, 0, { lp: 3000, wet: .5 })); tone('sine', 100, 40, .3, .8); },
  tap() { hiss('bandpass', 2400, 1800, .025, .6, 0, { q: 2, wet: .05 }); tone('sine', 520, 430, .04, .2, 0, { wet: .05 }); },
  win() { [523, 659, 784, 1046].forEach((f, i) => { tone('sawtooth', f, f, i === 3 ? .9 : .2, .16, i * .13, { lp: 3200, wet: .5 }); bell(f * 2, .5, .12, i * .13); }); }, lose() { [392, 370, 330, 262].forEach((f, i) => tone('sawtooth', f, f * .98, i === 3 ? .8 : .24, .28, i * .2, { lp: 1600, wet: .5 })); },
};

// name, arguments, how many versions, seconds
const LIST = [['throw', ['tomato'], 3, .5], ['throw', ['egg'], 2, .5], ['throw', ['corn'], 2, .5], ['throw', ['melon'], 2, .5], ['throw', ['chilli'], 2, .6], ['come', ['tomato'], 2, .6], ['splat', ['tomato'], 3, .9], ['splat', ['egg'], 2, .9], ['splat', ['corn'], 2, .9], ['splat', ['melon'], 2, 1], ['splat', ['chilli'], 2, 1], ['splat', ['tomato', { far: true }], 2, .9],
  ['mark', [], 1, .4], ['head', [], 1, .9], ['kill', [1], 1, 1.3], ['kill', [2], 1, 1.3], ['kill', [3], 1, 1.3], ['kill', [4], 1, 1.3], ['shieldUp', [], 1, .8], ['shieldDown', [], 1, .6], ['block', [], 2, 1.2], ['parry', [], 1, 1.4], ['broke', [], 1, .9], ['storm', [], 1, 2], ['sizzle', [], 2, .7], ['honk', [], 1, .7], ['dodge', [], 1, .6], ['foil', [], 1, .8], ['puff', [], 1, 1], ['hurt', [], 1, .6], ['heart', [], 1, .5], ['dead', [], 1, 1.4], ['empty', [], 1, .3], ['reload', ['tomato'], 1, .5], ['reload', ['melon'], 1, .5], ['reload', ['corn'], 1, .5], ['ready', [], 1, .4], ['crate', [], 1, 1.1], ['drop', [], 1, 1.1], ['caw', [], 1, .8], ['tick', [], 1, .4], ['go', [], 1, 1], ['tap', [], 1, .2], ['win', [], 1, 1.8], ['lose', [], 1, 1.9]];
const keyOf = (n, a) => n + '|' + (n === 'kill' ? Math.min(4, a[0] || 1) : n === 'throw' || n === 'splat' || n === 'reload' ? a[0] || 'tomato' : '') + (a[1]?.far ? 'far' : '');
async function render() {
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!Off) return;
  for (const [n, a, times, sec] of LIST) for (let i = 0; i < times; i++) {
    try { const c = new Off(1, live.sampleRate * sec | 0, live.sampleRate), m = mute; mute = false; build(c); raw[n](...a); use(graph); mute = m; const b = await c.startRendering(), k = keyOf(n, a); (bank.get(k) || bank.set(k, []).get(k)).push(b); } catch { use(graph); }
    await new Promise(r => setTimeout(r, 12));
  }
}
let playing = 0; const SAME = { gold: 'tomato', rotten: 'tomato' };
export const sfx = {}; for (const n in raw) sfx[n] = (...a) => {
  if (!live || mute) return; if (SAME[a[0]]) a[0] = SAME[a[0]]; let l = bank.get(keyOf(n, a)); if (!l && a[1]?.far) l = bank.get(keyOf(n, ['tomato', a[1]])); if (!l && (n === 'reload' || n === 'throw' || n === 'splat')) l = bank.get(n + '|tomato'); if (!l) return raw[n](...a);
  if (playing > 14) return; const s = live.createBufferSource(), pan = typeof a[1] === 'number' ? a[1] : 0; s.buffer = l[Math.random() * l.length | 0]; playing++; s.onended = () => playing--;
  if (pan && live.createStereoPanner) { const p = live.createStereoPanner(); p.pan.value = pan; s.connect(p).connect(live.destination); } else s.connect(live.destination); s.start();
};
