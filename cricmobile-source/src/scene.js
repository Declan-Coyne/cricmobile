// Stadium construction
import * as THREE from 'three';
import { PITCHES } from './conditions.js';
import { venueOf } from './venues.js';
import { buildStands, treeGeometry, paintHorizon, angleOf, rng, SECT, STEP } from './stands.js';
import { PITCH, CREASE, BOUNDARY_R, FIELD_CZ, STUMP_HALF, STUMP_H } from './physics.js';

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function noise(g, w, h, n, a, cols) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[i % cols.length]; g.globalAlpha = a * Math.random();
    const s = 1 + Math.random() * 3; g.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
  g.globalAlpha = 1;
}

// One spectator: a torso without the faces nobody can see (back and underside) and a simple head. 16 triangles.
function crowdPerson() {
  const body = new THREE.BoxGeometry(0.46, 0.62, 0.32); body.translate(0, 0.31, 0);
  const head = new THREE.OctahedronGeometry(0.15); head.translate(0, 0.76, 0);
  const b = body.toNonIndexed(), P = [], N = [], H = [];
  const add = (g, h, keep) => {
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i += 3) {
      if (keep && !keep(n.getY(i), n.getZ(i))) continue;
      for (let k = i; k < i + 3; k++) { P.push(p.getX(k), p.getY(k), p.getZ(k)); N.push(n.getX(k), n.getY(k), n.getZ(k)); H.push(h); }
    }
  };
  add(b, 0, (y, z) => y > -0.5 && z > -0.5); add(head, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('head', new THREE.Float32BufferAttribute(H, 1));
  return g;
}

export class Stadium {
  constructor(scene, quality, venue) {
    this.scene = scene; this.q = quality;
    this.group = new THREE.Group(); scene.add(this.group);
    this.buildSky(); this.buildLights(); this.buildGround(); this.buildPitch(); this.buildStumps();
    this.buildBoundary(); this.buildSight(); this.buildShade();
    this.boardCanvas = document.createElement('canvas'); this.boardCanvas.width = 1024; this.boardCanvas.height = 512;
    this.boardTex = new THREE.CanvasTexture(this.boardCanvas); this.boardTex.colorSpace = THREE.SRGBColorSpace;
    this.mode = ['day', 'white']; this.setVenue(venue);
  }
  // Pull down whatever ground is up and build this one
  setVenue(id) {
    const v = venueOf(id); if (this.venue === v) return; this.venue = v;
    if (this.vg) { this.group.remove(this.vg); this.vg.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material) { if (o.material.map && o.material.map !== this.adTex && o.material.map !== this.boardTex) o.material.map.dispose(); o.material.dispose(); } }); }
    this.vg = new THREE.Group(); this.group.add(this.vg);
    this.paintGround(); this.buildVenue(); this.setMode(...this.mode); this.colourCrowd(...(this.cols || []));
    this.drawBoard({ l1: 'WELCOME TO', l2: '', l3: v.name });
  }

  buildSky() {
    const geo = new THREE.SphereGeometry(500, 32, 16);
    this.skyU = { top: { value: new THREE.Color('#2f6fd0') }, hor: { value: new THREE.Color('#cfe5ff') }, sun: { value: new THREE.Vector3(0.4, 0.6, -0.7).normalize() }, night: { value: 0 }, time: { value: 0 }, over: { value: 0 }, glow: { value: new THREE.Color('#ffe6b0') } };
    const m = new THREE.ShaderMaterial({
      uniforms: this.skyU, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `
        varying vec3 vP; uniform vec3 top; uniform vec3 hor; uniform vec3 sun; uniform float night; uniform float time; uniform float over; uniform vec3 glow;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*n(p); p*=2.03; a*=0.5;} return v; }
        void main(){
          float y = max(vP.y, 0.0);
          vec3 col = mix(hor, top, pow(y, 0.55));
          float sd = max(dot(vP, sun), 0.0);
          col += (1.0-night) * (1.0-over*0.9) * (glow*pow(sd, 64.0)*0.9 + glow*pow(sd,5.0)*0.22);
          vec2 cp = vP.xz / (vP.y + 0.15) * 2.0 + vec2(time*0.01, 0.0);
          float c = smoothstep(0.5 - over*0.35, 0.85 - over*0.2, fbm(cp*1.3));
          col = mix(col, vec3(0.62,0.67,0.73)*(1.0-night*0.8), over*0.6);
          vec3 cc = mix(mix(vec3(1.0), glow, 0.45), vec3(0.25,0.3,0.4), night); cc = mix(cc, vec3(0.74,0.77,0.81)*(1.0-night*0.7), over);
          col = mix(col, cc, c * 0.75 * smoothstep(0.02, 0.25, y) * (1.0 - night*0.7));
          if (night > 0.5) { float st = step(0.996, h(floor(vP.xz*300.0/(vP.y+0.3)))); col += st*0.6*smoothstep(0.2,0.6,y); }
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.sky = new THREE.Mesh(geo, m); this.sky.frustumCulled = false; this.group.add(this.sky);
  }

  buildLights() {
    this.hemi = new THREE.HemisphereLight(0xdcecff, 0x3d5a2a, 0.9); this.group.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xfff3e0, 2.6);
    sun.position.set(45, 90, -35); sun.target.position.set(0, 0, FIELD_CZ * 0.5);
    sun.castShadow = true;
    const sz = this.q === 'high' ? 2048 : 1024; // 4096 cost a lot of GPU heat for little visible gain
    sun.shadow.mapSize.set(sz, sz);
    const c = sun.shadow.camera; c.left = -75; c.right = 75; c.top = 75; c.bottom = -75; c.near = 10; c.far = 260;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    this.group.add(sun, sun.target);
    // fill light near the pitch for night look
    this.fill = new THREE.DirectionalLight(0xffffff, 0); this.fill.position.set(-40, 70, 40); this.group.add(this.fill);
  }

  buildGround() {
    const S = 2048, M = 180; // texture covers M x M metres centred on field centre
    const px = (m) => (m / M) * S;
    const c = document.createElement('canvas'); c.width = c.height = S; const tex = this.groundTex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    this.paintGround = () => {
      const v = this.venue, g = c.getContext('2d'), w = S, h = S, dry = v.dry, A = dry ? '#5f9a3a' : '#4b9c37', B = dry ? '#4f8a31' : '#3a812a', stripe = 7.5, mow = v.mow || 'stripes';
      g.globalAlpha = 1; g.fillStyle = mow === 'plain' ? '#47912f' : B; g.fillRect(0, 0, w, h); g.fillStyle = A;
      if (mow === 'rings') { for (let i = 11; i >= 0; i--) { g.fillStyle = i % 2 ? A : B; g.beginPath(); g.arc(w / 2, h / 2, px((i + 1) * stripe), 0, 7); g.fill(); } }
      else if (mow === 'slope') { g.save(); g.translate(w / 2, h / 2); g.rotate(-0.5); for (let i = -20; i < 20; i += 2) g.fillRect(px(i * stripe), -h, px(stripe), h * 2); g.restore(); }
      else if (mow !== 'plain') for (let i = -12; i < 12; i++) if (i % 2) g.fillRect(w / 2 + px(i * stripe), 0, px(stripe), h);
      for (let i = -12; i < 12; i++) { g.fillStyle = mow === 'check' ? 'rgba(255,255,190,0.12)' : 'rgba(255,255,255,0.035)'; if (i % 2 && mow !== 'plain') g.fillRect(0, h / 2 + px(i * stripe), w, px(stripe)); }
      // patches where the turf has taken more wear or less water
      for (let i = 0; i < 70; i++) { const x = Math.random() * w, y = Math.random() * h, q = px(4 + Math.random() * 12), k = g.createRadialGradient(x, y, 0, x, y, q); k.addColorStop(0, i % 3 ? 'rgba(20,60,10,0.10)' : `rgba(190,180,90,${dry ? 0.2 : 0.1})`); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(x - q, y - q, q * 2, q * 2); }
      noise(g, w, h, 90000, 0.25, ['#2d6b1f', '#5bb043', '#3a7d2a', '#6cbf52']);
      // square (other strips)
      g.fillStyle = 'rgba(190,200,120,0.09)'; g.fillRect(w / 2 - px(11), h / 2 - px(15), px(22), px(30));
      for (let i = -4; i <= 4; i++) { if (i === 0) continue; g.fillStyle = 'rgba(200,190,130,0.07)'; g.fillRect(w / 2 + px(i * 3.05) - px(1.5), h / 2 - px(12), px(3.0), px(24)); }
      // inner circle (30-yard) : two semicircles of r=27.43 from each set of stumps joined by straight lines
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = px(0.12); g.setLineDash([px(1.2), px(1.6)]);
      const r = px(27.43), cz = h / 2, half = px(PITCH / 2);
      g.beginPath();
      g.arc(w / 2, cz - half, r, Math.PI, 0); g.lineTo(w / 2 + r, cz + half); g.arc(w / 2, cz + half, r, 0, Math.PI); g.closePath(); g.stroke();
      g.setLineDash([]);
      // worn outfield near edge
      const grd = g.createRadialGradient(w / 2, h / 2, px(BOUNDARY_R - 2), w / 2, h / 2, px(BOUNDARY_R + 12));
      grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(20,40,10,0.35)');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      tex.needsUpdate = true;
    };
    tex.anisotropy = 16;
    const geo = new THREE.CircleGeometry(M / 2, 128);
    // fine grass detail is multiplied in by the ground's own shader, so the field is only drawn once
    const det = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h); noise(g, w, h, 12000, 0.9, ['#c4c4c4', '#ffffff', '#d6d6d6', '#e0e0e0']); }, [1, 1]);
    const mat = new THREE.MeshLambertMaterial({ map: tex });
    mat.onBeforeCompile = sh => {
      sh.uniforms.detMap = { value: det };
      sh.fragmentShader = 'uniform sampler2D detMap;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= texture2D(detMap, vMapUv * 110.0).rgb * (0.55 + 0.5 * texture2D(detMap, vMapUv * 397.0).g) * 1.02;\n diffuseColor.rgb = diffuseColor.rgb * vec3(1.0, 1.0, 0.95) + vec3(0.024, 0.026, 0.016);');
    };
    const ground = new THREE.Mesh(geo, mat);
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, FIELD_CZ); ground.receiveShadow = true;
    // orientation: canvas y maps to -z after rotation; stripes vertical in canvas => along z
    this.group.add(ground); this.ground = ground;
  }

  buildPitch() {
    const W = 3.05, L = 24, S = 2048;
    const ppm = S / L;
    const tex = this.pitchTex = canvasTex(256, S, () => { }); this.pitchW = W; this.pitchL = L; this.paintPitch('balanced', 0);
    tex.anisotropy = 16;
    const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(W, L), m);
    pitch.rotation.x = -Math.PI / 2; pitch.position.set(0, 0.008, -PITCH / 2); pitch.receiveShadow = true;
    this.group.add(pitch); this.pitch = pitch;
    // canvas y=0 is at -z after rotation? PlaneGeometry v=1 at +y => after -90deg X rotation +y -> -z. canvas top (y=0) maps to v=1 => -z side.
  }

  paintPitch(type, wear) {
    const key = type + Math.round(wear * 4); if (this._pk === key) return; this._pk = key;
    const P = PITCHES[type] || PITCHES.balanced, W = this.pitchW, L = this.pitchL, c = this.pitchTex.image, g = c.getContext('2d'), w = c.width, h = c.height, ppm = h / L;
      const sx = w / W;
      g.globalAlpha = 1; g.fillStyle = P.col; g.fillRect(0, 0, w, h);
      noise(g, w, h, 30000, 0.35, ['#b8a26f', '#dccb9e', '#a8925f', '#e6d6ad', '#9c8a5a']);
      // grass tinge on edges
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, 'rgba(90,140,60,0.5)'); gr.addColorStop(0.15, 'rgba(90,140,60,0.0)'); gr.addColorStop(0.85, 'rgba(90,140,60,0.0)'); gr.addColorStop(1, 'rgba(90,140,60,0.5)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      // worn areas at both ends
      for (const zc of [2, L - 2]) {
        const y = zc * ppm;
        const rg = g.createRadialGradient(w / 2, y, 5, w / 2, y, 2.2 * ppm);
        rg.addColorStop(0, `rgba(140,110,70,${0.4 + wear * 0.35})`); rg.addColorStop(1, 'rgba(140,110,70,0)');
        g.fillStyle = rg; g.fillRect(0, y - 2.5 * ppm, w, 5 * ppm);
        for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(110,85,50,0.25)'; g.beginPath(); g.ellipse(w / 2 + (Math.random() - 0.5) * w * 0.6, y + (Math.random() - 0.5) * 3 * ppm, 6, 12, 0, 0, 7); g.fill(); }
      }
      // grass cover
      if (P.grass > 0.1) noise(g, w, h, 26000 * P.grass, 0.5, ['#6f9a45', '#83ab55', '#5d8a3a', '#97b86a']);
      // cracks open up with the pitch type and the days
      const cr = Math.min(1, P.cracks + wear * 0.7);
      g.strokeStyle = 'rgba(70,48,24,0.55)';
      for (let i = 0; i < cr * 46; i++) { let x = Math.random() * w, y = Math.random() * h; g.lineWidth = 0.8 + Math.random() * 1.8 * cr; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 26; y += (Math.random() - 0.35) * 46; g.lineTo(x, y); } g.stroke(); }
      // creases
      g.fillStyle = '#ffffff';
      const lw = 0.05 * ppm;
      const ends = [(L - PITCH) / 2, (L + PITCH) / 2];
      ends.forEach((sz, k) => {
        const dir = k === 0 ? 1 : -1;
        const pop = sz + dir * CREASE;
        g.fillRect(w / 2 - 1.32 * sx, sz * ppm - lw / 2, 2.64 * sx, lw); // bowling crease
        g.fillRect(0, pop * ppm - lw / 2, w, lw); // popping crease
        const ry0 = Math.min(sz - dir * 1.0, pop), ry1 = Math.max(sz - dir * 1.0, pop);
        for (const xr of [-1.32, 1.32]) g.fillRect(w / 2 + xr * sx - lw / 2, ry0 * ppm, lw, (ry1 - ry0) * ppm);
        for (const xr of [-0.89, 0.89]) g.fillRect(w / 2 + xr * sx - lw / 4, (pop - 0.3) * ppm, lw / 2, 0.6 * ppm);
      });
    this.pitchTex.needsUpdate = true;
  }

  buildStumps() {
    this.stumpSets = [];
    const sm = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.5 });
    const bm = new THREE.MeshStandardMaterial({ color: '#f3efe6', roughness: 0.5 });
    this.stumpMat = sm; this.bailMat = bm;
    for (const z of [0, -PITCH]) {
      const g = new THREE.Group(); g.position.set(0, 0, z);
      const stumps = [], bails = [];
      for (const x of [-STUMP_HALF + 0.019, 0, STUMP_HALF - 0.019]) {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, STUMP_H, 10), sm);
        s.position.set(x, STUMP_H / 2, 0); s.castShadow = true; g.add(s); stumps.push(s);
        s.userData.base = s.position.clone();
      }
      for (const x of [-0.057, 0.057]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 6), bm);
        b.rotation.z = Math.PI / 2; b.position.set(x, STUMP_H + 0.01, 0); b.castShadow = true; g.add(b); bails.push(b);
        b.userData.base = b.position.clone();
      }
      this.group.add(g);
      this.stumpSets.push({ g, stumps, bails, anim: null });
    }
  }
  breakStumps(end, impactX, speed) {
    if (this.onBreak) this.onBreak(end, impactX, speed);
    if (this.led) { this.bailMat.emissive.set('#ff2a1a'); this.bailMat.emissiveIntensity = 2.5; this.stumpMat.emissive.set('#ff3a20'); this.stumpMat.emissiveIntensity = 0.9; }
    const set = this.stumpSets[end];
    set.anim = { t: 0, vel: set.stumps.map((s, i) => new THREE.Vector3((s.position.x - impactX) * 3 + (Math.random() - 0.5), 0, speed * 0.08 * (1 - Math.abs(s.position.x - impactX) * 4))), bv: set.bails.map(() => new THREE.Vector3((Math.random() - 0.5) * 3, 3 + Math.random() * 2, speed * 0.15)) };
  }
  resetStumps() {
    this.bailMat.emissiveIntensity = 0; this.stumpMat.emissiveIntensity = 0;
    for (const set of this.stumpSets) {
      set.anim = null;
      set.stumps.forEach(s => { s.position.copy(s.userData.base); s.rotation.set(0, 0, 0); });
      set.bails.forEach(b => { b.position.copy(b.userData.base); b.rotation.set(0, 0, Math.PI / 2); });
    }
  }
  updateStumps(dt) {
    for (const set of this.stumpSets) {
      const a = set.anim; if (!a) continue;
      a.t += dt; if (a.t > 2) continue;
      set.stumps.forEach((s, i) => {
        const v = a.vel[i]; const tilt = Math.min(1.3, a.t * Math.abs(v.z) * 2.2);
        s.rotation.x = tilt * Math.sign(v.z || 1); s.rotation.z = -v.x * 0.08 * Math.min(1, a.t * 4);
        s.position.y = s.userData.base.y - (1 - Math.cos(tilt)) * STUMP_H * 0.5;
        s.position.z = Math.sin(tilt) * STUMP_H * 0.5 * Math.sign(v.z || 1);
      });
      set.bails.forEach((b, i) => {
        const v = a.bv[i];
        v.y -= 9.8 * dt;
        b.position.addScaledVector(v, dt);
        if (b.position.y < 0.01) { b.position.y = 0.01; v.set(v.x * 0.5, Math.abs(v.y) * 0.3, v.z * 0.5); }
        b.rotation.x += dt * 12; b.rotation.y += dt * 8;
      });
    }
  }

  buildBoundary() {
    const curve = new THREE.EllipseCurve(0, 0, BOUNDARY_R, BOUNDARY_R, 0, Math.PI * 2);
    const pts = curve.getPoints(256).map(p => new THREE.Vector3(p.x, 0.1, p.y + FIELD_CZ));
    const path = new THREE.CatmullRomCurve3(pts, true);
    this.ropeMat = new THREE.MeshStandardMaterial({ color: '#f6f6f6', roughness: 0.6 });
    const rope = new THREE.Mesh(new THREE.TubeGeometry(path, 200, 0.17, 3, true), this.ropeMat);
    this.group.add(rope);
    // advertising boards (generic, LED style)
    const R = BOUNDARY_R + 4.5;
    this.adTex = canvasTex(4096, 128, (g, w, h) => this.drawAds(g, w, h, 0));
    this.adTex.wrapS = THREE.RepeatWrapping; this.adTex.repeat.set(-14, 1); // ~4m panels on a 0.9m board, matching the 4:1 drawn panel
    const adGeo = new THREE.CylinderGeometry(R, R, 0.9, 160, 1, true);
    const adMat = new THREE.MeshStandardMaterial({ map: this.adTex, emissive: '#ffffff', emissiveMap: this.adTex, emissiveIntensity: 0.55, side: THREE.DoubleSide, roughness: 0.5 });
    const ads = new THREE.Mesh(adGeo, adMat); ads.position.set(0, 0.45, FIELD_CZ); this.group.add(ads);
    this.ads = ads;
    // turf beyond boards and perimeter apron
    const apron = new THREE.Mesh(new THREE.RingGeometry(R, R + 8, 128), new THREE.MeshLambertMaterial({ color: '#2f6b25', polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
    apron.rotation.x = -Math.PI / 2; apron.position.set(0, 0.01, FIELD_CZ); apron.receiveShadow = true; this.group.add(apron);
  }
  drawAds(g, w, h, off) {
    const msgs = [['CRICMOBILE', '#0b1a3a', '#ffd23f'], ['SIX ZONE', '#c3002f', '#ffffff'], ['PLAY FAIR', '#004b8d', '#ffffff'], ['GO HARD', '#111111', '#3cf2a0'], ['SUMMER OF CRICKET', '#ffffff', '#003366'], ['BOUNDARY CAM', '#ff7a00', '#111'], ['THE GREAT GAME', '#2a0a4a', '#f5d0ff'], ['HOWZAT!', '#006b3c', '#fff']];
    const seg = w / msgs.length;
    msgs.forEach((m, i) => {
      g.fillStyle = m[1]; g.fillRect(i * seg, 0, seg, h);
      g.fillStyle = m[2]; g.font = 'bold 74px Helvetica, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const fit = Math.min(74, 74 * seg * 0.86 / g.measureText(m[0]).width); // shrink long slogans to fit their panel
      g.font = `bold ${Math.floor(fit)}px Helvetica, Arial`;
      g.fillText(m[0], i * seg + seg / 2, h / 2 + 4);
    });
  }

  buildVenue() {
    const v = this.venue, cz = FIELD_CZ, R0 = BOUNDARY_R + 13, G = this.vg, B = buildStands(v, R0, cz), R = rng(v.id); this.tops = B.tops;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    // land outside the ground
    const land = new THREE.Mesh(new THREE.CircleGeometry(345, 48), new THREE.MeshLambertMaterial({ color: v.sand ? '#cdb98d' : v.dry ? '#8d9455' : (v.back || []).includes('city') && !v.trees ? '#8f948f' : '#5b8042' }));
    this.land = land.material; this.landCol = land.material.color.clone(); land.rotation.x = -Math.PI / 2; land.position.set(0, -0.12, cz); G.add(land);
    // horizon
    this.hzCanvas = this.hzCanvas || Object.assign(document.createElement('canvas'), { width: 2048, height: 256 });
    const ht = new THREE.CanvasTexture(this.hzCanvas); ht.colorSpace = THREE.SRGBColorSpace; this.hzTex = ht; this._hz = null;
    const hz = new THREE.Mesh(new THREE.CylinderGeometry(340, 340, 125, 64, 1, true), new THREE.MeshBasicMaterial({ map: ht, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false }));
    hz.rotation.y = Math.PI; hz.position.set(0, 125 / 2 - 7.5, cz); hz.renderOrder = -1; G.add(hz);
    // stands, in quarters so what is behind the camera is skipped
    const sm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); sm.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.16;'); }; // light bounced off the field
    for (const g of B.piles) G.add(new THREE.Mesh(g, sm));
    if (B.ribbon) G.add(new THREE.Mesh(B.ribbon, new THREE.MeshBasicMaterial({ map: this.adTex, side: THREE.DoubleSide, color: '#b9bec6' })));
    this.ringMat = B.lamps ? new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }) : null; if (B.lamps) G.add(new THREE.Mesh(B.lamps, this.ringMat));
    // trees wherever there is room for them
    if (v.trees) {
      const spots = []; for (let i = 0; i < SECT; i++) { const T = B.tops[i], n = T.y > 16 ? 1 : T.y > 7 ? 4 : 8; for (let k = 0; k < n; k++) spots.push([angleOf(i) + (R() - 0.5) * STEP, Math.max(T.r + 6, R0 + 12) + R() * (T.y > 16 ? 60 : 38), 0.8 + R() * 0.75]); }
      const tm = new THREE.InstancedMesh(treeGeometry(v.trees), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), spots.length), k = new THREE.Color();
      spots.forEach(([a, r, s], i) => { m4.compose(new THREE.Vector3(Math.cos(a) * r, -0.1, cz + Math.sin(a) * r), q.setFromAxisAngle(up, R() * 6), new THREE.Vector3(s, s * (0.9 + R() * 0.3), s)); tm.setMatrixAt(i, m4); tm.setColorAt(i, k.setScalar(0.82 + R() * 0.3)); }); G.add(tm);
    }
    // flags in the two sides' colours
    const fg = new THREE.PlaneGeometry(3, 1.7, 6, 1).translate(1.5, 0, 0), fm = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), fl = this.flags = new THREE.InstancedMesh(fg, fm, Math.max(1, B.flags.length)); this.flagU = { value: 0 };
    fm.onBeforeCompile = sh => { sh.uniforms.ft = this.flagU; sh.vertexShader = 'uniform float ft;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float fw = instanceMatrix[3][0] * 0.7 + instanceMatrix[3][2]; transformed.z += sin(ft * 5.0 - position.x * 2.6 + fw) * 0.16 * position.x; transformed.y -= position.x * position.x * 0.04;'); };
    B.flags.forEach(([x, y, z], i) => fl.setMatrixAt(i, m4.makeRotationY(0.5 + (i % 3) * 0.1).setPosition(x, y, z))); fl.count = B.flags.length; fl.frustumCulled = false; G.add(fl);
    this.buildCrowd(B.seats, cz); this.buildFloodlights(); this.buildScreens();
  }

  // The crowd is split into wedges so only the part of the ground on screen is drawn. Each person is one small
  // mesh (torso and head), and the cheering happens in the vertex shader so nothing is re-uploaded.
  buildCrowd(rows, cz) {
    const perRowDensity = this.q === 'high' ? 1.2 : this.q === 'medium' ? 0.85 : 0.6; // people per metre
    const SECT = 20, sect = Array.from({ length: SECT }, () => []);
    for (const o of rows) {
      const n = Math.floor((o.a1 - o.a0) * o.r * perRowDensity * o.d);
      for (let i = 0; i < n; i++) {
        const a = o.a0 + (o.a1 - o.a0) * (i + 0.2 + Math.random() * (o.loose ? 1.4 : 0.5)) / n;
        if (o.y < 9 && Math.abs(Math.cos(a)) < 0.09) continue; // behind the sightscreens
        if (Math.random() < 0.1) continue;         // empty seats
        sect[Math.min(SECT - 1, Math.floor((((a / (Math.PI * 2)) % 1) + 1) % 1 * SECT))].push([o.r + (o.loose ? Math.random() - 0.5 : 0), o.y, a, o.shade]);
      }
    }
    const base = crowdPerson();
    const U = this.crowdU = { cheerT: { value: 0 }, cheerA: { value: 0 } };
    const mat = new THREE.MeshLambertMaterial();
    mat.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.22;');
      sh.uniforms.cheerT = U.cheerT; sh.uniforms.cheerA = U.cheerA;
      sh.vertexShader = 'attribute float head; attribute vec4 skin; uniform float cheerT; uniform float cheerA;\n' + sh.vertexShader
        .replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = mix(vColor.rgb, skin.rgb, head);')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.y += max(0.0, sin(cheerT * 14.0 + skin.a * 40.0)) * 0.35 * cheerA;');
    };
    const skins = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#a8754f', '#6b4226'].map(x => new THREE.Color(x));
    const dummy = new THREE.Object3D();
    this.crowd = []; this.cheer = 0;
    for (const items of sect) {
      if (!items.length) continue;
      const geo = base.clone(), skin = new Uint8Array(items.length * 4);
      const im = new THREE.InstancedMesh(geo, mat, items.length);
      items.forEach(([r, y, a], i) => {
        dummy.position.set(Math.cos(a) * r, y + 0.05, cz + Math.sin(a) * r);
        dummy.rotation.set(0, -a - Math.PI / 2, 0);
        dummy.scale.setScalar(0.92 + Math.random() * 0.18);
        dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
        const c = skins[(Math.random() * skins.length) | 0];
        skin[i * 4] = c.r * 255; skin[i * 4 + 1] = c.g * 255; skin[i * 4 + 2] = c.b * 255; skin[i * 4 + 3] = Math.random() * 255;
      });
      geo.setAttribute('skin', new THREE.InstancedBufferAttribute(skin, 4, true));
      items.forEach((x, i) => { for (let k = 0; k < 3; k++) skin[i * 4 + k] *= x[3]; });
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 3), 3);
      im.computeBoundingSphere(); im.userData.shade = items.map(x => x[3]); this.vg.add(im); this.crowd.push(im);
    }
  }
  // with two team colours most of the crowd wears them, otherwise it is an even mix
  colourCrowd(colA, colB) {
    this.cols = [colA, colB];
    for (let i = 0; i < this.flags.count; i++) this.flags.setColorAt(i, new THREE.Color(colA ? (i % 2 ? colA : colB) : ['#d93636', '#ffffff', '#2b6fd6', '#f2c230'][i % 4])); if (this.flags.instanceColor) this.flags.instanceColor.needsUpdate = true;
    const mix = ['#ffffff', '#222222', '#888888', '#d93636', '#2b6fd6', '#f2c230', '#2f9e44', '#f08c00', '#7048e8', '#e64980', '#20c997', '#ced4da'], pal = (colA ? [colA, colB, ...mix.slice(0, 6)] : mix).map(x => new THREE.Color(x));
    for (const im of this.crowd) {
      const a = im.instanceColor.array, sh = im.userData.shade;
      for (let i = 0; i < a.length; i += 3) {
        const r = Math.random(), c = pal[!colA ? (r * pal.length) | 0 : r < 0.38 ? 0 : r < 0.62 ? 1 : 2 + ((Math.random() * 6) | 0)], k = (0.7 + Math.random() * 0.35) * sh[i / 3];
        a[i] = c.r * k; a[i + 1] = c.g * k; a[i + 2] = c.b * k;
      }
      im.instanceColor.needsUpdate = true;
    }
  }
  updateCrowd(t, dt) {
    this.cheer = this.cheer > 0.01 ? Math.max(0, this.cheer - dt * 0.25) : 0;
    this.crowdU.cheerT.value = t % 1000; this.crowdU.cheerA.value = this.cheer; this.flagU.value = t % 1000;
  }

  buildFloodlights() {
    this.floods = [];
    const poleM = new THREE.MeshStandardMaterial({ color: '#b9c0c8', metalness: 0.6, roughness: 0.4 });
    const panelTex = canvasTex(256, 128, (g, w, h) => { g.fillStyle = '#222'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { g.fillStyle = '#fffef5'; g.beginPath(); g.arc(16 + i * 32, 16 + j * 32, 12, 0, 7); g.fill(); } });
    this.floodMat = new THREE.MeshStandardMaterial({ map: panelTex, emissive: '#ffffff', emissiveMap: panelTex, emissiveIntensity: 0.3 });
    const glowTex = canvasTex(128, 128, (g, w, h) => { const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, 'rgba(255,255,240,1)'); rg.addColorStop(0.2, 'rgba(255,250,220,0.6)'); rg.addColorStop(1, 'rgba(255,250,220,0)'); g.fillStyle = rg; g.fillRect(0, 0, w, h); });
    const st = this.venue.lights, L = st === 'ring' ? [] : st === 'none' ? [2.5, 9.5, 14.5, 21.5] : st === 'tee' ? [2.6, 9.4, 14.6, 21.4] : [2, 6, 10, 14, 18, 22];
    this.tempLights = new THREE.Group(); if (st === 'none') this.vg.add(this.tempLights);
    for (const i of L) {
      const a = angleOf(i), T = this.tops[Math.round(i) % SECT], low = st === 'none', H = low ? 27 : st === 'tee' ? 54 : 60, R = Math.max(T.r + 6, BOUNDARY_R + 20), x = Math.cos(a) * R, z = FIELD_CZ + Math.sin(a) * R, P = low ? this.tempLights : this.vg;
      const pole = new THREE.Mesh(st === 'tee' ? new THREE.CylinderGeometry(1.1, 2.4, H, 6) : new THREE.CylinderGeometry(low ? 0.25 : 0.6, low ? 0.4 : 1.4, H, 8), poleM); pole.position.set(x, H / 2, z); P.add(pole);
      const head = new THREE.Mesh(st === 'tee' ? new THREE.BoxGeometry(17, 5, 1) : new THREE.BoxGeometry(low ? 7 : 11, low ? 3.5 : 7, 1), this.floodMat);
      head.position.set(x, H + 2, z); head.lookAt(0, 0, FIELD_CZ); P.add(head);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#fffbe0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
      glow.scale.set(low ? 24 : 40, low ? 16 : 26, 1); glow.position.set(x * 0.98, H + 2, FIELD_CZ + (z - FIELD_CZ) * 0.98); P.add(glow);
      this.floods.push({ head, glow });
    }
  }

  buildSight() {
    // sightscreens at both ends
    this.sightMat = new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.8 });
    for (const end of [1, -1]) {
      const z = FIELD_CZ + end * (BOUNDARY_R + 7.5);
      const s = new THREE.Mesh(new THREE.BoxGeometry(13, 6.5, 0.6), this.sightMat);
      s.position.set(0, 3.25, z); s.castShadow = true; this.group.add(s);
    }
  }
  buildScreens() {
    // big screens at both ends, each off to one side so the bowler's arm is never lost in them
    const fm = new THREE.MeshLambertMaterial({ color: '#15181d' }), bm = new THREE.MeshBasicMaterial({ map: this.boardTex, toneMapped: false }), W = this.venue.id === 'green' ? 13 : 26;
    for (const a of [Math.PI * 0.5 - 0.42, -Math.PI * 0.5 - 0.42]) {
      const T = this.tops[Math.round((((a - Math.PI / 2) / STEP) % SECT + SECT) % SECT) % SECT], R = Math.max(T.r + 2, BOUNDARY_R + 22), y = Math.max(T.y + W * 0.25 + (T.roof ? 8 : 1.5), W * 0.25 + 5);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(W, W / 2), bm); board.position.set(Math.cos(a) * R, y, FIELD_CZ + Math.sin(a) * R); board.lookAt(0, 10, FIELD_CZ); this.vg.add(board);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(W + 1.4, W / 2 + 1.4, 0.8), fm); frame.position.copy(board.position); frame.quaternion.copy(board.quaternion); frame.translateZ(-0.45); this.vg.add(frame);
      for (const sx of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(1, y, 1), fm); leg.position.copy(board.position); leg.quaternion.copy(board.quaternion); leg.translateX(sx * W * 0.32); leg.translateZ(-1.2); leg.position.y = y / 2; leg.rotation.x = leg.rotation.z = 0; this.vg.add(leg); }
    }
  }

  // Soft shadows at the players' feet, and the four-way shadows floodlights throw at night
  buildShade() {
    const t = canvasTex(64, 64, (g) => { const k = g.createRadialGradient(32, 32, 2, 32, 32, 31); k.addColorStop(0, 'rgba(0,0,0,1)'); k.addColorStop(0.45, 'rgba(0,0,0,.6)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); });
    const mk = (geo, n, op) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), n); m.frustumCulled = false; m.count = 0; this.group.add(m); return m; };
    this.blobs = mk(new THREE.PlaneGeometry(1.15, 0.95).rotateX(-Math.PI / 2), 24, 0.42);
    this.streaks = mk(new THREE.PlaneGeometry(0.75, 2.6).rotateX(-Math.PI / 2).translate(0, 0, 1.05), 96, 0.3);
    this._m = new THREE.Matrix4();
  }
  groundShadows(lists, wide) {
    let n = 0, k = 0;
    for (const L of lists) for (const h of L) {
      if (!h.root.parent || !h.root.visible || n >= 24) continue; const p = h.root.position;
      this.blobs.setMatrixAt(n++, this._m.makeTranslation(p.x, 0.016, p.z));
      if (this.night) for (let i = 0; i < 4; i++) this.streaks.setMatrixAt(k++, this._m.makeRotationY(Math.PI / 4 + i * Math.PI / 2).setPosition(p.x, 0.014, p.z));
    }
    this.blobs.count = n; this.streaks.count = k; this.blobs.instanceMatrix.needsUpdate = true; if (k) this.streaks.instanceMatrix.needsUpdate = true;
    // while play is around the pitch, spend the whole shadow map there so the players' shadows are sharp
    const s = wide ? 75 : 32, c = this.sun.shadow.camera; if (c.right !== s) { c.left = c.bottom = -s; c.right = c.top = s; c.updateProjectionMatrix(); }
  }
  drawBoard({ l1, l2, l3, big, col }) {
    const g = this.boardCanvas.getContext('2d'); const w = 1024, h = 512;
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#071229'); gr.addColorStop(1, '#0d2350');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = col || '#ffd23f'; g.fillRect(0, 0, w, 12); g.fillRect(0, h - 12, w, 12);
    g.textAlign = 'center'; g.fillStyle = '#fff';
    if (big) {
      g.font = '900 230px Helvetica, Arial'; g.fillStyle = col || '#ffd23f'; g.fillText(big, w / 2, h / 2 + 80);
    } else {
      g.font = 'bold 64px Helvetica, Arial'; g.fillStyle = '#9fc3ff'; g.fillText(l1 || '', w / 2, 110);
      g.font = '900 150px Helvetica, Arial'; g.fillStyle = '#fff'; g.fillText(l2 || '', w / 2, 290);
      
      g.font = 'bold 58px Helvetica, Arial'; g.font = `bold ${Math.min(58, Math.floor(58 * w * 0.9 / Math.max(1, g.measureText(l3 || '').width)))}px Helvetica, Arial`; g.fillStyle = '#ffd23f'; g.fillText(l3 || '', w / 2, 420);
    }
    this.boardTex.needsUpdate = true;
  }

  setMode(time, ball, weather) {
    this.mode = [time, ball, weather];
    const night = time === 'night', dusk = time === 'dusk', over = weather === 'overcast' ? 1 : weather === 'humid' ? 0.35 : 0;
    this.night = night; this.led = ball !== 'red';
    const U = this.skyU;
    U.night.value = night ? 1 : 0; U.over.value = over;
    U.top.value.set(night ? '#040814' : dusk ? '#3a4f8f' : '#2f6fd0');
    U.hor.value.set(night ? '#18263f' : dusk ? '#ffb27a' : '#cfe5ff');
    if (this.venue.haze && !night) { U.hor.value.lerp(new THREE.Color('#e6d9bf'), 0.45); U.top.value.lerp(new THREE.Color('#a9bcc9'), 0.3); }
    U.glow.value.set(dusk ? '#ff9a4d' : '#ffe6b0');
    U.sun.value.set(...(dusk ? [0.75, 0.16, 0.6] : [0.4, 0.6, -0.7])).normalize();
    this.fogCol = night ? '#0b1428' : over > 0.5 ? '#b9c4cf' : dusk ? '#e9b796' : '#c9dcf0';
    this.hemi.intensity = night ? 0.4 : dusk ? 0.75 : 0.9 + over * 0.45;
    this.hemi.groundColor.set(night ? '#1a2a14' : '#3d5a2a');
    this.hemi.color.set(night ? '#c8d6ff' : dusk ? '#ffd9c4' : over > 0.5 ? '#dfe6ee' : '#dcecff');
    this.sun.intensity = night ? 2.0 : dusk ? 2.3 : 2.6 * (1 - over * 0.62);
    this.sun.color.set(night ? '#f4f6ff' : dusk ? '#ffc48a' : over > 0.5 ? '#eef2f7' : '#fff3e0');
    this.sun.position.set(...(night ? [20, 110, -10] : dusk ? [82, 58, 46] : [45, 90, -35]));
    this.fill.intensity = night ? 0.9 : dusk ? 0.45 : 0;
    this.floodMat.emissiveIntensity = night ? 3 : dusk ? 2 : 0.3;
    this.floods.forEach(f => f.glow.material.opacity = night ? 0.9 : dusk ? 0.45 : 0);
    if (this.ringMat) this.ringMat.color.set(night || dusk ? '#fffdf0' : '#aeb6bf');
    this.tempLights.visible = night || dusk; this.land.color.copy(this.landCol).multiplyScalar(night ? 0.3 : 1);
    const lt = night ? 'night' : dusk ? 'dusk' : 'day'; if (this._hz !== lt) { this._hz = lt; paintHorizon(this.hzCanvas.getContext('2d'), 2048, 256, this.venue, lt); this.hzTex.needsUpdate = true; }
    this.sightMat.color.set(ball === 'red' ? '#f2f2f2' : '#0e0e0e');
    this.ropeMat.color.set(ball === 'red' ? '#f6f6f6' : '#ffcc00');
  }

  update(t, dt) {
    this.skyU.time.value = t;
    this.adTex.offset.x = (t * 0.01) % 1;
    this.updateStumps(dt);
    this.updateCrowd(t, dt);
  }
}

