// ShowWork — exact algebra core.
// Exact rationals (BigInt), univariate polynomials and rational functions,
// a parser that keeps the student's own structure, and exact real solution sets.
// No floating point is used to decide whether a step is right or wrong.

// ---------------------------------------------------------------- rationals
const babs = (a) => (a < 0n ? -a : a);
function bgcd(a, b) { a = babs(a); b = babs(b); while (b) { [a, b] = [b, a % b]; } return a; }

export class Q {
  constructor(n, d = 1n) {
    n = BigInt(n); d = BigInt(d);
    if (d === 0n) throw new Error('division by zero');
    if (d < 0n) { n = -n; d = -d; }
    const g = bgcd(n, d) || 1n;
    this.n = n / g; this.d = d / g;
  }
  static of(x) {
    if (x instanceof Q) return x;
    if (typeof x === 'bigint') return new Q(x);
    if (typeof x === 'number') {
      if (Number.isInteger(x)) return new Q(BigInt(x));
      return Q.parse(String(x));
    }
    return Q.parse(String(x));
  }
  static parse(s) {
    s = s.trim();
    if (s.includes('/')) { const [a, b] = s.split('/'); return Q.parse(a).div(Q.parse(b)); }
    let neg = false; if (s[0] === '-') { neg = true; s = s.slice(1); }
    const [i, f = ''] = s.split('.');
    const q = new Q(BigInt((i || '0') + f), 10n ** BigInt(f.length));
    return neg ? q.neg() : q;
  }
  add(o) { o = Q.of(o); return new Q(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { o = Q.of(o); return new Q(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { o = Q.of(o); return new Q(this.n * o.n, this.d * o.d); }
  div(o) { o = Q.of(o); return new Q(this.n * o.d, this.d * o.n); }
  neg() { return new Q(-this.n, this.d); }
  pow(k) { let r = new Q(1n); for (let i = 0; i < k; i++) r = r.mul(this); return r; }
  isZero() { return this.n === 0n; }
  isOne() { return this.n === 1n && this.d === 1n; }
  isInt() { return this.d === 1n; }
  sign() { return this.n > 0n ? 1 : this.n < 0n ? -1 : 0; }
  cmp(o) { o = Q.of(o); const v = this.n * o.d - o.n * this.d; return v > 0n ? 1 : v < 0n ? -1 : 0; }
  eq(o) { return this.cmp(o) === 0; }
  abs() { return this.sign() < 0 ? this.neg() : this; }
  toNumber() { return Number(this.n) / Number(this.d); }
  toString() { return this.d === 1n ? String(this.n) : `${this.n}/${this.d}`; }
}
const Q0 = new Q(0n), Q1 = new Q(1n);

// ---------------------------------------------------------------- polynomials
// dense coefficient arrays, c[i] is the coefficient of x^i, no trailing zeros
export class Poly {
  constructor(c) { this.c = c.map(Q.of); while (this.c.length && this.c[this.c.length - 1].isZero()) this.c.pop(); }
  static const(q) { return new Poly([Q.of(q)]); }
  static x() { return new Poly([Q0, Q1]); }
  get deg() { return this.c.length - 1; }          // zero polynomial has deg -1
  isZero() { return this.c.length === 0; }
  lead() { return this.c[this.c.length - 1] || Q0; }
  coef(i) { return this.c[i] || Q0; }
  add(o) { const n = Math.max(this.c.length, o.c.length); const r = []; for (let i = 0; i < n; i++) r.push(this.coef(i).add(o.coef(i))); return new Poly(r); }
  sub(o) { return this.add(o.scale(-1)); }
  scale(q) { q = Q.of(q); return new Poly(this.c.map((a) => a.mul(q))); }
  mul(o) {
    if (this.isZero() || o.isZero()) return new Poly([]);
    const r = Array(this.c.length + o.c.length - 1).fill(Q0);
    this.c.forEach((a, i) => o.c.forEach((b, j) => { r[i + j] = r[i + j].add(a.mul(b)); }));
    return new Poly(r);
  }
  pow(k) { let r = Poly.const(1); for (let i = 0; i < k; i++) r = r.mul(this); return r; }
  divmod(o) {
    if (o.isZero()) throw new Error('poly division by zero');
    let r = this; const qc = Array(Math.max(0, this.deg - o.deg + 1)).fill(Q0);
    while (!r.isZero() && r.deg >= o.deg) {
      const k = r.deg - o.deg; const f = r.lead().div(o.lead()); qc[k] = f;
      r = r.sub(new Poly([...Array(k).fill(Q0), ...o.c.map((a) => a.mul(f))]));
    }
    return [new Poly(qc), r];
  }
  monic() { return this.isZero() ? this : this.scale(Q1.div(this.lead())); }
  eval(x) { x = Q.of(x); let r = Q0; for (let i = this.c.length - 1; i >= 0; i--) r = r.mul(x).add(this.c[i]); return r; }
  evalNum(x) { let r = 0; for (let i = this.c.length - 1; i >= 0; i--) r = r * x + this.c[i].toNumber(); return r; }
  deriv() { return new Poly(this.c.slice(1).map((a, i) => a.mul(i + 1))); }
  eq(o) { return this.sub(o).isZero(); }
  isConst() { return this.deg <= 0; }
  toString(v = 'x') { return polyToString(this, v); }
}

export function pgcd(a, b) {
  while (!b.isZero()) { const [, r] = a.divmod(b); [a, b] = [b, r]; }
  return a.isZero() ? a : a.monic();
}

export function polyToString(p, v = 'x') {
  if (p.isZero()) return '0';
  const parts = [];
  for (let i = p.deg; i >= 0; i--) {
    const a = p.coef(i); if (a.isZero()) continue;
    const s = a.sign(); const m = a.abs();
    let body;
    if (i === 0) body = m.toString();
    else body = (m.isOne() ? '' : m.toString()) + v + (i > 1 ? '^' + i : '');
    parts.push({ s, body });
  }
  return parts.map((t, k) => (k === 0 ? (t.s < 0 ? '-' : '') : (t.s < 0 ? ' - ' : ' + ')) + t.body).join('');
}

// ---------------------------------------------------------------- rational functions
export class RF {
  constructor(num, den = Poly.const(1)) {
    if (den.isZero()) throw new Error('zero denominator');
    const g = pgcd(num, den);
    if (!g.isZero() && g.deg > 0) { num = num.divmod(g)[0]; den = den.divmod(g)[0]; }
    const l = den.lead(); this.num = num.scale(Q1.div(l)); this.den = den.scale(Q1.div(l));
  }
  static const(q) { return new RF(Poly.const(q)); }
  add(o) { return new RF(this.num.mul(o.den).add(o.num.mul(this.den)), this.den.mul(o.den)); }
  sub(o) { return new RF(this.num.mul(o.den).sub(o.num.mul(this.den)), this.den.mul(o.den)); }
  mul(o) { return new RF(this.num.mul(o.num), this.den.mul(o.den)); }
  div(o) { if (o.num.isZero()) throw new Error('division by zero'); return new RF(this.num.mul(o.den), this.den.mul(o.num)); }
  neg() { return new RF(this.num.scale(-1), this.den); }
  pow(k) { return new RF(this.num.pow(k), this.den.pow(k)); }
  isZero() { return this.num.isZero(); }
  isConst() { return this.num.isConst() && this.den.isConst(); }
  constVal() { return this.isConst() ? this.num.coef(0).div(this.den.coef(0)) : null; }
  eq(o) { return this.num.mul(o.den).sub(o.num.mul(this.den)).isZero(); }
  isPoly() { return this.den.deg === 0; }
  toString(v = 'x') { const n = polyToString(this.num, v); return this.den.deg === 0 && this.den.coef(0).isOne() ? n : `(${n})/(${polyToString(this.den, v)})`; }
}

// ---------------------------------------------------------------- AST + parser
// Node shapes (structure-preserving, nothing is simplified at parse time):
//  {t:'num', v:Q, src}  {t:'var', name}  {t:'neg', a}  {t:'add', a, b}  {t:'sub', a, b}
//  {t:'mul', a, b, implicit}  {t:'div', a, b}  {t:'pow', a, b}  {t:'paren', a}
//  equation: {t:'eq', l, r}   answer list: {t:'or', items:[eq,...]}
export const N = {
  num: (v) => ({ t: 'num', v: Q.of(v) }),
  v: (name = 'x') => ({ t: 'var', name }),
  neg: (a) => ({ t: 'neg', a }),
  add: (a, b) => ({ t: 'add', a, b }),
  sub: (a, b) => ({ t: 'sub', a, b }),
  mul: (a, b, implicit = false) => ({ t: 'mul', a, b, implicit }),
  div: (a, b) => ({ t: 'div', a, b }),
  pow: (a, b) => ({ t: 'pow', a, b }),
  paren: (a) => ({ t: 'paren', a }),
  eq: (l, r) => ({ t: 'eq', l, r }),
};

export class ParseError extends Error {}

const SUPMAP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };

export function normalizeInput(s) {
  return s
    .replace(/[−–—]/g, '-').replace(/[×·∙*]/g, '*').replace(/÷/g, '/')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => '^' + [...m].map((c) => SUPMAP[c]).join(''))
    .replace(/\s+/g, ' ').trim();
}

function tokenize(s) {
  const toks = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === ' ') { i++; continue; }
    if (/[0-9.]/.test(c)) { let j = i; while (j < s.length && /[0-9.]/.test(s[j])) j++; toks.push({ k: 'num', v: s.slice(i, j) }); i = j; continue; }
    if (/[a-zA-Z]/.test(c)) {
      // 'or' / 'and' as separators of answers
      const w = s.slice(i).match(/^(or|and|или|немесе)\b/i);
      if (w) { toks.push({ k: 'or' }); i += w[0].length; continue; }
      toks.push({ k: 'var', v: c.toLowerCase() }); i++; continue;
    }
    if (c === '±') { toks.push({ k: 'pm' }); i++; continue; }
    if ('+-*/^()=,;'.includes(c)) { toks.push({ k: c === ';' ? ',' : c }); i++; continue; }
    if (c === '[' || c === '{') { toks.push({ k: '(' }); i++; continue; }
    if (c === ']' || c === '}') { toks.push({ k: ')' }); i++; continue; }
    throw new ParseError(`Unexpected symbol “${c}”`);
  }
  return toks;
}

// Grammar (precedence climbing):
//  line   := eqn ((','|'or') eqn)*
//  eqn    := expr ('=' expr)*
//  expr   := term (('+'|'-') term)*
//  term   := unary (('*'|'/') unary | implicit-unary)*
//  unary  := '-' unary | '+' unary | power
//  power  := atom ('^' unary)?
//  atom   := num | var | '(' expr ')'
export function parseLine(src) {
  const s0 = normalizeInput(src);
  const pm = s0.indexOf('±');
  if (pm > 0 && !/=\s*$/.test(s0.slice(0, pm))) {
    const a = parseLine(s0.slice(0, pm) + '+' + s0.slice(pm + 1)), b = parseLine(s0.slice(0, pm) + '-' + s0.slice(pm + 1));
    const items = [...(a.kind === 'or' ? a.items : [a.node]), ...(b.kind === 'or' ? b.items : [b.node])];
    if (a.kind === 'expr' || b.kind === 'expr') throw new ParseError('“±” needs an equation');
    return { kind: 'or', items };
  }
  const s = s0;
  if (!s) throw new ParseError('Empty line');
  const toks = tokenize(s); let p = 0;
  const peek = () => toks[p]; const next = () => toks[p++];
  const expect = (k) => { const t = next(); if (!t || t.k !== k) throw new ParseError(k === ')' ? 'A bracket is not closed' : `Expected “${k}”`); return t; };
  const startsAtom = (t) => t && (t.k === 'num' || t.k === 'var' || t.k === '(');

  function atom() {
    const t = next();
    if (!t) throw new ParseError('The line ends too early');
    if (t.k === 'num') { if ((t.v.match(/\./g) || []).length > 1) throw new ParseError('Bad number'); return { t: 'num', v: Q.parse(t.v), src: t.v }; }
    if (t.k === 'var') return N.v(t.v);
    if (t.k === '(') { const e = expr(); expect(')'); return N.paren(e); }
    throw new ParseError(t.k === '=' ? 'Something is missing before “=”' : `Unexpected “${t.k}”`);
  }
  function power() {
    let a = atom();
    if (peek() && peek().k === '^') { next(); const b = unary(); a = N.pow(a, b); }
    return a;
  }
  function unary() {
    const t = peek();
    if (t && t.k === '-') { next(); return N.neg(unary()); }
    if (t && t.k === '+') { next(); return unary(); }
    return power();
  }
  function term() {
    let a = unary();
    for (;;) {
      const t = peek();
      if (t && (t.k === '*' || t.k === '/')) { next(); const b = unary(); a = t.k === '*' ? N.mul(a, b) : N.div(a, b); }
      else if (startsAtom(t)) { const b = power(); a = N.mul(a, b, true); }
      else break;
    }
    return a;
  }
  function expr() {
    let a = term();
    for (;;) {
      const t = peek();
      if (t && (t.k === '+' || t.k === '-')) { next(); const b = term(); a = t.k === '+' ? N.add(a, b) : N.sub(a, b); }
      else break;
    }
    return a;
  }
  function eqn() {
    const parts = [expr()];
    while (peek() && peek().k === '=') { next(); if (peek() && peek().k === 'pm') { next(); const e = expr(); parts.push({ t: 'pm', a: e }); } else parts.push(expr()); }
    return parts;
  }
  // a line may start with '=' (continuing a simplification) — drop it
  if (toks[0] && toks[0].k === '=') { p = 1; }
  const items = [eqn()];
  while (peek() && (peek().k === ',' || peek().k === 'or')) { next(); items.push(eqn()); }
  if (p < toks.length) throw new ParseError(`Unexpected “${toks[p].k}”`);

  // build: chains a=b=c become successive equations; ±
  const eqs = [];
  for (const parts of items) {
    if (parts.length === 1) { eqs.push({ expr: parts[0] }); continue; }
    for (let i = 0; i + 1 < parts.length; i++) {
      const r = parts[i + 1];
      if (r.t === 'pm') { eqs.push({ eq: N.eq(parts[i], r.a) }); eqs.push({ eq: N.eq(parts[i], N.neg(r.a)) }); }
      else eqs.push({ eq: N.eq(parts[i], r) });
    }
  }
  if (eqs.every((e) => e.expr)) {
    if (eqs.length !== 1) throw new ParseError('Use “=” between expressions');
    return { kind: 'expr', node: eqs[0].expr };
  }
  if (eqs.some((e) => e.expr)) {
    // "x = 2, 3"  ->  x = 2, x = 3
    const out = []; let lastL = null;
    for (const e of eqs) {
      if (e.eq) { out.push(e.eq); lastL = e.eq.l; }
      else if (lastL) out.push(N.eq(lastL, e.expr)); else throw new ParseError('Missing “=”');
    }
    return out.length === 1 ? { kind: 'eq', node: out[0] } : { kind: 'or', items: out };
  }
  const list = eqs.map((e) => e.eq);
  return list.length === 1 ? { kind: 'eq', node: list[0] } : { kind: 'or', items: list };
}

// ---------------------------------------------------------------- evaluation
export function varsOf(node, acc = new Set()) {
  if (!node || typeof node !== 'object') return acc;
  if (node.t === 'var') acc.add(node.name);
  for (const k of ['a', 'b', 'l', 'r']) if (node[k]) varsOf(node[k], acc);
  if (node.items) node.items.forEach((n) => varsOf(n, acc));
  return acc;
}

export class EvalError extends Error {}

// Evaluate to a rational function in `v`; also collect every denominator
// polynomial seen (for the domain).
export function toRF(node, v = 'x', dens = null) {
  switch (node.t) {
    case 'num': return RF.const(node.v);
    case 'var': if (node.name !== v) throw new EvalError(`Only one unknown is supported here (${v}), found ${node.name}`); return new RF(Poly.x());
    case 'paren': return toRF(node.a, v, dens);
    case 'neg': return toRF(node.a, v, dens).neg();
    case 'add': return toRF(node.a, v, dens).add(toRF(node.b, v, dens));
    case 'sub': return toRF(node.a, v, dens).sub(toRF(node.b, v, dens));
    case 'mul': return toRF(node.a, v, dens).mul(toRF(node.b, v, dens));
    case 'div': {
      const a = toRF(node.a, v, dens), b = toRF(node.b, v, dens);
      if (b.isZero()) throw new EvalError('Division by zero');
      if (dens) { dens.push(b.num); }
      return a.div(b);
    }
    case 'pow': {
      const e = toRF(node.b, v, dens);
      const k = e.constVal();
      if (!k || !k.isInt() || k.sign() < 0 || k.n > 12n) throw new EvalError('Only whole-number powers up to 12 are supported');
      const base = toRF(node.a, v, dens);
      return base.pow(Number(k.n));
    }
    default: throw new EvalError('Unsupported expression');
  }
}

// ---------------------------------------------------------------- solution sets
function rationalRoots(p) {
  // rational root theorem on an integer-scaled copy
  if (p.isZero() || p.deg < 1) return [];
  let L = 1n; for (const a of p.c) L = (L * a.d) / bgcd(L, a.d);
  const ints = p.c.map((a) => (a.n * L) / a.d);
  // strip zero roots
  const roots = []; let k = 0; while (ints[k] === 0n) { k++; }
  if (k > 0) roots.push(Q0);
  const a0 = babs(ints[k]), an = babs(ints[ints.length - 1]);
  const divs = (n) => { const r = []; for (let i = 1n; i * i <= n; i++) if (n % i === 0n) { r.push(i); if (i * i !== n) r.push(n / i); } return r; };
  if (a0 === 0n) return roots;
  const P = a0 > 100000n ? [] : divs(a0), Qd = an > 100000n ? [] : divs(an);
  const seen = new Set();
  for (const pp of P) for (const qq of Qd) for (const s of [1n, -1n]) {
    const r = new Q(s * pp, qq); const key = r.toString();
    if (seen.has(key)) continue; seen.add(key);
    if (p.eval(r).isZero()) roots.push(r);
  }
  return roots;
}

function squarefree(p) {
  if (p.deg < 1) return p;
  const g = pgcd(p, p.deriv());
  return g.deg > 0 ? p.divmod(g)[0].monic() : p.monic();
}

// Real-root structure of a polynomial, exact where possible:
//  { rational: [Q...], quad: [monic Poly with 2 irrational real roots], other: [float...] }
export function realRoots(p) {
  const out = { rational: [], quad: [], other: [] };
  if (p.isZero() || p.deg < 1) return out;
  let r = squarefree(p);
  for (const q of rationalRoots(r)) { out.rational.push(q); r = r.divmod(new Poly([q.neg(), Q1]))[0]; }
  r = r.monic();
  if (r.deg === 2) {
    const b = r.coef(1), c = r.coef(0); const D = b.mul(b).sub(c.mul(4));
    if (D.sign() > 0) out.quad.push(r);
  } else if (r.deg >= 3) {
    // rare in school algebra: isolate numerically (Sturm-free bisection on a grid)
    const f = (x) => r.evalNum(x); const pts = [];
    const B = 1 + Math.max(...r.c.map((a) => Math.abs(a.toNumber())));
    let prev = f(-B), px = -B; const n = 4000;
    for (let i = 1; i <= n; i++) {
      const x = -B + (2 * B * i) / n, y = f(x);
      if (prev === 0) pts.push(px);
      else if (prev * y < 0) { let lo = px, hi = x; for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (f(lo) * f(m) <= 0) hi = m; else lo = m; } pts.push((lo + hi) / 2); }
      prev = y; px = x;
    }
    out.other = pts;
  }
  out.rational.sort((a, b) => a.cmp(b));
  return out;
}

// Solution set of an equation over the reals, with its domain.
// {type:'all'|'none'|'finite', rational, quad, other, excluded:[Q], excludedPolys}
export function solveEq(eq, v = 'x') {
  const dens = [];
  const L = toRF(eq.l, v, dens), R = toRF(eq.r, v, dens);
  const D = L.sub(R);
  // domain: real roots of every denominator that appears
  const excl = { rational: [], quad: [], other: [] };
  for (const d of dens) { const rr = realRoots(d); excl.rational.push(...rr.rational); excl.quad.push(...rr.quad); excl.other.push(...rr.other); }
  const isExcluded = (q) => excl.rational.some((e) => e.eq(q));
  if (D.num.isZero()) return { type: 'all', excluded: dedupeQ(excl.rational), rational: [], quad: [], other: [], L, R };
  if (D.num.deg < 1) return { type: 'none', excluded: dedupeQ(excl.rational), rational: [], quad: [], other: [], L, R };
  const rr = realRoots(D.num);
  const rational = rr.rational.filter((q) => !isExcluded(q));
  const quad = rr.quad.filter((q) => !excl.quad.some((e) => e.eq(q)));
  const other = rr.other;
  const extraneous = rr.rational.filter((q) => isExcluded(q));
  const type = rational.length + quad.length + other.length ? 'finite' : 'none';
  return { type, rational, quad, other, excluded: dedupeQ(excl.rational), extraneous, L, R, P: D.num };
}

function dedupeQ(a) { const out = []; for (const q of a) if (!out.some((o) => o.eq(q))) out.push(q); return out.sort((x, y) => x.cmp(y)); }

export function sameSet(A, B) {
  if (A.type !== B.type) {
    // 'none' and an empty finite set are the same thing
    const emptyA = A.type === 'none', emptyB = B.type === 'none';
    if (!(emptyA && emptyB)) return false;
  }
  if (A.type === 'all') return sameQList(A.excluded, B.excluded);
  return sameQList(A.rational, B.rational) && A.quad.length === B.quad.length && A.quad.every((p) => B.quad.some((q) => q.eq(p))) &&
    A.other.length === B.other.length && A.other.every((x, i) => Math.abs(x - B.other[i]) < 1e-7);
}
function sameQList(a, b) { return a.length === b.length && a.every((q, i) => q.eq(b[i])); }

// is every solution of A also a solution of B?
export function subset(A, B) {
  if (A.type === 'none') return true;
  if (B.type === 'all') return A.type !== 'all' ? A.rational.every((q) => !B.excluded.some((e) => e.eq(q))) : A.excluded.length >= B.excluded.length;
  if (A.type === 'all') return false;
  return A.rational.every((q) => B.rational.some((r) => r.eq(q))) && A.quad.every((p) => B.quad.some((q) => q.eq(p))) &&
    A.other.every((x) => B.other.some((y) => Math.abs(x - y) < 1e-7));
}

// Solution set of a list of answers "x = 2, x = 3" (union)
export function solveOr(items, v = 'x') {
  const sets = items.map((e) => solveEq(e, v));
  const out = { type: 'finite', rational: [], quad: [], other: [], excluded: [] };
  for (const s of sets) {
    if (s.type === 'all') return s;
    for (const q of s.rational) if (!out.rational.some((r) => r.eq(q))) out.rational.push(q);
    for (const p of s.quad) if (!out.quad.some((r) => r.eq(p))) out.quad.push(p);
    out.other.push(...s.other);
  }
  out.rational.sort((a, b) => a.cmp(b));
  if (!out.rational.length && !out.quad.length && !out.other.length) out.type = 'none';
  return out;
}

// Pretty description of a solution set (for messages)
export function describeSet(S, v = 'x') {
  if (S.type === 'all') return S.excluded.length ? `every ${v} except ${S.excluded.map(String).join(', ')}` : `every number`;
  if (S.type === 'none') return 'no solution';
  const parts = S.rational.map((q) => `${v} = ${fmtQ(q)}`);
  for (const p of S.quad) {
    const b = p.coef(1), c = p.coef(0);
    // x = -b/2 ± sqrt(b^2/4 - c)
    const h = b.div(-2); const D = b.mul(b).div(4).sub(c);
    parts.push(`${v} = ${h.isZero() ? '' : fmtQ(h) + ' '}± √${fmtQ(D)}`);
  }
  for (const x of S.other) parts.push(`${v} ≈ ${x.toFixed(4)}`);
  return parts.join(', ');
}
export function fmtQ(q) { return q.isInt() ? String(q.n) : (q.sign() < 0 ? '-' : '') + `${babs(q.n)}/${q.d}`; }

// ---------------------------------------------------------------- printing an AST
const PREC = { add: 1, sub: 1, neg: 2, mul: 3, div: 3, pow: 4, num: 5, var: 5, paren: 5 };
export function show(node) {
  switch (node.t) {
    case 'num': return node.src && !node.src.includes('/') ? node.src : fmtQ(node.v);
    case 'var': return node.name;
    case 'paren': return `(${show(node.a)})`;
    case 'neg': return '-' + wrap(node.a, 3);
    case 'add': return `${show(node.a)} + ${wrapR(node.b, 1)}`;
    case 'sub': return `${show(node.a)} - ${wrapR(node.b, 2)}`;
    case 'mul': {
      const negNum = node.a.t === 'neg' && node.a.a.t === 'num';
      const A = negNum ? '-' + show(node.a.a) : wrap(node.a, 3), B = wrapR(node.b, 3);
      if (negNum && (node.b.t === 'var' || node.b.t === 'paren')) return A + B;
      const implicitOk = node.b.t === 'var' || node.b.t === 'paren' || node.b.t === 'pow' && node.b.a.t === 'var';
      return implicitOk && node.a.t !== 'neg' ? A + B : `${A}·${B}`;
    }
    case 'div': return `${wrap(node.a, 3)}/${wrapR(node.b, 4)}`;
    case 'pow': return `${wrap(node.a, 5)}^${wrap(node.b, 5)}`;
    case 'eq': return `${show(node.l)} = ${show(node.r)}`;
    default: return '?';
  }
}
function wrap(n, p) { return PREC[n.t] < p ? `(${show(n)})` : show(n); }
function wrapR(n, p) { return PREC[n.t] <= p && n.t !== 'num' && n.t !== 'var' && n.t !== 'paren' && n.t !== 'pow' ? `(${show(n)})` : (n.t === 'num' && n.v.sign() < 0 ? `(${show(n)})` : show(n)); }

export function clone(n) { return JSON.parse(JSON.stringify(n), (k, v) => (v && typeof v === 'object' && 'n' in v && 'd' in v && typeof v.n === 'string' ? new Q(BigInt(v.n), BigInt(v.d)) : v)); }
// JSON for Q
Q.prototype.toJSON = function () { return { n: String(this.n), d: String(this.d) }; };
