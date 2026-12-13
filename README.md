# Laboratorio de fútbol · Three.js con motor propio

Base para el **Hackathon Ready Set Go! de JMD Learning**: un partido de fútbol 7 en 3D con
**6 cámaras**, controles simples, balón con física real y jugadores articulados.

- **Three.js solo dibuja.** El bucle, la física, la entrada, las cámaras y la IA son código
  propio, en archivos cortos que se pueden leer.
- **Los jugadores no son conos ni círculos, y tampoco son un modelo 3D descargado.** El cuerpo
  se esculpe con código usando campos de distancia: cada músculo (deltoides, bíceps, cuádriceps,
  gemelos), el cráneo y los rasgos de la cara (mandíbula, pómulos, nariz, labios, párpados,
  orejas) son formas simples que se funden como arcilla. La camiseta, el short, las medias y el
  pelo son el mismo cuerpo inflado y cortado en el dobladillo. Después se convierte en
  triángulos (surface nets) y se le pone un esqueleto de 14 huesos con pesos de piel, así que
  rodillas, codos y hombros se doblan sin piezas sueltas. Hay dos niveles de detalle: el fino
  para cámaras cercanas y el liviano para las lejanas.
- **Imagen de cine.** Cielo físico que ilumina la escena, materiales PBR con relieve (trama de
  la tela, poros, hebras de pelo, césped), oclusión ambiental (GTAO), bloom y una etapa de color
  con viñeta, grano y aberración. La tecla `G` cambia entre calidad rápida, media y cine.
- **No hace falta instalar nada.** Solo Node 18 o más nuevo, en Windows, Mac o Linux.

![Cámara del jugador con el mosaico de cámaras](docs/captura.png)

![Primer plano de los jugadores](docs/primer-plano.png)

## Probarlo

**En línea, sin instalar nada:** https://davrv93.github.io/laboratorio-futbol-threejs/

En tu computadora:

```bash
node servidor.mjs
```

Abre <http://localhost:8080>. El servidor es necesario porque el navegador no carga módulos
JavaScript con doble clic (`file://`). Para compartir el juego sin servidor, ve a
[Exportar](#exportar).

## Controles

| Acción | Teclado | Mando |
|---|---|---|
| Mover | `WASD` o flechas | Stick izquierdo |
| Correr | `Shift` | RB |
| Pase (sin balón: quitar) | `Espacio` o `J` | A |
| Tiro: mantener para cargar, soltar para patear | `K` | X o B |
| Cambiar de jugador | `Q` | LB |
| Cámara 1 a 6 | `1` … `6` (`V`: la siguiente) | Y |
| Mosaico de cámaras | `C` | |
| Director automático | `X` | |
| Calidad (rápida, media, alta) | `G` | |
| Pausa / reiniciar / ocultar ayuda | `P` / `R` / `H` | Start |

- La dirección es relativa a la pantalla: «arriba» es arriba en cualquier cámara.
- El pase busca al compañero que está en la dirección que apuntas.
- Al tirar, inclinar a un lado apunta a ese palo.
- Un clic en un recuadro del mosaico lo pasa a pantalla completa.

## Qué trae para cada rubro del hackathon

| Rubro | Qué hay en el laboratorio | Qué te toca a ti |
|---|---|---|
| Más de una cámara | 6 vistas: TV, jugador, táctica, detrás del arco, balón y dron. Mosaico con 2 recuadros. Director que corta solo en el tiro y en el gol | Agregar o mejorar vistas en `src/juego/vistas.js` |
| Física coherente | Gravedad, aire, efecto (curva), botes que pierden energía, rodadura con frenado. Postes, travesaño y red. El balón sale cuando el pie lo toca, y el arquero se estira sin rebotar | Afinar los números en `config.js` |
| Controles simples | 4 botones para jugar: mover, correr, pase y tiro. Mando compatible | Cambiar las teclas en `MAPA` de `src/motor/entrada.js` |
| Marcador y reloj | Marcador, reloj de 90 minutos en 6 minutos reales y avisos | Darle tu estilo en `src/juego/hud.js` |
| Vallas publicitarias | Vallas con textos de ejemplo | Poner tus logos en `PATROCINADORES` de `config.js` |
| Narrador con tu voz | Avisos de eventos ya conectados: inicio, tiro, atajada, palo, salida, gol y final | Poner tus audios en `NARRADOR` de `config.js` |
| Renderizado | Sombras, tono ACES, césped con franjas, estadio con público, 3 niveles de calidad | Lo que se te ocurra |

### Vallas con tus logos

En `src/config.js`, cada valla puede ser un texto o una imagen:

```js
export const PATROCINADORES = [
  'JMD LEARNING',
  { imagen: 'logos/mi-empresa.png', fondo: '#ffffff' },
];
```

### Narrador con tu voz clonada

Guarda tus audios (mp3, wav u ogg) en una carpeta `audio/` y nómbralos en `src/config.js`:

```js
export const NARRADOR = {
  gol: ['audio/gol-1.mp3', 'audio/gol-2.mp3'],
  tiro: ['audio/tiro.mp3'],
  atajada: ['audio/atajada.mp3'],
  // inicio, poste, salida, final…
};
```

Cuando hay varios audios para un mismo evento, se elige uno al azar. El gol interrumpe lo que
esté sonando. El navegador recién deja sonar audio después del primer clic o tecla.

## Cómo está armado

```
index.html            la página y el estilo del HUD
servidor.mjs          servidor local sin dependencias
exportar.mjs          empaqueta todo en un solo HTML (también sin dependencias)
vendor/               Three.js 0.170 y sus addons de posproceso y cielo (licencia MIT)
src/
  config.js           medidas, colores, formación, patrocinadores, narrador
  main.js             arma la escena y conecta todo
  motor/              el motor propio, sin nada de fútbol
    bucle.js          paso fijo de 1/120 s (misma física a 30, 60 o 144 Hz)
    fisica.js         el balón: aire, efecto, botes, rodadura, postes y red
    camaras.js        director de cámaras y dibujo en varias ventanas (setViewport + setScissor)
    entrada.js        teclado y mando → acciones
    eventos.js        avisos entre partes («gol», «tiro»…)
    geometria.js      modelar con código, texturas y mapas de relieve procedurales
    cine.js           posproceso: GTAO, bloom y etapa de color
  mundo/
    anatomia.js       el cuerpo esculpido con campos de distancia y su extracción a triángulos
    cuerpo.js         zonas, pesos de piel, ojos, número y la animación procedural
    balon3d.js        el balón de 12 pentágonos pintado por vértice
    estadio.js        césped, líneas, arcos, vallas, tribunas y torres de luz
  juego/
    partido.js        reglas, IA de equipo, arquero, control del usuario
    vistas.js         las 6 cámaras
    hud.js            marcador, reloj, potencia y avisos
    narrador.js       reproduce tus audios según los eventos
```

### Ideas para empezar

- **Una cámara nueva:** copia una entrada de `VISTAS` en `vistas.js`. Recibe la cámara, el `dt`
  y el partido, y decide `pos` (dónde se pone) y `mira` (a qué apunta).
- **Escuchar un evento:** `eventos.on('gol', ({ equipo, minuto }) => { … })` en `main.js`.
- **Probar desde la consola:** `LAB.partido.autopiloto = true` hace que la IA juegue por ti.
  Con `LAB.director.elegir('dron')` cambias de cámara.

## Exportar

```bash
node exportar.mjs
```

En `dist/` quedan dos archivos:

- `laboratorio-futbol.html`: un solo archivo que abre con doble clic, sin internet. Sirve para
  WhatsApp, un USB o un correo.
- `laboratorio-futbol-itch.zip`: listo para subir a itch.io como juego HTML5.

Para publicarlo en GitHub Pages, sube el repositorio y activa Pages en la rama `main`. La
página es `index.html`.

## Licencia

MIT. Three.js también es MIT (ver `vendor/three-LICENSE`).
