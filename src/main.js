// main.js — Arma la escena y conecta las piezas del motor con el juego.

import * as THREE from 'three';
import { crearBucle } from './motor/bucle.js';
import { crearEventos } from './motor/eventos.js';
import { crearEntrada } from './motor/entrada.js';
import { Director } from './motor/camaras.js';
import { crearCine } from './motor/cine.js';
import { crearEstadio } from './mundo/estadio.js';
import { Partido } from './juego/partido.js';
import { VISTAS } from './juego/vistas.js';
import { crearHud } from './juego/hud.js';
import { conectarNarrador } from './juego/narrador.js';

// --- Render ---
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.78;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
document.getElementById('juego').appendChild(renderer.domElement);

const escena = new THREE.Scene();
escena.add(new THREE.HemisphereLight('#cfe3ff', '#3a4f2a', 0.35));
// Sol de tarde, bajo y cálido, desde atrás a la izquierda de la cámara TV: sombras largas y contraluz
const sol = new THREE.DirectionalLight('#ffe2bd', 3.1);
sol.position.set(-42, 30, -26);
sol.castShadow = true;
sol.shadow.camera.left = -58; sol.shadow.camera.right = 58;
sol.shadow.camera.top = 46; sol.shadow.camera.bottom = -46;
sol.shadow.camera.near = 5; sol.shadow.camera.far = 160;
sol.shadow.bias = -0.0002; sol.shadow.normalBias = 0.025; sol.shadow.radius = 3;
escena.add(sol);
crearEstadio(escena, renderer, sol.position);

// --- Juego ---
const eventos = crearEventos();
const partido = new Partido(escena, eventos);
const director = new Director(renderer, escena, VISTAS);
director.automatico = true;
const cine = crearCine(renderer, escena, director.camaraActiva);
const entrada = crearEntrada();
const hud = crearHud(document.getElementById('hud'), { partido, director, eventos });
conectarNarrador(eventos);

// El director automático: corta a la cámara del arco en un tiro y al dron tras un gol.
eventos.on('tiro', () => director.tomar('arco', 2.6));
eventos.on('gol', () => { director.tomar('balon', 1.4); setTimeout(() => director.tomar('dron', 2.2), 1400); });
eventos.on('atajada', () => director.tomar('arco', 1.4));

// --- Calidad: 1 = rápida (PC modesta), 2 = media, 3 = alta ---
let calidad = 3;
function aplicarCalidad() {
  const pr = [1, Math.min(1.5, devicePixelRatio), Math.min(2, devicePixelRatio)][calidad - 1];
  renderer.setPixelRatio(pr);
  sol.castShadow = calidad > 1;
  const tam = calidad === 3 ? 4096 : 2048;
  if (sol.shadow.mapSize.x !== tam) { sol.shadow.mapSize.set(tam, tam); sol.shadow.map?.dispose(); sol.shadow.map = null; }
  director.cine = calidad > 1 ? cine : null;
  cine.calidad(calidad);
  ajustar();
}
function ajustar() { renderer.setSize(innerWidth, innerHeight); cine.ajustar(innerWidth, innerHeight, renderer.getPixelRatio()); }
addEventListener('resize', ajustar);
aplicarCalidad();

// Clic en un recuadro del mosaico = pasarlo a pantalla completa
document.getElementById('hud').addEventListener('click', (e) => {
  const m = e.target.closest('.marco');
  if (m) director.elegir(m.dataset.clave);
});

// --- Bucle ---
const claves = director.claves;
function leerControles() {
  entrada.leerMando();
  const { x, y } = entrada.eje();
  const { adelante, derecha } = director.ejesPantalla();
  const m = partido.mando;
  m.dir.set(adelante.x * y + derecha.x * x, 0, adelante.z * y + derecha.z * x);
  m.sprint = entrada.mantiene('sprint');
  if (entrada.pulso('pase')) m.pase = true;
  m.tiroMantiene = entrada.mantiene('tiro');
  if (entrada.solto('tiro')) m.tiroSuelta = true;
  if (entrada.pulso('cambiar')) m.cambiar = true;

  for (let i = 0; i < claves.length; i++) if (entrada.pulso('cam' + (i + 1))) director.elegir(claves[i]);
  if (entrada.pulso('camaraSiguiente')) director.siguiente();
  if (entrada.pulso('mosaico')) director.mosaico = !director.mosaico;
  if (entrada.pulso('director')) { director.automatico = !director.automatico; director.forzada = null; }
  if (entrada.pulso('calidad')) { calidad = (calidad % 3) + 1; aplicarCalidad(); hud.avisar(`Calidad ${['rápida', 'media', 'cine'][calidad - 1]}`); }
  if (entrada.pulso('pausa')) { bucle.pausa = !bucle.pausa; hud.avisar(bucle.pausa ? 'Pausa' : 'Sigue', '', bucle.pausa ? 9999 : 0.8); }
  if (entrada.pulso('reiniciar')) partido.reiniciar();
  if (entrada.pulso('ayuda')) hud.alternarAyuda();
  entrada.finCuadro();
}

const bucle = crearBucle({
  paso: (dt) => partido.paso(dt),
  cuadro: (dt) => {
    leerControles();
    const dj = bucle.pausa ? 0 : dt;
    partido.actualizarVisual(dj);
    director.actualizar(dj, { partido });
    partido.detalle(director.camaraActiva, calidad > 1);
    director.dibujar(dt);
    hud.actualizar();
  },
});
bucle.iniciar();

// Gancho para pruebas y para curiosear desde la consola
window.LAB = { partido, director, bucle, entrada, eventos, renderer, escena, cine };
