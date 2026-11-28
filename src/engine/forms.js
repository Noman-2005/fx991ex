import { evaluate, MATH_ERR, SYN_ERR } from './evaluate';
import { fmtReal, fmtValue, numToks } from './format';
import * as S from './solvers';

const fld = (l, v = '') => ({ l, v: v === '' ? [] : [...String(v)] });
const L5 = 'abcde';

const ctxOf = (s, o = {}) => ({
  angle: s.st.angle, ans: s.ans, preAns: s.preAns, vars: s.vars, complex: false, ...o,
});
const val = (f, s, d = 0) => (f.v.length ? evaluate(f.v, ctxOf(s)) : d);

// Comma separated list field -> numbers
const list = (f, s) => {
  const out = [];
  let cur = [];
  let depth = 0;
  for (const t of f.v) {
    if (t.endsWith('(')) depth++;
    else if (t === ')') depth--;
    if (t === ',' && depth === 0) {
      out.push(cur);
      cur = [];
    } else cur.push(t);
  }
  out.push(cur);
  return out.filter((c) => c.length).map((c) => evaluate(c, ctxOf(s)));
};

const DIST_TITLES = {
  normPD: 'Normal PD', normCD: 'Normal CD', invN: 'Inverse Normal',
  binPD: 'Binomial PD', binCD: 'Binomial CD', poiPD: 'Poisson PD', poiCD: 'Poisson CD',
};

// Builds { title, fields } for a form id
export function buildForm(id, p, s) {
  switch (id) {
    case 'sim': {
      const f = [];
      for (let r = 1; r <= p.n; r++) for (let j = 0; j <= p.n; j++) f.push(fld(`${L5[j]}${r}`));
      return { title: `${p.n} unknowns`, fields: f };
    }
    case 'poly':
      return { title: `Degree ${p.n}`, fields: Array.from({ length: p.n + 1 }, (_, j) => fld(L5[j])) };
    case 'ineq':
      return { title: `Degree ${p.n} ${p.op}0`, fields: Array.from({ length: p.n + 1 }, (_, j) => fld(L5[j])) };
    case 'dist': {
      const F = {
        normPD: [fld('x'), fld('σ', '1'), fld('μ', '0')],
        normCD: [fld('Lower'), fld('Upper'), fld('σ', '1'), fld('μ', '0')],
        invN: [fld('Area'), fld('σ', '1'), fld('μ', '0')],
        binPD: [fld('x'), fld('N'), fld('p')],
        binCD: [fld('x'), fld('N'), fld('p')],
        poiPD: [fld('x'), fld('λ')],
        poiCD: [fld('x'), fld('λ')],
      };
      return { title: DIST_TITLES[p.type], fields: F[p.type] };
    }
    case 'stat':
      return {
        title: p.kind === '1' ? '1-Var (a,b,c)' : '2-Var (a,b,c)',
        fields: p.kind === '1' ? [fld('X')] : [fld('X'), fld('Y')],
      };
    case 'table': {
      const f = [fld('f(x)')];
      if (s.st.tableG) f.push(fld('g(x)'));
      f.push(fld('Start', '1'), fld('End', '5'), fld('Step', '1'));
      return { title: 'Table', fields: f };
    }
    case 'ratio':
      return {
        title: p.t === 1 ? 'A:B=X:D' : 'A:B=C:X',
        fields: [fld('A'), fld('B'), fld(p.t === 1 ? 'D' : 'C')],
      };
    case 'vec': {
      const bin = ['add', 'sub', 'dot', 'cross', 'ang'].includes(p.op);
      const f = Array.from({ length: p.dim }, (_, i) => fld(`A${i + 1}`));
      if (bin) f.push(...Array.from({ length: p.dim }, (_, i) => fld(`B${i + 1}`)));
      return { title: `Vector ${p.dim}D`, fields: f };
    }
    case 'matsize': {
      const F = {
        add: [fld('rows'), fld('cols')], sub: [fld('rows'), fld('cols')], trn: [fld('rows'), fld('cols')],
        mul: [fld('A rows'), fld('A cols'), fld('B cols')],
        det: [fld('n')], inv: [fld('n')], id: [fld('n')],
      };
      return { title: 'Matrix size (1-4)', fields: F[p.op] };
    }
    case 'matgrid': {
      const f = [];
      for (let i = 1; i <= p.m; i++) for (let j = 1; j <= p.n; j++) f.push(fld(`A${i}${j}`));
      if (p.op === 'add' || p.op === 'sub') {
        for (let i = 1; i <= p.m; i++) for (let j = 1; j <= p.n; j++) f.push(fld(`B${i}${j}`));
      } else if (p.op === 'mul') {
        for (let i = 1; i <= p.n; i++) for (let j = 1; j <= p.q; j++) f.push(fld(`B${i}${j}`));
      }
      return { title: 'Matrix entries', fields: f };
    }
    case 'sheet':
      return { title: 'Sheet (lists: a,b,c)', fields: [fld('A'), fld('B'), fld('C=f(x,y)')] };
    case 'calcvars':
      return { title: 'CALC', fields: p.vars.map((v) => ({ l: v, v: numToks(typeof s.vars[v] === 'number' ? s.vars[v] : 0) })) };
    case 'solve':
      return { title: 'SOLVE  L=R', fields: [{ l: 'x', v: numToks(typeof s.vars.x === 'number' ? s.vars.x : 0) }] };
    default:
      return { title: '', fields: [] };
  }
}

const mat = (a, off, r, c) => Array.from({ length: r }, (_, i) => a.slice(off + i * c, off + (i + 1) * c));

// Runs a form. Returns { lines } or { form: { id, p } }
export function runForm(ov, s) {
  const p = ov.fp;
  const st = s.st;
  const F = (n) => fmtReal(n, st);
  const v = () => ov.fields.map((f) => val(f, s));
  const rows = (M) => M.map((r) => `[${r.map(F).join(' ')}]`);

  switch (ov.id) {
    case 'sim': {
      const a = v();
      const M = [];
      const b = [];
      for (let r = 0; r < p.n; r++) {
        M.push(a.slice(r * (p.n + 1), r * (p.n + 1) + p.n));
        b.push(a[r * (p.n + 1) + p.n]);
      }
      return { lines: S.solveLinear(M, b).map((x, i) => `${'xyzt'[i]}=${F(x)}`) };
    }
    case 'poly': {
      const co = v();
      if (co[0] === 0) throw MATH_ERR;
      const lines = S.polyRoots(co).map(
        (z, i) => `x${i + 1}=${z.im === 0 ? F(z.re) : fmtValue(z, { ...st, cpx: 'rect' })}`
      );
      if (p.n === 2) {
        const xv = -co[1] / (2 * co[0]);
        const yv = co[0] * xv * xv + co[1] * xv + co[2];
        lines.push(`${co[0] > 0 ? 'Min' : 'Max'}: x=${F(xv)}`, `y=${F(yv)}`);
      }
      return { lines };
    }
    case 'ineq': {
      const co = v();
      if (co[0] === 0) throw MATH_ERR;
      return { lines: S.solveIneq(co, p.op, F) };
    }
    case 'dist': {
      const a = v();
      switch (p.type) {
        case 'normPD': return { lines: [`p=${F(S.normPdf(a[0], a[1], a[2]))}`] };
        case 'normCD': return { lines: [`p=${F(S.normCdf(a[0], a[1], a[2], a[3]))}`] };
        case 'invN': return { lines: [`x=${F(S.invNorm(a[0], a[1], a[2]))}`] };
        case 'binPD': return { lines: [`p=${F(S.binPmf(a[0], a[1], a[2]))}`] };
        case 'binCD': return { lines: [`p=${F(S.binCdf(a[0], a[1], a[2]))}`] };
        case 'poiPD': return { lines: [`p=${F(S.poiPmf(a[0], a[1]))}`] };
        default: return { lines: [`p=${F(S.poiCdf(a[0], a[1]))}`] };
      }
    }
    case 'stat': {
      const xs = list(ov.fields[0], s);
      if (!xs.length) throw SYN_ERR;
      const a = S.stat1(xs);
      const lines = [
        `n=${xs.length}`, `x̄=${F(a.mean)}`, `Σx=${F(a.sx)}`, `Σx²=${F(a.sx2)}`,
        `σx=${F(a.pop)}`, `sx=${F(a.smp)}`, `minX=${F(a.min)}`, `Q1=${F(a.q1)}`,
        `Med=${F(a.med)}`, `Q3=${F(a.q3)}`, `maxX=${F(a.max)}`,
      ];
      if (p.kind === '2') {
        const ys = list(ov.fields[1], s);
        if (ys.length !== xs.length) throw MATH_ERR;
        const b = S.stat1(ys);
        lines.push(
          `ȳ=${F(b.mean)}`, `Σy=${F(b.sx)}`, `Σy²=${F(b.sx2)}`, `σy=${F(b.pop)}`, `sy=${F(b.smp)}`,
          `Σxy=${F(S.sum(xs.map((x, i) => x * ys[i])))}`
        );
        const r = S.regress(p.reg, xs, ys);
        lines.push(`a=${F(r.a)}`, `b=${F(r.b)}`);
        if (r.c !== undefined) lines.push(`c=${F(r.c)}`);
        if (r.r !== undefined) lines.push(`r=${F(r.r)}`);
      }
      return { lines };
    }
    case 'table': {
      const hasG = !!st.tableG;
      const fT = ov.fields[0].v;
      const gT = hasG ? ov.fields[1].v : null;
      const o = hasG ? 2 : 1;
      const a = val(ov.fields[o], s);
      const b = val(ov.fields[o + 1], s);
      const h = val(ov.fields[o + 2], s);
      if (!fT.length || h === 0 || (b - a) / h < 0) throw MATH_ERR;
      const cnt = Math.floor((b - a) / h + 1e-9) + 1;
      if (cnt > 45) throw MATH_ERR;
      const at = (T, x) => {
        try {
          return F(evaluate(T, ctxOf(s, { vars: { ...s.vars, x } })));
        } catch (e) {
          return '—';
        }
      };
      const lines = [hasG ? 'x | f(x) | g(x)' : 'x | f(x)'];
      for (let k = 0; k < cnt; k++) {
        const x = a + k * h;
        lines.push(`${F(x)} | ${at(fT, x)}${hasG ? ` | ${at(gT, x)}` : ''}`);
      }
      return { lines };
    }
    case 'ratio': {
      const [A, B, X] = v();
      if (p.t === 1) {
        if (B === 0) throw MATH_ERR;
        return { lines: [`X=${F((A * X) / B)}`] };
      }
      if (A === 0) throw MATH_ERR;
      return { lines: [`X=${F((B * X) / A)}`] };
    }
    case 'vec': {
      const a = v();
      const A = a.slice(0, p.dim);
      const B = a.slice(p.dim);
      const fv = (x) => `(${x.map(F).join(', ')})`;
      const mag = (x) => Math.hypot(...x);
      const dot = () => S.sum(A.map((x, i) => x * B[i]));
      switch (p.op) {
        case 'add': return { lines: [fv(A.map((x, i) => x + B[i]))] };
        case 'sub': return { lines: [fv(A.map((x, i) => x - B[i]))] };
        case 'dot': return { lines: [`A·B=${F(dot())}`] };
        case 'cross':
          return {
            lines: [p.dim === 3
              ? fv([A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]])
              : `z=${F(A[0] * B[1] - A[1] * B[0])}`],
          };
        case 'abs': return { lines: [`|A|=${F(mag(A))}`] };
        case 'unit':
          if (mag(A) === 0) throw MATH_ERR;
          return { lines: [fv(A.map((x) => x / mag(A)))] };
        default: {
          if (mag(A) === 0 || mag(B) === 0) throw MATH_ERR;
          const k = st.angle === 'DEG' ? Math.PI / 180 : st.angle === 'GRA' ? Math.PI / 200 : 1;
          const c = Math.max(-1, Math.min(1, dot() / (mag(A) * mag(B))));
          return { lines: [`θ=${F(Math.acos(c) / k)}`] };
        }
      }
    }
    case 'matsize': {
      const a = v();
      if (a.some((x) => !Number.isInteger(x) || x < 1 || x > 4)) throw MATH_ERR;
      if (p.op === 'id') {
        return { lines: rows(Array.from({ length: a[0] }, (_, i) => Array.from({ length: a[0] }, (__, j) => (i === j ? 1 : 0)))) };
      }
      const m = a[0];
      const n = p.op === 'det' || p.op === 'inv' ? m : a[1];
      const q = p.op === 'mul' ? a[2] : n;
      return { form: { id: 'matgrid', p: { op: p.op, m, n, q } } };
    }
    case 'matgrid': {
      const a = v();
      const A = mat(a, 0, p.m, p.n);
      switch (p.op) {
        case 'add': return { lines: rows(S.mAdd(A, mat(a, p.m * p.n, p.m, p.n))) };
        case 'sub': return { lines: rows(S.mAdd(A, mat(a, p.m * p.n, p.m, p.n), -1)) };
        case 'mul': return { lines: rows(S.mMul(A, mat(a, p.m * p.n, p.n, p.q))) };
        case 'det': return { lines: [`det=${F(S.mDet(A))}`] };
        case 'inv': return { lines: rows(S.mInv(A)) };
        default: return { lines: rows(S.mTrn(A)) };
      }
    }
    case 'sheet': {
      const A = list(ov.fields[0], s);
      const B = list(ov.fields[1], s);
      const lines = [];
      const info = (name, Lst) => {
        if (!Lst.length) return;
        lines.push(
          `${name}: n=${Lst.length}`, `Σ=${F(S.sum(Lst))}`, `mean=${F(S.sum(Lst) / Lst.length)}`,
          `min=${F(Math.min(...Lst))}`, `max=${F(Math.max(...Lst))}`
        );
      };
      info('A', A);
      info('B', B);
      const ft = ov.fields[2].v;
      if (ft.length) {
        const Cc = A.map((xv, i) => evaluate(ft, ctxOf(s, { vars: { ...s.vars, x: xv, y: B[i] ?? 0 } })));
        Cc.forEach((c, i) => lines.push(`C${i + 1}=${F(c)}`));
        info('C', Cc);
      }
      if (!lines.length) throw SYN_ERR;
      return { lines };
    }
    case 'calcvars': {
      const vars = { ...s.vars };
      ov.fields.forEach((f) => {
        vars[f.l] = f.v.length ? evaluate(f.v, ctxOf(s)) : 0;
      });
      const out = evaluate(p.toks, ctxOf(s, { vars, complex: p.cx }));
      return { lines: [fmtValue(out, st)] };
    }
    case 'solve': {
      const g = (x) => {
        const c = ctxOf(s, { vars: { ...s.vars, x } });
        return evaluate(p.left, c) - evaluate(p.right, c);
      };
      const x = S.newton(g, val(ov.fields[0], s));
      const diff = g(x);
      return {
        expr: [...p.left, '=', ...p.right],
        vars: { ...s.vars, x },
        lines: [
          { l: 'x=', r: F(x) },
          { l: 'L−R=', r: F(Math.abs(diff) < 1e-12 ? 0 : diff) },
        ],
      };
    }
    default:
      return { lines: [] };
  }
}