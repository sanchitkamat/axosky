import { URLS, IMG, bake, makeSplat, juice } from './art.js?v=3';
import { sfx, unlock } from './sfx.js?v=3';
import { vision, initVision, detect, hitZone, likeness } from './vision.js?v=3';
import { hostParty, joinParty, practice, WEAPONS } from './net.js?v=3';

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search);
const COLS = ['#f5301f', '#f59300', '#3aa63f', '#2f6bff', '#a42be0'];
const MODES = {
  ffa: ['Food fight', 'Everyone against everyone. Most knockouts when time runs out wins.'],
  team: ['Team fight', 'Ketchup against Mustard. Team mates cannot hurt each other. Most team knockouts wins.'],
  last: ['Last one clean', 'Three lives each. The last player still standing wins.'],
  rot: ['Rotten tomato', 'One player is rotten. Hit someone to pass it on. Everyone else can stun the rotten one. Least time rotten wins.'],
};
const TEAMS = ['Ketchup', 'Mustard'], TAUNTS = ['Missed me!', 'Come get me', 'Too slow', 'Behind you', 'Nice shot', 'Truce?'];
const GUNS = Object.keys(WEAPONS).filter(k => !WEAPONS[k].hidden);
const store = { get(k, s = localStorage) { try { return s.getItem(k); } catch { return null; } }, set(k, v, s = localStorage) { try { s.setItem(k, v); } catch { } } };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); if (props.style) e.style.cssText = props.style; e.append(...kids); return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), now = () => performance.now();

const me = { id: store.get('sid', sessionStorage) || Math.random().toString(36).slice(2, 10), name: store.get('name') || '', col: +(store.get('col') || Math.random() * 5 | 0) };
store.set('sid', me.id, sessionStorage);
let net = null, S = null, sigs = {}, endAt = 0, screen = 'home', busy = false;
const video = $('cam'), fx = $('fx'), g = fx.getContext('2d'), goo = $('goo'), gg = goo.getContext('2d');
let W = 0, H = 0, D = 1;
const mine = () => S?.players.find(p => p.id === me.id), who = id => S?.players.find(p => p.id === id), colour = p => COLS[p?.col ?? 0];

let voice = store.get('voice') !== '0';
function speak(t) { if (!voice || !window.speechSynthesis) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.rate = 1.15; u.pitch = 1.1; speechSynthesis.speak(u); } catch { } }
const voiceLabel = () => $('voice').textContent = 'Announcer voice: ' + (voice ? 'on' : 'off');
$('voice').onclick = () => { voice = !voice; store.set('voice', voice ? 1 : 0); voiceLabel(); speak('Announcer on'); }; voiceLabel();

/* ---------- screens ---------- */
function show(s) { screen = s; document.body.dataset.screen = s; }
let sayT; function say(t) { $('msg').textContent = t || ''; clearTimeout(sayT); if (t) sayT = setTimeout(() => $('msg').textContent = '', 12000); }
// If anything breaks, show it, so nobody is left with a dead screen.
addEventListener('error', e => { if (e.message) say('Problem: ' + e.message); }); addEventListener('unhandledrejection', e => { const m = e.reason?.message; if (m && e.reason.name !== 'AbortError') say('Problem: ' + m); });
function ask(text, yes, no = 'Cancel') {
  return new Promise(r => { $('mtext').textContent = text; $('myes').textContent = yes; $('mno').textContent = no; $('mno').hidden = !no; $('modal').hidden = false; $('myes').onclick = () => { $('modal').hidden = true; r(true); }; $('mno').onclick = () => { $('modal').hidden = true; r(false); }; });
}
$('heroTom').src = URLS.tomato; $('heroPan').src = URLS.pan; $('heroEgg').src = URLS.egg; $('pan').querySelector('img').src = $('panup').firstChild.src = URLS.pan; $('cratearrow').firstChild.src = URLS.crate;
$('name').value = me.name; $('name').oninput = e => { me.name = e.target.value.trim(); store.set('name', me.name); };
COLS.forEach((c, i) => $('cols').append(el('button', { style: '--c:' + c, ariaLabel: ['Red', 'Orange', 'Green', 'Blue', 'Purple'][i], onclick() { me.col = i; store.set('col', i); drawCols(); } })));
function drawCols() { [...$('cols').children].forEach((b, i) => { b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', i === me.col); }); } drawCols();
$('code').oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); };
const fromLink = location.hash.slice(1).toUpperCase(); if (/^[A-Z]{4}$/.test(fromLink)) $('code').value = fromLink;

/* ---------- camera, motion, wake lock ---------- */
let stream, wake, gyro = false;
async function permissions() {
  try { unlock(); } catch { }
  // Both prompts must start inside the tap on iPhone.
  const motion = typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission ? DeviceOrientationEvent.requestPermission().catch(() => 'denied') : Promise.resolve('granted');
  if (!navigator.mediaDevices?.getUserMedia) throw Error('This browser has no camera access. Open the link in Safari on iPhone or Chrome on Android.');
  await Promise.race([motion, new Promise(r => setTimeout(r, 20000))]);
  if (!stream?.active) {
    const want = [{ facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }, { facingMode: 'environment' }, true]; let bad;
    for (const v of want) { // fall back to plainer requests if the phone refuses the first
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: v }); bad = null; break; } catch (e) { bad = e; if (e.name === 'NotAllowedError') break; await new Promise(r => setTimeout(r, 400)); }
    }
    if (bad) throw Error(bad.name === 'NotAllowedError' ? 'The game needs your camera. In Safari tap the page menu next to the address, open Website Settings, set Camera to Allow, then try again.' : `Could not start the camera (${bad.name}). Close other apps that use it and try again.`);
    video.srcObject = stream;
  }
  await Promise.race([video.play().catch(() => { }), new Promise(r => setTimeout(r, 2500))]); lockWake();
}
async function lockWake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && net) { lockWake(); unlock(); video.play().catch(() => { }); } });

const V = { r: [1, 0, 0], u: [0, 0, 1], f: [0, 1, 0], yaw: 0, pitch: 0 };
addEventListener('deviceorientation', e => {
  if (e.alpha == null || e.beta == null) return; gyro = true;
  const k = Math.PI / 180, a = e.alpha * k, b = e.beta * k, c = e.gamma * k, cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(c), sG = Math.sin(c);
  const X = [cA * cG - sA * sB * sG, cG * sA + cA * sB * sG, -cB * sG], Y = [-cB * sA, cA * cB, sB], Z = [cG * sA * sB + cA * sG, sA * sG - cA * cG * sB, cB * cG];
  const t = (window.screen.orientation?.angle ?? window.orientation ?? 0) * k, co = Math.cos(t), si = Math.sin(t);
  V.r = X.map((x, i) => co * x - si * Y[i]); V.u = X.map((x, i) => si * x + co * Y[i]); V.f = Z.map(z => -z); V.yaw = Math.atan2(V.f[0], V.f[1]); V.pitch = Math.asin(clamp(V.f[2], -1, 1));
});
function look(dy, dp) { // finger look, only when the phone gives no motion data
  V.yaw += dy; V.pitch = clamp(V.pitch + dp, -1.2, 1.2); const y = V.yaw, p = V.pitch;
  V.f = [Math.sin(y) * Math.cos(p), Math.cos(y) * Math.cos(p), Math.sin(p)]; V.r = [Math.cos(y), -Math.sin(y), 0]; V.u = [-Math.sin(y) * Math.sin(p), -Math.cos(y) * Math.sin(p), Math.cos(p)];
} look(0, 0);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], dirOf = (y, p) => [Math.sin(y) * Math.cos(p), Math.cos(y) * Math.cos(p), Math.sin(p)];
let zoom = 1, zoomTo = 1;
const focal = () => Math.max(video.videoWidth, video.videoHeight, 1) * cover().s / 1.25;
function cover() { const w = video.videoWidth || W, h = video.videoHeight || H, s = Math.max(W / w, H / h) * zoom; return { s, x: W / 2 - w * s / 2, y: H / 2 - h * s / 2 }; }
function project(d) { const z = dot(d, V.f), x = dot(d, V.r), y = dot(d, V.u), F = focal(); return { front: z > .08, x: W / 2 + F * x / Math.max(z, .08), y: H / 2 - F * y / Math.max(z, .08), a: Math.atan2(-y, x), F }; }

function resize() { W = innerWidth; H = innerHeight; D = Math.min(devicePixelRatio || 1, 2); fx.width = W * D; fx.height = H * D; const old = goo.width ? goo.cloneNode() : null; if (old) old.getContext('2d').drawImage(goo, 0, 0); goo.width = W; goo.height = H; if (old) gg.drawImage(old, 0, 0, W, H); }
addEventListener('resize', resize); resize();

/* ---------- party ---------- */
let session = null; // messages from a party you already left are ignored
const hooksFor = me => ({
  message(m) { if (session !== me) return; if (m.t === 'state') onState(structuredClone(m.S)); else if (m.t === 'sigs') sigs = m.sigs; else if (m.t === 'ev') onEvent(m); },
  status(t) { if (session !== me) return; if (screen === 'hud') note(t || '', t ? 1e9 : 1); else if (t) $('scanhint').textContent = t; },
  fatal(why) { if (session !== me) return; goHome(); say(why); },
});
async function enter(make, btn) {
  if (busy) return; if (!me.name) { me.name = 'Player ' + (1 + Math.random() * 98 | 0); $('name').value = me.name; }
  $('name').blur(); $('code').blur();
  busy = true; say(''); const t = btn.textContent; btn.textContent = 'Opening…'; btn.disabled = true;
  const hooks = hooksFor(session = {}); try { await permissions(); net = await make(hooks); if (net.ref) onState(structuredClone(net.ref.S)); } catch (e) { net = null; session = null; say(e.message || 'Something went wrong. Try again.'); }
  btn.textContent = t; btn.disabled = false; busy = false;
}
$('create').onclick = () => enter(hooks => hostParty(me, hooks), $('create'));
$('join').onclick = () => { const c = $('code').value; if (c.length !== 4) return say('Type the 4 letter party code.'); enter(hooks => joinParty(c, me, hooks), $('join')); };
$('solo').onclick = async () => { await enter(async hooks => practice(me, hooks), $('solo')); if (net) net.ref.start(); };
function goHome() { session = null; net?.close(); net = null; S = null; sigs = {}; stream?.getTracks().forEach(t => t.stop()); stream = null; wake?.release?.().catch(() => { }); clearMatch(); show('home'); }
$('leave1').onclick = $('leave2').onclick = goHome;
$('quit').onclick = async () => { if (await ask(net?.ref && !S?.practice ? 'You are the host. Leaving ends the match for everyone.' : 'Leave this match?', 'Leave', 'Keep playing')) goHome(); };

function onState(n) {
  if (busy && !net && !n) return; const old = S; S = n; endAt = now() + n.left;
  if (n.phase === 'lobby') { if (screen !== 'scan') show('lobby'); drawLobby(); }
  if ((n.phase === 'count' || n.phase === 'play') && screen !== 'hud') { clearMatch(); show('hud'); $('modename').textContent = n.practice ? 'Practice' : MODES[n.mode][0]; }
  if (n.phase === 'end' && old?.phase !== 'end') { sfx.kill(); drawEnd(); show('end'); }
  if (screen === 'hud') drawHud();
}
function drawLobby() {
  const host = !!net?.ref, L = S.players; $('lcode').textContent = S.code; qr(S.code);
  $('plist').replaceChildren(...L.map(p => {
    const row = el('div', { className: 'pl', style: '--c:' + colour(p) }, el('i'), el('b', { textContent: p.name })), isMe = p.id === me.id;
    if (S.mode === 'team') row.append(el('button', { className: 'team' + (p.team ? ' b' : ''), textContent: TEAMS[p.team], disabled: !host, onclick: () => net.ref.swap(p.id) }));
    if (isMe) row.append(el('small', { textContent: host ? 'You, host' : 'You' }));
    else row.append(el('button', { className: p.seen ? 'ok' : '', textContent: p.seen ? 'Shirt saved' : 'Scan shirt', onclick: () => startScan(p) }));
    return row;
  }));
  const unseen = L.filter(p => !p.seen);
  $('scanhint').textContent = L.length < 2 ? 'Waiting for players. They can scan the code or open the link.' : L.length === 2 ? 'Two players: ready to go. No shirt scan needed.' : unseen.length ? 'Scan each shirt once so the game knows who got hit. Different coloured shirts work best. One person can scan the others; someone else scans them.' : 'All shirts saved. Ready to go.';
  $('hostset').hidden = !host; $('guestset').textContent = host ? '' : `${MODES[S.mode][0]}, ${S.mins} minutes. ${MODES[S.mode][1]} The host starts the match.`; $('guestset').hidden = host; $('start').hidden = !host;
  if (!host) return;
  $('modes').replaceChildren(...Object.entries(MODES).map(([k, m]) => seg(m[0], S.mode === k, () => net.ref.set('mode', k)))); $('modehint').textContent = MODES[S.mode][1];
  $('mins').replaceChildren(...[3, 5, 10].map(n => seg(n + ' min', S.mins === n, () => net.ref.set('mins', n))));
  const lop = S.mode === 'team' && new Set(L.map(p => p.team)).size < 2; $('start').disabled = lop || L.length < 2 || !vision.ready && !vision.failed; $('start').textContent = vision.failed ? 'Aim did not load. Tap to retry' : vision.ready ? 'Start the fight' : `Loading aim ${Math.round(vision.progress * 100)}%`;
}
const seg = (t, on, onclick) => { const b = el('button', { textContent: t, onclick() { sfx.tap(); onclick(); } }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', on); return b; };
const link = () => location.origin + location.pathname + location.search + '#' + S.code;
let qrFor; function qr(code) {
  if (qrFor === code) return; qrFor = code; const q = qrcode(0, 'M'); q.addData(link()); q.make(); const n = q.getModuleCount(), c = $('qr'), x = c.getContext('2d'), s = Math.floor(c.width / (n + 6)), o = (c.width - n * s) / 2;
  x.fillStyle = '#fff'; x.fillRect(0, 0, 999, 999); x.fillStyle = '#35060f'; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect(o + j * s, o + i * s, s, s);
}
$('share').onclick = async () => { const u = link(); try { if (navigator.share) return await navigator.share({ title: 'Splathouse', text: 'Join my tomato fight. Code ' + S.code, url: u }); await navigator.clipboard.writeText(u); $('share').textContent = 'Link copied'; } catch (e) { if (e.name !== 'AbortError') ask(u, 'Done', null); } setTimeout(() => $('share').textContent = 'Share link', 1800); };
$('start').onclick = async () => { if (vision.failed) { initVision(true).then(() => { if (S?.phase === 'lobby') drawLobby(); }); return drawLobby(); } if (S.players.length > 2 && S.players.some(p => !p.seen) && !await ask('Some shirts are not scanned yet, so hits may go to the wrong player.', 'Start anyway', 'Scan first')) return; net?.ref.start(); };
$('again').onclick = () => { if (S.practice) net.ref.start(); else if (net?.ref) net.ref.lobby(); };

/* ---------- shirt scan ---------- */
let scan = null;
function startScan(p) { scan = { id: p.id, n: 0 }; net.send({ t: 'resig', of: p.id }); $('scanname').textContent = 'Scan ' + p.name; $('scanbar').style.width = 0; show('scan'); }
$('scancancel').onclick = () => { scan = null; show('lobby'); if (S) onState(S); };
function scanStep() {
  const o = targets.find(t => t.o.sig); if (!o) return; net.send({ t: 'sig', of: scan.id, sig: o.o.sig }); scan.n++; $('scanbar').style.width = scan.n / 6 * 100 + '%'; sfx.tick();
  if (scan.n >= 6) { sfx.crate(); scan = null; show('lobby'); drawLobby(); }
}

/* ---------- seeing players ---------- */
let targets = [], lastSee = 0, aim = null; // targets: {o, id, t, kx, ky}
function identify(sig, taken) {
  const c = S.players.filter(p => p.id !== me.id && !p.bot && p.on && !taken.has(p.id)); if (!c.length) return null; if (c.length === 1 && S.players.filter(p => !p.bot).length === 2) return c[0].id;
  let best = null, top = -1; for (const p of c) { const l = sigs[p.id]; const v = l?.length && sig ? Math.max(...l.map(s => likeness(s, sig))) : .3; if (v > top) { top = v; best = p.id; } } return best;
}
function see() {
  if (!vision.ready || !video.videoWidth) return; lastSee = now(); const old = targets, taken = new Set();
  targets = detect(video, zoomTo > 1).map(o => {
    const prev = old.find(p => Math.hypot(p.o.sh.x - o.sh.x, p.o.sh.y - o.sh.y) < o.size * 1.2), votes = prev?.votes || {}; for (const k in votes) votes[k] *= .85;
    if (S) { const id = identify(o.sig, taken); if (id) votes[id] = (votes[id] || 0) + 1; } const id = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0] || null; if (id) taken.add(id);
    return { o, votes, id, t: now(), show: prev?.show || { ...o.sh, size: o.size, hx: o.hip.x, hy: o.hip.y } };
  });
  if (!targets.length) targets = old.filter(t => now() - t.t < 260);
}
function pick() { // who is under the crosshair right now
  const c = { x: video.videoWidth / 2, y: video.videoHeight / 2 }; let best = null;
  for (const t of targets) { const z = hitZone(t.o, c, t.o.size * .13 + 6 / cover().s); if (z && (!best || z === 'head')) best = { t, id: t.id, zone: z }; }
  if (best) return best;
  for (const b of bots) { const p = who(b.id); if (!p?.alive) continue; const q = project(dirOf(b.yaw, b.pitch)); if (q.front) { const r = q.F * .13, dx = W / 2 - q.x, dy = H / 2 - q.y; if (Math.hypot(dx, dy) < r) return { bot: b, id: b.id, zone: dy < -r * .2 && Math.abs(dx) < r * .5 ? 'head' : 'body' }; } }
  if (crate) { const q = project(dirOf(crate.yaw, crate.pitch)); if (q.front && Math.hypot(W / 2 - q.x, H / 2 - q.y) < q.F * .12) return { crate: true }; }
  return null;
}

/* ---------- weapons ---------- */
let gun = 'tomato', ammo = {}, gold = 0, lastShot = 0, reloading = 0, holding = false, stunned = 0, panUp = false, energy = 1, panLock = false;
let burnRub = 0, shots = [], incoming = [], decals = [], worlds = [], bits = [], floats = [], drips = [], bots = [], crate = null, crateAt = 0, photos = [];
function clearMatch() {
  ammo = { tomato: 8, egg: 3, melon: 1, chilli: 2 }; burnRub = 0; $('taunts').hidden = true; $('clock').classList.remove('frenzy'); gun = 'tomato'; gold = 0; reloading = 0; holding = false; panUp = panLock = false; energy = 1; stunned = 0; shots = []; incoming = []; decals = []; worlds = []; bits = []; floats = []; drips = []; crate = null; crateAt = now() + 14000; photos = []; zoomTo = 1; targets = [];
  gg.clearRect(0, 0, W, H); $('scope').classList.remove('on'); $('panup').classList.remove('on'); $('down').classList.remove('on'); $('count').replaceChildren(); lastCount = null; $('banner').replaceChildren(); $('feed').replaceChildren(); note('');
  bots = S?.practice ? S.players.filter(p => p.bot).map((p, i) => ({ id: p.id, yaw: V.yaw + (i - 1) * .75, pitch: .06 * i, s: Math.random() * 9, hurt: 0 })) : []; drawSlots();
}
const canAct = () => S?.phase === 'play' && mine()?.alive && !mine().out && screen === 'hud';
function fire() {
  const w = WEAPONS[gun], t = now(); if (!canAct() || panUp || t - lastShot < w.rate || reloading) return; if (t < stunned) return note('Stunned!', 500);
  if (ammo[gun] <= 0) { sfx.empty(); lastShot = t; if (gun === 'melon') { note('No melons left. Shoot a supply crate to get one.', 1600); setGun('tomato'); } else reload(); return; }
  lastShot = t; ammo[gun]--; const isGold = gun === 'tomato' && gold > 0; if (isGold) gold--; if (t - lastSee > 45) see();
  const hit = pick(), skin = S.rotten === me.id ? 'rotten' : isGold ? 'gold' : gun; sfx.throw();
  $('cross').classList.add('kick'); setTimeout(() => $('cross').classList.remove('kick'), 90);
  net.send({ t: 'throw', w: gun, to: hit?.id || null, zone: hit?.zone, gold: isGold });
  shots.push({ skin, t0: t, f: w.flight, size: w.size, hit, dir: [...V.f], spin: (Math.random() - .5) * 14, side: Math.random() * 40 - 20 }); drawSlots(); if (ammo[gun] <= 0 && gun !== 'melon') setTimeout(reload, 250);
}
function reload() { const w = WEAPONS[gun]; if (reloading || !w.reload || ammo[gun] === w.mag || !canAct()) return; const was = gun; sfx.reload(); reloading = now(); $('reload').classList.add('down'); setTimeout(() => { if (reloading && gun === was) { ammo[gun] = w.mag; reloading = 0; sfx.ready(); drawSlots(); } $('reload').classList.remove('down'); }, w.reload); }
function setGun(k) { if (gun === k) return; gun = k; reloading = 0; sfx.tap(); drawSlots(); }
function setPan(on) { if (on && (!canAct() || panLock || energy < .12)) return; if (on === panUp) return; panUp = on; $('panup').classList.toggle('on', on); $('pan').classList.toggle('down', on); net?.send({ t: 'pan', up: on }); }
function land(s) { // my throw arrives
  const splat = makeSplat(s.skin, 200), c = juice(s.skin); sfx.splat();
  if (s.hit?.t) { const t = targets.find(x => x.id === s.hit.id) || s.hit.t, o = t.o, ax = o.hip.x - o.sh.x, ay = o.hip.y - o.sh.y, L2 = ax * ax + ay * ay || 1, px = video.videoWidth / 2 - o.sh.x, py = video.videoHeight / 2 - o.sh.y;
    // remember the spot relative to the torso, so it moves with them
    decals.push({ t0: now(), img: splat, id: t.id, tgt: t, u: clamp((px * ax + py * ay) / L2, -1, 2.4), v: clamp((py * ax - px * ay) / L2, -.8, .8), k: s.size * (s.hit.zone === 'head' ? .85 : 1.05) }); if (t.id) snap(t.id, s.skin); }
  else if (s.hit?.bot) { const b = s.hit.bot; b.hurt = now(); b.splat = splat; b.splatT = now(); }
  else if (s.hit?.crate && crate) openCrate();
  else { worlds.push({ t0: now(), img: splat, dir: s.dir, k: s.size }); if (worlds.length > 14) worlds.shift(); }
  const p = s.hit && !s.hit.t || !s.hit ? project(s.hit?.bot ? dirOf(s.hit.bot.yaw, s.hit.bot.pitch) : s.dir) : { x: W / 2, y: H / 2 }; burst(p.x, p.y, c, 16 * s.size);
}
function burst(x, y, c, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 80 + Math.random() * 380; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, r: 2 + Math.random() * 7, c: c[1 + Math.random() * 2 | 0], t: .5 + Math.random() * .4 }); } if (bits.length > 160) bits.splice(0, bits.length - 160); }
function snap(id, skin) { // a keepsake of the hit, kept on this phone only
  if (photos.length >= 8 || Math.random() < .3 && photos.length > 2) return; const c = document.createElement('canvas'); c.width = 380; c.height = 284; const x = c.getContext('2d'), vw = video.videoWidth, vh = video.videoHeight, w = Math.min(vw, vh * 4 / 3) * .8, h = w * 3 / 4; x.drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, 380, 284); x.drawImage(makeSplat(skin), 100, 52, 180, 180); photos.push({ src: c.toDataURL('image/jpeg', .75), name: who(id)?.name || '' });
}
function openCrate() {
  crate = null; crateAt = now() + 22000; sfx.crate(); const p = mine(); if (!p) return; const roll = p.hp < 60 && S.mode !== 'rot' ? 0 : Math.random();
  if (roll < .3 && S.mode !== 'rot') { net.send({ t: 'heal' }); banner('+40 health', '#b8f27a'); } else if (roll < .65) { ammo.melon++; banner('+1 melon', '#ff8495'); } else { gold += 5; banner('5 golden tomatoes: double damage', '#ffe14d'); } drawSlots();
}

/* ---------- events from the referee ---------- */
function onEvent(m) {
  if (!S || screen !== 'hud') return; const a = who(m.from), b = who(m.to), toMe = m.to === me.id, byMe = m.from === me.id;
  if (m.e === 'throw' && toMe) { for (let i = 0; i < (m.n || 1); i++) incoming.push({ skin: m.w, t0: now(), f: m.f, x: W / 2 + (Math.random() - .5) * W * .5, y: H * .42 + (Math.random() - .5) * H * .3, spin: Math.random() * 10 - 5, size: WEAPONS[m.w]?.size || 1 }); hiss(); }
  if (m.e === 'block') { if (toMe) { sfx.clang(); $('panup').classList.remove('bang'); void $('panup').offsetWidth; $('panup').classList.add('bang'); burst(W / 2, H / 2, juice(m.w), 24); banner('Blocked!', '#ffe14d'); } if (byMe) { sfx.clang(); float('Blocked', '#fff'); } }
  if (m.e === 'friend' && byMe) float('Team mate!', '#fff');
  if (m.e === 'storm') { sfx.storm(); banner(byMe ? 'Tomato storm!' : a.name + ' called a storm. Block!', '#ffe14d'); speak('Tomato storm!'); }
  if (m.e === 'frenzy') { $('clock').classList.add('frenzy'); banner('Final 30 seconds: extra damage', '#ff9a2b'); speak('Final thirty seconds. Extra damage!'); sfx.go(); }
  if (m.e === 'taunt') { sfx.honk(); banner((byMe ? 'You' : a.name) + ': ' + (TAUNTS[m.i] || TAUNTS[0]), light(a)); if (!byMe) speak(TAUNTS[m.i] || ''); }
  if (m.e === 'burn') { if (toMe) { sfx.sizzle(); burst(W * Math.random(), H, juice('chilli'), 10); note('On fire! Shake the phone or rub the screen', 1200); if (m.kill) knocked(a); } if (byMe && !toMe) { float('Burn ' + m.dmg, '#ff9a2b'); if (m.kill) iKnocked(b, m); } if (m.kill) feed(a, b, 'chilli'); }
  if (m.e === 'safe' && byMe) float('Just respawned', '#fff');
  if (m.e === 'hit') {
    if (byMe) { m.zone === 'head' ? sfx.head() : sfx.mark(); const k = $('mark'); k.style.setProperty('--m', m.kill ? '#ff4a36' : m.zone === 'head' ? '#ffd61f' : '#fff'); k.classList.remove('go'); void k.offsetWidth; k.classList.add('go'); float(m.pass ? 'Passed on!' : m.stun ? 'Stunned' : m.dmg ? (m.zone === 'head' ? 'Head ' : '') + m.dmg : 'Splat', m.zone === 'head' ? '#ffd61f' : '#fff'); if (m.kill) iKnocked(b, m); }
    if (toMe) { splatMe(m.w); m.kill ? knocked(a) : sfx.hurt(); if (m.w === 'chilli') burnRub = 0; if (m.pass) banner("You're rotten! Hit someone", '#dbe86f'); if (m.stun) stunned = now() + m.stun; }
    if (byMe && m.pass) banner('Clean again. Run!', '#b8f27a'); if (m.kill || m.pass) feed(a, b, m.w);
  }
  if (m.e === 'spawn' && toMe) { gg.clearRect(0, 0, W, H); drips = []; ammo.tomato = 8; ammo.egg = 3; ammo.chilli = 2; drawSlots(); banner('Back in!', '#fff'); sfx.go(); }
}
function knocked(a) { sfx.dead(); setPan(false); $('downs').textContent = `${a?.name || 'Someone'} got you. Wipe yourself down.`; downUntil = now() + 5000; }
function iKnocked(b, m) { sfx.kill(); const t = m.bounty ? 'Crown down! Double points' : m.streak === 2 ? 'Double splat!' : m.streak === 3 ? 'Triple splat!' : m.streak > 3 ? 'Unstoppable!' : 'Knocked out ' + b.name; banner(t, m.bounty ? '#ffe14d' : '#fff'); speak(t); }
function douse() { if (!mine()?.burn) return; net.send({ t: 'douse' }); burnRub = 0; sfx.sizzle(); note('Fire out', 900); }
const hiss = () => sfx.throw(); let downUntil = 0;
function feed(a, b, w) { const f = el('div', { className: 'fd' }, el('span', { textContent: a?.name || '?', style: 'color:' + light(a) }), el('img', { src: URLS[w] || URLS.tomato, alt: 'hit' }), el('span', { textContent: b?.name || '?', style: 'color:' + light(b) })); $('feed').append(f); while ($('feed').children.length > 3) $('feed').firstChild.remove(); setTimeout(() => f.remove(), 5000); }
const light = p => ['#ff9a8f', '#ffc566', '#9be39d', '#a9c3ff', '#dcaaff'][p?.col ?? 0];
function banner(t, c) { $('banner').replaceChildren(el('span', { textContent: t, style: 'color:' + c })); }
let noteT; function note(t, ms = 1400) { $('note').textContent = t; clearTimeout(noteT); if (t && ms < 1e8) noteT = setTimeout(() => $('note').textContent = '', ms); }
function float(t, c) { floats.push({ t, c, t0: now(), x: W / 2 + 40 + Math.random() * 20, y: H / 2 - 30 }); }
function splatMe(w) {
  const big = Math.min(W, H) * (w === 'melon' ? 1.5 : w === 'egg' ? 1.25 : .9), n = w === 'egg' ? 2 : 1; sfx.splat(); gooAt = now();
  for (let i = 0; i < n; i++) { const s = big * (.85 + Math.random() * .3), x = W * (.3 + Math.random() * .4), y = H * (.28 + Math.random() * .4); gg.save(); gg.translate(x, y); gg.rotate(Math.random() * 6); gg.drawImage(makeSplat(w, 420), -s / 2, -s / 2, s, s); gg.restore(); const c = juice(w); for (let j = 0; j < 7; j++) drips.push({ x: x + (Math.random() - .5) * s * .6, y: y + Math.random() * s * .2, r: 3 + Math.random() * 8, v: 30 + Math.random() * 90, end: y + s * (.35 + Math.random() * .5), c: c[Math.random() < .5 ? 0 : 1] }); }
  burst(W / 2, H / 2, juice(w), 26); $('hud').classList.remove('shake'); void $('hud').offsetWidth; $('hud').classList.add('shake'); if (!store.get('wiped')) note('Rub the screen to wipe it clean', 3500);
}

/* ---------- controls ---------- */
function hold(id, down, up) {
  const b = $(id); let pid = null; b.addEventListener('pointerdown', e => { e.preventDefault(); if (pid !== null) return; pid = e.pointerId; try { b.setPointerCapture(pid); } catch { } b.classList.add('down'); down(); });
  const end = e => { if (e.pointerId !== pid) return; pid = null; b.classList.remove('down'); up?.(); }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
}
for (const f of ['fire', 'fire2']) hold(f, () => { holding = true; fire(); }, () => holding = false);
hold('pan', () => setPan(true), () => setPan(false)); hold('reload', reload); hold('scope', () => { zoomTo = zoomTo > 1 ? 1 : 2.2; $('scope').classList.toggle('on', zoomTo > 1); setTimeout(() => $('scope').classList.toggle('on', zoomTo > 1)); sfx.tap(); });
hold('storm', () => { if (!canAct()) return; const u = mine().ult; if (u >= 100) net.send({ t: 'storm' }); else note(`Storm is ${Math.round(u)}% charged. Land hits to fill it.`, 1500); });
$('taunt').onclick = () => { $('taunts').hidden = !$('taunts').hidden; };
TAUNTS.forEach((t, i) => $('taunts').append(el('button', { textContent: t, onclick() { net?.send({ t: 'taunt', i }); $('taunts').hidden = true; } })));
function drawSlots() { $('slots').replaceChildren(...GUNS.map(k => { const b = el('button', { className: 'slot' + (gun === k ? ' on' : '') + (ammo[k] ? '' : ' no'), ariaLabel: WEAPONS[k].name }, el('img', { src: URLS[k === 'tomato' && gold ? 'gold' : k], alt: '' }), String(ammo[k])); b.addEventListener('pointerdown', e => { e.preventDefault(); setGun(k); }); return b; })); const u = URLS[gun === 'tomato' && gold ? 'gold' : gun]; for (const f of ['fire', 'fire2']) if ($(f).firstElementChild.src !== u) $(f).firstElementChild.src = u; }
const rubs = new Map(); let wiped = 0;
$('hud').addEventListener('pointerdown', e => { if (e.target === $('hud')) rubs.set(e.pointerId, [e.clientX, e.clientY]); });
$('hud').addEventListener('pointermove', e => {
  const p = rubs.get(e.pointerId); if (!p) return; const x = e.clientX, y = e.clientY; if (!gyro) look(-(x - p[0]) / focal(), (y - p[1]) / focal());
  gg.save(); gg.globalCompositeOperation = 'destination-out'; gg.lineCap = 'round'; gg.lineWidth = 64; gg.beginPath(); gg.moveTo(p[0], p[1]); gg.lineTo(x, y); gg.stroke(); gg.restore(); rubs.set(e.pointerId, [x, y]); const len = Math.hypot(x - p[0], y - p[1]); wiped += len; if (mine()?.burn && (burnRub += len) > 700) douse(); if (wiped > 900) store.set('wiped', 1);
});
for (const n of ['pointerup', 'pointercancel']) $('hud').addEventListener(n, e => rubs.delete(e.pointerId));
$('aimname').addEventListener('pointerdown', e => { // wrong name on the tag: tap to teach the right one
  e.stopPropagation(); if (!aim?.t || S.players.filter(p => !p.bot).length < 3) return; const c = S.players.filter(p => p.id !== me.id && !p.bot), i = c.findIndex(p => p.id === aim.id), n = c[(i + 1) % c.length]; aim.t.votes = { [n.id]: 6 }; aim.t.id = n.id; if (aim.t.o.sig) net.send({ t: 'sig', of: n.id, sig: aim.t.o.sig }); note('Tagged as ' + n.name, 1200);
});
for (const n of ['gesturestart', 'dblclick', 'contextmenu', 'selectstart']) document.addEventListener(n, e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
document.addEventListener('touchmove', e => { if (screen === 'hud' || screen === 'scan') e.preventDefault(); }, { passive: false });
addEventListener('keydown', e => { if (screen !== 'hud' || e.repeat) return; if (e.key === ' ') { holding = true; fire(); } if (e.key === 'r') reload(); if (e.key === 'e') setPan(true); }); addEventListener('keyup', e => { if (e.key === ' ') holding = false; if (e.key === 'e') setPan(false); });
let shake = 0; addEventListener('devicemotion', e => { const a = e.acceleration; if (a && Math.hypot(a.x, a.y, a.z) > 26 && now() - shake > 1500) { shake = now(); if (screen === 'hud') mine()?.burn ? douse() : reload(); } });

/* ---------- HUD ---------- */
const teamK = t => S.players.filter(p => p.team === t).reduce((n, p) => n + p.k, 0);
const rank = l => [...l].sort((a, b) => S.mode === 'team' ? teamK(b.team) - teamK(a.team) || a.team - b.team || b.k - a.k : S.mode === 'rot' ? a.rot - b.rot : S.mode === 'last' ? b.lives - a.lives || b.k - a.k : b.k - a.k || b.dealt - a.dealt || a.d - b.d);
const pts = p => S.mode === 'rot' ? Math.round(p.rot) + 's' : S.mode === 'last' ? '♥'.repeat(Math.max(0, p.lives)) || 'Out' : p.k;
function drawHud() {
  const p = mine(); if (!p) return; $('score').replaceChildren(...rank(S.players).map(q => el('div', { className: `sc${q.alive && q.on ? '' : ' dead'}${q.id === me.id ? ' me' : ''}${S.rotten === q.id ? ' rot' : ''}`, style: '--c:' + (S.mode === 'team' ? ['#f5301f', '#ffc21a'][q.team] : colour(q)) }, el('i'), el('span', { textContent: (S.crown === q.id ? '♛ ' : '') + q.name }), el('b', { textContent: pts(q) }))));
  if (S.mode === 'team' && S.phase === 'play') $('modename').textContent = `Ketchup ${teamK(0)}, Mustard ${teamK(1)}`;
  $('storm').hidden = S.mode === 'rot'; $('storm').classList.toggle('full', p.ult >= 100); $('storm').style.setProperty('--u', 289 * (1 - p.ult / 100)); $('fireglow').classList.toggle('on', p.burn > 0 && p.alive);
  $('hpbar').style.transform = $('hpghost').style.transform = `scaleX(${p.hp / 100})`; $('hpbar').classList.toggle('low', p.hp <= 35); $('hpnum').textContent = S.mode === 'rot' ? S.rotten === me.id ? "You're rotten" : 'Clean' : p.hp;
}
let lastCount;
function clock() {
  const left = Math.max(0, endAt - now()); if (S.phase === 'count') { $('time').textContent = ''; const n = Math.ceil(left / 1000) - 1, t = n > 0 ? String(n) : 'Go!'; if (t !== lastCount && left < 4100) { lastCount = t; $('count').replaceChildren(el('span', { textContent: t })); n > 0 ? sfx.tick() : sfx.go(); if (S.practice && n === 2) note(gyro ? 'Turn around to find the crows' : 'Drag the screen to look around', 4000); } }
  else { const s = Math.ceil(left / 1000), t = `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; if ($('time').textContent !== t) { $('time').textContent = t; $('clock').classList.toggle('hurry', s <= 10); if (s <= 5 && s > 0) sfx.tick(); if (lastCount) { lastCount = null; setTimeout(() => $('count').replaceChildren(), 700); } } }
  const p = mine(), dead = S.phase === 'play' && p && !p.alive; $('down').classList.toggle('on', !!dead); if (dead) { $('downt').textContent = p.out ? "You're out" : String(Math.max(1, Math.ceil((downUntil - now()) / 1000))); if (p.out) $('downs').textContent = 'Keep watching. The last one clean wins.'; holding = false; }
}

/* ---------- draw loop ---------- */
let prevT = now(), prevAim = '';
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (t - prevT) / 1000); prevT = t; if (screen !== 'hud' && screen !== 'scan') return;
  zoom += (zoomTo - zoom) * Math.min(1, dt * 14); const z = `scale(${zoom.toFixed(3)})`; if (video.style.transform !== z) video.style.transform = z;
  if (now() - lastSee > Math.max(75, vision.ms * 1.8)) { see(); if (scan && screen === 'scan') scanStep(); }
  g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); const c = cover();
  for (const q of targets) { const k = Math.min(1, dt * 16), s = q.show, o = q.o; s.x += (o.sh.x - s.x) * k; s.y += (o.sh.y - s.y) * k; s.hx += (o.hip.x - s.hx) * k; s.hy += (o.hip.y - s.hy) * k; s.size += (o.size - s.size) * k; drawTag(q, c); }
  if (screen === 'scan') return; if (!S) return; clock();
  aim = canAct() ? pick() : null; const key = aim ? aim.crate ? 'crate' : aim.id + aim.zone : ''; if (key !== prevAim) { prevAim = key; $('cross').classList.toggle('on', !!aim); $('cross').classList.toggle('head', aim?.zone === 'head'); $('aimname').textContent = aim ? aim.crate ? 'Supply crate' : who(aim.id)?.name || 'Someone' : ''; $('aimname').classList.toggle('tap', !!aim?.t && S.players.filter(p => !p.bot).length > 2); }
  if (holding) fire(); if (panUp) { energy -= dt / 2.6; if (energy <= 0) { energy = 0; panLock = true; setPan(false); } } else { energy = Math.min(1, energy + dt / 5); if (energy > .35) panLock = false; } $('pan').style.setProperty('--e', 289 * (1 - energy));
  world(t, dt); splats(t, c); held(t); flights(t); hurtGoo(dt);
  for (const b of bits) { b.t -= dt; b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y, b.r * Math.min(1, b.t * 3 + .2), 0, 7); if (b.t > 0) g.fill(); } bits = bits.filter(b => b.t > 0);
  g.textAlign = 'left'; g.font = '26px Bagel,sans-serif'; g.lineWidth = 5; g.lineJoin = 'round'; for (const f of floats) { const k = (now() - f.t0) / 900; g.globalAlpha = clamp(2 - k * 2, 0, 1); g.strokeStyle = '#35060f'; g.fillStyle = f.c; g.strokeText(f.t, f.x, f.y - k * 50); g.fillText(f.t, f.x, f.y - k * 50); } g.globalAlpha = 1; floats = floats.filter(f => now() - f.t0 < 900);
}
function drawTag(q, c) {
  const s = q.show, x = c.x + s.x * c.s, y = c.y + s.y * c.s, r = s.size * c.s, h = Math.hypot(s.hx - s.x, s.hy - s.y) * c.s, p = who(q.id); if (S?.practice || !p) { if (screen !== 'scan' && !S?.practice) return; }
  const L = x - r * .95, R = x + r * .95, T = y - r * 1.15, B = y + h + r * .25, k = Math.min(24, r * .4); g.strokeStyle = screen === 'scan' ? '#8df07a' : p ? light(p) : '#fff'; g.lineWidth = 3.5; g.lineCap = 'round'; g.beginPath(); for (const [a, b, i, j] of [[L, T, 1, 1], [R, T, -1, 1], [L, B, 1, -1], [R, B, -1, -1]]) { g.moveTo(a + k * i, b); g.lineTo(a, b); g.lineTo(a, b + k * j); } g.stroke();
  if (screen === 'scan' || !p) return; g.font = '700 15px Rubik,sans-serif'; const n = p.alive ? p.name : p.name + ' (down)', w = Math.max(70, g.measureText(n).width + 20), ty = Math.max(W > H ? 66 : 112, T - 34); g.fillStyle = '#1c0a24c0'; g.beginPath(); g.roundRect(x - w / 2, ty, w, 28, 9); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(n, x, ty + 16); if (S.mode !== 'rot') { g.fillStyle = '#ffffff40'; g.fillRect(x - w / 2 + 8, ty + 21, w - 16, 4); g.fillStyle = p.hp > 35 ? '#7be06a' : '#ff5a42'; g.fillRect(x - w / 2 + 8, ty + 21, (w - 16) * p.hp / 100, 4); }
  if (S.rotten === q.id) g.drawImage(IMG.rotten, x - 18, ty - 40, 36, 36);
}
function world(t, dt) {
  for (const w of worlds) { const q = project(w.dir), a = clamp((9000 - (now() - w.t0)) / 2000, 0, 1); if (!q.front) continue; const s = q.F * .24 * w.k; g.globalAlpha = a; g.drawImage(w.img, q.x - s / 2, q.y - s / 2, s, s); } g.globalAlpha = 1; worlds = worlds.filter(w => now() - w.t0 < 9000);
  for (const b of bots) {
    const p = who(b.id); if (!p) continue; b.s += dt; if (!p.alive) { b.fall = (b.fall || 0) + dt * 1.6; } else { if (b.fall) { b.fall = 0; b.yaw = V.yaw + (Math.random() - .5) * 4; b.splat = null; } b.yaw += Math.cos(b.s * .7) * dt * .22; b.pitch = .05 + Math.sin(b.s * 1.1) * .16; }
    const q = project(dirOf(b.yaw, b.pitch - (b.fall || 0))); if (!q.front) continue; const s = q.F * .3, hurt = now() - b.hurt < 160, f = 1 + Math.sin(b.s * 13) * .06; g.save(); g.translate(q.x, q.y); g.rotate(Math.sin(b.s * 2) * .1 + (b.fall || 0) * 2); g.scale(f * (hurt ? 1.15 : 1), 2 - f); g.drawImage(IMG.crow, -s / 2, -s / 2, s, s); if (b.splat && now() - b.splatT < 5000) g.drawImage(b.splat, -s * .3, -s * .15, s * .6, s * .6); g.restore();
    if (p.alive) { g.fillStyle = '#1c0a24b0'; g.fillRect(q.x - s * .3, q.y - s * .62, s * .6, 7); g.fillStyle = p.hp > 35 ? '#7be06a' : '#ff5a42'; g.fillRect(q.x - s * .3, q.y - s * .62, s * .6 * p.hp / 100, 7); }
  }
  if (!crate && canAct() && now() > crateAt) { crate = { yaw: V.yaw + (Math.random() < .5 ? -1 : 1) * (.8 + Math.random() * 1.9), pitch: .15 + Math.random() * .3, t0: now() }; sfx.ready(); note('Supply crate! Follow the arrow and hit it', 2600); }
  const ar = $('cratearrow'); if (crate && now() - crate.t0 > 25000) { crate = null; crateAt = now() + 12000; }
  if (crate) { crate.pitch -= dt * .012; const q = project(dirOf(crate.yaw, crate.pitch)), off = !q.front || q.x < 20 || q.x > W - 20 || q.y < 20 || q.y > H - 20; if (q.front && !off) { const s = q.F * .24; g.save(); g.translate(q.x, q.y); g.rotate(Math.sin(t / 600) * .12); g.drawImage(IMG.crate, -s / 2, -s / 2, s, s); g.restore(); } ar.style.display = off ? 'block' : 'none'; if (off) { const r = Math.min(W, H) * .3; ar.style.transform = `translate(${Math.cos(q.a) * r}px,${Math.sin(q.a) * r}px)`; } } else ar.style.display = 'none';
}
function splats(t, c) { // pulp stuck to people, following them
  for (const d of decals) { const q = targets.find(x => d.id ? x.id === d.id : x === d.tgt); if (!q) continue; const s = q.show, ax = s.hx - s.x, ay = s.hy - s.y, x = s.x + ax * d.u - ay * d.v, y = s.y + ay * d.u + ax * d.v, k = s.size * c.s * d.k; g.globalAlpha = clamp((7000 - (now() - d.t0)) / 1500, 0, 1); g.drawImage(d.img, c.x + x * c.s - k / 2, c.y + y * c.s - k / 2, k, k); } g.globalAlpha = 1; decals = decals.filter(d => now() - d.t0 < 7000);
}
const handAt = () => W > H ? [W * .66, H + 6] : [W * .62, H - 190];
function held(t) { // the thing in your hand
  if (!canAct() || panUp) return; const w = WEAPONS[gun], since = now() - lastShot, [x, y] = handAt(), up = reloading ? 0 : clamp((since - 110) / 180, 0, 1), s = Math.min(W, H) * .27 * w.size ** .6; if (!ammo[gun] && !reloading || !up) return; const k = S.rotten === me.id ? 'rotten' : gun === 'tomato' && gold ? 'gold' : gun; g.save(); g.translate(x, y - s * .3 + (1 - up) * s + Math.sin(t / 420) * 4); g.rotate(-.18); g.drawImage(IMG[k], -s / 2, -s / 2, s, s); g.restore();
}
function flights(t) {
  const [hx, hy] = handAt();
  shots = shots.filter(s => { const k = (now() - s.t0) / s.f; if (k >= 1) { land(s); return false; } let q = { x: W / 2, y: H / 2 }; if (s.hit?.bot) q = project(dirOf(s.hit.bot.yaw, s.hit.bot.pitch)); else if (!s.hit?.t) q = project(s.dir); const e = 1 - (1 - k) ** 1.6, x = hx + (q.x - hx) * e + Math.sin(k * 3.14) * s.side, y = hy + (q.y - hy) * e - Math.sin(k * 3.14) * H * .13, z = Math.min(W, H) * .3 * s.size ** .7 * (1 - e * .74); g.globalAlpha = .25; for (let i = 1; i < 4; i++) { const u = Math.max(0, k - i * .05), v = 1 - (1 - u) ** 1.6; g.drawImage(IMG[s.skin], hx + (q.x - hx) * v + Math.sin(u * 3.14) * s.side - z * .4, hy + (q.y - hy) * v - Math.sin(u * 3.14) * H * .13 - z * .4, z * .8, z * .8); } g.globalAlpha = 1; g.save(); g.translate(x, y); g.rotate(s.spin * k); g.drawImage(IMG[s.skin], -z / 2, -z / 2, z, z); g.restore(); return true; });
  incoming = incoming.filter(s => { const k = (now() - s.t0) / s.f; if (k >= 1) return false; const e = k ** 2.4, z = Math.min(W, H) * (.05 + e * 1.1) * s.size ** .5; g.strokeStyle = `rgba(255,74,54,${.8 * (1 - e)})`; g.lineWidth = 6; g.beginPath(); g.arc(s.x, s.y, z * .5 + 40 * (1 - k), 0, 7); g.stroke(); g.save(); g.translate(s.x, s.y); g.rotate(s.spin * k); g.drawImage(IMG[s.skin], -z / 2, -z / 2, z, z); g.restore(); return true; });
}
let fadeT = 0, gooAt = 0; function hurtGoo(dt) {
  for (const d of drips) { const n = d.y + d.v * dt; gg.strokeStyle = d.c; gg.lineWidth = d.r * 2; gg.lineCap = 'round'; gg.beginPath(); gg.moveTo(d.x, d.y); gg.lineTo(d.x, n); gg.stroke(); d.y = n; d.v *= 1 - dt * .4; } drips = drips.filter(d => d.y < d.end && d.v > 6);
  if ((fadeT += dt) > .5) { fadeT = 0; if (now() - gooAt < 3500) return; gg.save(); gg.globalCompositeOperation = 'destination-out'; gg.fillStyle = 'rgba(0,0,0,.05)'; gg.fillRect(0, 0, W, H); gg.restore(); }
}

/* ---------- results ---------- */
function drawEnd() {
  const l = rank(S.players), w = l[0], host = !!net?.ref; $('modal').hidden = true; const tie = S.mode === 'team' && teamK(0) === teamK(1); $('wintitle').textContent = tie ? 'A draw' : S.mode === 'team' ? `Team ${TEAMS[w.team]} wins ${teamK(w.team)} to ${teamK(1 - w.team)}` : w.id === me.id ? 'You win!' : w.name + ' wins';
  const o = l.length > 2 ? [l[1], l[0], l[2]] : [l[0], l[1]].filter(Boolean); $('podium').replaceChildren(...o.map(p => { const r = l.indexOf(p); return el('div', { className: 'pod', style: '--c:' + colour(p) }, el('span', { textContent: p.name }), el('div', { textContent: r + 1, style: `height:${[96, 68, 50][r]}px` })); }));
  speak($('wintitle').textContent);
  const T = el('table'), H0 = el('tr'); ['Player', S.mode === 'rot' ? 'Rotten' : 'KOs', 'Downs', 'Hits', 'Aim'].forEach(h => H0.append(el('th', { textContent: h }))); T.append(H0); for (const p of l) { const r = el('tr');[p.name, S.mode === 'rot' ? Math.round(p.rot) + 's' : p.k, p.d, p.hits, p.shots ? Math.round(p.hits / p.shots * 100) + '%' : '0%'].forEach(v => r.append(el('td', { textContent: v }))); T.append(r); } $('table').replaceChildren(T);
  const best = (f, min) => { const s = [...S.players].filter(p => !p.bot).sort((a, b) => f(b) - f(a))[0]; return s && f(s) >= min ? s.name : null; }, A = [];
  const add = (n, t) => n && A.push(el('p', {}, el('b', { textContent: n + ': ' }), t)); add(best(p => p.heads, 2), 'most head shots'); add(best(p => p.blocks, 2), 'best frying pan'); add(best(p => p.shots >= 8 ? p.hits / p.shots : 0, .5), 'sharpest arm'); add(best(p => p.shots, 40), 'biggest mess'); $('awards').replaceChildren(...A);
  $('photos').replaceChildren(...photos.map(p => el('figure', { onclick: () => keep(p) }, el('img', { src: p.src, alt: 'Hit photo' }), el('figcaption', { textContent: p.name })))); $('photos').hidden = !photos.length;
  $('again').hidden = !host; $('again').textContent = S.practice ? 'Play again' : 'Back to party'; $('endhint').textContent = (host ? '' : 'The host can start another round. ') + (photos.length ? 'Tap a hit photo to save or share it. They vanish after the next match.' : '');
}

async function keep(p) { try { const b = await (await fetch(p.src)).blob(), f = new File([b], 'splat.jpg', { type: 'image/jpeg' }); if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] }); else el('a', { href: p.src, download: 'splat.jpg' }).click(); } catch { } }

if (Q.has('test')) window.__t = { get S() { return S; }, get targets() { return targets; }, get aim() { return aim; }, vision, V, look, get bots() { return bots; }, get ammo() { return ammo; }, setCrate() { crateAt = 0; }, get net() { return net; }, get crate() { return crate; }, get photos() { return photos; } };
bake(); initVision(Q.has('cpu')).then(() => { if (S?.phase === 'lobby') drawLobby(); });
setInterval(() => { if (S?.phase === 'lobby' && screen === 'lobby' && !vision.ready) drawLobby(); }, 400);
requestAnimationFrame(frame);
