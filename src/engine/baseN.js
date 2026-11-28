import { MATH_ERR, SYN_ERR } from './evaluate';

const RADIX = { BIN: 2, OCT: 8, DEC: 10, HEX: 16 };

// Base-N evaluator, 32-bit signed integers
export function evalBase(toks, base) {
  const r = RADIX[base];
  let i = 0;
  const peek = () => toks[i];
  const next = () => toks[i++];

  const number = () => {
    let s = '';
    while (i < toks.length && /^[0-9A-F]$/.test(toks[i])) s += toks[i++];
    if (!s) throw SYN_ERR;
    for (const ch of s) if (parseInt(ch, 16) >= r) throw SYN_ERR;
    const v = parseInt(s, r);
    if (v > (r === 10 ? 2147483647 : 0xffffffff)) throw MATH_ERR;
    return v | 0;
  };

  const primary = () => {
    const t = peek();
    if (t === undefined) throw SYN_ERR;
    if (/^[0-9A-F]$/.test(t)) return number();
    next();
    if (t === '(') {
      const v = orLevel();
      if (peek() === ')') next();
      return v;
    }
    if (t === 'Not(') {
      const v = orLevel();
      if (peek() === ')') next();
      return ~v;
    }
    if (t === 'Neg(') {
      const v = orLevel();
      if (peek() === ')') next();
      return -v | 0;
    }
    throw SYN_ERR;
  };

  const unary = () => {
    if (peek() === '−') {
      next();
      return -unary() | 0;
    }
    return primary();
  };

  const mulLevel = () => {
    let v = unary();
    for (;;) {
      if (peek() === '×') {
        next();
        v = Math.imul(v, unary());
      } else if (peek() === '÷') {
        next();
        const d = unary();
        if (d === 0) throw MATH_ERR;
        v = Math.trunc(v / d) | 0;
      } else break;
    }
    return v;
  };

  const addLevel = () => {
    let v = mulLevel();
    while (peek() === '+' || peek() === '−') {
      const op = next();
      const q = mulLevel();
      v = op === '+' ? (v + q) | 0 : (v - q) | 0;
    }
    return v;
  };

  const andLevel = () => {
    let v = addLevel();
    while (peek() === 'and') {
      next();
      v &= addLevel();
    }
    return v;
  };

  function orLevel() {
    let v = andLevel();
    while (['or', 'xor', 'xnor'].includes(peek())) {
      const op = next();
      const q = andLevel();
      v = op === 'or' ? v | q : op === 'xor' ? v ^ q : ~(v ^ q);
    }
    return v;
  }

  const result = orLevel();
  if (i < toks.length) throw SYN_ERR;
  return result;
}

export function fmtBase(v, base) {
  if (base === 'DEC') return String(v).replace('-', '−');
  return (v >>> 0).toString(RADIX[base]).toUpperCase();
}