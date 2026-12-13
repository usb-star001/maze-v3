// Procedural sound: every effect is a WebAudio oscillator, so the game ships no audio
// files and still sounds alive — footsteps, shard chimes, the Warden's proximity pulse,
// the portal's hum. Sound starts on the first interaction (browser autoplay rules).

let ctx = null;
let muted = false;
let master = null;

/** Creates the audio context on first use; returns null where WebAudio is unavailable. */
function ensure() {
  if (ctx) return ctx;
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

/** Toggles mute; returns the new muted state. */
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

/** True when sound is muted. */
export function isMuted() {
  return muted;
}

function tone(freq, durMs, type = 'sine', gain = 0.2, slideTo = null, delayMs = 0) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delayMs / 1000;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + durMs / 1000);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + durMs / 1000);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + durMs / 1000 + 0.05);
}

/** A soft footstep tick, alternating pitch. */
export function stepSound(n) {
  tone(n % 2 ? 180 : 150, 60, 'triangle', 0.05);
}

/** The shard chime: a bright two-note sparkle. */
export function shardSound() {
  tone(880, 120, 'sine', 0.16);
  tone(1318, 160, 'sine', 0.12, null, 60);
}

/** The key pickup: a rising triad. */
export function keySound() {
  tone(523, 110, 'triangle', 0.18);
  tone(659, 110, 'triangle', 0.18, null, 80);
  tone(784, 180, 'triangle', 0.18, null, 160);
}

/** The Warden's proximity pulse; rate and pitch rise with its alert level. */
export function wardenPulse(alert) {
  tone(70 + alert * 60, 140, 'sawtooth', 0.05 + alert * 0.08, 50);
}

/** The catch sting: a falling dissonant hit. */
export function caughtSound() {
  tone(220, 300, 'sawtooth', 0.22, 55);
  tone(233, 300, 'square', 0.1, 58);
}

/** The portal opening: a slow swell when the last key is held. */
export function portalSound() {
  tone(330, 500, 'sine', 0.14, 660);
  tone(495, 500, 'sine', 0.08, 990, 80);
}

/** The level-clear fanfare. */
export function clearSound() {
  [523, 659, 784, 1046].forEach((f, i) => tone(f, 220, 'triangle', 0.16, null, i * 110));
}

/** A wall shifting somewhere in the dark: a low stone grind. */
export function shiftSound() {
  tone(90, 260, 'square', 0.06, 60);
}

/** The camera rotating: a short whoosh. */
export function rotateSound() {
  tone(300, 140, 'sine', 0.07, 520);
}
