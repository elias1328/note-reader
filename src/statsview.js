// The Stats screen: level and road to sight-reading, then charts of everything tracked.
// Plain SVG, no libraries. Every mark has a hover tooltip (data-tip); the notes table is the table view.
import { CHAPTERS } from './chapters.js';
import { staffPos, isBlack, noteName, fromName } from './music.js';
import { TIMING_BIN, TIMING_RANGE, dayKey, addDays, parseDay } from './track.js';
import { taughtNotes } from './progress.js';
import { measureClef, CLEF_FONT } from './render.js';

/** A clef as SVG text, placed by its landmark like the game staff does (curl on the G line, dots around the F line). */
function clefSvg(kind, x, lineY, SP) {
  const c = measureClef(kind), k = SP / c.unit;
  return `<text x="${x}" y="${(lineY - c.anchor * k + c.asc * k).toFixed(1)}" font-size="${(200 * k).toFixed(1)}" font-family='${CLEF_FONT}' fill="#c9c6bf">${kind === 'treble' ? '𝄞' : '𝄢'}</text>`;
}

// colours: one blue sequential ramp for magnitudes (dark surface: near zero recedes into the panel)
const SEQ = ['#2A2E33', '#0f4a96', '#1b64be', '#257de0', '#519ced', '#9dc8f7'];
const BLUE = '#338ced', INK = '#E8E6E1', DIM = '#9A978F', GRID = '#30353b', AXIS = '#474c52', GOLD = '#E2B23A';
const seq = (v, max) => (v <= 0 || !max ? SEQ[0] : SEQ[1 + Math.min(4, Math.floor(Math.sqrt(v / max) * 5))]);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const tip = s => ` data-tip="${esc(s)}"`;
// never drawn larger than its own size, so text keeps its size; narrower screens scale it down
const svg = (w, h, inner, label, cls = '') => `<svg class="viz ${cls}" viewBox="0 0 ${w} ${h}" style="max-width:${w}px" role="img" aria-label="${esc(label)}">${inner}</svg>`;
const T = (x, y, s, a = {}) => `<text x="${x}" y="${y}"${a.anchor ? ` text-anchor="${a.anchor}"` : ''} fill="${a.fill || DIM}" font-size="${a.size || 11}"${a.weight ? ` font-weight="${a.weight}"` : ''}>${s}</text>`;
const nf = n => Math.round(n).toLocaleString('en');
export function fmtTime(ms) {
  if (ms < 60000) return `${Math.round(ms / 1000)} s`;
  if (ms < 3600000) return `${Math.round(ms / 60000)} min`;
  return `${Math.floor(ms / 3600000)} h ${Math.round((ms % 3600000) / 60000)} m`;
}
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDay = k => { const d = parseDay(k); return `${DOW[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`; };
const card = (title, sub, body, cls = '') => `<section class="vcard ${cls}"><h2>${title}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}${body}</section>`;
const empty = msg => `<p class="empty">${msg}</p>`;
const bar = (x, y, w, h, fill, t, r = 3) => (h <= 0 || w <= 0 ? '' : `<path d="M${x},${y + h}V${y + Math.min(r, h)}q0,-${Math.min(r, h)} ${Math.min(r, w / 2)},-${Math.min(r, h)}H${x + w - Math.min(r, w / 2)}q${Math.min(r, w / 2)},0 ${Math.min(r, w / 2)},${Math.min(r, h)}V${y + h}Z" fill="${fill}"${t ? tip(t) : ''}/>`);

// ---------------- top: level, XP, road ----------------
function levelRing(p) {
  const { lvl } = p, r = 74, c = 2 * Math.PI * r, f = lvl.into / lvl.need;
  return svg(190, 190, `
    <circle cx="95" cy="95" r="${r}" fill="none" stroke="#2A2E33" stroke-width="14"/>
    <circle cx="95" cy="95" r="${r}" fill="none" stroke="${GOLD}" stroke-width="14" stroke-linecap="round"
      stroke-dasharray="${(c * f).toFixed(1)} ${c}" transform="rotate(-90 95 95)" class="ringfill"${tip(`${nf(lvl.into)} of ${nf(lvl.need)} XP to level ${lvl.level + 1}`)}/>
    ${T(95, 70, 'LEVEL', { anchor: 'middle', size: 13 })}
    ${T(95, 118, lvl.level, { anchor: 'middle', size: 54, weight: 800, fill: INK })}
    ${T(95, 142, `${Math.round(f * 100)}%`, { anchor: 'middle', size: 13 })}`, `Level ${lvl.level}, ${Math.round(f * 100)}% to the next level`);
}

function xpParts(p) {
  const max = Math.max(1, ...p.xp.parts.map(x => x[1]));
  return `<div class="xpparts">${p.xp.parts.map(([name, v]) => `<div class="xprow"${tip(`${name}: ${nf(v)} XP`)}><span>${name}</span><i><b style="width:${(100 * v) / max}%"></b></i><em>${nf(v)}</em></div>`).join('')}</div>`;
}

function roadSvg(p) {
  const { built, future } = p.road, all = [...built.map(b => ({ ...b, kind: 'built' })), ...future.map(name => ({ name, kind: 'future' }))];
  const W = 1000, x0 = 40, x1 = W - 40, step = (x1 - x0) / (all.length - 1), y = 62, R = 15;
  const curIdx = built.findIndex(b => b.open && b.p < 1);
  let s = `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="#2A2E33" stroke-width="6" stroke-linecap="round"/>`;
  const doneTo = built.reduce((acc, b, i) => (b.p >= 1 ? i : acc), 0);
  const reach = x0 + (curIdx >= 0 ? curIdx : doneTo) * step;   // the gold line runs up to where you are
  if (reach > x0) s += `<line x1="${x0}" y1="${y}" x2="${reach}" y2="${y}" stroke="${GOLD}" stroke-width="6" stroke-linecap="round" opacity=".85"/>`;
  all.forEach((st, i) => {
    const x = x0 + i * step, below = i % 2 === 1, ly = below ? y + R + 22 : y - R - 12;
    const label = st.kind === 'built' ? `${st.id}. ${st.name}` : st.name;
    if (st.kind === 'future') {
      s += `<circle cx="${x}" cy="${y}" r="${R - 3}" fill="#1F2226" stroke="#3A3F45" stroke-width="2" stroke-dasharray="3 3"${tip(`${st.name}: coming in a later update`)}/>`;
      s += T(x, ly, esc(label), { anchor: 'middle', size: 11, fill: '#6b6862' });
      return;
    }
    const pc = st.p, cur = i === curIdx, c = 2 * Math.PI * R;
    const state = pc >= 1 ? 'complete' : st.open ? `${Math.round(pc * 100)}% done` : 'locked';
    s += `<g${tip(`Chapter ${label}: ${state}`)}>`;
    s += `<circle cx="${x}" cy="${y}" r="${R + 4}" fill="transparent"/>`;
    s += `<circle cx="${x}" cy="${y}" r="${R}" fill="${pc >= 1 ? GOLD : '#1F2226'}" stroke="${pc >= 1 ? GOLD : st.open ? '#5a6470' : '#3A3F45'}" stroke-width="2"/>`;
    if (pc > 0 && pc < 1) s += `<circle cx="${x}" cy="${y}" r="${R}" fill="none" stroke="${GOLD}" stroke-width="4" stroke-dasharray="${(c * pc).toFixed(1)} ${c}" transform="rotate(-90 ${x} ${y})"/>`;
    s += T(x, y + 4, pc >= 1 ? '✓' : st.id, { anchor: 'middle', size: 12, weight: 700, fill: pc >= 1 ? '#15171A' : st.open ? INK : '#6b6862' });
    if (cur) s += `<circle cx="${x}" cy="${y}" r="${R + 6}" fill="none" stroke="${GOLD}" stroke-width="2" class="pulse"/>`;
    s += '</g>';
    s += T(x, ly, esc(label), { anchor: 'middle', size: 11, fill: cur ? INK : st.open || pc >= 1 ? '#c9c6bf' : '#6b6862', weight: cur ? 700 : 400 });
    if (cur) s += T(x, below ? ly + 14 : ly - 14, 'you are here', { anchor: 'middle', size: 10, fill: GOLD });
  });
  return svg(W, 124, s, `Road to sight-reading, ${Math.round(p.road.overall * 100)}% of the way`, 'road');
}

function hero(p) {
  const { lvl } = p;
  return `<section class="vcard hero">
    <div class="herotop">
      ${levelRing(p)}
      <div class="herotext">
        <div class="title">${lvl.title}</div>
        <p><b>${nf(p.xp.total)} XP</b> in total · <b>${nf(lvl.need - lvl.into)} XP</b> to level ${lvl.level + 1}</p>
        ${lvl.nextTitle ? `<p class="small">Next title: <b>${lvl.nextTitle}</b> at level ${lvl.nextTitleAt}</p>` : ''}
        <p class="small">XP comes from reading correctly and finishing steps, never from time spent.</p>
      </div>
      <div class="herox"><h3>Where your XP comes from</h3>${xpParts(p)}</div>
    </div>
    <h3 class="roadh">Road to sight-reading <span>${Math.round(p.road.overall * 100)}% of the way</span></h3>
    ${roadSvg(p)}
    <p class="small">The dashed stations are the next parts of the plan (hands together, key signatures, harmony, real pages). They will appear here as they are built.</p>
  </section>`;
}

// ---------------- number tiles ----------------
function tiles(store, p) {
  const tr = store.state.track, s = p.s;
  const last7 = [...Array(7)].map((_, i) => tr.days[addDays(dayKey(), -i)]).filter(Boolean);
  const n7 = last7.reduce((t, d) => t + d.notes, 0), ok7 = last7.reduce((t, d) => t + d.ok, 0);
  const days7 = last7.filter(d => d.notes > 0 || d.ms > 0).length;
  const spark = [...Array(14)].map((_, i) => tr.days[addDays(dayKey(), i - 13)]?.ok ?? 0), sm = Math.max(1, ...spark);
  const sparkSvg = svg(112, 26, spark.map((v, i) => bar(i * 8, 26 - (24 * v) / sm, 6, (24 * v) / sm, BLUE, null, 1.5)).join(''), 'Notes read per day, last 14 days', 'spark');
  const t = (label, value, sub, extra = '') => `<div class="tile"><div class="tl">${label}</div><div class="tv">${value}</div><div class="ts">${sub}</div>${extra}</div>`;
  return `<div class="tiles">
    ${t('Notes read', nf(s.ok), `of ${nf(s.notes)} seen`, sparkSvg)}
    ${t('Accuracy, last 7 days', n7 ? Math.round((100 * ok7) / n7) + '%' : '–', n7 ? `${nf(n7)} notes` : 'no notes this week')}
    ${t('Time at the keyboard', fmtTime(s.ms), 'pauses over 20 s not counted')}
    ${t('Days played', s.activeDays, `${days7} of the last 7 · best run ${s.bestDayRun} in a row`)}
    ${t('Best streak', s.bestStreak, 'notes in a row in a run')}
    ${t('Fluent notes', `${s.fluentNow}<small>/${s.notesTotal}</small>`, '95% right, under 0.8 s')}
  </div>`;
}

// ---------------- calendar heatmap ----------------
function calendar(tr) {
  const weeks = 53, cell = 15, gap = 4, L = 30, Tp = 20, today = new Date();
  const dow = (today.getDay() + 6) % 7;   // Monday first
  const start = addDays(dayKey(today), -dow - (weeks - 1) * 7), tk = dayKey(today);
  const max = Math.max(1, ...Object.values(tr.days).map(d => d.notes));
  let s = '', lastMon = -1;
  for (let w = 0; w < weeks; w++) for (let d = 0; d < 7; d++) {
    const k = addDays(start, w * 7 + d);
    if (k > tk) continue;
    const x = L + w * (cell + gap), y = Tp + d * (cell + gap), v = tr.days[k];
    const n = v?.notes ?? 0, m = parseDay(k).getMonth();
    if (d === 0 && m !== lastMon) { s += T(x, 12, MON[m], { size: 10 }); lastMon = m; }
    const info = v && (v.notes || v.ms) ? `${fmtDay(k)}: ${nf(v.notes)} notes${v.notes ? `, ${Math.round((100 * v.ok) / v.notes)}% right` : ''}${v.ms ? `, ${fmtTime(v.ms)}` : ''}` : `${fmtDay(k)}: no practice`;
    s += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${seq(n, max)}"${k === tk ? ` stroke="${INK}" stroke-width="1.2"` : ''}${tip(info)}/>`;
  }
  ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].forEach((l, d) => { if (l) s += T(0, Tp + d * (cell + gap) + 10, l, { size: 10 }); });
  const ly = Tp + 7 * (cell + gap) + 12;
  s += T(L, ly + 9, 'fewer notes', { size: 10 });
  SEQ.forEach((c, i) => (s += `<rect x="${L + 62 + i * (cell + gap)}" y="${ly - 2}" width="${cell}" height="${cell}" rx="2.5" fill="${c}"/>`));
  s += T(L + 66 + 6 * (cell + gap), ly + 9, 'more', { size: 10 });
  const W = L + weeks * (cell + gap);
  return svg(W, ly + 18, s, 'Calendar of notes read per day, last 12 months', 'cal');
}

// ---------------- last 30 days: notes bars + accuracy line (two charts, one x axis each) ----------------
function last30(tr) {
  const days = [...Array(30)].map((_, i) => addDays(dayKey(), i - 29)), data = days.map(k => ({ k, d: tr.days[k] }));
  if (!data.some(x => x.d?.notes)) return empty('Play a little and your last 30 days appear here.');
  const W = 520, L = 34, R = 8, pw = W - L - R, bw = pw / 30;
  const max = Math.max(...data.map(x => x.d?.notes ?? 0)), top = Math.ceil(max / 10) * 10 || 10;
  let a = '';
  [0, top / 2, top].forEach(v => { const y = 10 + 80 - (80 * v) / top; a += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="${v ? GRID : AXIS}"/>` + T(L - 6, y + 4, nf(v), { anchor: 'end', size: 10 }); });
  data.forEach(({ k, d }, i) => {
    const v = d?.notes ?? 0, h = (80 * v) / top, x = L + i * bw;
    const t = `${fmtDay(k)}: ${nf(v)} notes${d?.ms ? ', ' + fmtTime(d.ms) : ''}`;
    a += bar(x + 1, 90 - h, bw - 2, h, BLUE) + `<rect x="${x}" y="10" width="${bw}" height="80" fill="transparent"${tip(t)}/>`;
  });
  let b = '';
  [50, 75, 100].forEach(v => { const y = 10 + 70 - (70 * (v - 50)) / 50; b += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="${GRID}"/>` + T(L - 6, y + 4, v + '%', { anchor: 'end', size: 10 }); });
  let path = '', pen = false;
  const pts = [];
  data.forEach(({ k, d }, i) => {
    const x = L + i * bw + bw / 2;
    if (!d?.notes) { pen = false; return; }
    const acc = (100 * d.ok) / d.notes, y = 10 + 70 - (70 * (Math.max(50, acc) - 50)) / 50;
    path += `${pen ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`; pen = true;
    pts.push({ x, y, t: `${fmtDay(k)}: ${Math.round(acc)}% right (${nf(d.ok)} of ${nf(d.notes)})` });
  });
  b += `<path d="${path}" fill="none" stroke="${BLUE}" stroke-width="2" stroke-linejoin="round"/>`;
  pts.forEach(p => (b += `<circle cx="${p.x}" cy="${p.y}" r="4" fill="${BLUE}" stroke="#1F2226" stroke-width="2"/><rect x="${p.x - bw / 2}" y="6" width="${bw}" height="78" fill="transparent"${tip(p.t)}/>`));
  const axis = T(L, 104, fmtDay(days[0]), { size: 10 }) + T(W - R, 104, 'today', { anchor: 'end', size: 10 });
  return `<h3>Notes per day</h3>${svg(W, 108, a + axis, 'Notes per day, last 30 days')}
    <h3>Accuracy per day <small>(below 50% shown at 50%)</small></h3>${svg(W, 96, b, 'Accuracy per day, last 30 days')}`;
}

// ---------------- reading map: every taught note on a grand staff, coloured by mastery ----------------
function readingMap(store) {
  const notes = taughtNotes(), bass = notes.filter(n => n.clef === 'bass'), treb = notes.filter(n => n.clef === 'treble');
  const order = [...bass, ...treb], W = 760, L = 80, step = (W - L - 20) / order.length, hs = 6;
  const trebBottom = 92, bassBottom = 190;       // y of each staff's bottom line
  const yOf = n => (n.clef === 'treble' ? trebBottom : bassBottom) - staffPos(n.midi, n.clef) * hs;
  let s = '';
  for (let i = 0; i < 5; i++) {
    s += `<line x1="40" x2="${W - 10}" y1="${trebBottom - i * 2 * hs}" y2="${trebBottom - i * 2 * hs}" stroke="#8d8a83" stroke-width="1"/>`;
    s += `<line x1="40" x2="${W - 10}" y1="${bassBottom - i * 2 * hs}" y2="${bassBottom - i * 2 * hs}" stroke="#8d8a83" stroke-width="1"/>`;
  }
  s += `<line x1="40" x2="40" y1="${trebBottom - 8 * hs}" y2="${bassBottom}" stroke="#8d8a83" stroke-width="1.5"/>`;
  s += clefSvg('treble', 46, trebBottom - 2 * hs, 2 * hs);      // G line = 2nd line from the bottom
  s += clefSvg('bass', 46, bassBottom - 6 * hs, 2 * hs);        // F line = 4th line from the bottom
  const tr = store.state.track;
  order.forEach((n, i) => {
    const x = L + step * (i + 0.5), y = yOf(n), m = store.mastery(n.key), seen = store.note(n.key).seen;
    const acc = store.accuracy(n.key), rt = store.medianRt(n.key), pos = staffPos(n.midi, n.clef);
    for (let p = -2; p >= pos; p -= 2) s += `<line x1="${x - 11}" x2="${x + 11}" y1="${y - (p - pos) * hs}" y2="${y - (p - pos) * hs}" stroke="#8d8a83"/>`;
    for (let p = 10; p <= pos; p += 2) s += `<line x1="${x - 11}" x2="${x + 11}" y1="${y - (p - pos) * hs}" y2="${y - (p - pos) * hs}" stroke="#8d8a83"/>`;
    const look = m === 'fluent' ? `fill="${SEQ[4]}" stroke="${SEQ[4]}"` : m === 'learning' ? `fill="#1F2226" stroke="${SEQ[4]}" stroke-width="2.2"` : seen ? `fill="#1F2226" stroke="#7d7a74" stroke-width="1.6" stroke-dasharray="2.5 2"` : `fill="#1F2226" stroke="#4a4f55" stroke-width="1.4" stroke-dasharray="2 2.5"`;
    const name = noteName(n.midi);
    const info = `${name} (${n.clef}): ${m}${seen ? ` · seen ${seen}× · ${acc == null ? '' : Math.round(acc * 100) + '% right'}${rt ? ` · ${(rt / 1000).toFixed(2)} s` : ''}` : ' · not played yet'}${tr.fluentEver[n.key] ? ` · fluent since ${new Date(tr.fluentEver[n.key]).toLocaleDateString()}` : ''}`;
    s += `<g${tip(info)}><rect x="${x - step / 2}" y="20" width="${step}" height="232" fill="transparent"/>`;
    s += `<ellipse cx="${x}" cy="${y}" rx="7.6" ry="5.6" transform="rotate(-20 ${x} ${y})" ${look}/>`;
    s += T(x, 228, name, { anchor: 'middle', size: 12, fill: m === 'new' ? DIM : INK, weight: 600 });
    s += T(x, 244, acc == null ? '–' : Math.round(acc * 100) + '%', { anchor: 'middle', size: 10 }) + '</g>';
  });
  s += `<line x1="${L + step * bass.length}" x2="${L + step * bass.length}" y1="${trebBottom - 8 * hs - 4}" y2="${bassBottom + 4}" stroke="#3A3F45" stroke-dasharray="3 4"/>`;
  const legend = `<div class="mlegend">
    <span><svg viewBox="0 0 20 14"><ellipse cx="10" cy="7" rx="7" ry="5" fill="${SEQ[4]}"/></svg>fluent</span>
    <span><svg viewBox="0 0 20 14"><ellipse cx="10" cy="7" rx="6.5" ry="4.5" fill="none" stroke="${SEQ[4]}" stroke-width="2"/></svg>learning</span>
    <span><svg viewBox="0 0 20 14"><ellipse cx="10" cy="7" rx="6.5" ry="4.5" fill="none" stroke="#7d7a74" stroke-width="1.6" stroke-dasharray="2.5 2"/></svg>new (seen under 10×)</span>
    <span class="small">percentages: right of the last 20 times</span></div>`;
  return svg(W, 252, s, 'Reading map: every note on the grand staff coloured by mastery') + legend;
}

// ---------------- reading speed per note ----------------
function speedBars(store) {
  const notes = taughtNotes().filter(n => store.note(n.key).seen > 0);
  if (!notes.length) return empty('Speed is measured in note drills. Try the Note drill.');
  const W = 520, L = 64, R = 50, rowH = 20, pw = W - L - R, maxMs = 2000, xs = ms => L + (pw * Math.min(ms, maxMs)) / maxMs;
  let s = '';
  [0, 500, 1000, 1500, 2000].forEach(v => (s += `<line x1="${xs(v)}" x2="${xs(v)}" y1="4" y2="${8 + notes.length * rowH}" stroke="${v ? GRID : AXIS}"/>` + T(xs(v), 20 + notes.length * rowH, (v / 1000).toFixed(1) + ' s', { anchor: 'middle', size: 10 })));
  notes.forEach((n, i) => {
    const y = 8 + i * rowH, rt = store.medianRt(n.key), name = noteName(n.midi);
    s += T(L - 8, y + 13, `${name}`, { anchor: 'end', size: 11, fill: INK }) + T(L - 30, y + 13, n.clef === 'bass' ? '𝄢' : '', { anchor: 'end', size: 12 });
    if (rt == null) { s += T(L + 4, y + 13, 'no drill data yet', { size: 10, fill: '#6b6862' }); return; }
    const w = xs(rt) - L;
    s += `<rect x="${L}" y="${y}" width="${pw}" height="${rowH}" fill="transparent"${tip(`${name} (${n.clef}): median ${(rt / 1000).toFixed(2)} s over the last ${store.note(n.key).rts.length} right answers`)}/>`;
    s += `<path d="M${L},${y + 4}H${L + w - 3}q3,0 3,3V${y + 13}q0,3 -3,3H${L}Z" fill="${rt <= 800 ? SEQ[4] : SEQ[2]}" pointer-events="none"/>`;
    s += T(Math.min(W - 4, L + w + 6), y + 14, (rt / 1000).toFixed(2), { size: 10, fill: INK });
  });
  s += `<line x1="${xs(800)}" x2="${xs(800)}" y1="0" y2="${8 + notes.length * rowH}" stroke="${GOLD}" stroke-width="1.5" stroke-dasharray="4 3"/>`;
  s += T(xs(800) + 4, 8 + notes.length * rowH - 2, 'fluent goal 0.8 s', { size: 10, fill: GOLD });
  return svg(W, 26 + notes.length * rowH, s, 'Median response time per note in drills');
}

// ---------------- timing: early / late histogram ----------------
function timingChart(tr) {
  const bins = tr.timing, total = bins.reduce((a, b) => a + b, 0);
  if (!total) return empty('Play a run with the beat and your timing shows up here.');
  const W = 520, L = 10, R = 10, Tp = 26, H = 110, pw = W - L - R, bw = pw / bins.length, max = Math.max(...bins);
  const xs = d => L + ((d + TIMING_RANGE) / (2 * TIMING_RANGE)) * pw;
  let s = '';
  [[180, '#1c2530', 'good'], [110, '#1d2d40', 'great'], [60, '#21385a', 'perfect']].forEach(([w, c, name]) => {
    s += `<rect x="${xs(-w - TIMING_BIN / 2)}" y="${Tp}" width="${xs(w + TIMING_BIN / 2) - xs(-w - TIMING_BIN / 2)}" height="${H}" fill="${c}"/>`;
    if (name !== 'good') s += T(xs(-w), Tp - 6, name, { anchor: 'middle', size: 10 });
  });
  s += T(xs(-180) + 2, Tp - 6, 'good', { size: 10 });
  bins.forEach((v, i) => {
    const d = i * TIMING_BIN - TIMING_RANGE, h = (H * v) / max, x = L + i * bw;
    s += bar(x + 1, Tp + H - h, bw - 2, h, BLUE) + `<rect x="${x}" y="${Tp}" width="${bw}" height="${H}" fill="transparent"${tip(`${d === 0 ? 'on the beat' : `${Math.abs(d)} ms ${d < 0 ? 'early' : 'late'}`}: ${nf(v)} notes (${Math.round((100 * v) / total)}%)`)}/>`;
  });
  s += `<line x1="${xs(0)}" x2="${xs(0)}" y1="${Tp}" y2="${Tp + H}" stroke="${INK}" stroke-dasharray="2 3" opacity=".6"/>`;
  s += `<line x1="${L}" x2="${W - R}" y1="${Tp + H}" y2="${Tp + H}" stroke="${AXIS}"/>`;
  s += T(L, Tp + H + 16, '← early', { size: 11 }) + T(xs(0), Tp + H + 16, 'beat', { anchor: 'middle', size: 11 }) + T(W - R, Tp + H + 16, 'late →', { anchor: 'end', size: 11 });
  // median from the histogram
  let c = 0, med = 0;
  for (let i = 0; i < bins.length; i++) { c += bins[i]; if (c >= total / 2) { med = i * TIMING_BIN - TIMING_RANGE; break; } }
  const t = tr.total, hits = t.perfect + t.great + t.good;
  const words = Math.abs(med) < 15 ? 'You are <b>right on the beat</b> on average.' : `On average you play <b>${Math.abs(med)} ms ${med > 0 ? 'late' : 'early'}</b>.`;
  return svg(W, Tp + H + 22, s, 'How early or late your notes were') +
    `<p class="small">${words} ${hits ? `Perfect <b>${Math.round((100 * t.perfect) / hits)}%</b> · great ${Math.round((100 * t.great) / hits)}% · good ${Math.round((100 * t.good) / hits)}% of ${nf(hits)} notes hit.` : ''}</p>`;
}

// ---------------- misreads: written × played grid ----------------
function confusionGrid(store) {
  const ents = Object.entries(store.state.confusions);
  if (!ents.length) return empty('No misreads yet. When you play a wrong note, it is counted here.');
  const written = [...new Set(ents.map(([k]) => k.split('>')[0]))].sort((a, b) => fromName(a) - fromName(b));
  const played = [...new Set(ents.map(([k]) => k.split('>')[1]))].sort((a, b) => fromName(a) - fromName(b));
  const cell = 26, L = 46, Tp = 38, max = Math.max(...ents.map(e => e[1]));
  let s = T(L + (played.length * cell) / 2, 10, 'you played →', { anchor: 'middle', size: 10 });
  played.forEach((p, j) => (s += T(L + j * cell + cell / 2, Tp - 8, p, { anchor: 'middle', size: 10, fill: INK })));
  written.forEach((w, i) => {
    s += T(L - 6, Tp + i * cell + 17, w, { anchor: 'end', size: 10, fill: INK });
    played.forEach((p, j) => {
      const v = store.state.confusions[`${w}>${p}`] || 0, x = L + j * cell, y = Tp + i * cell;
      if (w === p) return;
      s += `<rect x="${x + 1}" y="${y + 1}" width="${cell - 2}" height="${cell - 2}" rx="3" fill="${v ? seq(v, max) : '#24282d'}"${v ? tip(`${w} was written, you played ${p}: ${v}×`) : ''}/>`;
      if (v) s += `<text x="${x + cell / 2}" y="${y + 17}" text-anchor="middle" font-size="10" fill="${SEQ.indexOf(seq(v, max)) >= 4 ? '#0b0b0b' : '#fff'}" pointer-events="none">${v}</text>`;
    });
  });
  s += `<text transform="translate(10 ${Tp + (written.length * cell) / 2}) rotate(-90)" text-anchor="middle" font-size="10" fill="${DIM}">written ↓</text>`;
  const top = store.topConfusions(3).map(([k, n]) => { const [w, p] = k.split('>'); return `<li><b>${w}</b> read as <b>${p}</b> · ${n}×</li>`; }).join('');
  return `<div class="confwrap">${svg(L + played.length * cell + 4, Tp + written.length * cell + 4, s, 'Grid of misread notes: written against played', 'confgrid')}<div><h3>Most common</h3><ul class="conf">${top}</ul><p class="small">Neighbours (one step apart) are the usual misreads: it means you are close.</p></div></div>`;
}

// ---------------- keyboard heatmap ----------------
function keyboardHeat(tr) {
  const presses = Object.entries(tr.keys).map(([m, n]) => [+m, n]);
  if (!presses.length) return empty('Every key you press is counted here.');
  let lo = Math.min(48, ...presses.map(p => p[0])), hi = Math.max(84, ...presses.map(p => p[0]));
  lo -= lo % 12; hi += (12 - (hi % 12)) % 12;
  const max = Math.max(...presses.map(p => p[1])), ww = 16, H = 80;
  const wc = v => (v ? ['#9dc8f7', '#519ced', '#257de0', '#1b64be', '#0f4a96'][Math.min(4, Math.floor(Math.sqrt(v / max) * 5))] : '#d9d6cf');
  const bc = v => (v ? SEQ[1 + Math.min(4, Math.floor(Math.sqrt(v / max) * 5))] : '#1a1a1a');
  let whites = '', blacks = '', wi = 0;
  for (let m = lo; m <= hi; m++) {
    const v = tr.keys[m] || 0, t = tip(`${noteName(m)}: ${nf(v)} presses`);
    if (!isBlack(m)) {
      whites += `<rect x="${wi * ww}" y="0" width="${ww - 1}" height="${H}" rx="2" fill="${wc(v)}" stroke="#55524c" stroke-width=".6"${t}/>`;
      if (m % 12 === 0) whites += `<text x="${wi * ww + ww / 2 - 0.5}" y="${H - 6}" text-anchor="middle" font-size="8" fill="${v && Math.sqrt(v / max) > 0.4 ? '#fff' : '#55524c'}" pointer-events="none">${noteName(m)}</text>`;
      wi++;
    } else blacks += `<rect x="${wi * ww - 5}" y="0" width="10" height="${H * 0.6}" rx="1.5" fill="${bc(v)}" stroke="#000" stroke-width=".6"${t}/>`;
  }
  const fav = presses.sort((a, b) => b[1] - a[1])[0];
  return svg(wi * ww, H + 2, whites + blacks, 'Keyboard coloured by how often each key was pressed', 'kbheat') +
    `<p class="small">${nf(tr.total.keys)} key presses in total. Most played: <b>${noteName(fav[0])}</b> (${nf(fav[1])}×). Darker blue = more presses.</p>`;
}

// ---------------- practice clock: minutes per hour of the day ----------------
function practiceClock(tr) {
  const total = tr.hours.reduce((a, b) => a + b, 0);
  if (!total) return empty('When you practise, the hours of the day fill in here.');
  const C = 120, r0 = 46, rMax = 104, max = Math.max(...tr.hours);
  let s = `<circle cx="${C}" cy="${C}" r="${r0 - 6}" fill="none" stroke="${GRID}"/>`;
  [0, 6, 12, 18].forEach(h => {
    const a = (h / 24) * 2 * Math.PI - Math.PI / 2;
    s += T(C + Math.cos(a) * (rMax + 10), C + Math.sin(a) * (rMax + 10) + 4, h === 0 ? 'midnight' : h === 12 ? 'noon' : `${h}:00`, { anchor: 'middle', size: 10 });
  });
  tr.hours.forEach((v, h) => {
    const a = ((h + 0.5) / 24) * 2 * Math.PI - Math.PI / 2, len = v ? 4 + ((rMax - r0 - 4) * v) / max : 0;
    const x1 = C + Math.cos(a) * r0, y1 = C + Math.sin(a) * r0, x2 = C + Math.cos(a) * (r0 + len), y2 = C + Math.sin(a) * (r0 + len);
    const xh = C + Math.cos(a) * rMax, yh = C + Math.sin(a) * rMax;
    s += `<line x1="${x1}" y1="${y1}" x2="${C + Math.cos(a) * (r0 + 1)}" y2="${C + Math.sin(a) * (r0 + 1)}" stroke="${GRID}" stroke-width="9"/>`;
    if (v) s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${BLUE}" stroke-width="9" stroke-linecap="round"/>`;
    s += `<line x1="${x1}" y1="${y1}" x2="${xh}" y2="${yh}" stroke="transparent" stroke-width="16"${tip(`${h}:00–${h + 1}:00: ${fmtTime(v)}`)}/>`;
  });
  const peak = tr.hours.indexOf(max);
  s += T(C, C - 4, 'most often', { anchor: 'middle', size: 10 }) + T(C, C + 14, `${peak}:00`, { anchor: 'middle', size: 16, weight: 700, fill: INK });
  return svg(240, 240, s, 'Practice time per hour of the day', 'clock');
}

// ---------------- runs over time with grade bands ----------------
function runsChart(hist) {
  const runs = hist.slice(-40);
  if (!runs.length) return empty('Your scored runs (step 3: Play) appear here.');
  const W = 520, L = 30, R = 26, Tp = 8, H = 150, pw = W - L - R, lo = 40;
  const ys = a => Tp + H - (H * (Math.max(lo, a) - lo)) / (100 - lo), xs = i => L + (runs.length === 1 ? pw / 2 : (pw * i) / (runs.length - 1));
  let s = '';
  [[97, 100, 'S'], [92, 97, 'A'], [85, 92, 'B'], [75, 85, 'C'], [lo, 75, 'D']].forEach(([a, b, g], i) => {
    s += `<rect x="${L}" y="${ys(b)}" width="${pw}" height="${ys(a) - ys(b)}" fill="${i % 2 ? '#22262b' : '#1b1e22'}"/>` + T(W - R + 6, (ys(a) + ys(b)) / 2 + 4, g, { size: 11, weight: 700, fill: g === 'S' ? GOLD : DIM });
  });
  [50, 75, 100].forEach(v => (s += T(L - 4, ys(v) + 4, v, { anchor: 'end', size: 10 })));
  s += `<path d="${runs.map((h, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(h.accuracy).toFixed(1)}`).join('')}" fill="none" stroke="${BLUE}" stroke-width="2" stroke-linejoin="round"/>`;
  runs.forEach((h, i) => {
    const ch = CHAPTERS[h.chapter];
    const t = `${new Date(h.date).toLocaleDateString()} · ch ${h.chapter} ${ch?.name ?? ''} · ${h.failed ? 'ran out of Nerve' : `grade ${h.grade}`} · ${Math.round(h.accuracy)}% · ${h.bpm} BPM${h.streak ? ` · streak ${h.streak}` : ''}`;
    s += `<circle cx="${xs(i)}" cy="${ys(h.accuracy)}" r="4.5" fill="${h.failed ? '#1F2226' : BLUE}" stroke="${h.failed ? BLUE : '#1F2226'}" stroke-width="2"/>`;
    s += `<rect x="${xs(i) - pw / runs.length / 2}" y="${Tp}" width="${pw / runs.length}" height="${H}" fill="transparent"${tip(t)}/>`;
  });
  return svg(W, Tp + H + 6, s, 'Accuracy of your recent runs with grade bands') +
    `<p class="small">Last ${runs.length} runs, oldest on the left. Filled dot = finished, hollow = ran out of Nerve.</p>`;
}

// ---------------- reading speed over weeks + top tempo per chapter ----------------
function weekKey(iso) { const d = new Date(iso); const k = dayKey(d); return addDays(k, -((d.getDay() + 6) % 7)); }
function readingSpeed(hist) {
  const by = {};
  hist.filter(h => h.ms && h.hits != null && !CHAPTERS[h.chapter]?.rhythmOnly && !h.failed).forEach(h => {
    const w = weekKey(h.date); (by[w] ??= { hits: 0, ms: 0, n: 0 }); by[w].hits += h.hits; by[w].ms += h.ms; by[w].n++;
  });
  const weeks = Object.keys(by).sort().slice(-12);
  if (!weeks.length) return empty('Finish a run with notes (chapter 1 and up) to see your reading speed.');
  const vals = weeks.map(w => (by[w].hits / by[w].ms) * 60000), top = Math.max(60, Math.ceil(Math.max(...vals) / 20) * 20);
  const W = 520, L = 34, R = 12, Tp = 10, H = 110, pw = W - L - R, xs = i => L + (weeks.length === 1 ? pw / 2 : (pw * i) / (weeks.length - 1)), ys = v => Tp + H - (H * v) / top;
  let s = '';
  [0, top / 2, top].forEach(v => (s += `<line x1="${L}" x2="${W - R}" y1="${ys(v)}" y2="${ys(v)}" stroke="${v ? GRID : AXIS}"/>` + T(L - 6, ys(v) + 4, v, { anchor: 'end', size: 10 })));
  if (weeks.length > 1) s += `<path d="${vals.map((v, i) => `${i ? 'L' : 'M'}${xs(i)},${ys(v)}`).join('')}" fill="none" stroke="${BLUE}" stroke-width="2"/>`;
  vals.forEach((v, i) => (s += `<circle cx="${xs(i)}" cy="${ys(v)}" r="4.5" fill="${BLUE}" stroke="#1F2226" stroke-width="2"/><rect x="${xs(i) - 16}" y="${Tp}" width="32" height="${H}" fill="transparent"${tip(`Week of ${fmtDay(weeks[i])}: ${Math.round(v)} correct notes per minute (${by[weeks[i]].n} runs)`)}/>`));
  s += T(L, Tp + H + 16, `week of ${fmtDay(weeks[0])}`, { size: 10 }) + (weeks.length > 1 ? T(W - R, Tp + H + 16, 'this week', { anchor: 'end', size: 10 }) : '');
  return svg(W, Tp + H + 22, s, 'Correct notes per minute in runs, per week');
}
function tempoBars(hist) {
  const chs = CHAPTERS, W = 520, L = 150, R = 60, rowH = 22, pw = W - L - R, maxB = 100, xs = b => L + (pw * b) / maxB;
  let s = '';
  chs.forEach((ch, i) => {
    const y = 4 + i * rowH, best = hist.filter(h => h.chapter === ch.id && h.passed).reduce((m, h) => Math.max(m, h.bpm), 0), goal = ch.tempos[ch.tempos.length - 1];
    s += T(L - 8, y + 14, `${ch.id}. ${esc(ch.name)}`, { anchor: 'end', size: 11, fill: best ? INK : DIM });
    s += `<rect x="${L}" y="${y + 5}" width="${pw}" height="10" rx="3" fill="#24282d"/>`;
    if (best) s += `<rect x="${L}" y="${y + 5}" width="${xs(best) - L}" height="10" rx="3" fill="${best >= goal ? GOLD : BLUE}"/>`;
    s += `<line x1="${xs(goal)}" x2="${xs(goal)}" y1="${y + 2}" y2="${y + 18}" stroke="${INK}" stroke-width="1.5"/>`;
    s += T(W - R + 8, y + 14, best ? `${best} BPM` : '–', { size: 10, fill: best ? INK : DIM });
    s += `<rect x="0" y="${y}" width="${W}" height="${rowH}" fill="transparent"${tip(`${ch.name}: ${best ? `fastest passed run ${best} BPM` : 'no passed run yet'} · top tempo step ${goal} BPM`)}/>`;
  });
  return svg(W, 8 + chs.length * rowH, s, 'Fastest passed tempo per chapter') + '<p class="small">White tick = the chapter\'s top tempo step. Gold = reached it.</p>';
}

// ---------------- records, activity, achievements ----------------
function records(store, p) {
  const tr = store.state.track, r = tr.records, days = Object.entries(tr.days);
  const best = f => days.reduce((m, [k, d]) => (d[f] > (m?.[1] ?? 0) ? [k, d[f]] : m), null);
  const notesDay = best('ok'), timeDay = best('ms');
  const when = x => (x?.date ? `<small>${fmtDay(x.date)}</small>` : '');
  const items = [
    ['≈', 'Longest streak', p.s.bestStreak ? `${p.s.bestStreak} notes` : '–', when(r.bestStreak)],
    ['★', 'Best score', r.bestScore ? nf(r.bestScore.value) : '–', when(r.bestScore)],
    ['♪', 'Fastest tempo passed', r.topBpm ? `${r.topBpm.value} BPM` : '–', when(r.topBpm)],
    ['➶', 'Fastest drill', r.fastestDrill ? `${(r.fastestDrill.value / 1000).toFixed(2)} s/note` : '–', when(r.fastestDrill)],
    ['⛰', 'Longest drill', r.longestDrill ? `${r.longestDrill.value} notes` : '–', when(r.longestDrill)],
    ['♫', 'Most notes in a day', notesDay ? nf(notesDay[1]) : '–', notesDay ? `<small>${fmtDay(notesDay[0])}</small>` : ''],
    ['◷', 'Longest day', timeDay ? fmtTime(timeDay[1]) : '–', timeDay ? `<small>${fmtDay(timeDay[0])}</small>` : ''],
    ['☀', 'Days in a row', p.s.bestDayRun || '–', ''],
    ['⚡', 'Reading speed (runs)', r.readingSpeed ? `${r.readingSpeed.value} notes/min` : '–', when(r.readingSpeed)],
    ['»', 'Practice pace (20 notes)', r.practicePace ? `${r.practicePace.value} notes/min` : '–', when(r.practicePace)],
    ['∞', 'Longest endless practice', r.longestPractice ? `${r.longestPractice.value} notes` : '–', when(r.longestPractice)],
  ];
  return `<div class="records">${items.map(([i, l, v, w]) => `<div class="rec"><span class="ri">${i}</span><div><div class="rl">${l}</div><div class="rv">${v} ${w}</div></div></div>`).join('')}</div>`;
}

function activity(store) {
  const d = Object.values(store.state.track.days), sum = f => d.reduce((t, x) => t + x[f], 0);
  const rows = [['Lessons', sum('lessons')], ['Practices', sum('practices')], ['Runs (with the beat)', Math.max(sum('runs'), 0)], ['Note drills', sum('drills')]];
  const max = Math.max(1, ...rows.map(r => r[1]));
  return `<div class="xpparts">${rows.map(([n, v]) => `<div class="xprow"${tip(`${n}: ${v}`)}><span>${n}</span><i><b style="width:${(100 * v) / max}%;background:${BLUE}"></b></i><em>${v}</em></div>`).join('')}</div>`;
}

function achievements(p) {
  const sorted = [...p.all].sort((a, b) => b.earned - a.earned || b.value / b.goal - a.value / a.goal);
  return `<p class="sub">${p.earned.length} of ${p.all.length} earned</p><div class="achs">${sorted.map(a => `
    <div class="ach ${a.earned ? 'got' : ''}"${tip(`${a.name}: ${a.desc}${a.earned ? '' : ` (${nf(a.value)} / ${nf(a.goal)})`} · +${a.xp} XP`)}>
      <div class="medal">${a.icon}</div>
      <div><div class="an">${a.name}</div><div class="ad">${a.desc}</div>
      ${a.earned ? `<div class="aw">+${a.xp} XP${p.dates[a.id] ? ' · ' + fmtDay(p.dates[a.id]) : ''}</div>` : `<div class="ap"><i style="width:${(100 * a.value) / a.goal}%"></i></div>`}</div>
    </div>`).join('')}</div>`;
}

function notesTable(store) {
  const rows = taughtNotes().map(n => {
    const k = n.key, s = store.note(k), acc = store.accuracy(k), rt = store.medianRt(k);
    return `<tr><td>${noteName(n.midi)} <small>${n.clef}</small></td><td class="m-${store.mastery(k)}">${store.mastery(k)}</td><td>${s.seen}</td><td>${acc == null ? '–' : Math.round(acc * 100) + '%'}</td><td>${rt == null ? '–' : (rt / 1000).toFixed(2) + ' s'}</td></tr>`;
  }).join('');
  return `<details class="tablev"><summary>Table of every note</summary><p class="small">"Fluent" = 95% correct and a median response under 0.8 s, measured in drills. Accuracy is over the last 20 times you saw the note.</p>
    <table><tr><th>Note</th><th>Status</th><th>Seen</th><th>Accuracy</th><th>Speed</th></tr>${rows}</table></details>`;
}

/** The whole dashboard as HTML. p = progress(store) from progress.js. */
export function statsHTML(store, p) {
  const tr = store.state.track;
  p = { ...p, dates: tr.achievements };
  const since = tr.since ? `Daily tracking since ${fmtDay(tr.since)}.` : '';
  return `<div class="dash">
    ${hero(p)}
    ${tiles(store, p)}
    ${card('Practice calendar', `Notes read each day. Missed days are fine: little and often works best. ${since}`, calendar(tr), 'wide')}
    ${card('Reading map', 'Every note you have been taught, on the grand staff. Hover a note for details.', readingMap(store), 'wide')}
    <div class="grid">
      ${card('Last 30 days', '', last30(tr))}
      ${card('Reading speed per note', 'Median time from seeing a note to playing it, in drills.', speedBars(store))}
      ${card('Early or late?', 'When you hit the right note, how far from the beat it was.', timingChart(tr))}
      ${card('Misreads', 'Which note you played when another was written.', confusionGrid(store))}
      ${card('Your runs', 'Accuracy of each scored run, with the grade it got.', runsChart(store.state.history))}
      ${card('Reading speed', 'Correct notes per minute in finished runs, per week.', readingSpeed(store.state.history))}
      ${card('Fastest tempo per chapter', 'The quickest run you passed (92%+) in each chapter.', tempoBars(store.state.history))}
      ${card('Keys you play', 'Every key press, on every screen, free play included.', keyboardHeat(tr))}
      ${card('When you practise', 'Time at the keyboard per hour of the day.', practiceClock(tr))}
      ${card('What you did', 'Since daily tracking started.', activity(store))}
    </div>
    ${card('Personal records', '', records(store, p), 'wide')}
    ${card('Achievements', '', achievements(p), 'wide')}
    ${notesTable(store)}
  </div>`;
}

/** One shared tooltip for every [data-tip] mark. */
export function wireTips(root) {
  const t = document.createElement('div');
  t.className = 'viztip'; t.setAttribute('role', 'tooltip');
  document.body.appendChild(t);
  const move = e => {
    const el = e.target.closest?.('[data-tip]');
    if (!el || !root.contains(el)) { t.style.opacity = 0; return; }
    t.textContent = el.dataset.tip; t.style.opacity = 1;
    const r = t.getBoundingClientRect(), x = Math.min(window.innerWidth - r.width - 8, e.clientX + 14), y = e.clientY + 18 + r.height > window.innerHeight ? e.clientY - r.height - 10 : e.clientY + 18;
    t.style.transform = `translate(${Math.max(8, x)}px, ${y}px)`;
  };
  root.addEventListener('mousemove', move);
  root.addEventListener('mouseleave', () => (t.style.opacity = 0));
  return () => t.remove();
}
