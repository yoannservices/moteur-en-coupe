/* Catalogue des pièces : 31 emplacements, chacun avec ses options (la 0 est la pièce d'origine, gratuite).
   Une option : { n: nom, p: prix de base (multiplié par le facteur de prix du moteur), fx: effets, d: description courte }.
   Clés de fx (lues par logic/sim.js) :
     ve (+ rendement volumétrique), r0 (x régime du pic), sig (+ largeur du pic, négatif = plus pointu), intF / exF (x débit d'admission / d'échappement),
     resp (réactivité de l'accélérateur), rough (ralenti irrégulier), lope (clapotis du ralenti),
     inj / pump (x débit des injecteurs / de la pompe), ron (+ indice d'octane utile), plug / coil (tenue de l'étincelle sous pression),
     cr (+ taux de compression), rod / pis / crk / gsk (x résistance), egt (x tenue en température du piston), spring / valve (x régime de flottement),
     ua / fan / pumpW / oilc (refroidissement), oilp (pression d'huile), ic (efficacité de l'intercooler), bov (0 aucun, 1 recirculation, 2 à l'air libre),
     snd (couleur du son : intake, ex, mute). */
const o = (n, p, fx = {}, d = '') => ({ n, p, fx, d });

/* carburants : stoech (rapport air/carburant stœchiométrique), lhv (J/kg), ron (octane), cool (K de refroidissement de la charge) */
export const FUELS = {
  sp95: { stoich: 14.7, lhv: 43.5e6, ron: 95, cool: 6 },
  sp98: { stoich: 14.7, lhv: 43.4e6, ron: 98, cool: 6 },
  c102: { stoich: 14.6, lhv: 43.0e6, ron: 102, cool: 8 },
  e85: { stoich: 9.8, lhv: 29.7e6, ron: 106, cool: 26 },
  gaz: { stoich: 14.5, lhv: 42.6e6, ron: 0, cool: 0 },
};

export const GROUPS = [
  ['air', 'Admission d’air'], ['carb', 'Carburant et injection'], ['allum', 'Allumage'], ['haut', 'Distribution et culasse'],
  ['bas', 'Bas moteur'], ['trans', 'Transmission'], ['refr', 'Refroidissement'], ['ech', 'Échappement'], ['son', 'Bruit et pétarades'], ['sur', 'Suralimentation'], ['ecu', 'Calculateur'],
];

/* only : 'essence' | 'diesel' ; turbo : n'existe que si le moteur est suralimenté */
export const SLOTS = [
  { id: 'filtre', g: 'air', name: 'Filtre à air', only: null, opts: [
    o('Papier d’origine', 0), o('Cône sport', 90, { intF: 1.06, ve: 0.004, snd: { intake: 1.4 } }, 'Moins de restriction, plus de sifflement.'),
    o('Boîte à air carbone', 260, { intF: 1.12, ve: 0.008, snd: { intake: 1.8 } }, 'Air froid, admission bruyante.')] },
  { id: 'papillon', g: 'air', name: 'Papillon des gaz', only: 'essence', opts: [
    o('Corps unique d’origine', 0), o('Gros corps de papillon', 220, { intF: 1.08, resp: 0.15 }),
    o('Papillons individuels', 900, { intF: 1.16, ve: 0.012, resp: 0.35, snd: { intake: 2.2 } }, 'Un papillon par cylindre : réponse nette, aspiration rauque.')] },
  { id: 'collAdm', g: 'air', name: 'Collecteur d’admission', only: null, opts: [
    o('D’origine', 0), o('Conduits longs', 300, { r0: 0.9, ve: 0.02 }, 'Du couple plus bas, un pic plus tôt.'),
    o('Conduits courts', 420, { r0: 1.1, ve: 0.012 }, 'Un pic plus haut, moins de couple en bas.'),
    o('Trompettes variables', 1100, { r0: 1.04, ve: 0.03 }, 'Longueur adaptée au régime.')] },

  { id: 'systeme', g: 'carb', name: 'Système d’alimentation', only: 'essence', opts: [
    o('Carburateur', 0, {}, 'Richesse subie, aucun réglage de cartographie.'),
    o('Injection indirecte', 700, { inj: 1 }, 'Un injecteur par cylindre, cartographie réglable.'),
    o('Injection directe', 2200, { ron: 3, ve: 0.012 }, 'Injecte dans le cylindre : charge plus fraîche, moins de cliquetis.')] },
  { id: 'rampe', g: 'carb', name: 'Rampe d’injection', only: 'diesel', opts: [
    o('Rampe 1 600 bar', 0), o('Rampe 2 000 bar', 700, { eta: 0.015, smoke: -0.05 }, 'Meilleure pulvérisation : moins de fumée.'),
    o('Piézo 2 500 bar', 2100, { eta: 0.03, smoke: -0.1 }, 'Injections multiples, combustion plus propre.')] },
  { id: 'injecteurs', g: 'carb', name: 'Injecteurs', only: null, opts: [
    o('D’origine', 0), o('+ 40 %', 260, { inj: 1.4 }), o('+ 90 %', 620, { inj: 1.9 }), o('+ 170 %', 1300, { inj: 2.7 }), o('+ 300 %', 2600, { inj: 4 })] },
  { id: 'pompe', g: 'carb', name: 'Pompe à carburant', only: null, opts: [
    o('D’origine', 0), o('Haut débit', 240, { pump: 1.6 }), o('Double pompe course', 700, { pump: 2.6 }), o('Triple pompe', 1500, { pump: 4 })] },
  { id: 'carburant', g: 'carb', name: 'Carburant', only: null, opts: [] }, /* rempli par fuelOpts() selon le moteur */

  { id: 'bougies', g: 'allum', name: 'Bougies', only: 'essence', opts: [
    o('D’origine', 0, { plug: 1 }), o('Iridium', 120, { plug: 1.3, ron: 0.8 }), o('Course (froides)', 260, { plug: 1.6, ron: 2 })] },
  { id: 'bobines', g: 'allum', name: 'Bobines', only: 'essence', opts: [
    o('D’origine', 0, { coil: 1 }), o('Renforcées', 300, { coil: 1.8 }), o('Course', 700, { coil: 3 })] },

  { id: 'cames', g: 'haut', name: 'Arbres à cames', only: null, opts: [
    o('D’origine', 0), o('Sport', 520, { r0: 1.1, ve: 0.02, sig: -0.03, rough: 0.3, lope: 0.5 }),
    o('Course', 1100, { r0: 1.22, ve: 0.04, sig: -0.07, rough: 0.8, lope: 1 }), o('Course extrêmes', 2100, { r0: 1.34, ve: 0.05, sig: -0.1, rough: 1.3, lope: 1.6 }, 'Ralenti saccadé, tout en haut.')] },
  { id: 'ressorts', g: 'haut', name: 'Ressorts de soupapes', only: null, opts: [
    o('D’origine', 0, { spring: 1 }), o('Renforcés', 260, { spring: 1.12 }), o('Course', 600, { spring: 1.26 }), o('Pneumatiques', 1800, { spring: 1.45 })] },
  { id: 'soupapes', g: 'haut', name: 'Soupapes', only: null, opts: [
    o('Acier d’origine', 0, { valve: 1 }), o('Acier gros diamètre', 480, { valve: 1.04, ve: 0.02 }), o('Titane', 1500, { valve: 1.12, ve: 0.025 })] },
  { id: 'culasse', g: 'haut', name: 'Culasse', only: null, opts: [
    o('D’origine', 0), o('Culasse polie', 700, { ve: 0.03, r0: 1.03 }), o('Culasse portée', 1900, { ve: 0.06, r0: 1.06 }, 'Conduits retravaillés à la main.')] },
  { id: 'joint', g: 'haut', name: 'Joint de culasse', only: null, opts: [
    o('D’origine', 0, { gsk: 1 }), o('Multicouche', 200, { gsk: 1.35 }), o('Cuivre et joints toriques', 600, { gsk: 1.9 })] },
  { id: 'taux', g: 'haut', name: 'Taux de compression', only: null, opts: [
    o('D’origine', 0), o('Joint fin (+ 0,6)', 220, { cr: 0.6 }), o('Rabotage de culasse (+ 1,2)', 520, { cr: 1.2 }), o('Pistons bombés (+ 2)', 1300, { cr: 2 }),
    o('Abaissé (− 1)', 300, { cr: -1 }, 'Pour supporter la pression du turbo.'), o('Très abaissé (− 2)', 500, { cr: -2 })] },

  { id: 'pistons', g: 'bas', name: 'Pistons', only: null, opts: [
    o('Coulés d’origine', 0, { pis: 1, egt: 1 }), o('Forgés', 900, { pis: 1.5, egt: 1.12 }), o('Forgés course', 2000, { pis: 2, egt: 1.25 }), o('Forgés céramique', 4200, { pis: 2.7, egt: 1.4 })] },
  { id: 'bielles', g: 'bas', name: 'Bielles', only: null, opts: [
    o('D’origine', 0, { rod: 1 }), o('Section en H', 900, { rod: 1.45 }), o('Billette', 2300, { rod: 2 }), o('Titane', 5200, { rod: 2.6 })] },
  { id: 'vilo', g: 'bas', name: 'Vilebrequin', only: null, opts: [
    o('Fonte d’origine', 0, { crk: 1 }), o('Acier forgé', 1400, { crk: 1.5 }), o('Billette', 3600, { crk: 2.1 })] },
  { id: 'huile', g: 'bas', name: 'Pompe à huile', only: null, opts: [
    o('D’origine', 0, { oilp: 1 }), o('Haute pression', 300, { oilp: 1.35 }), o('Carter sec', 2400, { oilp: 1.7 })] },

  { id: 'boite', g: 'trans', name: 'Boîte de vitesses', only: null, opts: [
    o('Manuelle 4 rapports', 0, { gears: 4 }, 'Rapports longs, passages lents.'), o('Manuelle 5 rapports', 600, { gears: 5 }, 'Un rapport de plus, un peu plus de souplesse.'),
    o('Manuelle 6 rapports', 1500, { gears: 6 }, 'Première plus courte, dernière plus longue.'), o('Double embrayage 7 rapports', 3600, { gears: 7 }, 'Passages en 0,12 s, meilleur rendement.'),
    o('Automatique 8 rapports', 5800, { gears: 8 }, 'Étagement serré, passages rapides.'), o('Boîte 9 rapports', 8800, { gears: 9 }, 'Étagement le plus serré, départ très court, très long en haut.')] },

  { id: 'radiateur', g: 'refr', name: 'Radiateur', only: null, opts: [
    o('D’origine', 0, { ua: 1 }), o('Aluminium 2 rangs', 380, { ua: 1.4 }), o('Aluminium 3 rangs', 800, { ua: 1.9 }), o('Course', 1700, { ua: 2.6 })] },
  { id: 'ventilo', g: 'refr', name: 'Ventilateur', only: null, opts: [
    o('D’origine', 0, { fan: 1 }), o('Électrique renforcé', 180, { fan: 1.35 }), o('Double ventilateur', 520, { fan: 1.8 })] },
  { id: 'pompeEau', g: 'refr', name: 'Pompe à eau', only: null, opts: [
    o('D’origine', 0, { pumpW: 1 }), o('Haut débit', 260, { pumpW: 1.25 }), o('Électrique', 680, { pumpW: 1.5 })] },
  { id: 'radHuile', g: 'refr', name: 'Radiateur d’huile', only: null, opts: [
    o('Aucun', 0, { oilc: 0 }), o('Radiateur d’huile', 320, { oilc: 0.5 }), o('Radiateur et thermostat', 760, { oilc: 0.8 })] },

  { id: 'collEch', g: 'ech', name: 'Collecteur d’échappement', only: null, opts: [
    o('Fonte d’origine', 0, { snd: { ex: 1 } }), o('Inox 4 en 1', 420, { exF: 1.1, snd: { ex: 1.15 } }), o('Tubulaire longueurs égales', 1100, { exF: 1.2, ve: 0.012, snd: { ex: 1.35 } })] },
  { id: 'cata', g: 'ech', name: 'Catalyseur', only: null, opts: [
    o('D’origine', 0), o('Sport', 240, { exF: 1.09 }), o('Supprimé (tube droit)', 90, { exF: 1.18, snd: { ex: 1.4 } })] },
  { id: 'silencieux', g: 'ech', name: 'Silencieux', only: null, opts: [
    o('D’origine', 0, { snd: { mute: 1 } }), o('Sport', 260, { exF: 1.05, snd: { mute: 0.6 } }), o('Ligne droite', 520, { exF: 1.1, snd: { mute: 0.25 } }),
    o('Aucun', 60, { exF: 1.14, snd: { mute: 0 } }, 'Retirez le silencieux pour l’entendre.')] },

  { id: 'popbang', g: 'son', name: 'Pétarades (pop & bang)', only: null, opts: [
    o('Aucune', 0, { pop: 0 }, 'Échappement silencieux à la décélération.'),
    o('Pétarades légères', 240, { pop: 1 }, 'Quelques claquements pied levé.'),
    o('Pop & bang sport', 900, { pop: 2 }, 'Claquements nets, rafales à chaque passage de rapport. Calculateur reprogrammé requis.'),
    o('Burble agressif', 2100, { pop: 3 }, 'Rafales continues pied levé, mitraillette au limiteur, flammes. Calculateur reprogrammé requis.'),
    o('Anti-lag, tirs et flammes', 4800, { pop: 4 }, 'Tirs violents, flammes de plusieurs dizaines de centimètres, turbo maintenu en pression : il en souffre. Calculateur reprogrammé requis.')] },
  { id: 'embout', g: 'son', name: 'Sortie d’échappement', only: null, opts: [
    o('D’origine', 0, {}), o('Double sortie chromée', 150, { snd: { ex: 1.1 } }), o('Grande sortie', 320, { snd: { ex: 1.25 } }, 'Voix plus grave et plus ample.'), o('Sortie droite nue', 480, { snd: { ex: 1.45 } }, 'Le plus rauque.')] },

  { id: 'suralim', g: 'sur', name: 'Suralimentation', only: null, opts: [
    o('Atmosphérique', 0), o('Turbo simple', 2400), o('Gros turbo', 4200), o('Twin turbo', 5200), o('Turbo compound', 7400), o('Compresseur volumétrique', 3600), o('Quadriturbo', 9800)] },
  { id: 'bov', g: 'sur', name: 'Soupape de décharge', only: null, turbo: true, opts: [
    o('Recirculation d’origine', 0, { bov: 1 }), o('À l’air libre', 180, { bov: 2 }, 'Le souffle bien connu.'), o('Aucune', 0, { bov: 0 })] },
  { id: 'inter', g: 'sur', name: 'Intercooler', only: null, turbo: true, opts: [
    o('Aucun', 0, { ic: 0 }), o('Air-air', 700, { ic: 0.6 }), o('Grand air-air', 1400, { ic: 0.75 }), o('Eau-air', 2800, { ic: 0.88 })] },

  { id: 'ecu', g: 'ecu', name: 'Calculateur', only: null, opts: [
    o('D’origine (verrouillé)', 0, { level: 0 }, 'Cartes fixes, limiteur d’origine.'),
    o('Reprogrammé', 900, { level: 1 }, 'Cartes d’avance et de richesse, limiteur, pression de turbo.'),
    o('Course', 2400, { level: 2 }, 'Cartes fines, anti-cliquetis coupable, coupure d’allumage et flammes.')] },
];
export const SLOT = Object.fromEntries(SLOTS.map((s) => [s.id, s]));

/* turbos : régimes d'entrée en pression (fraction de la zone rouge d'origine), pression maxi (bar), temps de réponse (s), débit relatif au débit atmosphérique à la zone rouge */
export const SURALIM = [
  null,
  { n: 'turbo', max: 1.2, rs: 0.3, rf: 0.55, lag: 0.6, flow: 1.5, turbos: 1 },
  { n: 'turbo', max: 2.0, rs: 0.48, rf: 0.78, lag: 1.3, flow: 2.8, turbos: 1 },
  { n: 'turbo', max: 1.7, rs: 0.32, rf: 0.6, lag: 0.8, flow: 2.4, turbos: 2 },
  { n: 'compound', max: 3.5, rs: 0.3, rf: 0.6, lag: 1.0, flow: 4.0, turbos: 2 },
  { n: 'sc', max: 1.0, rs: 0, rf: 0, lag: 0.08, flow: 2.0, turbos: 0 },
  { n: 'turbo', max: 2.6, rs: 0.32, rf: 0.6, lag: 0.9, flow: 7, turbos: 4 },
];

/* carburants proposés selon le moteur */
const FUEL_OPTS = {
  essence: [['sp95', 'SP95', 0], ['sp98', 'SP98', 150], ['c102', 'Course 102', 420], ['e85', 'Éthanol E85', 520]],
  diesel: [['gaz', 'Gazole', 0], ['gaz', 'Gazole premium', 120, { eta: 0.012 }], ['gaz', 'Gazole additivé', 360, { eta: 0.025 }]],
};
export function fuelOpts(kind) {
  return FUEL_OPTS[kind].map(([f, n, p, extra]) => o(n, p, { fuel: f, ...(extra || {}) }));
}
/* options effectives d'un emplacement pour un moteur (liste filtrée par type, carburants ajoutés) */
export function slotOpts(slot, E) {
  if (slot.id === 'carburant') return fuelOpts(E.kind);
  return slot.opts;
}
/* l'emplacement existe-t-il sur ce moteur ? */
export function slotFor(slot, E, sur) {
  if (slot.only && slot.only !== E.kind) return false;
  if (slot.turbo && !(sur > 0)) return false;
  if (slot.id === 'systeme') return true;
  return true;
}

/* boîtes : première, dernière (rapports géométriques entre les deux), rendement de la transmission, durée d'un passage (s) */
export const GEARBOX = [
  { n: 4, g1: 3.55, gt: 0.85, eff: 0.88, shift: 0.34 }, { n: 5, g1: 3.62, gt: 0.78, eff: 0.89, shift: 0.3 }, { n: 6, g1: 3.75, gt: 0.7, eff: 0.9, shift: 0.26 },
  { n: 7, g1: 3.9, gt: 0.64, eff: 0.93, shift: 0.12 }, { n: 8, g1: 4.1, gt: 0.6, eff: 0.94, shift: 0.1 }, { n: 9, g1: 4.3, gt: 0.56, eff: 0.95, shift: 0.08 },
];
export const gearRatio = (box, i) => box.g1 * Math.pow(box.gt / box.g1, (i - 1) / (box.n - 1));
