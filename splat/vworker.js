// Runs person detection off the main thread, so the game keeps drawing smoothly.
self.exports = {}; self.module = { exports: self.exports };
importScripts('vendor/vision_bundle.cjs.js', 'vcore.js?v=9');
const lib = self.module.exports.PoseLandmarker ? self.module.exports : self.exports; let lm, model, base, mode, cv, cx, blank = 0, saw = false;
async function make(d) { mode = d; lm = await VCore.make(lib, base, model, d, new OffscreenCanvas(1, 1)); cv ||= new OffscreenCanvas(256, 256); cx ||= cv.getContext('2d', { willReadFrequently: true }); cx.fillRect(0, 0, 9, 9); VCore.run(lm, cv, cx); }
onmessage = async e => {
  const m = e.data;
  try {
    if (m.model) { model = new Uint8Array(m.model); base = m.base; try { await make(m.cpu ? 'CPU' : 'GPU'); } catch (x) { if (m.cpu) throw x; await make('CPU'); } postMessage({ ready: mode }); return; }
    const t = performance.now(); let people;
    if (m.colours) { if (cv.width !== m.bmp.width || cv.height !== m.bmp.height) { cv.width = m.bmp.width; cv.height = m.bmp.height; } cx.drawImage(m.bmp, 0, 0); people = VCore.run(lm, cv, cx); } else people = VCore.run(lm, m.bmp, null);
    m.bmp.close(); if (people.length) saw = true; postMessage({ people, ms: performance.now() - t, mode });
    if (!saw && mode === 'GPU' && ++blank > 120) await make('CPU'); // chip version that never sees anyone: use the plain one
  } catch (x) { postMessage(m.model ? { bad: String(x) } : { people: [], ms: 50, err: String(x) }); }
};
