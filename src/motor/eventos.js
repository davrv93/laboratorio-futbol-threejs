// eventos.js — Avisos entre partes del juego («hubo gol», «tiró», «atajó»).
// El narrador, el director de cámaras y el marcador escuchan sin conocerse entre sí.

export function crearEventos() {
  const oyentes = {};
  return {
    on(nombre, fn) { (oyentes[nombre] ||= []).push(fn); return () => { oyentes[nombre] = oyentes[nombre].filter((f) => f !== fn); }; },
    emitir(nombre, datos = {}) {
      for (const fn of oyentes[nombre] || []) fn(datos);
      for (const fn of oyentes['*'] || []) fn(nombre, datos);
    },
  };
}
