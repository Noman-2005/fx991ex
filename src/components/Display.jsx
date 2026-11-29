import { memo, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import Expr, { ResultText } from './Expr';
import ModeMenu, { menuWindow } from './ModeMenu';
import { toText } from '../engine/tpl';
import { fmtValue } from '../engine/format';
import { evaluate } from '../engine/evaluate';
import { COLS, cellKey } from '../engine/spreadsheet';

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

  const BASE_TAG = { DEC: '[Dec]', HEX: '[Hex]', BIN: '[Bin]', OCT: '[Oct]' };

  return (
    <>
      {s.mode === 'base' && (
        <div className="lcd-base-tag">{BASE_TAG[s.base] || '[Dec]'}</div>
      )}
      <div className="lcd-expr" ref={box}>
        <Expr tokens={s.tokens} cur={s.cur} show={!s.fresh} ovr={s.ovr} curRef={cur} />
      </div>
      {s.mode === 'stat' && !s.result && !s.tokens.length ? (
        <div className="lcd-stat-idle">
          <div>Statistics</div>
          <div>{s.statStore.title}</div>
        </div>
      ) : (
        <div className="lcd-result">
          {s.result
            ? <ResultText text={s.result} />
            : (!s.tokens.length && (s.mode === 'matrix' ? 'Matrix' : s.mode === 'vector' ? 'Vector' : '\u00A0'))}
        </div>
      )}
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

function Overlay({ o, st, onOpenDesmos }) {
  if (o.type === 'sheetgrid') {
    if (o.subForm) {
      const sf = o.subForm;
      return (
        <>
          <div className="lcd-title">{sf.title}</div>
          {sf.fields.map((f, idx) => (
            <div key={f.l} className={`row${idx === sf.sel ? ' sel' : ''}`}>
              {f.l} {idx === 0 ? '=' : ':'}{f.v.join('')}
            </div>
          ))}
          {o.error && <div className="lcd-result err small">{o.error}</div>}
        </>
      );
    }

    const activeR = o.grabbing ? o.grabR : o.r;
    const activeC = o.grabbing ? o.grabC : o.c;
    const activeKey = cellKey(activeR, activeC);
    const activeCell = o.cells?.[activeKey];
    const visCols = [o.leftC, o.leftC + 1, o.leftC + 2];
    const visRows = [o.topR, o.topR + 1, o.topR + 2, o.topR + 3];

    let botText = '';
    if (o.grabbing) {
      botText = `${o.buf.join('')}${activeKey}`;
    } else if (o.editing) {
      botText = o.buf.join('');
    } else if (o.pasteMode) {
      botText = `${o.pasteMode === 'cut' ? 'Cut' : 'Copy'} -> [EXE]`;
    } else if (activeCell) {
      if (st.showCell === 'formula' && activeCell.formula) {
        botText = `=${activeCell.formula.join('')}`;
      } else if (activeCell.err) {
        botText = activeCell.err;
      } else if (activeCell.val !== null && activeCell.val !== undefined) {
        botText = fmtValue(activeCell.val, { ...st, io: 'Dec' });
      }
    }

    return (
      <div className="tbl-box">
        <div className="tbl-grid" style={{ gridTemplateColumns: '22px repeat(3, minmax(0, 1fr))' }}>
          <div className="tbl-hdr">{activeKey}</div>
          {visCols.map((ci) => (
            <div key={ci} className="tbl-hdr">{COLS[ci]}</div>
          ))}
          {visRows.map((ri) => (
            <div key={ri} className="tbl-row-wrap">
              <div className="tbl-idx">{ri + 1}</div>
              {visCols.map((ci) => {
                const k = cellKey(ri, ci);
                const cell = o.cells?.[k];
                const isSel = ri === activeR && ci === activeC;
                let txt = '';
                if (isSel && o.editing) txt = o.buf.join('');
                else if (cell) {
                  if (cell.err) txt = 'ERR';
                  else if (cell.val !== null && cell.val !== undefined) txt = fmtValue(cell.val, { ...st, io: 'Dec' });
                }
                return (
                  <div key={k} className={`tbl-cell${isSel ? ' sel' : ''}`}>
                    {txt}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        {o.error
          ? <div className="lcd-result err small">{o.error}</div>
          : <div className="lcd-result small-bot">{botText || '\u00A0'}</div>}
      </div>
    );
  }

  if (o.type === 'tablefunc') {
    const hasG = !!st.tableG;
    if (o.step === 'f' || o.step === 'g') {
      const toks = o.step === 'f' ? o.fToks : o.gToks;
      return (
        <>
          <div className="lcd-title">Table</div>
          <div className="lcd-expr">
            <span>{o.step === 'f' ? 'f(x)=' : 'g(x)='}</span>
            <Expr tokens={toks} cur={toks.length} show={true} ovr={false} />
          </div>
          {o.error && <div className="lcd-result err small">{o.error}</div>}
        </>
      );
    }
    if (o.step === 'range') {
      return (
        <>
          <div className="lcd-title">Table Range</div>
          {o.range.map((f, idx) => (
            <div key={f.l} className={`row${idx === o.rsel ? ' sel' : ''}`}>
              {f.l} :{shown(f)}
            </div>
          ))}
          {o.error && <div className="lcd-result err small">{o.error}</div>}
        </>
      );
    }

    const evalAt = (toks, x) => {
      if (!toks || !toks.length) return { txt: '—', raw: null };
      try {
        const v = evaluate(toks, { angle: st.angle, ans: 0, preAns: 0, vars: { x }, complex: false });
        return { txt: fmtValue(v, { ...st, io: 'Dec' }), raw: v };
      } catch {
        return { txt: 'ERROR', raw: null };
      }
    };

    const start = Math.max(0, Math.min(o.tr - 2, o.xs.length - 4));
    const visRows = Array.from({ length: Math.min(4, o.xs.length - start) }, (_, idx) => start + idx);
    const curX = o.xs[o.tr];
    const curCellVal = o.editing
      ? o.buf.join('')
      : o.tc === 0
        ? fmtValue(curX, { ...st, io: 'Dec' })
        : o.tc === 1
          ? evalAt(o.fToks, curX).txt
          : evalAt(o.gToks, curX).txt;

    return (
      <div className="tbl-box">
        <div
          className="tbl-grid"
          style={{ gridTemplateColumns: hasG ? '18px 1fr 1fr 1fr' : '22px 1fr 1.2fr' }}
        >
          <div className="tbl-hdr" />
          <div className="tbl-hdr">x</div>
          <div className="tbl-hdr">f(x)</div>
          {hasG && <div className="tbl-hdr">g(x)</div>}
          {visRows.map((ri) => {
            const xv = o.xs[ri];
            const fv = evalAt(o.fToks, xv);
            const gv = hasG ? evalAt(o.gToks, xv) : null;
            const xTxt = ri === o.tr && o.tc === 0 && o.editing ? o.buf.join('') : fmtValue(xv, { ...st, io: 'Dec' });
            return (
              <div key={ri} className="tbl-row-wrap">
                <div className="tbl-idx">{ri + 1}</div>
                <div className={`tbl-cell${ri === o.tr && o.tc === 0 ? ' sel' : ''}`}>{xTxt}</div>
                <div className={`tbl-cell${ri === o.tr && o.tc === 1 ? ' sel' : ''}`}>{fv.txt}</div>
                {hasG && <div className={`tbl-cell${ri === o.tr && o.tc === 2 ? ' sel' : ''}`}>{gv.txt}</div>}
              </div>
            );
          })}
        </div>
        {o.error
          ? <div className="lcd-result err small">{o.error}</div>
          : <div className="lcd-result small-bot">{curCellVal || '\u00A0'}</div>}
      </div>
    );
  }

  if (o.type === 'statres') {
    const start = o.page * 6;
    const slice = o.list.slice(start, start + 6);
    return (
      <div className="stat-res-grid">
        {slice.map(([k, val], i) => (
          <div key={i} className="stat-res-row">
            <span className="stat-rk">{k}</span>
            <span className="stat-rv">={Number.isFinite(val) ? fmtValue(val, { ...st, io: 'Dec' }) : 'ERROR'}</span>
          </div>
        ))}
      </div>
    );
  }

  if (o.type === 'statgrid') {
    const hasY = o.kind === '2';
    const hasFreq = !!st.statFreq;
    const cols = ['x', ...(hasY ? ['y'] : []), ...(hasFreq ? ['Freq'] : [])];
    const keys = ['x', ...(hasY ? ['y'] : []), ...(hasFreq ? ['f'] : [])];
    const totalRows = Math.max(o.rows.length + 1, o.r + 1);
    const start = Math.max(0, Math.min(o.r - 2, totalRows - 4));
    const visRows = Array.from({ length: Math.min(4, totalRows - start) }, (_, idx) => start + idx);

    const curRow = o.rows[o.r];
    const curRaw = curRow ? curRow[keys[o.c]] : undefined;
    const bottomText = o.editing
      ? (o.buf.length ? o.buf.join('') : '0')
      : (curRaw !== undefined ? fmtValue(curRaw, { ...st, io: 'Dec' }) : '');

    return (
      <div className="tbl-box">
        <div className="tbl-grid" style={{ gridTemplateColumns: `24px repeat(${cols.length}, minmax(0, 1fr))` }}>
          <div className="tbl-hdr" />
          {cols.map((cName) => (
            <div key={cName} className="tbl-hdr">{cName}</div>
          ))}
          {visRows.map((ri) => {
            const row = o.rows[ri];
            return (
              <div key={ri} className="tbl-row-wrap">
                <div className="tbl-idx">{ri + 1}</div>
                {keys.map((k, ci) => {
                  const isSel = ri === o.r && ci === o.c;
                  const val = row ? row[k] : undefined;
                  const txt = isSel && o.editing
                    ? (o.buf.length ? o.buf.join('') : '')
                    : (val !== undefined ? fmtValue(val, { ...st, io: 'Dec' }) : '');
                  return (
                    <div key={k} className={`tbl-cell${isSel ? ' sel' : ''}`}>
                      {txt}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        {o.error
          ? <div className="lcd-result err small">{o.error}</div>
          : <div className="lcd-result small-bot">{bottomText || '\u00A0'}</div>}
      </div>
    );
  }

  if (o.type === 'distlist') {
    const DIST_NAMES = { binPD: 'Binomial PD', binCD: 'Binomial CD', poiPD: 'Poisson PD', poiCD: 'Poisson CD' };
    if (o.step === 'params') {
      const isPoi = o.distType.startsWith('poi');
      const activeParams = isPoi ? [{ l: 'λ', v: o.params[0].v }] : o.params;
      return (
        <>
          <div className="lcd-title">{DIST_NAMES[o.distType]}</div>
          {activeParams.map((f, idx) => (
            <div key={f.l} className={`row${idx === o.psel ? ' sel' : ''}`}>
              {f.l} :{shown(f)}
            </div>
          ))}
          {o.error && <div className="lcd-result err small">{o.error}</div>}
        </>
      );
    }

    const isTable = o.step === 'table';
    const totalRows = isTable ? o.xs.length : Math.max(o.xs.length + 1, o.r + 1);
    const start = Math.max(0, Math.min(o.r - 2, totalRows - 4));
    const visRows = Array.from({ length: Math.min(4, totalRows - start) }, (_, idx) => start + idx);
    const curVal = o.editing
      ? (o.buf.length ? o.buf.join('') : '0')
      : (isTable ? fmtValue(o.probs[o.r] ?? 0, { ...st, io: 'Dec' }) : (o.xs[o.r] !== undefined ? fmtValue(o.xs[o.r], { ...st, io: 'Dec' }) : ''));

    return (
      <div className="tbl-box">
        <div className="dist-split">
          <div className="tbl-grid" style={{ gridTemplateColumns: '20px 1fr 1.25fr', flex: 1 }}>
            <div className="tbl-hdr" />
            <div className="tbl-hdr">x</div>
            <div className="tbl-hdr">P</div>
            {visRows.map((ri) => {
              const xVal = o.xs[ri];
              const pVal = o.probs[ri];
              const isSelX = !isTable && ri === o.r;
              const isSelP = isTable && ri === o.r;
              const xTxt = isSelX && o.editing
                ? (o.buf.length ? o.buf.join('') : '')
                : (xVal !== undefined ? fmtValue(xVal, { ...st, io: 'Dec' }) : '');
              const pTxt = isTable && pVal !== undefined ? fmtValue(pVal, { ...st, io: 'Dec' }) : '';
              return (
                <div key={ri} className="tbl-row-wrap">
                  <div className="tbl-idx">{ri + 1}</div>
                  <div className={`tbl-cell${isSelX ? ' sel' : ''}`}>{xTxt}</div>
                  <div className={`tbl-cell${isSelP ? ' sel' : ''}`}>{pTxt}</div>
                </div>
              );
            })}
          </div>
          <div className="dist-side">{DIST_NAMES[o.distType]}</div>
        </div>
        {o.error
          ? <div className="lcd-result err small">{o.error}</div>
          : <div className="lcd-result small-bot">{curVal || '\u00A0'}</div>}
      </div>
    );
  }

  if (o.type === 'mvgrid' || o.type === 'mvans') {
    const isAns = o.type === 'mvans';
    const curVal = o.data[o.r]?.[o.c] ?? 0;
    const bottomText = !isAns && o.editing
      ? (o.buf.length ? o.buf.join('') : '0')
      : fmtValue(curVal, { ...st, io: 'Dec' });

    return (
      <div className="mv-box">
        <div className="mv-top">
          <span className="mv-lbl">{o.name}=</span>
          <div className="mv-wrap">
            <span className="mv-brk">[</span>
            <div className="mv-grid" style={{ gridTemplateColumns: `repeat(${o.cols}, minmax(0, 1fr))` }}>
              {o.data.map((row, ri) =>
                row.map((cell, ci) => {
                  const isSel = ri === o.r && ci === o.c;
                  const txt = isSel && !isAns && o.editing
                    ? (o.buf.length ? o.buf.join('') : '')
                    : fmtValue(cell, { ...st, io: 'Dec' });
                  return (
                    <span key={`${ri}-${ci}`} className={`mv-cell${isSel ? ' sel' : ''}`}>
                      {txt || '0'}
                    </span>
                  );
                })
              )}
            </div>
            <span className="mv-brk">]</span>
          </div>
        </div>
        {o.error
          ? <div className="lcd-result err small">{o.error}</div>
          : <div className="lcd-result">{bottomText}</div>}
      </div>
    );
  }

  if (o.type === 'qr') return <QrScreen o={o} onOpenDesmos={onOpenDesmos} />;

  if (o.type === 'contrast') {
    return (
      <div className="contrast-screen">
        <div className="contrast-title">Contrast</div>
        <div className="contrast-cols">
          <div className="contrast-col">
            <div>Light</div>
            <div>[◄]</div>
          </div>
          <div className="contrast-col">
            <div>Dark</div>
            <div>[►]</div>
          </div>
        </div>
      </div>
    );
  }

  if (o.type === 'hits') {
    return (
      <div className="hits-screen">
        <div className="hits-title">Total Hits</div>
        <div className="hits-sub">Users Count:</div>
        <div className="hits-val">
          {o.count.toLocaleString()}
        </div>
      </div>
    );
  }

  if (o.type === 'menu' && o.id === 'main') return <ModeMenu o={o} />;

  if (o.type === 'menu') {
    if (o.grid2) {
      return (
        <>
          {o.prompt && o.prompt.map((t, i) => (
            <div key={i} className="row big">{t}</div>
          ))}
          <div className="menu-grid2">
            {o.items.map((it, k) => (
              <div key={k} className={`row big${k === o.sel ? ' sel' : ''}`}>
                {k + 1}:{it.l}
              </div>
            ))}
          </div>
        </>
      );
    }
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
          <div className="paged-list" style={{ justifyContent: 'flex-start' }}>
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

  if (o.type === 'form' && (o.id === 'poly' || o.id === 'ineq')) {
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
                {pw > 0 ? <span>{`x${SUP[pw] || ''}+`}</span> : (o.op ? <span>{`${o.op}0`}</span> : null)}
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

  if (o.type === 'form' && o.id === 'ratio') {
    const isT1 = o.fp.t === 1;
    const curF = o.fields[o.sel];
    const cell = (idx) => (
      <span className={`poly-cell ratio-cell${idx === o.sel ? ' sel' : ''}`}>
        {o.fields[idx].v.length ? shown(o.fields[idx]) : '0'}
      </span>
    );
    return (
      <>
        <div className="ratio-body">
          {cell(0)}
          <span>:</span>
          {cell(1)}
          <span>=</span>
          {isT1 ? (
            <>
              <span>X</span>
              <span>:</span>
              {cell(2)}
            </>
          ) : (
            <>
              {cell(2)}
              <span>:</span>
              <span>X</span>
            </>
          )}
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

function Display({ s, onOpenDesmos }) {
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
  } else if (o.type === 'contrast') {
    const curLvl = typeof s.st.contrast === 'number' ? s.st.contrast : 5;
    leftOn = curLvl > 1;
    rightOn = curLvl < 9;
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

  const lvl = typeof s.st.contrast === 'number' ? s.st.contrast : 5;
  const cVal = (0.55 + (lvl - 1) * 0.14).toFixed(2);
  const bVal = (1.18 - (lvl - 1) * 0.045).toFixed(2);

  return (
    <div
      className={`lcd${s.st.font === 'small' ? ' font-small' : ''}`}
      style={{ filter: `contrast(${cVal}) brightness(${bVal})` }}
    >
      <div className="lcd-flags">
        <span className={s.shift ? 'on' : ''}>S</span>
        <span className={s.alpha ? 'on' : ''}>A</span>
        <span className={s.vars.M !== 0 ? 'on' : ''}>M</span>
        <span className={s.storing ? 'on' : ''}>STO</span>
       <span className={`math-io-flag${s.st.io === 'Math' ? ' on' : ''}`}>
  <svg viewBox="0 0 36 24" className="math-io-icon" aria-hidden="true">
    {/* Radical sign (√) */}
    <path
      d="M2 12.5 L4.2 10.8 L7.5 20.5 L12.5 3.5 L25.5 3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Box with right-side gap for the pencil tip */}
    <path
      d="M23.5 11.2 L23.5 8 L14 8 L14 21.2 L23.5 21.2 L23.5 18.8"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Pencil tip */}
    <polygon points="19.5,18.2 21.2,14.2 23.6,16.6" fill="currentColor" />
    {/* Pencil body */}
    <polygon points="22.1,13.3 29.4,6 31.8,8.4 24.5,15.7" fill="currentColor" />
    {/* Pencil eraser end */}
    <path
      d="M30.4 5 L31.6 3.8 C32.2 3.2 33.1 3.2 33.7 3.8 L34.2 4.3 C34.8 4.9 34.8 5.8 34.2 6.4 L33 7.6 Z"
      fill="currentColor"
    />
  </svg>
</span>
        <span className={s.mode !== 'base' && s.st.angle === 'DEG' ? 'on' : ''}>D</span>
        <span className={s.mode !== 'base' && s.st.angle === 'RAD' ? 'on' : ''}>R</span>
        <span className={s.mode !== 'base' && s.st.angle === 'GRA' ? 'on' : ''}>G</span>
        <span className={s.st.fmt.t === 'fix' ? 'on' : ''}>FIX</span>
        <span className={s.st.fmt.t === 'sci' ? 'on' : ''}>SCI</span>
        <span className={s.engOn ? 'on' : ''}>E</span>
        <span className={s.mode === 'complex' ? 'on' : ''}>i</span>
        <span className={s.mode === 'complex' && s.st.cpx === 'polar' ? 'on' : ''}>∠</span>
        {s.mode !== 'base' && MODE_NAMES[s.mode] && (
          <span className="on">{MODE_NAMES[s.mode]}</span>
        )}
        <span className={s.ovr ? 'on' : ''}>OVR</span>
        <span className="arrows">
          <span className={`arr l${leftOn ? ' on' : ''}`} />
          <span className={`arr u${upOn ? ' on' : ''}`} />
          <span className={`arr d${downOn ? ' on' : ''}`} />
          <span className={`arr r${rightOn ? ' on' : ''}`} />
        </span>
      </div>
      {s.overlay
        ? <Overlay o={s.overlay.type === 'sheetgrid' ? { ...s.overlay, cells: s.sheetStore.cells } : s.overlay} st={s.st} onOpenDesmos={onOpenDesmos} />
        : <Main s={s} />}
    </div>
  );
}

// Re-render only when the calculator state really changes
export default memo(Display);