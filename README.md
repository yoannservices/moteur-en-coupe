# Moteur en coupe

Version : 1.0.0 (2026-12-25)

Jeu web 3D (2026-12-15). Sur un banc de mesure, un moteur coupé en deux tourne en direct : pistons, bielles, vilebrequin, soupapes, arbres à cames, courroie, turbos, radiateur et ventilateur sont animés, avec la combustion visible, l'injection, l'étincelle et la braise des gaz d'échappement. Chaque moteur a **34 emplacements de pièces** (injection, carburant, radiateur, turbo…) à améliorer et à régler, puis on lance une **mesure pleine charge** (courbe de puissance et de couple). Les primes paient les pièces et les moteurs suivants. Pousse un réglage trop loin : ça claque, ça chauffe, une bielle perce le bloc.

Inspiré de « Advanced Engine Simulator » (Roblox) : vue en coupe, emplacements de pièces, banc, cartes de calculateur. Tout le reste (DA, modèles, simulation, sons) est fait ici, sans fichier audio ni modèle importé.

Ouvrir avec le serveur du site : `npx --yes http-server . -p 5180 -c-1` depuis `public\web\`, puis http://localhost:5180/loisirs/moteur-en-coupe/.

## Contenu

- **Onze moteurs**, débloqués l'un après l'autre : L3 1,0 (carburateur, départ gratuit), L4 1,6, boxer 2,0 turbo, diesel 2,0, V6 3,5, L6 3,0 biturbo, V8 5,0, diesel 5,8 compound, V10 5,2, V12 6,5 et **W16 8,0 quadriturbo** (quatre bancs de quatre cylindres, quatre turbos, 2 000 ch). Les puissances et couples d'origine ont été relevés de 25 % le 2026-12-16. Un moteur s'ouvre quand le précédent a atteint son **objectif de puissance** ; il s'achète ensuite avec l'argent des mesures.
- **34 emplacements** par moteur, en 11 familles : admission (filtre, papillon, collecteur), carburant (système, rampe diesel, injecteurs, pompe, carburant), allumage (bougies, bobines), distribution et culasse (cames, ressorts, soupapes, culasse, joint, taux de compression), bas moteur (pistons, bielles, vilebrequin, pompe à huile), transmission (boîte de 4 à 9 rapports), refroidissement (radiateur, ventilateur, pompe à eau, radiateur d'huile), échappement (collecteur, catalyseur, silencieux), bruit (pétarades pop & bang, sortie d'échappement), suralimentation (turbo simple, gros turbo, biturbo, compound, compresseur ; soupape de décharge, intercooler), calculateur.
- **Réglages** : pression de turbo, pression de carburant, thermostat, limiteur de régime, carte d'avance et carte de richesse (8 points, à la souris), anti-cliquetis, coupure d'allumage et flammes. Chaque option affiche le gain ou la perte de puissance estimé avant l'achat.
- **Compteur de vitesse** : cadran à aiguille (vitesse en km/h, rapport engagé sur le nombre de rapports de la boîte). Le moteur entraîne une voiture simulée (masse, traînée, roulement) par un embrayage à glissement ; la boîte passe de 4 rapports (origine) à 9 : première plus courte, dernier rapport plus long, passages plus rapides (0,34 s à 0,08 s), meilleur rendement. Pendant un passage, l'embrayage s'ouvre et le régime rejoint celui de la roue (il chute à la montée, coup d'accélérateur au rétrogradage). **Frein (S)** : jusqu'à 1 g, vitesse et régime baissent, la boîte automatique rétrograde plus tôt. Boîte automatique par défaut (case « Auto »), rapports à la main avec **E** (monter), **A** (descendre) ou les boutons − / +.
- **Revenu continu** : tant que le moteur entraîne la voiture, il rapporte des euros par seconde, qui montent avec la vitesse, la puissance du moment et la **proximité de la casse** (contrainte des pièces, température de l'eau et de l'huile, cliquetis : jusqu'à ×4,5). Affiché sous le nom du moteur.
- **Pétarades (pop & bang)** (refaites le 2026-12-16) : 5 niveaux (aucune, légères, sport, burble agressif, anti-lag). Elles dépendent de la **chaleur du collecteur** (`exHeat`, monte vite, redescend en ~3 s) : rafale au lever de pied après une charge, crépitement en frein moteur seulement tant que c'est chaud et à haut régime (jamais près du ralenti ni à froid), 1 à 4 coups étalés sur la durée d'une **montée de rapport** sous charge (coupure d'allumage), claquements au **rétrogradage**, burble en charge partielle (niveau 3+), mitraillette au limiteur, flammes et éclairage à la sortie, collecteur qui rougit. L'anti-lag garde le turbo en pression pied levé et le fatigue. Calculateur d'origine : seul le niveau « légères » passe. Intensité réglable, flammes facultatives, bouton « Essayer une rafale » (marche moteur coupé).
- **Mode test** : Réglages > « Mode test : tout gratuit, tous les moteurs ouverts » (sauvegardé). Pièces, moteurs et réparations coûtent 0 € ; le revenu continue de tomber.
- **Argent** (×10 le 2026-12-16) : revenu continu 9 × pf €/s au maximum nominal, prime de mesure 10 fois plus grosse.
- **Mesure** : montée de 20 % de la zone rouge au limiteur en 12 s, courbes ch et N·m (courbe d'origine en pointillés), contraintes maximales de chaque pièce, températures, prime. Les contraintes (bielles, pistons, vilebrequin, joint, soupapes, turbo, paliers) s'affichent aussi en direct.
- **Pannes** : bielle projetée, piston percé, vilebrequin cassé, joint claqué, soupapes tordues, turbo éclaté, coussinets serrés, serrage par la chaleur. Réparation payante (plafonnée à l'argent dont tu disposes, pour ne jamais bloquer la partie).
- **Sons synthétisés** (voir la fiche technique) : régime, cylindres, échappement, turbo, soufflage, cliquetis, ratés, pétarades.
- Sauvegarde automatique, pause, réglages (qualité d'image, volume), écran des commandes.
- Pas fait : classements en ligne, revenus hors connexion (ils demandent un serveur), moteurs rotatifs et électriques (autre format de cycle).

## Touches (AZERTY, `event.code`)

| Action | Touche |
|---|---|
| Démarrer, couper | Espace |
| Accélérateur | Z (maintenir) ou curseur |
| Frein | S (maintenir) ; décélération jusqu'à 1 g, la boîte automatique rétrograde |
| Mesure pleine charge | Entrée |
| Rapport supérieur, inférieur | E / A (codes `KeyE` / `KeyQ`) ; quitte la boîte automatique |
| Vues | C |
| Caméra | glisser, molette |
| Régler une pièce | clic sur la pièce ou dans la colonne de gauche |
| Pause | Échap ou Tab |

## Arborescence

```
index.html  style.css  README.md  CLAUDE.md  test/logic.mjs  test/fit.mjs  test/view.html
src/main.js              scène, caméra, boucle, banc, clic sur les pièces, audio, pause
src/data/engines.js      les onze moteurs (géométrie, cylindres et angles d'allumage, fiche, prix)
src/data/parts.js        34 emplacements et leurs options (effets), carburants, turbos
src/logic/sim.js         simulation (air, carburant, couple, chaleur, contraintes, pannes), banc, prix, réglages
src/core/save.js         sauvegarde point-de-rupture.v1, économie (achats, prime, déblocage, réparation)
src/models/kit.js        matières, primitives, fusion des maillages par matière et par pièce
src/models/engine3d.js   bloc, culasse, pistons, bielles, vilebrequin, soupapes, cames, flammes, animation
src/models/systems.js    admission, échappement, turbos, radiateur, huile, courroie, volant, frein, fumées
src/audio/sound.js       son moteur synthétisé
src/ui/ui.js             titre, hangar, banc (systèmes, pièces, cartes), fiche de mesure, panne, pause
```

`src/logic` et `src/data` n'importent jamais `three`.

## Tester

- `node test/logic.mjs` (64 tests), à relancer après toute modification de `src/logic` ou `src/data`. Il vérifie : ordre d'allumage régulier des onze moteurs, calibrage sur la fiche (puissance ±4 %, couple ±8 %), état d'origine sans panne ni cliquetis ni surchauffe, un ensemble de pièces qui atteint l'objectif de chaque moteur, les conséquences (turbo sur un moteur d'origine, limiteur trop haut, injecteurs trop petits, E85, refroidissement), les prix, la sauvegarde corrompue, une panne puis sa réparation.
- `node test/fit.mjs [id]` : recherche les paramètres de courbe (`sig`, `r0`, `b0`) d'un moteur pour qu'il retombe sur sa fiche. À relancer si on change un moteur ou le modèle d'air.
- `test/view.html?e=l6&freeze&th=2.2&d=2.2&az=24&el=13` : vue seule d'un moteur, sans interface, pour régler les modèles 3D.
- Dans la console du navigateur : `__pb.bench` (banc), `__pb.grant('v8')` (donne un moteur), `__pb.sim(secondes, accélérateur)` (fait avancer la simulation sans dépendre des images/s).
- Vérifié le 2026-12-15 en Chrome (panneau Aperçu) : titre, banc, fiche d'une pièce, mesure complète avec fiche de résultat et prime, panne puis réparation, hangar, pause (`ui-menu-open` vrai seulement en pause, `.hk-card…` à `null`), qualité Bas, construction des onze moteurs sans erreur (115 à 310 maillages, 27 à 52 ms), aucune erreur en console.
- **Pas vérifié** : le son à l'oreille ; les images/s sur la Radeon R7 M460 (le panneau Aperçu tourne à 2 images/s) : à mesurer avec `node .claude/fps-bench.mjs moteur-en-coupe bas,moyen,haut` ; la conduite au clavier réel ; la manette ; l'affichage sur mobile ; l'équilibre de l'économie sur une longue partie.

## Fiche technique

- **Menus (2026-12-22)** : pause = Continuer, Recommencer (deux clics, moteur remis d’origine, pièces achetées gardées), Réglages, Écran titre. Titre = Jouer, Réglages, Quitter (retour à l'index du site, `data-quit` ou `window.quitterJeu()`). Règle commune : `Loisirs\prive\REGLES-WEB.md`, « Menus ».
- **Objets de décor** (2026-12-22) : kit commun `assets/props-kit.js`, plus de cube nu : `box()` de `models/kit.js` casse les arêtes de toutes les pièces.

### Modèle de simulation (`src/logic/sim.js`)

1. **Air** : `ṁ = ρ · V · VE(tr/min) · N / 120`. VE en cloche autour de `r0`, largeur `sig`, plancher de 38 % ; les pièces décalent `r0` et ajoutent du VE. `ρ` vient de la pression absolue (suralimentation, papillon) et de la température de charge (intercooler, chaleur du moteur, refroidissement par évaporation du carburant). Les débits maximaux de l'admission et de l'échappement sont calibrés sur l'état d'origine et se lissent (minimum doux).
2. **Suralimentation** : pression visée × montée en régime (`rs`, `rf` de la table `SURALIM`) × accélérateur, plafonnée par le débit du turbo (`PR = débit turbo / débit atmosphérique − 1`) ; la pression réelle suit avec un temps de réponse. Le compresseur volumétrique est proportionnel au régime et coûte son travail de compression.
3. **Carburant** : richesse lue dans la carte (AFR affiché en équivalent essence, converti pour l'E85), ou imposée par le carburateur. Le débit demandé est comparé à celui des injecteurs (pression de carburant en racine carrée) et de la pompe : au-delà, le mélange s'appauvrit. Diesel : pas de papillon, le carburant suit l'accélérateur.
4. **Couple** : `η = η0 · k · η(compression) · f(richesse) · f(avance) · (1 − ratés)…` ; `T = η · ṁcarb · PCI / ω − frottements − pompage − compresseur − accessoires`. `k` est calibré pour que la puissance d'origine tombe sur la fiche à `rpmP`.
5. **Cliquetis** : indice d'octane requis (taux de compression effectif, température de charge, avance, richesse, régime bas) moins l'indice du carburant. L'anti-cliquetis retarde l'allumage (jusqu'à 10°) ; sans lui, le cliquetis use les pistons.
6. **Contraintes** (1 = limite de la pièce) : bielles, pistons (mécanique ou thermique), vilebrequin, joint, soupapes (flottement), turbo (survitesse ou gaz trop chauds), paliers (huile chaude). Chaque dépassement use la pièce : `dégât += (contrainte − 1) · k · dt` ; à 1, panne. Une résistance d'origine vaut 1,32 pour une contrainte maximale d'origine d'environ 0,8-0,9.
7. **Thermique** : chaleur au liquide ≈ 26 % de la puissance du carburant ; radiateur calibré pour tenir 108 °C à plein régime d'origine ; ventilateur par hystérésis ; thermostat réglable (plus froid : moins de cliquetis, plus de frottements) ; au-delà de 112 °C la puissance chute, à 122 °C le joint souffre, à 140 °C le moteur serre.

### Données et prix

- Chaque moteur : `bore, stroke, rod, pitch, cr, ve, sig, r0, rpmT/rpmP/hp/nm` (fiche), `idle, redline, sur` (turbo d'origine), `b0` (pression d'origine), `fuel` (carburant d'origine), `price, pf` (facteur de prix des pièces), `goal` (objectif de déblocage), `cyl: [{ b: banc, x: rang, f: angle d'explosion sur 720° }]`.
- Prix d'une pièce = prix de base × `pf` du moteur. Prime d'une mesure = `pf × (450 + 140 × gain)` ; le gain est compté au-dessus de la puissance d'origine et du record.
- Sauvegarde `point-de-rupture.v1` : `{ money, owned, eng: { [id]: { tune, own: { emplacement: [options possédées] }, best, runs } }, cur, opt, totalRuns }`, relue par `clean()`.

### Modèles 3D

- Chaque banc est un groupe tourné de l'angle du banc ; il est **coupé dans le plan de son axe de cylindres et de l'axe du vilebrequin**, côté spectateur ôté. Les surfaces sectionnées sont des formes planes avec trous (bloc, culasse, jupe de piston, carter d'huile) en « bleu de revenu » ; derrière, les corps sont des extrusions sombres, avec des demi-chemises. Les flèches de sens de coupe sont choisies pour que la coupe regarde la caméra (boxer : ouverte vers le haut).
- Animé : pistons (bielle-manivelle exacte), vilebrequin à un maneton par groupe de cylindres, soupapes et ressorts (levée calculée sur la même fonction que le profil des lobes), arbres à cames à demi-vitesse, courroie ou chaîne (dents instanciées), turbos (roues dans des volutes en verre), compresseur à lobes, ventilateurs, pompe à eau, volant, papillons, flammes (couleur selon richesse, cliquetis, diesel), jets d'injection, étincelle à l'avance réglée, braise du collecteur selon les gaz, couleur du liquide selon la température.
- Les maillages fixes sont fusionnés par matière et par pièce (`Batch`) : 115 à 310 maillages selon le moteur. `userData.noLod = true` sur toutes les matières.
- La vitesse de rotation affichée n'est pas le régime réel (0,5 à 4 tours/s) : un régime réel de 8 000 tr/min donnerait un effet stroboscopique.
- Clic ou survol d'une pièce : `userData.slot` sur chaque maillage (`SLOT[id]`), surbrillance par matière clonée.

### Son (`src/audio/sound.js`)

- Un tampon stéréo de 4 cycles de 720° est écrit à 1 200 tr/min : une impulsion d'échappement par explosion, aux angles réels, bouclée et lue à la vitesse `régime / 1 200`. Le timbre vient des données : cylindrée unitaire, nombre de cylindres, banc (gauche/droite, retard du collecteur), turbos (impulsions étalées), diesel (claquement de combustion), cames (clapotis).
- Couches : admission, mécanique, ventilateur, démarreur, sifflement du turbo, souffle, plainte du compresseur, cliquetis (tic par tour), ratés (creux de volume au hasard), soupape de décharge (recirculation ou à l'air libre), pétarades à la coupure d'allumage, casse.
- Silencieux, catalyseur et collecteur règlent la résonance, la saturation et le passe-bas : retirer le silencieux se voit à l'oreille.

### Caméra et interface

- OrbitControls amorti ; le moteur est décalé (`setViewOffset`) pour rester entre la colonne des systèmes (250 px) et la fiche de droite. `C` enchaîne six vues ; choisir un emplacement recadre sur ses pièces.
- DA « salle de mesure de nuit » : graphite, acier bleui `#7db1d8` (seul accent), un orange d'alerte réservé aux mesures hors limite. Barlow Semi Condensed et Overpass Mono, texte de 14 px minimum. HUD réduit à : régime, ch, N·m, pression, AFR, eau, huile, cliquetis, contraintes.
- Menu « Projets » du site : visible seulement dans la pause (`window.__pauseOpen()`).

### Qualité graphique

`perf.js` branché, `data-lod="1"`. Réglages par `Q` / `save()` / `gamesettings` de `assets/quality.js`. Aucune pièce de l'habillage commun du site.

## État

- 2026-12-15 : jeu complet. Inscrit dans `assets/site.js` et `index.html`, couverture dans `assets/covers/`.
- 2026-12-16 : terminé, publié sur `yoannservices/moteur-en-coupe`, statut « Terminé ».
- 2026-12-22 : turbos plus résistants (marge de pression 1,18 et gaz 1 150 °C, multipliées par la robustesse `rob` du moteur). W16 : quadriturbo jusqu'à 2,6 bar (curseur 3,12), insensible au cliquetis (`knockDmg: 0`) et refroidissement renforcé (`coolX: 2.2`) ; rien ne casse à 3 bar.
- Laissé de côté : manette, moteurs rotatifs et électriques, classements, objectifs quotidiens.
