// Sprites (SVG) and procedural splats. Everything here is drawn by code.
const wrap = (body, w = 200, h = 200) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 2}" height="${h * 2}">${body}</svg>`;

const tomato = (a, b, c, leaf) => wrap(`
<defs><radialGradient id="b" cx=".34" cy=".3" r=".82"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient></defs>
<path d="M100 44C142 26 190 54 190 108c0 50-40 80-90 80S10 158 10 108C10 54 58 26 100 44Z" fill="url(#b)"/>
<path d="M100 46c-24 24-34 74-20 138M100 46c24 24 34 74 20 138" stroke="${c}" stroke-opacity=".35" stroke-width="7" fill="none" stroke-linecap="round"/>
<path d="M36 92c3-20 14-32 30-37" stroke="#fff" stroke-opacity=".85" stroke-width="11" fill="none" stroke-linecap="round"/><circle cx="33" cy="113" r="6" fill="#fff" fill-opacity=".75"/>
<path d="M100 50C84 66 62 70 48 62c12-6 20-16 34-20-10-6-14-14-14-22 12 2 22 8 28 16 0-10 2-20 10-28 6 10 6 20 4 29 10-8 20-11 32-9-4 10-12 17-22 21 14 3 24 10 34 19-20 5-38-3-54-18Z" fill="${leaf}"/>`);

const SVG = {
  tomato: tomato('#ff9a6b', '#f5301f', '#9c0b14', '#3f9d2f'),
  gold: tomato('#fff6b8', '#ffc21a', '#c46a00', '#fff1a0'),
  rotten: tomato('#d3dc6a', '#83962a', '#3d4a12', '#5d4a26'),
  chilli: wrap(`<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7a2b"/><stop offset=".5" stop-color="#e8150f"/><stop offset="1" stop-color="#8a0410"/></linearGradient></defs>
<path d="M50 44c34-16 66-6 84 24 20 34 24 74 56 108-60 4-108-14-134-52C38 98 30 68 50 44Z" fill="url(#b)"/><path d="M62 66c-6 20 4 44 22 62" stroke="#fff" stroke-opacity=".8" stroke-width="10" stroke-linecap="round" fill="none"/>
<path d="M36 58c4-20 22-32 46-28 14 2 22 8 28 16-20-4-36 2-46 14-10-6-18-6-28-2Z" fill="#3f9d2f"/><path d="M58 34C52 22 42 14 26 14" stroke="#3f9d2f" stroke-width="11" stroke-linecap="round" fill="none"/>`),
  foil: wrap(`<path d="M100 8l78 26v62c0 48-34 80-78 98-44-18-78-50-78-98V34Z" fill="#7f8aa3"/><path d="M100 22l64 21v53c0 39-27 66-64 82-37-16-64-43-64-82V43Z" fill="#dfe6f2"/><path d="M100 22v156c-37-16-64-43-64-82V43Z" fill="#b4bfd3"/><path d="M52 62l34 26-26 22 40 34M148 58l-32 30 26 26-42 30" stroke="#fff" stroke-width="7" fill="none" stroke-linejoin="round"/>`),
  flour: wrap(`<path d="M52 44h96l20 128c2 14-8 22-20 22H52c-12 0-22-8-20-22Z" fill="#f3e4c8"/><path d="M52 44c14-22 82-22 96 0l-8 20H60Z" fill="#fffaf0"/><path d="M62 40c8-26 26-34 38-34s30 8 38 34c-20-10-56-10-76 0Z" fill="#fff"/><circle cx="100" cy="126" r="36" fill="#2f6bff"/><path d="M100 104v44M84 118c4 10 28 10 32 0M84 136c4 10 28 10 32 0" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none"/>`),
  dodge: wrap(`<g fill="none" stroke="#fff" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"><path d="M112 40l60 60-60 60"/><path d="M56 40l60 60-60 60" stroke-opacity=".6"/></g>`),
  soda: wrap(`<path d="M58 40h84l-6 142c-1 8-6 12-14 12H78c-8 0-13-4-14-12Z" fill="#d81f3c"/><path d="M58 40h84l-2 38H60Z" fill="#fff"/><path d="M62 104h76l-2 40H64Z" fill="#ffc21a"/><path d="M106 40l14-34" stroke="#2f6bff" stroke-width="12" stroke-linecap="round"/><rect x="50" y="30" width="100" height="18" rx="9" fill="#8a0410"/>`),
  fridge: wrap(`<rect x="42" y="8" width="116" height="180" rx="18" fill="#1d6fb8"/><rect x="48" y="14" width="104" height="168" rx="13" fill="#8fd6ff"/><path d="M48 76h104" stroke="#1d6fb8" stroke-width="7"/><path d="M62 34v26M62 94v42" stroke="#1d6fb8" stroke-width="9" stroke-linecap="round"/><circle cx="108" cy="126" r="30" fill="#fff"/><path d="M108 108v36M90 126h36" stroke="#f5301f" stroke-width="12" stroke-linecap="round"/><path d="M60 188v8M140 188v8" stroke="#12426e" stroke-width="12" stroke-linecap="round"/>`),
  pantry: wrap(`<rect x="22" y="14" width="156" height="176" rx="12" fill="#7a3b10"/><rect x="34" y="26" width="132" height="152" rx="6" fill="#c9803a"/><path d="M34 76h132M34 128h132" stroke="#7a3b10" stroke-width="9"/><circle cx="62" cy="55" r="15" fill="#f5301f"/><circle cx="96" cy="55" r="15" fill="#f5301f"/><circle cx="130" cy="55" r="15" fill="#f5301f"/><ellipse cx="66" cy="106" rx="12" ry="15" fill="#fffaf0"/><ellipse cx="100" cy="106" rx="12" ry="15" fill="#fffaf0"/><ellipse cx="134" cy="106" rx="12" ry="15" fill="#fffaf0"/><circle cx="78" cy="153" r="19" fill="#3fa83a"/><circle cx="124" cy="153" r="19" fill="#3fa83a"/>`),
  stove: wrap(`<rect x="26" y="70" width="148" height="120" rx="14" fill="#2b2f3f"/><rect x="46" y="112" width="108" height="62" rx="9" fill="#ff8a1f"/><path d="M100 168c-22 0-30-14-26-28 4-10 14-14 16-26 12 8 14 16 14 22 4-2 6-6 6-10 14 12 22 42-10 42Z" fill="#ffe14d"/><g fill="#ff5a42"><circle cx="54" cy="91" r="8"/><circle cx="84" cy="91" r="8"/><circle cx="116" cy="91" r="8"/><circle cx="146" cy="91" r="8"/></g><path d="M60 70c-14-22 12-30 0-52 22 12 30 32 20 52ZM118 70c-14-22 12-30 0-52 22 12 30 32 20 52Z" fill="#ffb21f"/>`),
  spatula: wrap(`<path d="M92 108h16l6 78c1 12-29 12-28 0Z" fill="#8a4310"/><path d="M60 10h80c8 0 12 6 10 14l-14 72c-2 10-8 16-18 16H82c-10 0-16-6-18-16L50 24c-2-8 2-14 10-14Z" fill="#c46a00"/><path d="M64 18h72c4 0 6 3 5 8l-13 66c-1 6-5 10-11 10H83c-6 0-10-4-11-10L59 26c-1-5 1-8 5-8Z" fill="#ffd61f"/><path d="M80 34l6 52M100 34v52M120 34l-6 52" stroke="#c46a00" stroke-width="8" stroke-linecap="round"/>`),
  corn: wrap(`<defs><linearGradient id="b" x2="1"><stop offset="0" stop-color="#fff3a0"/><stop offset=".5" stop-color="#ffc61a"/><stop offset="1" stop-color="#d98a00"/></linearGradient></defs><g transform="rotate(38 100 100)"><path d="M100 6c30 14 40 60 36 118H64C60 66 70 20 100 6Z" fill="url(#b)"/><path d="M82 34v88M100 22v100M118 34v88M70 58h60M66 80h68M65 102h70" stroke="#c47a00" stroke-width="4" stroke-opacity=".6"/><path d="M100 196c-46-10-60-58-50-104 26 12 42 34 50 62 8-28 24-50 50-62 10 46-4 94-50 104Z" fill="#3f9d2f"/><path d="M100 196V156" stroke="#256b1c" stroke-width="7" stroke-linecap="round"/></g>`),
  crown: wrap(`<path d="M20 184l-8-108 48 42 40-82 40 82 48-42-8 108Z" fill="#c46a00"/><path d="M28 176l-6-82 42 36 36-74 36 74 42-36-6 82Z" fill="#ffd61f"/><circle cx="100" cy="150" r="11" fill="#f5301f"/><circle cx="58" cy="156" r="8" fill="#2f6bff"/><circle cx="142" cy="156" r="8" fill="#2f6bff"/>`),
  chefhat: wrap(`<path d="M44 190v-62C10 124 4 74 40 64 44 22 90 6 112 30c30-18 66 6 58 40 32 16 18 60-14 60v60Z" fill="#fff"/><path d="M44 160h112v30H44Z" fill="#dfe3ee"/><path d="M76 96v40M100 92v44M124 96v40" stroke="#c9cede" stroke-width="7" stroke-linecap="round"/>`),
  party: wrap(`<path d="M100 14l62 176H38Z" fill="#ff3f7f"/><path d="M84 60l44 32 10 30-66-28ZM58 134l100 44 4 12h-60l-54-28Z" fill="#ffe14d"/><circle cx="100" cy="16" r="16" fill="#2f6bff"/>`),
  bunny: wrap(`<path d="M62 190C30 130 26 20 58 14s44 100 34 176Z" fill="#fff"/><path d="M138 190c32-60 36-170 4-176s-44 100-34 176Z" fill="#fff"/><path d="M66 176C48 120 46 46 60 40s26 80 20 136ZM134 176c18-56 20-130 6-136s-26 80-20 136Z" fill="#ff9dbd"/><path d="M30 184h140v14H30Z" fill="#fff"/>`),
  pirate: wrap(`<path d="M6 168C40 60 80 44 100 44s60 16 94 124c-50 22-138 22-188 0Z" fill="#1d1a2b"/><path d="M12 162c50 20 126 20 176 0l4 12c-54 22-130 22-184 0Z" fill="#ffd61f"/><circle cx="100" cy="102" r="22" fill="#fff"/><path d="M88 118h24v14H88Z" fill="#fff"/><circle cx="92" cy="102" r="6" fill="#1d1a2b"/><circle cx="108" cy="102" r="6" fill="#1d1a2b"/>`),
  viking: wrap(`<path d="M40 150C2 140-4 80 12 46c8 40 26 52 48 56ZM160 150c38-10 44-70 28-104-8 40-26 52-48 56Z" fill="#fff1d6"/><path d="M36 184c0-70 24-108 64-108s64 38 64 108Z" fill="#8a92a8"/><path d="M28 166h144v24H28ZM90 76h20v100H90Z" fill="#c46a00"/>`),
  halo: wrap(`<ellipse cx="100" cy="120" rx="80" ry="24" fill="none" stroke="#ffb300" stroke-width="22"/><ellipse cx="100" cy="117" rx="80" ry="24" fill="none" stroke="#fff3a0" stroke-width="10"/>`),
  egg: wrap(`<defs><radialGradient id="b" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#ffeed6"/><stop offset="1" stop-color="#d69a63"/></radialGradient></defs>
<path d="M100 12c40 0 70 58 70 104 0 42-30 72-70 72s-70-30-70-72C30 70 60 12 100 12Z" fill="url(#b)"/><path d="M60 82c5-18 13-30 23-37" stroke="#fff" stroke-width="12" stroke-linecap="round" fill="none"/>
<g fill="#c98b57" fill-opacity=".5"><circle cx="128" cy="98" r="5"/><circle cx="112" cy="142" r="4"/><circle cx="142" cy="132" r="3.5"/><circle cx="82" cy="152" r="4"/><circle cx="100" cy="72" r="3"/></g>`),
  melon: wrap(`<defs><radialGradient id="b" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#a5ea6d"/><stop offset=".5" stop-color="#3fa83a"/><stop offset="1" stop-color="#0c4a26"/></radialGradient></defs>
<circle cx="100" cy="100" r="92" fill="url(#b)"/><g fill="none" stroke="#0b4a25" stroke-width="13" stroke-linejoin="round" stroke-opacity=".8"><path d="M100 9l-9 24 13 20-12 24 14 23-14 24 13 22-11 23 7 22"/><path d="M52 24l-15 25 9 20-13 28 12 24-7 25 20 28"/><path d="M148 24l15 25-9 20 13 28-12 24 7 25-20 28"/></g>
<path d="M34 80c5-20 16-34 32-42" stroke="#fff" stroke-opacity=".8" stroke-width="11" stroke-linecap="round" fill="none"/>`),
  pan: wrap(`<defs><radialGradient id="b" cx=".4" cy=".34" r=".8"><stop offset="0" stop-color="#6d7488"/><stop offset=".6" stop-color="#343a4b"/><stop offset="1" stop-color="#171a26"/></radialGradient></defs>
<rect x="88" y="170" width="24" height="126" rx="12" fill="#e2622b"/><rect x="93" y="176" width="6" height="106" rx="3" fill="#ffb27a"/><circle cx="100" cy="282" r="5" fill="#5c1f08"/>
<circle cx="100" cy="98" r="94" fill="#0f111a"/><circle cx="100" cy="95" r="90" fill="#8a92a8"/><circle cx="100" cy="97" r="82" fill="url(#b)"/><path d="M44 78c8-20 24-33 44-37" stroke="#fff" stroke-opacity=".5" stroke-width="9" stroke-linecap="round" fill="none"/>`, 200, 300),
  crow: wrap(`<defs><radialGradient id="b" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#7b5bd6"/><stop offset=".6" stop-color="#38256f"/><stop offset="1" stop-color="#170d38"/></radialGradient></defs>
<path d="M62 100C30 62 14 74 2 52c4 48 14 82 56 88Z" fill="#241549"/><path d="M138 100c32-38 48-26 60-48-4 48-14 82-56 88Z" fill="#241549"/>
<path d="M82 164l-6 24M118 164l6 24" stroke="#ff9d1f" stroke-width="8" stroke-linecap="round"/><path d="M100 26c14-18 22-16 22-16l-4 22c26 12 38 40 38 72 0 40-24 66-56 66s-56-26-56-66c0-46 22-76 56-78Z" fill="url(#b)"/>
<ellipse cx="100" cy="134" rx="34" ry="30" fill="#8d6ee6" fill-opacity=".45"/><circle cx="78" cy="78" r="21" fill="#fff"/><circle cx="122" cy="78" r="21" fill="#fff"/><circle cx="83" cy="82" r="10" fill="#14082e"/><circle cx="117" cy="82" r="10" fill="#14082e"/><circle cx="86" cy="78" r="3.5" fill="#fff"/><circle cx="120" cy="78" r="3.5" fill="#fff"/>
<path d="M54 56l42 13M146 56l-42 13" stroke="#170d38" stroke-width="10" stroke-linecap="round"/><path d="M82 100h36l-18 30Z" fill="#ffb21f"/><path d="M82 100h36l-6 9H88Z" fill="#ffd873"/>`),
  crate: wrap(`<defs><linearGradient id="b" x2="0" y2="1"><stop offset="0" stop-color="#ffc56b"/><stop offset="1" stop-color="#d97a1f"/></linearGradient></defs>
<path d="M100 6c44 0 74 26 78 58-14-8-26-8-39 0-12-8-26-8-39 0-13-8-27-8-39 0-13-8-25-8-39 0 4-32 34-58 78-58Z" fill="#ff3f7f"/><path d="M100 6c20 12 34 32 39 58-12-8-26-8-39 0-13-8-27-8-39 0 5-26 19-46 39-58Z" fill="#ffe14d"/>
<path d="M22 64l34 40M178 64l-34 40M61 64l14 40M139 64l-14 40" stroke="#fff" stroke-width="3"/><rect x="42" y="104" width="116" height="86" rx="10" fill="#8a4310"/><rect x="48" y="110" width="104" height="74" rx="6" fill="url(#b)"/><path d="M48 135h104M48 160h104" stroke="#8a4310" stroke-width="5"/><circle cx="100" cy="147" r="24" fill="#fff"/><path d="M100 134v26M87 147h26" stroke="#f5301f" stroke-width="9" stroke-linecap="round"/>`),
};

export const IMG = {}, URLS = {};
for (const k in SVG) {
  URLS[k] = 'data:image/svg+xml,' + encodeURIComponent(SVG[k]);
  const i = new Image(); i.src = URLS[k]; IMG[k] = i;
}
// Bitmaps draw much faster than SVG images on phones.
export async function bake() {
  for (const k in SVG) {
    const i = IMG[k]; try { await i.decode(); } catch { }
    const c = document.createElement('canvas'); c.width = 256; c.height = k === 'pan' ? 384 : 256;
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); IMG[k] = c;
  }
}

const PAL = {
  tomato: ['#8f0d12', '#d4201a', '#f5523a', '#ffd98a'], gold: ['#b86a00', '#ffb300', '#ffe27a', '#fffbe0'],
  rotten: ['#37420f', '#6f7f22', '#a5b545', '#e3e79c'], egg: ['#e9dcc3', '#fffaf0', '#ffffff', '#ffffff'],
  chilli: ['#a11200', '#ff4a0a', '#ff9a1f', '#ffe9a0'],
  corn: ['#b87400', '#ffb300', '#ffd95a', '#fff6c8'],
  melon: ['#a30f33', '#f03a5c', '#ff8495', '#1c0a10'],
};
export const juice = w => PAL[w] || PAL.tomato;

function blob(g, cx, cy, r, spikes, jag) {
  const p = [], n = spikes * 2, off = Math.random() * 6.28;
  for (let i = 0; i < n; i++) {
    const a = off + i / n * 6.283, k = i % 2 ? .52 + Math.random() * .12 : .72 + Math.random() * jag;
    p.push([cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]);
  }
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    i ? g.quadraticCurveTo(a[0], a[1], m[0], m[1]) : g.moveTo(m[0], m[1]);
  }
  const a = p[0], b = p[1]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); g.closePath();
}
// Splats are costly to draw, so a few of each are made up front and reused.
const pool = {}; let poolN = 0;
export function getSplat(w, big) { const k = (PAL[w] ? w : 'tomato') + (big ? 'B' : ''), l = pool[k] ||= []; if (l.length < 3) l.push(makeSplat(w, big ? 360 : 180)); return l[poolN++ % l.length]; }
export async function warmSplats() { for (const w in PAL) for (const b of [0, 1]) for (let i = 0; i < 2; i++) { getSplat(w, b); await new Promise(r => setTimeout(r, 30)); } }
export function makeSplat(w, size = 320) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), P = juice(w), R = size * .46, m = size / 2;
  g.fillStyle = P[0]; blob(g, m, m, R, 11, .42); g.fill();
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * 6.28, d = R * (.72 + Math.random() * .3), r = size * (.008 + Math.random() * .03);
    g.beginPath(); g.arc(m + Math.cos(a) * d, m + Math.sin(a) * d, r, 0, 7); g.fill();
  }
  const gr = g.createRadialGradient(m * .85, m * .8, 0, m, m, R); gr.addColorStop(0, P[2]); gr.addColorStop(.55, P[1]); gr.addColorStop(1, P[0]);
  g.fillStyle = gr; blob(g, m, m, R * .9, 11, .36); g.fill();
  if (w === 'egg') {
    const y = g.createRadialGradient(m * .9, m * .88, 0, m, m, R * .4); y.addColorStop(0, '#fff3a0'); y.addColorStop(.35, '#ffc31f'); y.addColorStop(1, '#f28a00');
    g.fillStyle = y; blob(g, m, m, R * .5, 8, .3); g.fill();
    g.fillStyle = '#e8c39b'; for (let i = 0; i < 7; i++) { g.save(); g.translate(m + (Math.random() - .5) * R * 1.2, m + (Math.random() - .5) * R * 1.2); g.rotate(Math.random() * 6); g.fillRect(0, 0, size * .05, size * .03); g.restore(); }
  } else {
    g.fillStyle = P[2]; g.globalAlpha = .55;
    for (let i = 0; i < 6; i++) { blob(g, m + (Math.random() - .5) * R, m + (Math.random() - .5) * R, R * .26, 5, .3); g.fill(); }
    g.globalAlpha = 1; g.fillStyle = P[3];
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * 6.28, d = Math.random() * R * .6; g.save(); g.translate(m + Math.cos(a) * d, m + Math.sin(a) * d); g.rotate(a);
      g.beginPath(); g.ellipse(0, 0, size * .016, size * .009, 0, 0, 7); g.fill(); g.restore();
    }
  }
  g.strokeStyle = '#fff'; g.globalAlpha = .6; g.lineWidth = size * .018; g.lineCap = 'round';
  g.beginPath(); g.arc(m, m, R * .5, 3.5, 4.3); g.stroke(); g.globalAlpha = 1;
  return c;
}
