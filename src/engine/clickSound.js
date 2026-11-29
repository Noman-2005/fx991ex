// Premium soft click sound — synthesized with Web Audio (no asset files)
let ctx = null;
let master = null;
let noiseBuf = null;
let enabled = true;

export const setSoundEnabled = (v) => { enabled = !!v; };
export const isSoundEnabled = () => enabled;

function getCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);

    // tiny pre-baked noise buffer for the "tick" layer
    const len = Math.floor(ctx.sampleRate * 0.03);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// kind: 'key' (normal) | 'soft' (d-pad, slightly lower/quieter)
export function playClick(kind = 'key') {
  if (!enabled) return;
  const c = getCtx();
  if (!c) return;

  const t = c.currentTime;
  const soft = kind === 'soft';
  const detune = 1 + (Math.random() - 0.5) * 0.06; // ±3% natural variation

  // 1) Body: short pitch-dropping sine "thump"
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

  // 2) Tick: high-passed noise burst for crisp texture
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