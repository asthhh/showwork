// ShowWork — application
import { CNN, rasterize } from './cnn.js';
import { Recognizer } from './recognizer.js';
import { HandWriter } from './synth.js';
import { checkWork } from './diagnose.js';
import { feedback, validText, outcomeText, ecfText, diagKey, diagTitle, mathText } from './messages.js';
import { t, UI } from './i18n.js';
import { mathHTML, inkHTML, esc } from './typeset.js';
import { generate, practiceFor, LEVELS, EXAMPLES } from './problems.js';
import { parseLine, solveEq, describeSet, varsOf, toRF } from './algebra.js';
import { renderModel } from './model-page.js';

const NROWS = 7;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const store = {
  get(k, d) { try { const v = localStorage.getItem('showwork.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('showwork.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const S = {
  lang: store.get('lang', (navigator.language || 'en').slice(0, 2) === 'ru' ? 'ru' : (navigator.language || '').startsWith('kk') ? 'kk' : 'en'),
  problem: '3(x - 2) = 2x + 5', v: 'x',
  rows: [], tool: 'pen', typing: false, xray: false, selected: null, hint: {}, result: null,
  profile: store.get('profile', {}), seen: new Set(), level: 1, seed: Date.now() % 100000, exampleIdx: 0,
  rec: null, hw: null, sid: 0, undo: [], writing: false, prevStatus: [],
};
const freshRows = () => Array.from({ length: NROWS }, () => ({ strokes: [], typed: '', mode: 'ink', overrides: {}, rec: null }));
S.rows = freshRows();

// ---------------------------------------------------------------- geometry
const sheet = $('#sheet'), canvas = $('#ink'), marks = $('#marks'), rowsEl = $('#rows');
const ctx = canvas.getContext('2d');
let G = { row: 84, gutter: 64, reading: 250, w: 800, h: 588 };
function measure() {
  const cs = getComputedStyle(document.documentElement);
  G.row = parseFloat(cs.getPropertyValue('--row')) || 84;
  G.gutter = parseFloat(cs.getPropertyValue('--gutter')) || 64;
  G.reading = parseFloat(cs.getPropertyValue('--reading')) || 0;
  G.w = sheet.clientWidth; G.h = NROWS * G.row;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(G.w * dpr); canvas.height = Math.round(G.h * dpr);
  canvas.style.width = G.w + 'px'; canvas.style.height = G.h + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  marks.setAttribute('viewBox', `0 0 ${G.w} ${G.h}`); marks.setAttribute('width', G.w); marks.setAttribute('height', G.h);
  redrawInk(); drawMarks(false);
}
const inkRight = () => G.w - G.reading;

// ---------------------------------------------------------------- rows DOM
function buildRows() {
  rowsEl.innerHTML = '';
  for (let i = 0; i < NROWS; i++) {
    const r = document.createElement('div'); r.className = 'row'; r.dataset.i = i;
    r.innerHTML = `<div class="num">${i + 1}</div><div class="ink-zone"></div><div class="reading empty"></div><button type="button" class="row-btn"></button>`;
    rowsEl.appendChild(r);
  }
  $$('.row-btn', rowsEl).forEach((b, i) => b.addEventListener('click', () => selectRow(i)));
}
function rowEl(i) { return rowsEl.children[i]; }

// ---------------------------------------------------------------- ink drawing
function drawStroke(s, color = '#1c3fae') {
  const p = s.pts; if (!p.length) return;
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (p.length === 1 || (p.length === 2 && Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) < 1)) { ctx.beginPath(); ctx.arc(p[0][0], p[0][1], 2, 0, 7); ctx.fill(); return; }
  ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]);
  for (let k = 1; k < p.length - 1; k++) { const mx = (p[k][0] + p[k + 1][0]) / 2, my = (p[k][1] + p[k + 1][1]) / 2; ctx.quadraticCurveTo(p[k][0], p[k][1], mx, my); }
  ctx.lineTo(p[p.length - 1][0], p[p.length - 1][1]); ctx.stroke();
}
function redrawInk() {
  ctx.clearRect(0, 0, G.w, G.h);
  if (S.live || S.rows.some((r) => r.strokes.length)) { const ph = document.querySelector('.placeholder'); if (ph) ph.remove(); }
  for (const r of S.rows) if (r.mode === 'ink') for (const s of r.strokes) drawStroke(s);
  if (S.live) drawStroke(S.live);
}

// ---------------------------------------------------------------- pointer input
function pos(e) { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }
function rowOf(stroke) { const ys = stroke.pts.map((p) => p[1]).sort((a, b) => a - b); return Math.max(0, Math.min(NROWS - 1, Math.floor(ys[ys.length >> 1] / G.row))); }
canvas.addEventListener('pointerdown', (e) => {
  if (S.typing || S.writing || !S.rec) return;
  const [x, y] = pos(e); if (x < G.gutter + 2 || x > inkRight() - 2) return;
  canvas.setPointerCapture(e.pointerId); closePop();
  if (S.tool === 'eraser') { erase(x, y); S.erasing = true; return; }
  S.live = { id: ++S.sid, pts: [[x, y]] };
});
canvas.addEventListener('pointermove', (e) => {
  if (S.erasing) { const [x, y] = pos(e); erase(x, y); return; }
  if (!S.live) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  for (const ev of evs) {
    const [x, y] = pos(ev); const last = S.live.pts[S.live.pts.length - 1];
    if (Math.hypot(x - last[0], y - last[1]) < 1.2) continue;
    ctx.strokeStyle = '#1c3fae'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(x, y); ctx.stroke();
    S.live.pts.push([x, y]);
  }
});
const endStroke = () => {
  if (S.erasing) { S.erasing = false; return; }
  const s = S.live; S.live = null; if (!s) return;
  if (s.pts.length === 1) s.pts.push([s.pts[0][0] + 0.5, s.pts[0][1] + 0.5]);
  addStroke(s);
};
canvas.addEventListener('pointerup', endStroke);
canvas.addEventListener('pointercancel', endStroke);

function addStroke(s, record = true) {
  const r = rowOf(s); S.rows[r].strokes.push(s); S.rows[r].mode = 'ink';
  if (record) S.undo.push({ type: 'add', r, s });
  redrawInk(); scheduleRecognize(r);
}
function erase(x, y) {
  let hit = false;
  S.rows.forEach((row, r) => {
    row.strokes = row.strokes.filter((s) => {
      const near = s.pts.some((p) => Math.hypot(p[0] - x, p[1] - y) < 12);
      if (near) { S.undo.push({ type: 'erase', r, s }); hit = true; scheduleRecognize(r); }
      return !near;
    });
  });
  if (hit) redrawInk();
}
function undo() {
  const a = S.undo.pop(); if (!a) return;
  const row = S.rows[a.r];
  if (a.type === 'add') row.strokes = row.strokes.filter((s) => s !== a.s);
  else if (a.type === 'erase') row.strokes.push(a.s), row.strokes.sort((p, q) => p.id - q.id);
  else if (a.type === 'clear') { S.rows = a.rows; renderAllReadings(); }
  redrawInk(); scheduleRecognize(a.r);
}

// ---------------------------------------------------------------- recognition
const timers = {};
function scheduleRecognize(r, delay = 260) {
  clearTimeout(timers[r]); timers[r] = setTimeout(() => { recognizeRow(r); runCheck(); }, delay);
}
function estimateH(strokes) {
  const hs = strokes.map((s) => { const ys = s.pts.map((p) => p[1]); return Math.max(...ys) - Math.min(...ys); }).filter((h) => h > 0.18 * G.row).sort((a, b) => a - b);
  const med = hs.length ? hs[hs.length >> 1] : 0.5 * G.row;
  return Math.max(0.6 * G.row, Math.min(1.8 * G.row, 1.95 * med));
}
function recognizeRow(r) {
  const row = S.rows[r];
  if (!S.rec || row.mode !== 'ink' || !row.strokes.length) { row.rec = null; renderReading(r); return; }
  row.rec = S.rec.recognize(row.strokes, { H: estimateH(row.strokes), vars: [S.v], overrides: row.overrides });
  renderReading(r);
}
const rowText = (row) => (row.mode === 'typed' ? row.typed : row.rec ? row.rec.text : '');

function renderReading(r) {
  const row = S.rows[r]; const el = rowEl(r); const rd = $('.reading', el);
  const ph = $('.placeholder', el); if (ph) ph.remove();
  const inp = $('input.typed', el);
  if (row.mode === 'typed') {
    if (!inp) {
      const i = document.createElement('input'); i.className = 'typed'; i.value = row.typed; i.autocomplete = 'off'; i.spellcheck = false;
      i.setAttribute('aria-label', t(S.lang, 'line', { n: r + 1 })); i.placeholder = t(S.lang, 'typed_ph', { n: r + 1 });
      i.addEventListener('input', () => { row.typed = i.value; renderReadingText(r); clearTimeout(timers['t' + r]); timers['t' + r] = setTimeout(runCheck, 350); });
      i.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); const n = $('input.typed', rowEl(Math.min(NROWS - 1, r + 1))); n && n.focus(); } if (e.key === 'ArrowUp') { e.preventDefault(); const n = $('input.typed', rowEl(Math.max(0, r - 1))); n && n.focus(); } });
      $('.ink-zone', el).appendChild(i);
    }
  } else if (inp) inp.remove();
  renderReadingText(r);
  const empty = S.rows.every((x) => !rowText(x).trim() && !x.strokes.length);
  if (r === 0 && empty && row.mode === 'ink' && !S.writing) { const p = document.createElement('div'); p.className = 'placeholder'; p.textContent = t(S.lang, 'first_line'); $('.ink-zone', el).appendChild(p); }
}
function renderReadingText(r) {
  const row = S.rows[r]; const rd = $('.reading', rowEl(r));
  const txt = rowText(row);
  if (!txt.trim()) { rd.className = 'reading empty'; rd.innerHTML = row.strokes.length && row.mode === 'ink' ? esc(t(S.lang, 'cant_read')) : ''; return; }
  rd.className = 'reading';
  if (row.mode === 'ink' && row.rec) {
    const chosen = new Map(row.rec.symbols.map((s) => [s.key, s]));
    rd.innerHTML = `<span class="mline">${inkHTML(row.rec.tree, chosen)}</span>`;
    $$('.sym', rd).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); openPop(r, b); }));
  } else rd.innerHTML = `<span class="mline">${mathHTML(txt, orWord())}</span>`;
}
function renderAllReadings() { for (let i = 0; i < NROWS; i++) renderReading(i); }
const orWord = () => ({ en: 'or', ru: 'или', kk: 'немесе' }[S.lang]);

// ---------------------------------------------------------------- correction popover
const pop = $('#pop');
function openPop(r, btn) {
  const row = S.rows[r]; const key = btn.dataset.key;
  const sym = row.rec.symbols.find((s) => s.key === key); if (!sym) return;
  const label = (c) => (c === '-' ? '−' : c === 'dot' ? '·' : c);
  pop.innerHTML = `<p>${esc(t(S.lang, 'did_you_mean'))}</p><div class="alts">${sym.alts.filter(([c]) => c !== 'dot').map(([c, p]) => `<button type="button" data-c="${esc(c)}" aria-current="${c === sym.c}">${esc(label(c))}<small>${Math.round(p * 100)}%</small></button>`).join('')}</div><button type="button" class="linkish" data-type>${esc(t(S.lang, 'type_line'))}</button>`;
  pop.hidden = false;
  const b = btn.getBoundingClientRect(), host = $('#practice').getBoundingClientRect();
  pop.style.left = Math.max(8, Math.min(b.left - host.left - 40, host.width - 230)) + 'px'; pop.style.top = (b.bottom - host.top + 8) + 'px';
  $$('.alts button', pop).forEach((x) => x.addEventListener('click', () => { row.overrides[key] = x.dataset.c; closePop(); recognizeRow(r); runCheck(); }));
  $('[data-type]', pop).addEventListener('click', () => { row.mode = 'typed'; row.typed = rowText(row); closePop(); renderReading(r); redrawInk(); runCheck(); $('input.typed', rowEl(r)).focus(); });
  ($('.alts button[aria-current="true"]', pop) || $('.alts button', pop)).focus();
  S.popFrom = btn;
}
function closePop() { if (!pop.hidden) { pop.hidden = true; if (S.popFrom && document.body.contains(S.popFrom)) S.popFrom.focus(); S.popFrom = null; } }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePop(); });
document.addEventListener('click', (e) => { if (!pop.hidden && !pop.contains(e.target)) { pop.hidden = true; S.popFrom = null; } });

// ---------------------------------------------------------------- checking
function runCheck() {
  const texts = S.rows.map(rowText);
  let last = texts.length; while (last > 0 && !texts[last - 1].trim()) last--;
  S.result = last ? checkWork(S.problem, texts.slice(0, last)) : null;
  // a mistake goes into the profile only if it is still there after the student pauses
  clearTimeout(timers.profile);
  timers.profile = setTimeout(recordProfile, S.writing ? 0 : 5000);
  drawMarks(true); renderVerdict(); renderNote(); renderProfile();
  if (!$('#how').hidden) renderHow();
}

function recordProfile() {
  if (S.writing) { timers.profile = setTimeout(recordProfile, 1500); return; }
  if (!S.result || !S.result.lines) return;
  const texts = S.rows.map(rowText);
  S.result.lines.forEach((l, i) => {
    if (!l || l.status !== 'wrong') return;
    const key = diagKey(l.diag && l.diag.best);
    const sig = `${S.problem}|${i}|${texts[i]}|${key}`;
    if (S.seen.has(sig)) return;
    S.seen.add(sig); const p = S.profile[key] || { n: 0 }; p.n++; p.problem = S.problem; S.profile[key] = p; store.set('profile', S.profile);
  });
  renderProfile();
}
function statusOf(i) { const l = S.result && S.result.lines[i]; return l ? l.status : 'none'; }
function selectedRow() {
  if (S.selected !== null && S.result && S.result.lines[S.selected] && S.result.lines[S.selected].status !== 'empty') return S.selected;
  if (S.result && S.result.firstError !== null && S.result.firstError !== undefined) return S.result.firstError;
  if (S.result) { const ls = S.result.lines; for (let i = ls.length - 1; i >= 0; i--) if (ls[i] && ls[i].status !== 'empty') return i; }
  return null;
}
function selectRow(i) { S.selected = i; renderNote(); drawMarks(false); if (!$('#how').hidden) renderHow(); }

// ---------------------------------------------------------------- teacher marks
function inkBox(i) {
  const row = S.rows[i];
  if (row.mode !== 'ink' || !row.strokes.length) return { x0: G.gutter + 12, x1: Math.min(inkRight() - 12, G.gutter + 260), y0: i * G.row + 18, y1: (i + 1) * G.row - 18 };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of row.strokes) for (const p of s.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  return { x0, x1, y0, y1 };
}
function wobbly(cx, cy, rx, ry, seed) {
  // a hand-drawn ellipse that overshoots its start, like a teacher's circle
  const pts = []; const n = 40; let r = seed;
  const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  const a0 = -2.2 + rnd() * 0.4;
  for (let k = 0; k <= n + 5; k++) { const a = a0 + (k / n) * Math.PI * 2; const wob = 1 + (rnd() - 0.5) * 0.05 + (k > n ? 0.07 : 0); pts.push([cx + rx * wob * Math.cos(a), cy + ry * wob * Math.sin(a)]); }
  return 'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L');
}
function drawMarks(animate) {
  if (!S.result) { marks.innerHTML = ''; S.prevStatus = []; xray(); return; }
  const out = []; const sel = selectedRow();
  for (let i = 0; i < NROWS; i++) {
    const st = statusOf(i); const cx = G.gutter / 2 + 4, cy = i * G.row + G.row / 2 + 4;
    const anim = animate && S.prevStatus[i] !== st ? ' draw' : '';
    rowEl(i).classList.toggle('focus', i === sel && st === 'wrong');
    rowEl(i).classList.toggle('sel', i === sel && st !== 'empty' && st !== 'none' && st !== 'wrong');
    if (st === 'valid' || (st === 'case')) out.push(`<path class="mark ok${anim}" style="--len:40" d="M${cx - 10} ${cy - 1} l6.5 7.5 l13 -17"/>`);
    else if (st === 'ecf') out.push(`<path class="mark grey${anim}" style="--len:40" d="M${cx - 10} ${cy - 1} l6.5 7.5 l13 -17"/>`);
    else if (st === 'wrong') {
      out.push(`<path class="mark bad${anim}" style="--len:30" d="M${cx - 8} ${cy - 9} l16 17"/><path class="mark bad${anim}" style="--len:30;animation-delay:.12s" d="M${cx + 8} ${cy - 9} l-16 17"/>`);
      const b = inkBox(i); const rx = (b.x1 - b.x0) / 2 + 16, ry = Math.max(20, (b.y1 - b.y0) / 2 + 9);
      out.push(`<path class="mark ring${anim}" style="--len:${Math.round(6.6 * Math.max(rx, ry) * 1.1)};animation-delay:.18s" d="${wobbly((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, rx, ry, i * 77 + 13)}"/>`);
    } else if (st === 'unreadable') out.push(`<text x="${cx - 6}" y="${cy + 8}" class="margin-note" style="fill:#8f9bb1">?</text>`);
    S.prevStatus[i] = st;
  }
  marks.innerHTML = out.join('');
  xray();
}
function xray() {
  marks.querySelectorAll('.x').forEach((n) => n.remove());
  if (!S.xray) return;
  const parts = [];
  S.rows.forEach((row) => {
    if (row.mode !== 'ink' || !row.rec) return;
    for (const s of row.rec.symbols) {
      const st = row.strokes.filter((k) => s.ids.includes(k.id)); if (!st.length) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const k of st) for (const p of k.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      parts.push(`<rect class="xbox x" x="${x0 - 3}" y="${y0 - 3}" width="${x1 - x0 + 6}" height="${y1 - y0 + 6}" rx="2"/><text class="xlabel x" x="${x0 - 2}" y="${y0 - 6}">${esc(s.c === '-' ? '−' : s.c)} ${Math.round(s.p * 100)}%</text>`);
    }
  });
  marks.insertAdjacentHTML('beforeend', parts.join(''));
}

// ---------------------------------------------------------------- verdict, note, profile
function renderVerdict() {
  const el = $('#verdict'); const R = S.result; const L = S.lang;
  if (!R) { el.className = 'verdict'; el.innerHTML = `<p>${esc(outcomeText(L, 'empty'))}</p><div class="acts"></div>`; return; }
  if (R.error) { el.className = 'verdict err'; el.innerHTML = `<p>${esc(R.message)}</p>`; return; }
  let key = R.outcome; const n = (R.firstError ?? 0) + 1;
  if (key === 'incomplete') key = R.firstError === null ? 'incomplete_ok' : 'incomplete_err';
  const ok = key === 'solved' || key === 'incomplete_ok' || key === 'simplified';
  el.className = 'verdict ' + (ok ? 'ok' : 'err');
  const acts = [];
  if (key === 'solved' || key === 'simplified') acts.push(`<button class="btn" data-act="next">${esc(t(L, 'next'))}</button>`);
  if (R.firstError !== null && R.firstError !== undefined) {
    acts.push(`<button class="btn red" data-act="practise">${esc(t(L, 'practise'))}</button>`);
    acts.push(`<button class="btn quiet" data-act="retry">${esc(t(L, 'retry', { n }))}</button>`);
  }
  el.innerHTML = `<p>${esc(outcomeText(L, key, n))}</p><div class="acts">${acts.join('')}</div>`;
  $$('[data-act]', el).forEach((b) => b.addEventListener('click', () => action(b.dataset.act)));
}
function action(a) {
  if (a === 'next') newProblem();
  if (a === 'practise') { const i = S.result.firstError; const key = diagKey(S.result.lines[i].diag && S.result.lines[i].diag.best); setProblem(practiceFor(key, ++S.seed)); }
  if (a === 'retry') { const from = S.result.firstError; for (let i = from; i < NROWS; i++) { S.rows[i] = { strokes: [], typed: '', mode: S.typing ? 'typed' : 'ink', overrides: {}, rec: null }; } S.selected = null; redrawInk(); renderAllReadings(); runCheck(); }
}
function renderNote() {
  const el = $('#note'); const L = S.lang; const i = selectedRow();
  if (i === null || !S.result || !S.result.lines) { el.className = 'note grey'; el.innerHTML = `<p>${esc(t(L, 'note_empty'))}</p>`; return; }
  const l = S.result.lines[i]; const which = `<p class="which">${esc(t(L, 'line', { n: i + 1 }))}</p>`;
  if (!l || l.status === 'empty') { el.className = 'note grey'; el.innerHTML = `<p>${esc(t(L, 'note_empty'))}</p>`; return; }
  if (l.status === 'wrong') {
    const f = feedback(L, l.diag, S.v); const lvl = S.hint[i] || 1;
    let html = `${which}<h2>${esc(f.title)}</h2><p>${esc(f.nudge)}</p>`;
    if (lvl >= 2) html += `<p>${esc(f.explain)}</p>${f.witness && f.explain !== f.witness ? `<p class="witness">${esc(f.witness)}</p>` : ''}`;
    if (lvl >= 3 && f.fix) html += `<p class="fix-head">${esc(t(L, 'fix_head'))}</p><div class="fix">${mathHTML(f.fix.replace(/−/g, '-'), orWord())}</div>`;
    const btns = [];
    if (lvl < 2) btns.push(`<button class="btn quiet small" data-h="2">${esc(t(L, 'hint2'))}</button>`);
    if (lvl < 3 && f.fix) btns.push(`<button class="btn quiet small" data-h="3">${esc(t(L, 'hint3'))}</button>`);
    html += `<div class="reveal">${btns.join('')}</div>`;
    el.className = 'note'; el.innerHTML = html;
    $$('[data-h]', el).forEach((b) => b.addEventListener('click', () => { S.hint[i] = +b.dataset.h; renderNote(); $('#note').querySelector('h2').focus?.(); }));
    $$('[data-p]', el).forEach((b) => b.addEventListener('click', () => setProblem(practiceFor(b.dataset.p, ++S.seed))));
    return;
  }
  if (l.status === 'valid' || l.status === 'case') { el.className = 'note ok'; el.innerHTML = `${which}<h2>${esc(t(L, l.status === 'case' ? 'case_head' : 'valid_head'))}</h2><p>${esc(mathText(validText(L, l.how)))}</p>`; return; }
  if (l.status === 'ecf') { el.className = 'note grey'; el.innerHTML = `${which}<h2>${esc(t(L, 'ecf_head', { n: S.result.firstError + 1 }))}</h2><p>${esc(ecfText(L))}</p>`; return; }
  if (l.status === 'unreadable') {
    const msg = (l.message || '').startsWith('wrong_var:') ? t(L, 'wrong_var', { v: l.message.split(':')[1] }) : l.message;
    el.className = 'note grey'; el.innerHTML = `${which}<h2>${esc(t(L, 'unreadable_head'))}</h2><p>${esc(msg || '')}</p>`; return;
  }
  el.innerHTML = '';
}
function renderProfile() {
  const ul = $('#profile'); const L = S.lang;
  const keys = Object.keys(S.profile).sort((a, b) => S.profile[b].n - S.profile[a].n);
  if (!keys.length) { ul.innerHTML = `<li class="empty">${esc(t(L, 'profile_empty'))}</li>`; $('#btn-summary').hidden = true; return; }
  $('#btn-summary').hidden = false;
  ul.innerHTML = keys.map((k) => `<li><span class="count">${S.profile[k].n}</span><span class="title">${esc(diagTitle(L, k))}</span><button type="button" data-k="${esc(k)}">${esc(t(L, 'practice_one'))}</button></li>`).join('');
  $$('button', ul).forEach((b) => b.addEventListener('click', () => setProblem(practiceFor(b.dataset.k, ++S.seed))));
}
$('#btn-summary').addEventListener('click', async () => {
  const L = S.lang; const keys = Object.keys(S.profile).sort((a, b) => S.profile[b].n - S.profile[a].n);
  const text = [t(L, 'summary_title'), ...keys.map((k) => `- ${diagTitle(L, k)}: ${S.profile[k].n}`)].join('\n');
  try { await navigator.clipboard.writeText(text); } catch { /* clipboard blocked */ }
  const b = $('#btn-summary'); b.textContent = t(L, 'copied'); setTimeout(() => { b.textContent = t(L, 'copy_summary'); }, 1800);
});

// ---------------------------------------------------------------- problems
function setProblem(text, keepWork = false) {
  S.problem = text; S.hint = {}; S.selected = null;
  try { const p = parseLine(text); const vs = [...varsOf(p.kind === 'or' ? { items: p.items } : p.node)]; S.v = vs[0] || 'x'; } catch { S.v = 'x'; }
  $('#problem').innerHTML = mathHTML(text, orWord());
  if (!keepWork) { S.rows = freshRows(); if (S.typing) S.rows.forEach((r) => (r.mode = 'typed')); S.undo = []; S.prevStatus = []; }
  redrawInk(); renderAllReadings(); runCheck();
}
function newProblem() { const lv = LEVELS[S.level]; const tmpl = lv.templates[S.seed % lv.templates.length]; S.seed++; setProblem(generate(tmpl, S.seed)); }
$('#btn-new').addEventListener('click', newProblem);
$('#level').addEventListener('change', (e) => { S.level = +e.target.value; newProblem(); });
$('#btn-own').addEventListener('click', () => { const f = $('#own'); f.hidden = !f.hidden; $('#btn-own').setAttribute('aria-expanded', String(!f.hidden)); if (!f.hidden) $('#own-input').focus(); });
$('#own-cancel').addEventListener('click', () => { $('#own').hidden = true; $('#btn-own').setAttribute('aria-expanded', 'false'); });
$('#own').addEventListener('submit', (e) => {
  e.preventDefault(); const v = $('#own-input').value.trim(); const err = $('#own-error');
  try {
    const p = parseLine(v); if (p.kind !== 'eq' && p.kind !== 'expr') throw new Error('one equation, please');
    const vs = [...varsOf(p.node)]; if (vs.length > 1) throw new Error('use one unknown');
    if (p.kind === 'eq') solveEq(p.node, vs[0] || 'x'); else toRF(p.node, vs[0] || 'x');
    err.textContent = ''; $('#own').hidden = true; $('#btn-own').setAttribute('aria-expanded', 'false'); setProblem(v);
  } catch (ex) { err.textContent = t(S.lang, 'own_bad', { m: ex.message }); }
});

// ---------------------------------------------------------------- tools
function setTool(tool) { S.tool = tool; $('#tool-pen').setAttribute('aria-pressed', String(tool === 'pen')); $('#tool-eraser').setAttribute('aria-pressed', String(tool === 'eraser')); sheet.classList.toggle('eraser', tool === 'eraser'); }
$('#tool-pen').addEventListener('click', () => setTool('pen'));
$('#tool-eraser').addEventListener('click', () => setTool('eraser'));
$('#tool-undo').addEventListener('click', undo);
$('#tool-clear').addEventListener('click', () => { S.undo.push({ type: 'clear', r: 0, rows: S.rows }); S.rows = freshRows(); if (S.typing) S.rows.forEach((r) => (r.mode = 'typed')); S.hint = {}; S.selected = null; redrawInk(); renderAllReadings(); runCheck(); });
$('#tool-xray').addEventListener('click', () => { S.xray = !S.xray; $('#tool-xray').setAttribute('aria-pressed', String(S.xray)); xray(); });
$('#tool-type').addEventListener('click', () => setTyping(!S.typing));
function setTyping(on) {
  S.typing = on; $('#tool-type').setAttribute('aria-pressed', String(on)); $('#tool-type span').textContent = t(S.lang, on ? 'write' : 'type');
  sheet.classList.toggle('typing', on);
  S.rows.forEach((r) => { if (on) { r.typed = r.typed || rowText(r); r.mode = 'typed'; } else { r.mode = r.strokes.length || !r.typed ? 'ink' : 'typed'; } });
  redrawInk(); renderAllReadings(); runCheck();
  if (on) { const first = S.rows.findIndex((r) => !r.typed); const inp = $('input.typed', rowEl(Math.max(0, first))); inp && inp.focus(); }
}
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); undo(); }
});

// ---------------------------------------------------------------- example: auto-writing
async function playExample() {
  if (S.writing || !S.hw) return;
  const ex = EXAMPLES[S.exampleIdx++ % EXAMPLES.length];
  if (S.typing) setTyping(false);
  setProblem(ex.problem);
  S.writing = true; $('#btn-example').disabled = true; $('#status').textContent = t(S.lang, 'writing');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (let i = 0; i < ex.lines.length; i++) {
    const opts = { font: 'cursive', seed: 11 + i * 31 + S.exampleIdx * 7, size: 34, x0: G.gutter + 24, y0: i * G.row + G.row * 0.72 };
    let strokes = S.hw.write(ex.lines[i].replace(/\s+/g, ''), opts);
    const maxX = Math.max(...strokes.flat().map((p) => p[0])); const room = inkRight() - 14;
    if (maxX > room) { opts.size = Math.max(18, 34 * (room - opts.x0) / (maxX - opts.x0)); opts.x0 = G.gutter + 14; strokes = S.hw.write(ex.lines[i].replace(/\s+/g, ''), opts); }
    for (const pts of strokes) {
      const s = { id: ++S.sid, pts: [] };
      if (reduce) { s.pts = pts; } else {
        S.live = s;
        const dense = densify(pts, 3);
        for (let k = 0; k < dense.length; k += 3) { s.pts.push(...dense.slice(k, k + 3)); redrawInk(); await frame(); }
        S.live = null;
      }
      s.pts = pts.length > 1 ? densify(pts, 3) : [pts[0], [pts[0][0] + 0.5, pts[0][1] + 0.5]];
      S.rows[i].strokes.push(s); redrawInk();
      if (!reduce) await sleep(60);
    }
    recognizeRow(i); runCheck();
    await sleep(reduce ? 0 : 420);
  }
  S.writing = false; $('#btn-example').disabled = false; $('#status').textContent = t(S.lang, 'ready');
  clearTimeout(timers.profile); recordProfile();
}
function densify(pts, step) { const out = [pts[0]]; for (let k = 1; k < pts.length; k++) { const [x0, y0] = pts[k - 1], [x1, y1] = pts[k]; const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step)); for (let j = 1; j <= n; j++) out.push([x0 + ((x1 - x0) * j) / n, y0 + ((y1 - y0) * j) / n]); } return out; }
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
$('#btn-example').addEventListener('click', playExample);

// ---------------------------------------------------------------- How it reads
function renderHow() {
  const L = S.lang; const body = $('#how-body'); const i = selectedRow();
  if (i === null) { body.innerHTML = `<h1 class="h">${esc(t(L, 'tab_how'))}</h1><p class="lede">${esc(t(L, 'how_empty'))}</p>`; return; }
  const row = S.rows[i]; const line = S.result && S.result.lines[i];
  let html = `<h1 class="h">${esc(t(L, 'tab_how'))}: ${esc(t(L, 'line', { n: i + 1 }))}</h1><p class="lede">${esc(t(L, 'how_intro'))}</p>`;
  let n = 1;
  if (row.mode === 'ink' && row.rec) {
    html += stage(n++, t(L, 'how_ink'), t(L, 'how_ink_p'), `<canvas class="inkview" id="how-ink"></canvas>`);
    const glyphs = row.rec.symbols.map((s, k) => {
      const bars = s.alts.filter(([c]) => c !== 'dot').slice(0, 3).map(([c, p]) => `<div class="bar${c === s.c ? ' sel' : ''}"><b>${esc(c === '-' ? '−' : c)}</b><i style="width:${Math.max(2, p * 100).toFixed(0)}%"></i><span>${(p * 100).toFixed(1)}%</span></div>`).join('');
      return `<div class="glyph"><canvas width="32" height="32" data-k="${k}"></canvas>${bars}${s.changed ? `<div class="ctxnote">→ ${esc(s.c === '-' ? '−' : s.c)}: ${esc(t(L, 'changed_by_context'))}</div>` : ''}</div>`;
    }).join('');
    html += stage(n++, t(L, 'how_cnn'), t(L, 'how_cnn_p'), `<div class="glyphs">${glyphs}</div>`);
    html += stage(n++, t(L, 'how_dec'), t(L, 'how_dec_p'), `<p class="math" style="font-size:26px">${mathHTML(row.rec.text, orWord())}</p><p class="mono-sm">${esc(row.rec.text)}</p>`);
  }
  if (line && line.status !== 'empty' && line.status !== 'unreadable') {
    const prevIdx = (() => { for (let k = i - 1; k >= 0; k--) { const st = S.result.lines[k]; if (st && st.status !== 'empty' && st.status !== 'unreadable' && st.status !== 'merged') return k; } return -1; })();
    const prevText = prevIdx < 0 ? S.problem : rowText(S.rows[prevIdx]);
    const setTxt = (txt) => { try { const p = parseLine(txt); if (p.kind === 'eq') return describeSet(solveEq(p.node, S.v), S.v); if (p.kind === 'or') return p.items.map((e) => describeSet(solveEq(e, S.v), S.v)).join('; '); return '—'; } catch { return '—'; } };
    const verdict = line.status === 'wrong' ? `<p class="fail">✗ ${esc(feedback(L, line.diag, S.v).title)}</p>` : `<p class="pass">✓ ${esc(validText(L, line.how))}</p>`;
    html += stage(n++, t(L, 'how_alg'), t(L, 'how_alg_p'), `<div class="cmp"><div><p class="lbl">${esc(prevIdx < 0 ? t(L, 'solve') : t(L, 'prev_line'))}</p><p class="m">${mathHTML(prevText, orWord())}</p><p class="sol">${esc(t(L, 'solutions'))}: ${esc(mathText(setTxt(prevText)))}</p></div><div><p class="lbl">${esc(t(L, 'this_line'))}</p><p class="m">${mathHTML(rowText(row), orWord())}</p><p class="sol">${esc(t(L, 'solutions'))}: ${esc(mathText(setTxt(rowText(row))))}</p></div></div>${verdict}`);
    if (line.status === 'wrong' && line.diag) {
      const d = line.diag; const all = (d.all || []).slice(0, 5);
      const items = all.map((c, k) => `<li class="${k === 0 ? 'hit' : ''}"><span>${k === 0 ? esc(t(L, 'rule_match')) + ':' : ''} ${esc(diagTitle(L, diagKey(c)))}</span><span>${esc(c.level === 3 ? t(L, 'exact_match') : t(L, 'equiv_match'))}</span></li>`).join('');
      const tried = d.tried ? `<p class="mono-sm">${esc(t(L, 'rules_tried', { n: d.tried }))}</p>` : '';
      html += stage(n++, t(L, 'how_bug'), t(L, 'how_bug_p'), all.length ? `${tried}<ul class="rules">${items}</ul>` : `${tried}<p>${esc(t(L, 'none_matched', { v: S.v }))}</p>`);
    }
  }
  body.innerHTML = html;
  if (row.mode === 'ink' && row.rec) {
    drawHowInk(row, $('#how-ink'));
    $$('.glyph canvas', body).forEach((c) => {
      const s = row.rec.symbols[+c.dataset.k]; const st = row.strokes.filter((k) => s.ids.includes(k.id)).map((k) => k.pts);
      if (!st.length) return; const img = rasterize(st); const g = c.getContext('2d'); const id = g.createImageData(32, 32);
      for (let p = 0; p < 1024; p++) { const v = 255 - Math.round(img[p] * 255); id.data[p * 4] = v; id.data[p * 4 + 1] = v; id.data[p * 4 + 2] = v; id.data[p * 4 + 3] = 255; }
      g.putImageData(id, 0, 0);
    });
  }
}
const stage = (n, h, p, content) => `<div class="stage"><div class="n" aria-hidden="true">${n}</div><div><h2 class="st">${esc(h)}</h2><p>${esc(p)}</p>${content}</div></div>`;
function drawHowInk(row, cv) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of row.strokes) for (const p of s.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const pad = 26, sc = Math.min(2, 820 / (x1 - x0 + 2 * pad));
  const W = (x1 - x0 + 2 * pad) * sc, H = (y1 - y0 + 2 * pad) * sc; const dpr = window.devicePixelRatio || 1;
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const g = cv.getContext('2d'); g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * sc * (pad - x0), dpr * sc * (pad - y0));
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const s of row.strokes) { g.strokeStyle = '#1c3fae'; g.lineWidth = 2.6; g.beginPath(); s.pts.forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); }
  g.font = `600 ${12 / sc}px Golos, sans-serif`;
  for (const s of row.rec.symbols) {
    const st = row.strokes.filter((k) => s.ids.includes(k.id)); if (!st.length) continue;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const k of st) for (const p of k.pts) { a = Math.min(a, p[0]); c = Math.max(c, p[0]); b = Math.min(b, p[1]); d = Math.max(d, p[1]); }
    g.strokeStyle = '#2f6fe4'; g.lineWidth = 1 / sc; g.setLineDash([3 / sc, 2 / sc]); g.strokeRect(a - 3, b - 3, c - a + 6, d - b + 6); g.setLineDash([]);
    g.fillStyle = s.changed ? '#c40f2a' : '#2f6fe4'; g.fillText(`${s.c === '-' ? '−' : s.c} ${Math.round(s.p * 100)}%`, a - 2, b - 6);
  }
}

// ---------------------------------------------------------------- tabs and language
function showTab(id) {
  ['practice', 'how', 'model'].forEach((k) => { const on = k === id; $('#' + k).hidden = !on; const b = $('#tab-' + k); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  if (id === 'how') renderHow();
  if (id === 'model') renderModel($('#model-body'), S.lang);
  if (id === 'practice') requestAnimationFrame(measure);
}
$$('.tabs [role=tab]').forEach((b, k, all) => {
  b.addEventListener('click', () => showTab(b.id.slice(4)));
  b.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const n = all[(k + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length]; n.focus(); showTab(n.id.slice(4)); } });
});
function applyLang() {
  document.documentElement.lang = S.lang;
  $$('[data-t]').forEach((el) => { el.textContent = t(S.lang, el.dataset.t); });
  $('#tool-type span').textContent = t(S.lang, S.typing ? 'write' : 'type');
  $$('.langs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === S.lang)));
  const sel = $('#level'); sel.innerHTML = UI[S.lang].levels.map((n, k) => `<option value="${k}">${esc(t(S.lang, 'level'))} ${k + 1}: ${esc(n)}</option>`).join(''); sel.value = S.level;
  $('#status').textContent = S.rec ? t(S.lang, 'ready') : t(S.lang, 'loading');
  $$('.row-btn').forEach((b, i) => b.setAttribute('aria-label', t(S.lang, 'line', { n: i + 1 })));
  $('#problem').innerHTML = mathHTML(S.problem, orWord());
  renderAllReadings(); renderVerdict(); renderNote(); renderProfile();
  if (!$('#how').hidden) renderHow();
  if (!$('#model').hidden) renderModel($('#model-body'), S.lang);
}
$$('.langs button').forEach((b) => b.addEventListener('click', () => { S.lang = b.dataset.lang; store.set('lang', S.lang); applyLang(); }));

// ---------------------------------------------------------------- start
async function start() {
  buildRows(); applyLang(); measure();
  window.addEventListener('resize', () => { clearTimeout(timers.rs); timers.rs = setTimeout(measure, 120); });
  setProblem(S.problem);
  try {
    const [cnn, fonts] = await Promise.all([CNN.load('./model/'), fetch('./data/hershey.json').then((r) => r.json())]);
    S.rec = new Recognizer(cnn); S.hw = new HandWriter(fonts);
    $('#status').textContent = t(S.lang, 'ready');
  } catch (e) { $('#status').textContent = 'Model failed to load: ' + e.message; }
  const q = new URLSearchParams(location.search);
  if (q.get('p')) setProblem(q.get('p'));
  if (q.get('tab')) showTab(q.get('tab'));
  window.ShowWork = { S, setProblem, playExample, runCheck, recognizeRow, selectRow, showTab, addStroke, measure, setTyping, G };
}
start();
