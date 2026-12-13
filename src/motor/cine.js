// cine.js — Posproceso «de película» para la cámara principal.
//
//   escena → oclusión ambiental (GTAO: sombras de contacto entre piernas, bajo los brazos)
//          → bloom suave (brillo que se derrama de las zonas muy iluminadas)
//          → tono ACES y sRGB (OutputPass)
//          → gradación: contraste, sombras frías y luces cálidas, viñeta, grano y una pizca
//            de aberración cromática en los bordes, como un lente real.
//
// Calidad 3: todo. Calidad 2: sin GTAO. Calidad 1: sin posproceso (PC modestas).

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

const GRADO = {
  uniforms: {
    tDiffuse: { value: null }, tiempo: { value: 0 }, res: { value: new THREE.Vector2(1, 1) },
    contraste: { value: 1.12 }, saturacion: { value: 1.12 }, vineta: { value: 0.32 }, grano: { value: 0.035 }, aberracion: { value: 0.0018 },
    sombra: { value: new THREE.Vector3(0.95, 1.0, 1.06) }, luz: { value: new THREE.Vector3(1.05, 1.0, 0.94) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float tiempo, contraste, saturacion, vineta, grano, aberracion;
    uniform vec2 res; uniform vec3 sombra, luz; varying vec2 vUv;
    float azar(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 c = vUv - 0.5;
      float borde = dot(c, c);
      vec2 d = c * aberracion * borde * 4.0;
      vec3 col = vec3(texture2D(tDiffuse, vUv + d).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - d).b);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, saturacion);
      col = (col - 0.5) * contraste + 0.5;
      col *= mix(sombra, luz, smoothstep(0.15, 0.85, l));
      col *= 1.0 - vineta * smoothstep(0.1, 0.65, borde * 1.6);
      col += (azar(vUv * res + tiempo) - 0.5) * grano;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

export function crearCine(renderer, escena, camara) {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  const render = new RenderPass(escena, camara);
  const gtao = new GTAOPass(escena, camara, 1, 1);
  gtao.output = GTAOPass.OUTPUT.Default;
  gtao.blendIntensity = 0.85;
  gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.5, thickness: 1.2, scale: 1.0, samples: 16 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.55, 0.88);
  const salida = new OutputPass();
  const grado = new ShaderPass(GRADO);
  for (const p of [render, gtao, bloom, salida, grado]) composer.addPass(p);

  let ancho = 1, alto = 1;
  return {
    calidad(n) { gtao.enabled = n >= 3; },
    ajustar(w, h, pr) {
      ancho = w; alto = h;
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      grado.uniforms.res.value.set(w * pr, h * pr);
    },
    dibujar(cam, dt) {
      render.camera = cam; gtao.camera = cam;
      grado.uniforms.tiempo.value = (grado.uniforms.tiempo.value + dt * 60) % 1000;
      composer.render(dt);
    },
    get tam() { return [ancho, alto]; },
  };
}
