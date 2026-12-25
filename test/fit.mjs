import { ROSTER } from '../src/data/engines.js';
import { defaultTune, curve, peaks, getCfg } from '../src/logic/sim.js';
const only = process.argv[2];
for (const E0 of ROSTER) {
  if (only && E0.id !== only) continue;
  let best = null;
  const b0s = E0.sur > 0 ? (E0.kind === 'diesel' ? [0.5,0.7,0.9,1.1,1.3,1.5,1.8] : [0.3,0.4,0.5,0.6,0.7,0.8,0.9,1.0,1.1,1.2,1.3,1.4,1.5]) : [undefined];
  for (const b0 of b0s) for (let sig = 0.45; sig <= 1.3; sig += 0.05) for (let rk = 0.8; rk <= 1.5; rk += 0.05) {
    const E = { ...E0, sig, r0: Math.round(E0.rpmT * rk), b0 }; const t = defaultTune(E);
    let pts; try { pts = curve(E, t, 100); } catch { continue; }
    const pk = peaks(pts), c = getCfg(E, t); const k = c.ref.k;
    const kn = Math.max(...pts.map(p => p.knock)); const ret = Math.max(...pts.map(p => p.retard));
    const st = Math.max(...pts.map(p => Math.max(p.stress.rod,p.stress.piston,p.stress.crank,p.stress.gasket)));
    const err = Math.abs(pk.nm/E0.nm-1)*3 + Math.abs(pk.nmRpm/E0.rpmT-1) + Math.abs(pk.hpRpm/E0.rpmP-1)*1.2 + Math.abs(Math.log(k/(E0.sur>0?0.92:1.08)))*1.5 + (kn>0.3?1:0) + Math.max(0,ret-3)*0.1 + (st>0.95?2:0);
    if (!best || err < best.err) best = { err, sig: +sig.toFixed(2), r0: E.r0, b0, nm: pk.nm|0, nmRpm: pk.nmRpm, hpRpm: pk.hpRpm, k: +k.toFixed(2), kn: +kn.toFixed(1), ret: +ret.toFixed(1), st: +st.toFixed(2) };
  }
  console.log(E0.id, JSON.stringify(best), 'spec', E0.nm, E0.rpmT, E0.rpmP);
}
