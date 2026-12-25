/* Outils de modélisation par code : matières, primitives, fusion des maillages fixes par matière et par emplacement de pièce. */
import * as THREE from 'three';
import '../../../../assets/props-kit.js';
const PK = PropsKit(THREE);
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const D2R = Math.PI / 180;
const std = (o) => new THREE.MeshStandardMaterial(o);

/* matières de l'atelier : acier bleui, alu brossé, fonte, coupe (surface sectionnée, teinte « bleu de revenu »), caoutchouc */
export function makeMats() {
  const m = {
    steel: std({ color: 0xa5adb5, metalness: 0.9, roughness: 0.32 }),
    chrome: std({ color: 0xdfe5ea, metalness: 1, roughness: 0.12 }),
    alu: std({ color: 0xc2c8ce, metalness: 0.85, roughness: 0.38 }),
    aluDark: std({ color: 0x7c848b, metalness: 0.8, roughness: 0.45 }),
    iron: std({ color: 0x4c5156, metalness: 0.7, roughness: 0.55 }),
    cut: std({ color: 0x3b5367, metalness: 0.35, roughness: 0.55, emissive: 0x0b1620, emissiveIntensity: 0.7 }),
    cutHead: std({ color: 0x4a6076, metalness: 0.35, roughness: 0.5, emissive: 0x0b1620, emissiveIntensity: 0.7 }),
    back: std({ color: 0x1c2229, metalness: 0.5, roughness: 0.7 }),
    liner: std({ color: 0x8a939b, metalness: 0.95, roughness: 0.22, side: THREE.DoubleSide }),
    dark: std({ color: 0x1a1c1f, metalness: 0.4, roughness: 0.7 }),
    black: std({ color: 0x0e0f11, metalness: 0.2, roughness: 0.8 }),
    rubber: std({ color: 0x17181a, metalness: 0, roughness: 0.95 }),
    brass: std({ color: 0xb59a5a, metalness: 0.9, roughness: 0.3 }),
    copper: std({ color: 0xb4694a, metalness: 0.9, roughness: 0.3 }),
    bronze: std({ color: 0xc19a62, metalness: 0.8, roughness: 0.35 }),
    ceramic: std({ color: 0xd9d3c3, metalness: 0.2, roughness: 0.45 }),
    carbon: std({ color: 0x15171a, metalness: 0.5, roughness: 0.35 }),
    paint: std({ color: 0x6a2420, metalness: 0.5, roughness: 0.4 }),
    paintBlue: std({ color: 0x1f4a73, metalness: 0.5, roughness: 0.4 }),
    plastic: std({ color: 0x262a2e, metalness: 0.1, roughness: 0.6 }),
    coolant: std({ color: 0x3aa0d8, metalness: 0, roughness: 0.2, transparent: true, opacity: 0.55, emissive: 0x0a3550, emissiveIntensity: 0.6, side: THREE.DoubleSide }),
    oil: std({ color: 0xb2731a, metalness: 0, roughness: 0.2, transparent: true, opacity: 0.8, emissive: 0x3a2204, emissiveIntensity: 0.5 }),
    glassy: std({ color: 0x9fc4d6, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }),
    fuel: std({ color: 0xd9a233, metalness: 0, roughness: 0.3, transparent: true, opacity: 0.5, depthWrite: false }),
    floor: std({ color: 0x15181b, metalness: 0.2, roughness: 0.85 }),
    stand: std({ color: 0x23282d, metalness: 0.6, roughness: 0.5 }),
  };
  /* braise : émissive, sans éclairage, teintée par la température à chaque image */
  m.hot = std({ color: 0x2a1308, metalness: 0.6, roughness: 0.5, emissive: 0x000000 });
  m.flame = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  m.spray = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  m.spark = new THREE.MeshBasicMaterial({ color: 0xdff1ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const k in m) m[k].userData.noLod = true;
  return m;
}

/* géométrie positionnée : translation, puis rotation (radians, ordre XYZ), échelle facultative */
export function place(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s)));
  return g;
}
export const box = (w, h, d, ...p) => place(PK.soft(w, h, d, Math.min(0.008, Math.min(w, h, d) * 0.16)), ...p);
export const cylY = (r0, r1, h, seg = 24, ...p) => place(new THREE.CylinderGeometry(r1, r0, h, seg), ...p); // r0 en bas, r1 en haut, axe Y
export const cylX = (r0, r1, len, seg = 24, ...p) => place(new THREE.CylinderGeometry(r1, r0, len, seg).rotateZ(-Math.PI / 2), ...p); // axe X
export const cylZ = (r0, r1, len, seg = 24, ...p) => place(new THREE.CylinderGeometry(r1, r0, len, seg).rotateX(Math.PI / 2), ...p); // axe Z
export const sphere = (r, seg = 16, ...p) => place(new THREE.SphereGeometry(r, seg, Math.max(8, seg >> 1)), ...p);
export const torusX = (R, t, seg = 28, ...p) => place(new THREE.TorusGeometry(R, t, 10, seg).rotateY(Math.PI / 2), ...p); // anneau d'axe X
/* révolution autour de Y d'un profil [[rayon, y], ...] */
export const lathe = (pts, seg = 28, ...p) => place(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), ...p);
/* tube le long de points */
export const tube = (pts, r, seg = 40, rad = 10, closed = false, ...p) => place(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), closed, 'catmullrom', 0.3), seg, r, rad, closed), ...p);
/* hélice (ressort) d'axe Y, de y = 0 à 1 */
export function spring(r, wire, turns, seg = 90) {
  const pts = []; for (let i = 0; i <= seg; i++) { const t = i / seg, a = t * turns * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, t, Math.sin(a) * r)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg * 2, wire, 5, false);
}
/* forme plane extrudée (profil dans XY, épaisseur le long de Z, de zFrom à zFrom + depth) */
export const extrude = (shape, depth, zFrom = 0) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, zFrom); return g; };
export const poly = (pts) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
export const rectPath = (x0, y0, x1, y1) => { const p = new THREE.Path(); p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, y1); p.lineTo(x0, y1); p.closePath(); return p; };
export const rectShape = (x0, y0, x1, y1) => { const s = new THREE.Shape(); s.moveTo(x0, y0); s.lineTo(x1, y0); s.lineTo(x1, y1); s.lineTo(x0, y1); s.closePath(); return s; };

/* lot de maillages fixes : fusionnés par matière et par pièce, pour tenir sous 700 appels de dessin */
export class Batch {
  constructor() { this.map = new Map(); }
  add(geo, mat, slot = 'fixe') {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const key = mat.uuid + '|' + slot; let e = this.map.get(key); if (!e) this.map.set(key, e = { mat, slot, list: [] }); e.list.push(g);
  }
  flush(parent, tag) {
    for (const { mat, slot, list } of this.map.values()) {
      const m = new THREE.Mesh(mergeGeometries(list, false), mat); m.castShadow = m.receiveShadow = true; parent.add(m); tag(m, slot); list.forEach((g) => g.dispose());
    }
    this.map.clear();
  }
}
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* couleur de braise selon la température des gaz (0..1) */
export function heatColor(t, out = new THREE.Color()) {
  t = clamp(t, 0, 1);
  if (t < 0.25) return out.setRGB(0, 0, 0);
  const k = (t - 0.25) / 0.75; return out.setRGB(Math.min(1, k * 2.2) * 0.9, Math.max(0, k * 1.1 - 0.25) * 0.55, Math.max(0, k - 0.8) * 0.8);
}
