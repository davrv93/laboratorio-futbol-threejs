// bucle.js — Bucle de paso fijo.
// La física avanza siempre en pasos de 1/120 s, vaya el monitor a 30, 60 o 144 Hz.
// Así el balón cae igual en todas las computadoras.

export function crearBucle({ paso, cuadro, dt = 1 / 120 }) {
  const b = { pausa: false, escala: 1, tiempo: 0, fps: 60 };
  let acumulado = 0, anterior = performance.now(), media = 1 / 60;

  function avanzar(seg) {
    acumulado += seg * b.escala;
    let n = 0;
    while (acumulado >= dt && n < 24) { paso(dt); b.tiempo += dt; acumulado -= dt; n++; }
    if (n === 24) acumulado = 0;   // si la PC se trabó, no intentes ponerte al día
  }

  function vuelta(t) {
    const real = Math.min(0.1, (t - anterior) / 1000);
    anterior = t;
    media += (real - media) * 0.05;
    b.fps = Math.round(1 / media);
    if (!b.pausa) avanzar(real);
    cuadro(real);
    requestAnimationFrame(vuelta);
  }

  b.iniciar = () => requestAnimationFrame((t) => { anterior = t; vuelta(t); });
  b.avanzar = avanzar;   // para pruebas: avanza N segundos de juego sin esperar
  return b;
}
