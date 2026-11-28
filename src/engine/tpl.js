// Natural-display templates.
//
// The expression is still a flat token array. A template is a run of tokens:
//   OPEN  slot0  ¦  slot1  ¦ ...  ⟧
// e.g. a fraction 1/2 is ['⟦frac', '1', '¦', '2', '⟧'].
// The cursor is just an index into the array, so arrow keys walk the slots
// in order, exactly like the real calculator.

export const SLOT = '¦';
export const CLOSE = '⟧';
const P = '⟦';

// template name -> number of slots (the order is also the cursor order)
export const SLOTS = {
  frac: 2, // numerator, denominator
  mix: 3, // whole, numerator, denominator
  sqrt: 1,
  cbrt: 1,
  nroot: 2, // index, radicand
  sup: 1, // superscript (x^□)
  e10: 1, // ×10^□
  logb: 2, // base, argument
  abs: 1,
  int: 3, // integrand, lower, upper
  ddx: 2, // function, point
  sum: 3, // body, from, to
};

const OPENERS = new Set(Object.keys(SLOTS).map((n) => P + n));
const STRUCT = new Set([...OPENERS, SLOT, CLOSE]);

export const isOpen = (t) => OPENERS.has(t);
export const isStruct = (t) => STRUCT.has(t);

const skeleton = (name, toks, at) => ({ toks, at });
const empty = (name) => {
  const n = SLOTS[name];
  const toks = [P + name, ...Array.from({ length: n - 1 }, () => SLOT), CLOSE];
  return skeleton(name, toks, 1); // cursor in the first slot
};

// What a template key inserts: tokens + where the cursor lands inside them
export const TPL = {
  frac: empty('frac'),
  mix: empty('mix'),
  sqrt: empty('sqrt'),
  cbrt: empty('cbrt'),
  nroot: empty('nroot'),
  logb: empty('logb'),
  abs: empty('abs'),
  int: empty('int'),
  ddx: empty('ddx'),
  sum: empty('sum'),
  e10: skeleton('e10', [P + 'e10', CLOSE], 1),
  pow: skeleton('sup', [P + 'sup', CLOSE], 1), // x^□
  sq: skeleton('sup', [P + 'sup', '2', CLOSE], 3), // x²
  cube: skeleton('sup', [P + 'sup', '3', CLOSE], 3), // x³
  inv: skeleton('sup', [P + 'sup', '−', '1', CLOSE], 4), // x⁻¹
  ten: skeleton('sup', ['1', '0', P + 'sup', CLOSE], 3), // 10^□
  ex: skeleton('sup', ['e', P + 'sup', CLOSE], 2), // e^□
};

// Plain tokens used when a template key is pressed inside a form field
// (form fields are edited at their end only, so they can't hold empty boxes)
export const LINEAR = {
  frac: ['÷'], mix: [], sqrt: ['√('], cbrt: ['∛('], nroot: ['ˣ√('], logb: ['logₐ('],
  abs: ['Abs('], int: ['∫('], ddx: ['d/dx('], sum: ['Σ('], e10: ['×10^'],
  pow: ['^'], sq: ['^', '2'], cube: ['^', '3'], inv: ['^', '(', '−', '1', ')'],
  ten: ['10^('], ex: ['e^('],
};

// [open text, separator text, close text] for flat text (form fields)
const TEXT = {
  frac: ['(', ')÷(', ')'], mix: ['mix(', ',', ')'], sqrt: ['√(', '', ')'], cbrt: ['∛(', '', ')'],
  nroot: ['root(', ',', ')'], sup: ['^(', '', ')'], e10: ['×10^', '', ''], logb: ['log(', ',', ')'],
  abs: ['Abs(', '', ')'], int: ['∫(', ',', ')'], ddx: ['d/dx(', ',', ')'], sum: ['Σ(', ',', ')'],
};

export function toText(tokens) {
  const stack = [];
  let out = '';
  for (const t of tokens) {
    if (isOpen(t)) {
      const n = t.slice(1);
      stack.push(n);
      out += TEXT[n][0];
    } else if (t === SLOT) {
      out += stack.length ? TEXT[stack[stack.length - 1]][1] : t;
    } else if (t === CLOSE) {
      const n = stack.pop();
      out += n ? TEXT[n][2] : '';
    } else out += t;
  }
  return out;
}

// Index of the CLOSE token that matches the template opened at `open`
export function matchEnd(tokens, open) {
  let depth = 0;
  for (let k = open + 1; k < tokens.length; k++) {
    if (isOpen(tokens[k])) depth++;
    else if (tokens[k] === CLOSE) {
      if (depth === 0) return k;
      depth--;
    }
  }
  return tokens.length;
}

// Start index of every slot of the template opened at `open`
function slotStarts(tokens, open) {
  const end = matchEnd(tokens, open);
  const starts = [open + 1];
  let depth = 0;
  for (let k = open + 1; k < end; k++) {
    if (isOpen(tokens[k])) depth++;
    else if (tokens[k] === CLOSE) depth--;
    else if (tokens[k] === SLOT && depth === 0) starts.push(k + 1);
  }
  return starts;
}

// Templates containing the cursor, innermost last
function enclosing(tokens, cur) {
  const stack = [];
  for (let k = 0; k < cur; k++) {
    const t = tokens[k];
    if (isOpen(t)) stack.push({ open: k, slot: 0 });
    else if (t === SLOT) {
      if (stack.length) stack[stack.length - 1].slot++;
    } else if (t === CLOSE) stack.pop();
  }
  return stack;
}

// ▲ / ▼ inside a template jump between its slots
const VERT = {
  '⟦frac': { up: { 1: 0 }, down: { 0: 1 } },
  '⟦mix': { up: { 2: 1 }, down: { 1: 2 } },
  '⟦int': { up: { 0: 2, 1: 0 }, down: { 0: 1, 2: 0 } },
  '⟦sum': { up: { 0: 2, 1: 0 }, down: { 0: 1, 2: 0 } },
};

// Returns the new cursor index or null when no slot move applies
export function verticalMove(tokens, cur, dir) {
  const st = enclosing(tokens, cur);
  for (let k = st.length - 1; k >= 0; k--) {
    const { open, slot } = st[k];
    const target = VERT[tokens[open]]?.[dir]?.[slot];
    if (target !== undefined) return slotStarts(tokens, open)[target];
  }
  return null;
}

// Token array -> tree for the renderer.
// tok: { kind:'tok', t, i }   tpl: { kind:'tpl', name, open, close, slots:[{ nodes, start, end }] }
export function parseTree(tokens) {
  const pos = { i: 0 };

  const seq = () => {
    const nodes = [];
    while (pos.i < tokens.length) {
      const t = tokens[pos.i];
      if (t === SLOT || t === CLOSE) break;
      if (isOpen(t)) {
        const open = pos.i++;
        const slots = [];
        for (;;) {
          const start = pos.i;
          const body = seq();
          slots.push({ nodes: body, start, end: pos.i });
          if (tokens[pos.i] === SLOT) {
            pos.i++;
            continue;
          }
          break;
        }
        const close = pos.i;
        if (tokens[pos.i] === CLOSE) pos.i++;
        nodes.push({ kind: 'tpl', name: t, slots, open, close });
      } else {
        nodes.push({ kind: 'tok', t, i: pos.i });
        pos.i++;
      }
    }
    return nodes;
  };

  const top = [];
  while (pos.i < tokens.length) {
    top.push(...seq());
    if (pos.i < tokens.length) {
      top.push({ kind: 'tok', t: tokens[pos.i], i: pos.i }); // stray delimiter
      pos.i++;
    }
  }
  return top;
}

// Convert ClassWiz tokens into standard LaTeX for Desmos Graphing Calculator
const LATEX_TOK = {
  '×': '\\cdot ',
  '÷': '/',
  '−': '-',
  'π': '\\pi ',
  'sin(': '\\sin(',
  'cos(': '\\cos(',
  'tan(': '\\tan(',
  'sin⁻¹(': '\\arcsin(',
  'cos⁻¹(': '\\arccos(',
  'tan⁻¹(': '\\arctan(',
  'ln(': '\\ln(',
  'log(': '\\log(',
  '°': '\\cdot\\frac{\\pi}{180}',
};

export function toLatex(tokens) {
  const renderNodes = (nodes) =>
    nodes
      .map((n) => {
        if (n.kind === 'tok') return LATEX_TOK[n.t] ?? n.t;
        const s = n.slots.map((sl) => renderNodes(sl.nodes));
        switch (n.name) {
          case '⟦frac': return `\\frac{${s[0] || '0'}}{${s[1] || '1'}}`;
          case '⟦mix': return `${s[0] || '0'}\\frac{${s[1] || '0'}}{${s[2] || '1'}}`;
          case '⟦sqrt': return `\\sqrt{${s[0] || ''}}`;
          case '⟦cbrt': return `\\sqrt[3]{${s[0] || ''}}`;
          case '⟦nroot': return `\\sqrt[${s[0] || '2'}]{${s[1] || ''}}`;
          case '⟦sup': return `^{${s[0] || ''}}`;
          case '⟦e10': return `\\cdot 10^{${s[0] || '0'}}`;
          case '⟦logb': return `\\log_{${s[0] || '10'}}(${s[1] || ''})`;
          case '⟦abs': return `\\left|${s[0] || ''}\\right|`;
          case '⟦int': return `\\int_{${s[1] || '0'}}^{${s[2] || '1'}} ${s[0] || ''} \\, dx`;
          case '⟦ddx': return `\\frac{d}{dx}\\left(${s[0] || ''}\\right)`;
          case '⟦sum': return `\\sum_{x=${s[1] || '1'}}^{${s[2] || '10'}} ${s[0] || ''}`;
          default: return s.join('');
        }
      })
      .join('');

  return renderNodes(parseTree(tokens)).trim();
}