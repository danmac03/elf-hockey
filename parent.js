// PROTOTYPE - NOT FOR PRODUCTION
// Elf Hockey parent dashboard. Reads what the game keeps on this device (localStorage):
//   elf-hockey-log      every answer: { t time, lv level, i difficulty step 0-14, k question key, a answer, g given, ok, ms, l language }
//   elf-hockey-matches  every match:  { t, lv, us, them, r right answers, n questions }
// It shows observations and plain practice tips. Nothing leaves the device.
'use strict';

const LEVELS = ['Rookie', 'Junior', 'Pro', 'Star', 'Legend'];
/** The 15 difficulty steps grouped into skills, with a tip a parent can use away from the screen. */
const SKILLS = [
  { id: 'count', steps: [0, 1], name: 'Counting objects', tip: 'Count real things together (pucks, toys, stairs), touching each one once. Show 5 as one full hand so he can see 7 as "5 and 2".' },
  { id: 'next', steps: [2], name: 'What comes next', tip: 'Count on out loud from any number: "start at 13, keep going". Walking up stairs or clapping works well.' },
  { id: 'add5', steps: [3], name: 'Adding to 5', tip: 'Use one hand: "3 fingers up, how many more to make 5?". Small numbers he can see at once.' },
  { id: 'add10', steps: [4], name: 'Adding to 10', tip: 'Two hands are a ten-frame. Practise pairs that make 10 (7 and 3, 6 and 4) until they come without counting.' },
  { id: 'sub10', steps: [5], name: 'Taking away within 10', tip: 'Act it out: 8 pucks, the Grinch steals 3, how many are left? Count back from the big number.' },
  { id: 'add12', steps: [6], name: 'Adding to 12', tip: 'Start from the bigger number and count on: 3 + 8 is "8… 9, 10, 11".' },
  { id: 'add20', steps: [7], name: 'Adding to 20', tip: 'Make a ten first: 8 + 5 → 8 + 2 is 10, then 3 more is 13. Two egg cartons (10 + 10) make this very visual.' },
  { id: 'sub20', steps: [8], name: 'Taking away within 20', tip: 'Count up from the small number: 13 − 6 → 6 to 10 is 4, then 3 more, so 7. Or go back to 10 first: 13 − 3 − 3.' },
  { id: 'doubles', steps: [9], name: 'Doubles', tip: 'Doubles are anchors: 6 + 6, 7 + 7… Then near-doubles: 6 + 7 is double 6 plus 1.' },
  { id: 'bonds', steps: [10], name: 'Making 10 and 20', tip: 'Play "what goes with": you say 7, he says 3. Then the same to 20: 14 goes with 6.' },
  { id: 'missing', steps: [11], name: 'Missing numbers', tip: 'Tell it as a story: "I had 4 pucks, now I have 9. How many did Pedro give me?" Counting up from 4 to 9.' },
  { id: 'x2x10', steps: [12], name: '× 2 and × 10', tip: '× 2 is a double. × 10 adds a zero. Count by 2s and 10s together.' },
  { id: 'x5', steps: [13], name: '× 5', tip: 'Count by 5s on a clock face or with hands: each hand is 5.' },
  { id: 'xmix', steps: [14], name: 'Mixed times tables', tip: 'Say the table out loud in a rhythm, then ask them out of order. Short and often beats long.' },
];
const skillOf = i => SKILLS.find(s => s.steps.includes(i)) || SKILLS[0];
const DAY = 86400000;

function read(key, d) { try { const v = localStorage.getItem('elf-hockey-' + key); return v ? JSON.parse(v) : d; } catch (_) { return d; } }
/** Builds an element: el('p', { class: 'x' }, 'text', child…). Text goes in as text, never as HTML. */
function el(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) e.append(k instanceof Node ? k : String(k));
  return e;
}
const pct = (r, n) => n ? Math.round(r / n * 100) : 0;
const median = a => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const secs = ms => (ms / 1000).toFixed(1) + ' s';
const colour = p => p >= 80 ? 'var(--good)' : p >= 60 ? 'var(--mid)' : 'var(--bad)';
function ago(t) {
  const d = Math.floor((Date.now() - t) / DAY);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}
/** A question key in readable form: "7+5" → "7 + 5", "count 7" → "count 7 pucks". */
function pretty(k) {
  if (k.startsWith('count ')) return `count ${k.slice(6)} pucks`;
  if (k.startsWith('after ')) return `after ${k.slice(6)}`;
  return k.replace(/\+/g, ' + ').replace(/-/g, ' − ').replace(/x/g, ' × ').replace(/=/g, ' = ');
}
function bar(p) { return el('div', { class: 'bar' }, el('i', { style: `width:${p}%;background:${colour(p)}` })); }

function render() {
  const log = read('log', []), matches = read('matches', []), app = document.getElementById('app');
  app.textContent = '';
  if (!log.length) {
    app.append(el('section', null, el('h2', null, 'No games yet'),
      el('p', { class: 'sub' }, 'Once Milan plays a match on this device, his answers show up here: what he knows, what to practise, and how fast he answers.')));
    return;
  }
  const now = Date.now(), week = log.filter(r => now - r.t < 7 * DAY), month = log.filter(r => now - r.t < 30 * DAY);
  const level = read('level', log[log.length - 1].lv);

  // --- summary
  const wins = matches.filter(m => m.us > m.them).length;
  const wk = week.length ? week : log;
  app.append(el('section', null, el('h2', null, 'At a glance'),
    el('p', { class: 'sub' }, week.length ? 'Answers and speed are from the last 7 days.' : 'No play in the last 7 days; figures are from all games.'),
    el('div', { class: 'cards' },
      el('div', { class: 'card' }, el('b', null, matches.length), el('small', null, `matches played · ${wins} won`)),
      el('div', { class: 'card' }, el('b', null, log.length), el('small', null, 'questions answered in all')),
      el('div', { class: 'card' }, el('b', { style: `color:${colour(pct(wk.filter(r => r.ok).length, wk.length))}` }, pct(wk.filter(r => r.ok).length, wk.length) + '%'), el('small', null, 'right answers')),
      el('div', { class: 'card' }, el('b', null, secs(median(wk.map(r => r.ms)))), el('small', null, 'typical time to answer')),
      el('div', { class: 'card' }, el('b', null, LEVELS[level] || '—'), el('small', null, 'level on the menu')),
    )));

  // --- advice
  const advice = [];
  const atLevel = log.filter(r => r.lv === level).slice(-40), accL = pct(atLevel.filter(r => r.ok).length, atLevel.length), msL = median(atLevel.map(r => r.ms));
  // a skill of this level's own 3 steps still under 75% holds back the move up
  const holdBack = SKILLS.filter(s => s.steps.some(i => i >= level * 3 && i < level * 3 + 3)).map(s => {
    const rs = month.filter(r => s.steps.includes(r.i)); return { s, n: rs.length, p: pct(rs.filter(r => r.ok).length, rs.length) };
  }).find(x => x.n >= 8 && x.p < 75);
  if (atLevel.length >= 30 && accL >= 85 && msL < 6000 && level < 4 && holdBack) advice.push(`At ${LEVELS[level]} he gets ${accL}% right overall, but ${holdBack.s.name.toLowerCase()} is still at ${holdBack.p}%. Stay at ${LEVELS[level]} until that one is solid, then try ${LEVELS[level + 1]}.`);
  else if (atLevel.length >= 30 && accL >= 85 && msL < 6000 && level < 4) advice.push(`At ${LEVELS[level]} he gets ${accL}% right in about ${secs(msL)}. He looks ready for ${LEVELS[level + 1]}: pick it on the game's menu. The game also moves questions up and down a little by itself.`);
  else if (atLevel.length >= 20 && accL < 60 && level > 0) advice.push(`At ${LEVELS[level]} he gets ${accL}% right. A few days at ${LEVELS[level - 1]} could rebuild his confidence before coming back.`);
  else if (atLevel.length) advice.push(`${LEVELS[level]} looks like the right level for now (${accL}% right over his last ${atLevel.length} answers there).`);
  const bySkill = SKILLS.map(s => {
    const rs = month.filter(r => s.steps.includes(r.i));
    return { s, n: rs.length, p: pct(rs.filter(r => r.ok).length, rs.length), ms: median(rs.filter(r => r.ok).map(r => r.ms)) };
  }).filter(x => x.n >= 5);
  const weak = bySkill.filter(x => x.p < 80).sort((a, b) => a.p - b.p).slice(0, 2);
  const slow = bySkill.filter(x => x.p >= 80 && x.ms > 8000).slice(0, 1);
  const wrong = month.filter(r => !r.ok && typeof r.g === 'number');
  const offBy1 = wrong.filter(r => Math.abs(r.g - r.a) === 1).length, offBy10 = wrong.filter(r => Math.abs(r.g - r.a) === 10).length;
  const tips = [];
  for (const x of weak) tips.push(el('li', null, el('b', null, `${x.s.name} (${x.p}% right). `), x.s.tip));
  for (const x of slow) tips.push(el('li', null, el('b', null, `${x.s.name}: right but slow (${secs(x.ms)}). `), 'He knows it but still counts each time. A few minutes of quick-fire practice turns it into memory.'));
  if (wrong.length >= 6 && offBy1 / wrong.length >= 0.4) tips.push(el('li', null, el('b', null, 'Many mistakes are off by one. '), 'When counting on, he may count the number he starts from. Show him: for 8 + 3, say "8" with a closed hand, then "9, 10, 11".'));
  if (wrong.length >= 6 && offBy10 / wrong.length >= 0.25) tips.push(el('li', null, el('b', null, 'Some mistakes are off by ten. '), 'He mixes up the tens. Show teen numbers as "10 and some more" with bundles of 10.'));
  const sec = el('section', null, el('h2', null, 'What to do next'), el('p', { class: 'sub' }, 'From the last 30 days. These are observations to guide practice, not grades.'));
  for (const a of advice) sec.append(el('p', { class: 'advice' }, a));
  sec.append(tips.length ? el('ul', { class: 'tips' }, tips) : el('p', { class: 'empty' }, 'No weak spot stands out yet. Keep playing and this fills in.'));
  app.append(sec);

  // --- facts to practise
  const facts = new Map();
  for (const r of month) {
    const f = facts.get(r.k) || { k: r.k, a: r.a, n: 0, miss: 0, given: {} };
    f.n++; if (!r.ok) { f.miss++; f.given[r.g] = (f.given[r.g] || 0) + 1; }
    facts.set(r.k, f);
  }
  const missed = [...facts.values()].filter(f => f.miss).sort((a, b) => b.miss - a.miss || a.n - b.n).slice(0, 12);
  app.append(el('section', null, el('h2', null, 'Facts to practise'),
    el('p', { class: 'sub' }, 'The questions he missed most in the last 30 days, with the answer he most often gave.'),
    missed.length ? el('div', { class: 'facts' }, missed.map(f => {
      const g = Object.entries(f.given).sort((a, b) => b[1] - a[1])[0];
      return el('div', { class: 'fact' }, el('b', null, `${pretty(f.k)} = ${f.a}`), el('small', null, `missed ${f.miss} of ${f.n}${g ? ` · often said ${g[0]}` : ''}`));
    })) : el('p', { class: 'empty' }, 'Nothing missed in the last 30 days.')));

  // --- skills
  const rows = SKILLS.map(s => {
    const rs = log.filter(r => s.steps.includes(r.i));
    if (!rs.length) return null;
    const p = pct(rs.filter(r => r.ok).length, rs.length);
    return el('tr', null, el('td', null, s.name), el('td', { class: 'num' }, rs.length), el('td', null, bar(p)), el('td', { class: 'num' }, p + '%'),
      el('td', { class: 'num' }, secs(median(rs.map(r => r.ms)))), el('td', { class: 'num' }, ago(rs[rs.length - 1].t)));
  }).filter(Boolean);
  app.append(el('section', null, el('h2', null, 'Skills'), el('p', { class: 'sub' }, 'Every question he has answered, grouped by skill.'),
    el('table', null, el('tr', null, ['Skill', 'Questions', '', 'Right', 'Typical time', 'Last played'].map(h => el('th', null, h))), rows)));

  // --- the last 14 days
  const days = [];
  for (let d = 13; d >= 0; d--) {
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - d);
    const rs = log.filter(r => r.t >= start.getTime() && r.t < start.getTime() + DAY);
    days.push({ label: start.toLocaleDateString('en-GB', { weekday: 'short' }).slice(0, 2), n: rs.length, p: pct(rs.filter(r => r.ok).length, rs.length) });
  }
  const most = Math.max(1, ...days.map(d => d.n));
  app.append(el('section', null, el('h2', null, 'The last 14 days'), el('p', { class: 'sub' }, 'Questions answered each day; the colour is how many were right.'),
    el('div', { class: 'days' }, days.map(d => el('div', { class: 'day', title: d.n ? `${d.n} questions, ${d.p}% right` : 'no play' },
      d.n ? el('span', null, d.n) : null,
      el('i', { style: `height:${Math.round(d.n / most * 100)}%;background:${d.n ? colour(d.p) : 'transparent'}` }), el('span', null, d.label))))));

  // --- recent matches
  const recent = matches.slice(-10).reverse();
  app.append(el('section', null, el('h2', null, 'Recent matches'),
    recent.length ? el('table', null, el('tr', null, ['When', 'Level', 'Score', 'Right answers'].map(h => el('th', null, h))),
      recent.map(m => el('tr', null, el('td', null, new Date(m.t).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })),
        el('td', null, LEVELS[m.lv] || ''), el('td', { class: 'num' }, `Milan ${m.us} – ${m.them} Grinches`), el('td', { class: 'num' }, `${m.r} of ${m.n} (${pct(m.r, m.n)}%)`)))) :
      el('p', { class: 'empty' }, 'No finished match yet.')));

  // --- footer
  const reset = el('button', null, 'Clear all stats');
  reset.addEventListener('click', () => {
    if (!confirm('Clear every answer and match recorded on this device? This cannot be undone. Trophies and settings stay.')) return;
    localStorage.removeItem('elf-hockey-log'); localStorage.removeItem('elf-hockey-matches'); render();
  });
  app.append(el('footer', null, el('p', null, 'These stats stay on this device only; nothing is sent anywhere. Each phone or tablet keeps its own.'), reset));
}
render();
