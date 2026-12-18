# ShowWork

**Write your algebra working by hand. ShowWork reads it with an on-device neural network, checks every step exactly, and names the misconception behind a mistake. It works in English, Russian and Kazakh.**

**Live demo:** https://asthhh.github.io/showwork/. Press **Watch an example** to see it work without writing anything.

![ShowWork finds the line with the mistake and names it](docs/screenshots/1-finds-the-mistake.png)

## The problem

A student who gets an equation wrong usually learns only *that* the answer is wrong, not *where* or *why*. Teachers know the classic mistakes: a sign that doesn't flip when a term moves across "=", a bracket expanded to its first term only, a root lost by dividing by x. Finding them takes one-to-one attention, though, and a class of 30 rarely gets it. Answer checkers and photo-solvers show the right answer, which skips the thinking. Chatbots explain fluently but can grade a correct step as wrong, or invent a rule.

## What ShowWork does

1. **The student writes each step on its own line** of a squared exercise book with a mouse, finger or stylus. They can also type the steps.
2. **A neural network I trained reads the handwriting** in the browser: digits, x, y, + − = ( ) /, powers and stacked fractions.
3. **Every step is checked exactly** against the line before it, using exact rational arithmetic and real solution sets. Correct steps get a green tick and a description of the move ("Subtracted 3 from both sides").
4. **At the first wrong step, ShowWork circles it in red and names the misconception.** It searches a library of known student "bugs": it rewrites the previous line the way a student with each misconception would. If a rewrite reproduces the student's line, it has found *why* the line is wrong.
5. **Hints come in three levels.** First a question, then an explanation, then a corrected line that keeps the student's own form. When no known bug fits, ShowWork shows a concrete value of x that tells the two lines apart.
6. **Practice targets the mistake.** "Practise this mistake" generates a new problem that exercises exactly that misconception. A session profile collects mistakes and can be copied for a teacher.

| Hints, then a corrected line | A lost solution | Solved by cases |
|---|---|---|
| ![](docs/screenshots/2-hints.png) | ![](docs/screenshots/3-lost-solution.png) | ![](docs/screenshots/4-solved.png) |

### Misconceptions it can name (31 diagnoses)

Sign error when moving a term · bracket expanded to the first term only · sign slip when expanding · minus in front of a bracket · (a + b)² = a² + b² · dividing or multiplying only one term · wrong inverse operation (subtracting, adding, dividing upside down or multiplying instead of dividing) · combining unlike terms · adding fractions top-plus-top · cancelling part of a fraction · xᵃ·xᵇ = xᵃᵇ · x·x = 2x · power of a power · (2x)² = 2x² · arithmetic slip (with the expected value) · factors that don't multiply back · changing only one side · slip while simplifying · lost negative root · missing case of the zero-product rule · dividing by an expression that can be zero (lost root) · extra solution · a value that makes a denominator zero.

Steps that follow correctly from an earlier mistake get a grey tick, the way a teacher marks "error carried forward".

## The AI, in detail

### 1. A handwriting network trained from scratch

- **Model:** a CNN with 3 × (conv 3×3 + ReLU + max-pool), a 128-unit dense layer and 18 classes. It has 156,818 parameters and weighs 613 KB.
- **Inference:** a hand-written engine in plain JavaScript (`js/cnn.js`), with no ML library. It takes about 2 ms per symbol and matches JAX to 2 × 10⁻⁶.
- **Data:** 10,000 real handwritten MNIST digits, 40 handwriting typefaces and Hershey pen-stroke fonts. Every source is reduced to its centre line, augmented (rotation, shear, scaling, elastic warp, pen width) and redrawn exactly the way the app draws a student's strokes.
- **Training:** 165,948 images, JAX on a CPU, AdamW with a one-cycle schedule and label smoothing for calibrated confidence. See [`training/`](training/) to reproduce it.
- **Held-out test, split by source:** 8 typefaces, 2 Hershey styles and 20 % of MNIST writers were never seen in training.

| Held-out source | Images | Accuracy |
|---|---:|---:|
| Handwriting typefaces | 4,160 | 98.5 % |
| Hershey pen strokes | 2,080 | 99.2 % |
| MNIST writers | 2,004 | 96.1 % |
| **All** | **8,244** | **98.1 %** |

Expected calibration error is 5.0 %.

### 2. A recogniser around the network

- **Segmentation by recognition:** dynamic programming over the writing order tries every way of grouping strokes into symbols. Each group is scored by the network, by the geometry and by a prior on how many strokes people use for each symbol (a "+" has two, a "2" has one).
- **2-D layout:** it finds fraction bars that have symbols above and below them, and superscripts measured from the line's own baseline and cap height.
- **Context decoding:** a beam search over the network's top guesses and over alternative segmentations ("x" or ")(", "x" or "11"). It uses a small grammar of school algebra and the problem's own letter, so ambiguous shapes are read the way that makes sense.
- **End-to-end benchmark:** 40 typical solution lines in synthetic handwriting, checked for an exact match of the whole line. Neat writing: **100 %** (600 lines). Messy writing with random slant, size, spacing, rotation and wobble: **99.2 %** (960 lines).

### 3. An exact reasoning engine

- **Exact algebra:** BigInt rationals, polynomials and rational functions. Real solution sets are exact for rational and quadratic-irrational roots, with domains, so a correct step is never marked wrong.
- **Misconception search:** a bug library after Brown & Burton's BUGGY model (1978). Each rule rewrites the previous line the way a student with that misconception would. A match is "exact" when it reproduces the student's sides, or "equivalent" when the student also made a valid move.
- **Diagnosis benchmark:** 56 cases written by a person, 18 of them correct solutions. Result: **56/56**, with no false alarms and the right line and misconception every time. Run it on the *Model & data* page or with `node --test`.

| X-ray of what the network sees | How it reads a line | Model card |
|---|---|---|
| ![](docs/screenshots/5-xray.png) | ![](docs/screenshots/8-how-it-reads.png) | ![](docs/screenshots/9-model-card.png) |

## Responsible AI

- **Private by design.** Everything runs on the device. ShowWork sends no network requests after the page loads, needs no API key or account, and works offline. Only the language and the mistake counts are kept, in local storage.
- **Exact rather than generative.** There is no language model in the feedback loop, so ShowWork cannot invent a rule or a number.
- **The student stays in control of the AI.** Any symbol it read can be tapped and corrected (top guesses with confidences). Uncertain symbols are underlined, and a line it cannot read gets "?", never a cross.
- **Hints before answers,** so the student does the thinking.
- **Transparent.** The *How it reads* page shows each stage for any line: stroke groups, the 32 × 32 images the network sees, its probabilities, the decoder's corrections, the solution sets compared and the rule that matched. The *Model & data* page publishes accuracy by class, the confusion matrix and calibration.
- **Accessible.** It has a typing mode for every step, keyboard and screen-reader support, and 0 axe-core violations on every page at desktop and phone sizes. The interface is available in English, Russian and Kazakh.

| Correcting a symbol | Russian | Typing mode | Phone |
|---|---|---|---|
| ![](docs/screenshots/6-correct-a-symbol.png) | ![](docs/screenshots/7-russian.png) | ![](docs/screenshots/10-typing-mode.png) | ![](docs/screenshots/11-phone.png) |

## Limitations

- **Scope:** equations in one unknown with whole-number powers (linear, quadratic, rational). Roots, inequalities and systems are not supported yet.
- **Symbols:** digits, x, y, + − = ( ) / and the decimal point.
- **Testing:** recognition has been measured on held-out fonts, MNIST writers and synthetic lines, but not yet in a classroom study with students on tablets and phones. That study is the next step.
- **Unusual mistakes** are still caught, but they are explained with a counter-example rather than a named rule.

## Run it locally

It is a static site with no build step:

```bash
python3 -m http.server 8000     # then open http://localhost:8000
node --test                     # 11 tests: algebra, diagnosis benchmark, practice generator, recognition, JS/JAX parity
node tests/recognition.bench.mjs  # full end-to-end handwriting benchmark
```

## Project structure

```
index.html, css/styles.css      interface (squared exercise book, teacher's pens)
js/cnn.js                       neural network inference + rasteriser (matches training)
js/recognizer.js                segmentation, layout, context decoding
js/algebra.js                   exact rationals, polynomials, parser, solution sets
js/diagnose.js                  step checker + misconception library
js/messages.js, js/i18n.js      feedback and interface in EN / RU / KK
js/problems.js                  practice problems and targeted practice
js/synth.js                     synthetic handwriting (demo and benchmark)
js/app.js, js/model-page.js     application and model card page
js/cases.js, js/runcases.js     diagnosis benchmark
model/                          trained weights and evaluation results
training/                       data generation and training scripts (JAX)
tests/                          Node tests and the recognition benchmark
```

## Credits and licences

Code: MIT, © 2026 Asadulla Yarulin. The licences for the data and assets are:

- **MNIST:** CC BY-SA 3.0 (LeCun, Cortes and Burges), via the npm package `mnist`.
- **Handwriting typefaces:** from Fontsource, under the SIL OFL or Apache 2.0.
- **Hershey fonts:** see `data/HERSHEY-NOTICE.txt`.
- **Interface fonts:** Golos Text, STIX Two Text and Caveat, all under the SIL OFL.

**AI disclosure:** I used Claude (Anthropic) as an AI coding assistant while building ShowWork. I reviewed and tested the code and can explain the model, the recogniser and the algebra engine. The demo video's voice-over was generated with Kokoro text-to-speech. The app itself uses no external AI service: its network was trained for this project and runs in the browser.
