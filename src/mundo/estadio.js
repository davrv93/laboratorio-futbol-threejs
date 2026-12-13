// estadio.js — Cancha, líneas, arcos con red, vallas, tribunas, torres de luz y cielo.
// Todo se dibuja con código: texturas en canvas y geometrías simples.

import * as THREE from 'three';
import { CAMPO, ARCO, AREA, PATROCINADORES } from '../config.js';
import { texturaCanvas, fusionar, ubicar, mapaNormal, ruidoTile } from '../motor/geometria.js';
import { Sky } from 'three/addons/objects/Sky.js';

const L = CAMPO.largo, W = CAMPO.ancho;

export function crearEstadio(escena, renderer, sol) {
  cielo(escena, renderer, sol);
  cesped(escena);
  lineas(escena);
  for (const lado of [-1, 1]) escena.add(arco(lado));
  vallas(escena);
  tribunas(escena);
  torres(escena);
}

// Cielo físico (dispersión atmosférica) y luz de ambiente sacada de ese mismo cielo:
// los colores del cielo tiñen la luz que reciben jugadores, césped y tribunas.
function cielo(escena, renderer, sol) {
  const crear = () => {
    const s = new Sky();
    s.scale.setScalar(2500);
    const u = s.material.uniforms;
    u.turbidity.value = 2.6; u.rayleigh.value = 1.9; u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.82;
    u.sunPosition.value.copy(sol).normalize();
    return s;
  };
  escena.add(crear());
  const pm = new THREE.PMREMGenerator(renderer);
  const solo = new THREE.Scene();
  solo.add(crear());
  escena.environment = pm.fromScene(solo, 0, 1, 3000).texture;
  escena.environmentIntensity = 0.38;
  pm.dispose();
  escena.fog = new THREE.Fog('#b9cad8', 180, 700);
}

function cesped(escena) {
  const margen = 9, ancho = L + margen * 2, alto = W + margen * 2;
  const pxm = 24;   // píxeles por metro
  const tex = texturaCanvas(Math.round(ancho * pxm), Math.round(alto * pxm), (c, w, h) => {
    c.fillStyle = '#3f7d34'; c.fillRect(0, 0, w, h);
    // franjas de corte cada 4 m
    for (let x = 0, i = 0; x < w; x += 4 * pxm, i++) {
      c.fillStyle = i % 2 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.05)';
      c.fillRect(x, 0, 4 * pxm, h);
    }
    // grano
    for (let i = 0; i < 90000; i++) {
      const v = Math.random();
      c.fillStyle = v < 0.5 ? `rgba(20,50,15,${0.08 + v * 0.1})` : `rgba(150,190,90,${(v - 0.5) * 0.12})`;
      c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1);
    }
    // desgaste en las áreas y el centro
    const gasto = (x, y, r) => {
      const gr = c.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(120,110,60,0.22)'); gr.addColorStop(1, 'rgba(120,110,60,0)');
      c.fillStyle = gr; c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    gasto(w / 2, h / 2, 5 * pxm);
    gasto(margen * pxm + 2 * pxm, h / 2, 4 * pxm);
    gasto(w - margen * pxm - 2 * pxm, h / 2, 4 * pxm);
  });
  // Relieve del césped: hojas cortas en todas direcciones (se repite cada 0,5 m)
  const relieve = mapaNormal(256, (x, y) => ruidoTile(x, y, 64, 1) * 0.6 + ruidoTile(x, y, 16, 2) * 0.4, 3);
  relieve.repeat.set(ancho * 2, alto * 2);
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, normalMap: relieve, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 0.6 }));
  suelo.rotation.x = -Math.PI / 2;
  suelo.receiveShadow = true;
  escena.add(suelo);

  // Pista alrededor
  const pista = new THREE.Mesh(new THREE.PlaneGeometry(260, 200), new THREE.MeshStandardMaterial({ color: '#4a5a49', roughness: 1 }));
  pista.rotation.x = -Math.PI / 2; pista.position.y = -0.02; pista.receiveShadow = true;
  escena.add(pista);
}

function lineas(escena) {
  const a = 0.12, piezas = [];
  const tira = (x1, z1, x2, z2) => {
    const dx = x2 - x1, dz = z2 - z1, largo = Math.hypot(dx, dz);
    const g = new THREE.PlaneGeometry(largo + a, a);
    g.rotateX(-Math.PI / 2);
    g.rotateY(-Math.atan2(dz, dx));
    g.translate((x1 + x2) / 2, 0, (z1 + z2) / 2);
    piezas.push([g, '#f3f5ef']);
  };
  const aro = (x, z, r, desde = 0, largo = Math.PI * 2) => {
    const g = new THREE.RingGeometry(r - a / 2, r + a / 2, 64, 1, desde, largo);
    g.rotateX(-Math.PI / 2); g.translate(x, 0, z);
    piezas.push([g, '#f3f5ef']);
  };
  const punto = (x, z, r = 0.16) => { const g = new THREE.CircleGeometry(r, 16); g.rotateX(-Math.PI / 2); g.translate(x, 0, z); piezas.push([g, '#f3f5ef']); };
  const rect = (x1, z1, x2, z2) => { tira(x1, z1, x2, z1); tira(x2, z1, x2, z2); tira(x2, z2, x1, z2); tira(x1, z2, x1, z1); };

  rect(-L / 2, -W / 2, L / 2, W / 2);
  tira(0, -W / 2, 0, W / 2);
  aro(0, 0, 6); punto(0, 0);
  for (const s of [-1, 1]) {
    const x = s * L / 2;
    rect(x, -AREA.ancho / 2, x - s * AREA.largo, AREA.ancho / 2);
    rect(x, -ARCO.ancho / 2 - 3, x - s * 3, ARCO.ancho / 2 + 3);
    punto(x - s * 8, 0);
    // media luna
    const ang = Math.acos((AREA.largo - 8) / 6);
    aro(x - s * 8, 0, 6, s > 0 ? Math.PI - ang : -ang, ang * 2);
    // córners
    aro(x, -W / 2, 1, s > 0 ? Math.PI : -Math.PI / 2, Math.PI / 2);
    aro(x, W / 2, 1, s > 0 ? Math.PI / 2 : 0, Math.PI / 2);
  }
  const m = new THREE.Mesh(fusionar(piezas), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4 }));
  m.position.y = 0.006; m.receiveShadow = true;
  escena.add(m);
}

function arco(lado) {
  const g = new THREE.Group();
  const r = ARCO.poste, x = lado * (L / 2 + r), z = ARCO.ancho / 2 + r, alto = ARCO.alto + r, fondo = lado * (L / 2 + ARCO.fondo);
  const blanco = new THREE.MeshStandardMaterial({ color: '#f7f7f4', roughness: 0.35, metalness: 0.1 });
  const tubo = (a, b, radio = r) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radio, radio, va.distanceTo(vb), 12), blanco);
    m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    m.castShadow = true;
    g.add(m);
  };
  tubo([x, 0, -z], [x, alto, -z]); tubo([x, 0, z], [x, alto, z]);
  tubo([x, alto, -z - r], [x, alto, z + r]);
  // soportes de atrás
  const fino = 0.025;
  tubo([x, alto, -z], [fondo, alto * 0.75, -z], fino); tubo([x, alto, z], [fondo, alto * 0.75, z], fino);
  tubo([fondo, 0, -z], [fondo, alto * 0.75, -z], fino); tubo([fondo, 0, z], [fondo, alto * 0.75, z], fino);
  tubo([fondo, 0, -z], [fondo, 0, z], fino);

  // Red: rejilla de líneas en los planos de atrás, techo y costados
  const v = [], paso = 0.2;
  const xa = x, xb = fondo, ya = alto, yb = alto * 0.75;
  for (let zz = -z; zz <= z + 0.001; zz += paso) {                     // verticales atrás + techo
    v.push(xb, 0, zz, xb, yb, zz, xa, ya, zz, xb, yb, zz);
  }
  for (let yy = 0; yy <= yb + 0.001; yy += paso) v.push(xb, yy, -z, xb, yy, z);
  for (let t = 0; t <= 1.001; t += paso / Math.abs(xb - xa)) {
    const xx = xa + (xb - xa) * t, yy = ya + (yb - ya) * t;
    v.push(xx, yy, -z, xx, yy, z);                                       // techo
    v.push(xx, 0, -z, xx, yy, -z, xx, 0, z, xx, yy, z);                  // costados
  }
  for (const zs of [-z, z]) for (let yy = 0; yy <= ya; yy += paso) {
    const t = yy > yb ? (ya - yy) / (ya - yb) : 1;
    v.push(xa, yy, zs, xa + (xb - xa) * t, yy, zs);
  }
  const red = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)),
    new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45 }));
  g.add(red);
  return g;
}

const CAJA = new THREE.MeshStandardMaterial({ color: '#20262c', roughness: 0.8 });

function vallas(escena) {
  const tramo = 8, alto = 0.9, sep = 3.2;
  let i = 0;
  const poner = (x, z, ry) => {
    const item = PATROCINADORES[i++ % PATROCINADORES.length];
    const oscuro = i % 2 === 0;
    const tex = texturaCanvas(1024, 116, (c, w, h) => {
      c.fillStyle = oscuro ? '#0f2740' : '#f4f1e8'; c.fillRect(0, 0, w, h);
      if (typeof item === 'string') {
        c.fillStyle = oscuro ? '#ffffff' : '#0f2740';
        c.font = '800 64px system-ui, "Segoe UI", Roboto, Arial, sans-serif';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(item, w / 2, h / 2 + 3);
      }
    });
    if (typeof item === 'object' && item.imagen) {
      const img = new Image();
      img.onload = () => {
        const c = tex.image.getContext('2d');
        c.fillStyle = item.fondo || '#ffffff'; c.fillRect(0, 0, 1024, 116);
        const k = Math.min(1000 / img.width, 104 / img.height);
        c.drawImage(img, 512 - img.width * k / 2, 58 - img.height * k / 2, img.width * k, img.height * k);
        tex.needsUpdate = true;
      };
      img.src = item.imagen;
    }
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.35, roughness: 0.6 });
    const valla = new THREE.Mesh(new THREE.BoxGeometry(tramo - 0.08, alto, 0.12), [CAJA, CAJA, CAJA, CAJA, mat, CAJA]);
    valla.position.set(x, alto / 2, z); valla.rotation.y = ry;
    valla.castShadow = true;
    escena.add(valla);
  };
  for (const s of [-1, 1]) {
    for (let x = -L / 2 - 4 + tramo / 2; x < L / 2 + 4; x += tramo) poner(x, s * (W / 2 + sep), s > 0 ? Math.PI : 0);
    for (let z = -W / 2 + tramo / 2 - 2; z < W / 2 + 2; z += tramo) poner(s * (L / 2 + sep + 1.2), z, s > 0 ? -Math.PI / 2 : Math.PI / 2);
  }
}

function texturaPublico() {
  return texturaCanvas(512, 256, (c, w, h) => {
    c.fillStyle = '#2b3036'; c.fillRect(0, 0, w, h);
    const colores = ['#1d6fb8', '#e8692f', '#f2f2f2', '#d8c33a', '#2c3e50', '#8e3b46', '#3e8e5a', '#c9ced6'];
    for (let fila = 0; fila < 16; fila++) {
      c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(0, fila * 16 + 13, w, 2);
      for (let x = 2; x < w; x += 8) {
        if (Math.random() < 0.12) continue;
        const y = fila * 16 + 3 + Math.random() * 2;
        c.fillStyle = colores[(Math.random() * colores.length) | 0];
        c.fillRect(x, y + 4, 6, 6);
        c.fillStyle = ['#f1c7a4', '#b77c55', '#6a4129', '#d9a77f'][(Math.random() * 4) | 0];
        c.fillRect(x + 1.5, y, 3, 4);
      }
    }
  });
}

function tribunas(escena) {
  const tex = texturaPublico();
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const estructura = new THREE.MeshStandardMaterial({ color: '#59626b', roughness: 0.9 });
  const techo = new THREE.MeshStandardMaterial({ color: '#c9cfd4', roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide });

  const tribuna = (largo, prof, alto, x, z, ry) => {
    const g = new THREE.Group();
    const incl = Math.atan2(alto, prof), lado = Math.hypot(alto, prof);
    const t = tex.clone(); t.needsUpdate = true; t.repeat.set(largo / 16, -2);   // negativo: las cabezas quedan arriba
    const m = new THREE.Mesh(new THREE.PlaneGeometry(largo, lado), new THREE.MeshStandardMaterial({ map: t, roughness: 1 }));
    m.rotation.x = -Math.PI / 2 - incl; m.position.set(0, alto / 2 + 1.2, prof / 2);
    m.receiveShadow = true;
    g.add(m);
    const frente = new THREE.Mesh(new THREE.BoxGeometry(largo, 1.2, 0.3), estructura); frente.position.set(0, 0.6, 0); g.add(frente);
    const fondo = new THREE.Mesh(new THREE.BoxGeometry(largo, alto + 4, 0.6), estructura); fondo.position.set(0, (alto + 4) / 2, prof + 0.3); g.add(fondo);
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(largo + 2, 0.25, prof * 0.8), techo);
    t2.position.set(0, alto + 4.5, prof * 0.62); t2.rotation.x = -0.08; t2.castShadow = true; g.add(t2);
    g.position.set(x, 0, z); g.rotation.y = ry;
    escena.add(g);
  };
  tribuna(L + 20, 14, 9, 0, W / 2 + 6.5, 0);
  tribuna(L + 20, 14, 9, 0, -W / 2 - 6.5, Math.PI);
  tribuna(W + 14, 9, 6, L / 2 + 8.5, 0, Math.PI / 2);
  tribuna(W + 14, 9, 6, -L / 2 - 8.5, 0, -Math.PI / 2);
}

function torres(escena) {
  const metal = new THREE.MeshStandardMaterial({ color: '#7d868f', roughness: 0.5, metalness: 0.5 });
  const foco = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff7e0', emissiveIntensity: 0.9 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const g = new THREE.Group();
    const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 30, 10), metal); poste.position.y = 15; g.add(poste);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 0.5), metal); panel.position.y = 31; g.add(panel);
    const luz = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.4, 0.1), foco); luz.position.set(0, 31, 0.3); g.add(luz);
    const x = sx * (L / 2 + 14), z = sz * (W / 2 + 20);
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(-x, -z);   // el panel mira al centro de la cancha
    escena.add(g);
  }
}
