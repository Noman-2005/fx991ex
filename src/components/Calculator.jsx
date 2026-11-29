import { useEffect } from 'react';
import { useCalculator } from '../hooks/useCalculator';
import { TOP, SCI, PAD, ALL } from '../data/keys';
import Display from './Display';
import Key from './Key';
import { playClick } from '../engine/clickSound';

// Physical keyboard -> key id
const KEYMAP = {
  '+': 'plus', '-': 'minus', '*': 'mul', '/': 'div', '.': 'dot',
  '(': 'lp', ')': 'rp', '^': 'pow', x: 'x', Enter: 'eq', '=': 'eq',
  Backspace: 'del', Escape: 'ac',
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
};

export default function Calculator({ onOpenDesmos }) {
  const { state, press } = useCalculator();

  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === ',') {
        e.preventDefault();
        playClick();
        press({ id: 'kb', m: 'ins:,' });
        return;
      }
      if (state.mode === 'base' && /^[a-f]$/i.test(e.key)) {
        e.preventDefault();
        playClick();
        press({ id: 'kb', m: `ins:${e.key.toUpperCase()}` });
        return;
      }
      const id = /^\d$/.test(e.key) ? e.key : KEYMAP[e.key];
      const key = ALL.find((k) => k.id === id);
      if (key) {
        e.preventDefault();
        playClick();
        press(key);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press, state.mode]);

  return (
    <div className="calc">
      <div className="head">
        <div>
          <div className="brand">CASIO</div>
          <div className="model">fx-991EX</div>
          <div className="wiz">CLASSWIZ</div>
        </div>
        <div className="solar" />
      </div>

     <Display s={state} onOpenDesmos={onOpenDesmos} />

      <div className="grid grid6 top">
        {TOP.map((k) => <Key key={k.id} k={k} onPress={press} />)}
      </div>
      <div className="grid grid6">
        {SCI.map((k) => <Key key={k.id} k={k} onPress={press} />)}
      </div>
      <div className="grid grid5">
        {PAD.map((k) => <Key key={k.id} k={k} onPress={press} />)}
      </div>
    </div>
  );
}