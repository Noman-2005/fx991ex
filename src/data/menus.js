import { CONST, CONV } from './tables';
import { numToks } from '../engine/format';

const MODES = [
  ['Calculate', 'calculate'], ['Complex', 'complex'], ['Base-N', 'base'],
  ['Matrix', 'matrix'], ['Vector', 'vector'], ['Statistics', 'stat'],
  ['Distribution', 'dist'], ['Spreadsheet', 'sheet'], ['Table', 'table'],
   ['Equation/Func', 'eq'], ['Inequality', 'ineq'], ['Ratio', 'ratio'],
];

const ins = (l, t = l) => ({ l, ins: t });
const set = (l, key, v) => ({ l, act: 'SET', arg: { key, v } });
const POLY = { 2: 'aX²+bX+c', 3: 'aX³+bX²+cX+d', 4: 'aX⁴+bX³+cX²+dX+e' };

// Returns { title, items } for a menu id
export function getMenu(id, mp, st) {
  switch (id) {
    case 'main':
      return { title: 'MENU', items: MODES.map(([l, m]) => ({ l, act: 'MODE', arg: m })) };

    case 'setup':
      return {
        title: 'SETUP',
        paged: true,
        items: [
          { l: 'Input/Output', menu: 's_io' },
          { l: 'Angle Unit', menu: 's_angle' },
          { l: 'Number Format', menu: 's_fmt' },
          { l: 'Engineer Symbol', menu: 's_engsym' },

          { l: 'Fraction Result', menu: 's_frac' },
          { l: 'Complex', menu: 's_cpx' },
          { l: 'Statistics', menu: 's_stat' },
          { l: 'Spreadsheet', menu: 's_sheet' },

          { l: 'Equation/Func', menu: 's_eqn' },
          { l: 'Table', menu: 's_table' },
          { l: 'Decimal Mark', menu: 's_dec' },
          { l: 'Digit Separator', menu: 's_sep' },

          { l: 'MultiLine Font', menu: 's_font' },
          { l: 'QR Code', menu: 's_qr' },
          { l: 'Contrast', menu: 's_contrast' },
        ],
      };
    case 's_io':
      return { title: 'Input/Output?', ask: true, items: [set('MathI/MathO', 'io', 'Math'), set('MathI/DecimalO', 'io', 'Dec')] };
    case 's_angle':
      return { title: 'Angle Unit?', ask: true, items: [set('Degree', 'angle', 'DEG'), set('Radian', 'angle', 'RAD'), set('Gradian', 'angle', 'GRA')] };
    case 's_fmt':
      return { title: 'Number Format?', ask: true, items: [{ l: 'Fix', menu: 's_fix' }, { l: 'Sci', menu: 's_sci' }, { l: 'Norm', menu: 's_norm' }] };
    case 's_fix':
      return { title: 'Fix 0~9?', items: Array.from({ length: 10 }, (_, n) => set(`Fix ${n}`, 'fmt', { t: 'fix', n })) };
    case 's_sci':
      return { title: 'Sci 1~10?', items: Array.from({ length: 10 }, (_, i) => set(`Sci ${i + 1}`, 'fmt', { t: 'sci', n: i + 1 === 10 ? 0 : i + 1 })) };
    case 's_norm':
      return { title: 'Norm?', ask: true, items: [set('Norm 1', 'fmt', { t: 'norm', n: 1 }), set('Norm 2', 'fmt', { t: 'norm', n: 2 })] };
    case 's_engsym':
      return { title: 'Engineer Symbol?', ask: true, items: [set('On', 'engSym', true), set('Off', 'engSym', false)] };
    case 's_frac':
      return { title: 'Fraction Result?', ask: true, items: [set('ab/c', 'frac', 'mixed'), set('d/c', 'frac', 'improper')] };
    case 's_cpx':
      return { title: 'Complex?', ask: true, items: [set('a+bi', 'cpx', 'rect'), set('r∠θ', 'cpx', 'polar')] };
    case 's_stat':
      return { title: 'Statistics?', ask: true, items: [{ l: 'Frequency', menu: 's_statfreq' }] };
    case 's_statfreq':
      return { title: 'Frequency?', ask: true, items: [set('On', 'statFreq', true), set('Off', 'statFreq', false)] };
    case 's_sheet':
      return { title: 'Spreadsheet?', ask: true, items: [{ l: 'Auto Calc', menu: 's_sheetcalc' }, { l: 'Show Cell', menu: 's_sheetcell' }] };
    case 's_sheetcalc':
      return { title: 'Auto Calc?', ask: true, items: [set('On', 'autoCalc', true), set('Off', 'autoCalc', false)] };
    case 's_sheetcell':
      return { title: 'Show Cell?', ask: true, items: [set('Formula', 'showCell', 'formula'), set('Value', 'showCell', 'value')] };
    case 's_eqn':
      return { title: 'Equation/Func?', ask: true, items: [{ l: 'Complex Roots', menu: 's_eqncpx' }] };
    case 's_eqncpx':
      return { title: 'Complex Roots?', ask: true, items: [set('On', 'eqnCpx', true), set('Off', 'eqnCpx', false)] };
    case 's_table':
      return { title: 'Table?', ask: true, items: [set('f(x)', 'tableG', false), set('f(x),g(x)', 'tableG', true)] };
    case 's_dec':
      return { title: 'Decimal Mark?', ask: true, items: [set('Dot', 'decMark', '.'), set('Comma', 'decMark', ',')] };
    case 's_sep':
      return { title: 'Digit Separator?', ask: true, items: [set('On', 'sep', true), set('Off', 'sep', false)] };
    case 's_font':
      return { title: 'MultiLine Font?', ask: true, items: [set('Normal Font', 'font', 'normal'), set('Small Font', 'font', 'small')] };
    case 's_qr':
      return { title: 'QR Code?', ask: true, items: [set('Version 3', 'qr', 3), set('Version 11', 'qr', 11)] };
    case 's_contrast':
      return { title: 'Contrast?', ask: true, items: [set('Light', 'contrast', 'light'), set('Normal', 'contrast', 'normal'), set('Dark', 'contrast', 'dark')] };

    case 'optn':
      if (st.mode === 'base') {
        return {
          title: 'OPTN',
          items: [ins('and'), ins('or'), ins('xor'), ins('xnor'), ins('Not', 'Not('), ins('Neg', 'Neg(')],
        };
      }
      if (st.mode === 'complex') {
        return {
          title: 'OPTN',
          items: [
            ins('Arg', 'Arg('), ins('Conjg', 'Conjg('), ins('ReP', 'ReP('), ins('ImP', 'ImP('),
            set('▶r∠θ', 'cpx', 'polar'), set('▶a+bi', 'cpx', 'rect'),
          ],
        };
      }
      return {
        title: 'OPTN',
        items: [
          { l: 'Hyperbolic Func', menu: 'hyper' },
          { l: 'Angle Unit', menu: 'angle' },
          { l: 'Numeric Calc', menu: 'numc' },
        ],
      };
    case 'hyper':
      return {
        title: 'Hyperbolic',
        items: ['sinh', 'cosh', 'tanh', 'sinh⁻¹', 'cosh⁻¹', 'tanh⁻¹'].map((n) => ins(n, `${n}(`)),
      };
    case 'angle':
      return {
        title: 'Angle Unit',
        items: [ins('°', '°'), ins('ʳ (rad)', 'ʳ'), ins('ᵍ (grad)', 'ᵍ'), ins('′', '′'), ins('″', '″'), { l: '▶DMS', act: 'DMS' }],
      };
    case 'numc':
      return {
        title: 'Numeric Calc',
        items: [
          ins('GCD', 'GCD('), ins('LCM', 'LCM('), ins('∏', '∏('), ins('Pol', 'Pol('), ins('Rec', 'Rec('),
          ins('PreAns'), ins('Ran#'), { l: '▶DMS', act: 'DMS' }, { l: 'FACT', act: 'FACT' },
        ],
      };

    case 'const':
      return { title: 'CONST', items: CONST.map((c, i) => ({ l: c.name, menu: 'constc', mp: { i } })) };
    case 'constc':
      return {
        title: CONST[mp.i].name,
        items: CONST[mp.i].items.map(([l, v]) => ins(l, numToks(v).join('|'))),
      };
    case 'conv':
      return { title: 'CONV', items: CONV.map((c, i) => ({ l: c.name, menu: 'convc', mp: { i } })) };
    case 'convc':
      return {
        title: CONV[mp.i].name,
        items: CONV[mp.i].items.map(([l], j) => ({ l, act: 'CONV', arg: [mp.i, j] })),
      };

    case 'dist':
      return {
        title: 'Distribution',
        items: [
          ['Normal PD', 'normPD'], ['Normal CD', 'normCD'], ['Inverse Normal', 'invN'],
          ['Binomial PD', 'binPD'], ['Binomial CD', 'binCD'], ['Poisson PD', 'poiPD'], ['Poisson CD', 'poiCD'],
        ].map(([l, type]) => ({ l, form: 'dist', fp: { type } })),
      };
    case 'stat':
      return {
        title: 'Statistics',
        items: [
          ['1-Variable', '1', null], ['y=a+bx', '2', 'lin'], ['y=a+bx+cx²', '2', 'quad'],
          ['y=a+b·ln x', '2', 'log'], ['y=a·e^(bx)', '2', 'exp'], ['y=a·b^x', '2', 'abx'],
          ['y=a·x^b', '2', 'pow'], ['y=a+b/x', '2', 'inv'],
        ].map(([l, kind, reg]) => ({ l, form: 'stat', fp: { kind, reg } })),
      };
    case 'matrix':
      return {
        title: 'Matrix',
        items: [
          ['A+B', 'add'], ['A−B', 'sub'], ['A×B', 'mul'], ['det A', 'det'],
          ['A⁻¹', 'inv'], ['Aᵀ', 'trn'], ['Identity', 'id'],
        ].map(([l, op]) => ({ l, form: 'matsize', fp: { op } })),
      };
    case 'vector':
      return {
        title: 'Vector',
        items: [
          ['A+B', 'add'], ['A−B', 'sub'], ['A·B', 'dot'], ['A×B', 'cross'],
          ['|A|', 'abs'], ['Unit A', 'unit'], ['Angle(A,B)', 'ang'],
        ].map(([l, op]) => ({ l, menu: 'vecdim', mp: { op } })),
      };
    case 'vecdim':
      return {
        title: 'Dimension',
        items: [2, 3].map((dim) => ({ l: `${dim}D`, form: 'vec', fp: { op: mp.op, dim } })),
      };
        case 'eq':
      return {
        title: '',
        ask: true,
        items: [{ l: 'Simul Equation', menu: 'eqsim' }, { l: 'Polynomial', menu: 'eqpoly' }],
      };
    case 'eqsim':
      return {
        title: '',
        ask: true,
        base: 2,
                prompt: ['Simul Equation', 'Number of', '    Unknowns?', 'Select 2~4'],
        items: [2, 3, 4].map((n) => ({ l: `${n} unknowns`, form: 'sim', fp: { n } })),
      };
    case 'eqpoly':
      return {
        title: '',
        ask: true,
        base: 2,
        prompt: ['Polynomial', 'Degree?', 'Select 2~4'],
        items: [2, 3, 4].map((n) => ({ l: `Degree ${n}`, form: 'poly', fp: { n } })),
      };
    case 'ineq':
      return { title: 'Inequality', items: [2, 3, 4].map((n) => ({ l: `Degree ${n}`, menu: 'ineqsg', mp: { n } })) };
    case 'ineqsg':
      return {
        title: `Degree ${mp.n}`,
        items: ['>', '<', '≥', '≤'].map((op) => ({ l: `${POLY[mp.n]}${op}0`, form: 'ineq', fp: { n: mp.n, op } })),
      };
    case 'ratio':
      return {
        title: 'Ratio',
        items: [{ l: 'A:B=X:D', form: 'ratio', fp: { t: 1 } }, { l: 'A:B=C:X', form: 'ratio', fp: { t: 2 } }],
      };
    default:
      return { title: '', items: [] };
  }
}