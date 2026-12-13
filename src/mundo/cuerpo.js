// cuerpo.js — Jugador hecho con código: una malla con piel continua, ropa y esqueleto.
//
// No carga ningún archivo de modelo. La forma sale de anatomia.js (músculos, cráneo, cara y
// ropa esculpidos con campos de distancia). Aquí se le da a cada vértice su zona (piel, pelo,
// camiseta, short, medias, bota), sus pesos de piel (qué huesos lo mueven), una oclusión
// ambiental medida en el mismo campo y coordenadas UV para las texturas de relieve.
// Hay dos niveles de detalle: el fino para cámaras cercanas y el liviano para las lejanas.
// La animación (abajo, en animar) solo gira huesos: carrera, patada, estirada y barrida.

import * as THREE from 'three';
import { texturaCanvas, mapaNormal, ruidoTile } from '../motor/geometria.js';
import { Escultura, extraer, PEINADOS, BRAZO, suave } from './anatomia.js';

// Materiales físicos: tela con trama y brillo de borde (sheen), piel con poros y un tinte
// rojizo en los bordes que imita la luz que atraviesa la piel, pelo con hebras, botas barnizadas y ojos.
// Se crean una sola vez (al primer jugador) y los comparten todos.
let MATERIALES = null;
function materiales() {
  if (MATERIALES) return MATERIALES;
  const PI2 = Math.PI * 2;
  const trama = mapaNormal(128, (x, y) => 0.55 * Math.abs(Math.sin(PI2 * 8 * x) * Math.sin(PI2 * 8 * y)) + 0.45 * ruidoTile(x, y, 32, 7), 2.2);
  trama.repeat.set(45, 45);
  const poros = mapaNormal(128, (x, y) => ruidoTile(x, y, 32, 3) * 0.7 + ruidoTile(x, y, 8, 4) * 0.3, 1.4);
  poros.repeat.set(20, 20);
  const hebras = mapaNormal(128, (x, y) => 0.5 + 0.5 * Math.sin(PI2 * 40 * x + 4 * ruidoTile(x, y, 4, 6)) * (0.6 + 0.4 * ruidoTile(x, y, 16, 8)), 1.6);
  hebras.repeat.set(9, 3);
  MATERIALES = [
    new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.8, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color('#ffffff'), normalMap: trama, normalScale: new THREE.Vector2(0.3, 0.3) }),
    new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, sheen: 0.45, sheenRoughness: 0.55, sheenColor: new THREE.Color('#d8644a'), normalMap: poros, normalScale: new THREE.Vector2(0.14, 0.14), clearcoat: 0.08, clearcoatRoughness: 0.55 }),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, normalMap: hebras, normalScale: new THREE.Vector2(0.35, 0.35) }),
    new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.34, clearcoat: 0.9, clearcoatRoughness: 0.22 }),
    new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }),
  ];
  return MATERIALES;
}
const TELA = 0, PIEL_M = 1, PELO_M = 2, BOTA_M = 3, OJO_M = 4;

const ALTO_CADERA = 0.95;
const CODO = [Math.sin(BRAZO.abre) * BRAZO.humero, -Math.cos(BRAZO.abre) * BRAZO.humero];

// Huesos: nombre, padre, posición relativa al padre (reposo: de pie, brazos un poco abiertos, mirando a +Z).
const HUESOS = [
  ['pelvis', null, [0, ALTO_CADERA, 0]],
  ['torso', 'pelvis', [0, 0.05, 0]],
  ['cuello', 'torso', [0, 0.47, 0]],
  ['cabeza', 'cuello', [0, 0.08, 0.005]],
  ['hombroI', 'torso', [BRAZO.hombro, BRAZO.altoHombro - 1, 0]], ['codoI', 'hombroI', [CODO[0], CODO[1], 0]],
  ['hombroD', 'torso', [-BRAZO.hombro, BRAZO.altoHombro - 1, 0]], ['codoD', 'hombroD', [-CODO[0], CODO[1], 0]],
  ['caderaI', 'pelvis', [0.09, -0.05, 0]], ['rodillaI', 'caderaI', [0, -0.43, 0]], ['tobilloI', 'rodillaI', [0, -0.40, 0]],
  ['caderaD', 'pelvis', [-0.09, -0.05, 0]], ['rodillaD', 'caderaD', [0, -0.43, 0]], ['tobilloD', 'rodillaD', [0, -0.40, 0]],
];
const IDX = Object.fromEntries(HUESOS.map((h, i) => [h[0], i]));
const POS_HUESO = {};
for (const [n, padre, p] of HUESOS) { const b = padre ? POS_HUESO[padre] : [0, 0, 0]; POS_HUESO[n] = [b[0] + p[0], b[1] + p[1], b[2] + p[2]]; }

// Zonas de la superficie. Cada jugador las pinta con sus colores.
const Z = { PIEL: 0, PELO: 1, CAM: 2, DET: 3, SHORT: 4, SHORT_DET: 5, MEDIA: 6, MEDIA_DET: 7, BOTA: 8, SUELA: 9, CEJA: 10, LABIO: 11, MANO: 12 };
const MATERIAL_ZONA = [PIEL_M, PELO_M, TELA, TELA, TELA, TELA, TELA, TELA, BOTA_M, BOTA_M, PIEL_M, PIEL_M, PIEL_M];

// Pesos de piel de una forma en un punto: hueso fijo, mezcla fija o mezcla por altura.
function pesosForma(spec, y, sufijo = '') {
  if (typeof spec === 'string') return [[spec, 1]];
  if (Array.isArray(spec)) return spec;
  const t = spec.y;
  if (y <= t[0][0]) return [[t[0][1], 1]];
  for (let k = 0; k < t.length - 1; k++) {
    if (y <= t[k + 1][0]) {
      const u = suave(t[k][0], t[k + 1][0], y);
      return t[k][1] === t[k + 1][1] ? [[t[k][1], 1]] : [[t[k][1], 1 - u], [t[k + 1][1], u]];
    }
  }
  return [[t[t.length - 1][1], 1]];
}

// Niveles de detalle: tamaño de celda del cuerpo y de la cabeza (metros).
const NIVELES = [{ cuerpo: 0.0062, cabeza: 0.0034 }, { cuerpo: 0.012, cabeza: 0.006 }];
const CAJA_CUERPO = [-0.34, -0.01, -0.18, 0.34, 1.58, 0.28], CAJA_CABEZA = [-0.11, 1.53, -0.14, 0.11, 1.84, 0.15];
const CORTE = 1.555;   // altura donde se unen la malla del cuerpo y la de la cabeza

let ESCULTURAS = null;
const PLANTILLAS = new Map();

// Malla base (sin colores) para un peinado y un nivel de detalle. Se calcula una sola vez.
function plantilla(peinado, nivel) {
  const clave = peinado + ':' + nivel;
  if (PLANTILLAS.has(clave)) return PLANTILLAS.get(clave);
  if (!ESCULTURAS) ESCULTURAS = PEINADOS.map((p) => new Escultura(p));
  const esc = ESCULTURAS[peinado], N = NIVELES[nivel];
  // El cuerpo es igual en todos los peinados: se reutiliza el del primero
  const cuerpo = PLANTILLAS.get('cuerpo:' + nivel) || extraer(ESCULTURAS[0], { h: N.cuerpo, caja: CAJA_CUERPO, yMax: CORTE + 0.003 });
  PLANTILLAS.set('cuerpo:' + nivel, cuerpo);
  const cabeza = extraer(esc, { h: N.cabeza, caja: CAJA_CABEZA, yMin: CORTE - 0.003 });

  const nc = cuerpo.pos.length / 3, nv = nc + cabeza.pos.length / 3;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
  const si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), zona = new Uint8Array(nv), ao = new Float32Array(nv);
  pos.set(cuerpo.pos); pos.set(cabeza.pos, nc * 3);
  nor.set(cuerpo.nor); nor.set(cabeza.nor, nc * 3);

  const P = esc.prims, I = esc.i, C = esc.C;
  const dist = new Float64Array(P.length);
  for (let v = 0; v < nv; v++) {
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const nx = nor[v * 3], ny = nor[v * 3 + 1], nz = nor[v * 3 + 2];
    const fuente = v < nc ? cuerpo : cabeza;
    const act = fuente.actDe(x, y, z) || esc.todos;

    // Zona: la capa más cercana a la superficie en este punto
    esc.campo(x, y, z, act);
    let capa = 0;
    for (let k = 1; k < 6; k++) if (C[k] < C[capa]) capa = k;
    const ax = Math.abs(x);
    let zn = [Z.PIEL, Z.PELO, Z.CAM, Z.SHORT, Z.MEDIA, Z.BOTA][capa];
    if (zn === Z.PIEL) {
      if (y < 0.93 && ax > 0.2) zn = Z.MANO;
      // Cejas: un arco sobre cada ojo, más grueso hacia adentro
      const u = (ax - 0.012) / 0.042;
      if (u > 0 && u < 1 && z > 0.07) {
        const yc = 1.7035 + 0.0045 * Math.sin(Math.PI * Math.min(1, u * 1.25)) - 0.004 * u * u;
        if (Math.abs(y - yc) < 0.0042 * (1 - 0.45 * u)) zn = Z.CEJA;
      }
      const ly = (y - 1.6085) / 0.0125;
      if (z > 0.083 && Math.abs(ly) < 1 && ax < 0.0205 * Math.sqrt(1 - ly * ly) + 0.0015) zn = Z.LABIO;
    } else if (zn === Z.CAM) {
      const largo = Math.max(...[0, 1].map((s) => (x - esc.S[s][0]) * esc.dir[s][0] + (y - esc.S[s][1]) * esc.dir[s][1]));
      if (y > 1.4 && P[I.cuello].f(x, y, z) < 0.022) zn = Z.DET;                 // cuello de la camiseta
      else if (ax > 0.15 && largo > 0.148) zn = Z.DET;                          // puño de la manga
    } else if (zn === Z.SHORT) {
      if (y < 0.728) zn = Z.SHORT_DET;
    } else if (zn === Z.MEDIA) {
      if (y > 0.432) zn = Z.MEDIA_DET;
    } else if (zn === Z.BOTA) {
      if (y < 0.012) zn = Z.SUELA;
    }
    zona[v] = zn;

    // Oclusión ambiental: cuánto se mete el campo al alejarse por la normal (axilas, mentón, orejas)
    let occ = 0, peso = 1;
    for (let k = 1; k <= 5; k++) {
      const d = 0.007 * k * k * 0.6 + 0.004;
      occ += (d - esc.campo(x + nx * d, y + ny * d, z + nz * d, act)) * peso;
      peso *= 0.6;
    }
    ao[v] = Math.min(1, Math.max(0.55, 1 - 3.2 * occ));

    // Pesos de piel: las formas más cercanas reparten sus huesos (sin cruzar al otro lado)
    let dmin = Infinity;
    const lado = ax < 0.004 ? 0 : Math.sign(x);
    // La tela del costado y la axila sigue al torso, no al brazo (si no, se estira al levantarlo)
    const costado = (zn === Z.CAM || zn === Z.DET) && ax < BRAZO.hombro - 0.012;
    for (let k = 0; k < P.length; k++) {
      const p = P[k];
      dist[k] = p.soloForma || (p.lado !== 0 && p.lado !== lado) || (costado && p.grupo === 1) ? Infinity : p.f(x, y, z);
      if (dist[k] < dmin) dmin = dist[k];
    }
    const acum = new Map();
    for (let k = 0; k < P.length; k++) {
      const e = dist[k] - dmin;
      if (e > 0.04) continue;
      const w = Math.exp(-e / 0.009);
      for (const [b, bw] of pesosForma(P[k].pesos, y)) acum.set(b, (acum.get(b) || 0) + w * bw);
    }
    const lista = [...acum].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const tot = lista.reduce((t, e) => t + e[1], 0);
    lista.forEach(([b, w], j) => { si[v * 4 + j] = IDX[b]; sw[v * 4 + j] = w / tot; });

    // UV cilíndricas alrededor de cada miembro (para las texturas de relieve)
    const cx = y > 0.86 && ax > 0.2 ? Math.sign(x) * 0.22 : y < 0.86 && capa !== 3 ? Math.sign(x) * 0.09 : 0;
    const cz = y > 1.55 ? -0.01 : 0;
    uv[v * 2] = Math.atan2(x - cx, z - cz) * (y > 1.55 ? 0.09 : cx ? 0.06 : 0.14);
    uv[v * 2 + 1] = y;
  }

  // Triángulos: los de la cabeza van después de los del cuerpo; cada uno al material de la mayoría
  const tris = [[], [], [], [], []];
  const meter = (idx, base) => {
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t] + base, b = idx[t + 1] + base, c = idx[t + 2] + base;
      const ma = MATERIAL_ZONA[zona[a]], mb = MATERIAL_ZONA[zona[b]], mc = MATERIAL_ZONA[zona[c]];
      tris[mb === mc ? mb : ma].push(a, b, c);
    }
  };
  meter(cuerpo.idx, 0); meter(cabeza.idx, nc);
  const indice = [], grupos = [];
  tris.forEach((l, m) => { if (l.length) { grupos.push([indice.length, l.length, m]); for (const i of l) indice.push(i); } });

  // Ojos: el centro del globo queda un poco detrás de la superficie de la cuenca
  const ojos = [1, -1].map((s) => {
    const x = s * 0.032, y = 1.686;
    let z = 0.13;
    while (z > 0.04 && esc.campo(x, y, z) > 0) z -= 0.0005;
    return [x, y, z - 0.0125 + 0.0032];
  });

  // Número: una rejilla pegada a la espalda (sigue la curva de la camiseta)
  const num = { pos: [], uv: [], idx: [] }, S = 8;
  for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) {
    const x = 0.095 - (0.19 * i) / S, y = 1.345 - (0.19 * j) / S;
    let z = -0.3;
    while (z < 0 && esc.campo(x, y, z) > 0) z += 0.0008;
    num.pos.push(x, y, z - 0.003); num.uv.push(i / S, 1 - j / S);
  }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i; num.idx.push(a, a + 1, a + S + 2, a, a + S + 2, a + S + 1); }

  const r = { pos, nor, uv, si, sw, zona, ao, indice: new Uint32Array(indice), grupos, ojos, num };
  PLANTILLAS.set(clave, r);
  return r;
}

const PIELES = ['#e3b08a', '#c98f68', '#a8724c', '#7f4f33', '#5c3a26'];
const PELOS = ['#1b1410', '#2e1f17', '#4a3222', '#0e0e0f', '#5f4630'];

// Geometría para un jugador: comparte posiciones, normales y pesos; solo el color es suyo.
function geometriaJugador(base, colores) {
  const g = new THREE.BufferGeometry();
  if (!base.attrs) {
    base.attrs = {
      position: new THREE.BufferAttribute(base.pos, 3), normal: new THREE.BufferAttribute(base.nor, 3), uv: new THREE.BufferAttribute(base.uv, 2),
      skinIndex: new THREE.BufferAttribute(base.si, 4), skinWeight: new THREE.BufferAttribute(base.sw, 4), index: new THREE.BufferAttribute(base.indice, 1),
    };
  }
  for (const k of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) g.setAttribute(k, base.attrs[k]);
  g.setIndex(base.attrs.index);
  for (const [a, n, m] of base.grupos) g.addGroup(a, n, m);
  const n = base.zona.length, col = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    const c = colores[base.zona[v]], ao = base.ao[v];
    col[v * 3] = c.r * ao; col[v * 3 + 1] = c.g * ao; col[v * 3 + 2] = c.b * ao;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.2);
  return g;
}

function geometriaOjo(iris) {
  const g = new THREE.SphereGeometry(0.0125, 20, 14);
  const p = g.attributes.position, col = [];
  const esclera = new THREE.Color('#e8e1d8'), negro = new THREE.Color('#0a0807'), limbo = iris.clone().multiplyScalar(0.45);
  for (let i = 0; i < p.count; i++) {
    const a = Math.acos(Math.min(1, p.getZ(i) / 0.0125));      // ángulo desde el frente
    const c = a < 0.22 ? negro : a < 0.56 ? iris.clone().lerp(limbo, (a - 0.22) / 0.34) : a < 0.62 ? limbo : esclera;
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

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
  const peinado = (sem * 5 + 1) % PEINADOS.length;
  const C = (h) => new THREE.Color(h);
  const piel = C(PIELES[sem % PIELES.length]), pelo = C(PELOS[(sem * 7 + 3) % PELOS.length]);
  const colores = [];
  colores[Z.PIEL] = piel;
  colores[Z.PELO] = pelo;
  colores[Z.CEJA] = pelo.clone().lerp(piel, 0.25);
  colores[Z.LABIO] = piel.clone().lerp(piel.clone().multiply(C('#c98478')), 0.55);
  colores[Z.MANO] = o.guantes ? C(o.guantes) : piel;
  colores[Z.CAM] = C(o.camiseta); colores[Z.DET] = C(o.detalle);
  colores[Z.SHORT] = C(o.short); colores[Z.SHORT_DET] = C(o.detalle).lerp(C(o.short), 0.15);
  colores[Z.MEDIA] = C(o.medias); colores[Z.MEDIA_DET] = C(o.detalle);
  colores[Z.BOTA] = C(o.botas); colores[Z.SUELA] = C('#2a2b2e');

  // Esqueleto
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
  cuerpo.updateMatrixWorld(true);
  const esqueleto = new THREE.Skeleton(HUESOS.map((h) => huesos[h[0]]));

  // Dos mallas sobre el mismo esqueleto: fina (cerca) y liviana (lejos)
  const mallas = [0, 1].map((nivel) => {
    const base = plantilla(peinado, nivel);
    const m = new THREE.SkinnedMesh(geometriaJugador(base, colores), materiales());
    m.castShadow = true;
    m.frustumCulled = false;
    cuerpo.add(m);
    m.bind(esqueleto);
    return m;
  });
  mallas[0].visible = false;
  const base = plantilla(peinado, 0);

  // Ojos, pegados al hueso de la cabeza
  const IRIS = [C('#4a2c17'), C('#2b1a10'), C('#5b4126'), C('#3b4a2a')][sem % 4];
  const gOjo = geometriaOjo(IRIS);
  const pc = POS_HUESO.cabeza;
  for (const [x, y, z] of base.ojos) {
    const ojo = new THREE.Mesh(gOjo, materiales()[OJO_M]);
    ojo.position.set(x - pc[0], y - pc[1], z - pc[2]);
    huesos.cabeza.add(ojo);
  }

  // Número en la espalda, pegado al hueso del torso
  const gn = new THREE.BufferGeometry();
  const pt = POS_HUESO.torso;
  gn.setAttribute('position', new THREE.Float32BufferAttribute(base.num.pos.map((v, i) => v - pt[i % 3]), 3));
  gn.setAttribute('uv', new THREE.Float32BufferAttribute(base.num.uv, 2));
  gn.setIndex(base.num.idx); gn.computeVertexNormals();
  const num = new THREE.Mesh(gn, new THREE.MeshStandardMaterial({ map: texturaNumero(o.numero, o.detalle, o.camiseta), transparent: true, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
  huesos.torso.add(num);

  const fis = 0.97 + ((sem * 13) % 7) / 100;                  // complexión
  const alto = 0.96 + ((sem * 37) % 9) / 100;                 // estaturas de 1,73 a 1,88 m
  cuerpo.scale.set(alto * fis, alto, alto * fis);

  return { raiz, cuerpo, mallas, ...huesos, fase: Math.random() * 6.28, reloj: 0 };
}

// Elige el nivel de detalle según la distancia a la cámara principal.
export function elegirDetalle(c, distancia, fino = true) {
  const cerca = fino && distancia < 16;
  c.mallas[0].visible = cerca; c.mallas[1].visible = !cerca;
}

// Arma las mallas base antes de empezar (tarda un par de segundos la primera vez).
export function prepararCuerpos() {
  for (let p = 0; p < PEINADOS.length; p++) for (let n = 0; n < NIVELES.length; n++) plantilla(p, n);
}

const mezclar = (a, b, t) => a + (b - a) * t;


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
  c.hombroI.rotation.set(hI, 0, abreI - 0.1); c.hombroD.rotation.set(hD, 0, abreD + 0.1);   // el reposo ya tiene los brazos abiertos
  c.codoI.rotation.x = cI; c.codoD.rotation.x = cD;
}
