// narrador.js — Reproduce tus audios de narración cuando pasa algo en el partido.
// Rubro «narrador con voz clonada»: graba o genera los audios con tu voz y ponlos en
// config.js → NARRADOR. Si la lista está vacía, no suena nada (y no se pide ningún archivo).

import { NARRADOR } from '../config.js';

export function conectarNarrador(eventos) {
  let sonando = null, ultimo = 0;
  const decir = (clave, prioridad = 1) => {
    const lista = NARRADOR[clave];
    if (!lista || !lista.length) return;
    const ahora = performance.now();
    if (sonando && !sonando.ended && prioridad < 2 && ahora - ultimo < 2500) return;   // no se pisa a sí mismo
    if (sonando) sonando.pause();
    sonando = new Audio(lista[(Math.random() * lista.length) | 0]);
    sonando.play().catch(() => {});      // el navegador exige un clic antes del primer sonido
    ultimo = ahora;
  };
  eventos.on('inicio', () => decir('inicio'));
  eventos.on('tiro', () => decir('tiro'));
  eventos.on('atajada', () => decir('atajada'));
  eventos.on('poste', () => decir('poste'));
  eventos.on('salida', () => decir('salida'));
  eventos.on('gol', () => decir('gol', 2));
  eventos.on('final', () => decir('final', 2));
}
