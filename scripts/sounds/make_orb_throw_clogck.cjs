// Synthesizes assets/sounds/orb-throw-clogck.wav: crisp, tactile hollow "clogck" / thock for the hold-F orb throw
// (Luke, Dec 17, "remove the fire sound and replace it with a satisfying clogck sound"). Replaces Flagtag release.mp3.
// 44.1 kHz mono 16-bit PCM, ~180 ms. No noise, crackle or whoosh: every layer is a damped sinusoid or a short tone burst.
// Run: node scripts/sounds/make_orb_throw_clogck.cjs [--force]
const fs = require('fs');
const path = require('path');
const SR = 44100, DUR = 0.18;
const N = Math.round(SR * DUR);
const out = new Float64Array(N);

// Deterministic tiny pitch jitter-free synthesis.
function addTone(t0, f0, f1, sweepTau, tau, amp, attack) {
  // damped sinusoid starting at t0; frequency glides f0 -> f1 with time constant sweepTau (0 = constant)
  let phase = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR - t0;
    if (t < 0) continue;
    const f = sweepTau > 0 ? f1 + (f0 - f1) * Math.exp(-t / sweepTau) : f0;
    const a = Math.min(1, t / attack) * Math.exp(-t / tau);
    out[i] += amp * a * Math.sin(phase);
    phase += 2 * Math.PI * f / SR;
  }
}

// 1. "cl-" : crisp initial transient tap, 2.4 kHz, ~4 ms decay
addTone(0.000, 2400, 2400, 0, 0.0045, 0.55, 0.0006);

// 2. "-og-" : resonant hollow body with a popping upward pitch flick 290 -> 460 Hz over ~25 ms, then it settles.
addTone(0.000, 290, 460, 0.009, 0.052, 1.00, 0.0015);
// woody second formant ~950 Hz
addTone(0.000, 930, 980, 0.010, 0.034, 0.42, 0.0012);
// subtle upper harmonic ~1450 Hz
addTone(0.000, 1450, 1450, 0, 0.018, 0.16, 0.0010);
// low thump for weight
addTone(0.000, 150, 185, 0.012, 0.040, 0.35, 0.0020);

// 3. "-ck" : tight secondary rim-tick ~21 ms in, short and clean
const T2 = 0.021;
addTone(T2, 2700, 2500, 0.004, 0.0060, 0.34, 0.0005);
addTone(T2, 1050, 1050, 0, 0.014, 0.20, 0.0008);
addTone(T2, 520, 560, 0.006, 0.020, 0.14, 0.0012);

// Remove any DC offset
let mean = 0;
for (let i = 0; i < N; i++) mean += out[i];
mean /= N;
for (let i = 0; i < N; i++) out[i] -= mean;

// 2 ms fade-in, smooth tail over the last 30 ms
const fi = Math.round(0.002 * SR);
for (let i = 0; i < fi; i++) out[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / fi);
const fo = Math.round(0.030 * SR);
for (let i = 0; i < fo; i++) out[N - fo + i] *= 0.5 + 0.5 * Math.cos(Math.PI * i / fo);
out[0] = 0; out[N - 1] = 0;

// Normalize peak to 0.88
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(out[i]));
const gain = 0.88 / peak;

const buf = Buffer.alloc(44 + N * 2);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 2, 4); buf.write('WAVE', 8);
buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(N * 2, 40);
let pk = 0, clipped = 0, dc = 0;
for (let i = 0; i < N; i++) {
  let v = Math.round(out[i] * gain * 32767);
  if (v > 32767 || v < -32768) clipped++;
  v = Math.max(-32768, Math.min(32767, v));
  pk = Math.max(pk, Math.abs(v));
  dc += v;
  buf.writeInt16LE(v, 44 + i * 2);
}
const dst = path.join(__dirname, '..', '..', 'assets', 'sounds', 'orb-throw-clogck.wav');
if (fs.existsSync(dst) && !process.argv.includes('--force')) { console.log('exists, not overwriting:', dst); process.exit(1); }
fs.writeFileSync(dst, buf);
console.log('wrote', dst, 'samples', N, 'dur', (N / SR).toFixed(3), 'peak', pk, 'clipped', clipped, 'dc', (dc / N).toFixed(2));
