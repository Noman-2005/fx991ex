import { useEffect, useMemo } from 'react';

// Special results that trigger a little celebration
const EGGS = [
  { v: Math.PI, text: 'π · the circle constant' },
  { v: Math.E, text: 'e · Euler’s number' },
  { v: (1 + Math.sqrt(5)) / 2, text: 'φ · the golden ratio' },
  { v: 42, text: '42 · the answer to everything' },
  { v: 1729, text: '1729 · Ramanujan’s taxi number' },
];

export function findEgg(raw) {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  return EGGS.find((e) => Math.abs(raw - e.v) <= 1e-9 * Math.max(1, Math.abs(e.v))) || null;
}

const COLORS = ['#ffd36b', '#fff3c4', '#ffa6c1', '#ffffff', '#a8ecc8', '#ffb877'];

export default function EasterEgg({ egg, onDone }) {
  const bits = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => {
        const a = (Math.PI * 2 * i) / 26 + Math.random() * 0.35;
        const dist = 55 + Math.random() * 95;
        return {
          dx: Math.cos(a) * dist,
          dy: Math.sin(a) * dist * 0.75 + 22 + Math.random() * 24,
          rot: (Math.random() - 0.5) * 600,
          size: 4 + Math.random() * 5,
          color: COLORS[i % COLORS.length],
          delay: Math.random() * 0.12,
          round: i % 3 === 0,
        };
      }),
    []
  );

  useEffect(() => {
    const t = setTimeout(onDone, 2200);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <div className="egg" role="status">
      {bits.map((b, i) => (
        <i
          key={i}
          className={b.round ? 'rd' : ''}
          style={{
            '--dx': `${b.dx}px`,
            '--dy': `${b.dy}px`,
            '--rot': `${b.rot}deg`,
            '--s': `${b.size}px`,
            '--c': b.color,
            '--d': `${b.delay}s`,
          }}
        />
      ))}
      <span className="egg-cap">{egg.text}</span>
    </div>
  );
}