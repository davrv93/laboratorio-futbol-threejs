// anatomia.js — El cuerpo humano esculpido con campos de distancia (SDF).
//
// Cada músculo, hueso o rasgo de la cara es una forma simple (elipsoide o cono redondeado).
// Las formas se funden con una «unión suave», como arcilla: el pectoral se une al tórax, el
// bíceps al húmero, la mandíbula al cráneo. La ropa es el mismo cuerpo inflado un poco y
// cortado en el dobladillo, y el pelo es el cráneo inflado y cortado en la línea del pelo.
// Después, extraer() convierte el campo en triángulos con «surface nets» y proyecta cada
// vértice sobre la superficie exacta. Todo es código: no se carga ningún modelo.
//
// Medidas en metros, de pie, mirando a +Z, brazos un poco separados (pose de reposo).

export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- formas básicas
function elipsoide(c, r) {
  const [cx, cy, cz] = c, ix2 = 1 / (r[0] * r[0]), iy2 = 1 / (r[1] * r[1]), iz2 = 1 / (r[2] * r[2]);
  const rmin = Math.min(...r);
  return {
    centro: c, radio: Math.max(...r),
    f(x, y, z) {
      x -= cx; y -= cy; z -= cz;
      const k0 = Math.sqrt(x * x * ix2 + y * y * iy2 + z * z * iz2);
      const k1 = Math.sqrt(x * x * ix2 * ix2 + y * y * iy2 * iy2 + z * z * iz2 * iz2);
      return k1 < 1e-9 ? -rmin : (k0 * (k0 - 1)) / k1;
    },
  };
}

// Cono redondeado entre a (radio r1) y b (radio r2). Fórmula exacta de Íñigo Quílez.
function cono(a, b, r1, r2) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const l2 = bx * bx + by * by + bz * bz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2, srr = Math.sign(rr);
  const L = Math.sqrt(l2);
  return {
    centro: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], radio: L / 2 + Math.max(r1, r2),
    f(x, y, z) {
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      const yy = px * bx + py * by + pz * bz, zz = yy - l2;
      const qx = px * l2 - bx * yy, qy = py * l2 - by * yy, qz = pz * l2 - bz * yy;
      const x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2;
      const k = srr * rr * rr * x2;
      if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
      if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
      return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
    },
  };
}

const sumar = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];

// ---------------------------------------------------------------- el cuerpo
// Peinados: grosor del pelo a los lados (o) y arriba (top), y altura de la línea de la frente.
export const PEINADOS = [
  { o: 0.0045, top: 0.007, frente: 1.742 },   // rapado
  { o: 0.008, top: 0.016, frente: 1.737 },    // corto
  { o: 0.011, top: 0.026, frente: 1.733 },    // con volumen arriba
];

export const BRAZO = { abre: 0.16, hombro: 0.186, altoHombro: 1.42, humero: 0.28, antebrazo: 0.255 };

export class Escultura {
  constructor(peinado = PEINADOS[1]) {
    this.peinado = peinado;
    const P = (this.prims = []);
    const I = (this.i = {});
    // pesos: hueso, [[hueso, peso]…] o { y: [[altura, hueso]…] } (mezcla por altura)
    let grupo = 0;   // 0 tronco, 1 brazos, 2 piernas, 3 cabeza
    const add = (nombre, prim, pesos, lado = 0, soloForma = false) => {
      prim.pesos = pesos; prim.lado = lado; prim.soloForma = soloForma; prim.grupo = grupo;
      P.push(prim);
      if (lado === 0) I[nombre] = P.length - 1;
      else (I[nombre] || (I[nombre] = [0, 0]))[lado > 0 ? 0 : 1] = P.length - 1;
    };

    // Tronco
    add('pelvis', elipsoide([0, 0.945, -0.005], [0.138, 0.11, 0.098]), { y: [[1.0, 'pelvis'], [1.09, 'torso']] });
    add('abdomen', elipsoide([0, 1.085, 0.004], [0.126, 0.125, 0.085]), { y: [[0.98, 'pelvis'], [1.12, 'torso']] });
    add('costillas', elipsoide([0, 1.265, -0.004], [0.15, 0.168, 0.094]), 'torso');
    add('espalda', elipsoide([0, 1.29, -0.028], [0.165, 0.14, 0.08]), 'torso');
    add('drape', elipsoide([0, 1.09, -0.01], [0.152, 0.15, 0.092]), 'torso', 0, true);
    add('cuello', cono([0, 1.43, -0.024], [0, 1.6, -0.004], 0.06, 0.052), { y: [[1.45, 'torso'], [1.5, 'cuello'], [1.56, 'cuello'], [1.6, 'cabeza']] });

    for (const s of [1, -1]) {
      const L = s > 0 ? 'I' : 'D';
      add('gluteo', elipsoide([s * 0.06, 0.895, -0.045], [0.066, 0.082, 0.062]), [['pelvis', 0.72], ['cadera' + L, 0.28]], s);
      add('pecho', elipsoide([s * 0.066, 1.3, 0.05], [0.07, 0.045, 0.018]), 'torso', s);
      add('trapecio', cono([s * 0.03, 1.465, -0.025], [s * 0.165, 1.428, -0.012], 0.048, 0.04), 'torso', s);
      add('deltoides', elipsoide([s * 0.195, 1.392, 0], [0.053, 0.066, 0.056]), [['torso', 0.3], ['hombro' + L, 0.7]], s);

      // Brazo, un poco separado del cuerpo
      grupo = 1;
      const S = [s * BRAZO.hombro, BRAZO.altoHombro, 0], d = [s * Math.sin(BRAZO.abre), -Math.cos(BRAZO.abre), 0];
      const E = sumar(S, d, BRAZO.humero), W = sumar(E, d, BRAZO.antebrazo);
      const yb = { y: [[E[1] - 0.04, 'codo' + L], [E[1] + 0.045, 'hombro' + L]] };
      add('humero', cono(sumar(S, d, 0.03), E, 0.046, 0.036), yb, s);
      add('biceps', elipsoide(sumar(sumar(S, d, 0.14), [0, 0, 0.014]), [0.036, 0.068, 0.038]), yb, s);
      add('triceps', elipsoide(sumar(sumar(S, d, 0.12), [0, 0, -0.016]), [0.04, 0.075, 0.036]), yb, s);
      add('antebrazo', cono(E, W, 0.037, 0.024), yb, s);
      add('musculoAnte', elipsoide(sumar(sumar(E, d, 0.07), [0, 0, 0.004]), [0.04, 0.07, 0.039]), yb, s);
      add('palma', elipsoide(sumar(W, d, 0.052), [0.017, 0.05, 0.04]), 'codo' + L, s);
      add('pulgar', cono(sumar(sumar(W, d, 0.025), [0, 0, 0.03]), sumar(sumar(W, d, 0.07), [-s * 0.004, 0, 0.045]), 0.011, 0.0085), 'codo' + L, s);

      // Pierna
      grupo = 2;
      const yp = { y: [[0.08, 'tobillo' + L], [0.13, 'rodilla' + L], [0.43, 'rodilla' + L], [0.51, 'cadera' + L], [0.86, 'cadera' + L], [1.0, 'pelvis']] };
      add('muslo', cono([s * 0.09, 0.93, 0], [s * 0.09, 0.475, 0.005], 0.085, 0.05), yp, s);
      add('cuadriceps', elipsoide([s * 0.096, 0.7, 0.022], [0.068, 0.16, 0.062]), yp, s);
      add('isquio', elipsoide([s * 0.088, 0.73, -0.024], [0.064, 0.15, 0.058]), yp, s);
      add('aductor', elipsoide([s * 0.052, 0.8, 0], [0.045, 0.09, 0.06]), yp, s);
      add('rodilla', elipsoide([s * 0.09, 0.475, 0.022], [0.044, 0.042, 0.04]), yp, s);
      add('pantorrilla', cono([s * 0.09, 0.465, 0.004], [s * 0.09, 0.1, -0.005], 0.047, 0.03), yp, s);
      add('gemelo', elipsoide([s * 0.094, 0.355, -0.024], [0.05, 0.095, 0.046]), yp, s);
      add('tobillo', elipsoide([s * 0.09, 0.075, -0.005], [0.031, 0.032, 0.03]), yp, s);
      add('canillera', elipsoide([s * 0.09, 0.3, 0.036], [0.042, 0.095, 0.022]), yp, s, true);
      add('shortPierna', cono([s * 0.088, 0.95, 0], [s * 0.095, 0.7, 0.005], 0.09, 0.083), yp, s, true);
      add('talon', cono([s * 0.09, 0.045, -0.035], [s * 0.094, 0.032, 0.125], 0.042, 0.036), 'tobillo' + L, s);
      add('puntera', elipsoide([s * 0.095, 0.03, 0.155], [0.042, 0.028, 0.05]), 'tobillo' + L, s);

      // Cara (pares)
      grupo = 3;
      add('mandibula', cono([s * 0.06, 1.626, -0.012], [s * 0.024, 1.581, 0.064], 0.019, 0.018), 'cabeza', s);
      add('pomulo', elipsoide([s * 0.047, 1.667, 0.058], [0.026, 0.017, 0.024]), 'cabeza', s);
      add('ceja', elipsoide([s * 0.03, 1.706, 0.08], [0.028, 0.012, 0.016]), 'cabeza', s);
      add('ala', elipsoide([s * 0.0125, 1.638, 0.096], [0.009, 0.0085, 0.009]), 'cabeza', s);
      add('cuenca', elipsoide([s * 0.032, 1.686, 0.092], [0.017, 0.017, 0.017]), 'cabeza', s, true);
      add('parpado', elipsoide([s * 0.032, 1.6925, 0.0835], [0.017, 0.0068, 0.0105]), 'cabeza', s);
      add('parpadoInf', elipsoide([s * 0.032, 1.6765, 0.0825], [0.015, 0.004, 0.008]), 'cabeza', s);
      add('oreja', elipsoide([s * 0.077, 1.673, -0.01], [0.012, 0.03, 0.019]), 'cabeza', s);
      grupo = 0;
    }
    grupo = 3;

    // Cabeza
    add('craneo', elipsoide([0, 1.697, -0.012], [0.076, 0.098, 0.097]), 'cabeza');
    add('cara', elipsoide([0, 1.638, 0.028], [0.062, 0.068, 0.062]), 'cabeza');
    add('menton', elipsoide([0, 1.584, 0.071], [0.028, 0.018, 0.017]), 'cabeza');
    add('hocico', elipsoide([0, 1.615, 0.075], [0.032, 0.025, 0.02]), 'cabeza');
    add('puente', cono([0, 1.695, 0.088], [0, 1.645, 0.108], 0.0075, 0.0095), 'cabeza');
    add('punta', elipsoide([0, 1.641, 0.106], [0.012, 0.011, 0.011]), 'cabeza');
    add('labioS', elipsoide([0, 1.6145, 0.0915], [0.019, 0.0055, 0.008]), 'cabeza');
    add('labioI', elipsoide([0, 1.6025, 0.0895], [0.018, 0.0065, 0.008]), 'cabeza');
    add('boca', elipsoide([0, 1.6085, 0.099], [0.021, 0.0013, 0.012]), 'cabeza', 0, true);
    const pg = peinado;
    add('casco', elipsoide([0, 1.697, -0.012], [0.076 + pg.o, 0.098 + pg.top, 0.097 + pg.o]), 'cabeza');

    this.n = P.length;
    this.todos = this.marcar(new Uint8Array(this.n).fill(1));
    this.o = new Float64Array(this.n);
    this.C = new Float64Array(6);   // piel, pelo, camiseta, short, medias, bota
    const sh = BRAZO;
    this.S = [[sh.hombro, sh.altoHombro], [-sh.hombro, sh.altoHombro]];
    this.dir = [[Math.sin(sh.abre), -Math.cos(sh.abre)], [-Math.sin(sh.abre), -Math.cos(sh.abre)]];
  }

  // Línea del pelo: altura bajo la cual ya no hay pelo, según la posición alrededor de la cabeza.
  lineaPelo(x, z) {
    const ax = Math.abs(x);
    let ly = Math.max(this.peinado.frente - 0.68 * (0.088 - z), 1.612);
    ly += 0.04 * Math.exp(-((z + 0.01) ** 2) / 0.0012) * suave(0.05, 0.072, ax);      // sobre la oreja
    ly += 0.012 * Math.exp(-((ax - 0.045) ** 2) / 0.0003) * suave(0.03, 0.08, z);      // entradas
    return ly;
  }

  // Distancia con solo las formas activas (act). Llena this.C con cada componente.
  // Las secciones sin formas activas se saltan: lejos de ellas valen 1 (afuera).
  campo(x, y, z, act = this.todos) {
    const P = this.prims, o = this.o, I = this.i, G = act.g, C = this.C;
    for (let k = 0; k < this.n; k++) o[k] = act[k] ? P[k].f(x, y, z) : 1;
    const mn = (n) => (o[n[0]] < o[n[1]] ? o[n[0]] : o[n[1]]);
    let piel = 1, pelo = 1, cam = 1, sh = 1, med = 1, bota = 1;

    // Piel del tronco
    if (G[0]) {
      let tor = smin(o[I.pelvis], o[I.abdomen], 0.06);
      tor = smin(tor, o[I.costillas], 0.07);
      tor = smin(tor, o[I.espalda], 0.05);
      tor = smin(tor, mn(I.trapecio), 0.045);
      tor = smin(tor, mn(I.gluteo), 0.045);
      piel = smin(tor, mn(I.deltoides), 0.04);
      piel = smin(piel, o[I.cuello], 0.035);
    }

    // Brazos
    if (G[1]) {
      let br = 1;
      for (let s = 0; s < 2; s++) {
        let a = smin(o[I.humero[s]], o[I.biceps[s]], 0.025);
        a = smin(a, o[I.triceps[s]], 0.025);
        a = smin(a, o[I.antebrazo[s]], 0.03);
        a = smin(a, o[I.musculoAnte[s]], 0.025);
        a = smin(a, smin(o[I.palma[s]], o[I.pulgar[s]], 0.012), 0.02);
        br = Math.min(br, a);
      }
      piel = smin(piel, br, 0.03);
    }

    // Piernas: cada una se queda de su lado para que nunca se peguen entre sí
    let shp = 1;
    if (G[2]) {
      let pi = 1;
      for (let s = 0; s < 2; s++) {
        const lado = s === 0 ? 0.008 - x : x + 0.008;
        let g = smin(o[I.muslo[s]], o[I.cuadriceps[s]], 0.04);
        g = smin(g, o[I.isquio[s]], 0.04);
        g = smin(g, o[I.aductor[s]], 0.035);
        g = smin(g, o[I.rodilla[s]], 0.03);
        let pa = smin(o[I.pantorrilla[s]], o[I.gemelo[s]], 0.03);
        pa = smin(pa, o[I.tobillo[s]], 0.03);
        g = smin(g, pa, 0.03);
        pi = Math.min(pi, Math.max(g, lado));
        // Media con canillera, hasta debajo de la rodilla
        med = Math.min(med, Math.max(smin(pa, o[I.canillera[s]], 0.02) - 0.004, y - 0.455, lado));
        // Bota con suela plana y caña hasta el tobillo
        let b = smin(o[I.talon[s]], o[I.puntera[s]], 0.025);
        b = smin(b, Math.max(o[I.tobillo[s]] - 0.007, y - 0.112), 0.015);
        bota = Math.min(bota, Math.max(b, -y));
        shp = Math.min(shp, Math.max(o[I.shortPierna[s]] - 0.018, lado));
      }
      piel = smin(piel, pi, 0.045);
    }

    // Cabeza
    if (G[3]) {
      let hd = smin(o[I.craneo], o[I.cara], 0.04);
      hd = smin(hd, mn(I.mandibula), 0.025);
      hd = smin(hd, o[I.menton], 0.02);
      hd = smin(hd, mn(I.pomulo), 0.025);
      hd = smin(hd, mn(I.ceja), 0.02);
      hd = smin(hd, o[I.hocico], 0.02);
      let nz = smin(o[I.puente], o[I.punta], 0.01);
      nz = smin(nz, mn(I.ala), 0.008);
      hd = smin(hd, nz, 0.012);
      hd = smin(hd, smin(o[I.labioS], o[I.labioI], 0.004), 0.008);
      hd = smax(hd, -o[I.boca], 0.003);
      hd = smax(hd, -mn(I.cuenca), 0.012);
      hd = smin(hd, mn(I.parpado), 0.004);
      hd = smin(hd, mn(I.parpadoInf), 0.003);
      hd = smin(hd, mn(I.oreja), 0.008);
      piel = smin(piel, hd, 0.02);
      // Pelo: el cráneo inflado, con mechones suaves, cortado en la línea del pelo
      if (act[I.casco]) {
        const mech = 0.003 * Math.sin(x * 140 + z * 60) * Math.sin(z * 120 - y * 50);
        pelo = Math.max(o[I.casco] + mech, (this.lineaPelo(x, z) - y) * 0.8);
      }
    }

    // Camiseta: el tronco inflado (más holgada en la cintura), con dobladillo y mangas
    if (G[0]) {
      const holgura = 0.01 + 0.008 * (1 - suave(1.0, 1.2, y));
      let ct = smin(o[I.costillas], o[I.abdomen], 0.07);
      ct = smin(ct, o[I.espalda], 0.05);
      ct = smin(ct, mn(I.trapecio), 0.045);
      ct = smin(ct, mn(I.deltoides), 0.04);
      ct = smin(ct, o[I.drape], 0.06);
      ct = Math.max(ct - holgura, 0.952 - y);
      let mg = 1;
      if (G[1]) for (let s = 0; s < 2; s++) {
        let m = smin(o[I.deltoides[s]], o[I.humero[s]], 0.03);
        m = smin(m, o[I.biceps[s]], 0.025);
        m = smin(m, o[I.triceps[s]], 0.025);
        const largo = (x - this.S[s][0]) * this.dir[s][0] + (y - this.S[s][1]) * this.dir[s][1];
        mg = Math.min(mg, Math.max(m - 0.013, largo - 0.17));
      }
      cam = smin(ct, mg, 0.02);
    }

    // Short
    if (act.short) {
      sh = smin(o[I.pelvis], mn(I.gluteo), 0.045) - 0.018;
      sh = smin(sh, shp, 0.04);
      sh = Math.max(sh, y - 1.015, 0.708 - y);
    }

    C[0] = piel; C[1] = pelo; C[2] = cam; C[3] = sh; C[4] = med; C[5] = bota;
    return Math.min(piel, pelo, cam, sh, med, bota);
  }

  // Anota qué grupos tienen alguna forma activa, para saltar secciones enteras del campo.
  marcar(act) {
    act.g = [0, 0, 0, 0];
    for (let k = 0; k < this.n; k++) if (act[k]) act.g[this.prims[k].grupo] = 1;
    act.short = act[this.i.pelvis] || act[this.i.gluteo[0]] || act[this.i.gluteo[1]] || act[this.i.shortPierna[0]] || act[this.i.shortPierna[1]];
    return act;
  }

  // Formas que pueden influir dentro de una esfera (centro, radio).
  activas(cx, cy, cz, r, margen = 0.075) {
    const act = new Uint8Array(this.n);
    for (let k = 0; k < this.n; k++) {
      const p = this.prims[k], c = p.centro;
      act[k] = Math.hypot(cx - c[0], cy - c[1], cz - c[2]) - p.radio < r + margen ? 1 : 0;
    }
    return this.marcar(act);
  }

  gradiente(x, y, z, act, e = 0.0012) {
    const gx = this.campo(x + e, y, z, act) - this.campo(x - e, y, z, act);
    const gy = this.campo(x, y + e, z, act) - this.campo(x, y - e, z, act);
    const gz = this.campo(x, y, z + e, act) - this.campo(x, y, z - e, act);
    const l = Math.hypot(gx, gy, gz) || 1;
    return [gx / l, gy / l, gz / l];
  }
}

// ---------------------------------------------------------------- de campo a triángulos
// Surface nets: un vértice por celda que cruza la superficie, un cuadrilátero por arista que la cruza.
// La rejilla se alinea a múltiplos de h para que x = 0 sea un punto de la rejilla (las piernas
// quedan separadas por el plano del medio). Solo se evalúa con detalle cerca de la superficie.
export function extraer(esc, { h, caja, yMin = -Infinity, yMax = Infinity }) {
  const B = 4;
  const i0 = Math.floor(caja[0] / h), j0 = Math.floor(caja[1] / h), k0 = Math.floor(caja[2] / h);
  const bx = Math.ceil((Math.ceil(caja[3] / h) - i0) / B), by = Math.ceil((Math.ceil(caja[4] / h) - j0) / B), bz = Math.ceil((Math.ceil(caja[5] / h) - k0) / B);
  const nx = bx * B + 1, ny = by * B + 1, nz = bz * B + 1;
  const X = (i) => (i0 + i) * h, Y = (j) => (j0 + j) * h, Z = (k) => (k0 + k) * h;
  const id = (i, j, k) => i + nx * (j + ny * k);
  const V = new Float32Array(nx * ny * nz);

  // 1) Rejilla gruesa (cada B celdas) con todas las formas
  const cx = bx + 1, cy = by + 1, cz = bz + 1, G = new Float32Array(cx * cy * cz);
  const gid = (a, b, c) => a + cx * (b + cy * c);
  for (let c = 0; c < cz; c++) for (let b = 0; b < cy; b++) for (let a = 0; a < cx; a++) G[gid(a, b, c)] = esc.campo(X(a * B), Y(b * B), Z(c * B));

  // 2) Relleno por interpolación (lejos de la superficie el signo basta)
  for (let k = 0; k < nz; k++) {
    const c = Math.min(bz - 1, (k / B) | 0), w = k / B - c;
    for (let j = 0; j < ny; j++) {
      const b = Math.min(by - 1, (j / B) | 0), v = j / B - b;
      for (let i = 0; i < nx; i++) {
        const a = Math.min(bx - 1, (i / B) | 0), u = i / B - a;
        const g = (da, db, dc) => G[gid(a + da, b + db, c + dc)];
        V[id(i, j, k)] = (1 - w) * ((1 - v) * ((1 - u) * g(0, 0, 0) + u * g(1, 0, 0)) + v * ((1 - u) * g(0, 1, 0) + u * g(1, 1, 0)))
          + w * ((1 - v) * ((1 - u) * g(0, 0, 1) + u * g(1, 0, 1)) + v * ((1 - u) * g(0, 1, 1) + u * g(1, 1, 1)));
      }
    }
  }

  // 3) Bloques cerca de la superficie: valores exactos con solo las formas cercanas
  const radioBloque = (B * h * Math.sqrt(3)) / 2, margen = B * h * 1.3 + 0.006;
  const bloques = new Map();
  const hecho = new Uint8Array(nx * ny * nz);
  for (let c = 0; c < bz; c++) for (let b = 0; b < by; b++) for (let a = 0; a < bx; a++) {
    let mn = Infinity;
    for (let q = 0; q < 8; q++) mn = Math.min(mn, Math.abs(G[gid(a + (q & 1), b + ((q >> 1) & 1), c + ((q >> 2) & 1))]));
    if (mn > margen) continue;
    const act = esc.activas(X(a * B + B / 2), Y(b * B + B / 2), Z(c * B + B / 2), radioBloque);
    bloques.set(a + bx * (b + by * c), act);
    for (let k = c * B; k <= c * B + B; k++) for (let j = b * B; j <= b * B + B; j++) for (let i = a * B; i <= a * B + B; i++) {
      const n = id(i, j, k);
      if (hecho[n]) continue;
      hecho[n] = 1;
      V[n] = esc.campo(X(i), Y(j), Z(k), act);
    }
  }
  const actDe = (i, j, k) => bloques.get(Math.min(bx - 1, (i / B) | 0) + bx * (Math.min(by - 1, (j / B) | 0) + by * Math.min(bz - 1, (k / B) | 0)));

  // 4) Un vértice por celda con cambio de signo
  const celda = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [], nor = [];
  const ARISTAS = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const val = new Float32Array(8);
  for (const [clave, act] of bloques) {
    const a = clave % bx, b = ((clave / bx) | 0) % by, c = (clave / (bx * by)) | 0;
    for (let k = c * B; k < c * B + B; k++) for (let j = b * B; j < b * B + B; j++) for (let i = a * B; i < a * B + B; i++) {
      const yc = Y(j) + h / 2;
      if (yc < yMin || yc >= yMax) continue;
      let dentro = 0;
      for (let q = 0; q < 8; q++) { val[q] = V[id(i + (q & 1), j + ((q >> 1) & 1), k + ((q >> 2) & 1))]; if (val[q] < 0) dentro++; }
      if (dentro === 0 || dentro === 8) continue;
      let sx = 0, sy = 0, sz = 0, n = 0;
      for (const [p, q] of ARISTAS) {
        if ((val[p] < 0) === (val[q] < 0)) continue;
        const t = val[p] / (val[p] - val[q]);
        sx += (p & 1) + ((q & 1) - (p & 1)) * t;
        sy += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t;
        sz += ((p >> 2) & 1) + (((q >> 2) & 1) - ((p >> 2) & 1)) * t;
        n++;
      }
      let x = X(i) + (sx / n) * h, y = Y(j) + (sy / n) * h, z = Z(k) + (sz / n) * h;
      // Proyección sobre la superficie exacta (dos pasos de Newton, sin salir de la celda)
      const x00 = x, y00 = y, z00 = z;
      {
        const e = 0.0008, d = esc.campo(x, y, z, act);
        const gx = esc.campo(x + e, y, z, act) - d, gy = esc.campo(x, y + e, z, act) - d, gz = esc.campo(x, y, z + e, act) - d;
        const g2 = (gx * gx + gy * gy + gz * gz) / (e * e) || 1;
        x -= (d * gx) / e / g2; y -= (d * gy) / e / g2; z -= (d * gz) / e / g2;
      }
      const mv = Math.hypot(x - x00, y - y00, z - z00);
      if (mv > h * 0.8) { const s = (h * 0.8) / mv; x = x00 + (x - x00) * s; y = y00 + (y - y00) * s; z = z00 + (z - z00) * s; }
      const g = esc.gradiente(x, y, z, act);
      celda[id(i, j, k)] = pos.length / 3;
      pos.push(x, y, z); nor.push(g[0], g[1], g[2]);
    }
  }

  // 5) Cuadriláteros: cada arista con cambio de signo une las 4 celdas que la rodean
  const idx = [];
  const quad = (A, Bq, Cq, D, eje, signo) => {
    if (A < 0 || Bq < 0 || Cq < 0 || D < 0) return;
    // Orienta según la normal geométrica que pide el signo de la arista
    const p = (v, c) => pos[v * 3 + c];
    const ux = p(Cq, 0) - p(A, 0), uy = p(Cq, 1) - p(A, 1), uz = p(Cq, 2) - p(A, 2);
    const vx = p(D, 0) - p(Bq, 0), vy = p(D, 1) - p(Bq, 1), vz = p(D, 2) - p(Bq, 2);
    const cr = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx][eje];
    let q = [A, Bq, Cq, D];
    if (cr * signo < 0) q = [A, D, Cq, Bq];
    // Diagonal más corta
    const d02 = Math.hypot(p(q[0], 0) - p(q[2], 0), p(q[0], 1) - p(q[2], 1), p(q[0], 2) - p(q[2], 2));
    const d13 = Math.hypot(p(q[1], 0) - p(q[3], 0), p(q[1], 1) - p(q[3], 1), p(q[1], 2) - p(q[3], 2));
    if (d02 < d13) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    else idx.push(q[0], q[1], q[3], q[1], q[2], q[3]);
  };
  for (const clave of bloques.keys()) {
    const a = clave % bx, b = ((clave / bx) | 0) % by, c = (clave / (bx * by)) | 0;
    for (let k = c * B; k < c * B + B; k++) for (let j = b * B; j < b * B + B; j++) for (let i = a * B; i < a * B + B; i++) {
      if (celda[id(i, j, k)] < 0) continue;
      const v0 = V[id(i, j, k)];
      if (j > 0 && k > 0) { const v1 = V[id(i + 1, j, k)]; if ((v0 < 0) !== (v1 < 0)) quad(celda[id(i, j - 1, k - 1)], celda[id(i, j, k - 1)], celda[id(i, j, k)], celda[id(i, j - 1, k)], 0, v0 < 0 ? 1 : -1); }
      if (i > 0 && k > 0) { const v1 = V[id(i, j + 1, k)]; if ((v0 < 0) !== (v1 < 0)) quad(celda[id(i - 1, j, k - 1)], celda[id(i, j, k - 1)], celda[id(i, j, k)], celda[id(i - 1, j, k)], 1, v0 < 0 ? 1 : -1); }
      if (i > 0 && j > 0) { const v1 = V[id(i, j, k + 1)]; if ((v0 < 0) !== (v1 < 0)) quad(celda[id(i - 1, j - 1, k)], celda[id(i, j - 1, k)], celda[id(i, j, k)], celda[id(i - 1, j, k)], 2, v0 < 0 ? 1 : -1); }
    }
  }
  return { pos, nor, idx, actDe: (x, y, z) => actDe(Math.round(x / h) - i0, Math.round(y / h) - j0, Math.round(z / h) - k0) };
}
