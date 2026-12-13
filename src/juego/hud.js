// hud.js — Marcador, reloj, nombre de la cámara, barra de potencia, avisos y ayuda.
// Es HTML encima del canvas: más nítido y más fácil de cambiar que dibujarlo en 3D.

import * as THREE from 'three';
import { EQUIPOS } from '../config.js';

const TEXTO_SALIDA = { banda: 'Saque de banda', corner: 'Tiro de esquina', meta: 'Saque de meta' };

export function crearHud(raiz, { partido, director, eventos }) {
  raiz.innerHTML = `
    <div class="marcador">
      <span class="eq"><i style="background:${EQUIPOS[0].camiseta}"></i>${EQUIPOS[0].corto}</span>
      <b class="goles" id="goles">0 – 0</b>
      <span class="eq">${EQUIPOS[1].corto}<i style="background:${EQUIPOS[1].camiseta}"></i></span>
      <span class="reloj" id="reloj">00:00</span>
    </div>
    <div class="camara"><span id="cam"></span><span class="pill" id="dir">Director</span></div>
    <div class="marcos" id="marcos"></div>
    <div class="potencia" id="potencia"><div></div></div>
    <div class="aviso" id="aviso"></div>
    <div class="ayuda" id="ayuda">
      <span><kbd>WASD</kbd> mover</span><span><kbd>Shift</kbd> correr</span><span><kbd>Espacio</kbd> pase / quitar</span>
      <span><kbd>K</kbd> mantener para tirar</span><span><kbd>Q</kbd> cambiar jugador</span>
      <span><kbd>1</kbd>–<kbd>6</kbd> cámara</span><span><kbd>C</kbd> mosaico</span><span><kbd>X</kbd> director</span>
      <span><kbd>G</kbd> calidad</span><span><kbd>P</kbd> pausa</span><span><kbd>H</kbd> ocultar</span>
    </div>`;
  const $ = (id) => raiz.querySelector('#' + id);
  const goles = $('goles'), reloj = $('reloj'), cam = $('cam'), dir = $('dir'), marcos = $('marcos');
  const potencia = $('potencia'), barra = potencia.firstElementChild, aviso = $('aviso'), ayuda = $('ayuda');
  let avisoHasta = 0, marcosAntes = '';

  const avisar = (texto, clase = '', seg = 1.8) => {
    aviso.textContent = texto; aviso.className = 'aviso visible ' + clase;
    avisoHasta = performance.now() + seg * 1000;
  };
  eventos.on('gol', ({ equipo, minuto }) => avisar(`¡GOL! ${EQUIPOS[equipo].nombre} · ${minuto}'`, 'gol', 3));
  eventos.on('salida', ({ tipo }) => avisar(TEXTO_SALIDA[tipo] || '', '', 1.4));
  eventos.on('atajada', () => avisar('¡Atajada!', '', 1.2));
  eventos.on('poste', () => avisar('¡Al palo!', '', 1.2));
  eventos.on('final', ({ marcador }) => avisar(`Final ${marcador[0]} – ${marcador[1]} · R para jugar otra vez`, 'gol', 9999));
  eventos.on('inicio', () => { avisoHasta = 0; aviso.className = 'aviso'; });

  const v = new THREE.Vector3();
  return {
    alternarAyuda() { ayuda.classList.toggle('oculta'); },
    avisar,
    actualizar() {
      goles.textContent = `${partido.marcador[0]} – ${partido.marcador[1]}`;
      reloj.textContent = partido.textoReloj;
      cam.textContent = `Cámara ${director.claves.indexOf(director.activa) + 1} · ${director.vistas[director.activa].nombre}`;
      dir.classList.toggle('on', director.automatico);
      if (performance.now() > avisoHasta) aviso.classList.remove('visible');

      // Marcos y nombres de los recuadros del mosaico
      const cv = director.renderer.domElement;
      const rects = director.rectangulos(cv.clientWidth, cv.clientHeight).slice(1);
      const html = rects.map((r) => `<div class="marco" data-clave="${r.clave}" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"><span>${director.vistas[r.clave].nombre}</span></div>`).join('');
      if (html !== marcosAntes) { marcos.innerHTML = html; marcosAntes = html; }

      // Barra de potencia sobre el jugador activo
      const j = partido.activo;
      if (partido.carga !== null && j) {
        v.set(j.p.x, 2.15, j.p.z).project(director.camaraActiva);
        potencia.style.left = ((v.x + 1) / 2) * cv.clientWidth + 'px';
        potencia.style.top = ((1 - v.y) / 2) * cv.clientHeight + 'px';
        barra.style.width = Math.round(partido.carga * 100) + '%';
        potencia.classList.add('visible');
      } else potencia.classList.remove('visible');
    },
  };
}
