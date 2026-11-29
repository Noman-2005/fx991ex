import { useCallback, useEffect, useState } from 'react';
import { evaluate, VARS, MATH_ERR, SYN_ERR } from '../engine/evaluate';
import { evalBase, fmtBase } from '../engine/baseN';
import { fmtValue } from '../engine/format';
import { buildForm, runForm } from '../engine/forms';
import { factorize } from '../engine/solvers';
import { getMenu } from '../data/menus';
import { CONV } from '../data/tables';
import { VARKEY, BASEKEY } from '../data/keys';
import { TPL, LINEAR, SLOT, CLOSE, isOpen, isStruct, matchEnd, verticalMove, toLatex } from '../engine/tpl';

const SETTINGS = {
  angle: 'DEG', io: 'Math', fmt: { t: 'norm', n: 1 }, frac: 'improper', cpx: 'rect', sep: false, tableG: false,
};

const INITIAL = {
  mode: 'calculate', base: 'DEC',
  tokens: [], cur: 0, result: '', extra: [], error: '',
  fresh: false, flip: false, engOn: false, raw: null, ovr: false,
  shift: false, alpha: false, storing: false,
  undoStack: [],
  hist: [], hidx: -1,
  ans: 0, preAns: 0,
  vars: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, M: 0, x: 0, y: 0 },
  st: SETTINGS,
  overlay: null,
  power: 'on',
};

// Modes that live entirely in menus and forms
const ROOT = {
  matrix: ['menu', 'matrix'], vector: ['menu', 'vector'], stat: ['menu', 'stat'],
  dist: ['menu', 'dist'], eq: ['menu', 'eq'], ineq: ['menu', 'ineq'], ratio: ['menu', 'ratio'],
  sheet: ['form', 'sheet'], table: ['form', 'table'],
};

const OPS = ['+', '−', '×', '÷', '^', '⟦sup', '⟦e10', 'nPr', 'nCr', '!', '%', 'and', 'or', 'xor', 'xnor'];
const errText = (e) => (typeof e === 'string' ? e : SYN_ERR);

// ---------- overlay helpers ----------
function openMenu(p, id, mp = {}, root = false) {
  const m = getMenu(id, mp, p);
  return {
    ...p,
        overlay: {
      type: 'menu', id, mp, title: m.title, items: m.items, paged: !!m.paged, ask: !!m.ask,
      prompt: m.prompt || null, base: m.base ?? 1,
      sel: 0, root, parent: root ? null : p.overlay,
    },
  };
}

function openForm(p, id, fp = {}, root = false) {
  const f = buildForm(id, fp, p);
  return {
    ...p,
        overlay: { type: 'form', id, fp, title: f.title, head: f.head || '', fields: f.fields, sel: 0, error: '', root, parent: root ? null : p.overlay },
  };
}

// Modes without a main screen always show their root menu or form
function settle(p) {
  if (p.overlay || !ROOT[p.mode]) return p;
  const [t, id] = ROOT[p.mode];
  const q = { ...p, overlay: null };
  return t === 'menu' ? openMenu(q, id, {}, true) : openForm(q, id, {}, true);
}

// Leaves all menus and returns to the screen underneath
function unwind(p) {
  let o = p.overlay;
  while (o && o.type === 'menu' && !o.root) o = o.parent;
  return settle({ ...p, overlay: o });
}

function back(p) {
  const o = p.overlay;
  if (o.parent) return { ...p, overlay: o.parent };
  if (o.root) return p;
  return settle({ ...p, overlay: null });
}

// ---------- editing ----------
// `at` = where the cursor lands inside the inserted tokens (default: after them)
function insertTokens(p, toks, at = toks.length) {
  const o = p.overlay;
  if (o && o.type === 'form') {
    const fields = o.fields.map((f, i) => (i === o.sel ? { ...f, v: [...f.v, ...toks] } : f));
    return { ...p, overlay: { ...o, fields, error: '' } };
  }
  let { tokens, cur } = p;
  let q = { ...p, error: '' };
  if (p.fresh) {
    tokens = OPS.includes(toks[0]) ? ['Ans'] : [];
    cur = tokens.length;
    q = { ...q, fresh: false, result: '', extra: [], raw: null };
  }
  const struct = toks.some(isStruct) || isStruct(tokens[cur]);
  const next = q.ovr && cur < tokens.length && !struct
    ? [...tokens.slice(0, cur), ...toks, ...tokens.slice(cur + toks.length)]
    : [...tokens.slice(0, cur), ...toks, ...tokens.slice(cur)];
  return { ...q, tokens: next, cur: cur + at, hidx: -1 };
}

// Inserts a natural-display template (empty boxes, cursor in the first one)
function insertTemplate(p, name) {
  if (p.mode === 'base') return p;
  // A number typed before the fraction key becomes its numerator
  if (name === 'frac' && !p.fresh) {
    let j = p.cur;
    while (j > 0 && /^[0-9.]$/.test(p.tokens[j - 1])) j--;
    if (j < p.cur) {
      const run = p.tokens.slice(j, p.cur);
      const q = { ...p, tokens: [...p.tokens.slice(0, j), ...p.tokens.slice(p.cur)], cur: j };
      return insertTokens(q, ['⟦frac', ...run, SLOT, CLOSE], run.length + 2);
    }
  }
  return insertTokens(p, TPL[name].toks, TPL[name].at);
}

// ---------- computing ----------
function compute(p) {
  if (p.mode === 'base') {
    const v = evalBase(p.tokens, p.base);
    return { v, text: fmtBase(v, p.base), extra: [], vars: {} };
  }
  const side = { vars: {}, extra: [] };
  const v = evaluate(p.tokens, {
    angle: p.st.angle, ans: p.ans, preAns: p.preAns, vars: p.vars, complex: p.mode === 'complex', side,
  });
  return {
    v,
    text: fmtValue(v, p.st),
    extra: side.extra.map(([n, x]) => `${n}=${fmtValue(x, p.st)}`),
    vars: side.vars,
  };
}

function finish(p, c) {
  return {
    ...p, ans: c.v, preAns: p.ans, raw: c.v, result: c.text, extra: c.extra,
    vars: { ...p.vars, ...c.vars }, fresh: true, flip: false, engOn: false, error: '',
    hist: [...p.hist, { tokens: p.tokens, result: c.text }].slice(-30), hidx: -1,
  };
}

function show(p) {
  if (p.raw === null) return p;
  const text = p.mode === 'base' ? fmtBase(p.raw, p.base) : fmtValue(p.raw, { ...p.st, eng: p.engOn }, p.flip);
  return { ...p, result: text };
}

function memory(p, sign) {
  try {
    const c = p.tokens.length && !p.fresh
      ? compute(p)
      : { v: p.ans, text: fmtValue(p.ans, p.st), extra: [], vars: {} };
    if (typeof c.v !== 'number' || typeof p.vars.M !== 'number') throw MATH_ERR;
    return finish({ ...p, vars: { ...p.vars, M: p.vars.M + sign * c.v } }, c);
  } catch (e) {
    return { ...p, error: errText(e) };
  }
}

function switchBase(p, base) {
  const q = { ...p, base, tokens: [], cur: 0 };
  if (p.raw !== null) return { ...q, result: fmtBase(p.raw, base), fresh: true };
  return q;
}

// ---------- main screen commands ----------
function runMain(p, name) {
  switch (name) {
   case 'ON':
    case 'AC':
      return {
        ...p, power: 'on', tokens: [], cur: 0, result: '', extra: [], error: '', fresh: false,
        raw: null, storing: false, hidx: -1, flip: false, engOn: false,
      };
    case 'OFF':
      return {
        ...p, power: 'off-logo', overlay: null, tokens: [], cur: 0, result: '', extra: [], error: '',
        fresh: false, raw: null, storing: false, hidx: -1, flip: false, engOn: false,
      };
    case 'RESET':
      return { ...INITIAL };
    case 'DEL': {
      if (p.cur === 0) return p;
      const clr = { fresh: false, result: p.fresh ? '' : p.result, extra: [], raw: null, error: '' };
      const t = p.tokens[p.cur - 1];
      // Delimiters are never deleted one by one: DEL steps into / over them
      if (t === CLOSE || t === SLOT) return { ...p, cur: p.cur - 1, ...clr };
      if (isOpen(t)) {
        const end = matchEnd(p.tokens, p.cur - 1);
        const body = p.tokens.slice(p.cur, end);
        if (body.every((x) => x === SLOT)) {
          // empty template: remove it whole
          return { ...p, tokens: [...p.tokens.slice(0, p.cur - 1), ...p.tokens.slice(end + 1)], cur: p.cur - 1, ...clr };
        }
        return { ...p, cur: p.cur - 1, ...clr };
      }
      return { ...p, tokens: [...p.tokens.slice(0, p.cur - 1), ...p.tokens.slice(p.cur)], cur: p.cur - 1, ...clr };
    }
    case 'INS':
      return { ...p, ovr: !p.ovr };
    case 'UNDO': {
      if (!p.undoStack?.length) return p;
      const prev = p.undoStack[p.undoStack.length - 1];
      return {
        ...p,
        tokens: prev.tokens,
        cur: prev.cur,
        result: '',
        extra: [],
        error: '',
        fresh: false,
        raw: null,
        undoStack: p.undoStack.slice(0, -1),
      };
    }
    case 'LEFT':
    case 'RIGHT': {
      if (p.error) {
        return { ...p, error: '', result: '', extra: [], raw: null, fresh: false, cur: p.tokens.length };
      }
      if (p.fresh) {
        return { ...p, fresh: false, result: '', extra: [], raw: null, cur: name === 'LEFT' ? p.tokens.length : 0 };
      }
      const cur = Math.max(0, Math.min(p.tokens.length, p.cur + (name === 'LEFT' ? -1 : 1)));
      return { ...p, cur };
    }
    case 'UP': {
      if (!p.fresh) {
        const v = verticalMove(p.tokens, p.cur, 'up');
        if (v !== null) return { ...p, cur: v };
      }
      if (!p.hist.length) return p;
      const i = p.hidx === -1 ? p.hist.length - 1 : Math.max(0, p.hidx - 1);
      const h = p.hist[i];
      return { ...p, hidx: i, tokens: h.tokens, cur: h.tokens.length, result: h.result, extra: [], fresh: false, raw: null, error: '' };
    }
    case 'DOWN': {
      if (!p.fresh) {
        const v = verticalMove(p.tokens, p.cur, 'down');
        if (v !== null) return { ...p, cur: v };
      }
      if (p.hidx === -1) return p;
      const i = p.hidx + 1;
      if (i >= p.hist.length) return { ...p, hidx: -1, tokens: [], cur: 0, result: '', extra: [], raw: null };
      const h = p.hist[i];
      return { ...p, hidx: i, tokens: h.tokens, cur: h.tokens.length, result: h.result, extra: [], fresh: false, raw: null, error: '' };
    }
    case 'EQ': {
      if (!p.tokens.length) return p;
      try {
        return finish(p, compute(p));
      } catch (e) {
        return { ...p, error: errText(e), result: '', extra: [], fresh: false, raw: null };
      }
    }
    case 'SD':
      if (p.raw === null || p.mode === 'base') return p;
      return show({ ...p, flip: !p.flip });
    case 'FRACFMT':
      return show({ ...p, st: { ...p.st, frac: p.st.frac === 'mixed' ? 'improper' : 'mixed' } });
    case 'ENG':
      if (p.raw === null || p.mode === 'base') return p;
      return show({ ...p, engOn: !p.engOn });
    case 'MPLUS':
      return memory(p, 1);
    case 'MMINUS':
      return memory(p, -1);
    case 'STO':
      return { ...p, storing: true };
    case 'RECALL': {
      const lines = Object.entries(p.vars).map(([k, v]) => `${k}=${fmtValue(v, p.st)}`);
      return { ...p, overlay: { type: 'result', title: 'Variables', lines, top: 0, parent: null } };
    }
    case 'FACT': {
      if (typeof p.raw !== 'number') return { ...p, error: MATH_ERR };
      try {
        return { ...p, result: factorize(p.raw) };
      } catch (e) {
        return { ...p, error: errText(e) };
      }
    }
    case 'DMS': {
      if (typeof p.raw !== 'number') return p;
      const a = Math.abs(p.raw);
      let d = Math.floor(a);
      let m = Math.floor((a - d) * 60);
      let s = Math.round(((a - d) * 60 - m) * 60 * 100) / 100;
      if (s >= 60) { s -= 60; m += 1; }
      if (m >= 60) { m -= 60; d += 1; }
      return { ...p, result: `${p.raw < 0 ? '−' : ''}${d}°${m}′${s}″` };
    }
    case 'CALC': {
      if (!p.tokens.length || p.mode === 'base') return p;
      const used = [...new Set(p.tokens.filter((t) => VARS.includes(t)))];
      if (!used.length) return runMain(p, 'EQ');
      return openForm(p, 'calcvars', { toks: p.tokens, vars: used, cx: p.mode === 'complex' });
    }
    case 'SOLVE': {
      const i = p.tokens.indexOf('=');
      if (i < 0 || p.mode === 'base') return { ...p, error: SYN_ERR };
      return openForm(p, 'solve', { left: p.tokens.slice(0, i), right: p.tokens.slice(i + 1) });
    }
    case 'QR': {
      const exprLatex = p.tokens.length ? toLatex(p.tokens) : (p.result || '0');
      return {
        ...p,
        overlay: { type: 'qr', latex: exprLatex, result: p.result, parent: null },
      };
    }
    case 'MENU': return openMenu(p, 'main');
    case 'SETUP': return openMenu(p, 'setup');
    case 'OPTN': return openMenu(p, 'optn');
    case 'CONST': return openMenu(p, 'const');
    case 'CONV': return openMenu(p, 'conv');
    default:
      return p;
  }
}

function mainPress(p, key, action, layer) {
  if (p.storing) {
    const v = VARKEY[key.id];
    p = { ...p, storing: false };
    if (v) return { ...p, vars: { ...p.vars, [v]: p.ans } };
  }
  if (p.mode === 'base' && layer === 'm' && BASEKEY[key.id]) return switchBase(p, BASEKEY[key.id]);
  if (!action) return p;
  if (action.startsWith('tpl:')) return insertTemplate(p, action.slice(4));
  if (action.startsWith('ins:')) return insertTokens(p, action.slice(4).split('|'));
  return runMain(p, action.slice(4));
}

// ---------- overlay commands ----------
function runOverlayAct(p, item) {
  switch (item.act) {
    case 'MODE':
      return settle({
        ...p, mode: item.arg, overlay: null, tokens: [], cur: 0, result: '', extra: [],
        raw: null, fresh: false, error: '', flip: false, engOn: false,
      });
    case 'SET': {
      const st = { ...p.st, [item.arg.key]: item.arg.v };
      return show(unwind({ ...p, st }));
    }
    case 'CONV': {
      const q = unwind(p);
      try {
        const v = p.tokens.length
          ? evaluate(p.tokens, { angle: p.st.angle, ans: p.ans, preAns: p.preAns, vars: p.vars })
          : p.ans;
        const out = CONV[item.arg[0]].items[item.arg[1]][1](v);
        return finish(q, { v: out, text: fmtValue(out, p.st), extra: [], vars: {} });
      } catch (e) {
        return { ...q, error: errText(e) };
      }
    }
    default:
      return runMain(unwind(p), item.act);
  }
}

function chooseItem(p, item) {
  if (item.menu) return openMenu(p, item.menu, item.mp || {});
  if (item.form) return openForm(p, item.form, item.fp || {});
  if (item.ins !== undefined) return insertTokens(unwind(p), item.ins.split('|'));
  return runOverlayAct(p, item);
}

function submit(p) {
  const o = p.overlay;
  try {
    const r = runForm(o, p);
    if (r.form) return openForm(p, r.form.id, r.form.p);
    const nextVars = r.vars ? { ...p.vars, ...r.vars } : p.vars;
    const nextAns = r.vars && typeof r.vars.x === 'number' ? r.vars.x : p.ans;
    return {
      ...p,
      ans: nextAns,
      vars: nextVars,
            overlay: {
        type: 'result', title: o.title, expr: r.expr, lines: r.lines || [],
        steps: r.steps || null, page: 0, top: 0, parent: o,
      },
    };
  } catch (e) {
    return { ...p, overlay: { ...o, error: errText(e) } };
  }
}

function overlayPress(p, key, action) {
  const o = p.overlay;
  const id = key.id;
  const act = action && action.startsWith('act:') ? action.slice(4) : null;

  if (act === 'ON') return settle(runMain({ ...p, overlay: null }, 'ON'));
  if (act === 'OFF') return runMain(p, 'OFF');
  if (act === 'MENU') return openMenu({ ...p, overlay: null }, 'main');
  if (act === 'SETUP') return openMenu(p, 'setup');
  if (act === 'QR' && o.type !== 'qr') {
    const srcTokens = o.expr || p.tokens;
    const exprLatex = srcTokens.length ? toLatex(srcTokens) : (p.result || '0');
    return {
      ...p,
      overlay: { type: 'qr', latex: exprLatex, result: p.result, parent: o },
    };
  }
  if (o.type === 'qr') {
    if (id === 'ac' || id === 'del' || id === 'eq') return back(p);
    return p;
  }

  if (o.type === 'menu') {
    const n = o.items.length;
    if (!n) return back(p);
    if (id === 'ac' || id === 'del') return back(p);
    const grid = o.id === 'main';
    const page = Math.floor(o.sel / 4);
    const totalPages = Math.ceil(n / 4);
    const go = (d) => ({ ...p, overlay: { ...o, sel: (o.sel + d + n) % n } });
    if (!o.ask) {
      if (o.paged) {
        if (id === 'up') {
          const prevPage = (page - 1 + totalPages) % totalPages;
          return { ...p, overlay: { ...o, sel: prevPage * 4 } };
        }
        if (id === 'down') {
          const nextPage = (page + 1) % totalPages;
          return { ...p, overlay: { ...o, sel: nextPage * 4 } };
        }
        if (id === 'left') return go(-1);
        if (id === 'right') return go(1);
      } else {
        if (id === 'up') return go(grid ? -4 : -1);
        if (id === 'down') return go(grid ? 4 : 1);
        if (grid && id === 'left') return go(-1);
        if (grid && id === 'right') return go(1);
      }
      if (id === 'eq') return chooseItem(p, o.items[o.sel]);
    }
    let idx;
    if (/^[1-9]$/.test(id)) {
           idx = o.paged ? (Number(id) <= 4 ? page * 4 + (Number(id) - 1) : undefined) : Number(id) - (o.base ?? 1);
    } else if (o.id === 'main') {
      idx = { neg: 9, dms: 10, inv: 11 }[id];
    }
        return idx !== undefined && idx >= 0 && idx < n ? chooseItem(p, o.items[idx]) : p;
  }

    if (o.type === 'result') {
        if (o.steps) {
      const n = o.steps.length;
      if (id === 'up') return { ...p, overlay: { ...o, page: Math.max(0, o.page - 1), end: false } };
      if (id === 'down') return { ...p, overlay: { ...o, page: Math.min(n - 1, o.page + 1), end: false } };
      if (id === 'left') return { ...p, overlay: { ...o, end: false } };
      if (id === 'right') return { ...p, overlay: { ...o, end: true } };
      if (id === 'eq') return o.page < n - 1 ? { ...p, overlay: { ...o, page: o.page + 1, end: false } } : back(p);
      if (id === 'ac' || id === 'del') return back(p);
      return p;
    }
    if (id === 'up') return { ...p, overlay: { ...o, top: Math.max(0, o.top - 1) } };
    if (id === 'down') return { ...p, overlay: { ...o, top: Math.min(Math.max(0, o.lines.length - 4), o.top + 1) } };
    if (id === 'ac') return settle(runMain({ ...p, overlay: null }, 'AC'));
    if (o.expr && (id === 'left' || id === 'right' || id === 'del')) {
      return runMain({ ...p, overlay: null, fresh: false }, act);
    }
    if (id === 'eq' || id === 'del') return back(p);
    if (action && (action.startsWith('ins:') || action.startsWith('tpl:'))) {
      const layer = p.alpha ? 'al' : p.shift ? 's' : 'm';
      return mainPress({ ...p, overlay: null, tokens: [], cur: 0, result: '', fresh: false }, key, action, layer);
    }
    return p;
  }

  // form
  const cur = o.fields[o.sel];
  const setField = (v) => ({
    ...p,
    overlay: { ...o, error: '', fields: o.fields.map((f, i) => (i === o.sel ? { ...f, v } : f)) },
  });
  if (act === 'AC') return cur.v.length ? setField([]) : back(p);
  if (act === 'DEL') return setField(cur.v.slice(0, -1));
  if (act === 'UP' || act === 'LEFT') return { ...p, overlay: { ...o, sel: Math.max(0, o.sel - 1), error: '' } };
  if (act === 'DOWN' || act === 'RIGHT') return { ...p, overlay: { ...o, sel: Math.min(o.fields.length - 1, o.sel + 1), error: '' } };
  if (act === 'EQ') {
    if (o.sel < o.fields.length - 1) return { ...p, overlay: { ...o, sel: o.sel + 1, error: '' } };
    return submit(p);
  }
  if (act === 'OPTN') return openMenu(p, 'optn');
  if (act === 'CONST') return openMenu(p, 'const');
  if (action && action.startsWith('tpl:')) return insertTokens(p, LINEAR[action.slice(4)] || []);
  if (action && action.startsWith('ins:')) return insertTokens(p, action.slice(4).split('|'));
  return p;
}

const STORAGE_KEY = 'fx991ex_memory_v1';

function loadInitialState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && saved.vars) {
      return {
        ...INITIAL,
        vars: { ...INITIAL.vars, ...saved.vars },
        ans: typeof saved.ans === 'number' ? saved.ans : 0,
        preAns: typeof saved.preAns === 'number' ? saved.preAns : 0,
      };
    }
  } catch {}
  return INITIAL;
}

export function useCalculator() {
  const [state, setState] = useState(loadInitialState);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ vars: state.vars, ans: state.ans, preAns: state.preAns })
      );
    } catch {}
  }, [state.vars, state.ans, state.preAns]);

  useEffect(() => {
    if (state.power !== 'off-logo') return;
    const timer = setTimeout(() => {
      setState((p) => (p.power === 'off-logo' ? { ...p, power: 'off' } : p));
    }, 1200);
    return () => clearTimeout(timer);
  }, [state.power]);

  const press = useCallback((key) => {
    setState((p) => {
      if (p.power !== 'on') {
        if (key.id === 'on') return runMain(p, 'ON');
        return p;
      }
      if (key.id === 'shift') return { ...p, shift: !p.shift, alpha: false };
      if (key.id === 'alpha') return { ...p, alpha: !p.alpha, shift: false };
      const layer = p.alpha ? 'al' : p.shift ? 's' : 'm';
      const action = layer === 'al' ? key.al?.[1] : layer === 's' ? key.s?.[1] : key.m;
      const base = { ...p, shift: false, alpha: false };
      if (base.overlay) return overlayPress(base, key, action);
      const next = mainPress(base, key, action, layer);
      if (action !== 'act:UNDO' && next.tokens !== p.tokens) {
        return { ...next, undoStack: [...(p.undoStack || []), { tokens: p.tokens, cur: p.cur }].slice(-20) };
      }
      return next;
    });
  }, []);

  return { state, press };
}