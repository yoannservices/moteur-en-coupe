/* Son moteur synthétisé, sans fichier. Un tampon stéréo de 4 cycles de 720° est écrit à partir des explosions réelles du moteur
   (ordre d'allumage, banc par banc), bouclé et lu à une vitesse proportionnelle au régime. Le timbre vient des données et des pièces :
   - cylindrée unitaire : impulsions plus graves et plus longues ; nombre de cylindres : brillance ; un collecteur par banc ;
   - silencieux, catalyseur, collecteur : filtre, résonance, saturation ; cames : irrégularité du ralenti (clapotis) ;
   - diesel : claquement de combustion à chaque explosion ; turbo : sifflement et souffle ; compresseur : plainte proportionnelle au régime ;
   - soupape de décharge, pétarades à la coupure, cliquetis, ratés, ventilateur, démarreur, casse. */
import { firingOrder, displacement } from '../data/engines.js';

const REF = 1200, CYC = 4;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class EngineSound {
  constructor(ctx, out) {
    this.ctx = ctx; const c = ctx, sr = c.sampleRate;
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(out);
    this.exG = c.createGain(); this.exG.gain.value = 0;
    this.res1 = c.createBiquadFilter(); this.res1.type = 'peaking'; this.res1.Q.value = 1.4; this.res1.gain.value = 7; this.res1.frequency.value = 110;
    this.res2 = c.createBiquadFilter(); this.res2.type = 'peaking'; this.res2.Q.value = 2; this.res2.gain.value = 4; this.res2.frequency.value = 420;
    this.shaper = c.createWaveShaper(); this.drive(2.2);
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.7;
    this.mix = c.createGain(); this.mix.gain.value = 1.05;
    this.mfG = c.createGain(); this.mfG.gain.value = 1; // creux de ratés
    this.exG.connect(this.res1); this.res1.connect(this.res2); this.res2.connect(this.shaper); this.shaper.connect(this.lp); this.lp.connect(this.mfG); this.mfG.connect(this.mix); this.mix.connect(this.out);
    const nb = c.createBuffer(1, sr * 2, sr), d = nb.getChannelData(0); let s = 1; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
    this.noiseBuf = nb;
    const noise = (f, q, type = 'bandpass') => { const src = c.createBufferSource(); src.buffer = nb; src.loop = true; const bp = c.createBiquadFilter(); bp.type = type; bp.frequency.value = f; bp.Q.value = q; const g = c.createGain(); g.gain.value = 0; src.connect(bp); bp.connect(g); g.connect(this.out); src.start(); return { bp, g }; };
    this.intake = noise(400, 0.9); this.mech = noise(4800, 2.5); this.whoosh = noise(2600, 1.2); this.fanN = noise(900, 0.6, 'lowpass');
    this.st = c.createOscillator(); this.st.type = 'sawtooth'; this.st.frequency.value = 95; this.stG = c.createGain(); this.stG.gain.value = 0;
    const stF = c.createBiquadFilter(); stF.type = 'lowpass'; stF.frequency.value = 900; this.st.connect(stF); stF.connect(this.stG); this.stG.connect(this.out); this.st.start();
    this.tuG = c.createGain(); this.tuG.gain.value = 0; this.tuG.connect(this.out);
    this.tu = [0, 1].map(() => { const o = c.createOscillator(); o.type = 'sine'; o.connect(this.tuG); o.start(); return o; });
    this.scG = c.createGain(); this.scG.gain.value = 0; this.scG.connect(this.out); this.sc = c.createOscillator(); this.sc.type = 'sawtooth'; const scF = c.createBiquadFilter(); scF.type = 'bandpass'; scF.Q.value = 3; scF.frequency.value = 2400; this.scF = scF; this.sc.connect(scF); scF.connect(this.scG); this.sc.start();
    this.knockG = c.createGain(); this.knockG.gain.value = 0; this.knockG.connect(this.out);
    this.src = null; this.knockSrc = null; this.v = null; this.lastT = 0; this.mfT = 0; this.wasFail = false;
  }
  drive(k) { const n = 1024, a = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; a[i] = Math.tanh(x * k) / Math.tanh(k); } this.shaper.curve = a; }
  /* tampon de CYC cycles : impulsions d'échappement aux angles d'allumage */
  cycle(E, V, crank = false) {
    const c = this.ctx, sr = c.sampleRate, n = Math.round((120 / REF) * sr), N = n * CYC, buf = c.createBuffer(2, N, sr), chL = buf.getChannelData(0), chR = buf.getChannelData(1);
    const ev = firingOrder(E), len = Math.min(N, Math.round(sr * 0.07)); let s = 3; const rnd = () => { s = (s * 16807) % 2147483647; return (s / 2147483647) * 2 - 1; };
    const bankPan = E.banks.length > 1 ? [-0.7, 0.7] : [0];
    for (let cy = 0; cy < CYC; cy++) ev.forEach((e, k) => {
      const pan = bankPan[e.bank] ?? 0, gL = Math.sqrt((1 - pan) / 2), gR = Math.sqrt((1 + pan) / 2), odd = e.bank % 2;
      const wob = 1 + V.lope * 0.55 * rnd(); // les cames sport font clapoter le ralenti : certaines explosions sont plus faibles
      const amp = (crank ? 0.35 : 1) * (1 - 0.2 * odd * V.asym) * (1 + 0.04 * Math.sin(k * 2.3) + 0.035 * rnd()) * clamp(wob, 0.3, 1.5);
      const f = crank ? 70 : V.ring * (1 - 0.1 * odd * V.asym) * (1 + 0.03 * Math.cos(k * 1.7)), tau = crank ? 0.006 : V.tau;
      const bass = crank ? 0 : 0.7 * clamp(V.big - 0.8, 0, 1), nz = crank ? 0.1 : (V.tb ? 0.12 : 0.3), atk = V.tb && !crank ? 0.0025 : 0;
      const t0 = Math.round(((cy * 720 + e.angle + 9 * odd) / 720) * n);
      for (let i = 0; i < len; i++) {
        const t = i / sr, j = (t0 + i) % N, env = Math.exp(-t / tau) * (atk ? 1 - Math.exp(-t / atk) : 1);
        let v = amp * (env * Math.sin(2 * Math.PI * f * t) + bass * Math.exp(-t / (tau * 2.6)) * Math.sin(2 * Math.PI * f * 0.42 * t) + nz * rnd() * Math.exp(-t / (tau * 0.45)));
        if (V.diesel && !crank) v += amp * 0.55 * rnd() * Math.exp(-t / 0.0016) * Math.sin(2 * Math.PI * 1500 * t + 1); // claquement de la combustion
        chL[j] += v * gL; chR[j] += v * gR;
      }
    });
    let pk = 0, e2 = 0; for (let i = 0; i < N; i++) { const m = (chL[i] + chR[i]) / 2; pk = Math.max(pk, Math.abs(chL[i]), Math.abs(chR[i])); e2 += m * m; }
    const rms = Math.sqrt(e2 / N), g = rms > 0 ? Math.min(0.3 / rms, 0.98 / pk) : 0;
    for (let i = 0; i < N; i++) { chL[i] *= g; chR[i] *= g; }
    return buf;
  }
  knockBuf() {
    const c = this.ctx, sr = c.sampleRate, n = Math.round((60 / REF) * sr), b = c.createBuffer(1, n, sr), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) { const t = i / sr; d[i] = Math.exp(-t / 0.004) * (Math.sin(2 * Math.PI * 2300 * t) * 0.7 + Math.sin(2 * Math.PI * 3900 * t) * 0.3); }
    return b;
  }
  loop(buf, dest) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = 0.2; s.connect(dest); s.start(); return s; }
  /* (re)construit les tampons pour ce moteur et ces pièces (cfg = résultat de getCfg) */
  setEngine(E, cfg) {
    for (const k of ['src', 'crankSrc', 'knockSrc']) if (this[k]) { try { this[k].stop(); } catch { /* déjà arrêté */ } this[k] = null; }
    const n = E.cyl.length, unit = displacement(E) / n, big = Math.sqrt(unit / 0.333), tb = cfg.S && cfg.S.n !== 'sc' ? cfg.S.turbos : 0, a = cfg.a, mute = a.snd.mute, ex = a.snd.ex;
    this.v = { big, tb, n, diesel: cfg.diesel, lope: a.lope, asym: tb ? 0.45 : 1, ring: 170 / big / (tb ? 1.8 : 1), tau: 0.0045 * big * (tb ? 1.6 : 1), f1: 40 + 110 / Math.sqrt(displacement(E)), f2: 240 + 32 * n,
      bright: (0.7 + 0.05 * n) / (1 + 0.5 * tb) * (0.55 + 0.6 * (1 - mute) + 0.15 * (ex - 1)), loud: 0.7 + 0.45 * (1 - mute), intake: a.snd.intake, sc: cfg.S && cfg.S.n === 'sc', bov: a.bov, pops: cfg.pops, red: E.redline };
    this.src = this.loop(this.cycle(E, this.v, false), this.exG);
    this.crankG = this.crankG || (() => { const g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.res1); return g; })();
    this.crankSrc = this.loop(this.cycle(E, this.v, true), this.crankG);
    this.knockSrc = this.loop(this.knockBuf(), this.knockG);
    this.res1.frequency.value = this.v.f1; this.res2.frequency.value = this.v.f2 * (0.9 + 0.2 * ex);
    this.drive(1.6 + 0.8 * ex + 0.6 * (1 - mute));
    this.boostS = 0; this.lastThr = 0;
  }
  /* b : banc ; info : dernière évaluation du banc ; on : son actif */
  update(b, on) {
    const t = this.ctx.currentTime, dt = clamp(t - this.lastT, 0, 0.1); this.lastT = t;
    const set = (p, v, tc = 0.05) => p.setTargetAtTime(v, t, tc);
    const V = this.v || { bright: 1, tb: 0, loud: 1, intake: 1, big: 1, red: 6500 }, p = b.info, run = b.running, crank = b.mode === 'crank', rpm = b.rpm, thr = p ? p.thr : 0;
    set(this.out.gain, on ? 1.7 : 0, 0.12);
    const rate = Math.max(0.05, rpm / REF);
    if (this.src) set(this.src.playbackRate, rate, 0.03);
    if (this.crankSrc) set(this.crankSrc.playbackRate, Math.max(0.05, (crank ? rpm : 0) / REF), 0.05);
    if (this.knockSrc) set(this.knockSrc.playbackRate, rate, 0.03);
    const load = run && p ? clamp(0.2 + 0.8 * Math.max(thr, b.cut ? 0 : 0.2) * (p.T > 0 ? 1 : 0.3), 0, 1) : 0, red = V.red;
    set(this.exG.gain, run ? (0.35 + 0.45 * load) * (V.tb ? 0.8 : 1) * V.loud * (b.cut ? 0.5 : 1) : 0);
    if (this.crankG) set(this.crankG.gain, crank ? 0.5 : 0);
    set(this.lp.frequency, Math.min(16000, (450 + rpm * 0.25 + load * 2000) * V.bright));
    set(this.intake.g.gain, run ? (0.02 + 0.1 * thr * Math.min(1, rpm / (red * 0.75))) * V.intake : 0); set(this.intake.bp.frequency, 250 + rpm * 0.08);
    set(this.mech.g.gain, run ? 0.006 + 0.02 * Math.min(1, rpm / red) + (V.diesel ? 0.012 : 0) : 0);
    set(this.stG.gain, crank ? 0.09 : 0, 0.03); set(this.st.frequency, crank ? 70 + rpm * 0.25 : 60);
    set(this.fanN.g.gain, run && b.fan ? 0.025 : 0, 0.2); set(this.fanN.bp.frequency, 700 + (b.fan ? 400 : 0));
    // ratés : creux de volume au hasard, plus fréquents quand le taux de ratés monte
    if (run && p && p.mf > 0.03 && t > this.mfT) { this.mfT = t + 0.03 + Math.random() * 0.12 / (p.mf * 3); this.mfG.gain.setValueAtTime(0.15, t); this.mfG.gain.setTargetAtTime(1, t + 0.02, 0.025); }
    // cliquetis : tic métallique, une fois par tour
    set(this.knockG.gain, run && p && p.knock > 0.2 ? clamp(0.05 + p.knock * 0.035, 0, 0.3) : 0, 0.06);
    // suralimentation
    const turbos = V.tb, S = V.sc ? 0 : turbos, boost = b.boost || 0;
    if (S) {
      const f = 1400 + clamp(boost, 0, 3) * 2600 + rpm * 0.35;
      set(this.tuG.gain, run ? clamp(boost, 0, 3) * (0.006 + 0.003 * Math.min(4, S)) : 0); set(this.tu[0].frequency, f); set(this.tu[1].frequency, f * (S > 1 ? 1.013 : 1));
      set(this.whoosh.g.gain, run ? clamp(boost, 0, 3) * 0.03 * Math.sqrt(S) : 0); set(this.whoosh.bp.frequency, 1800 + boost * 1400);
    } else { set(this.tuG.gain, 0); set(this.whoosh.g.gain, 0); }
    set(this.scG.gain, V.sc && run ? 0.012 + 0.03 * clamp(boost, 0, 2) : 0); set(this.sc.frequency, 120 + rpm * 0.9); set(this.scF.frequency, 1500 + rpm * 0.7);
    if (b.events.includes('fail') && !this.wasFail) { this.bang(); this.wasFail = true; }
    if (!b.fail) this.wasFail = false;
    void dt;
  }
  blowOff(a, loud) {
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = loud ? 2600 : 2000; f.Q.value = 0.8; const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.18 * a, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + (loud ? 0.7 : 0.4)); f.frequency.setTargetAtTime(900, t, 0.25);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t, 0.3); s.stop(t + 0.8);
  }
  /* pétarade : claquement sec (craquement saturé), coup grave de l'explosion dans l'échappement, souffle, écho du collecteur ; mag 0..1 */
  pop(mag = 0.7) {
    const c = this.ctx, t = c.currentTime, V = this.v || { loud: 1, bright: 1 }, g0 = clamp(mag + 0.25, 0.25, 1.25) * (0.8 + 0.5 * V.loud);
    if (!this.clip) { const n = 512, k = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; k[i] = Math.tanh(x * 5) * 0.9; } this.clip = c.createWaveShaper(); this.clip.curve = k; this.clip.connect(this.out); }
    const src = (dur, filt, f, q, gain, attack = 0.003, at = 0) => {
      const s2 = c.createBufferSource(); s2.buffer = this.noiseBuf; const bq = c.createBiquadFilter(); bq.type = filt; bq.frequency.value = f; bq.Q.value = q; const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t + at); g.gain.linearRampToValueAtTime(gain, t + at + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + at + dur);
      s2.connect(bq); bq.connect(g); g.connect(this.clip); s2.start(t + at, Math.random() * 1.5); s2.stop(t + at + dur + 0.02);
    };
    src(0.1, 'bandpass', 1800 + 2600 * Math.random(), 0.9, 2.4 * g0, 0.0015);             // craquement
    src(0.06, 'highpass', 3500, 0.7, 1.1 * g0, 0.001);                                       // éclat métallique
    src(0.3, 'lowpass', 520 + 500 * mag, 0.8, 1.8 * g0, 0.004);                             // corps de l'explosion
    if (mag > 0.45) src(0.18, 'bandpass', 900, 1.4, 1.3 * g0, 0.002, 0.042 + 0.03 * Math.random()); // écho dans le collecteur
    const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.2);
    og.gain.setValueAtTime(0.0001, t); og.gain.linearRampToValueAtTime(1.7 * g0, t + 0.004); og.gain.exponentialRampToValueAtTime(0.0008, t + 0.22); o.connect(og); og.connect(this.clip); o.start(t); o.stop(t + 0.25);
  }
  bov() { const V = this.v; if (V && V.bov) this.blowOff(V.bov === 2 ? 1 : 0.35, V.bov === 2); }
  bang() { // casse : choc, puis ferraille
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.noiseBuf; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400; const g = c.createGain();
    g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.8); s.connect(f); f.connect(g); g.connect(this.out); s.start(t); s.stop(t + 0.9);
    for (let i = 0; i < 6; i++) { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 500 + Math.random() * 2500; const og = c.createGain(); og.gain.setValueAtTime(0.06, t + i * 0.05); og.gain.exponentialRampToValueAtTime(0.0005, t + i * 0.05 + 0.1); o.connect(og); og.connect(this.out); o.start(t + i * 0.05); o.stop(t + i * 0.05 + 0.12); }
  }
  /* bruit d'ambiance : clic de validation, achat */
  tick(kind = 'tick') {
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = kind === 'buy' ? 520 : 880; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    if (kind === 'buy') o.frequency.setValueAtTime(780, t + 0.07); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.14);
  }
}
