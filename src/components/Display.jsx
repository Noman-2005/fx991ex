import { useEffect, useRef } from 'react';

const MODE_NAMES = {
  calculate: '', complex: 'CMPLX', base: 'BASE', matrix: 'MAT', vector: 'VCT', stat: 'STAT',
  dist: 'DIST', sheet: 'SHEET', table: 'TABLE', eq: 'EQN', ineq: 'INEQ', ratio: 'RATIO',
};

const label = (i) => (i < 9 ? String(i + 1) : 'ABC'[i - 9]);
const shown = (f) => {
  const s = f.v.join('');
  return s.length > 18 ? `…${s.slice(-17)}` : s;
};

function Main({ s }) {
  const box = useRef(null);
  const cur = useRef(null);

  // Keep the cursor visible in the long expression
  useEffect(() => {
    if (box.current && cur.current) {
      box.current.scrollLeft = Math.max(0, cur.current.offsetLeft - box.current.clientWidth * 0.7);
    }
  }, [s.tokens, s.cur]);

  return (
    <>
      <div className="lcd-expr" ref={box}>
        {s.tokens.slice(0, s.cur).join('')}
        {!s.fresh && <i ref={cur} className={s.ovr ? 'cursor block' : 'cursor'} />}
        {s.tokens.slice(s.cur).join('')}
      </div>
      <div className={s.error ? 'lcd-result err' : 'lcd-result'}>{s.error || s.result || '\u00A0'}</div>
      {s.extra.map((e, i) => (
        <div key={i} className="lcd-extra">{e}</div>
      ))}
    </>
  );
}

function Overlay({ o }) {
  if (o.type === 'menu') {
    const start = Math.max(0, Math.min(o.sel - 1, o.items.length - 4));
    return (
      <>
        <div className="lcd-title">{o.title}</div>
        {o.items.slice(start, start + 4).map((it, k) => (
          <div key={start + k} className={`row${start + k === o.sel ? ' sel' : ''}`}>
            {label(start + k)}:{it.l}
          </div>
        ))}
      </>
    );
  }
  if (o.type === 'form') {
    const start = Math.max(0, Math.min(o.sel - 1, o.fields.length - 4));
    return (
      <>
        <div className="lcd-title">{o.title}</div>
        {o.fields.slice(start, start + 4).map((f, k) => (
          <div key={start + k} className={`row${start + k === o.sel ? ' sel' : ''}`}>
            {f.l}={shown(f)}
          </div>
        ))}
        {o.error && <div className="lcd-result err small">{o.error}</div>}
      </>
    );
  }
  return (
    <>
      <div className="lcd-title">
        {o.title} {o.top > 0 ? '▲' : ''}
        {o.top + 4 < o.lines.length ? '▼' : ''}
      </div>
      {o.lines.slice(o.top, o.top + 4).map((l, i) => (
        <div key={i} className="row">{l}</div>
      ))}
    </>
  );
}

export default function Display({ s }) {
  const angle = s.st.angle[0];
  return (
    <div className="lcd">
      <div className="lcd-flags">
        <span className={s.shift ? 'on' : ''}>S</span>
        <span className={s.alpha ? 'on' : ''}>A</span>
        <span className={s.vars.M !== 0 ? 'on' : ''}>M</span>
        <span className={s.storing ? 'on' : ''}>STO</span>
        <span className="on">{angle}</span>
        <span className="on">{s.mode === 'base' ? s.base : MODE_NAMES[s.mode]}</span>
        <span className={s.ovr ? 'on' : ''}>OVR</span>
      </div>
      {s.overlay ? <Overlay o={s.overlay} /> : <Main s={s} />}
    </div>
  );
}