import { getCachedHits, recordVisit } from '../engine/hitCounter';
import { useCallback, useEffect, useState } from 'react';
import { evaluate, VARS, MATH_ERR, SYN_ERR } from '../engine/evaluate';
import { evalBase, fmtBase } from '../engine/baseN';
import { fmtValue } from '../engine/format';
import { buildForm, runForm } from '../engine/forms';
import { factorize } from '../engine/solvers';
import { evalCell, evalMatVec, makeGrid, MAT_NAMES, VCT_NAMES } from '../engine/matvec';
import { computeStatAll, evalStatCalc } from '../engine/statdist';
import { COLS, MAX_ROWS, cellKey, parseCellRef, parseRange, shiftFormula, normalizeSheetTokens, recalcSheet } from '../engine/spreadsheet';
import { getMenu } from '../data/menus';
import { CONV } from '../data/tables';
import { VARKEY, BASEKEY } from '../data/keys';
import { TPL, LINEAR, SLOT, CLOSE, isOpen, isStruct, matchEnd, verticalMove, toLatex } from '../engine/tpl';

const SETTINGS = {
  angle: 'DEG', io: 'Math', fmt: { t: 'norm', n: 1 }, frac: 'improper', cpx: 'rect',
  sep: false, tableG: false, statFreq: false, engSym: false, decMark: '.',
  autoCalc: true, showCell: 'formula', font: 'normal', contrast: 5,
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
  matStore: { items: {}, ans: null },
  vctStore: { items: {}, ans: null },
  statStore: { kind: '1', reg: null, title: '1-Variable', rows: [], vars: {} },
  sheetStore: { cells: {}, clip: null },
  tableStore: { fToks: [], gToks: [], start: 1, end: 5, step: 1, xs: [] },
  st: SETTINGS,
  overlay: null,
  power: 'on',
};

// Modes that live entirely in menus and forms
const ROOT = {
  matrix: ['menu', 'matrix'], vector: ['menu', 'vector'], stat: ['menu', 'stat'],
  dist: ['menu', 'dist'], eq: ['menu', 'eq'], ineq: ['menu', 'ineq'], ratio: ['menu', 'ratio'],
  sheet: ['sheet', 'grid'], table: ['table', 'func'],
};

const CONV_LABELS = CONV.flatMap((c) => c.items.map(([l]) => l));
const OPS = ['+', '−', '×', '÷', '^', '⟦sup', '⟦e10', 'nPr', 'nCr', '!', '%', 'and', 'or', 'xor', 'xnor', ...CONV_LABELS];
const errText = (e) => (typeof e === 'string' ? e : SYN_ERR);

// ---------- overlay helpers ----------
function openMenu(p, id, mp = {}, root = false) {
  const m = getMenu(id, mp, p);
  return {
    ...p,
    overlay: {
      type: 'menu', id, mp, title: m.title, items: m.items, paged: !!m.paged, ask: !!m.ask, grid2: !!m.grid2,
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

function openSheetGrid(p, cells = p.sheetStore.cells) {
  return {
    ...p,
    sheetStore: { ...p.sheetStore, cells },
    overlay: {
      type: 'sheetgrid',
      r: 0,
      c: 0,
      topR: 0,
      leftC: 0,
      buf: [],
      editing: false,
      pasteMode: null,
      grabbing: false,
      grabR: 0,
      grabC: 0,
      subForm: null,
      error: '',
      root: true,
      parent: null,
    },
  };
}

function openTableFunc(p, step = 'f') {
  return {
    ...p,
    overlay: {
      type: 'tablefunc',
      step,
      fToks: p.tableStore.fToks,
      gToks: p.tableStore.gToks,
      range: [
        { l: 'Start', v: [...String(p.tableStore.start)] },
        { l: 'End', v: [...String(p.tableStore.end)] },
        { l: 'Step', v: [...String(p.tableStore.step)] },
      ],
      rsel: 0,
      xs: p.tableStore.xs,
      tr: 0,
      tc: 0,
      buf: [],
      editing: false,
      error: '',
      root: true,
      parent: null,
    },
  };
}

// Modes without a main screen always show their root menu or form
function settle(p) {
  if (p.overlay || !ROOT[p.mode]) return p;
  const [t, id] = ROOT[p.mode];
  const q = { ...p, overlay: null };
  if (t === 'sheet') return openSheetGrid(q);
  if (t === 'table') return openTableFunc(q);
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
    const fields = o.fields.map((f, i) => (i === o.sel ? { ...f, v: o.fresh ? [...toks] : [...f.v, ...toks] } : f));
    return { ...p, overlay: { ...o, fields, fresh: false, error: '' } };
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
  if (p.mode === 'matrix' || p.mode === 'vector') {
    const isMat = p.mode === 'matrix';
    const store = isMat ? p.matStore : p.vctStore;
    const out = evalMatVec(
      p.tokens,
      { kind: p.mode, items: store.items, ans: store.ans },
      { angle: p.st.angle, ans: p.ans, preAns: p.preAns, vars: p.vars }
    );
    if (typeof out === 'number') {
      return { v: out, text: fmtValue(out, p.st), extra: [], vars: {} };
    }
    return { v: out, isGrid: true, kind: p.mode, text: '', extra: [], vars: {} };
  }
 if (p.mode === 'stat') {
    const v = evalStatCalc(p.tokens, p.statStore.vars, {
      angle: p.st.angle, ans: p.ans, preAns: p.preAns, vars: p.vars,
    });
    return { v, text: fmtValue(v, p.st), extra: [], vars: {} };
  }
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
  if (c.isGrid) {
    const isMat = c.kind === 'matrix';
    const data = isMat ? c.v : c.v.map((x) => [x]);
    return {
      ...p,
      matStore: isMat ? { ...p.matStore, ans: c.v } : p.matStore,
      vctStore: !isMat ? { ...p.vctStore, ans: c.v } : p.vctStore,
      fresh: true,
      error: '',
      overlay: {
        type: 'mvans',
        kind: c.kind,
        name: isMat ? 'MatAns' : 'VctAns',
        rows: data.length,
        cols: data[0].length,
        data,
        r: 0,
        c: 0,
        parent: null,
      },
    };
  }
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
  let val = p.raw;
  if (p.tokens.length && !p.fresh) {
    try {
      val = evalBase(p.tokens, p.base);
    } catch {}
  }
  const q = { ...p, base, tokens: [], cur: 0, error: '' };
  if (val !== null && val !== undefined) {
    return { ...q, ans: val, raw: val, result: fmtBase(val, base), fresh: true };
  }
  return { ...q, result: '', fresh: false };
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
      const len = p.tokens.length;
      if (!len) return p;
      const cur = name === 'LEFT'
        ? (p.cur <= 0 ? len : p.cur - 1)
        : (p.cur >= len ? 0 : p.cur + 1);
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
    case 'OPTN':
      if (p.mode === 'matrix') return openMenu(p, 'mat_optn');
      if (p.mode === 'vector') return openMenu(p, 'vct_optn');
      if (p.mode === 'stat') return openMenu(p, 'stat_optn', { kind: p.statStore.kind, reg: p.statStore.reg });
      return openMenu(p, 'optn');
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
      if (item.arg.key === 'statFreq') {
        const nextStat = { ...p.statStore, rows: [], vars: {} };
        const unwound = unwind({ ...p, st, statStore: nextStat });
        if (unwound.overlay && unwound.overlay.type === 'statgrid') {
          return { ...unwound, overlay: { ...unwound.overlay, rows: [], r: 0, c: 0, buf: [], editing: false } };
        }
        return unwound;
      }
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
    case 'CONTRAST':
      return {
        ...p,
        overlay: { type: 'contrast', parent: p.overlay },
      };
      case 'TOTAL_HITS':
      return {
        ...p,
        overlay: {
          type: 'hits',
          count: getCachedHits(),
          loading: true,
          parent: p.overlay,
        },
      };
    default:
      return runMain(unwind(p), item.act);
  }
}

function startMvGrid(p, kind, name, rows, cols, existing = null) {
  const data = existing ? existing.map((r) => [...r]) : makeGrid(rows, cols);
  return {
    ...p,
    overlay: {
      type: 'mvgrid',
      kind,
      name,
      rows,
      cols,
      data,
      r: 0,
      c: 0,
      buf: [],
      editing: false,
      error: '',
      root: false,
      parent: null,
    },
  };
}

function handleMvItem(p, mv) {
  const isMat = mv.kind === 'matrix';
  const store = isMat ? p.matStore : p.vctStore;
  const names = isMat ? MAT_NAMES : VCT_NAMES;

 if (mv.act === 'menu_def') {
    return {
      ...p,
      overlay: {
        type: 'menu',
        id: isMat ? 'matrix' : 'vector',
        mp: {},
        title: '',
        grid2: true,
        prompt: [isMat ? 'Define Matrix' : 'Define Vector'],
        items: names.map((name) => ({ l: name, mv: { kind: mv.kind, act: 'def', name } })),
        sel: 0,
        parent: p.overlay,
      },
    };
  }
  if (mv.act === 'menu_edit') {
    return {
      ...p,
      overlay: {
        type: 'menu',
        id: isMat ? 'mat_edit' : 'vct_edit',
        mp: {},
        title: '',
        grid2: true,
        prompt: [isMat ? 'Edit Matrix' : 'Edit Vector'],
        items: names.map((name) => ({ l: name, mv: { kind: mv.kind, act: 'edit', name } })),
        sel: 0,
        parent: p.overlay,
      },
    };
  }
  if (mv.act === 'edit') {
    const existing = store.items[mv.name];
    if (!existing) return handleMvItem(p, { kind: mv.kind, act: 'def', name: mv.name });
    return startMvGrid(p, mv.kind, mv.name, existing.length, existing[0].length, existing);
  }
  if (mv.act === 'def') {
    if (isMat) {
      return {
        ...p,
        overlay: {
          type: 'menu',
          id: 'mat_rows',
          mp: {},
          title: '',
          ask: true,
          prompt: [mv.name, 'Number of Rows?', 'Select 1~4'],
          items: [1, 2, 3, 4].map((rows) => ({
            l: `${rows} Rows`,
            mv: { kind: 'matrix', act: 'def_cols', name: mv.name, rows },
          })),
          sel: 0,
          parent: p.overlay,
        },
      };
    }
    return {
      ...p,
      overlay: {
        type: 'menu',
        id: 'vct_dim',
        mp: {},
        title: '',
        ask: true,
        base: 2,
        prompt: [mv.name, 'Dimension?', 'Select 2~3'],
        items: [2, 3].map((dim) => ({
          l: `${dim}D`,
          mv: { kind: 'vector', act: 'start_vct', name: mv.name, dim },
        })),
        sel: 0,
        parent: p.overlay,
      },
    };
  }
  if (mv.act === 'def_cols') {
    return {
      ...p,
      overlay: {
        type: 'menu',
        id: 'mat_cols',
        mp: {},
        title: '',
        ask: true,
        prompt: [mv.name, 'Number of Columns?', 'Select 1~4'],
        items: [1, 2, 3, 4].map((cols) => ({
          l: `${cols} Columns`,
          mv: { kind: 'matrix', act: 'start_mat', name: mv.name, rows: mv.rows, cols },
        })),
        sel: 0,
        parent: p.overlay,
      },
    };
  }
  if (mv.act === 'start_mat') {
    return startMvGrid(p, 'matrix', mv.name, mv.rows, mv.cols);
  }
  if (mv.act === 'start_vct') {
    return startMvGrid(p, 'vector', mv.name, mv.dim, 1);
  }
  return p;
}

function openStatGrid(p, statStore = p.statStore) {
  return {
    ...p,
    statStore,
    overlay: {
      type: 'statgrid',
      kind: statStore.kind,
      reg: statStore.reg,
      title: statStore.title,
      rows: statStore.rows.map((r) => ({ ...r })),
      r: 0,
      c: 0,
      buf: [],
      editing: false,
      error: '',
      root: false,
      parent: null,
    },
  };
}

function handleStatAct(p, act) {
  const stStore = p.statStore;
  if (act === 'editor') {
    return openStatGrid(p, stStore);
  }
  if (act === 'statcalc' || act === 'regcalc') {
    try {
      const vars = computeStatAll(stStore.rows, stStore.kind, stStore.reg, !!p.st.statFreq);
      return {
        ...p,
        statStore: { ...stStore, vars },
        overlay: null,
        tokens: [],
        cur: 0,
        result: '',
        fresh: false,
        error: '',
      };
    } catch (e) {
      return { ...p, overlay: { ...p.overlay, error: errText(e) } };
    }
  }
  if (act === 'varcalc') {
    try {
      const vars = computeStatAll(stStore.rows, stStore.kind, stStore.reg, !!p.st.statFreq);
      const is2 = stStore.kind === '2';
      const order1 = ['x̄', 'Σx', 'Σx²', 'σ²x', 'σx', 's²x', 'sx', 'n', 'min(x)', 'Q₁', 'Med', 'Q₃', 'max(x)'];
      const order2 = [
        'x̄', 'Σx', 'Σx²', 'σ²x', 'σx', 's²x', 'sx', 'n', 'min(x)', 'Q₁', 'Med', 'Q₃', 'max(x)',
        'ȳ', 'Σy', 'Σy²', 'σ²y', 'σy', 's²y', 'sy', 'Σxy', 'Σx³', 'Σx²y', 'Σx⁴', 'min(y)', 'max(y)',
      ];
      const list = (is2 ? order2 : order1).map((k) => [k, vars[k]]);
      return {
        ...p,
        statStore: { ...stStore, vars },
        overlay: {
          type: 'statres',
          mode: 'vars',
          title: is2 ? '2-Variable' : '1-Variable',
          list,
          page: 0,
          parent: p.overlay,
        },
      };
    } catch (e) {
      return { ...p, overlay: { ...p.overlay, error: errText(e) } };
    }
  }
  return p;
}

function handleSheetAct(p, act) {
  const prevOv = p.overlay?.parent || p.overlay;
  const baseOv = { ...prevOv, parent: null };
  const ctx = { angle: p.st.angle, ans: p.ans, preAns: p.preAns, vars: p.vars };

  if (act === 'edit_cell') {
    const k = cellKey(baseOv.r, baseOv.c);
    const cell = p.sheetStore.cells[k];
    const buf = cell ? (cell.formula ? ['=', ...cell.formula] : [...cell.raw]) : [];
    return { ...p, overlay: { ...baseOv, editing: true, buf, error: '' } };
  }
  if (act === 'fill_formula') {
    return {
      ...p,
      overlay: {
        ...baseOv,
        subForm: {
          kind: 'fill_formula',
          title: 'Fill Formula',
          fields: [
            { l: 'Form', v: ['='] },
            { l: 'Range', v: [...cellKey(baseOv.r, baseOv.c), ':', ...cellKey(baseOv.r, baseOv.c)] },
          ],
          sel: 0,
        },
        error: '',
      },
    };
  }
  if (act === 'fill_value') {
    return {
      ...p,
      overlay: {
        ...baseOv,
        subForm: {
          kind: 'fill_value',
          title: 'Fill Value',
          fields: [
            { l: 'Value', v: [] },
            { l: 'Range', v: [...cellKey(baseOv.r, baseOv.c), ':', ...cellKey(baseOv.r, baseOv.c)] },
          ],
          sel: 0,
        },
        error: '',
      },
    };
  }
  if (act === 'free_space') {
    const used = Object.keys(p.sheetStore.cells).length;
    const freeBytes = Math.max(0, 1700 - used * 16);
    return {
      ...p,
      overlay: {
        type: 'result',
        title: 'Free Space',
        lines: [`${freeBytes} Bytes`],
        top: 0,
        parent: baseOv,
      },
    };
  }
  if (act === 'cut' || act === 'copy') {
    const srcKey = cellKey(baseOv.r, baseOv.c);
    return {
      ...p,
      sheetStore: { ...p.sheetStore, clip: { mode: act, r: baseOv.r, c: baseOv.c, cell: p.sheetStore.cells[srcKey] || null } },
      overlay: { ...baseOv, pasteMode: act },
    };
  }
  if (act === 'del_all') {
    return {
      ...p,
      sheetStore: { cells: {}, clip: null },
      overlay: { ...baseOv, r: 0, c: 0, topR: 0, leftC: 0, buf: [], editing: false, pasteMode: null, error: '' },
    };
  }
  if (act === 'recalc') {
    const nextCells = recalcSheet(p.sheetStore.cells, ctx);
    return { ...p, sheetStore: { ...p.sheetStore, cells: nextCells }, overlay: baseOv };
  }
  if (act === 'grab') {
    return { ...p, overlay: { ...baseOv, grabbing: true, grabR: baseOv.r, grabC: baseOv.c } };
  }
  return { ...p, overlay: baseOv };
}

function chooseItem(p, item) {
  if (item.sheetAct) return handleSheetAct(p, item.sheetAct);
  if (item.statOpen) {
    const nextStore = { kind: item.statOpen.kind, reg: item.statOpen.reg, title: item.statOpen.title, rows: [], vars: {} };
    return openStatGrid(p, nextStore);
  }
  if (item.statAct) return handleStatAct(p, item.statAct);
  if (item.distList) {
    return {
      ...p,
      overlay: {
        type: 'distlist',
        distType: item.distList.type,
        step: 'x',
        xs: [],
        r: 0,
        buf: [],
        editing: false,
        params: [
          { l: 'N', v: [] },
          { l: 'p', v: [] },
        ],
        psel: 0,
        probs: [],
        error: '',
        parent: p.overlay,
      },
    };
  }
  if (item.mv) return handleMvItem(p, item.mv);
  if (item.menu) return openMenu(p, item.menu, item.mp || {});
  if (item.form) return openForm(p, item.form, item.fp || {});
  if (item.ins !== undefined) {
    if (p.overlay && p.overlay.id === 'sheet_grab' && p.overlay.parent) {
      const parent = p.overlay.parent;
      const insToks = item.ins.split('|');
      return { ...p, overlay: { ...parent, editing: true, buf: [...parent.buf, ...insToks], error: '' } };
    }
    if (p.mode === 'stat' && p.overlay && p.overlay.id && p.overlay.id.startsWith('stat_')) {
      return insertTokens({ ...p, overlay: null }, item.ins.split('|'));
    }
    return insertTokens(unwind(p), item.ins.split('|'));
  }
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
if (o.type === 'contrast') {
    const curLvl = typeof p.st.contrast === 'number' ? p.st.contrast : 5;
    if (act === 'LEFT' || id === 'left') {
      const nextLvl = Math.max(1, curLvl - 1);
      return { ...p, st: { ...p.st, contrast: nextLvl } };
    }
    if (act === 'RIGHT' || id === 'right') {
      const nextLvl = Math.min(9, curLvl + 1);
      return { ...p, st: { ...p.st, contrast: nextLvl } };
    }
    if (act === 'AC' || id === 'ac') return unwind(p);
    if (act === 'DEL' || act === 'EQ' || id === 'del' || id === 'eq') return back(p);
    return p;
  }
  if (o.type === 'hits') {
    if (act === 'AC' || id === 'ac') return unwind(p);
    if (act === 'DEL' || act === 'EQ' || id === 'del' || id === 'eq') return back(p);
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
      } else if (o.grid2) {
        if (id === 'up' || id === 'down') return go(2);
        if (id === 'left' || id === 'right') return go(1);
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
        if (act === 'SD') {
          const flip = !o.flip;
          const steps = o.steps.map((step) =>
            step.raw !== undefined ? { ...step, v: fmtValue(step.raw, p.st, flip) } : step
          );
          return { ...p, overlay: { ...o, steps, flip, end: false } };
        }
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

  if (o.type === 'mvans') {
    if (act === 'OPTN') return openMenu(p, o.kind === 'matrix' ? 'mat_optn' : 'vct_optn');
    if (id === 'ac' || id === 'del' || id === 'eq') {
      return { ...p, overlay: null, tokens: [], cur: 0, result: '', fresh: false, error: '' };
    }
    if (id === 'up') return { ...p, overlay: { ...o, r: (o.r - 1 + o.rows) % o.rows } };
    if (id === 'down') return { ...p, overlay: { ...o, r: (o.r + 1) % o.rows } };
    if (id === 'left') return { ...p, overlay: { ...o, c: (o.c - 1 + o.cols) % o.cols } };
    if (id === 'right') return { ...p, overlay: { ...o, c: (o.c + 1) % o.cols } };
    return p;
  }

  if (o.type === 'mvgrid') {
    const saveGrid = (stateObj, data) => {
      const saved = o.kind === 'matrix' ? data : data.map((row) => row[0]);
      return o.kind === 'matrix'
        ? { ...stateObj, matStore: { ...stateObj.matStore, items: { ...stateObj.matStore.items, [o.name]: saved } } }
        : { ...stateObj, vctStore: { ...stateObj.vctStore, items: { ...stateObj.vctStore.items, [o.name]: saved } } };
    };

    const commit = (stateObj) => {
      if (!o.editing) return { ok: true, state: saveGrid(stateObj, o.data), data: o.data };
      const val = evalCell(o.buf, { angle: stateObj.st.angle, ans: stateObj.ans, preAns: stateObj.preAns, vars: stateObj.vars });
      const nextData = o.data.map((row, ri) =>
        row.map((cell, ci) => (ri === o.r && ci === o.c ? val : cell))
      );
      return { ok: true, state: saveGrid(stateObj, nextData), data: nextData };
    };

    if (act === 'OPTN') {
      try {
        const res = commit(p);
        return openMenu({ ...res.state, overlay: { ...o, data: res.data, buf: [], editing: false, error: '' } }, o.kind === 'matrix' ? 'mat_optn' : 'vct_optn');
      } catch (e) {
        return { ...p, overlay: { ...o, error: errText(e) } };
      }
    }
    if (act === 'AC') {
      const nextState = saveGrid(p, o.data);
      return { ...nextState, overlay: null, tokens: [], cur: 0, result: '', fresh: false, error: '' };
    }
    if (act === 'DEL') {
      return { ...p, overlay: { ...o, editing: true, buf: o.buf.slice(0, -1), error: '' } };
    }
    if (act === 'EQ') {
      try {
        const res = commit(p);
        const nextIdx = (o.r * o.cols + o.c + 1) % (o.rows * o.cols);
        const nr = Math.floor(nextIdx / o.cols);
        const nc = nextIdx % o.cols;
        return {
          ...res.state,
          overlay: { ...o, data: res.data, r: nr, c: nc, buf: [], editing: false, error: '' },
        };
      } catch (e) {
        return { ...p, overlay: { ...o, error: errText(e) } };
      }
    }
    if (['UP', 'DOWN', 'LEFT', 'RIGHT'].includes(act)) {
      try {
        const res = commit(p);
        let nr = o.r;
        let nc = o.c;
        if (act === 'UP') nr = (nr - 1 + o.rows) % o.rows;
        if (act === 'DOWN') nr = (nr + 1) % o.rows;
        if (act === 'LEFT') nc = (nc - 1 + o.cols) % o.cols;
        if (act === 'RIGHT') nc = (nc + 1) % o.cols;
        return {
          ...res.state,
          overlay: { ...o, data: res.data, r: nr, c: nc, buf: [], editing: false, error: '' },
        };
      } catch (e) {
        return { ...p, overlay: { ...o, error: errText(e) } };
      }
    }
    if (action && action.startsWith('tpl:')) {
      const insToks = LINEAR[action.slice(4)] || [];
      return { ...p, overlay: { ...o, editing: true, buf: [...o.buf, ...insToks], error: '' } };
    }
    if (action && action.startsWith('ins:')) {
      const insToks = action.slice(4).split('|');
      return { ...p, overlay: { ...o, editing: true, buf: [...o.buf, ...insToks], error: '' } };
    }
    return p;
  }
if (o.type === 'statres') {
    const totalPages = Math.ceil(o.list.length / 6);
    if (act === 'OPTN') return openMenu(p, 'stat_optn', { kind: p.statStore.kind, reg: p.statStore.reg });
    if (id === 'up') return { ...p, overlay: { ...o, page: (o.page - 1 + totalPages) % totalPages } };
    if (id === 'down') return { ...p, overlay: { ...o, page: (o.page + 1) % totalPages } };
    if (id === 'ac') return openStatGrid(p);
    if (id === 'del' || id === 'eq') return back(p);
    return p;
  }

  if (o.type === 'statgrid') {
    const hasY = o.kind === '2';
    const hasFreq = !!p.st.statFreq;
    const cols = ['x', ...(hasY ? ['y'] : []), ...(hasFreq ? ['f'] : [])];
    const colKey = cols[o.c];

    const commitStatCell = () => {
      if (!o.editing) return o.rows;
      const val = evalCell(o.buf, { angle: p.st.angle, ans: p.ans, preAns: p.preAns, vars: p.vars });
      const nextRows = o.rows.map((row) => ({ ...row }));
      while (nextRows.length <= o.r) nextRows.push({ x: 0, y: 0, f: 1 });
      nextRows[o.r][colKey] = val;
      if (hasFreq && nextRows[o.r].f === undefined) nextRows[o.r].f = 1;
      return nextRows;
    };

    if (act === 'OPTN') {
      try {
        const nextRows = commitStatCell();
        const nextStore = { ...p.statStore, rows: nextRows };
        return openMenu(
          { ...p, statStore: nextStore, overlay: { ...o, rows: nextRows, buf: [], editing: false, error: '' } },
          'stat_optn',
          { kind: o.kind, reg: o.reg }
        );
      } catch (e) {
        return { ...p, overlay: { ...o, error: errText(e) } };
      }
    }
   if (act === 'AC') {
      let nextVars = p.statStore.vars;
      try {
        nextVars = computeStatAll(o.rows, o.kind, o.reg, !!p.st.statFreq);
      } catch {}
      return {
        ...p,
        statStore: { ...p.statStore, rows: o.rows, vars: nextVars },
        overlay: null,
        tokens: [],
        cur: 0,
        result: '',
        extra: [],
        raw: null,
        fresh: false,
        error: '',
      };
    }
    if (act === 'DEL') {
      if (o.editing) {
        return { ...p, overlay: { ...o, buf: o.buf.slice(0, -1), error: '' } };
      }
      if (o.r < o.rows.length) {
        const nextRows = o.rows.filter((_, idx) => idx !== o.r);
        return {
          ...p,
          statStore: { ...p.statStore, rows: nextRows },
          overlay: { ...o, rows: nextRows, r: Math.min(o.r, nextRows.length), error: '' },
        };
      }
      return p;
    }
    if (act === 'EQ') {
      try {
        const nextRows = commitStatCell();
        const nextR = Math.min(44, o.r + 1);
        return {
          ...p,
          statStore: { ...p.statStore, rows: nextRows },
          overlay: { ...o, rows: nextRows, r: nextR, buf: [], editing: false, error: '' },
        };
      } catch (e) {
        return { ...p, overlay: { ...o, error: errText(e) } };
      }
    }
    if (['UP', 'DOWN', 'LEFT', 'RIGHT'].includes(act)) {
      try {
        const nextRows = commitStatCell();
        const maxR = Math.min(44, nextRows.length);
        let nr = o.r;
        let nc = o.c;
        if (act === 'UP') nr = Math.max(0, nr - 1);
        if (act === 'DOWN') nr = Math.min(maxR, nr + 1);
        if (act === 'LEFT') nc = (nc - 1 + cols.length) % cols.length;
        if (act === 'RIGHT') nc = (nc + 1) % cols.length;
        return {
          ...p,
          statStore: { ...p.statStore, rows: nextRows },
          overlay: { ...o, rows: nextRows, r: nr, c: nc, buf: [], editing: false, error: '' },
        };
      } catch (e) {
        return { ...p, overlay: { ...o, error: errText(e) } };
      }
    }
    if (action && action.startsWith('tpl:')) {
      const insToks = LINEAR[action.slice(4)] || [];
      return { ...p, overlay: { ...o, editing: true, buf: [...o.buf, ...insToks], error: '' } };
    }
    if (action && action.startsWith('ins:')) {
      const insToks = action.slice(4).split('|');
      return { ...p, overlay: { ...o, editing: true, buf: [...o.buf, ...insToks], error: '' } };
    }
    return p;
  }

  if (o.type === 'distlist') {
    const isPoi = o.distType.startsWith('poi');
    const activeParams = isPoi ? [{ l: 'λ', v: o.params[0].v }] : o.params;

    if (act === 'OPTN') return openMenu(p, 'dist');
    if (act === 'AC') return back(p);

    if (o.step === 'x') {
      if (act === 'DEL') {
        if (o.editing) return { ...p, overlay: { ...o, buf: o.buf.slice(0, -1), error: '' } };
        const nextXs = o.xs.filter((_, idx) => idx !== o.r);
        return { ...p, overlay: { ...o, xs: nextXs, r: Math.min(o.r, nextXs.length), error: '' } };
      }
      if (act === 'UP') return { ...p, overlay: { ...o, r: Math.max(0, o.r - 1), buf: [], editing: false } };
      if (act === 'DOWN') return { ...p, overlay: { ...o, r: Math.min(o.xs.length, o.r + 1), buf: [], editing: false } };
      if (act === 'EQ') {
        if (!o.editing) {
          if (!o.xs.length) return p;
          return { ...p, overlay: { ...o, step: 'params', psel: 0, error: '' } };
        }
        try {
          const val = evalCell(o.buf, { angle: p.st.angle, ans: p.ans, preAns: p.preAns, vars: p.vars });
          const nextXs = [...o.xs];
          nextXs[o.r] = val;
          return { ...p, overlay: { ...o, xs: nextXs, r: o.r + 1, buf: [], editing: false, error: '' } };
        } catch (e) {
          return { ...p, overlay: { ...o, error: errText(e) } };
        }
      }
      if (action && action.startsWith('ins:')) {
        const insToks = action.slice(4).split('|');
        return { ...p, overlay: { ...o, editing: true, buf: [...o.buf, ...insToks], error: '' } };
      }
      return p;
    }

    if (o.step === 'params') {
      const curP = activeParams[o.psel];
      const setP = (v) => {
        const nextParams = activeParams.map((item, idx) => (idx === o.psel ? { ...item, v } : item));
        return { ...p, overlay: { ...o, params: nextParams, error: '' } };
      };
      if (act === 'DEL') return setP(curP.v.slice(0, -1));
      if (act === 'UP') return { ...p, overlay: { ...o, psel: Math.max(0, o.psel - 1) } };
      if (act === 'DOWN') return { ...p, overlay: { ...o, psel: Math.min(activeParams.length - 1, o.psel + 1) } };
      if (act === 'EQ') {
        if (o.psel < activeParams.length - 1) {
          return { ...p, overlay: { ...o, psel: o.psel + 1, error: '' } };
        }
        try {
          const ctx = { angle: p.st.angle, ans: p.ans, preAns: p.preAns, vars: p.vars };
          const pVals = activeParams.map((item) => evalCell(item.v, ctx));
          const probs = o.xs.map((xv) => {
            if (o.distType === 'binPD') return S.binPmf(xv, pVals[0], pVals[1]);
            if (o.distType === 'binCD') return S.binCdf(xv, pVals[0], pVals[1]);
            if (o.distType === 'poiPD') return S.poiPmf(xv, pVals[0]);
            return S.poiCdf(xv, pVals[0]);
          });
          return { ...p, overlay: { ...o, step: 'table', r: 0, probs, error: '' } };
        } catch (e) {
          return { ...p, overlay: { ...o, error: errText(e) } };
        }
      }
      if (action && action.startsWith('ins:')) {
        return setP([...curP.v, ...action.slice(4).split('|')]);
      }
      return p;
    }

    if (o.step === 'table') {
      if (act === 'UP') return { ...p, overlay: { ...o, r: Math.max(0, o.r - 1) } };
      if (act === 'DOWN') return { ...p, overlay: { ...o, r: Math.min(o.xs.length - 1, o.r + 1) } };
      if (act === 'DEL' || act === 'EQ') return { ...p, overlay: { ...o, step: 'x', r: 0 } };
      return p;
    }
  }

  if (o.type === 'sheetgrid') {
    const ctx = { angle: p.st.angle, ans: p.ans, preAns: p.preAns, vars: p.vars };
    const ensureScroll = (nr, nc) => {
      let topR = o.topR;
      let leftC = o.leftC;
      if (nr < topR) topR = nr;
      if (nr >= topR + 4) topR = nr - 3;
      if (nc < leftC) leftC = nc;
      if (nc >= leftC + 3) leftC = nc - 2;
      return { topR, leftC };
    };

    if (o.subForm) {
      const sf = o.subForm;
      const curF = sf.fields[sf.sel];
      const setSfField = (v) => ({
        ...p,
        overlay: {
          ...o,
          error: '',
          subForm: { ...sf, fields: sf.fields.map((f, idx) => (idx === sf.sel ? { ...f, v } : f)) },
        },
      });
      if (act === 'AC') return { ...p, overlay: { ...o, subForm: null, error: '' } };
      if (act === 'DEL') return setSfField(curF.v.slice(0, -1));
      if (act === 'UP' || act === 'LEFT') {
        return { ...p, overlay: { ...o, subForm: { ...sf, sel: Math.max(0, sf.sel - 1) }, error: '' } };
      }
      if (act === 'DOWN' || act === 'RIGHT') {
        return { ...p, overlay: { ...o, subForm: { ...sf, sel: Math.min(sf.fields.length - 1, sf.sel + 1) }, error: '' } };
      }
      if (act === 'EQ') {
        if (sf.sel < sf.fields.length - 1) {
          return { ...p, overlay: { ...o, subForm: { ...sf, sel: sf.sel + 1 }, error: '' } };
        }
        try {
          const rngStr = normalizeSheetTokens(sf.fields[1].v).join('');
          const rng = parseRange(rngStr);
          if (!rng) throw SYN_ERR;
          let nextCells = { ...p.sheetStore.cells };
          if (sf.kind === 'fill_formula') {
            const rawF = sf.fields[0].v[0] === '=' ? sf.fields[0].v.slice(1) : sf.fields[0].v;
            const baseToks = normalizeSheetTokens(rawF);
            if (!baseToks.length) throw SYN_ERR;
            for (let r = rng.r1; r <= rng.r2; r++) {
              for (let c = rng.c1; c <= rng.c2; c++) {
                const shifted = shiftFormula(baseToks, r - rng.r1, c - rng.c1);
                nextCells[cellKey(r, c)] = { raw: ['=', ...shifted], formula: shifted, val: null, err: '' };
              }
            }
          } else {
            const val = evalCell(normalizeSheetTokens(sf.fields[0].v), ctx);
            for (let r = rng.r1; r <= rng.r2; r++) {
              for (let c = rng.c1; c <= rng.c2; c++) {
                nextCells[cellKey(r, c)] = { raw: [...String(val)], formula: null, val, err: '' };
              }
            }
          }
          if (p.st.autoCalc) nextCells = recalcSheet(nextCells, ctx);
          return {
            ...p,
            sheetStore: { ...p.sheetStore, cells: nextCells },
            overlay: { ...o, subForm: null, error: '' },
          };
        } catch (e) {
          return { ...p, overlay: { ...o, error: errText(e) } };
        }
      }
      if (act === 'OPTN') return openMenu(p, 'sheet_grab');
      if (action && action.startsWith('tpl:')) return setSfField([...curF.v, ...(LINEAR[action.slice(4)] || [])]);
      if (action && action.startsWith('ins:')) return setSfField([...curF.v, ...action.slice(4).split('|')]);
      return p;
    }

    if (o.grabbing) {
      if (act === 'UP') return { ...p, overlay: { ...o, grabR: Math.max(0, o.grabR - 1) } };
      if (act === 'DOWN') return { ...p, overlay: { ...o, grabR: Math.min(MAX_ROWS - 1, o.grabR + 1) } };
      if (act === 'LEFT') return { ...p, overlay: { ...o, grabC: Math.max(0, o.grabC - 1) } };
      if (act === 'RIGHT') return { ...p, overlay: { ...o, grabC: Math.min(COLS.length - 1, o.grabC + 1) } };
      if (act === 'EQ') {
        const ref = cellKey(o.grabR, o.grabC);
        return { ...p, overlay: { ...o, grabbing: false, editing: true, buf: [...o.buf, ref] } };
      }
      if (act === 'AC' || act === 'DEL') return { ...p, overlay: { ...o, grabbing: false } };
      return p;
    }

    if (o.pasteMode) {
      if (act === 'AC' || act === 'DEL') return { ...p, overlay: { ...o, pasteMode: null } };
      if (['UP', 'DOWN', 'LEFT', 'RIGHT'].includes(act)) {
        let nr = o.r;
        let nc = o.c;
        if (act === 'UP') nr = Math.max(0, nr - 1);
        if (act === 'DOWN') nr = Math.min(MAX_ROWS - 1, nr + 1);
        if (act === 'LEFT') nc = Math.max(0, nc - 1);
        if (act === 'RIGHT') nc = Math.min(COLS.length - 1, nc + 1);
        const sc = ensureScroll(nr, nc);
        return { ...p, overlay: { ...o, r: nr, c: nc, ...sc } };
      }
      if (act === 'EQ') {
        const clip = p.sheetStore.clip;
        if (!clip) return { ...p, overlay: { ...o, pasteMode: null } };
        let nextCells = { ...p.sheetStore.cells };
        const dstKey = cellKey(o.r, o.c);
        const srcKey = cellKey(clip.r, clip.c);
        if (clip.cell) {
          if (clip.cell.formula) {
            const shifted = shiftFormula(clip.cell.formula, o.r - clip.r, o.c - clip.c);
            nextCells[dstKey] = { raw: ['=', ...shifted], formula: shifted, val: null, err: '' };
          } else {
            nextCells[dstKey] = { ...clip.cell };
          }
        } else {
          delete nextCells[dstKey];
        }
        if (clip.mode === 'cut' && srcKey !== dstKey) delete nextCells[srcKey];
        if (p.st.autoCalc) nextCells = recalcSheet(nextCells, ctx);
        return {
          ...p,
          sheetStore: { ...p.sheetStore, cells: nextCells },
          overlay: { ...o, pasteMode: clip.mode === 'cut' ? null : o.pasteMode },
        };
      }
      return p;
    }

    const commitSheetCell = () => {
      if (!o.editing) return p.sheetStore.cells;
      const k = cellKey(o.r, o.c);
      let nextCells = { ...p.sheetStore.cells };
      if (!o.buf.length) {
        delete nextCells[k];
      } else if (o.buf[0] === '=') {
        const fToks = normalizeSheetTokens(o.buf.slice(1));
        if (!fToks.length) throw SYN_ERR;
        nextCells[k] = { raw: ['=', ...fToks], formula: fToks, val: null, err: '' };
      } else {
        const norm = normalizeSheetTokens(o.buf);
        const val = evalCell(norm, ctx);
        nextCells[k] = { raw: norm, formula: null, val, err: '' };
      }
      if (p.st.autoCalc) nextCells = recalcSheet(nextCells, ctx);
      return nextCells;
    };

    if (act === 'OPTN') {
      if (o.editing) return openMenu(p, 'sheet_grab');
      return openMenu(p, 'sheet_optn');
    }
    if (act === 'AC') {
      if (o.editing) return { ...p, overlay: { ...o, editing: false, buf: [], error: '' } };
      return p;
    }
    if (act === 'DEL') {
      if (o.editing) return { ...p, overlay: { ...o, buf: o.buf.slice(0, -1), error: '' } };
      const k = cellKey(o.r, o.c);
      let nextCells = { ...p.sheetStore.cells };
      delete nextCells[k];
      if (p.st.autoCalc) nextCells = recalcSheet(nextCells, ctx);
      return { ...p, sheetStore: { ...p.sheetStore, cells: nextCells }, overlay: { ...o, error: '' } };
    }
    if (act === 'EQ') {
      try {
        const nextCells = commitSheetCell();
        const nr = o.editing ? Math.min(MAX_ROWS - 1, o.r + 1) : o.r;
        const sc = ensureScroll(nr, o.c);
        return {
          ...p,
          sheetStore: { ...p.sheetStore, cells: nextCells },
          overlay: { ...o, r: nr, ...sc, editing: false, buf: [], error: '' },
        };
      } catch (e) {
        return { ...p, overlay: { ...o, error: errText(e) } };
      }
    }
    if (['UP', 'DOWN', 'LEFT', 'RIGHT'].includes(act)) {
      try {
        const nextCells = commitSheetCell();
        let nr = o.r;
        let nc = o.c;
        if (act === 'UP') nr = Math.max(0, nr - 1);
        if (act === 'DOWN') nr = Math.min(MAX_ROWS - 1, nr + 1);
        if (act === 'LEFT') nc = Math.max(0, nc - 1);
        if (act === 'RIGHT') nc = Math.min(COLS.length - 1, nc + 1);
        const sc = ensureScroll(nr, nc);
        return {
          ...p,
          sheetStore: { ...p.sheetStore, cells: nextCells },
          overlay: { ...o, r: nr, c: nc, ...sc, editing: false, buf: [], error: '' },
        };
      } catch (e) {
        return { ...p, overlay: { ...o, error: errText(e) } };
      }
    }
    if (action && action.startsWith('tpl:')) {
      const insToks = LINEAR[action.slice(4)] || [];
      return { ...p, overlay: { ...o, editing: true, buf: [...o.buf, ...insToks], error: '' } };
    }
    if (action && action.startsWith('ins:')) {
      const insToks = action.slice(4).split('|');
      return { ...p, overlay: { ...o, editing: true, buf: [...o.buf, ...insToks], error: '' } };
    }
    return p;
  }

  if (o.type === 'tablefunc') {
    const hasG = !!p.st.tableG;
    const ctx = { angle: p.st.angle, ans: p.ans, preAns: p.preAns, vars: p.vars };

    if (o.step === 'f' || o.step === 'g') {
      const keyName = o.step === 'f' ? 'fToks' : 'gToks';
      const curToks = o[keyName];
      if (act === 'AC') return { ...p, overlay: { ...o, [keyName]: [], error: '' } };
      if (act === 'DEL') return { ...p, overlay: { ...o, [keyName]: curToks.slice(0, -1), error: '' } };
      if (act === 'EQ') {
        if (o.step === 'f') {
          if (!curToks.length) return p;
          if (hasG) return { ...p, overlay: { ...o, step: 'g', error: '' } };
        }
        return {
          ...p,
          tableStore: { ...p.tableStore, fToks: o.fToks, gToks: o.gToks },
          overlay: { ...o, step: 'range', rsel: 0, error: '' },
        };
      }
      if (action && action.startsWith('tpl:')) {
        return { ...p, overlay: { ...o, [keyName]: [...curToks, ...(LINEAR[action.slice(4)] || [])], error: '' } };
      }
      if (action && action.startsWith('ins:')) {
        return { ...p, overlay: { ...o, [keyName]: [...curToks, ...action.slice(4).split('|')], error: '' } };
      }
      return p;
    }

    if (o.step === 'range') {
      const curR = o.range[o.rsel];
      const setR = (v) => ({
        ...p,
        overlay: {
          ...o,
          error: '',
          range: o.range.map((item, idx) => (idx === o.rsel ? { ...item, v } : item)),
        },
      });
      if (act === 'AC') return { ...p, overlay: { ...o, step: 'f', error: '' } };
      if (act === 'DEL') return setR(curR.v.slice(0, -1));
      if (act === 'UP') return { ...p, overlay: { ...o, rsel: Math.max(0, o.rsel - 1), error: '' } };
      if (act === 'DOWN') return { ...p, overlay: { ...o, rsel: Math.min(2, o.rsel + 1), error: '' } };
      if (act === 'EQ') {
        if (o.rsel < 2) return { ...p, overlay: { ...o, rsel: o.rsel + 1, error: '' } };
        try {
          const stVal = evalCell(o.range[0].v, ctx);
          const enVal = evalCell(o.range[1].v, ctx);
          const spVal = evalCell(o.range[2].v, ctx);
          if (spVal === 0 || (enVal - stVal) / spVal < 0) throw MATH_ERR;
          const cnt = Math.floor((enVal - stVal) / spVal + 1e-9) + 1;
          if (cnt > 45) throw MATH_ERR;
          const xs = Array.from({ length: cnt }, (_, k) => Number((stVal + k * spVal).toPrecision(12)));
          return {
            ...p,
            tableStore: { ...p.tableStore, start: stVal, end: enVal, step: spVal, xs },
            overlay: { ...o, step: 'table', xs, tr: 0, tc: 0, buf: [], editing: false, error: '' },
          };
        } catch (e) {
          return { ...p, overlay: { ...o, error: errText(e) } };
        }
      }
      if (action && action.startsWith('ins:')) {
        return setR([...curR.v, ...action.slice(4).split('|')]);
      }
      return p;
    }

    if (o.step === 'table') {
      const maxCols = hasG ? 3 : 2;
      if (act === 'AC') return { ...p, overlay: { ...o, step: 'f', buf: [], editing: false, error: '' } };
      if (act === 'DEL') {
        if (o.editing) return { ...p, overlay: { ...o, buf: o.buf.slice(0, -1), error: '' } };
        if (o.tc === 0 && o.xs.length > 1) {
          const nextXs = o.xs.filter((_, idx) => idx !== o.tr);
          return { ...p, overlay: { ...o, xs: nextXs, tr: Math.min(o.tr, nextXs.length - 1), error: '' } };
        }
        return p;
      }
      if (act === 'UP') return { ...p, overlay: { ...o, tr: Math.max(0, o.tr - 1), buf: [], editing: false } };
      if (act === 'DOWN') return { ...p, overlay: { ...o, tr: Math.min(o.xs.length - 1, o.tr + 1), buf: [], editing: false } };
      if (act === 'LEFT') return { ...p, overlay: { ...o, tc: (o.tc - 1 + maxCols) % maxCols, buf: [], editing: false } };
      if (act === 'RIGHT') return { ...p, overlay: { ...o, tc: (o.tc + 1) % maxCols, buf: [], editing: false } };
      if (act === 'EQ') {
        if (o.tc === 0 && o.editing) {
          try {
            const newX = evalCell(o.buf, ctx);
            const nextXs = [...o.xs];
            nextXs[o.tr] = newX;
            return { ...p, overlay: { ...o, xs: nextXs, buf: [], editing: false, error: '' } };
          } catch (e) {
            return { ...p, overlay: { ...o, error: errText(e) } };
          }
        }
        return { ...p, overlay: { ...o, step: 'f', buf: [], editing: false, error: '' } };
      }
      if (o.tc === 0 && action && action.startsWith('ins:')) {
        return { ...p, overlay: { ...o, editing: true, buf: [...o.buf, ...action.slice(4).split('|')], error: '' } };
      }
      return p;
    }
  }
// form
  const cur = o.fields[o.sel];
  const setField = (v, fresh = false) => ({
    ...p,
    overlay: { ...o, fresh, error: '', fields: o.fields.map((f, i) => (i === o.sel ? { ...f, v } : f)) },
  });
  if (act === 'AC') return cur.v.length ? setField([]) : back(p);
  if (act === 'DEL') return setField(cur.v.slice(0, -1));

  if (['UP', 'DOWN', 'LEFT', 'RIGHT'].includes(act)) {
    const total = o.fields.length;
    let nextSel = o.sel;
    if (o.id === 'sim') {
      const n = o.fp.n;
      const cols = n + 1;
      const r = Math.floor(o.sel / cols);
      const c = o.sel % cols;
      if (act === 'LEFT') nextSel = r * cols + ((c - 1 + cols) % cols);
      else if (act === 'RIGHT') nextSel = r * cols + ((c + 1) % cols);
      else if (act === 'UP') nextSel = ((r - 1 + n) % n) * cols + c;
      else if (act === 'DOWN') nextSel = ((r + 1) % n) * cols + c;
    } else {
      if (act === 'UP' || act === 'LEFT') nextSel = (o.sel - 1 + total) % total;
      else nextSel = (o.sel + 1) % total;
    }
    return { ...p, overlay: { ...o, sel: nextSel, fresh: true, error: '' } };
  }

  if (act === 'EQ') {
    if (o.sel < o.fields.length - 1) return { ...p, overlay: { ...o, sel: o.sel + 1, fresh: true, error: '' } };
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
    if (state.overlay?.type !== 'hits' || !state.overlay.loading) return;
    let alive = true;
    recordVisit().then((latestCount) => {
      if (!alive) return;
      setState((p) =>
        p.overlay?.type === 'hits'
          ? { ...p, overlay: { ...p.overlay, count: latestCount, loading: false } }
          : p
      );
    });
    return () => { alive = false; };
  }, [state.overlay?.type, state.overlay?.loading]);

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