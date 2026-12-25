/* Sauvegarde `point-de-rupture.v1` : argent, moteurs achetés, pièces achetées et réglages de chaque moteur, meilleurs résultats.
   Relue avec contrôle : un moteur, une pièce ou une valeur inconnus sont ignorés (un ajout ne casse pas une ancienne sauvegarde). */
import { ROSTER, engineById } from '../data/engines.js';
import { SLOTS, slotOpts } from '../data/parts.js';
import { cleanTune, defaultTune, partPrice } from '../logic/sim.js';

const KEY = 'point-de-rupture.v1';
const num = (v, lo, hi, d) => (Number.isFinite(v) && v >= lo && v <= hi ? v : d);

/* pièces possédées : la pièce d'origine (et le carburant d'origine) sont toujours à toi */
function freshEngine(E) {
  const tune = defaultTune(E), own = {};
  for (const s of SLOTS) { own[s.id] = [tune.parts[s.id]]; if (s.id === 'carburant') own[s.id] = Array.from({ length: (E.fuel || 0) + 1 }, (_, i) => i); }
  return { tune, own, best: { hp: 0, nm: 0 }, runs: 0 };
}
export const fresh = () => ({ money: 400, owned: ['l3'], eng: {}, cur: 'l3', opt: { vol: 0.7, rot: true, free: false }, totalRuns: 0 });

export function clean(raw) {
  const s = fresh(); if (!raw || typeof raw !== 'object') { s.eng.l3 = freshEngine(engineById('l3')); return s; }
  s.money = Math.floor(num(raw.money, 0, 1e10, 400));
  s.owned = ROSTER.map((e) => e.id).filter((id) => id === 'l3' || (Array.isArray(raw.owned) && raw.owned.includes(id)));
  for (const id of s.owned) {
    const E = engineById(id), r = raw.eng?.[id], f = freshEngine(E);
    if (r) {
      f.tune = cleanTune(E, r.tune);
      for (const sl of SLOTS) { const n = slotOpts(sl, E).length, a = Array.isArray(r.own?.[sl.id]) ? r.own[sl.id].filter((i) => Number.isInteger(i) && i >= 0 && i < n) : []; f.own[sl.id] = [...new Set([...f.own[sl.id], ...a])].sort((x, y) => x - y); if (!f.own[sl.id].includes(f.tune.parts[sl.id])) f.tune.parts[sl.id] = f.own[sl.id][0]; }
      f.best = { hp: num(r.best?.hp, 0, 1e5, 0), nm: num(r.best?.nm, 0, 1e6, 0) }; f.runs = Math.floor(num(r.runs, 0, 1e7, 0));
    }
    s.eng[id] = f;
  }
  s.cur = s.owned.includes(raw.cur) ? raw.cur : 'l3';
  s.opt.vol = num(raw.opt?.vol, 0, 1, 0.7); s.opt.rot = raw.opt?.rot !== false; s.opt.free = raw.opt?.free === true; s.totalRuns = Math.floor(num(raw.totalRuns, 0, 1e8, 0));
  return s;
}

let raw = null; try { raw = JSON.parse(globalThis.localStorage?.getItem(KEY)); } catch { /* stockage absent ou illisible */ }
export const save = clean(raw);
export const persist = () => { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(save)); } catch { /* stockage plein ou interdit */ } };
export const resetSave = () => { Object.assign(save, clean(null)); persist(); };

export const cur = () => save.eng[save.cur];
export const curE = () => engineById(save.cur);

/* ---------- économie ---------- */
/* déblocage : le moteur suivant s'ouvre quand le précédent a atteint son objectif de puissance */
export function engineState(id) {
  const i = ROSTER.findIndex((e) => e.id === id), E = ROSTER[i];
  if (save.owned.includes(id)) return { owned: true, open: true };
  if (save.opt.free) return { owned: false, open: true, price: 0, need: null };
  const prev = ROSTER[i - 1], pb = prev && save.eng[prev.id]?.best.hp || 0;
  return { owned: false, open: !!prev && save.owned.includes(prev.id) && pb >= prev.goal, price: E.price, need: prev ? { id: prev.id, goal: prev.goal, hp: pb } : null };
}
export function buyEngine(id) {
  const st = engineState(id), E = engineById(id);
  const price = save.opt.free ? 0 : E.price;
  if (st.owned || !st.open || save.money < price) return false;
  save.money -= price; save.owned.push(id); save.eng[id] = freshEngine(E); persist(); return true;
}
/* mode test (Réglages) : tout est gratuit et tous les moteurs sont ouverts */
export const priceOf = (E, slotId, idx) => (save.opt.free ? 0 : partPrice(E, slotId, idx));
export function buyPart(E, slotId, idx) {
  const st = save.eng[E.id], p = priceOf(E, slotId, idx);
  if (st.own[slotId].includes(idx)) return true;
  if (save.money < p) return false;
  save.money -= p; st.own[slotId].push(idx); st.own[slotId].sort((a, b) => a - b); persist(); return true;
}
/* prime d'un essai : une part fixe, plus un bonus quand le record de puissance du moteur tombe */
export function payout(E, hp, nm) {
  const st = save.eng[E.id], ref = Math.max(st.best.hp, E.hp), gain = Math.max(0, hp - ref), pay = Math.round(E.pf * (450 + 140 * gain) / 50) * 50, record = gain > 0.5 && hp > st.best.hp;
  save.money += pay; st.runs++; save.totalRuns++;
  const unlocked = st.best.hp < E.goal && hp >= E.goal;
  if (hp > st.best.hp) st.best.hp = hp; if (nm > st.best.nm) st.best.nm = nm;
  persist(); return { pay, record, unlocked };
}
export function payRepair(cost) { if (save.opt.free) return; save.money = Math.max(0, save.money - cost); persist(); }

/* essais : donne un moteur sans payer (console du navigateur : __pb.grant('v8')) */
export function grant(id) { const E = engineById(id); if (E && !save.owned.includes(id)) { save.owned.push(id); save.eng[id] = freshEngine(E); } }
