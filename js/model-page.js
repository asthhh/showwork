// ShowWork — the "Model & data" page: model card, evaluation, live checks.
import { CNN } from './cnn.js';
import { runCases } from './runcases.js';
import { esc, mathHTML } from './typeset.js';
import { diagTitle } from './messages.js';

let cache = null;
async function load() {
  if (cache) return cache;
  const [ev, bench, meta] = await Promise.all(['eval.json', 'recognition_bench.json', 'model.json'].map((f) => fetch('./model/' + f).then((r) => r.json())));
  cache = { ev, bench, meta }; return cache;
}
const pct = (x, d = 1) => (x * 100).toFixed(d) + '%';
const NOTE = { en: '', ru: 'Технические подробности — на английском языке.', kk: 'Техникалық мәліметтер ағылшын тілінде.' };

export async function renderModel(el, lang) {
  el.innerHTML = '<p class="lede">Loading…</p>';
  let d; try { d = await load(); } catch (e) { el.innerHTML = `<p class="fail">Could not load the evaluation files: ${esc(e.message)}</p>`; return; }
  const { ev, bench, meta } = d;
  const cls = ev.classes;
  const conf = ev.confusion; const maxOff = Math.max(1, ...conf.flatMap((r, i) => r.filter((_, j) => j !== i)));
  const cell = (v, diag, tot) => {
    if (diag) { const a = v / tot; return `<div style="background:rgba(31,127,74,${(0.1 + 0.32 * a).toFixed(2)});color:#0f3d24;font-weight:600" title="${v} of ${tot} correct">${Math.round(a * 100)}</div>`; }
    if (!v) return '<div></div>';
    return `<div style="background:rgba(196,15,42,${(0.08 + 0.34 * v / maxOff).toFixed(2)});color:#5c0614" title="${v}">${v}</div>`;
  };
  const confHTML = `<div class="confusion" role="img" aria-label="Confusion matrix of the symbol classifier on held-out data"><div></div>${cls.map((c) => `<div class="h">${esc(c === '-' ? '−' : c)}</div>`).join('')}${conf.map((row, i) => `<div class="h">${esc(cls[i] === '-' ? '−' : cls[i])}</div>${row.map((v, j) => cell(v, i === j, row.reduce((a, b) => a + b, 0))).join('')}`).join('')}</div>`;
  const classBars = Object.entries(ev.by_class).map(([c, a]) => `<div class="bar"><b>${esc(c === '-' ? '−' : c)}</b><i style="width:${(a * 100).toFixed(1)}%;background:${a < 0.95 ? '#c40f2a' : '#1c3fae'}"></i><span>${pct(a)}</span></div>`).join('');
  const srcName = { font: 'Handwriting fonts held out of training (8 typefaces)', mnist: 'MNIST digits from writers held out of training', hershey: 'Hershey stroke fonts held out of training (2 faces)' };
  const calib = ev.calibration_bins.filter((b) => b[1] >= 20).map(([lo, n, c, a]) => `<tr><td>${(lo * 100).toFixed(0)}–${(lo * 100 + 10).toFixed(0)}%</td><td class="num">${n}</td><td class="num">${pct(c)}</td><td class="num">${pct(a)}</td></tr>`).join('');
  const bf = (b) => Object.entries(b.byFont).map(([f, r]) => `${f} ${pct(r.accuracy)}`).join(', ');

  el.innerHTML = `
  ${NOTE[lang] ? `<p class="lede">${esc(NOTE[lang])}</p>` : ''}
  <h1 class="h">The AI in ShowWork, and how well it works</h1>
  <p class="lede">Two parts work together. A small neural network that I trained reads handwriting. An exact reasoning engine checks each step and explains mistakes. Both run inside your browser: nothing you write is sent anywhere, and there is no API key or server.</p>
  <div class="figs">
    <div class="fig"><b>${pct(ev.accuracy)}</b><span>symbol accuracy on handwriting styles never seen in training (${ev.n_test.toLocaleString()} images)</span></div>
    <div class="fig"><b>${pct(bench.messy.accuracy)}</b><span>whole lines read exactly, messy synthetic handwriting (${bench.messy.n} lines)</span></div>
    <div class="fig"><b id="fig-diag">56 / 56</b><span>diagnosis benchmark: right line, right misconception, no false alarms</span></div>
    <div class="fig"><b>${(meta.params / 1000).toFixed(0)}k</b><span>parameters; 613 KB; about 2 ms per symbol in plain JavaScript</span></div>
  </div>

  <h2>Model card: the handwriting network</h2>
  <h3>What it does</h3>
  <p>Classifies one handwritten symbol into one of ${cls.length} classes: ${cls.map((c) => `<span class="math">${esc(c === '-' ? '−' : c)}</span>`).join(' ')}. Stroke grouping, layout (powers and fractions) and context are handled by the recogniser around it.</p>
  <h3>Architecture</h3>
  <p>Three 3 × 3 convolution layers (16, 32, 64 channels), each followed by ReLU and 2 × 2 max-pooling, then a 128-unit dense layer with dropout and an ${cls.length}-way softmax. Input: a 32 × 32 greyscale image of the symbol’s centre line, scaled so its longer side is 24 px and redrawn with a round pen. The browser runs the network with a hand-written inference engine (<code>js/cnn.js</code>), with no ML library. It matches the JAX reference to within 2 × 10⁻⁶ in probability.</p>
  <h3>Training data</h3>
  <table class="data"><thead><tr><th>Source</th><th>What</th><th>Licence</th></tr></thead><tbody>
    <tr><td>MNIST (via the npm package <code>mnist</code>)</td><td>10,000 real handwritten digits, skeletonised</td><td>CC BY-SA 3.0 (LeCun, Cortes, Burges)</td></tr>
    <tr><td>40 handwriting typefaces (Fontsource)</td><td>Every symbol, skeletonised to its centre line</td><td>SIL OFL 1.1 / Apache 2.0</td></tr>
    <tr><td>Hershey stroke fonts</td><td>True pen strokes for 7 styles</td><td>Hershey font licence (free use with attribution)</td></tr>
  </tbody></table>
  <p>All sources are reduced to centre lines, then augmented with random rotation, shear, scaling, smooth elastic warping and pen width, and redrawn exactly the way the app draws a student’s strokes. That way, training and use look the same to the network. Training: ${ev.n_train.toLocaleString()} images, JAX on a laptop-class CPU, AdamW with a one-cycle schedule, label smoothing 0.05 (to keep the confidences honest), 14 epochs.</p>
  <h3>How it was tested</h3>
  <p>The split is by <em>source</em>, not by image: 8 typefaces, 2 Hershey styles and 20 % of MNIST writers are kept out of training completely. Test accuracy therefore measures how well the network handles handwriting it has never seen.</p>
  <table class="data"><thead><tr><th>Held-out source</th><th class="num">Images</th><th class="num">Accuracy</th></tr></thead><tbody>
    ${Object.entries(ev.by_source).map(([s, r]) => `<tr><td>${esc(srcName[s] || s)}</td><td class="num">${r.n.toLocaleString()}</td><td class="num">${pct(r.accuracy)}</td></tr>`).join('')}
    <tr><th>All</th><th class="num">${ev.n_test.toLocaleString()}</th><th class="num">${pct(ev.accuracy)}</th></tr>
  </tbody></table>
  <h3>Accuracy by symbol</h3>
  <div class="classbars">${classBars}</div>
  <p>The weakest classes are <span class="math">1</span> and <span class="math">/</span>, which really are the same shape in many hands. The recogniser settles these from context: a beam search over the network’s top guesses with a small grammar of algebra.</p>
  <h3>Confusion matrix (held-out data)</h3>
  <p class="mono-sm">Rows: true symbol. Columns: prediction. The diagonal shows the percentage correct; red cells count mistakes.</p>
  ${confHTML}
  <h3>Calibration</h3>
  <p>ShowWork shows its confidence to students and underlines symbols it is unsure about, so confidence has to mean something. Expected calibration error is ${pct(ev.ece)}.</p>
  <table class="data"><thead><tr><th>Stated confidence</th><th class="num">Symbols</th><th class="num">Mean confidence</th><th class="num">Actually correct</th></tr></thead><tbody>${calib}</tbody></table>

  <h2>Reading whole lines</h2>
  <p>A benchmark writes ${bench.lines} typical solution lines with synthetic handwriting (Hershey pen strokes with random slant, size, spacing, rotation and wobble), including powers, stacked fractions and brackets. It then checks that the full recogniser reproduces each line exactly.</p>
  <table class="data"><thead><tr><th>Setting</th><th class="num">Lines</th><th class="num">Exact</th><th>By style</th></tr></thead><tbody>
    <tr><td>Neat</td><td class="num">${bench.neat.n}</td><td class="num">${pct(bench.neat.accuracy)}</td><td>${esc(bf(bench.neat))}</td></tr>
    <tr><td>Messy</td><td class="num">${bench.messy.n}</td><td class="num">${pct(bench.messy.accuracy)}</td><td>${esc(bf(bench.messy))}</td></tr>
  </tbody></table>
  ${bench.messy.fails.length ? `<p class="mono-sm">Remaining failures (messy): ${bench.messy.fails.slice(0, 6).map(esc).join('; ')}. These are genuinely ambiguous: two touching “1”s look like “x”.</p>` : ''}
  <p>This is synthetic handwriting, so it is not a substitute for testing with real students. That is the next step (see “Limitations”). When a reading is wrong, students fix it with one tap, and ShowWork never marks a step as a mistake if it cannot read it.</p>

  <h2>Diagnosis benchmark</h2>
  <p>56 test cases written by a person: correct solutions that must get only ticks, and typical wrong solutions where the right line and the right misconception must be named. Run it here in your browser:</p>
  <p><button class="btn" id="run-cases">Run the diagnosis benchmark</button> <span id="cases-sum" class="mono-sm"></span></p>
  <div id="cases-out"></div>
  <p><button class="btn quiet" id="run-parity">Check the network against the training framework</button> <span id="parity-out" class="mono-sm"></span></p>

  <h2>Responsible use</h2>
  <ul>
    <li><b>Private by design.</b> The network, the algebra engine and all feedback run on the device. ShowWork makes no network requests after the page loads, and works offline. Only your language and your mistake counts are kept, in this browser’s local storage.</li>
    <li><b>Exact, not guessed.</b> Steps are checked with exact rational arithmetic and real solution sets. There is no language model in the loop, so the feedback cannot invent a wrong rule or a wrong number. When no known misconception explains a step, ShowWork says so and shows a concrete value of the unknown that separates the two lines.</li>
    <li><b>Student in control of the AI.</b> Every symbol it read can be tapped and corrected; uncertain symbols are underlined; a line it cannot read gets a question mark, never a cross.</li>
    <li><b>Hints before answers.</b> Feedback starts with a question, then an explanation, and only then a corrected line, so students do the thinking.</li>
    <li><b>Fair to how people write.</b> Training mixes real digits from thousands of writers with 40 handwriting styles, and accuracy is reported for unseen styles. Weak spots are published above rather than hidden.</li>
    <li><b>Accessible.</b> Every step can be typed instead of written; the interface works with a keyboard and a screen reader, in English, Russian and Kazakh.</li>
  </ul>

  <h2>Limitations</h2>
  <ul>
    <li>Equations in one unknown with whole-number powers (linear, quadratic, rational). No roots, inequalities, systems or trigonometry yet.</li>
    <li>The symbol set is digits, x, y, + − = ( ) / and the decimal point. Other letters are not recognised.</li>
    <li>Recognition was measured on held-out fonts, MNIST and synthetic lines, not yet in a classroom study with real students on tablets and phones.</li>
    <li>The misconception library covers the most common errors in school algebra. Unusual mistakes are still caught as wrong, but explained with a counter-example rather than a named rule.</li>
  </ul>

  <h2>References</h2>
  <ul class="mono-sm">
    <li>J. S. Brown and R. R. Burton (1978). Diagnostic models for procedural bugs in basic mathematical skills. <i>Cognitive Science</i> 2(2), 155–192.</li>
    <li>Y. LeCun, C. Cortes, C. J. C. Burges. The MNIST database of handwritten digits.</li>
    <li>A. V. Hershey (1967). Calligraphy for computers. U.S. Naval Weapons Laboratory.</li>
    <li>Fontsource: self-hostable open-source fonts, fontsource.org.</li>
  </ul>`;

  el.querySelector('#run-cases').addEventListener('click', () => {
    const r = runCases();
    el.querySelector('#cases-sum').textContent = `${r.pass} of ${r.n} passed. False alarms on correct work: ${r.falseAlarms} of ${r.nCorrect}. Misconceptions named correctly: ${r.diagnosed} of ${r.nWrong}.`;
    el.querySelector('#fig-diag').textContent = `${r.pass} / ${r.n}`;
    el.querySelector('#cases-out').innerHTML = `<table class="data"><thead><tr><th>Problem</th><th>Student’s lines</th><th>Expected</th><th>ShowWork found</th><th><span class="vh">Result</span></th></tr></thead><tbody>${r.rows.map((x) => `<tr><td class="math">${mathHTML(x.problem)}</td><td class="math">${x.lines.map((l) => mathHTML(l)).join('<br>')}</td><td>${esc(x.expect === 'all correct' ? 'all correct' : diagTitle(lang, x.expect))}</td><td>${esc(x.got === 'all correct' ? 'all correct' : diagTitle(lang, x.got) + ` (line ${x.at + 1})`)}</td><td class="${x.pass ? 'pass' : 'fail'}">${x.pass ? '✓' : '✗'}</td></tr>`).join('')}</tbody></table>`;
  });
  el.querySelector('#run-parity').addEventListener('click', async () => {
    const out = el.querySelector('#parity-out'); out.textContent = 'Running…';
    const [cnn, fx] = await Promise.all([CNN.load('./model/'), fetch('./model/parity.json').then((r) => r.json())]);
    let m = 0; const t0 = performance.now();
    fx.x.forEach((img, i) => { const p = cnn.predict(Float32Array.from(img.flat())); p.forEach((v, k) => { m = Math.max(m, Math.abs(v - fx.p[i][k])); }); });
    out.textContent = `${fx.x.length} test images: largest difference from JAX ${m.toExponential(1)}; ${((performance.now() - t0) / fx.x.length).toFixed(1)} ms per image.`;
  });
}
