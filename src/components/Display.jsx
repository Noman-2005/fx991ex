import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import Expr, { ResultText } from './Expr';
import ModeMenu, { menuWindow } from './ModeMenu';
import { toText } from '../engine/tpl';

const MODE_NAMES = {
  calculate: '', complex: 'CMPLX', base: 'BASE', matrix: 'MAT', vector: 'VCT', stat: 'STAT',
  dist: 'DIST', sheet: 'SHEET', table: 'TABLE', eq: 'EQN', ineq: 'INEQ', ratio: 'RATIO',
};

const label = (i) => (i < 9 ? String(i + 1) : 'ABC'[i - 9]);
const shown = (f) => {
  const s = toText(f.v);
  return s.length > 18 ? `…${s.slice(-17)}` : s;
};

function Main({ s }) {
  const box = useRef(null);
  const cur = useRef(null);

  // Keep the cursor visible in the long expression
  useEffect(() => {
    if (box.current && cur.current) {
      const b = box.current;
      const x = cur.current.getBoundingClientRect().left - b.getBoundingClientRect().left + b.scrollLeft;
      b.scrollLeft = Math.max(0, x - b.clientWidth * 0.7);
    }
  }, [s.tokens, s.cur]);

 if (s.error) {
    return (
      <div className="lcd-err-screen">
        <div className="err-title">{s.error}</div>
        <div className="err-opts">
          <div className="err-row">
            <span className="err-key">[AC]</span>
            <span>:Cancel</span>
          </div>
          <div className="err-row">
            <span className="err-key">[◄][►]</span>
            <span>:Goto</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="lcd-expr" ref={box}>
        <Expr tokens={s.tokens} cur={s.cur} show={!s.fresh} ovr={s.ovr} curRef={cur} />
      </div>
      <div className="lcd-result">
        {s.result ? <ResultText text={s.result} /> : '\u00A0'}
      </div>
      {s.extra.map((e, i) => (
        <div key={i} className="lcd-extra">{e}</div>
      ))}
    </>
  );
}
// ফলাফল পর্দার চেয়ে বড় হলে ◄ ► দিয়ে শুরু/শেষ অংশ দেখানো হয়
function StepValue({ text, end }) {
  const box = useRef(null);
  const [over, setOver] = useState(false);

  useEffect(() => {
    const b = box.current;
    if (!b) return;
    const o = b.scrollWidth > b.clientWidth + 1;
    setOver(o);
    b.scrollLeft = o && end ? b.scrollWidth : 0;
  }, [text, end]);

  return (
    <div className="step-val">
      {over && end && <span className="step-arr l">◄</span>}
      <div className="step-scroll" ref={box}>
        <ResultText text={text} />
      </div>
      {over && !end && <span className="step-arr r">►</span>}
    </div>
  );
}
function QrScreen({ o, onOpenDesmos }) {
  const [src, setSrc] = useState('');
  const graphUrl = `${window.location.origin}${window.location.pathname}?desmos=${encodeURIComponent(o.latex)}`;

  useEffect(() => {
    QRCode.toDataURL(graphUrl, {
      margin: 1,
      width: 112,
      color: { dark: '#1a1f14', light: '#c9d1bd' },
    }).then(setSrc);
  }, [graphUrl]);

  const handleClick = (e) => {
    if (onOpenDesmos) {
      e.preventDefault();
      onOpenDesmos(o.latex);
    }
  };

  return (
    <div className="lcd-qr">
      {src && (
        <a href={graphUrl} onClick={handleClick} title="Open in Desmos">
          <img src={src} alt="QR Code" className="qr-img" />
        </a>
      )}
      <div className="qr-info">
        <div className="qr-title">QR Code</div>
        <div className="qr-hint">Scan or Click<br />for Desmos</div>
      </div>
    </div>
  );
}

function Overlay({ o, onOpenDesmos }) {
  if (o.type === 'qr') return <QrScreen o={o} onOpenDesmos={onOpenDesmos} />;
  if (o.type === 'menu' && o.id === 'main') return <ModeMenu o={o} />;
    if (o.type === 'menu') {
    if (o.prompt) {
      return (
        <>
          {o.prompt.map((t, i) => (
            <div key={i} className="row big">{t}</div>
          ))}
        </>
      );
    }
    if (o.paged) {
      const page = Math.floor(o.sel / 4);
      const totalPages = Math.ceil(o.items.length / 4);
      const start = page * 4;
      const barH = 100 / totalPages;
      const barTop = page * barH;
      return (
        <div className="paged-menu">
          <div className="paged-list">
            {o.items.slice(start, start + 4).map((it, k) => (
              <div key={start + k} className={`row${start + k === o.sel ? ' sel' : ''}`}>
                {k + 1}:{it.l}
              </div>
            ))}
          </div>
          <div className="scrollbar">
            <div className="thumb" style={{ height: `${barH}%`, top: `${barTop}%` }} />
          </div>
        </div>
      );
    }
   const start = Math.max(0, Math.min(o.sel - 1, o.items.length - 4));
    return (
      <>
                {o.title && <div className="lcd-title">{o.title}</div>}
        {o.items.slice(start, start + 4).map((it, k) => (
          <div key={start + k} className={`row${!o.ask && start + k === o.sel ? ' sel' : ''}${o.title ? '' : ' big'}`}>
            {label(start + k)}:{it.l}
          </div>
        ))}
      </>
    );
  }
    if (o.type === 'form' && o.id === 'sim') {
    const n = o.fp.n;
    const VAR = 'xyzt';
    const curF = o.fields[o.sel];
    const cw = n === 2 ? '7ch' : n === 3 ? '5.2ch' : '4.2ch';
    const fs = n === 2 ? 15 : n === 3 ? 14 : 12;
    return (
      <>
        <div className="sim-body" style={{ '--cw': cw, fontSize: `${fs}px` }}>
          <span className="sim-brace" style={{ transform: `scaleY(${n * 0.95})` }}>{'{'}</span>
          <div className="sim-rows">
            {Array.from({ length: n }, (_, r) => (
              <div key={r} className="sim-row">
                {Array.from({ length: n + 1 }, (__, j) => {
                  const idx = r * (n + 1) + j;
                  const f = o.fields[idx];
                  const cell = (
                    <span className={`poly-cell sim-cell${idx === o.sel ? ' sel' : ''}`}>
                      {f.v.length ? shown(f) : '0'}
                    </span>
                  );
                  if (j < n) {
                    return (
                      <span key={j} className="poly-term">
                        {cell}
                        {VAR[j]}
                        {j < n - 1 ? ' +' : '='}
                      </span>
                    );
                  }
                  return <span key={j} className="sim-rhs">{cell}</span>;
                })}
              </div>
            ))}
          </div>
        </div>
        {o.error
          ? <div className="lcd-result err small">{o.error}</div>
          : <div className="lcd-result">{curF.v.length ? shown(curF) : '0'}</div>}
      </>
    );
  }
    if (o.type === 'form' && o.id === 'poly') {
    const n = o.fields.length - 1;
    const SUP = { 2: '²', 3: '³', 4: '⁴' };
    const curF = o.fields[o.sel];
    return (
      <>
        <div className="poly-head">{o.head}</div>
        <div className="poly-body">
          {o.fields.map((f, i) => {
            const pw = n - i;
            return (
              <span key={i} className="poly-term">
                <span className={`poly-cell${i === o.sel ? ' sel' : ''}`}>{f.v.length ? shown(f) : '0'}</span>
                {pw > 0 && <span>{`x${SUP[pw] || ''}+`}</span>}
              </span>
            );
          })}
        </div>
        {o.error
          ? <div className="lcd-result err small">{o.error}</div>
          : <div className="lcd-result">{curF.v.length ? shown(curF) : '0'}</div>}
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
    if (o.steps) {
    const st = o.steps[o.page];
    return (
      <>
                {st.head && <div className="steps-head">{st.head}</div>}
        <div className={`steps-label${st.head ? '' : ' top'}`}>{st.l}</div>
                <StepValue text={st.v} end={!!o.end} />
      </>
    );
  }
 if (o.expr) {
    return (
      <>
        <div className="lcd-expr">
          <Expr tokens={o.expr} cur={0} show={false} ovr={false} />
        </div>
        <div style={{ marginTop: 'auto' }}>
          {o.lines.map((l, i) => (
            <div key={i} className="row" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '21px', lineHeight: '26px' }}>
              <span>{l.l}</span>
              <span><ResultText text={l.r} /></span>
            </div>
          ))}
        </div>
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

export default function Display({ s, onOpenDesmos }) {
  if (s.power === 'off') {
    return <div className="lcd lcd-off" />;
  }
  if (s.power === 'off-logo') {
    return (
      <div className="lcd lcd-off">
        <div className="casio-logo">CASIO</div>
      </div>
    );
  }
  const o = s.overlay;
  const mw = o && o.type === 'menu' && o.id === 'main' ? menuWindow(o) : null;

  let leftOn = false;
  let rightOn = false;
  let upOn = false;
  let downOn = false;

  if (!o) {
    leftOn = !s.fresh && s.cur > 0;
    rightOn = !s.fresh && s.cur < s.tokens.length;
    upOn = s.hist.length > 0 && (s.hidx === -1 || s.hidx > 0);
    downOn = s.hidx !== -1 && s.hidx < s.hist.length - 1;
  } else if (o.type === 'menu') {
    if (mw) {
      upOn = mw.up;
      downOn = mw.down;
      leftOn = o.sel > 0;
      rightOn = o.sel < o.items.length - 1;
    } else if (o.paged) {
      const page = Math.floor(o.sel / 4);
      const totalPages = Math.ceil(o.items.length / 4);
      upOn = page > 0;
      downOn = page < totalPages - 1;
    } else if (!o.ask && o.items.length > 4) {
      upOn = o.sel > 0;
      downOn = o.sel < o.items.length - 1;
    }
  } else if (o.type === 'form') {
    upOn = o.sel > 0;
    downOn = o.sel < o.fields.length - 1;
    } else if (o.type === 'result' && o.steps) {
    upOn = o.page > 0;
    downOn = o.page < o.steps.length - 1;
  } else if (o.type === 'result' && !o.expr) {
    upOn = o.top > 0;
    downOn = o.top + 4 < o.lines.length;
  }

  return (
    <div className="lcd">
      <div className="lcd-flags">
        <span className={s.shift ? 'on' : ''}>S</span>
        <span className={s.alpha ? 'on' : ''}>A</span>
        <span className={s.vars.M !== 0 ? 'on' : ''}>M</span>
                <span className={s.storing ? 'on' : ''}>STO</span>
        <span className={s.st.io === 'Math' ? 'on' : ''}>√▯✎</span>
        <span className={s.mode !== 'base' && s.st.angle === 'DEG' ? 'on' : ''}>D</span>
        <span className={s.mode !== 'base' && s.st.angle === 'RAD' ? 'on' : ''}>R</span>
        <span className={s.mode !== 'base' && s.st.angle === 'GRA' ? 'on' : ''}>G</span>
        <span className={s.st.fmt.t === 'fix' ? 'on' : ''}>FIX</span>
        <span className={s.st.fmt.t === 'sci' ? 'on' : ''}>SCI</span>
        <span className={s.engOn ? 'on' : ''}>E</span>
        <span className={s.mode === 'complex' ? 'on' : ''}>i</span>
        <span className={s.mode === 'complex' && s.st.cpx === 'polar' ? 'on' : ''}>∠</span>
        {(s.mode === 'base' || MODE_NAMES[s.mode]) && (
          <span className="on">{s.mode === 'base' ? s.base : MODE_NAMES[s.mode]}</span>
        )}
        <span className={s.ovr ? 'on' : ''}>OVR</span>
        <span className="arrows">
          <span className={`arr l${leftOn ? ' on' : ''}`} />
          <span className={`arr u${upOn ? ' on' : ''}`} />
          <span className={`arr d${downOn ? ' on' : ''}`} />
          <span className={`arr r${rightOn ? ' on' : ''}`} />
        </span>
      </div>
      {s.overlay ? <Overlay o={s.overlay} onOpenDesmos={onOpenDesmos} /> : <Main s={s} />}
    </div>
  );
}