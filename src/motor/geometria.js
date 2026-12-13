// geometria.js — Piezas para modelar con código: miembros redondeados, torso, y una
// función que junta varias piezas en una sola malla con colores por vértice.
// Una malla por hueso = pocas llamadas de dibujo, aunque haya 14 jugadores y 3 cámaras.

import * as THREE from 'three';

// Un «hueso de carne»: cápsula que se afina de rArriba a rAbajo. Cuelga hacia -Y desde y = 0.
export function miembro(rArriba, rAbajo, largo, lados = 10) {
  const pts = [], n = 5;
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 2 + (i / n) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.0001, Math.cos(a) * rAbajo), -largo + Math.sin(a) * rAbajo));
  }
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.0001, Math.cos(a) * rArriba), Math.sin(a) * rArriba));
  }
  return new THREE.LatheGeometry(pts, lados);
}

// Superficie de revolución a partir de pares [radio, altura].
export function perfil(pares, lados = 14) {
  return new THREE.LatheGeometry(pares.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r), y)), lados);
}

export function esfera(r, sx = 1, sy = 1, sz = 1, lados = 12) {
  const g = new THREE.SphereGeometry(r, lados, Math.max(6, Math.round(lados * 0.7)));
  g.scale(sx, sy, sz);
  return g;
}

// Coloca una pieza: mueve, gira (radianes) y escala.
export function ubicar(geo, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = null } = {}) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    s ? new THREE.Vector3(...s) : new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(m);
  return geo;
}

// Junta piezas [geometría, color] en una sola geometría con atributo «color».
export function fusionar(piezas) {
  const pos = [], nor = [], col = [];
  const c = new THREE.Color();
  for (const [geoOriginal, color] of piezas) {
    const g = geoOriginal.index ? geoOriginal.toNonIndexed() : geoOriginal;
    c.set(color);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 3) {
      pos.push(p[i], p[i + 1], p[i + 2]);
      nor.push(n[i], n[i + 1], n[i + 2]);
      col.push(c.r, c.g, c.b);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

// Textura dibujada en un canvas (números, vallas, césped). dibujar(ctx, ancho, alto).
export function texturaCanvas(ancho, alto, dibujar) {
  const cv = document.createElement('canvas');
  cv.width = ancho; cv.height = alto;
  dibujar(cv.getContext('2d'), ancho, alto);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
