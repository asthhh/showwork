// ShowWork — step checker and misconception diagnosis.
//
// For every pair of consecutive lines we decide, exactly:
//   valid  — same real solution set (or the same expression), and describe the move;
//   wrong  — and then search a library of known student "bugs" (after Brown &
//            Burton's BUGGY model): each bug rewrites the previous line the way a
//            student with that misconception would. If a rewrite reproduces the
//            student's line, we have found *why* the line is wrong.
// Everything is exact rational arithmetic, so a correct step is never marked wrong.

import { Q, Poly, RF, N, parseLine, toRF, solveEq, solveOr, sameSet, subset, show, varsOf, fmtQ, describeSet, ParseError, EvalError } from './algebra.js';

// ---------------------------------------------------------------- AST helpers
const unwrap = (n) => { while (n && n.t === 'paren') n = n.a; return n; };
const C = (o) => structuredCloneSafe(o);
function structuredCloneSafe(o) {
  if (o === null || typeof o !== 'object') return o;
  if (o instanceof Q) return o;
  if (Array.isArray(o)) return o.map(structuredCloneSafe);
  const r = {}; for (const k in o) r[k] = structuredCloneSafe(o[k]); return r;
}

// signed additive terms of an expression: a - (b) + c  ->  [+a, -b, +c]
export function terms(node) {
  const n = unwrap(node);
  if (n.t === 'add') return [...terms(n.a), ...terms(n.b)];
  if (n.t === 'sub') return [...terms(n.a), ...terms(n.b).map((t) => ({ s: -t.s, n: t.n }))];
  if (n.t === 'neg') return terms(n.a).map((t) => ({ s: -t.s, n: t.n }));
  return [{ s: 1, n }];
}
// top-level terms only (do not open brackets) — what a student sees as "terms"
export function topTerms(node) {
  const n = node.t === 'paren' && isTopParen(node) ? node.a : node;
  if (n.t === 'add') return [...topTerms(n.a), ...topTermsR(n.b, 1)];
  if (n.t === 'sub') return [...topTerms(n.a), ...topTermsR(n.b, -1)];
  if (n.t === 'neg' && n.a.t !== 'paren') return topTermsR(n.a, -1);
  return [{ s: 1, n }];
}
function topTermsR(n, s) { if (n.t === 'neg' && n.a.t !== 'paren') return [{ s: -s, n: n.a }]; return [{ s, n }]; }
function isTopParen() { return true; }

export function build(ts) {
  if (!ts.length) return N.num(0);
  let acc = null;
  for (const t of ts) {
    let n = t.n, s = t.s;
    if (n.t === 'num' && n.v.sign() < 0) { n = N.num(n.v.neg()); s = -s; }
    if (acc === null) acc = s < 0 ? N.neg(n) : n;
    else acc = s < 0 ? N.sub(acc, n) : N.add(acc, n);
  }
  return acc;
}
const signed = (t) => (t.s < 0 ? N.neg(t.n) : t.n);

// enumerate every sub-node with a setter, so rules can rewrite in place
function* positions(root) {
  const stack = [[root, null, null]];
  while (stack.length) {
    const [node, parent, key] = stack.pop();
    yield { node, replace: (rep) => { const copy = C(root); setAt(copy, pathOf(root, node), rep); return copy; } };
    for (const k of ['a', 'b', 'l', 'r']) if (node[k] && typeof node[k] === 'object' && node[k].t) stack.push([node[k], node, k]);
  }
}
function pathOf(root, target, path = []) {
  if (root === target) return path;
  for (const k of ['a', 'b', 'l', 'r']) {
    if (root[k] && typeof root[k] === 'object' && root[k].t) { const p = pathOf(root[k], target, [...path, k]); if (p) return p; }
  }
  return null;
}
function setAt(root, path, rep) {
  if (!path.length) { Object.keys(root).forEach((k) => delete root[k]); Object.assign(root, rep); return; }
  let n = root; for (let i = 0; i < path.length - 1; i++) n = n[path[i]];
  n[path[path.length - 1]] = rep;
}

const rf = (n, v) => toRF(n, v);
function safeRF(n, v) { try { return toRF(n, v); } catch { return null; } }
function monomial(n, v) { // {c:Q, k:int} if the node is c·v^k
  const r = safeRF(n, v); if (!r || r.den.deg !== 0) return null;
  const nz = r.num.c.map((q, i) => [q, i]).filter(([q]) => !q.isZero());
  if (nz.length !== 1) return null;
  return { c: nz[0][0].div(r.den.coef(0)), k: nz[0][1] };
}
const mono = (c, k, v) => { c = Q.of(c); const x = k === 0 ? null : k === 1 ? N.v(v) : N.pow(N.v(v), N.num(k)); if (!x) return N.num(c); if (c.isOne()) return x; if (c.eq(-1)) return N.neg(x); return N.mul(N.num(c), x, true); };
const termStr = (t) => (t.s < 0 ? '−' : '+') + show(t.n).replace(/^-/, '');
const nodeStr = (n) => show(n).replace(/-/g, '−');

// ---------------------------------------------------------------- bug library
// Each rule: (eq, v) => [{ eq: buggy equation, fix: correct equation (optional), args }]
// For expression problems eq is {t:'eq', l: expr, r: null}.

const RULES = [];
const rule = (id, prio, gen) => RULES.push({ id, prio, gen });

// 1. moving a term to the other side without changing its sign
rule('sign_transpose', 10, (eq, v) => {
  if (!eq.r) return [];
  const out = [];
  for (const [from, to] of [['l', 'r'], ['r', 'l']]) {
    const T = topTerms(eq[from]); const U = topTerms(eq[to]);
    T.forEach((t, j) => {
      if (T.length === 1 && !U.length) return;
      const rest = T.filter((_, i) => i !== j);
      const wrong = { ...eq, [from]: build(rest), [to]: build([...U, t]) };
      const right = { ...eq, [from]: build(rest), [to]: build([...U, { s: -t.s, n: t.n }]) };
      out.push({ eq: wrong, fix: right, args: { term: termStr(t), flipped: termStr({ s: -t.s, n: t.n }) } });
    });
  }
  return out;
});

// 2. distributing to the first term only:  k(a + b) -> ka + b
// 3. sign slip when distributing:            k(a - b) -> ka + kb
rule('distribute_first', 20, (eq, v) => {
  const out = [];
  for (const p of positions(eq)) {
    const n = p.node; if (n.t !== 'mul') continue;
    for (const [k, s] of [[n.a, n.b], [n.b, n.a]]) {
      const sum = unwrap(s); if (s.t !== 'paren' || !['add', 'sub'].includes(sum.t)) continue;
      const ts = terms(sum); if (ts.length < 2) continue;
      const kk = unwrap(k);
      const wrong = build([{ s: ts[0].s, n: N.mul(kk, ts[0].n) }, ...ts.slice(1)]);
      const right = build(ts.map((t) => ({ s: t.s, n: N.mul(kk, t.n) })));
      out.push({ eq: p.replace(N.paren(wrong)), fix: p.replace(N.paren(right)), args: { k: nodeStr(kk), expr: nodeStr(n), first: nodeStr(ts[0].n), rest: ts.slice(1).map(termStr).join(' ') } });
    }
  }
  return out;
});
rule('distribute_sign', 21, (eq, v) => {
  const out = [];
  for (const p of positions(eq)) {
    const n = p.node; if (n.t !== 'mul') continue;
    for (const [k, s] of [[n.a, n.b], [n.b, n.a]]) {
      const sum = unwrap(s); if (s.t !== 'paren' || !['add', 'sub'].includes(sum.t)) continue;
      const ts = terms(sum); if (!ts.some((t) => t.s < 0)) continue;
      const kk = unwrap(k);
      const wrong = build(ts.map((t) => ({ s: 1, n: N.mul(kk, t.n) })));
      const right = build(ts.map((t) => ({ s: t.s, n: N.mul(kk, t.n) })));
      out.push({ eq: p.replace(N.paren(wrong)), fix: p.replace(N.paren(right)), args: { k: nodeStr(kk), expr: nodeStr(n) } });
    }
  }
  return out;
});

// 4. minus in front of a bracket only changes the first term: a - (b + c) -> a - b + c
rule('negative_bracket', 15, (eq, v) => {
  const out = [];
  for (const p of positions(eq)) {
    const n = p.node; let inner = null, mk = null;
    if (n.t === 'sub' && n.b.t === 'mul' && n.b.b.t === 'paren' && ['num', 'var'].includes(unwrap(n.b.a).t)) {
      // a - k(b + c) -> a - kb + kc
      const k = unwrap(n.b.a); const ts = terms(unwrap(n.b.b)); if (ts.length < 2) continue;
      const wrong = build([...topTerms(n.a), { s: -ts[0].s, n: N.mul(k, ts[0].n) }, ...ts.slice(1).map((t) => ({ s: t.s, n: N.mul(k, t.n) }))]);
      const right = build([...topTerms(n.a), ...ts.map((t) => ({ s: -t.s, n: N.mul(k, t.n) }))]);
      out.push({ eq: p.replace(wrong), fix: p.replace(right), args: { expr: nodeStr(N.neg(n.b)) } });
      continue;
    }
    if (n.t === 'sub' && n.b.t === 'paren') { inner = unwrap(n.b); mk = (x) => build([...topTerms(n.a), ...terms(unwrap(x))]); }
    else if (n.t === 'neg' && n.a.t === 'paren') { inner = unwrap(n.a); mk = (x) => x; }
    else if (n.t === 'mul' && unwrap(n.a).t === 'num' && unwrap(n.a).v.sign() < 0 && n.b.t === 'paren') {
      // -k(a - b) handled by distribute_sign; here: -k(a+b) -> -ka + kb
      const kq = unwrap(n.a).v; const ts = terms(unwrap(n.b)); if (ts.length < 2) continue;
      const wrong = build([{ s: -ts[0].s, n: N.mul(N.num(kq.neg()), ts[0].n) }, ...ts.slice(1).map((t) => ({ s: t.s, n: N.mul(N.num(kq.neg()), t.n) }))]);
      const right = build(ts.map((t) => ({ s: -t.s, n: N.mul(N.num(kq.neg()), t.n) })));
      out.push({ eq: p.replace(N.paren(wrong)), fix: p.replace(N.paren(right)), args: { expr: nodeStr(n) } });
      continue;
    }
    if (!inner || !['add', 'sub'].includes(inner.t)) continue;
    const ts = terms(inner); if (ts.length < 2) continue;
    const wrong = build([{ s: -ts[0].s, n: ts[0].n }, ...ts.slice(1)]);
    const right = build(ts.map((t) => ({ s: -t.s, n: t.n })));
    const wrap2 = n.t === 'sub' ? (x) => x : N.paren;
    out.push({ eq: p.replace(wrap2(mk(N.paren(wrong)))), fix: p.replace(wrap2(mk(N.paren(right)))), args: { expr: nodeStr(n) } });
  }
  return out;
});

// 5. "freshman's dream": (a ± b)^2 -> a^2 ± b^2
rule('square_of_sum', 25, (eq, v) => {
  const out = [];
  for (const p of positions(eq)) {
    const n = p.node; if (n.t !== 'pow') continue;
    const e = safeRF(n.b, v); if (!e || !e.isConst() || !e.constVal().eq(2)) continue;
    const s = unwrap(n.a); if (n.a.t !== 'paren' || !['add', 'sub'].includes(s.t)) continue;
    const ts = terms(s); if (ts.length !== 2) continue;
    const wrong = build(ts.map((t) => ({ s: t.s, n: N.pow(wrapP(t.n), N.num(2)) })));
    const a = ts[0], b = ts[1];
    const right = build([{ s: 1, n: N.pow(wrapP(a.n), N.num(2)) }, { s: a.s * b.s, n: N.mul(N.mul(N.num(2), a.n), b.n) }, { s: 1, n: N.pow(wrapP(b.n), N.num(2)) }]);
    out.push({ eq: p.replace(N.paren(wrong)), fix: p.replace(N.paren(right)), args: { expr: nodeStr(n), a: nodeStr(a.n), b: nodeStr(b.n) } });
  }
  return out;
});
const wrapP = (n) => (['num', 'var', 'paren'].includes(n.t) ? n : N.paren(n));

// 6. dividing (or multiplying) only one term of a side
rule('divide_one_term', 30, (eq, v) => {
  if (!eq.r) return [];
  const out = []; const ks = new Set();
  for (const side of ['l', 'r']) for (const t of topTerms(eq[side])) { const m = monomial(t.n, v); if (m && m.c.isInt() && m.c.abs().cmp(1) > 0 && m.c.abs().cmp(100) < 0) ks.add(m.c.abs().toString()); if (m && m.c.d > 1n && m.c.d < 100n) ks.add(String(m.c.d)); }
  for (const kS of ks) {
    const k = Q.parse(kS);
    for (const side of ['l', 'r']) {
      const T = topTerms(eq[side]); if (T.length < 2) continue;
      const other = side === 'l' ? 'r' : 'l';
      T.forEach((t, j) => {
        const m = monomial(t.n, v); if (!m) return;
        const divided = T.map((u, i) => (i === j ? { s: u.s, n: N.div(u.n, N.num(k)) } : u));
        const wrong = { ...eq, [side]: build(divided), [other]: N.div(N.paren(eq[other]), N.num(k)) };
        const right = { ...eq, [side]: build(T.map((u) => ({ s: u.s, n: N.div(u.n, N.num(k)) }))), [other]: build(topTerms(eq[other]).map((u) => ({ s: u.s, n: N.div(u.n, N.num(k)) }))) };
        out.push({ eq: wrong, fix: right, args: { k: kS, term: termStr(t).replace(/^\+/, ''), side } });
        const mult = T.map((u, i) => (i === j ? { s: u.s, n: N.mul(u.n, N.num(k)) } : u));
        out.push({ eq: { ...eq, [side]: build(mult), [other]: N.mul(N.num(k), N.paren(eq[other])) }, fix: { ...eq, [side]: build(T.map((u) => ({ s: u.s, n: N.mul(N.num(k), u.n) }))), [other]: build(topTerms(eq[other]).map((u) => ({ s: u.s, n: N.mul(N.num(k), u.n) }))) }, args: { k: kS, term: termStr(t).replace(/^\+/, ''), side, mult: true } });
      });
    }
  }
  return out;
});

// 7. wrong inverse operation:  c·x = R  ->  x = R - c,  x = c / R,  x = R·c ;  x/c = R -> x = R/c
rule('inverse_op', 12, (eq, v) => {
  if (!eq.r) return [];
  const out = [];
  for (const [side, other] of [['l', 'r'], ['r', 'l']]) {
    const m = monomial(eq[side], v); if (!m || m.k !== 1 || m.c.isOne()) continue;
    const R = eq[other]; const c = m.c; const x = N.v(v); const cN = N.num(c);
    const fix = N.eq(x, N.div(N.paren(R), cN));
    const isDivision = c.d !== 1n && c.n === 1n || c.d !== 1n;
    out.push({ eq: N.eq(x, N.sub(N.paren(R), cN)), fix, args: { c: fmtQ(c), how: 'subtract', R: nodeStr(R) } });
    out.push({ eq: N.eq(x, N.add(N.paren(R), cN)), fix, args: { c: fmtQ(c), how: 'add', R: nodeStr(R) } });
    out.push({ eq: N.eq(x, N.div(cN, N.paren(R))), fix, args: { c: fmtQ(c), how: 'flip', R: nodeStr(R) } });
    out.push({ eq: N.eq(x, N.mul(N.paren(R), cN)), fix, args: { c: fmtQ(c), how: isDivision ? 'times' : 'times', R: nodeStr(R) } });
  }
  return out;
});

// 8. combining unlike terms: 2x + 3 -> 5x, x^2 + x -> 2x^2
rule('combine_unlike', 35, (eq, v) => {
  const out = [];
  for (const side of eq.r ? ['l', 'r'] : ['l']) {
    const T = topTerms(eq[side]);
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
      const a = monomial(T[i].n, v), b = monomial(T[j].n, v); if (!a || !b || a.k === b.k) continue;
      const ca = T[i].s < 0 ? a.c.neg() : a.c, cb = T[j].s < 0 ? b.c.neg() : b.c;
      for (const k of new Set([Math.max(a.k, b.k), Math.min(a.k, b.k)])) {
        if (k === 0 && Math.min(a.k, b.k) === 0 && Math.max(a.k, b.k) > 0 && k === 0) { /* 2x+3 -> 5 */ }
        const merged = { s: 1, n: mono(ca.add(cb), k, v) };
        const rest = T.filter((_, q) => q !== i && q !== j);
        out.push({ eq: { ...eq, [side]: build([merged, ...rest]) }, args: { a: termStr(T[i]).replace(/^\+/, ''), b: termStr(T[j]).replace(/^\+/, ''), res: nodeStr(mono(ca.add(cb), k, v)) } });
      }
    }
  }
  return out;
});

// 9. adding fractions by adding tops and bottoms: a/b + c/d -> (a+c)/(b+d)
rule('fraction_add', 40, (eq, v) => {
  const out = [];
  for (const side of eq.r ? ['l', 'r'] : ['l']) {
    const T = topTerms(eq[side]);
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
      const a = unwrap(T[i].n), b = unwrap(T[j].n); if (a.t !== 'div' || b.t !== 'div') continue;
      const num = build([{ s: T[i].s, n: a.a }, { s: T[j].s, n: b.a }]);
      const merged = { s: 1, n: N.div(N.paren(num), N.paren(N.add(a.b, b.b))) };
      const rest = T.filter((_, q) => q !== i && q !== j);
      out.push({ eq: { ...eq, [side]: build([merged, ...rest]) }, args: { a: nodeStr(a), b: nodeStr(b) } });
    }
  }
  return out;
});

// 10. cancelling only part of a fraction: (2x + 6)/2 -> x + 6
rule('partial_cancel', 32, (eq, v) => {
  const out = [];
  for (const p of positions(eq)) {
    const n = p.node; if (n.t !== 'div') continue;
    const top = unwrap(n.a); if (!['add', 'sub'].includes(top.t)) continue;
    const ts = terms(top);
    ts.forEach((t, j) => {
      const wrong = build(ts.map((u, i) => (i === j ? { s: u.s, n: N.div(u.n, n.b) } : u)));
      const right = build(ts.map((u) => ({ s: u.s, n: N.div(u.n, n.b) })));
      out.push({ eq: p.replace(N.paren(wrong)), fix: p.replace(N.paren(right)), args: { expr: nodeStr(n), term: termStr(t).replace(/^\+/, '') } });
    });
  }
  return out;
});

// 11. exponent rules: x^a·x^b -> x^(ab), (x^a)^b -> x^(a+b), x·x -> 2x
rule('exponent_rules', 45, (eq, v) => {
  const out = [];
  for (const p of positions(eq)) {
    const n = p.node;
    if (n.t === 'mul') {
      const a = monomial(n.a, v), b = monomial(n.b, v);
      if (a && b && a.k > 0 && b.k > 0) {
        out.push({ eq: p.replace(N.paren(mono(a.c.mul(b.c), a.k * b.k, v))), args: { expr: nodeStr(n), kind: 'mul' } });
        if (a.k === 1 && b.k === 1) out.push({ eq: p.replace(N.paren(mono(a.c.add(b.c), 1, v))), args: { expr: nodeStr(n), kind: 'xx' } });
      }
    }
    if (n.t === 'pow') {
      const inner = unwrap(n.a); const e = safeRF(n.b, v);
      if (inner.t === 'pow' && e && e.isConst()) {
        const e2 = safeRF(inner.b, v); if (e2 && e2.isConst()) out.push({ eq: p.replace(N.pow(inner.a, N.num(e.constVal().add(e2.constVal())))), args: { expr: nodeStr(n), kind: 'powpow' } });
      }
      // (2x)^2 -> 2x^2
      if (n.a.t === 'paren' && inner.t === 'mul' && e && e.isConst()) out.push({ eq: p.replace(N.mul(inner.a, N.pow(wrapP(inner.b), n.b))), args: { expr: nodeStr(n), kind: 'prodpow' } });
    }
  }
  return out;
});

// 12. square root of x^2 = c taking only the positive root is handled by set logic (lost root)

// ---------------------------------------------------------------- line model
export function parseStudentLine(text) {
  try { return { ok: true, ...parseLine(text) }; }
  catch (e) { if (e instanceof ParseError) return { ok: false, error: e.message }; throw e; }
}

const isAnswer = (eqn, v) => { const l = unwrap(eqn.l), r = unwrap(eqn.r); const isV = (n) => n.t === 'var' && n.name === v; const isC = (n) => { try { return toRF(n, v).isConst(); } catch { return false; } }; return (isV(l) && isC(r)) || (isV(r) && isC(l)); };

function setOf(line, v) {
  if (line.kind === 'eq') return solveEq(line.node, v);
  if (line.kind === 'or') return solveOr(line.items, v);
  return null;
}

// remove values outside the original domain from a set (they were never allowed)
function restrict(S, excluded) {
  if (!S || !excluded.length || S.type !== 'finite') return S;
  const rational = S.rational.filter((q) => !excluded.some((e) => e.eq(q)));
  return { ...S, rational, type: rational.length + S.quad.length + S.other.length ? 'finite' : 'none' };
}

// how a valid step was made (for the green tick)
export function describeValid(A, B, v) {
  if (A.kind === 'expr' || B.kind === 'expr') {
    return { id: 'simplified', args: {} };
  }
  if (A.kind === 'or') return { id: 'rewrote', args: {} };
  if (B.kind === 'or') {
    const a = unwrap(A.node.l), b = unwrap(A.node.r);
    const prodZero = (x, y) => x.t === 'mul' && safeRF(y, v)?.isZero();
    if (prodZero(a, b) || prodZero(b, a)) return { id: 'zero_product', args: {} };
    if (a.t === 'pow' || b.t === 'pow') return { id: 'square_root', args: {} };
    return { id: 'solved_list', args: {} };
  }
  if (A.kind !== 'eq') return { id: 'rewrote', args: {} };
  const L1 = safeRF(A.node.l, v), R1 = safeRF(A.node.r, v), L2 = safeRF(B.node.l, v), R2 = safeRF(B.node.r, v);
  if (!L1 || !R1 || !L2 || !R2) return { id: 'rewrote', args: {} };
  if (L1.eq(R2) && R1.eq(L2) && !(L1.eq(L2))) return { id: 'swapped', args: {} };
  if (L1.eq(L2) && R1.eq(R2)) {
    const hasBr = (n) => [...positions(n)].some((p) => p.node.t === 'mul' && (p.node.a.t === 'paren' || p.node.b.t === 'paren'));
    if (hasBr(A.node) && !hasBr(B.node)) return { id: 'expanded', args: {} };
    if (!hasBr(A.node) && hasBr(B.node)) return { id: 'factored', args: {} };
    const hasDiv = (n) => [...positions(n)].some((p) => p.node.t === 'div');
    if (hasDiv(A.node) && !hasDiv(B.node)) return { id: 'cancelled', args: {} };
    const cnt = (n) => topTerms(n.l).length + topTerms(n.r).length;
    if (cnt(B.node) < cnt(A.node)) return { id: 'collected', args: {} };
    return { id: 'rewrote', args: {} };
  }
  for (const [l2, r2] of [[L2, R2], [R2, L2]]) {
    const d1 = l2.sub(L1), d2 = r2.sub(R1);
    if (d1.eq(d2) && !d1.isZero()) {
      const s = d1.toString(v);
      const neg = s.startsWith('-');
      const nTerms = d1.isPoly() ? d1.num.c.filter((q) => !q.isZero()).length : 2;
      if (nTerms > 1) return { id: 'moved_terms', args: {} };
      return { id: neg ? 'subtracted_both' : 'added_both', args: { d: (neg ? s.slice(1) : s).replace(/-/g, '−') } };
    }
    if (!L1.isZero() && !R1.isZero()) {
      const k1 = l2.div(L1), k2 = r2.div(R1);
      if (k1.eq(k2)) {
        if (k1.isConst()) {
          const k = k1.constVal();
          if (k.abs().cmp(1) < 0 && k.n !== 0n) return { id: 'divided_both', args: { k: fmtQ(Q.of(1).div(k)) } };
          return { id: 'multiplied_both', args: { k: fmtQ(k) } };
        }
        return { id: 'multiplied_both', args: { k: '(' + k1.toString(v).replace(/-/g, '−') + ')' } };
      }
    }
  }
  return { id: 'rewrote', args: {} };
}

// match levels: 3 = sides identical to the buggy line; 2 = equation equivalent to it
function matchLevel(cand, B, v, excluded) {
  try {
    if (B.kind === 'expr') {
      if (cand.r) return 0;
      const a = toRF(cand.l, v), b = toRF(B.node, v); return a.eq(b) ? 3 : 0;
    }
    if (!cand.r) return 0;
    if (B.kind === 'eq') {
      const L = toRF(cand.l, v), R = toRF(cand.r, v), L2 = toRF(B.node.l, v), R2 = toRF(B.node.r, v);
      if ((L.eq(L2) && R.eq(R2)) || (L.eq(R2) && R.eq(L2))) return 3;
    }
    const Sc = restrict(solveEq(cand, v), excluded), Sb = restrict(setOf(B, v), excluded);
    return sameSet(Sc, Sb) ? 2 : 0;
  } catch { return 0; }
}

// direct comparisons between two equations that need no rewriting
function directDiagnoses(A, B, v) {
  if (A.kind !== 'eq' || B.kind !== 'eq') return [];
  const L1 = safeRF(A.node.l, v), R1 = safeRF(A.node.r, v);
  let L2 = safeRF(B.node.l, v), R2 = safeRF(B.node.r, v);
  if (!L1 || !R1 || !L2 || !R2) return [];
  const out = [];
  for (const swap of [false, true]) {
    const l2 = swap ? R2 : L2, r2 = swap ? L2 : R2;
    const d1 = l2.sub(L1), d2 = r2.sub(R1);
    // same kind of move on both sides but different amounts -> arithmetic slip
    if (!d1.isZero() && !d2.isZero() && d1.isConst() && d2.isConst() && !d1.eq(d2)) {
      const exp = R1.add(d1), got = r2;
      out.push({ id: 'arith_add', level: 3, prio: 50, args: { d: fmtQ(d1.constVal()), R: R1.toString(v), expected: exp.toString(v), got: got.toString(v) } });
    }
    if (!L1.isZero() && !R1.isZero() && !l2.isZero() && !d1.isZero() && !d2.isZero()) {
      const k1 = l2.div(L1), k2 = r2.div(R1);
      if (k1.isConst() && k2.isConst() && !k1.eq(k2) && !k1.constVal().isOne()) {
        const k = k1.constVal(); const exp = R1.mul(k1);
        out.push({ id: 'arith_mul', level: 3, prio: 50, args: { k: fmtQ(k.abs().cmp(1) < 0 ? Q.of(1).div(k) : k), op: k.abs().cmp(1) < 0 ? 'div' : 'mul', R: R1.toString(v), expected: exp.toString(v), got: r2.toString(v) } });
      }
    }
    // a factorisation that does not expand back
    for (const [oldN, newN, oldRF, newRF] of [[A.node.l, swap ? B.node.r : B.node.l, L1, l2], [A.node.r, swap ? B.node.l : B.node.r, R1, r2]]) {
      const nn = unwrap(newN);
      const isProd = nn.t === 'mul' && (nn.a.t === 'paren' || nn.b.t === 'paren');
      if (isProd && !oldRF.eq(newRF) && newRF.isPoly()) out.push({ id: 'factor_expand', level: 3, prio: 9, args: { factored: nodeStr(newN), expands: newRF.toString(v).replace(/-/g, '−'), original: oldRF.toString(v).replace(/-/g, '−') } });
    }
    // only one side changed
    const oneSide = (sideNode, oldRF, newRF, otherOld, side) => {
      const id = oneSideKind(sideNode, newRF, oldRF, v);
      const args = { side, expected: oldRF.toString(v).replace(/-/g, '−') };
      const dd = newRF.sub(oldRF);
      if (!oldRF.isZero()) { const k = newRF.div(oldRF); if (k.isConst()) { args.k = fmtQ(k.constVal()); args.other = otherOld.mul(k).toString(v).replace(/-/g, '−'); } }
      if (!args.k && dd.isConst()) { args.d = fmtQ(dd.constVal()); args.other = otherOld.add(dd).toString(v).replace(/-/g, '−'); }
      if (!args.k && !args.d) { args.d = dd.toString(v).replace(/-/g, '−'); args.other = otherOld.add(dd).toString(v).replace(/-/g, '−'); }
      out.push({ id, level: 3, prio: 60, args });
    };
    if (d2.isZero() && !d1.isZero()) oneSide(A.node.l, L1, l2, R1, 'l');
    if (d1.isZero() && !d2.isZero()) oneSide(A.node.r, R1, r2, L1, 'r');
  }
  return out;
}
function oneSideKind(sideNode, newRF, oldRF, v) {
  // a side that had like terms to collect: a combining slip; otherwise an operation on one side only
  const T = topTerms(sideNode).map((t) => monomial(t.n, v)).filter(Boolean);
  const degs = T.map((m) => m.k);
  const hadLike = degs.some((d, i) => degs.indexOf(d) !== i);
  const hasBracket = [...positions(sideNode)].some((p) => p.node.t === 'paren');
  if (hadLike || hasBracket) return 'simplify_slip';
  return 'one_side_only';
}

// A corrected version of the student's line: keep the side the student got
// right exactly as written, and correct the other side.
function makeFix(c, B, v, level) {
  try {
    // a term moved without changing sign: flip that same term in the student's own line
    if (c.args && c.args.flipped && B.kind === 'eq') {
      const wrongT = safeRF(parseLine(c.args.term.replace(/−/g, '-')).node, v);
      for (const side of ['l', 'r']) {
        const T = topTerms(B.node[side]);
        const j = T.findIndex((u) => { const r = safeRF(signed(u), v); return r && wrongT && r.eq(wrongT); });
        if (j >= 0) {
          const T2 = T.map((u, k) => (k === j ? { s: -u.s, n: u.n } : u));
          const fixed = { t: 'eq', l: side === 'l' ? build(T2) : B.node.l, r: side === 'r' ? build(T2) : B.node.r };
          const ok = (() => { try { return sameSet(solveEq(fixed, v), solveEq(c.fix, v)); } catch { return false; } })();
          if (ok) return pretty(fixed);
        }
      }
    }
    if (!c.fix.r) return pretty(unwrapTop(tidy(c.fix.l)));
    const same = (x, y) => { const a = safeRF(x, v), b = safeRF(y, v); return a && b && a.eq(b); };
    const bugL = !same(c.eq.l, c.fix.l), bugR = !same(c.eq.r, c.fix.r);
    if (B.kind !== 'eq' || (bugL && bugR)) return pretty(tidy(c.fix));
    const F = toRF(c.fix.l, v).sub(toRF(c.fix.r, v));
    if (bugR) {
      if (level === 3) return pretty({ t: 'eq', l: B.node.l, r: unwrapTop(tidy(c.fix.r)) });
      const r = toRF(B.node.l, v).sub(F); return pretty(B.node.l) + ' = ' + r.toString(v).replace(/-/g, '−');
    }
    if (level === 3) return pretty({ t: 'eq', l: unwrapTop(tidy(c.fix.l)), r: B.node.r });
    const l = toRF(B.node.r, v).add(F); return l.toString(v).replace(/-/g, '−') + ' = ' + pretty(B.node.r);
  } catch { return null; }
}
const pretty = (n) => show(n).replace(/-/g, '−');

// light clean-up for display: fold numeric products, drop redundant brackets
export function tidy(n) {
  if (!n || typeof n !== 'object' || !n.t) return n;
  const k = { ...n };
  for (const key of ['a', 'b', 'l', 'r']) if (k[key]) k[key] = tidy(k[key]);
  const isNum = (x) => x && x.t === 'num';
  if (k.t === 'paren' && ['num', 'var', 'paren', 'pow'].includes(k.a.t) && !(k.a.t === 'num' && k.a.v.sign() < 0)) return k.a;
  if (k.t === 'mul' && isNum(k.a) && isNum(k.b)) return N.num(k.a.v.mul(k.b.v));
  if (k.t === 'mul' && isNum(k.a) && k.a.v.isOne()) return k.b;
  if (k.t === 'mul' && isNum(k.a) && k.b.t === 'mul' && isNum(k.b.a)) return tidy(N.mul(N.num(k.a.v.mul(k.b.a.v)), k.b.b, true));
  if (k.t === 'mul' && isNum(k.a) && k.b.t === 'paren' && unwrap(k.b).t === 'mul' && isNum(unwrap(k.b).a)) return tidy(N.mul(N.num(k.a.v.mul(unwrap(k.b).a.v)), unwrap(k.b).b, true));
  if (k.t === 'mul' && k.b.t === 'num' && !isNum(k.a)) return tidy(N.mul(k.b, k.a, true));
  if (k.t === 'div' && isNum(k.a) && isNum(k.b) && !k.b.v.isZero()) return N.num(k.a.v.div(k.b.v));
  if (k.t === 'div' && isNum(k.b) && k.b.v.isOne()) return k.a;
  if (k.t === 'div' && isNum(k.b) && k.a.t === 'mul' && isNum(k.a.a)) { const q = k.a.a.v.div(k.b.v); return q.isOne() ? k.a.b : N.mul(N.num(q), k.a.b, true); }
  if (k.t === 'mul' && isNum(k.a) && k.b.t === 'div' && isNum(k.b.b)) { const q = k.a.v.div(k.b.b.v); return q.isOne() ? k.b.a : tidy(N.mul(N.num(q), k.b.a, true)); }
  if (k.t === 'pow' && isNum(k.a) && isNum(k.b) && k.b.v.isInt() && k.b.v.n < 10n) return N.num(k.a.v.pow(Number(k.b.v.n)));
  if (k.t === 'add' && isNum(k.b) && k.b.v.sign() < 0) return N.sub(k.a, N.num(k.b.v.neg()));
  if (k.t === 'sub' && isNum(k.b) && k.b.v.sign() < 0) return N.add(k.a, N.num(k.b.v.neg()));
  if (k.t === 'neg' && isNum(k.a)) return N.num(k.a.v.neg());
  if (k.t === 'eq') { k.l = unwrapTop(k.l); k.r = unwrapTop(k.r); }
  return k;
}
const unwrapTop = (n) => (n && n.t === 'paren' ? unwrapTop(n.a) : n);

// a concrete number that shows two lines disagree
function witness(A, B, v) {
  try {
    if (A.kind === 'expr' || B.kind === 'expr') {
      const a = toRF(A.kind === 'expr' ? A.node : A.node.l, v), b = toRF(B.kind === 'expr' ? B.node : B.node.l, v);
      for (const x of [2, 3, 1, -1, 5, 10]) {
        const da = a.den.eval(x), db = b.den.eval(x); if (da.isZero() || db.isZero()) continue;
        const va = a.num.eval(x).div(da), vb = b.num.eval(x).div(db);
        if (!va.eq(vb)) return { x: String(x), a: fmtQ(va), b: fmtQ(vb), kind: 'value' };
      }
      return null;
    }
    const SA = setOf(A, v), SB = setOf(B, v);
    const inB = SB.rational.find((q) => !SA.rational.some((r) => r.eq(q)) && !(SA.type === 'all'));
    if (inB) return { x: fmtQ(inB), kind: 'b_not_a' };
    const inA = SA.rational.find((q) => !SB.rational.some((r) => r.eq(q)));
    if (inA) return { x: fmtQ(inA), kind: 'a_not_b' };
  } catch { /* ignore */ }
  return null;
}

export function diagnose(A, B, v, excluded = []) {
  const found = [];
  for (const d of directDiagnoses(A, B, v)) found.push({ ...d, prio: d.prio || 60 });
  const base = A.kind === 'expr' ? { t: 'eq', l: A.node, r: null } : A.kind === 'eq' ? A.node : null;
  const SA = base && base.r ? restrict(solveEq(base, v), excluded) : null;
  let tried = 0;
  if (base) {
    for (const R of RULES) {
      let cands = [];
      try { cands = R.gen(C(base), v); } catch { cands = []; }
      for (const c of cands) {
        // the rewrite must really change the meaning, otherwise it is not a bug
        try {
          if (base.r) { if (sameSet(restrict(solveEq(c.eq, v), excluded), SA)) continue; }
          else if (toRF(c.eq.l, v).eq(toRF(base.l, v))) continue;
        } catch { continue; }
        tried++;
        const level = matchLevel(c.eq, B, v, excluded);
        if (level) found.push({ id: R.id, level, prio: R.prio, args: c.args, fix: c.fix ? makeFix(c, B, v, level) : null });
      }
    }
  }
  found.sort((a, b) => b.level - a.level || a.prio - b.prio);
  // set-level explanations
  let setInfo = null;
  if (SA && B.kind !== 'expr') {
    const SB = restrict(setOf(B, v), excluded);
    if (subset(SB, SA) && !sameSet(SA, SB)) setInfo = 'lost';
    else if (subset(SA, SB) && !sameSet(SA, SB)) setInfo = 'extra';
  }
  return { best: found[0] || null, all: found.slice(0, 6), setInfo, witness: witness(A, B, v), tried };
}

// ---------------------------------------------------------------- whole solutions
// A "case block" is a run of lines that each keep only part of the solutions of
// the reference line, e.g. after (x-2)(x-3)=0:  x-2=0 / x=2 / x-3=0 / x=3.
// The block is judged as a whole: the union of its cases must equal the
// reference set.
const finiteCount = (S) => (S && S.type === 'finite' ? S.rational.length + S.quad.length * 2 + S.other.length : 0);
const nonEmpty = (S) => S && S.type === 'finite' && finiteCount(S) > 0;
function unionSets(sets) {
  const all = sets.find((s) => s && s.type === 'all'); if (all) return { ...all, excluded: [] };
  const out = { type: 'finite', rational: [], quad: [], other: [], excluded: [] };
  for (const s of sets) {
    for (const q of s.rational) if (!out.rational.some((r) => r.eq(q))) out.rational.push(q);
    for (const p of s.quad) if (!out.quad.some((r) => r.eq(p))) out.quad.push(p);
    out.other.push(...s.other);
  }
  out.rational.sort((a, b) => a.cmp(b));
  if (!finiteCount(out)) out.type = 'none';
  return out;
}
const disjoint = (A, B) => !A.rational.some((q) => B.rational.some((r) => r.eq(q))) && !A.quad.some((p) => B.quad.some((q) => q.eq(p)));

export function checkWork(problemText, lineTexts) {
  const P = parseStudentLine(problemText);
  if (!P.ok) return { error: 'problem', message: P.error, lines: [] };
  const vars = [...varsOf(P.kind === 'expr' ? P.node : P.kind === 'eq' ? P.node : { items: P.items })];
  const v = vars[0] || 'x';
  let excluded = [], truth = null;
  try { if (P.kind === 'eq') { const S = solveEq(P.node, v); excluded = S.excluded; truth = restrict(S, excluded); } }
  catch (e) { return { error: 'problem', message: e.message, lines: [] }; }

  const res = lineTexts.map(() => null);
  let ref = P, refSet = truth, firstError = null;
  let block = null; // {ref, refSet, idx:[], sets:[], lastCase}
  let lastBlock = null;
  const mark = (i, r) => { res[i] = r; if (r.status === 'wrong' && firstError === null) firstError = i; };

  function closeBlock(final) {
    if (!block) return;
    const U = unionSets(block.sets);
    const lastI = block.idx[block.idx.length - 1];
    if (sameSet(U, block.refSet)) {
      for (const i of block.idx) if (res[i].status === 'case') res[i] = { ...res[i], status: 'valid', how: res[i].how || { id: 'case_split', args: {} } };
    } else {
      for (const i of block.idx) if (res[i].status === 'case') res[i] = { ...res[i], status: 'valid', how: res[i].how || { id: 'case_split', args: {} } };
      const A = block.ref;
      const lost = block.refSet.rational.filter((q) => !U.rational.some((r) => r.eq(q)));
      const lostTxt = lost.length ? lost.map((q) => `${v} = ${fmtQ(q)}`).join(', ') : describeSet(block.refSet, v);
      const a = unwrap(A.node.l), b = unwrap(A.node.r);
      const isSq = (n) => n && n.t === 'pow' && safeRF(n.b, v)?.constVal()?.eq(2);
      const isConstN = (n) => safeRF(n, v)?.isConst();
      const prodZero = (x, y) => x.t === 'mul' && safeRF(y, v)?.isZero();
      let best;
      if ((isSq(a) && isConstN(b)) || (isSq(b) && isConstN(a))) best = { id: 'missing_negative_root', level: 3, args: { lost: lostTxt } };
      else if (prodZero(a, b) || prodZero(b, a)) best = { id: 'missing_factor_case', level: 3, args: { lost: lostTxt } };
      else {
        let factor = null;
        try {
          const first = block.lines[0];
          const PA = toRF(A.node.l, v).sub(toRF(A.node.r, v)).num;
          const PB = first.kind === 'eq' ? toRF(first.node.l, v).sub(toRF(first.node.r, v)).num : null;
          if (PB) { const [q, r] = PA.divmod(PB); if (r.isZero() && q.deg >= 1) factor = q.monic().toString(v).replace(/-/g, '−'); }
        } catch { /* ignore */ }
        best = { id: 'divided_by_variable', level: 3, args: { lost: lostTxt, factor: factor || v } };
      }
      res[lastI] = { ...res[lastI], status: 'wrong', diag: { best, all: [best] } };
      if (firstError === null || firstError > lastI) firstError = lastI;
    }
    lastBlock = block;
    block = null;
  }

  for (let i = 0; i < lineTexts.length; i++) {
    const t = lineTexts[i];
    if (!t || !t.trim()) { res[i] = { status: 'empty' }; continue; }
    const L = parseStudentLine(t);
    if (!L.ok) { res[i] = { status: 'unreadable', message: L.error }; continue; }
    const lv = [...varsOf(L.kind === 'expr' ? L.node : L.kind === 'eq' ? L.node : { items: L.items })];
    if (lv.some((x) => x !== v)) { res[i] = { status: 'unreadable', message: `wrong_var:${v}` }; continue; }
    let SL = null;
    try { SL = L.kind === 'expr' ? null : restrict(setOf(L, v), excluded); } catch (e) { res[i] = { status: 'unreadable', message: e.message }; continue; }
    const constEq = L.kind === 'eq' && lv.length === 0;
    const answer = constEq || L.kind === 'eq' && isAnswer(L.node, v) || L.kind === 'or' && L.items.every((e) => isAnswer(e, v));

    // ---- inside a case block
    if (block) {
      const prev = block.lastCase;
      const Sprev = block.sets[block.sets.length - 1];
      if (SL && sameSet(SL, Sprev)) { mark(i, { status: 'case', how: describeValid(prev, L, v), answer }); block.idx.push(i); block.lastCase = L; block.lines.push(L); continue; }
      if (SL && nonEmpty(SL) && subset(SL, block.refSet) && !sameSet(SL, block.refSet) && disjoint(SL, unionSets(block.sets))) {
        mark(i, { status: 'case', how: { id: 'case_split', args: {} }, answer }); block.idx.push(i); block.sets.push(SL); block.lastCase = L; block.lines.push(L); continue;
      }
      if (SL && !subset(SL, block.refSet)) {
        // a wrong step inside a case: compare with the previous case line
        let r; try { r = judge(prev, L, v, excluded); } catch (e) { r = { status: 'unreadable', message: e.message }; }
        r.answer = answer; mark(i, r);
        block.idx.push(i); block.lastCase = L; block.lines.push(L); block.sets.push(SL); block.broken = true;
        continue;
      }
      closeBlock(false);
    }

    // ---- open a case block?
    if (ref.kind === 'eq' && refSet && SL && finiteCount(refSet) >= 2 && nonEmpty(SL) && subset(SL, refSet) && !sameSet(SL, refSet)) {
      block = { ref, refSet, idx: [i], sets: [SL], lastCase: L, lines: [L] };
      mark(i, { status: 'case', how: { id: 'case_split', args: {} }, answer });
      continue;
    }

    let r;
    try { r = judge(ref, L, v, excluded); } catch (e) { res[i] = { status: 'unreadable', message: e.message }; continue; }
    r.answer = answer;
    mark(i, r);
    if (!answer || L.kind === 'or') { ref = L; refSet = SL; }
    else { ref = L; refSet = SL; }
  }
  closeBlock(true);

  // error carried forward: valid relative to a line that was already wrong
  for (let i = 0; i < res.length; i++) if (res[i] && res[i].status === 'valid' && firstError !== null && i > firstError) res[i].status = 'ecf';

  // overall outcome from the final set the student reached
  let outcome = 'incomplete';
  const lastI = res.map((r, i) => (r && r.status !== 'empty' && r.status !== 'unreadable' ? i : -1)).filter((i) => i >= 0).pop();
  if (truth && lastI !== undefined) {
    // what the student finally claims: the union of trailing answers / cases
    const finals = [];
    let j = lastI;
    while (j >= 0 && res[j] && (res[j].answer || res[j].status === 'empty')) { if (res[j].answer) finals.push(j); j--; }
    if (lastBlock && lastBlock.idx.includes(lastI)) { for (const k of lastBlock.idx) if (!finals.includes(k)) finals.push(k); }
    if (finals.length) {
      const sets = finals.map((k) => setOf(parseStudentLine(lineTexts[k]), v));
      const U = unionSets(sets);
      const bad = U.rational.filter((q) => excluded.some((e) => e.eq(q)));
      if (bad.length) {
        outcome = 'excluded';
        const k = finals[0];
        res[k] = { ...res[k], status: 'wrong', diag: { best: { id: 'excluded_value', level: 3, args: { x: bad.map(fmtQ).join(', ') } } } };
        if (firstError === null || firstError > k) firstError = k;
      } else {
        const Ur = restrict(U, excluded);
        const truthCmp = truth.type === 'all' ? { ...truth, excluded: [] } : truth;
        if (sameSet(Ur, truthCmp)) outcome = firstError === null ? 'solved' : 'solved_with_errors';
        else if (subset(Ur, truth)) outcome = 'missing';
        else outcome = 'wrong';
      }
    }
  } else if (P.kind === 'expr' && lastI !== undefined) {
    outcome = firstError === null ? 'simplified' : 'wrong';
  }
  return { v, outcome, firstError, truth: truth ? describeSet(truth, v) : null, lines: res };
}

function judge(A, B, v, excluded) {
  if (A.kind === 'expr') {
    if (B.kind !== 'expr') return { status: 'wrong', diag: { best: { id: 'expr_became_eq', level: 3, args: {} } } };
    const a = toRF(A.node, v), b = toRF(B.node, v);
    if (a.eq(b)) return { status: 'valid', how: describeValid(A, B, v) };
    return { status: 'wrong', diag: diagnose(A, B, v, excluded) };
  }
  if (B.kind === 'expr') return { status: 'wrong', diag: { best: { id: 'missing_equals', level: 3, args: {} } } };
  const SA = restrict(setOf(A, v), excluded), SB = restrict(setOf(B, v), excluded);
  if (sameSet(SA, SB)) return { status: 'valid', how: describeValid(A, B, v) };
  const d = diagnose(A, B, v, excluded);
  // explanations that come from the solution sets themselves
  if (d.setInfo === 'lost' && (!d.best || d.best.level < 3)) {
    const lostRoots = SA.rational.filter((q) => !SB.rational.some((r) => r.eq(q)));
    const lostTxt = lostRoots.length ? lostRoots.map((q) => `${v} = ${fmtQ(q)}`).join(', ') : describeSet(SA, v);
    const a = unwrap(A.node?.l || { t: 'x' }), b = unwrap(A.node?.r || { t: 'x' });
    const isSq = (n) => n && n.t === 'pow' && safeRF(n.b, v)?.constVal()?.eq(2);
    const sqForm = A.kind === 'eq' && (isSq(a) && safeRF(b, v)?.isConst() || isSq(b) && safeRF(a, v)?.isConst());
    if (sqForm) d.best = { id: 'missing_negative_root', level: 3, args: { lost: lostTxt } };
    else if (B.kind === 'eq' && !isAnswer(B.node, v) || B.kind === 'eq' && lostRoots.some((q) => q.isZero())) {
      // divided by an expression that can be zero
      let factor = null;
      try {
        const PA = toRF(A.node.l, v).sub(toRF(A.node.r, v)).num, PB = toRF(B.node.l, v).sub(toRF(B.node.r, v)).num;
        const [q, r] = PA.divmod(PB); if (r.isZero() && q.deg >= 1) factor = q.monic().toString(v);
      } catch { /* ignore */ }
      d.best = { id: 'divided_by_variable', level: 3, args: { lost: lostTxt, factor: factor || v } };
    } else d.best = { id: 'missing_root', level: 3, args: { lost: lostTxt } };
  } else if (d.setInfo === 'extra' && (!d.best || d.best.level < 3)) {
    d.best = { id: 'extra_root', level: 2, args: {} };
  }
  return { status: 'wrong', diag: d };
}

export { RULES };
