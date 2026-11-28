import { MATH_ERR } from './evaluate';

export const sum = (a) => a.reduce((s, v) => s + v, 0);

// ---------- Normal / binomial / Poisson ----------
export const erfc = (x) => {
  if (x < 0) return 2 - erfc(-x);
  if (x < 2.5) {
    let total = x;
    let term = x;
    for (let n = 1; n < 200; n++) {
      term *= (-x * x) / n;
      const d = term / (2 * n + 1);
      total += d;
      if (Math.abs(d) < 1e-17) break;
    }
    return 1 - (2 / Math.sqrt(Math.PI)) * total;
  }
  let f = x;
  for (let k = 60; k >= 1; k--) f = x + k / 2 / f;
  return Math.exp(-x * x) / Math.sqrt(Math.PI) / f;
};

export const phi = (z) => 0.5 * erfc(-z / Math.SQRT2);

export function normPdf(x, s, m) {
  if (s <= 0) throw MATH_ERR;
  const z = (x - m) / s;
  return Math.exp((-z * z) / 2) / (s * Math.sqrt(2 * Math.PI));
}

export function normCdf(a, b, s, m) {
  if (s <= 0) throw MATH_ERR;
  return phi((b - m) / s) - phi((a - m) / s);
}

export function invNorm(p, s, m) {
  if (p <= 0 || p >= 1 || s <= 0) throw MATH_ERR;
  let lo = -40;
  let hi = 40;
  for (let n = 0; n < 200; n++) {
    const mid = (lo + hi) / 2;
    if (phi(mid) < p) lo = mid;
    else hi = mid;
  }
  return m + (s * (lo + hi)) / 2;
}

const lnFact = (n) => {
  let r = 0;
  for (let i = 2; i <= n; i++) r += Math.log(i);
  return r;
};
const needInt = (...v) => v.forEach((x) => {
  if (!Number.isInteger(x) || x < 0) throw MATH_ERR;
});

export function binPmf(x, n, p) {
  needInt(x, n);
  if (x > n || p < 0 || p > 1) throw MATH_ERR;
  if (p === 0) return x === 0 ? 1 : 0;
  if (p === 1) return x === n ? 1 : 0;
  return Math.exp(lnFact(n) - lnFact(x) - lnFact(n - x) + x * Math.log(p) + (n - x) * Math.log(1 - p));
}

export function binCdf(x, n, p) {
  needInt(n);
  if (!Number.isInteger(x)) throw MATH_ERR;
  let t = 0;
  for (let k = 0; k <= Math.min(x, n); k++) t += binPmf(k, n, p);
  return t;
}

export function poiPmf(x, l) {
  needInt(x);
  if (l <= 0) throw MATH_ERR;
  return Math.exp(-l + x * Math.log(l) - lnFact(x));
}

export function poiCdf(x, l) {
  if (!Number.isInteger(x)) throw MATH_ERR;
  let t = 0;
  for (let k = 0; k <= x; k++) t += poiPmf(k, l);
  return t;
}

// ---------- Linear algebra ----------
export function solveLinear(M, b) {
  const n = b.length;
  const a = M.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) < 1e-12) throw MATH_ERR;
    [a[c], a[p]] = [a[p], a[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = a[r][c] / a[c][c];
      for (let k = c; k <= n; k++) a[r][k] -= f * a[c][k];
    }
  }
  return a.map((row, i) => row[n] / row[i]);
}

export const mAdd = (A, B, s = 1) => A.map((r, i) => r.map((v, j) => v + s * B[i][j]));
export const mMul = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((t, v, k) => t + v * B[k][j], 0)));
export const mTrn = (A) => A[0].map((_, j) => A.map((r) => r[j]));

export function mDet(A) {
  const n = A.length;
  const a = A.map((r) => [...r]);
  let d = 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) < 1e-15) return 0;
    if (p !== c) {
      [a[c], a[p]] = [a[p], a[c]];
      d = -d;
    }
    d *= a[c][c];
    for (let r = c + 1; r < n; r++) {
      const f = a[r][c] / a[c][c];
      for (let k = c; k < n; k++) a[r][k] -= f * a[c][k];
    }
  }
  return d;
}

export function mInv(A) {
  const n = A.length;
  const a = A.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) < 1e-12) throw MATH_ERR;
    [a[c], a[p]] = [a[p], a[c]];
    const d = a[c][c];
    for (let k = 0; k < 2 * n; k++) a[c][k] /= d;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = a[r][c];
      for (let k = 0; k < 2 * n; k++) a[r][k] -= f * a[c][k];
    }
  }
  return a.map((r) => r.slice(n));
}

// ---------- Polynomials ----------
const cadd = (a, b) => ({ re: a.re + b.re, im: a.im + b.im });
const csub = (a, b) => ({ re: a.re - b.re, im: a.im - b.im });
const cmul = (a, b) => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
const cdiv = (a, b) => {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
};

// co = [a_n ... a_0]; returns complex roots
export function polyRoots(co) {
  const n = co.length - 1;
  if (n === 1) return [{ re: -co[1] / co[0], im: 0 }];
  if (n === 2) {
    const [a, b, c] = co;
    const d = b * b - 4 * a * c;
    if (d >= 0) {
      const s = Math.sqrt(d);
      const q = -0.5 * (b + (b >= 0 ? s : -s));
      const r = [q / a, q === 0 ? 0 : c / q].sort((x, y) => x - y);
      return r.map((re) => ({ re, im: 0 }));
    }
    const re = -b / (2 * a);
    const im = Math.sqrt(-d) / (2 * Math.abs(a));
    return [{ re, im: -im }, { re, im }];
  }
  const a = co.map((v) => v / co[0]);
  const z = Array.from({ length: n }, (_, k) => {
    let r = { re: 1, im: 0 };
    for (let j = 0; j < k; j++) r = cmul(r, { re: 0.4, im: 0.9 });
    return r;
  });
  for (let it = 0; it < 2000; it++) {
    let delta = 0;
    for (let i = 0; i < n; i++) {
      let p = { re: a[0], im: 0 };
      for (let k = 1; k <= n; k++) p = cadd(cmul(p, z[i]), { re: a[k], im: 0 });
      let d = { re: 1, im: 0 };
      for (let j = 0; j < n; j++) if (j !== i) d = cmul(d, csub(z[i], z[j]));
      if (d.re === 0 && d.im === 0) d = { re: 1e-12, im: 0 };
      const step = cdiv(p, d);
      z[i] = csub(z[i], step);
      delta = Math.max(delta, Math.hypot(step.re, step.im));
    }
    if (delta < 1e-15) break;
  }
  return z
    .map((r) => {
      const m = Math.max(1, Math.hypot(r.re, r.im));
      return { re: Math.abs(r.re) < 1e-10 * m ? 0 : r.re, im: Math.abs(r.im) < 1e-9 * m ? 0 : r.im };
    })
    .sort((x, y) => x.re - y.re || x.im - y.im);
}

export const polyEval = (co, x) => co.reduce((acc, c) => acc * x + c, 0);

// Solves polynomial inequality; returns list of text lines
export function solveIneq(co, op, f) {
  const roots = polyRoots(co).filter((z) => z.im === 0).map((z) => z.re).sort((a, b) => a - b);
  const uniq = roots.filter((r, i) => i === 0 || Math.abs(r - roots[i - 1]) > 1e-9);
  const pts = [-Infinity, ...uniq, Infinity];
  const strict = op === '>' || op === '<';
  const segs = [];
  for (let j = 0; j < pts.length - 1; j++) {
    const lo = pts[j];
    const hi = pts[j + 1];
    const mid = lo === -Infinity && hi === Infinity ? 0 : lo === -Infinity ? hi - 1 : hi === Infinity ? lo + 1 : (lo + hi) / 2;
    const v = polyEval(co, mid);
    const ok = op === '>' || op === '≥' ? v > 0 : v < 0;
    if (!ok) continue;
    const last = segs[segs.length - 1];
    if (!strict && last && last.hi === lo) {
      last.hi = hi;
      last.hiI = Number.isFinite(hi);
    } else {
      segs.push({ lo, hi, loI: !strict && Number.isFinite(lo), hiI: !strict && Number.isFinite(hi) });
    }
  }
  if (!strict) {
    for (const r of uniq) {
      if (!segs.some((s) => s.lo <= r && r <= s.hi)) segs.push({ lo: r, hi: r, loI: true, hiI: true, pt: true });
    }
  }
  segs.sort((a, b) => (a.lo < b.lo ? -1 : a.lo > b.lo ? 1 : 0));
  if (!segs.length) return ['No solution'];
  return segs.map((s) => {
    if (s.pt) return `x=${f(s.lo)}`;
    if (s.lo === -Infinity && s.hi === Infinity) return 'All real numbers';
    if (s.lo === -Infinity) return `x${s.hiI ? '≤' : '<'}${f(s.hi)}`;
    if (s.hi === Infinity) return `${f(s.lo)}${s.loI ? '≤' : '<'}x`;
    return `${f(s.lo)}${s.loI ? '≤' : '<'}x${s.hiI ? '≤' : '<'}${f(s.hi)}`;
  });
}

// ---------- Statistics ----------
const median = (s) => {
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};

export function stat1(xs) {
  const n = xs.length;
  if (n < 1) throw MATH_ERR;
  const s = [...xs].sort((a, b) => a - b);
  const mean = sum(xs) / n;
  const sq = sum(xs.map((v) => (v - mean) ** 2));
  const lower = s.slice(0, Math.floor(n / 2));
  const upper = s.slice(Math.ceil(n / 2));
  return {
    mean,
    sx: sum(xs),
    sx2: sum(xs.map((v) => v * v)),
    pop: Math.sqrt(sq / n),
    smp: n > 1 ? Math.sqrt(sq / (n - 1)) : NaN,
    min: s[0],
    max: s[n - 1],
    med: median(s),
    q1: lower.length ? median(lower) : s[0],
    q3: upper.length ? median(upper) : s[n - 1],
  };
}

function lin(xs, ys) {
  const n = xs.length;
  const mx = sum(xs) / n;
  const my = sum(ys) / n;
  const sxx = sum(xs.map((v) => (v - mx) ** 2));
  const syy = sum(ys.map((v) => (v - my) ** 2));
  const sxy = sum(xs.map((v, i) => (v - mx) * (ys[i] - my)));
  if (sxx === 0) throw MATH_ERR;
  const b = sxy / sxx;
  return { a: my - b * mx, b, r: syy === 0 ? NaN : sxy / Math.sqrt(sxx * syy) };
}

const pos = (arr) => arr.forEach((v) => {
  if (!(v > 0)) throw MATH_ERR;
});

export function regress(type, xs, ys) {
  switch (type) {
    case 'quad': {
      const p = (k) => sum(xs.map((x) => x ** k));
      const q = (k) => sum(xs.map((x, i) => x ** k * ys[i]));
      const [a, b, c] = solveLinear(
        [[xs.length, p(1), p(2)], [p(1), p(2), p(3)], [p(2), p(3), p(4)]],
        [q(0), q(1), q(2)]
      );
      return { a, b, c };
    }
    case 'log': {
      pos(xs);
      return lin(xs.map(Math.log), ys);
    }
    case 'exp': {
      pos(ys);
      const l = lin(xs, ys.map(Math.log));
      return { a: Math.exp(l.a), b: l.b, r: l.r };
    }
    case 'abx': {
      pos(ys);
      const l = lin(xs, ys.map(Math.log));
      return { a: Math.exp(l.a), b: Math.exp(l.b), r: l.r };
    }
    case 'pow': {
      pos(xs);
      pos(ys);
      const l = lin(xs.map(Math.log), ys.map(Math.log));
      return { a: Math.exp(l.a), b: l.b, r: l.r };
    }
    case 'inv': {
      xs.forEach((v) => {
        if (v === 0) throw MATH_ERR;
      });
      return lin(xs.map((v) => 1 / v), ys);
    }
    default:
      return lin(xs, ys);
  }
}

// ---------- Misc ----------
export function factorize(n) {
  if (!Number.isInteger(n) || n < 2 || n > 1e10) throw MATH_ERR;
  const f = [];
  let m = n;
  for (let p = 2; p * p <= m; p += p === 2 ? 1 : 2) {
    let c = 0;
    while (m % p === 0) {
      m /= p;
      c++;
    }
    if (c) f.push([p, c]);
  }
  if (m > 1) f.push([m, 1]);
  return f.map(([p, c]) => (c > 1 ? `${p}^${c}` : `${p}`)).join('×');
}

// Newton-Raphson with numeric derivative & multi-seed fallback (ClassWiz style)
function tryNewton(g, start) {
  let x = start;
  for (let n = 0; n < 200; n++) {
    let fx;
    try {
      fx = g(x);
    } catch {
      return null;
    }
    if (!Number.isFinite(fx)) return null;
    if (Math.abs(fx) < 1e-13) return x;

    const h = 1e-6 * Math.max(1, Math.abs(x));
    let fPlus, fMinus;
    try {
      fPlus = g(x + h);
      fMinus = g(x - h);
    } catch {
      return null;
    }
    const d = (fPlus - fMinus) / (2 * h);
    // If derivative is 0 at a stationary point (e.g. x=0 for x^2), nudge slightly
    if (!d || !Number.isFinite(d)) {
      x += h * 10;
      continue;
    }
    const nx = x - fx / d;
    if (!Number.isFinite(nx)) return null;
    if (Math.abs(nx - x) < 1e-14 * Math.max(1, Math.abs(x))) {
      x = nx;
      break;
    }
    x = nx;
  }
  try {
    const finalVal = g(x);
    if (Number.isFinite(finalVal) && Math.abs(finalVal) < 1e-8) {
      return Math.abs(x) < 1e-14 ? 0 : x;
    }
  } catch {
    return null;
  }
  return null;
}

export function newton(g, x0) {
  const seeds = [x0, x0 + 1, x0 - 1, 1, -1, 0.5, -0.5, 2, -2, 10, -10];
  for (const s of seeds) {
    const root = tryNewton(g, s);
    if (root !== null) return root;
  }
  throw "Can't Solve";
}