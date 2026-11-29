// The button stays pressed while the finger is down
// and comes back the moment the finger is lifted.
const SELECTOR = '.key, .d-btn, .ck';

const active = new Map(); // pointerId -> pressed element

function release(id) {
  const el = active.get(id);
  if (!el) return;
  active.delete(id);
  el.classList.remove('pressed');
}

if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const el = e.target.closest && e.target.closest(SELECTOR);
      if (!el) return;
      el.classList.add('pressed');
      active.set(e.pointerId, el);
    },
    { passive: true, capture: true }
  );

  ['pointerup', 'pointercancel'].forEach((type) => {
    window.addEventListener(type, (e) => release(e.pointerId), { passive: true, capture: true });
  });
}