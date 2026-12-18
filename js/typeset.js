// ShowWork — small math typesetter (HTML): fractions, powers, italic letters.
import { parseLine, Q } from './algebra.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const numStr = (n) => (n.src && !n.src.includes('/') ? n.src : n.v.d === 1n ? String(n.v.n) : `${n.v.n}/${n.v.d}`);
const op = (c) => `<span class="op">${c}</span>`;

function node(n) {
  switch (n.t) {
    case 'num': return `<span class="mn">${esc(numStr(n)).replace('-', '−')}</span>`;
    case 'var': return `<i class="mi">${esc(n.name)}</i>`;
    case 'paren': return `<span class="mo">(</span>${node(n.a)}<span class="mo">)</span>`;
    case 'neg': return `<span class="mo">−</span>${node(n.a)}`;
    case 'add': return node(n.a) + op('+') + node(n.b);
    case 'sub': return node(n.a) + op('−') + node(n.b);
    case 'mul': {
      const implicit = n.implicit || n.b.t === 'var' || n.b.t === 'paren' || (n.b.t === 'pow' && n.b.a.t !== 'num');
      return node(n.a) + (implicit ? '' : '<span class="mo dot">·</span>') + node(n.b);
    }
    case 'div': {
      const un = (x) => (x.t === 'paren' ? x.a : x);
      return `<span class="frac"><span class="fnum">${node(un(n.a))}</span><span class="fden">${node(un(n.b))}</span></span>`;
    }
    case 'pow': { const e = n.b.t === 'paren' ? n.b.a : n.b; return `${node(n.a)}<sup>${node(e)}</sup>`; }
    case 'eq': return node(n.l) + op('=') + node(n.r);
    default: return '';
  }
}

export function mathHTML(text, orWord = 'or') {
  try {
    const p = parseLine(text);
    if (p.kind === 'expr') return node(p.node);
    if (p.kind === 'eq') return node(p.node);
    return p.items.map(node).join(`<span class="or">${esc(orWord)}</span>`);
  } catch {
    return `<span class="raw">${esc(text)}</span>`;
  }
}

// recognised ink -> HTML with one button per symbol (for corrections)
export function inkHTML(tree, chosen) {
  const sym = (s) => {
    if (chosen.has(s.key)) return btn(s.key, chosen.get(s.key));
    if (s.split && chosen.has(s.split.a.key)) return btn(s.split.a.key, chosen.get(s.split.a.key)) + btn(s.split.b.key, chosen.get(s.split.b.key));
    return btn(s.key, { c: s.top, p: 0 });
  };
  const btn = (key, ch) => {
    const c = ch.c === '-' ? '−' : ch.c === '·' ? '·' : ch.c;
    const cls = /[a-z]/.test(c) ? 'mi' : /[0-9.]/.test(c) ? 'mn' : 'mo';
    const low = !ch.forced && ch.p < 0.6;
    return `<button type="button" class="sym ${cls}${low ? ' low' : ''}${ch.changed ? ' ctx' : ''}" data-key="${esc(key)}" aria-label="${esc(c)}${low ? ' (unsure)' : ''}">${esc(c)}</button>`;
  };
  const seq = (items) => items.map((it) => {
    if (it.kind === 'sym') return sym(it.s);
    if (it.kind === 'frac') return `<span class="frac"><span class="fnum">${seq(it.num)}</span><span class="fden">${seq(it.den)}</span></span>`;
    if (it.kind === 'sup') return `<sup>${seq(it.items)}</sup>`;
    return '';
  }).join('');
  return seq(tree);
}
export { esc };
