/* Simulation d'un moteur, pure (jamais d'import de three). Modèle semi-réaliste :
   air aspiré (rendement volumétrique, densité, suralimentation, restrictions) -> carburant (richesse, débit des injecteurs et de la pompe)
   -> couple (rendement selon richesse, avance, taux de compression, cliquetis) -> chaleur (liquide, huile, gaz d'échappement)
   -> contraintes mécaniques (bielles, pistons, vilebrequin, joint, soupapes, turbo, paliers) et pannes.
   Chaque moteur est calibré sur sa fiche : à l'état d'origine, puissance et couple tombent sur les valeurs annoncées. */
import { SLOTS, SLOT, FUELS, SURALIM, GEARBOX, gearRatio, slotOpts } from '../data/parts.js';
import { displacement } from '../data/engines.js';

export const TAMB = 25;
export const BINS = [0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 1.0, 1.1]; // points des cartes, en fraction de la zone rouge d'origine
export const CH = 735.5;
const RHO0 = 101325 / (287 * (TAMB + 273.15));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const RHOF = { sp95: 0.745, sp98: 0.745, c102: 0.75, e85: 0.785, gaz: 0.835 };

/* ---------- réglage ---------- */
const AFR_NA = [14.2, 13.6, 13.0, 12.8, 12.6, 12.5, 12.5, 12.6];
const AFR_TURBO = [13.4, 12.8, 12.0, 11.6, 11.4, 11.4, 11.5, 11.6];
const AFR_DIESEL = [24, 21.5, 19.5, 18.4, 17.8, 17.6, 17.9, 19];
/* pression maximale permise par le turbo (bar) : un diesel supporte plus de pression */
export const bmaxOf = (E, S) => (S ? S.max * (E.kind === 'diesel' ? 1.6 : 1) : 0);
export const afrBounds = (E) => (E.kind === 'diesel' ? [14.5, 30] : [9.5, 16]);

export function defaultTune(E) {
  const parts = {};
  for (const s of SLOTS) parts[s.id] = 0;
  parts.systeme = E.carb ? 0 : 1; parts.suralim = E.sur; parts.inter = E.sur > 0 ? 1 : 0; parts.carburant = E.fuel || 0; parts.bov = 1;
  const S = SURALIM[E.sur];
  const afr = E.kind === 'diesel' ? AFR_DIESEL : (E.sur > 0 ? AFR_TURBO : AFR_NA);
  return { parts, boost: S ? (E.b0 ?? +(bmaxOf(E, S) * 0.6).toFixed(2)) : 0, fuelP: 0, thermo: 88, limiter: E.redline,
    adv: Array(BINS.length).fill(0), afr: afr.slice(), knockCtl: true, popI: 70, flames: true };
}
/* remet une carte ou un réglage dans ses limites (un réglage sauvegardé peut être corrompu) */
export function cleanTune(E, raw) {
  const t = defaultTune(E); if (!raw || typeof raw !== 'object') return t;
  for (const s of SLOTS) { const n = slotOpts(s, E).length, v = raw.parts?.[s.id]; if (Number.isInteger(v) && v >= 0 && v < n) t.parts[s.id] = v; }
  const num = (v, lo, hi, d) => (Number.isFinite(v) ? clamp(v, lo, hi) : d);
  const S = SURALIM[t.parts.suralim]; const bmax = bmaxOf(E, S) * 1.2;
  t.boost = num(raw.boost, 0, bmax, S ? t.boost : 0); t.fuelP = num(raw.fuelP, -20, 40, 0); t.thermo = num(raw.thermo, 70, 100, 88);
  t.limiter = Math.round(num(raw.limiter, E.redline * 0.6, E.redline * 1.35, E.redline));
  const [alo, ahi] = afrBounds(E);
  if (Array.isArray(raw.adv) && raw.adv.length === BINS.length) t.adv = raw.adv.map((v, i) => num(v, -12, 12, t.adv[i]));
  if (Array.isArray(raw.afr) && raw.afr.length === BINS.length) t.afr = raw.afr.map((v, i) => num(v, alo, ahi, t.afr[i]));
  t.knockCtl = raw.knockCtl !== false; t.popI = Math.round(num(raw.popI, 0, 100, 70)); t.flames = raw.flames !== false;
  return t;
}
export const hasSur = (tune) => tune.parts.suralim > 0;

/* ---------- configuration dérivée ---------- */
const ADD = ['ve', 'ron', 'cr', 'resp', 'rough', 'lope', 'sig', 'eta', 'smoke'];
const MUL = ['r0', 'intF', 'exF', 'inj', 'pump', 'ua', 'fan', 'pumpW', 'rod', 'pis', 'crk', 'gsk', 'egt', 'spring', 'valve', 'oilp'];
const SET = ['ic', 'bov', 'level', 'oilc', 'fuel', 'plug', 'coil', 'pop'];
const refCache = new WeakMap();

function aggregate(E, tune) {
  const a = { ve: 0, ron: 0, cr: 0, resp: 0, rough: 0, lope: 0, sig: 0, eta: 0, smoke: 0, r0: 1, intF: 1, exF: 1, inj: 1, pump: 1, ua: 1, fan: 1, pumpW: 1, rod: 1, pis: 1, crk: 1, gsk: 1, egt: 1, spring: 1, valve: 1, oilp: 1,
    ic: 0, bov: 1, pop: 0, level: 0, oilc: 0, fuel: E.kind === 'diesel' ? 'gaz' : 'sp95', plug: 1, coil: 1, snd: { intake: 1, ex: 1, mute: 1 } };
  for (const s of SLOTS) {
    const opts = slotOpts(s, E), opt = opts[tune.parts[s.id]] || opts[0]; if (!opt) continue;
    const f = opt.fx;
    for (const k of ADD) if (f[k] !== undefined) a[k] += f[k];
    for (const k of MUL) if (f[k] !== undefined) a[k] *= f[k];
    for (const k of SET) if (f[k] !== undefined) a[k] = f[k];
    if (f.snd) { const m = f.snd; if (m.intake) a.snd.intake = m.intake; if (m.ex) a.snd.ex = Math.max(a.snd.ex, m.ex); if (m.mute !== undefined) a.snd.mute = m.mute; }
  }
  return a;
}

function rawCfg(E, tune) {
  const a = aggregate(E, tune), S = SURALIM[tune.parts.suralim] || null, Vd = displacement(E); /* litres */
  const fuel = FUELS[a.fuel];
  return { E, Vd, tune, a, S, fuel, box: GEARBOX[tune.parts.boite] || GEARBOX[0], rhof: RHOF[a.fuel], diesel: E.kind === 'diesel', carb: E.kind !== 'diesel' && E.carb && tune.parts.systeme === 0,
    vePk: E.ve + a.ve, r0: (E.r0 ?? E.rpmT) * a.r0, sig: Math.max(0.3, E.sig + a.sig), crEff: E.cr + a.cr, boost: S ? tune.boost : 0,
    ronEff: fuel.ron + a.ron, limiter: tune.limiter, level: a.level, injM: a.inj * Math.sqrt(1 + tune.fuelP / 100), pumpM: a.pump,
    knockCtl: a.level === 0 ? true : tune.knockCtl, popLvl: Math.min(a.pop, a.level >= 1 ? 4 : 1), ref: null };
}

const veAt = (c, rpm) => {
  const x = Math.log(Math.max(rpm, 200) / c.r0), bell = Math.exp(-((x / c.sig) ** 2));
  return c.vePk * (0.38 + 0.62 * bell);
};
const mNA = (c, rpm) => RHO0 * c.Vd * 1e-3 * veAt(c, rpm) * rpm / 120;
const tableAt = (arr, rpm, red) => {
  const x = rpm / red;
  if (x <= BINS[0]) return arr[0];
  for (let i = 1; i < BINS.length; i++) if (x <= BINS[i]) return lerp(arr[i - 1], arr[i], (x - BINS[i - 1]) / (BINS[i] - BINS[i - 1]));
  return arr[BINS.length - 1];
};
/* rendement relatif selon la richesse (lambda) : le pic de puissance est vers 0,88, plus pauvre le moteur gagne en rendement mais perd du carburant */
const FL_GAS = [[0.5, 0.45], [0.75, 0.784], [0.88, 1], [1.0, 1.08], [1.2, 1.06], [1.3, 0.96], [1.5, 0.7]];
const tab = (t, x) => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return lerp(t[i - 1][1], t[i][1], (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t[t.length - 1][1]; };
const mbtBase = (c, rpm) => (c.diesel ? 5 + 9 * clamp(rpm / c.E.redline, 0, 1.3) : 14 + 20 * clamp(rpm / c.E.redline, 0, 1.3));

export function boostGoal(c, rpm, thr) {
  const S = c.S; if (!S || c.boost <= 0) return 0;
  const red = c.E.redline;
  if (S.n === 'sc') return c.boost * clamp(rpm / (red * 0.8), 0, 1) * thr;
  const spool = sstep(S.rs * red, S.rf * red, rpm);
  let g = c.boost * spool * thr ** 1.4;
  const prFlow = Math.max(1e-3, (S.flow * c.ref.mNAred) / Math.max(1e-9, mNA(c, rpm)) - 1); // le turbo plafonne la pression quand son débit est atteint
  g = g <= 0 ? 0 : g * prFlow / Math.pow(g ** 4 + prFlow ** 4, 0.25);
  return clamp(g, 0, 9);
}

/* ---------- point de fonctionnement ----------
   st : état variable { Tcool, Toil, soak, boost (pression réelle, ou null = pression visée), dmg } ; renvoie tout ce que l'affichage et le son utilisent */
export function point(c, rpm, thr, st = {}) {
  const E = c.E, a = c.a, ref = c.ref, w = rpm * Math.PI / 30, Tcool = st.Tcool ?? 90, soak = st.soak ?? 6, dmg = st.dmg || {};
  const diesel = c.diesel;
  const bGoal = boostGoal(c, rpm, thr), b = st.boost ?? bGoal;
  const ptf = diesel ? 1 : (thr >= 0.98 ? 1 : 0.2 + 0.8 * thr ** 1.3);
  const pAbs = 101.3 * (1 + b) * ptf, pr = pAbs / 101.3;
  const turbo = c.S && c.S.n !== 'sc', sc = c.S && c.S.n === 'sc';
  // température de charge
  const heat = b > 0 ? (TAMB + 273.15) * (Math.pow(1 + b, 0.286) - 1) / 0.72 : 0;
  const Tin = TAMB + soak + heat * (1 - a.ic * (c.S ? 1 : 0)) - c.fuel.cool;
  const rho = pAbs * 1000 / (287 * (Tin + 273.15));
  // débit d'air
  const floatR = rpm / (E.redline * 1.1 * a.spring * a.valve), floatF = clamp((floatR - 1) / 0.08, 0, 1);
  const ve = veAt(c, rpm) * (1 - 0.035 * (turbo ? b : 0)) * (1 - 0.5 * floatF) * (1 - 0.3 * (dmg.valves || 0));
  const m0 = rho * c.Vd * 1e-3 * ve * rpm / 120;
  const capIn = ref.capIn * a.intF * (1 + 0.7 * b), capEx = ref.capEx * a.exF * (1 + 0.8 * b);
  const m1 = m0 / Math.pow(1 + (m0 / capIn) ** 6, 1 / 6);
  const m2 = m1 * clamp(1 - 0.3 * Math.max(0, m1 / capEx - 0.86), 0.65, 1);
  // richesse et carburant
  const lamRef = diesel ? 14.5 : 14.7, stoich = c.fuel.stoich;
  let lam;
  if (c.carb) lam = lerp(1.0, 0.84 + 0.11 * (1 - clamp(rpm / (E.redline * 0.8), 0, 1)) ** 2, sstep(0.3, 0.9, thr));
  else {
    const lamW = tableAt(c.tune.afr, rpm, E.redline) / lamRef;
    lam = diesel ? lamW / Math.max(thr, 0.1) : (thr >= 0.95 ? lamW : lerp(1.0, lamW, sstep(0.55, 0.95, thr)));
    if (diesel) lam = Math.min(lam, 6);
  }
  const need = m2 / (lam * stoich), needVol = need / c.rhof;
  const injCap = ref.injCap * c.injM, pumpCap = ref.pumpCap * c.pumpM;
  const capVol = Math.min(injCap, pumpCap), fuelVol = Math.min(needVol, capVol), fuelM = fuelVol * c.rhof;
  const lamAct = m2 / Math.max(fuelM * stoich, 1e-9), duty = needVol / injCap;
  // avance, cliquetis
  const advBase = mbtBase(c, rpm) - 3 - 2.0 * b, advSet = advBase + tableAt(c.tune.adv, rpm, E.redline);
  const mbt = mbtBase(c, rpm) - 2.2 * b + (c.fuel.cool > 15 ? -1 : 0);
  let K = 0, retard = 0;
  if (!diesel) {
    const ecr = c.crEff * Math.sqrt(pr);
    const supply = c.ronEff + 0.4 * c.a.plug - 0.2 * Math.max(0, Tcool - 95) + 0.12 * Math.max(0, 95 - Tcool);
    const req = 56 + 3.4 * ecr + 0.3 * (Tin - 35) + 0.45 * (advSet - mbt) + 7 * Math.max(0, lamAct - 0.9) - 30 * Math.max(0, 0.88 - lamAct) + 5 * (1 - clamp(rpm / c.r0, 0, 1)) ** 2;
    K = req - supply;
    if (K > 0 && c.knockCtl) { retard = clamp(K / 0.45 * 1.1 + 0.4, 0, 10); K = Math.max(0, K - 0.45 * retard); }
  }
  const advEff = advSet - retard;
  // rendement
  const etaCR = (1 - Math.pow(c.crEff, -0.32)) / (1 - Math.pow(E.cr, -0.32));
  let fl;
  if (diesel) { const s0 = 1.2 + a.smoke; fl = lamAct >= s0 ? 1 : Math.max(0.4, 1 - 0.8 * (s0 - lamAct)); }
  else fl = tab(FL_GAS, lamAct);
  const dAdv = advEff - mbt, fs = Math.max(0.3, 1 - (dAdv / (diesel ? 28 : 20)) ** 2);
  // allumage : ratés par mélange trop pauvre ou étincelle étouffée par la pression
  let mf = 0;
  if (!diesel) { mf = clamp((lamAct - 1.28) * 2.5, 0, 0.8); const coilMax = 1.1 * a.coil * Math.sqrt(a.plug); mf = Math.max(mf, clamp((b - coilMax) * 1.2, 0, 0.7)); }
  const ovh = clamp((Tcool - 112) * 0.012, 0, 0.6), dloss = 0.35 * (dmg.piston || 0) + 0.15 * (dmg.gasket || 0);
  const etaBase = diesel ? 0.42 : 0.33;
  const eta = etaBase * ref.k * etaCR * fl * fs * (1 + a.eta) * (1 - mf) * (1 - 0.55 * floatF) * (1 - ovh) * (1 - dloss) * (1 - 0.015 * K);
  const Tind = w > 1 ? eta * fuelM * c.fuel.lhv / w : 0;
  // pertes
  const fmep = (E.f0 + E.f1 * rpm + E.f2 * rpm * rpm) * (1 + 0.006 * Math.max(0, 88 - Tcool)), Tfr = fmep * 1e3 * c.Vd * 1e-3 / (4 * Math.PI);
  const Tpump = (b > 0 || ptf >= 1) ? 0 : (101.3 - pAbs) * 1e3 * c.Vd * 1e-3 / (4 * Math.PI) * 0.7;
  const Tsc = sc && w > 1 ? m2 * 1005 * (TAMB + 273.15) * (Math.pow(1 + b, 0.286) - 1) / 0.62 / w : 0;
  const Tacc = 0.6 + 0.35 * c.Vd;
  const T = Tind - Tfr - Tpump - Tsc - Tacc;
  const hp = T * w / CH;
  // gaz d'échappement
  const bmep = Math.max(0, (Tind - Tfr) * 4 * Math.PI / (c.Vd * 1e-3)) / 1e5;
  const egt = diesel ? 360 + 22 * bmep + 70 * clamp(1.6 - lamAct, 0, 1) + 10 * Math.max(0, mbt - advEff)
    : 520 + 11 * bmep + 480 * Math.max(0, lamAct - 0.86) + 16 * Math.max(0, mbt - advEff) + 8 * Math.max(0, advEff - mbt);
  // contraintes (1 = limite de la pièce)
  const airCycle = m2 * 120 / Math.max(rpm, 1), fuelRatio = clamp(0.88 / lamAct, 0.3, 1.2);
  const Pc = Math.pow(c.crEff, 1.3) * airCycle * (0.6 + 0.4 * fuelRatio) * (1 + 0.025 * Math.min(8, dAdv)) / ref.Pc0 * (rpm > 0 ? 1 : 0);
  const I = (rpm / E.redline) ** 2, R = E.rob || 1;
  const stress = {
    rod: (0.52 * Pc + 0.5 * I) / (1.32 * R * a.rod),
    piston: Math.max((0.55 * Pc + 0.4 * I) / (1.32 * R * a.pis), egt / (ref.egtLim * a.egt)),
    crank: (0.8 * Math.max(0, Tind) / ref.Tmax0 + 0.5 * I) / (1.32 * R * a.crk),
    gasket: 0.9 * Pc * (1 + 0.01 * Math.max(0, Tcool - 100)) / (1.32 * R * a.gsk),
    valves: floatR,
    turbo: c.S && c.S.n !== 'sc' ? Math.max(b / (bmaxOf(E, c.S) * 1.18 * R), egt / (1150 * R)) : (sc ? b / (bmaxOf(E, c.S) * 1.18 * R) : 0),
  };
  return { rpm, thr, T, hp, Tind, boost: b, bGoal, lam: lamAct, afr: lamAct * lamRef, adv: advEff, advSet, mbt, retard, knock: K, duty, fuelM, air: m2, m0, ve, egt, Tin, mf, stress, floatF, fric: Tfr + Tpump + Tacc,
    capped: needVol > capVol * 1.001, leanCap: needVol > capVol * 1.001 && !diesel, smoke: diesel ? clamp((1.25 + a.smoke - lamAct) * 3, 0, 1) : 0, Pc, bmep };
}

/* configuration complète : dérive les valeurs et les références propres au moteur (calibrage) */
export function getCfg(E, tune) {
  const c = rawCfg(E, tune);
  c.ref = refOf(E);
  return c;
}

function refOf(E) {
  let r = refCache.get(E); if (r) return r;
  const t0 = defaultTune(E), c0 = rawCfg(E, t0);
  c0.ref = { capIn: 1e9, capEx: 1e9, injCap: 1e9, pumpCap: 1e9, k: 1, Pc0: 1, Tmax0: 1, egtLim: 1e9, mNAred: mNA(c0, E.redline) };
  // pas de plafonds : on mesure le besoin d'air et de carburant d'origine, plein gaz, sur toute la plage
  let airMax = 0, needMax = 0, eg = 0, pc = 0;
  const lo = Math.max(E.idle * 1.2, E.redline * 0.2);
  for (let rpm = lo; rpm <= E.redline * 1.001; rpm += 100) {
    const p = point(c0, rpm, 1, { boost: null });
    airMax = Math.max(airMax, p.air); needMax = Math.max(needMax, p.fuelM / c0.rhof); eg = Math.max(eg, p.egt); pc = Math.max(pc, p.Pc);
  }
  c0.ref.Pc0 = 1; // Pc brut mesuré avec Pc0 = 1
  const pc0 = pc;
  r = { capIn: airMax / 0.8, capEx: airMax / 0.86, injCap: needMax / 0.78, pumpCap: needMax / 0.78 * 0.78 * 1.12, k: 1, Pc0: pc0, Tmax0: 1, egtLim: Math.max(880, eg * 1.22), mNAred: c0.ref.mNAred };
  c0.ref = r;
  // rendement : puissance annoncée à rpmP (avec k = 1, puis ajustement linéaire)
  const target = E.hp * CH / (E.rpmP * Math.PI / 30);
  const p1 = point(c0, E.rpmP, 1, { boost: null });
  r.k = (target + p1.Tind - p1.T) / p1.Tind; // Tind est proportionnel à k, les pertes n'en dépendent pas
  { let eg2 = 0; for (let rpm = lo; rpm <= E.redline * 1.001; rpm += 100) eg2 = Math.max(eg2, point(c0, rpm, 1, { boost: null }).egt); r.egtLim = Math.max(880, eg2 * 1.22); } // limite thermique des pistons mesurée une fois le rendement calibré
  // couple maximal d'origine (pour la tenue du vilebrequin)
  let tm = 0; for (let rpm = lo; rpm <= E.redline; rpm += 100) tm = Math.max(tm, point(c0, rpm, 1, { boost: null }).Tind);
  r.Tmax0 = tm;
  refCache.set(E, r);
  return r;
}

/* courbe plein gaz à l'état stationnaire (liquide à 92 °C) : sert aux tests et à l'aperçu */
export function curve(E, tune, step = 100, st = { Tcool: 92, soak: 6, boost: null }) {
  const c = getCfg(E, tune), out = [];
  for (let rpm = Math.max(E.idle * 1.5, E.redline * 0.2); rpm <= tune.limiter; rpm += step) out.push(point(c, rpm, 1, st));
  return out;
}
export const peaks = (pts) => {
  let h = pts[0], t = pts[0]; for (const p of pts) { if (p.hp > h.hp) h = p; if (p.T > t.T) t = p; }
  return { hp: h.hp, hpRpm: h.rpm, nm: t.T, nmRpm: t.rpm };
};

/* ---------- prix ---------- */
export const partPrice = (E, slotId, idx) => Math.round(slotOpts(SLOT[slotId], E)[idx].p * E.pf / 10) * 10;
export const FAIL = {
  rod: { name: 'Bielle projetée à travers le bloc', slot: 'bielles', fee: 1.4, why: 'Les bielles ont lâché : trop de pression ou trop de tours pour leur section.' },
  piston: { name: 'Piston percé', slot: 'pistons', fee: 1.3, why: 'Piston fondu par la chaleur ou le cliquetis : trop pauvre, trop avancé, ou trop chaud.' },
  crank: { name: 'Vilebrequin cassé', slot: 'vilo', fee: 1.5, why: 'Le vilebrequin n’a pas tenu le couple.' },
  gasket: { name: 'Joint de culasse claqué', slot: 'joint', fee: 0.8, why: 'La pression ou la surchauffe a soufflé le joint.' },
  valves: { name: 'Soupapes tordues', slot: 'soupapes', fee: 1, why: 'Le moteur a flotté : ressorts trop mous pour ce régime.' },
  turbo: { name: 'Turbo éclaté', slot: 'suralim', fee: 0.8, why: 'Survitesse ou gaz trop chauds pour la turbine.' },
  bearing: { name: 'Coussinets serrés', slot: 'huile', fee: 1.2, why: 'Huile trop chaude ou trop peu de pression : les coussinets ont fondu.' },
  overheat: { name: 'Moteur serré par la chaleur', slot: 'radiateur', fee: 1.1, why: 'Le liquide a bouilli : refroidissement insuffisant.' },
};
export const repairCost = (E, tune, kind) => {
  const f = FAIL[kind], idx = tune.parts[f.slot] || 0;
  return Math.max(80, Math.round((200 * E.pf + (idx > 0 ? partPrice(E, f.slot, idx) : 400 * E.pf)) * f.fee / 10) * 10);
};

/* ---------- véhicule : masse, roue, rapport final (calé sur une vitesse maxi plausible avec la boîte d'origine) ---------- */
export const WHEEL = 0.31, CDA = 0.65;
export function vehicleOf(E) {
  if (E._veh) return E._veh;
  const mass = E.kind === 'diesel' && E.hp > 300 ? 2600 : Math.round(800 + 1.1 * E.hp), vt = Math.min(150 + 0.28 * E.hp, 430) / 3.6;
  E._veh = { mass, fd: (E.redline * Math.PI / 30) * WHEEL / (0.85 * vt) };
  return E._veh;
}
/* vitesse (m/s) au régime donné dans le rapport donné */
export const speedAt = (E, box, gear, rpm) => (gear > 0 ? (rpm * Math.PI / 30) * WHEEL / (gearRatio(box, gear) * vehicleOf(E).fd) : 0);
export const vmaxKmh = (E, tune) => { const c = getCfg(E, tune); return speedAt(E, c.box, c.box.n, tune.limiter) * 3.6; };

/* ---------- le banc : état dynamique (régime, températures, pression de turbo, usure) ---------- */
export class Bench {
  constructor(E, tune) { this.set(E, tune); this.reset(); }
  set(E, tune) { this.E = E; this.tune = tune; thermalRef(E); this.c = getCfg(E, tune); this.I = 0.1 + 0.055 * this.c.Vd; }
  reset() {
    const E = this.E;
    this.mode = 'off'; this.rpm = 0; this.thr = 0; this.Tcool = 80; this.Toil = 76; this.soak = 0; this.boost = 0; this.egt = 300; this.idleI = 0.05; this.cut = false;
    this.dmg = { rod: 0, piston: 0, crank: 0, gasket: 0, valves: 0, turbo: 0, bearing: 0 }; this.fail = null; this.t = 0; this.crankT = 0; this.events = [];
    this.pull = null; this.peak = { rod: 0, piston: 0, crank: 0, gasket: 0, valves: 0, turbo: 0, bearing: 0, Tcool: TAMB, Toil: TAMB, egt: 0, knock: 0 }; this.info = null; this.lastThr = 0; this.coolantLost = 0;
    this.fan = false; this.rough = 0; this.gear = 0; this.v = 0; this.shiftT = 0; this.auto = true; this.lastShift = 0; this.rate = 0; this.risk = 1; this.earned = 0; this.popMags = []; this.popAcc = 0; this.liftT = 0; this.bangLeft = 0; this.bangT = 0; this.popHeat = 0; this.antiLag = false; this.exHeat = 300; this.shiftDur = 0; this.shiftSync = false; this.shiftUp = false; this.pedalNow = 0; this.loaded = false; this.bangGap = 0.06; this.brake = 0; this.braking = false;
    void E;
  }
  /* applique un nouveau réglage sans toucher aux températures ni au régime */
  retune(tune) { this.tune = tune; this.c = getCfg(this.E, tune); this.I = 0.1 + 0.055 * this.c.Vd; }
  /* change de rapport : dir +1 / −1 (ou gear absolu avec to) ; passage manuel désactive l'automatique */
  shift(dir, to) {
    const n = this.c.box.n, g = to !== undefined ? to : this.gear + dir; if (g < 0 || g > n || g === this.gear || this.mode === 'pull') return false;
    const prev = this.gear; this.gear = g;
    if (g > 0 && this.running) {
      this.shiftT = this.shiftDur = this.c.box.shift; this.shiftSync = prev > 0 && this.v > 2; this.shiftUp = g > prev;
      // pétarades de passage : coupure d'allumage à la montée (sous charge, échappement chaud), rétrogradage freiné
      const lvl = this.c.popLvl, hot = clamp((this.exHeat - 480) / 420, 0, 1), I = this.tune.popI / 100;
      if (lvl >= 2 && hot > 0.15) {
        const n = this.shiftUp ? (this.lastThr > 0.5 ? Math.round((1 + 0.9 * lvl) * (0.5 + hot) * (0.4 + 0.6 * I) * (0.7 + 0.6 * Math.random())) : 0)
          : (this.pedalNow < 0.3 ? Math.round((0.6 * lvl) * hot * (0.4 + 0.6 * I) * (0.5 + Math.random())) : 0);
        if (n > 0) { this.bangLeft = n; this.bangT = 0.02 + Math.random() * 0.04; this.bangGap = Math.max(0.03, this.shiftDur / (n + 1)); }
      }
    }
    this.events.push('shift'); return true;
  }
  autoShift(thr, pedal) {
    const E = this.E, n = this.c.box.n, g = this.gear;
    if (g === 0) { if (pedal > 0.05) this.shift(0, 1); return; }
    if (this.t - this.lastShift < (this.braking ? 0.35 : 0.7) || this.shiftT > 0) return;
    const up = Math.max(E.rpmP * 0.97, E.redline * 0.7), eng = this.rpm, ratioNext = g < n ? gearRatio(this.c.box, g + 1) / gearRatio(this.c.box, g) : 1;
    if (g < n && eng > up && thr > 0.5) { this.shift(0, g + 1); this.lastShift = this.t; }
    else if (g < n && thr > 0.05 && thr < 0.5 && eng > E.rpmT * 1.05 && eng * ratioNext > E.idle * 1.4) { this.shift(0, g + 1); this.lastShift = this.t; }
    else if (g > 1 && eng < (pedal < 0.05 ? Math.max(E.idle * 1.7, E.rpmT * 0.62) : Math.max(E.idle * 1.45, E.rpmT * 0.5)) && this.v > 1 && eng * gearRatio(this.c.box, g - 1) / gearRatio(this.c.box, g) < E.redline * 0.9) { this.shift(0, g - 1); this.lastShift = this.t; }
    else if (g > 1 && this.v < 1 && eng < E.idle * 1.3) { this.shift(0, 1); this.lastShift = this.t; }
  }
  get running() { return this.mode === 'run' || this.mode === 'pull'; }
  start() { if (this.mode === 'off') { this.mode = 'crank'; this.crankT = 0; this.v = 0; this.gear = 0; this.shiftT = 0; return true; } return false; }
  stop() { if (this.mode === 'run' || this.mode === 'crank') this.mode = 'off'; }
  /* mesure : montée de régime plein gaz */
  startPull(dur = 12) {
    if (this.mode !== 'run') return false;
    const E = this.E, r0 = Math.max(E.idle * 1.5, E.redline * 0.2);
    this.rpm = Math.max(this.rpm, r0); this.pull = { t: 0, dur, r0, pts: [], next: r0, hp: 0, nm: 0 }; this.mode = 'pull';
    this.dmg = { rod: 0, piston: 0, crank: 0, gasket: 0, valves: 0, turbo: 0, bearing: 0 };
    this.peak = { rod: 0, piston: 0, crank: 0, gasket: 0, valves: 0, turbo: 0, bearing: 0, Tcool: this.Tcool, Toil: this.Toil, egt: 0, knock: 0 };
    return true;
  }
  step(dt, input = {}) {
    dt = Math.min(dt, 0.05); const E = this.E, c = this.c; this.t += dt;
    const brk = clamp(input.brake ?? 0, 0, 1); this.brake = brk; this.braking = brk > 0.05;
    const pedal = clamp(input.thr ?? 0, 0, 1) * (1 - brk); this.pedalNow = pedal;
    let thr = pedal, ev = this.events = []; this.popMags = [];
    if (input.starter && this.mode === 'off' && !this.fail) this.start();
    // régime
    if (this.mode === 'off' || this.mode === 'dead') {
      this.rpm = Math.max(0, this.rpm - (this.rpm > 300 ? 900 : 300) * dt); thr = 0; this.boost *= Math.exp(-dt * 3);
      this.v = Math.max(0, this.v - ((this.mode === 'dead' ? 14 : 3.5) + 9.5 * brk) * dt); // moteur coupé ou cassé : la voiture s'arrête
    } else if (this.mode === 'crank') {
      this.crankT += dt; this.rpm += (240 - this.rpm) * Math.min(1, 6 * dt); thr = 0;
      if (this.crankT > 1.1) { this.mode = 'run'; this.rpm = E.idle * 1.35; ev.push('start'); }
    }
    let p = null;
    if (this.running) {
      // ralenti : régulateur à action intégrale
      if (this.mode === 'run') {
        this.idleI = clamp(this.idleI + (E.idle - this.rpm) * 0.0006 * dt * 30 / 30, 0.0, c.diesel ? 0.5 : 0.35);
        thr = Math.max(pedal, this.idleI * (this.rpm < E.idle * 1.4 ? 1 : 0.6));
      } else thr = 1;
      const rough = (c.a.rough * 0.045 + (c.diesel ? 0.012 : 0.004)) * (this.rpm < E.idle * 1.6 ? 1 : 0.25);
      this.rough = lerp(this.rough, (Math.random() - 0.5) * 2, 0.35) * rough;
      // pression de suralimentation : retard de la turbine
      const goal = boostGoal(c, this.rpm, thr), S = c.S;
      if (S) {
        const tau = S.lag * (S.n === 'sc' ? 1 : 1 + 1.6 * (1 - clamp(this.rpm / (E.redline * S.rf), 0, 1))) * (goal > this.boost ? 1 : 0.5);
        this.boost += (goal - this.boost) * (1 - Math.exp(-dt / Math.max(tau, 0.04)));
        if (this.lastThr - thr > 0.5 && this.boost > 0.25 && S.n !== 'sc') ev.push('bov');
      }
      this.lastThr = thr;
      if (this.mode === 'pull') { const q = this.pull; q.t += dt; this.rpm = q.r0 + (c.limiter - q.r0) * Math.min(1, q.t / q.dur); }
      const st = { Tcool: this.Tcool, soak: this.soak, boost: S ? this.boost : 0, dmg: this.dmg };
      // limiteur : coupure d'allumage avec hystérésis
      if (this.rpm > c.limiter) this.cut = true; else if (this.rpm < c.limiter - 160) this.cut = false;
      p = point(c, this.rpm, thr, st);
      let T = p.T;
      if (this.cut) T = -p.fric;
      // coupure d'injection en décélération : pied levé au-dessus de 1,12 x le ralenti, le moteur freine et redescend
      else if (this.mode === 'run' && thr < 0.03 && this.rpm > E.idle * 1.12) T = -p.fric * 1.4;
      // pétarades : carburant brûlé dans l'échappement quand on lâche l'accélérateur, aux passages de rapport et au limiteur
      this.antiLag = false;
      this.exHeat += (p.egt - this.exHeat) * (1 - Math.exp(-dt / (p.egt > this.exHeat ? 0.8 : 3.2))); // collecteur : chauffe vite, refroidit lentement
      if (c.popLvl > 0 && this.mode === 'run') {
        const lvl = c.popLvl, I = this.tune.popI / 100, rr = clamp(this.rpm / E.redline, 0, 1.2), hot = clamp((this.exHeat - 480) / 420, 0, 1), emit = (m) => { ev.push('pop'); this.popMags.push(clamp(m, 0.15, 1)); this.popHeat = Math.min(320, this.popHeat + 35 * lvl * I); };
        if (pedal > 0.55) this.loaded = true;
        const lifting = pedal < 0.08 && this.rpm > E.idle * 1.8 && this.shiftT <= 0, partial = lvl >= 3 && pedal >= 0.08 && pedal < 0.3 && this.rpm > E.idle * 2.5 && this.shiftT <= 0;
        // 1) lever le pied sous charge : rafale proportionnelle à la chaleur de l'échappement et au régime
        if (lifting && this.loaded) {
          this.loaded = false; const n = Math.round((0.5 + lvl * 1.1) * hot * (0.3 + rr) * (0.4 + 0.6 * I) * (0.7 + 0.6 * Math.random()));
          if (n > 0) { this.bangLeft = Math.max(this.bangLeft, n); this.bangT = 0.03; this.bangGap = 0.07; }
        }
        // 2) frein moteur : crépitement tant que le collecteur est chaud et le régime élevé, jamais près du ralenti ni à froid
        const rate = (lifting ? [0, 3, 7, 10, 14][lvl] : partial ? [0, 0, 0, 4, 6][lvl] : 0) * I * hot * hot * sstep(0.28, 0.6, rr);
        this.popAcc += rate * dt; if (this.popAcc >= 1) { this.popAcc -= 1; emit((0.4 + 0.5 * rr) * (0.5 + 0.5 * hot) * (0.7 + 0.5 * Math.random()) * (0.6 + 0.4 * I)); }
        if (!lifting && !partial) this.popAcc = Math.min(this.popAcc, 0.9);
        if (lvl === 4 && c.S && c.S.n !== 'sc' && lifting) { this.antiLag = true; this.boost = Math.max(this.boost, 0.7 * c.boost * I); }
        if (this.bangLeft > 0) { this.bangT -= dt; if (this.bangT <= 0) { this.bangLeft--; this.bangT = this.bangGap * (0.6 + 0.8 * Math.random()); emit((0.6 + 0.4 * Math.random()) * (0.5 + 0.5 * I) * (0.55 + 0.45 * hot)); } }
        // 3) limiteur : coupure d'allumage, le carburant brûle dans le collecteur
        if (this.cut && lvl >= 2) { this.popAcc += 16 * I * (0.4 + 0.6 * hot) * dt; if (this.popAcc >= 1) { this.popAcc -= 1; emit(0.55 + 0.35 * Math.random()); } }
      }
      this.popHeat *= Math.exp(-dt / 0.45);
      if (this.mode === 'pull') {
        const q = this.pull; if (this.gear === 0) this.gear = c.box.n; this.v = speedAt(E, c.box, this.gear, this.rpm);
        while (q.next <= this.rpm) { q.pts.push({ rpm: q.next, nm: p.T, hp: p.hp, afr: p.afr, boost: p.boost, adv: p.adv, knock: p.knock, egt: p.egt, Tcool: this.Tcool }); q.next += 50; }
        if (p.hp > q.hp) { q.hp = p.hp; q.hpRpm = this.rpm; } if (p.T > q.nm) { q.nm = p.T; q.nmRpm = this.rpm; }
        if (q.t >= q.dur) { this.mode = 'run'; this.pull = null; this.finished = { ...q }; ev.push('pullEnd'); }
      } else {
        const Tdrag = 0.004 * this.rpm * Math.PI / 30 * 0.2 + 0.3, veh = vehicleOf(E), box = c.box, ratio = this.gear > 0 ? gearRatio(box, this.gear) * veh.fd : 0, we = this.rpm * Math.PI / 30;
        // boîte automatique : monte vers le pic de puissance, rétrograde quand le régime tombe
        if (this.auto && this.mode === 'run') this.autoShift(thr, pedal);
        let Tcl = 0;
        const syncing = this.shiftT > 0 && this.shiftSync && ratio > 0;
        if (ratio > 0 && this.shiftT <= 0) { const cap = c.ref.Tmax0 * 1.7 * sstep(E.idle * 0.9, E.idle * 2.3, this.rpm), ww = this.v / WHEEL * ratio, kc = Math.min(24, 0.6 * this.I / dt); Tcl = clamp(kc * (we - ww), -cap, cap); }
        this.shiftT = Math.max(0, this.shiftT - dt);
        if (syncing) {
          // embrayage ouvert : le régime rejoint celui de la roue dans le nouveau rapport (montée : il chute, rétrogradage : coup d'accélérateur)
          const target = Math.max(E.idle, this.v / WHEEL * ratio * 30 / Math.PI), tau = Math.max(0.03, this.shiftDur * (this.shiftUp ? 0.4 : 0.3));
          this.rpm += (target - this.rpm) * (1 - Math.exp(-dt / tau)) + this.rough * 60;
        } else this.rpm = Math.max(0, this.rpm + (T - Tdrag - Tcl) / this.I * dt * 30 / Math.PI + this.rough * 60);
        const drag = 0.5 * 1.2 * CDA * this.v * this.v + veh.mass * 9.81 * (0.012 + 0.00005 * this.v), Fw = ratio > 0 ? Tcl * ratio * box.eff / WHEEL : 0, meff = veh.mass + (ratio > 0 ? this.I * (ratio / WHEEL) ** 2 : 0) * 0;
        const Fb = brk * veh.mass * 9.81 * 1.0; // freins : jusqu'à environ 1 g
        this.v = Math.max(0, this.v + (Fw - (drag + Fb) * (this.v > 0.05 ? 1 : 0)) / meff * dt);
        if (this.rpm < E.idle * 0.45 && pedal === 0 && this.mode === 'run') { this.mode = 'off'; ev.push('stall'); }
      }
      this.egt += (p.egt + this.popHeat - this.egt) * (1 - Math.exp(-dt / 1.1));
      // chaleur
      const Pfuel = p.fuelM * c.fuel.lhv, Qc = (0.26 * Pfuel * (1 + 0.012 * p.retard) + 0.4 * p.fric * this.rpm * Math.PI / 30) / 1000; // kW
      this.fan = this.Tcool > this.tune.thermo + 6 ? true : (this.Tcool < this.tune.thermo + 2 ? false : this.fan);
      const open = sstep(this.tune.thermo - 4, this.tune.thermo + 5, this.Tcool);
      const air = c.a.fan * (this.fan ? 1 : 0.22) * (0.55 + 0.45 * c.a.pumpW);
      const Qr = E.ref0.UA * (E.coolX ?? 1) * c.a.ua * open * air * (this.Tcool - TAMB) * (1 - 0.9 * this.coolantLost);
      this.Tcool += (Qc - Qr) / E.ref0.C * dt;
      const soakGoal = clamp(0.3 * (this.Tcool - 60), 0, 22) * (1 - 0.65 * clamp(p.air / c.ref.capIn, 0, 1));
      this.soak += (soakGoal - this.soak) * (1 - Math.exp(-dt / 14));
      const oilGoal = this.Tcool + 6 + 22 * clamp(p.bmep / 20, 0, 1) - 38 * c.a.oilc * clamp((this.Tcool - 60) / 40, 0, 1);
      this.Toil += (oilGoal - this.Toil) * (1 - Math.exp(-dt / 22));
      this.last = p;
      // contraintes et usure
      const s = p.stress, oilBad = clamp((this.Toil - 122) / 35, 0, 1) * (0.5 + 0.5 * p.rpm / E.redline) / c.a.oilp + clamp((0.45 * p.rpm / E.redline - 0.5 * c.a.oilp) * 0, 0, 1);
      if (this.antiLag && c.S) s.turbo += 0.16 * (this.tune.popI / 100);
      s.bearing = 0.6 * clamp(p.stress.rod, 0, 1.5) * 0.6 / c.a.oilp + 0.55 * oilBad + 0.1;
      const ov = (name, r, k) => { if (r > 1) this.dmg[name] += Math.min(1, (r - 1) * k) * dt; };
      ov('rod', s.rod, 2.4); ov('piston', s.piston, 2.4); ov('crank', s.crank, 2.4); ov('gasket', s.gasket, 2.4); ov('valves', s.valves, 3); ov('turbo', s.turbo, 3);
      if (s.bearing > 1) this.dmg.bearing += (s.bearing - 1) * 1.5 * dt;
      if (p.knock > 0) this.dmg.piston += 0.03 * Math.pow(p.knock, 1.4) * (E.knockDmg ?? 1) * dt; // W16 : le cliquetis ne l’abîme pas
      if (this.Tcool > 122) this.dmg.gasket += (this.Tcool - 122) * 0.02 * dt;
      if (this.Tcool > 112) this.coolantLost = Math.min(0.6, this.coolantLost + 0.004 * (this.Tcool - 112) * dt);
      // revenu continu : plus on roule vite, fort et près de la casse, plus ça rapporte (en € par seconde, pas pendant la mesure)
      if (this.mode === 'run' && this.gear > 0 && this.v > 2 && p.hp > 0) {
        const prox = Math.max(s.rod, s.piston, s.crank, s.gasket, s.valves, c.S ? s.turbo : 0, (this.Tcool - 85) / 30, (this.Toil - 95) / 40, p.knock > 0.2 ? 0.8 + p.knock * 0.1 : 0);
        this.risk = 1 + 3.5 * clamp((clamp(prox, 0, 1.15) - 0.6) / 0.4, 0, 1.2) ** 2;
        this.rate = 9 * E.pf * (this.v * 3.6 / 100) * (p.hp / E.hp) * this.risk; this.earned += this.rate * dt;
      } else { this.rate = 0; this.risk = 1; }
      for (const k of ['rod', 'piston', 'crank', 'gasket', 'valves', 'turbo', 'bearing']) this.peak[k] = Math.max(this.peak[k], s[k]);
      this.peak.Tcool = Math.max(this.peak.Tcool, this.Tcool); this.peak.Toil = Math.max(this.peak.Toil, this.Toil); this.peak.egt = Math.max(this.peak.egt, p.egt); this.peak.knock = Math.max(this.peak.knock, p.knock);
      for (const k in this.dmg) if (this.dmg[k] >= 1 && !this.fail) this.breakDown(k);
      if (this.Tcool > 140 && !this.fail) this.breakDown('overheat');
      this.info = p;
    } else {
      // arrêt : le moteur refroidit
      this.Tcool += (TAMB - this.Tcool) * (1 - Math.exp(-dt / 90)); this.Toil += (TAMB - this.Toil) * (1 - Math.exp(-dt / 110)); this.soak *= Math.exp(-dt / 20); this.egt += (300 - this.egt) * (1 - Math.exp(-dt / 5));
      this.coolantLost *= 1;
    }
    return this.info;
  }
  breakDown(kind) {
    this.fail = { kind, t: this.t, rpm: this.rpm, ...FAIL[kind] }; this.mode = 'dead'; this.pull = null; this.gear = 0; this.shiftT = 0; this.events.push('fail');
  }
  /* après réparation */
  repair() { this.fail = null; this.mode = 'off'; this.rpm = 0; this.v = 0; this.gear = 0; for (const k in this.dmg) this.dmg[k] = 0; this.coolantLost = 0; this.Tcool = Math.min(this.Tcool, 60); }
  rebuild() { for (const k in this.dmg) this.dmg[k] = 0; this.coolantLost = 0; }
}

/* thermique d'origine de chaque moteur : conductance du radiateur et capacité calorifique, calibrées pour que l'origine tienne ~108 °C plein régime */
export function thermalRef(E) {
  if (E.ref0) return E.ref0;
  const t0 = defaultTune(E), c = getCfg(E, t0);
  let Qmax = 0;
  for (let rpm = E.redline * 0.3; rpm <= E.redline; rpm += 200) {
    const p = point(c, rpm, 1, { Tcool: 100, soak: 8, boost: null });
    Qmax = Math.max(Qmax, (0.26 * p.fuelM * c.fuel.lhv + 0.4 * p.fric * rpm * Math.PI / 30) / 1000);
  }
  E.ref0 = { UA: Qmax / ((108 - TAMB) * 1.0), C: 14 + 11 * c.Vd };
  return E.ref0;
}
