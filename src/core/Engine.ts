import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { IS_TOUCH } from './Device';
import { viewHeight, viewWidth } from './ScreenEdge';
import { MAX_DPR, MIN_DYN_SCALE, qualityFor, settings, type QualityProfile } from './Settings';

/**
 * Lamps and muzzle flashes reach a few metres, yet every pixel on screen ran the full lighting formula for
 * each of them. Out of reach the result is exactly zero, so skip it: same picture, far less work.
 */
{
  const C = THREE.ShaderChunk as Record<string, string>, call = 'RE_Direct( directLight,';
  const cut = C.lights_fragment_begin.indexOf('NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )');
  if (cut > 0) C.lights_fragment_begin = C.lights_fragment_begin.slice(0, cut).replaceAll(call, 'if ( directLight.visible ) ' + call) + C.lights_fragment_begin.slice(cut);
}

// light falls off with the square of the distance; right beside a street lamp or a wall lamp that blows out to
// white, so world lights (long reach) stop growing at arm's length
{
  const C = THREE.ShaderChunk as Record<string, string>;
  C.lights_pars_begin = C.lights_pars_begin.replace('pow( lightDistance, decayExponent ), 0.01 )', 'pow( lightDistance, decayExponent ), cutoffDistance > 10.0 ? 0.6 : 0.01 )');
}

/** Cinematic grade: vignette, film grain, chromatic aberration, damage pulse, flash-bang white-out. */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uVignette: { value: 0.9 },
    uGrain: { value: 0.012 },
    uDamage: { value: 0 },
    uFlash: { value: 0 },
    uAberration: { value: 0.0012 },
    uSaturation: { value: 0.88 },
    uBrightness: { value: 1 },
    uColour: { value: 1 },
    uLowHealth: { value: 0 },
    uNvg: { value: 0 },
    uSharpen: { value: 0.5 },
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uDamage, uFlash, uAberration, uSaturation, uBrightness, uColour, uLowHealth, uNvg, uSharpen;
    uniform vec2 uTexel;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      float d = length(c);
      float ab = uAberration * (1.0 + uDamage * 6.0) * d;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + c * ab).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - c * ab).b;
      // contrast-adaptive sharpening: recovers detail lost to lower render scales and SMAA,
      // backing off on high-contrast edges (no halos around lamps)
      if (uSharpen > 0.001) {
        vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb;
        vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
        vec3 e = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb;
        vec3 w = texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb;
        vec3 mn = min(min(min(n, s), min(e, w)), col);
        vec3 mx = max(max(max(n, s), max(e, w)), col);
        float lmn = dot(mn, vec3(0.299, 0.587, 0.114)), lmx = dot(mx, vec3(0.299, 0.587, 0.114));
        float amp = clamp(min(lmn, 2.0 - lmx) / max(lmx, 1e-4), 0.0, 1.0);
        float k = uSharpen * sqrt(amp) * 0.22;
        col = max(col + (col * 4.0 - (n + s + e + w)) * k, vec3(0.0));
      }
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float sat = uSaturation * uColour * (1.0 - uLowHealth * 0.7);
      col = mix(vec3(lum), col, sat);
      // cool shadows, warm highlights
      col *= mix(vec3(0.93, 0.97, 1.06), vec3(1.05, 1.0, 0.94), smoothstep(0.0, 0.6, lum));
      // night vision: amplified luminance, phosphor green, noise, scanlines, tube vignette
      if (uNvg > 0.001) {
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722)) * 22.0;
        l = l / (1.0 + l * 0.55);
        l += (hash(vUv * vec2(1733.0, 977.0) + fract(uTime * 13.0)) - 0.5) * 0.16;
        l *= 0.94 + 0.06 * sin(vUv.y * 1400.0);
        float tube = smoothstep(0.78, 0.5, length(c * vec2(1.25, 1.0)));
        vec3 nv = vec3(0.32, 1.0, 0.42) * max(l, 0.0) * mix(0.25, 1.0, tube) + vec3(0.0, 0.012, 0.004);
        col = mix(col, nv, uNvg);
      }
      // lifts the shadows more than the highlights, so dark corners open up without washing out the sky
      col = pow(max(col, vec3(0.0)), vec3(mix(1.0, 1.0 / uBrightness, 0.45))) * mix(1.0, uBrightness, 0.55);
      float vig = smoothstep(0.85, 0.2, d * (1.0 + 0.32));
      col *= mix(1.0, vig, uVignette);
      float pulse = uDamage + uLowHealth * (0.35 + 0.25 * sin(uTime * 4.0));
      col = mix(col, col * vec3(1.4, 0.35, 0.3), clamp(pulse * smoothstep(0.25, 0.75, d), 0.0, 0.85));
      col += (hash(vUv * 1000.0 + uTime) - 0.5) * uGrain;
      col = mix(col, vec3(1.0), uFlash);
      gl_FragColor = vec4(col, 1.0);
      // both do nothing unless this pass draws straight to the screen
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  private composer: EffectComposer | null = null;
  private worldPass: RenderPass | null = null;
  private vmPass: RenderPass | null = null;
  private aoPass: GTAOPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private smaaPass: SMAAPass | null = null;
  readonly grade = new ShaderPass(GradeShader);
  quality: QualityProfile;
  private sceneRef: THREE.Scene | null = null;
  private cameraRef: THREE.Camera | null = null;
  private vmScene: THREE.Scene | null = null;
  private vmCamera: THREE.Camera | null = null;
  onResize: ((w: number, h: number) => void)[] = [];

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.id = 'game-canvas';
    container.appendChild(this.canvas);
    this.quality = qualityFor(settings.get().quality);
    window.addEventListener('resize', () => this.resize());
    // the browser may take the graphics context away under memory pressure and give it back later
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.resize();
      if (this.sceneRef) this.rebuildComposer();
    });
    this.resize();
  }

  /** Sharpening from the setting, stronger when rendering below native resolution. */
  updateSharpen() {
    const base = settings.get().sharpness;
    this.grade.uniforms.uSharpen.value = Math.min(1.6, base + (1 - this.renderScale) * 1.4 * (base > 0 ? 1 : 0));
    // phones: small screens make chromatic fringes and grain read as blur
    const { filmEffects: film, brightness, colour } = settings.get();
    this.grade.uniforms.uAberration.value = (IS_TOUCH ? 0.0003 : 0.0012) * film;
    this.grade.uniforms.uGrain.value = (IS_TOUCH ? 0.006 : 0.012) * film;
    this.grade.uniforms.uVignette.value = 0.9 * film;
    this.grade.uniforms.uBrightness.value = brightness;
    this.grade.uniforms.uColour.value = colour;
  }

  /** Dynamic resolution scale (0.5..1) chosen from the frame rate. */
  dynScale = 1;
  get renderScale() {
    const s = settings.get();
    return s.dynamicRes ? this.dynScale : Math.min(1, Math.max(0.5, s.renderScale));
  }
  /** Change the dynamic scale; resizes buffers only when it really changed. */
  setDynScale(v: number) {
    const n = Math.round(Math.min(1, Math.max(MIN_DYN_SCALE, v)) * 20) / 20;
    if (n === this.dynScale) return;
    this.dynScale = n;
    if (settings.get().dynamicRes) this.resize();
  }

  get width() {
    return viewWidth();
  }
  get height() {
    return viewHeight();
  }

  resize() {
    const w = viewWidth(), h = viewHeight();
    const pr = Math.min(window.devicePixelRatio || 1, this.quality.dprCap ?? MAX_DPR) * this.quality.pixelRatio * this.renderScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.composer?.setPixelRatio(pr);
    this.composer?.setSize(w, h);
    this.aoPass?.setSize(w * pr, h * pr);
    (this.grade.uniforms.uTexel.value as THREE.Vector2).set(1 / (w * pr), 1 / (h * pr));
    this.updateSharpen();
    for (const cb of this.onResize) cb(w, h);
  }

  /** Set up the gameplay pipeline: world -> AO -> viewmodel -> bloom -> grade -> output -> SMAA. */
  setupPipeline(scene: THREE.Scene, camera: THREE.Camera, vmScene: THREE.Scene, vmCamera: THREE.Camera) {
    this.sceneRef = scene;
    this.cameraRef = camera;
    this.vmScene = vmScene;
    this.vmCamera = vmCamera;
    this.rebuildComposer();
  }

  applyQuality(q: QualityProfile) {
    this.quality = q;
    this.resize();
    if (this.sceneRef) this.rebuildComposer();
  }

  /** EffectComposer.dispose() leaves its passes alone, and bloom, SMAA and AO each own full-size buffers. */
  private dropComposer() {
    if (!this.composer) return;
    // the colour grade is ours and is reused
    for (const p of this.composer.passes) if (p !== this.grade) (p as { dispose?: () => void }).dispose?.();
    this.composer.dispose();
    this.composer = null;
    this.aoPass = this.bloomPass = this.smaaPass = null;
  }

  private rebuildComposer() {
    const q = this.quality;
    this.dropComposer();
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: q.smaa ? 0 : 0 });
    const composer = new EffectComposer(this.renderer, rt);
    const w = viewWidth(), h = viewHeight();
    composer.setPixelRatio(this.renderer.getPixelRatio());
    composer.setSize(w, h);
    this.worldPass = new RenderPass(this.sceneRef!, this.cameraRef!);
    composer.addPass(this.worldPass);
    this.aoPass = null;
    if (q.ao) {
      const ao = new GTAOPass(this.sceneRef!, this.cameraRef as THREE.PerspectiveCamera, w, h);
      ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.5, scale: 1.2, samples: 10 });
      ao.blendIntensity = 0.85;
      // glow sprites, see-through effects and cut-out leaves (whole cards in that pass) must not occlude: hide them from the AO depth/normal pass
      const scene = this.sceneRef!;
      const aoInternal = ao as unknown as { _overrideVisibility: () => void; _visibilityCache: THREE.Object3D[] };
      const base = aoInternal._overrideVisibility.bind(ao);
      aoInternal._overrideVisibility = () => {
        base();
        scene.traverseVisible((o) => {
          const mt = (o as THREE.Mesh).material as THREE.Material | undefined;
          if ((o as THREE.Sprite).isSprite || ((o as THREE.Mesh).isMesh && mt && !Array.isArray(mt) && ((mt.transparent && !mt.depthWrite) || mt.alphaTest > 0))) aoInternal._visibilityCache.push(o);
        });
        for (const o of aoInternal._visibilityCache) o.visible = false;
      };
      this.aoPass = ao;
      composer.addPass(ao);
    }
    this.vmPass = new RenderPass(this.vmScene!, this.vmCamera!);
    this.vmPass.clear = false;
    this.vmPass.clearDepth = true;
    composer.addPass(this.vmPass);
    this.bloomPass = null;
    if (q.bloom) {
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), IS_TOUCH ? 0.3 : 0.17, 0.4, 1.1);
      if (IS_TOUCH) {
        // the glow is blurred anyway: on a 3x screen a quarter of the pixels gives the same light
        const bloom = this.bloomPass, size = bloom.setSize.bind(bloom);
        bloom.setSize = (bw: number, bh: number) => size(bw / 2, bh / 2);
      }
      composer.addPass(this.bloomPass);
    }
    composer.addPass(this.grade);
    this.smaaPass = null;
    // without SMAA the grade is the last pass and tone-maps by itself: one full-screen pass less
    if (q.smaa) {
      composer.addPass(new OutputPass());
      this.smaaPass = new SMAAPass();
      composer.addPass(this.smaaPass);
    }
    this.composer = composer;
  }

  /** Scales the glow around bright spots. */
  set bloom(k: number) {
    if (this.bloomPass) this.bloomPass.strength = (IS_TOUCH ? 0.3 : 0.17) * k;
  }

  /** Render the gameplay frame. */
  renderGame(time: number) {
    this.grade.uniforms.uTime.value = time;
    if (this.composer) this.composer.render();
  }

  /** Plain render (menus) with tone mapping straight to screen. */
  renderSimple(scene: THREE.Scene, camera: THREE.Camera) {
    this.renderer.render(scene, camera);
  }

  clearPipeline() {
    this.dropComposer();
    this.sceneRef = null;
  }
}
