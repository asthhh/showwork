// ShowWork — synthetic handwriting from Hershey single-stroke fonts.
// Used by the automated recognition benchmark and by the demo "auto-write".
// Input syntax: ordinary math text; "^2" or "^(…)" for powers, "{a}/{b}" for a
// stacked fraction.

export function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (r) => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

// parse into items: {ch} | {sup:[items]} | {frac:{num,den}}
function parse(s) {
  let i = 0;
  function seq(stop) {
    const out = [];
    while (i < s.length && !stop.includes(s[i])) {
      const c = s[i];
      if (c === ' ') { i++; continue; }
      if (c === '^') {
        i++;
        if (s[i] === '(') { i++; const inner = seq(')'); i++; out.push({ sup: inner }); }
        else { out.push({ sup: [{ ch: s[i] }] }); i++; }
        continue;
      }
      if (c === '{') { i++; const num = seq('}'); i++; if (s[i] === '/') i++; if (s[i] === '{') i++; const den = seq('}'); i++; out.push({ frac: { num, den } }); continue; }
      out.push({ ch: c === '*' ? '·' : c }); i++;
    }
    return out;
  }
  return seq([]);
}

export class HandWriter {
  constructor(fonts) { this.fonts = fonts; this.meta = {}; for (const f in fonts) { const ys = fonts[f]['0'].flat().map((p) => p[1]); this.meta[f] = { base: Math.max(...ys), top: Math.min(...ys) }; } }

  glyph(font, ch, rnd, st) {
    if (ch === '·') return { strokes: [[[0, -0.38], [0.02, -0.38]]], w: 0.08 };
    const g = this.fonts[font][ch]; const m = this.meta[font]; const H = m.base - m.top;
    let xs = g.flat().map((p) => p[0]); const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const sx = ch === '-' ? 1.5 : ch === '=' ? 1.15 : 1;
    const m2 = st.messy || 0;
    const shear = st.slant + gauss(rnd) * (0.04 + 0.08 * m2), sc = 1 + gauss(rnd) * (0.05 + 0.1 * m2), dy = gauss(rnd) * (0.02 + 0.05 * m2);
    const rot = gauss(rnd) * 0.08 * m2, cr = Math.cos(rot), sr = Math.sin(rot);
    const strokes = g.map((s) => s.map(([x, y]) => {
      let u = ((x - x0) * sx) / H, v = (y - m.base) / H;   // baseline at v = 0, top at v = -1
      u = u * sc - v * shear; v = v * sc + dy;
      return [u * cr - v * sr, u * sr + v * cr];
    }));
    // smooth wobble along each stroke
    const out = strokes.map((s) => { const ph = rnd() * 6.28, a = (0.012 + rnd() * 0.01) * (1 + 1.5 * m2); return s.map(([u, v], k) => [u + a * Math.sin(ph + k * 0.7), v + a * Math.cos(ph * 1.3 + k * 0.6)]); });
    let w = ((x1 - x0) * sx) / H * sc; if (w < 0.08) w = 0.08;
    return { strokes: out, w };
  }

  // returns strokes (each [[x,y],...]) in px with the baseline at y = 0, cap height = size
  layout(items, font, rnd, st, size) {
    const strokes = []; let x = 0; let top = -size, bottom = 0;
    for (const it of items) {
      if (it.ch) {
        const g = this.glyph(font, it.ch, rnd, st);
        for (const s of g.strokes) strokes.push(s.map(([u, v]) => [x + u * size, v * size]));
        x += g.w * size + size * Math.max(0.02, st.gap + gauss(rnd) * (0.04 + 0.05 * (st.messy || 0)));
      } else if (it.sup) {
        const r = this.layout(it.sup, font, rnd, st, size * 0.6);
        const lift = size * 0.62;
        for (const s of r.strokes) strokes.push(s.map(([a, b]) => [x - size * 0.05 + a, b - lift]));
        x += r.width + size * st.gap;
        top = Math.min(top, -lift - size * 0.6);
      } else if (it.frac) {
        const n = this.layout(it.frac.num, font, rnd, st, size * 0.8), d = this.layout(it.frac.den, font, rnd, st, size * 0.8);
        const W = Math.max(n.width, d.width) + size * 0.3; const barY = -size * 0.45;
        const nx = x + (W - n.width) / 2, dx = x + (W - d.width) / 2;
        for (const s of n.strokes) strokes.push(s.map(([a, b]) => [nx + a, b + barY - size * 0.18]));
        strokes.push([[x, barY + gauss(rnd) * 1], [x + W * 0.5, barY + gauss(rnd) * 1.5], [x + W, barY + gauss(rnd) * 1]]);
        for (const s of d.strokes) strokes.push(s.map(([a, b]) => [dx + a, b + barY + size * 0.18 + size * 0.8]));
        x += W + size * st.gap;
      }
    }
    return { strokes, width: x - size * st.gap, top, bottom };
  }

  // write text with its baseline at (x0, y0); size = cap height in px
  write(text, { font = 'futural', seed = 1, size = 40, x0 = 0, y0 = 0, messy = 0 } = {}) {
    const rnd = mulberry(seed);
    const st = { slant: 0.12 + gauss(rnd) * (0.06 + 0.08 * messy), gap: messy ? 0.08 + rnd() * 0.12 : 0.2 + rnd() * 0.08, messy };
    const r = this.layout(parse(text), font, rnd, st, size);
    return r.strokes.map((s) => s.map(([x, y]) => [x0 + x, y0 + y]));
  }
}
