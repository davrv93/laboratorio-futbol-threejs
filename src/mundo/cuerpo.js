// cuerpo.js — Jugador modelado con código: un muñeco articulado de 13 huesos.
// No carga ningún archivo de modelo. Cada hueso es una sola malla con colores por vértice
// (camiseta, piel, short, medias y botas en la misma pieza), y la animación es procedural:
// la carrera sale de la velocidad, la patada sincroniza el pie con el contacto real del balón.

import * as THREE from 'three';
import { miembro, perfil, esfera, ubicar, fusionar, texturaCanvas } from '../motor/geometria.js';

const MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0 });
const PIELES = ['#f1c7a4', '#d9a77f', '#b77c55', '#8d5a3b', '#6a4129'];
const PELOS = ['#1d1612', '#3b2618', '#5a3a22', '#0f0f10', '#8a6a3d'];

const ALTO_CADERA = 0.97;

function malla(geo, padre, sombra = true) {
  const m = new THREE.Mesh(geo, MATERIAL);
  m.castShadow = sombra;
  padre.add(m);
  return m;
}

function pivote(padre, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  padre.add(g);
  return g;
}

function texturaNumero(numero, color, borde) {
  return texturaCanvas(128, 128, (c, w, h) => {
    c.font = '900 92px system-ui, "Segoe UI", Roboto, Arial, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 10; c.strokeStyle = borde; c.lineJoin = 'round';
    c.strokeText(String(numero), w / 2, h / 2 + 4);
    c.fillStyle = color; c.fillText(String(numero), w / 2, h / 2 + 4);
  });
}

// opciones: { camiseta, detalle, short, medias, botas, numero, semilla }
export function crearCuerpo(o) {
  const piel = PIELES[o.semilla % PIELES.length];
  const pelo = PELOS[(o.semilla * 7 + 3) % PELOS.length];
  const escala = 0.95 + ((o.semilla * 37) % 11) / 100;     // estaturas distintas: 1,69 a 1,84 m

  const raiz = new THREE.Group();
  raiz.rotation.order = 'YXZ';
  const cuerpo = pivote(raiz);
  cuerpo.scale.setScalar(escala);

  // Pelvis + short
  const pelvis = pivote(cuerpo, 0, ALTO_CADERA, 0);
  malla(fusionar([[ubicar(perfil([[0, -0.12], [0.15, -0.125], [0.165, -0.04], [0.158, 0.05], [0.13, 0.075], [0, 0.08]]), { s: [1, 1, 0.72] }), o.short]]), pelvis);

  // Torso (camiseta con cuello y franja en los hombros)
  const torso = pivote(pelvis, 0, 0.05, 0);
  malla(fusionar([
    [ubicar(perfil([[0, -0.03], [0.148, -0.02], [0.152, 0.08], [0.148, 0.17], [0.168, 0.28], [0.19, 0.38], [0.188, 0.44], [0.15, 0.49], [0.08, 0.515], [0, 0.52]], 18), { s: [1, 1, 0.6] }), o.camiseta],
    [ubicar(perfil([[0.056, 0], [0.062, 0.02], [0.058, 0.035]], 12), { y: 0.495, s: [1, 1, 0.9] }), o.detalle],
  ]), torso);
  // Número en la espalda
  const numMat = new THREE.MeshStandardMaterial({ map: texturaNumero(o.numero, o.detalle, o.camiseta), transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 });
  const num = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), numMat);
  num.position.set(0, 0.29, -0.104); num.rotation.y = Math.PI;
  torso.add(num);

  // Cuello y cabeza (cara sencilla: nariz, orejas, ojos, cejas y pelo)
  const cuello = pivote(torso, 0, 0.5, 0);
  malla(fusionar([[miembro(0.052, 0.056, 0.08), piel]].map(([g, c]) => [ubicar(g, { y: 0.08 }), c])), cuello);
  const cabeza = pivote(cuello, 0, 0.09, 0.005);
  const peloArriba = new THREE.SphereGeometry(0.112, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
  malla(fusionar([
    [esfera(0.104, 0.9, 1.08, 1, 16), piel],
    [ubicar(peloArriba, { y: 0.012, z: -0.008, rx: -0.38, s: [0.93, 1.05, 1.02] }), pelo],
    [ubicar(esfera(0.022, 0.55, 1, 0.8, 8), { x: 0.094, y: 0.0 }), piel],
    [ubicar(esfera(0.022, 0.55, 1, 0.8, 8), { x: -0.094, y: 0.0 }), piel],
    [ubicar(esfera(0.017, 0.8, 1, 1.1, 8), { y: -0.012, z: 0.1 }), piel],
    [ubicar(esfera(0.011, 1, 0.8, 0.6, 6), { x: 0.034, y: 0.018, z: 0.092 }), '#20160f'],
    [ubicar(esfera(0.011, 1, 0.8, 0.6, 6), { x: -0.034, y: 0.018, z: 0.092 }), '#20160f'],
    [ubicar(new THREE.BoxGeometry(0.03, 0.006, 0.01), { x: 0.035, y: 0.038, z: 0.094 }), pelo],
    [ubicar(new THREE.BoxGeometry(0.03, 0.006, 0.01), { x: -0.035, y: 0.038, z: 0.094 }), pelo],
  ]), cabeza).position.y = 0.1;

  // Brazos: manga de camiseta + piel + mano
  const brazo = (lado) => {
    const hombro = pivote(torso, lado * 0.2, 0.43, 0);
    hombro.rotation.z = lado * 0.1;
    malla(fusionar([
      [miembro(0.058, 0.05, 0.27), piel],
      [miembro(0.066, 0.06, 0.13), o.camiseta],
      [ubicar(perfil([[0.061, -0.125], [0.062, -0.14], [0.0001, -0.14]], 10), {}), o.detalle],
    ]), hombro);
    const codo = pivote(hombro, 0, -0.28, 0);
    malla(fusionar([
      [miembro(0.046, 0.036, 0.24), piel],
      [ubicar(esfera(0.042, 0.75, 1.15, 0.55, 8), { y: -0.29 }), piel],
    ]), codo);
    return { hombro, codo };
  };
  const bI = brazo(1), bD = brazo(-1);

  // Piernas: muslo con pierna del short, canilla con media, bota con suela
  const pierna = (lado) => {
    const cadera = pivote(pelvis, lado * 0.088, -0.04, 0);
    malla(fusionar([
      [miembro(0.084, 0.058, 0.43), piel],
      [miembro(0.092, 0.084, 0.17), o.short],
    ]), cadera);
    const rodilla = pivote(cadera, 0, -0.44, 0);
    malla(fusionar([
      [miembro(0.058, 0.04, 0.41), piel],
      [ubicar(miembro(0.061, 0.044, 0.31), { y: -0.1 }), o.medias],
      [ubicar(perfil([[0.062, 0], [0.063, 0.025], [0.0001, 0.025]], 10), { y: -0.13 }), o.detalle],
    ]), rodilla);
    const tobillo = pivote(rodilla, 0, -0.43, 0);
    malla(fusionar([
      [ubicar(esfera(0.05, 0.92, 0.78, 2.3, 10), { y: -0.012, z: 0.045 }), o.botas],
      [ubicar(new THREE.BoxGeometry(0.088, 0.014, 0.25), { y: -0.044, z: 0.045 }), '#2a2a2a'],
    ]), tobillo);
    return { cadera, rodilla, tobillo };
  };
  const pI = pierna(1), pD = pierna(-1);

  return {
    raiz, cuerpo, pelvis, torso, cuello, cabeza,
    hombroI: bI.hombro, codoI: bI.codo, hombroD: bD.hombro, codoD: bD.codo,
    caderaI: pI.cadera, rodillaI: pI.rodilla, tobilloI: pI.tobillo,
    caderaD: pD.cadera, rodillaD: pD.rodilla, tobilloD: pD.tobillo,
    fase: Math.random() * 6.28,
    reloj: 0,
  };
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
