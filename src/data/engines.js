/* Les dix moteurs, dans l'ordre de déblocage. Données pures (jamais d'import de three).
   Cylindre : { b: banc, x: position le long du vilebrequin (rang), f: angle d'explosion sur 720° }.
   Les angles d'allumage viennent de l'ordre d'allumage réel ; un moteur à explosions irrégulières les écrit à la main.
   Sourcé (fiches constructeur, ordres de grandeur) : cylindrée, alésage x course, ordre d'allumage. Plausible : le reste. */

const rank = (order, step) => { const f = {}; order.forEach((c, i) => { f[c] = i * step; }); return f; };
/* moteur en ligne : cylindres 1..n au rang 0..n-1 */
const inline = (n, order) => { const f = rank(order, 720 / n); return Array.from({ length: n }, (_, i) => ({ b: 0, x: i, f: f[i + 1] })); };
/* moteur en V : cylindres 1..a sur le banc 0, puis a+1..2a sur le banc 1, même rang */
const vee = (a, order) => { const f = rank(order, 720 / (2 * a)); return Array.from({ length: 2 * a }, (_, i) => ({ b: i < a ? 0 : 1, x: i % a, f: f[i + 1] })); };

/* W16 : quatre bancs de quatre cylindres (deux VR8 à 90°), ordre d'allumage 1-14-9-4-7-12-15-6-13-8-3-16-11-2-5-10 (cylindre = banc x 4 + rang + 1) */
const w16cyl = () => { const f = rank([1, 14, 9, 4, 7, 12, 15, 6, 13, 8, 3, 16, 11, 2, 5, 10], 45); return Array.from({ length: 16 }, (_, i) => ({ b: Math.floor(i / 4), x: i % 4, f: f[i + 1] })); };
/* défauts communs : frottements (kPa de pression moyenne : f0 + f1 x tr/min + f2 x tr/min²), inertie, compteurs */
const base = { f0: 38, f1: 0.0042, f2: 0.0000009, valves: 4 };

export const ROSTER = [
  { ...base, id: 'l3', name: '3 cylindres 1,0 L', short: 'L3 1.0', kind: 'essence', blurb: 'Petit moteur de citadine, carburateur d’origine.',
    bore: 0.0745, stroke: 0.0764, rod: 0.140, pitch: 0.082, cr: 10.2, ve: 0.86, sig: 0.65, r0: 4620, rpmT: 4200, hp: 85, rpmP: 6000, nm: 115, idle: 850, redline: 6800,
    banks: [0], cyl: inline(3, [1, 2, 3]), valves: 4, cams: 1, sur: 0, carb: true, fuel: 0, price: 0, pf: 1, goal: 120, coolantL: 4.5, ex: 'L3' },
  { ...base, id: 'l4', name: '4 cylindres 1,6 L', short: 'L4 1.6', kind: 'essence', blurb: 'Double arbre, 16 soupapes, injection indirecte.',
    bore: 0.081, stroke: 0.0774, rod: 0.1375, pitch: 0.088, cr: 10.8, ve: 0.9, sig: 0.55, r0: 5400, rpmT: 5400, hp: 162, rpmP: 7000, nm: 198, idle: 850, redline: 7600,
    banks: [0], cyl: inline(4, [1, 3, 4, 2]), cams: 2, sur: 0, fuel: 0, price: 2600, pf: 1.8, goal: 238, coolantL: 5.5, ex: 'L4' },
  { ...base, id: 'f4', name: '4 cylindres à plat 2,0 L turbo', short: 'Boxer 2.0T', kind: 'essence', blurb: 'Moteur boxer turbo : bas, large, rageur.',
    bore: 0.084, stroke: 0.090, rod: 0.1535, pitch: 0.092, cr: 8.4, ve: 0.88, sig: 1.2, r0: 3600, b0: 0.9, rpmT: 3600, hp: 306, rpmP: 6400, nm: 438, idle: 800, redline: 6800,
    banks: [-90, 90], cyl: [{ b: 0, x: 0, f: 0 }, { b: 1, x: 1, f: 360 }, { b: 0, x: 2, f: 180 }, { b: 1, x: 3, f: 540 }], cams: 2, sur: 1, fuel: 1, price: 6500, pf: 2.7, goal: 438, coolantL: 6.5, ex: 'F4' },
  { ...base, id: 'd4', name: '4 cylindres 2,0 L diesel', short: 'Diesel 2.0', kind: 'diesel', blurb: 'Rampe commune et turbo : du couple dès le ralenti.',
    bore: 0.085, stroke: 0.088, rod: 0.145, pitch: 0.094, cr: 16.5, ve: 0.9, sig: 1.25, r0: 2900, b0: 1.8, rpmT: 2000, hp: 188, rpmP: 3800, nm: 425, idle: 780, redline: 5000,
    banks: [0], cyl: inline(4, [1, 3, 4, 2]), cams: 2, sur: 1, fuel: 0, price: 5200, pf: 2.4, goal: 294, coolantL: 7, ex: 'D4', f0: 52, f1: 0.0055, f2: 0.0000014 },
  { ...base, id: 'v6', name: 'V6 3,5 L', short: 'V6 3.5', kind: 'essence', blurb: 'V6 à 60° atmosphérique, rond et plein.',
    bore: 0.094, stroke: 0.084, rod: 0.150, pitch: 0.098, cr: 11.2, ve: 0.92, sig: 0.55, r0: 5280, rpmT: 4800, hp: 352, rpmP: 6400, nm: 431, idle: 750, redline: 7000,
    banks: [-30, 30], cyl: vee(3, [1, 4, 2, 5, 3, 6]), cams: 2, sur: 0, fuel: 1, price: 10500, pf: 3.3, goal: 481, coolantL: 8, ex: 'V6' },
  { ...base, id: 'l6', name: '6 cylindres en ligne 3,0 L biturbo', short: 'L6 3.0TT', kind: 'essence', blurb: 'Six en ligne, deux turbos : la base de toutes les légendes.',
    bore: 0.086, stroke: 0.086, rod: 0.142, pitch: 0.098, cr: 8.6, ve: 0.9, sig: 0.6, r0: 4400, b0: 0.9, rpmT: 4000, hp: 356, rpmP: 5800, nm: 500, idle: 800, redline: 7200,
    banks: [0], cyl: inline(6, [1, 5, 3, 6, 2, 4]), cams: 2, sur: 3, fuel: 1, price: 14500, pf: 3.9, goal: 650, coolantL: 9, ex: 'L6' },
  { ...base, id: 'v8', name: 'V8 5,0 L', short: 'V8 5.0', kind: 'essence', blurb: 'V8 à vilebrequin croisé : le grondement irrégulier de chaque banc.',
    bore: 0.093, stroke: 0.0927, rod: 0.1507, pitch: 0.100, cr: 11.4, ve: 0.93, sig: 0.7, r0: 5060, rpmT: 4600, hp: 550, rpmP: 6800, nm: 662, idle: 700, redline: 7400,
    banks: [-45, 45], cyl: vee(4, [1, 5, 4, 8, 6, 3, 7, 2]), cams: 2, sur: 0, fuel: 1, price: 22000, pf: 5, goal: 800, coolantL: 13, ex: 'V8' },
  { ...base, id: 'd6', name: '6 cylindres en ligne 5,8 L diesel compound', short: 'Diesel 5.8', kind: 'diesel', blurb: 'Poids lourd à deux étages de turbo : le couple en tonnes.',
    bore: 0.102, stroke: 0.118, rod: 0.200, pitch: 0.125, cr: 16.2, ve: 0.92, sig: 0.5, r0: 2210, b0: 1.8, rpmT: 1700, hp: 500, rpmP: 2700, nm: 1438, idle: 650, redline: 3700,
    banks: [0], cyl: inline(6, [1, 5, 3, 6, 2, 4]), cams: 1, sur: 4, fuel: 0, price: 28000, pf: 6.2, goal: 760, coolantL: 22, ex: 'D6', f0: 62, f1: 0.007, f2: 0.0000022, valves: 4 },
  { ...base, id: 'v10', name: 'V10 5,2 L', short: 'V10 5.2', kind: 'essence', blurb: 'V10 à 72° : un cri aigu jusqu’à 8 700 tr/min.',
    bore: 0.0845, stroke: 0.0928, rod: 0.150, pitch: 0.098, cr: 12.6, ve: 0.95, sig: 0.45, r0: 6825, rpmT: 6500, hp: 681, rpmP: 8000, nm: 675, idle: 900, redline: 8700,
    banks: [-36, 36], cyl: vee(5, [1, 6, 5, 10, 2, 7, 3, 8, 4, 9]), cams: 2, sur: 0, fuel: 2, price: 40000, pf: 7.2, goal: 1000, coolantL: 14, ex: 'V10' },
  { ...base, id: 'v12', name: 'V12 6,5 L', short: 'V12 6.5', kind: 'essence', blurb: 'Douze cylindres à 60° : soie, puissance, ruine.',
    bore: 0.095, stroke: 0.0763, rod: 0.150, pitch: 0.095, cr: 12.6, ve: 0.95, sig: 0.5, r0: 6825, rpmT: 6500, hp: 875, rpmP: 8300, nm: 862, idle: 900, redline: 8800,
    banks: [-30, 30], cyl: vee(6, [1, 12, 5, 8, 3, 10, 6, 7, 2, 11, 4, 9]), cams: 2, sur: 0, fuel: 2, price: 65000, pf: 9.4, goal: 1225, coolantL: 17, ex: 'V12' },
  { ...base, id: 'w16', name: 'W16 8,0 L quadriturbo', short: 'W16 8.0 4T', kind: 'essence', blurb: 'Quatre rangées de quatre cylindres, quatre turbos : la démesure.',
    bore: 0.086, stroke: 0.086, rod: 0.152, pitch: 0.098, cr: 8.6, ve: 0.95, sig: 1.25, r0: 6380, b0: 1.1, rob: 1.3, knockDmg: 0, coolX: 2.2, rpmT: 5600, hp: 2000, rpmP: 7100, nm: 2000, idle: 750, redline: 7200,
    banks: [-52.5, -37.5, 37.5, 52.5], cyl: w16cyl(), cams: 2, sur: 6, fuel: 2, price: 140000, pf: 14, goal: 2700, coolantL: 38, ex: 'W16' },
];

export const engineById = (id) => ROSTER.find((e) => e.id === id) || null;
/* cylindrée en litres */
export const displacement = (E) => (E.cyl.length * Math.PI / 4 * E.bore * E.bore * E.stroke) * 1000;
/* angle d'explosion trié : [{ cyl (1..n), angle (0..720), bank }] dans l'ordre d'allumage */
export const firingOrder = (E) => E.cyl.map((c, i) => ({ cyl: i + 1, angle: c.f, bank: c.b })).sort((a, b) => a.angle - b.angle);
