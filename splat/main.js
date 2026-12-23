import { URLS, IMG, bake, getSplat, warmSplats, juice } from './art.js?v=6';
import { sfx, unlock, setMute } from './sfx.js?v=6';
import { vision, initVision, look as lookOut, looking, hitZone, likeness } from './vision.js?v=6';
import { hostParty, joinParty, practice, WEAPONS, CHEFS, flightOf } from './net.js?v=6';

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search);
const COLS = ['#f5301f', '#f59300', '#3aa63f', '#2f6bff', '#a42be0'];
const MODES = {
  ffa: ['Food fight', 'Everyone against everyone. Most knockouts when time runs out wins.'],
  team: ['Team fight', 'Ketchup against Mustard. Team mates cannot hurt each other. Most team knockouts wins.'],
  coop: ['Crow attack', 'All of you against waves of crows, with a crow king every third wave. Hold your aim on a downed player to revive them. Works alone too.'],
  last: ['Last one clean', 'Three lives each. The last player still standing wins.'],
  king: ['Golden spatula', 'One player holds the spatula and earns time. Hit them to steal it. Most time held wins. Nobody gets knocked out.'],
  insta: ['One hit', 'Any hit knocks you out. No second chances, so block, dodge and hide.'],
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

/* ---------- options ---------- */
const OPT = {
  gfx: ['Graphics', 'auto', { auto: 'Auto', fast: 'Fast', sharp: 'Sharp' }], aim: ['Aim help', 'normal', { off: 'Off', normal: 'Normal', strong: 'Strong' }],
  hand: ['Throw with', 'right', { right: 'Right hand', left: 'Left hand' }], sound: ['Sounds', 'on', { on: 'On', off: 'Off' }], voice: ['Announcer', 'on', { on: 'On', off: 'Off' }], shake: ['Move to dodge or reload', 'on', { on: 'On', off: 'Off' }],
};
const opt = {}; for (const k in OPT) opt[k] = OPT[k][2][store.get('o-' + k)] ? store.get('o-' + k) : OPT[k][1];
let level = 1; // 0 fast, 1 balanced, 2 sharp. Auto steps down when frames run slow
function applyOpts() { setMute(opt.sound === 'off'); level = { auto: Math.min(level, 1), fast: 0, sharp: 2 }[opt.gfx]; resize(); }
function drawOpts() {
  $('optrows').replaceChildren(...Object.entries(OPT).map(([k, o]) => el('div', { className: 'orow' }, el('b', { textContent: o[0] }), el('div', { className: 'seg' }, ...Object.entries(o[2]).map(([v, t]) => seg(t, opt[k] === v, () => { opt[k] = v; store.set('o-' + k, v); if (k === 'gfx') level = 1; applyOpts(); drawOpts(); if (k === 'voice' && v === 'on') speak('Announcer on'); }))))));
}
function lefty() { // mirror every control for left-handed players
  const L = [...document.querySelectorAll('.ctl')]; for (const b of L) b.style.left = b.style.right = ''; if (opt.hand !== 'left' || screen !== 'hud') return;
  const w = L.map(b => b.getBoundingClientRect()); L.forEach((b, i) => { if (w[i].width) { b.style.left = W - w[i].right + 'px'; b.style.right = 'auto'; } });
}
function speak(t) { if (opt.voice === 'off' || !window.speechSynthesis) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.rate = 1.15; u.pitch = 1.1; speechSynthesis.speak(u); } catch { } }

/* ---------- screens ---------- */
function show(s) { screen = s; document.body.dataset.screen = s; if (s === 'hud') { lefty(); barY = $('clock').getBoundingClientRect().top + 70; } }
let barY = 74;
let sayT; function say(t) { $('msg').textContent = t || ''; clearTimeout(sayT); if (t) sayT = setTimeout(() => $('msg').textContent = '', 12000); }
// If anything breaks, show it, so nobody is left with a dead screen.
addEventListener('error', e => { if (e.message) say('Problem: ' + e.message); }); addEventListener('unhandledrejection', e => { const m = e.reason?.message; if (m && e.reason.name !== 'AbortError') say('Problem: ' + m); });
function ask(text, yes, no = 'Cancel') {
  return new Promise(r => { $('mtext').textContent = text; $('myes').textContent = yes; $('mno').textContent = no; $('mno').hidden = !no; $('modal').hidden = false; $('myes').onclick = () => { $('modal').hidden = true; r(true); }; $('mno').onclick = () => { $('modal').hidden = true; r(false); }; });
}
$('heroTom').src = URLS.tomato; $('heroPan').src = URLS.pan; $('heroEgg').src = URLS.egg; $('pan').querySelector('img').src = $('panup').firstChild.src = URLS.pan; for (const k of ['foil', 'flour', 'dodge']) $(k).querySelector('img').src = URLS[k];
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
    const want = [{ facingMode: { ideal: 'environment' }, width: { ideal: opt.gfx === 'sharp' ? 1920 : 1280 }, height: { ideal: opt.gfx === 'sharp' ? 1080 : 720 }, frameRate: { ideal: 30 } }, { facingMode: 'environment' }, true]; let bad;
    for (const v of want) { // fall back to plainer requests if the phone refuses the first
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: v }); bad = null; break; } catch (e) { bad = e; if (e.name === 'NotAllowedError') break; await new Promise(r => setTimeout(r, 400)); }
    }
    if (bad) throw Error(bad.name === 'NotAllowedError' ? 'The game needs your camera. In Safari tap the page menu next to the address, open Website Settings, set Camera to Allow, then try again.' : `Could not start the camera (${bad.name}). Close other apps that use it and try again.`);
    video.srcObject = stream;
  }
  await Promise.race([video.play().catch(() => { }), new Promise(r => setTimeout(r, 2500))]); lockWake();
}
async function lockWake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && net) { lockWake(); unlock(); if (!stream?.active || stream.getTracks().some(t => t.readyState === 'ended')) { stream = null; permissions().catch(e => say(e.message)); } else video.play().catch(() => { }); } });
document.addEventListener('pointerdown', () => { if (net) unlock(); }, true); // sound comes back after a call
const unscope = () => { zoomTo = 1; $('scope').classList.remove('on'); };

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

function resize() {
  const w = innerWidth, h = innerHeight; D = Math.min(devicePixelRatio || 1, [1, 1.5, 2][level]); if (fx.width !== Math.round(w * D) || fx.height !== Math.round(h * D)) { fx.width = Math.round(w * D); fx.height = Math.round(h * D); }
  if (w !== W || h !== H) { const old = goo.width ? goo.cloneNode() : null; if (old) old.getContext('2d').drawImage(goo, 0, 0); W = w; H = h; goo.width = W; goo.height = H; if (old) gg.drawImage(old, 0, 0, W, H); }
  if (screen === 'hud') { lefty(); barY = $('clock').getBoundingClientRect().top + 70; }
}
addEventListener('resize', resize); applyOpts();
for (const b of document.querySelectorAll('.optbtn')) b.onclick = () => { drawOpts(); $('opts').hidden = false; }; $('optdone').onclick = () => $('opts').hidden = true;


/* ---------- levels, hats, missions (saved on this phone) ---------- */
let xp = +store.get('xp') || 0; const lvOf = x => 1 + Math.floor(Math.sqrt(x / 60)), needs = l => 60 * (l - 1) ** 2;
const TITLES = ['Dishwasher', 'Potato peeler', 'Line cook', 'Sous chef', 'Head chef', 'Food legend'], title = l => TITLES[Math.min(5, (l - 1) / 2 | 0)];
const HATS = [['none', 'No hat', 1], ['chefhat', 'Chef', 1], ['party', 'Party', 1], ['bunny', 'Bunny', 1], ['pirate', 'Pirate', 3], ['viking', 'Viking', 5], ['halo', 'Halo', 7]];
let hat = +(store.get('hat') ?? 1); const sendStyle = () => net?.send({ t: 'style', hat, lv: lvOf(xp) });
function drawLevel() { const l = lvOf(xp), a = needs(l), b = needs(l + 1); $('level').replaceChildren(el('b', { textContent: `Level ${l}: ${title(l)}` }), el('div', { className: 'bar' }, el('i', { style: `width:${(xp - a) / (b - a) * 100}%` }))); }
const MISSIONS = [['Land 3 head shots', 3, p => p.heads], ['Land 12 hits', 12, p => p.hits], ['Hit someone 6 metres away', 6, p => p.far | 0], ['Get a perfect block', 1, p => p.parries], ['Dodge 2 throws', 2, p => p.dodges], ['Block 4 throws', 4, p => p.blocks], ['Open 2 supply crates', 2, () => opened], ['Get 3 knockouts', 3, p => p.k], ['Deal 150 damage', 150, p => p.dealt]];
let missions = [], opened = 0; const missionRows = done => missions.map(m => { const v = Math.min(m[1], m[2](mine() || {}) || 0); return el('p', { className: v >= m[1] ? 'done' : '', textContent: done ? `${v >= m[1] ? '✓ ' : ''}${m[0]}${v >= m[1] ? ' +40' : ` (${v} of ${m[1]})`}` : m[0] }); });

/* ---------- party ---------- */
let session = null; // messages from a party you already left are ignored
const hooksFor = me => ({
  message(m) { if (session !== me) return; if (m.t === 'state') onState(m.S); else if (m.t === 'sigs') sigs = m.sigs; else if (m.t === 'ev') onEvent(m); },
  status(t) { if (session !== me) return; if (screen === 'hud') note(t || '', t ? 1e9 : 1); else if (t) $('scanhint').textContent = t; },
  fatal(why) { if (session !== me) return; goHome(); say(why); },
});
async function enter(make, btn) {
  if (busy) return; if (!me.name) { me.name = 'Player ' + (1 + Math.random() * 98 | 0); $('name').value = me.name; }
  $('name').blur(); $('code').blur();
  busy = true; say(''); const t = btn.textContent; btn.textContent = 'Opening…'; btn.disabled = true;
  const hooks = hooksFor(session = {}); try { await permissions(); net = await make(hooks); if (net.ref) onState(structuredClone(net.ref.S)); sendStyle(); if (+store.get('chef')) net.send({ t: 'chef', i: +store.get('chef') }); } catch (e) { net = null; session = null; say(e.message || 'Something went wrong. Try again.'); }
  btn.textContent = t; btn.disabled = false; busy = false;
}
$('create').onclick = () => enter(hooks => hostParty(me, hooks), $('create'));
$('join').onclick = () => { const c = $('code').value; if (c.length !== 4) return say('Type the 4 letter party code.'); enter(hooks => joinParty(c, me, hooks), $('join')); };
$('solo').onclick = async () => { await enter(async hooks => practice(me, hooks), $('solo')); if (net) net.ref.start(); };
function goHome() { drawLevel(); session = null; net?.close(); net = null; S = null; sigs = {}; stream?.getTracks().forEach(t => t.stop()); stream = null; wake?.release?.().catch(() => { }); clearMatch(); show('home'); }
$('leave1').onclick = $('leave2').onclick = goHome;
$('quit').onclick = async () => { if (await ask(net?.ref && !S?.practice ? 'You are the host. Leaving ends the match for everyone.' : 'Leave this match?', 'Leave', 'Keep playing')) goHome(); };

function onState(n) {
  if (busy && !net && !n) return; const old = S; S = n; endAt = now() + n.left;
  if (n.phase === 'lobby') { if (screen !== 'scan') show('lobby'); drawLobby(); }
  if ((n.phase === 'count' || n.phase === 'play') && screen !== 'hud') { clearMatch(); show('hud'); $('modename').textContent = n.practice ? 'Practice' : MODES[n.mode][0]; }
  if (n.phase === 'end' && old?.phase !== 'end') { unscope(); sfx.kill(); drawEnd(); show('end'); }
  if (screen === 'hud') { syncBots(); drawHud(); }
}
function syncBots() { const B = S.players.filter(p => p.bot); if (!B.length && !bots.length) return; bots = bots.filter(b => B.some(p => p.id === b.id)); B.forEach((p, i) => { if (!bots.some(b => b.id === p.id)) bots.push({ id: p.id, yaw: V.yaw + (S.practice ? (i - 1) * .75 : (i % 2 ? 1 : -1) * (.35 + i * .5 + Math.random() * .3)), pitch: .05 * i, s: Math.random() * 9, hurt: 0, big: p.boss ? 2 : 1 }); }); }
let lobKey = '';
function drawLobby() {
  $('road').textContent = !net || net.ref ? '' : net.ms ? `${net.relay ? 'Backup' : 'Direct'} link to the host, ${Math.round(net.ms)} ms${net.relay ? '. Join the same Wi-Fi for a faster one' : ''}` : '';
  const key = JSON.stringify([S.code, S.mode, S.mins, S.hp, S.loot, S.dmg, !!net?.ref, hat, xp, vision.ready, vision.failed, vision.progress * 50 | 0, S.players.map(p => [p.id, p.name, p.col, p.team, p.seen, p.lv, p.chef])]); if (key === lobKey) return; lobKey = key; // rebuilding buttons mid-tap loses the tap
  const host = !!net?.ref, L = S.players; $('lcode').textContent = S.code; qr(S.code);
  $('plist').replaceChildren(...L.map(p => {
    const row = el('div', { className: 'pl', style: '--c:' + colour(p) }, el('i'), el('b', { textContent: p.name }), p.lv ? el('small', { textContent: 'Level ' + p.lv }) : ''), isMe = p.id === me.id;
    if (S.mode === 'team') row.append(el('button', { className: 'team' + (p.team ? ' b' : ''), textContent: TEAMS[p.team], disabled: !host, onclick: () => net.ref.swap(p.id) }));
    if (isMe) row.append(el('small', { textContent: host ? 'You, host' : 'You' }));
    else row.append(el('button', { className: p.seen ? 'ok' : '', textContent: p.seen ? 'Shirt saved' : 'Scan shirt', onclick: () => startScan(p) }));
    return row;
  }));
  const unseen = L.filter(p => !p.seen);
  $('scanhint').textContent = L.length < 2 ? S.mode === 'coop' ? 'You can start alone, or wait for others to join.' : 'Waiting for players. They can scan the code or open the link.' : L.length === 2 ? 'Two players: ready to go. No shirt scan needed.' : unseen.length ? 'Scan each shirt once so the game knows who got hit. Different coloured shirts work best. One person can scan the others; someone else scans them.' : 'All shirts saved. Ready to go.';
  $('hostset').hidden = !host; $('guestset').textContent = host ? '' : `${MODES[S.mode][0]}, ${S.mins} minutes. ${MODES[S.mode][1]} The host starts the match.`; $('guestset').hidden = host; $('start').hidden = !host;
  const my = mine(); $('chefs').replaceChildren(...CHEFS.map((c, i) => seg(c.name, (my?.chef || 0) === i, () => { net?.send({ t: 'chef', i }); store.set('chef', i); }))); $('chefhint').textContent = CHEFS[my?.chef || 0].text;
  $('hats').replaceChildren(...HATS.map((h, i) => { const open = lvOf(xp) >= h[2], b = seg(open ? h[1] : `Level ${h[2]}`, hat === i, () => { if (!open) return; hat = i; store.set('hat', i); sendStyle(); drawLobby(); }); if (i) b.prepend(el('img', { src: URLS[h[0]], alt: '' })); b.classList.toggle('locked', !open); return b; }));
  if (!host) return;
  $('dmgs').replaceChildren(...[[.7, 'Low'], [1, 'Normal'], [1.6, 'High']].map(([v, t]) => seg(t, S.dmg === v, () => net.ref.set('dmg', v))));
  $('hps').replaceChildren(...[[60, 'Low'], [100, 'Normal'], [180, 'High']].map(([v, t]) => seg(t, S.hp === v, () => net.ref.set('hp', v)))); $('loots').replaceChildren(...[[0, 'Off'], [1, 'Normal'], [2, 'Lots']].map(([v, t]) => seg(t, S.loot === v, () => net.ref.set('loot', v))));
  $('modes').replaceChildren(...Object.entries(MODES).map(([k, m]) => seg(m[0], S.mode === k, () => net.ref.set('mode', k)))); $('modehint').textContent = MODES[S.mode][1];
  $('mins').replaceChildren(...[3, 5, 10].map(n => seg(n + ' min', S.mins === n, () => net.ref.set('mins', n))));
  const lop = S.mode === 'team' && new Set(L.map(p => p.team)).size < 2; $('start').disabled = lop || L.length < (S.mode === 'coop' ? 1 : 2) || !vision.ready && !vision.failed; $('start').textContent = vision.failed ? 'Aim did not load. Tap to retry' : vision.ready ? 'Start the fight' : `Loading aim ${Math.round(vision.progress * 100)}%`;
}
const seg = (t, on, onclick) => { const b = el('button', { textContent: t, onclick() { sfx.tap(); onclick(); } }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', on); return b; };
const link = () => location.origin + location.pathname + location.search + '#' + S.code;
let qrFor; function qr(code) {
  if (qrFor === code) return; qrFor = code; const q = qrcode(0, 'M'); q.addData(link()); q.make(); const n = q.getModuleCount(), c = $('qr'), x = c.getContext('2d'), s = Math.floor(c.width / (n + 6)), o = (c.width - n * s) / 2;
  x.fillStyle = '#fff'; x.fillRect(0, 0, 999, 999); x.fillStyle = '#35060f'; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect(o + j * s, o + i * s, s, s);
}
$('share').onclick = async () => { const u = link(); try { if (navigator.share) return await navigator.share({ title: 'Splathouse', text: 'Join my tomato fight. Code ' + S.code, url: u }); await navigator.clipboard.writeText(u); $('share').textContent = 'Link copied'; } catch (e) { if (e.name !== 'AbortError') ask(u, 'Done', null); } setTimeout(() => $('share').textContent = 'Share link', 1800); };
$('start').onclick = async () => { if (vision.failed) { initVision(true, true).then(() => { if (S?.phase === 'lobby') drawLobby(); }); return drawLobby(); } if (S.players.length > 2 && S.players.some(p => !p.seen) && !await ask('Some shirts are not scanned yet, so hits may go to the wrong player.', 'Start anyway', 'Scan first')) return; net?.ref.start(); };
$('again').onclick = () => { if (S.practice) net.ref.start(); else if (net?.ref) net.ref.lobby(); };

/* ---------- shirt scan ---------- */
let scan = null;
function startScan(p) { scan = { id: p.id, n: 0 }; net.send({ t: 'resig', of: p.id }); $('scanname').textContent = 'Scan ' + p.name; $('scanbar').style.width = 0; show('scan'); }
$('scancancel').onclick = () => { scan = null; show('lobby'); if (S) onState(S); };
function scanStep() {
  const o = targets.find(t => t.o.sig && t.t !== scan.last); if (!o) return; scan.last = o.t; net.send({ t: 'sig', of: scan.id, sig: o.o.sig }); scan.n++; $('scanbar').style.width = scan.n / 6 * 100 + '%'; sfx.tick();
  if (scan.n >= 6) { sfx.crate(); scan = null; show('lobby'); drawLobby(); }
}

/* ---------- seeing players ---------- */
let targets = [], lastSee = 0, aim = null; // targets: {o, id, t, kx, ky}
function identify(sig, taken) {
  const c = S.players.filter(p => p.id !== me.id && !p.bot && p.on && !taken.has(p.id)); if (!c.length) return null; if (c.length === 1 && S.players.filter(p => !p.bot).length === 2) return c[0].id;
  let best = null, top = -1; for (const p of c) { const l = sigs[p.id]; const v = l?.length && sig ? Math.max(...l.map(s => likeness(s, sig))) : .3; if (v > top) { top = v; best = p.id; } } return best;
}
async function see() {
  if (!vision.ready || !video.videoWidth || looking()) return; lastSee = now(); const found = await lookOut(video, zoomTo > 1); if (!found) return; const old = targets, taken = new Set();
  targets = found.map(o => {
    const prev = old.find(p => Math.hypot(p.o.sh.x - o.sh.x, p.o.sh.y - o.sh.y) < o.size * 1.2), votes = prev?.votes || {}; for (const k in votes) votes[k] *= .85;
    if (S) { const id = identify(o.sig, taken); if (id) votes[id] = (votes[id] || 0) + 1; } const id = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0] || null; if (id) taken.add(id);
    return { o, votes, id, t: now(), show: prev?.show || { ...o.sh, size: o.size, hx: o.hip.x, hy: o.hip.y } };
  });
  if (!targets.length) targets = old.filter(t => now() - t.t < 300); if (scan && screen === 'scan') scanStep();
}
function pick() { // who is under the crosshair right now
  const c = { x: video.videoWidth / 2, y: video.videoHeight / 2 }; let best = null;
  for (const t of targets) { const z = hitZone(t.o, c, t.o.size * { off: .02, normal: .13, strong: .26 }[opt.aim] + (opt.aim === 'off' ? 0 : 6) / cover().s); if (z && (!best || z === 'head')) best = { t, id: t.id, zone: z }; }
  if (best) return best;
  for (const b of bots) { const p = who(b.id); if (!p?.alive) continue; const q = project(dirOf(b.yaw, b.pitch)); if (q.front) { const r = q.F * .13 * b.big, dx = W / 2 - q.x, dy = H / 2 - q.y; if (Math.hypot(dx, dy) < r) return { bot: b, id: b.id, zone: dy < -r * .2 && Math.abs(dx) < r * .5 ? 'head' : 'body' }; } }
  const th = thingAt(W / 2, H / 2, .13); return th ? { thing: th } : null;
}

/* ---------- weapons ---------- */
let gun = 'tomato', ammo = {}, gold = 0, lastShot = 0, reloading = 0, holding = false, stunned = 0, panUp = false, energy = 1, panLock = false;
let gooOn = false, revive = 0, burnRub = 0, shots = [], incoming = [], decals = [], worlds = [], bits = [], floats = [], drips = [], bots = [], things = [], crateAt = 0, photos = [], items = {}, dodgeAt = 0, soda = 0;
function clearMatch() {
  ammo = { tomato: 8, egg: 3, corn: 2, melon: 1, chilli: 2 }; burnRub = 0; $('taunts').hidden = true; $('clock').classList.remove('frenzy'); gun = 'tomato'; gold = 0; reloading = 0; holding = false; panUp = panLock = false; energy = 1; stunned = 0; shots = []; incoming = []; decals = []; worlds = []; bits = []; floats = []; drips = []; items = { foil: 1, flour: 1 }; dodgeAt = soda = 0; crateAt = now() + 11000; photos = []; hudKey = ''; placeSpots(); zoomTo = 1; targets = [];
  gg.clearRect(0, 0, W, H); $('scope').classList.remove('on'); $('panup').classList.remove('on'); $('down').classList.remove('on'); $('count').replaceChildren(); lastCount = null; $('banner').replaceChildren(); $('feed').replaceChildren(); note('');
  bots = []; gooOn = false; goo.style.display = 'none'; opened = 0; revive = 0; missions = [...MISSIONS].sort(() => Math.random() - .5).filter(m => !(HOLDS() || S?.mode === 'insta') || !['Deal 150 damage', 'Get 3 knockouts'].includes(m[0])).slice(0, 3); if (S) syncBots(); drawSlots(); drawItems();
}
const canAct = () => S?.phase === 'play' && mine()?.alive && !mine().out && screen === 'hud';
const chef = () => CHEFS[mine()?.chef || 0], isRot = () => S.mode === 'rot' && S.rotten === me.id;
function fire() {
  const w = WEAPONS[gun], t = now(), fast = t < soda; if (!canAct() || panUp || t - lastShot < w.rate * (fast ? .6 : 1) || reloading) return; if (t < stunned) return note('Hands slipping!', 400);
  if (ammo[gun] <= 0) { sfx.empty(); lastShot = t; if (gun === 'melon') { note('No melons left. The pantry has more.', 1600); setGun('tomato'); } else reload(); return; }
  lastShot = t; if (!fast) ammo[gun]--; const isGold = gun === 'tomato' && gold > 0; if (isGold) gold--;
  const hit = pick(), s = { skin: isRot() ? 'rotten' : isGold ? 'gold' : gun, gun, gold: isGold, t0: t, f: 0, size: w.size, hit, m: 8, dir: [...V.f], spin: (Math.random() - .5) * 14, side: Math.random() * 40 - 20 }; sfx.throw();
  $('cross').classList.add('kick'); setTimeout(() => $('cross').classList.remove('kick'), 90);
  aimShot(s); if (hit) sendShot(s); else { s.wait = t + 150; see(); } // give the camera one more look before calling it a miss
  shots.push(s); drawSlots(); if (ammo[gun] <= 0 && gun !== 'melon') setTimeout(reload, 250);
}
function aimShot(s) { s.m = s.hit?.t ? s.hit.t.o.m : s.hit?.bot ? 5 : s.hit?.thing ? 4 : 9; s.f = flightOf(s.gun, s.m); }
function sendShot(s) { s.wait = 0; net?.send({ t: 'throw', w: s.gun, to: s.hit?.id || null, zone: s.hit?.zone, gold: s.gold, m: +s.m.toFixed(1), lag: Math.round(net.ms || 0) }); }
function reload() { const w = WEAPONS[gun]; if (reloading || !w.reload || ammo[gun] === w.mag || !canAct()) return; const was = gun; sfx.reload(); const tag = reloading = now(); $('reload').classList.add('down'); setTimeout(() => { if (reloading === tag && gun === was) { ammo[gun] = w.mag; reloading = 0; sfx.ready(); drawSlots(); } $('reload').classList.remove('down'); }, w.reload * (chef().reload || 1)); }
function setGun(k) { if (gun === k) return; gun = k; reloading = 0; sfx.tap(); drawSlots(); }
function setPan(on) { if (on && (!canAct() || panLock || energy < .12)) return; if (on === panUp) return; panUp = on; $('panup').classList.toggle('on', on); $('pan').classList.toggle('down', on); net?.send({ t: 'pan', up: on }); }
let early = 0;
function marker(zone, kill) { zone === 'head' ? sfx.head() : sfx.mark(); const k = $('mark'); k.style.setProperty('--m', kill ? '#ff4a36' : zone === 'head' ? '#ffd61f' : '#fff'); k.classList.remove('go'); void k.offsetWidth; k.classList.add('go'); }
function land(s) { // my throw arrives
  { const p = s.hit?.id && who(s.hit.id); if (p?.alive && !p.pan && !p.flour && !mate(s.hit)) { marker(s.hit.zone); early = now(); } } // show the hit now, the host confirms the damage
  if (s.hit?.thing) { if (things.includes(s.hit.thing)) take(s.hit.thing); return; }
  const splat = getSplat(s.skin), c = juice(s.skin); sfx.splat();
  if (s.hit?.t) { const t = targets.find(x => x.id === s.hit.id) || s.hit.t, o = t.o, ax = o.hip.x - o.sh.x, ay = o.hip.y - o.sh.y, L2 = ax * ax + ay * ay || 1, px = video.videoWidth / 2 - o.sh.x, py = video.videoHeight / 2 - o.sh.y;
    // remember the spot relative to the torso, so it moves with them
    decals.push({ t0: now(), img: splat, id: t.id, tgt: t, u: clamp((px * ax + py * ay) / L2, -1, 2.4), v: clamp((py * ax - px * ay) / L2, -.8, .8), k: s.size * (s.hit.zone === 'head' ? .85 : 1.05) }); if (t.id) snap(t.id, s.skin); }
  else if (s.hit?.bot) { const b = s.hit.bot; b.hurt = now(); b.splat = splat; b.splatT = now(); }
  else { worlds.push({ t0: now(), img: splat, dir: s.dir, k: s.size * .55 }); if (worlds.length > 14) worlds.shift(); }
  const p = s.hit && !s.hit.t || !s.hit ? project(s.hit?.bot ? dirOf(s.hit.bot.yaw, s.hit.bot.pitch) : s.dir) : { x: W / 2, y: H / 2 }; burst(p.x, p.y, c, 16 * s.size, clamp(3 / s.m, .35, 1));
}
function burst(x, y, c, n, k = 1) { if (!level) n = n >> 1; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = (80 + Math.random() * 380) * k; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, r: (2 + Math.random() * 7) * k, c: c[1 + Math.random() * 2 | 0], t: .5 + Math.random() * .4 }); } if (bits.length > 160) bits.splice(0, bits.length - 160); }
function snap(id, skin) { // a keepsake of the hit, kept on this phone only
  if (photos.length >= 8 || Math.random() < .3 && photos.length > 2) return; const c = document.createElement('canvas'); c.width = 380; c.height = 284; const x = c.getContext('2d'), vw = video.videoWidth, vh = video.videoHeight, w = Math.min(vw, vh * 4 / 3) * .8, h = w * 3 / 4; x.drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, 380, 284); x.drawImage(getSplat(skin), 100, 52, 180, 180); photos.push({ c, name: who(id)?.name || '' });
}

/* ---------- supply crates and kitchen spots ---------- */
// Spots stay in fixed directions around you. Crates drop at random. Hold the crosshair on one, tap it, or hit it.
const SPOTS = { fridge: ['Fridge', 20], pantry: ['Pantry', 18], stove: ['Stove', 25] }, HOLDS = () => S?.mode === 'rot' || S?.mode === 'king';
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
function placeSpots() {
  things = []; if (!S?.loot && S?.loot !== undefined) return; const y = V.yaw + (S?.practice ? Math.PI / 2 : 0);
  things = [['fridge', 1.05], ['pantry', -1.05], ['stove', Math.PI]].map(([kind, d]) => ({ kind, yaw: y + d, pitch: -.1, t0: now(), g: 0, ready: 0 }));
}
function thingAt(x, y, r) { let best = null, bd = 1e9; for (const t of things) { if (now() < t.ready) continue; const q = project(dirOf(t.yaw, t.pitch)), d = Math.hypot(x - q.x, y - q.y); if (q.front && d < Math.max(q.F * r, 44) && d < bd) { bd = d; best = t; } } return best; }
function dropCrate() {
  // Without motion access you cannot turn to find it, so it drops in front of you.
  const side = Math.random() < .5 ? -1 : 1, t = { kind: 'crate', yaw: V.yaw + side * (gyro ? .7 + Math.random() * 1.5 : .18), pitch: gyro ? .22 + Math.random() * .2 : V.pitch + .12, t0: now(), g: 0, ready: 0 };
  things.push(t); sfx.ready(); note(gyro ? `Supply crate on your ${side > 0 ? 'right' : 'left'}. Hold your aim on it` : 'Supply crate! Tap it to open', 2600);
}
function take(t) {
  const p = mine(); if (!p || !canAct()) return; t.g = 0;
  if (t.kind === 'fridge') { if (HOLDS()) items.flour++; else if (p.hp >= p.max) { t.ready = now() + 1500; return note('Health is already full', 1200); } else net.send({ t: 'heal', n: 40 }); banner(HOLDS() ? '+1 flour bag' : '+40 health', '#b8f27a'); }
  else if (t.kind === 'pantry') { for (const k of GUNS) ammo[k] = Math.max(ammo[k], WEAPONS[k].mag); ammo.melon++; reloading = 0; banner('All food restocked', '#ffe14d'); }
  else if (t.kind === 'stove') { if (HOLDS()) soda = now() + 8000; else net.send({ t: 'charge' }); ammo.chilli = Math.max(ammo.chilli, 2) + 1; banner(HOLDS() ? 'Quick throws for 8 seconds' : 'Storm charged up, +1 chilli', '#ff9a2b'); }
  else { things.splice(things.indexOf(t), 1); openCrate(p); }
  if (t.kind !== 'crate') t.ready = now() + SPOTS[t.kind][1] * 1000; sfx.crate(); burst(W / 2, H / 2, juice('gold'), 18); drawSlots(); drawItems();
}
function openCrate(p) {
  opened++;
  const L = [['melon', '+2 melons', () => ammo.melon += 2], ['corn', '+3 corn: hits at any distance', () => ammo.corn += 3], ['gold', '5 golden tomatoes: double damage', () => gold += 5], ['foil', '+1 foil shield', () => items.foil++], ['flour', '+1 flour bag', () => items.flour++], ['soda', 'Soda rush: fast throws, free ammo', () => soda = now() + 8000]].filter(l => !(HOLDS() || S.mode === 'insta') || !['gold', 'foil'].includes(l[0]));
  if (p.hp < p.max * .8 && !HOLDS()) L.push(...Array(p.hp < p.max * .5 ? 4 : 1).fill(['fridge', '+60 health', () => net.send({ t: 'heal', n: 60 })])); const [k, text, go] = L[Math.random() * L.length | 0]; go(); banner(text, '#ffe14d'); gift = { k, t0: now() };
}
let gift = null, e0 = -1;

/* ---------- defences ---------- */
function drawItems() { for (const k of ['foil', 'flour']) { $(k).querySelector('b').textContent = items[k] || 0; $(k).classList.toggle('none', !items[k]); } }
function useItem(k) { if (!canAct()) return; if (!items[k]) return note(k === 'foil' ? 'No foil left. Find a crate' : 'No flour left. Find a crate', 1200); if (mine()[k]) return; items[k]--; net.send({ t: k }); k === 'foil' ? sfx.foil() : sfx.puff(); drawItems(); }
function dodge() { const cd = 5000 * (chef().dodge || 1); if (!canAct() || now() - dodgeAt < cd) return; dodgeAt = now(); net.send({ t: 'dodge' }); sfx.dodge(); const h = $('hud'), b = $('dodge'); h.classList.remove('slide'); void h.offsetWidth; h.classList.add('slide'); b.style.setProperty('--cd', cd + 'ms'); b.classList.remove('cool'); void b.offsetWidth; b.classList.add('cool'); }

/* ---------- events from the referee ---------- */
function onEvent(m) {
  if (!S || screen !== 'hud') return; const a = who(m.from), b = who(m.to), toMe = m.to === me.id, byMe = m.from === me.id;
  if (m.e === 'throw' && toMe) { for (let i = 0; i < (m.n || 1); i++) incoming.push({ skin: m.w, t0: now(), f: m.f, x: W / 2 + (Math.random() - .5) * W * .5, y: H * .42 + (Math.random() - .5) * H * .3, spin: Math.random() * 10 - 5, size: WEAPONS[m.w]?.size || 1 }); hiss(); }
  if (m.e === 'block') { if (toMe) { sfx.clang(); $('panup').classList.remove('bang'); void $('panup').offsetWidth; $('panup').classList.add('bang'); burst(W / 2, H / 2, juice(m.w), 24); banner('Blocked!', '#ffe14d'); } if (byMe) { sfx.clang(); float('Blocked', '#fff'); } }
  if (m.e === 'dodged') { if (toMe) { banner('Dodged!', '#8fd6ff'); incoming = []; } if (byMe) float('Dodged', '#8fd6ff'); }
  if (m.e === 'cloud') { if (toMe) float('Missed you', '#fff'); if (byMe) float('Lost in the flour', '#fff'); }
  if (m.e === 'parry') { if (toMe) { sfx.clang(); banner('Perfect block! Sent it back', '#ffe14d'); speak('Perfect block!'); burst(W / 2, H / 2, juice('gold'), 24); } if (byMe) { sfx.clang(); banner('It is coming back!', '#ff9a2b'); } }
  if (m.e === 'foil' && byMe) banner('Foil on: soaks up 50 damage', '#dfe6f2');
  if (m.e === 'flour' && byMe) banner('Flour cloud: throws miss you for 5 seconds', '#fff');
  if (m.e === 'friend' && byMe) float('Team mate!', '#fff');
  if (m.e === 'storm') { sfx.storm(); banner(byMe ? 'Tomato storm!' : a.name + ' called a storm. Block!', '#ffe14d'); speak('Tomato storm!'); }
  if (m.e === 'frenzy') { $('clock').classList.add('frenzy'); banner('Final 30 seconds: extra damage', '#ff9a2b'); speak('Final thirty seconds. Extra damage!'); sfx.go(); }
  if (m.e === 'taunt') { sfx.honk(); banner((byMe ? 'You' : a.name) + ': ' + (TAUNTS[m.i] || TAUNTS[0]), light(a)); if (!byMe) speak(TAUNTS[m.i] || ''); }
  if (m.e === 'burn') { if (toMe) { sfx.sizzle(); burst(W * Math.random(), H, juice('chilli'), 10); note('On fire! Shake the phone or rub the screen', 1200); if (m.kill) knocked(a); } if (byMe && !toMe) { float('Burn ' + m.dmg, '#ff9a2b'); if (m.kill) iKnocked(b, m); } if (m.kill) feed(a, b, 'chilli'); }
  if (m.e === 'wave') { banner(m.boss ? `Wave ${m.wave}: the crow king!` : `Wave ${m.wave}`, '#ffe14d'); speak(m.boss ? 'The crow king is here!' : 'Wave ' + m.wave); m.boss ? sfx.storm() : sfx.go(); }
  if (m.e === 'clear') { banner(`Wave ${m.wave} cleared!`, '#b8f27a'); speak('Wave cleared'); sfx.kill(); }
  if (m.e === 'revive') { if (toMe) banner(`${a?.name} got you back up!`, '#b8f27a'); if (byMe) { banner(`You revived ${b?.name}`, '#b8f27a'); sfx.crate(); } }
  if (m.e === 'safe' && byMe) float('Just respawned', '#fff');
  if (m.e === 'hit') {
    if (byMe) { if (m.kill || now() - early > 700) marker(m.zone, m.kill); early = 0; float(m.pass ? S.mode === 'king' ? 'Stolen!' : 'Passed on!' : m.stun ? 'Stunned' : m.dmg ? ({ head: 'Head ', arm: 'Arm ', leg: 'Leg ' }[m.zone] || '') + m.dmg + (m.m >= 5 ? ` from ${Math.round(m.m)} m` : '') : m.foil ? 'Foil ' + m.foil : 'Splat', m.zone === 'head' ? '#ffd61f' : '#fff'); if (m.kill) iKnocked(b, m); }
    if (toMe) { splatMe(m.w); m.kill ? knocked(a) : sfx.hurt(); if (m.w === 'chilli') burnRub = 0; if (m.pass) banner(S.mode === 'king' ? 'You lost the spatula. Get it back!' : "You're rotten! Hit someone", '#dbe86f'); if (m.zone === 'arm') stunned = Math.max(stunned, now() + 700); if (m.zone === 'leg') energy = Math.max(0, energy - .4); if (m.foil) sfx.foil(); if (m.stun) stunned = now() + m.stun; }
    if (byMe && m.pass) banner(S.mode === 'king' ? 'You have the spatula. Run!' : 'Clean again. Run!', '#b8f27a'); if (m.kill || m.pass) feed(a, b, m.w);
  }
  if (m.e === 'spawn' && toMe) { wipeGoo(); ammo.tomato = 8; ammo.egg = 3; ammo.corn = Math.max(2, ammo.corn); ammo.chilli = 2; items.foil = Math.max(1, items.foil); drawItems(); drawSlots(); banner('Back in!', '#fff'); sfx.go(); }
}
function knocked(a) { sfx.dead(); setPan(false); unscope(); $('downs').textContent = `${a?.name || 'Someone'} got you. ${S.mode === 'coop' || S.mode === 'team' ? 'A team mate can aim at you to get you up.' : 'Wipe yourself down.'}`; downUntil = now() + (S.mode === 'coop' ? 15000 : 5000); }
function iKnocked(b, m) { sfx.kill(); const t = m.bounty ? 'Crown down! Double points' : m.streak === 2 ? 'Double splat!' : m.streak === 3 ? 'Triple splat!' : m.streak > 3 ? 'Unstoppable!' : 'Knocked out ' + b.name; banner(t, m.bounty ? '#ffe14d' : '#fff'); speak(t); }
function douse() { if (!mine()?.burn) return; net.send({ t: 'douse' }); burnRub = 0; sfx.sizzle(); note('Fire out', 900); }
const hiss = () => sfx.throw(); let downUntil = 0;
function feed(a, b, w) { const f = el('div', { className: 'fd' }, el('span', { textContent: a?.name || '?', style: 'color:' + light(a) }), el('img', { src: URLS[w] || URLS.tomato, alt: 'hit' }), el('span', { textContent: b?.name || '?', style: 'color:' + light(b) })); $('feed').append(f); while ($('feed').children.length > 3) $('feed').firstChild.remove(); setTimeout(() => f.remove(), 5000); }
const light = p => ['#ff9a8f', '#ffc566', '#9be39d', '#a9c3ff', '#dcaaff'][p?.col ?? 0];
function banner(t, c) { $('banner').replaceChildren(el('span', { textContent: t, style: 'color:' + c })); }
let noteT; function note(t, ms = 1400) { $('note').textContent = t; clearTimeout(noteT); if (t && ms < 1e8) noteT = setTimeout(() => $('note').textContent = '', ms); }
function float(t, c) { floats.push({ t, c, t0: now(), x: W / 2 + 40 + Math.random() * 20, y: H / 2 - 30 }); }
function wipeGoo() { gg.clearRect(0, 0, W, H); drips = []; gooOn = false; goo.style.display = 'none'; }
function splatMe(w) {
  const big = Math.min(W, H) * (w === 'melon' ? 1.5 : w === 'egg' ? 1.25 : .9), n = w === 'egg' ? 2 : 1; sfx.splat(); gooAt = now(); if (!gooOn) { gooOn = true; goo.style.display = ''; }
  for (let i = 0; i < n; i++) { const s = big * (.85 + Math.random() * .3), x = W * (.3 + Math.random() * .4), y = H * (.28 + Math.random() * .4); gg.save(); gg.translate(x, y); gg.rotate(Math.random() * 6); gg.drawImage(getSplat(w, true), -s / 2, -s / 2, s, s); gg.restore(); const c = juice(w); for (let j = 0; j < 7; j++) drips.push({ x: x + (Math.random() - .5) * s * .6, y: y + Math.random() * s * .2, r: 3 + Math.random() * 8, v: 30 + Math.random() * 90, end: y + s * (.35 + Math.random() * .5), c: c[Math.random() < .5 ? 0 : 1] }); }
  burst(W / 2, H / 2, juice(w), 26); $('hud').classList.remove('shake'); void $('hud').offsetWidth; $('hud').classList.add('shake'); if (!store.get('wiped')) note('Rub the screen to wipe it clean', 3500);
}

/* ---------- controls ---------- */
function hold(id, down, up) {
  const b = $(id); let pid = null; b.addEventListener('pointerdown', e => { e.preventDefault(); if (pid !== null) return; pid = e.pointerId; try { b.setPointerCapture(pid); } catch { } b.classList.add('down'); down(); });
  const end = e => { if (e.pointerId !== pid) return; pid = null; b.classList.remove('down'); up?.(); }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
}
for (const f of ['fire', 'fire2']) hold(f, () => { holding = true; fire(); }, () => holding = false);
hold('pan', () => setPan(true), () => setPan(false)); hold('reload', reload); hold('foil', () => useItem('foil')); hold('flour', () => useItem('flour')); hold('dodge', dodge); hold('scope', () => { zoomTo = zoomTo > 1 ? 1 : chef().scope || 2.2; $('scope').classList.toggle('on', zoomTo > 1); setTimeout(() => $('scope').classList.toggle('on', zoomTo > 1)); sfx.tap(); });
hold('storm', () => { if (!canAct()) return; const u = mine().ult; if (u >= 100) net.send({ t: 'storm' }); else note(`Storm is ${Math.round(u)}% charged. Land hits to fill it.`, 1500); });
$('taunt').onclick = () => { $('taunts').hidden = !$('taunts').hidden; };
TAUNTS.forEach((t, i) => $('taunts').append(el('button', { textContent: t, onclick() { net?.send({ t: 'taunt', i }); $('taunts').hidden = true; } })));
const slotEl = GUNS.map(k => { const b = el('button', { className: 'slot', ariaLabel: WEAPONS[k].name }, el('img', { alt: '' }), el('span')); b.addEventListener('pointerdown', e => { e.preventDefault(); setGun(k); }); $('slots').append(b); return b; });
const setIf = (o, k, v) => { if (o[k] !== v) o[k] = v; };
function drawSlots() { // keep the same buttons and change only what differs
  GUNS.forEach((k, i) => { const b = slotEl[i]; setIf(b, 'className', 'slot' + (gun === k ? ' on' : '') + (ammo[k] ? '' : ' no')); setIf(b.firstChild, 'src', URLS[k === 'tomato' && gold ? 'gold' : k]); setIf(b.lastChild, 'textContent', String(ammo[k])); });
  const u = URLS[gun === 'tomato' && gold ? 'gold' : gun]; for (const f of ['fire', 'fire2']) setIf($(f).firstElementChild, 'src', u);
}
const rubs = new Map(); let wiped = 0;
$('hud').addEventListener('pointerdown', e => { if (e.target !== $('hud')) return; const t = canAct() && thingAt(e.clientX, e.clientY, .16); if (t) return take(t); rubs.set(e.pointerId, [e.clientX, e.clientY]); });
$('hud').addEventListener('pointermove', e => {
  const p = rubs.get(e.pointerId); if (!p) return; const x = e.clientX, y = e.clientY; if (!gyro) look(-(x - p[0]) / focal(), (y - p[1]) / focal());
  if (gooOn) { gg.save(); gg.globalCompositeOperation = 'destination-out'; gg.lineCap = 'round'; gg.lineWidth = 64; gg.beginPath(); gg.moveTo(p[0], p[1]); gg.lineTo(x, y); gg.stroke(); gg.restore(); } rubs.set(e.pointerId, [x, y]); const len = Math.hypot(x - p[0], y - p[1]); wiped += len; if (mine()?.burn && (burnRub += len) > 700) douse(); if (wiped > 900) store.set('wiped', 1);
});
for (const n of ['pointerup', 'pointercancel']) $('hud').addEventListener(n, e => rubs.delete(e.pointerId));
$('aimname').addEventListener('pointerdown', e => { // wrong name on the tag: tap to teach the right one
  e.stopPropagation(); if (!aim?.t || S.players.filter(p => !p.bot).length < 3) return; const c = S.players.filter(p => p.id !== me.id && !p.bot), i = c.findIndex(p => p.id === aim.id), n = c[(i + 1) % c.length]; aim.t.votes = { [n.id]: 6 }; aim.t.id = n.id; if (aim.t.o.sig) net.send({ t: 'sig', of: n.id, sig: aim.t.o.sig }); note('Tagged as ' + n.name, 1200);
});
for (const n of ['gesturestart', 'dblclick', 'contextmenu', 'selectstart']) document.addEventListener(n, e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
document.addEventListener('touchmove', e => { if (screen === 'hud' || screen === 'scan') e.preventDefault(); }, { passive: false });
addEventListener('keydown', e => { if (screen !== 'hud' || e.repeat) return; if (e.key === ' ') { holding = true; fire(); } if (e.key === 'r') reload(); if (e.key === 'e') setPan(true); if (e.key === 'q') dodge(); if (e.key === 'f') useItem('foil'); if (e.key === 'c') useItem('flour'); }); addEventListener('keyup', e => { if (e.key === ' ') holding = false; if (e.key === 'e') setPan(false); });
let shake = 0; addEventListener('devicemotion', e => { const a = e.acceleration; if (!a || opt.shake === 'off' || screen !== 'hud') return; const f = Math.hypot(a.x, a.y, a.z); if (f > 13 && incoming.length) return dodge(); if (f > 26 && now() - shake > 1500) { shake = now(); if (screen === 'hud') mine()?.burn ? douse() : reload(); } });

/* ---------- HUD ---------- */
const teamK = t => S.players.filter(p => p.team === t).reduce((n, p) => n + p.k, 0);
const cmp = (a, b) => (HOLDS() || S.mode === 'last') && b.on - a.on || (S.mode === 'team' ? teamK(b.team) - teamK(a.team) || a.team - b.team || b.k - a.k : S.mode === 'rot' ? a.rot - b.rot : S.mode === 'king' ? b.rot - a.rot : S.mode === 'last' ? b.lives - a.lives || b.k - a.k : b.k - a.k || b.dealt - a.dealt || a.d - b.d), rank = l => [...l].sort(cmp);
const pts = p => HOLDS() ? Math.round(p.rot) + 's' : S.mode === 'last' ? '♥'.repeat(Math.max(0, p.lives)) || 'Out' : p.k;
let hudKey = '';
function drawHud() {
  const p = mine(); if (!p) return; const key = JSON.stringify([S.wave, S.players.map(q => [q.alive, q.on, q.hp, q.k, q.lives, q.team, q.ult | 0, q.burn > 0, q.foil, Math.round(q.rot)]), S.rotten, S.crown, S.phase]); if (key === hudKey) return; hudKey = key; // redraw only on change
  $('score').replaceChildren(...rank(S.mode === 'coop' ? S.players.filter(q => !q.bot) : S.players).map(q => el('div', { className: `sc${q.alive && q.on ? '' : ' dead'}${q.id === me.id ? ' me' : ''}${S.rotten === q.id ? S.mode === 'king' ? ' king' : ' rot' : ''}`, style: '--c:' + (S.mode === 'team' ? ['#f5301f', '#ffc21a'][q.team] : colour(q)) }, el('i'), el('span', { textContent: (S.crown === q.id ? '♛ ' : '') + q.name }), el('b', { textContent: pts(q) }))));
  if (S.mode === 'coop' && S.phase === 'play' && S.wave) $('modename').textContent = `Wave ${S.wave}, crows left: ${S.players.filter(q => q.bot && q.alive).length}`;
  if (S.mode === 'team' && S.phase === 'play') $('modename').textContent = `Ketchup ${teamK(0)}, Mustard ${teamK(1)}`;
  if ($('storm').hidden !== HOLDS()) { $('storm').hidden = HOLDS(); lefty(); } $('foilbar').style.transform = `scaleX(${p.foil / 50})`; $('storm').classList.toggle('full', p.ult >= 100); $('storm').style.setProperty('--u', 289 * (1 - p.ult / 100)); $('fireglow').classList.toggle('on', p.burn > 0 && p.alive);
  $('hpbar').style.transform = $('hpghost').style.transform = `scaleX(${p.hp / p.max})`; $('hpbar').classList.toggle('low', p.hp <= p.max * .35); $('hpnum').textContent = S.mode === 'king' ? S.rotten === me.id ? 'You hold the spatula' : 'Chase the spatula' : S.mode === 'insta' ? 'One hit' : S.mode === 'rot' ? S.rotten === me.id ? "You're rotten" : 'Clean' : p.hp;
}
let lastCount;
function clock() {
  const left = Math.max(0, endAt - now()); if (S.phase === 'count') { $('time').textContent = ''; const n = Math.ceil(left / 1000) - 1, t = n > 0 ? String(n) : 'Go!'; if (t !== lastCount && left < 4100) { lastCount = t; $('count').replaceChildren(el('span', { textContent: t })); n > 0 ? sfx.tick() : sfx.go(); if (n === 3) $('missions').replaceChildren(el('b', { textContent: 'Missions' }), ...missionRows()); if (n <= 0) setTimeout(() => $('missions').replaceChildren(), 2500); if (S.practice && n === 2) note(gyro ? 'Turn around to find the crows' : 'Drag the screen to look around', 4000); } }
  else { const s = Math.ceil(left / 1000), t = `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`; if ($('time').textContent !== t) { $('time').textContent = t; $('clock').classList.toggle('hurry', s <= 10); if (s <= 5 && s > 0) sfx.tick(); if (lastCount) { lastCount = null; setTimeout(() => $('count').replaceChildren(), 700); } } }
  const p = mine(), dead = S.phase === 'play' && p && !p.alive; $('down').classList.toggle('on', !!dead); if (dead) { $('downt').textContent = p.out ? "You're out" : String(Math.max(1, Math.ceil((downUntil - now()) / 1000))); if (p.out) $('downs').textContent = 'Keep watching. The last one clean wins.'; holding = false; }
}

/* ---------- draw loop ---------- */
let prevT = now(), prevAim = '', slow = 0, count = 0, paceT = now();
function pace(t) { // auto graphics: if frames run slow for two seconds, step down
  if (screen !== 'hud' || document.hidden) { paceT = t; count = 0; return; } count++; if (t - paceT < 2000) return; const ms = (t - paceT) / count; window.__fps = Math.round(1000 / ms); paceT = t; count = 0;
  if (opt.gfx === 'auto' && ms > 23 && level > 0) { if (++slow > 1) { level--; slow = 0; resize(); } } else slow = 0;
}
const mate = a => { const p = who(a.id); return !!p && !p.bot && (S.mode === 'coop' || S.mode === 'team' && p.team === mine()?.team); };
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (t - prevT) / 1000); prevT = t; if (screen !== 'hud' && screen !== 'scan') return;
  zoom += (zoomTo - zoom) * Math.min(1, dt * 14); const z = `scale(${zoom.toFixed(3)})`; if (video.style.transform !== z) video.style.transform = z;
  pace(t); if (now() - lastSee > Math.max(level ? 80 : 130, vision.ms * (vision.where.startsWith('worker') ? 1.3 : 2.4))) see();
  g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); const c = cover();
  for (const q of targets) { const k = Math.min(1, dt * 16), s = q.show, o = q.o; s.x += (o.sh.x - s.x) * k; s.y += (o.sh.y - s.y) * k; s.hx += (o.hip.x - s.hx) * k; s.hy += (o.hip.y - s.hy) * k; s.size += (o.size - s.size) * k; drawTag(q, c); }
  if (screen === 'scan') return; if (!S) return; clock();
  aim = canAct() ? pick() : null; const key = aim ? aim.thing ? aim.thing.kind : aim.id + aim.zone + (aim.t ? Math.round(aim.t.o.m) : '') + who(aim.id)?.alive : ''; if (key !== prevAim) { prevAim = key; $('cross').classList.toggle('on', !!aim && !aim.thing && !mate(aim)); $('cross').classList.toggle('loot', !!aim?.thing); $('cross').classList.toggle('head', aim?.zone === 'head'); $('aimname').textContent = aim?.t && mate(aim) && !who(aim.id).alive ? 'Hold to revive ' + who(aim.id).name : aim ? aim.thing ? aim.thing.kind === 'crate' ? 'Supply crate' : SPOTS[aim.thing.kind][0] : (who(aim.id)?.name || 'Someone') + (mate(aim) ? ' (team mate)' : aim.t ? ` ${Math.round(aim.t.o.m)} m` : '') : ''; $('aimname').classList.toggle('tap', !!aim?.t && S.players.filter(p => !p.bot).length > 2); }
  for (const x of shots) if (x.wait) { const h = pick(); if (h && !h.thing) { x.hit = h; aimShot(x); sendShot(x); } else if (now() > x.wait) sendShot(x); }
  if (aim?.t && mate(aim) && !who(aim.id).alive && !who(aim.id).out && S.mode !== 'last') { revive += dt / 1.5; ring(revive, '#8df07a'); if (revive >= 1) { revive = 0; net.send({ t: 'revive', to: aim.id }); } } else revive = 0;
  if (holding) fire(); if (panUp) { energy -= dt / 2.6; if (energy <= 0) { energy = 0; panLock = true; setPan(false); } } else { energy = Math.min(1, energy + dt / 5); if (energy > .35) panLock = false; } const e1 = Math.round(16 * (1 - energy)) * 18; if (e1 !== e0) { e0 = e1; $('pan').style.setProperty('--e', e1); }
  world(t, dt); splats(t, c); held(t); flights(t); hurtGoo(dt);
  for (const b of bits) { b.t -= dt; b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y, b.r * Math.min(1, b.t * 3 + .2), 0, 7); if (b.t > 0) g.fill(); } bits = bits.filter(b => b.t > 0);
  g.textAlign = 'left'; g.font = '26px Bagel,sans-serif'; g.lineWidth = 5; g.lineJoin = 'round'; for (const f of floats) { const k = (now() - f.t0) / 900; g.globalAlpha = clamp(2 - k * 2, 0, 1); g.strokeStyle = '#35060f'; g.fillStyle = f.c; g.strokeText(f.t, f.x, f.y - k * 50); g.fillText(f.t, f.x, f.y - k * 50); } g.globalAlpha = 1; floats = floats.filter(f => now() - f.t0 < 900);
}
function wear(q, c, p) { // hat follows the head, the leader wears the crown
  const L = q.o.p, a = L[7], b = L[8], name = S.crown === p.id ? 'crown' : HATS[p.hat || 0]?.[0]; if (!name || name === 'none' || L[0].v < .3) return;
  let an = Math.atan2(a.y - b.y, a.x - b.x); if (an > 1.57) an -= 3.142; if (an < -1.57) an += 3.142; const wd = Math.max(Math.hypot(a.x - b.x, a.y - b.y) * 1.25, q.o.size * .55), s = q.show, k = s.hw ? .4 : 1;
  s.ex = (s.ex || 0) + ((a.x + b.x) / 2 - (s.ex || 0)) * k; s.ey = (s.ey || 0) + ((a.y + b.y) / 2 - (s.ey || 0)) * k; s.hw = (s.hw || 0) + (wd - (s.hw || 0)) * k; s.an = (s.an || 0) + (an - (s.an || 0)) * k;
  const w = s.hw * c.s * 1.35; g.save(); g.translate(c.x + s.ex * c.s, c.y + s.ey * c.s); g.rotate(s.an); g.drawImage(IMG[name], -w / 2, -w * 1.3, w, w); g.restore();
}
function drawTag(q, c) {
  const o = q.o, s = q.show, x = c.x + s.x * c.s, y = c.y + s.y * c.s, r = s.size * c.s, h = Math.hypot(s.hx - s.x, s.hy - s.y) * c.s, p = who(q.id); if (S?.practice || !p) { if (screen !== 'scan' && !S?.practice) return; }
  if (p && !p.flour) wear(q, c, p);
  const L = x - r * .95, R = x + r * .95, T = y - r * 1.15, B = y + h + r * .25, k = Math.min(24, r * .4); g.strokeStyle = screen === 'scan' ? '#8df07a' : p ? light(p) : '#fff'; g.lineWidth = 3.5; g.lineCap = 'round'; g.beginPath(); for (const [a, b, i, j] of [[L, T, 1, 1], [R, T, -1, 1], [L, B, 1, -1], [R, B, -1, -1]]) { g.moveTo(a + k * i, b); g.lineTo(a, b); g.lineTo(a, b + k * j); } g.stroke();
  if (screen === 'scan' || !p) return; if (p.flour) { g.fillStyle = '#fffffff0'; for (let i = 0; i < 9; i++) { const a = i * .7 + now() / 900; g.beginPath(); g.arc(x + Math.cos(a) * r * .8, y + h * .3 + Math.sin(a * 1.3) * h * .8, r * .75, 0, 7); g.fill(); } return; } if (p.foil > 0) { g.strokeStyle = '#dfe6f2'; g.lineWidth = 6; g.beginPath(); g.ellipse(x, y + h * .35, r * 1.25, h * .95 + r * .7, 0, 0, 7); g.stroke(); } g.font = '700 15px Rubik,sans-serif'; const n = p.alive ? `${p.name}  ${Math.round(o.m)} m` : p.name + ' (down)', w = Math.max(70, g.measureText(n).width + 20), ty = Math.max(barY + 20, T - 34); g.fillStyle = '#1c0a24c0'; g.beginPath(); g.roundRect(x - w / 2, ty, w, 28, 9); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(n, x, ty + 16); if (!HOLDS()) { g.fillStyle = '#ffffff40'; g.fillRect(x - w / 2 + 8, ty + 21, w - 16, 4); g.fillStyle = p.hp > p.max * .35 ? '#7be06a' : '#ff5a42'; g.fillRect(x - w / 2 + 8, ty + 21, (w - 16) * p.hp / p.max, 4); }
  if (S.rotten === q.id) g.drawImage(S.mode === 'king' ? IMG.spatula : IMG.rotten, x - 18, ty - 40, 36, 36);
}
function world(t, dt) {
  for (const w of worlds) { const q = project(w.dir), a = clamp((9000 - (now() - w.t0)) / 2000, 0, 1); if (!q.front) continue; const s = q.F * .24 * w.k; g.globalAlpha = a; g.drawImage(w.img, q.x - s / 2, q.y - s / 2, s, s); } g.globalAlpha = 1; worlds = worlds.filter(w => now() - w.t0 < 9000);
  for (const b of bots) {
    const p = who(b.id); if (!p) continue; b.s += dt; if (!p.alive) { b.fall = (b.fall || 0) + dt * 1.6; } else { if (b.fall) { b.fall = 0; b.yaw = V.yaw + (Math.random() - .5) * 4; b.splat = null; } b.yaw += Math.cos(b.s * .7) * dt * .22; b.pitch = .05 + Math.sin(b.s * 1.1) * .16; }
    const q = project(dirOf(b.yaw, b.pitch - (b.fall || 0))); if (!q.front) continue; const s = q.F * .3 * b.big, hurt = now() - b.hurt < 160, f = 1 + Math.sin(b.s * 13) * .06; g.save(); g.translate(q.x, q.y); g.rotate(Math.sin(b.s * 2) * .1 + (b.fall || 0) * 2); g.scale(f * (hurt ? 1.15 : 1), 2 - f); g.drawImage(IMG.crow, -s / 2, -s / 2, s, s); if (b.big > 1) g.drawImage(IMG.crown, -s * .2, -s * .74, s * .4, s * .4); if (b.splat && now() - b.splatT < 5000) g.drawImage(b.splat, -s * .3, -s * .15, s * .6, s * .6); g.restore();
    if (p.alive) { g.fillStyle = '#1c0a24b0'; g.fillRect(q.x - s * .3, q.y - s * .62, s * .6, 7); g.fillStyle = p.hp > p.max * .35 ? '#7be06a' : '#ff5a42'; g.fillRect(q.x - s * .3, q.y - s * .62, s * .6 * p.hp / p.max, 7); }
  }
  loot(t, dt);
}
function ring(k, col) { g.lineCap = 'round'; g.lineWidth = 8; g.strokeStyle = '#0007'; g.beginPath(); g.arc(W / 2, H / 2, 34, 0, 7); g.stroke(); g.strokeStyle = col; g.beginPath(); g.arc(W / 2, H / 2, 34, -1.57, -1.57 + Math.min(1, k) * 6.283); g.stroke(); }
function loot(t, dt) {
  const act = canAct(), T = now(); if (act && S.loot && T > crateAt && things.filter(x => x.kind === 'crate').length < (S.loot > 1 ? 3 : 1)) { dropCrate(); crateAt = T + (S.loot > 1 ? 8000 : 18000); }
  things = things.filter(x => x.kind !== 'crate' || T - x.t0 < 40000); const over = act && !(aim && !aim.thing) ? thingAt(W / 2, H / 2, .16) : null;
  for (const x of things) {
    if (x.kind === 'crate') x.pitch = Math.max(gyro ? -.02 : V.pitch - .1, x.pitch - dt * .02); // drifts down, then rests in reach
    const q = project(dirOf(x.yaw, x.pitch)), rest = T < x.ready; if (q.front && q.x > -200 && q.x < W + 200) { const s = q.F * (x.kind === 'crate' ? .25 : .3); g.globalAlpha = rest ? .3 : 1; g.drawImage(IMG[x.kind], q.x - s / 2, q.y - s / 2 + Math.sin(t / 500 + x.yaw) * 4, s, s); g.globalAlpha = 1; if (rest) { g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '24px Bagel,sans-serif'; g.fillText(Math.ceil((x.ready - T) / 1000), q.x, q.y + 8); } }
    if (x === over) { x.g += dt / .55; ring(x.g, '#ffd61f'); if (x.g >= 1) { take(x); break; } } else x.g = Math.max(0, x.g - dt * 2);
  }
  if (gift) { const k = (T - gift.t0) / 1300; if (k >= 1) gift = null; else { const s = 90 * Math.min(1, k * 6); g.globalAlpha = clamp(3 - k * 3, 0, 1); g.drawImage(IMG[gift.k], W / 2 - s / 2, H * .5 - s / 2 - k * 70, s, s); g.globalAlpha = 1; } }
  if (T < soda) { g.drawImage(IMG.soda, W / 2 + 46, H / 2 + 20, 26, 26); }
  if (!act || !things.length) return; // direction bar: middle is straight ahead, the ends mean turn that way
  const w = W > H ? Math.min(300, W * .5) : W * .35, y = barY; g.fillStyle = '#1c0a2499'; g.beginPath(); g.roundRect(W / 2 - w / 2 - 14, y - 13, w + 28, 26, 13); g.fill(); g.fillStyle = '#ffffff90'; g.fillRect(W / 2 - 1, y - 9, 2, 18);
  for (const x of things) { const d = wrapA(x.yaw - V.yaw), k = clamp(d / 1.5, -1, 1), px = W / 2 + k * w / 2, s = x.kind === 'crate' ? 28 : 22; g.globalAlpha = T < x.ready ? .35 : 1; g.drawImage(IMG[x.kind], px - s / 2, y - s / 2, s, s); if (Math.abs(k) === 1) { g.fillStyle = '#ffd61f'; g.beginPath(); g.moveTo(px + k * 21, y); g.lineTo(px + k * 14, y - 6); g.lineTo(px + k * 14, y + 6); g.fill(); } } g.globalAlpha = 1;
}
function splats(t, c) { // pulp stuck to people, following them
  for (const d of decals) { const q = targets.find(x => d.id ? x.id === d.id : x === d.tgt); if (!q) continue; const s = q.show, ax = s.hx - s.x, ay = s.hy - s.y, x = s.x + ax * d.u - ay * d.v, y = s.y + ay * d.u + ax * d.v, k = s.size * c.s * d.k; g.globalAlpha = clamp((7000 - (now() - d.t0)) / 1500, 0, 1); g.drawImage(d.img, c.x + x * c.s - k / 2, c.y + y * c.s - k / 2, k, k); } g.globalAlpha = 1; decals = decals.filter(d => now() - d.t0 < 7000);
}
const handAt = () => W > H ? [W * .66, H + 6] : [W * .62, H - 190];
function held(t) { // the thing in your hand
  if (!canAct() || panUp) return; const w = WEAPONS[gun], since = now() - lastShot, [x, y] = handAt(), up = reloading ? 0 : clamp((since - 110) / 180, 0, 1), s = Math.min(W, H) * .27 * w.size ** .6; if (!ammo[gun] && !reloading || !up) return; const k = isRot() ? 'rotten' : gun === 'tomato' && gold ? 'gold' : gun; g.save(); g.translate(x, y - s * .3 + (1 - up) * s + Math.sin(t / 420) * 4); g.rotate(-.18); g.drawImage(IMG[k], -s / 2, -s / 2, s, s); g.restore();
}
function flights(t) {
  const [hx, hy] = handAt();
  shots = shots.filter(s => { const k = (now() - s.t0) / s.f; if (k >= 1) { land(s); return false; } let q = { x: W / 2, y: H / 2 }; if (s.hit?.bot) q = project(dirOf(s.hit.bot.yaw, s.hit.bot.pitch)); else if (s.hit?.thing) q = project(dirOf(s.hit.thing.yaw, s.hit.thing.pitch)); else if (!s.hit?.t) q = project(s.dir); const e = 1 - (1 - k) ** 1.6, x = hx + (q.x - hx) * e + Math.sin(k * 3.14) * s.side, y = hy + (q.y - hy) * e - Math.sin(k * 3.14) * H * (.05 + s.m * .012), z = Math.min(W, H) * .3 * s.size ** .7 * (1 - e * (1 - clamp(1 / s.m, .06, .4))); g.globalAlpha = .25; for (let i = 1; i < (level ? 4 : 1); i++) { const u = Math.max(0, k - i * .05), v = 1 - (1 - u) ** 1.6; g.drawImage(IMG[s.skin], hx + (q.x - hx) * v + Math.sin(u * 3.14) * s.side - z * .4, hy + (q.y - hy) * v - Math.sin(u * 3.14) * H * (.05 + s.m * .012) - z * .4, z * .8, z * .8); } g.globalAlpha = 1; g.save(); g.translate(x, y); g.rotate(s.spin * k); g.drawImage(IMG[s.skin], -z / 2, -z / 2, z, z); g.restore(); return true; });
  incoming = incoming.filter(s => { const k = (now() - s.t0) / s.f; if (k >= 1) return false; const e = k ** 2.4, z = Math.min(W, H) * (.05 + e * 1.1) * s.size ** .5; g.strokeStyle = `rgba(255,74,54,${.8 * (1 - e)})`; g.lineWidth = 6; g.beginPath(); g.arc(s.x, s.y, z * .5 + 40 * (1 - k), 0, 7); g.stroke(); g.save(); g.translate(s.x, s.y); g.rotate(s.spin * k); g.drawImage(IMG[s.skin], -z / 2, -z / 2, z, z); g.restore(); return true; });
}
let fadeT = 0, gooAt = 0; function hurtGoo(dt) {
  if (!gooOn) return; if (now() - gooAt > 22000) return wipeGoo(); // an empty layer still costs, so it is switched off
  for (const d of drips) { const n = d.y + d.v * dt; gg.strokeStyle = d.c; gg.lineWidth = d.r * 2; gg.lineCap = 'round'; gg.beginPath(); gg.moveTo(d.x, d.y); gg.lineTo(d.x, n); gg.stroke(); d.y = n; d.v *= 1 - dt * .4; } drips = drips.filter(d => d.y < d.end && d.v > 6);
  if ((fadeT += dt) > .5) { fadeT = 0; if (now() - gooAt < 3500) return; gg.save(); gg.globalCompositeOperation = 'destination-out'; gg.fillStyle = 'rgba(0,0,0,.05)'; gg.fillRect(0, 0, W, H); gg.restore(); }
}

/* ---------- results ---------- */
function drawEnd() {
  const coop = S.mode === 'coop', l = rank(coop ? S.players.filter(p => !p.bot) : S.players), w = l[0], host = !!net?.ref; $('modal').hidden = true; const tie = S.mode === 'team' ? teamK(0) === teamK(1) : l[1] && !cmp(l[0], l[1]); $('wintitle').textContent = coop ? S.left > 0 ? `The crows won at wave ${S.wave}` : `You held out for ${S.wave} waves!` : tie ? 'A draw' : S.mode === 'team' ? `Team ${TEAMS[w.team]} wins ${teamK(w.team)} to ${teamK(1 - w.team)}` : w.id === me.id ? 'You win!' : w.name + ' wins';
  const o = l.length > 2 ? [l[1], l[0], l[2]] : [l[0], l[1]].filter(Boolean); $('podium').replaceChildren(...o.map(p => { const r = l.indexOf(p); return el('div', { className: 'pod', style: '--c:' + colour(p) }, el('span', { textContent: p.name }), el('div', { textContent: r + 1, style: `height:${[96, 68, 50][r]}px` })); }));
  speak($('wintitle').textContent);
  const T = el('table'), H0 = el('tr'); ['Player', S.mode === 'rot' ? 'Rotten' : S.mode === 'king' ? 'Held' : 'KOs', 'Downs', 'Hits', 'Aim', 'Longest'].forEach(h => H0.append(el('th', { textContent: h }))); T.append(H0); for (const p of l) { const r = el('tr');[p.name, HOLDS() ? Math.round(p.rot) + 's' : p.k, p.d, p.hits, p.shots ? Math.round(p.hits / p.shots * 100) + '%' : '0%', p.far ? Math.round(p.far) + ' m' : '0 m'].forEach(v => r.append(el('td', { textContent: v }))); T.append(r); } $('table').replaceChildren(T);
  const best = (f, min) => { const s = [...S.players].filter(p => !p.bot).sort((a, b) => f(b) - f(a))[0]; return s && f(s) >= min ? s.name : null; }, A = [];
  const add = (n, t) => n && A.push(el('p', {}, el('b', { textContent: n + ': ' }), t)); add(best(p => p.heads, 2), 'most head shots'); add(best(p => p.blocks, 2), 'best frying pan'); add(best(p => p.parries, 1), 'most throws sent back'); add(best(p => p.dodges, 2), 'quickest feet'); add(best(p => p.shots >= 8 ? p.hits / p.shots : 0, .5), 'sharpest arm'); add(best(p => p.far, 5), 'longest throw'); add(best(p => p.saves, 1), 'best medic'); add(best(p => p.shots, 40), 'biggest mess'); $('awards').replaceChildren(...A);
  const p = mine(), before = lvOf(xp); if (p) { const won = coop ? S.wave * 10 : w.id === me.id ? 50 : 0, got = p.hits * 4 + p.k * 15 + p.heads * 4 + p.parries * 10 + p.saves * 15 + won + missions.filter(m => m[2](p) >= m[1]).length * 40; xp += got; store.set('xp', xp); const l2 = lvOf(xp); $('xpline').replaceChildren(el('b', { textContent: `+${got} points. Level ${l2}: ${title(l2)}` }), ...missionRows(true)); if (l2 > before) { speak('Level up!'); const h = HATS.find(h => h[2] > before && h[2] <= l2); $('xpline').append(el('p', { className: 'done', textContent: h ? `Level up! You unlocked the ${h[1]} hat` : 'Level up!' })); } sendStyle(); }
  for (const p of photos) p.src ||= p.c.toDataURL('image/jpeg', .75);
  $('photos').replaceChildren(...photos.map(p => el('figure', { onclick: () => keep(p) }, el('img', { src: p.src, alt: 'Hit photo' }), el('figcaption', { textContent: p.name })))); $('photos').hidden = !photos.length;
  $('again').hidden = !host; $('again').textContent = S.practice ? 'Play again' : 'Back to party'; $('endhint').textContent = (host ? '' : 'The host can start another round. ') + (photos.length ? 'Tap a hit photo to save or share it. They vanish after the next match.' : '');
}

async function keep(p) { try { const b = await (await fetch(p.src)).blob(), f = new File([b], 'splat.jpg', { type: 'image/jpeg' }); if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] }); else el('a', { href: p.src, download: 'splat.jpg' }).click(); } catch { } }

if (Q.has('test')) window.__t = { get S() { return S; }, get targets() { return targets; }, get aim() { return aim; }, vision, V, look, get bots() { return bots; }, get ammo() { return ammo; }, setCrate() { crateAt = 0; }, get things() { return things; }, get items() { return items; }, get level() { return level; }, get missions() { return missions; }, get gooOn() { return gooOn; }, get net() { return net; }, get photos() { return photos; } };
drawLevel(); bake().then(warmSplats); initVision(Q.has('cpu'), Q.has('noworker')).then(() => { if (S?.phase === 'lobby') drawLobby(); });
setInterval(() => { if (S?.phase === 'lobby' && screen === 'lobby' && !vision.ready) drawLobby(); }, 400);
setInterval(() => { if (!net || net.ref) return; if (screen === 'lobby') drawLobby(); $('ping').textContent = screen === 'hud' && net.ms ? `${net.relay ? 'Backup ' : ''}${Math.round(net.ms)} ms` : ''; }, 2000);
requestAnimationFrame(frame);
