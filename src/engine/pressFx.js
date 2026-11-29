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
// Keep the text cursor solid while the user is typing,
// and let it blink again after a short pause.
const TYPING_HOLD = 600; // ms of silence before the cursor starts blinking again
let typingTimer = 0;

function markTyping() {
  const root = document.documentElement;
  if (!root.classList.contains('typing')) root.classList.add('typing');
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => root.classList.remove('typing'), TYPING_HOLD);
}

if (typeof window !== 'undefined') {
  ['pointerdown', 'pointerup', 'keydown'].forEach((type) => {
    window.addEventListener(
      type,
      (e) => {
        // pointer events count only when they hit a calculator key
        if (type !== 'keydown' && !(e.target.closest && e.target.closest('.key, .d-btn'))) return;
        markTyping();
      },
      { passive: true, capture: true }
    );
  });
}