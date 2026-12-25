/* Interface : écran titre, garage des moteurs, banc de réglage (systèmes, pièces, cartographie), mesure, fiche de résultat, panne, pause, réglages.
   DA « salle de mesure de nuit » : graphite, acier bleui (un seul accent), Barlow Semi Condensed et Overpass Mono. Aucune pièce de l'habillage commun du site. */
import { ROSTER } from '../data/engines.js';
import { SLOTS, GROUPS, SLOT, SURALIM, slotOpts, slotFor } from '../data/parts.js';
import { BINS, curve, peaks, afrBounds, bmaxOf, repairCost, FAIL, defaultTune, vmaxKmh } from '../logic/sim.js';
import { save, engineState, priceOf } from '../core/save.js';

const $ = (s, r = document) => r.querySelector(s);
const fmt = (n) => Math.round(n).toLocaleString('fr-FR');
const eur = (n) => fmt(n) + ' €';
export const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class UI {
  constructor(h) {
    this.h = h; this.screen = $('#screen'); this.hud = $('#hud'); this.slot = null; this.open = null;
    this.hud.innerHTML = `
      <div id="top"><div class="who"><b id="eName"></b><span id="eMoney"></span><span id="eRate"></span></div>
        <div class="nav"><button data-a="garage">Moteurs</button><button data-a="view" title="C">Vue</button><button data-a="pause" title="Échap">Pause</button></div></div>
      <div id="gauges"><div class="g big"><span id="gRpm">0</span><i>tr/min</i></div><div class="g"><span id="gHp">0</span><i>ch</i></div><div class="g"><span id="gNm">0</span><i>N·m</i></div>
        <div class="g sur"><span id="gBoost">0,00</span><i>bar</i></div><div class="g"><span id="gAfr">–</span><i>AFR</i></div><div class="g"><span id="gTc">–</span><i>eau °C</i></div><div class="g"><span id="gTo">–</span><i>huile °C</i></div>
        <div class="g"><span id="gKn">–</span><i>cliquet.</i></div></div>
      <div id="stress"></div>
      <nav id="sys"></nav>
      <aside id="part" hidden></aside>
      <canvas id="speedo" width="380" height="380" aria-label="Compteur de vitesse"></canvas>
      <div id="dyno"><button class="main" data-a="start" id="bStart">Démarrer</button><button data-a="pull" id="bPull">Lancer la mesure</button>
        <div class="gear"><button data-a="gdn" title="A" aria-label="Rapport inférieur">−</button><b id="gearV">N</b><button data-a="gup" title="E" aria-label="Rapport supérieur">+</button><label class="auto"><input type="checkbox" id="auto" data-i="auto" checked><span>Auto</span></label></div>
        <label class="thr"><span>Accélérateur</span><input type="range" id="thr" min="0" max="100" value="0" aria-label="Accélérateur"><b id="thrV">0 %</b></label></div>
      <div id="toast" hidden></div>
      <section id="result" hidden></section>`;
    this.hud.addEventListener('click', (e) => this.click(e)); this.screen.addEventListener('click', (e) => this.click(e));
    this.hud.addEventListener('input', (e) => this.input(e)); this.screen.addEventListener('input', (e) => this.input(e));
    this.hud.addEventListener('change', (e) => this.input(e)); this.screen.addEventListener('change', (e) => this.input(e));
  }
  E() { return this.h.E(); }
  tune() { return this.h.tune(); }
  click(e) {
    const t = e.target.closest('[data-a]'); if (!t) return; const a = t.dataset.a, d = t.dataset;
    const f = this.h[a]; if (typeof f === 'function') f.call(this.h, d, t);
  }
  input(e) {
    const t = e.target; if (!t.dataset?.i) return; this.h.input(t.dataset.i, t.type === 'checkbox' ? t.checked : t.type === 'range' || t.type === 'number' ? +t.value : t.value, t);
  }
  toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(this._t); this._t = setTimeout(() => { t.hidden = true; }, ms); }

  /* ---------- écrans plein cadre ---------- */
  show(name, html) {
    const s = this.screen; s.className = 'on s-' + name; s.innerHTML = html; document.documentElement.classList.toggle('in-menu', true); this.hud.hidden = true; this.name = name;
  }
  hide() { this.screen.className = ''; this.screen.innerHTML = ''; this.hud.hidden = false; this.name = null; }
  title() {
    this.show('title', `<div class="plate"><p class="kicker">Préparation moteur</p><h1>Point de<br>Rupture</h1>
      <p class="lede">Onze moteurs, trente-quatre pièces par moteur, un banc de mesure. Pousse chaque réglage un cran trop loin, entends-le claquer, puis trouve la limite.</p>
      <div class="actions"><button class="main" data-a="play">Jouer</button><button data-a="settings">Réglages</button><button data-quit>Quitter</button></div><div class="menu-liens"><button class="menu-lien" data-a="keys">Commandes</button></div>
      <p class="foot">${save.totalRuns ? `${fmt(save.totalRuns)} mesure${save.totalRuns > 1 ? 's' : ''} · ${eur(save.money)}` : 'Aucun moteur n’a encore cassé.'}</p></div>`);
  }
  keys() {
    this.show('keys', `<div class="sheet"><p class="kicker">Commandes</p><h2>Au banc</h2>
      <dl class="keys"><dt>Espace</dt><dd>Démarrer ou couper le moteur</dd><dt>Z</dt><dd>Accélérateur (maintenir)</dd><dt>S</dt><dd>Freiner : la vitesse et le régime descendent, la boîte rétrograde</dd><dt>Entrée</dt><dd>Lancer la mesure pleine charge</dd>
      <dt>Glisser, molette</dt><dd>Tourner autour du moteur, zoom</dd><dt>Clic sur une pièce</dt><dd>Ouvre son réglage</dd><dt>C</dt><dd>Changer de vue</dd><dt>Échap, Tab</dt><dd>Pause</dd></dl>
      <div class="actions"><button class="main" data-a="back">Retour</button></div></div>`);
  }
  settings(fromPause) {
    const m = this.h.quality();
    this.show('settings', `<div class="sheet"><p class="kicker">Réglages</p><h2>Image et son</h2>
      <label class="row"><span>Volume</span><input type="range" min="0" max="100" value="${Math.round(save.opt.vol * 100)}" data-i="vol"></label>
      <label class="row"><span>Qualité d’image</span><select data-i="quality">${['auto', 'haut', 'moyen', 'bas'].map((q) => `<option value="${q}"${q === m ? ' selected' : ''}>${q[0].toUpperCase() + q.slice(1)}</option>`).join('')}</select></label>
      <label class="row"><span>Rotation lente du moteur à l’arrêt</span><input type="checkbox" data-i="rot"${save.opt.rot ? ' checked' : ''}></label>
      <label class="row"><span>Mode test : tout gratuit, tous les moteurs ouverts</span><input type="checkbox" data-i="free"${save.opt.free ? ' checked' : ''}></label>
      <div class="actions"><button class="main" data-a="back">Retour</button><button class="ghost" data-a="wipe">Effacer la sauvegarde</button></div></div>`);
  }
  pauseMenu(sure = false) {
    this.sure = sure;
    this.show('pause', `<div class="sheet small"><p class="kicker">Pause</p><h2>En attente</h2>
      <div class="actions col"><button class="main" data-a="back">Continuer</button><button data-a="origine">${sure ? 'Remettre d’origine ?' : 'Recommencer'}</button><button data-a="settings2">Réglages</button><button data-a="toTitle">Écran titre</button></div><div class="menu-liens"><button class="menu-lien" data-a="keys2">Commandes</button></div></div>`);
  }
  garage() {
    const cards = ROSTER.map((E) => {
      const st = engineState(E.id), best = save.eng[E.id]?.best.hp || 0, cur = save.cur === E.id;
      let act;
      if (st.owned) act = cur ? '<span class="tag">Sur le banc</span>' : `<button class="main" data-a="pick" data-id="${E.id}">Monter sur le banc</button>`;
      else if (st.open) act = `<button class="${save.money >= st.price ? 'main' : ''}" data-a="buy" data-id="${E.id}"${save.money >= st.price ? '' : ' disabled'}>${st.price ? 'Acheter · ' + eur(st.price) : 'Prendre (gratuit)'}</button>`;
      else act = `<span class="lock">Atteindre ${fmt(st.need.goal)} ch avec ${ROSTER.find((r) => r.id === st.need.id).short} (${fmt(st.need.hp)})</span>`;
      return `<article class="card${st.owned ? '' : ' off'}${cur ? ' cur' : ''}"><p class="kicker">${E.kind === 'diesel' ? 'Diesel' : 'Essence'}${E.sur ? ' · turbo' : ''}</p><h3>${esc(E.name)}</h3><p class="b">${esc(E.blurb)}</p>
        <dl><dt>Puissance</dt><dd>${E.hp} ch</dd><dt>Couple</dt><dd>${E.nm} N·m</dd><dt>Régime maxi</dt><dd>${fmt(E.redline)}</dd><dt>Objectif</dt><dd>${E.goal} ch</dd>${st.owned ? `<dt>Record</dt><dd>${best ? Math.round(best) + ' ch' : '–'}</dd>` : ''}</dl>${act}</article>`;
    }).join('');
    this.show('garage', `<div class="gwrap"><p class="kicker">Moteurs · ${eur(save.money)}</p><h2>Le hangar</h2><div class="cards">${cards}</div><div class="actions"><button class="main" data-a="back">Retour au banc</button></div></div>`);
  }
  wipeConfirm() {
    this.show('settings', `<div class="sheet small"><p class="kicker">Sauvegarde</p><h2>Tout effacer ?</h2><p class="hint">Argent, moteurs, pièces et records seront perdus. Aucun retour possible.</p>
      <div class="actions"><button class="main" data-a="wipeOk">Effacer</button><button data-a="settings">Annuler</button></div></div>`);
  }
  fail(f, cost, money) {
    this.show('fail', `<div class="sheet"><p class="kicker">Panne · ${esc(this.E().short)}</p><h2>${esc(f.name)}</h2><p class="hint">${esc(f.why)}</p>
      <p class="hint">Remise en état : <b>${save.opt.free ? 'gratuite (mode test)' : eur(cost)}</b>${!save.opt.free && cost > money ? ' (tu n’as que ' + eur(money) + ' : la différence est offerte)' : ''}.</p>
      <div class="actions"><button class="main" data-a="repair">Réparer</button></div></div>`);
  }

  /* ---------- systèmes (colonne gauche) ---------- */
  refreshSys() {
    const E = this.h.E(), t = this.h.tune(), sur = t.parts.suralim;
    const by = {}; for (const s of SLOTS) if (slotFor(s, E, sur)) (by[s.g] ||= []).push(s);
    $('#sys').innerHTML = GROUPS.map(([g, name]) => (by[g] ? `<h4>${name}</h4>` + by[g].map((s) => {
      const opts = slotOpts(s, E), idx = t.parts[s.id], mod = idx !== (s.id === 'systeme' ? (E.carb ? 0 : 1) : s.id === 'suralim' ? E.sur : s.id === 'inter' ? (E.sur ? 1 : 0) : s.id === 'bov' ? 1 : s.id === 'carburant' ? (E.fuel || 0) : 0);
      return `<button class="slot${this.slot === s.id ? ' on' : ''}" data-a="slot" data-id="${s.id}"><span>${s.name}</span><em>${esc(opts[idx].n)}</em>${mod ? '<i></i>' : ''}</button>`;
    }).join('') : '')).join('');
    $('#eName').textContent = E.name; $('#eMoney').textContent = eur(save.money);
    document.body.classList.toggle('na', !sur);
  }
  /* variation de puissance si on montait cette option (état stationnaire) */
  delta(slotId, idx) {
    const E = this.h.E(), t = this.h.tune(); if (t.parts[slotId] === idx) return null;
    const a = JSON.parse(JSON.stringify(t)); a.parts[slotId] = idx; if (slotId === 'suralim') { const S = SURALIM[idx]; a.boost = S ? Math.min(t.boost || bmaxOf(E, S) * 0.5, bmaxOf(E, S)) : 0; }
    try { const b = peaks(curve(E, t, 250)).hp, c = peaks(curve(E, a, 250)).hp; return c - b; } catch { return null; }
  }
  openSlot(id) {
    this.slot = id; $('#result').hidden = true; const E = this.h.E(), t = this.h.tune(), s = SLOT[id], opts = slotOpts(s, E), own = save.eng[E.id].own[id];
    const rows = opts.map((op, i) => {
      if (id === 'systeme' && i === 0 && !E.carb) return '';
      const mine = own.includes(i), on = t.parts[id] === i, price = priceOf(E, id, i), d = this.delta(id, i);
      const dtag = d === null || Math.abs(d) < 0.5 ? '' : `<small class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '+' : '−'}${fmt(Math.abs(d))} ch</small>`;
      return `<button class="opt${on ? ' on' : ''}" data-a="opt" data-id="${id}" data-i="${i}"><b>${esc(op.n)}</b>${op.d ? `<span>${esc(op.d)}</span>` : ''}<u>${on ? 'Montée' : mine ? 'Monter' : price ? eur(price) : 'Gratuit'}</u>${dtag}</button>`;
    }).join('');
    const ctl = this.controls(id, E, t);
    const p = $('#part'); p.hidden = false; p.innerHTML = `<header><p class="kicker">${GROUPS.find((g) => g[0] === s.g)[1]}</p><h3>${s.name}</h3><button class="x" data-a="closeSlot" aria-label="Fermer">×</button></header><div class="opts">${rows}</div>${ctl}`;
    this.drawMaps(); this.refreshSys();
  }
  closeSlot() { this.slot = null; $('#part').hidden = true; this.h.highlight(null); this.refreshSys(); }
  controls(id, E, t) {
    const sl = (label, key, min, max, step, v, unit, fmtv) => `<label class="ctl"><span>${label}</span><input type="range" data-i="${key}" min="${min}" max="${max}" step="${step}" value="${v}"><b id="v-${key}">${fmtv ? fmtv(v) : v}${unit}</b></label>`;
    const out = [], S = SURALIM[t.parts.suralim], lvl = this.h.level();
    if (id === 'suralim' && S) { const bm = bmaxOf(E, S); out.push(sl('Pression de suralimentation', 'boost', 0, +(bm * 1.2).toFixed(2), 0.01, t.boost, ' bar', (v) => (+v).toFixed(2).replace('.', ','))); out.push(`<p class="hint">Maxi nominal ${bm.toFixed(2).replace('.', ',')} bar ; au-delà, le turbo souffre.</p>`); }
    if (id === 'suralim' && !S) out.push('<p class="hint">Aucune suralimentation : monte un turbo ou un compresseur pour régler la pression.</p>');
    if (id === 'injecteurs') out.push(sl('Pression de carburant', 'fuelP', -20, 40, 1, t.fuelP, ' %', (v) => (v > 0 ? '+' : '') + v));
    if (id === 'radiateur') out.push(sl('Thermostat', 'thermo', 70, 100, 1, t.thermo, ' °C'), '<p class="hint">Plus froid : moteur plus sain, frottements plus forts. Plus chaud : l’inverse.</p>');
    if (id === 'ecu') {
      out.push(sl('Limiteur de régime', 'limiter', Math.round(E.redline * 0.6), Math.round(E.redline * 1.35), 50, t.limiter, ' tr/min', fmt));
      if (lvl >= 1) {
        out.push(`<div class="maps"><p class="kicker">Avance à l’allumage · écart en degrés</p><canvas id="mAdv" width="300" height="104"></canvas><p class="kicker">Richesse (AFR, équivalent essence)</p><canvas id="mAfr" width="300" height="104"></canvas></div>`);
        out.push(`<label class="row chk"><span>Anti-cliquetis actif</span><input type="checkbox" data-i="knockCtl"${t.knockCtl ? ' checked' : ''}></label>`);
      } else out.push('<p class="hint">Calculateur d’origine : cartes verrouillées. Passe à un calculateur reprogrammé pour régler l’avance et la richesse.</p>');
    }
    if (id === 'popbang') {
      const pl = t.parts.popbang;
      if (pl > 0) out.push(sl('Intensité', 'popI', 0, 100, 1, t.popI, ' %'), `<label class="row chk"><span>Flammes à la sortie</span><input type="checkbox" data-i="flames"${t.flames ? ' checked' : ''}></label>`, '<div class="actions"><button data-a="demoPops">Essayer une rafale</button></div>');
      out.push(`<p class="hint">${lvl >= 1 ? 'Calculateur reprogrammé : toutes les rafales sont permises.' : 'Calculateur d’origine : seules les pétarades légères passent.'} Pied levé, passages de rapport et limiteur font claquer ; le turbo et l’échappement chauffent.</p>`);
    }
    if (id === 'embout') out.push('<p class="hint">Change la voix de l’échappement : plus grand et plus nu, plus grave et plus rauque.</p>');
    if (id === 'carburant') out.push('<p class="hint">Un indice d’octane plus haut permet plus de pression et de compression. L’éthanol demande près de 1,5 fois plus de carburant.</p>');
    return out.join('');
  }
  /* éditeur de cartes : points déplaçables sur le canvas */
  drawMaps() {
    const lvl = this.h.level(); if (lvl < 1) return; const E = this.E(), t = this.tune();
    for (const [id, key, lo, hi, unit] of [['mAdv', 'adv', -12, 12, '°'], ['mAfr', 'afr', ...afrBounds(E), '']]) {
      const c = $('#' + id); if (!c) continue; const g = c.getContext('2d'), W = c.width, H = c.height, pad = 22, arr = t[key];
      g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(160,185,205,.07)'; g.fillRect(pad, 6, W - pad - 6, H - 22);
      g.strokeStyle = 'rgba(160,185,205,.18)'; g.lineWidth = 1; g.font = '12px "Overpass Mono", monospace'; g.fillStyle = '#8a97a3';
      const X = (i) => pad + 6 + (i / (BINS.length - 1)) * (W - pad - 24), Y = (v) => 6 + (1 - (v - lo) / (hi - lo)) * (H - 22);
      for (let i = 0; i < BINS.length; i++) { g.beginPath(); g.moveTo(X(i), 6); g.lineTo(X(i), H - 16); g.stroke(); g.fillText(Math.round(BINS[i] * E.redline / 100) / 10 + '', X(i) - 8, H - 3); }
      if (key === 'adv') { g.strokeStyle = 'rgba(160,185,205,.4)'; g.beginPath(); g.moveTo(pad, Y(0)); g.lineTo(W - 6, Y(0)); g.stroke(); }
      g.strokeStyle = '#7db1d8'; g.lineWidth = 2; g.beginPath(); arr.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)))); g.stroke();
      g.fillStyle = '#dfe6ec'; arr.forEach((v, i) => { g.beginPath(); g.arc(X(i), Y(v), 5, 0, 7); g.fill(); }); g.fillStyle = '#8a97a3'; g.fillText(hi + unit, 0, 14); g.fillText(lo + unit, 0, H - 22);
      if (!c._bound) {
        c._bound = true; let drag = -1; const pos = (e) => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H / r.height; return [x, y]; };
        const set = (e) => { const [x, y] = pos(e), E2 = this.E(), t2 = this.tune(), [lo2, hi2] = key === 'adv' ? [-12, 12] : afrBounds(E2); const v = Math.round((lo2 + (1 - (y - 6) / (H - 22)) * (hi2 - lo2)) * (key === 'adv' ? 2 : 10)) / (key === 'adv' ? 2 : 10);
          t2[key][drag] = Math.max(lo2, Math.min(hi2, v)); this.h.retune(); this.drawMaps(); };
        c.addEventListener('pointerdown', (e) => { const [x] = pos(e); let b = 0, bd = 1e9; for (let i = 0; i < BINS.length; i++) { const d = Math.abs(x - (pad + 6 + (i / (BINS.length - 1)) * (W - pad - 24))); if (d < bd) { bd = d; b = i; } } drag = b; c.setPointerCapture(e.pointerId); set(e); });
        c.addEventListener('pointermove', (e) => { if (drag >= 0) set(e); }); c.addEventListener('pointerup', () => { drag = -1; });
      }
    }
  }

  /* ---------- mesure en direct ---------- */
  gauges(b, p) {
    const E = this.E(), set = (id, v) => { const n = $('#' + id); if (n && n.textContent !== v) n.textContent = v; };
    set('gRpm', fmt(b.rpm)); set('gHp', p ? fmt(Math.max(0, p.hp)) : '0'); set('gNm', p ? fmt(Math.max(0, p.T)) : '0'); set('gBoost', (b.boost || 0).toFixed(2).replace('.', ','));
    set('gAfr', p && b.running ? p.afr.toFixed(1).replace('.', ',') : '–'); set('gTc', fmt(b.Tcool)); set('gTo', fmt(b.Toil)); set('gKn', p && b.running ? (p.knock > 0.2 ? p.knock.toFixed(1).replace('.', ',') : p.retard > 0.5 ? 'retard' : 'non') : '–');
    $('#gTc').parentElement.classList.toggle('hot', b.Tcool > 112); $('#gTo').parentElement.classList.toggle('hot', b.Toil > 130); $('#gKn').parentElement.classList.toggle('hot', !!p && p.knock > 0.2);
    $('#gRpm').parentElement.classList.toggle('hot', b.cut); void E;
    const bs = $('#bStart'); bs.textContent = b.mode === 'off' || b.mode === 'dead' ? 'Démarrer' : b.mode === 'crank' ? 'Démarrage…' : 'Couper'; bs.disabled = b.mode === 'dead';
    $('#bPull').disabled = b.mode !== 'run' && b.mode !== 'off'; $('#bPull').textContent = b.mode === 'pull' ? 'Mesure en cours…' : 'Lancer la mesure';
    if (p && b.running) this.stress(b);
    this.speedo(b);
    set('eMoney', eur(save.money)); const rt = b.rate || 0; set('eRate', rt > 0.05 ? '+' + rt.toFixed(1).replace('.', ',') + ' €/s' + (b.risk > 1.4 ? ' · risque ×' + b.risk.toFixed(1).replace('.', ',') : '') : '');
    $('#eRate').classList.toggle('hot', b.risk > 2.5);
  }
  /* compteur de vitesse : cadran à aiguille, vitesse en chiffres, rapport engagé */
  speedo(b) {
    const c = $('#speedo'); if (!c) return; const E = this.E(), t = this.tune();
    if (this._dialFor !== t.parts.boite + E.id + t.limiter) { this._dialFor = t.parts.boite + E.id + t.limiter; this._dialMax = Math.max(120, Math.ceil(Math.min(vmaxKmh(E, t), 420) / 20) * 20); this._dialBase = null; }
    const kmh = b.v * 3.6, mx = this._dialMax, n = b.c.box.n, gear = b.gear, W = c.width, H = c.height, cx = W / 2, cy = H / 2, R = W * 0.44, a0 = 135 * Math.PI / 180, sweep = 270 * Math.PI / 180;
    const key = Math.round(kmh * 2) + ':' + gear + ':' + n + ':' + b.mode + ':' + mx; if (this._dialKey === key) return; this._dialKey = key;
    const g = c.getContext('2d'); g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(11,14,17,.72)'; g.beginPath(); g.arc(cx, cy, R + 14, 0, 7); g.fill();
    g.strokeStyle = 'rgba(160,185,205,.22)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R + 12, 0, 7); g.stroke();
    const step = mx > 260 ? 20 : 10, big = mx > 260 ? 40 : 20;
    g.font = '500 22px "Overpass Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let v = 0; v <= mx; v += step) {
      const a = a0 + sweep * v / mx, isBig = v % big === 0, r1 = R - (isBig ? 22 : 12), ca = Math.cos(a), sa = Math.sin(a);
      g.strokeStyle = isBig ? '#dfe6ec' : 'rgba(160,185,205,.5)'; g.lineWidth = isBig ? 3 : 1.5; g.beginPath(); g.moveTo(cx + ca * R, cy + sa * R); g.lineTo(cx + ca * r1, cy + sa * r1); g.stroke();
      if (isBig) { g.fillStyle = '#8a97a3'; g.fillText(String(v), cx + ca * (R - 46), cy + sa * (R - 46)); }
    }
    // arc de vitesse parcourue
    g.strokeStyle = 'rgba(125,177,216,.35)'; g.lineWidth = 8; g.beginPath(); g.arc(cx, cy, R - 4, a0, a0 + sweep * Math.min(1, kmh / mx)); g.stroke();
    // aiguille
    const a = a0 + sweep * Math.min(1.04, kmh / mx);
    g.save(); g.translate(cx, cy); g.rotate(a); g.fillStyle = '#7db1d8'; g.beginPath(); g.moveTo(-18, -3); g.lineTo(R - 10, -1.5); g.lineTo(R - 10, 1.5); g.lineTo(-18, 3); g.closePath(); g.fill(); g.restore();
    g.fillStyle = '#0b0e11'; g.strokeStyle = '#dfe6ec'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 11, 0, 7); g.fill(); g.stroke();
    // vitesse en chiffres et rapport
    g.fillStyle = '#dfe6ec'; g.font = '500 50px "Overpass Mono", monospace'; g.fillText(String(Math.round(kmh)), cx, cy + 62); g.fillStyle = '#8a97a3'; g.font = '400 20px "Barlow Semi Condensed", sans-serif'; g.fillText('km/h', cx, cy + 96);
    g.font = '400 18px "Barlow Semi Condensed", sans-serif'; g.fillStyle = '#8a97a3'; g.fillText('RAPPORT', cx, cy - 78);
    g.fillStyle = gear > 0 ? '#7db1d8' : '#8a97a3'; g.font = '600 66px "Barlow Semi Condensed", sans-serif'; g.fillText(gear > 0 ? String(gear) : 'N', cx, cy - 36);
    g.fillStyle = '#8a97a3'; g.font = '400 17px "Overpass Mono", monospace'; g.fillText('/ ' + n, cx, cy - 2);
    const gv = $('#gearV'); if (gv) gv.textContent = gear > 0 ? gear + '/' + n : 'N';
    const au = $('#auto'); if (au && au.checked !== b.auto) au.checked = b.auto;
  }
  stress(b) {
    const el = $('#stress'), s = b.last?.stress; if (!s) return; const names = { rod: 'Bielles', piston: 'Pistons', crank: 'Vilebrequin', gasket: 'Joint', valves: 'Soupapes', turbo: 'Turbo', bearing: 'Paliers' };
    if (!el.firstChild) el.innerHTML = Object.entries(names).map(([k, n]) => `<div data-k="${k}"><span>${n}</span><i><b></b></i></div>`).join('');
    for (const k in names) { const d = el.querySelector(`[data-k="${k}"]`); if (!d) continue; const v = k === 'turbo' && !b.c.S ? 0 : s[k]; d.hidden = k === 'turbo' && !b.c.S; const bar = d.querySelector('b'); bar.style.width = Math.min(100, v * 100) + '%'; d.classList.toggle('warn', v > 0.88); d.classList.toggle('over', v > 1); }
  }
  /* fiche de mesure : courbes, sommets, contraintes maximales, prime */
  result(r) {
    const E = this.E(), q = $('#result'); q.hidden = false; $('#part').hidden = true; this.slot = null; this.h.highlight(null); this.refreshSys();
    const pk = r.peaks, pay = r.pay;
    const names = { rod: 'Bielles', piston: 'Pistons', crank: 'Vilebrequin', gasket: 'Joint', valves: 'Soupapes', turbo: 'Turbo', bearing: 'Paliers' };
    const bars = Object.entries(names).filter(([k]) => k !== 'turbo' || r.hasTurbo).map(([k, n]) => { const v = r.stress[k] || 0; return `<div class="${v > 1 ? 'over' : v > 0.88 ? 'warn' : ''}"><span>${n}</span><i><b style="width:${Math.min(100, v * 100)}%"></b></i><em>${Math.round(v * 100)} %</em></div>`; }).join('');
    q.innerHTML = `<header><p class="kicker">Mesure · ${esc(E.short)}</p><h3>${fmt(pk.hp)} ch <small>à ${fmt(pk.hpRpm)}</small></h3><p class="sub">${fmt(pk.nm)} N·m à ${fmt(pk.nmRpm)} tr/min</p><button class="x" data-a="closeResult" aria-label="Fermer">×</button></header>
      <canvas id="rChart" width="420" height="190"></canvas>
      <div class="rbars">${bars}</div>
      <p class="pay">${pay.record ? '<b>Nouveau record.</b> ' : ''}Prime : <b>${eur(pay.pay)}</b>${pay.unlocked ? ' · <b>Objectif atteint : le moteur suivant est ouvert.</b>' : ''}</p>
      <p class="sub">Température maxi : eau ${fmt(r.Tmax)} °C · huile ${fmt(r.Omax)} °C · gaz ${fmt(r.egt)} °C${r.knock > 0.3 ? ' · cliquetis' : ''}</p>`;
    this.chart($('#rChart'), r);
  }
  chart(c, r) {
    const g = c.getContext('2d'), W = c.width, H = c.height, pad = 34, pts = r.pts, E = this.E();
    g.clearRect(0, 0, W, H); if (!pts.length) return;
    const maxX = Math.max(...pts.map((p) => p.rpm), E.redline), minX = Math.min(...pts.map((p) => p.rpm));
    const mxHp = Math.max(...pts.map((p) => p.hp), ...(r.stock || []).map((p) => p.hp)) * 1.1, mxNm = Math.max(...pts.map((p) => p.nm), ...(r.stock || []).map((p) => p.nm)) * 1.1;
    const X = (v) => pad + (v - minX) / (maxX - minX) * (W - pad - 10), Yh = (v) => H - 22 - v / mxHp * (H - 34), Yn = (v) => H - 22 - v / mxNm * (H - 34);
    g.strokeStyle = 'rgba(160,185,205,.14)'; g.fillStyle = '#8a97a3'; g.font = '12px "Overpass Mono", monospace'; g.lineWidth = 1;
    for (let k = 0; k <= 4; k++) { const y = 12 + k * (H - 34) / 4; g.beginPath(); g.moveTo(pad, y); g.lineTo(W - 10, y); g.stroke(); g.fillText(Math.round(mxHp * (1 - k / 4)), 2, y + 4); }
    for (let rpm = Math.ceil(minX / 1000) * 1000; rpm <= maxX; rpm += 1000) g.fillText(rpm / 1000 + 'k', X(rpm) - 8, H - 6);
    const line = (arr, f, k, col, w, dash) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); arr.forEach((p, i) => (i ? g.lineTo(X(p.rpm), f(p[k])) : g.moveTo(X(p.rpm), f(p[k])))); g.stroke(); g.setLineDash([]); };
    if (r.stock) { line(r.stock, Yh, 'hp', 'rgba(125,177,216,.35)', 1.5, [4, 4]); line(r.stock, Yn, 'nm', 'rgba(223,230,236,.25)', 1.5, [4, 4]); }
    line(pts, Yn, 'nm', '#dfe6ec', 2); line(pts, Yh, 'hp', '#7db1d8', 2.4);
    g.fillStyle = '#7db1d8'; g.fillText('ch', W - 60, 14); g.fillStyle = '#dfe6ec'; g.fillText('N·m', W - 34, 14);
  }
  closeResult() { $('#result').hidden = true; }
}
void repairCost; void FAIL; void defaultTune;
