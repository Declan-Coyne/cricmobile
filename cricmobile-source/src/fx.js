// Lightweight particles: dust, grass, confetti, fireworks. One draw call.
import * as THREE from 'three';
const N = 700;
export class FX {
  constructor(scene) {
    this.p = new Float32Array(N * 3).fill(-999); this.c = new Float32Array(N * 3); this.s = new Float32Array(N);
    this.v = Array.from({ length: N }, () => ({ x: 0, y: 0, z: 0, life: 0, max: 1, g: 1, drag: 0, s: 1, r: 1, gr: 1, b: 1 }));
    this.i = 0; this.alive = 0; this.queue = [];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3)); g.setAttribute('size', new THREE.BufferAttribute(this.s, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { h: { value: 900 } },
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; varying float vA; uniform float h; void main(){ vC=color; vA=step(0.001,size); vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(size*h/max(0.1,-mv.z),64.0); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5||vA<0.5) discard; gl_FragColor=vec4(vC, smoothstep(0.5,0.25,d)); }',
    });
    this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.pts.visible = false; scene.add(this.pts);
  }
  emit(x, y, z, vx, vy, vz, col, size, life, g = 1, drag = 1) {
    const k = this.i = (this.i + 1) % N, q = this.v[k]; const c = FX.C.set(col);
    this.p.set([x, y, z], k * 3); Object.assign(q, { x: vx, y: vy, z: vz, life, max: life, g, drag, s: size, r: c.r, gr: c.g, b: c.b });
    this.pts.visible = true;
  }
  dust(x, z, n = 10, col = '#d8c394') { for (let i = 0; i < n; i++) this.emit(x, 0.03, z, (Math.random() - 0.5) * 1.2, 0.3 + Math.random() * 1.1, 0.4 + Math.random() * 1.4, col, 0.05 + Math.random() * 0.06, 0.35 + Math.random() * 0.35, 0.35, 3); }
  bails(z) { for (let i = 0; i < 26; i++) this.emit((Math.random() - 0.5) * 0.25, 0.72, z, (Math.random() - 0.5) * 3, 1 + Math.random() * 3, Math.random() * 2, i % 2 ? '#ffdf6b' : '#ff6a3d', 0.035, 0.6 + Math.random() * 0.4, 1, 1); }
  confetti(cols, x = 0, z = -10) { for (let i = 0; i < 260; i++) this.emit(x + (Math.random() - 0.5) * 16, 7 + Math.random() * 7, z + (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 2, -0.5, (Math.random() - 0.5) * 2, cols[i % cols.length], 0.1, 4 + Math.random() * 3, 0.12, 1.2); }
  firework(x, y, z, col) { for (let i = 0; i < 70; i++) { const a = Math.random() * 6.283, b = Math.acos(2 * Math.random() - 1), s = 11 + Math.random() * 5; this.emit(x, y, z, Math.sin(b) * Math.cos(a) * s, Math.cos(b) * s, Math.sin(b) * Math.sin(a) * s, Math.random() < 0.2 ? '#ffffff' : col, 0.75, 1.3 + Math.random() * 0.7, 0.35, 1.1); } }
  show(cols, n = 5) { for (let i = 0; i < n; i++) this.queue.push({ t: i * 0.35 + Math.random() * 0.2, x: (Math.random() - 0.5) * 90, y: 52 + Math.random() * 18, z: 60 + Math.random() * 25, c: cols[i % cols.length] }); }
  update(dt, h) {
    for (let i = this.queue.length - 1; i >= 0; i--) { const q = this.queue[i]; q.t -= dt; if (q.t <= 0) { this.firework(q.x, q.y, q.z, q.c); this.queue.splice(i, 1); } }
    if (!this.pts.visible) return;
    this.pts.material.uniforms.h.value = h; let any = false;
    for (let k = 0; k < N; k++) {
      const q = this.v[k]; if (q.life <= 0) { this.s[k] = 0; continue; }
      any = true; q.life -= dt; const d = Math.exp(-q.drag * dt);
      q.x *= d; q.z *= d; q.y = q.y * d - 9.8 * q.g * dt;
      this.p[k * 3] += q.x * dt; this.p[k * 3 + 1] += q.y * dt; this.p[k * 3 + 2] += q.z * dt;
      if (this.p[k * 3 + 1] < 0.015) { this.p[k * 3 + 1] = 0.015; q.x = q.z = q.y = 0; }
      const f = Math.max(0, q.life / q.max), e = Math.min(1, f * 2); this.s[k] = q.life > 0 ? q.s * e : 0;
      this.c.set([q.r, q.gr, q.b], k * 3);
    }
    for (const a of ['position', 'color', 'size']) this.pts.geometry.attributes[a].needsUpdate = true;
    this.pts.visible = any;
  }
}
FX.C = new THREE.Color();
