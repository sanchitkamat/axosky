import { URLS, IMG, bake, getSplat, warmSplats, juice } from './art.js?v=9';
import { sfx, unlock, setMute } from './sfx.js?v=9';
import { vision, initVision, look as lookOut, looking, hitZone, likeness } from './vision.js?v=9';
import { hostParty, joinParty, practice, WEAPONS, CHEFS, flightOf } from './net.js?v=9';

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
  hand: ['Throw with', 'right', { right: 'Right hand', left: 'Left hand' }], sound: ['Sounds', 'on', { on: 'On', off: 'Off' }], voice: ['Announcer', 'off', { on: 'On', off: 'Off' }], shake: ['Move to dodge or reload', 'on', { on: 'On', off: 'Off' }],
};
const opt = {}; for (const k in OPT) opt[k] = OPT[k][2][store.get('o-' + k)] ? store.get('o-' + k) : OPT[k][1];
const TIER = [{ d: 1, hd: false, gap: 170 }, { d: 1.25, hd: true, gap: 120 }, { d: 2, hd: true, gap: 90 }];
let level = store.get('slowphone') === new Date().toDateString() ? 0 : 1; // 0 fast, 1 balanced, 2 sharp. Auto steps down when frames run slow, and remembers it for the day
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
function show(s) { screen = s; document.body.dataset.screen = s; if (s === 'hud') { lefty(); barY = $('clock').getBoundingClientRect().top + 70; } setAim(); }
let barY = 74;
let sayT; function say(t) { $('msg').textContent = t || ''; clearTimeout(sayT); if (t) sayT = setTimeout(() => $('msg').textContent = '', 12000); }
// If anything breaks, show it, so nobody is left with a dead screen.
addEventListener('error', e => { if (e.message) say('Problem: ' + e.message); }); addEventListener('unhandledrejection', e => { const m = e.reason?.message; if (m && e.reason.name !== 'AbortError') say('Problem: ' + m); });
function ask(text, yes, no = 'Cancel') {
  return new Promise(r => { $('mtext').textContent = text; $('myes').textContent = yes; $('mno').textContent = no; $('mno').hidden = !no; $('modal').hidden = false; $('myes').onclick = () => { $('modal').hidden = true; r(true); }; $('mno').onclick = () => { $('modal').hidden = true; r(false); }; });
}
$('heroTom').src = URLS.tomato; $('heroPan').src = URLS.shield; $('heroEgg').src = URLS.egg; $('pan').querySelector('img').src = URLS.shieldicon; $('panup').firstChild.src = URLS.shield; for (const k of ['foil', 'flour', 'dodge']) $(k).querySelector('img').src = URLS[k];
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
    const want = [{ facingMode: { ideal: 'environment' }, width: { ideal: TIER[level].hd ? 1920 : 1280 }, height: { ideal: TIER[level].hd ? 1080 : 720 }, frameRate: { ideal: 30 } }, { facingMode: 'environment' }, true]; let bad;
    for (const v of want) { // fall back to plainer requests if the phone refuses the first
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: v }); bad = null; break; } catch (e) { bad = e; if (e.name === 'NotAllowedError') break; await new Promise(r => setTimeout(r, 400)); }
    }
    if (bad) throw Error(bad.name === 'NotAllowedError' ? 'The game needs your camera. In Safari tap the page menu next to the address, open Website Settings, set Camera to Allow, then try again.' : `Could not start the camera (${bad.name}). Close other apps that use it and try again.`);
    video.srcObject = stream; sharpen();
  }
  await Promise.race([video.play().catch(() => { }), new Promise(r => setTimeout(r, 2500))]); lockWake();
}
function sharpen() { // keep the lens focused, and use a smaller picture only when the phone struggles
  const t = stream?.getVideoTracks()[0]; if (!t?.applyConstraints) return; const c = t.getCapabilities?.() || {}, want = { width: { ideal: TIER[level].hd ? 1920 : 1280 }, height: { ideal: TIER[level].hd ? 1080 : 720 }, frameRate: { ideal: 30 } };
  if (c.focusMode?.includes?.('continuous')) want.advanced = [{ focusMode: 'continuous' }]; t.applyConstraints(want).catch(() => { });
}
async function lockWake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && net) { lockWake(); unlock(); if (!stream?.active || stream.getTracks().some(t => t.readyState === 'ended')) { stream = null; permissions().catch(e => say(e.message)); } else video.play().catch(() => { }); } });
document.addEventListener('pointerdown', () => { if (net) unlock(); }, true); // sound comes back after a call
const unscope = () => { zoomTo = 1; $('scope').classList.remove('on'); };

const trail = []; function viewAt(t) { for (let i = trail.length - 1; i >= 0; i--) if (trail[i][0] <= t) return trail[i]; return trail[0] || [0, V.yaw, V.pitch]; }
const V = { r: [1, 0, 0], u: [0, 0, 1], f: [0, 1, 0], yaw: 0, pitch: 0 };
addEventListener('deviceorientation', e => {
  if (e.alpha == null || e.beta == null) return; gyro = true;
  const k = Math.PI / 180, a = e.alpha * k, b = e.beta * k, c = e.gamma * k, cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(c), sG = Math.sin(c);
  const X = [cA * cG - sA * sB * sG, cG * sA + cA * sB * sG, -cB * sG], Y = [-cB * sA, cA * cB, sB], Z = [cG * sA * sB + cA * sG, sA * sG - cA * cG * sB, cB * cG];
  const t = (window.screen.orientation?.angle ?? window.orientation ?? 0) * k, co = Math.cos(t), si = Math.sin(t);
  V.r = X.map((x, i) => co * x - si * Y[i]); V.u = X.map((x, i) => si * x + co * Y[i]); V.f = Z.map(z => -z); V.yaw = Math.atan2(V.f[0], V.f[1]); V.pitch = Math.asin(clamp(V.f[2], -1, 1)); trail.push([now(), V.yaw, V.pitch]); if (trail.length > 60) trail.shift();
});
const LATE = 70; // the camera picture arrives about this much later than the motion sensor
function turned(from) { if (!gyro || !trail.length) return [0, 0]; const a = viewAt(now() - LATE), F = Math.max(video.videoWidth, video.videoHeight) / 1.25; return [clamp(-wrapA(a[1] - from[1]) * Math.cos(a[2]) * F, -600, 600), clamp((a[2] - from[2]) * F, -600, 600)]; }
function look(dy, dp) { // finger look, only when the phone gives no motion data
  V.yaw += dy; V.pitch = clamp(V.pitch + dp, -1.2, 1.2); const y = V.yaw, p = V.pitch;
  V.f = [Math.sin(y) * Math.cos(p), Math.cos(y) * Math.cos(p), Math.sin(p)]; V.r = [Math.cos(y), -Math.sin(y), 0]; V.u = [-Math.sin(y) * Math.sin(p), -Math.cos(y) * Math.sin(p), Math.cos(p)];
} look(0, 0);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], dirOf = (y, p) => [Math.sin(y) * Math.cos(p), Math.cos(y) * Math.cos(p), Math.sin(p)];
let zoom = 1, zoomTo = 1;
const focal = () => Math.max(video.videoWidth, video.videoHeight, 1) * cover().s / 1.25;
// Upright, the thumbs need the lower part of the screen, so the aim point (and the middle of the camera picture) moves up.
let AY = 0, VH = 0;
function setAim() {
  AY = screen === 'hud' && H > W ? clamp((barY + 24 + $('dodge').getBoundingClientRect().top) / 2, H * .36, H * .5) : H / 2; VH = 2 * Math.max(AY, H - AY);
  document.documentElement.style.setProperty('--ay', AY + 'px'); video.style.top = AY - VH / 2 + 'px'; video.style.height = VH + 'px';
}
function cover() { const w = video.videoWidth || W, h = video.videoHeight || H, s = Math.max(W / w, VH / h) * zoom; return { s, x: W / 2 - w * s / 2, y: AY - h * s / 2 }; }
function project(d) { const z = dot(d, V.f), x = dot(d, V.r), y = dot(d, V.u), F = focal(); return { front: z > .08, x: W / 2 + F * x / Math.max(z, .08), y: AY - F * y / Math.max(z, .08), a: Math.atan2(-y, x), F }; }

function resize() {
  const w = innerWidth, h = innerHeight; D = Math.min(devicePixelRatio || 1, TIER[level].d); if (fx.width !== Math.round(w * D) || fx.height !== Math.round(h * D)) { fx.width = Math.round(w * D); fx.height = Math.round(h * D); }
  if (w !== W || h !== H) { const old = goo.width ? goo.cloneNode() : null; if (old) old.getContext('2d').drawImage(goo, 0, 0); W = w; H = h; goo.width = W * .6 | 0; goo.height = H * .6 | 0; gg.setTransform(goo.width / W, 0, 0, goo.height / H, 0, 0); if (old) gg.drawImage(old, 0, 0, W, H); }
  if (screen === 'hud') { lefty(); barY = $('clock').getBoundingClientRect().top + 70; } setAim();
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
let missions = [], opened = 0; const missionRows = done => missions.map(m => { const v = Math.min(m[1], m[2](mine() || {}) || 0); return el('p', { className: v >= m[1] ? 'done' : '', textContent: done ? `${m[0]}${v >= m[1] ? ' +40' : ` (${v} of ${m[1]})`}` : m[0] }); });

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
  if (n.phase === 'end' && old?.phase !== 'end') { camNow(); unscope(); drawEnd(); show('end'); }
  if (screen === 'hud') { syncBots(); drawHud(); }
}
function syncBots() { const B = S.players.filter(p => p.bot); if (!B.length && !bots.length) return; bots = bots.filter(b => B.some(p => p.id === b.id)); B.forEach((p, i) => { if (!bots.some(b => b.id === p.id)) bots.push({ id: p.id, yaw: V.yaw + (S.practice ? (i - 1) * .75 : (i % 2 ? 1 : -1) * (.35 + i * .5 + Math.random() * .3)), pitch: .05 * i, s: Math.random() * 9, hurt: 0, big: p.boss ? 2 : 1 }); }); }
let lobKey = ''; const ICON = { ffa: 'tomato', team: 'shieldicon', coop: 'crow', last: 'crown', king: 'spatula', insta: 'chilli', rot: 'rotten' };
for (const b of $('tabs').children) b.onclick = () => { sfx.tap(); $('lobby').dataset.tab = b.dataset.t; for (const x of $('tabs').children) x.setAttribute('aria-selected', x === b); };
$('foods').replaceChildren(...GUNS.map(k => { const w = WEAPONS[k]; return el('div', { className: 'food' }, el('img', { src: URLS[k], alt: '' }), el('b', { textContent: w.name }), el('span', { textContent: `${w.dmg} damage, ${w.text}` })); }));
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
  $('modes').replaceChildren(...Object.entries(MODES).map(([k, m]) => { const b = seg(m[0], S.mode === k, () => net.ref.set('mode', k)); b.prepend(el('img', { src: URLS[ICON[k]], alt: '' })); return b; })); $('modehint').textContent = MODES[S.mode][1];
  $('mins').replaceChildren(...[3, 5, 10].map(n => seg(n + ' min', S.mins === n, () => net.ref.set('mins', n))));
  const lop = S.mode === 'team' && new Set(L.map(p => p.team)).size < 2; $('start').disabled = lop || L.length < (S.mode === 'coop' ? 1 : 2) || !vision.ready && !vision.failed; $('start').textContent = vision.failed ? 'Aim did not load. Tap to retry' : vision.ready ? 'Start the fight' : `Loading aim ${Math.round(vision.progress * 100)}%`;
}
const seg = (t, on, onclick) => { const b = el('button', { textContent: t, onclick() { sfx.tap(); onclick(); } }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', on); return b; };
const link = () => location.origin + location.pathname + location.search + '#' + S.code;
let qrFor; function qr(code) {
  if (qrFor === code) return; qrFor = code; const q = qrcode(0, 'M'); q.addData(link()); q.make(); const n = q.getModuleCount(), c = $('qr'), x = c.getContext('2d'), s = Math.floor(c.width / (n + 6)), o = (c.width - n * s) / 2;
  x.fillStyle = '#fff'; x.fillRect(0, 0, 999, 999); x.fillStyle = '#16060f'; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect(o + j * s, o + i * s, s, s);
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
let sees = 0;
async function see() {
  if (!vision.ready || !video.videoWidth || looking()) return; lastSee = now(); const from = viewAt(now() - LATE), people = S ? S.players.filter(p => !p.bot).length : 9, colours = screen === 'scan' || people > 2 && (++sees % 3 === 0 || !targets.length || targets.some(t => !t.id)), found = await lookOut(video, zoomTo > 1, colours); if (!found) return; const old = targets, taken = new Set();
  targets = found.map(o => {
    const prev = old.find(p => Math.hypot(p.o.sh.x + p.off[0] - o.sh.x, p.o.sh.y + p.off[1] - o.sh.y) < o.size * 1.4), votes = prev?.votes || {}; if (o.sig) for (const k in votes) votes[k] *= .85;
    if (S && (o.sig || people < 3)) { const id = identify(o.sig, taken); if (id) votes[id] = Math.min(8, (votes[id] || 0) + 1); } const id = Object.keys(votes).sort((a, b) => votes[b] - votes[a])[0] || null; if (id) taken.add(id);
    return { o, votes, id, t: now(), from, off: turned(from), show: prev?.show || { x: o.sh.x, y: o.sh.y, size: o.size, hx: o.hip.x, hy: o.hip.y, pts: o.p.map(p => [p.x, p.y, p.v]) } };
  });
  if (!targets.length) targets = old.filter(t => now() - t.t < 300); if (scan && screen === 'scan') scanStep();
}
function pick() { // who is under the crosshair right now
  const c = { x: video.videoWidth / 2, y: video.videoHeight / 2 }; let best = null;
  for (const t of targets) { const [ox, oy] = turned(t.from), z = hitZone(t.o, { x: c.x - ox, y: c.y - oy }, t.o.size * { off: .02, normal: .13, strong: .26 }[opt.aim] + (opt.aim === 'off' ? 0 : 6) / cover().s); if (z && (!best || z === 'head')) best = { t, id: t.id, zone: z }; }
  if (best) return best;
  for (const b of bots) { const p = who(b.id); if (!p?.alive) continue; const q = project(dirOf(b.yaw, b.pitch)); if (q.front) { const r = q.F * .13 * b.big, dx = W / 2 - q.x, dy = AY - q.y; if (Math.hypot(dx, dy) < r) return { bot: b, id: b.id, zone: dy < -r * .2 && Math.abs(dx) < r * .5 ? 'head' : 'body' }; } }
  const th = thingAt(W / 2, AY, .13); return th ? { thing: th } : null;
}

/* ---------- weapons ---------- */
let gun = 'tomato', ammo = {}, gold = 0, lastShot = 0, loads = {}, holding = false, stunned = 0, panUp = false, energy = 1, panLock = false;
let gooOn = false, revive = 0, burnRub = 0, shots = [], incoming = [], decals = [], worlds = [], bits = [], floats = [], drips = [], bots = [], things = [], crateAt = 0, photos = [], items = {}, dodgeAt = 0, soda = 0;
function clearMatch() {
  ammo = {}; for (const k of GUNS) ammo[k] = WEAPONS[k].mag; loads = {}; wasLoad = -1; burnRub = 0; $('taunts').hidden = true; $('clock').classList.remove('frenzy'); gun = 'tomato'; gold = 0; holding = false; panUp = panLock = false; energy = 1; stunned = 0; shots = []; incoming = []; decals = []; worlds = []; bits = []; floats = []; drips = []; items = { foil: 1, flour: 1 }; dodgeAt = soda = 0; crateAt = now() + 11000; photos = []; hudKey = ''; placeSpots(); zoomTo = 1; targets = [];
  gg.clearRect(0, 0, W, H); $('scope').classList.remove('on'); $('panup').classList.remove('on'); $('down').classList.remove('on'); $('count').replaceChildren(); lastCount = null; $('banner').replaceChildren(); $('feed').replaceChildren(); note('');
  bots = []; gooOn = false; goo.style.display = 'none'; opened = 0; revive = 0; missions = [...MISSIONS].sort(() => Math.random() - .5).filter(m => !(HOLDS() || S?.mode === 'insta') || !['Deal 150 damage', 'Get 3 knockouts'].includes(m[0])).slice(0, 3); if (S) syncBots(); drawSlots(); drawItems(); if (S) sayGun();
}
const canAct = () => S?.phase === 'play' && mine()?.alive && !mine().out && screen === 'hud';
const chef = () => CHEFS[mine()?.chef || 0], isRot = () => S.mode === 'rot' && S.rotten === me.id;
function fire() {
  const w = WEAPONS[gun], t = now(), fast = t < soda; if (!canAct() || panUp || t - lastShot < w.rate * (fast ? .6 : 1)) return; if (t < stunned) return note('Hands slipping!', 400);
  if (ammo[gun] <= 0) { if (t - emptyAt > 500) { emptyAt = t; sfx.empty(); } reload(); return; } delete loads[gun]; // throwing cancels a reload that is not needed yet
  lastShot = t; if (!fast) ammo[gun]--; const isGold = gun === 'tomato' && gold > 0; if (isGold) gold--;
  const hit = pick(), s = { skin: isRot() ? 'rotten' : isGold ? 'gold' : gun, gun, gold: isGold, t0: t, f: 0, size: w.size, hit, m: 8, dir: [...V.f], spin: (Math.random() - .5) * 14, side: Math.random() * 40 - 20 }; sfx.throw(gun);
  $('cross').classList.add('kick'); setTimeout(() => $('cross').classList.remove('kick'), 90);
  aimShot(s); if (hit) sendShot(s); else { s.wait = t + 150; see(); } // give the camera one more look before calling it a miss
  shots.push(s); drawSlots(); if (ammo[gun] <= 0) reload();
}
function aimShot(s) { s.m = s.hit?.t ? s.hit.t.o.m : s.hit?.bot ? 5 : s.hit?.thing ? 4 : 9; s.f = flightOf(s.gun, s.m); }
function sendShot(s) { s.wait = 0; net?.send({ t: 'throw', w: s.gun, to: s.hit?.id || null, zone: s.hit?.zone, gold: s.gold, m: +s.m.toFixed(1), lag: Math.round(net.ms || 0) }); }
// Every food reloads on its own clock, and keeps reloading while you use another one.
let emptyAt = 0, wasLoad = -1;
function reload(k = gun) { const w = WEAPONS[k]; if (loads[k] || ammo[k] >= w.mag || !canAct()) return; loads[k] = { t0: now(), ms: w.reload * (chef().reload || 1) }; if (k === gun) sfx.reload(k); }
function tickLoads() {
  let done = false; for (const k in loads) if (now() - loads[k].t0 >= loads[k].ms) { delete loads[k]; ammo[k] = Math.max(ammo[k], WEAPONS[k].mag); done = true; if (k === gun) sfx.ready(); } if (done) drawSlots();
  GUNS.forEach((k, i) => { const l = loads[k], v = l ? Math.min(20, (now() - l.t0) / l.ms * 20 | 0) : -1, b = slotEl[i]; if (b.v !== v) { b.v = v; b.children[2].style.transform = `scaleY(${v < 0 ? 0 : 1 - v / 20})`; } });
  const l = loads[gun], v = l ? Math.min(20, (now() - l.t0) / l.ms * 20 | 0) : 20; if (v !== wasLoad) { wasLoad = v; $('reload').style.setProperty('--l', 289 * (1 - v / 20)); }
}
let gunT; function sayGun() { const w = WEAPONS[gun]; $('gunname').replaceChildren(el('b', { textContent: w.name }), `${w.dmg} damage, ${w.text}`); $('gunname').classList.add('on'); clearTimeout(gunT); gunT = setTimeout(() => $('gunname').classList.remove('on'), 2200); }
function setGun(k) { if (gun === k) return; gun = k; wasLoad = -1; lastShot = Math.min(lastShot, now() - 120); sfx.tap(); if (!ammo[k]) reload(); drawSlots(); sayGun(); }
const cracks = () => $('panup').style.setProperty('--crack', energy > .6 ? 0 : energy > .3 ? .5 : 1);
function setPan(on) { if (on && (!canAct() || panLock || energy < .12)) return; if (on === panUp) return; panUp = on; $('panup').classList.toggle('on', on); $('pan').classList.toggle('down', on); if (on) { cracks(); sfx.shieldUp(); } else if (energy > 0) sfx.shieldDown(); net?.send({ t: 'pan', up: on }); }
let early = 0;
function marker(zone, kill) { zone === 'head' ? sfx.head() : sfx.mark(); const k = $('mark'); k.style.setProperty('--m', kill ? '#ff4a36' : zone === 'head' ? '#ffd61f' : '#fff'); k.classList.remove('go'); void k.offsetWidth; k.classList.add('go'); }
function land(s) { // my throw arrives
  { const p = s.hit?.id && who(s.hit.id); if (p?.alive && !p.pan && !p.flour && !mate(s.hit)) { marker(s.hit.zone); early = now(); } } // show the hit now, the host confirms the damage
  if (s.hit?.thing) { if (things.includes(s.hit.thing)) take(s.hit.thing); return; }
  const splat = getSplat(s.skin), c = juice(s.skin); sfx.splat(s.skin, { far: s.m > 4 });
  if (s.hit?.t) { const t = targets.find(x => x.id === s.hit.id) || s.hit.t, o = t.o, ax = o.hip.x - o.sh.x, ay = o.hip.y - o.sh.y, L2 = ax * ax + ay * ay || 1, [ox, oy] = turned(t.from), px = video.videoWidth / 2 - ox - o.sh.x, py = video.videoHeight / 2 - oy - o.sh.y;
    // remember the spot relative to the torso, so it moves with them
    decals.push({ t0: now(), img: splat, id: t.id, tgt: t, u: clamp((px * ax + py * ay) / L2, -1, 2.4), v: clamp((py * ax - px * ay) / L2, -.8, .8), k: s.size * (s.hit.zone === 'head' ? .85 : 1.05) }); if (t.id) snap(t.id, s.skin); }
  else if (s.hit?.bot) { const b = s.hit.bot; b.hurt = now(); b.splat = splat; b.splatT = now(); }
  else { worlds.push({ t0: now(), img: splat, dir: s.dir, k: s.size * .55 }); if (worlds.length > 14) worlds.shift(); }
  const p = s.hit && !s.hit.t || !s.hit ? project(s.hit?.bot ? dirOf(s.hit.bot.yaw, s.hit.bot.pitch) : s.dir) : { x: W / 2, y: AY }; burst(p.x, p.y, c, 16 * s.size, clamp(3 / s.m, .35, 1));
}
function burst(x, y, c, n, k = 1) { if (!level) n = n >> 1; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = (80 + Math.random() * 380) * k; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, r: (2 + Math.random() * 7) * k, c: c[1 + Math.random() * 2 | 0], t: .5 + Math.random() * .4 }); } if (bits.length > 160) bits.splice(0, bits.length - 160); }
function snap(id, skin) { // a keepsake of the hit, kept on this phone only
  if (photos.length >= 6 || Math.random() < (level ? .4 : .75) && photos.length > 0) return; const c = document.createElement('canvas'); c.width = 380; c.height = 284; const x = c.getContext('2d'), vw = video.videoWidth, vh = video.videoHeight, w = Math.min(vw, vh * 4 / 3) * .8, h = w * 3 / 4; x.drawImage(video, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, 380, 284); x.drawImage(getSplat(skin), 100, 52, 180, 180); photos.push({ c, name: who(id)?.name || '' });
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
  things.push(t); sfx.drop(); note(gyro ? `Supply crate on your ${side > 0 ? 'right' : 'left'}. Hold your aim on it` : 'Supply crate! Tap it to open', 2600);
}
function take(t) {
  const p = mine(); if (!p || !canAct()) return; t.g = 0;
  if (t.kind === 'fridge') { if (HOLDS()) items.flour++; else if (p.hp >= p.max) { t.ready = now() + 1500; return note('Health is already full', 1200); } else net.send({ t: 'heal', n: 40 }); banner(HOLDS() ? '+1 flour bag' : '+40 health', '#b8f27a'); }
  else if (t.kind === 'pantry') { for (const k of GUNS) ammo[k] = Math.max(ammo[k], WEAPONS[k].mag); ammo.melon++; loads = {}; banner('All food restocked', '#ffe14d'); }
  else if (t.kind === 'stove') { if (HOLDS()) soda = now() + 8000; else net.send({ t: 'charge' }); ammo.chilli = Math.max(ammo.chilli, 2) + 1; banner(HOLDS() ? 'Quick throws for 8 seconds' : 'Storm charged up, +1 chilli', '#ff9a2b'); }
  else { things.splice(things.indexOf(t), 1); openCrate(p); }
  if (t.kind !== 'crate') t.ready = now() + SPOTS[t.kind][1] * 1000; sfx.crate(); burst(W / 2, AY, juice('gold'), 18); drawSlots(); drawItems();
}
function openCrate(p) {
  opened++;
  const L = [['melon', '+2 melons', () => ammo.melon += 2], ['corn', '+3 corn: hits at any distance', () => ammo.corn += 3], ['gold', '5 golden tomatoes: double damage', () => gold += 5], ['foil', '+1 foil armour', () => items.foil++], ['flour', '+1 flour bag', () => items.flour++], ['soda', 'Soda rush: fast throws, free ammo', () => soda = now() + 8000]].filter(l => !(HOLDS() || S.mode === 'insta') || !['gold', 'foil'].includes(l[0]));
  if (p.hp < p.max * .8 && !HOLDS()) L.push(...Array(p.hp < p.max * .5 ? 4 : 1).fill(['fridge', '+60 health', () => net.send({ t: 'heal', n: 60 })])); const [k, text, go] = L[Math.random() * L.length | 0]; go(); banner(text, '#ffe14d'); gift = { k, t0: now() };
}
let gift = null, e0 = -1;

/* ---------- defences ---------- */
function drawItems() { for (const k of ['foil', 'flour']) { $(k).querySelector('b').textContent = items[k] || 0; $(k).classList.toggle('none', !items[k]); } }
function useItem(k) { if (!canAct()) return; if (!items[k]) return note(k === 'foil' ? 'No armour left. Find a crate' : 'No flour left. Find a crate', 1200); if (mine()[k]) return; items[k]--; net.send({ t: k }); k === 'foil' ? sfx.foil() : sfx.puff(); drawItems(); }
function dodge() { const cd = 5000 * (chef().dodge || 1); if (!canAct() || now() - dodgeAt < cd) return; dodgeAt = now(); net.send({ t: 'dodge' }); sfx.dodge(); const b = $('dodge'); slideT = now() + 360; b.style.setProperty('--cd', cd + 'ms'); b.classList.remove('cool'); void b.offsetWidth; b.classList.add('cool'); }

/* ---------- events from the referee ---------- */
function onEvent(m) {
  if (!S || screen !== 'hud') return; const a = who(m.from), b = who(m.to), toMe = m.to === me.id, byMe = m.from === me.id;
  if (m.e === 'throw' && toMe) { for (let i = 0; i < (m.n || 1); i++) incoming.push({ skin: m.w, t0: now(), f: m.f, x: W / 2 + (Math.random() - .5) * W * .5, y: H * .42 + (Math.random() - .5) * H * .3, spin: Math.random() * 10 - 5, size: WEAPONS[m.w]?.size || 1 }); sfx.come(m.w, incoming[incoming.length - 1].x > W / 2 ? .5 : -.5); }
  if (m.e === 'block') { if (toMe) { sfx.block(); $('panup').classList.remove('bang'); void $('panup').offsetWidth; $('panup').classList.add('bang'); burst(W / 2, AY, juice(m.w), 24); banner('Blocked!', '#ffe14d'); } if (byMe) { sfx.block(); float('Blocked', '#fff'); } }
  if (m.e === 'dodged') { if (toMe) { banner('Dodged!', '#8fd6ff'); incoming = []; } if (byMe) float('Dodged', '#8fd6ff'); }
  if (m.e === 'cloud') { if (toMe) float('Missed you', '#fff'); if (byMe) float('Lost in the flour', '#fff'); }
  if (m.e === 'parry') { if (toMe) { sfx.parry(); banner('Perfect block! Sent it back', '#ffe14d'); speak('Perfect block!'); burst(W / 2, AY, juice('gold'), 24); } if (byMe) { sfx.block(); banner('It is coming back!', '#ff9a2b'); } }
  if (m.e === 'foil' && byMe) banner('Armour on: soaks up 50 damage', '#dfe6f2');
  if (m.e === 'flour' && byMe) banner('Flour cloud: throws miss you for 5 seconds', '#fff');
  if (m.e === 'friend' && byMe) float('Team mate!', '#fff');
  if (m.e === 'storm') { sfx.storm(); banner(byMe ? 'Tomato storm!' : a.name + ' called a storm. Block!', '#ffe14d'); speak('Tomato storm!'); }
  if (m.e === 'frenzy') { $('clock').classList.add('frenzy'); banner('Final 30 seconds: extra damage', '#ff9a2b'); speak('Final thirty seconds. Extra damage!'); sfx.go(); }
  if (m.e === 'taunt') { sfx.honk(); banner((byMe ? 'You' : a.name) + ': ' + (TAUNTS[m.i] || TAUNTS[0]), light(a)); if (!byMe) speak(TAUNTS[m.i] || ''); }
  if (m.e === 'burn') { if (toMe) { sfx.sizzle(); burst(W * Math.random(), H, juice('chilli'), 10); note('On fire! Shake the phone or rub the screen', 1200); if (m.kill) knocked(a); } if (byMe && !toMe) { float('Burn ' + m.dmg, '#ff9a2b'); if (m.kill) iKnocked(b, m); } if (m.kill) feed(a, b, 'chilli'); }
  if (m.e === 'wave') { banner(m.boss ? `Wave ${m.wave}: the crow king!` : `Wave ${m.wave}`, '#ffe14d'); speak(m.boss ? 'The crow king is here!' : 'Wave ' + m.wave); sfx.caw(); if (m.boss) sfx.storm(); }
  if (m.e === 'clear') { banner(`Wave ${m.wave} cleared!`, '#b8f27a'); speak('Wave cleared'); sfx.kill(); }
  if (m.e === 'revive') { if (toMe) banner(`${a?.name} got you back up!`, '#b8f27a'); if (byMe) { banner(`You revived ${b?.name}`, '#b8f27a'); sfx.crate(); } }
  if (m.e === 'safe' && byMe) float('Just respawned', '#fff');
  if (m.e === 'hit') {
    if (byMe) { if (m.kill || now() - early > 700) marker(m.zone, m.kill); early = 0; float(m.pass ? S.mode === 'king' ? 'Stolen!' : 'Passed on!' : m.stun ? 'Stunned' : m.dmg ? ({ head: 'Head ', arm: 'Arm ', leg: 'Leg ' }[m.zone] || '') + m.dmg + (m.m >= 5 ? ` from ${Math.round(m.m)} m` : '') : m.foil ? 'Armour ' + m.foil : 'Splat', m.zone === 'head' ? '#ffd61f' : '#fff'); if (m.kill) iKnocked(b, m); }
    if (toMe) { splatMe(m.w); m.kill ? knocked(a) : sfx.hurt(); if (m.w === 'chilli') burnRub = 0; if (m.pass) banner(S.mode === 'king' ? 'You lost the spatula. Get it back!' : "You're rotten! Hit someone", '#dbe86f'); if (m.zone === 'arm') stunned = Math.max(stunned, now() + 700); if (m.zone === 'leg') energy = Math.max(0, energy - .4); if (m.foil) sfx.foil(); if (m.stun) stunned = now() + m.stun; }
    if (byMe && m.pass) banner(S.mode === 'king' ? 'You have the spatula. Run!' : 'Clean again. Run!', '#b8f27a'); if (m.kill || m.pass) feed(a, b, m.w);
  }
  if (m.e === 'spawn' && toMe) { wipeGoo(); loads = {}; for (const k of GUNS) ammo[k] = Math.max(ammo[k], WEAPONS[k].mag); items.foil = Math.max(1, items.foil); drawItems(); drawSlots(); banner('Back in!', '#fff'); sfx.go(); }
}
function knocked(a) { camNow(); sfx.dead(); setPan(false); unscope(); $('downs').textContent = `${a?.name || 'Someone'} got you. ${S.mode === 'coop' || S.mode === 'team' ? 'A team mate can aim at you to get you up.' : 'Wipe yourself down.'}`; downUntil = now() + (S.mode === 'coop' ? 15000 : 5000); }
function iKnocked(b, m) { sfx.kill(m.streak); const t = m.bounty ? 'Crown down! Double points' : m.streak === 2 ? 'Double splat!' : m.streak === 3 ? 'Triple splat!' : m.streak > 3 ? 'Unstoppable!' : 'Knocked out ' + b.name; banner(t, m.bounty ? '#ffe14d' : '#fff'); speak(t); }
function douse() { if (!mine()?.burn) return; net.send({ t: 'douse' }); burnRub = 0; sfx.sizzle(); note('Fire out', 900); }
let downUntil = 0;
function feed(a, b, w) { const f = el('div', { className: 'fd' }, el('span', { textContent: a?.name || '?', style: 'color:' + light(a) }), el('img', { src: URLS[w] || URLS.tomato, alt: 'hit' }), el('span', { textContent: b?.name || '?', style: 'color:' + light(b) })); $('feed').append(f); while ($('feed').children.length > 3) $('feed').firstChild.remove(); setTimeout(() => f.remove(), 5000); }
const light = p => ['#ff9a8f', '#ffc566', '#9be39d', '#a9c3ff', '#dcaaff'][p?.col ?? 0];
function banner(t, c) { $('banner').replaceChildren(el('span', { textContent: t, style: 'color:' + c })); }
let noteT; function note(t, ms = 1400) { $('note').textContent = t; clearTimeout(noteT); if (t && ms < 1e8) noteT = setTimeout(() => $('note').textContent = '', ms); }
function float(t, c) { floats.push({ t, c, t0: now(), x: W / 2 + 40 + Math.random() * 20, y: AY - 30 }); }
function wipeGoo() { gg.clearRect(0, 0, W, H); drips = []; gooOn = false; goo.style.display = 'none'; }
let gooTop = .6; // see-through from the start, gone in about four seconds
function freshGoo(w) { const o = +goo.style.opacity || 0; if (gooOn && o < gooTop - .02) { gg.save(); gg.globalCompositeOperation = 'destination-in'; gg.globalAlpha = clamp(o / gooTop, 0, 1); gg.fillRect(0, 0, W, H); gg.restore(); } gooTop = w === 'egg' ? .7 : .6; goo.style.opacity = gooTop; }
function splatMe(w) {
  const big = Math.min(W, H) * (w === 'melon' ? 1.5 : w === 'egg' ? 1.25 : .9), n = w === 'egg' ? 2 : 1; sfx.splat(w); freshGoo(w); gooAt = now(); if (!gooOn) { gooOn = true; goo.style.display = ''; }
  for (let i = 0; i < n; i++) { const s = big * (.85 + Math.random() * .3), x = W * (.3 + Math.random() * .4), y = H * (.28 + Math.random() * .4); gg.save(); gg.translate(x, y); gg.rotate(Math.random() * 6); gg.drawImage(getSplat(w, true), -s / 2, -s / 2, s, s); gg.restore(); const c = juice(w); for (let j = 0; j < 7; j++) drips.push({ x: x + (Math.random() - .5) * s * .6, y: y + Math.random() * s * .2, r: 3 + Math.random() * 8, v: 30 + Math.random() * 90, end: y + s * (.35 + Math.random() * .5), c: c[Math.random() < .5 ? 0 : 1] }); }
  burst(W / 2, AY, juice(w), 26); shakeT = now() + 260; if (!store.get('wiped')) note('Rub the screen to wipe it clean', 3500);
}

/* ---------- controls ---------- */
function hold(id, down, up) {
  const b = $(id); let pid = null; b.addEventListener('pointerdown', e => { e.preventDefault(); if (pid !== null) return; pid = e.pointerId; try { b.setPointerCapture(pid); } catch { } b.classList.add('down'); down(); });
  const end = e => { if (e.pointerId !== pid) return; pid = null; b.classList.remove('down'); up?.(); }; b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
}
for (const f of ['fire', 'fire2']) hold(f, () => { holding = true; fire(); }, () => holding = false);
hold('pan', () => setPan(true), () => setPan(false)); hold('reload', () => { if (loads[gun]) return; if (ammo[gun] >= WEAPONS[gun].mag) return note(WEAPONS[gun].name + ' is already full', 900); reload(); }); hold('foil', () => useItem('foil')); hold('flour', () => useItem('flour')); hold('dodge', dodge); hold('scope', () => { zoomTo = zoomTo > 1 ? 1 : chef().scope || 2.2; $('scope').classList.toggle('on', zoomTo > 1); setTimeout(() => $('scope').classList.toggle('on', zoomTo > 1)); sfx.tap(); });
hold('storm', () => { if (!canAct()) return; const u = mine().ult; if (u >= 100) net.send({ t: 'storm' }); else note(`Storm is ${Math.round(u)}% charged. Land hits to fill it.`, 1500); });
$('taunt').onclick = () => { $('taunts').hidden = !$('taunts').hidden; };
TAUNTS.forEach((t, i) => $('taunts').append(el('button', { textContent: t, onclick() { net?.send({ t: 'taunt', i }); $('taunts').hidden = true; } })));
const slotEl = GUNS.map(k => { const b = el('button', { className: 'slot', ariaLabel: WEAPONS[k].name }, el('img', { alt: '' }), el('span'), el('i')); b.addEventListener('pointerdown', e => { e.preventDefault(); setGun(k); }); $('slots').append(b); return b; });
const setIf = (o, k, v) => { if (o[k] !== v) o[k] = v; };
function drawSlots() { // keep the same buttons and change only what differs
  GUNS.forEach((k, i) => { const b = slotEl[i]; setIf(b, 'className', 'slot' + (gun === k ? ' on' : '') + (ammo[k] ? '' : ' no')); setIf(b.firstChild, 'src', URLS[k === 'tomato' && gold ? 'gold' : k]); setIf(b.children[1], 'textContent', String(ammo[k])); });
  setIf($('mag'), 'textContent', `${ammo[gun]}/${WEAPONS[gun].mag}`); const u = URLS[gun === 'tomato' && gold ? 'gold' : gun]; for (const f of ['fire', 'fire2']) setIf($(f).firstElementChild, 'src', u);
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
const pts = p => HOLDS() ? Math.round(p.rot) + 's' : S.mode === 'last' ? p.lives > 0 ? p.lives + (p.lives > 1 ? ' lives' : ' life') : 'Out' : p.k;
let hudKey = '';
function drawHud() {
  const p = mine(); if (!p) return; const key = JSON.stringify([S.wave, S.players.map(q => [q.alive, q.on, q.hp, q.k, q.lives, q.team, q.ult | 0, q.burn > 0, q.foil, Math.round(q.rot)]), S.rotten, S.crown, S.phase]); if (key === hudKey) return; hudKey = key; // redraw only on change
  $('score').replaceChildren(...rank(S.mode === 'coop' ? S.players.filter(q => !q.bot) : S.players).map(q => el('div', { className: `sc${q.alive && q.on ? '' : ' dead'}${q.id === me.id ? ' me' : ''}${S.rotten === q.id ? S.mode === 'king' ? ' king' : ' rot' : ''}`, style: '--c:' + (S.mode === 'team' ? ['#f5301f', '#ffc21a'][q.team] : colour(q)) }, el('i'), S.crown === q.id ? el('img', { src: URLS.crown, alt: 'Leader' }) : '', el('span', { textContent: q.name }), el('b', { textContent: pts(q) }))));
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
let heartT = 0, prevT = now(), prevAim = '', slow = 0, count = 0, quick = 0, paceT = now(), capped = 0, shakeT = 0, slideT = 0;
let camLater = false; const camNow = () => { if (camLater) { camLater = false; sharpen(); } }; // changing the camera can freeze the picture, so wait for a quiet moment
function pace(t, gap) { // auto graphics: checks every second and steps down before it feels slow
  if (screen !== 'hud' || document.hidden) { paceT = t; count = quick = 0; return; } count++; if (gap < 25) quick++; if (t - paceT < 1000) return;
  const ms = (t - paceT) / count, half = quick < count * .06 && ms > 31 && ms < 36; window.__fps = Math.round(1000 / ms); paceT = t; count = quick = 0;
  if (half) { if (++capped === 4) note('The phone is holding the game at half speed. Turn off Low Power Mode for smoother play', 6000); return; } capped = 0; // a steady 30 is the battery saver, not the graphics
  if (opt.gfx === 'auto' && level > 0 && ms > 20.5) { slow += ms > 28 ? 2 : 1; if (slow >= 2) { level--; slow = 0; store.set('slowphone', new Date().toDateString()); resize(); camLater = true; } } else slow = Math.max(0, slow - .5);
}
// Look for people often while aiming at someone, less often otherwise. That leaves the graphics chip free to draw.
function gapNow() { const base = TIER[level].gap, busy = vision.ms * (vision.where.startsWith('worker') ? 2 : 3); if (screen === 'scan') return Math.max(110, busy); if (S?.phase === 'play' && !mine()?.alive) return 400; return Math.max(base * (holding || shots.length ? .75 : targets.length ? 1 : 1.15), busy); }
const mate = a => { const p = who(a.id); return !!p && !p.bot && (S.mode === 'coop' || S.mode === 'team' && p.team === mine()?.team); };
function frame(t) {
  requestAnimationFrame(frame); if (t - prevT < 11) return; const gap = t - prevT, dt = Math.min(.05, gap / 1000); prevT = t; if (screen !== 'hud' && screen !== 'scan') return;
  zoom += (zoomTo - zoom) * Math.min(1, dt * 14); if (Math.abs(zoom - zoomTo) < .004) zoom = zoomTo; const kick = shakeT > t ? (shakeT - t) / 260 : 0, slip = slideT > t ? Math.sin((slideT - t) / 360 * 3.14) : 0, z = kick || slip ? `translate(${(Math.sin(t / 14) * 9 * kick - 46 * slip).toFixed(1)}px,${(Math.cos(t / 11) * 6 * kick).toFixed(1)}px) scale(${(zoom * (1 + .03 * kick + .1 * slip)).toFixed(3)})` : zoom === 1 ? '' : `scale(${zoom.toFixed(3)})`; // only the picture shakes; moving every button was costly
  if (video.style.transform !== z) video.style.transform = z;
  pace(t, gap); if (now() - lastSee > gapNow()) see();
  g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); const c = cover();
  for (const q of targets) {
    const k = Math.min(1, dt * 18), s = q.show, o = q.o, n = turned(q.from), jx = n[0] - q.off[0], jy = n[1] - q.off[1]; q.off = n;
    const go = (key, to, j) => { s[key] += j; s[key] += (to - s[key]) * k; }; go('x', o.sh.x + n[0], jx); go('y', o.sh.y + n[1], jy); go('hx', o.hip.x + n[0], jx); go('hy', o.hip.y + n[1], jy); s.size += (o.size - s.size) * k;
    for (const i of [0, 7, 8]) { const a = s.pts[i], b = o.p[i]; a[0] += jx; a[1] += jy; a[0] += (b.x + n[0] - a[0]) * k; a[1] += (b.y + n[1] - a[1]) * k; a[2] = b.v; } drawTag(q, c);
  }
  if (screen === 'scan') return; if (!S) return; clock();
  aim = canAct() ? pick() : null; const key = aim ? aim.thing ? aim.thing.kind : aim.id + aim.zone + (aim.t ? Math.round(aim.t.o.m) : '') + who(aim.id)?.alive : ''; if (key !== prevAim) { prevAim = key; $('cross').classList.toggle('on', !!aim && !aim.thing && !mate(aim)); $('cross').classList.toggle('loot', !!aim?.thing); $('cross').classList.toggle('head', aim?.zone === 'head'); const many = S.players.filter(p => !p.bot).length > 2; $('aimname').textContent = aim?.t && who(aim.id) && !many && !mate(aim) ? '' : aim?.t && mate(aim) && !who(aim.id).alive ? 'Hold to revive ' + who(aim.id).name : aim ? aim.thing ? aim.thing.kind === 'crate' ? 'Supply crate' : SPOTS[aim.thing.kind][0] : (who(aim.id)?.name || 'Someone') + (mate(aim) ? ' (team mate)' : '') : ''; $('aimname').classList.toggle('tap', !!aim?.t && S.players.filter(p => !p.bot).length > 2); }
  for (const x of shots) if (x.wait) { const h = pick(); if (h && !h.thing) { x.hit = h; aimShot(x); sendShot(x); } else if (now() > x.wait) sendShot(x); }
  if (aim?.t && mate(aim) && !who(aim.id).alive && !who(aim.id).out && S.mode !== 'last') { revive += dt / 1.5; ring(revive, '#8df07a'); if (revive >= 1) { revive = 0; net.send({ t: 'revive', to: aim.id }); } } else revive = 0;
  if (holding) fire(); if (panUp) { energy -= dt / 2.6; if (energy <= 0) { energy = 0; panLock = true; setPan(false); sfx.broke(); note('Shield is recharging', 1200); } } else { energy = Math.min(1, energy + dt / 5); if (energy > .35) panLock = false; } const e1 = Math.round(16 * (1 - energy)) * 18; if (e1 !== e0) { e0 = e1; if (panUp) cracks(); $('pan').classList.toggle('flat', panLock); $('pan').style.setProperty('--e', e1); }
  tickLoads(); { const p = mine(); if (p?.alive && !HOLDS() && S.mode !== 'insta' && S.phase === 'play' && p.hp <= p.max * .3 && now() - heartT > 950) { heartT = now(); sfx.heart(); } }
  world(t, dt); splats(t, c); held(t); flights(t); hurtGoo(dt);
  for (const b of bits) { b.t -= dt; b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt; g.fillStyle = b.c; g.beginPath(); g.arc(b.x, b.y, b.r * Math.min(1, b.t * 3 + .2), 0, 7); if (b.t > 0) g.fill(); } bits = bits.filter(b => b.t > 0);
  g.textAlign = 'left'; g.font = '800 30px Saira,sans-serif'; g.lineWidth = 5; g.lineJoin = 'round'; for (const f of floats) { const k = (now() - f.t0) / 900; g.globalAlpha = clamp(2 - k * 2, 0, 1); g.strokeStyle = '#16060f'; g.fillStyle = f.c; g.strokeText(f.t, f.x, f.y - k * 50); g.fillText(f.t, f.x, f.y - k * 50); } g.globalAlpha = 1; floats = floats.filter(f => now() - f.t0 < 900);
}
// Bright outline around the whole body, so people stand out from the room.
// It is drawn once per camera check into a small stamp, then the stamp just follows the person, so frames stay cheap.
const LIMB = [[11, 13], [13, 15], [15, 19], [12, 14], [14, 16], [16, 20], [23, 25], [25, 27], [27, 31], [24, 26], [26, 28], [28, 32]], stamps = [];
function stamp(o, col) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of o.p) if (p.v > .35) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  const pad = o.size * .75; x0 = Math.max(x0 - pad, -pad); y0 = Math.max(y0 - pad * 1.2, -pad); x1 = Math.min(x1 + pad, video.videoWidth + pad); y1 = Math.min(y1 + pad * .6, video.videoHeight + pad); const w = x1 - x0, h = y1 - y0, K = Math.min((level ? 300 : 200) / Math.max(w, h), 1);
  const cv = stamps.length > 3 ? stamps.shift() : document.createElement('canvas'), W2 = Math.ceil(w * K), H2 = Math.ceil(h * K); stamps.push(cv); cv.width = W2; cv.height = H2; const og = cv.getContext('2d'), P = o.p.map(p => [(p.x - x0) * K, (p.y - y0) * K, p.v]), r = o.size * K;
  const hx = (P[7][0] + P[8][0] + P[0][0]) / 3, hy = (P[7][1] + P[8][1] + P[0][1]) / 3, hr = Math.max(Math.hypot(P[7][0] - P[8][0], P[7][1] - P[8][1]) * .72, r * .3), body = new Path2D(), arms = new Path2D();
  body.moveTo(P[11][0], P[11][1]); for (const i of [12, 24, 23]) body.lineTo(P[i][0], P[i][1]); body.closePath(); for (const [a, b] of LIMB) if (P[a][2] > .45 && P[b][2] > .4) { arms.moveTo(P[a][0], P[a][1]); arms.lineTo(P[b][0], P[b][1]); } arms.moveTo(hx, hy); arms.lineTo((P[11][0] + P[12][0]) / 2, (P[11][1] + P[12][1]) / 2);
  og.lineJoin = og.lineCap = 'round'; const paint = e => { og.lineWidth = r * .42 + e * 2; og.stroke(body); og.fill(body); og.lineWidth = r * .38 + e * 2; og.stroke(arms); og.beginPath(); og.ellipse(hx, hy - hr * .18, hr + e, hr * 1.32 + e, 0, 0, 7); og.fill(); };
  const e = clamp(2.4 * K / cover().s, 1.1, 4); og.strokeStyle = og.fillStyle = '#fff'; og.globalAlpha = .5; paint(e * 1.9); og.globalAlpha = 1; og.strokeStyle = og.fillStyle = col; paint(e * 1.2); og.globalCompositeOperation = 'destination-out'; paint(0);
  return { cv, col, o, dx: x0 - o.sh.x, dy: y0 - o.sh.y, w, h, tx: x0 + hx / K - o.sh.x, ty: y0 + (hy - hr * 1.5) / K - o.sh.y };
}
function outline(q, c, col) {
  if (!q.st || q.st.col !== col) q.st = stamp(q.o, col); const t = q.st, s = q.show, k = s.size / q.o.size, x = c.x + s.x * c.s, y = c.y + s.y * c.s, m = k * c.s;
  g.drawImage(t.cv, x + t.dx * m, y + t.dy * m, t.w * m, t.h * m); return [x + t.tx * m, y + t.ty * m];
}
function wear(q, c, p) { // hat follows the head, the leader wears the crown
  const L = q.show.pts, a = L[7], b = L[8], name = S.crown === p.id ? 'crown' : HATS[p.hat || 0]?.[0]; if (!name || name === 'none' || L[0][2] < .3) return 0;
  let an = Math.atan2(a[1] - b[1], a[0] - b[0]); if (an > 1.57) an -= 3.142; if (an < -1.57) an += 3.142; const w = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.25, q.show.size * .55) * c.s * 1.35;
  g.save(); g.translate(c.x + (a[0] + b[0]) / 2 * c.s, c.y + (a[1] + b[1]) / 2 * c.s); g.rotate(an); g.drawImage(IMG[name], -w / 2, -w * 1.3, w, w); g.restore(); return w * .7;
}
// Name tags are drawn when their text changes, not every frame.
const tags = new Map();
function tagFor(p, o, pal) {
  const n = p.alive ? `${p.name}  ${Math.round(o.m)} m` : p.name + '  down', hp = HOLDS() ? -1 : Math.round(p.hp / p.max * 40), key = n + hp + pal + p.col; let t = tags.get(p.id); if (t?.key === key) return t;
  if (!t) tags.set(p.id, t = { cv: document.createElement('canvas') }); const x = t.cv.getContext('2d'), F = '800 17px Saira,Rubik,sans-serif', R = 2; x.font = F; const w = Math.ceil(Math.max(76, x.measureText(n).width + 34)); t.key = key; t.w = w; t.cv.width = w * R; t.cv.height = 28 * R; x.scale(R, R);
  x.fillStyle = '#16060fd0'; x.beginPath(); x.roundRect(0, 0, w, 28, 6); x.fill(); x.fillStyle = colour(p); x.beginPath(); x.arc(13, 12, 5, 0, 7); x.fill(); x.font = F; x.fillStyle = '#fff3e0'; x.fillText(n, 24, 18); if (hp >= 0) { x.fillStyle = '#ffffff33'; x.fillRect(0, 25, w, 3); x.fillStyle = pal ? '#4dffa6' : p.hp > p.max * .35 ? '#ffc94d' : '#ff3b30'; x.fillRect(0, 25, w * hp / 40, 3); } return t;
}
function drawTag(q, c) {
  const o = q.o, s = q.show, x = c.x + s.x * c.s, y = c.y + s.y * c.s, r = s.size * c.s, h = Math.hypot(s.hx - s.x, s.hy - s.y) * c.s, p = who(q.id); if (screen === 'scan') { outline(q, c, '#7dffb0'); return; } if (!p && !S?.practice) return;
  if (p?.flour) { g.fillStyle = '#fffffff0'; for (let i = 0; i < 9; i++) { const a = i * .7 + now() / 900; g.beginPath(); g.arc(x + Math.cos(a) * r * .8, y + h * .3 + Math.sin(a * 1.3) * h * .8, r * .75, 0, 7); g.fill(); } return; }
  const pal = p && mate(q), top = outline(q, c, !p ? '#ffffff' : !p.alive ? '#b9a6ad' : pal ? '#4dffa6' : '#ff3b30'); if (!p) return; const hatH = wear(q, c, p);
  if (p.pan && p.alive) { const w = r * 2.5; g.globalAlpha = .9; g.drawImage(IMG.shield, x - w / 2, y - r * .5, w, w * 1.13); g.globalAlpha = 1; }
  else if (p.foil > 0) { g.globalAlpha = .75; g.drawImage(IMG.foil, x - r * .75, y - r * .25, r * 1.5, r * 1.5); g.globalAlpha = 1; }
  const t = tagFor(p, o, pal), w = t.w, above = top[1] - hatH - 40, side = above < barY + 18, ty = side ? Math.max(barY + 22, top[1]) : above, tx = clamp(side ? top[0] + r * .9 + w / 2 : top[0], w / 2 + 6, W - w / 2 - (ty < barY + 50 ? 62 : 6)); // beside the head when there is no room above it
  g.drawImage(t.cv, tx - w / 2, ty, w, 28);
  if (S.rotten === q.id) g.drawImage(S.mode === 'king' ? IMG.spatula : IMG.rotten, tx - 18, ty - 40, 36, 36);
}
function world(t, dt) {
  for (const w of worlds) { const q = project(w.dir), a = clamp((4000 - (now() - w.t0)) / 1800, 0, 1) * .75; if (!q.front) continue; const s = q.F * .24 * w.k; g.globalAlpha = a; g.drawImage(w.img, q.x - s / 2, q.y - s / 2, s, s); } g.globalAlpha = 1; worlds = worlds.filter(w => now() - w.t0 < 4000);
  for (const b of bots) {
    const p = who(b.id); if (!p) continue; b.s += dt; if (!p.alive) { b.fall = (b.fall || 0) + dt * 1.6; } else { if (b.fall) { b.fall = 0; b.yaw = V.yaw + (Math.random() - .5) * 4; b.splat = null; } b.yaw += Math.cos(b.s * .7) * dt * .22; b.pitch = .05 + Math.sin(b.s * 1.1) * .16; }
    const q = project(dirOf(b.yaw, b.pitch - (b.fall || 0))); if (!q.front) continue; const s = q.F * .3 * b.big, hurt = now() - b.hurt < 160, f = 1 + Math.sin(b.s * 13) * .06; g.save(); g.translate(q.x, q.y); g.rotate(Math.sin(b.s * 2) * .1 + (b.fall || 0) * 2); g.scale(f * (hurt ? 1.15 : 1), 2 - f); g.drawImage(IMG.crow, -s / 2, -s / 2, s, s); if (b.big > 1) g.drawImage(IMG.crown, -s * .2, -s * .74, s * .4, s * .4); if (b.splat && now() - b.splatT < 3000) g.drawImage(b.splat, -s * .3, -s * .15, s * .6, s * .6); g.restore();
    if (p.alive) { g.fillStyle = '#16060fb0'; g.fillRect(q.x - s * .3, q.y - s * .62, s * .6, 7); g.fillStyle = p.hp > p.max * .35 ? '#ffc94d' : '#ff3b30'; g.fillRect(q.x - s * .3, q.y - s * .62, s * .6 * p.hp / p.max, 7); }
  }
  loot(t, dt);
}
function ring(k, col) { g.lineCap = 'round'; g.lineWidth = 8; g.strokeStyle = '#0007'; g.beginPath(); g.arc(W / 2, AY, 34, 0, 7); g.stroke(); g.strokeStyle = col; g.beginPath(); g.arc(W / 2, AY, 34, -1.57, -1.57 + Math.min(1, k) * 6.283); g.stroke(); }
function loot(t, dt) {
  const act = canAct(), T = now(); if (act && S.loot && T > crateAt && things.filter(x => x.kind === 'crate').length < (S.loot > 1 ? 3 : 1)) { dropCrate(); crateAt = T + (S.loot > 1 ? 8000 : 18000); }
  things = things.filter(x => x.kind !== 'crate' || T - x.t0 < 40000); const over = act && !(aim && !aim.thing) ? thingAt(W / 2, AY, .16) : null;
  for (const x of things) {
    if (x.kind === 'crate') x.pitch = Math.max(gyro ? -.02 : V.pitch - .1, x.pitch - dt * .02); // drifts down, then rests in reach
    const q = project(dirOf(x.yaw, x.pitch)), rest = T < x.ready; if (q.front && q.x > -200 && q.x < W + 200) { const s = q.F * (x.kind === 'crate' ? .25 : .3); g.globalAlpha = rest ? .3 : 1; g.drawImage(IMG[x.kind], q.x - s / 2, q.y - s / 2 + Math.sin(t / 500 + x.yaw) * 4, s, s); g.globalAlpha = 1; if (rest) { g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '800 26px Saira,sans-serif'; g.fillText(Math.ceil((x.ready - T) / 1000), q.x, q.y + 8); } }
    if (x === over) { x.g += dt / .55; ring(x.g, '#ffd61f'); if (x.g >= 1) { take(x); break; } } else x.g = Math.max(0, x.g - dt * 2);
  }
  if (gift) { const k = (T - gift.t0) / 1300; if (k >= 1) gift = null; else { const s = 90 * Math.min(1, k * 6); g.globalAlpha = clamp(3 - k * 3, 0, 1); g.drawImage(IMG[gift.k], W / 2 - s / 2, AY - s / 2 - k * 70, s, s); g.globalAlpha = 1; } }
  if (T < soda) { g.drawImage(IMG.soda, W / 2 + 46, AY + 20, 26, 26); }
  if (!act || !things.length) return; // direction bar: middle is straight ahead, the ends mean turn that way
  const w = W > H ? Math.min(300, W * .5) : W * .35, y = barY; g.fillStyle = '#16060f8c'; g.beginPath(); g.roundRect(W / 2 - w / 2 - 14, y - 12, w + 28, 24, 6); g.fill(); g.fillStyle = '#ffffff90'; g.fillRect(W / 2 - 1, y - 9, 2, 18);
  for (const x of things) { const d = wrapA(x.yaw - V.yaw), k = clamp(d / 1.5, -1, 1), px = W / 2 + k * w / 2, s = x.kind === 'crate' ? 28 : 22; g.globalAlpha = T < x.ready ? .35 : 1; g.drawImage(IMG[x.kind], px - s / 2, y - s / 2, s, s); if (Math.abs(k) === 1) { g.fillStyle = '#ffd61f'; g.beginPath(); g.moveTo(px + k * 21, y); g.lineTo(px + k * 14, y - 6); g.lineTo(px + k * 14, y + 6); g.fill(); } } g.globalAlpha = 1;
}
function splats(t, c) { // pulp stuck to people, following them
  for (const d of decals) { const q = targets.find(x => d.id ? x.id === d.id : x === d.tgt); if (!q) continue; const s = q.show, ax = s.hx - s.x, ay = s.hy - s.y, x = s.x + ax * d.u - ay * d.v, y = s.y + ay * d.u + ax * d.v, k = s.size * c.s * d.k; g.globalAlpha = clamp((3600 - (now() - d.t0)) / 1600, 0, 1) * .82; g.drawImage(d.img, c.x + x * c.s - k / 2, c.y + y * c.s - k / 2, k, k); } g.globalAlpha = 1; decals = decals.filter(d => now() - d.t0 < 3600);
}
const handAt = () => W > H ? [W * .66, H + 6] : [W * (opt.hand === 'left' ? .52 : .48), H - 78];
function held(t) { // the thing in your hand
  if (!canAct() || panUp) return; const w = WEAPONS[gun], since = now() - lastShot, [x, y] = handAt(), up = clamp((since - 110) / 180, 0, 1), s = Math.min(W, H) * (W > H ? .2 : .17) * w.size ** .6; if (!ammo[gun] || !up) return; const k = isRot() ? 'rotten' : gun === 'tomato' && gold ? 'gold' : gun; g.save(); g.translate(x, y - s * .3 + (1 - up) * s + Math.sin(t / 420) * 4); g.rotate(-.18); g.drawImage(IMG[k], -s / 2, -s / 2, s, s); g.restore();
}
function flights(t) {
  const [hx, hy] = handAt();
  shots = shots.filter(s => { const k = (now() - s.t0) / s.f; if (k >= 1) { land(s); return false; } let q = { x: W / 2, y: AY }; if (s.hit?.bot) q = project(dirOf(s.hit.bot.yaw, s.hit.bot.pitch)); else if (s.hit?.thing) q = project(dirOf(s.hit.thing.yaw, s.hit.thing.pitch)); else if (!s.hit?.t) q = project(s.dir); const e = 1 - (1 - k) ** 1.6, x = hx + (q.x - hx) * e + Math.sin(k * 3.14) * s.side, y = hy + (q.y - hy) * e - Math.sin(k * 3.14) * H * (.05 + s.m * .012), z = Math.min(W, H) * .3 * s.size ** .7 * (1 - e * (1 - clamp(1 / s.m, .06, .4))); g.globalAlpha = .25; for (let i = 1; i < (level ? 4 : 1); i++) { const u = Math.max(0, k - i * .05), v = 1 - (1 - u) ** 1.6; g.drawImage(IMG[s.skin], hx + (q.x - hx) * v + Math.sin(u * 3.14) * s.side - z * .4, hy + (q.y - hy) * v - Math.sin(u * 3.14) * H * (.05 + s.m * .012) - z * .4, z * .8, z * .8); } g.globalAlpha = 1; g.save(); g.translate(x, y); g.rotate(s.spin * k); g.drawImage(IMG[s.skin], -z / 2, -z / 2, z, z); g.restore(); return true; });
  incoming = incoming.filter(s => { const k = (now() - s.t0) / s.f; if (k >= 1) return false; const e = k ** 2.4, z = Math.min(W, H) * (.05 + e * 1.1) * s.size ** .5; g.strokeStyle = `rgba(255,74,54,${.8 * (1 - e)})`; g.lineWidth = 6; g.beginPath(); g.arc(s.x, s.y, z * .5 + 40 * (1 - k), 0, 7); g.stroke(); g.save(); g.translate(s.x, s.y); g.rotate(s.spin * k); g.drawImage(IMG[s.skin], -z / 2, -z / 2, z, z); g.restore(); return true; });
}
let gooAt = 0; function hurtGoo(dt) {
  if (!gooOn) return; const age = now() - gooAt, o = Math.round(gooTop * clamp((4200 - age) / 2900, 0, 1) * 50) / 50; if (age > 4300) return wipeGoo(); if (+goo.style.opacity !== o) goo.style.opacity = o;
  for (const d of drips) { const n = d.y + d.v * dt; gg.strokeStyle = d.c; gg.lineWidth = d.r * 2; gg.lineCap = 'round'; gg.beginPath(); gg.moveTo(d.x, d.y); gg.lineTo(d.x, n); gg.stroke(); d.y = n; d.v *= 1 - dt * .4; } drips = drips.filter(d => d.y < d.end && d.v > 6);
}

/* ---------- results ---------- */
function drawEnd() {
  const coop = S.mode === 'coop', l = rank(coop ? S.players.filter(p => !p.bot) : S.players), w = l[0], host = !!net?.ref; $('modal').hidden = true; const tie = S.mode === 'team' ? teamK(0) === teamK(1) : l[1] && !cmp(l[0], l[1]); $('wintitle').textContent = coop ? S.left > 0 ? `The crows won at wave ${S.wave}` : `You held out for ${S.wave} waves!` : tie ? 'A draw' : S.mode === 'team' ? `Team ${TEAMS[w.team]} wins ${teamK(w.team)} to ${teamK(1 - w.team)}` : w.id === me.id ? 'You win!' : w.name + ' wins';
  const o = l.length > 2 ? [l[1], l[0], l[2]] : [l[0], l[1]].filter(Boolean); $('podium').replaceChildren(...o.map(p => { const r = l.indexOf(p); return el('div', { className: 'pod', style: '--c:' + colour(p) }, el('span', { textContent: p.name }), el('div', { textContent: r + 1, style: `height:${[96, 68, 50][r]}px` })); }));
  speak($('wintitle').textContent); w.id === me.id || coop && S.left <= 0 || S.mode === 'team' && w.team === mine()?.team ? sfx.win() : sfx.lose();
  const T = el('table'), H0 = el('tr'); ['Player', S.mode === 'rot' ? 'Rotten' : S.mode === 'king' ? 'Held' : 'KOs', 'Downs', 'Hits', 'Aim', 'Longest'].forEach(h => H0.append(el('th', { textContent: h }))); T.append(H0); for (const p of l) { const r = el('tr');[p.name, HOLDS() ? Math.round(p.rot) + 's' : p.k, p.d, p.hits, p.shots ? Math.round(p.hits / p.shots * 100) + '%' : '0%', p.far ? Math.round(p.far) + ' m' : '0 m'].forEach(v => r.append(el('td', { textContent: v }))); T.append(r); } $('table').replaceChildren(T);
  const best = (f, min) => { const s = [...S.players].filter(p => !p.bot).sort((a, b) => f(b) - f(a))[0]; return s && f(s) >= min ? s.name : null; }, A = [];
  const add = (n, t) => n && A.push(el('p', {}, el('b', { textContent: n + ': ' }), t)); add(best(p => p.heads, 2), 'most head shots'); add(best(p => p.blocks, 2), 'best shield'); add(best(p => p.parries, 1), 'most throws sent back'); add(best(p => p.dodges, 2), 'quickest feet'); add(best(p => p.shots >= 8 ? p.hits / p.shots : 0, .5), 'sharpest arm'); add(best(p => p.far, 5), 'longest throw'); add(best(p => p.saves, 1), 'best medic'); add(best(p => p.shots, 40), 'biggest mess'); $('awards').replaceChildren(...A);
  const p = mine(), before = lvOf(xp); if (p) { const won = coop ? S.wave * 10 : w.id === me.id ? 50 : 0, got = p.hits * 4 + p.k * 15 + p.heads * 4 + p.parries * 10 + p.saves * 15 + won + missions.filter(m => m[2](p) >= m[1]).length * 40; xp += got; store.set('xp', xp); const l2 = lvOf(xp); $('xpline').replaceChildren(el('b', { textContent: `+${got} points. Level ${l2}: ${title(l2)}` }), ...missionRows(true)); if (l2 > before) { speak('Level up!'); const h = HATS.find(h => h[2] > before && h[2] <= l2); $('xpline').append(el('p', { className: 'done', textContent: h ? `Level up! You unlocked the ${h[1]} hat` : 'Level up!' })); } sendStyle(); }
  for (const p of photos) p.src ||= p.c.toDataURL('image/jpeg', .75);
  $('photos').replaceChildren(...photos.map(p => el('figure', { onclick: () => keep(p) }, el('img', { src: p.src, alt: 'Hit photo' }), el('figcaption', { textContent: p.name })))); $('photos').hidden = !photos.length;
  $('again').hidden = !host; $('again').textContent = S.practice ? 'Play again' : 'Back to party'; $('endhint').textContent = (host ? '' : 'The host can start another round. ') + (photos.length ? 'Tap a hit photo to save or share it. They vanish after the next match.' : '');
}

async function keep(p) { try { const b = await (await fetch(p.src)).blob(), f = new File([b], 'splat.jpg', { type: 'image/jpeg' }); if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] }); else el('a', { href: p.src, download: 'splat.jpg' }).click(); } catch { } }

if (Q.has('test')) window.__t = { get S() { return S; }, get targets() { return targets; }, get aim() { return aim; }, vision, V, look, get bots() { return bots; }, get ammo() { return ammo; }, setCrate() { crateAt = 0; }, get things() { return things; }, get items() { return items; }, get level() { return level; }, get missions() { return missions; }, get gooOn() { return gooOn; }, get loads() { return loads; }, get energy() { return energy; }, sfx, trail, turned, get net() { return net; }, get photos() { return photos; } };
drawLevel(); bake().then(warmSplats); initVision(Q.has('cpu'), Q.has('noworker')).then(() => { if (S?.phase === 'lobby') drawLobby(); });
setInterval(() => { if (S?.phase === 'lobby' && screen === 'lobby' && !vision.ready) drawLobby(); }, 400);
setInterval(() => { if (!net || net.ref) return; if (screen === 'lobby') drawLobby(); $('ping').textContent = screen === 'hud' && net.ms ? `${net.relay ? 'Backup ' : ''}${Math.round(net.ms)} ms` : ''; }, 2000);
requestAnimationFrame(frame);
