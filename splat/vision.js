// Finds people in the camera picture, on the phone itself. No picture leaves the device.
import { FilesetResolver, PoseLandmarker } from './vendor/vision_bundle.mjs';

let lm = null, fileset, model, delegate = 'GPU';
const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
export const vision = { ready: false, failed: false, progress: 0, ms: 0 };

async function create() {
  // An ordinary canvas: the library's own choice on Safari is an OffscreenCanvas, which can lack WebGL there.
  lm = await PoseLandmarker.createFromOptions(fileset, {
    canvas: document.createElement('canvas'),
    baseOptions: { modelAssetBuffer: model.slice(), delegate }, runningMode: 'IMAGE', numPoses: 2,
    minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5,
  });
  cv.width = cv.height = 256; cx.fillRect(0, 0, 256, 256); lm.detect(cv); // warm up
}
export async function initVision(forceCpu) {
  vision.failed = false; vision.progress = 0;
  try {
    if (forceCpu) delegate = 'CPU';
    const r = await fetch('vendor/pose_landmarker_lite.task'); if (!r.ok) throw Error('model ' + r.status);
    const total = 5777746, rd = r.body.getReader(), parts = []; let n = 0;
    for (; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; vision.progress = Math.min(.8, n / total * .8); }
    model = new Uint8Array(n); let o = 0; for (const p of parts) { model.set(p, o); o += p.length; }
    fileset = await FilesetResolver.forVisionTasks('vendor'); vision.progress = .9;
    try { await create(); } catch (e) { if (delegate === 'CPU') throw e; delegate = 'CPU'; await create(); }
    vision.progress = 1; vision.ready = true;
  } catch (e) { console.error('vision', e); vision.failed = true; }
}

// Three crops: near (whole frame), mid (centre square), far (tight centre square).
const CROPS = ['mid', 'far', 'near']; let ci = 0, stick = 0, fails = 0, blank = 0, everSaw = false;
export function detect(video, scoped) {
  const vw = video.videoWidth, vh = video.videoHeight; if (!lm || !vw) return [];
  const t0 = performance.now(), s = Math.min(vw, vh), kind = scoped && !stick ? 'far' : CROPS[ci];
  let w = s, h = s; if (kind === 'far') w = h = s * .5; if (kind === 'near') { w = vw; h = vh; }
  const k = 288 / Math.max(w, h), x0 = (vw - w) / 2, y0 = (vh - h) / 2;
  const W = Math.round(w * k), H = Math.round(h * k); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  cx.drawImage(video, x0, y0, w, h, 0, 0, W, H);
  let res;
  try { res = lm.detect(cv); fails = 0; } catch (e) {
    if (++fails > 3 && delegate === 'GPU') { delegate = 'CPU'; vision.ready = false; lm = null; create().then(() => vision.ready = true, () => vision.failed = true); }
    return [];
  }
  const people = [];
  for (const L of res.landmarks) {
    const p = L.map(q => ({ x: x0 + q.x * w, y: y0 + q.y * h, v: q.visibility ?? 1 }));
    const sh = mid(p[11], p[12]), hip = mid(p[23], p[24]), len = Math.hypot(sh.x - hip.x, sh.y - hip.y);
    const size = Math.max(Math.hypot(p[11].x - p[12].x, p[11].y - p[12].y), len * .55);
    if (size < 8 || (p[11].v + p[12].v) / 2 < .4) continue;
    people.push({ p, sh, hip, len, size, sig: shirt(L, W, H) });
  }
  // Some phones run the graphics-chip version without errors but never see anyone. Swap once to the plain version.
  if (people.length) everSaw = true; else if (!everSaw && delegate === 'GPU' && ++blank > 90) { delegate = 'CPU'; vision.ready = false; lm = null; create().then(() => vision.ready = true, () => vision.failed = true); }
  if (people.length) stick = 6; else if (stick > 0) stick--; else ci = (ci + 1) % 3;
  vision.ms = vision.ms * .8 + (performance.now() - t0) * .2;
  return people;
}
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

// Colour signature of the shirt: 24 hue bins + 4 neutral bins.
function shirt(L, W, H) {
  const d = cx.getImageData(0, 0, W, H).data, b = new Float32Array(28); let n = 0;
  const A = L[11], B = L[12], C = L[23], D = L[24];
  for (let i = 1; i < 12; i++) for (let j = 1; j < 10; j++) {
    const u = .1 + .8 * j / 10, v = .08 + .8 * i / 12;
    const x = (A.x + (B.x - A.x) * u) * (1 - v) + (C.x + (D.x - C.x) * u) * v, y = (A.y + (B.y - A.y) * u) * (1 - v) + (C.y + (D.y - C.y) * u) * v;
    const X = x * W | 0, Y = y * H | 0; if (x < 0 || y < 0 || X >= W || Y >= H) continue;
    const o = (Y * W + X) * 4, r = d[o] / 255, g = d[o + 1] / 255, l = d[o + 2] / 255, M = Math.max(r, g, l), m = Math.min(r, g, l), c = M - m; n++;
    if (M < .17) b[24]++; else if (c / M < .2) b[M < .42 ? 25 : M < .72 ? 26 : 27]++;
    else {
      let h = M === r ? ((g - l) / c + 6) % 6 : M === g ? (l - r) / c + 2 : (r - g) / c + 4; h *= 2;
      const q = Math.floor(h), f = h - q, z = M > .5 ? 12 : 0; b[z + q % 12] += 1 - f; b[z + (q + 1) % 12] += f;
    }
  }
  if (n < 12) return null; return Array.from(b, v => +(v / n).toFixed(3));
}
export function likeness(a, b) { let s = 0; for (let i = 0; i < 28; i++) s += Math.sqrt(a[i] * b[i]); return s; }

// Which body part is at point q (video pixels)? null when nothing is.
const LIMBS = [[11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]];
export function hitZone(o, q, slack) {
  const { p, sh, hip, size } = o, ears = Math.hypot(p[7].x - p[8].x, p[7].y - p[8].y);
  const hd = { x: (p[0].x + p[7].x + p[8].x) / 3, y: (p[0].y + p[7].y + p[8].y) / 3 };
  if (p[0].v > .35 && Math.hypot(q.x - hd.x, q.y - hd.y) < Math.max(ears * .85, size * .33) + slack * .4) return 'head';
  if (seg(q, sh, hip) < size * .52 + slack) return 'body';
  for (const [a, b] of LIMBS) if (p[a].v > .45 && p[b].v > .45 && seg(q, p[a], p[b]) < size * .17 + slack) return 'limb';
  return null;
}
function seg(q, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(q.x - a.x - dx * t, q.y - a.y - dy * t);
}
