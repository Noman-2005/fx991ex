import { roundSig } from './format';
import { MATH_ERR, SYN_ERR, evaluate } from './evaluate';

export const COLS = ['A', 'B', 'C', 'D', 'E'];
export const MAX_ROWS = 45;

export const cellKey = (r, c) => `${COLS[c]}${r + 1}`;

export function parseCellRef(ref) {
  const m = /^([A-E])([1-9]|[1-3][0-9]|4[0-5])$/.exec(ref.trim());
  if (!m) return null;
  return { c: COLS.indexOf(m[1]), r: Number(m[2]) - 1 };
}

export function parseRange(str) {
  const parts = str.split(':');
  if (parts.length !== 2) return null;
  const a = parseCellRef(parts[0]);
  const b = parseCellRef(parts[1]);
  if (!a || !b) return null;
  return {
    r1: Math.min(a.r, b.r),
    r2: Math.max(a.r, b.r),
    c1: Math.min(a.c, b.c),
    c2: Math.max(a.c, b.c),
  };
}

export function shiftFormula(toks, dr, dc) {
  return toks.map((t) => {
    const ref = parseCellRef(t);
    if (!ref) return t;
    const nr = ref.r + dr;
    const nc = ref.c + dc;
    if (nr < 0 || nr >= MAX_ROWS || nc < 0 || nc >= COLS.length) return t;
    return cellKey(nr, nc);
  });
}

// টোকেন লিস্টের ভেতরে আলাদা আলাদা অক্ষর হিসেবে থাকা সেল রেফারেন্স (যেমন ['A', '1']) একত্রিত করে ['A1'] বানায়
export function normalizeSheetTokens(toks) {
  const out = [];
  let i = 0;
  while (i < toks.length) {
    const t = toks[i];
    if (COLS.includes(t) && i + 1 < toks.length && /^[1-9]$/.test(toks[i + 1])) {
      let num = toks[i + 1];
      let step = 2;
      if (i + 2 < toks.length && /^[0-9]$/.test(toks[i + 2]) && Number(num + toks[i + 2]) <= MAX_ROWS) {
        num += toks[i + 2];
        step = 3;
      }
      out.push(`${t}${num}`);
      i += step;
      continue;
    }
    out.push(t);
    i++;
  }
  return out;
}

export function recalcSheet(cells, ctx) {
  const next = {};
  for (const [k, cell] of Object.entries(cells)) {
    next[k] = { ...cell };
  }
  const visiting = new Set();

  const evalKey = (key) => {
    const cell = next[key];
    if (!cell || (!cell.raw && !cell.formula)) return 0;
    if (!cell.formula) {
      if (typeof cell.val === 'number') return cell.val;
      const v = evaluate(cell.raw, { ...ctx, complex: false });
      if (typeof v !== 'number' || !Number.isFinite(v)) throw MATH_ERR;
      cell.val = roundSig(v, 12);
      cell.err = '';
      return cell.val;
    }
    if (visiting.has(key)) throw MATH_ERR;
    visiting.add(key);

    try {
      const fToks = normalizeSheetTokens(cell.formula);
      const resolved = [];
      for (let i = 0; i < fToks.length; i++) {
        const t = fToks[i];
        if (['Sum(', 'Mean(', 'Min(', 'Max('].includes(t)) {
          const fn = t.slice(0, -1);
          let j = i + 1;
          const inner = [];
          while (j < fToks.length && fToks[j] !== ')') {
            inner.push(fToks[j]);
            j++;
          }
          if (fToks[j] !== ')') throw SYN_ERR;
          const rng = parseRange(inner.join(''));
          if (!rng) throw SYN_ERR;
          const vals = [];
          for (let r = rng.r1; r <= rng.r2; r++) {
            for (let c = rng.c1; c <= rng.c2; c++) {
              vals.push(evalKey(cellKey(r, c)));
            }
          }
          if (!vals.length) throw MATH_ERR;
          let agg = 0;
          if (fn === 'Sum') agg = vals.reduce((a, b) => a + b, 0);
          else if (fn === 'Mean') agg = vals.reduce((a, b) => a + b, 0) / vals.length;
          else if (fn === 'Min') agg = Math.min(...vals);
          else if (fn === 'Max') agg = Math.max(...vals);
          resolved.push(String(roundSig(agg, 12)));
          i = j;
          continue;
        }
        const ref = parseCellRef(t);
        if (ref) {
          resolved.push(String(evalKey(t)));
          continue;
        }
        resolved.push(t);
      }
      const v = evaluate(resolved, { ...ctx, complex: false });
      if (typeof v !== 'number' || !Number.isFinite(v)) throw MATH_ERR;
      cell.val = roundSig(v, 12);
      cell.err = '';
      visiting.delete(key);
      return cell.val;
    } catch (e) {
      visiting.delete(key);
      cell.err = typeof e === 'string' ? e : SYN_ERR;
      cell.val = null;
      throw cell.err;
    }
  };

  for (const k of Object.keys(next)) {
    try {
      evalKey(k);
    } catch {}
  }
  return next;
}