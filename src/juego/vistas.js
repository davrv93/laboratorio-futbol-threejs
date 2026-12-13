// vistas.js — Las 6 cámaras del laboratorio. Cada una recibe la cámara de Three.js, el dt y
// el estado del partido, y decide dónde ponerse. Para agregar una cámara, agrega una entrada.

import * as THREE from 'three';
import { CAMPO } from '../config.js';
import { suavizar } from '../motor/camaras.js';

const L = CAMPO.largo, W = CAMPO.ancho;
const pos = new THREE.Vector3(), mira = new THREE.Vector3();
const lim = (v, a, b) => Math.max(a, Math.min(b, v));

function aplicar(cam, rapidezPos, rapidezMira, dt) {
  const primera = cam.userData.primera;
  suavizar(cam.position, pos, rapidezPos, dt, primera);
  suavizar(cam.userData.mira, mira, rapidezMira, dt, primera);
  cam.lookAt(cam.userData.mira);
}

export const VISTAS = {
  tv: {
    nombre: 'TV', fov: 30,
    actualizar(cam, dt, { partido: p }) {
      const b = p.balon.p;
      mira.set(lim(b.x, -L / 2 + 9, L / 2 - 9), 0.5, b.z * 0.35);
      pos.set(mira.x * 0.92, 12, W / 2 + 8.5);   // delante del techo de la tribuna
      aplicar(cam, 2.2, 3, dt);
    },
  },
  jugador: {
    nombre: 'Jugador', fov: 52,
    actualizar(cam, dt, { partido: p }) {
      const j = p.activo, a = j.ataca;
      const b = p.balon.p;
      mira.set(j.p.x + a * 7, 0.9, j.p.z * 0.85 + b.z * 0.15);
      pos.set(j.p.x - a * 7.5, 3.4, j.p.z * 0.92);
      aplicar(cam, 4, 5, dt);
    },
  },
  tactica: {
    nombre: 'Táctica', fov: 38,
    actualizar(cam, dt, { partido: p }) {
      const b = p.balon.p;
      cam.up.set(0, 0, -1);
      mira.set(b.x * 0.25, 0, b.z * 0.1);
      pos.set(mira.x, 66, mira.z + 0.01);
      aplicar(cam, 2, 2, dt);
    },
  },
  arco: {
    nombre: 'Detrás del arco', fov: 44,
    actualizar(cam, dt, { partido: p }) {
      const b = p.balon.p;
      // Mira desde detrás del arco al que va el balón (o al que ataca quien lo tiene)
      const due = p.balon.dueno || p.balon.ultimo;
      let lado = Math.sign(b.x) || 1;
      if (due && Math.abs(b.x) < 12) lado = due.ataca;
      cam.userData.lado = cam.userData.primera ? lado : (cam.userData.lado ?? lado);
      if (Math.abs(b.x) > 14 || cam.userData.primera) cam.userData.lado = lado;
      const s = cam.userData.lado;
      pos.set(s * (L / 2 + 8), 3.6, lim(b.z * 0.25, -4, 4));
      mira.set(b.x, Math.max(0.6, b.y), b.z);
      aplicar(cam, 3, 5, dt);
    },
  },
  balon: {
    nombre: 'Balón', fov: 58,
    actualizar(cam, dt, { partido: p }) {
      const b = p.balon;
      const v = new THREE.Vector3(b.v.x, 0, b.v.z);
      if (v.length() < 2) { const j = b.dueno || p.activo; v.set(j.ataca, 0, 0); }
      v.normalize();
      const d = cam.userData.dir || v.clone();
      if (cam.userData.primera) d.copy(v); else d.lerp(v, 1 - Math.exp(-2.5 * dt)).normalize();
      cam.userData.dir = d;
      pos.set(b.p.x - d.x * 5.5 + d.z * 1.2, 2.5 + b.p.y * 0.6, b.p.z - d.z * 5.5 - d.x * 1.2);
      mira.set(b.p.x + d.x * 2.5, 0.3 + b.p.y * 0.8, b.p.z + d.z * 2.5);
      aplicar(cam, 7, 9, dt);
    },
  },
  dron: {
    nombre: 'Dron', fov: 48,
    actualizar(cam, dt, { partido: p }) {
      const b = p.balon.p;
      cam.userData.ang = (cam.userData.ang ?? 0.6) + dt * 0.18;
      const a = cam.userData.ang;
      mira.set(b.x, 0.5, b.z);
      pos.set(b.x + Math.cos(a) * 20, 11, b.z + Math.sin(a) * 20);
      aplicar(cam, 2.5, 3, dt);
    },
  },
};
