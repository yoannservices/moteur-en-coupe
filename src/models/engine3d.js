/* Moteur en coupe, modélisé par code. Un banc = un groupe tourné autour de l'axe du vilebrequin (X). Chaque banc est coupé dans le plan
   qui contient son axe de cylindres et l'axe du vilebrequin : la moitié côté spectateur est ôtée et la surface sectionnée dessinée en
   « bleu de revenu ». Tout ce qui est mobile (pistons, bielles, vilebrequin, soupapes, ressorts, arbres à cames, courroie) est animé.
   Repère : X le long du vilebrequin (centré), Y vers le haut (axe du vilebrequin à y = 0), Z vers le spectateur. */
import * as THREE from 'three';
import { Batch, makeMats, place, box, cylY, cylX, cylZ, torusX, lathe, tube, spring, extrude, poly, rectPath, rectShape, D2R, clamp, lerp } from './kit.js';
import { buildSystems } from './systems.js';
import { displacement } from '../data/engines.js';

const CAM_DUR = [236, 252, 268, 284];

export function buildEngine(E, cfg, tune) {
  const M = makeMats(), root = new THREE.Group(), slotMeshes = {}, anim = [];
  const tag = (m, slot) => { m.userData.slot = slot; (slotMeshes[slot] ||= []).push(m); return m; };
  const o = (id) => tune.parts[id] || 0;
  const B = E.bore, S = E.stroke, r = S / 2, Lr = E.rod, u = B / 0.085, P = Math.max(E.pitch, B + 0.011);
  const nRank = Math.max(...E.cyl.map((c) => c.x)) + 1, xOf = (k) => (k - (nRank - 1) / 2) * P, Lx = nRank * P + 0.022;
  const comp = 0.034 * u, yDeck = r + Lr + comp + 0.001, banked = E.banks.length > 1;
  const yb = Lr - r - 0.44 * B;                       // bas de l'alésage (jupe du piston au point mort bas)
  const y0 = banked ? Math.max(yb, r + 0.02) : -(r + 0.055);
  const zb = Math.max(B / 2 + 0.028, r + 0.05);
  const yST = yDeck + 0.15 * u, yPt = yDeck + 0.05 * u, rbCam = 0.013 * u, lift = 0.0105 * u, yBT = yST + 0.01, yCam = yBT + rbCam, yCover = yCam + 0.034 * u;
  const vOff = 0.27 * B, vR = 0.2 * B;
  const L = { B, S, r, Lr, u, P, nRank, Lx, comp, yDeck, yb, y0, zb, yST, yPt, yCam, yCover, lift, vOff, banked, xOf, xFront: -Lx / 2 - 0.03 * u, xRear: Lx / 2 };
  const cyl = E.cyl.map((c, i) => ({ i, num: i + 1, b: c.b, rank: c.x, x: xOf(c.x), f: c.f }));
  const X = { E, cfg, tune, M, root, L, cyl, anim, tag, slotMeshes, o, THREE, u, banks: [], mat: M };
  const camDir = new THREE.Vector3(0, 0.35, 1).normalize();
  // pièces : visuels selon le niveau choisi
  const pistonMat = [M.alu, M.bronze, M.ceramic, M.ceramic][o('pistons')];
  const rodMat = [M.steel, M.steel, M.chrome, M.bronze][o('bielles')];
  const crkMat = [M.iron, M.steel, M.chrome][o('vilo')];
  const dur = CAM_DUR[o('cames')], camHalf = dur / 4;
  const bump = (a, hw) => { const t = Math.abs(a) / hw; return t >= 1 ? 0 : Math.pow(0.5 * (1 + Math.cos(Math.PI * t)), 1.25); };

  /* ---------- bancs ---------- */
  X.banks = E.banks.map((angDeg, b) => {
    const ang = angDeg * D2R, n = new THREE.Vector3(0, -Math.sin(ang), Math.cos(ang)), sg = n.dot(camDir) >= 0 ? 1 : -1;
    const g = new THREE.Group(); g.rotation.x = ang; g.scale.z = sg; root.add(g);
    return { g, ang, sg, batch: new Batch(), cyls: cyl.filter((c) => c.b === b) };
  });
  const rootBatch = new Batch(); X.rootBatch = rootBatch;

  for (const bk of X.banks) {
    const { g, batch, cyls } = bk, xs = cyls.map((c) => c.x), xmin = Math.min(...xs), xmax = Math.max(...xs);
    const ew = (P - B) / 2 + 0.006, hz = 0.006;
    const addCut = (shape, z0, mat, slot) => { batch.add(extrude(shape, hz, z0), mat, slot); };
    /* bloc : montants entre alésages (coupe + corps), fond et parois */
    const jackY1 = yDeck - 0.007, jackY0 = yDeck - 0.5 * (yDeck - yb);
    const pillar = (xa, xb, last) => {
      const w1 = xb - xa, xm = (xa + xb) / 2, w2 = Math.min(0.016, w1);
      const pts = banked || last ? [[xa, yDeck], [xb, yDeck], [xb, y0], [xa, y0]] : [[xa, yDeck], [xb, yDeck], [xb, yb], [xm + w2 / 2, yb], [xm + w2 / 2, y0], [xm - w2 / 2, y0], [xm - w2 / 2, yb], [xa, yb]];
      const sh = poly(pts); if (w1 > 0.011) sh.holes.push(rectPath(xa + 0.0035, jackY0, xb - 0.0035, jackY1));
      return { sh, xa, xb, w1 };
    };
    const pill = [];
    pill.push(pillar(xmin - B / 2 - ew, xmin - B / 2, true));
    for (let j = 0; j < cyls.length - 1; j++) pill.push(pillar(cyls[j].x + B / 2, cyls[j + 1].x - B / 2, false));
    pill.push(pillar(xmax + B / 2, xmax + B / 2 + ew, true));
    for (const p of pill) {
      addCut(p.sh, -hz, M.cut, 'bloc');
      batch.add(extrude(p.sh, zb - hz - 0.0004, -zb), M.back, 'bloc');
      if (p.w1 > 0.011) batch.add(place(new THREE.PlaneGeometry(p.w1 - 0.007, jackY1 - jackY0), 0, 0, 0), M.coolant, 'refroid'); // positionné plus bas
      if (p.w1 > 0.011) { const gg = new THREE.PlaneGeometry(p.w1 - 0.007, jackY1 - jackY0); gg.translate((p.xa + p.xb) / 2, (jackY0 + jackY1) / 2, -hz - 0.0006); batch.add(gg, M.coolant, 'refroid'); }
    }
    // dernier ajout parasite : les plans créés à l'origine ci-dessus sont retirés (on garde seulement les plans positionnés)
    const bl = batch.map.get(M.coolant.uuid + '|refroid'); if (bl) bl.list = bl.list.filter((gg, i) => i % 2 === 1);
    // fond et dessus de bloc (face arrière), joint
    batch.add(place(new THREE.PlaneGeometry(xmax - xmin + B + 2 * ew, yDeck - y0), (xmin + xmax) / 2, (yDeck + y0) / 2, -zb), M.back, 'bloc');
    /* chemises : demi-cylindres côté fond */
    for (const c of cyls) {
      const ln = new THREE.CylinderGeometry(B / 2 - 0.0004, B / 2 - 0.0004, yDeck - yb, 40, 1, true, Math.PI / 2, Math.PI); ln.translate(c.x, (yDeck + yb) / 2, 0); batch.add(ln, M.liner, 'bloc');
      // stries d'honage : anneaux sombres au niveau des segments
      for (let k = 0; k < 3; k++) batch.add(place(new THREE.TorusGeometry(B / 2 - 0.0003, 0.0004, 4, 28, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI), c.x, yDeck - 0.012 - k * 0.011, 0, 0, Math.PI, 0), M.dark, 'bloc');
    }
    /* culasse : coupe avec chambres, conduits et cavité de distribution */
    const hx0 = xmin - B / 2 - ew, hx1 = xmax + B / 2 + ew, hs = rectShape(hx0, yDeck, hx1, yCover);
    for (const c of cyls) {
      const x = c.x, ch = [[x - 0.47 * B, yDeck + 0.0006], [x + 0.47 * B, yDeck + 0.0006], [x + 0.47 * B, yDeck + 0.006 * u], [x + vOff + 0.16 * B, yDeck + 0.012 * u], [x + vOff + 0.16 * B, yDeck + 0.034 * u],
        [x + vOff - 0.16 * B, yDeck + 0.034 * u], [x + vOff - 0.16 * B, yDeck + 0.018 * u], [x, yDeck + 0.019 * u], [x - vOff + 0.16 * B, yDeck + 0.018 * u], [x - vOff + 0.16 * B, yDeck + 0.034 * u],
        [x - vOff - 0.16 * B, yDeck + 0.034 * u], [x - vOff - 0.16 * B, yDeck + 0.012 * u], [x - 0.47 * B, yDeck + 0.006 * u]];
      hs.holes.push(new THREE.Path(ch.map(([a, b2]) => new THREE.Vector2(a, b2))));
    }
    hs.holes.push(rectPath(hx0 + 0.014, yPt + 0.001, hx1 - 0.014, yCover - 0.011));
    batch.add(extrude(hs, hz, -hz), M.cutHead, 'culasse'); batch.add(extrude(hs, zb - hz - 0.0004, -zb), M.back, 'culasse');
    batch.add(place(new THREE.PlaneGeometry(hx1 - hx0, yCover - yDeck), (hx0 + hx1) / 2, (yDeck + yCover) / 2, -zb), M.back, 'culasse');
    // joint de culasse (trait sombre) et couvre-culasse
    batch.add(box(hx1 - hx0, 0.0032, hz + 0.001, (hx0 + hx1) / 2, yDeck, -hz / 2), M.dark, o('joint') > 0 ? 'joint' : 'joint');
    const cover = o('culasse') >= 2 ? M.paint : M.aluDark;
    batch.add(box(hx1 - hx0 + 0.008, 0.012, zb + 0.012, (hx0 + hx1) / 2, yCover + 0.005, -zb / 2 + 0.005), cover, 'culasse');
    bk.hx0 = hx0; bk.hx1 = hx1;

    /* soupapes, ressorts, poussoirs */
    const camG = [];
    const nCam = E.cams, camZ = nCam === 2 ? [-0.03 * u, 0.03 * u] : [0];
    const vm = o('soupapes') === 2 ? M.chrome : M.steel;
    const stemLen = (yST + 0.014) - yDeck;
    const valveGeo = () => { const gg = cylY(0.0032 * u, 0.0032 * u, stemLen, 8, 0, stemLen / 2, 0); const hd = lathe([[0, 0], [vR * 1.02, 0], [vR * 0.9, 0.0016], [0.0045 * u, 0.007 * u], [0.0032 * u, 0.01 * u]], 22); hd.rotateX(Math.PI); return mergeG([gg, hd]); };
    const retGeo = () => cylY(0.0095 * u, 0.0095 * u, 0.004, 14, 0, stemLen - 0.0108, 0);
    const spGeo = spring(0.0085 * u, 0.0011 * u, 7.5, 60);
    bk.cyls.forEach((c) => {
      c.parts = { };
      for (const side of [0, 1]) {
        const vx = c.x + (side ? vOff : -vOff), v = new THREE.Mesh(mergeG([valveGeo(), retGeo()]), vm); v.position.set(vx, yDeck, 0); v.castShadow = true; g.add(v); tag(v, 'soupapes');
        const bucket = new THREE.Mesh(cylY(0.0105 * u, 0.0105 * u, 0.011, 16), M.alu); bucket.position.set(vx, yBT - 0.0055, 0); g.add(bucket); tag(bucket, 'ressorts');
        const sp = new THREE.Mesh(spGeo, M.steel); sp.position.set(vx, yPt, 0); g.add(sp); tag(sp, 'ressorts');
        // guide et siège (fixes)
        batch.add(cylY(0.0065 * u, 0.0065 * u, yPt - yDeck - 0.012 * u, 10, vx, (yPt + yDeck + 0.012 * u) / 2, 0), M.bronze, 'culasse');
        batch.add(cylY(0.016 * u, 0.016 * u, 0.0035, 14, vx, yPt + 0.0015, 0), M.aluDark, 'ressorts');
        c.parts[side ? 'ev' : 'iv'] = v; c.parts[side ? 'eb' : 'ib'] = bucket; c.parts[side ? 'es' : 'is'] = sp;
      }
    });
    /* arbres à cames : un arbre par rangée de lobes (admission / échappement), demi-vitesse */
    for (let k = 0; k < nCam; k++) {
      const geos = [cylX(0.0075 * u, 0.0075 * u, hx1 - hx0 - 0.02, 14, (hx0 + hx1) / 2, 0, 0)];
      for (const c of bk.cyls) {
        for (const side of [0, 1]) {
          if (nCam === 2 && side !== k) continue;
          const a0 = side ? 270 : 450, delta = -((c.f + a0) / 2) * D2R, vx = c.x + (side ? vOff : -vOff), pts = [];
          for (let i = 0; i < 90; i++) { const be = (i / 90) * 360, bw = ((be + 180) % 360) - 180, rho = rbCam + lift * bump(bw, camHalf); const bb = be * D2R; pts.push([rho * Math.sin(bb), -rho * Math.cos(bb)]); }
          const lg = extrude(poly(pts), 0.012 * u, -0.006 * u).rotateY(Math.PI / 2).translate(vx, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(delta)); geos.push(lg);
        }
      }
      const cm = new THREE.Mesh(mergeG(geos), o('cames') > 1 ? M.chrome : M.steel); cm.position.set(0, yCam, camZ[k]); g.add(cm); tag(cm, 'cames'); camG.push(cm);
      // tourillons
      for (const xj of [hx0 + 0.018, hx1 - 0.018]) batch.add(cylX(0.011 * u, 0.011 * u, 0.012, 16, xj, yCam, camZ[k]), M.aluDark, 'cames');
    }
    bk.camG = camG; bk.camZ = camZ;

    /* pistons, axes, bielles */
    const pistonProfile = () => { // demi-coque creuse de la jupe (côté fond), demi-révolution
      const R = B / 2 - 0.0006, t = 0.0045 * u, top = comp, bot = -0.43 * B, ti = top - 0.012 * u;
      return [[R, bot], [R, top - 0.002], [R - 0.003, top], [0.008, top + 0.0008 * u], [0.0, top], [0.0, ti + 0.004], [R - t - 0.001, ti], [R - t, bot]];
    };
    const sectShape = () => { // coupe du piston dans le plan du spectateur : parois, culasse du piston et bossages d'axe
      const R = B / 2 - 0.0006, t = 0.0045 * u, top = comp, bot = -0.43 * B, ti = top - 0.012 * u, bo = 0.024 * u;
      const sh = poly([[-R, bot], [-R, top - 0.002], [-R + 0.003, top], [R - 0.003, top], [R, top - 0.002], [R, bot], [R - t, bot], [R - t, ti], [R - 0.014 * u, ti], [R - 0.014 * u, -bo * 0.35 - 0.0095 * u], [bo * 0.0 + 0.0095 * u + 0.012, -0.012], [0.0, -0.012], [-0.0095 * u - 0.012, -0.012], [-R + 0.014 * u, -bo * 0.35 - 0.0095 * u], [-R + 0.014 * u, ti], [-R + t, ti], [-R + t, bot]]);
      return sh;
    };
    for (const c of bk.cyls) {
      const pg = new THREE.Group(); g.add(pg);
      const half = new THREE.LatheGeometry(pistonProfile().map(([a, b2]) => new THREE.Vector2(a, b2)), 36, Math.PI / 2, Math.PI);
      const rings = [0.002, -0.0045, -0.011].map((y2) => place(new THREE.TorusGeometry(B / 2 - 0.0005, 0.0012 * u, 5, 28, Math.PI).rotateX(Math.PI / 2), 0, comp - 0.012 * u + y2 * 0 - (comp > 0 ? (2 - [0.002, -0.0045, -0.011].indexOf(y2)) * 0.0 : 0), 0));
      void rings;
      const body = new THREE.Mesh(half, pistonMat); body.material = pistonMat.clone(); body.material.side = THREE.DoubleSide; body.castShadow = true; pg.add(body); tag(body, 'pistons');
      const ringG = [];
      for (let k = 0; k < 3; k++) ringG.push(place(new THREE.TorusGeometry(B / 2 - 0.0006, 0.0013 * u, 5, 28, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI), 0, comp - 0.0045 - k * 0.0062 * u, 0, 0, Math.PI, 0));
      const rm = new THREE.Mesh(mergeG(ringG), M.dark); pg.add(rm); tag(rm, 'pistons');
      const cap = new THREE.Mesh(extrude(sectShape(), 0.004, 0), pistonMat === M.ceramic ? M.ceramic : M.cut); pg.add(cap); tag(cap, 'pistons');
      const pin = new THREE.Mesh(extrude(rectShape(-0.0, 0, 0, 0), 0.001, 0), M.chrome); void pin;
      const pinM = new THREE.Mesh(cylX(0.0075 * u, 0.0075 * u, B * 0.78, 14), M.chrome); pg.add(pinM); tag(pinM, 'pistons');
      // pastille de la coupe de l'axe
      const pinDisc = new THREE.Mesh(new THREE.CircleGeometry(0.0072 * u, 18).translate(0, 0, 0.0046), M.chrome); pg.add(pinDisc); tag(pinDisc, 'pistons');
      c.pg = pg;
      // bielle : profil dans le plan du balancement (axes Z et Y), épaisseur le long de X
      const rg = new THREE.Group(); g.add(rg);
      const bw = 0.026 * u, sw = 0.0145 * u, rs = new THREE.Shape();
      rs.moveTo(-sw, Lr); rs.lineTo(-0.009 * u, Lr * 0.55); rs.lineTo(-0.0108 * u, bw * 1.3); rs.lineTo(-bw, 0.0); rs.lineTo(-bw * 0.9, -bw * 0.8); rs.lineTo(bw * 0.9, -bw * 0.8); rs.lineTo(bw, 0.0); rs.lineTo(0.0108 * u, bw * 1.3); rs.lineTo(0.009 * u, Lr * 0.55); rs.lineTo(sw, Lr); rs.closePath();
      rs.holes.push(new THREE.Path().absarc(0, 0, 0.0165 * u, 0, Math.PI * 2, true), new THREE.Path().absarc(0, Lr, 0.0085 * u, 0, Math.PI * 2, true));
      const rodG = extrude(rs, 0.0155 * u, -0.00775 * u).rotateY(Math.PI / 2);
      const rod = new THREE.Mesh(rodG, rodMat); rod.castShadow = true; rg.add(rod); tag(rod, 'bielles');
      const rcap = new THREE.Mesh(box(0.0155 * u, 0.012, bw * 1.5, 0, -bw * 0.55, 0), o('bielles') > 0 ? M.chrome : M.iron); rg.add(rcap); tag(rcap, 'bielles');
      for (const dz of [-1, 1]) { const bolt = new THREE.Mesh(cylX(0.0032 * u, 0.0032 * u, 0.028 * u, 8, 0, -bw * 0.55, dz * bw * 0.7), M.black); rg.add(bolt); }
      c.rg = rg;
      // flamme, injection, étincelle (matières propres au cylindre)
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(B * 0.93, 1, 1, 1), M.flame.clone()); fl.position.z = -0.0014; fl.renderOrder = 5; g.add(fl); c.flame = fl;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.0085 * u, 0.05 * u, 12, 1, true).translate(0, -0.025 * u, 0), M.spray.clone()); sp.renderOrder = 6; g.add(sp); c.spray = sp;
      const sk = new THREE.Mesh(new THREE.SphereGeometry(0.0055 * u, 10, 8), M.spark.clone()); sk.position.set(c.x, yDeck + 0.0155 * u, 0.001); sk.renderOrder = 7; g.add(sk); c.spark = sk;
    }
    batch.flush(g, tag);
  }

  /* ---------- vilebrequin (repère du moteur, tourne autour de X) ---------- */
  const crank = new THREE.Group(); root.add(crank); X.crank = crank;
  {
    const geos = [], seen = new Map();
    const pinX = new Map(); // un maneton par groupe de cylindres partageant la même position
    for (const c of cyl) {
      const bk = X.banks[c.b], p = bk.ang - (c.f % 360) * D2R, key = c.rank + ':' + ((Math.round(((p % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) * 100)) / 100);
      let px = c.x; for (const q of cyl) { if (q !== c && q.rank === c.rank && q.b !== c.b) { const pq = X.banks[q.b].ang - (q.f % 360) * D2R, d = Math.abs(((p - pq) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI); if (d > 0.05) px = c.x + (c.b - (X.banks.length - 1) / 2) * 0.0115 * u; } }
      c.pin = { p, x: px }; c.pinKey = key; if (!pinX.has(key + ':' + px.toFixed(4))) pinX.set(key + ':' + px.toFixed(4), c);
    }
    const journals = new Set(); for (const k of [...Array(nRank + 1).keys()]) journals.add(xOf(0) - P / 2 + k * P);
    for (const xj of journals) geos.push(cylX(0.0225 * u, 0.0225 * u, 0.018 * u, 20, xj, 0, 0));
    geos.push(cylX(0.0225 * u, 0.0225 * u, Lx + 0.14 * u, 20, 0, 0, 0)); // arbre
    const web = (xw, p, big) => {
      const rw = r + 0.015 * u, sh = new THREE.Shape(); // bras + contrepoids
      sh.absarc(0, 0, 0.026 * u, 0, Math.PI * 2, false);
      const g2 = new THREE.ExtrudeGeometry(sh, { depth: 0.008 * u, bevelEnabled: false, curveSegments: 12 });
      const arm = new THREE.Shape(); arm.moveTo(-0.017 * u, 0); arm.lineTo(-0.017 * u, r); arm.absarc(0, r, 0.017 * u, Math.PI, 0, true); arm.lineTo(0.017 * u, 0); arm.closePath();
      const ga = new THREE.ExtrudeGeometry(arm, { depth: 0.008 * u, bevelEnabled: false, curveSegments: 10 });
      const cw = new THREE.Shape(); const a0 = Math.PI * 0.72; cw.moveTo(0, 0); cw.absarc(0, 0, rw + 0.008 * u, -Math.PI / 2 - a0 / 2, -Math.PI / 2 + a0 / 2, false); cw.closePath();
      const gc = new THREE.ExtrudeGeometry(cw, { depth: 0.008 * u, bevelEnabled: false, curveSegments: 14 });
      const w = mergeG([g2, ga, gc].map((gg) => gg.rotateY(Math.PI / 2))); // l'extrusion suit X
      w.translate(xw - 0.004 * u, 0, 0); w.applyMatrix4(new THREE.Matrix4().makeRotationX(p)); void big; return w;
    };
    for (const c of pinX.values()) {
      const { p, x } = c.pin, py = r * Math.cos(p), pz = r * Math.sin(p);
      geos.push(cylX(0.0185 * u, 0.0185 * u, 0.024 * u, 18, x, py, pz));
      geos.push(web(x - 0.0165 * u, p), web(x + 0.0165 * u, p));
    }
    const cm = new THREE.Mesh(mergeG(geos), crkMat); cm.castShadow = true; crank.add(cm); tag(cm, 'vilo');
  }
  buildSystems(X);
  rootBatch.flush(root, tag);

  /* ---------- animation ---------- */
  const flameCol = new THREE.Color(), tmp = new THREE.Color();
  const upd = (s) => {
    const th = s.theta, run = s.rpm > 60;
    crank.rotation.x = th;
    for (const bk of X.banks) {
      for (const cm of bk.camG) cm.rotation.x = th / 2;
      for (const c of bk.cyls) {
        const phi = th - c.f * D2R, cp = r * Math.cos(phi), sp = r * Math.sin(phi);
        const yp = cp + Math.sqrt(Lr * Lr - sp * sp);
        c.pg.position.set(c.x, yp, 0); c.rg.position.set(c.pin ? c.pin.x : c.x, cp, sp);
        c.rg.rotation.x = Math.atan2(-sp, yp - cp); // le profil de la bielle va vers +Y ; une rotation de a autour de X l'envoie vers (cos a, sin a)
        const al = (((th / D2R - c.f) % 720) + 720) % 720;
        const li = lift * bump(al - 450, camHalf * 2), le = lift * bump(al - 270, camHalf * 2);
        c.parts.iv.position.y = yDeck - li; c.parts.ev.position.y = yDeck - le;
        c.parts.ib.position.y = yBT - 0.0055 - li; c.parts.eb.position.y = yBT - 0.0055 - le;
        const sc = (yBT - 0.014 - yPt - 0.0 - 0.0) ; c.parts.is.scale.y = Math.max(0.02, sc - li - 0.002); c.parts.es.scale.y = Math.max(0.02, sc - le - 0.002);
        // combustion : 0° = point mort haut en début de détente
        const burn = al < 130 && run && !s.cut && !(s.fail && s.fail.kind === 'piston') ? Math.pow(Math.sin(Math.PI * clamp(al / 130, 0, 1)), 0.7) : 0;
        const q = (s.mf > 0.02 && ((c.i * 7 + Math.floor(th * 3)) % 10) / 10 < s.mf) ? 0 : 1;
        const inten = burn * q * clamp(0.35 + 0.75 * s.load, 0, 1);
        const fm = c.flame.material; fm.opacity = inten * 0.8;
        if (inten > 0.01) {
          const rich = clamp((1.02 - s.lam) * 4, 0, 1), blue = clamp((s.lam - 0.95) * 2.5, 0, 0.8);
          flameCol.setRGB(1, 0.62 + 0.3 * (1 - rich) * 0.5, 0.2 + 0.5 * blue); tmp.setRGB(0.7, 0.85, 1); flameCol.lerp(tmp, blue);
          if (s.diesel) flameCol.setRGB(1, 0.78, 0.45); if (s.knock > 0.2) flameCol.lerp(tmp.setRGB(1, 1, 1), clamp(s.knock / 4, 0, 1));
          fm.color.copy(flameCol);
        }
        const ytop = yDeck + 0.012 * u, h = Math.max(0.001, ytop - (yp + comp)); c.flame.scale.y = h; c.flame.position.set(c.x, yp + comp + h / 2, -0.0014);
        // injection : fenêtre d'admission (essence indirecte) ou fin de compression (diesel / direct)
        let spo = 0;
        if (run && !s.cut) {
          if (s.diesel) spo = al > 700 || al < 12 ? s.duty * 1.2 : 0; else if (s.direct) spo = al > 395 && al < 470 ? 1 : 0; else spo = al > 380 && al < 470 ? 1 : 0;
        }
        c.spray.material.opacity = clamp(spo * (0.15 + s.duty * 0.6), 0, 0.7);
        if (s.diesel || s.direct) { c.spray.position.set(c.x, yDeck + 0.018 * u, 0); c.spray.scale.set(1.5, 0.7, 1.5); } else { c.spray.position.set(c.x - vOff, yDeck + 0.06 * u, 0); c.spray.rotation.z = 0; c.spray.scale.set(0.8, 1, 0.8); }
        const adv = ((((al + s.adv) % 720) + 720) % 720);
        c.spark.material.opacity = run && !s.diesel && adv < 7 && q ? 0.95 : 0;
      }
    }
    // bielle projetée : la première bielle perce le bloc, côté spectateur
    if (s.fail && s.fail.kind === 'rod') { const c0 = cyl[0], c = X.banks[c0.b].cyls[0]; c.rg.position.set(c.x, y0 + 0.02, 0.1); c.rg.rotation.x = 1.15; c.pg.position.y = yDeck - 0.03; }
    X.updateSystems(s);
  };
  const hlCache = new Map();
  const hlMat = (m) => { let h = hlCache.get(m); if (!h) { h = m.clone(); h.userData = { ...m.userData, hl: true }; if (h.emissive) { h.emissive = new THREE.Color(0x3d7fb0); h.emissiveIntensity = 0.55; } else h.color = new THREE.Color(0x6fb2e0); hlCache.set(m, h); } return h; };
  let hlSlot = null;
  const api = {
    group: root, L, E, slotMeshes, dispose() { root.traverse((ob) => { ob.geometry?.dispose?.(); }); },
    update(s) { upd(s); }, highlight(slot) {
      if (slot === hlSlot) return; if (hlSlot) for (const m of slotMeshes[hlSlot] || []) if (m.userData.baseMat) m.material = m.userData.baseMat;
      hlSlot = slot; if (slot) for (const m of slotMeshes[slot] || []) { m.userData.baseMat = m.userData.baseMat || m.material; m.material = hlMat(m.userData.baseMat); }
    },
    /* centre et rayon d'une pièce, pour recadrer la caméra */
    focus(slot) {
      const bb = new THREE.Box3(); root.updateMatrixWorld(true);
      for (const m of slotMeshes[slot] || []) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const q = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld); bb.union(q); }
      if (bb.isEmpty()) return null; const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3()); return { center: c, radius: Math.max(0.12, sz.length() / 2) };
    },
  };
  return api;
}

/* fusionne des géométries (non indexées, attributs communs) */
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export function mergeG(list) {
  const out = list.map((g) => { const n = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k); if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; });
  return mergeGeometries(out, false);
}
void lerp; void cylZ; void torusX; void tube; void displacement;
