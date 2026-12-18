// audio.js — tiny synthesized chimes, no audio files, nothing over the wire.

let context = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function tone(freq, start, length, type = 'sine', gain = 0.06) {
  if (muted) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume();
    const osc = context.createOscillator();
    const amp = context.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, context.currentTime + start);
    amp.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + start + length);
    osc.connect(amp).connect(context.destination);
    osc.start(context.currentTime + start);
    osc.stop(context.currentTime + start + length + 0.02);
  } catch {
    // Sound is garnish; a silent table still plays.
  }
}

export function playCardSound(suitId) {
  const base = { ember: 392, tide: 330, thorn: 440, star: 523 }[suitId] ?? 392;
  tone(base, 0, 0.16, 'triangle');
  tone(base * 1.5, 0.05, 0.18, 'sine', 0.04);
}

export function playBankSound() {
  tone(262, 0, 0.12, 'triangle');
  tone(196, 0.07, 0.16, 'triangle', 0.05);
}

export function playSettleSound(won) {
  if (won) {
    [523, 659, 784].forEach((freq, i) => tone(freq, i * 0.09, 0.3, 'triangle'));
  } else {
    [392, 330, 262].forEach((freq, i) => tone(freq, i * 0.1, 0.3, 'sine', 0.05));
  }
}

export function playFanfare() {
  [523, 659, 784, 1047, 784, 1047].forEach((freq, i) => tone(freq, i * 0.13, 0.42, 'triangle', 0.07));
}
