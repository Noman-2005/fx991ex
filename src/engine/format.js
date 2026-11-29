export const roundSig = (n, d = 15) =>
  n === 0 || !Number.isFinite(n) ? n : parseFloat(n.toPrecision(d));

const minus = (s) => s.replace(/-/g, '−');

// Continued-fraction approximation (ClassWiz 3-digit max denominator): returns [numerator, denominator] or null
export function toFraction(x, maxDen = 999) {
  if (!Number.isFinite(x) || Number.isInteger(x)) return null;
  const ax = Math.abs(x);
  if (ax > 1e6 || ax < 1e-6) return null;
  let h1 = 1, h0 = 0, k1 = 0, k0 = 1, b = ax;
  for (let n = 0; n < 30; n++) {
    const a = Math.floor(b);
    [h1, h0] = [a * h1 + h0, h1];
    [k1, k0] = [a * k1 + k0, k1];
    if (k1 > maxDen) return null;
    if (Math.abs(ax - h1 / k1) <= 1e-10 * ax) return [x < 0 ? -h1 : h1, k1];
    const fr = b - a;
    if (fr < 1e-15) break;
    b = 1 / fr;
  }
  return null;
}

const fracStr = ([p, q], st) => {
  const a = Math.abs(p);
  const sign = p < 0 ? '−' : '';
  if (st.frac === 'mixed' && a > q) {
    const w = Math.floor(a / q);
    return `${sign}${w} ${a - w * q}/${q}`;
  }
  return `${sign}${a}/${q}`;
};

const group = (s) => {
  const [i, f] = s.split('.');
  const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return f === undefined ? g : `${g}.${f}`;
};

const sci = (n, digits) => {
  const [m, e] = n.toExponential(digits).split('e');
  return `${minus(m)}×10^${minus(String(parseInt(e, 10)))}`;
};

const sciNorm = (n) => {
  const [m, e] = n.toExponential(9).split('e');
  return `${minus(String(parseFloat(m)))}×10^${minus(String(parseInt(e, 10)))}`;
};

const plain = (r) => {
  const s = String(r);
  if (!/e/.test(s)) return minus(s);
  return minus(r.toFixed(15).replace(/0+$/, '').replace(/\.$/, ''));
};

const eng = (n) => {
  if (n === 0) return '0';
  const e3 = Math.floor(Math.floor(Math.log10(Math.abs(n))) / 3) * 3;
  const m = roundSig(n / 10 ** e3, 10);
  return e3 === 0 ? minus(String(m)) : `${minus(String(m))}×10^${minus(String(e3))}`;
};

// st: settings { io, fmt, frac, sep, eng }
export function fmtReal(n, st, flip = false) {
  if (!Number.isFinite(n)) return 'Math ERROR';
  if (Math.abs(n) < 1e-14) n = 0;
  let s;
  const wantFrac = (st.io === 'Math') !== flip;
  const fr = wantFrac && !Number.isInteger(n) ? toFraction(n) : null;
  if (st.eng) {
    s = eng(n);
  } else if (fr) {
    s = fracStr(fr, st);
  } else {
    const f = st.fmt;
    if (f.t === 'fix') {
      if (Math.abs(n) >= 1e10) s = sci(n, 9);
      else {
        const t = n.toFixed(f.n);
        s = minus(Number(t) === 0 ? t.replace('-', '') : t);
      }
    } else if (f.t === 'sci') {
      s = sci(n, f.n === 0 ? 9 : f.n - 1);
    } else {
      const r = roundSig(n, 10);
      const lim = f.n === 2 ? 1e-9 : 1e-2;
      s = r !== 0 && (Math.abs(r) >= 1e10 || Math.abs(r) < lim) ? sciNorm(r) : plain(r);
    }
  }
  return st.sep && !s.includes('×10^') && !s.includes('/') ? group(s) : s;
}
// r এর বর্গ পূর্ণসংখ্যা হলে (যেমন √5, 2√2) সেটা বর্গমূল আকারে দেয়, নাহলে null
const surd = (r) => {
  const n2 = r * r;
  const n = Math.round(n2);
  if (n < 2 || n > 9999 || Math.abs(n2 - n) > 1e-9 * n) return null;
  let k = 1;
  let m = n;
  for (let d = 2; d * d <= m; d++) {
    while (m % (d * d) === 0) {
      m /= d * d;
      k *= d;
    }
  }
  if (m === 1) return null;
  return `${k > 1 ? k : ''}√${m}`;
};
// Value may be a number or a complex { re, im }
export function fmtValue(v, st, flip = false) {
  if (typeof v === 'number') return fmtReal(v, st, flip);
  const z = (x) => (Math.abs(x) < 1e-13 ? 0 : roundSig(x, 12));
  const re = z(v.re);
  const im = z(v.im);
    if (st.cpx === 'polar') {
    const k = st.angle === 'DEG' ? Math.PI / 180 : st.angle === 'GRA' ? Math.PI / 200 : 1;
    const r = Math.hypot(re, im);
    const useMath = (st.io === 'Math') !== flip;
    const rText = (useMath ? surd(r) : null) ?? fmtReal(r, st, flip);
    // কোণ সবসময় দশমিকে দেখানো হয় (ভগ্নাংশ নয়)
    const aText = fmtReal(Math.atan2(im, re) / k, { ...st, io: 'Dec' });
    return `${rText}∠${aText}`;
  }
  if (im === 0) return fmtReal(re, st, flip);
  const imS = Math.abs(im) === 1 ? '' : fmtReal(Math.abs(im), st, flip);
  if (re === 0) return `${im < 0 ? '−' : ''}${imS}i`;
  return `${fmtReal(re, st, flip)}${im < 0 ? '−' : '+'}${imS}i`;
}

// Number -> list of key tokens (used by CONST and form prefill)
export function numToks(n) {
  const a = roundSig(Math.abs(n), 10);
  const ex = a === 0 ? 0 : Math.floor(Math.log10(a));
  let t;
  if (ex >= -3 && ex <= 9) {
    t = [...String(a)];
  } else {
    const [m, e] = a.toExponential().split('e');
    const x = parseInt(e, 10);
    t = [...m, '⟦e10', ...(x < 0 ? ['−'] : []), ...String(Math.abs(x)), '⟧'];
  }
  return n < 0 ? ['−', ...t] : t;
}