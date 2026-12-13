// fisica.js — Física propia del balón. Sin librerías.
//
// En el aire:  gravedad + resistencia del aire (crece con v²) + efecto Magnus (la curva).
// En el suelo: rebota perdiendo energía y, cuando ya no rebota, rueda frenando.
// Choca con postes, travesaño y red. Nunca «flota» ni atraviesa el arco.

import * as THREE from 'three';
import { BALON, CAMPO, ARCO } from '../config.js';

const G = 9.81;
const R = BALON.radio;
const tmp = new THREE.Vector3();

export class Balon {
  constructor() {
    this.p = new THREE.Vector3(0, R, 0);   // posición del centro
    this.v = new THREE.Vector3();          // velocidad
    this.w = new THREE.Vector3();          // giro (rad/s), para la curva y para que ruede
    this.dueno = null;                     // jugador que lo conduce
    this.ultimo = null;                    // último jugador que lo tocó
    this.quieto = false;                   // detenido por el árbitro (saques)
    this.dentroArco = 0;                   // -1 o 1 si entró por la boca de ese arco
  }

  get enSuelo() { return this.p.y <= R + 0.01 && Math.abs(this.v.y) < 0.4; }

  colocar(x, z) {
    this.p.set(x, R, z); this.v.set(0, 0, 0); this.w.set(0, 0, 0);
    this.dentroArco = 0;
  }

  // Devuelve una lista de choques («poste») para que el partido los anuncie.
  paso(dt) {
    const choques = [];
    if (this.quieto) return choques;
    const { p, v, w } = this;
    const antes = p.clone();
    const rapidez = v.length();
    const apoyado = p.y <= R + 0.002 && v.y <= 0.05;

    if (!apoyado) {
      v.y -= G * dt;
      if (rapidez > 0.01) {
        v.addScaledVector(v, -BALON.arrastre * rapidez * dt);
        tmp.crossVectors(w, v).multiplyScalar(BALON.magnus * dt);
        v.add(tmp);
      }
      w.multiplyScalar(1 - 0.08 * dt);
    } else {
      p.y = R; v.y = 0;
      if (!this.dueno) {
        const h = Math.hypot(v.x, v.z);
        if (h > 0) {
          const frena = Math.min(h, (BALON.rodadura + BALON.arrastre * h * h) * dt);
          v.x -= (v.x / h) * frena; v.z -= (v.z / h) * frena;
        }
      }
      // Rodar sin resbalar: giro = (arriba × v) / r
      w.set(v.z / R, w.y * (1 - 3 * dt), -v.x / R);
    }

    p.addScaledVector(v, dt);

    // Bote en el césped
    if (p.y < R) {
      p.y = R;
      if (v.y < -0.7 && !this.dueno) {          // si lo conduce un jugador, lo amortigua
        v.y = -v.y * BALON.rebote;
        v.x *= 0.88; v.z *= 0.88;       // el césped frena un poco en cada bote
      } else v.y = 0;
    }

    for (const lado of [-1, 1]) this.chocarArco(lado, antes, choques);
    return choques;
  }

  chocarArco(lado, antes, choques) {
    const { p, v } = this;
    const lx = lado * CAMPO.largo / 2;
    const r = ARCO.poste, zp = ARCO.ancho / 2 + r, alto = ARCO.alto + r;
    const xp = lx + lado * r;

    // Postes (cilindros verticales)
    for (const zs of [-zp, zp]) {
      const dx = p.x - xp, dz = p.z - zs, d = Math.hypot(dx, dz);
      if (d < R + r && p.y < alto + R) {
        const nx = dx / (d || 1), nz = dz / (d || 1);
        p.x = xp + nx * (R + r); p.z = zs + nz * (R + r);
        const vn = v.x * nx + v.z * nz;
        if (vn < 0) { v.x -= 1.7 * vn * nx; v.z -= 1.7 * vn * nz; if (-vn > 3) choques.push('poste'); }
      }
    }
    // Travesaño (cilindro horizontal)
    if (Math.abs(p.z) < zp) {
      const dx = p.x - xp, dy = p.y - alto, d = Math.hypot(dx, dy);
      if (d < R + r) {
        const nx = dx / (d || 1), ny = dy / (d || 1);
        p.x = xp + nx * (R + r); p.y = alto + ny * (R + r);
        const vn = v.x * nx + v.y * ny;
        if (vn < 0) { v.x -= 1.7 * vn * nx; v.y -= 1.7 * vn * ny; if (-vn > 3) choques.push('poste'); }
      }
    }

    // ¿Cruzó la línea por la boca del arco?
    const fueraAntes = lado * antes.x < CAMPO.largo / 2;
    const fueraAhora = lado * p.x >= CAMPO.largo / 2;
    if (fueraAntes && fueraAhora && Math.abs(p.z) < ARCO.ancho / 2 && p.y < ARCO.alto) this.dentroArco = lado;

    // Red: si está dentro del volumen del arco, la red lo frena y no lo deja salir.
    const fondo = lx + lado * ARCO.fondo;
    const enVolumen = lado * p.x > CAMPO.largo / 2 && lado * p.x < lado * fondo + R && Math.abs(p.z) < zp + R && p.y < alto + R;
    if (!enVolumen) return;
    if (this.dentroArco === lado) {
      if (lado * p.x > lado * fondo - R) { p.x = fondo - lado * R; v.x *= -0.12; v.z *= 0.5; }
      if (Math.abs(p.z) > zp - R) { p.z = Math.sign(p.z) * (zp - R); v.z *= -0.15; v.x *= 0.6; }
      if (p.y > alto - R) { p.y = alto - R; v.y *= -0.1; }
    } else if (!(lado * antes.x > CAMPO.largo / 2 && lado * antes.x < lado * fondo + R && Math.abs(antes.z) < zp + R && antes.y < alto + R)) {
      // Entró por atrás o por el costado: la red lo devuelve.
      p.copy(antes); v.multiplyScalar(-0.2);
    }
  }
}

// Velocidad inicial para que un pase raso llegue a «distancia» con «llegada» m/s.
export function velocidadPaseRaso(distancia, llegada = 6) {
  const a = BALON.rodadura + 0.4;   // frenado medio del césped + aire
  return Math.min(24, Math.sqrt(llegada * llegada + 2 * a * distancia));
}
