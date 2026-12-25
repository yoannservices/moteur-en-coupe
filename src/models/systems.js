/* Organes autour du bloc : admission (filtre, papillons, conduits, injecteurs, bougies), échappement (collecteurs, catalyseur, silencieux),
   suralimentation (turbos, compresseur, intercooler), refroidissement (radiateur, ventilateur, durites, pompe), huile, distribution (courroie ou
   chaîne), volant et banc de mesure, fumées. Les pièces rattachées à une culasse sont dans le repère du banc ; le reste, dans celui du moteur. */
import * as THREE from 'three';
import { place, box, cylX, cylY, cylZ, torusX, lathe, tube, extrude, poly, rectPath, rectShape, D2R, clamp, lerp, heatColor } from './kit.js';
import { mergeG } from './engine3d.js';
import { SURALIM } from '../data/parts.js';

export function buildSystems(X) {
  const { E, M, L, cfg, o, tag, anim, root, rootBatch, banks, cyl } = X, u = L.u, S = SURALIM[o('suralim')] || null, diesel = cfg.diesel;
  const mesh = (geo, mat, slot, parent = root) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); if (slot) tag(m, slot); return m; };
  const upd = []; X.updateSystems = (s) => { for (const f of upd) f(s); };
  const yFloor = -(L.r + 0.055) - 0.09 - 0.25 * u;
  X.yFloor = yFloor;

  /* ---------- admission, injection, allumage (par banc) ---------- */
  const filt = o('filtre'), thr = o('papillon'), coll = o('collAdm'), sys = o('systeme');
  const hR = [0.07, 0.13, 0.035, 0.1][coll] * u, itb = thr === 2 && !diesel && !(S);
  const tbs = []; // papillons animés
  banks.forEach((bk, bi) => {
    const { g, batch, cyls } = bk, xs = cyls.map((c) => c.x), cx = (Math.min(...xs) + Math.max(...xs)) / 2, span = Math.max(...xs) - Math.min(...xs);
    const yTop = L.yCover + 0.012, hx0 = bk.hx0, hx1 = bk.hx1, plY = yTop + hR + 0.036 * u;
    const r = 0.0155 * u;
    const mp = [M.alu, M.carbon, M.paintBlue][Math.min(2, coll === 3 ? 2 : coll)];
    if (!S || S.n !== 'sc') {
      for (const c of cyls) {
        const vx = c.x - L.vOff;
        batch.add(cylY(r, r, hR + 0.036 * u, 16, vx, yTop + (hR + 0.036 * u) / 2, 0), mp, 'collAdm');
        batch.add(cylY(r * 1.35, r * 1.35, 0.008, 18, vx, yTop + 0.004, 0), M.aluDark, 'collAdm');
        if (itb) { // papillon individuel et trompette
          batch.add(lathe([[r * 1.6, 0], [r * 1.05, 0.016 * u], [r, 0.03 * u]], 20, vx, yTop + hR + 0.04 * u, 0), M.chrome, 'papillon');
          const bf = new THREE.Mesh(cylY(r * 0.96, r * 0.96, 0.0016, 16, 0, 0, 0), M.dark); bf.position.set(vx, yTop + hR * 0.7, 0); g.add(bf); tag(bf, 'papillon'); tbs.push({ m: bf, bank: bi });
          batch.add(cylY(r * 1.5, r * 1.5, 0.014 * u, 16, vx, yTop + hR * 0.7, 0), M.aluDark, 'papillon');
          if (filt >= 1) batch.add(cylY(r * 2.7, r * 1.7, 0.05 * u, 18, vx, yTop + hR + 0.075 * u, 0), filt === 2 ? M.carbon : M.paintBlue, 'filtre');
        }
      }
      if (!itb) { // plenum
        batch.add(cylX(0.036 * u, 0.036 * u, span + 0.11 * u, 20, cx, plY, 0), mp, 'collAdm');
        for (const sgn of [-1, 1]) batch.add(place(new THREE.SphereGeometry(0.036 * u, 16, 10), cx + sgn * (span / 2 + 0.055 * u), plY, 0), mp, 'collAdm');
        // gros corps de papillon d'entrée
        const tx = hx0 - 0.002 - 0.02 * u + (bi ? 0 : 0), tr = (thr === 1 ? 0.034 : 0.026) * u;
        batch.add(cylX(tr, tr, 0.05 * u, 20, cx - span / 2 - 0.1 * u, plY, 0), M.alu, 'papillon');
        const bf = new THREE.Mesh(cylX(tr * 0.95, tr * 0.95, 0.0016, 18), M.dark); bf.rotation.z = Math.PI / 2; bf.position.set(cx - span / 2 - 0.1 * u, plY, 0); g.add(bf); tag(bf, 'papillon'); tbs.push({ m: bf, bank: bi, plate: true });
        // levier et ressort
        batch.add(box(0.006, 0.03 * u, 0.004, cx - span / 2 - 0.1 * u, plY + tr + 0.015 * u, 0.0), M.steel, 'papillon');
        // filtre à air sur l'entrée
        const fx = cx - span / 2 - 0.16 * u;
        if (filt === 0) { batch.add(box(0.09 * u, 0.1 * u, 0.12 * u, fx - 0.035 * u, plY, 0), M.plastic, 'filtre'); batch.add(cylX(tr, tr, 0.05 * u, 16, fx + 0.025 * u, plY, 0), M.rubber, 'filtre'); }
        else if (filt === 1) { batch.add(lathe([[0.03 * u, 0], [0.05 * u, 0.07 * u]], 24, fx, plY, 0, 0, 0, -Math.PI / 2 * 0 + Math.PI / 2 * 0).rotateZ(Math.PI / 2), M.paintBlue, 'filtre'); batch.add(cylX(0.052 * u, 0.052 * u, 0.008 * u, 24, fx - 0.04 * u, plY, 0), M.chrome, 'filtre'); }
        else { batch.add(box(0.12 * u, 0.12 * u, 0.15 * u, fx - 0.05 * u, plY + 0.01 * u, 0), M.carbon, 'filtre'); for (let k = -1; k <= 1; k += 2) batch.add(cylX(0.022 * u, 0.022 * u, 0.06 * u, 14, fx - 0.12 * u, plY + 0.012 * u, k * 0.05 * u), M.carbon, 'filtre'); batch.add(cylX(tr, tr, 0.04 * u, 16, fx + 0.02 * u, plY, 0), M.rubber, 'filtre'); }
        bk.plenum = { x: cx - span / 2 - 0.12 * u, y: plY };
      }
    } else { // compresseur : boîtier de pompe à lobes à la place du plenum, entraîné par courroie
      batch.add(box(span + 0.12 * u, 0.088 * u, 0.12 * u, cx, plY + 0.01 * u, 0), M.aluDark, 'suralim');
      batch.add(box(span + 0.14 * u, 0.012 * u, 0.13 * u, cx, plY + 0.06 * u, 0), M.alu, 'suralim');
      batch.add(cylX(0.03 * u, 0.03 * u, 0.04 * u, 16, cx - span / 2 - 0.1 * u, plY, 0), M.alu, 'suralim');
      bk.plenum = { x: cx - span / 2 - 0.1 * u, y: plY };
      const wnd = box(span + 0.08 * u, 0.06 * u, 0.002, cx, plY + 0.01 * u, 0.062 * u); wnd.applyMatrix4(new THREE.Matrix4()); batch.add(wnd, M.glassy, 'suralim');
      const rot = new THREE.Group(); rot.position.set(cx, plY + 0.01 * u, 0.0); g.add(rot); bk.sc = rot;
      for (let k = -1; k <= 1; k += 2) {
        const lob = []; const n = Math.max(2, Math.round(span / 0.04));
        for (let i = 0; i < n; i++) { const xx = -span / 2 + (i + 0.5) * span / n; for (let l = 0; l < 3; l++) { const a = (l / 3) * Math.PI * 2 + i * 0.35; lob.push(place(new THREE.CylinderGeometry(0.012 * u, 0.012 * u, span / n * 0.9, 10).rotateZ(Math.PI / 2), xx, Math.cos(a) * 0.014 * u, Math.sin(a) * 0.014 * u)); } }
        const rm = new THREE.Mesh(mergeG(lob), k < 0 ? M.chrome : M.steel); rm.position.set(0, 0, k * 0.017 * u); rot.add(rm); rm.userData.dir = k; tag(rm, 'suralim'); (bk.scRot ||= []).push(rm);
      }
      for (const c of cyls) batch.add(cylY(r, r, hR + 0.02 * u, 16, c.x - L.vOff, yTop + (hR + 0.02 * u) / 2, 0), M.alu, 'collAdm');
    }
    /* injecteurs et rampe */
    if (diesel) {
      const rampM = o('rampe') === 2 ? M.paintBlue : M.paint;
      for (const c of cyls) { batch.add(cylY(0.007 * u, 0.007 * u, L.yCover - L.yDeck + 0.04, 10, c.x, (L.yCover + L.yDeck + 0.04) / 2, 0.016 * u), M.steel, 'rampe'); batch.add(cylY(0.011 * u, 0.011 * u, 0.026 * u, 12, c.x, L.yCover + 0.03, 0.016 * u), M.paintBlue, 'rampe'); }
      batch.add(cylX(0.0075 * u, 0.0075 * u, span + 0.06 * u, 12, cx, L.yCover + 0.058, 0.016 * u), rampM, 'rampe');
    } else if (sys === 0) { // carburateur : corps unique au bout du plenum
      const kx = cx - span / 2 - 0.1 * u; batch.add(cylY(0.03 * u, 0.026 * u, 0.06 * u, 18, kx, plY + 0.05 * u, 0), M.brass, 'systeme'); batch.add(cylY(0.04 * u, 0.04 * u, 0.012 * u, 20, kx, plY + 0.09 * u, 0), M.alu, 'systeme');
      for (const dz of [-1, 1]) batch.add(cylY(0.007 * u, 0.007 * u, 0.04 * u, 8, kx + 0.02 * u, plY + 0.03 * u, dz * 0.025 * u), M.chrome, 'systeme');
    } else {
      for (const c of cyls) {
        if (sys === 2) { batch.add(cylY(0.0062 * u, 0.0062 * u, 0.1 * u, 10, c.x - 0.0 * u, L.yCover + 0.04, 0.018 * u), M.steel, 'systeme'); batch.add(cylY(0.011 * u, 0.011 * u, 0.026 * u, 12, c.x, L.yCover + 0.075, 0.018 * u), M.copper, 'systeme'); }
        else { batch.add(place(cylY(0.0065 * u, 0.0065 * u, 0.045 * u, 10), c.x - L.vOff + 0.011 * u, yTop + 0.03 * u, 0.0, 0, 0, 0.0), M.black, 'systeme'); batch.add(place(cylY(0.0035 * u, 0.0035 * u, 0.012 * u, 8), c.x - L.vOff + 0.011 * u, yTop + 0.008 * u, 0.0), M.brass, 'systeme'); }
      }
      batch.add(cylX(0.0075 * u, 0.0075 * u, span + 0.06 * u, 12, cx - (sys === 2 ? 0 : L.vOff - 0.011 * u), (sys === 2 ? L.yCover + 0.095 : yTop + 0.055 * u), sys === 2 ? 0.018 * u : 0.0), sys === 2 ? M.copper : M.paint, 'systeme');
    }
    /* bougies et bobines */
    if (!diesel) {
      const co = o('bobines'), pl = o('bougies'), coilM = [M.plastic, M.paint, M.paintBlue][co];
      for (const c of cyls) {
        batch.add(cylY(0.0045 * u, 0.0045 * u, L.yCover - L.yDeck - 0.012 * u + 0.012, 10, c.x, (L.yDeck + 0.019 * u + L.yCover + 0.012) / 2, 0.014 * u), pl === 2 ? M.chrome : M.ceramic, 'bougies');
        batch.add(cylY(0.0075 * u, 0.0075 * u, 0.014 * u, 10, c.x, L.yCover + 0.018, 0.014 * u), M.steel, 'bougies');
        batch.add(cylY(0.0125 * u, 0.0125 * u, 0.065 * u, 14, c.x, L.yCover + 0.058 * u, 0.014 * u), coilM, 'bobines');
        batch.add(box(0.016 * u, 0.012 * u, 0.012 * u, c.x, L.yCover + 0.095 * u, 0.014 * u), M.black, 'bobines');
      }
    }
    /* collecteur d'échappement : fonte, inox 4-1 ou tubulaire à longueurs égales */
    const ce = o('collEch'), er = [0.019, 0.0145, 0.0125][ce] * u, em = [M.hot, M.hot, M.hot][ce];
    const ez = 0.1 * u + (L.zb - 0.05), yR = L.yDeck + 0.022 * u;
    const exHot = ce === 0 ? M.iron : M.steel;
    for (const c of cyls) {
      const vx = c.x + L.vOff, loop = ce === 2 ? 0.05 * u : 0;
      const pts = [[vx, L.yDeck + 0.026 * u, -0.004], [vx, L.yDeck + 0.026 * u, 0.04 * u + 0.01], [vx + 0.002, L.yDeck + 0.012 * u, 0.07 * u + 0.015 + loop], [c.x + L.vOff * 0.4, yR, ez - 0.01 * u + loop * 0.3], [c.x + L.vOff * 0.3 + (ce ? 0.03 * u : 0.0), yR, ez]];
      batch.add(tube(pts, er, 28, 12), ce === 0 ? exHot : em, 'collEch');
    }
    const xa = Math.min(...xs) + L.vOff * 0.3, xb = Math.max(...xs) + L.vOff * 0.3 + (banks.length > 1 ? 0 : 0);
    const endX = L.xRear + 0.02;
    batch.add(tube([[xa - 0.012, yR, ez], [xa, yR, ez], [xb, yR, ez], [Math.max(xb, endX), yR, ez]], er * (ce === 0 ? 1.15 : 1.35), 20, 12), ce === 0 ? exHot : em, 'collEch');
    bk.exEnd = { x: Math.max(xb, endX), y: yR, z: ez };
    if (ce === 0) batch.add(box(xb - xa + 0.03, 0.03 * u, 0.04 * u, (xa + xb) / 2, yR + 0.012 * u, ez - 0.03 * u), M.iron, 'collEch'); // bloc de fonte
    batch.flush(g, tag);
  });
  // papillons d'entrée : pilotés par l'accélérateur
  upd.push((s) => { for (const t of tbs) { const a = clamp(s.thr, 0, 1) * 1.38; if (t.plate) t.m.rotation.x = a; else t.m.rotation.z = a; } });

  /* ---------- courroie ou chaîne, poulies (face avant, côté −X) ---------- */
  const xF = L.xFront - 0.008, rootB = rootBatch;
  const crankR = 0.032 * u, camR = 0.064 * u, chain = cyl.length >= 8;
  const pulleys = [];
  const sprocket = (parent, x, y, z, R, slot, ro) => { const gm = lathe([[0.0, 0], [R, 0], [R, 0.012], [R * 0.9, 0.012], [R * 0.9, 0.006], [0.01 * u, 0.006], [0.0, 0]], 28).rotateZ(Math.PI / 2).translate(x, y, z); const m = new THREE.Mesh(gm, chain ? M.steel : M.aluDark); m.position.set(0, 0, 0); m.userData = { cy: y, cz: z }; parent.add(m); tag(m, slot); pulleys.push({ m, y, z, ro }); return m; };
  const beltPts = [];
  banks.forEach((bk) => {
    const cz = bk.camZ.length === 2 ? bk.camZ : [0];
    for (let k = 0; k < cz.length; k++) { const gm = lathe([[0.001, 0], [camR, 0], [camR, 0.013], [camR * 0.92, 0.013], [camR * 0.92, 0.005], [0.01 * u, 0.005], [0.001, 0]], 28).rotateZ(-Math.PI / 2); const m = new THREE.Mesh(gm, chain ? M.steel : M.aluDark); const pv = new THREE.Group(); pv.position.set(xF - 0.012, L.yCam, cz[k]); pv.add(m); bk.g.add(pv); tag(m, 'cames'); bk.pul = (bk.pul || []); bk.pul.push(pv); }
    // ligne de la courroie : poulie de vilebrequin -> poulies de cames -> tendeur
    const loc = new THREE.Vector3(); bk.g.localToWorld(loc);
    bk.beltTop = new THREE.Vector3(xF, L.yCam, cz.length === 2 ? 0 : 0);
  });
  const cp = new THREE.Group(); cp.position.set(xF - 0.012, 0, 0); root.add(cp);
  { const m = new THREE.Mesh(lathe([[0.001, 0], [crankR, 0], [crankR, 0.013], [crankR * 0.9, 0.013], [crankR * 0.9, 0.005], [0.012 * u, 0.005], [0.001, 0]], 24).rotateZ(-Math.PI / 2), chain ? M.steel : M.aluDark); cp.add(m); tag(m, 'vilo'); X.crankPulley = cp; }
  // brin de courroie : un anneau fermé sur le cercle de la poulie de vilebrequin et la poulie de cames du premier banc (sens de la rotation du vilebrequin)
  const bk0 = banks[0], bz = bk0.camZ.length === 2 ? 0 : 0;
  {
    const ang0 = bk0.ang, cam = new THREE.Vector3(0, L.yCam * Math.cos(ang0), L.yCam * Math.sin(ang0));
    const pa = [new THREE.Vector2(0, 0), new THREE.Vector2(cam.y, cam.z)]; void pa; // (y, z)
    const cyl2 = new THREE.Vector2(0, 0), cm2 = new THREE.Vector2(cam.y, cam.z);
    const d = cm2.clone().sub(cyl2), len = d.length(), dir = d.clone().normalize(), nrm = new THREE.Vector2(-dir.y, dir.x);
    const pts = [];
    const arc = (c, rr, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push(new THREE.Vector3(xF - 0.005, c.x + rr * Math.cos(a), c.y + rr * Math.sin(a))); } };
    const base = Math.atan2(nrm.y, nrm.x);
    arc(cyl2, crankR + 0.004, base, base + Math.PI, 12); arc(cm2, camR + 0.004, base + Math.PI, base + 2 * Math.PI, 18);
    const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.2);
    const bg = new THREE.TubeGeometry(curve, 120, 0.0045, 4, true);
    const bm = new THREE.Mesh(bg, chain ? M.steel : M.rubber); bm.castShadow = true; root.add(bm); tag(bm, 'cames');
    X.belt = { curve, len: curve.getLength() };
    const nt = Math.round(X.belt.len / 0.0085), teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.0035, 0.0045), chain ? M.chrome : M.dark, nt); root.add(teeth); tag(teeth, 'cames'); X.belt.teeth = teeth; X.belt.nt = nt;
    const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), tg = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(1, 0, 0);
    upd.push((s) => { const off = (s.theta * crankR) / X.belt.len; for (let i = 0; i < nt; i++) { const t = (((i / nt + off) % 1) + 1) % 1; X.belt.curve.getPointAt(t, pos); X.belt.curve.getTangentAt(t, tg); q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tg.lengthSq() ? tg : up); m4.compose(pos, q, new THREE.Vector3(1, 1, 1)); teeth.setMatrixAt(i, m4); } teeth.instanceMatrix.needsUpdate = true; });
  }
  upd.push((s) => { cp.rotation.x = s.theta; for (const bk of banks) for (const pv of bk.pul || []) pv.rotation.x = s.theta / 2; });
  void sprocket; void rootB; void pulleys; void beltPts;

  /* ---------- exhaust aval : catalyseur, silencieux, tuyau ---------- */
  {
    root.updateMatrixWorld(true); const ew = (bk) => bk.g.localToWorld(new THREE.Vector3(bk.exEnd.x, bk.exEnd.y, bk.exEnd.z)); const EW = banks.map(ew);
    const cat = o('cata'), sil = o('silencieux'), e0 = EW[0], bz2 = e0.z;
    const xT = Math.max(...EW.map((b) => b.x)) + 0.02, pipeR = 0.022 * u;
    const pm = [M.iron, M.steel, M.chrome][o('collEch')];
    const yP = yFloor + 0.09, zEnd = bz2 + 0.38;
    // tuyau de descente puis ligne vers le spectateur
    const pts = [[e0.x, e0.y, e0.z], [xT, e0.y, e0.z], [xT + 0.02, e0.y - 0.06, e0.z + 0.04], [xT + 0.02, yP + 0.1, e0.z + 0.07], [xT + 0.02, yP, e0.z + 0.12], [xT + 0.02, yP, e0.z + 0.2]];
    rootB.add(tube(pts, pipeR, 40, 12), pm, 'cata');
    for (let k = 1; k < banks.length; k++) { const e1 = EW[k]; rootB.add(tube([[e1.x, e1.y, e1.z], [xT, e1.y, e1.z], [xT + 0.02, e1.y - 0.1, e1.z + 0.04], [xT + 0.02, e0.y - 0.06, e0.z + 0.04]], pipeR * 0.8, 24, 12), pm, 'cata'); }
    // catalyseur : boîtier avec nid d'abeille visible en bout
    const cz0 = e0.z + 0.2;
    if (cat < 2) {
      rootB.add(cylZ(0.042 * u, 0.042 * u, 0.15, 24, xT + 0.02, yP, cz0 + 0.075), cat === 0 ? M.aluDark : M.steel, 'cata');
      rootB.add(cylZ(0.034 * u, 0.034 * u, 0.01, 18, xT + 0.02, yP, cz0 + 0.153), M.copper, 'cata');
      rootB.add(place(new THREE.ConeGeometry(0.042 * u, 0.04, 20).rotateX(-Math.PI / 2), xT + 0.02, yP, cz0 - 0.02), M.aluDark, 'cata');
    } else rootB.add(cylZ(pipeR, pipeR, 0.15, 14, xT + 0.02, yP, cz0 + 0.075), M.steel, 'cata'); // tube droit
    const zs = cz0 + 0.17;
    if (sil < 3) {
      const sr = [0.062, 0.05, 0.036][sil] * u, sl = [0.3, 0.26, 0.2][sil];
      rootB.add(cylZ(sr, sr, sl, 26, xT + 0.02, yP, zs + sl / 2), [M.aluDark, M.steel, M.chrome][sil], 'silencieux');
      rootB.add(place(new THREE.SphereGeometry(sr, 18, 10), xT + 0.02, yP, zs), [M.aluDark, M.steel, M.chrome][sil], 'silencieux');
      rootB.add(cylZ(0.024 * u, 0.024 * u, 0.07, 14, xT + 0.02, yP, zs + sl + 0.03), M.chrome, 'silencieux');
      X.tail = { x: xT + 0.02, y: yP, z: zs + sl + 0.065 };
    } else { rootB.add(cylZ(pipeR, pipeR, 0.18, 14, xT + 0.02, yP, zs + 0.09), M.chrome, 'silencieux'); X.tail = { x: xT + 0.02, y: yP, z: zs + 0.18 }; }
  }

  /* ---------- suralimentation : turbos et intercooler ---------- */
  const turbos = [];
  if (S && S.n !== 'sc') {
    const nT = S.turbos, big = S.n === 'compound';
    const mk = (x, y, z, scale, parent) => {
      const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
      const R = 0.05 * u * scale;
      // turbine (chaude) et compresseur (froid) : volutes en verre, roues visibles
      const turbine = new THREE.Mesh(mergeG([place(new THREE.SphereGeometry(R, 24, 16), 0, 0, 0), cylX(R * 0.7, R * 0.7, R * 1.2, 18, 0, 0, 0)]), M.glassy); turbine.position.set(0.0, 0, 0); g.add(turbine); tag(turbine, 'suralim');
      const comp = new THREE.Mesh(mergeG([place(new THREE.SphereGeometry(R * 0.85, 24, 16), 0, 0, 0)]), M.glassy); comp.position.set(R * 2.3, 0, 0); g.add(comp); tag(comp, 'suralim');
      const wheel = (rr, n, mat) => { const bl = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; bl.push(place(new THREE.BoxGeometry(rr * 0.5, rr * 0.9, rr * 0.06), 0, Math.cos(a) * rr * 0.55, Math.sin(a) * rr * 0.55, a)); } bl.push(cylX(rr * 0.3, rr * 0.3, rr * 0.5, 12)); return new THREE.Mesh(mergeG(bl), mat); };
      const w1 = wheel(R * 0.62, 11, M.copper), w2 = wheel(R * 0.55, 9, M.alu); w2.position.x = R * 2.3; g.add(w1, w2); tag(w1, 'suralim'); tag(w2, 'suralim');
      const shaft = new THREE.Mesh(cylX(R * 0.08, R * 0.08, R * 2.4, 8, R * 1.15, 0, 0), M.steel); g.add(shaft);
      const cart = new THREE.Mesh(cylX(R * 0.4, R * 0.4, R * 1.0, 18, R * 1.15, 0, 0), M.aluDark); g.add(cart); tag(cart, 'suralim');
      turbos.push({ w1, w2, g, R });
      return g;
    };
    for (let i = 0; i < nT; i++) {
      root.updateMatrixWorld(true); const bkI = banks[Math.min(i, banks.length - 1)], e = bkI.g.localToWorld(new THREE.Vector3(bkI.exEnd.x, bkI.exEnd.y, bkI.exEnd.z)), z = e.z + 0.1;
      const tx = banks.length > 1 ? e.x + 0.06 : e.x - (nT === 2 ? (i === 0 ? 0.0 : 0.17) : 0), scale = big ? (i ? 1.45 : 0.8) : (S.max > 1.8 ? 1.3 : 0.95);
      const gT = mk(tx, e.y + 0.02, z + 0.04 + (big && i ? 0.0 : 0), scale, bkI.g.parent === root ? root : root);
      void gT;
    }
    // intercooler : boîte ailetée devant le radiateur, avec les tuyaux d'air du compresseur à l'admission
    const ic = o('inter');
    if (ic > 0) {
      const icW = [0, 0.05, 0.075, 0.06][ic], icH = [0, 0.2, 0.26, 0.22][ic] * u, icD = [0, 0.26, 0.3, 0.28][ic] * u;
      const ix = L.xFront - 0.3 * u - [0, 0.05, 0.075, 0.06][ic] / 2 - 0.1 * u - 0.03, iy = 0.04, iz = 0.0;
      const fins = []; for (let k = 0; k < 28; k++) fins.push(box(icW, icH * 0.92, 0.0012, ix, iy, iz - icD / 2 + (k + 0.5) * icD / 28)); rootB.add(mergeG(fins), ic === 3 ? M.paintBlue : M.aluDark, 'inter');
      for (const sgn of [-1, 1]) { rootB.add(cylZ(0.02 * u, 0.02 * u, icD + 0.02, 16, ix, iy + sgn * (icH / 2 + 0.01), iz), M.alu, 'inter'); }
      X.icPos = { x: ix, y: iy, z: iz, w: icW, h: icH, d: icD };
      root.updateMatrixWorld(true);
      const pw = (bk, x, y, z) => bk.g.localToWorld(new THREE.Vector3(x, y, z)).toArray();
      turbos.forEach((t, i) => { const e = banks[Math.min(i, banks.length - 1)]; const top = t.g.position;
        rootB.add(tube([[top.x + t.R * 2.3, top.y + t.R * 0.5, top.z], [top.x + t.R * 2.3, top.y + 0.12, top.z + 0.05], [ix + 0.0, iy - icH / 2 - 0.05, icD / 2 + 0.07], [ix, iy - icH / 2 - 0.01, icD / 2 - 0.01]], 0.016 * u, 40, 10), M.aluDark, 'inter'); void e; });
      banks.forEach((bk) => { const pl = bk.plenum; if (!pl) return; const a2 = pw(bk, pl.x, pl.y, 0);
        rootB.add(tube([[ix, iy + icH / 2 + 0.01, -icD / 2 + 0.01], [ix, iy + icH / 2 + 0.06, -icD / 2 - 0.04], [a2[0] - 0.05, a2[1] + 0.02, a2[2] - 0.1], a2], 0.016 * u, 40, 10), M.aluDark, 'inter'); });
    }
  }
  // roues de turbo
  upd.push((s) => { const w = clamp(s.boost, 0, 4) * 60 + 4; for (const t of turbos) { t.w1.rotation.x += w * 0.016 * 0.4; t.w2.rotation.x += w * 0.016 * 0.4; } for (const bk of banks) for (const rm of bk.scRot || []) rm.rotation.x = (rm.userData.dir > 0 ? 1 : -1) * s.theta * 1.3; });

  /* ---------- refroidissement ---------- */
  const rt = o('radiateur'), fn = o('ventilo'), wp = o('pompeEau');
  {
    const rh = [0.3, 0.34, 0.38, 0.42][rt] * u, rw = [0.3, 0.34, 0.38, 0.42][rt] * u, rd = [0.035, 0.05, 0.07, 0.085][rt];
    const rx = L.xFront - 0.3 * u, ry = 0.02, rz = 0;
    const fins = []; const nf = Math.round(rw / 0.006); for (let k = 0; k < nf; k++) fins.push(box(rd, rh, 0.0012, rx, ry, rz - rw / 2 + (k + 0.5) * rw / nf));
    rootB.add(mergeG(fins), M.aluDark, 'radiateur');
    for (const sgn of [-1, 1]) { rootB.add(cylZ(0.022 * u, 0.022 * u, rw + 0.02, 18, rx, ry + sgn * (rh / 2 + 0.012), rz), M.coolant, 'radiateur'); rootB.add(cylZ(0.026 * u, 0.026 * u, 0.012, 18, rx, ry + sgn * (rh / 2 + 0.012), rz + rw / 2 + 0.016), M.alu, 'radiateur'); rootB.add(cylZ(0.026 * u, 0.026 * u, 0.012, 18, rx, ry + sgn * (rh / 2 + 0.012), rz - rw / 2 - 0.016), M.alu, 'radiateur'); }
    for (const sgn of [-1, 1]) rootB.add(box(rd + 0.006, rh + 0.06, 0.008, rx, ry, rz + sgn * (rw / 2 + 0.004)), M.alu, 'radiateur');
    // ventilateurs
    const fanR = fn === 0 ? 0.13 * u : 0.12 * u, nfans = fn === 2 ? 2 : 1;
    X.fans = [];
    for (let k = 0; k < nfans; k++) {
      const fy = ry + (nfans === 2 ? (k ? 1 : -1) * rh * 0.24 : 0), fx = rx + rd / 2 + 0.04, fz = rz, fr = nfans === 2 ? fanR * 0.78 : fanR;
      const sh = torusX(fr + 0.004, 0.005, 32, fx, fy, fz); rootB.add(sh, M.dark, 'ventilo');
      for (const sgn of [-1, 1]) rootB.add(box(0.01, 0.006, rw * 0.9, fx, fy + sgn * (fr + 0.006), fz), M.dark, 'ventilo');
      const fg = new THREE.Group(); fg.position.set(fx, fy, fz); root.add(fg);
      const bl = [cylX(0.022 * u, 0.022 * u, 0.026, 18)]; const nb = fn === 0 ? 5 : 7; for (let i = 0; i < nb; i++) { const a = i / nb * Math.PI * 2; bl.push(place(new THREE.BoxGeometry(0.004, fr * 0.9, fr * 0.28), 0.0, Math.cos(a) * fr * 0.52, Math.sin(a) * fr * 0.52, a + 0.0, 0, 0.35)); }
      const fm = new THREE.Mesh(mergeG(bl), fn === 0 ? M.plastic : M.black); fg.add(fm); tag(fm, 'ventilo'); X.fans.push(fg);
    }
    X.rad = { x: rx, y: ry, h: rh, w: rw, d: rd };
    // durites : haute (culasse -> réservoir haut) et basse (réservoir bas -> pompe à eau)
    const hy = L.yDeck + 0.045 * u, bx = banks[0].hx0;
    const hose = (pts, r2) => rootB.add(tube(pts, r2, 32, 12), M.rubber, 'radiateur');
    hose([[bx, hy, 0.006], [bx - 0.04, hy + 0.025, 0.02], [rx + rd, ry + rh / 2 + 0.02, rw * 0.28], [rx, ry + rh / 2 + 0.012, rw * 0.28]], 0.017 * u);
    hose([[rx, ry - rh / 2 - 0.012, -rw * 0.28], [rx + rd, ry - rh / 2 - 0.03, -rw * 0.2], [bx - 0.015, L.y0 + 0.07, -0.0], [bx + 0.01, L.y0 + 0.07, 0.0]], 0.017 * u);
    // pompe à eau et poulies
    const pg = new THREE.Group(); pg.position.set(L.xFront - 0.004, L.y0 + 0.095, 0.05 * u); root.add(pg);
    const pm2 = new THREE.Mesh(mergeG([cylX(0.034 * u, 0.034 * u, 0.03, 20), cylX(0.044 * u, 0.044 * u, 0.012, 20, -0.02, 0, 0)]), wp === 2 ? M.paintBlue : M.alu); pg.add(pm2); tag(pm2, 'pompeEau'); X.pump = pm2;
    if (wp === 2) rootB.add(box(0.05 * u, 0.04 * u, 0.04 * u, L.xFront + 0.02, L.y0 + 0.095, 0.1 * u), M.black, 'pompeEau');
  }

  /* ---------- carter d'huile, radiateur d'huile ---------- */
  {
    const bk = banks[0], px0 = bk.hx0 - 0.004, px1 = Math.max(...banks.map((b) => b.hx1)) + 0.004, ytop = -(L.r + 0.02) + (L.banked ? 0.06 : 0), ybot = -(L.r + 0.055) - 0.09 * u;
    const out = poly([[px0, ytop], [px1, ytop], [px1 - 0.03, ybot], [px0 + 0.03, ybot]]), inn = [[px0 + 0.006, ytop - 0.004], [px1 - 0.006, ytop - 0.004], [px1 - 0.034, ybot + 0.006], [px0 + 0.034, ybot + 0.006]];
    out.holes.push(new THREE.Path(inn.map(([a, b2]) => new THREE.Vector2(a, b2))));
    rootB.add(extrude(out, 0.006, -0.006), M.cut, 'huile'); rootB.add(extrude(poly([[px0, ytop], [px1, ytop], [px1 - 0.03, ybot], [px0 + 0.03, ybot]]), L.zb - 0.007, -L.zb), M.back, 'huile');
    const lvl = ybot + 0.04 * u; X.oilMesh = new THREE.Mesh(new THREE.PlaneGeometry(px1 - px0 - 0.08, 0.06 * u), M.oil); X.oilMesh.position.set((px0 + px1) / 2, lvl, -0.0075); root.add(X.oilMesh); tag(X.oilMesh, 'huile');
    rootB.add(cylX(0.012 * u, 0.012 * u, 0.04, 12, px0 + 0.07, ytop - 0.02, 0.0), M.chrome, 'huile'); // crépine
    const oh = o('huile'); if (oh > 0) rootB.add(box(0.05 * u, 0.04 * u, 0.04 * u, px0 + 0.02, ybot + 0.06, 0.03), oh === 2 ? M.paintBlue : M.paint, 'huile');
    const oc = o('radHuile');
    if (oc > 0) { // radiateur d'huile à l'avant, sous le radiateur principal
      const ox = L.xFront - 0.1 * u, oy = ybot + 0.03, fins = []; for (let k = 0; k < 12; k++) fins.push(box(0.03, 0.07 * u, 0.0012, ox, oy, -0.07 * u + k * 0.012 * u)); rootB.add(mergeG(fins), oc === 2 ? M.paintBlue : M.aluDark, 'radHuile');
      rootB.add(tube([[px0 + 0.02, ybot + 0.08, 0.05], [ox + 0.03, oy + 0.03, 0.04]], 0.007 * u, 12, 8), M.steel, 'radHuile');
      rootB.add(box(0.034, 0.075 * u, 0.012, ox, oy, 0.078 * u), M.alu, 'radHuile');
    }
    X.oilPan = { y: ybot, x0: px0, x1: px1 };
  }

  /* ---------- volant moteur, banc de mesure, socle ---------- */
  {
    const fx = L.xRear + 0.015, fR = 0.15 * u;
    const bell = new THREE.Mesh(mergeG([cylX(fR + 0.02, fR + 0.02, 0.07, 40, fx + 0.04, 0, 0)]), M.glassy); root.add(bell); tag(bell, 'vilo');
    rootB.add(torusX(fR + 0.02, 0.006, 40, fx + 0.004, 0, 0), M.alu, 'vilo'); rootB.add(torusX(fR + 0.02, 0.006, 40, fx + 0.076, 0, 0), M.alu, 'vilo');
    const fw = new THREE.Group(); fw.position.set(fx, 0, 0); root.add(fw);
    const fwm = new THREE.Mesh(mergeG([cylX(fR, fR, 0.028, 40, 0.03, 0, 0), torusX(fR + 0.004, 0.004, 40, 0.03, 0, 0), cylX(0.04 * u, 0.04 * u, 0.06, 20, 0.052, 0, 0), ...[...Array(8).keys()].map((i) => place(new THREE.CylinderGeometry(0.012 * u, 0.012 * u, 0.032, 12).rotateZ(Math.PI / 2), 0.03, Math.cos(i * Math.PI / 4) * fR * 0.62, Math.sin(i * Math.PI / 4) * fR * 0.62)), cylX(0.018 * u, 0.018 * u, 0.24, 16, 0.2, 0, 0), box(0.008, 0.01, 0.1 * u, 0.17, 0, 0)]), M.steel); fw.add(fwm); tag(fwm, 'vilo'); X.flywheel = fw;
    // frein dynamométrique : tambour à ailettes, carter, bras de mesure
    const dx = fx + 0.32, dR = 0.17 * u;
    rootB.add(cylX(dR, dR, 0.17, 40, dx, 0, 0), M.stand, 'frein');
    rootB.add(torusX(dR + 0.004, 0.006, 40, dx - 0.085, 0, 0), M.alu, 'frein'); rootB.add(torusX(dR + 0.004, 0.006, 40, dx + 0.085, 0, 0), M.alu, 'frein');
    rootB.add(box(0.17, 0.015, 0.012, dx, dR + 0.018, 0), M.paint, 'frein'); rootB.add(box(0.012, 0.15, 0.03, dx, -dR - 0.07, 0), M.steel, 'frein');
    X.dynoX = dx;
    // socle : rails, patins du moteur, plaque
    const xl = banks[0].hx0 - 0.02, xr = dx + 0.14;
    rootB.add(box(xr - xl + 0.2, 0.025, 0.6, (xl + xr) / 2 - 0.02, yFloor - 0.0125, 0.0), M.floor, 'socle');
    for (const dz of [-0.17, 0.17]) rootB.add(box(xr - xl, 0.045, 0.04, (xl + xr) / 2, yFloor + 0.0225, dz), M.stand, 'socle');
    const mount = (mx) => { rootB.add(box(0.05, 0.1, 0.36, mx, (X.oilPan.y + yFloor) / 2 + 0.02, 0), M.stand, 'socle'); rootB.add(box(0.07, 0.02, 0.4, mx, X.oilPan.y - 0.01, 0), M.iron, 'socle'); };
    mount(xl + 0.05); mount(L.xRear - 0.05); rootB.add(box(0.06, 0.14, 0.34, dx, (-dR + yFloor) / 2 - 0.03, 0), M.stand, 'socle');
    rootB.add(box(0.1, (-dR - 0.03 - yFloor), 0.34, dx, (yFloor + (-dR - 0.03)) / 2 + 0.0, 0), M.stand, 'socle');
    // règle graduée au sol
    for (let k = -4; k <= 4; k++) rootB.add(box(0.002, 0.001, 0.5, k * 0.1, yFloor + 0.0003, 0.0), M.dark, 'socle');
  }
  upd.push((s) => { X.flywheel.rotation.x = s.theta; });

  /* ---------- effets : braise des gaz, couleur du liquide, ventilateur, huile ---------- */
  const heat = new THREE.Color(), cold = new THREE.Color(0x2a8fd4), warm = new THREE.Color(0xd9402a), tmp = new THREE.Color();
  upd.push((s) => {
    heatColor((s.egt - 480) / 560, heat); M.hot.emissive.copy(heat); M.hot.emissiveIntensity = 1.2;
    M.coolant.color.copy(cold).lerp(warm, clamp((s.Tcool - 70) / 50, 0, 1)); M.coolant.emissive.copy(tmp.copy(M.coolant.color).multiplyScalar(0.18));
    M.oil.color.setRGB(0.7 - 0.2 * clamp((s.Toil - 60) / 80, 0, 1), 0.45 - 0.1 * clamp((s.Toil - 60) / 80, 0, 1), 0.1);
    const sp = s.fan ? 22 : 2.5; for (const f of X.fans) f.rotation.x += sp * (s.dt || 0.016);
    X.pump.rotation.x = s.theta * 0.8;
  });
  /* ---------- fumées et vapeur ---------- */
  {
    const N = 160, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), life = new Float32Array(N).fill(-1), vel = new Float32Array(N * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
    const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g2 = c.getContext('2d'); const gr = g2.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    const pm3 = new THREE.PointsMaterial({ size: 0.09, map: tex, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true, opacity: 0.8 });
    const pts = new THREE.Points(geo, pm3); pts.frustumCulled = false; root.add(pts); X.smoke = pts;
    let acc = 0; const spawn = (x, y, z, r, g2, b, vy, spread) => { for (let i = 0; i < N; i++) if (life[i] < 0) { life[i] = 1; pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; col[i * 3] = r; col[i * 3 + 1] = g2; col[i * 3 + 2] = b; vel[i * 3] = (Math.random() - 0.5) * spread; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = (Math.random() * 0.6 + 0.1) * spread * 2; return; } };
    upd.push((s) => {
      const dt = s.dt || 0.016; acc += dt;
      const tail = X.tail || { x: 0, y: yFloor, z: 0.5 };
      if (s.rpm > 100 && acc > 0.025) {
        acc = 0;
        if (s.smoke > 0.05) spawn(tail.x, tail.y, tail.z, 0.12, 0.12, 0.12, 0.25, 0.05); // fumée noire (richesse, diesel)
        if (s.oilBurn > 0.05) spawn(tail.x, tail.y, tail.z, 0.35, 0.45, 0.65, 0.22, 0.04);
        if (s.steam > 0.05) spawn(X.rad.x, X.rad.y + X.rad.h / 2, 0, 0.95, 0.95, 0.95, 0.4, 0.15);
        if (s.fail && s.t < 4) { spawn(tail.x * 0 + (Math.random() - 0.5) * 0.3, 0.1, 0.12, 0.1, 0.1, 0.1, 0.5, 0.3); }
      }
      for (let i = 0; i < N; i++) if (life[i] >= 0) { life[i] -= dt * 0.45; if (life[i] < 0) { pos[i * 3 + 1] = -99; continue; } pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt; col[i * 3] *= 1; }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    });
    // flammes de pétarade au bout de l'échappement : gerbe orange, cœur blanc, lumière dans la pièce
    const tl = X.tail || { x: 0, y: 0, z: 0 }, fm = () => new THREE.MeshBasicMaterial({ color: 0xff9a3a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.34, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.17), fm()), core = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.2, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.1), fm());
    core.material.color.set(0xfff0c8); for (const m of [fl, core]) { m.position.set(tl.x, tl.y, tl.z); m.renderOrder = 9; root.add(m); }
    const pl = new THREE.PointLight(0xff8a30, 0, 1.6, 2); pl.position.set(tl.x, tl.y + 0.03, tl.z + 0.08); root.add(pl);
    X.pop = fl; let amt = 0;
    upd.push((s) => {
      const m = s.flames === false ? 0 : (s.pop || 0); amt = Math.max(m, amt * 0.8); const big = s.popLvl >= 4 ? 1.7 : s.popLvl >= 3 ? 1.2 : 0.8;
      for (const q of [fl, core]) { q.material.opacity = clamp(amt * 1.3, 0, 0.95); q.scale.set(1 + amt * 1.4 * big, 1 + amt * 1.4 * big, (0.4 + amt * 3.4 * big) * (0.85 + Math.random() * 0.3)); }
      pl.intensity = amt * (s.popLvl >= 3 ? 5 : 2.5);
    });
  }
  for (const bk of banks) bk.batch.flush(bk.g, tag);
  void lerp; void cylY; void rectPath; void rectShape; void D2R;
  // le lot du repère du moteur est évacué par l'appelant (rootBatch)
  rootB_add_compat(X);
}
/* rootBatch.add(geo, mat, slot) : même signature que Batch.add (les appels ci-dessus s'écrivent rootB.add(geo, mat, slot)) */
function rootB_add_compat() { /* rien : Batch.add convient déjà */ }
