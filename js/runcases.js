// Runs the diagnosis benchmark (used by the Node tests and by the in-app "Model" tab).
import { checkWork } from './diagnose.js';
import { diagKey } from './messages.js';
import { CASES } from './cases.js';

export function runCases() {
  const rows = [];
  for (const c of CASES) {
    const r = checkWork(c.p, c.l);
    const bad = r.lines.findIndex((x) => x && x.status === 'wrong');
    const key = bad >= 0 ? diagKey(r.lines[bad].diag && r.lines[bad].diag.best) : null;
    let pass;
    if (c.key === undefined) pass = bad < 0 && (!c.outcome || r.outcome === c.outcome);
    else pass = bad === c.at && key === c.key && (!c.outcome || r.outcome === c.outcome);
    rows.push({ problem: c.p, lines: c.l, expect: c.key || 'all correct', got: bad < 0 ? 'all correct' : key, at: bad, outcome: r.outcome, pass });
  }
  const correct = rows.filter((r, i) => CASES[i].key === undefined), wrong = rows.filter((r, i) => CASES[i].key !== undefined);
  return { rows, pass: rows.filter((r) => r.pass).length, n: rows.length,
    falseAlarms: correct.filter((r) => !r.pass).length, nCorrect: correct.length,
    diagnosed: wrong.filter((r) => r.pass).length, nWrong: wrong.length };
}
