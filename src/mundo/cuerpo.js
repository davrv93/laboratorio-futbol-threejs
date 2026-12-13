// cuerpo.js — Jugador modelado con código: UNA sola malla con piel continua y esqueleto.
//
// No carga ningún archivo de modelo. El cuerpo se arma con «tubos» de sección elíptica que
// siguen la anatomía (cadera, cintura, pecho, hombros caídos, bíceps, pantorrilla, tobillo),
// una cabeza esculpida desde una esfera (mandíbula, nariz, cejas, orejas, pelo) y botas.
// Cada vértice tiene pesos de piel repartidos entre dos huesos cerca de cada articulación,
// así rodillas, codos y hombros se doblan sin que se vean piezas sueltas.
// La animación (abajo, en animar) solo gira huesos: carrera, patada, estirada y barrida.

import * as THREE from 'three';
import { texturaCanvas } from '../motor/geometria.js';

const MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0 });
const PIELES = ['#e8b893', '#d39c75', '#b47a52', '#8a5636', '#64402a'];
const PELOS = ['#1b1410', '#33221a', '#4f3523', '#0e0e0f', '#6d5233'];

const ALTO_CADERA = 0.95;

// Huesos: nombre, padre, posición relativa al padre (reposo: de pie, brazos caídos, mirando a +Z).
const HUESOS = [
  ['pelvis', null, [0, ALTO_CADERA, 0]],
  ['torso', 'pelvis', [0, 0.05, 0]],
  ['cuello', 'torso', [0, 0.47, 0]],
  ['cabeza', 'cuello', [0, 0.08, 0.005]],
  ['hombroI', 'torso', [0.185, 0.415, 0]], ['codoI', 'hombroI', [0, -0.28, 0]],
  ['hombroD', 'torso', [-0.185, 0.415, 0]], ['codoD', 'hombroD', [0, -0.28, 0]],
  ['caderaI', 'pelvis', [0.09, -0.05, 0]], ['rodillaI', 'caderaI', [0, -0.43, 0]], ['tobilloI', 'rodillaI', [0, -0.40, 0]],
  ['caderaD', 'pelvis', [-0.09, -0.05, 0]], ['rodillaD', 'caderaD', [0, -0.43, 0]], ['tobilloD', 'rodillaD', [0, -0.40, 0]],
];
const IDX = Object.fromEntries(HUESOS.map((h, i) => [h[0], i]));

const suaveP = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const col = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const unir = (a, b, t) => (t <= 0 ? [[a, 1]] : t >= 1 ? [[b, 1]] : [[a, 1 - t], [b, t]]);

// Acumula partes; cada parte calcula sus normales por separado y luego se juntan.
class Malla {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.si = []; this.sw = []; this.idx = []; }
  parte() { return { p: [], c: [], w: [], i: [] }; }
  agregar(pt) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pt.p, 3));
    g.setIndex(pt.i); g.computeVertexNormals();
    const n = g.attributes.normal.array, base = this.pos.length / 3;
    for (let k = 0; k < pt.p.length / 3; k++) {
      this.pos.push(pt.p[k * 3], pt.p[k * 3 + 1], pt.p[k * 3 + 2]);
      this.nor.push(n[k * 3], n[k * 3 + 1], n[k * 3 + 2]);
      this.col.push(...pt.c[k]);
      const w = pt.w[k];
      for (let j = 0; j < 4; j++) { this.si.push(w[j] ? IDX[w[j][0]] : 0); this.sw.push(w[j] ? w[j][1] : 0); }
    }
    for (const i of pt.i) this.idx.push(base + i);
  }
  geometria() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx);
    return g;
  }
}

// Tubo de anillos elípticos. Cada anillo: { d, rx, rf, rb, c, w, os, of }
//   d = distancia a lo largo de «dir»; rx = radio lateral; rf/rb = radio hacia adelante/atrás;
//   os/of = corrimiento del centro; c = color [r,g,b]; w = pesos [[hueso, peso], …].
// Debe cumplirse s × f = dir para que las caras miren hacia afuera.
function tubo(M, { o, dir, s, f, anillos, lados = 16, tapaIni = false, tapaFin = false }) {
  const pt = M.parte(), filas = [];
  for (const a of anillos) {
    const cx = o[0] + dir[0] * a.d + s[0] * (a.os || 0) + f[0] * (a.of || 0);
    const cy = o[1] + dir[1] * a.d + s[1] * (a.os || 0) + f[1] * (a.of || 0);
    const cz = o[2] + dir[2] * a.d + s[2] * (a.os || 0) + f[2] * (a.of || 0);
    const fila = [];
    for (let i = 0; i < lados; i++) {
      const ang = (i / lados) * Math.PI * 2, cs = Math.cos(ang), sn = Math.sin(ang);
      const rx = a.rx * cs, rz = sn * (sn > 0 ? a.rf : (a.rb ?? a.rf));
      pt.p.push(cx + s[0] * rx + f[0] * rz, cy + s[1] * rx + f[1] * rz, cz + s[2] * rx + f[2] * rz);
      pt.c.push(a.c); pt.w.push(a.w);
      fila.push(pt.p.length / 3 - 1);
    }
    fila.centro = [cx, cy, cz]; fila.a = a;
    filas.push(fila);
  }
  for (let k = 0; k < filas.length - 1; k++) for (let i = 0; i < lados; i++) {
    const j = (i + 1) % lados, A = filas[k][i], B = filas[k][j], C = filas[k + 1][j], D = filas[k + 1][i];
    pt.i.push(A, B, C, A, C, D);
  }
  const tapa = (fila, signo) => {
    const r = Math.min(fila.a.rx, fila.a.rf) * 0.5, c = fila.centro;
    pt.p.push(c[0] + dir[0] * r * signo, c[1] + dir[1] * r * signo, c[2] + dir[2] * r * signo);
    pt.c.push(fila.a.c); pt.w.push(fila.a.w);
    const ci = pt.p.length / 3 - 1;
    for (let i = 0; i < lados; i++) { const j = (i + 1) % lados; if (signo < 0) pt.i.push(ci, fila[j], fila[i]); else pt.i.push(ci, fila[i], fila[j]); }
  };
  if (tapaIni) tapa(filas[0], -1);
  if (tapaFin) tapa(filas[filas.length - 1], 1);
  M.agregar(pt);
}

const ABAJO = { dir: [0, -1, 0], s: [1, 0, 0], f: [0, 0, 1] };

function texturaNumero(numero, color, borde) {
  return texturaCanvas(128, 128, (c, w, h) => {
    c.font = '800 88px system-ui, "Segoe UI", Roboto, Arial, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 8; c.strokeStyle = borde; c.lineJoin = 'round';
    c.strokeText(String(numero), w / 2, h / 2 + 4);
    c.fillStyle = color; c.fillText(String(numero), w / 2, h / 2 + 4);
  });
}

// opciones: { camiseta, detalle, short, medias, botas, guantes, numero, semilla }
export function crearCuerpo(o) {
  const sem = o.semilla;
  const PIEL = col(PIELES[sem % PIELES.length]);
  const PELO = col(PELOS[(sem * 7 + 3) % PELOS.length]);
  const CAM = col(o.camiseta), DET = col(o.detalle), SHO = col(o.short), MED = col(o.medias), BOT = col(o.botas);
  const MANO = o.guantes ? col(o.guantes) : PIEL;
  const fis = 0.94 + ((sem * 13) % 9) / 100;          // complexión: más delgado o más ancho
  const M = new Malla();

  // ---------- Torso: cadera con short, cintura, pecho, hombros caídos y cuello de la camiseta
  const wT = (y) => (y < 0.97 ? [['pelvis', 1]] : y < 1.08 ? unir('pelvis', 'torso', (y - 0.97) / 0.11) : y > 1.44 ? unir('torso', 'cuello', 0.3) : [['torso', 1]]);
  const T = [
    [0.80, 0.115, 0.08, 0.08, SHO], [0.86, 0.156, 0.098, 0.108, SHO], [0.93, 0.163, 0.097, 0.112, SHO], [0.985, 0.150, 0.093, 0.098, SHO],
    [1.005, 0.148, 0.094, 0.096, DET], [1.03, 0.146, 0.095, 0.092, CAM], [1.12, 0.150, 0.103, 0.094, CAM], [1.22, 0.163, 0.113, 0.100, CAM],
    [1.30, 0.174, 0.118, 0.104, CAM], [1.37, 0.182, 0.108, 0.102, CAM], [1.405, 0.186, 0.096, 0.092, CAM], [1.425, 0.17, 0.09, 0.087, CAM], [1.448, 0.138, 0.078, 0.078, CAM],
    [1.468, 0.08, 0.068, 0.07, DET], [1.476, 0.064, 0.058, 0.06, DET],
  ];
  tubo(M, { o: [0, 0, 0], dir: [0, 1, 0], s: [1, 0, 0], f: [0, 0, -1], lados: 24, tapaIni: true, tapaFin: true,
    anillos: T.map(([y, rx, rf, rb, c]) => ({ d: y, rx: rx * fis, rf: rb * fis, rb: rf * fis, c, w: wT(y) })) });

  for (const sx of [1, -1]) {
    const L = sx > 0 ? 'I' : 'D';
    const cad = 'cadera' + L, rod = 'rodilla' + L, tob = 'tobillo' + L, hom = 'hombro' + L, cod = 'codo' + L;
    const x = sx * 0.09;

    // ---------- Pierna del short (holgada, con dobladillo que cierra contra el muslo)
    tubo(M, { o: [x, 0, 0], ...ABAJO, anillos: [
      { d: 0.95, rx: 0.088, rf: 0.09, c: SHO, w: unir('pelvis', cad, 0.5) },
      { d: 0.86, rx: 0.095, rf: 0.098, rb: 0.102, os: sx * 0.006, c: SHO, w: unir('pelvis', cad, 0.7) },
      { d: 0.76, rx: 0.093, rf: 0.094, rb: 0.098, os: sx * 0.008, c: SHO, w: [[cad, 1]] },
      { d: 0.725, rx: 0.091, rf: 0.092, rb: 0.095, os: sx * 0.008, c: DET, w: [[cad, 1]] },
      { d: 0.72, rx: 0.07, rf: 0.07, c: SHO, w: [[cad, 1]] },
    ].map((a) => ({ ...a, d: -a.d })) });

    // ---------- Muslo y canilla (piel, media con canillera)
    const pierna = [
      [0.92, 0.086, 0.09, 0.09, PIEL, unir('pelvis', cad, 0.6)], [0.80, 0.082, 0.086, 0.083, PIEL, [[cad, 1]]],
      [0.68, 0.072, 0.075, 0.07, PIEL, [[cad, 1]]], [0.58, 0.061, 0.063, 0.058, PIEL, unir(cad, rod, 0.1)],
      [0.515, 0.053, 0.056, 0.053, PIEL, unir(cad, rod, 0.5)], [0.47, 0.051, 0.053, 0.051, PIEL, unir(cad, rod, 0.85)],
      [0.44, 0.052, 0.052, 0.058, MED, [[rod, 1]]], [0.40, 0.056, 0.057, 0.066, MED, [[rod, 1]]],
      [0.33, 0.054, 0.056, 0.063, MED, [[rod, 1]]], [0.25, 0.045, 0.05, 0.047, MED, [[rod, 1]]],
      [0.16, 0.035, 0.04, 0.038, MED, [[rod, 1]]], [0.11, 0.031, 0.034, 0.035, MED, unir(rod, tob, 0.4)],
      [0.07, 0.03, 0.033, 0.034, MED, [[tob, 1]]],
    ];
    tubo(M, { o: [x, 0, 0], ...ABAJO, tapaFin: true,
      anillos: pierna.map(([y, rx, rf, rb, c, w]) => ({ d: -y, rx: rx * fis, rf: rf * fis, rb: rb * fis, c, w, of: y > 0.5 && y < 0.56 ? 0.006 : 0 })) });

    // ---------- Bota: del talón a la punta, con suela plana
    const bota = [[-0.065, 0.03, 0.035, 0.045], [-0.045, 0.04, 0.052, 0.052], [0.0, 0.044, 0.05, 0.048], [0.06, 0.046, 0.04, 0.04], [0.12, 0.045, 0.031, 0.031], [0.17, 0.038, 0.022, 0.024], [0.2, 0.022, 0.014, 0.018]];
    const ini = M.pos.length / 3;
    tubo(M, { o: [x + sx * 0.004, 0, 0], dir: [0, 0, 1], s: [1, 0, 0], f: [0, 1, 0], lados: 14, tapaIni: true, tapaFin: true,
      anillos: bota.map(([z, rx, ry, cy]) => ({ d: z, rx, rf: ry, rb: ry, of: cy, c: BOT, w: [[tob, 1]] })) });
    for (let k = ini; k < M.pos.length / 3; k++) {
      if (M.pos[k * 3 + 1] < 0.012) { M.pos[k * 3 + 1] = 0.006; M.col.splice(k * 3, 3, 0.16, 0.16, 0.17); }
    }

    // ---------- Brazo: deltoides, bíceps, codo, antebrazo y muñeca
    const xb = sx * 0.19;
    const brazo = [
      [1.425, 0.03, 0.03, 0.03, unir('torso', hom, 0.5)], [1.41, 0.052, 0.054, 0.052, unir('torso', hom, 0.6)],
      [1.38, 0.056, 0.057, 0.054, [[hom, 1]]], [1.33, 0.051, 0.054, 0.05, [[hom, 1]]], [1.25, 0.046, 0.051, 0.045, [[hom, 1]]],
      [1.18, 0.04, 0.042, 0.042, unir(hom, cod, 0.35)], [1.135, 0.039, 0.04, 0.042, unir(hom, cod, 0.65)],
      [1.08, 0.044, 0.046, 0.043, [[cod, 1]]], [1.0, 0.037, 0.038, 0.034, [[cod, 1]]], [0.92, 0.026, 0.03, 0.028, [[cod, 1]]],
      [0.895, 0.022, 0.03, 0.028, [[cod, 1]]],
    ];
    tubo(M, { o: [xb, 0, 0], ...ABAJO, tapaIni: true, anillos: brazo.map(([y, rx, rf, rb, w]) => ({ d: -y, rx: rx * fis, rf: rf * fis, rb: rb * fis, c: PIEL, w })) });

    // Manga corta con puño
    tubo(M, { o: [xb, 0, 0], ...ABAJO, tapaIni: true, anillos: [
      { d: -1.43, rx: 0.042, rf: 0.044, os: -sx * 0.01, c: CAM, w: unir('torso', hom, 0.5) },
      { d: -1.405, rx: 0.064, rf: 0.066, rb: 0.062, c: CAM, w: unir('torso', hom, 0.6) },
      { d: -1.32, rx: 0.064, rf: 0.063, rb: 0.061, os: sx * 0.004, c: CAM, w: [[hom, 1]] },
      { d: -1.28, rx: 0.062, rf: 0.062, rb: 0.06, os: sx * 0.004, c: DET, w: [[hom, 1]] },
      { d: -1.275, rx: 0.047, rf: 0.049, c: CAM, w: [[hom, 1]] },
    ].map((a) => ({ ...a, rx: a.rx * fis, rf: a.rf * fis, rb: (a.rb ?? a.rf) * fis })) });

    // Mano: palma ancha hacia el muslo, dedos juntos y pulgar adelante
    tubo(M, { o: [xb, 0, 0.004], ...ABAJO, tapaFin: true, lados: 12, anillos: [
      [0.895, 0.02, 0.028], [0.86, 0.022, 0.045], [0.81, 0.02, 0.046], [0.77, 0.017, 0.04], [0.745, 0.012, 0.026],
    ].map(([y, rx, rf]) => ({ d: -y, rx, rf, rb: rf * 0.9, c: MANO, w: [[cod, 1]] })) });
    const dp = [0, -0.62, 0.78];
    tubo(M, { o: [xb - sx * 0.006, 0.865, 0.03], dir: dp, s: [sx, 0, 0], f: [0, 0.78 * sx, 0.62 * sx], lados: 8, tapaFin: true, anillos: [
      { d: 0, rx: 0.012, rf: 0.013, c: MANO, w: [[cod, 1]] }, { d: 0.035, rx: 0.01, rf: 0.01, c: MANO, w: [[cod, 1]] }, { d: 0.055, rx: 0.008, rf: 0.008, c: MANO, w: [[cod, 1]] },
    ] });
  }

  // ---------- Cuello
  tubo(M, { o: [0, 0, 0.004], dir: [0, 1, 0], s: [1, 0, 0], f: [0, 0, -1], anillos: [
    [1.44, 0.064, 0.066, 0.058, [['torso', 1]]], [1.49, 0.06, 0.062, 0.054, unir('torso', 'cuello', 0.7)],
    [1.54, 0.056, 0.058, 0.05, [['cuello', 1]]], [1.585, 0.053, 0.054, 0.048, unir('cuello', 'cabeza', 0.6)], [1.615, 0.05, 0.045, 0.045, [['cabeza', 1]]],
  ].map(([y, rx, rb, rf, w]) => ({ d: y, rx: rx * fis, rf: rb, rb: rf, c: PIEL, w })) });

  cabeza(M, { PIEL, PELO, sem });

  // ---------- Sombreado de contacto: oscurece axilas, entrepierna, bajo el mentón y lados internos
  const P = M.pos, N = M.nor, C = M.col;
  for (let k = 0; k < P.length / 3; k++) {
    const x = P[k * 3], y = P[k * 3 + 1], nx = N[k * 3], ny = N[k * 3 + 1];
    let ao = 1;
    if (Math.abs(x) > 0.03 && Math.abs(x) < 0.17 && nx * Math.sign(x) < -0.3 && y < 0.95) ao *= 0.8;         // cara interna de los muslos
    if (Math.abs(x) > 0.15 && Math.abs(x) < 0.24 && nx * Math.sign(x) < -0.3 && y > 0.9) ao *= 0.82;          // brazo contra el cuerpo
    if (ny < -0.45) ao *= 0.8;                                                                                  // caras hacia abajo
    if (ny > 0.6) ao *= 1.06;
    const ruido = 1 + (Math.sin(k * 12.9898) * 43758.5453 % 1) * 0.035;
    C[k * 3] *= ao * ruido; C[k * 3 + 1] *= ao * ruido; C[k * 3 + 2] *= ao * ruido;
  }

  // ---------- Esqueleto y malla con piel
  const raiz = new THREE.Group();
  raiz.rotation.order = 'YXZ';
  const cuerpo = new THREE.Group();
  raiz.add(cuerpo);
  const huesos = {};
  for (const [n, padre, p] of HUESOS) {
    const h = new THREE.Bone(); h.name = n; h.position.set(...p);
    huesos[n] = h;
    (padre ? huesos[padre] : cuerpo).add(h);
  }
  const malla = new THREE.SkinnedMesh(M.geometria(), MATERIAL);
  malla.castShadow = true;
  malla.frustumCulled = false;
  cuerpo.add(malla);
  cuerpo.updateMatrixWorld(true);
  malla.bind(new THREE.Skeleton(HUESOS.map((h) => huesos[h[0]])));
  cuerpo.scale.setScalar(0.96 + ((sem * 37) % 9) / 100);      // estaturas de 1,71 a 1,86 m

  // Número en la espalda, pegado al hueso del torso
  const num = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.19),
    new THREE.MeshStandardMaterial({ map: texturaNumero(o.numero, o.detalle, o.camiseta), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
  num.position.set(0, 0.27, -0.106 * fis); num.rotation.y = Math.PI; num.rotation.x = 0.06;
  huesos.torso.add(num);

  return { raiz, cuerpo, ...huesos, fase: Math.random() * 6.28, reloj: 0 };
}

// Cabeza esculpida: una esfera deformada con mandíbula, mentón, nariz, cejas, pómulos y nuca;
// el pelo es la parte de arriba empujada hacia afuera con su propio color. Orejas aparte.
function cabeza(M, { PIEL, PELO, sem }) {
  const g = new THREE.SphereGeometry(1, 40, 30);
  const p = g.attributes.position, pt = M.parte();
  const cx = 0, cy = 1.66, cz = 0.012, A = 0.074, B = 0.112, Cz = 0.094;
  const grosor = [0.004, 0.009, 0.014, 0.007, 0.018][sem % 5];
  const entrada = [0.42, 0.5, 0.38, 0.46, 0.34][(sem * 3) % 5];
  const gauss = (dx, dy, sx, sy) => Math.exp(-(dx * dx) / (sx * sx) - (dy * dy) / (sy * sy));
  const LABIOS = PIEL.map((v, i) => v * [0.82, 0.62, 0.6][i]);
  const CEJA = PELO;
  for (let i = 0; i < p.count; i++) {
    let ux = p.getX(i), uy = p.getY(i), uz = p.getZ(i);
    let x = ux * A, y = uy * B, z = uz * Cz;
    // mandíbula y mentón
    const baja = suaveP(-0.15, -0.9, uy);
    x *= 1 - 0.3 * baja;
    if (uz < 0) z *= 1 - 0.35 * baja;
    z += 0.01 * gauss(ux, uy + 0.75, 0.3, 0.15) * Math.max(0, uz);
    // nariz, cejas, cuencas, pómulos y nuca
    const frente = Math.max(0, uz);
    z += 0.024 * gauss(ux, uy + 0.12, 0.11, 0.2) * Math.pow(frente, 4);
    z += 0.006 * gauss(Math.abs(ux) - 0.32, uy - 0.2, 0.25, 0.08) * frente;
    z -= 0.008 * gauss(Math.abs(ux) - 0.34, uy - 0.08, 0.13, 0.08) * frente;
    x += Math.sign(ux) * 0.004 * gauss(Math.abs(ux) - 0.62, uy + 0.08, 0.2, 0.15);
    if (uz < -0.2 && uy > -0.3) z -= 0.008 * gauss(uy - 0.15, 0, 0.5, 1);
    // pelo: por encima de la línea de entrada (más alta adelante, baja en la nuca)
    const linea = -0.38 + (entrada + 0.38) * Math.pow((uz + 1) / 2, 1.4);
    const pelo = suaveP(linea - 0.04, linea + 0.04, uy);
    const empuje = grosor * pelo * (1 + 0.25 * Math.sin(ux * 31 + uz * 23) * Math.sin(uy * 27));
    const len = Math.hypot(x, y, z) || 1;
    x += (x / len) * empuje; y += (y / len) * empuje; z += (z / len) * empuje;
    pt.p.push(cx + x, cy + y, cz + z);
    let c = PIEL;
    if (Math.abs(ux) < 0.2 && uy < -0.38 && uy > -0.5 && uz > 0.82) c = LABIOS;
    if (Math.abs(Math.abs(ux) - 0.31) < 0.13 && Math.abs(uy - 0.25) < 0.035 && uz > 0.7) c = CEJA;
    if (gauss(Math.abs(ux) - 0.33, uy - 0.1, 0.07, 0.045) > 0.5 && uz > 0.75) c = [0.08, 0.06, 0.05];
    const mezcla = pelo;
    pt.c.push(c.map((v, k) => v * (1 - mezcla) + PELO[k] * mezcla));
    pt.w.push([['cabeza', 1]]);
  }
  pt.i = Array.from(g.index.array);
  M.agregar(pt);

  // Orejas
  for (const sx of [1, -1]) {
    const o = new THREE.SphereGeometry(1, 10, 8);
    const q = o.attributes.position, po = M.parte();
    for (let i = 0; i < q.count; i++) {
      po.p.push(cx + sx * 0.071 + q.getX(i) * 0.011, cy - 0.005 + q.getY(i) * 0.029, cz - 0.012 + q.getZ(i) * 0.017);
      po.c.push(PIEL.map((v) => v * 0.93)); po.w.push([['cabeza', 1]]);
    }
    po.i = Array.from(o.index.array);
    M.agregar(po);
  }
}

const mezclar = (a, b, t) => a + (b - a) * t;
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Pose de cada cuadro. e = { vel, accion:{tipo,t,fuerza,lado}, arquero, agachado, sostiene, dt }
// Convención: rotation.x negativo = la pierna o el brazo van hacia adelante.
export function animar(c, e) {
  const dt = e.dt;
  c.reloj += dt;
  const s = Math.min(1, e.vel / 7.6);
  const zancada = 0.85 + 0.55 * s;
  c.fase += dt * (e.vel / (2 * zancada)) * Math.PI * 2;
  const f = c.fase;
  const mueve = suave(0.15, 1.1, e.vel);

  // --- Carrera (o quieto) ---
  const A = 0.22 + 0.62 * s;
  let mI = -A * Math.sin(f) * mueve, mD = A * Math.sin(f) * mueve;
  const flex = (fase) => 0.08 + (0.25 + 1.25 * s) * Math.pow(Math.max(0, Math.cos(fase - 0.5)), 1.3);
  let rI = mezclar(0.1, flex(f), mueve), rD = mezclar(0.1, flex(f + Math.PI), mueve);
  let hI = A * 0.85 * Math.sin(f) * mueve, hD = -A * 0.85 * Math.sin(f) * mueve;
  let cI = -(0.25 + 1.05 * s) * mueve - 0.15, cD = cI;
  let abreI = 0.1, abreD = -0.1;
  let altura = ALTO_CADERA - 0.035 * s - 0.03 * s * (0.5 + 0.5 * Math.cos(2 * f)) * mueve;
  let inclina = 0.04 + 0.2 * s;
  let giroTorso = 0.14 * s * Math.sin(f) * mueve;
  const respira = Math.sin(c.reloj * 2.1) * 0.012 * (1 - mueve);
  inclina += respira;
  let rodar = 0;

  // Arquero listo: rodillas flexionadas y brazos abiertos
  if (e.arquero && e.vel < 2.5 && !e.accion) {
    const k = 1 - mueve;
    rI = mezclar(rI, 0.55, k); rD = mezclar(rD, 0.55, k);
    mI = mezclar(mI, -0.38, k); mD = mezclar(mD, -0.38, k);
    altura = mezclar(altura, 0.84, k);
    inclina = mezclar(inclina, 0.32, k);
    abreI = mezclar(abreI, 0.55, k); abreD = mezclar(abreD, -0.55, k);
    hI = mezclar(hI, -0.5, k); hD = mezclar(hD, -0.5, k);
    cI = mezclar(cI, -0.6, k); cD = cI;
  }

  // Balón en las manos (arquero)
  if (e.sostiene) {
    hI = -1.15; hD = -1.15; cI = -0.9; cD = -0.9; abreI = 0.18; abreD = -0.18;
  }

  // --- Acciones ---
  const a = e.accion;
  if (a && a.tipo === 'patada') {
    // Pierna derecha. Carga hasta a.contacto, golpea, y vuelve.
    const t = a.t, tc = a.contacto, k = a.fuerza;
    let m, r;
    if (t < tc) { const u = suave(0, tc, t); m = mezclar(mD, 0.55 + 0.35 * k, u); r = mezclar(rD, 1.2 + 0.4 * k, u); }
    else if (t < tc + 0.12) { const u = suave(tc, tc + 0.12, t); m = mezclar(0.55 + 0.35 * k, -0.6 - 0.65 * k, u); r = mezclar(1.2 + 0.4 * k, 0.12, u); }
    else { const u = suave(tc + 0.12, tc + 0.4, t); m = mezclar(-0.6 - 0.65 * k, mD, u); r = mezclar(0.12, rD, u); }
    mD = m; rD = r;
    mI = mezclar(mI, -0.12, 0.7); rI = mezclar(rI, 0.25, 0.7);
    abreI = mezclar(abreI, 0.75, 0.8 * k + 0.2); abreD = mezclar(abreD, -0.45, 0.8 * k + 0.2);
    inclina = mezclar(inclina, -0.06 * k, 0.7);
    giroTorso = mezclar(giroTorso, -0.25 * k, 0.6);
  }
  if (a && a.tipo === 'estirada') {
    // Rueda sobre el eje adelante hacia a.lado, en el aire y luego tendido. Sin rebotar.
    const t = a.t;
    const sube = suave(0, 0.3, t), cae = suave(0.25, 0.55, t), vuelve = suave(1.0, 1.45, t);
    rodar = a.lado * 1.4 * sube * (1 - vuelve);
    altura = mezclar(mezclar(0.9, 0.62, sube), 0.24, cae * (1 - vuelve));
    altura = mezclar(altura, ALTO_CADERA, vuelve);
    abreI = mezclar(0.1, 2.75, sube) * (1 - vuelve) + 0.1 * vuelve;
    abreD = -abreI;
    hI = 0; hD = 0; cI = -0.15; cD = -0.15;
    mI = mezclar(-0.1, -0.35, sube) * (1 - vuelve); mD = mezclar(0.1, 0.1, sube);
    rI = 0.3; rD = 0.2; inclina = 0.05; giroTorso = 0;
  }
  if (a && a.tipo === 'barrida') {
    const t = a.t, baja = suave(0, 0.15, t) * (1 - suave(0.5, 0.75, t));
    altura = mezclar(altura, 0.45, baja);
    mD = mezclar(mD, -1.25, baja); rD = mezclar(rD, 0.1, baja);
    mI = mezclar(mI, -0.2, baja); rI = mezclar(rI, 1.7, baja);
    inclina = mezclar(inclina, -0.45, baja);
    abreI = mezclar(abreI, 0.7, baja); abreD = mezclar(abreD, -0.7, baja);
  }

  c.pelvis.position.y = altura;
  c.pelvis.rotation.y = -giroTorso * 0.6;
  c.torso.rotation.set(inclina, giroTorso * 1.6, 0);
  c.cabeza.rotation.x = -inclina * 0.6;
  c.raiz.rotation.z = rodar;
  c.caderaI.rotation.x = mI; c.caderaD.rotation.x = mD;
  c.rodillaI.rotation.x = rI; c.rodillaD.rotation.x = rD;
  // El pie busca quedar plano cuando apoya
  c.tobilloI.rotation.x = -(mI + rI) * 0.55 + 0.05;
  c.tobilloD.rotation.x = -(mD + rD) * 0.55 + 0.05;
  c.hombroI.rotation.set(hI, 0, abreI); c.hombroD.rotation.set(hD, 0, abreD);
  c.codoI.rotation.x = cI; c.codoD.rotation.x = cD;
}
