// config.js — Todo lo que se puede cambiar sin tocar el motor.
// Medidas en metros, tiempos en segundos, velocidades en m/s.

// Cancha de fútbol 7. El eje X va de arco a arco; el eje Z, de banda a banda.
export const CAMPO = { largo: 64, ancho: 40 };
export const ARCO = { ancho: 6, alto: 2, fondo: 1.4, poste: 0.06 };
export const AREA = { largo: 9, ancho: 24 };

export const BALON = {
  radio: 0.11,
  arrastre: 0.0133,   // resistencia del aire: 0,5·ρ·Cd·A / m
  magnus: 0.0058,     // efecto: 0,5·ρ·A·r / m
  rebote: 0.58,       // cuánto rebota en el césped (0 = nada, 1 = todo)
  rodadura: 0.75,     // frenado del césped cuando rueda, m/s²
};

export const JUGADOR = {
  velocidad: 6.2,
  sprint: 8.0,
  aceleracion: 13,
  frenado: 18,
  giro: 11,            // rad/s
  alcancePie: 0.62,    // distancia a la que controla el balón
};

// Cuánto dura el partido en minutos REALES (el reloj muestra 90:00).
export const DURACION_MIN = 6;

export const EQUIPOS = [
  { nombre: 'LOCAL', corto: 'LOC', camiseta: '#1d6fb8', detalle: '#ffffff', short: '#f4f6f8', medias: '#1d6fb8', botas: '#16181d',
    arquero: { camiseta: '#2fa36b', short: '#14402c', medias: '#2fa36b' } },
  { nombre: 'VISITA', corto: 'VIS', camiseta: '#e8692f', detalle: '#1b2433', short: '#1b2433', medias: '#e8692f', botas: '#f2f2f2',
    arquero: { camiseta: '#d9c62b', short: '#33300f', medias: '#d9c62b' } },
];

// Formación 1-2-3-1. x = 0 en el arco propio, 1 en el arco rival; z = 0 a 1 de banda a banda.
export const FORMACION = [
  { rol: 'ARQ', x: 0.02, z: 0.5 },
  { rol: 'DEF', x: 0.20, z: 0.28 },
  { rol: 'DEF', x: 0.20, z: 0.72 },
  { rol: 'MED', x: 0.40, z: 0.18 },
  { rol: 'MED', x: 0.38, z: 0.50 },
  { rol: 'MED', x: 0.40, z: 0.82 },
  { rol: 'DEL', x: 0.60, z: 0.50 },
];

// Vallas publicitarias: texto o { imagen: 'logos/mi-logo.png', fondo: '#fff' }.
// Rubro «vallas con logos»: cambia esta lista por tus patrocinadores.
export const PATROCINADORES = [
  'JMD LEARNING', 'TU MARCA AQUÍ', 'READY SET GO', 'HECHO CON THREE.JS', 'HACKATHON JMD', 'TU LOGO AQUÍ',
];

// Rubro «narrador»: pon aquí tus audios con tu voz clonada. Se elige uno al azar por evento.
// Ejemplo: gol: ['audio/gol-1.mp3', 'audio/gol-2.mp3']
export const NARRADOR = {
  inicio: [], gol: [], tiro: [], atajada: [], poste: [], salida: [], final: [],
};
