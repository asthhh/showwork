import test from 'node:test';
import assert from 'node:assert/strict';
import { Q, Poly, parseLine, solveEq, sameSet, toRF } from '../js/algebra.js';
import { checkWork } from '../js/diagnose.js';
import { feedback, MESSAGES, DIAG_KEYS } from '../js/messages.js';
import { runCases } from '../js/runcases.js';
import { generate, TEMPLATES, practiceFor, TARGET } from '../js/problems.js';

test('exact rationals', () => {
  assert.equal(new Q(6n, -4n).toString(), '-3/2');
  assert.equal(Q.parse('0.25').add(Q.parse('1/4')).toString(), '1/2');
});
test('polynomial gcd and division', () => {
  const a = new Poly([-4, 0, 1]), b = new Poly([-2, 1]);
  const [q, r] = a.divmod(b); assert.ok(r.isZero()); assert.equal(q.toString(), 'x + 2');
});
test('parser keeps structure and handles implicit multiplication, powers, ±', () => {
  assert.equal(parseLine('3(x-2)=2x+5').kind, 'eq');
  assert.equal(parseLine('x = ±3').kind, 'or');
  assert.equal(parseLine('x = (-2 ± 6)/2').items.length, 2);
  assert.ok(toRF(parseLine('x²−4').node, 'x').num.eq(new Poly([-4, 0, 1])));
});
test('solution sets are exact, including irrational roots and domains', () => {
  const S = solveEq(parseLine('x^2 - 2 = 0').node); assert.equal(S.quad.length, 1);
  const T = solveEq(parseLine('2x^2 = 4').node); assert.ok(sameSet(S, T));
  const R = solveEq(parseLine('(x^2-4)/(x-2) = 4').node); assert.equal(R.type, 'none'); assert.equal(R.extraneous[0].toString(), '2');
});
test('every diagnosis has text in all three languages', () => {
  for (const lang of ['en', 'ru', 'kk']) for (const k of DIAG_KEYS) {
    const row = MESSAGES[lang].diag[k]; assert.ok(row && row[0] && row[1], `${lang}:${k}`);
  }
  for (const lang of ['en', 'ru', 'kk']) assert.deepEqual(Object.keys(MESSAGES[lang].valid).sort(), Object.keys(MESSAGES.en.valid).sort());
});
test('diagnosis benchmark: no false alarms, every misconception named', () => {
  const r = runCases();
  const failed = r.rows.filter((x) => !x.pass);
  assert.equal(failed.length, 0, JSON.stringify(failed, null, 1));
});
test('feedback fills every placeholder', () => {
  const r = checkWork('3(x - 2) = 2x + 5', ['3x - 2 = 2x + 5']);
  for (const lang of ['en', 'ru', 'kk']) { const f = feedback(lang, r.lines[0].diag, 'x'); assert.ok(!/\{\w+\}/.test(f.nudge + f.explain), f.nudge + f.explain); assert.ok(f.fix); }
});
test('generated practice problems are solvable, for every template and target', () => {
  for (const t of Object.keys(TEMPLATES)) for (let s = 1; s < 40; s++) {
    const p = generate(t, s); const S = solveEq(parseLine(p).node); assert.equal(S.type, 'finite', `${t} ${p}`);
  }
  for (const k of Object.keys(TARGET)) assert.ok(practiceFor(k, 3));
});
test('a correct solution of every generated problem is accepted', () => {
  for (const t of ['two_step', 'both_sides', 'brackets', 'quadratic', 'x2c']) for (let s = 1; s < 25; s++) {
    const p = generate(t, s); const S = solveEq(parseLine(p).node);
    const ans = S.rational.map((q) => `x = ${q}`).join(' or ');
    if (!ans) continue;
    const r = checkWork(p, [ans]); assert.equal(r.outcome, 'solved', `${p} -> ${ans}`);
  }
});

test('handwriting pipeline reads synthetic lines (one seed, three styles)', async () => {
  const { run } = await import('./recognition.bench.mjs');
  const r = run(['futural', 'cursive', 'rowmans'], [1]);
  assert.ok(r.accuracy >= 0.97, JSON.stringify(r.fails));
});
test('JavaScript network matches the JAX reference', async () => {
  const fs = await import('node:fs'); const { CNN } = await import('../js/cnn.js');
  const root = new URL('..', import.meta.url).pathname;
  const b = fs.readFileSync(root + 'model/model.bin');
  const cnn = new CNN(JSON.parse(fs.readFileSync(root + 'model/model.json')), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const fx = JSON.parse(fs.readFileSync(root + 'model/parity.json')); let m = 0;
  fx.x.forEach((img, i) => cnn.predict(Float32Array.from(img.flat())).forEach((v, k) => { m = Math.max(m, Math.abs(v - fx.p[i][k])); }));
  assert.ok(m < 1e-4, String(m));
});
