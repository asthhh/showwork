# ShowWork: AI That Finds Why an Algebra Step Went Wrong

## Inspiration

When a student gets an equation wrong, the most useful thing to know is not the right answer. It is **which step went wrong, and what misunderstanding caused it**. Algebra mistakes are rarely random. Research on "procedural bugs" (Brown & Burton, 1978) found that they come from a small set of systematic misconceptions, such as a sign that doesn't flip when a term crosses "=", a bracket multiplied out to its first term only, or (a + b)² taken as a² + b². Research on feedback (Hattie & Timperley, 2007) shows that feedback about the *process* helps learning far more than "right/wrong".

That kind of feedback needs a teacher reading every line of every student's work, which a class of 25–30 rarely gets. I'm a student in Kazakhstan, where classes are large, many schools have weak internet, and students learn in Kazakh or Russian, languages most education tools ignore.

The AI tools students use today don't fill this gap:

| Tool students use | What it tells a student who made a mistake |
|---|---|
| Answer checker | "Wrong." The student guesses why. |
| Photo-solver | A full worked solution. The student copies it and skips the thinking. |
| Chatbot | A fluent explanation, but it can mark a correct step wrong or invent a rule. It needs internet and sends a child's work to a server. |
| **ShowWork** | **The exact line that went wrong, the misconception behind it, and hints that start with a question.** Exact, offline and private. |

## What it does

ShowWork is a squared exercise book in the browser.
1. **The student writes each step by hand** (finger, stylus or mouse), one step per line, or types it.
2. **A neural network reads the handwriting on the device**: digits, x, y, + − = ( ) /, powers and stacked fractions.
3. **Every step is checked exactly** against the line before it. Correct steps get a green tick and the name of the move ("Subtracted 3 from both sides"). A step that correctly follows an earlier mistake gets a grey tick ("error carried forward"), the way a fair teacher marks.
4. **At the first wrong step, ShowWork circles it in red and names the misconception.** It knows 31 of them.
5. **Hints come in three levels:** a question, then an explanation, and only then a corrected line in the student's own form. When no known misconception fits, it shows a value of x that tells the two lines apart.
6. **"Practise this mistake"** creates a new problem that targets exactly that misconception. A session profile summarises mistakes for a teacher.
7. **English, Russian and Kazakh**, offline, with no account and no data leaving the device.

## How I built it

**AI component 1: handwriting recognition, trained for this project.**
- **Network:** a convolutional network with 156,818 parameters (613 KB), trained with JAX.
- **Training data:** 10,000 real MNIST digits, 40 handwriting typefaces and pen-stroke (Hershey) fonts, all redrawn exactly the way the app draws ink.
- **Runtime:** a small inference engine in plain JavaScript, so it runs in any browser with no API and no server. Its outputs match the training model to 2·10⁻⁶.

**AI component 2: a recogniser that reasons about structure.**
- **Segmentation by recognition:** dynamic programming tries every way of grouping strokes into symbols and keeps the most likely one.
- **2-D layout analysis:** finds fraction bars and superscripts.
- **Grammar-aware beam search:** uses the rules of algebra to settle ambiguous shapes, such as "x" versus ")(".

**AI component 3: a symbolic tutor.**
- **Exact algebra:** an engine with exact rational arithmetic compares steps as solution sets, including excluded values and lost roots. A correct step is never marked wrong.
- **Misconception library (31 rules):** each rule rewrites the previous line the way a student with that misconception would. If the rewrite reproduces the student's line, the cause is found. This is the "BUGGY" model from intelligent-tutoring research, applied to handwriting.

The whole app is a static site (HTML, CSS, JavaScript modules) with 11 automated tests and 0 axe-core accessibility violations.

## Evaluation

| What was measured | Result |
|---|---|
| Symbol accuracy on handwriting styles **never seen in training** (8,244 images, split by source) | **98.1%**, calibration error 5% |
| Whole lines read exactly (synthetic handwriting) | **100%** of 600 neat lines, **99.2%** of 960 messy lines |
| Diagnosis benchmark: 18 correct solutions + 38 typical mistakes | **56/56**: right line, right misconception, **0 false alarms** on correct work |
| Same benchmark with an answer-only checker (baseline) | can only mark the final answer; names **0** misconceptions and finds **0** wrong lines |

Every benchmark can be rerun in the app ("Model & data" tab).

**Honest limits:** recognition has been tested on held-out fonts, real MNIST digits and synthetic lines, not yet on real students writing on tablets. Learning gains have not been measured yet.

## Responsible AI

- **Privacy by design:** everything runs on the device; no account, no server, no data collection.
- **Exactness where it matters:** the AI reads, but judging is done by exact mathematics. That's why there are no "hallucinated" mistakes.
- **Transparency:** "How it reads" shows every stage of recognition for any line. "Model & data" publishes accuracy, the confusion matrix and the limitations.
- **Students stay in control:** every symbol can be corrected with one tap, unreadable lines are never marked wrong, and hints start with a question rather than an answer.
- **Inclusion:** Kazakh and Russian as well as English; it works offline on cheap phones; keyboard and screen-reader support.

## Challenges I ran into

- **Reading math is harder than reading digits:** "x" and ")(" look alike, "+" can split into "−" and "1", a fraction bar can merge with the numerator. Solving these took segmentation by recognition, a stroke-count prior and a grammar-aware decoder.
- **Never marking a correct step wrong.** Floating-point checks fail on fractions and lost roots, so I wrote exact rational arithmetic and solution-set comparison.
- **Making the training data match the app,** by rasterising every training symbol exactly the way the app draws ink.

## Accomplishments that I'm proud of

- A handwriting network trained from scratch that reaches 98.1% on unseen styles and runs in 613 KB with no internet.
- 56/56 on the diagnosis benchmark with zero false alarms.
- Full support for Kazakh, a language almost no math tool supports.

## What I learned

The most useful AI for learning doesn't give the answer. It finds the student's own reasoning and shows exactly where it went off track.

## What's next

1. **Pilot study:** 4 weeks with two grade 8–9 classes in Kazakhstan (with consent). ShowWork against an answer-only checker. Outcomes: repeated misconceptions, pre- and post-test scores, real-world recognition accuracy.
2. **Fine-tune the network** on consented real handwriting from the pilot.
3. **More algebra:** roots, inequalities and systems of equations.
4. **A teacher view** showing which misconceptions a whole class shares.

## Credits and disclosures

- **Author:** Asadulla Yarulin (solo), built in December 2026.
- **Data:** MNIST (CC BY-SA 3.0); handwriting typefaces from Fontsource (SIL OFL / Apache 2.0); Hershey fonts.
- **Demo video voice:** Kokoro text-to-speech.
- **Code:** MIT licence.
