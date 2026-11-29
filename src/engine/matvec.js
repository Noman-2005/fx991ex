import { roundSig } from './format';
import { MATH_ERR, SYN_ERR, evaluate } from './evaluate';
import { CLOSE, SLOT, isOpen } from './tpl';
import * as S from './solvers';

export const MAT_NAMES = ['MatA', 'MatB', 'MatC', 'MatD'];
export const VCT_NAMES = ['VctA', 'VctB', 'VctC', 'VctD'];

export const makeGrid = (r, c, fill = 0) =>
  Array.from({ length: r }, (_, i) =>
    Array.from({ length: c }, (_, j) => (fill === 'eye' ? (i === j ? 1 : 0) : 0))
  );

export function evalCell(toks, ctx) {
  if (!toks || !toks.length) return 0;
  const v = evaluate(toks, { ...ctx, complex: false });
  if (typeof v !== 'number' || !Number.isFinite(v)) throw MATH_ERR;
  return roundSig(v, 12);
}

const isMat = (x) => Array.isArray(x) && Array.isArray(x[0]);
const isVct = (x) => Array.isArray(x) && !Array.isArray(x[0]);
const isNum = (x) => typeof x === 'number';

const matAdd = (A, B, s = 1) => {
  if (!isMat(A) || !isMat(B) || A.length !== B.length || A[0].length !== B[0].length) throw MATH_ERR;
  return A.map((r, i) => r.map((v, j) => roundSig(v + s * B[i][j], 12)));
};

const matMul = (A, B) => {
  if (isNum(A) && isMat(B)) return B.map((r) => r.map((v) => roundSig(A * v, 12)));
  if (isMat(A) && isNum(B)) return A.map((r) => r.map((v) => roundSig(v * B, 12)));
  if (!isMat(A) || !isMat(B) || A[0].length !== B.length) throw MATH_ERR;
  return A.map((row) =>
    B[0].map((_, j) => roundSig(row.reduce((acc, v, k) => acc + v * B[k][j], 0), 12))
  );
};

const matPow = (A, n) => {
  if (!isMat(A) || A.length !== A[0].length || !Number.isInteger(n)) throw MATH_ERR;
  if (n === -1) return S.matInv(A);
  if (n === 0) return makeGrid(A.length, A.length, 'eye');
  if (n < 0 || n > 10) throw MATH_ERR;
  let res = makeGrid(A.length, A.length, 'eye');
  for (let i = 0; i < n; i++) res = matMul(res, A);
  return res;
};

const vctAdd = (u, v, s = 1) => {
  if (!isVct(u) || !isVct(v) || u.length !== v.length) throw MATH_ERR;
  return u.map((x, i) => roundSig(x + s * v[i], 12));
};

const vctScale = (k, u) => u.map((x) => roundSig(k * x, 12));

const vctCross = (u, v) => {
  if (!isVct(u) || !isVct(v)) throw MATH_ERR;
  const a = u.length === 2 ? [...u, 0] : u;
  const b = v.length === 2 ? [...v, 0] : v;
  if (a.length !== 3 || b.length !== 3) throw MATH_ERR;
  const res = [
    roundSig(a[1] * b[2] - a[2] * b[1], 12),
    roundSig(a[2] * b[0] - a[0] * b[2], 12),
    roundSig(a[0] * b[1] - a[1] * b[0], 12),
  ];
  return u.length === 2 && v.length === 2 ? res[2] : res;
};

const vctDot = (u, v) => {
  if (!isVct(u) || !isVct(v) || u.length !== v.length) throw MATH_ERR;
  return roundSig(u.reduce((acc, x, i) => acc + x * v[i], 0), 12);
};

const vctAbs = (u) => {
  if (!isVct(u)) throw MATH_ERR;
  return roundSig(Math.hypot(...u), 12);
};

const vctUnit = (u) => {
  const m = vctAbs(u);
  if (m === 0) throw MATH_ERR;
  return u.map((x) => roundSig(x / m, 12));
};

const vctAngle = (u, v, angleMode) => {
  const m1 = vctAbs(u);
  const m2 = vctAbs(v);
  if (m1 === 0 || m2 === 0 || u.length !== v.length) throw MATH_ERR;
  const cosT = Math.max(-1, Math.min(1, vctDot(u, v) / (m1 * m2)));
  const rad = Math.acos(cosT);
  const k = angleMode === 'DEG' ? 180 / Math.PI : angleMode === 'GRA' ? 200 / Math.PI : 1;
  return roundSig(rad * k, 12);
};

export function evalMatVec(toks, store, ctx = {}) {
  const { kind, items, ans } = store;
  const angleMode = ctx.angle || 'DEG';
  const scalarCtx = { ...ctx, complex: false };

  let i = 0;
  const peek = () => toks[i];
  const next = () => toks[i++];

  const getObj = (name) => {
    if (name === 'MatAns' || name === 'VctAns') {
      if (!ans) throw MATH_ERR;
      return ans;
    }
    const obj = items[name];
    if (!obj) throw MATH_ERR;
    return obj;
  };

  const readArgTokens = () => {
    const out = [];
    let d = 0;
    while (i < toks.length) {
      const t = peek();
      if (d === 0 && (t === ')' || t === ',' || t === CLOSE || t === SLOT)) break;
      if (t.endsWith('(') || isOpen(t)) d++;
      else if (t === ')' || t === CLOSE) d--;
      out.push(next());
    }
    return out;
  };

  const primary = () => {
    const t = peek();
    if (t === undefined) throw SYN_ERR;

    if (kind === 'matrix' && (MAT_NAMES.includes(t) || t === 'MatAns')) {
      next();
      return getObj(t);
    }
    if (kind === 'vector' && (VCT_NAMES.includes(t) || t === 'VctAns')) {
      next();
      return getObj(t);
    }

    if (t === '(') {
      next();
      const v = expr();
      if (peek() === ')') next();
      return v;
    }

    if (kind === 'matrix') {
      if (t === 'Det(') {
        next();
        const m = expr();
        if (peek() === ')') next();
        if (!isMat(m)) throw MATH_ERR;
        return roundSig(S.matDet(m), 12);
      }
      if (t === 'Trn(') {
        next();
        const m = expr();
        if (peek() === ')') next();
        if (!isMat(m)) throw MATH_ERR;
        return S.matTrans(m);
      }
      if (t === 'Identity(') {
        next();
        const n = expr();
        if (peek() === ')') next();
        if (!isNum(n) || !Number.isInteger(n) || n < 1 || n > 4) throw MATH_ERR;
        return makeGrid(n, n, 'eye');
      }
    }

    if (kind === 'vector') {
      if (t === 'UnitVct(') {
        next();
        const u = expr();
        if (peek() === ')') next();
        return vctUnit(u);
      }
      if (t === 'Angle(') {
        next();
        const u = expr();
        if (peek() !== ',') throw SYN_ERR;
        next();
        const v = expr();
        if (peek() === ')') next();
        return vctAngle(u, v, angleMode);
      }
      if (t === '⟦abs' || t === 'Abs(') {
        const isTpl = t === '⟦abs';
        next();
        const u = expr();
        if ((isTpl && peek() === CLOSE) || (!isTpl && peek() === ')')) next();
        if (isVct(u)) return vctAbs(u);
        if (isNum(u)) return Math.abs(u);
        throw MATH_ERR;
      }
    }

    const sub = [];
    let d = 0;
    while (i < toks.length) {
      const c = peek();
      if (d === 0 && ['+', '−', '-', '×', '÷', '·', ')', ',', CLOSE, SLOT, '⟦sup'].includes(c)) break;
      if (d === 0 && (MAT_NAMES.includes(c) || VCT_NAMES.includes(c) || c === 'MatAns' || c === 'VctAns')) break;
      if (c.endsWith('(') || isOpen(c)) d++;
      else if (c === ')' || c === CLOSE) d--;
      sub.push(next());
    }
    if (!sub.length) throw SYN_ERR;
    const val = evaluate(sub, scalarCtx);
    if (typeof val !== 'number') throw MATH_ERR;
    return val;
  };

  const power = () => {
    let b = primary();
    while (peek() === '⟦sup') {
      next();
      const expToks = readArgTokens();
      if (peek() === CLOSE) next();
      const n = evaluate(expToks, scalarCtx);
      if (isMat(b)) b = matPow(b, n);
      else if (isNum(b)) b = roundSig(b ** n, 12);
      else throw MATH_ERR;
    }
    return b;
  };

  const unary = () => {
    if (peek() === '−' || peek() === '-') {
      next();
      const v = unary();
      if (isMat(v)) return matMul(-1, v);
      if (isVct(v)) return vctScale(-1, v);
      return -v;
    }
    return power();
  };

  const term = () => {
    let v = unary();
    for (;;) {
      const t = peek();
      if (t === '×') {
        next();
        const r = unary();
        if (kind === 'matrix') v = matMul(v, r);
        else if (isNum(v) && isVct(r)) v = vctScale(v, r);
        else if (isVct(v) && isNum(r)) v = vctScale(r, v);
        else if (isVct(v) && isVct(r)) v = vctCross(v, r);
        else if (isNum(v) && isNum(r)) v = roundSig(v * r, 12);
        else throw MATH_ERR;
      } else if (t === '·') {
        next();
        const r = unary();
        if (kind !== 'vector') throw SYN_ERR;
        v = vctDot(v, r);
      } else if (t === '÷') {
        next();
        const r = unary();
        if (!isNum(r) || r === 0) throw MATH_ERR;
        if (isMat(v)) v = matMul(v, 1 / r);
        else if (isVct(v)) v = vctScale(1 / r, v);
        else v = roundSig(v / r, 12);
      } else if (t !== undefined && (MAT_NAMES.includes(t) || VCT_NAMES.includes(t) || t === 'MatAns' || t === 'VctAns')) {
        const r = unary();
        if (isNum(v) && isMat(r)) v = matMul(v, r);
        else if (isNum(v) && isVct(r)) v = vctScale(v, r);
        else if (isMat(v) && isMat(r)) v = matMul(v, r);
        else throw MATH_ERR;
      } else break;
    }
    return v;
  };

  function expr() {
    let v = term();
    while (peek() === '+' || peek() === '−' || peek() === '-') {
      const op = next();
      const r = term();
      const s = op === '+' ? 1 : -1;
      if (isMat(v) || isMat(r)) v = matAdd(v, r, s);
      else if (isVct(v) || isVct(r)) v = vctAdd(v, r, s);
      else v = roundSig(v + s * r, 12);
    }
    return v;
  }

  const out = expr();
  if (i < toks.length) throw SYN_ERR;
  return out;
}