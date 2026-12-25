/* Tests de la logique sans navigateur : node test/logic.mjs (depuis le dossier du jeu ou depuis web/) */
import assert from 'node:assert/strict';
import { ROSTER, engineById, firingOrder, displacement } from '../src/data/engines.js';
import { SLOTS, slotOpts, SURALIM } from '../src/data/parts.js';
import { defaultTune, cleanTune, curve, peaks, getCfg, Bench, bmaxOf, repairCost, partPrice } from '../src/logic/sim.js';

let n = 0; const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error('ÉCHEC :', name, '\n ', e.message); process.exitCode = 1; } };
const pull = (E, tune, opt = {}) => {
  const b = new Bench(E, tune); b.start(); for (let i = 0; i < 200; i++) b.step(0.02, {}); for (let i = 0; i < 400; i++) b.step(0.02, {});
  b.startPull(opt.dur || 12); let g = 0; while (b.mode === 'pull' && g++ < 5000) b.step(0.02, { thr: 1 }); return b;
};

for (const E of ROSTER) {
  t(`${E.id} : ordre d'allumage complet et régulier`, () => {
    const f = firingOrder(E); assert.equal(f.length, E.cyl.length); assert.equal(new Set(f.map((x) => x.angle)).size, f.length);
    const step = 720 / f.length; f.forEach((x, i) => assert.ok(Math.abs(x.angle - i * step) < 1e-6, `${E.id} explosion ${i}`));
  });
  t(`${E.id} : calibré sur sa fiche (puissance ±4 %, couple ±8 %)`, () => {
    const pk = peaks(curve(E, defaultTune(E), 50));
    assert.ok(Math.abs(pk.hp / E.hp - 1) < 0.04, `${E.id} ${pk.hp.toFixed(0)} ch pour ${E.hp}`); assert.ok(Math.abs(pk.nm / E.nm - 1) < 0.08, `${E.id} ${pk.nm.toFixed(0)} N·m pour ${E.nm}`);
  });
  t(`${E.id} : l'état d'origine ne casse pas, sans cliquetis, sans surchauffe`, () => {
    const b = pull(E, defaultTune(E)); assert.equal(b.fail, null, 'panne d’origine : ' + (b.fail && b.fail.kind));
    assert.ok(b.peak.knock < 0.3 && b.peak.Tcool < 112, `cliquetis ${b.peak.knock} eau ${b.peak.Tcool}`); for (const k of ['rod', 'piston', 'crank', 'gasket', 'valves']) assert.ok(b.peak[k] < 0.97, `${k} ${b.peak[k]}`);
  });
  t(`${E.id} : un ensemble de pièces permet d'atteindre l'objectif sans casse`, () => {
    const tu = defaultTune(E); for (const s of SLOTS) { if (s.only && s.only !== E.kind) continue; if (s.id === 'taux' || s.id === 'systeme' || s.id === 'bov' || s.id === 'carburant' || s.id === 'suralim') continue; tu.parts[s.id] = slotOpts(s, E).length - 1; }
    tu.parts.carburant = E.kind === 'diesel' ? 2 : 3; tu.parts.systeme = E.kind === 'diesel' ? 0 : 2; tu.parts.collAdm = 3; tu.parts.ecu = 1; tu.knockCtl = true;
    if (E.id === 'd4') tu.parts.suralim = 2; if (E.id === 'd6') tu.parts.suralim = 4; if (E.kind === 'diesel') tu.afr = tu.afr.map((a) => a - 2.5);
    const S = SURALIM[tu.parts.suralim]; if (!S && E.hp < 300) { tu.parts.suralim = 1; tu.parts.inter = 2; tu.parts.taux = 4; }
    const S2 = SURALIM[tu.parts.suralim]; let best = 0; tu.adv = tu.adv.map(() => 3); tu.limiter = Math.round(E.redline * 1.08);
    if (S2) { for (let bs = 0.1; bs <= bmaxOf(E, S2) * 1.1; bs += 0.05) { tu.boost = bs; const b = pull(E, tu, { dur: 8 }); if (b.fail || b.peak.knock > 0.3) break; best = Math.max(best, b.finished ? b.finished.hp : 0); } }
    else best = pull(E, tu).finished.hp;
    assert.ok(best >= E.goal, `${E.id} ${best.toFixed(0)} ch pour un objectif de ${E.goal}`);
  });
}

t('turbo sans rien d’autre sur un moteur atmosphérique : ça casse ou ça claque', () => {
  const E = engineById('l4'), tu = defaultTune(E); tu.parts.suralim = 2; tu.parts.inter = 0; tu.boost = 1.6; const b = pull(E, tu);
  assert.ok(b.fail || b.peak.knock > 0.3 || b.peak.piston > 0.97, 'aucune conséquence');
});
t('limiteur trop haut : les soupapes flottent', () => { const E = engineById('l4'), tu = defaultTune(E); tu.limiter = Math.round(E.redline * 1.35); const b = pull(E, tu); assert.ok(b.peak.valves > 1.05); });
t('plus de pression de turbo = plus de puissance, jusqu’à ce que le turbo plafonne', () => {
  const E = engineById('l6'), a = defaultTune(E), c = defaultTune(E); a.boost = 0.5; c.boost = 0.9; Object.assign(c.parts, { carburant: 3 });
  assert.ok(peaks(curve(E, c, 100)).hp > peaks(curve(E, a, 100)).hp);
});
t('injecteurs trop petits : mélange pauvre et puissance perdue', () => {
  const E = engineById('l4'), a = defaultTune(E), b = defaultTune(E); b.parts.suralim = 1; b.parts.inter = 2; b.parts.taux = 4; b.boost = 0.8; b.parts.carburant = 3; b.parts.pompe = 3; a.parts = { ...b.parts }; a.boost = 0.8; a.parts.injecteurs = 0; b.parts.injecteurs = 3;
  const pa = curve(E, a, 200), pb = curve(E, b, 200); assert.ok(Math.max(...pa.map((p) => p.lam)) > Math.max(...pb.map((p) => p.lam)) + 0.05);
});
t('E85 demande plus de débit d’injection que l’essence', () => {
  const E = engineById('l4'), a = defaultTune(E), b = defaultTune(E); a.parts.carburant = 0; b.parts.carburant = 3; assert.ok(Math.max(...curve(E, b, 200).map((p) => p.duty)) > Math.max(...curve(E, a, 200).map((p) => p.duty)) * 1.2);
});
t('radiateur et ventilateur : plus de refroidissement, moins de chaleur', () => {
  const E = engineById('v8'), a = defaultTune(E), b = defaultTune(E); a.parts.suralim = 5; a.parts.inter = 2; a.boost = 0.4; b.parts = { ...a.parts, radiateur: 3, ventilo: 2, pompeEau: 2 }; b.boost = 0.4;
  const run = (tu) => { const k = new Bench(E, tu); k.start(); for (let i = 0; i < 200; i++) k.step(0.02, {}); let mx = 0; for (let i = 0; i < 3500; i++) { k.step(0.02, { thr: 1 }); mx = Math.max(mx, k.Tcool); } return mx; };
  assert.ok(run(b) < run(a) - 3);
});
t('cames : le pic de puissance monte en régime', () => { const E = engineById('l4'), a = defaultTune(E), b = defaultTune(E); b.parts.cames = 2; assert.ok(peaks(curve(E, b, 100)).hpRpm >= peaks(curve(E, a, 100)).hpRpm); });
t('le prix d’une pièce suit le facteur du moteur, pièce d’origine gratuite', () => { const a = engineById('l3'), b = engineById('v12'); assert.equal(partPrice(a, 'cames', 0), 0); assert.ok(partPrice(b, 'cames', 1) > partPrice(a, 'cames', 1) * 5); });
t('coût de réparation borné et positif', () => { const E = engineById('v8'), tu = defaultTune(E); for (const k of ['rod', 'piston', 'crank', 'gasket', 'valves', 'turbo', 'bearing', 'overheat']) { const c = repairCost(E, tu, k); assert.ok(c >= 80 && c < 1e6); } });
t('réglage sauvegardé corrompu : valeurs remises dans les bornes', () => {
  const E = engineById('l4'), tu = cleanTune(E, { parts: { cames: 99, filtre: 'x', pistons: 2 }, boost: 'a', limiter: 1e9, adv: [100], afr: null, thermo: -5, knockCtl: 3 });
  assert.equal(tu.parts.cames, 0); assert.equal(tu.parts.filtre, 0); assert.equal(tu.parts.pistons, 2); assert.ok(tu.limiter <= E.redline * 1.35); assert.ok(tu.thermo >= 70); assert.equal(tu.adv.length, 8); assert.equal(cleanTune(E, null).limiter, E.redline);
});
t('tous les moteurs ont leurs données de pièces cohérentes', () => { for (const s of SLOTS) if (s.id !== 'carburant') assert.ok(slotOpts(s, ROSTER[0]).length >= 2, s.id); assert.ok(displacement(engineById('v12')) > 6.4); assert.equal(SLOTS.length, 34); });
t('une panne arrête le banc et se répare', () => {
  const E = engineById('l4'), tu = defaultTune(E); tu.limiter = Math.round(E.redline * 1.35); tu.parts.suralim = 2; tu.boost = 1.9; tu.parts.inter = 0; const b = pull(E, tu);
  assert.ok(b.fail, 'pas de panne'); assert.equal(b.mode, 'dead'); b.repair(); assert.equal(b.fail, null); assert.equal(b.mode, 'off'); b.start(); for (let i = 0; i < 100; i++) b.step(0.02, {}); assert.equal(b.mode, 'run');
});
t('boîte : plus de rapports = départ plus court et vitesse plus haute, sans caler', () => {
  const E = engineById('v8'), run = (bx) => { const tu = defaultTune(E); tu.parts.boite = bx; const b = new Bench(E, tu); b.start(); for (let i = 0; i < 150; i++) b.step(1 / 90, {}); let t100 = null, tt = 0;
    for (let i = 0; i < 90 * 30; i++) { b.step(1 / 90, { thr: 1 }); tt += 1 / 90; if (t100 === null && b.v * 3.6 >= 100) t100 = tt; } assert.equal(b.mode, 'run'); return { t100, v: b.v * 3.6, g: b.gear }; };
  const a = run(0), z = run(5); assert.ok(a.t100 > 2 && a.t100 < 12); assert.ok(z.t100 < a.t100); assert.ok(z.v > a.v); assert.equal(z.g, 9); assert.equal(a.g, 4);
});
t('boîte manuelle : un rapport engagé à la main reste engagé', () => {
  const E = engineById('l4'), b = new Bench(E, defaultTune(E)); b.start(); for (let i = 0; i < 150; i++) b.step(1 / 90, {}); b.auto = false; assert.ok(b.shift(0, 2)); for (let i = 0; i < 900; i++) b.step(1 / 90, { thr: 0.8 }); assert.equal(b.gear, 2); assert.ok(b.v > 5); assert.ok(b.shift(-1)); assert.equal(b.gear, 1); assert.ok(!b.shift(0, 10));
});
t('revenu continu : nul à l’arrêt et au point mort, plus fort près de la limite', () => {
  const E = engineById('l4'), mk = (tu) => { const b = new Bench(E, tu); b.start(); for (let i = 0; i < 150; i++) b.step(1 / 90, {}); return b; };
  const b0 = mk(defaultTune(E)); for (let i = 0; i < 900; i++) b0.step(1 / 90, { thr: 0 }); assert.equal(b0.earned, 0);
  const calm = mk(defaultTune(E)), hot = mk((() => { const tu = defaultTune(E); tu.limiter = Math.round(E.redline * 1.3); tu.parts.suralim = 1; tu.parts.inter = 1; tu.boost = 0.7; tu.parts.pistons = 3; tu.parts.bielles = 3; tu.parts.vilo = 2; tu.parts.joint = 2; tu.parts.taux = 4; tu.parts.carburant = 3; tu.parts.injecteurs = 3; tu.parts.pompe = 2; tu.parts.ecu = 1; tu.parts.ressorts = 3; tu.parts.soupapes = 2; return tu; })());
  let rc = 0, rh = 0; for (let i = 0; i < 90 * 20; i++) { calm.step(1 / 90, { thr: 0.45 }); hot.step(1 / 90, { thr: 1 }); if (i > 90 * 12) { rc = Math.max(rc, calm.rate); rh = Math.max(rh, hot.rate); } }
  assert.ok(rc > 0 && rh > rc * 1.5, `calme ${rc.toFixed(2)} €/s, poussé ${rh.toFixed(2)} €/s`); assert.ok(hot.risk >= calm.risk);
});
t('panne : la vitesse tombe à 0 et ne reste pas figée ; au démarrage le compteur repart de 0', () => {
  const E = engineById('l4'), tu = defaultTune(E); tu.limiter = Math.round(E.redline * 1.35); tu.parts.suralim = 2; tu.boost = 1.9; tu.parts.inter = 0; const b = new Bench(E, tu); b.start(); for (let i = 0; i < 150; i++) b.step(1 / 90, {});
  for (let i = 0; i < 90 * 40 && !b.fail; i++) b.step(1 / 90, { thr: 1 }); assert.ok(b.fail, 'pas de panne'); for (let i = 0; i < 90 * 8; i++) b.step(1 / 90, {}); assert.equal(b.v, 0); assert.equal(b.gear, 0);
  b.repair(); b.start(); assert.equal(b.v, 0);
});
t('pétarades : rafale pied levé, claquements au passage de rapport, rien sans l’option', () => {
  const E = engineById('l4'), run = (lvl, ecu) => { const tu = defaultTune(E); tu.parts.popbang = lvl; tu.parts.ecu = ecu; const b = new Bench(E, tu); b.start(); for (let i = 0; i < 150; i++) b.step(1 / 90, {}); let pops = 0;
    for (let i = 0; i < 90 * 8; i++) b.step(1 / 90, { thr: 1 }); for (let i = 0; i < 90 * 4; i++) { b.step(1 / 90, { thr: 0 }); pops += b.popMags.length; } return pops; };
  assert.equal(run(0, 1), 0); const a = run(1, 1), c = run(3, 1), d = run(3, 0); assert.ok(a > 0 && c > a, `${a} / ${c}`); assert.ok(d < c, 'calculateur d’origine : pétarades limitées');
});
t('mode test : pièces et moteurs gratuits', async () => {
  globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = v; } };
  const sv = await import('../src/core/save.js'); sv.save.opt.free = true; sv.save.money = 0;
  const E = engineById('l4'); assert.equal(sv.priceOf(E, 'cames', 3), 0); assert.equal(sv.engineState('v12').open, true); assert.equal(sv.engineState('v12').price, 0);
  assert.ok(sv.buyEngine('v12')); assert.equal(sv.save.money, 0); assert.ok(sv.buyPart(engineById('v12'), 'bielles', 3)); sv.save.opt.free = false; assert.ok(sv.priceOf(E, 'cames', 3) > 0);
});

t('boîte : le régime chute à la montée de rapport, le frein ramène vitesse et régime', () => {
  const E = engineById('v6'), tu = defaultTune(E), b = new Bench(E, tu); b.start(); for (let i = 0; i < 270; i++) b.step(1 / 90, {});
  let before = 0, minShift = 1e9, g = b.gear;
  for (let i = 0; i < 90 * 12; i++) { b.step(1 / 90, { thr: 1 }); if (b.gear > g) { before = b.rpm; g = b.gear; minShift = 1e9; } if (b.shiftT > 0 && before) minShift = Math.min(minShift, b.rpm); }
  assert.ok(b.v > 25, 'la voiture accélère');
  const v0 = b.v, r0 = b.rpm; for (let i = 0; i < 90 * 3; i++) b.step(1 / 90, { thr: 0, brake: 1 });
  assert.ok(b.v < v0 * 0.6 && b.rpm < r0 * 0.85, `frein : ${(v0 * 3.6).toFixed(0)} -> ${(b.v * 3.6).toFixed(0)} km/h, ${r0.toFixed(0)} -> ${b.rpm.toFixed(0)} tr/min`);
});
t('W16 à 3 bar : rien ne casse, pièces d’origine comme au maximum', () => {
  const E = engineById('w16');
  for (const max of [false, true]) {
    const tu = defaultTune(E); if (max) { for (const s of SLOTS) if ((!s.only || s.only === E.kind) && !['taux', 'systeme', 'bov', 'carburant', 'suralim', 'popbang'].includes(s.id)) tu.parts[s.id] = slotOpts(s, E).length - 1; tu.parts.carburant = 3; tu.parts.systeme = 2; tu.parts.collAdm = 3; }
    tu.boost = 3; const b = pull(E, tu); for (let i = 0; i < 90 * 50; i++) b.step(0.02, { thr: 1 }); assert.equal(b.fail, null, `${max ? 'max' : 'origine'} : ${b.fail?.kind}`);
  }
  assert.ok(cleanTune(E, { boost: 3 }).boost >= 3);
});
console.log(n + ' tests passés');
