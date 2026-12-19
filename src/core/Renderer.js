import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { PRESETS } from '../config/graphicsConfig.js';

// Colour grade + vignette + hurt flash, applied in linear space before tone mapping.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSat: { value: 1.04 }, uContrast: { value: 1.06 },
    uTint: { value: new THREE.Color(1.01, 1.0, 0.985) },
    uVignette: { value: 0.9 }, uFlash: { value: 0 }, uFlashColor: { value: new THREE.Color(1, 0.1, 0.05) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uSat, uContrast, uVignette, uFlash; uniform vec3 uTint, uFlashColor; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126,0.7152,0.0722));
      c.rgb = mix(vec3(l), c.rgb, uSat);
      c.rgb = (c.rgb - 0.18) * uContrast + 0.18;
      c.rgb *= uTint;
      vec2 d = vUv - 0.5; float v = smoothstep(0.95, 0.25, length(d) * uVignette * 1.25);
      c.rgb *= mix(0.55, 1.0, v);
      float edge = smoothstep(0.2, 0.75, length(d));
      c.rgb = mix(c.rgb, uFlashColor * 0.6, uFlash * edge);
      gl_FragColor = vec4(max(c.rgb, 0.0), c.a);
    }`,
};

export class Renderer {
  constructor(canvas, presetName) {
    this.preset = PRESETS[presetName] || PRESETS.medium;
    this.presetName = presetName;
    this.canvas = canvas;
    let r;
    try {
      r = new THREE.WebGLRenderer({ canvas, antialias: this.preset.antialias, powerPreference: 'high-performance', stencil: false });
    } catch (e) {
      throw new Error('WebGL is not available on this device or browser.');
    }
    this.r = r;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.scale = 1;
    this.flash = 0;
    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.preset.msaa || 0 }));
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.45, 1.15);
    this.grade = new ShaderPass(GradeShader);
    this.output = new OutputPass();
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.grade);
    this.composer.addPass(this.output);
    this.applyPreset(presetName);
  }

  applyPreset(name) {
    this.presetName = name;
    this.preset = PRESETS[name] || PRESETS.medium;
    this.r.shadowMap.enabled = this.preset.shadows;
    this.bloom.enabled = this.preset.bloom;
    this.grade.enabled = this.preset.grade;
    this.scale = this.preset.maxScale;
    this.r.shadowMap.needsUpdate = true;
    this.resize();
  }

  get usePost() { return this.preset.bloom || this.preset.grade; }

  viewport() {
    const vv = window.visualViewport;
    const w = Math.max(1, Math.round(vv ? vv.width : window.innerWidth));
    const h = Math.max(1, Math.round(vv ? vv.height : window.innerHeight));
    return { w, h };
  }

  resize(camera) {
    const { w, h } = this.viewport();
    const dpr = Math.min(window.devicePixelRatio || 1, this.preset.maxDpr) * this.scale;
    this.r.setPixelRatio(dpr);
    this.r.setSize(w, h, false);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w * dpr * 0.5, h * dpr * 0.5);
    this.w = w; this.h = h; this.dpr = dpr;
    if (camera) camera.userData.aspect = w / h;
  }

  setScale(s) {
    s = Math.max(this.preset.minScale, Math.min(this.preset.maxScale, s));
    if (Math.abs(s - this.scale) < 0.02) return;
    this.scale = s; this.resize();
  }

  render(scene, camera, dt) {
    const every = this.preset.shadowEvery || 1, sm = this.r.shadowMap;
    sm.autoUpdate = every === 1;
    if (every > 1 && (this.frameN = (this.frameN || 0) + 1) % every === 0) sm.needsUpdate = true;
    this.flash = Math.max(0, this.flash - dt * 2.5);
    if (this.usePost) {
      this.grade.uniforms.uFlash.value = this.flash;
      this.renderPass.scene = scene; this.renderPass.camera = camera;
      this.composer.render(dt);
    } else {
      this.r.render(scene, camera);
    }
  }

  /** Build an image-based-lighting environment from a sky gradient so bronze looks like metal. */
  makeEnvironment(top, horizon, ground, sunDir, sunColor) {
    const scene = new THREE.Scene();
    const geo = new THREE.SphereGeometry(10, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { top: { value: new THREE.Color(top) }, hor: { value: new THREE.Color(horizon) }, gro: { value: new THREE.Color(ground) }, sd: { value: sunDir.clone().normalize() }, sc: { value: new THREE.Color(sunColor) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top,hor,gro,sd,sc; varying vec3 vP;
        void main(){ float y=vP.y; vec3 c = y>0.0 ? mix(hor, top, pow(y,0.6)) : mix(hor, gro, pow(-y,0.4));
        float s = max(dot(vP, sd),0.0); c += sc * (pow(s, 64.0)*6.0 + pow(s,6.0)*0.6); gl_FragColor=vec4(c,1.0);} `,
    });
    scene.add(new THREE.Mesh(geo, mat));
    const pm = new THREE.PMREMGenerator(this.r);
    const rt = pm.fromScene(scene, 0.03);
    pm.dispose(); geo.dispose(); mat.dispose();
    return rt.texture;
  }
}
