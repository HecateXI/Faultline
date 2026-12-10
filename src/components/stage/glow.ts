/**
 * The shared glow pass: layers flagged `glow: true` render their bright parts into a reduced-resolution buffer;
 * it is blurred (two separable Gaussian iterations, the second wider) and added on top of the frame. One pass
 * for all layers, so the cost does not grow with the number of glowing things.
 */
import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const BLUR = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  // 9-tap Gaussian folded into 5 bilinear fetches
  vec2 o1 = uDir * 1.3846153846;
  vec2 o2 = uDir * 3.2307692308;
  vec4 c = texture2D(tMap, vUv) * 0.2270270270;
  c += texture2D(tMap, vUv + o1) * 0.3162162162;
  c += texture2D(tMap, vUv - o1) * 0.3162162162;
  c += texture2D(tMap, vUv + o2) * 0.0702702703;
  c += texture2D(tMap, vUv - o2) * 0.0702702703;
  gl_FragColor = c;
}
`;

const COMPOSITE = /* glsl */ `
uniform sampler2D tA;
uniform sampler2D tB;
uniform float uStrength;
varying vec2 vUv;
void main() {
  vec4 a = texture2D(tA, vUv);
  vec4 b = texture2D(tB, vUv);
  vec3 c = (a.rgb * 0.65 + b.rgb * 0.85) * uStrength;
  gl_FragColor = vec4(c, 1.0);
}
`;

export function fullscreenTriangle(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  return g;
}

export class GlowPass {
  readonly target: THREE.WebGLRenderTarget;
  private readonly tmp: THREE.WebGLRenderTarget;
  private readonly wide: THREE.WebGLRenderTarget;
  private readonly wideTmp: THREE.WebGLRenderTarget;
  private readonly blurMat: THREE.ShaderMaterial;
  private readonly compMat: THREE.ShaderMaterial;
  private readonly mesh: THREE.Mesh;
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scale: number;

  constructor(private readonly renderer: THREE.WebGLRenderer, scale: number, geometry: THREE.BufferGeometry) {
    this.scale = scale;
    const opts = { depthBuffer: false, stencilBuffer: false, type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter } as const;
    this.target = new THREE.WebGLRenderTarget(1, 1, opts);
    this.tmp = new THREE.WebGLRenderTarget(1, 1, opts);
    this.wide = new THREE.WebGLRenderTarget(1, 1, opts);
    this.wideTmp = new THREE.WebGLRenderTarget(1, 1, opts);
    this.blurMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: BLUR, uniforms: { tMap: { value: null }, uDir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
    this.compMat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: COMPOSITE,
      uniforms: { tA: { value: this.target.texture }, tB: { value: this.wide.texture }, uStrength: { value: 1 } },
      depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(geometry, this.blurMat);
    this.mesh.frustumCulled = false;
  }

  resize(bufferWidth: number, bufferHeight: number) {
    const w = Math.max(1, Math.round(bufferWidth * this.scale)), h = Math.max(1, Math.round(bufferHeight * this.scale));
    this.target.setSize(w, h); this.tmp.setSize(w, h);
    const ww = Math.max(1, Math.round(w / 2)), wh = Math.max(1, Math.round(h / 2));
    this.wide.setSize(ww, wh); this.wideTmp.setSize(ww, wh);
  }

  /** Bind and clear the glow buffer; layers render into it next. */
  begin() {
    this.renderer.setRenderTarget(this.target);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, false, false);
  }

  private blur(src: THREE.WebGLRenderTarget, tmp: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, radius: number) {
    const u = this.blurMat.uniforms;
    this.mesh.material = this.blurMat;
    u.tMap.value = src.texture; (u.uDir.value as THREE.Vector2).set(radius / src.width, 0);
    this.renderer.setRenderTarget(tmp); this.renderer.render(this.mesh, this.camera);
    u.tMap.value = tmp.texture; (u.uDir.value as THREE.Vector2).set(0, radius / src.height);
    this.renderer.setRenderTarget(dst); this.renderer.render(this.mesh, this.camera);
  }

  /** Blur and add onto `output` (null = canvas). */
  end(strength: number, output: THREE.WebGLRenderTarget | null) {
    this.blur(this.target, this.tmp, this.target, 1.0);
    this.blur(this.target, this.wideTmp, this.wide, 1.0);
    this.blur(this.wide, this.wideTmp, this.wide, 2.0);
    this.compMat.uniforms.uStrength.value = strength;
    this.mesh.material = this.compMat;
    this.renderer.setRenderTarget(output);
    this.renderer.render(this.mesh, this.camera);
  }

  dispose() {
    this.target.dispose(); this.tmp.dispose(); this.wide.dispose(); this.wideTmp.dispose();
    this.blurMat.dispose(); this.compMat.dispose();
  }
}
