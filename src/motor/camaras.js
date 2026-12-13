// camaras.js — Director de cámaras y dibujo en varias ventanas a la vez.
//
// Cada «vista» es una función que, cuadro a cuadro, dice dónde poner la cámara y a qué mirar.
// El director dibuja una vista principal a pantalla completa y, en modo mosaico,
// otras dos en recuadros (picture-in-picture) con setViewport + setScissor.

import * as THREE from 'three';

export class Director {
  constructor(renderer, escena, vistas) {
    this.renderer = renderer;
    this.escena = escena;
    this.vistas = vistas;                       // { clave: { nombre, fov, actualizar(cam, dt, estado) } }
    this.claves = Object.keys(vistas);
    this.camaras = {};
    for (const k of this.claves) {
      const cam = new THREE.PerspectiveCamera(vistas[k].fov || 45, 16 / 9, 0.1, 3000);
      cam.userData.mira = new THREE.Vector3();
      cam.userData.primera = true;
      this.camaras[k] = cam;
    }
    this.principal = this.claves[0];
    this.recuadros = [this.claves[2], this.claves[3]];
    this.mosaico = true;
    this.automatico = false;   // el director elige solo según lo que pasa
    this.forzada = null;       // { clave, hasta } — toma impuesta por un evento
    this.reloj = 0;
  }

  get activa() { return this.forzada ? this.forzada.clave : this.principal; }
  get camaraActiva() { return this.camaras[this.activa]; }

  elegir(clave) {
    if (!this.vistas[clave]) return;
    const i = this.recuadros.indexOf(clave);
    if (i >= 0) this.recuadros[i] = this.principal;   // intercambia con el recuadro
    this.principal = clave;
    this.forzada = null;
  }
  siguiente() { this.elegir(this.claves[(this.claves.indexOf(this.principal) + 1) % this.claves.length]); }

  // Toma automática durante unos segundos (tiro, gol). Solo si el modo director está activo.
  tomar(clave, segundos) {
    if (!this.automatico) return;
    this.forzada = { clave, hasta: this.reloj + segundos };
    this.camaras[clave].userData.primera = true;
  }

  // Rectángulos en píxeles CSS: [{clave, x, y, w, h}] con y desde ARRIBA.
  rectangulos(ancho, alto) {
    const lista = [{ clave: this.activa, x: 0, y: 0, w: ancho, h: alto }];
    if (!this.mosaico) return lista;
    const vertical = alto > ancho;
    const w = Math.round(vertical ? ancho * 0.46 : Math.min(ancho * 0.24, 360));
    const h = Math.round(w * 9 / 16), m = 12;
    const otros = this.recuadros.filter((k) => k !== this.activa);
    if (otros.length < 2) otros.push(this.claves.find((k) => k !== this.activa && !otros.includes(k)));
    otros.slice(0, 2).forEach((clave, i) => {
      lista.push(vertical
        ? { clave, x: m + i * (w + m), y: alto - h - m - 70, w, h }
        : { clave, x: ancho - w - m, y: 64 + i * (h + m), w, h });
    });
    return lista;
  }

  actualizar(dt, estado) {
    this.reloj += dt;
    if (this.forzada && this.reloj > this.forzada.hasta) this.forzada = null;
    const visibles = new Set(this.rectangulos(1, 1).map((r) => r.clave));
    for (const k of this.claves) {
      if (!visibles.has(k)) { this.camaras[k].userData.primera = true; continue; }
      this.vistas[k].actualizar(this.camaras[k], dt, estado);
      this.camaras[k].userData.primera = false;
    }
  }

  // cine (opcional): posproceso para la vista principal; los recuadros se dibujan directo.
  dibujar(dt = 0) {
    const r = this.renderer, cv = r.domElement;
    const ancho = cv.clientWidth, alto = cv.clientHeight;
    r.shadowMap.needsUpdate = true;          // la sombra se calcula una vez por cuadro, no por ventana
    const rects = this.rectangulos(ancho, alto);
    rects.forEach((rect, i) => {
      const cam = this.camaras[rect.clave];
      cam.aspect = rect.w / rect.h;
      cam.updateProjectionMatrix();
      if (i === 0 && this.cine) {
        r.setScissorTest(false);
        r.setViewport(0, 0, ancho, alto);
        this.cine.dibujar(cam, dt);
        return;
      }
      r.setScissorTest(true);
      const y = alto - rect.y - rect.h;      // WebGL cuenta desde abajo
      r.setViewport(rect.x, y, rect.w, rect.h);
      r.setScissor(rect.x, y, rect.w, rect.h);
      r.render(this.escena, cam);
    });
    r.setScissorTest(false);
  }

  // Dirección «arriba de la pantalla» y «derecha» proyectadas en el césped (para mover al jugador).
  ejesPantalla() {
    const cam = this.camaraActiva;
    const e = cam.matrixWorld.elements;
    const adelante = new THREE.Vector3(-e[8], 0, -e[10]);
    if (adelante.lengthSq() < 0.05) adelante.set(e[4], 0, e[6]);   // cámara cenital: usa su «arriba»
    adelante.normalize();
    const derecha = new THREE.Vector3(-adelante.z, 0, adelante.x);
    return { adelante, derecha };
  }
}

// Ayudante de suavizado: acerca «actual» a «meta» sin depender de los fps.
export function suavizar(actual, meta, rapidez, dt, primera) {
  if (primera) return actual.copy(meta);
  return actual.lerp(meta, 1 - Math.exp(-rapidez * dt));
}
