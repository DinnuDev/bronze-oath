import * as THREE from 'three';

// Weapon trail ribbons, shockwave rings, ground telegraph decals, fire pillars and flashes.

export class WeaponTrail {
  constructor(scene, color = 0xffe0a0, segments = 40) {
    this.n = segments;
    this.base = []; this.tip = [];
    for (let i = 0; i < segments; i++) { this.base.push(new THREE.Vector3()); this.tip.push(new THREE.Vector3()); }
    const pos = new Float32Array(segments * 2 * 3), alpha = new Float32Array(segments * 2);
    const idx = [];
    for (let i = 0; i < segments - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aA', new THREE.BufferAttribute(alpha, 1));
    g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uColor: { value: new THREE.Color(color) }, uFade: { value: 0 } },
      vertexShader: 'attribute float aA; varying float vA; void main(){ vA=aA; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: 'uniform vec3 uColor; uniform float uFade; varying float vA; void main(){ gl_FragColor=vec4(uColor*1.6, vA*uFade*0.42);} ',
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 11;
    scene.add(this.mesh);
    this.active = false; this.fade = 0; this.count = 0;
    this.tmpB = new THREE.Vector3(); this.tmpT = new THREE.Vector3();
  }
  setColor(c) { this.mat.uniforms.uColor.value.set(c); }
  update(dt, baseObj, tipObj, active) {
    if (active && !this.active) this.count = 0;
    this.active = active;
    this.fade = active ? Math.min(1, this.fade + dt * 12) : Math.max(0, this.fade - dt * 5);
    this.mat.uniforms.uFade.value = this.fade;
    this.mesh.visible = this.fade > 0.01;
    if (!this.mesh.visible) return;
    if (active) {
      baseObj.getWorldPosition(this.tmpB); tipObj.getWorldPosition(this.tmpT);
      // a sword tip covers metres per frame: fill in a spline so the ribbon is a clean arc, not a polygon
      if (this.count === 0) for (let i = 0; i < this.n; i++) { this.base[i].copy(this.tmpB); this.tip[i].copy(this.tmpT); }
      const SUB = 5;
      (this.hb ||= [0, 1, 2].map(() => new THREE.Vector3())); (this.ht ||= [0, 1, 2].map(() => new THREE.Vector3()));
      if (this.count === 0) for (const h of [...this.hb]) h.copy(this.tmpB), this.ht.forEach((q) => q.copy(this.tmpT));
      const cr = (out, p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; for (const c of ['x', 'y', 'z']) out[c] = 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3); };
      for (let k = 1; k <= SUB; k++) {
        const lb = this.base.pop(), lt = this.tip.pop(), t = k / SUB;
        cr(lb, this.hb[1], this.hb[2], this.tmpB, this.tmpB, t); cr(lt, this.ht[1], this.ht[2], this.tmpT, this.tmpT, t);
        this.base.unshift(lb); this.tip.unshift(lt);
      }
      for (const [h, n] of [[this.hb, this.tmpB], [this.ht, this.tmpT]]) { const o = h.shift(); o.copy(n); h.push(o); }
      this.count++;
    }
    const pos = this.mesh.geometry.attributes.position.array, a = this.mesh.geometry.attributes.aA.array;
    for (let i = 0; i < this.n; i++) {
      const b = this.base[i], t = this.tip[i];
      pos.set([b.x, b.y, b.z, t.x, t.y, t.z], i * 6);
      const f = 1 - i / (this.n - 1);
      a[i * 2] = 0; a[i * 2 + 1] = f * f;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.aA.needsUpdate = true;
  }
}

export class VisualEffects {
  constructor(scene) {
    this.scene = scene;
    // shockwave rings (pooled)
    const ringGeo = new THREE.RingGeometry(0.85, 1, 48, 1);
    ringGeo.rotateX(-Math.PI / 2);
    this.rings = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      m.visible = false; m.renderOrder = 9; scene.add(m);
      this.rings.push({ m, t: 0, dur: 1, r0: 0, r1: 1, active: false });
    }
    // telegraph decals
    const decGeo = new THREE.CircleGeometry(1, 40); decGeo.rotateX(-Math.PI / 2);
    this.decalMat = () => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uP: { value: 0 }, uC: { value: new THREE.Color(1, 0.15, 0.05) }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `uniform float uP, uT; uniform vec3 uC; varying vec2 vUv;
        void main(){ float r = length(vUv-0.5)*2.0; if(r>1.0) discard;
          float edge = smoothstep(0.9,0.97,r)*(1.0-smoothstep(0.97,1.0,r));
          float fill = step(r, uP) * 0.28;
          float pulse = 0.6+0.4*sin(uT*18.0);
          gl_FragColor = vec4(uC, (edge*0.9*pulse + fill));
        }`,
    });
    this.decals = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(decGeo, this.decalMat()); m.visible = false; m.renderOrder = 8; scene.add(m);
      this.decals.push({ m, t: 0, dur: 1, active: false });
    }
    // fire pillars
    const pillarGeo = new THREE.CylinderGeometry(0.6, 1.0, 1, 18, 8, true); pillarGeo.translate(0, 0.5, 0);
    this.pillarMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, cA: { value: new THREE.Vector3(1, 0.25, 0.02) }, cB: { value: new THREE.Vector3(1, 0.85, 0.4) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `uniform float uT; uniform vec3 cA, cB; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){ vec2 p = vec2(vUv.x*8.0, vUv.y*3.0 - uT*4.0); float f = n(p)*0.6 + n(p*2.1)*0.4;
          float a = smoothstep(0.25, 0.8, f + (1.0-vUv.y)*0.5) * (1.0 - vUv.y);
          vec3 c = mix(cA, cB, f*(1.0-vUv.y));
          gl_FragColor = vec4(c*0.9, a*0.55); }`,
    });
    this.pillarGeo = pillarGeo;
    this.time = 0;
  }

  shockwave(pos, r1 = 6, dur = 0.6, color = 0xffc070) {
    const r = this.rings.find((x) => !x.active) || this.rings[0];
    r.active = true; r.t = 0; r.dur = dur; r.r1 = r1;
    r.m.position.set(pos.x, (pos.y || 0) + 0.08, pos.z); r.m.material.color.set(color); r.m.visible = true;
    return r;
  }

  telegraph(pos, radius, dur, color = 0xff2a10) {
    const d = this.decals.find((x) => !x.active) || this.decals[0];
    d.active = true; d.t = 0; d.dur = dur;
    d.m.position.set(pos.x, 0.06, pos.z); d.m.scale.setScalar(radius); d.m.visible = true;
    d.m.material.uniforms.uC.value.set(color);
    return d;
  }

  makePillar(color = 0) {
    let mat = this.pillarMat;
    if (color) {
      mat = (this.tinted ||= new Map()).get(color);
      if (!mat) { const c = new THREE.Color(color); mat = this.pillarMat.clone(); mat.uniforms.uT = this.pillarMat.uniforms.uT; mat.uniforms.cA.value.set(c.r, c.g, c.b); mat.uniforms.cB.value.set(0.5 + c.r, 0.5 + c.g, 0.5 + c.b); this.tinted.set(color, mat); }
    }
    const m = new THREE.Mesh(this.pillarGeo, mat);
    m.renderOrder = 7;
    return m;
  }

  update(dt) {
    this.time += dt;
    this.pillarMat.uniforms.uT.value = this.time;
    for (const r of this.rings) {
      if (!r.active) continue;
      r.t += dt; const u = r.t / r.dur;
      if (u >= 1) { r.active = false; r.m.visible = false; continue; }
      const s = 0.3 + (r.r1 - 0.3) * (1 - (1 - u) * (1 - u));
      r.m.scale.set(s, 1, s);
      r.m.material.opacity = (1 - u) * 0.9;
    }
    for (const d of this.decals) {
      if (!d.active) continue;
      d.t += dt; const u = d.t / d.dur;
      d.m.material.uniforms.uP.value = Math.min(u, 1);
      d.m.material.uniforms.uT.value = this.time;
      if (u >= 1.08) { d.active = false; d.m.visible = false; }
    }
  }
}
