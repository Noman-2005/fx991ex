import { roundSig } from './format';
import { SLOT, CLOSE, isOpen } from './tpl';
import { CONV } from '../data/tables';

const CONV_FN = Object.fromEntries(CONV.flatMap((c) => c.items));

export const MATH_ERR = 'Math ERROR';
export const SYN_ERR = 'Syntax ERROR';
export const VARS = ['A', 'B', 'C', 'D', 'E', 'F', 'M', 'x', 'y'];

const C = (re, im = 0) => ({ re, im });
const isC = (v) => typeof v === 'object' && v !== null;
const isDigit = (t) => t !== undefined && /^[0-9.]$/.test(t);

export const gcd = (a, b) => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};

const fact = (n) => {
  if (!Number.isInteger(n) || n < 0 || n > 69) throw MATH_ERR;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};

// Complex helpers
const cabs = (a) => Math.hypot(a.re, a.im);
const carg = (a) => Math.atan2(a.im, a.re);
const cexp = (a) => C(Math.exp(a.re) * Math.cos(a.im), Math.exp(a.re) * Math.sin(a.im));
const cln = (a) => {
  if (a.re === 0 && a.im === 0) throw MATH_ERR;
  return C(Math.log(cabs(a)), carg(a));
};
const csqrt = (a) => {
  const r = cabs(a);
  const im = Math.sqrt((r - a.re) / 2);
  return C(Math.sqrt((r + a.re) / 2), a.im < 0 ? -im : im);
};

// Real algebra
const RL = {
  num: (n) => n,
  add: (a, b) => a + b,
  sub: (a, b) => a - b,
  mul: (a, b) => a * b,
  div: (a, b) => {
    if (b === 0) throw MATH_ERR;
    return a / b;
  },
  neg: (a) => -a,
  pow: (a, b) => {
    if (a < 0 && !Number.isInteger(b)) {
      const inv = 1 / b;
      if (Math.abs(inv - Math.round(inv)) < 1e-12 && Math.round(inv) % 2 !== 0) return -((-a) ** b);
      throw MATH_ERR;
    }
    const r = a ** b;
    if (!Number.isFinite(r)) throw MATH_ERR;
    return r;
  },
};

// Complex algebra
const CX = {
  num: (n) => C(n, 0),
  add: (a, b) => C(a.re + b.re, a.im + b.im),
  sub: (a, b) => C(a.re - b.re, a.im - b.im),
  mul: (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re),
  div: (a, b) => {
    const d = b.re * b.re + b.im * b.im;
    if (d === 0) throw MATH_ERR;
    return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d);
  },
  neg: (a) => C(-a.re, -a.im),
  pow: (a, b) => {
    if (b.im === 0 && Number.isInteger(b.re) && Math.abs(b.re) <= 64) {
      let r = C(1, 0);
      for (let i = 0; i < Math.abs(b.re); i++) r = CX.mul(r, a);
      return b.re < 0 ? CX.div(C(1, 0), r) : r;
    }
    return cexp(CX.mul(b, cln(a)));
  },
};

// Evaluates a token array. ctx: { angle, ans, preAns, vars, complex, side }
export function evaluate(toks, ctx = {}) {
  const { angle = 'DEG', ans = 0, preAns = 0, vars = {}, complex = false } = ctx;
  const side = ctx.side || { vars: {}, extra: [] };
  const A = complex ? CX : RL;
  const k = angle === 'DEG' ? Math.PI / 180 : angle === 'GRA' ? Math.PI / 200 : 1;
  const clean = (r) => (Math.abs(r) < 1e-14 ? 0 : r);
  const chk = (r) => {
    if (!Number.isFinite(r)) throw MATH_ERR;
    return r;
  };
  const ints = (...a) => a.forEach((x) => {
    if (!Number.isInteger(x)) throw MATH_ERR;
  });

  const RFN = {
    'sin(': (x) => clean(Math.sin(x * k)),
    'cos(': (x) => clean(Math.cos(x * k)),
    'tan(': (x) => {
      const c = Math.cos(x * k);
      if (Math.abs(c) < 1e-14) throw MATH_ERR;
      return clean(Math.sin(x * k) / c);
    },
    'sin⁻¹(': (x) => chk(Math.asin(x) / k),
    'cos⁻¹(': (x) => chk(Math.acos(x) / k),
    'tan⁻¹(': (x) => chk(Math.atan(x) / k),
    'sinh(': (x) => chk(Math.sinh(x)),
    'cosh(': (x) => chk(Math.cosh(x)),
    'tanh(': (x) => chk(Math.tanh(x)),
    'sinh⁻¹(': (x) => chk(Math.asinh(x)),
    'cosh⁻¹(': (x) => chk(Math.acosh(x)),
    'tanh⁻¹(': (x) => chk(Math.atanh(x)),
    'log(': (x) => chk(Math.log10(x)),
    'ln(': (x) => chk(Math.log(x)),
    'logₐ(': (b, x) => chk(Math.log(x) / Math.log(b)),
    '10^(': (x) => chk(10 ** x),
    'e^(': (x) => chk(Math.exp(x)),
    '√(': (x) => {
      if (x < 0) throw MATH_ERR;
      return Math.sqrt(x);
    },
    '∛(': (x) => Math.cbrt(x),
    'ˣ√(': (n, x) => RL.pow(x, 1 / n),
    'Abs(': (x) => Math.abs(x),
    'Rnd(': (x) => roundSig(x, 10),
    'RanInt(': (a, b) => {
      if (!(b >= a)) throw MATH_ERR;
      return a + Math.floor(Math.random() * (b - a + 1));
    },
    'GCD(': (a, b) => {
      ints(a, b);
      return gcd(a, b);
    },
    'LCM(': (a, b) => {
      ints(a, b);
      return a === 0 || b === 0 ? 0 : Math.abs(a * b) / gcd(a, b);
    },
    'Pol(': (x, y) => {
      const r = Math.hypot(x, y);
      const t = Math.atan2(y, x) / k;
      side.vars.x = r;
      side.vars.y = t;
      side.extra = [['r', r], ['θ', t]];
      return r;
    },
    'Rec(': (r, t) => {
      const x = clean(r * Math.cos(t * k));
      const y = clean(r * Math.sin(t * k));
      side.vars.x = x;
      side.vars.y = y;
      side.extra = [['x', x], ['y', y]];
      return x;
    },
  };

  const csin = (a) => C(Math.sin(a.re * k) * Math.cosh(a.im), Math.cos(a.re * k) * Math.sinh(a.im));
  const ccos = (a) => C(Math.cos(a.re * k) * Math.cosh(a.im), -Math.sin(a.re * k) * Math.sinh(a.im));
  const CFN = {
    'Abs(': (a) => C(cabs(a)),
    'Arg(': (a) => C(carg(a) / k),
    'Conjg(': (a) => C(a.re, -a.im),
    'ReP(': (a) => C(a.re),
    'ImP(': (a) => C(a.im),
    '√(': (a) => csqrt(a),
    'ln(': (a) => cln(a),
    'log(': (a) => {
      const l = cln(a);
      return C(l.re / Math.LN10, l.im / Math.LN10);
    },
    'e^(': (a) => cexp(a),
    'sin(': csin,
    'cos(': ccos,
    'tan(': (a) => CX.div(csin(a), ccos(a)),
  };

  const FN = complex ? CFN : RFN;
  const LAZY = new Set(['∫(', 'd/dx(', 'Σ(', '∏(']);
  // Natural-display templates that evaluate their slots lazily
  const TLAZY = { '⟦int': '∫(', '⟦ddx': 'd/dx(', '⟦sum': 'Σ(' };
  // Templates that behave like an operand (implicit multiplication allowed before them)
  const OPERAND_OPEN = new Set([
    '⟦frac', '⟦mix', '⟦sqrt', '⟦cbrt', '⟦nroot', '⟦abs', '⟦logb', '⟦int', '⟦ddx', '⟦sum',
  ]);
  const re = (x) => (isC(x) ? x.re : x);

  let i = 0;
  const peek = () => toks[i];
  const next = () => toks[i++];

  const lift = (v) => {
    if (complex) return isC(v) ? v : C(v, 0);
    if (isC(v)) {
      if (Math.abs(v.im) > 1e-12) throw MATH_ERR;
      return v.re;
    }
    return v;
  };

  const number = () => {
    let s = '';
    while (isDigit(peek())) s += next();
    if (s === '' || s === '.' || s.split('.').length > 2) throw SYN_ERR;
    return parseFloat(s);
  };

  const startsOperand = (t) =>
    t !== undefined &&
    (isDigit(t) ||
      t === '(' ||
      (t.endsWith('(') && (FN[t] || LAZY.has(t))) ||
      OPERAND_OPEN.has(t) ||
      ['π', 'e', 'Ans', 'PreAns', 'i', 'Ran#'].includes(t) ||
      VARS.includes(t));

  const lazy = (tok, tpl = false) => {
    if (complex) throw SYN_ERR;
    const t = tpl ? TLAZY[tok] : tok;
    const parts = [];
    let cur = [];
    let depth = 0;
    while (i < toks.length) {
      const c = next();
      if (tpl) {
        if (isOpen(c)) depth++;
        else if (c === CLOSE) {
          if (depth === 0) break;
          depth--;
        } else if (c === SLOT && depth === 0) {
          parts.push(cur);
          cur = [];
          continue;
        }
      } else {
        if (c.endsWith('(')) depth++;
        else if (c === ')') {
          if (depth === 0) break;
          depth--;
        }
        if (c === ',' && depth === 0) {
          parts.push(cur);
          cur = [];
          continue;
        }
      }
      cur.push(c);
    }
    parts.push(cur);
    const sub = (ts, v = vars) => evaluate(ts, { ...ctx, vars: v, side: undefined });
    const f = (xv) => sub(parts[0], { ...vars, x: xv });

    if (t === '∫(') {
      if (parts.length !== 3) throw SYN_ERR;
      const a = sub(parts[1]);
      const b = sub(parts[2]);
      const n = 1000;
      const h = (b - a) / n;
      let s = f(a) + f(b);
      for (let j = 1; j < n; j++) s += f(a + j * h) * (j % 2 ? 4 : 2);
      return roundSig((s * h) / 3, 11);
    }
    if (t === 'd/dx(') {
      if (parts.length !== 2) throw SYN_ERR;
      const a = sub(parts[1]);
      const h = 1e-3;
      return roundSig((8 * (f(a + h) - f(a - h)) - (f(a + 2 * h) - f(a - 2 * h))) / (12 * h), 11);
    }
    if (parts.length !== 3) throw SYN_ERR;
    const lo = sub(parts[1]);
    const hi = sub(parts[2]);
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || hi - lo > 100000) throw MATH_ERR;
    let acc = t === 'Σ(' ? 0 : 1;
    for (let q = lo; q <= hi; q++) acc = t === 'Σ(' ? acc + f(q) : acc * f(q);
    return acc;
  };

  // Reads k slots of a template whose opening token was already consumed
  const slots = (k) => {
    const out = [];
    for (let s = 0; s < k; s++) {
      const t = peek();
      if (t === undefined || t === SLOT || t === CLOSE) throw SYN_ERR; // empty box
      out.push(expr());
      if (s < k - 1) {
        if (peek() !== SLOT) throw SYN_ERR;
        next();
      }
    }
    if (peek() === CLOSE) next();
    else if (peek() !== undefined) throw SYN_ERR;
    return out;
  };
  const need = (f) => {
    if (!f) throw SYN_ERR;
    return f;
  };

  const template = (t) => {
    switch (t) {
      case '⟦frac': {
        const [a, b] = slots(2);
        return A.div(a, b);
      }
      case '⟦mix': {
        const [w, n, d] = slots(3);
        return A.add(w, A.div(n, d));
      }
      case '⟦sqrt': return FN['√('](...slots(1));
      case '⟦cbrt': return need(FN['∛('])(...slots(1));
      case '⟦nroot': return need(FN['ˣ√('])(...slots(2));
      case '⟦abs': return FN['Abs('](...slots(1));
      case '⟦logb': return need(FN['logₐ('])(...slots(2));
      default: throw SYN_ERR;
    }
  };

  const primary = () => {
    const t = peek();
    if (t === undefined) throw SYN_ERR;
    if (isDigit(t)) return A.num(number());
    next();
    if (t === 'π') return A.num(Math.PI);
    if (t === 'e') return A.num(Math.E);
    if (t === 'Ans') return lift(ans);
    if (t === 'PreAns') return lift(preAns);
    if (t === 'Ran#') return A.num(Math.floor(Math.random() * 1000) / 1000);
    if (t === 'i') {
      if (!complex) throw SYN_ERR;
      return C(0, 1);
    }
    if (VARS.includes(t)) return lift(vars[t] ?? 0);
    if (t === '(') {
      const v = expr();
      if (peek() === ')') next();
      return v;
    }
    if (LAZY.has(t)) return lazy(t);
    if (TLAZY[t]) return lazy(t, true);
    if (isOpen(t)) return template(t);
    if (t.endsWith('(') && FN[t]) {
      const args = [expr()];
      while (peek() === ',') {
        next();
        args.push(expr());
      }
      if (peek() === ')') next();
      return FN[t](...args);
    }
    throw SYN_ERR;
  };

  const postfix = () => {
    let v = primary();
    for (;;) {
      const t = peek();
      if (t === '!') {
        next();
        if (complex) throw MATH_ERR;
        v = fact(v);
      } else if (t === '%') {
        next();
        v = A.div(v, A.num(100));
      } else if (t === '⟦e10') {
        next();
        const [e] = slots(1);
        v = A.mul(v, A.num(10 ** re(e)));
      } else if (t === '×10^') {
        next();
        const neg = peek() === '−' || peek() === '-';
        if (neg) next();
        const e = number();
        v = A.mul(v, A.num(10 ** (neg ? -e : e)));
      } else if (t === '°') {
        if (complex) throw SYN_ERR;
        next();
        let d = v;
        if (isDigit(peek())) {
          const save = i;
          const m = number();
          if (peek() === '′') {
            next();
            d += m / 60;
            if (isDigit(peek())) {
              const save2 = i;
              const s = number();
              if (peek() === '″') {
                next();
                d += s / 3600;
              } else i = save2;
            }
          } else i = save;
        }
        v = (d * (Math.PI / 180)) / k;
      } else if (t === 'ʳ') {
        if (complex) throw SYN_ERR;
        next();
        v /= k;
     } else if (t === 'ᵍ') {
        if (complex) throw SYN_ERR;
        next();
        v = (v * (Math.PI / 200)) / k;
      } else if (CONV_FN[t]) {
        if (complex) throw SYN_ERR;
        next();
        v = chk(CONV_FN[t](v));
      } else break;
    }
    return v;
  };

  const power = () => {
    let b = postfix();
    while (peek() === '⟦sup') {
      next();
      const [e] = slots(1);
      b = A.pow(b, e);
    }
    if (peek() === '^') {
      next();
      return A.pow(b, unary());
    }
    return b;
  };

  const unary = () => {
    if (peek() === '−' || peek() === '-') {
      next();
      return A.neg(unary());
    }
    return power();
  };

  const perm = () => {
    let v = unary();
    for (;;) {
      const t = peek();
      if (t === 'nPr' || t === 'nCr') {
        if (complex) throw SYN_ERR;
        next();
        const r = unary();
        if (!Number.isInteger(v) || !Number.isInteger(r) || r < 0 || r > v) throw MATH_ERR;
        v = t === 'nPr' ? fact(v) / fact(v - r) : fact(v) / (fact(r) * fact(v - r));
      } else if (t === '∠') {
        if (!complex) throw SYN_ERR;
        next();
        const th = unary();
        v = C(v.re * Math.cos(th.re * k), v.re * Math.sin(th.re * k));
      } else break;
    }
    return v;
  };

  // Implicit multiplication binds tighter than × and ÷
  const implicit = () => {
    let v = perm();
    while (startsOperand(peek())) v = A.mul(v, perm());
    return v;
  };

  const term = () => {
    let v = implicit();
    for (;;) {
      const t = peek();
      if (t === '×') {
        next();
        v = A.mul(v, implicit());
      } else if (t === '÷') {
        next();
        v = A.div(v, implicit());
      } else break;
    }
    return v;
  };

  function expr() {
    let v = term();
    while (peek() === '+' || peek() === '−' || peek() === '-') {
      const op = next();
      const r = term();
      v = op === '+' ? A.add(v, r) : A.sub(v, r);
    }
    return v;
  }

  const result = expr();
  if (i < toks.length) throw SYN_ERR;
  if (complex) {
    if (!Number.isFinite(result.re) || !Number.isFinite(result.im)) throw MATH_ERR;
    const z = (x) => (Math.abs(x) < 1e-14 ? 0 : roundSig(x, 14));
    return C(z(result.re), z(result.im));
  }
  if (!Number.isFinite(result)) throw MATH_ERR;
  return roundSig(clean(result), 15);
}