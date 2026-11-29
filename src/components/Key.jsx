import { memo } from 'react';
import { DPAD } from '../data/keys';
import { playClick } from '../engine/clickSound';

function renderLabel(txt) {
  if (!txt) return null;

  if (txt.startsWith('hex:')) {
    const ch = txt.slice(4);

    return (
      <span className="hex-key">
        <span className="hex-tl" />
        <span className="hex-ch">{ch}</span>
        <span className="hex-br" />
      </span>
    );
  }

  if (txt.startsWith('base:')) {
    return <span className="base-lbl">{txt.slice(5)}</span>;
  }

  if (txt === 'icon:ang') {
    return (
      <span className="ang-grp">
        <span className="ang-box">
          <span className="ang-left" />
          <span className="ang-sym">∠</span>
          <span className="ang-right" />
        </span>
        <span className="ang-arr">←</span>
      </span>
    );
  }

  if (txt === 'icon:imag') {
    return <span className="imag-i">i</span>;
  }

  if (txt === 'icon:colon') {
    return <span className="colon-lbl">:</span>;
  }

  if (txt === 'icon:pow') {
    return (
      <span className="pow-key">
        x<span className="pow-box" />
      </span>
    );
  }

  if (txt === 'icon:frac') {
    return (
      <span className="frac-icon">
        <span className="fbox solid" />
        <span className="fbar" />
        <span className="fbox hollow" />
      </span>
    );
  }

  if (txt === 'icon:mixed') {
    return (
      <span className="mixed-icon">
        <span className="fbox solid" />

        <span className="frac-icon sm">
          <span className="fbox hollow" />
          <span className="fbar" />
          <span className="fbox hollow" />
        </span>
      </span>
    );
  }

  return txt;
}

// ---------------------------------------------------------------------
// Tap handling
//
// A key fires only on a real tap:
//  - touch / pen: on pointerup, and only if the finger did not travel
//    (a scroll ends in pointercancel or a long move -> no sound, no press)
//  - mouse: instantly on pointerdown (nothing to scroll there)
//  - keyboard / assistive tech: via click with detail === 0
// ---------------------------------------------------------------------
const MOVE_SLOP = 10; // px a finger may drift and still count as a tap
const downs = new Map(); // pointerId -> start point (one entry per finger)

// The decorative solar panel glows briefly on every press (no CSS :has())
let litTimer = 0;
let solarEl = null;
function lightSolar() {
  if (!solarEl || !solarEl.isConnected) solarEl = document.querySelector('.solar');
  const el = solarEl;
  if (!el) return;
  el.classList.add('lit');
  clearTimeout(litTimer);
  litTimer = setTimeout(() => el.classList.remove('lit'), 140);
}

function tapProps(fire) {
  return {
    onPointerDown(e) {
      if (e.pointerType === 'mouse') {
        if (e.button === 0) fire();
        return;
      }
      downs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    },
    onPointerMove(e) {
      const d = downs.get(e.pointerId);
      if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > MOVE_SLOP) downs.delete(e.pointerId);
    },
    onPointerUp(e) {
      if (downs.delete(e.pointerId)) fire();
    },
    onPointerCancel(e) {
      downs.delete(e.pointerId);
    },
    onClick(e) {
      if (e.detail === 0) fire();
    },
  };
}

function Key({ k, onPress }) {
  const dpad = (d) =>
    tapProps(() => {
      playClick('soft');
      onPress(d);
      lightSolar();
    });

  if (k.dpad) {
    return (
      <div
        className="dpad"
        style={{
          gridColumn: '3 / 5',
          gridRow: 'span 2',
        }}
      >
        <svg
          viewBox="0 0 120 82"
          className="dpad-svg"
        >
          <defs>
            {/* 3D Brushed Metallic Silver Surface */}
            <linearGradient id="metalTop" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="28%" stopColor="#dcdce0" />
              <stop offset="65%" stopColor="#a6a6ad" />
              <stop offset="100%" stopColor="#e8e8ec" />
            </linearGradient>

            <linearGradient id="metalSide" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#f4f4f6" />
              <stop offset="50%" stopColor="#b8b8c0" />
              <stop offset="100%" stopColor="#7c7c84" />
            </linearGradient>

            {/* 3D Bevel Edge Highlight */}
            <linearGradient id="bevelEdge" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#45454a" stopOpacity="0.9" />
            </linearGradient>

            {/* Center Cutout Depth */}
            <radialGradient id="centerWell" cx="50%" cy="45%" r="55%">
              <stop offset="0%" stopColor="#141416" />
              <stop offset="80%" stopColor="#1e1e21" />
              <stop offset="100%" stopColor="#09090a" />
            </radialGradient>
          </defs>

          {/* Outer Recessed Housing */}
          <ellipse cx="60" cy="41" rx="57" ry="38" fill="#101012" stroke="#2c2c30" strokeWidth="1.2" />

          {/* UP Key (Curved Trapezoid Arc) */}
          <g className="d-btn" {...dpad(DPAD.up)}>
            <path
              d="M 27,13 C 45,3 75,3 93,13 L 78,26 C 67,20 53,20 42,26 Z"
              fill="url(#metalTop)"
              stroke="url(#bevelEdge)"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <polygon points="60,11 56,16 64,16" fill="#4a4a50" opacity="0.55" />
          </g>

          {/* DOWN Key (Curved Trapezoid Arc) */}
          <g className="d-btn" {...dpad(DPAD.down)}>
            <path
              d="M 42,56 C 53,62 67,62 78,56 L 93,69 C 75,79 45,79 27,69 Z"
              fill="url(#metalSide)"
              stroke="url(#bevelEdge)"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <polygon points="60,71 56,66 64,66" fill="#3a3a40" opacity="0.65" />
          </g>

          {/* LEFT Key (Curved Trapezoid Arc) */}
          <g className="d-btn" {...dpad(DPAD.left)}>
            <path
              d="M 21,17 C 5,30 5,52 21,65 L 36,52 C 29,45 29,37 36,30 Z"
              fill="url(#metalTop)"
              stroke="url(#bevelEdge)"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <polygon points="16,41 21,37 21,45" fill="#4a4a50" opacity="0.55" />
          </g>

          {/* RIGHT Key (Curved Trapezoid Arc) */}
          <g className="d-btn" {...dpad(DPAD.right)}>
            <path
              d="M 99,17 L 84,30 C 91,37 91,45 84,52 L 99,65 C 115,52 115,30 99,17 Z"
              fill="url(#metalSide)"
              stroke="url(#bevelEdge)"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <polygon points="104,41 99,37 99,45" fill="#3a3a40" opacity="0.65" />
          </g>

          {/* Center Black Oval Cutout */}
          <ellipse cx="60" cy="41" rx="22" ry="13.5" fill="url(#centerWell)" stroke="#080809" strokeWidth="1.2" />
        </svg>
      </div>
    );
  }

  const round = k.cls === 'round';
  const isAlpha = k.id === 'alpha';

  const top = round && !isAlpha
    ? [k.l, k.s?.[0]].filter(Boolean).join(' ')
    : k.s?.[0];

  const alVal = isAlpha ? k.l : k.al?.[0];

  return (
    <div className="key-wrap">

      <div
        className="key-labels"
        style={round ? { justifyContent: 'center' } : undefined}
      >
        {top && (
          <span className="sh">
            {renderLabel(top)}
          </span>
        )}

        {alVal && (
          <span className="al">
            {renderLabel(alVal)}
          </span>
        )}
      </div>

      <button
        type="button"
        className={`key ${k.cls}`}
        {...tapProps(() => {
          playClick();
          onPress(k);
          lightSolar();
        })}
      >
        {round ? '' : renderLabel(k.l)}
      </button>

    </div>
  );
}

// Keys never change, so skip re-rendering all ~40 of them on every calculator update
export default memo(Key);