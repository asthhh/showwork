// ShowWork — practice problems, including problems generated to target the
// misconception a student just showed.

import { mulberry } from './synth.js';
import { parseLine, solveEq } from './algebra.js';

const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const nz = (r, a, b) => { let v = 0; while (!v) v = ri(r, a, b); return v; };
const sgn = (n) => (n < 0 ? `- ${-n}` : `+ ${n}`);
const coef = (a, v = 'x') => (a === 1 ? v : a === -1 ? `-${v}` : `${a}${v}`);

export const TEMPLATES = {
  two_step: (r) => { const a = ri(r, 2, 9), x = nz(r, -9, 9), b = nz(r, -12, 12); return `${coef(a)} ${sgn(b)} = ${a * x + b}`; },
  one_step_mul: (r) => { const a = ri(r, 2, 9), x = nz(r, -9, 9); return `${coef(a)} = ${a * x}`; },
  brackets: (r) => { const a = ri(r, 2, 6), b = nz(r, -7, 7), c = ri(r, 1, a - 1 || 1), x = nz(r, -8, 8); const d = a * (x + b) - c * x; return `${a}(x ${sgn(b)}) = ${coef(c)} ${sgn(d)}`.replace('+ 0', '').replace(/ = (\S+) \+ 0$/, ' = $1'); },
  neg_bracket: (r) => { const c = ri(r, 5, 15), b = ri(r, 1, 6), x = nz(r, -6, 6); return `${c} - (x + ${b}) = ${c - x - b}`; },
  two_brackets: (r) => { const a = ri(r, 2, 5), b = ri(r, 1, 5), e = ri(r, 1, a - 1 || 1), f = ri(r, 1, 6), x = nz(r, -6, 6); return `${a}(x - ${b}) - ${e}(x + ${f}) = ${a * (x - b) - e * (x + f)}`; },
  both_sides: (r) => { let a = ri(r, 3, 9), c = ri(r, 1, a - 1), x = nz(r, -8, 8), b = nz(r, -10, 10); const d = a * x + b - c * x; return `${coef(a)} ${sgn(b)} = ${coef(c)} ${sgn(d)}`; },
  frac_one: (r) => { const a = ri(r, 2, 6), b = nz(r, -8, 8), x = a * nz(r, -5, 5); return `x/${a} ${sgn(b)} = ${x / a + b}`; },
  frac_two: (r) => { const pairs = [[2, 3], [3, 6], [2, 4], [4, 6], [3, 4], [2, 6]]; const [a, b] = pairs[ri(r, 0, pairs.length - 1)]; const L = (a * b) / gcd(a, b); const x = L * nz(r, 1, 4); return `x/${a} + x/${b} = ${x / a + x / b}`; },
  partial_cancel: (r) => { const a = ri(r, 2, 5), b = a * nz(r, 1, 5), x = nz(r, -6, 6); return `(${a}x + ${b})/${a} = ${x + b / a}`; },
  square_sum: (r) => { const a = nz(r, -6, 6), x = nz(r, -5, 5); return `(x ${sgn(a)})^2 = ${(x + a) ** 2}`; },
  x2c: (r) => { const k = ri(r, 2, 9), a = ri(r, 1, 3); return a === 1 ? `x^2 = ${k * k}` : `${a}x^2 = ${a * k * k}`; },
  x2kx: (r) => { const k = nz(r, -7, 9); return `x^2 = ${coef(k)}`; },
  quadratic: (r) => { let p = nz(r, -7, 7), q = nz(r, -7, 7); if (p === q) q = p + 1 || 2; const b = -(p + q), c = p * q; return `x^2 ${b ? sgn(b) + 'x' : ''} ${sgn(c)} = 0`.replace(/ +/g, ' ').replace('x^2 + 1x', 'x^2 + x').replace('x^2 - 1x', 'x^2 - x'); },
  rational: (r) => { const a = ri(r, 1, 6); return `(x^2 - ${a * a})/(x - ${a}) = ${2 * a}`; },
  exp_xx: (r) => { const k = ri(r, 2, 9); return `x·x = ${k * k}`; },
};
function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }

// which practice exercises a misconception
export const TARGET = {
  sign_transpose: ['both_sides', 'two_step'], distribute_first: ['brackets', 'two_brackets'], distribute_sign: ['two_brackets', 'brackets'],
  negative_bracket: ['neg_bracket', 'two_brackets'], square_of_sum: ['square_sum'], divide_one_term: ['two_step'], multiply_one_term: ['frac_one', 'frac_two'],
  inverse_subtract: ['one_step_mul', 'two_step'], inverse_add: ['one_step_mul', 'two_step'], inverse_flip: ['one_step_mul'], inverse_times: ['one_step_mul'],
  combine_unlike: ['two_step', 'both_sides'], fraction_add: ['frac_two'], partial_cancel: ['partial_cancel'], exp_mul: ['x2c'], exp_xx: ['exp_xx'], exp_powpow: ['x2c'], exp_prodpow: ['x2c'],
  arith_add: ['two_step', 'both_sides'], arith_mul_mul: ['two_step'], arith_mul_div: ['two_step', 'one_step_mul'], factor_expand: ['quadratic'], one_side_mul: ['both_sides'], one_side_add: ['both_sides'],
  simplify_slip: ['brackets', 'two_brackets'], missing_negative_root: ['x2c', 'square_sum'], missing_factor_case: ['quadratic'], divided_by_variable: ['x2kx'], missing_root: ['quadratic'],
  extra_root: ['rational'], excluded_value: ['rational'], unknown: ['two_step', 'brackets'],
};

export function generate(templateId, seed) {
  const r = mulberry(seed);
  for (let tries = 0; tries < 30; tries++) {
    const text = TEMPLATES[templateId](r);
    try { const p = parseLine(text); if (p.kind === 'eq' && solveEq(p.node, 'x').type === 'finite') return text; } catch { /* retry */ }
  }
  return TEMPLATES.two_step(r);
}
export function practiceFor(diagKey, seed) {
  const list = TARGET[diagKey] || TARGET.unknown;
  return generate(list[seed % list.length], seed);
}

// a ladder of levels for free practice
export const LEVELS = [
  { id: 'l1', templates: ['one_step_mul', 'two_step'] },
  { id: 'l2', templates: ['brackets', 'both_sides', 'neg_bracket'] },
  { id: 'l3', templates: ['two_brackets', 'frac_one', 'frac_two', 'partial_cancel'] },
  { id: 'l4', templates: ['x2c', 'quadratic', 'x2kx', 'square_sum'] },
  { id: 'l5', templates: ['rational'] },
];

// worked examples with a typical mistake — the guided tour
export const EXAMPLES = [
  { problem: '3(x - 2) = 2x + 5', lines: ['3x - 2 = 2x + 5', 'x = 7'] },
  { problem: '5x - 3 = 2x + 9', lines: ['5x + 2x = 9 + 3', '7x = 12'] },
  { problem: 'x^2 = 3x', lines: ['x = 3'] },
  { problem: '(x + 3)^2 = 25', lines: ['x^2 + 9 = 25', 'x^2 = 16', 'x = 4', 'x = -4'] },
  { problem: 'x^2 - 5x + 6 = 0', lines: ['(x - 2)(x - 3) = 0', 'x = 2', 'x = 3'] },
  { problem: 'x/2 + 3 = 5', lines: ['x + 3 = 10', 'x = 7'] },
];
