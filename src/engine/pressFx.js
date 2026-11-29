// Instant press feedback: adds a "pressed" class on pointerdown,
// so the visual change does not wait for the CSS :active state.
const SELECTOR = '.key, .d-btn, .ck';
const MIN_HOLD = 30; // ms the pressed look stays, so very quick taps are still visible

const active = new Map(); // pointerId -> { el, t }

function release(id) {
  const item = active.get(id);
  if (!item) return;
  active.delete(id);
  const wait = Math.max(0, MIN_HOLD - (performance.now() - item.t));
  const el = item.el;
  if (wait === 0) el.classList.remove('pressed');
  else setTimeout(() => el.classList.remove('pressed'), wait);
}

if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const el = e.target.closest && e.target.closest(SELECTOR);
      if (!el) return;
      el.classList.add('pressed');
      active.set(e.pointerId, { el, t: performance.now() });
    },
    { passive: true, capture: true }
  );

  ['pointerup', 'pointercancel'].forEach((type) => {
    window.addEventListener(type, (e) => release(e.pointerId), { passive: true, capture: true });
  });
}