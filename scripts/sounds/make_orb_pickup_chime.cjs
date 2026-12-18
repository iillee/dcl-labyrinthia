// Synthesizes assets/sounds/orb-pickup-chime.wav: bright achievement chime, ascending bell arpeggio C5 E5 G5 C6.
// 44.1 kHz mono 16-bit PCM (same format as the old key_pickup.wav). Run: node scripts/sounds/make_orb_pickup_chime.cjs
const fs = require('fs');
const path = require('path');
const SR = 44100, DUR = 0.65;
const N = Math.round(SR * DUR);
const out = new Float64Array(N);
// note, start (s), decay tau (s), level
const notes = [
  [523.25, 0.00, 0.16, 0.80],
  [659.25, 0.08, 0.17, 0.85],
  [783.99, 0.16, 0.18, 0.90],
  [1046.50, 0.24, 0.30, 1.00],
];
// Bell-like partials: ratio, amplitude, decay multiplier (higher partials fade faster)
const partials = [
  [1.0, 1.00, 1.0],
  [2.0, 0.32, 0.6],
  [3.0, 0.12, 0.4],
  [4.0, 0.06, 0.3],
  [2.756, 0.05, 0.25], // slight inharmonic bell shimmer
];
for (const [f, t0, tau, lvl] of notes) {
  for (const [ratio, amp, dm] of partials) {
    const ff = f * ratio;
    if (ff > SR / 2) continue;
    for (let i = 0; i < N; i++) {
      const t = i / SR - t0;
      if (t < 0) continue;
      const attack = Math.min(1, t / 0.004); // 4 ms soft attack, no click
      const env = attack * Math.exp(-t / (tau * dm));
      // warm shimmer: slow 6 Hz amplitude vibrato on the upper partials
      const shimmer = ratio === 1 ? 1 : 1 + 0.08 * Math.sin(2 * Math.PI * 6 * t);
      out[i] += lvl * amp * env * shimmer * Math.sin(2 * Math.PI * ff * t);
    }
  }
}
// Sparkle: quiet high octave of the final note, delayed
for (let i = 0; i < N; i++) {
  const t = i / SR - 0.27;
  if (t < 0) continue;
  out[i] += 0.10 * Math.min(1, t / 0.003) * Math.exp(-t / 0.18) * Math.sin(2 * Math.PI * 2093.0 * t);
}
// Fade out the last 60 ms to silence
const fadeN = Math.round(0.06 * SR);
for (let i = 0; i < fadeN; i++) out[N - fadeN + i] *= 0.5 + 0.5 * Math.cos(Math.PI * i / fadeN);
// Normalize peak to -1.5 dBFS
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(out[i]));
const gain = Math.pow(10, -1.5 / 20) / peak;
const buf = Buffer.alloc(44 + N * 2);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 2, 4); buf.write('WAVE', 8);
buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(N * 2, 40);
let pk = 0, clipped = 0;
for (let i = 0; i < N; i++) {
  let v = Math.round(out[i] * gain * 32767);
  if (v > 32767 || v < -32768) clipped++;
  v = Math.max(-32768, Math.min(32767, v));
  pk = Math.max(pk, Math.abs(v));
  buf.writeInt16LE(v, 44 + i * 2);
}
const dst = path.join(__dirname, '..', '..', 'assets', 'sounds', 'orb-pickup-chime.wav');
if (fs.existsSync(dst) && !process.argv.includes('--force')) { console.log('exists, not overwriting:', dst); process.exit(1); }
fs.writeFileSync(dst, buf);
console.log('wrote', dst, 'samples', N, 'peak', pk, 'clipped', clipped);
