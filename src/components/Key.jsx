import { DPAD } from '../data/keys';

export default function Key({ k, onPress }) {
  if (k.dpad) {
    return (
      <div className="dpad" style={{ gridColumn: '3 / 5', gridRow: 'span 2' }}>
        <button className="d up" onClick={() => onPress(DPAD.up)}>▲</button>
        <button className="d down" onClick={() => onPress(DPAD.down)}>▼</button>
        <button className="d left" onClick={() => onPress(DPAD.left)}>◄</button>
        <button className="d right" onClick={() => onPress(DPAD.right)}>►</button>
      </div>
    );
  }

  const round = k.cls === 'round';
  // Round keys (SHIFT, ALPHA, MENU, ON) show their name above the button
  const top = round ? [k.l, k.s?.[0]].filter(Boolean).join(' ') : k.s?.[0];

  return (
    <div className="key-wrap">
      <div className="key-labels">
        <span className="sh">{top}</span>
        <span className="al">{k.al?.[0]}</span>
      </div>
      <button className={`key ${k.cls}`} onClick={() => onPress(k)}>
        {round ? '' : k.l}
      </button>
    </div>
  );
}