// MENU screen: 4 icons per row, two rows visible, selected icon inverted,
// number tag in each corner, "N:Name" caption underneath (like the real fx-991EX).

const sv = (children) => (
  <svg viewBox="0 0 40 28" className="mi" fill="none" stroke="currentColor" strokeWidth="2">
    {children}
  </svg>
);
const T = (props) => (
  <text fill="currentColor" stroke="none" fontFamily="monospace" fontWeight="700" textAnchor="middle" {...props} />
);

// Same order as the MODES list in data/menus.js
const ICONS = [
  // 1 Calculate
  sv(<><T x="20" y="12" fontSize="13">×÷</T><T x="20" y="25" fontSize="13">+−</T></>),
  // 2 Complex
  sv(<>
    <rect x="3" y="5" width="15" height="17" strokeWidth="1.8" />
    <T x="10.5" y="18" fontSize="13">i</T>
    <path d="M23 23H37M23 23L33 6M28.5 23A5 5 0 0 0 27.5 18.5" strokeWidth="1.8" />
  </>),
  // 3 Base-N
  sv(<><T x="11" y="11" fontSize="10">2</T><T x="29" y="11" fontSize="10">8</T><T x="11" y="25" fontSize="10">10</T><T x="29" y="25" fontSize="10">16</T></>),
  // 4 Matrix
  sv(<>
    <path d="M12 4H6V24H12M28 4H34V24H28" strokeWidth="2" />
    <rect x="13" y="7" width="5" height="5" strokeWidth="1.6" /><rect x="22" y="7" width="5" height="5" strokeWidth="1.6" />
    <rect x="13" y="16" width="5" height="5" strokeWidth="1.6" /><rect x="22" y="16" width="5" height="5" strokeWidth="1.6" />
  </>),
  // 5 Vector
  sv(<path d="M7 3V23H35M7 23L29 6M29 6H22M29 6V13" strokeWidth="2.2" />),
  // 6 Statistics
  sv(<>
    <path d="M3 24H37" strokeWidth="2" />
    <rect x="6" y="13" width="6" height="11" fill="currentColor" /><rect x="14" y="6" width="6" height="18" fill="currentColor" />
    <rect x="22" y="15" width="6" height="9" fill="currentColor" /><rect x="30" y="10" width="5" height="14" fill="currentColor" />
  </>),
  // 7 Distribution
  sv(<path d="M3 24H37M6 24C14 24 14 4 20 4C26 4 26 24 34 24" strokeWidth="2.2" />),
  // 8 Spreadsheet
  sv(<>
    {[0, 1, 2].map((r) => [0, 1, 2, 3].map((c) => (
      <rect key={`${r}${c}`} x={5 + c * 8} y={4 + r * 7} width="6" height="5" fill="currentColor" stroke="none" />
    )))}
  </>),
  // 9 Table
  sv(<><rect x="5" y="4" width="30" height="20" strokeWidth="2" /><path d="M5 11H35M5 17.5H35M20 4V24" strokeWidth="1.6" /></>),
  // A Equation
  sv(<><T x="20" y="12" fontSize="12">xy</T><T x="20" y="25" fontSize="12">=0</T></>),
  // B Inequality
  sv(<><T x="20" y="12" fontSize="12">xy</T><T x="20" y="25" fontSize="12">{'>'}0</T></>),
  // C Ratio
  sv(<>
    <rect x="3" y="8" width="11" height="12" strokeWidth="1.8" />
    <rect x="26" y="8" width="11" height="12" strokeWidth="1.8" />
    <T x="20" y="19" fontSize="15">:</T>
  </>),
];

export const menuLabel = (i) => (i < 9 ? String(i + 1) : 'ABC'[i - 9]);

// Which two rows are visible for the selected item
export function menuWindow(o) {
  const rows = Math.ceil(o.items.length / 4);
  const r = Math.floor(o.sel / 4);
  const top = Math.max(0, Math.min(r - 1, rows - 2));
  return { rows, top, up: top > 0, down: top + 2 < rows };
}

export default function ModeMenu({ o }) {
  const { top } = menuWindow(o);
  const cells = o.items.slice(top * 4, top * 4 + 8);
  return (
    <>
      <div className="menu-grid">
        {cells.map((it, k) => {
          const idx = top * 4 + k;
          return (
            <div key={idx} className={`cell${idx === o.sel ? ' sel' : ''}`}>
              {ICONS[idx]}
              <span className="num">{menuLabel(idx)}</span>
            </div>
          );
        })}
      </div>
      <div className="menu-label">
        {menuLabel(o.sel)}:{o.items[o.sel].l}
      </div>
    </>
  );
}