// Finds people in the camera picture, on the phone itself. No picture leaves the device.
import './vcore.js?v=9';
export const vision = { ready: false, failed: false, progress: 0, ms: 0, where: '' };
let work = null, lm = null, busy = false, answer = null, sentAt = 0; const cv = document.createElement('canvas'); let cx = null;

export async function initVision(forceCpu, noWorker) {
  vision.failed = vision.ready = false; vision.progress = 0;
  try {
    const r = await fetch('vendor/pose_landmarker_lite.task'); if (!r.ok) throw Error('model ' + r.status);
    const rd = r.body.getReader(), parts = []; let n = 0;
    for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; vision.progress = Math.min(.8, n / 5777746 * .8); }
    const model = new Uint8Array(n); let o = 0; for (const p of parts) { model.set(p, o); o += p.length; }
    vision.progress = .85; const base = new URL('vendor', location.href).href;
    if (!noWorker && window.Worker && window.OffscreenCanvas && window.createImageBitmap) {
      try {
        work = new Worker('vworker.js?v=9');
        await new Promise((ok, no) => { const t = setTimeout(() => no(Error('slow')), 25000); work.onerror = e => { clearTimeout(t); no(Error(e.message || 'worker')); }; work.onmessage = e => { clearTimeout(t); e.data.ready ? (vision.where = 'worker ' + e.data.ready, ok()) : no(Error(e.data.bad)); }; work.postMessage({ model: model.slice().buffer, base, cpu: forceCpu }); });
        work.onmessage = e => answer?.(e.data); work.onerror = () => answer?.({ people: [], ms: 60 }); cx = cv.getContext('2d');
      } catch (e) { console.warn('worker aim unavailable, using main thread:', e.message); work?.terminate(); work = null; }
    }
    if (!work) {
      const lib = await import('./vendor/vision_bundle.mjs'); cx = cv.getContext('2d', { willReadFrequently: true });
      for (const d of forceCpu ? ['CPU'] : ['GPU', 'CPU']) { try { lm = await VCore.make(lib, base, model, d, document.createElement('canvas')); cv.width = cv.height = 256; cx.fillRect(0, 0, 9, 9); VCore.run(lm, cv, cx); vision.where = 'main ' + d; break; } catch (e) { lm = null; if (d === 'CPU') throw e; } }
    }
    vision.progress = 1; vision.ready = true;
  } catch (e) { console.error('vision', e); vision.failed = true; }
}

// Centred crops, as a share of the short side. Tight ones find people far away, 'near' is the whole frame.
const LADDER = [.18, .25, .5, 1], WIDE = [.5, .25, 'near', .5, .18], TIGHT = [.25, .18, .5]; let ci = 0, held = null, misses = 0; const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const looking = () => busy && performance.now() - sentAt < 4000;
export async function look(video, scoped, colours = true) { // resolves to people in video pixels, or null when still busy
  const vw = video.videoWidth, vh = video.videoHeight; if (!vision.ready || !vw || looking()) return null;
  busy = true; sentAt = performance.now(); let out = [];
  const s = Math.min(vw, vh), list = scoped ? TIGHT : WIDE, kind = held ?? list[ci % list.length], w = kind === 'near' ? vw : s * kind, h = kind === 'near' ? vh : s * kind;
  const k = 256 / Math.max(w, h), x0 = (vw - w) / 2, y0 = (vh - h) / 2, W = Math.round(w * k), H = Math.round(h * k);
  try {
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } cx.drawImage(video, x0, y0, w, h, 0, 0, W, H); let ms;
    if (work) { const bmp = await createImageBitmap(cv); const a = await new Promise(r => { const t = setTimeout(() => r({ people: [], ms: 200 }), 3500); answer = d => { clearTimeout(t); r(d); }; work.postMessage({ bmp, colours }, [bmp]); }); out = a.people; ms = a.ms; if (a.mode) vision.where = 'worker ' + a.mode; }
    else { const t = performance.now(); out = VCore.run(lm, cv, colours ? cx : null); ms = performance.now() - t; }
    vision.ms = vision.ms ? vision.ms * .8 + ms * .2 : ms;
  } catch (e) { out = []; }
  busy = false; const people = [];
  for (const o of out) {
    const p = o.l.map(q => ({ x: x0 + q[0] * w, y: y0 + q[1] * h, v: q[2] })), sh = mid(p[11], p[12]), hip = mid(p[23], p[24]), len = Math.hypot(sh.x - hip.x, sh.y - hip.y), size = Math.max(Math.hypot(p[11].x - p[12].x, p[11].y - p[12].y), len * .55);
    if (size < 8 || (p[11].v + p[12].v) / 2 < .75) continue; const F = Math.max(vw, vh) / 1.25, sw = Math.hypot(p[11].x - p[12].x, p[11].y - p[12].y);
    people.push({ p, sh, hip, len, size, sig: o.sig, m: Math.max(.5, Math.min(30, F * Math.min(.33 / sw, .45 / len))) }); // rough distance in metres from body size
  }
  if (people.length) { // stay on the zoom that works, stepping wider or tighter as they move
    misses = 0; held = kind; const r = Math.max(...people.map(o => o.len)) / Math.min(w, h), at = LADDER.indexOf(kind);
    if (r > .45) held = at < 0 || at === 3 ? 'near' : LADDER[at + 1]; else if (r < .12) held = at < 0 ? .5 : LADDER[Math.max(0, at - 1)];
  } else if (held !== null && ++misses < 3) { /* give it another look */ } else { held = null; misses = 0; ci++; }
  return people;
}
export function likeness(a, b) { let s = 0; for (let i = 0; i < 28; i++) s += Math.sqrt(a[i] * b[i]); return s; }

// Which body part is at point q (video pixels)? null when nothing is.
const LIMBS = [[11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]];
export function hitZone(o, q, slack) {
  const { p, sh, hip, size } = o, ears = Math.hypot(p[7].x - p[8].x, p[7].y - p[8].y);
  const hd = { x: (p[0].x + p[7].x + p[8].x) / 3, y: (p[0].y + p[7].y + p[8].y) / 3 };
  if (p[0].v > .35 && Math.hypot(q.x - hd.x, q.y - hd.y) < Math.max(ears * .85, size * .33) + slack * .4) return 'head';
  if (seg(q, sh, hip) < size * .52 + slack) return 'body';
  for (const [a, b] of LIMBS) if (p[a].v > .45 && p[b].v > .45 && seg(q, p[a], p[b]) < size * .17 + slack) return a < 20 ? 'arm' : 'leg';
  return null;
}
function seg(q, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(q.x - a.x - dx * t, q.y - a.y - dy * t);
}
