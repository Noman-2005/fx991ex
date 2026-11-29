import { roundSig } from './format';
import { MATH_ERR, SYN_ERR, evaluate } from './evaluate';
import * as S from './solvers';

export const STAT_VARS = [
  'x̄', 'Σx', 'Σx²', 'σ²x', 'σx', 's²x', 'sx', 'n', 'min(x)', 'Q₁', 'Med', 'Q₃', 'max(x)',
  'ȳ', 'Σy', 'Σy²', 'σ²y', 'σy', 's²y', 'sy', 'Σxy', 'Σx³', 'Σx²y', 'Σx⁴', 'min(y)', 'max(y)',
  'a', 'b', 'c', 'r',
];

export function expandFreq(rows, hasY, hasFreq) {
  const xs = [];
  const ys = [];
  for (const r of rows) {
    if (!r || r.x === null || r.x === undefined) continue;
    const f = hasFreq ? (r.f ?? 1) : 1;
    if (!Number.isInteger(f) || f < 0 || f > 500) throw MATH_ERR;
    if (f === 0) continue;
    if (hasY && (r.y === null || r.y === undefined)) throw SYN_ERR;
    for (let k = 0; k < f; k++) {
      xs.push(r.x);
      if (hasY) ys.push(r.y);
    }
  }
  if (!xs.length) throw SYN_ERR;
  return { xs, ys };
}

function calc1VarStats(xs) {
  const n = xs.length;
  const s1 = S.stat1(xs);
  const popVar = s1.pop * s1.pop;
  const smpVar = n > 1 ? s1.smp * s1.smp : NaN;
  return {
    'x̄': roundSig(s1.mean, 10),
    'Σx': roundSig(s1.sx, 10),
    'Σx²': roundSig(s1.sx2, 10),
    'σ²x': roundSig(popVar, 10),
    'σx': roundSig(s1.pop, 10),
    's²x': Number.isFinite(smpVar) ? roundSig(smpVar, 10) : NaN,
    'sx': n > 1 ? roundSig(s1.smp, 10) : NaN,
    'n': n,
    'min(x)': roundSig(s1.min, 10),
    'Q₁': roundSig(s1.q1, 10),
    'Med': roundSig(s1.med, 10),
    'Q₃': roundSig(s1.q3, 10),
    'max(x)': roundSig(s1.max, 10),
  };
}

export function computeStatAll(rows, kind, reg, hasFreq) {
  const hasY = kind === '2';
  const { xs, ys } = expandFreq(rows, hasY, hasFreq);
  const v = calc1VarStats(xs);
  if (!hasY) return v;

  const sy1 = S.stat1(ys);
  const n = xs.length;
  v['ȳ'] = roundSig(sy1.mean, 10);
  v['Σy'] = roundSig(sy1.sx, 10);
  v['Σy²'] = roundSig(sy1.sx2, 10);
  v['σ²y'] = roundSig(sy1.pop * sy1.pop, 10);
  v['σy'] = roundSig(sy1.pop, 10);
  v['s²y'] = n > 1 ? roundSig(sy1.smp * sy1.smp, 10) : NaN;
  v['sy'] = n > 1 ? roundSig(sy1.smp, 10) : NaN;
  v['Σxy'] = roundSig(S.sum(xs.map((x, i) => x * ys[i])), 10);
  v['Σx³'] = roundSig(S.sum(xs.map((x) => x ** 3)), 10);
  v['Σx²y'] = roundSig(S.sum(xs.map((x, i) => x * x * ys[i])), 10);
  v['Σx⁴'] = roundSig(S.sum(xs.map((x) => x ** 4)), 10);
  v['min(y)'] = roundSig(sy1.min, 10);
  v['max(y)'] = roundSig(sy1.max, 10);

  const r = S.regress(reg, xs, ys);
  v['a'] = roundSig(r.a, 10);
  v['b'] = roundSig(r.b, 10);
  if (r.c !== undefined) v['c'] = roundSig(r.c, 10);
  if (r.r !== undefined) v['r'] = roundSig(r.r, 10);
  return v;
}

export function evalStatCalc(toks, statVars, ctx) {
  const mapped = toks.map((t) => {
    if (STAT_VARS.includes(t)) {
      const val = statVars[t];
      if (val === undefined || !Number.isFinite(val)) throw MATH_ERR;
      return String(val);
    }
    return t;
  });
  return evaluate(mapped, { ...ctx, complex: false });
}