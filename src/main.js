/* Préparation moteur – Point de Rupture : scène, caméra, boucle, banc, sauvegarde, sons. La logique est dans src/logic (testée sans navigateur). */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Q, save as saveQ } from '../../../assets/quality.js';
import { ROSTER, engineById } from './data/engines.js';
import { SLOT } from './data/parts.js';
import { Bench, getCfg, cleanTune, curve, peaks, repairCost, defaultTune } from './logic/sim.js';
import { buildEngine } from './models/engine3d.js';
import { EngineSound } from './audio/sound.js';
import { grant, save, persist, resetSave, cur, buyEngine, buyPart, payout, payRepair, engineState } from './core/save.js';
import { UI, esc } from './ui/ui.js';

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0e11); scene.fog = new THREE.Fog(0x0b0e11, 3.5, 9);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.75;
const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.03, 30);
const hemi = new THREE.HemisphereLight(0x9ab6cc, 0x1a1f24, 0.5); scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff0dc, 2.4); key.position.set(0.9, 1.7, 1.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -1.2, right: 1.2, top: 1, bottom: -0.8, near: 0.5, far: 6 }); key.shadow.bias = -0.0004; scene.add(key);
const rim = new THREE.DirectionalLight(0x6fa3c7, 1.2); rim.position.set(-1.6, 0.8, -1.2); scene.add(rim);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = 0.09; controls.minDistance = 0.25; controls.maxDistance = 4.5; controls.maxPolarAngle = Math.PI * 0.56;
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
addEventListener('gamesettings', () => renderer.setPixelRatio(Math.min(devicePixelRatio, [1, 1.5, 2][['bas', 'moyen', 'haut'].indexOf(Q.mode)] || 1.5)));

/* ---------- état du jeu ---------- */
let eng = null, bench = null, E = null, tune = null, theta = 0, state = 'title', timeFail = 0, resultOpen = false, shown = false, selSlot = null, hoverSlot = null, viewIdx = 0, camGoal = null;
let sound = null, actx = null, master = null;
const keysDown = new Set();
let thrKey = 0, thrSlider = 0, thr = 0, brake = 0, lastFail = null;

const h = {
  E: () => E, tune: () => tune,
  level: () => SLOT_ECU_LEVEL(),
  quality: () => Q.mode,
  highlight: (s) => eng && eng.highlight(s),
  retune: () => { bench.retune(tune); persist(); },
  input(key2, v) {
    if (key2 === 'vol') { save.opt.vol = v / 100; if (master) master.gain.value = save.opt.vol; persist(); return; }
    if (key2 === 'quality') { Q.mode = v; saveQ(); dispatchEvent(new CustomEvent('gamesettings', { detail: { ...Q } })); return; }
    if (key2 === 'rot') { save.opt.rot = v; persist(); return; }
    if (key2 === 'free') { save.opt.free = v; persist(); ui.toast(v ? 'Mode test : tout est gratuit.' : 'Mode test coupé.'); return; }
    if (key2 === 'thr') return;
    if (key2 === 'auto') { bench.auto = v; return; }
    if (key2 in { boost: 1, fuelP: 1, thermo: 1, limiter: 1 }) { tune[key2] = v; const el = document.getElementById('v-' + key2); if (el) el.firstChild.nodeValue = key2 === 'boost' ? v.toFixed(2).replace('.', ',') : key2 === 'limiter' ? Math.round(v).toLocaleString('fr-FR') : (key2 === 'fuelP' && v > 0 ? '+' : '') + v; bench.retune(tune); persist(); return; }
    if (key2 === 'knockCtl' || key2 === 'flames') { tune[key2] = v; bench.retune(tune); persist(); return; }
    if (key2 === 'popI') { tune.popI = v; const el = document.getElementById('v-popI'); if (el) el.firstChild.nodeValue = v; persist(); }
  },
  play() { startBench(); },
  keys() { ui.keys(); }, keys2() { ui.keys(); },
  settings() { ui.settings(state === 'paused'); }, settings2() { ui.settings(true); },
  back() {
    if (state === 'title') { ui.title(); return; }
    if (state === 'paused' && ui.name !== 'pause') { ui.pauseMenu(); return; }
    if (state === 'garage') { ui.hide(); state = 'bench'; document.documentElement.classList.remove('in-menu'); return; }
    resume();
  },
  pause() { pause(); },
  toTitle() { resume(true); state = 'title'; ui.title(); document.documentElement.classList.add('in-menu'); },
  origine() { if (!ui.sure) { ui.pauseMenu(true); return; } save.eng[E.id].tune = {}; setEngine(E.id); resume(); }, // pièces achetées gardées, réglages remis à zéro
  garage() { if (bench.mode === 'pull') return; ui.garage(); state = 'garage'; },
  view() { nextView(); },
  demoPops() { ensureAudio(); const lvl = tune.parts.popbang, I = tune.popI / 100; for (let i = 0; i < 6 + lvl * 3; i++) setTimeout(() => { const m = (0.45 + 0.5 * Math.random()) * (0.5 + 0.5 * I); sound?.pop(m); popFrame = Math.max(popFrame, m); }, i * (60 + Math.random() * 110)); },
  gup() { bench.auto = false; bench.shift(1); },
  gdn() { bench.auto = false; bench.shift(-1); },
  start() { ensureAudio(); if (bench.mode === 'off') bench.start(); else if (bench.mode === 'run') bench.stop(); },
  pull() { ensureAudio(); pullNow(); },
  slot(d) { selectSlot(d.id, true); },
  closeSlot() { ui.closeSlot(); selSlot = null; },
  closeResult() { ui.closeResult(); },
  opt(d) {
    const id = d.id, i = +d.i, own = cur().own[id];
    if (!own.includes(i)) { if (!buyPart(E, id, i)) { ui.toast('Pas assez d’argent.'); return; } sound?.tick('buy'); } else sound?.tick();
    if (id === 'suralim') { const S = SURALIM_(i); tune.boost = S ? Math.min(tune.boost || S.max * 0.45, S.max * (E.kind === 'diesel' ? 1.6 : 1)) : 0; }
    tune.parts[id] = i; applyTune(true); ui.openSlot(id);
  },
  pick(d) { setEngine(d.id); ui.hide(); state = 'bench'; document.documentElement.classList.remove('in-menu'); },
  buy(d) { if (buyEngine(d.id)) { sound?.tick('buy'); setEngine(d.id); ui.garage(); ui.toast('Moteur acheté.'); } },
  repair() { const f = bench.fail; if (!f) return; const c = Math.min(repairCost(E, tune, f.kind), save.money); payRepair(c); bench.repair(); lastFail = null; ui.hide(); state = 'bench'; document.documentElement.classList.remove('in-menu'); ui.refreshSys(); ui.toast('Moteur remis en état.'); },
  wipe() { ui.wipeConfirm(); },
  wipeOk() { resetSave(); setEngine('l3'); ui.title(); state = 'title'; },
};
import { SURALIM } from './data/parts.js';
const SURALIM_ = (i) => SURALIM[i] || null;
const SLOT_ECU_LEVEL = () => (SLOT.ecu ? [0, 1, 2][tune.parts.ecu] || 0 : 0);
const ui = new UI(h);

/* ---------- moteur courant ---------- */
function setEngine(id) {
  save.cur = id; E = engineById(id); tune = cleanTune(E, save.eng[id].tune); save.eng[id].tune = tune; persist();
  bench = new Bench(E, tune); buildModel(); ui.slot = null; document.getElementById('part').hidden = true; ui.refreshSys(); ui.closeResult(); frameCamera(true);
}
function buildModel() {
  if (eng) { scene.remove(eng.group); eng.dispose(); }
  const cfg = getCfg(E, tune); eng = buildEngine(E, cfg, tune); scene.add(eng.group); eng.group.traverse((o) => { if (o.isMesh && !o.userData.noLodSet) { o.castShadow = true; } });
  if (sound) sound.setEngine(E, cfg);
  hoverSlot = null; eng.highlight(selSlot);
  const yf = eng.L ? eng.L.yDeck : 0; void yf;
}
function applyTune(rebuild) { bench.retune(tune); if (rebuild) buildModel(); persist(); ui.refreshSys(); }
function selectSlot(id, focus) {
  selSlot = id; ui.openSlot(id); eng.highlight(id);
  if (focus) { const f = eng.focus(id); if (f) camGoal = { target: f.center.clone(), dist: Math.min(2.8, Math.max(0.6, f.radius * 3.4)), t: 0 }; }
}

/* ---------- caméra ---------- */
const VIEWS = [['Ensemble', 28, 14, 1], ['Moteur', 22, 10, 0.6], ['Distribution', -70, 8, 0.7], ['Dessus', 8, 62, 0.9], ['Échappement', 52, 18, 0.8], ['Dessous', 20, -18, 0.9]];
function frameCamera(now) {
  const L = eng.L, len = L.Lx + 0.9, d = Math.max(1.5, len * 1.55);
  camera.userData.base = d; const az = 28 * Math.PI / 180, el = 14 * Math.PI / 180, ty = 0.02 + (L.banked ? 0.05 : 0.05);
  const goal = new THREE.Vector3(Math.sin(az) * Math.cos(el) * d, ty + Math.sin(el) * d * 0.9, Math.cos(az) * Math.cos(el) * d);
  if (now) { controls.target.set(0.12, ty, 0); camera.position.copy(goal); controls.update(); } else camGoal = { target: new THREE.Vector3(0.12, ty, 0), dist: d, pos: goal, t: 0 };
}
function nextView() {
  viewIdx = (viewIdx + 1) % VIEWS.length; const [, azd, eld, k] = VIEWS[viewIdx], d = (camera.userData.base || 2) * k, az = azd * Math.PI / 180, el = eld * Math.PI / 180, ty = 0.04, tx = viewIdx === 2 ? -0.35 : viewIdx === 4 ? 0.3 : 0.12;
  camGoal = { target: new THREE.Vector3(tx, ty, 0), pos: new THREE.Vector3(tx + Math.sin(az) * Math.cos(el) * d, ty + Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d), t: 0 };
  ui.toast(VIEWS[viewIdx][0], 1200);
}
function stepCamera(dt) {
  if (!camGoal) return; const g = camGoal; g.t += dt;
  const k = 1 - Math.exp(-dt * 5);
  controls.target.lerp(g.target, k);
  if (g.pos) camera.position.lerp(g.pos, k);
  else { const dir = camera.position.clone().sub(controls.target).normalize(); const goalPos = g.target.clone().addScaledVector(dir, g.dist); camera.position.lerp(goalPos, k); }
  if (g.t > 1.4) camGoal = null;
}
controls.addEventListener('start', () => { camGoal = null; });

/* ---------- audio ---------- */
function ensureAudio() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)(); master = actx.createGain(); master.gain.value = save.opt.vol; const comp = actx.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.18; master.connect(comp); comp.connect(actx.destination);
    sound = new EngineSound(actx, master); sound.master = master; sound.setEngine(E, getCfg(E, tune));
  } catch { /* pas d'audio : le jeu reste jouable */ }
}

/* ---------- essai ---------- */
function pullNow() {
  if (state !== 'bench' || !bench) return;
  if (bench.mode === 'off') { bench.start(); bench._queuePull = true; return; }
  if (bench.mode === 'run') { if (bench.startPull(12)) { ui.closeResult(); eng.highlight(null); } }
}
function finishPull() {
  const q = bench.finished; bench.finished = null; if (!q || !q.pts.length) return;
  const pk = { hp: q.hp, hpRpm: q.hpRpm || 0, nm: q.nm, nmRpm: q.nmRpm || 0 }, pay = payout(E, q.hp, q.nm);
  const stock = curve(E, defaultTune(E), 100).map((p) => ({ rpm: p.rpm, hp: p.hp, nm: p.T }));
  ui.result({ pts: q.pts.map((p) => ({ rpm: p.rpm, hp: p.hp, nm: p.nm })), stock, peaks: pk, pay, stress: bench.peak, Tmax: bench.peak.Tcool, Omax: bench.peak.Toil, egt: bench.peak.egt, knock: bench.peak.knock, hasTurbo: !!bench.c.S });
  ui.refreshSys(); sound?.tick('buy'); resultOpen = true;
}

/* ---------- pause ---------- */
function pause() { if (state !== 'bench') return; state = 'paused'; ui.pauseMenu(); document.documentElement.classList.add('in-menu'); }
function resume(silent) { if (silent) return; ui.hide(); state = 'bench'; document.documentElement.classList.remove('in-menu'); ui._from = null; }
window.__pauseOpen = () => state === 'paused' && ui.name === 'pause';

function startBench() { ensureAudio(); setEngine(save.cur); ui.hide(); state = 'bench'; document.documentElement.classList.remove('in-menu'); ui.refreshSys(); }

/* ---------- clavier ---------- */
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input[type=number], input[type=text], select, textarea')) return;
  if (e.code === 'Escape' || e.code === 'Tab') { e.preventDefault(); if (state === 'bench') pause(); else if (state === 'paused') resume(); else if (state === 'garage') { ui.hide(); state = 'bench'; document.documentElement.classList.remove('in-menu'); } return; }
  if (state !== 'bench') return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) h.start(); } else if (e.code === 'Enter') { if (!e.repeat) h.pull(); } else if (e.code === 'KeyC') { if (!e.repeat) nextView(); } else if (e.code === 'KeyE') { if (!e.repeat) h.gup(); } else if (e.code === 'KeyQ') { if (!e.repeat) h.gdn(); }
  else keysDown.add(e.code);
});
addEventListener('keyup', (e) => keysDown.delete(e.code));
addEventListener('blur', () => keysDown.clear());
document.getElementById('hud').addEventListener('input', (e) => { if (e.target.id === 'thr') { thrSlider = +e.target.value / 100; } });

/* ---------- pointeur : survol et clic sur les pièces ---------- */
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(); let downAt = null; const tip = document.getElementById('tip');
function pick(ev) {
  if (!eng || state !== 'bench') return null; mouse.set((ev.clientX / innerWidth) * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1); ray.setFromCamera(mouse, camera);
  const list = []; for (const [k, a] of Object.entries(eng.slotMeshes)) if (SLOT[k]) for (const m of a) list.push(m);
  const hit = ray.intersectObjects(list, false)[0]; return hit ? hit.object.userData.slot : null;
}
canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', (e) => { if (!downAt) return; const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]); downAt = null; if (moved > 5) return; const s = pick(e); if (s) selectSlot(s, true); });
canvas.addEventListener('pointermove', (e) => {
  if (e.buttons) { tip.hidden = true; return; } const s = pick(e);
  if (s !== hoverSlot) { hoverSlot = s; eng.highlight(s || selSlot); canvas.style.cursor = s ? 'pointer' : ''; }
  if (s) { tip.hidden = false; tip.textContent = SLOT[s].name; tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 12 + 'px'; } else tip.hidden = true;
});

/* ---------- boucle ---------- */
let last = performance.now(), acc = 0, shiftX = 0, saveAt = 0, lastSave = 0, popFrame = 0; const sstate = {};
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; stepCamera(dt); controls.update();
  if (state === 'bench' || state === 'garage' || state === 'paused') {
    if (state === 'bench') {
      const braking = keysDown.has('KeyS') || keysDown.has('ArrowDown'), target = braking ? 0 : Math.max(thrSlider, (keysDown.has('KeyW') || keysDown.has('ArrowUp')) ? 1 : 0);
      thr += (target - thr) * (1 - Math.exp(-dt * (target > thr ? 9 : 16)));
      brake += ((braking ? 1 : 0) - brake) * (1 - Math.exp(-dt * (braking ? 7 : 14)));
      const ti = document.getElementById('thrV'); if (ti) ti.textContent = brake > 0.05 ? 'Frein ' + Math.round(brake * 100) + ' %' : Math.round(thr * 100) + ' %';
      acc += dt; while (acc > 1 / 90) { acc -= 1 / 90; bench.step(1 / 90, { thr, brake }); evts(); }
      if (bench._queuePull && bench.mode === 'run') { bench._queuePull = false; pullNow(); }
      if (bench.earned >= 1) { const w = Math.floor(bench.earned); bench.earned -= w; save.money += w; saveAt += w; if (now - lastSave > 2500) { persist(); lastSave = now; } }
    }
  } else { acc = 0; }
  const rpm = bench ? bench.rpm : 0, run = bench && bench.rpm > 60;
  const spin = run ? (0.45 + 3.4 * Math.pow(rpm / E.redline, 0.8)) * Math.PI * 2 : (state === 'title' && save.opt.rot ? 0.5 : 0);
  theta += spin * dt;
  if (eng && bench) {
    const p = bench.info, cf = bench.c, fail = bench.fail;
    Object.assign(sstate, { theta, rpm, thr: p ? p.thr : 0, load: p ? Math.max(0, Math.min(1, p.T / (E.nm * 1.4))) : 0, lam: p ? p.lam : 1, knock: p ? p.knock : 0, mf: p ? p.mf : 0, cut: bench.cut, fail, diesel: cf.diesel, direct: bench.tune.parts.systeme === 2,
      duty: p ? Math.min(1.2, p.duty) : 0, adv: p ? p.adv : 0, boost: bench.boost, egt: bench.egt, Tcool: bench.Tcool, Toil: bench.Toil, fan: bench.fan, dt, t: bench.t - timeFail,
      smoke: p ? (cf.diesel ? p.smoke : Math.max(0, (0.8 - p.lam) * 4)) : 0, oilBurn: bench.dmg.piston > 0.3 ? 1 : 0, steam: bench.Tcool > 112 ? 1 : 0, pop: popFrame, flames: bench.tune.flames, popLvl: cf.popLvl, antiLag: bench.antiLag });
    popFrame *= 0.0;
    eng.update(sstate);
    if (state === 'bench' || state === 'paused') ui.gauges(bench, p);
    if (sound) sound.update(bench, state === 'bench' || state === 'garage');
    if (fail && fail !== lastFail && state === 'bench') { lastFail = fail; timeFail = bench.t; setTimeout(() => { if (bench.fail === fail && state === 'bench') { ui.fail(fail, Math.min(repairCost(E, tune, fail.kind), Math.max(save.money, 0)) , save.money); document.documentElement.classList.add('in-menu'); state = 'fail'; } }, 1800); }
  }
  // le moteur reste centré entre la colonne des systèmes et la fiche de droite
  const wide = innerWidth > 1000, goalShift = state === 'title' ? innerWidth * 0.2 : (state === 'bench' || state === 'paused') ? ((wide ? 250 : 0) - (!document.getElementById('part').hidden || !document.getElementById('result').hidden ? (wide ? 360 : 290) : 0)) / 2 : 0;
  shiftX += (goalShift - shiftX) * (1 - Math.exp(-dt * 6));
  if (Math.abs(shiftX) > 0.5) camera.setViewOffset(innerWidth, innerHeight, -shiftX, 0, innerWidth, innerHeight); else camera.clearViewOffset();
  renderer.render(scene, camera); requestAnimationFrame(frame);
}
function evts() {
  for (const m of bench.popMags) { sound?.pop(m); popFrame = Math.max(popFrame, m); }
  if (bench.events.includes('bov')) sound?.bov();
  if (bench.events.includes('pullEnd')) finishPull();
  if (bench.events.includes('fail')) { sound?.bang?.call(sound); ui.closeResult(); }
}

/* ---------- démarrage ---------- */
setEngine(save.cur); camera.position.set(1.6, 0.5, 2.2); frameCamera(true);
ui.title(); state = 'title'; document.documentElement.classList.add('in-menu');
requestAnimationFrame(frame); setTimeout(() => window.GameLoader?.ready(), 300);
void saveAt; window.__pb = { grant, sim(sec, th = thr) { for (let i = 0; i < sec * 90; i++) { bench.step(1 / 90, { thr: th }); evts(); if (bench._queuePull && bench.mode === 'run') { bench._queuePull = false; pullNow(); } } }, get bench() { return bench; }, get eng() { return eng; }, save, get state() { return state; }, h, ui, setEngine };
void esc; void ROSTER; void peaks; void engineById; void engineState;
