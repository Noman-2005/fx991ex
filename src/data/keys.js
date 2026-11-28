// K(id, label, main, shift, alpha, cls)
// shift / alpha format: [label, action]
// Action format: "ins:tok1|tok2" inserts tokens, "tpl:NAME" inserts a natural-display
// template (see engine/tpl.js), "act:NAME" runs a command
const K = (id, l, m, s = null, al = null, cls = '') => ({ id, l, m, s, al, cls });

export const DPAD = {
  up: K('up', '▲', 'act:UP'),
  down: K('down', '▼', 'act:DOWN'),
  left: K('left', '◄', 'act:LEFT'),
  right: K('right', '►', 'act:RIGHT'),
};

export const TOP = [
  K('shift', 'SHIFT', 'act:SHIFT', null, null, 'round'),
  K('alpha', 'ALPHA', 'act:ALPHA', null, null, 'round'),
  { id: 'dpad', dpad: true },
  K('menu', 'MENU', 'act:MENU', ['SETUP', 'act:SETUP'], null, 'round'),
  K('on', 'ON', 'act:ON', null, null, 'round'),
  K('optn', 'OPTN', 'act:OPTN', ['QR', 'act:QR']),
  K('calc', 'CALC', 'act:CALC', ['SOLVE', 'act:SOLVE'], ['=', 'ins:=']),
  K('int', '∫□', 'tpl:int', ['d/dx', 'tpl:ddx'], ['icon:colon', 'ins::']),
  K('x', 'x', 'ins:x', ['Σ', 'tpl:sum']),
];

export const SCI = [
  K('frac', 'icon:frac', 'tpl:frac', ['icon:mixed', 'tpl:mix']),
  K('sqrt', '√▫', 'tpl:sqrt', ['∛▫', 'tpl:cbrt']),
 K('sq', 'x²', 'tpl:sq', ['x³', 'tpl:cube'], ['base:DEC', null]),
  K('pow', 'icon:pow', 'tpl:pow', ['▫√▫', 'tpl:nroot'], ['base:HEX', null]),
  K('logb', 'logₐ▫', 'tpl:logb', ['10▫', 'tpl:ten'], ['base:BIN', null]),
  K('ln', 'ln', 'ins:ln(', ['e▫', 'tpl:ex'], ['base:OCT', null]),

  K('neg', '(−)', 'ins:−', ['log', 'ins:log('], ['hex:A', 'ins:A']),
  K('dms', '° ′ ″', 'ins:°', ['FACT', 'act:FACT'], ['hex:B', 'ins:B']),
  K('inv', 'x⁻¹', 'tpl:inv', ['x!', 'ins:!'], ['hex:C', 'ins:C']),
  K('sin', 'sin', 'ins:sin(', ['sin⁻¹', 'ins:sin⁻¹('], ['hex:D', 'ins:D']),
  K('cos', 'cos', 'ins:cos(', ['cos⁻¹', 'ins:cos⁻¹('], ['hex:E', 'ins:E']),
  K('tan', 'tan', 'ins:tan(', ['tan⁻¹', 'ins:tan⁻¹('], ['hex:F', 'ins:F']),

  K('sto', 'STO', 'act:STO', ['RECALL', 'act:RECALL']),
  K('eng', 'ENG', 'act:ENG', ['icon:ang', 'ins:∠'], ['icon:imag', 'ins:i']),
  K('lp', '(', 'ins:(', ['Abs', 'tpl:abs']),
  K('rp', ')', 'ins:)', [',', 'ins:,'], ['x', 'ins:x']),
  K('sd', 'S⇔D', 'act:SD', ['ab/c⇔d/c', 'act:FRACFMT'], ['y', 'ins:y']),
  K('mp', 'M+', 'act:MPLUS', ['M−', 'act:MMINUS'], ['M', 'ins:M']),
];

export const PAD = [
  K('7', '7', 'ins:7', ['CONST', 'act:CONST'], null, 'num'),
  K('8', '8', 'ins:8', ['CONV', 'act:CONV'], null, 'num'),
  K('9', '9', 'ins:9', ['RESET', 'act:RESET'], null, 'num'),
  K('del', 'DEL', 'act:DEL', ['INS', 'act:INS'], ['UNDO', 'act:UNDO'], 'blue'),
  K('ac', 'AC', 'act:AC', ['OFF', 'act:OFF'], null, 'blue'),

  K('4', '4', 'ins:4', null, null, 'num'),
  K('5', '5', 'ins:5', null, null, 'num'),
  K('6', '6', 'ins:6', null, null, 'num'),
  K('mul', '×', 'ins:×', ['nPr', 'ins:nPr'], null, 'num'),
  K('div', '÷', 'ins:÷', ['nCr', 'ins:nCr'], null, 'num'),

  K('1', '1', 'ins:1', null, null, 'num'),
  K('2', '2', 'ins:2', null, null, 'num'),
  K('3', '3', 'ins:3', null, null, 'num'),
  K('plus', '+', 'ins:+', ['Pol', 'ins:Pol('], null, 'num'),
  K('minus', '−', 'ins:−', ['Rec', 'ins:Rec('], null, 'num'),

  K('0', '0', 'ins:0', ['Rnd', 'ins:Rnd('], null, 'num'),
  K('dot', '•', 'ins:.', ['Ran#', 'ins:Ran#'], ['RanInt', 'ins:RanInt('], 'num'),
  K('exp', '×10ˣ', 'tpl:e10', ['π', 'ins:π'], ['e', 'ins:e'], 'num'),
  K('ans', 'Ans', 'ins:Ans', ['%', 'ins:%'], null, 'num'),
  K('eq', '=', 'act:EQ', ['≈', 'act:EQ'], null, 'num'),
];

// Key that stores into a variable after STO
export const VARKEY = {
  neg: 'A', dms: 'B', inv: 'C', sin: 'D', cos: 'E', tan: 'F', rp: 'x', sd: 'y', mp: 'M',
};

// Direct base-switch keys in Base-N mode
export const BASEKEY = { sq: 'DEC', pow: 'HEX', logb: 'BIN', ln: 'OCT' };

export const ALL = [...TOP, ...SCI, ...PAD, ...Object.values(DPAD)].filter((k) => !k.dpad);