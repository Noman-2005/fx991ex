import { parseTree } from '../engine/tpl';

// Natural-display renderer: draws the flat token array as 2D math
// (stacked fractions, radicals, superscripts, integral/sigma limits ...)

const SHOW = { nPr: 'P', nCr: 'C' };

// Tokens after which "x^□" has no base of its own, so an empty base box is shown
const NO_BASE = new Set(['+', '−', '-', '×', '÷', '^', 'nPr', 'nCr', 'and', 'or', 'xor', 'xnor', '=', ',', '∠', '(']);
const hasBase = (n) => !!n && (n.kind === 'tpl' || !(NO_BASE.has(n.t) || n.t.endsWith('(')));

function Cur({ c }) {
  return <i ref={c.ref} className={c.ovr ? 'cursor block' : 'cursor'} />;
}

// Contents of one slot (or of the whole line when `top`)
function Slot({ slot, c, top = false }) {
  const { nodes, start, end } = slot;
  if (!nodes.length) {
    const cur = c.show && c.cur === start;
    if (top) return cur ? <Cur c={c} /> : null;
    return <span className="box">{cur && <Cur c={c} />}</span>;
  }
  const out = [];
  nodes.forEach((n, k) => {
    const idx = n.kind === 'tok' ? n.i : n.open;
    if (c.show && c.cur === idx) out.push(<Cur key={`c${idx}`} c={c} />);
    if (n.kind === 'tok') {
      out.push(<span key={idx}>{SHOW[n.t] ?? n.t}</span>);
    } else {
      if (n.name === '⟦sup' && !hasBase(nodes[k - 1])) out.push(<span key={`b${idx}`} className="box" />);
      out.push(<Tpl key={idx} n={n} c={c} />);
    }
  });
  if (c.show && c.cur === end) out.push(<Cur key="end" c={c} />);
  return <>{out}</>;
}

function Tpl({ n, c }) {
  const S = (i, cls = '') => (
    <span className={`slot ${cls}`.trim()}>
      <Slot slot={n.slots[i]} c={c} />
    </span>
  );

  switch (n.name) {
    case '⟦frac':
      return <span className="t-frac">{S(0, 'num')}{S(1, 'den')}</span>;
    case '⟦mix':
      return (
        <span className="t-mix">
          {S(0)}
          <span className="t-frac">{S(1, 'num')}{S(2, 'den')}</span>
        </span>
      );
    case '⟦sqrt':
      return <span className="t-root"><span className="rs">√</span><span className="rad">{S(0)}</span></span>;
    case '⟦cbrt':
      return (
        <span className="t-root">
          <span className="idx">3</span><span className="rs">√</span><span className="rad">{S(0)}</span>
        </span>
      );
    case '⟦nroot':
      return (
        <span className="t-root">
          <span className="idx">{S(0, 'sm')}</span><span className="rs">√</span><span className="rad">{S(1)}</span>
        </span>
      );
    case '⟦sup':
      return <span className="sup">{S(0, 'sm')}</span>;
    case '⟦e10':
      return <><span>×10</span><span className="sup">{S(0, 'sm')}</span></>;
    case '⟦logb':
      return <span className="t-fn">log<span className="sub">{S(0, 'sm')}</span>({S(1)})</span>;
    case '⟦abs':
      return <span className="t-fn"><span className="bar">|</span>{S(0)}<span className="bar">|</span></span>;
    case '⟦int':
      return (
        <span className="t-int">
          <span className="big">∫</span>
          <span className="lims">{S(2, 'sm')}{S(1, 'sm')}</span>
          {S(0)}
          <span>d<i>x</i></span>
        </span>
      );
    case '⟦sum':
      return (
        <span className="t-sum">
          <span className="sigma">
            {S(2, 'sm')}
            <span className="big">Σ</span>
            <span className="lo"><span className="sm">x=</span>{S(1, 'sm')}</span>
          </span>
          (<span>{S(0)}</span>)
        </span>
      );
    case '⟦ddx':
      return (
        <span className="t-ddx">
          <span className="t-frac mini"><span className="slot num">d</span><span className="slot den">dx</span></span>
          ({S(0)})
          <span className="bar">|</span>
          <span className="sub"><span className="sm">x=</span>{S(1, 'sm')}</span>
        </span>
      );
    default:
      return <span>{n.name}</span>;
  }
}

export default function Expr({ tokens, cur, show, ovr, curRef }) {
  const nodes = parseTree(tokens);
  const c = { cur, show, ovr, ref: curRef };
  return (
    <span className="line">
      <Slot slot={{ nodes, start: 0, end: tokens.length }} c={c} top />
    </span>
  );
}

// Results: stacked fractions and ×10ˣ with a real superscript
export function ResultText({ text }) {
  const rt = /^(−?)(\d*)√(\d+)(∠.*)?$/.exec(text);
  if (rt) {
    return (
      <>
        {rt[1]}
        {rt[2]}
        <span className="t-root">
          <span className="rs">√</span>
          <span className="rad">{rt[3]}</span>
        </span>
        {rt[4]}
      </>
    );
  }
  const f = /^(−?)(?:(\d[\d,]*) )?([\d,]+)\/([\d,]+)$/.exec(text);
  if (f) {
    return (
      <>
        {f[1]}
        {f[2] && <span>{f[2]}</span>}
        <span className="t-frac">
          <span className="slot num">{f[3]}</span>
          <span className="slot den">{f[4]}</span>
        </span>
      </>
    );
  }
if (text.includes('×10^')) {
    const parts = text.split(/(×10\^−?\d+)/g);
    return (
      <>
        {parts.map((part, idx) => {
          const m = /^×10\^(−?\d+)$/.exec(part);
          if (!m) return part;
          return (
            <span key={idx} className="sci-exp">
              <span className="sci-base">×10</span>
              <span className="sci-pow">{m[1]}</span>
            </span>
          );
        })}
      </>
    );
  }
  return text;
}