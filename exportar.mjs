// exportar.mjs — Empaqueta el laboratorio en UN solo archivo HTML que abre con doble clic,
// sin internet y sin servidor. Funciona igual en Windows, Mac y Linux. Solo necesita Node 18+.
//
//   node exportar.mjs
//
// Crea en dist/:
//   laboratorio-futbol.html       todo adentro (Three.js + el motor + el juego)
//   laboratorio-futbol-itch.zip   el zip que pide itch.io (index.html en la raíz)
//
// Cómo empaqueta (sin librerías): cada módulo de src/ se envuelve en una función que devuelve
// lo que exporta, en el orden de sus dependencias; Three.js va en el import map como data: URL.

import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { join, dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = dirname(fileURLToPath(import.meta.url));
const dist = join(raiz, 'dist');
mkdirSync(dist, { recursive: true });

const modulos = new Map();   // ruta → código convertido
const orden = [];

function cargar(ruta) {
  if (modulos.has(ruta)) return;
  modulos.set(ruta, null);
  let codigo = readFileSync(join(raiz, ruta), 'utf8');
  codigo = codigo.replace(/^import \* as THREE from 'three';[ \t]*$/m, '');
  codigo = codigo.replace(/^import\s*\{([^}]*)\}\s*from\s*'([^']+)';?[ \t]*$/gm, (_, nombres, origen) => {
    const lista = nombres.replace(/\s+as\s+/g, ': ').replace(/\s+/g, ' ').trim();
    if (origen === 'three') return `const { ${lista} } = THREE;`;
    const dep = origen.startsWith('three/addons/')
      ? 'vendor/addons/' + origen.slice('three/addons/'.length)
      : posix.normalize(posix.join(posix.dirname(ruta), origen));
    cargar(dep);
    return `const { ${lista} } = __m[${JSON.stringify(dep)}];`;
  });
  const exportados = [];
  codigo = codigo.replace(/^export (async function|function|class|const|let) (\w+)/gm, (_, tipo, nombre) => { exportados.push(nombre); return `${tipo} ${nombre}`; });
  codigo = codigo.replace(/^export\s*\{([^}]*)\};?[ \t]*$/gm, (_, nombres) => { exportados.push(...nombres.split(',').map((n) => n.trim()).filter(Boolean)); return ''; });
  const resto = codigo.match(/^\s*(import|export)\b.*$/m);
  if (resto) throw new Error(`${ruta}: no sé empaquetar esta línea → ${resto[0].trim()}`);
  modulos.set(ruta, `// ── ${ruta}\n__m[${JSON.stringify(ruta)}] = (() => {\n${codigo}\nreturn { ${exportados.join(', ')} };\n})();\n`);
  orden.push(ruta);
}
cargar('src/main.js');

const juego = `import * as THREE from 'three';\nconst __m = {};\n${orden.map((r) => modulos.get(r)).join('\n')}`.replace(/<\/script/gi, '<\\/script');
const three = readFileSync(join(raiz, 'vendor/three.module.min.js'));
const mapa = JSON.stringify({ imports: { three: 'data:text/javascript;base64,' + three.toString('base64') } });

let html = readFileSync(join(raiz, 'index.html'), 'utf8');
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>/, () => `<script type="importmap">${mapa}</script>`);
html = html.replace(/<script type="module" src="[^"]+"><\/script>/, () => `<script type="module">\n${juego}\n</script>`);

const unico = join(dist, 'laboratorio-futbol.html');
writeFileSync(unico, html);
const zip = crearZip([{ nombre: 'index.html', datos: Buffer.from(html) }]);
const archivoZip = join(dist, 'laboratorio-futbol-itch.zip');
writeFileSync(archivoZip, zip);

console.log(`Módulos: ${orden.length}`);
console.log(`Listo:\n  ${unico}  (${kb(statSync(unico).size)})\n  ${archivoZip}  (${kb(zip.length)})`);
console.log('Pruébalo: abre dist/laboratorio-futbol.html con doble clic.');

function kb(n) { return n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' KB'; }

function crearZip(archivos) {
  const tabla = new Uint32Array(256).map((_, n) => {
    let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0;
  });
  const crc32 = (buf) => { let c = ~0; for (const b of buf) c = tabla[(c ^ b) & 255] ^ (c >>> 8); return (~c) >>> 0; };
  const locales = [], centrales = []; let offset = 0;
  for (const { nombre, datos } of archivos) {
    const n = Buffer.from(nombre), comp = deflateRawSync(datos, { level: 9 }), crc = crc32(datos);
    const loc = Buffer.alloc(30); loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(0x0800, 6);
    loc.writeUInt16LE(8, 8); loc.writeUInt32LE(crc, 14); loc.writeUInt32LE(comp.length, 18); loc.writeUInt32LE(datos.length, 22); loc.writeUInt16LE(n.length, 26);
    const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(8, 10); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(datos.length, 24); cen.writeUInt16LE(n.length, 28); cen.writeUInt32LE(offset, 42);
    locales.push(loc, n, comp); centrales.push(cen, n);
    offset += loc.length + n.length + comp.length;
  }
  const central = Buffer.concat(centrales);
  const fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(archivos.length, 8); fin.writeUInt16LE(archivos.length, 10);
  fin.writeUInt32LE(central.length, 12); fin.writeUInt32LE(offset, 16);
  return Buffer.concat([...locales, central, fin]);
}
