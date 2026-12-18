// End-to-end handwriting benchmark: synthetic lines in Hershey styles -> recognizer -> exact match.
import fs from 'node:fs';
import { CNN } from '../js/cnn.js';
import { Recognizer } from '../js/recognizer.js';
import { HandWriter } from '../js/synth.js';

const root = new URL('..', import.meta.url).pathname;
const meta = JSON.parse(fs.readFileSync(root + 'model/model.json'));
const buf = fs.readFileSync(root + 'model/model.bin');
const cnn = new CNN(meta, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const rec = new Recognizer(cnn);
const hw = new HandWriter(JSON.parse(fs.readFileSync(root + 'data/hershey.json')));

export const LINES = [
  '3(x-2)=2x+5', '3x-6=2x+5', '3x-2x=5+6', 'x=11', '2x+3=11', '2x=8', 'x=4', '5x-3=2x+9', '7x=12', 'x=-1',
  'x^2-5x+6=0', '(x-2)(x-3)=0', 'x=2', 'x=3', 'x^2=9', 'x^2=3x', 'x(x-3)=0', '(x+3)^2=25', 'x^2+9=25', 'x^2=16',
  '5-(x+2)=1', '4x+8=2x', '{x}/{2}+3=5', 'x+3=10', '{x+1}/{2}=3', '-3x+12=6', '4(x-1)-2(x+3)=0', '2x-10=0', 'x=-4', '10=2x',
  '6=2(x+1)', '{6}/{x+1}=2', '0=0', 'x+6=5', '2x^2=18', 'x=7', '3x=18', 'x=6', '12-x=4', '9x=27',
];
const target = (s) => s.replace(/\{([^}]*)\}\/\{([^}]*)\}/g, (_, a, b) => `(${a})/(${b})`).replace(/\^(\d)/g, '^$1');
const canon = (s) => { let t = s.replace(/\s+/g, '').replace(/\*/g, ''); let prev; do { prev = t; t = t.replace(/\((\d+|[a-z])\)/g, '$1'); } while (t !== prev); return t; };

export function run(fonts, seeds, messy = 0) {
  const res = {}; let ok = 0, tot = 0; const fails = [];
  for (const font of fonts) {
    let fo = 0, ft = 0;
    for (const line of LINES) for (const seed of seeds) {
      const strokes = hw.write(line, { font, seed: seed * 7919 + line.length, size: 46, x0: 20, y0: 70, messy });
      const out = rec.recognize(strokes.map((p, i) => ({ id: i, pts: p })), { H: 90, vars: ['x'] });
      const good = canon(out.text) === canon(target(line));
      ft++; tot++; if (good) { fo++; ok++; } else if (fails.length < 25) fails.push(`${font}: ${line} -> ${out.text}`);
    }
    res[font] = { n: ft, accuracy: fo / ft };
  }
  return { byFont: res, accuracy: ok / tot, n: tot, fails };
}

if (process.argv[1] && process.argv[1].endsWith('recognition.bench.mjs')) {
  const t0 = Date.now();
  const r = run(['futural', 'cursive', 'rowmans'], [1, 2, 3, 4, 5]);
  const m = run(['futural', 'cursive', 'rowmans'], [1, 2, 3, 4, 5, 6, 7, 8], 1);
  console.log('neat', JSON.stringify({ acc: r.accuracy, n: r.n, byFont: r.byFont }));
  console.log('messy', JSON.stringify({ acc: m.accuracy, n: m.n, byFont: m.byFont }), m.fails.slice(0, 25));
  fs.writeFileSync(root + 'model/recognition_bench.json', JSON.stringify({ neat: r, messy: m, lines: LINES.length }, null, 1));
  console.log('time', (Date.now() - t0) / 1000, 's');
}
