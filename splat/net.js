// Party networking and the referee. One phone hosts; the others connect straight to it (WebRTC).
const q = new URLSearchParams(location.search), PRE = 'splathouse-v1-';
const opts = () => { const p = q.get('peer'); if (!p) return { debug: 0 }; const [host, port] = p.split(':'); return { host, port: +port, path: '/', secure: false, debug: 0, config: { iceServers: [] } }; };
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ', newCode = () => Array.from({ length: 4 }, () => ABC[Math.random() * ABC.length | 0]).join('');
export const MAX = 5;
export const WEAPONS = {
  tomato: { name: 'Tomato', dmg: 12, mag: 8, reload: 1300, rate: 340, flight: 330, size: 1, text: 'quick and steady' },
  egg: { name: 'Egg', dmg: 8, mag: 4, reload: 1900, rate: 560, flight: 380, size: .8, text: 'covers their screen' },
  corn: { name: 'Corn', dmg: 18, mag: 3, reload: 2600, rate: 760, flight: 300, size: .85, far: true, text: 'same damage at any distance' }, // long range: no fall-off
  melon: { name: 'Melon', dmg: 34, mag: 1, reload: 4500, rate: 900, flight: 620, size: 1.7, text: 'slow and heavy' },
  chilli: { name: 'Chilli', dmg: 6, mag: 2, reload: 3000, rate: 700, flight: 400, size: .95, text: 'plus 15 burn' },
  storm: { hidden: true, dmg: 18, rate: 0, flight: 1100 },
};
const BURN = 3, ZONE = { head: 1.6, body: 1, arm: .8, leg: .8 };
// Throws reach any distance. Far ones take longer to land and sting less, except corn.
export const flightOf = (w, m) => Math.round(WEAPONS[w].flight * (WEAPONS[w].far ? 1 : Math.min(2, .85 + m * .05)));
const falloff = (w, m) => WEAPONS[w].far ? 1 : Math.max(.5, Math.min(1, 1 - (m - 4) * .06));
export const CHEFS = [
  { name: 'Line cook', text: 'All-rounder. No weak spots.' },
  { name: 'Grill boss', text: '40 more health, but reloads slower.', hp: 40, reload: 1.35 },
  { name: 'Fast food', text: 'Reloads and dodges much faster, 15 less health.', hp: -15, reload: .55, dodge: .6 },
  { name: 'Baker', text: 'Heals slowly when nobody hits them for 5 seconds.', regen: 3 },
  { name: 'Sushi master', text: 'Head shots hurt more. Stronger scope.', head: 1.35, scope: 3 },
];
const HOLD = m => m === 'rot' || m === 'king'; // modes about holding a thing, with no health

export function createReferee(send) { // send(event) reaches every player, this phone included
  const S = { phase: 'lobby', mode: 'ffa', mins: 5, left: 0, code: '', practice: false, rotten: null, players: [], hp: 100, loot: 1, dmg: 1, wave: 0 };
  const sigs = {}, priv = {}, gone = {}; let endAt = 0, timer, dirty = true, lastSend = 0, lastTick = Date.now(), lastBurn = 0, aloneAt = 0, gen = 0, nextBot = 0, waveAt = 0;
  const later = (fn, ms) => { const n = gen; setTimeout(() => { if (n === gen && S.phase === 'play') fn(); }, ms); }, humans = () => S.players.filter(p => !p.bot), COOP = () => S.mode === 'coop';
  const P = id => S.players.find(p => p.id === id), live = () => S.players.filter(p => p.on && !p.out);
  const push = () => { S.left = Math.max(0, endAt - Date.now()); send({ t: 'state', S }); dirty = false; lastSend = Date.now(); };
  const full = p => S.mode === 'insta' ? 1 : Math.max(20, S.hp + (CHEFS[p.chef || 0].hp || 0));
  const reset = p => Object.assign(p, { max: full(p), hp: full(p), foil: 0, flour: false, parries: 0, dodges: 0, alive: true, out: false, lives: 3, k: 0, d: 0, shots: 0, hits: 0, heads: 0, blocks: 0, dealt: 0, rot: 0, streak: 0, pan: false, ult: 0, burn: 0, far: 0, saves: 0 });
  function join(id, name, col, bot) {
    let p = P(id);
    if (p) { p.on = true; p.name = name; p.pan = false; }
    else {
      if (!bot && humans().length >= MAX) return 'That party is full (5 players).';
      if (!bot && S.phase !== 'lobby' && S.mode === 'last') return 'That match has already started. Join when it ends.';
      const used = S.players.map(p => p.col); if (!bot && used.includes(col)) col = [0, 1, 2, 3, 4].find(c => !used.includes(c)) ?? col;
      const t = [0, 1].map(k => S.players.filter(q => q.team === k).length); p = reset({ id, name, col, on: true, bot: !!bot, team: t[1] < t[0] ? 1 : 0 }); S.players.push(p);
      if (gone[id]) { const [o, g] = gone[id]; p.chef = o.chef; p.team = o.team; p.seen = o.seen; if (g) sigs[id] = g; delete gone[id]; }
    }
    priv[id] = { safe: 0, stun: 0, last: 0, dodge: 0, dodgeAt: 0, panAt: 0, hurt: 0, flour: 0 }; dirty = true; push(); send({ t: 'sigs', sigs }); return null;
  }
  function leave(id) {
    const p = P(id); if (!p) return;
    if (S.phase === 'lobby') { gone[id] = [p, sigs[id]]; S.players.splice(S.players.indexOf(p), 1); delete sigs[id]; } else { p.on = false; if (S.rotten === id) passRot(live()[0]?.id); }
    push();
  }
  const foes = (a, b) => S.mode === 'team' ? a.team !== b.team : COOP() ? a.bot !== b.bot : true;
  function wake(b, part = 1) { b.max = full(b); b.hp = Math.round(b.max * part); b.alive = true; b.burn = 0; priv[b.id].safe = Date.now() + 2500; send({ t: 'ev', e: 'spawn', to: b.id }); dirty = true; }
  function ko(a, b) { // a knocks out b
    const bounty = S.crown === b.id && a !== b; a.k += bounty ? 2 : 1; a.streak++; b.d++; b.streak = 0; b.alive = false; b.pan = false; b.burn = 0; b.foil = 0; b.flour = false; b.lives--;
    const nd = b.d;
    if (S.mode === 'last' && b.lives <= 0) { b.out = true; if (live().length < 2) later(finish, 1200); }
    else if (COOP()) {
      if (b.bot) { if (!S.players.some(p => p.bot && p.alive)) { waveAt = Date.now() + 3500; send({ t: 'ev', e: 'clear', wave: S.wave }); } }
      else if (!humans().some(p => p.on && p.alive)) later(finish, 1500); else later(() => { if (!b.alive && b.d === nd) wake(b); }, 15000);
    } else later(() => { if (!b.alive && b.d === nd) wake(b); }, 5000);
    if (S.mode === 'ffa' || S.mode === 'insta') { const l = [...S.players].sort((x, y) => y.k - x.k); S.crown = l[0].k > 1 && l[0].k > (l[1]?.k || 0) ? l[0].id : null; }
    return bounty;
  }
  function burnTick() {
    for (const b of S.players) if (b.burn > 0 && b.alive) {
      const a = P(b.fire) || b; b.burn--; const dmg = Math.min(BURN, b.hp); b.hp -= dmg; a.dealt += dmg; const kill = b.hp <= 0; let bounty; if (kill) bounty = ko(a, b);
      send({ t: 'ev', e: 'burn', from: a.id, to: b.id, w: 'chilli', dmg, kill, bounty, streak: kill ? a.streak : 0 }); dirty = true;
    }
  }
  const passRot = id => { S.rotten = id ?? null; };
  function start() {
    if (S.phase === 'count' || S.phase === 'play') return; gen++; aloneAt = 0; S.wave = 0; waveAt = 0; S.players = S.players.filter(p => p.on && (!p.bot || S.practice)); S.players.forEach(reset);
    S.phase = 'count'; endAt = Date.now() + 4000; S.rotten = S.crown = null; S.frenzy = false; push();
  }
  function finish() { if (S.phase !== 'play') return; gen++; S.phase = 'end'; push(); }
  function wave() { // co-op: every third wave is one big crow
    waveAt = 0; S.wave++; S.players = S.players.filter(p => !p.bot); const n = S.wave, boss = n % 3 === 0, many = humans().filter(p => p.on).length;
    for (const p of humans()) if (p.on) { if (!p.alive) wake(p); else p.hp = Math.min(p.max, p.hp + 25); }
    for (let i = 0; i < (boss ? 1 : Math.min(5, 1 + n)); i++) {
      const id = 'crow' + n + '-' + i; join(id, boss ? 'Crow king' : ['Beaky', 'Squawk', 'Pecky', 'Flap', 'Caw'][i], i, true); const p = P(id); p.boss = boss; p.max = p.hp = boss ? 90 + 30 * n * many : 24 + 6 * n;
    }
    nextBot = Date.now() + 2500; send({ t: 'ev', e: 'wave', wave: n, boss }); push();
  }
  function crowsThrow(now) {
    const b = S.players.filter(p => p.bot && p.alive), h = humans().filter(p => p.on && p.alive); if (!b.length || !h.length) return;
    const c = b[Math.random() * b.length | 0], v = h[Math.random() * h.length | 0]; nextBot = now + (S.practice ? 3200 : c.boss ? 1300 : Math.max(900, 3000 - S.wave * 180) / Math.max(1, h.length * .7));
    handle(c.id, { t: 'throw', w: c.boss && Math.random() < .25 ? 'melon' : Math.random() < .3 ? 'egg' : 'tomato', to: v.id, zone: 'body', m: 5 });
  }
  function resolve(from, to, w, zone, gold, back, m = 3) {
    const a = P(from), b = P(to); if (S.phase !== 'play' || !a || !b || !b.alive || !b.on) return;
    if (!foes(a, b)) return send({ t: 'ev', e: 'friend', from, to });
    const now = Date.now(); if (now < priv[to].safe) return send({ t: 'ev', e: 'safe', from, to });
    if (now < priv[to].dodge) { b.dodges++; b.ult = Math.min(100, b.ult + 10); dirty = true; return send({ t: 'ev', e: 'dodged', from, to }); }
    if (b.flour && w !== 'storm') return send({ t: 'ev', e: 'cloud', from, to });
    if (b.pan && !back && w !== 'storm' && now - priv[to].panAt < 320) { // perfect block: straight back at them
      b.parries++; b.blocks++; b.ult = Math.min(100, b.ult + 25); dirty = true; send({ t: 'ev', e: 'parry', from, to, w }); if (a.bot) return resolve(to, from, w, 'body', gold, true, m);
      send({ t: 'ev', e: 'throw', from: to, to: from, w, f: 500 }); return void later(() => resolve(to, from, w, 'body', gold, true, m), 500);
    }
    if (b.pan) { b.blocks++; b.ult = Math.min(100, b.ult + 15); dirty = true; return send({ t: 'ev', e: 'block', from, to, w }); }
    a.hits++; if (zone === 'head') a.heads++;
    if (S.mode === 'rot') {
      if (S.rotten === from) { passRot(to); a.k++; priv[to].stun = now + 2500; priv[from].safe = now + 2500; send({ t: 'ev', e: 'hit', from, to, w: 'rotten', zone, dmg: 0, pass: true }); }
      else { if (S.rotten === to) priv[to].stun = now + 1500; send({ t: 'ev', e: 'hit', from, to, w, zone, dmg: 0, stun: S.rotten === to ? 1500 : 0 }); }
      dirty = true; return;
    }
    if (S.mode === 'king') {
      const steal = S.rotten === to; if (steal) { passRot(from); a.k++; priv[from].safe = now + 2500; } else if (S.rotten === from) priv[to].stun = now + 1200;
      send({ t: 'ev', e: 'hit', from, to, w, zone, dmg: 0, pass: steal, stun: !steal && S.rotten === from ? 1200 : 0 }); dirty = true; return;
    }
    let dmg = S.mode === 'insta' ? 1 : Math.max(1, Math.round((zone === 'head' && CHEFS[a.chef || 0].head || 1) * WEAPONS[w].dmg * ZONE[zone] * (gold ? 2 : 1) * falloff(w, m) * S.dmg * (a.bot ? S.practice ? .5 : .5 + S.wave * .05 : 1) * (S.frenzy ? 1.4 : 1))); let foil = 0; if (b.foil > 0) { foil = Math.min(b.foil, dmg); b.foil = S.mode === 'insta' ? 0 : b.foil - foil; dmg -= foil; }
    priv[to].hurt = now; dmg = Math.min(dmg, b.hp); b.hp -= dmg; a.dealt += dmg; if (w !== 'storm') a.ult = Math.min(100, a.ult + dmg * 1.1 + (m > 5 ? 6 : 0)); if (m > a.far) a.far = m;
    if (zone === 'arm') priv[to].stun = Math.max(priv[to].stun, now + 700);
    if (w === 'chilli' && S.mode !== 'insta') { b.burn = 5; b.fire = from; }
    const kill = b.hp <= 0, bounty = kill && ko(a, b); send({ t: 'ev', e: 'hit', from, to, w: w === 'storm' ? 'tomato' : gold && w === 'tomato' ? 'gold' : w, zone, dmg, foil, m, kill, bounty, streak: kill ? a.streak : 0 });
    dirty = true;
  }
  function handle(id, m) {
    const p = P(id); if (!p || !m) return;
    if (m.t === 'throw' && S.phase === 'play' && p.alive && WEAPONS[m.w] && !WEAPONS[m.w].hidden) {
      const now = Date.now(), v = priv[id]; if (now < v.stun || now - v.last < WEAPONS[m.w].rate * .35) return; v.last = now; p.shots++;
      const zone = ZONE[m.zone] ? m.zone : 'body', to = P(m.to) && m.to !== id ? m.to : null;
      if (!to) return; const far = Math.max(1, Math.min(30, +m.m || 3)), f = Math.max(120, flightOf(m.w, far) - Math.max(0, Math.min(300, +m.lag || 0))); // the thrower's delay is taken off the flight
      send({ t: 'ev', e: 'throw', from: id, to, w: S.mode === 'rot' && S.rotten === id ? 'rotten' : m.gold ? 'gold' : m.w, f }); later(() => resolve(id, to, m.w, zone, m.gold, false, far), f);
    } else if (m.t === 'pan') { const up = !!m.up && p.alive; if (up && !p.pan) priv[id].panAt = Date.now(); p.pan = up; dirty = true; }
    else if (m.t === 'dodge' && p.alive) { const v = priv[id], n = Date.now(); if (n - v.dodgeAt < 5000 * (CHEFS[p.chef || 0].dodge || 1) - 300) return; v.dodgeAt = n; v.dodge = n + 750; }
    else if (m.t === 'foil' && p.alive) { p.foil = 50; dirty = true; send({ t: 'ev', e: 'foil', from: id }); }
    else if (m.t === 'flour' && p.alive) { p.flour = true; priv[id].flour = Date.now() + 5000; dirty = true; send({ t: 'ev', e: 'flour', from: id }); }
    else if (m.t === 'charge' && p.alive) { p.ult = Math.min(100, p.ult + 35); dirty = true; }
    else if (m.t === 'revive' && p.alive) { const b = P(m.to); if (b && b !== p && !b.bot && !b.alive && !b.out && (COOP() || S.mode === 'team' && b.team === p.team)) { p.saves++; wake(b, .6); send({ t: 'ev', e: 'revive', from: id, to: b.id }); } }
    else if (m.t === 'style') { p.hat = Math.max(0, Math.min(9, m.hat | 0)); p.lv = Math.max(0, Math.min(99, m.lv | 0)); dirty = true; }
    else if (m.t === 'chef' && S.phase === 'lobby' && CHEFS[m.i]) { p.chef = m.i; dirty = true; }
    else if (m.t === 'douse') { p.burn = 0; dirty = true; }
    else if (m.t === 'taunt') { const v = priv[id]; if (Date.now() - (v.say || 0) < 2000) return; v.say = Date.now(); send({ t: 'ev', e: 'taunt', from: id, i: m.i | 0 }); }
    else if (m.t === 'storm' && S.phase === 'play' && p.alive && p.ult >= 100 && !HOLD(S.mode)) {
      p.ult = 0; dirty = true; send({ t: 'ev', e: 'storm', from: id }); const f = WEAPONS.storm.flight;
      for (const q of S.players) if (q !== p && q.alive && q.on && foes(p, q)) { send({ t: 'ev', e: 'throw', from: id, to: q.id, w: 'tomato', f, n: 5 }); later(() => resolve(id, q.id, 'storm', 'body'), f); }
    }
    else if (m.t === 'heal' && p.alive) { p.hp = Math.min(p.max, p.hp + Math.min(60, Math.max(0, +m.n || 40))); dirty = true; }
    else if (m.t === 'sig' && Array.isArray(m.sig) && m.sig.length === 28 && P(m.of)) { const l = sigs[m.of] ||= []; l.push(m.sig.map(Number)); if (l.length > 6) l.splice(1, 1); P(m.of).seen = true; send({ t: 'sigs', sigs }); push(); }
    else if (m.t === 'resig' && P(m.of)) { sigs[m.of] = []; P(m.of).seen = false; send({ t: 'sigs', sigs }); }
  }
  function tick() {
    const now = Date.now(); let dt = now - lastTick; lastTick = now; if (dt > 3000) { endAt += dt; dt = 0; } // the host phone was asleep: pause, don't skip
    if (S.phase === 'count' && now >= endAt) { if (COOP()) waveAt = now + 10; nextBot = now + 3000; S.phase = 'play'; endAt = now + S.mins * 60000; if (HOLD(S.mode)) { const l = live(); passRot(l[Math.random() * l.length | 0].id); } push(); }
    else if (S.phase === 'play') { const l = live(), solo = !S.practice && !COOP() && (l.length < 2 || S.mode === 'team' && new Set(l.map(p => p.team)).size < 2); if (!solo) aloneAt = 0; else if (!aloneAt) aloneAt = now; else if (now - aloneAt > 12000) return finish();
      if (waveAt && now > waveAt) wave(); if ((COOP() || S.practice) && now > nextBot) crowsThrow(now); if (S.rotten && P(S.rotten)) P(S.rotten).rot += dt / 1000; if (now - lastBurn > 900) { lastBurn = now; burnTick(); for (const p of S.players) { const r = CHEFS[p.chef || 0].regen; if (r && p.alive && p.hp < p.max && !p.burn && now - priv[p.id].hurt > 5000) { p.hp = Math.min(p.max, p.hp + r); dirty = true; } } } for (const p of S.players) if (p.flour && now > priv[p.id].flour) { p.flour = false; dirty = true; } if (!S.frenzy && !HOLD(S.mode) && S.mode !== 'insta' && !COOP() && endAt - now < 30000) { S.frenzy = true; send({ t: 'ev', e: 'frenzy' }); } if (now >= endAt) finish(); }
    if (dirty || now - lastSend > 1500) push();
  }
  timer = setInterval(tick, 100);
  return { S, join, leave, handle, start, set(k, v) { S[k] = v; push(); }, swap(id) { const p = P(id); if (p) { p.team = 1 - p.team; push(); } }, lobby() { gen++; S.phase = 'lobby'; S.rotten = S.crown = null; S.players = S.players.filter(p => p.on && !p.bot); S.players.forEach(reset); push(); }, stop() { gen++; clearInterval(timer); } };
}

// Backup road: a tiny MQTT client over WebSocket, used when phones cannot link directly.
const BROKERS = q.get('mq') ? [q.get('mq')] : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
function relay(url, topic, onOpen, onMsg) {
  const E = new TextEncoder(), D = new TextDecoder(); let ws, buf = new Uint8Array(0), dead = false, ok = false, ka;
  const str = s => { const b = E.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const pkt = (type, body) => { let n = body.length; const l = []; do { let b = n % 128; n = n / 128 | 0; if (n) b |= 128; l.push(b); } while (n); const o = new Uint8Array(1 + l.length + body.length); o[0] = type; o.set(l, 1); o.set(body, 1 + l.length); return o; };
  const put = b => { if (ws?.readyState === 1) ws.send(b); };
  const me = { get open() { return ok && ws.readyState === 1; }, pub(to, m) { const t = str(to), p = E.encode(JSON.stringify(m)), b = new Uint8Array(t.length + p.length); b.set(t); b.set(p, t.length); put(pkt(0x30, b)); }, close() { dead = true; clearInterval(ka); try { ws.close(); } catch { } } };
  function go() {
    if (dead) return; ok = false; buf = new Uint8Array(0); try { ws = new WebSocket(url, 'mqtt'); } catch { return; } ws.binaryType = 'arraybuffer';
    ws.onopen = () => put(pkt(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('spl' + Math.random().toString(36).slice(2, 14))]));
    ws.onclose = () => { ok = false; clearInterval(ka); if (!dead) setTimeout(go, 2500); }; ws.onerror = () => { };
    ws.onmessage = e => {
      const n = new Uint8Array(e.data), j = new Uint8Array(buf.length + n.length); j.set(buf); j.set(n, buf.length); buf = j;
      for (; ;) {
        let i = 1, len = 0, k = 1, b; if (buf.length < 2) return; do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * k; k *= 128; } while (b & 128); if (buf.length < i + len) return;
        const type = buf[0] >> 4, body = buf.slice(i, i + len); buf = buf.slice(i + len);
        if (type === 2) { put(pkt(0x82, [0, 1, ...str(topic), 0])); clearInterval(ka); ka = setInterval(() => put(new Uint8Array([0xc0, 0])), 25000); }
        else if (type === 9) { ok = true; onOpen(me); }
        else if (type === 3) { const t = body[0] << 8 | body[1]; let m; try { m = JSON.parse(D.decode(body.subarray(2 + t))); } catch { continue; } if (m && typeof m === 'object') onMsg(m, me); }
      }
    };
  }
  go(); return me;
}

// hooks: {message(m), status(text|null), fatal(text)}
export function hostParty(me, hooks) {
  return new Promise((ok, no) => {
    const code = newCode(), base = PRE + code, conns = new Map(); let ref, done = false, peer;
    const all = m => { hooks.message(m.t === 'state' ? structuredClone(m) : m); for (const c of conns.values()) if (c.open) c.send(m); };
    const giveUp = setTimeout(() => { if (done) return; done = true; peer?.destroy(); lines.forEach(l => l.close()); no(Error('Could not reach the party server. Check your internet and try again.')); }, 20000);
    function ready() {
      if (done) return; done = true; clearTimeout(giveUp); ref = createReferee(all); ref.S.code = code; ref.join(me.id, me.name, me.col);
      let woke = Date.now(); const beat = setInterval(() => { const n = Date.now(); if (n - woke > 5000) conns.forEach(c => c.seen = n); woke = n; for (const [id, c] of conns) if (Date.now() - c.seen > 9000) { conns.delete(id); c.close(); ref.leave(id); } }, 2000);
      ok({ code, ref, send: m => ref.handle(me.id, m), close() { clearInterval(beat); ref.stop(); all({ t: 'bye' }); setTimeout(() => { peer?.destroy(); lines.forEach(l => l.close()); }, 300); } });
    }
    function data(c, m) {
      c.seen = Date.now(); if (!m || typeof m !== 'object' || !ref) return;
      if (m.t === 'join') {
        const id = c.pid = String(m.id).slice(0, 20), old = conns.get(id); conns.set(id, c); if (old && old !== c) old.close();
        const err = ref.join(id, String(m.name || 'Player').slice(0, 12), Math.min(4, Math.max(0, m.col | 0))); if (err) { conns.delete(id); c.send({ t: 'no', why: err }); }
      } else if (conns.get(c.pid) !== c) return;
      else if (m.t === 'quit') { conns.delete(c.pid); ref.leave(c.pid); } else if (m.t === 'hi') c.send({ t: 'yo', at: m.at }); else ref.handle(c.pid, m);
    }
    const guests = new Map(), lines = BROKERS.map((u, n) => relay(u, base + '/h', () => setTimeout(ready, 2500), (m, line) => {
      const cid = String(m.cid || '').slice(0, 24); if (!cid || !m.d) return; const key = n + cid; let c = guests.get(key);
      if (!c) { if (guests.size > 40) return; c = { get open() { return line.open; }, seen: 0, send: d => line.pub(base + '/c/' + cid, d), close() { } }; guests.set(key, c); }
      if (m.d.t === 'knock') { if (ref) c.send({ t: 'here' }); return; } data(c, m.d);
    }));
    if (q.has('nopeer') || !window.Peer) return;
    peer = new Peer(base, opts()); peer.on('open', ready);
    peer.on('connection', c => { c.seen = Date.now(); c.on('data', m => data(c, m)); c.on('close', () => { if (c.pid && conns.get(c.pid) === c) { conns.delete(c.pid); ref.leave(c.pid); } }); });
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch { } }, 1500); });
    peer.on('error', () => { });
  });
}
export function joinParty(code, me, hooks) {
  return new Promise((ok, no) => {
    const base = PRE + code, cid = Math.random().toString(36).slice(2, 14); let peer, link = null, lines = [], joined = false, over = false, seen = Date.now(), tries = 0, timers = [], missing = false;
    const clean = () => { timers.forEach(clearTimeout); timers = []; try { peer?.destroy(); } catch { } peer = null; lines.forEach(l => l.close()); lines = []; link = null; };
    const fail = why => { if (over) return; over = true; clearInterval(beat); clean(); joined ? hooks.fatal(why) : no(Error(why)); };
    const again = () => { if (over) return; if (tries > (joined ? 8 : 1)) return fail(joined ? 'Lost the party. Ask the host to check their phone, then join again.' : missing ? 'No party with the code ' + code + '. Check it with the host.' : 'Could not connect to that party. Check the host still has it open, then try again.'); if (joined) hooks.status('Reconnecting…'); clean(); timers.push(setTimeout(dial, 600)); };
    function use(l) { if (over || link && !(link.relay && !l.relay)) return l.drop?.(); const up = !!link; link = l; if (up) setTimeout(() => { lines.forEach(x => x.close()); lines = []; }, 800); // moved from the backup to a direct link
      seen = Date.now(); l.send({ t: 'join', id: me.id, name: me.name, col: me.col }); }
    function got(l, m) {
      if (link !== l || !m) return; seen = Date.now(); if (m.t === 'yo') { const ms = performance.now() - m.at; api.ms = api.ms ? api.ms * .6 + ms * .4 : ms; api.relay = !!l.relay; return; } if (m.t === 'no') return fail(m.why); if (m.t === 'bye') return fail('The host closed the party.');
      if (m.t === 'state') { if (tries) { tries = 0; hooks.status(null); } if (!joined) { joined = true; ok(api); } } hooks.message(m);
    }
    function backup() {
      if (lines.length || link || over) return;
      lines = BROKERS.map(u => { let l; return relay(u, base + '/c/' + cid, line => { l ||= { relay: true, send: d => line.pub(base + '/h', { cid, d }) }; if (link !== l) l.send({ t: 'knock' }); }, m => { if (m.t === 'here') { if (link !== l) use(l); } else got(l, m); }); });
    }
    function dial() {
      tries++; seen = Date.now(); timers.push(setTimeout(backup, 2500)); direct();
    }
    function direct() {
      if (q.has('nopeer') || !window.Peer) return; try { peer?.destroy(); } catch { }
      const p = peer = new Peer(opts());
      p.on('open', () => { if (p !== peer) return; const c = p.connect(base, { reliable: true, serialization: 'json' }), l = { send: m => { if (c.open) c.send(m); }, drop: () => c.close() }; c.on('open', () => use(l)); c.on('data', m => got(l, m)); c.on('close', () => { if (link === l) again(); }); });
      p.on('error', e => { if (p !== peer) return; if (e.type === 'peer-unavailable') missing = true; if (!link) backup(); });
    }
    let beats = 0;
    const beat = setInterval(() => { link?.send({ t: 'hi', at: performance.now() }); if (link?.relay && ++beats % 8 === 0) direct(); if (Date.now() - seen > (link ? 7000 : 10000)) again(); }, 2000);
    const api = { code, ms: 0, relay: false, send: m => link?.send(m), close() { over = true; clearInterval(beat); link?.send({ t: 'quit' }); setTimeout(clean, 300); } };
    dial();
  });
}
export function practice(me, hooks) {
  const ref = createReferee(m => hooks.message(structuredClone(m))); ref.S.practice = true; ref.S.mins = 3; ref.S.code = 'SOLO';
  ref.join(me.id, me.name, me.col); ['Beaky', 'Squawk', 'Pecky'].forEach((n, i) => ref.join('bot' + i, n, 1 + i, true));
  return { code: 'SOLO', ref, send: m => ref.handle(me.id, m), close() { ref.stop(); } };
}
