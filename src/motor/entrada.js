// entrada.js — Teclado y mando (gamepad) convertidos en ACCIONES.
// El juego nunca pregunta «¿está apretada la tecla K?»: pregunta «¿quiere tirar?».
// Para cambiar los controles, cambia solo la tabla MAPA.

export const MAPA = {
  arriba: ['KeyW', 'ArrowUp'],
  abajo: ['KeyS', 'ArrowDown'],
  izquierda: ['KeyA', 'ArrowLeft'],
  derecha: ['KeyD', 'ArrowRight'],
  pase: ['Space', 'KeyJ', 'Pad0'],          // A en el mando
  tiro: ['KeyK', 'Pad2', 'Pad1'],           // X o B
  sprint: ['ShiftLeft', 'ShiftRight', 'Pad5', 'Pad7'],
  cambiar: ['KeyQ', 'KeyL', 'Pad4'],
  camaraSiguiente: ['KeyV', 'Pad3'],         // Y
  mosaico: ['KeyC'],
  director: ['KeyX'],
  calidad: ['KeyG'],
  pausa: ['KeyP', 'Escape', 'Pad9'],
  reiniciar: ['KeyR'],
  ayuda: ['KeyH'],
  cam1: ['Digit1'], cam2: ['Digit2'], cam3: ['Digit3'], cam4: ['Digit4'], cam5: ['Digit5'], cam6: ['Digit6'],
};

export function crearEntrada(objetivo = window) {
  const abajo = new Set();       // teclas apretadas ahora
  const nuevas = new Set();      // apretadas en este cuadro
  const sueltas = new Set();     // soltadas en este cuadro
  const stick = { x: 0, y: 0 };
  let padAntes = new Set();
  const NO_SCROLL = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

  objetivo.addEventListener('keydown', (e) => {
    if (NO_SCROLL.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    abajo.add(e.code); nuevas.add(e.code);
  });
  objetivo.addEventListener('keyup', (e) => { abajo.delete(e.code); sueltas.add(e.code); });
  window.addEventListener('blur', () => { for (const c of abajo) sueltas.add(c); abajo.clear(); });

  function leerMando() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = [...pads].find(Boolean);
    const ahora = new Set();
    stick.x = 0; stick.y = 0;
    if (pad) {
      pad.buttons.forEach((b, i) => { if (b.pressed) ahora.add('Pad' + i); });
      const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
      if (Math.hypot(ax, ay) > 0.22) { stick.x = ax; stick.y = -ay; }
      if (pad.buttons[12]?.pressed) stick.y = 1;
      if (pad.buttons[13]?.pressed) stick.y = -1;
      if (pad.buttons[14]?.pressed) stick.x = -1;
      if (pad.buttons[15]?.pressed) stick.x = 1;
    }
    for (const c of ahora) if (!padAntes.has(c)) { abajo.add(c); nuevas.add(c); }
    for (const c of padAntes) if (!ahora.has(c)) { abajo.delete(c); sueltas.add(c); }
    padAntes = ahora;
  }

  const alguna = (lista, conjunto) => lista.some((c) => conjunto.has(c));

  return {
    leerMando,
    mantiene: (accion) => alguna(MAPA[accion], abajo),
    pulso: (accion) => alguna(MAPA[accion], nuevas),
    solto: (accion) => alguna(MAPA[accion], sueltas),
    // Dirección pedida: x = derecha de la pantalla, y = arriba de la pantalla. Largo máximo 1.
    eje() {
      let x = stick.x, y = stick.y;
      if (alguna(MAPA.derecha, abajo)) x += 1;
      if (alguna(MAPA.izquierda, abajo)) x -= 1;
      if (alguna(MAPA.arriba, abajo)) y += 1;
      if (alguna(MAPA.abajo, abajo)) y -= 1;
      const l = Math.hypot(x, y);
      return l > 1 ? { x: x / l, y: y / l } : { x, y };
    },
    finCuadro() { nuevas.clear(); sueltas.clear(); },
    // Para pruebas automáticas
    simular(code, apretar) { if (apretar) { abajo.add(code); nuevas.add(code); } else { abajo.delete(code); sueltas.add(code); } },
  };
}
