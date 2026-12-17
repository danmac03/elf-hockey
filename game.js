// PROTOTYPE - NOT FOR PRODUCTION
// Elf Hockey: Milan and the elves against the Grinches. Every move is a maths question; a right
// answer tilts the odds (it never blocks play). The shot ends with a tap or swipe at the net.
// Date: 2026-12-15
'use strict';

// ---- Basics ---------------------------------------------------------------------------------
const params = new URLSearchParams(location.search);
const tune = new Proxy({}, { get: (_, k) => CONFIG[k].value }); // live: tune.beat is CONFIG.beat.value
const W = 1280, H = 720;
const FONT = '"Trebuchet MS", "Arial Rounded MT Bold", Verdana, sans-serif';
const INK = '#1b1b2f';
const clock = window.GAME_CLOCK || { now: () => performance.now() / 1000 };
let seed;
/** mulberry32; every gameplay random call reads this, never Math.random. */
function rng() {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function reseed() { seed = (Number(params.get('seed')) || CONFIG.seed) | 0; }
reseed();
const ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
const pickR = arr => arr[Math.floor(rng() * arr.length)];
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
let vseed = 7; // looks only (confetti, praise words), so the gameplay sequence never depends on them
const vrand = () => { vseed = (vseed * 1103515245 + 12345) & 0x7fffffff; return vseed / 0x7fffffff; };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const store = {
  get(k, d) { try { const v = localStorage.getItem('elf-hockey-' + k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem('elf-hockey-' + k, JSON.stringify(v)); } catch (_) { /* private mode */ } },
};

// ---- Screen ---------------------------------------------------------------------------------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
if (!ctx.roundRect) ctx.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); };
function fit() {
  const s = Math.min(innerWidth / W, innerHeight / H), r = s * (devicePixelRatio || 1);
  canvas.width = Math.round(W * r); canvas.height = Math.round(H * r);
  canvas.style.width = Math.round(W * s) + 'px'; canvas.style.height = Math.round(H * s) + 'px';
  canvas.style.marginTop = Math.max(0, Math.floor((innerHeight - H * s) / 2)) + 'px';
  ctx.setTransform(r, 0, 0, r, 0, 0);
}
addEventListener('resize', fit); fit();
function text(s, x, y, size, c, align = 'center', bold = true) {
  ctx.fillStyle = c; ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; ctx.textAlign = align;
  ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}
/** Bold text with a dark outline: readable over ice, crowd and banners. */
function textO(s, x, y, size, c, align = 'center', line = INK) {
  ctx.font = `bold ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size / 7); ctx.strokeStyle = line;
  ctx.strokeText(s, x, y); ctx.fillStyle = c; ctx.fillText(s, x, y);
}
function blob(fill, path, lw = 3) {
  ctx.beginPath(); path(); ctx.fillStyle = fill; ctx.fill();
  if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke(); }
}

// ---- Full screen ----------------------------------------------------------------------------
const fsAble = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function goFull() {
  if (!fsAble || isFull()) return;
  const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
  const p = req.call(el, { navigationUI: 'hide' });
  const lock = () => { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); };
  if (p && p.then) p.then(lock).catch(() => {}); else lock();
}
addEventListener('fullscreenchange', fit);

// ---- Input: a short press is a tap, a longer drag is a swipe (logical coordinates) ----------
const taps = [], swipes = [], keys = new Set();
let drag = null;
function toL(e) {
  const b = canvas.getBoundingClientRect();
  return { x: (e.clientX - b.left) / b.width * W, y: (e.clientY - b.top) / b.height * H };
}
canvas.addEventListener('pointerdown', e => {
  e.preventDefault(); startAudio(); drag = { pts: [toL(e)] };
  try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* fine */ }
});
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  const p = toL(e), l = drag.pts[drag.pts.length - 1];
  if (Math.hypot(p.x - l.x, p.y - l.y) > 3) drag.pts.push(p);
});
canvas.addEventListener('pointerup', e => {
  if (!drag) return;
  const p = toL(e), d = drag; drag = null; d.pts.push(p);
  const a = d.pts[0];
  startAudio(); // on a phone the finger lifting is what counts as a tap for sound, not the press
  if (scene === 'start') { if (e.pointerType === 'touch') goFull(); begin(); return; } // inside the touch, so full screen is allowed
  if (Math.hypot(p.x - a.x, p.y - a.y) < 40) taps.push(a); else swipes.push(d.pts);
});
canvas.addEventListener('pointercancel', () => { drag = null; });
addEventListener('keydown', e => {
  startAudio();
  if (scene === 'start') { e.preventDefault(); begin(); return; }
  if (!e.repeat) keys.add(e.code);
  if (e.code === 'Space') e.preventDefault();
});
const pressed = c => keys.has(c);
const inR = (r, p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
const inC = (c, p) => Math.hypot(p.x - c.x, p.y - c.y) <= c.r + 8;

// ---- Sound ----------------------------------------------------------------------------------
let audio = null, muted = store.get('muted', false);
function startAudio() {
  if (!audio) {
    // iPhone/iPad (iOS 17+): play like a music app, so the silent switch and the voice don't cut the game's sound
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (_) { /* older phone */ }
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const out = ac.createGain(); out.gain.value = muted ? 0 : tune.volume; out.connect(ac.destination);
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = buf.getChannelData(0);
    let n = 12345; // noise for the crowd and skates; sound only
    for (let i = 0; i < d.length; i++) { n = (n * 1103515245 + 12345) & 0x7fffffff; d[i] = n / 0x3fffffff - 1; }
    audio = { ac, out, noise: buf };
  }
  // 'suspended' (not started by a tap yet) or 'interrupted' (iPhone/iPad: the read-aloud voice or a
  // call took the sound over): both need a resume, and it only works inside a tap.
  if (audio.ac.state !== 'running') audio.ac.resume().catch(() => {});
}
function setMuted(m) { muted = m; store.set('muted', m); if (audio) audio.out.gain.value = m ? 0 : tune.volume; if (m && synth) synth.cancel(); }
function tone(freq, dur, type = 'square', vol = 0.3, delay = 0, slide = 0) {
  if (!audio || muted) return;
  const t = audio.ac.currentTime + delay, o = audio.ac.createOscillator(), g = audio.ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(audio.out); o.start(t); o.stop(t + dur);
}
function noise(dur, vol, freq, delay = 0) {
  if (!audio || muted) return;
  const t = audio.ac.currentTime + delay, s = audio.ac.createBufferSource(), f = audio.ac.createBiquadFilter(), g = audio.ac.createGain();
  s.buffer = audio.noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.2);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(audio.out); s.start(t); s.stop(t + dur);
}
const sfx = {
  tap() { tone(700, 0.06, 'sine', 0.25); },
  right() { tone(660, 0.12, 'triangle', 0.3); tone(990, 0.22, 'triangle', 0.3, 0.1); },
  wrong() { tone(330, 0.18, 'sine', 0.25); tone(262, 0.3, 'sine', 0.22, 0.15); }, // soft, never a buzzer
  whistle() { tone(2300, 0.12, 'square', 0.06); tone(2300, 0.3, 'square', 0.06, 0.16); },
  stick() { noise(0.06, 0.5, 2500); tone(220, 0.06, 'square', 0.15); },
  skate() { noise(0.35, 0.18, 5000); },
  goal() { // a goal horn and the crowd
    [[175, 0], [220, 0], [262, 0]].forEach(([f]) => tone(f, 1.1, 'sawtooth', 0.12));
    noise(2.2, 0.5, 900); [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.2, 0.3 + i * 0.1));
  },
  save() { tone(140, 0.2, 'triangle', 0.5); noise(0.8, 0.25, 500, 0.05); },
  them() { tone(392, 0.25, 'triangle', 0.2); tone(330, 0.25, 'triangle', 0.2, 0.2); tone(262, 0.4, 'triangle', 0.2, 0.4); },
  win() { [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'square', 0.12, i * 0.13)); noise(2.5, 0.45, 900); },
};

// ---- Language: English or French, picked with the flags on the menu -------------------------
let lang = store.get('lang', 'en') === 'fr' ? 'fr' : 'en';
const STR = {
  en: {
    levels: ['Rookie', 'Junior', 'Pro', 'Star', 'Legend'], count: 'count',
    howMany: 'How many pucks?', after: n => `What comes after ${n}?`, afterSay: n => `What number comes after ${n}?`,
    plus: 'plus', minus: 'minus', times: 'times', makes: (a, op, t) => `${a} ${op} what makes ${t}?`,
    mv_pass: 'PASS', mv_deke: 'DEKE', mv_shoot: 'SHOOT', mv_poke: 'POKE-CHECK', mv_save: 'SAVE',
    h_pass: 'Get it right to pass to Pedro!', h_deke: 'Get it right to skate past the Grinch!', h_shoot: 'Get it right to make the goalie dizzy!',
    h_poke: 'Get it right to steal the puck!', h_save: 'Get it right to see where he will shoot!',
    yourPuck: 'YOUR PUCK!', theyAttack: 'GRINCHES ATTACK!', attackN: (n, t) => `Attack ${n} of ${t}`, overtime: 'Overtime! Tied game',
    praise: ['Yes!', 'Great!', 'Super!', 'You got it!'], its: n => `It's ${n}`, yes: 'YES!', itsShow: n => `It's ${n}!`,
    intercepted: 'INTERCEPTED!', interceptedSub: 'A Grinch grabbed the pass', stolen: 'STOLEN!', stolenSub: 'The Grinch took the puck',
    pokeSub: 'Great poke-check, Milan!', grinchGoal: 'GRINCH GOAL', grinchGoalSub: 'They scored. Get it back!',
    saved: 'SAVED!', savedBy: s => `${s} by the Grinch`, saves: ['Blocker save', 'Glove save', 'Pad save', 'Pad save'],
    goal: 'GOAL!!!', goalSay: 'Goal!', tooFast: 'Too fast for the goalie!', whatCurve: 'What a curve!', milanScores: 'Milan scores!', curve: 'CURVE!',
    dizzyPick: 'The goalie is dizzy! Pick a corner!', pick: 'Pick a corner!', pickTip: 'Tap a corner, or swipe with a bend to curve the puck',
    shootSay: 'Pick a corner and shoot!',
    gWatch: 'Watch the Grinch! Tap a corner to save!', gQuick: 'Be quick! Tap a corner to save!', gAim: 'He is aiming here!',
    gSaySeen: 'Watch! He is aiming there!', gSayQuick: 'Be quick!', save: 'SAVE!', saveBy: s => `${s} by Milan!`, stretch: 'What a stretch!',
    gSaves: ['Blocker save', 'Glove save', 'Pad save', 'Pad save'],
    grinches: 'GRINCHES', final: 'FINAL SCORE', win: 'MILAN WINS THE CUP!', tie: 'A TIE! GREAT GAME!', lose: 'The Grinches won this time!',
    rightOf: (r, t) => `${r} right answers out of ${t}`, again: 'PLAY AGAIN', menu: 'MENU',
    winSay: 'You win the cup!', tieSay: 'A tie! Great game!', loseSay: 'The Grinches won this time. Try again!',
    vs: 'Milan vs the Grinches', subtitle: 'Milan vs the Grinches · every move is a maths question', mathsLevel: 'Maths level',
    voiceOn: 'Voice: ON', voiceOff: 'Voice: OFF', play: 'PLAY!', madeBy: 'Made by Pedro & Rodrigo', tapStart: 'TAP TO START',
    levelSay: n => `${n} level`, voiceSay: 'Voice on', langSay: 'English', parents: 'Parents',
  },
  fr: {
    levels: ['Recrue', 'Junior', 'Pro', 'Étoile', 'Légende'], count: 'compter',
    howMany: 'Combien de rondelles ?', after: n => `Qu'est-ce qui vient après ${n} ?`, afterSay: n => `Quel nombre vient après ${n} ?`,
    plus: 'plus', minus: 'moins', times: 'fois', makes: (a, op, t) => `${a} ${op} combien égale ${t} ?`,
    mv_pass: 'PASSE', mv_deke: 'FEINTE', mv_shoot: 'LANCER', mv_poke: 'VOLE-LA', mv_save: 'ARRÊT',
    h_pass: 'Bonne réponse : passe à Pedro !', h_deke: 'Bonne réponse : tu déjoues le Grinch !', h_shoot: 'Bonne réponse : le gardien est étourdi !',
    h_poke: 'Bonne réponse : tu voles la rondelle !', h_save: 'Bonne réponse : tu vois où il va lancer !',
    yourPuck: 'À TOI LA RONDELLE !', theyAttack: 'LES GRINCH ATTAQUENT !', attackN: (n, t) => `Attaque ${n} sur ${t}`, overtime: 'Prolongation ! Égalité',
    praise: ['Oui !', 'Bravo !', 'Super !', 'Bien joué !'], its: n => `C'est ${n}`, yes: 'OUI !', itsShow: n => `C'est ${n} !`,
    intercepted: 'INTERCEPTÉE !', interceptedSub: 'Un Grinch a pris la passe', stolen: 'VOLÉE !', stolenSub: 'Le Grinch a pris la rondelle',
    pokeSub: 'Beau vol de rondelle, Milan !', grinchGoal: 'BUT DES GRINCH', grinchGoalSub: 'Ils ont compté. On se reprend !',
    saved: 'ARRÊTÉ !', savedBy: s => `${s} du Grinch`, saves: ['Arrêt du bouclier', 'Arrêt de la mitaine', 'Arrêt de la jambière', 'Arrêt de la jambière'],
    goal: 'BUT !!!', goalSay: 'But !', tooFast: 'Trop rapide pour le gardien !', whatCurve: 'Quel effet !', milanScores: 'Milan compte !', curve: 'EFFET !',
    dizzyPick: 'Le gardien est étourdi ! Choisis un coin !', pick: 'Choisis un coin !', pickTip: "Touche un coin, ou glisse en courbe pour donner de l'effet",
    shootSay: 'Choisis un coin et lance !',
    gWatch: 'Regarde le Grinch ! Touche un coin pour arrêter !', gQuick: 'Vite ! Touche un coin pour arrêter !', gAim: 'Il vise ici !',
    gSaySeen: 'Regarde ! Il vise là !', gSayQuick: 'Vite !', save: 'ARRÊT !', saveBy: s => `${s} de Milan !`, stretch: 'Quel étirement !',
    gSaves: ['Arrêt du bouclier', 'Arrêt de la mitaine', 'Arrêt de la jambière', 'Arrêt de la jambière'],
    grinches: 'GRINCH', final: 'POINTAGE FINAL', win: 'MILAN GAGNE LA COUPE !', tie: 'ÉGALITÉ ! BEAU MATCH !', lose: 'Les Grinch ont gagné cette fois !',
    rightOf: (r, t) => `${r} bonnes réponses sur ${t}`, again: 'REJOUER', menu: 'MENU',
    winSay: 'Tu gagnes la coupe !', tieSay: 'Égalité ! Beau match !', loseSay: 'Les Grinch ont gagné cette fois. Essaie encore !',
    vs: 'Milan contre les Grinch', subtitle: 'Milan contre les Grinch · chaque jeu est une question de maths', mathsLevel: 'Niveau de maths',
    voiceOn: 'Voix : OUI', voiceOff: 'Voix : NON', play: 'JOUER !', madeBy: 'Fait par Pedro et Rodrigo', tapStart: 'TOUCHE POUR COMMENCER',
    levelSay: n => `Niveau ${n}`, voiceSay: 'Voix activée', langSay: 'Français', parents: 'Parents',
  },
};
/** A piece of player-facing text in the chosen language; a function entry is called with args. */
function T(key, ...args) { const v = key in STR[lang] ? STR[lang][key] : STR.en[key]; return typeof v === 'function' ? v(...args) : v; }

// ---- Voice: questions are always written; read aloud when Voice is on -----------------------
const synth = window.speechSynthesis || null;
let voiceOn = store.get('voice', true), voice = null;
/** The best installed voice for the language: a Canadian French voice first for French. */
function pickVoice() {
  if (!synth) return;
  const vs = synth.getVoices(), is = re => v => re.test(v.lang);
  voice = lang === 'fr'
    ? vs.find(is(/^fr[-_]CA/i)) || vs.find(is(/^fr/i)) || null
    : vs.find(v => /^en[-_]US/i.test(v.lang) && /samantha|aria|jenny|google us|female/i.test(v.name))
      || vs.find(is(/^en[-_]US/i)) || vs.find(is(/^en/i)) || null;
}
if (synth) { pickVoice(); if (synth.addEventListener) synth.addEventListener('voiceschanged', pickVoice); }
function setLang(l) { lang = l; store.set('lang', l); pickVoice(); }
/** Reads a line aloud when Voice is on (or when asked with force, from the speaker button). */
function say(line, force = false) {
  if (!synth || muted || (!voiceOn && !force)) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(line);
  u.lang = voice ? voice.lang : (lang === 'fr' ? 'fr-CA' : 'en-US'); if (voice) u.voice = voice; u.rate = 0.85; u.pitch = 1.1;
  u.onend = u.onerror = () => { if (audio && audio.ac.state !== 'running') audio.ac.resume().catch(() => {}); };
  synth.speak(u);
}

// ---- Maths: 15 steps of difficulty, 3 per level --------------------------------------------
const LEVEL_EX = [null, '3 + 4', '13 − 6', '7 + ? = 10', '5 × 3']; // Rookie's example is the word "count"
/** A question: on-screen text, the line read aloud, the answer, and a language-free key for the parent page. */
const Q = (text, line, ans, key, extra) => Object.assign({ text, line, ans, key }, extra || {});
const add = (a, b) => Q(`${a} + ${b} = ?`, `${a} ${T('plus')} ${b}`, a + b, `${a}+${b}`);
const sub = (a, b) => Q(`${a} − ${b} = ?`, `${a} ${T('minus')} ${b}`, a - b, `${a}-${b}`);
const mul = (a, b) => Q(`${a} × ${b} = ?`, `${a} ${T('times')} ${b}`, a * b, `${a}x${b}`);
const howMany = n => Q(T('howMany'), T('howMany'), n, `count ${n}`, { count: n });
const missingAdd = (a, c) => Q(`${a} + ? = ${c}`, T('makes', a, T('plus'), c), c - a, `${a}+?=${c}`);
const TIERS = [
  () => howMany(ri(1, 5)),
  () => howMany(ri(3, 10)),
  () => { const n = ri(1, 19); return Q(T('after', n), T('afterSay', n), n + 1, `after ${n}`); },
  () => { const a = ri(1, 4); return add(a, ri(1, 5 - a)); },
  () => { const a = ri(1, 9); return add(a, ri(1, 10 - a)); },
  () => { const a = ri(3, 10); return sub(a, ri(1, a - 1)); },
  () => { const a = ri(2, 9); return add(a, ri(2, 12 - a)); },
  () => { const a = ri(5, 15); return add(a, ri(2, 20 - a)); },
  () => { const a = ri(11, 20); return sub(a, ri(2, 10)); },
  () => { const a = ri(2, 10); return add(a, a); },
  () => { const t = rng() < 0.5 ? 10 : 20; return missingAdd(t === 10 ? ri(1, 9) : ri(6, 19), t); },
  () => {
    if (rng() < 0.5) { const a = ri(2, 12); return missingAdd(a, ri(a + 2, 20)); }
    const c = ri(8, 20), d = ri(1, c - 2); return Q(`${c} − ? = ${d}`, T('makes', c, T('minus'), d), c - d, `${c}-?=${d}`);
  },
  () => mul(ri(1, 10), pickR([2, 10])),
  () => mul(ri(1, 10), 5),
  () => mul(ri(2, 10), pickR([2, 3, 5, 10])),
];
/** Four choices: the answer plus near misses (never below min), in a random order. */
function choicesFor(ans, min) {
  const close = [], far = [];
  for (const o of [-1, 1, -2, 2]) if (ans + o >= min) close.push(ans + o);
  for (const o of [-3, 3, 10, -10]) if (ans + o >= min) far.push(ans + o);
  const out = [ans];
  for (const v of shuffle(close).concat(shuffle(far))) if (out.length < 4 && !out.includes(v)) out.push(v);
  for (let k = ans + 4; out.length < 4; k++) if (!out.includes(k)) out.push(k);
  return shuffle(out);
}
/** A question for this move: chosen level, the move's difficulty (0-2), and the auto-adjust. */
function makeQuestion(lvl, moveTier, adj) {
  const idx = clamp(lvl * 3 + moveTier + adj, 0, TIERS.length - 1);
  const q = TIERS[idx]();
  q.choices = choicesFor(q.ans, idx <= 2 ? 1 : 0); q.idx = idx;
  return q;
}

// ---- The rink (seen from above, players stand on it) ----------------------------------------
const RINK = { x: 60, y: 180, w: 1160, h: 368, cy: 364 };
const NET_US = 150, NET_THEM = 1130;
const KITS = {
  milan: { jersey: '#ffd600', dark: '#c79a00', num: '14', numC: '#111', pants: '#222', head: 'kid' },
  pedro: { jersey: '#2e9e44', dark: '#1b6b2c', num: 'P', numC: '#fff', pants: '#1b4d23', head: 'elf', hat: '#2e9e44', hatDark: '#1b6b2c' },
  rodrigo: { jersey: '#e53935', dark: '#a41f1c', num: 'R', numC: '#fff', pants: '#6d1210', head: 'elf', hat: '#e53935', hatDark: '#a41f1c', goalie: true },
  grinch: { jersey: '#7b2cbf', dark: '#4a148c', num: 'G', numC: '#c6ff5e', pants: '#2b0b4d', head: 'grinch' },
  milanG: { jersey: '#ffd600', dark: '#c79a00', num: '14', numC: '#111', pants: '#222', head: 'kid', goalie: true },
  grinchG: { jersey: '#7b2cbf', dark: '#4a148c', num: 'G', numC: '#c6ff5e', pants: '#2b0b4d', head: 'grinch', goalie: true },
};
function makeActors() {
  const a = (kit, face) => ({ kit: KITS[kit], x: 0, y: 0, face, from: null, to: null });
  return { milan: a('milan', 1), pedro: a('pedro', 1), rod: a('rodrigo', 1), g1: a('grinch', -1), g2: a('grinch', -1), gg: a('grinchG', -1) };
}

function drawRink() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0e1a3a'); g.addColorStop(1, '#1f3466'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  drawSnow();
  const { x, y, w, h, cy } = RINK;
  blob('#16213e', () => ctx.roundRect(x - 12, y - 12, w + 24, h + 24, 130), 0); // boards
  blob('#ffd54f', () => ctx.roundRect(x - 5, y - 5, w + 10, h + 10, 124), 0);
  blob('#eef7ff', () => ctx.roundRect(x, y, w, h, 120), 0);
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 120); ctx.clip();
  ctx.fillStyle = 'rgba(180,215,245,0.35)'; for (let i = 0; i < 9; i++) ctx.fillRect(x, y + 20 + i * 40, w, 2); // ice scratches
  ctx.fillStyle = '#d32f2f'; ctx.fillRect(638, y, 5, h); // center line
  ctx.fillStyle = '#1e5fbf'; ctx.fillRect(470, y, 9, h); ctx.fillRect(801, y, 9, h); // blue lines
  ctx.fillStyle = '#d32f2f'; ctx.fillRect(NET_US - 2, y, 3, h); ctx.fillRect(NET_THEM - 1, y, 3, h); // goal lines
  ctx.lineWidth = 4; ctx.strokeStyle = '#1e5fbf'; ctx.beginPath(); ctx.arc(640, cy, 70, 0, 7); ctx.stroke();
  ctx.fillStyle = '#1e5fbf'; ctx.beginPath(); ctx.arc(640, cy, 7, 0, 7); ctx.fill();
  for (const [fx, fy] of [[300, 270], [300, 458], [980, 270], [980, 458]]) {
    ctx.strokeStyle = 'rgba(211,47,47,0.7)'; ctx.beginPath(); ctx.arc(fx, fy, 44, 0, 7); ctx.stroke();
    ctx.fillStyle = '#d32f2f'; ctx.beginPath(); ctx.arc(fx, fy, 7, 0, 7); ctx.fill();
  }
  ctx.fillStyle = 'rgba(100,170,240,0.45)'; // creases
  ctx.beginPath(); ctx.arc(NET_US, cy, 58, -Math.PI / 2, Math.PI / 2); ctx.fill();
  ctx.beginPath(); ctx.arc(NET_THEM, cy, 58, Math.PI / 2, Math.PI * 1.5); ctx.fill();
  // center logo: a puck with "14"
  ctx.globalAlpha = 0.18; textO('ELF HOCKEY', 640, cy, 30, '#1e5fbf', 'center', '#eef7ff'); ctx.globalAlpha = 1;
  ctx.restore();
  drawNetTop(NET_US, -1); drawNetTop(NET_THEM, 1);
}
/** A net seen from above; dir -1 has its back to the left boards. */
function drawNetTop(nx, dir) {
  const cy = RINK.cy, back = nx + dir * 34;
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(Math.min(nx, back), cy - 36, 34, 72);
  ctx.strokeStyle = 'rgba(120,120,140,0.6)'; ctx.lineWidth = 1;
  for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(Math.min(nx, back), cy - 36 + i * 12); ctx.lineTo(Math.max(nx, back), cy - 36 + i * 12); ctx.stroke(); }
  ctx.strokeStyle = '#d32f2f'; ctx.lineWidth = 6; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(nx, cy - 36); ctx.lineTo(back, cy - 36); ctx.lineTo(back, cy + 36); ctx.lineTo(nx, cy + 36); ctx.stroke();
}
function drawSnow() {
  const t = clock.now();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 60; i++) {
    const sp = 18 + (i * 37) % 30, x = ((i * 193.7) + Math.sin(t * 0.8 + i) * 18 + t * 6) % W;
    const y = ((i * 97.3) + t * sp) % (H + 20) - 10;
    ctx.beginPath(); ctx.arc(x, y, 1.5 + (i % 3), 0, 7); ctx.fill();
  }
}

// ---- People ---------------------------------------------------------------------------------
/** A head: 'kid' (Milan's helmet), 'elf' (pointy hat) or 'grinch' (grumpy and furry). */
function drawHead(kind, x, y, s, kit, opt = {}) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const face = opt.face || 1;
  if (kind === 'grinch') {
    ctx.fillStyle = '#5a8f29';
    for (let i = 0; i < 7; i++) { const a = Math.PI * (1.1 + i * 0.13); ctx.beginPath(); ctx.moveTo(Math.cos(a - 0.15) * 15, Math.sin(a - 0.15) * 15); ctx.lineTo(Math.cos(a) * 23, Math.sin(a) * 23); ctx.lineTo(Math.cos(a + 0.15) * 15, Math.sin(a + 0.15) * 15); ctx.fill(); }
    blob('#8bc34a', () => ctx.arc(0, 0, 16, 0, 7));
    ctx.fillStyle = '#fff59d'; ctx.beginPath(); ctx.ellipse(-6, 1, 4.5, 3.5, 0, 0, 7); ctx.ellipse(6, 1, 4.5, 3.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-6 + face, 2, 2, 0, 7); ctx.arc(6 + face, 2, 2, 0, 7); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-12, -7); ctx.lineTo(-3, -2); ctx.moveTo(12, -7); ctx.lineTo(3, -2); ctx.stroke(); // cross brows
    ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 14, 6, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke(); // frown
    ctx.fillStyle = '#4e7a22'; ctx.beginPath(); ctx.arc(0, 6, 2.2, 0, 7); ctx.fill();
  } else {
    if (kind === 'elf') {
      for (const d of [-1, 1]) blob('#f2c7a5', () => { ctx.moveTo(d * 12, -4); ctx.lineTo(d * 25, -12); ctx.lineTo(d * 13, 5); ctx.closePath(); }, 2.5);
    }
    blob('#f2c7a5', () => ctx.arc(0, 0, 15, 0, 7));
    ctx.fillStyle = 'rgba(255,110,110,0.5)'; ctx.beginPath(); ctx.arc(-9, 6, 3.5, 0, 7); ctx.arc(9, 6, 3.5, 0, 7); ctx.fill();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(-5 + face, 0, 2.5, 0, 7); ctx.arc(5 + face, 0, 2.5, 0, 7); ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(0, 4, 6, 0.25, Math.PI - 0.25); ctx.stroke();
    if (kind === 'kid') {
      blob('#111', () => { ctx.arc(0, -1, 16.5, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); }, 2);
      ctx.fillStyle = '#ffd600'; ctx.fillRect(-2, -17, 4, 14);
    } else {
      blob(kit.hat, () => { ctx.moveTo(-16, -7); ctx.quadraticCurveTo(-4, -30, face * 26, -40); ctx.quadraticCurveTo(10, -20, 16, -7); ctx.closePath(); }, 2.5);
      blob(kit.hatDark, () => ctx.roundRect(-17, -11, 34, 7, 3), 2);
      blob('#fff', () => ctx.arc(face * 26, -40, 5, 0, 7), 2);
    }
  }
  if (opt.mask) { // goalie cage
    ctx.strokeStyle = 'rgba(60,60,70,0.85)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); for (const yy of [3, 9]) { ctx.moveTo(-11, yy); ctx.lineTo(11, yy); } for (const xx of [-5, 0, 5]) { ctx.moveTo(xx, -2); ctx.lineTo(xx, 13); } ctx.stroke();
  }
  ctx.restore();
}
/** A player standing on the ice; (x, y) is between the skates. */
function drawPlayer(p, s = 1, opt = {}) {
  const k = p.kit, f = p.face, goalie = !!k.goalie;
  ctx.save(); ctx.translate(p.x, p.y); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.beginPath(); ctx.ellipse(0, 2, goalie ? 34 : 26, 7, 0, 0, 7); ctx.fill();
  // stick, behind the body
  ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(f * 6, -46); ctx.lineTo(f * 30, -4); ctx.stroke();
  blob('#222', () => ctx.roundRect(f > 0 ? 26 : -44, -7, 18, 7, 3), 2);
  blob('#444', () => ctx.roundRect(-17, -9, 15, 8, 3), 2); blob('#444', () => ctx.roundRect(2, -9, 15, 8, 3), 2); // skates
  ctx.fillStyle = '#cfd8dc'; ctx.fillRect(-18, -1, 17, 2); ctx.fillRect(1, -1, 17, 2);
  if (goalie) { blob('#fafafa', () => ctx.roundRect(-22, -42, 20, 36, 6)); blob('#fafafa', () => ctx.roundRect(2, -42, 20, 36, 6)); ctx.fillStyle = k.dark; ctx.fillRect(-20, -30, 16, 4); ctx.fillRect(4, -30, 16, 4); }
  else blob(k.pants, () => ctx.roundRect(-14, -34, 28, 26, 7));
  blob(k.jersey, () => ctx.roundRect(goalie ? -24 : -20, -68, goalie ? 48 : 40, 36, 11));
  ctx.fillStyle = k.dark; ctx.fillRect(goalie ? -22 : -18, -40, goalie ? 44 : 36, 5);
  text(k.num, 0, -53, 17, k.numC);
  blob(k.dark, () => ctx.arc(f * 10, -44, 6, 0, 7), 2); // gloves on the stick
  if (goalie) blob('#fafafa', () => ctx.roundRect(-f * 34 - 10, -64, 20, 24, 5), 2); // the other glove / blocker
  ctx.restore();
  drawHead(k.head, p.x, p.y - 82 * s, s, k, { face: f, mask: goalie });
  if (opt.dizzy) drawDizzy(p.x, p.y - 112 * s, s);
}
function drawDizzy(x, y, s) {
  const t = clock.now() * 3;
  for (let i = 0; i < 3; i++) {
    const a = t + i * 2.1, sx = x + Math.cos(a) * 26 * s, sy = y + Math.sin(a) * 8 * s;
    drawStar(sx, sy, 8 * s, '#ffd54f');
  }
}
function drawStar(x, y, r, c) {
  blob(c, () => { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); }, 2);
}
function drawPuck(x, y, s = 1) {
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.ellipse(x, y, 10 * s, 5.5 * s, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#444'; ctx.beginPath(); ctx.ellipse(x, y - 1.5 * s, 9 * s, 4 * s, 0, 0, 7); ctx.fill();
}
function drawTrophy(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  blob('#ffca28', () => { ctx.moveTo(-26, -40); ctx.lineTo(26, -40); ctx.quadraticCurveTo(26, 0, 0, 6); ctx.quadraticCurveTo(-26, 0, -26, -40); });
  ctx.lineWidth = 5; ctx.strokeStyle = '#ffca28'; ctx.beginPath(); ctx.arc(-28, -26, 10, Math.PI * 0.5, Math.PI * 1.5); ctx.arc(28, -26, 10, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
  blob('#ffca28', () => ctx.rect(-5, 4, 10, 14)); blob('#8d6e63', () => ctx.roundRect(-20, 18, 40, 12, 3));
  ctx.restore();
}
function drawSpeaker(x, y, on, r = 26) {
  blob(on ? '#ffd54f' : '#cfd8dc', () => ctx.arc(x, y, r, 0, 7));
  blob(INK, () => { ctx.moveTo(x - 12, y - 6); ctx.lineTo(x - 5, y - 6); ctx.lineTo(x + 4, y - 13); ctx.lineTo(x + 4, y + 13); ctx.lineTo(x - 5, y + 6); ctx.lineTo(x - 12, y + 6); ctx.closePath(); }, 0);
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  if (on) { ctx.beginPath(); ctx.arc(x + 5, y, 8, -0.8, 0.8); ctx.stroke(); ctx.beginPath(); ctx.arc(x + 5, y, 14, -0.8, 0.8); ctx.stroke(); }
  else { ctx.beginPath(); ctx.moveTo(x + 9, y - 7); ctx.lineTo(x + 19, y + 7); ctx.moveTo(x + 19, y - 7); ctx.lineTo(x + 9, y + 7); ctx.stroke(); }
}
function drawHome(x, y) {
  blob('#d6e4ff', () => ctx.arc(x, y, 26, 0, 7));
  blob(INK, () => { ctx.moveTo(x - 13, y); ctx.lineTo(x, y - 13); ctx.lineTo(x + 13, y); ctx.lineTo(x + 9, y); ctx.lineTo(x + 9, y + 12); ctx.lineTo(x - 9, y + 12); ctx.lineTo(x - 9, y); ctx.closePath(); }, 0);
}
function button(r, label, fill, size = 36, sub = null) {
  blob('rgba(0,0,0,0.25)', () => ctx.roundRect(r.x, r.y + 6, r.w, r.h, 26), 0);
  blob(fill, () => ctx.roundRect(r.x, r.y, r.w, r.h, 26), 4);
  if (sub) { text(label, r.x + r.w / 2, r.y + r.h * 0.38, size, INK); text(sub, r.x + r.w / 2, r.y + r.h * 0.74, size * 0.62, '#37474f'); }
  else text(label, r.x + r.w / 2, r.y + r.h / 2 + 2, size, INK);
}

// ---- Confetti (looks only) ------------------------------------------------------------------
const fx = [];
function confetti(x, y, n = 90) {
  const cols = ['#ffd600', '#2e9e44', '#e53935', '#29b6f6', '#fff'];
  for (let i = 0; i < n; i++) { const a = vrand() * Math.PI * 2, v = 200 + vrand() * 420; fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 250, c: cols[i % 5], life: 1.6 + vrand(), r: vrand() * 6 }); }
}
function updateFx(dt) {
  for (const p of fx) { p.vy += 600 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.99; p.life -= dt; p.r += dt * 8; }
  for (let i = fx.length - 1; i >= 0; i--) if (fx[i].life <= 0) fx.splice(i, 1);
}
function drawFx() { for (const p of fx) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-5, -3, 10, 6); ctx.restore(); } }

// ---- The match ------------------------------------------------------------------------------
const MOVES = { us: ['pass', 'deke', 'shoot'], them: ['poke', 'save'] };
const MOVE = { pass: { tier: 0 }, deke: { tier: 1 }, shoot: { tier: 2 }, poke: { tier: 1 }, save: { tier: 2 } }; // labels and hints: T('mv_' + m), T('h_' + m)
const ANS = [0, 1, 2, 3].map(i => ({ x: 95 + i * 280, y: 572, w: 250, h: 124 }));
const HOME = { x: 44, y: 34, r: 26 }, VOICE = { x: 1236, y: 34, r: 26 }, REPEAT = { x: 985, y: 115, r: 26 };
let scene = 'start', level = clamp(store.get('level', tune.defaultLevel), 0, 4), trophies = store.get('trophies', 0);
let M = null, sceneT = 0;

function newMatch() {
  reseed();
  M = { score: { us: 0, them: 0 }, done: 0, ot: 0, side: 'us', move: 0, phase: 'intro', pt: 0, q: null, pick: -1, right: false,
    stats: { right: 0, total: 0 }, adj: 0, sr: 0, sw: 0, view: 'rink', banner: null, script: null, shot: null,
    A: makeActors(), puck: { x: 0, y: 0, holder: null, from: null, to: null } };
  scene = 'match'; startPossession();
}
function place(a, x, y, face) { a.x = x; a.y = y; a.from = a.to = null; if (face) a.face = face; }
function startPossession() {
  const A = M.A, P = M.puck;
  place(A.rod, 195, RINK.cy, 1); place(A.gg, 1092, RINK.cy, -1);
  if (M.side === 'us') {
    place(A.milan, 420, 410, 1); place(A.pedro, 560, 265, 1); place(A.g1, 760, 385, -1); place(A.g2, 900, 255, -1); P.holder = A.milan;
  } else {
    place(A.g1, 880, 370, -1); place(A.g2, 760, 250, -1); place(A.milan, 560, 410, 1); place(A.pedro, 500, 260, 1); P.holder = A.g1;
  }
  P.from = P.to = null; M.view = 'rink'; M.move = 0; M.phase = 'intro'; M.pt = 0; M.q = null;
  const n = Math.min(tune.possessions, Math.floor(M.done / 2) + 1);
  M.introSub = M.ot ? T('overtime') : T('attackN', n, tune.possessions);
  M.introText = M.side === 'us' ? T('yourPuck') : T('theyAttack');
  sfx.whistle();
}
const curMove = () => MOVES[M.side][M.move];
function ask() {
  const mv = curMove();
  M.q = makeQuestion(level, MOVE[mv].tier, M.adj); M.phase = 'ask'; M.pt = 0; M.pick = -1; M.askedAt = performance.now();
  say(M.q.line);
}
// ---- What the parent page reads: every answer and every match, kept on this device only ------
const LOG_MAX = 3000, MATCH_MAX = 400;
function logAnswer(q, got, ok) {
  const log = store.get('log', []);
  log.push({ t: Date.now(), lv: level, i: q.idx, k: q.key, a: q.ans, g: got, ok: ok ? 1 : 0, ms: Math.round(performance.now() - M.askedAt), l: lang });
  store.set('log', log.slice(-LOG_MAX));
}
function logMatch() {
  const list = store.get('matches', []);
  list.push({ t: Date.now(), lv: level, us: M.score.us, them: M.score.them, r: M.stats.right, n: M.stats.total });
  store.set('matches', list.slice(-MATCH_MAX));
}
function answer(i) {
  if (M.phase !== 'ask') return;
  const right = M.q.choices[i] === M.q.ans;
  logAnswer(M.q, M.q.choices[i], right);
  M.pick = i; M.right = right; M.phase = 'feedback'; M.pt = 0; M.stats.total++;
  const range = Math.round(tune.adjustRange);
  if (right) { M.stats.right++; M.sw = 0; if (++M.sr >= tune.streakUp) { M.sr = 0; M.adj = Math.min(range, M.adj + 1); } }
  else { M.sr = 0; if (++M.sw >= tune.streakDown) { M.sw = 0; M.adj = Math.max(-range, M.adj - 1); } }
  if (right) { sfx.right(); say(T('praise')[Math.floor(vrand() * 4)]); }
  else { sfx.wrong(); say(T('its', M.q.ans)); }
}

// Scripted moves: each step tweens players and the puck over d seconds, then runs end().
function run(steps, done) { M.phase = 'anim'; M.script = { steps, i: -1, t: 0, done }; nextStep(); }
function nextStep() {
  const s = M.script; s.i++; s.t = 0;
  if (s.i >= s.steps.length) { M.script = null; s.done(); return; }
  s.steps[s.i].go();
}
function mv(a, x, y) { a.from = { x: a.x, y: a.y }; a.to = { x, y }; if (Math.abs(x - a.x) > 4) a.face = x > a.x ? 1 : -1; }
function puckTo(x, y) { const P = M.puck; P.holder = null; P.from = { x: P.x, y: P.y }; P.to = { x, y }; }
const stickOf = a => ({ x: a.x + a.face * 34, y: a.y - 3 });
function stepScript(dt) {
  const s = M.script; if (!s) return;
  const st = s.steps[s.i]; s.t += dt;
  const k = clamp(s.t / st.d, 0, 1), e = ease(k);
  for (const a of Object.values(M.A)) if (a.to) { a.x = lerp(a.from.x, a.to.x, e); a.y = lerp(a.from.y, a.to.y, e); }
  const P = M.puck; if (P.to) { P.x = lerp(P.from.x, P.to.x, k); P.y = lerp(P.from.y, P.to.y, k); }
  if (k >= 1) {
    for (const a of Object.values(M.A)) a.from = a.to = null;
    P.from = P.to = null;
    if (st.end) st.end();
    nextStep();
  }
}
function act(move, right) {
  const A = M.A, b = tune.beat, odds = { pass: ['passRight', 'passWrong'], deke: ['dekeRight', 'dekeWrong'], poke: ['pokeRight', 'pokeWrong'] };
  if (move === 'shoot') { beginShot(right); return; }
  if (move === 'save') { beginGoalie(right); return; }
  const ok = rng() < tune[odds[move][right ? 0 : 1]];
  const hold = a => () => { M.puck.holder = a; };
  if (move === 'pass') {
    if (ok) run([
      { d: b, go() { sfx.stick(); const t = stickOf(A.pedro); puckTo(t.x + 70, t.y - 8); mv(A.pedro, 630, 258); mv(A.milan, 680, 430); mv(A.g1, 820, 390); mv(A.g2, 950, 280); }, end: hold(A.pedro) },
      { d: b * 0.8, go() { sfx.stick(); puckTo(A.milan.x + 90, A.milan.y + 2); mv(A.milan, 700, 440); mv(A.pedro, 820, 245); }, end: hold(A.milan) },
    ], () => { M.move++; ask(); });
    else run([
      { d: b, go() { sfx.stick(); puckTo(600, 300); mv(A.g2, 570, 302); mv(A.milan, 600, 430); }, end: hold(A.g2) },
      { d: b, go() { sfx.skate(); mv(A.g2, 900, 300); } },
    ], () => result(T('intercepted'), T('interceptedSub'), false));
  } else if (move === 'deke') {
    if (ok) run([
      { d: b, go() { sfx.skate(); mv(A.milan, 820, 485); mv(A.g1, 780, 420); } },
      { d: b * 0.8, go() { mv(A.milan, 960, 400); mv(A.g1, 760, 440); } },
    ], () => { M.move++; ask(); });
    else run([
      { d: b * 0.8, go() { sfx.skate(); mv(A.milan, 780, 430); mv(A.g1, 800, 420); }, end() { sfx.stick(); M.puck.holder = A.g1; } },
      { d: b, go() { mv(A.g1, 1000, 360); mv(A.milan, 760, 450); } },
    ], () => result(T('stolen'), T('stolenSub'), false));
  } else if (move === 'poke') {
    if (ok) run([
      { d: b, go() { sfx.skate(); mv(A.g1, 650, 385); mv(A.milan, 600, 405); }, end() { sfx.stick(); M.puck.holder = A.milan; } },
      { d: b * 0.8, go() { mv(A.milan, 760, 430); mv(A.g1, 600, 340); } },
    ], () => result(T('stolen'), T('pokeSub'), true));
    else run([
      { d: b, go() { sfx.skate(); mv(A.g1, 520, 330); mv(A.milan, 610, 440); } },
      { d: b * 0.8, go() { mv(A.g1, 380, 345); mv(A.milan, 520, 430); } },
    ], () => { M.move++; ask(); });
  }
}
function beginShot(right) {
  M.view = 'shot'; M.phase = 'aim'; M.pt = 0;
  M.shot = { right, spot: -1, curve: 0, guess: -1, beat: false, saved: false, k: 0, dive: 0 };
  say(right ? T('dizzyPick') : T('shootSay'));
}
const NET = { top: 262, bot: 532 };
/** The 4 corners: 0 top left, 1 top right, 2 low left, 3 low right. */
const spotXY = i => ({ x: 640 + (i % 2 ? 1 : -1) * tune.netHalf * 0.62, y: i < 2 ? NET.top + 62 : NET.bot - 52 });
const spotAt = (x, y) => (y < (NET.top + NET.bot) / 2 ? 0 : 2) + (x >= 640 ? 1 : 0);
/** Shoots at a corner with curve (-1..1). The goalie's dive and the outcome are drawn from rng() now. */
function fire(spot, curve) {
  const S = M.shot; S.spot = spot; S.curve = curve;
  const reads = rng() < (S.right ? tune.keeperReadRight : tune.keeperReadWrong);
  S.guess = reads ? spot : (spot + 1 + Math.floor(rng() * 3)) % 4;
  const beatOdds = (S.right ? tune.beatRight : tune.beatWrong) + Math.min(1, Math.abs(curve)) * tune.curveBonus;
  S.beat = S.guess === spot && rng() < beatOdds;
  S.saved = S.guess === spot && !S.beat;
  M.phase = 'fly'; M.pt = 0; sfx.stick();
}
/** A swipe: the corner it points at, and how much it bends (the puck's curve). */
function swipeShot(sw) {
  const a = sw[0], z = sw[sw.length - 1];
  let ax = z.x, ay = z.y;
  if (z.y > NET.bot) { // the finger stopped short of the net: carry the line on to it; a long swipe goes high
    const dy = Math.min(-10, z.y - a.y);
    ax = a.x + (z.x - a.x) * (400 - a.y) / dy; ay = z.y - a.y < -240 ? NET.top + 60 : NET.bot - 50;
  }
  const len = Math.hypot(z.x - a.x, z.y - a.y) || 1;
  let dev = 0; // the farthest the finger strayed from a straight line, signed
  for (const p of sw) { const d = ((p.x - a.x) * (z.y - a.y) - (p.y - a.y) * (z.x - a.x)) / len; if (Math.abs(d) > Math.abs(dev)) dev = d; }
  fire(spotAt(ax, ay), clamp(-dev / len * tune.curveGain, -1, 1));
}
// ---- Milan in goal: a Grinch shoots at one of the 4 corners; Milan taps a corner to save ----
/** After the SAVE question. A right answer shows where the Grinch aims and slows his shot. */
function beginGoalie(right) {
  M.view = 'goalie'; M.phase = 'gwind'; M.pt = 0;
  M.save = { right, target: Math.floor(rng() * 4), pick: -1, pickT: 0, k: 0, saved: false, stretch: false };
  say(right ? T('gSaySeen') : T('gSayQuick'));
}
/** Milan moves to a corner: free to change during the wind-up, one try once the puck is flying. */
function pickSave(i) {
  const G = M.save;
  if (G.pick === i || (M.phase === 'gfly' && G.pick >= 0)) return;
  G.pick = i; G.pickT = clock.now(); sfx.skate();
}
function goalieInput(tap) {
  if (tap && tap.y > 200 && tap.y < 620) pickSave(spotAt(tap.x, tap.y));
  for (let i = 0; i < 4; i++) if (pressed('Digit' + (i + 1))) pickSave(i);
}
/** The puck arrives: right corner saves (bar a small slip); the corner next to it can be a stretch save. */
function resolveSave() {
  const G = M.save, t = G.target, p = G.pick, near = p >= 0 && ((p ^ t) === 1 || (p ^ t) === 2); // same row or same column
  if (p === t) G.saved = rng() >= (G.right ? tune.gSlipRight : tune.gSlipWrong);
  else if (near) G.saved = G.stretch = rng() < (G.right ? tune.gStretchRight : tune.gStretchWrong);
  if (G.saved) { sfx.save(); confetti(640, 320, 50); result(T('save'), G.stretch ? T('stretch') : T('saveBy', T('gSaves')[p]), true); say(T('save')); }
  else { M.score.them++; result(T('grinchGoal'), T('grinchGoalSub'), false, 'them'); }
}

function result(textS, sub, good, kind = '') {
  M.phase = 'result'; M.pt = 0; M.banner = { text: textS, sub, good };
  if (kind === 'goal') { sfx.goal(); confetti(640, 300); say(T('goalSay')); }
  else if (kind === 'them') sfx.them();
  else if (good) { sfx.right(); }
}
function endPossession() {
  M.done++;
  if (M.done >= 2 * (tune.possessions + M.ot)) {
    if (M.score.us === M.score.them && M.ot < tune.overtimePairs) M.ot++;
    else { endMatch(); return; }
  }
  M.side = M.done % 2 === 0 ? 'us' : 'them';
  startPossession();
}
function endMatch() {
  scene = 'end'; sceneT = 0;
  const win = M.score.us > M.score.them;
  logMatch();
  if (win) { trophies++; store.set('trophies', trophies); sfx.win(); confetti(640, 250, 160); say(T('winSay')); }
  else if (M.score.us === M.score.them) say(T('tieSay'));
  else say(T('loseSay'));
}

function updateMatch(dt) {
  M.pt += dt;
  const tap = taps.shift();
  if (tap && inC(HOME, tap)) { sfx.tap(); if (synth) synth.cancel(); scene = 'title'; return; }
  if (tap && inC(VOICE, tap)) { voiceOn = !voiceOn; store.set('voice', voiceOn); sfx.tap(); if (!voiceOn && synth) synth.cancel(); return; }
  if (pressed('KeyM')) setMuted(!muted);
  switch (M.phase) {
    case 'intro':
      if (M.pt > 1.6 || (M.pt > 0.4 && (tap || pressed('Space') || pressed('Enter')))) ask();
      break;
    case 'ask': {
      if (tap && M.q && inC(REPEAT, tap)) { say(M.q.line, true); break; }
      if (tap) ANS.forEach((r, i) => { if (inR(r, tap)) answer(i); });
      for (let i = 0; i < 4; i++) if (pressed('Digit' + (i + 1)) || pressed('Numpad' + (i + 1))) answer(i);
      break;
    }
    case 'feedback':
      if (M.pt > tune.feedbackTime || (M.pt > 0.5 && tap)) { act(curMove(), M.right); }
      break;
    case 'anim': stepScript(dt); break;
    case 'aim': {
      const sw = swipes.shift();
      if (sw) swipeShot(sw);
      else if (tap && tap.y > 200 && tap.y < 620) fire(spotAt(tap.x, tap.y), 0); // a tap: that corner, no curve
      else for (let i = 0; i < 4; i++) if (pressed('Digit' + (i + 1))) { fire(i, 0); break; }
      break;
    }
    case 'fly': {
      const S = M.shot; S.k = clamp(M.pt / tune.shotFlight, 0, 1);
      S.dive = ease(clamp((M.pt - tune.diveDelay) / tune.diveTime, 0, 1));
      if (S.k >= 1) {
        S.dive = 1;
        if (S.saved) { sfx.save(); result(T('saved'), T('savedBy', T('saves')[S.spot]), false); }
        else {
          M.score.us++;
          result(T('goal'), S.beat ? T('tooFast') : Math.abs(S.curve) > 0.3 ? T('whatCurve') : T('milanScores'), true, 'goal');
        }
      }
      break;
    }
    case 'gwind': // the Grinch winds up
      goalieInput(tap);
      if (M.pt >= (M.save.right ? tune.gWindRight : tune.gWindWrong)) { M.phase = 'gfly'; M.pt = 0; sfx.stick(); }
      break;
    case 'gfly': {
      const G = M.save;
      goalieInput(tap);
      G.k = clamp(M.pt / (G.right ? tune.gFlightRight : tune.gFlightWrong), 0, 1);
      if (G.k >= 1) resolveSave();
      break;
    }
    case 'result':
      if (M.pt > tune.resultTime || (M.pt > 0.8 && tap)) { M.banner = null; endPossession(); }
      break;
  }
}

// ---- Drawing the match ----------------------------------------------------------------------
function drawScoreboard() {
  blob('#16213e', () => ctx.roundRect(390, 6, 500, 48, 20), 3);
  blob('#ffd600', () => ctx.roundRect(396, 11, 190, 38, 15), 0);
  blob('#7b2cbf', () => ctx.roundRect(694, 11, 190, 38, 15), 0);
  text('MILAN', 470, 31, 24, INK); text(String(M.score.us), 560, 31, 30, INK);
  text(String(M.score.them), 720, 31, 30, '#fff'); text(T('grinches'), 795, 31, 22, '#c6ff5e');
  text('-', 640, 30, 30, '#fff');
  drawHome(HOME.x, HOME.y); drawSpeaker(VOICE.x, VOICE.y, voiceOn);
}
function drawCard() {
  const q = M.q, m = curMove(), label = T('mv_' + m);
  blob('#ffffff', () => ctx.roundRect(260, 62, 760, 108, 24), 4);
  blob(M.side === 'us' ? '#ffd600' : '#ef5350', () => ctx.roundRect(276, 72, 170, 34, 14), 2);
  text(label, 361, 90, label.length > 6 ? 19 : 24, INK);
  text(T('h_' + m), 640, 157, 17, '#546e7a', 'center', false);
  const done = M.phase === 'feedback';
  if (q.count) {
    text(q.text, 640, 88, 24, INK);
    const n = q.count, gap = 40, x0 = 640 - (n - 1) * gap / 2;
    for (let i = 0; i < n; i++) drawPuck(x0 + i * gap, 126, 1.5);
    if (done) textO(String(q.ans), 900, 120, 40, '#2e9e44', 'center', '#fff');
  } else {
    let s = q.text;
    if (done) s = s.replace('?', String(q.ans));
    text(s, 640, 112, s.length > 16 ? 44 : 56, done ? (M.right ? '#2e7d32' : '#c62828') : INK);
  }
  drawSpeaker(REPEAT.x, REPEAT.y, true, 22);
}
function drawAnswers() {
  const done = M.phase === 'feedback';
  ANS.forEach((r, i) => {
    const v = M.q.choices[i], isAns = v === M.q.ans;
    let fill = ['#ffe082', '#a5d6a7', '#90caf9', '#f48fb1'][i];
    if (done) fill = isAns ? '#66bb6a' : (i === M.pick ? '#e0e0e0' : 'rgba(255,255,255,0.5)');
    const lift = M.phase === 'ask' ? Math.sin(clock.now() * 3 + i) * 2 : 0;
    button({ x: r.x, y: r.y + lift, w: r.w, h: r.h }, String(v), fill, 72);
    if (done && i === M.pick && !isAns) { ctx.strokeStyle = '#c62828'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(r.x + 70, r.y + 30); ctx.lineTo(r.x + r.w - 70, r.y + r.h - 30); ctx.stroke(); }
  });
  if (done) {
    const msg = M.right ? T('yes') : T('itsShow', M.q.ans);
    textO(msg, 640, 540, 44, M.right ? '#a5ff9e' : '#fff59d');
  }
}
function drawMoveChips() {
  const list = MOVES[M.side], w = 230, gap = 50, x0 = 640 - (list.length * w + (list.length - 1) * gap) / 2;
  list.forEach((m, i) => {
    const x = x0 + i * (w + gap), now = i === M.move, past = i < M.move;
    blob(now ? (M.side === 'us' ? '#ffd600' : '#ef5350') : past ? '#a5d6a7' : 'rgba(255,255,255,0.35)', () => ctx.roundRect(x, 600, w, 64, 24), 3);
    text((past ? '✓ ' : '') + T('mv_' + m), x + w / 2, 633, 26, INK);
    if (i < list.length - 1) text('▶', x + w + gap / 2, 633, 28, '#fff');
  });
}
function drawBanner(t, sub, good) {
  const s = 1 + Math.max(0, 0.25 - M.pt) * 2;
  ctx.save(); ctx.translate(640, M.view !== 'rink' ? 625 : 330); ctx.scale(s, s); // below the net on the shot screen
  blob(good ? 'rgba(46,158,68,0.92)' : 'rgba(74,20,140,0.9)', () => ctx.roundRect(-360, -78, 720, 150, 40), 5);
  textO(t, 0, -20, 68, good ? '#ffd600' : '#fff');
  text(sub, 0, 40, 28, '#fff');
  ctx.restore();
}
function drawRinkView() {
  drawRink();
  const A = M.A, P = M.puck;
  if (P.holder) { const s = stickOf(P.holder); P.x = s.x; P.y = s.y; }
  const list = Object.values(A).sort((a, b) => a.y - b.y);
  for (const a of list) drawPlayer(a);
  drawPuck(P.x, P.y);
  if (M.side === 'us' && (M.phase === 'ask' || M.phase === 'feedback')) { // a yellow ring under Milan
    ctx.strokeStyle = 'rgba(255,214,0,0.8)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(A.milan.x, A.milan.y, 34, 10, 0, 0, 7); ctx.stroke();
  }
}
/** Crowd, boards, ice and the net, seen from the shooter. cheer bounces the crowd; glow lights a spot in the net. */
function drawArena(cheer, glow, rgb) {
  const nh = tune.netHalf, L = 640 - nh, R = 640 + nh;
  const g = ctx.createLinearGradient(0, 0, 0, 220); g.addColorStop(0, '#0e1a3a'); g.addColorStop(1, '#2a3f7a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 220);
  for (let i = 0; i < 60; i++) { // the crowd
    const x = (i * 97) % 1300, y = 120 + (i % 4) * 22, c = ['#ffd600', '#7b2cbf', '#2e9e44', '#e53935', '#90caf9'][i % 5];
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y + Math.sin(clock.now() * 4 + i) * (cheer ? 6 : 1.5), 11, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#fafafa'; ctx.fillRect(0, 205, W, 40); ctx.fillStyle = '#ffd54f'; ctx.fillRect(0, 238, W, 8);
  ctx.fillStyle = '#eef7ff'; ctx.fillRect(0, 246, W, H - 246);
  ctx.fillStyle = 'rgba(100,170,240,0.45)'; ctx.beginPath(); ctx.ellipse(640, NET.bot, nh + 70, 110, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#d32f2f'; ctx.fillRect(0, NET.bot - 2, W, 4);
  // net
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(L, NET.top, nh * 2, NET.bot - NET.top);
  ctx.strokeStyle = 'rgba(120,130,160,0.55)'; ctx.lineWidth = 1.5;
  for (let x = L; x <= R; x += 24) { ctx.beginPath(); ctx.moveTo(x, NET.top); ctx.lineTo(x, NET.bot); ctx.stroke(); }
  for (let y = NET.top; y <= NET.bot; y += 24) { ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke(); }
  if (glow) { const gr = ctx.createRadialGradient(glow.x, glow.y, 4, glow.x, glow.y, 90); gr.addColorStop(0, `rgba(${rgb},0.8)`); gr.addColorStop(1, `rgba(${rgb},0)`); ctx.fillStyle = gr; ctx.fillRect(L, NET.top, nh * 2, NET.bot - NET.top); }
  ctx.strokeStyle = '#d32f2f'; ctx.lineWidth = 12; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(L, NET.bot); ctx.lineTo(L, NET.top); ctx.lineTo(R, NET.top); ctx.lineTo(R, NET.bot); ctx.stroke();
}
function drawShotView() {
  const S = M.shot;
  drawArena(M.phase === 'result' && !S.saved, M.phase === 'result' && !S.saved ? spotXY(S.spot) : null, '255,214,0');
  if (M.phase === 'aim') { // the 4 corners to aim at
    const pulse = Math.sin(clock.now() * 4) * 4;
    for (let i = 0; i < 4; i++) {
      const p = spotXY(i);
      ctx.fillStyle = 'rgba(255,214,0,0.18)'; ctx.beginPath(); ctx.arc(p.x, p.y, 38 + pulse, 0, 7); ctx.fill();
      ctx.setLineDash([10, 8]); ctx.strokeStyle = 'rgba(230,170,0,0.95)'; ctx.lineWidth = 4; ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // puck: on Milan's stick, in flight (bowing with its curve), or where it ended
  const pk = k => {
    const SP = spotXY(S.spot);
    return { x: lerp(640, SP.x, k) + S.curve * tune.bulgePx * 4 * k * (1 - k), y: lerp(668, SP.y, k) - Math.sin(Math.PI * k) * 30, s: lerp(2.4, 1.4, k) };
  };
  let P = { x: 640, y: 668, s: 2.4 };
  if (M.phase !== 'aim') {
    P = pk(M.phase === 'fly' ? S.k : 1);
    if (M.phase === 'result' && S.saved) { // caught in the glove, knocked aside by the blocker, or dropped off a pad
      const SP = spotXY(S.spot);
      P = S.spot === 1 ? null : S.spot === 0 ? { x: SP.x - 150, y: SP.y + 40, s: 1.5 } : { x: SP.x + (SP.x > 640 ? -60 : 60), y: NET.bot + 60, s: 1.7 };
    }
  }
  const inNet = M.phase === 'result' && !S.saved;
  if (inNet) drawPuck(P.x, P.y, P.s); // behind the goalie, in the net
  drawGoalie({ kit: KITS.grinchG, pose: S.guess, d: S.guess < 0 ? 0 : S.dive * (S.beat ? 0.75 : 1), dizzy: S.right && (S.guess < 0 || S.dive === 0) });
  if (M.phase === 'fly' && Math.abs(S.curve) > 0.12) { // the spin: a fading yellow trail
    for (let j = 5; j >= 1; j--) {
      const q = pk(Math.max(0, S.k - j * 0.045));
      ctx.globalAlpha = 0.5 - j * 0.08; ctx.fillStyle = '#ffd600'; ctx.beginPath(); ctx.ellipse(q.x, q.y, 10 * q.s, 5.5 * q.s, 0, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (Math.abs(S.curve) > 0.3) textO(T('curve'), P.x + (S.curve > 0 ? 70 : -70), P.y - 30, 30, '#ffd600');
  }
  if (M.phase === 'aim') { // Milan's stick blade, yellow tape
    ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 20; ctx.beginPath(); ctx.moveTo(700, 684); ctx.lineTo(900, 600); ctx.stroke();
    ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 14; ctx.stroke();
    blob('#ffd600', () => ctx.roundRect(606, 672, 104, 26, 8), 3);
  }
  if (!inNet && P) drawPuck(P.x, P.y, P.s);
  if (M.phase === 'aim') {
    textO(S.right ? T('dizzyPick') : T('pick'), 640, 110, 38, S.right ? '#a5ff9e' : '#fff');
    textO(T('pickTip'), 640, 160, 24, '#fff');
  }
}
/** Which save the goalie makes on each corner (screen left is his blocker side, right his glove). */
/** A goalie facing the shooter (the Grinch on Milan's shots, Milan on theirs). He stands still with
 *  pose -1, else makes a hockey save toward that corner, d of the way (0-1): blocker (top left),
 *  glove (top right) or a pad kicked out (low corners). */
function drawGoalie(o) {
  const K = o.kit, g = o.pose, d = g < 0 ? 0 : o.d;
  const SP = g < 0 ? null : spotXY(g), side = g % 2 ? 1 : -1, low = g >= 2;
  const lean = g < 0 ? 0 : side * 22 * d, cx = 640 + lean, B = NET.bot;
  // leg pads: each stands upright; the pad on a low shot's side kicks out flat toward that corner
  const pad = (s) => {
    const kick = low && s === side ? d : 0;
    const hx = lerp(640 + s * 38, SP ? SP.x + s * -20 : 640, kick), hy = lerp(B - 75, B - 40, kick);
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(s * 1.35 * kick);
    blob('#fafafa', () => ctx.roundRect(-28, -75, 56, 150, 18), 4);
    ctx.fillStyle = K.jersey; ctx.fillRect(-26, -40, 52, 12); ctx.fillRect(-26, 20, 52, 12);
    ctx.restore();
  };
  ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.beginPath(); ctx.ellipse(640, B + 8, 130, 16, 0, 0, 7); ctx.fill();
  pad(-1); pad(1);
  // hands: blocker (screen left) and glove (screen right), reaching for the top corners
  const rest = { bl: { x: cx - 100, y: B - 175 }, gl: { x: cx + 100, y: B - 175 } };
  const bl = g === 0 ? { x: lerp(rest.bl.x, SP.x + 10, d), y: lerp(rest.bl.y, SP.y, d) } : rest.bl;
  const gl = g === 1 ? { x: lerp(rest.gl.x, SP.x - 10, d), y: lerp(rest.gl.y, SP.y, d) } : rest.gl;
  // stick, from the blocker hand down to the blade between the pads
  ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(bl.x, bl.y + 20); ctx.lineTo(cx - 20, B - 10); ctx.stroke();
  ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 9; ctx.stroke();
  blob('#5d4037', () => ctx.roundRect(cx - 70, B - 22, 120, 20, 6), 3);
  // body, arms and head
  for (const [hand, sx] of [[bl, -1], [gl, 1]]) {
    ctx.strokeStyle = INK; ctx.lineWidth = 30; ctx.beginPath(); ctx.moveTo(cx + sx * 55, B - 225); ctx.lineTo(hand.x, hand.y); ctx.stroke();
    ctx.strokeStyle = K.jersey; ctx.lineWidth = 23; ctx.stroke();
  }
  blob(K.jersey, () => ctx.roundRect(cx - 68, B - 250, 136, 118, 26), 4);
  ctx.fillStyle = K.dark; ctx.fillRect(cx - 66, B - 160, 132, 12);
  textO(K.num, cx, B - 200, 46, K.numC, 'center', K.dark);
  drawHead(K.head, cx, B - 282, 2.3, K, { face: 0, mask: true });
  // blocker: a white board on the back of the hand
  blob('#fafafa', () => ctx.roundRect(bl.x - 30, bl.y - 38, 60, 76, 10), 4);
  ctx.fillStyle = K.jersey; ctx.fillRect(bl.x - 26, bl.y - 8, 52, 10);
  // glove: a big catching mitt
  blob('#fafafa', () => ctx.ellipse(gl.x, gl.y, 38, 42, 0, 0, 7), 4);
  blob(K.jersey, () => ctx.ellipse(gl.x, gl.y + 4, 22, 26, 0, 0, 7), 3);
  if (o.dizzy) drawDizzy(cx, B - 345, 2.2);
}
/** Milan's net, seen from the Grinch shooter: Milan in goal, the 4 corners, the hint, the puck. */
function drawGoalieView() {
  const G = M.save, res = M.phase === 'result', tg = spotXY(G.target);
  drawArena(false, res && !G.saved ? tg : null, '239,83,80');
  if (!res) { // the corners Milan can cover; his pick is filled in
    for (let i = 0; i < 4; i++) {
      const p = spotXY(i), on = i === G.pick;
      ctx.fillStyle = on ? 'rgba(255,214,0,0.45)' : 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.arc(p.x, p.y, 40, 0, 7); ctx.fill();
      ctx.setLineDash([10, 8]); ctx.strokeStyle = on ? '#e6a800' : 'rgba(80,100,140,0.8)'; ctx.lineWidth = 4; ctx.stroke(); ctx.setLineDash([]);
    }
  }
  const hint = G.right && M.phase === 'gwind' && M.pt > tune.gHintAt;
  if (hint) { // the right answer's reward: where he is aiming
    const pulse = 0.5 + Math.sin(clock.now() * 10) * 0.5;
    ctx.setLineDash([14, 10]); ctx.strokeStyle = `rgba(229,57,53,${0.5 + pulse * 0.4})`; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(640, 660); ctx.lineTo(tg.x, tg.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(tg.x, tg.y, 46 + pulse * 8, 0, 7); ctx.stroke();
    textO(T('gAim'), tg.x, tg.y - 72, 28, '#ffcdd2', 'center', '#7f0000');
  }
  // the puck: on the Grinch's stick, flying, then in the net or stopped
  let P = { x: 640, y: 668, s: 2.4 };
  if (M.phase === 'gfly' || res) {
    const k = M.phase === 'gfly' ? G.k : 1;
    P = { x: lerp(640, tg.x, k), y: lerp(668, tg.y, k) - Math.sin(Math.PI * k) * 30, s: lerp(2.4, 1.4, k) };
    if (res && G.saved) P = G.pick === 1 && !G.stretch ? null : { x: tg.x + (tg.x > 640 ? 130 : -130), y: NET.bot + 55, s: 1.6 }; // caught, or knocked away
  }
  const inNet = res && !G.saved;
  if (inNet) drawPuck(P.x, P.y, P.s);
  drawGoalie({ kit: KITS.milanG, pose: G.pick, d: G.pick < 0 ? 0 : ease(clamp((clock.now() - G.pickT) / 0.18, 0, 1)) });
  if (M.phase === 'gwind') { // the Grinch's stick, purple tape, rocking as he winds up
    const w = Math.sin(clock.now() * 9) * 10;
    ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 20; ctx.beginPath(); ctx.moveTo(574 + w, 684); ctx.lineTo(380 + w, 590); ctx.stroke();
    ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 14; ctx.stroke();
    blob('#7b2cbf', () => ctx.roundRect(570 + w, 672, 104, 26, 8), 3);
    P.x += w * 0.3;
  }
  if (!inNet && P) drawPuck(P.x, P.y, P.s);
  if (!res) textO(G.right ? T('gWatch') : T('gQuick'), 640, 120, 36, G.right ? '#a5ff9e' : '#fff');
}
function drawMatch() {
  if (M.view === 'shot') drawShotView(); else if (M.view === 'goalie') drawGoalieView(); else drawRinkView();
  drawScoreboard();
  if (M.phase === 'intro') drawBanner(M.introText, M.introSub, M.side === 'us');
  if (M.view === 'rink' && (M.phase === 'ask' || M.phase === 'feedback')) { drawCard(); drawAnswers(); }
  else if (M.view === 'rink' && M.phase !== 'result') drawMoveChips();
  if (M.phase === 'result' && M.banner) drawBanner(M.banner.text, M.banner.sub, M.banner.good);
}

// ---- Title and end screens ------------------------------------------------------------------
const LVL = [0, 1, 2, 3, 4].map(i => ({ x: 179 + i * 188, y: 262, w: 170, h: 110 }));
const PLAY = { x: 690, y: 412, w: 280, h: 96 }, VOICE_BTN = { x: 310, y: 420, w: 330, h: 80 };
const AGAIN = { x: 360, y: 560, w: 300, h: 96 }, MENU = { x: 700, y: 560, w: 220, h: 96 };
function drawTitleBg() {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0e1a3a'); g.addColorStop(1, '#2a4f8f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); drawSnow();
  ctx.fillStyle = '#eef7ff'; ctx.beginPath(); ctx.ellipse(640, 760, 820, 200, 0, 0, 7); ctx.fill();
}
function drawCredits(y) {
  drawHead('elf', 465, y, 1.2, KITS.pedro, { face: -1 }); drawHead('elf', 815, y, 1.2, KITS.rodrigo, { face: 1 });
  text(T('madeBy'), 640, y + 4, 24, '#1b1b2f');
}
function begin() { startAudio(); scene = 'title'; sfx.tap(); }
function drawStart() {
  drawTitleBg();
  textO('ELF HOCKEY', 640, 210, 110, '#ffd600');
  text(T('vs'), 640, 300, 36, '#fff');
  drawPlayer({ kit: KITS.milan, x: 330, y: 610, face: 1 }, 1.6); drawPlayer({ kit: KITS.grinch, x: 950, y: 610, face: -1 }, 1.6);
  const a = 0.6 + Math.sin(clock.now() * 4) * 0.4;
  ctx.globalAlpha = a; textO(T('tapStart'), 640, 440, 52, '#fff'); ctx.globalAlpha = 1;
}
function drawTitle() {
  drawTitleBg();
  textO('ELF HOCKEY', 640, 82, 84, '#ffd600');
  text(T('subtitle'), 640, 150, 26, '#d6e4ff');
  text(T('mathsLevel'), 640, 225, 30, '#fff');
  LVL.forEach((r, i) => button(r, T('levels')[i], i === level ? '#ffd600' : '#d6e4ff', 30, LEVEL_EX[i] || T('count')));
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; const s = LVL[level]; ctx.beginPath(); ctx.roundRect(s.x - 7, s.y - 7, s.w + 14, s.h + 14, 30); ctx.stroke();
  button(VOICE_BTN, voiceOn ? T('voiceOn') : T('voiceOff'), voiceOn ? '#a5d6a7' : '#cfd8dc', 32);
  drawSpeaker(VOICE_BTN.x + 46, VOICE_BTN.y + 40, voiceOn, 22);
  button(PLAY, T('play'), '#ffd600', 52);
  drawTrophy(1080, 470, 1.1); text(`× ${trophies}`, 1150, 455, 36, '#fff', 'left');
  drawPlayer({ kit: KITS.milan, x: 120, y: 560, face: 1 }, 1.4);
  drawCredits(640);
  drawFlag(FLAG_EN, 'en', lang === 'en'); drawFlag(FLAG_FR, 'fr', lang === 'fr');
  button(PARENTS, T('parents'), '#d6e4ff', 24);
}
const FLAG_EN = { x: 1070, y: 16, w: 84, h: 56 }, FLAG_FR = { x: 1176, y: 16, w: 84, h: 56 };
const PARENTS = { x: 1090, y: 628, w: 160, h: 58 };
/** A flag button: a simple Union Jack for English, the tricolour for French. */
function drawFlag(r, code, sel) {
  ctx.save(); ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8); ctx.clip();
  if (code === 'fr') {
    const w = r.w / 3;
    ctx.fillStyle = '#0055a4'; ctx.fillRect(r.x, r.y, w, r.h); ctx.fillStyle = '#fff'; ctx.fillRect(r.x + w, r.y, w, r.h);
    ctx.fillStyle = '#ef4135'; ctx.fillRect(r.x + 2 * w, r.y, w + 1, r.h);
  } else {
    const x0 = r.x, y0 = r.y, x1 = r.x + r.w, y1 = r.y + r.h, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    ctx.fillStyle = '#012169'; ctx.fillRect(x0, y0, r.w, r.h);
    const lines = (pts, c, lw) => { ctx.strokeStyle = c; ctx.lineWidth = lw; ctx.beginPath(); for (const [a, b, c2, d] of pts) { ctx.moveTo(a, b); ctx.lineTo(c2, d); } ctx.stroke(); };
    const diag = [[x0, y0, x1, y1], [x1, y0, x0, y1]], cross = [[cx, y0, cx, y1], [x0, cy, x1, cy]];
    lines(diag, '#fff', r.h * 0.2); lines(diag, '#c8102e', r.h * 0.07);
    lines(cross, '#fff', r.h * 0.34); lines(cross, '#c8102e', r.h * 0.2);
  }
  if (!sel) { ctx.fillStyle = 'rgba(14,26,58,0.5)'; ctx.fillRect(r.x, r.y, r.w, r.h); }
  ctx.restore();
  ctx.lineWidth = sel ? 6 : 3; ctx.strokeStyle = sel ? '#ffd600' : INK; ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8); ctx.stroke();
}
function updateTitle() {
  const tap = taps.shift();
  for (let i = 0; i < 5; i++) if (pressed('Digit' + (i + 1))) { level = i; store.set('level', level); sfx.tap(); }
  if (pressed('KeyM')) setMuted(!muted);
  if (pressed('Enter') || pressed('Space')) { sfx.tap(); newMatch(); return; }
  if (!tap) return;
  LVL.forEach((r, i) => { if (inR(r, tap)) { level = i; store.set('level', level); sfx.tap(); say(T('levelSay', T('levels')[i])); } });
  if (inR(VOICE_BTN, tap)) { voiceOn = !voiceOn; store.set('voice', voiceOn); sfx.tap(); if (voiceOn) say(T('voiceSay')); else if (synth) synth.cancel(); }
  if (inR(PLAY, tap)) { sfx.tap(); newMatch(); }
  for (const [r, l] of [[FLAG_EN, 'en'], [FLAG_FR, 'fr']]) if (inR(r, tap)) { sfx.tap(); setLang(l); say(T('langSay')); }
  if (inR(PARENTS, tap)) { sfx.tap(); location.href = 'parent.html'; }
}
function drawEnd() {
  drawTitleBg();
  const us = M.score.us, them = M.score.them, win = us > them, tie = us === them;
  textO(T('final'), 640, 70, 50, '#fff');
  blob('#ffd600', () => ctx.roundRect(300, 110, 300, 110, 30), 4); blob('#7b2cbf', () => ctx.roundRect(680, 110, 300, 110, 30), 4);
  text('MILAN', 450, 140, 30, INK); text(String(us), 450, 192, 56, INK);
  text(T('grinches'), 830, 140, 30, '#c6ff5e'); text(String(them), 830, 192, 56, '#fff');
  textO(win ? T('win') : tie ? T('tie') : T('lose'), 640, 270, win ? 50 : 42, win ? '#ffd600' : '#fff');
  if (win) drawTrophy(640, 400, 2);
  else drawPlayer({ kit: KITS.grinch, x: 640, y: 460, face: 1 }, 1.4);
  const st = M.stats, n = st.total ? Math.max(1, Math.round(st.right / st.total * 5)) : 0;
  for (let i = 0; i < 5; i++) drawStar(470 + i * 65, 495, 24, i < n ? '#ffd600' : 'rgba(255,255,255,0.3)');
  textO(T('rightOf', st.right, st.total), 640, 535, 28, '#fff');
  button(AGAIN, T('again'), '#ffd600', 40); button(MENU, T('menu'), '#d6e4ff', 40);
}
function updateEnd(dt) {
  sceneT += dt;
  const tap = taps.shift();
  if (sceneT < 0.8) return;
  if (pressed('Enter') || pressed('Space') || (tap && inR(AGAIN, tap))) { sfx.tap(); newMatch(); }
  else if (tap && inR(MENU, tap)) { sfx.tap(); scene = 'title'; }
}

// ---- Loop -----------------------------------------------------------------------------------
let last = clock.now();
function frame() {
  const now = clock.now(), dt = Math.min(0.05, now - last); last = now;
  if (scene === 'title') updateTitle();
  else if (scene === 'match') updateMatch(dt);
  else if (scene === 'end') updateEnd(dt);
  taps.length = 0; swipes.length = 0; keys.clear();
  updateFx(dt);
  if (scene === 'start') drawStart();
  else if (scene === 'title') drawTitle();
  else if (scene === 'match') drawMatch();
  else drawEnd();
  drawFx();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__hockey = { get M() { return M; }, get scene() { return scene; }, makeQuestion, TIERS, newMatch, answer }; // for checks
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
