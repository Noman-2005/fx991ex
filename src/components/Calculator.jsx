import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { useCalculator } from '../hooks/useCalculator';
import { TOP, SCI, PAD, ALL } from '../data/keys';
import { THEMES, loadTheme, applyTheme } from '../data/themes';
import Display from './Display';
import Key from './Key';
import EasterEgg, { findEgg } from './EasterEgg';
import { playClick, setSoundEnabled, isSoundEnabled } from '../engine/clickSound';

// Physical keyboard -> key id
const KEYMAP = {
  '+': 'plus', '-': 'minus', '*': 'mul', '/': 'div', '.': 'dot',
  '(': 'lp', ')': 'rp', '^': 'pow', x: 'x', Enter: 'eq', '=': 'eq',
  Backspace: 'del', Escape: 'ac',
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
};

// Speaker: a slash (with a gap cut around it) draws in when muted (CSS-driven)
const SpeakerIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <defs>
      {/* the slash cuts a small gap out of the speaker, like the standard mute icon */}
      <mask id="spk-cut" maskUnits="userSpaceOnUse" x="-2" y="-2" width="28" height="28">
        <rect x="-2" y="-2" width="28" height="28" fill="#fff" stroke="none" />
        <path className="slash-cut" d="M4 4l16 16" pathLength="1" stroke="#000" strokeWidth="5.4" strokeLinecap="butt" />
      </mask>
    </defs>
    <g mask="url(#spk-cut)">
      <path d="M11 5 6 9H3v6h3l5 4V5z" fill="currentColor" stroke="none" />
      <path d="M15.5 8.6a4.6 4.6 0 0 1 0 6.8" />
      <path d="M18.6 5.6a9 9 0 0 1 0 12.8" />
    </g>
    <path className="slash" d="M4 4l16 16" pathLength="1" strokeWidth="2.3" strokeLinecap="butt" />
  </svg>
);

export default function Calculator({ onOpenDesmos }) {
  const { state, press } = useCalculator();

  const [themeId, setThemeId] = useState(loadTheme);
  const [soundOn, setSoundOn] = useState(isSoundEnabled);
  const [swap, setSwap] = useState(false);
  const [note, setNote] = useState(''); // screen-reader announcement only
  const [egg, setEgg] = useState(null);

  // Apply theme before paint (no flash)
  useLayoutEffect(() => {
    applyTheme(themeId);
  }, [themeId]);

  const selectTheme = (id) => {
    if (id === themeId) return;
    setThemeId(id);
    setSwap(true);
    playClick('soft');
    setNote(`${THEMES.find((t) => t.id === id)?.name || ''} theme`);
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundEnabled(next);
    if (next) playClick('soft'); // confirmation tick when turning on (before React work)
    setSoundOn(next);
    setNote(next ? 'Sound on' : 'Sound off');
  };

  useEffect(() => {
    if (!swap) return undefined;
    const t = setTimeout(() => setSwap(false), 450);
    return () => clearTimeout(t);
  }, [swap]);

  // Easter egg: fires right after a result is committed
  useEffect(() => {
    if (state.power !== 'on' || state.overlay || !state.fresh) return;
    const hit = findEgg(state.raw);
    setEgg(hit ? { ...hit, n: Date.now() } : null);
  }, [state.hist]); // eslint-disable-line react-hooks/exhaustive-deps

  const clearEgg = useCallback(() => setEgg(null), []);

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
    <div className={`calc${swap ? ' theme-swap' : ''}`}>
      <div className="head">
        <div>
          <div className="brand">CASIO</div>
          <div className="model">fx-991EX</div>
          <div className="wiz">CLASSWIZ</div>
        </div>

        <div className="head-right">
          <div className="solar" aria-hidden="true" />

          <div className="ctl">
            <div className="ck-group" role="radiogroup" aria-label="Calculator theme">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={t.id === themeId}
                  aria-label={t.name}
                  title={t.name}
                  className="ck two"
                  style={{ '--a': t.a, '--b': t.b }}
                  onClick={() => selectTheme(t.id)}
                />
              ))}
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={soundOn}
              aria-label="Sound"
              title={soundOn ? 'Sound on' : 'Sound off'}
              className="ck snd"
              onClick={toggleSound}
            >
              <SpeakerIcon />
            </button>
          </div>

          <span className="sr-only" role="status" aria-live="polite">{note}</span>
        </div>
      </div>

      <div className="lcd-bezel">
        <Display s={state} onOpenDesmos={onOpenDesmos} />
        {egg && <EasterEgg key={egg.n} egg={egg} onDone={clearEgg} />}
      </div>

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