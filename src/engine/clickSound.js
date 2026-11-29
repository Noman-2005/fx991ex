// Premium soft click sound (Web Audio) + light haptics
const SOUND_KEY = 'fx991-sound';

let ctx = null;
let master = null;
let noiseBuf = null;
let enabled = true;

try { enabled = localStorage.getItem(SOUND_KEY) !== '0'; } catch {}

export const isSoundEnabled = () => enabled;
export const setSoundEnabled = (v) => {
  enabled = !!v;
  try { localStorage.setItem(SOUND_KEY, enabled ? '1' : '0'); } catch {}
};

function getCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC({ latencyHint: 'interactive' });
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);

    const len = Math.floor(ctx.sampleRate * 0.03);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Light tap feel (Android browsers; iPhone does not support the Vibration API)
function haptic(soft) {
  try {
    if (navigator.vibrate) navigator.vibrate(soft ? 6 : 9);
  } catch {}
}

// kind: 'key' (normal) | 'soft' (d-pad, theme, toggles)
export function playClick(kind = 'key') {
  if (!enabled) return;
  const soft = kind === 'soft';
  haptic(soft);

  const c = getCtx();
  if (!c) return;

  const t = c.currentTime;
  const detune = 1 + (Math.random() - 0.5) * 0.06;

  // Body: short pitch-dropping sine thump
  const osc = c.createOscillator();
  const og = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime((soft ? 380 : 520) * detune, t);
  osc.frequency.exponentialRampToValueAtTime(170, t + 0.045);
  og.gain.setValueAtTime(0.0001, t);
  og.gain.exponentialRampToValueAtTime(soft ? 0.12 : 0.18, t + 0.003);
  og.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
  osc.connect(og).connect(master);
  osc.start(t);
  osc.stop(t + 0.07);

  // Tick: high-passed noise burst
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const hp = c.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 2800;
  const ng = c.createGain();
  ng.gain.setValueAtTime(soft ? 0.03 : 0.06, t);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.018);
  src.connect(hp).connect(ng).connect(master);
  src.start(t);
  src.stop(t + 0.03);
}

// Mobile browsers only allow audio after a completed tap: unlock on the first one
if (typeof window !== 'undefined') {
  // pointerdown warms the context up before the first tap finishes, so the
  // very first click is not delayed; listeners stay until audio is running
  const events = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
  const unlock = () => {
    const c = getCtx();
    if (!c || c.state === 'running') events.forEach((e) => window.removeEventListener(e, unlock));
  };
  events.forEach((e) => window.addEventListener(e, unlock, { passive: true }));
}