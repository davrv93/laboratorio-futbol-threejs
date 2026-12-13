// balon3d.js — El balón clásico (12 pentágonos negros) pintado por vértice, sin texturas.
// Los pentágonos salen de los 12 vértices de un icosaedro, igual que en el balón real.

import * as THREE from 'three';
import { BALON } from '../config.js';

export function crearBalon3d() {
  const g = new THREE.IcosahedronGeometry(1, 5);
  const centros = unicos(new THREE.IcosahedronGeometry(1, 0));
  // Los vértices del pentágono apuntan a los 5 vecinos; sus lados miran a la bisectriz de cada par.
  const vecinos = centros.map((c) => {
    const d = centros.filter((o) => o !== c)
      .sort((a, b) => a.distanceTo(c) - b.distanceTo(c)).slice(0, 5)
      .map((n) => n.clone().addScaledVector(c, -c.dot(n)).normalize());
    const u = d[0], w = new THREE.Vector3().crossVectors(c, u);
    d.sort((a, b) => Math.atan2(a.dot(w), a.dot(u)) - Math.atan2(b.dot(w), b.dot(u)));
    return d.map((v, i) => v.clone().add(d[(i + 1) % 5]).normalize());
  });

  const pos = g.attributes.position, col = [], p = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).normalize();
    let tono = 0.95;
    centros.forEach((c, k) => {
      const d = p.dot(c);
      if (d < 0.75) return;
      q.copy(p).divideScalar(d).sub(c);                    // proyección en el plano tangente
      let r = 0;
      for (const v of vecinos[k]) r = Math.max(r, q.dot(v));
      if (r < 0.275) tono = 0.06;
      else if (r < 0.295) tono = Math.min(tono, 0.45);       // costura
    });
    col.push(tono, tono, tono * 0.98);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.scale(BALON.radio, BALON.radio, BALON.radio);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }));
  m.castShadow = true;
  return m;
}

function unicos(geo) {
  const p = geo.attributes.position, out = [];
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i).normalize();
    if (!out.some((o) => o.distanceTo(v) < 1e-3)) out.push(v);
  }
  return out;
}
