// ShowWork — handwriting → math line.
//
// 1. Segmentation by recognition: strokes are grouped into symbols by dynamic
//    programming over the writing order; every candidate group is scored by the
//    CNN plus geometric plausibility, so "+" is one symbol but "1 −" are two.
// 2. 2-D layout: fraction bars (with symbols above and below), superscripts
//    (smaller and raised after a base) and "=" made of two bars.
// 3. Context decoding: a beam search over the CNN's top choices with a small
//    grammar of school algebra and the problem's own variable as a prior, so
//    "1" vs "/" vs ")" and "x" vs "y" are decided by what makes sense.

import { rasterize } from './cnn.js';

const MAXG = 4;           // max strokes in one symbol
const SYMBOL_PENALTY = 0.6;
const TOPK = 4;
// how many pen strokes people use for each symbol: log P(n strokes | class)
const STROKE_PRIOR = (() => {
  const one = [0.9, 0.08, 0.02], mixed = [0.5, 0.45, 0.05], cross = [0.25, 0.7, 0.05], two = [0.03, 0.95, 0.02];
  const t = {}; for (const c of '012368 9-()/'.replace(' ', '')) t[c] = one;
  for (const c of '457y') t[c] = mixed; t.x = cross; t['+'] = two; t['='] = two;
  return (c, n) => Math.log((t[c] || one)[Math.min(n, 3) - 1] || 0.01);
})();

const bboxOf = (strokes) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) for (const p of s) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
};
const union = (a, b) => bboxOf([[[a.x0, a.y0], [a.x1, a.y1]], [[b.x0, b.y0], [b.x1, b.y1]]]);
function densify(s, step = 2) {
  if (s.length < 2) return s;
  const out = [s[0]];
  for (let k = 1; k < s.length; k++) {
    const [x0, y0] = s[k - 1], [x1, y1] = s[k]; const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let t = 1; t <= n; t++) out.push([x0 + ((x1 - x0) * t) / n, y0 + ((y1 - y0) * t) / n]);
  }
  return out;
}
function minDist(a, b) {
  a = densify(a); b = densify(b);
  let m = Infinity;
  const sa = a.length > 80 ? a.filter((_, i) => i % Math.ceil(a.length / 80) === 0) : a;
  const sb = b.length > 80 ? b.filter((_, i) => i % Math.ceil(b.length / 80) === 0) : b;
  for (const p of sa) for (const q of sb) { const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (d < m) m = d; }
  return Math.sqrt(m);
}
const isBar = (b, H) => b.h < 0.3 * b.w && b.w > 0.25 * H;

// can these consecutive strokes plausibly be one symbol?
function groupOK(ss, H) {
  const boxes = ss.map((s) => bboxOf([s]));
  const all = bboxOf(ss);
  if (all.w > 1.6 * H || all.h > 1.8 * H) return false;
  for (let k = 1; k < ss.length; k++) {
    const prev = bboxOf(ss.slice(0, k)); const b = boxes[k];
    const ov = Math.min(prev.x1, b.x1) - Math.max(prev.x0, b.x0);
    const minW = Math.max(1, Math.min(prev.w, b.w));
    const touch = minDist(ss.slice(0, k).flat(), ss[k]) < 0.045 * H;
    if (!(ov > 0.2 * minW || touch)) return false;
    // a fraction bar never joins a symbol that sits wholly above or below it
    const yov = Math.min(prev.y1, b.y1) - Math.max(prev.y0, b.y0);
    const barA = isBar(prev, H), barB = isBar(b, H);
    if (yov < 0 && !touch && barA !== barB) return false;
    // side by side but one clearly higher (base and exponent): two symbols
    if (ov < 0.2 * minW && Math.abs(prev.cy - b.cy) > 0.35 * Math.max(prev.h, b.h) && !barA && !barB && !touch) return false;
    // very different sizes side by side (base and exponent) are two symbols
    if (ov <= 0 && Math.max(prev.h, b.h) > 1.9 * Math.max(1, Math.min(prev.h, b.h)) && !barA && !barB) return false;
  }
  return true;
}

export class Recognizer {
  constructor(cnn) { this.cnn = cnn; this.classes = cnn.classes; this.cache = new Map(); }

  classify(strokes, key) {
    if (key && this.cache.has(key)) return this.cache.get(key);
    const p = this.cnn.predict(rasterize(strokes));
    if (key) { this.cache.set(key, p); if (this.cache.size > 4000) this.cache.delete(this.cache.keys().next().value); }
    return p;
  }

  // strokes: [{id, pts:[[x,y],...]}] in writing order; H: row height in px
  // overrides: {groupKey: className} from the student's corrections
  recognize(strokes, { H, vars = ['x'], overrides = {} } = {}) {
    strokes = strokes.filter((s) => s.pts.length > 0);
    const n = strokes.length;
    if (!n) return { text: '', symbols: [], conf: 1 };
    const pts = strokes.map((s) => s.pts);
    const keyOf = (j, i) => strokes.slice(j, i).map((s) => s.id).join(',');
    const geoKey = (j, i) => keyOf(j, i) + '@' + strokes.slice(j, i).map((s) => { const a = s.pts[0], b = s.pts[s.pts.length - 1]; return `${a[0] | 0},${a[1] | 0},${b[0] | 0},${b[1] | 0},${s.pts.length}`; }).join(';');

    // ---- 1. segmentation by recognition (DP over writing order)
    const best = new Array(n + 1).fill(-Infinity); const back = new Array(n + 1).fill(-1); best[0] = 0;
    const info = {};
    for (let i = 1; i <= n; i++) {
      for (let j = Math.max(0, i - MAXG); j < i; j++) {
        if (best[j] === -Infinity) continue;
        const ss = pts.slice(j, i);
        const b = bboxOf(ss);
        let probs, logp;
        const key = keyOf(j, i);
        if (i - j === 1 && Math.max(b.w, b.h) < 0.14 * H) { probs = null; logp = 0; }        // a dot
        else {
          if (i - j > 1 && !groupOK(ss, H)) continue;
          const raw = this.classify(ss, geoKey(j, i));
          // combine the CNN with the stroke-count prior, renormalised
          const ns = i - j; const adj = new Float32Array(raw.length); let z = 0;
          for (let k = 0; k < raw.length; k++) { adj[k] = raw[k] * Math.exp(STROKE_PRIOR(this.classes[k], ns)); z += adj[k]; }
          let m = 0; for (const v of raw) m = Math.max(m, v);
          let ma = 0; for (const v of adj) ma = Math.max(ma, v);
          probs = raw;
          logp = Math.log(ma + 1e-12) + (ns > 1 && m < 0.6 ? -1.5 : 0);
          if (overrides[key]) logp = 0;
        }
        const sc = best[j] + logp - SYMBOL_PENALTY;
        info[j + ':' + i] = { probs, b, key };
        if (sc > best[i]) { best[i] = sc; back[i] = j; }
      }
    }
    const groups = []; for (let i = n; i > 0; i = back[i]) groups.unshift([back[i], i]);
    const altsOf = (probs) => (probs ? [...probs].map((p, k) => [this.classes[k], p]).sort((a, c) => c[1] - a[1]).slice(0, TOPK) : [['dot', 1]]);
    let symbols = groups.map(([j, i]) => {
      const { probs, b, key } = info[j + ':' + i];
      const alts = altsOf(probs);
      if (overrides[key]) alts.unshift([overrides[key], 1]);
      const sym = { key, ids: strokes.slice(j, i).map((s) => s.id), bbox: b, alts, top: alts[0][0], forced: !!overrides[key], t: j };
      // a two-stroke symbol could also be two one-stroke symbols ")(" vs "x", "11" vs "x"
      if (i - j === 2 && !overrides[key] && info[j + ':' + (j + 1)] && info[(j + 1) + ':' + i]) {
        const A = info[j + ':' + (j + 1)], B = info[(j + 1) + ':' + i];
        if (A.probs && B.probs) {
          const merged = Math.exp(best[i] - best[j]);
          const split = Math.exp(best[j] + Math.log(Math.max(...A.probs) + 1e-9) + Math.log(Math.max(...B.probs) + 1e-9) - 2 * SYMBOL_PENALTY + STROKE_PRIOR(altsOf(A.probs)[0][0], 1) + STROKE_PRIOR(altsOf(B.probs)[0][0], 1) - best[j]);
          if (split > merged * 0.02) sym.split = { a: { key: A.key, ids: [strokes[j].id], bbox: A.b, alts: altsOf(A.probs) }, b: { key: B.key, ids: [strokes[j + 1].id], bbox: B.b, alts: altsOf(B.probs) }, ratio: split / merged };
        }
      }
      return sym;
    });

    // ---- 2. layout
    const tree = this.layout(symbols, H);
    // ---- 3. context decoding
    const dec = decode(tree, vars);
    return { text: dec.text, symbols: dec.symbols, conf: dec.conf, tree };
  }

  layout(symbols, H) {
    let items = symbols.map((s) => (s.kind ? s : { kind: 'sym', s, bbox: s.bbox }));
    const barLike = (it) => it.kind === 'sym' && (it.s.top === '-' || it.s.alts.some(([c, p]) => c === '-' && p > 0.25)) && isBar(it.bbox, H * 0.6);
    // fraction bars, widest first
    for (;;) {
      const bars = items.filter(barLike).sort((a, b) => b.bbox.w - a.bbox.w);
      let done = false;
      for (const bar of bars) {
        const B = bar.bbox; const pad = 0.12 * B.w;
        const inX = (it) => it.bbox.cx > B.x0 - pad && it.bbox.cx < B.x1 + pad;
        const above = items.filter((it) => it !== bar && inX(it) && it.bbox.y1 <= B.cy + 0.08 * H && it.bbox.cy < B.cy && B.cy - it.bbox.y1 < 0.9 * H);
        const below = items.filter((it) => it !== bar && inX(it) && it.bbox.y0 >= B.cy - 0.08 * H && it.bbox.cy > B.cy && it.bbox.y0 - B.cy < 0.9 * H);
        if (!above.length || !below.length) continue;
        // the bar must be at least as wide as most of what it holds
        const wa = bboxOf(above.map((a) => [[a.bbox.x0, 0], [a.bbox.x1, 0]])).w, wb = bboxOf(below.map((a) => [[a.bbox.x0, 0], [a.bbox.x1, 0]])).w;
        if (B.w < 0.6 * Math.max(wa, wb)) continue;
        const frac = { kind: 'frac', bar, num: this.layout(above.map((a) => (a.kind === 'sym' ? a.s : a)), H), den: this.layout(below.map((a) => (a.kind === 'sym' ? a.s : a)), H) };
        let bb = B; for (const it of [...above, ...below]) bb = union(bb, it.bbox);
        frac.bbox = bb;
        items = items.filter((it) => it !== bar && !above.includes(it) && !below.includes(it));
        items.push(frac); done = true; break;
      }
      if (!done) break;
    }
    // "=" written as two separate bars
    for (;;) {
      const bars = items.filter((it) => barLike(it) || (it.kind === 'sym' && it.s.top === '-'));
      let merged = false;
      outer: for (let a = 0; a < bars.length; a++) for (let b = a + 1; b < bars.length; b++) {
        const A = bars[a].bbox, Bb = bars[b].bbox;
        const ov = Math.min(A.x1, Bb.x1) - Math.max(A.x0, Bb.x0);
        if (ov > 0.5 * Math.min(A.w, Bb.w) && Math.abs(A.cy - Bb.cy) < 0.5 * H && Math.abs(A.cy - Bb.cy) > 0.04 * H) {
          const s = { key: bars[a].s.key + '|' + bars[b].s.key, ids: [...bars[a].s.ids, ...bars[b].s.ids], bbox: union(A, Bb), alts: [['=', 0.95]], top: '=', forced: false };
          items = items.filter((it) => it !== bars[a] && it !== bars[b]); items.push({ kind: 'sym', s, bbox: s.bbox }); merged = true; break outer;
        }
      }
      if (!merged) break;
    }
    // baseline + superscripts: measured from the line's own baseline and cap height
    const tOf = (it) => (it.kind === 'sym' ? it.s.t ?? 0 : it.kind === 'frac' ? it.bar.s.t ?? 0 : 0);
    items.sort((a, b) => tOf(a) - tOf(b));
    for (let k = 1; k < items.length; k++) { let m = k; while (m > 0 && items[m].bbox.cx < items[m - 1].bbox.x0) { [items[m], items[m - 1]] = [items[m - 1], items[m]]; m--; } }
    const main = items.filter((it) => it.kind === 'sym' && /[0-9()]/.test(it.s.top) && it.bbox.h > 0.12 * H);
    const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };
    let capH = med(main.map((it) => it.bbox.h)) || 0.5 * H;
    // the baseline is where the bottoms of the tallest symbols sit (superscripts are smaller and higher)
    const tall = main.filter((it) => it.bbox.h > 0.8 * capH);
    let baseline = med((tall.length ? tall : main).map((it) => it.bbox.y1));
    if (baseline === null) { const ys = items.filter((it) => it.kind === 'sym').map((it) => it.bbox.y1); baseline = med(ys) ?? 0; capH = Math.max(capH, 0.3 * H); }
    const out = [];
    const baseable = (it) => it.kind === 'frac' || (it.kind === 'sym' && (/[0-9xy)]/.test(it.s.top) || it.s.alts.slice(0, 2).some(([c]) => /[xy)]/.test(c))));
    const digitish = (it) => /[0-9]/.test(it.s.top) || it.s.alts.slice(0, 2).some(([c, p]) => /[0-9]/.test(c) && p > 0.2);
    const supOK = (it) => it.kind === 'sym' && it.s.top !== 'dot' && digitish(it) && !isBar(it.bbox, H * 0.5) &&
      it.bbox.y1 < baseline - 0.33 * capH && it.bbox.h < 0.9 * capH;
    for (let k = 0; k < items.length; k++) {
      const it = items[k];
      const prev = out[out.length - 1];
      if (prev && prev.kind !== 'sup' && baseable(prev) && supOK(it) && it.bbox.x0 > prev.bbox.x0 + 0.4 * prev.bbox.w && !supOK(prev)) {
        const sup = { kind: 'sup', base: prev, items: [it], bbox: it.bbox };
        while (k + 1 < items.length && supOK(items[k + 1])) { k++; sup.items.push(items[k]); }
        out.push(sup);
        continue;
      }
      out.push(it);
    }
    return out;
  }
}

// ---------------------------------------------------------------- decoding
const CAT = (c) => (/[0-9]/.test(c) ? 'N' : c === '.' ? 'D' : /[a-z]/.test(c) ? 'V' : { '+': 'P', '-': 'M', '·': 'T', '/': 'S', '=': 'E', '(': 'L', ')': 'R', '^': 'C' }[c] || '?');
const OPS = new Set(['P', 'M', 'T', 'S', 'E', 'C']);
function trans(prev, c, state) {
  let pen = 0;
  const a = prev ? CAT(prev) : 'START', b = CAT(c);
  const binary = (x) => ['P', 'T', 'S', 'E', 'C'].includes(x);
  if (a === 'START' && (binary(b) || b === 'R' || b === 'D')) pen -= 6;
  if ((OPS.has(a) || a === 'L') && (binary(b) || b === 'R')) pen -= 6;
  if ((a === 'P' || a === 'M') && b === 'M') pen -= 2;
  if (a === 'D' && b !== 'N') pen -= 6;
  if (b === 'D' && a !== 'N') pen -= 6;
  if (a === 'V' && b === 'N') pen -= 2;
  if (a === 'V' && b === 'V') pen -= 1;
  if (a === 'R' && b === 'N') pen -= 1.5;
  if (b === 'L') state.depth++;
  if (b === 'R') { state.depth--; if (state.depth < 0) pen -= 6; }
  if (b === 'E') { state.eq++; if (state.eq > 1) pen -= 2; if (state.depth > 0) pen -= 6; }
  return pen;
}

// flatten the layout tree into slots: fixed tokens or choices
function slotsOf(tree, out = []) {
  for (const it of tree) {
    if (it.kind === 'sym') out.push({ sym: it.s });
    else if (it.kind === 'frac') { out.push({ fixed: '(' }); slotsOf(it.num, out); out.push({ fixed: ')' }, { fixed: '/' }, { fixed: '(' }); slotsOf(it.den, out); out.push({ fixed: ')' }); }
    else if (it.kind === 'sup') { out.push({ fixed: '^' }, { fixed: '(' }); slotsOf(it.items, out); out.push({ fixed: ')' }); }
  }
  return out;
}
// options for one slot: [[tokens], prob, choices]
function optionsOf(sl) {
  if (sl.fixed) return [[[sl.fixed], 1, []]];
  const s = sl.sym;
  if (s.top === 'dot') return [[['·'], 0.6, [{ sym: s, c: '·', p: 0.6 }]], [['.'], 0.4, [{ sym: s, c: '.', p: 0.4 }]]];
  const opts = s.alts.map(([c, p]) => [[c], p, [{ sym: s, c, p }]]);
  if (s.split) {
    const top = s.alts[0][1];
    for (const [ca, pa] of s.split.a.alts.slice(0, 2)) for (const [cb, pb] of s.split.b.alts.slice(0, 2)) {
      const p = top * s.split.ratio * (pa / s.split.a.alts[0][1]) * (pb / s.split.b.alts[0][1]);
      opts.push([[ca, cb], p, [{ sym: s.split.a, c: ca, p: pa }, { sym: s.split.b, c: cb, p: pb }]]);
    }
  }
  return opts;
}

export function decode(tree, vars) {
  const slots = slotsOf(tree);
  let beam = [{ s: 0, toks: [], st: { depth: 0, eq: 0 }, choice: [] }];
  for (const sl of slots) {
    const next = [];
    const opts = optionsOf(sl);
    for (const h of beam) for (const [toks, p, ch] of opts) {
      if (p < 0.002 && !sl.fixed) continue;
      const st = { ...h.st };
      let sc = h.s + (sl.fixed ? 0 : Math.log(p + 1e-6));
      let prev = h.toks[h.toks.length - 1];
      for (const c of toks) {
        sc += trans(prev, c, st); prev = c;
        if (/[a-z]/.test(c) && !vars.includes(c)) sc -= 3;
        if (c === '/' && !sl.fixed) sc -= 0.7;
      }
      next.push({ s: sc, toks: [...h.toks, ...toks], st, choice: [...h.choice, ...ch] });
    }
    next.sort((a, b) => b.s - a.s); beam = next.slice(0, 32);
  }
  for (const h of beam) {
    const last = h.toks[h.toks.length - 1];
    if (last && (OPS.has(CAT(last)) || CAT(last) === 'L')) h.s -= 6;
    h.s -= 4 * Math.abs(h.st.depth);
  }
  beam.sort((a, b) => b.s - a.s);
  const h = beam[0];
  let text = h.toks.join('')
    .replace(/\^\((\d)\)/g, '^$1')                       // x^(2) -> x^2
    .replace(/\((\d+|[a-z])\)\/\((\d+|[a-z])\)/g, '$1/$2') // (3)/(4) -> 3/4
    .replace(/·/g, '*');
  const symbols = h.choice.map(({ sym, c, p }) => ({ key: sym.key, ids: sym.ids, bbox: sym.bbox, c, p, alts: sym.alts, forced: !!sym.forced, changed: sym.alts[0][0] !== c }));
  const conf = symbols.length ? Math.min(...symbols.map((s) => (s.forced ? 1 : s.p))) : 1;
  return { text, symbols, conf };
}
