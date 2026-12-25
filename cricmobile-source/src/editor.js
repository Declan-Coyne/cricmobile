// The player editor: a live 3D preview above the look, details and skills of one player. Mixed into UI.
import * as THREE from 'three';
import { Human } from './humans.js';
import { ROLE_NAMES, STYLE_NAMES, styleHand } from './data.js';
import { SKINS, baseLook, lookFor, kitOf, shirtName } from './looks.js';
import * as P from './players.js';

const TONES = ['#f7d3bb', ...[0, 6, 1, 2, 4, 3, 5, 7].map(i => SKINS[i]), '#351e14']; // light to dark
const VIEWS = { face: { y: 1.68, d: 1.35, yaw: 0.3 }, front: { y: 0.78, d: 5.7, yaw: 0.25 }, back: { y: 1.3, d: 2.5, yaw: Math.PI } };
const near = (a, b) => [1, 3, 5].every(i => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) < 9);

// Drawn with the game's own renderer (a second one would cost a phone too much memory), then copied to a small canvas
class Preview {
  constructor(renderer, canvas) {
    this.r = renderer; this.cv = canvas; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(24, 1, 0.1, 20); this.view = 'face'; this.yaw = VIEWS.face.yaw;
    const key = new THREE.DirectionalLight(0xfff3e0, 2.3), rim = new THREE.DirectionalLight(0xbfd4ff, 0.9); key.position.set(1.5, 3, 4); rim.position.set(-3, 2, -2); this.scene.add(new THREE.HemisphereLight(0xe6f0ff, 0x4a5568, 1.5), key, rim);
    let x = null;
    canvas.addEventListener('pointerdown', e => { x = e.clientX; try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* already released */ } });
    canvas.addEventListener('pointermove', e => { if (x == null) return; this.yaw += (e.clientX - x) * 0.012; x = e.clientX; this.queue(); });
    for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, () => { x = null; });
  }
  set(o) { this.o = o; this.dirty = true; this.queue(); }
  look(view) { this.view = view; this.yaw = VIEWS[view].yaw; this.queue(); }
  queue() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); } // many changes in one frame build the player once
  draw() {
    if (this.dead || !this.cv.clientWidth || !this.o) return;
    if (this.dirty) { this.drop(); this.h = new Human(this.o); this.scene.add(this.h.root); this.h.idle(0); this.h.head.rotation.set(0, 0, 0); this.dirty = false; }
    const r = this.r, cv = this.cv, buf = r.domElement, pr = r.getPixelRatio(), k = Math.min(pr, buf.width / cv.clientWidth, buf.height / cv.clientHeight), w = Math.floor(cv.clientWidth * k), H = Math.floor(cv.clientHeight * k);
    if (cv.width !== w || cv.height !== H) { cv.width = w; cv.height = H; }
    const V = VIEWS[this.view], s = this.h.size; this.h.root.rotation.y = this.yaw;
    this.cam.aspect = w / H; this.cam.position.set(0, V.y * s, V.d); this.cam.updateProjectionMatrix();
    const vp = r.getViewport(new THREE.Vector4()), col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha();
    r.setViewport(0, 0, w / pr, H / pr); r.setClearColor('#1c2742', 1); r.render(this.scene, this.cam);
    cv.getContext('2d').drawImage(buf, 0, buf.height - H, w, H, 0, 0, w, H); // same task as the render, so the picture is still there
    r.setViewport(vp); r.setClearColor(col, al);
  }
  drop() { if (this.h) { this.scene.remove(this.h.root); this.h.dispose(); this.h = null; } }
  dispose() { this.dead = true; cancelAnimationFrame(this.raf); this.drop(); }
}

export function installEditor(UI, h) {
  Object.assign(UI.prototype, {
    // opts: back (where to go afterwards), own (a career player: skills are earned, not typed in)
    playerEditor(tid, pid, fmt = 'T20', opts = {}) {
      const t = this.teams[tid], p = pid ? t.players.find(x => x.id === pid) : { id: tid + '_n' + Date.now(), uid: P.newUid(), name: '', num: 0, age: 25, role: 'BAT', bat: 'R', style: '-', bowlHand: 'R', ovr: 70, batSkill: 70, bowlSkill: 10, field: 70, pos: { T20: 0, ODI: 0, TEST: 0 } };
      if (!p) return;
      const d = structuredClone(p); d.look = lookFor(pid ? p : { ...p, name: p.uid }, tid);
      const start = JSON.stringify(d), others = P.teamsWith(this.teams, p.uid).filter(x => x !== t), test = fmt === 'TEST';
      const cv = h('canvas', { 'aria-label': 'Player preview, drag to turn' }), pv = new Preview(this.app.renderer, cv); let tab = 'look', cap = false, every = true;
      const draw = () => pv.set({ ...kitOf(t, { ...d, name: d.name || 'Player' }, test), head: cap ? 'cap' : 'bare', baggy: test });
      const leave = () => { pv.dispose(); (opts.back || (() => this.squadScreen(tid, fmt)))(); };
      const quit = () => JSON.stringify(d) === start ? leave() : this.confirm('Leave without saving your changes?', leave);
      const L = d.look, set = (k, v) => { L[k] = v; draw(); show(); };

      const views = h('div', { class: 'pe-views' }), showViews = () => {
        views.innerHTML = ''; views.append(...[['face', 'Face'], ['front', 'Body'], ['back', 'Back']].map(([k, l]) => h('button', { class: 'chip ' + (pv.view === k ? 'sel' : ''), 'aria-pressed': String(pv.view === k), onclick: () => look(k) }, l)),
          L.hs === 5 ? '' : h('button', { class: 'chip ' + (cap ? 'sel' : ''), 'aria-pressed': String(cap), onclick: () => { cap = !cap; draw(); showViews(); } }, 'Cap'));
      };
      const look = v => { if (pv.view !== v) { pv.look(v); showViews(); } };

      // ---- controls
      const swatch = (c, label, on, fn) => h('button', { class: 'sw-c' + (on ? ' sel' : ''), style: `background:${c}`, 'aria-label': label, 'aria-pressed': String(on), onclick: fn });
      const slider = (o, k, label, lo, hi, step, fmtV, cb) => { const b = h('b', {}, fmtV(o[k])); return h('label', { class: 'sl' }, h('span', {}, label), h('input', { type: 'range', min: lo, max: hi, step, value: o[k], oninput: e => { o[k] = +e.target.value; b.textContent = fmtV(o[k]); cb && cb(); } }), b); };
      const select = (label, list, cur, fn) => h('label', { class: 'fld' }, h('span', {}, label), h('select', { onchange: e => fn(e.target.value) }, list.map(([v, l]) => h('option', { value: v, ...(String(v) === String(cur) ? { selected: '' } : {}) }, l))));
      const text = (label, val, fn, at = {}) => h('label', { class: 'fld' }, h('span', {}, label), h('input', { type: 'text', autocomplete: 'off', autocorrect: 'off', value: val, oninput: e => fn(e.target), ...at }));
      const whole = (e, hi) => Math.max(0, Math.min(hi, parseInt(e.value, 10) || 0));

      const lookTab = () => {
        const tone = TONES.find(c => near(c, L.skin)), hue = Object.entries(P.HAIR_COLOURS).find(([, c]) => near(c, L.hair));
        return [
          this.sect('Skin', h('div', { class: 'sws' }, tone ? null : swatch(L.skin, 'Current skin tone', true, () => { }), TONES.map((c, i) => swatch(c, `Skin tone ${i + 1} of ${TONES.length}`, c === tone, () => set('skin', c))))),
          this.sect('Hair', this.chipRow(P.HAIR_STYLES.map((l, i) => [i, l]), L.hs, v => { look('face'); set('hs', v); showViews(); })),
          this.sect('Hair and beard colour', h('div', { class: 'sws' }, Object.entries(P.HAIR_COLOURS).map(([l, c]) => swatch(c, l, !!hue && c === hue[1], () => set('hair', c))),
            h('label', { class: 'sw-c any' + (hue ? '' : ' sel'), style: hue ? '' : `background:${L.hair}`, 'aria-label': 'Any colour' }, h('input', { type: 'color', value: L.hair, oninput: e => { L.hair = e.target.value; draw(); }, onchange: () => show() })))),
          this.sect('Facial hair', this.chipRow(P.BEARDS.map((l, i) => [i, l]), L.beard, v => { look('face'); set('beard', v); })),
          this.sect('Body', slider(L, 'cm', 'Height', ...P.CM, 1, v => v + ' cm', () => { look('front'); draw(); }), slider(L, 'build', 'Build', ...P.BUILD, 0.01, v => v < 0.97 ? 'Slim' : v <= 1.03 ? 'Average' : 'Strong', () => { look('front'); draw(); })),
          this.sect('Sleeves', this.chipRow([[false, 'Short'], [true, 'Long']], !!L.longSleeve, v => { look('front'); set('longSleeve', v); })),
          h('button', { class: 'btn ghost wide', onclick: () => { Object.assign(L, baseLook(pid ? d : { ...d, name: p.uid }, tid)); draw(); show(); showViews(); } }, 'Reset look'),
        ];
      };
      const infoTab = () => {
        const note = h('p', { class: 'note' }), clash = () => { const x = t.players.find(q => q !== p && q.num === d.num); note.textContent = x ? `${x.name} also wears ${d.num} for ${t.name}.` : ''; }; clash();
        const back = text('Name on shirt', d.shirt || '', e => { d.shirt = e.value.trim(); look('back'); draw(); }, { maxlength: 14, placeholder: shirtName({ name: d.name || 'Player' }) });
        return [
          h('div', { class: 'form' },
            text('Name', d.name, e => { d.name = e.value.trim().replace(/\s+/g, ' '); back.querySelector('input').placeholder = shirtName({ name: d.name || 'Player' }); draw(); }, { maxlength: 40, placeholder: 'First and last name' }), back,
            text('Shirt number', d.num, e => { d.num = whole(e, 999); clash(); look('back'); draw(); }, { inputmode: 'numeric', maxlength: 3 }),
            opts.own ? null : text('Age', d.age, e => { d.age = whole(e, 99); }, { inputmode: 'numeric', maxlength: 2 }),
            opts.own ? null : [select('Role', Object.entries(ROLE_NAMES), d.role, v => { d.role = v; }), select('Batting hand', [['R', 'Right'], ['L', 'Left']], d.bat, v => { d.bat = v; }), select('Bowling style', Object.entries(STYLE_NAMES), d.style, v => { d.style = v; d.bowlHand = styleHand(v); })]),
          note,
          h('div', { class: 'pe-id' }, h('span', {}, 'Player ID'), h('b', {}, p.uid)),
          others.length ? h('p', { class: 'note' }, `Also plays for ${others.map(x => x.name).join(', ')}.`) : null,
          others.length ? h('label', { class: 'fld row' }, h('span', {}, 'Update them in every team'), h('input', { type: 'checkbox', class: 'sw', ...(every ? { checked: '' } : {}), onchange: e => { every = e.target.checked; } })) : null,
          others.length ? h('p', { class: 'note' }, 'Shirt number and batting positions are always kept separate for each team.') : null,
        ];
      };
      const skillTab = () => {
        const sk = (k, l) => slider(d, k, l, 0, 99, 1, String);
        const pos = f => { const who = n => { const x = t.players.find(q => q !== p && q.pos[f] === n); return x ? ` (${x.name})` : ''; }; return select(f === 'TEST' ? 'Test' : f, [[0, 'Not in the XI'], ...Array.from({ length: 11 }, (_, i) => [i + 1, `${i + 1}${who(i + 1)}`])], d.pos[f], v => { d.pos[f] = +v; }); };
        return [this.sect('Ratings', sk('ovr', 'Overall'), sk('batSkill', 'Batting'), sk('bowlSkill', 'Bowling'), sk('field', 'Fielding')),
          this.sect(`Batting position for ${t.name}`, h('div', { class: 'form' }, ['T20', 'ODI', 'TEST'].map(pos)), h('p', { class: 'note' }, 'Taking a position that is filled swaps the two players.'))];
      };

      const body = h('div', { class: 'pe-body' }), tabs = [['look', 'Look'], ['info', 'Details'], ...(opts.own ? [] : [['skill', 'Skills']])];
      const show = () => { body.innerHTML = ''; body.append(this.seg(tabs, tab, v => { tab = v; show(); }), ...(tab === 'look' ? lookTab() : tab === 'info' ? infoTab() : skillTab()).filter(Boolean)); };
      const save = () => {
        if (!d.name) { this.toast('Give the player a name'); tab = 'info'; show(); return; }
        P.applyEdit(this.teams, t, p, d, every); this.app.saveTeams(); this.toast('Saved'); leave();
      };
      const del = () => {
        if (t.players.length <= 11 && t.cat !== 'Custom') { this.toast('A team needs at least 11 players', 2400); return; }
        this.confirm(`Delete ${p.name} from ${t.name}?`, () => { t.players = t.players.filter(x => x !== p); this.app.saveTeams(); leave(); });
      };
      showViews(); show();
      this.screen(h('div', {}, this.header(pid ? 'Edit player' : 'Add player', quit), h('div', { class: 'pe-top' }, cv, views), body,
        h('div', { class: 'bottom-bar' }, pid && !opts.own ? h('button', { class: 'btn danger', onclick: del }, 'Delete') : null, h('button', { class: 'btn gold wide', onclick: save }, 'Save'))));
      draw();
    },
  });
}
