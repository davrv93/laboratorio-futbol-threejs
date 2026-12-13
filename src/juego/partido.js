// partido.js — Reglas, jugadores, inteligencia simple de equipo y control del usuario.
//
// Flujo de cada paso (1/120 s):
//   decidir (IA) → control del usuario → mover jugadores → acciones (patadas, estiradas)
//   → conducción → física del balón → posesión y atajadas → reglas (gol, salidas) → cambio de jugador

import * as THREE from 'three';
import { CAMPO, ARCO, AREA, JUGADOR, FORMACION, EQUIPOS, DURACION_MIN, BALON } from '../config.js';
import { Balon, velocidadPaseRaso } from '../motor/fisica.js';
import { crearCuerpo, animar, elegirDetalle } from '../mundo/cuerpo.js';
import { crearBalon3d } from '../mundo/balon3d.js';

const L = CAMPO.largo, W = CAMPO.ancho, R = BALON.radio, G = 9.81;
const NUMEROS = [1, 2, 4, 3, 8, 7, 9];
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const azar = (a, b) => a + Math.random() * (b - a);
const V = () => new THREE.Vector3();

class Jugador {
  constructor(equipo, i, escena) {
    this.equipo = equipo;
    this.i = i;
    this.rol = FORMACION[i].rol;
    this.arquero = this.rol === 'ARQ';
    this.ataca = equipo === 0 ? 1 : -1;          // hacia qué lado del eje X ataca
    this.p = V(); this.v = V(); this.quiere = V();
    this.yaw = this.ataca > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.mira = null;            // punto al que mira cuando va despacio
    this.accion = null;          // { tipo: 'patada' | 'estirada' | 'barrida', t, ... }
    this.enfriar = 0;            // tiempo sin poder tocar el balón
    this.sprint = false;
    this.sostiene = false;       // arquero con el balón en las manos
    this.conduce = 0;            // segundos con el balón
    this.esperaPase = 0;
    this.piensa = Math.random() * 0.15;
    this.plan = null;
    const k = EQUIPOS[equipo], a = this.arquero ? k.arquero : k;
    this.cuerpo = crearCuerpo({
      camiseta: a.camiseta, short: a.short, medias: a.medias, detalle: k.detalle, botas: k.botas,
      guantes: this.arquero ? (equipo === 0 ? '#c8ef4a' : '#f6a33a') : null,
      numero: NUMEROS[i], semilla: equipo * 7 + i * 3 + 1,
    });
    escena.add(this.cuerpo.raiz);
  }
  get adelante() { return { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; }
  distA(x, z) { return Math.hypot(this.p.x - x, this.p.z - z); }
}

export class Partido {
  constructor(escena, eventos) {
    this.ev = eventos;
    this.balon = new Balon();
    this.balon3d = crearBalon3d();
    escena.add(this.balon3d);
    this.equipos = [0, 1].map((e) => FORMACION.map((_, i) => new Jugador(e, i, escena)));
    this.todos = this.equipos.flat();
    this.usuario = 0;                // equipo que maneja el usuario
    this.autopiloto = false;         // true = la IA juega también por el usuario (modo demostración)
    this.marcador = [0, 0];
    this.reloj = 0;                  // segundos reales jugados
    this.estado = 'reanudar';
    this.t = 0;
    this.carga = null;               // 0..1 mientras se mantiene «tiro»
    this.mando = { dir: V(), sprint: false, pase: false, tiroMantiene: false, tiroSuelta: false, cambiar: false };
    this.receptor = null;
    this.marca = crearMarca(escena, EQUIPOS[this.usuario].camiseta);
    this.activo = this.equipos[this.usuario][6];
    this.saqueInicial(0);
  }

  // ------------------------------------------------------------ reloj y estados
  get minuto() { return Math.min(90, (this.reloj / (DURACION_MIN * 60)) * 90); }
  get textoReloj() { const s = Math.floor(this.minuto * 60); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }

  reiniciar() {
    this.marcador = [0, 0]; this.reloj = 0;
    this.saqueInicial(Math.random() < 0.5 ? 0 : 1);
  }

  saqueInicial(equipo) {
    const b = this.balon;
    for (const j of this.todos) {
      const f = FORMACION[j.i];
      j.p.set(j.ataca * (-L / 2 + f.x * L * 0.55), 0, (f.z - 0.5) * W * 0.75);
      if (j.ataca * j.p.x > -1.5) j.p.x = -j.ataca * 1.5;
      j.v.set(0, 0, 0); j.accion = null; j.sostiene = false; j.enfriar = 0;
      j.yaw = j.ataca > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    const sacador = this.equipos[equipo][6];
    sacador.p.set(-sacador.ataca * 0.45, 0, 0);
    const apoyo = this.equipos[equipo][4];
    apoyo.p.set(-apoyo.ataca * 1.2, 0, 3.5);
    this.reanudar('inicio', equipo, 0, 0, sacador);
    this.ev.emitir('inicio', { equipo });
  }

  reanudar(tipo, equipo, x, z, sacador = null) {
    const b = this.balon;
    b.colocar(x, z); b.quieto = true; b.dueno = null;
    for (const j of this.todos) j.sostiene = false;
    if (!sacador) {
      const lista = this.equipos[equipo].filter((j) => tipo === 'meta' ? j.arquero : !j.arquero);
      sacador = lista.reduce((m, j) => (j.distA(x, z) < m.distA(x, z) ? j : m));
    }
    this.reanuda = { tipo, equipo, x, z, t: 0, sacador };
    this.estado = 'reanudar';
    this.receptor = null;
    if (equipo === this.usuario) this.activo = sacador;
    if (tipo !== 'inicio') this.ev.emitir('salida', { tipo, equipo });
  }

  // ------------------------------------------------------------ paso principal
  paso(dt) {
    this.t += dt;
    const b = this.balon;
    if (this.estado === 'juego') {
      this.reloj += dt;
      if (this.reloj >= DURACION_MIN * 60) { this.estado = 'final'; this.ev.emitir('final', { marcador: [...this.marcador] }); }
    }
    if (this.estado === 'gol' && this.t - this.tGol > 3.4) this.saqueInicial(1 - this.equipoGol);
    if (this.estado === 'reanudar') this.pasoReanudar(dt);

    for (const j of this.todos) {
      j.enfriar = Math.max(0, j.enfriar - dt);
      j.piensa -= dt;
      if (j.piensa <= 0) { j.piensa = 0.14 + Math.random() * 0.06; this.decidir(j); }
      this.seguirPlan(j, dt);
    }
    this.controlUsuario(dt);
    for (const j of this.todos) this.mover(j, dt);
    this.separar();
    for (const j of this.todos) this.acciones(j, dt);

    this.conducir();
    for (const choque of b.paso(dt)) this.ev.emitir(choque, {});
    if (this.estado === 'juego' || this.estado === 'reanudar') this.posesion();
    if (this.estado === 'juego') this.reglas();
    this.cambioAutomatico();
    this.mando.pase = this.mando.tiroSuelta = this.mando.cambiar = false;
  }

  pasoReanudar(dt) {
    const r = this.reanuda, s = r.sacador, b = this.balon;
    r.t += dt;
    // El sacador se para detrás del balón mirando al arco rival
    const tx = r.x - s.ataca * 0.4, tz = r.z;
    const llego = s.distA(tx, tz) < 0.35;
    if (r.t > (r.tipo === 'inicio' ? 1.2 : 4) || (llego && r.t > 0.9)) {
      s.p.set(tx, 0, tz); s.v.set(0, 0, 0);
      s.yaw = s.ataca > 0 ? Math.PI / 2 : -Math.PI / 2;
      b.quieto = false;
      if (r.tipo === 'meta' && s.arquero) { b.dueno = s; s.sostiene = true; s.conduce = 0; }
      else { b.dueno = s; s.conduce = 0; }
      b.ultimo = s;
      s.esperaPase = s.equipo === this.usuario ? 0 : 0.45;
      this.estado = 'juego';
    }
  }

  // ------------------------------------------------------------ IA
  decidir(j) {
    const b = this.balon;
    if (this.manejado(j) && this.estado !== 'reanudar') return;   // lo maneja el usuario
    j.sprint = false; j.mira = b.p;

    if (this.estado === 'gol' || this.estado === 'final') { j.plan = { tipo: 'quieto' }; return; }
    if (this.estado === 'juego' && b.dueno === j) { this.decidirConBalon(j); return; }
    if (j.arquero && !(this.estado === 'reanudar' && this.reanuda.sacador === j)) { j.plan = { tipo: 'arquero' }; return; }
    if (this.estado === 'reanudar') {
      const r = this.reanuda;
      j.plan = j === r.sacador ? { tipo: 'ir', x: r.x - j.ataca * 0.4, z: r.z, rapido: true } : { tipo: 'formacion' };
      return;
    }
    if (b.dueno === j) { this.decidirConBalon(j); return; }

    const mio = b.dueno ? b.dueno.equipo === j.equipo : false;
    if (this.receptor === j && !b.dueno) { j.plan = { tipo: 'balon' }; j.sprint = true; return; }
    if (mio) { j.plan = { tipo: 'formacion', apoyo: true }; return; }

    // Rival con el balón o balón suelto: el más cercano presiona, el segundo cubre
    const orden = this.equipos[j.equipo].filter((o) => !o.arquero).sort((a, c) => a.distA(b.p.x, b.p.z) - c.distA(b.p.x, b.p.z));
    if (orden[0] === j) {
      j.plan = { tipo: 'balon' };
      j.sprint = j.distA(b.p.x, b.p.z) > 3;
      const d = j.distA(b.p.x, b.p.z);
      if (b.dueno && d < 1.4 && j.enfriar <= 0 && Math.random() < (b.dueno.equipo === this.usuario ? 0.1 : 0.16)) this.barrer(j);
    } else if (orden[1] === j) {
      j.plan = { tipo: 'cubrir' };
    } else j.plan = { tipo: 'formacion' };
  }

  decidirConBalon(j) {
    const b = this.balon;
    if (j.sostiene) {
      if (j.conduce > 1.3) this.saqueArquero(j);
      j.plan = { tipo: 'quieto' };
      return;
    }
    if (j.esperaPase > 0) { j.plan = { tipo: 'quieto' }; return; }
    const gx = j.ataca * L / 2;
    const dArco = j.distA(gx, 0);
    const presion = this.rivalMasCerca(j);
    if (dArco < 22 && Math.abs(j.p.z) < 14 && Math.random() < 0.55) {
      this.tirar(j, azar(-0.85, 0.85), azar(0.45, 0.85));
    } else if ((presion.d < 2.6 && Math.random() < 0.6) || j.conduce > azar(2.2, 4.5)) {
      const m = this.mejorCompanero(j, null);
      if (m) this.pasar(j, m); else j.plan = { tipo: 'conducir' };
    } else j.plan = { tipo: 'conducir' };
  }

  seguirPlan(j, dt) {
    if (this.manejado(j) && this.estado !== 'reanudar') return;
    const b = this.balon, plan = j.plan || { tipo: 'quieto' };
    const vel = j.sprint ? JUGADOR.sprint : JUGADOR.velocidad;
    let tx = j.p.x, tz = j.p.z, rapidez = vel;
    if (j.esperaPase > 0) {
      j.esperaPase -= dt;
      if (j.esperaPase <= 0 && b.dueno === j) { const m = this.mejorCompanero(j, null); if (m) this.pasar(j, m); }
    }
    if (b.dueno === j) j.conduce += dt;

    switch (plan.tipo) {
      case 'quieto': rapidez = 0; break;
      case 'ir': tx = plan.x; tz = plan.z; break;
      case 'balon': {
        const adel = Math.min(0.6, j.distA(b.p.x, b.p.z) / 12);
        tx = b.p.x + b.v.x * adel; tz = b.p.z + b.v.z * adel;
        break;
      }
      case 'cubrir': {
        const ox = -j.ataca * L / 2;
        const dx = ox - b.p.x, dz = -b.p.z, d = Math.hypot(dx, dz) || 1;
        tx = b.p.x + (dx / d) * 6; tz = b.p.z + (dz / d) * 6;
        rapidez = vel * 0.85; break;
      }
      case 'conducir': {
        const gx = j.ataca * L / 2;
        let dx = gx - j.p.x, dz = (j.p.z * 0.4) - j.p.z;
        const r = this.rivalMasCerca(j);
        if (r.d < 4.5) { dx += (j.p.x - r.j.p.x) * 0.9; dz += (j.p.z - r.j.p.z) * 1.6; }
        const d = Math.hypot(dx, dz) || 1;
        tx = j.p.x + (dx / d) * 5; tz = j.p.z + (dz / d) * 5;
        rapidez = JUGADOR.velocidad * 0.82; break;
      }
      case 'arquero': this.planArquero(j); return;
      default: { const p = this.posicion(j, plan.apoyo); tx = p.x; tz = p.z; rapidez = vel * 0.8; }
    }
    const dx = tx - j.p.x, dz = tz - j.p.z, d = Math.hypot(dx, dz);
    const frena = Math.min(1, d / 1.5);
    if (d < 0.25 || rapidez === 0) j.quiere.set(0, 0, 0);
    else j.quiere.set((dx / d) * rapidez * frena, 0, (dz / d) * rapidez * frena);
  }

  posicion(j, apoyo) {
    const b = this.balon, f = FORMACION[j.i], a = j.ataca;
    const tiene = b.ultimo ? b.ultimo.equipo === j.equipo : false;
    let x = a * (-L / 2 + f.x * L) + lim(b.p.x * 0.5 + a * (tiene ? 7 : -3), -16, 16);
    let z = (f.z - 0.5) * W * 0.8 + b.p.z * 0.25;
    if (apoyo) { z += Math.sin(this.t * 0.7 + j.i) * 2.5; x += a * 2; }
    if (this.estado === 'reanudar' && j.equipo !== this.reanuda.equipo) {
      const r = this.reanuda, dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz);
      if (d < 6) { x = r.x + (dx / (d || 1)) * 6; z = r.z + (dz / (d || 1)) * 6; }
    }
    return { x: lim(x, -L / 2 + 1, L / 2 - 1), z: lim(z, -W / 2 + 1.2, W / 2 - 1.2) };
  }

  planArquero(j) {
    const b = this.balon, a = j.ataca, lx = -a * L / 2;
    if (j.accion) return;
    if (j.sostiene) { j.quiere.set(0, 0, 0); return; }
    const dBalon = Math.hypot(b.p.x - lx, b.p.z);
    // Sale a buscar un balón suelto cerca de su arco
    const libre = !b.dueno || b.dueno.equipo !== j.equipo;
    if (libre && dBalon < 8 && b.p.y < 1 && b.v.length() < 9 && this.masCercano(j.equipo) === j) {
      const dx = b.p.x - j.p.x, dz = b.p.z - j.p.z, d = Math.hypot(dx, dz) || 1;
      j.quiere.set((dx / d) * JUGADOR.sprint, 0, (dz / d) * JUGADOR.sprint);
      return;
    }
    // Se para en la línea entre el balón y el centro del arco
    const dx = b.p.x - lx, dz = b.p.z, d = Math.hypot(dx, dz) || 1;
    const sale = 1.0 + Math.min(3.5, dBalon / 9);
    const tx = lx + (dx / d) * sale, tz = lim((dz / d) * sale, -ARCO.ancho / 2 + 0.4, ARCO.ancho / 2 - 0.4);
    const mx = tx - j.p.x, mz = tz - j.p.z, md = Math.hypot(mx, mz);
    const rap = Math.min(JUGADOR.velocidad, md * 4);
    j.quiere.set(md > 0.05 ? (mx / md) * rap : 0, 0, md > 0.05 ? (mz / md) * rap : 0);
    j.mira = b.p;
    this.vigilarTiro(j);
  }

  // Si viene un tiro, decide si se estira y si va a llegar.
  vigilarTiro(j) {
    const b = this.balon, a = j.ataca, lx = -a * L / 2;
    if (b.dueno || j.accion || j.falla > this.t) return;
    if (b.v.x * -a < 6) return;                                  // no viene hacia su arco
    const t = (j.p.x - b.p.x) / b.v.x;
    if (t <= 0 || t > 1.1) return;
    const z = b.p.z + b.v.z * t;
    const y = Math.max(R, b.p.y + b.v.y * t - 0.5 * G * t * t);
    if (Math.abs(z) > ARCO.ancho / 2 + 0.8 || y > ARCO.alto + 0.5) return;
    const dz = z - j.p.z;
    const rapidez = b.v.length();
    const ataja = Math.random() < lim(1.02 - (rapidez - 12) * 0.032 - Math.abs(dz) * 0.1, 0.2, 0.96);
    if (Math.abs(dz) < 0.75 && y < 1.9) {
      if (!ataja) j.falla = this.t + 0.8;                      // se le escapa entre las manos
      return;
    }
    const vz = lim(dz / Math.max(t, 0.28), -7.5, 7.5) * (ataja ? 1 : 0.62);
    j.accion = { tipo: 'estirada', t: 0, lado: Math.sign(dz) * a, vz, ataja, resuelto: false };
    j.v.set(0, 0, 0);
  }

  saqueArquero(j) {
    const m = this.mejorCompanero(j, null, true);
    if (!m) return;
    const b = this.balon;
    b.dueno = null; j.sostiene = false;
    const dx = m.p.x - b.p.x, dz = m.p.z - b.p.z, d = Math.hypot(dx, dz);
    const larga = d > 20;
    const ang = larga ? 0.62 : 0.18;
    const v0 = larga ? Math.sqrt((G * d) / Math.sin(2 * ang)) * 1.06 : 11;
    b.v.set((dx / d) * v0 * Math.cos(ang), v0 * Math.sin(ang), (dz / d) * v0 * Math.cos(ang));
    b.ultimo = j; j.enfriar = 0.6;
    this.receptor = m;
    this.ev.emitir('pase', { de: j, a: m });
  }

  // ------------------------------------------------------------ control del usuario
  controlUsuario(dt) {
    const j = this.activo, m = this.mando, b = this.balon;
    if (!j || !this.manejado(j)) return;
    if (this.estado === 'gol' || this.estado === 'final') { j.quiere.set(0, 0, 0); return; }
    if (this.estado === 'reanudar') return;                        // el sacador va solo al balón

    j.sprint = m.sprint;
    const vel = m.sprint ? JUGADOR.sprint : JUGADOR.velocidad;
    j.quiere.set(m.dir.x * vel, 0, m.dir.z * vel);
    j.mira = m.dir.lengthSq() < 0.01 ? b.p : null;

    const cerca = j.distA(b.p.x, b.p.z) < 1.6 && b.p.y < 0.9;
    if (m.pase) {
      if (b.dueno === j || (!b.dueno && cerca)) {
        const dir = m.dir.lengthSq() > 0.01 ? m.dir : new THREE.Vector3(Math.sin(j.yaw), 0, Math.cos(j.yaw));
        const c = this.mejorCompanero(j, dir);
        if (c) this.pasar(j, c);
        else this.patear(j, new THREE.Vector3(dir.x, 0, dir.z).normalize().multiplyScalar(velocidadPaseRaso(14)), 'pase');
      } else if (b.dueno && b.dueno.equipo !== j.equipo) this.barrer(j);
    }
    if (m.tiroMantiene && (b.dueno === j || cerca || this.carga !== null)) this.carga = Math.min(1, (this.carga ?? 0) + dt / 0.9);
    if (m.tiroSuelta && this.carga !== null) {
      if (b.dueno === j || cerca) this.tirar(j, lim(m.dir.z * 1.2, -1, 1), this.carga);
      this.carga = null;
    }
    if (m.cambiar) {
      const otros = this.equipos[this.usuario].filter((o) => o !== j && !o.arquero);
      this.activo = otros.reduce((a, o) => (o.distA(b.p.x, b.p.z) < a.distA(b.p.x, b.p.z) ? o : a));
      this.carga = null;
    }
  }

  cambioAutomatico() {
    const b = this.balon, eq = this.equipos[this.usuario];
    if (this.estado === 'reanudar') return;
    if (b.dueno && b.dueno.equipo === this.usuario && !b.dueno.arquero) { if (this.activo !== b.dueno) { this.activo = b.dueno; this.carga = null; } return; }
    if (this.receptor && this.receptor.equipo === this.usuario && !b.dueno) { this.activo = this.receptor; return; }
    if (b.dueno === this.activo) return;
    const cerca = eq.filter((o) => !o.arquero).reduce((a, o) => (o.distA(b.p.x, b.p.z) < a.distA(b.p.x, b.p.z) ? o : a));
    if (cerca !== this.activo && cerca.distA(b.p.x, b.p.z) + 4 < this.activo.distA(b.p.x, b.p.z)) { this.activo = cerca; this.carga = null; }
  }

  // ------------------------------------------------------------ jugadas
  pasar(j, m) {
    const b = this.balon;
    const d0 = m.distA(b.p.x, b.p.z);
    const lleva = d0 / 12;
    const tx = m.p.x + m.v.x * lleva, tz = m.p.z + m.v.z * lleva;
    const dx = tx - b.p.x, dz = tz - b.p.z, d = Math.hypot(dx, dz) || 1;
    const bloqueado = this.bloqueo(b.p, { x: tx, z: tz }, 1 - j.equipo) > 0;
    let vel;
    if (d > 26 || (bloqueado && d > 12)) {                       // pase elevado
      const ang = 0.5, v0 = Math.sqrt((G * d * 0.92) / Math.sin(2 * ang)) * 1.07;
      vel = new THREE.Vector3((dx / d) * v0 * Math.cos(ang), v0 * Math.sin(ang), (dz / d) * v0 * Math.cos(ang));
    } else {
      const v0 = velocidadPaseRaso(d, 6);
      vel = new THREE.Vector3((dx / d) * v0, 0, (dz / d) * v0);
    }
    if (this.patear(j, vel, 'pase')) this.receptorPendiente = m;
  }

  tirar(j, lateral, fuerza) {
    const b = this.balon;
    const gx = j.ataca * (L / 2 + 0.5), gz = lateral * (ARCO.ancho / 2 - 0.4);
    let dx = gx - b.p.x, dz = gz - b.p.z;
    const d = Math.hypot(dx, dz);
    const error = azar(-1, 1) * (0.025 + 0.06 * fuerza);
    const c = Math.cos(error), s = Math.sin(error);
    [dx, dz] = [dx * c - dz * s, dx * s + dz * c];
    const v0 = 15 + 14 * fuerza;
    const elev = ((2 + 12 * fuerza) * Math.PI) / 180 + Math.min(0.08, d / 400) + azar(-0.02, 0.02);
    const vel = new THREE.Vector3((dx / d) * v0 * Math.cos(elev), v0 * Math.sin(elev), (dz / d) * v0 * Math.cos(elev));
    const giro = new THREE.Vector3(0, lateral * 6 * j.ataca, 0);   // un poco de comba hacia adentro
    this.patear(j, vel, 'tiro', fuerza, giro);
  }

  // La patada empieza ahora, pero el balón sale recién cuando el pie lo toca.
  patear(j, vel, clase, fuerza = 0.4, giro = new THREE.Vector3()) {
    if (j.accion) return false;
    j.accion = { tipo: 'patada', t: 0, contacto: clase === 'tiro' ? 0.17 : 0.11, fuerza: clase === 'tiro' ? 0.55 + 0.45 * fuerza : 0.3, vel, giro, clase, aplicado: false };
    j.yawPatada = Math.atan2(vel.x, vel.z);
    return true;
  }

  barrer(j) {
    if (j.accion || j.enfriar > 0) return;
    j.accion = { tipo: 'barrida', t: 0, resuelto: false };
    const b = this.balon, dx = b.p.x - j.p.x, dz = b.p.z - j.p.z, d = Math.hypot(dx, dz) || 1;
    j.yaw = Math.atan2(dx, dz);
    j.v.set((dx / d) * 6.5, 0, (dz / d) * 6.5);
  }

  acciones(j, dt) {
    const a = j.accion, b = this.balon;
    if (!a) return;
    a.t += dt;
    if (a.tipo === 'patada') {
      if (!a.aplicado && a.t >= a.contacto) {
        a.aplicado = true;
        const f = j.adelante;
        const px = j.p.x + f.x * 0.45, pz = j.p.z + f.z * 0.45;
        if (Math.hypot(b.p.x - px, b.p.z - pz) < 0.9 && b.p.y < 0.9 && !b.quieto) {
          b.dueno = null; b.p.y = Math.max(b.p.y, R + 0.01);
          b.v.copy(a.vel); b.w.copy(a.giro); b.ultimo = j; b.dentroArco = 0;
          j.enfriar = 0.35; j.conduce = 0;
          if (a.clase === 'tiro') { this.receptor = null; this.ev.emitir('tiro', { j, rapidez: a.vel.length() }); }
          else { this.receptor = this.receptorPendiente || null; this.ev.emitir('pase', { de: j, a: this.receptor }); }
        }
        this.receptorPendiente = null;
      }
      if (a.t > a.contacto + 0.42) j.accion = null;
    } else if (a.tipo === 'estirada') {
      if (a.t < 0.55) j.p.z += a.vz * dt * (1 - a.t / 0.55) * 1.6;
      if (!a.resuelto && a.ataja && !b.dueno) {
        const lateral = Math.abs(b.p.z - j.p.z), frente = Math.abs(b.p.x - j.p.x);
        if (frente < 0.8 && lateral < 1.75 && b.p.y < 2.45) {
          a.resuelto = true;
          const rap = b.v.length();
          if (rap < 18 && b.p.y < 1.7) { b.dueno = j; j.sostiene = true; j.conduce = 0; b.ultimo = j; }
          else {
            b.v.set(-b.v.x * 0.28, azar(1.5, 3.5), Math.sign(b.p.z - j.p.z || 1) * azar(3, 6));
            b.ultimo = j; j.enfriar = 0.8;
          }
          this.ev.emitir('atajada', { j, atrapada: j.sostiene });
        }
      }
      if (a.t > 1.6) j.accion = null;
    } else if (a.tipo === 'barrida') {
      j.v.multiplyScalar(1 - 3.2 * dt);
      if (!a.resuelto && a.t > 0.12 && a.t < 0.45) {
        const f = j.adelante, px = j.p.x + f.x * 0.7, pz = j.p.z + f.z * 0.7;
        if (Math.hypot(b.p.x - px, b.p.z - pz) < 0.85 && b.p.y < 0.5) {
          a.resuelto = true;
          const rival = b.dueno && b.dueno.equipo !== j.equipo ? b.dueno : null;
          const exito = j.equipo === this.usuario ? 0.72 : 0.5;
          if (Math.random() < exito) {
            if (rival) rival.enfriar = 0.8;
            b.dueno = null;
            b.v.set(f.x * azar(3, 6) + azar(-1.5, 1.5), 0, f.z * azar(3, 6) + azar(-1.5, 1.5));
            b.ultimo = j;
            this.ev.emitir('quite', { j });
          }
        }
      }
      if (a.t > 0.8) { j.accion = null; j.enfriar = 0.25; }
    }
  }

  // ------------------------------------------------------------ movimiento
  mover(j, dt) {
    const a = j.accion;
    if (a && (a.tipo === 'estirada' || a.tipo === 'barrida')) {
      j.p.addScaledVector(j.v, dt);
      this.limitar(j);
      return;
    }
    const max = j.sprint ? JUGADOR.sprint : JUGADOR.velocidad;
    const q = j.quiere.clone();
    if (q.length() > max) q.setLength(max);
    if (j === this.balon.dueno) q.multiplyScalar(0.9);              // con balón se corre un poco menos
    if (a && a.tipo === 'patada') q.multiplyScalar(0.3);
    const dvx = q.x - j.v.x, dvz = q.z - j.v.z, dl = Math.hypot(dvx, dvz);
    const acel = (q.lengthSq() < j.v.lengthSq() ? JUGADOR.frenado : JUGADOR.aceleracion) * dt;
    if (dl > acel) { j.v.x += (dvx / dl) * acel; j.v.z += (dvz / dl) * acel; } else { j.v.x = q.x; j.v.z = q.z; }
    j.p.addScaledVector(j.v, dt);
    this.limitar(j);

    let meta = j.yaw;
    const rap = Math.hypot(j.v.x, j.v.z);
    if (a && a.tipo === 'patada') meta = j.yawPatada;
    else if (j.arquero && j.mira && !j.sostiene) meta = Math.atan2(j.mira.x - j.p.x, j.mira.z - j.p.z);
    else if (rap > 0.8) meta = Math.atan2(j.v.x, j.v.z);
    else if (j.mira) meta = Math.atan2(j.mira.x - j.p.x, j.mira.z - j.p.z);
    let dif = ((meta - j.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const giro = JUGADOR.giro * (a && a.tipo === 'patada' ? 2.2 : 1) * dt;
    j.yaw += lim(dif, -giro, giro);
  }

  limitar(j) {
    j.p.x = lim(j.p.x, -L / 2 - 2.5, L / 2 + 2.5);
    j.p.z = lim(j.p.z, -W / 2 - 2, W / 2 + 2);
  }

  separar() {
    const t = this.todos;
    for (let i = 0; i < t.length; i++) for (let k = i + 1; k < t.length; k++) {
      const a = t[i], c = t[k], dx = c.p.x - a.p.x, dz = c.p.z - a.p.z, d = Math.hypot(dx, dz);
      if (d < 0.6 && d > 1e-4) {
        const e = (0.6 - d) / 2, nx = dx / d, nz = dz / d;
        a.p.x -= nx * e; a.p.z -= nz * e; c.p.x += nx * e; c.p.z += nz * e;
      }
    }
  }

  // ------------------------------------------------------------ balón: conducción y posesión
  conducir() {
    const b = this.balon, j = b.dueno;
    if (!j) return;
    const f = j.adelante;
    if (j.sostiene) {
      b.p.set(j.p.x + f.x * 0.3, 1.12, j.p.z + f.z * 0.3);
      b.v.copy(j.v); b.v.y = 0; b.w.set(0, 0, 0);
      return;
    }
    const rap = Math.hypot(j.v.x, j.v.z);
    const ade = 0.4 + 0.06 * rap;
    const tx = j.p.x + f.x * ade, tz = j.p.z + f.z * ade;
    if (Math.hypot(b.p.x - tx, b.p.z - tz) > 1.6) { b.dueno = null; return; }   // se le escapó
    b.v.x = j.v.x + (tx - b.p.x) * 9;
    b.v.z = j.v.z + (tz - b.p.z) * 9;
  }

  posesion() {
    const b = this.balon;
    if (b.quieto || (b.dueno && b.dueno.sostiene)) return;
    if (b.dueno) return;
    let mejor = null, md = Infinity;
    for (const j of this.todos) {
      if (j.enfriar > 0 || (j.accion && j.accion.tipo !== 'patada') || (j.falla && j.falla > this.t)) continue;
      const enArea = j.arquero && Math.abs(j.p.x) > L / 2 - AREA.largo && Math.abs(j.p.z) < AREA.ancho / 2;
      const f = j.adelante;
      const px = j.p.x + f.x * 0.25, pz = j.p.z + f.z * 0.25;
      const d = Math.hypot(b.p.x - px, b.p.z - pz);
      const alcance = enArea ? 0.95 : JUGADOR.alcancePie;
      const alto = enArea ? 2.3 : 0.62;
      if (d < alcance && b.p.y < alto) {
        const rel = Math.hypot(b.v.x - j.v.x, b.v.z - j.v.z);
        if (!enArea && rel > 17) { this.desviar(j); continue; }
        if (d < md) { md = d; mejor = j; }
      } else if (d < 0.32 && b.p.y >= alto && b.p.y < 1.85) this.desviar(j);   // le pega en el cuerpo
    }
    if (!mejor) return;
    const enArea = mejor.arquero && Math.abs(mejor.p.x) > L / 2 - AREA.largo;
    const eraTiro = b.ultimo && b.ultimo.equipo !== mejor.equipo && b.v.length() > 12;
    b.dueno = mejor; mejor.conduce = 0;
    if (enArea) { mejor.sostiene = true; if (eraTiro) this.ev.emitir('atajada', { j: mejor, atrapada: true }); }
    else { b.v.x = mejor.v.x; b.v.z = mejor.v.z; if (b.p.y > R + 0.05) b.v.y = Math.min(b.v.y, 0); }
    b.ultimo = mejor;
    if (this.receptor === mejor || (this.receptor && this.receptor.equipo !== mejor.equipo)) this.receptor = null;
  }

  desviar(j) {
    const b = this.balon, dx = b.p.x - j.p.x, dz = b.p.z - j.p.z, d = Math.hypot(dx, dz) || 1;
    const nx = dx / d, nz = dz / d, vn = b.v.x * nx + b.v.z * nz;
    if (vn < 0) { b.v.x -= 1.35 * vn * nx; b.v.z -= 1.35 * vn * nz; b.v.multiplyScalar(0.6); b.ultimo = j; }
  }

  // ------------------------------------------------------------ reglas
  reglas() {
    const b = this.balon;
    if (b.dentroArco && Math.abs(b.p.x) > L / 2 + R) {
      const equipo = b.dentroArco > 0 ? 0 : 1;
      this.marcador[equipo]++;
      this.estado = 'gol'; this.tGol = this.t; this.equipoGol = equipo;
      b.dueno = null; this.receptor = null;
      for (const j of this.todos) j.sostiene = false;
      this.ev.emitir('gol', { equipo, autor: b.ultimo, marcador: [...this.marcador], minuto: Math.floor(this.minuto) + 1 });
      return;
    }
    const ultimo = b.ultimo ? b.ultimo.equipo : 0;
    if (Math.abs(b.p.z) > W / 2 + R) {
      this.reanudar('banda', 1 - ultimo, lim(b.p.x, -L / 2 + 1, L / 2 - 1), Math.sign(b.p.z) * (W / 2 - 0.15));
    } else if (Math.abs(b.p.x) > L / 2 + R && !b.dentroArco) {
      const lado = Math.sign(b.p.x), defiende = lado > 0 ? 1 : 0;
      if (ultimo === defiende) this.reanudar('corner', 1 - defiende, lado * (L / 2 - 0.4), Math.sign(b.p.z || 1) * (W / 2 - 0.4));
      else this.reanudar('meta', defiende, lado * (L / 2 - 4), 0);
    }
  }

  // ------------------------------------------------------------ ayudantes
  manejado(j) { return !this.autopiloto && j === this.activo && j.equipo === this.usuario && !j.arquero; }
  rivalMasCerca(j) {
    let m = null, md = Infinity;
    for (const o of this.equipos[1 - j.equipo]) { const d = o.distA(j.p.x, j.p.z); if (d < md) { md = d; m = o; } }
    return { j: m, d: md };
  }
  masCercano(equipo) {
    const b = this.balon;
    return this.equipos[equipo].reduce((a, o) => (o.distA(b.p.x, b.p.z) < a.distA(b.p.x, b.p.z) ? o : a));
  }
  bloqueo(a, c, equipoRival) {
    let n = 0;
    const dx = c.x - a.x, dz = c.z - a.z, l2 = dx * dx + dz * dz || 1;
    for (const o of this.equipos[equipoRival]) {
      const t = lim(((o.p.x - a.x) * dx + (o.p.z - a.z) * dz) / l2, 0, 1);
      if (Math.hypot(a.x + dx * t - o.p.x, a.z + dz * t - o.p.z) < 1.3) n++;
    }
    return n;
  }
  // dir = dirección pedida (null = la IA elige). desdeArquero permite pases largos hacia atrás.
  mejorCompanero(j, dir, desdeArquero = false) {
    let mejor = null, ms = -Infinity;
    for (const m of this.equipos[j.equipo]) {
      if (m === j || m.arquero) continue;
      const dx = m.p.x - j.p.x, dz = m.p.z - j.p.z, d = Math.hypot(dx, dz);
      if (d < 4 || d > (desdeArquero ? 45 : 34)) continue;
      let s;
      if (dir) {
        const cos = (dx * dir.x + dz * dir.z) / (d * (Math.hypot(dir.x, dir.z) || 1));
        if (cos < 0.5) continue;
        s = cos * 3 - d / 30 - this.bloqueo(j.p, m.p, 1 - j.equipo) * 0.6;
      } else {
        const avance = (m.p.x - j.p.x) * j.ataca;
        const libre = Math.min(6, this.rivalMasCerca(m).d);
        s = avance * 0.06 + libre * 0.35 - this.bloqueo(j.p, m.p, 1 - j.equipo) * 1.5 - d / 40 + Math.random() * 0.5;
      }
      if (s > ms) { ms = s; mejor = m; }
    }
    return mejor;
  }

  // ------------------------------------------------------------ dibujo
  // Malla fina para los jugadores cerca de la cámara principal; liviana para el resto.
  detalle(camara, fino) {
    for (const j of this.todos) elegirDetalle(j.cuerpo, camara.position.distanceTo(j.cuerpo.raiz.position), fino);
  }

  actualizarVisual(dt) {
    for (const j of this.todos) {
      const c = j.cuerpo;
      c.raiz.position.set(j.p.x, 0, j.p.z);
      c.raiz.rotation.y = j.yaw;
      animar(c, {
        dt, vel: Math.hypot(j.v.x, j.v.z), accion: j.accion, arquero: j.arquero, sostiene: j.sostiene,
      });
    }
    const b = this.balon, m = this.balon3d;
    m.position.copy(b.p);
    const w = b.w.length();
    if (w > 0.01) m.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(b.w.clone().divideScalar(w), w * dt));
    const a = this.activo;
    this.marca.visible = !!a && this.estado !== 'final';
    if (a) { this.marca.position.set(a.p.x, 0.02, a.p.z); this.marca.rotation.y = a.yaw; }
  }
}

// Marca del jugador que maneja el usuario: un galón en el césped que apunta hacia donde mira.
function crearMarca(escena, color) {
  const s = new THREE.Shape();
  s.moveTo(0, 0.95); s.lineTo(0.42, 0.55); s.lineTo(0.3, 0.45); s.lineTo(0, 0.74); s.lineTo(-0.3, 0.45); s.lineTo(-0.42, 0.55); s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2);
  g.scale(1, 1, -1);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 2;
  escena.add(m);
  return m;
}
