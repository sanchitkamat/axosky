// All sounds are synthesised, so there is nothing to download.
let ac, out, noise, mute = false; export const setMute = m => { mute = m; };
export function unlock() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createDynamicsCompressor(); out.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  ac.resume?.();
}
function tone(type, f0, f1, dur, vol, at = 0) {
  if (!ac || mute) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(out); o.start(t); o.stop(t + dur);
}
function hiss(kind, f0, f1, dur, vol, at = 0) {
  if (!ac || mute) return; const t = ac.currentTime + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = kind; f.Q.value = 1.2;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(vol, t + .015); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * .3); s.stop(t + dur);
}
export const sfx = {
  throw() { hiss('bandpass', 500, 2600, .22, .5); tone('sine', 190, 420, .12, .2); },
  splat() { hiss('lowpass', 2600, 180, .3, 1.1); tone('sine', 170, 45, .2, .8); hiss('bandpass', 900, 300, .16, .5, .07); },
  mark() { tone('triangle', 1500, 1200, .07, .4); tone('triangle', 2100, 1700, .07, .3, .05); },
  head() { [1300, 1750, 2300].forEach((f, i) => tone('triangle', f, f, .1, .35, i * .06)); },
  kill() { [523, 659, 784, 1046].forEach((f, i) => tone('square', f, f, .13, .16, i * .08)); },
  clang() { [820, 1230, 2110, 2890].forEach(f => tone('triangle', f, f * .985, .7, .22)); hiss('highpass', 4000, 3000, .06, .5); },
  storm() { hiss('lowpass', 200, 3000, 1.1, .9); [220, 277, 330, 440, 554].forEach((f, i) => tone('sawtooth', f, f * 1.5, .3, .14, i * .1)); },
  sizzle() { hiss('highpass', 5000, 3500, .45, .35); },
  honk() { tone('square', 330, 300, .13, .22); tone('square', 415, 370, .2, .22, .16); },
  dodge() { hiss('bandpass', 700, 3400, .16, .7); },
  foil() { [2400, 3100, 1900, 2800].forEach((f, i) => tone('triangle', f, f * .8, .07, .16, i * .04)); },
  puff() { hiss('lowpass', 900, 150, .5, 1); },
  hurt() { tone('sawtooth', 240, 80, .28, .3); },
  dead() { [440, 370, 311, 233].forEach((f, i) => tone('sawtooth', f, f * .94, .24, .18, i * .17)); },
  empty() { tone('square', 170, 120, .06, .2); },
  reload() { hiss('bandpass', 1500, 900, .08, .4); hiss('bandpass', 1800, 2600, .08, .4, .2); },
  ready() { tone('triangle', 620, 930, .1, .3); },
  crate() { [660, 880, 1320].forEach((f, i) => tone('sine', f, f * 1.02, .18, .3, i * .07)); },
  tick() { tone('square', 660, 660, .1, .2); }, go() { tone('square', 990, 1320, .4, .25); }, tap() { tone('sine', 520, 700, .06, .2); },
};
