// objtemplate.js = Template.js (mesin Template JSON) + Templatebake.js (atlas, bake, pane Template). Urutan isi sama seperti dulu.
// Template.js - mesin Template JSON: bentuk dasar, penempatan relatif, cut tepi, preset tekstur, validator, prompt AI.
// Port dari Texturer Painter. Murni JS tanpa DOM. Dimuat SEBELUM Templatebake.js.
(function(){
'use strict';
const R = (window.__tm = window.__tm || (function () { const d = {}, c = {}; function req(n) { if (c[n]) return c[n].exports; if (!d[n]) throw new Error('modul tidak ada: ' + n); const m = { exports: {} }; c[n] = m; d[n](m, m.exports, req); return m.exports; } return { d, c, req }; })());
R.d['./pyutil.js']=function(module,exports,require){
'use strict';
const isNum = x => typeof x === 'number' && Number.isFinite(x);
const isInt = x => typeof x === 'number' && Number.isInteger(x);
function pyRound(x) { const f = Math.floor(x), d = x - f; return d < 0.5 ? f : d > 0.5 ? f + 1 : (f % 2 === 0 ? f : f + 1); }
const jround = x => Math.floor(x + 0.5);
function pyRepr(v) {
  if (v === null || v === undefined) return 'None';
  if (v === true) return 'True'; if (v === false) return 'False';
  if (typeof v === 'string') return v.includes("'") && !v.includes('"') ? '"' + v + '"' : "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) + '' : String(v);
  if (Array.isArray(v)) return '[' + v.map(pyRepr).join(', ') + ']';
  if (typeof v === 'object') return '{' + Object.keys(v).map(k => pyRepr(k) + ': ' + pyRepr(v[k])).join(', ') + '}';
  return String(v);
}
module.exports = { isNum, isInt, pyRound, jround, pyRepr };

};
R.d['./difflib.js']=function(module,exports,require){
'use strict';
function matchingBlocks(a, b) {
  const b2j = new Map(); for (let j = 0; j < b.length; j++) { if (!b2j.has(b[j])) b2j.set(b[j], []); b2j.get(b[j]).push(j); }
  const longest = (alo, ahi, blo, bhi) => {
    let besti = alo, bestj = blo, bestsize = 0, j2len = new Map();
    for (let i = alo; i < ahi; i++) {
      const nj = new Map();
      for (const j of (b2j.get(a[i]) || [])) { if (j < blo) continue; if (j >= bhi) break; const k = (j2len.get(j - 1) || 0) + 1; nj.set(j, k); if (k > bestsize) { besti = i - k + 1; bestj = j - k + 1; bestsize = k; } }
      j2len = nj;
    }
    return [besti, bestj, bestsize];
  };
  const queue = [[0, a.length, 0, b.length]], out = [];
  while (queue.length) {
    const [alo, ahi, blo, bhi] = queue.pop(); const [i, j, k] = longest(alo, ahi, blo, bhi);
    if (k) { out.push([i, j, k]); if (alo < i && blo < j) queue.push([alo, i, blo, j]); if (i + k < ahi && j + k < bhi) queue.push([i + k, ahi, j + k, bhi]); }
  }
  return out;
}
function ratio(a, b) { const t = a.length + b.length; if (!t) return 1; return 2 * matchingBlocks(a, b).reduce((s, x) => s + x[2], 0) / t; }
function quickRatio(a, b) {
  const t = a.length + b.length; if (!t) return 1; const cnt = new Map(); for (const c of b) cnt.set(c, (cnt.get(c) || 0) + 1);
  let m = 0; for (const c of a) { const n = cnt.get(c) || 0; cnt.set(c, n - 1); if (n > 0) m++; } return 2 * m / t;
}
function getCloseMatches(word, possibilities, n = 3, cutoff = 0.6) {
  const res = [];
  for (const x of possibilities) {
    const t = x.length + word.length; const rq = t ? 2 * Math.min(x.length, word.length) / t : 1;
    if (rq >= cutoff && quickRatio(x, word) >= cutoff) { const r = ratio(x, word); if (r >= cutoff) res.push([r, x]); }
  }
  res.sort((p, q) => q[0] - p[0] || (q[1] > p[1] ? 1 : q[1] < p[1] ? -1 : 0));
  return res.slice(0, n).map(p => p[1]);
}
module.exports = { getCloseMatches };

};
R.d['./meshbuilder.js']=function(module,exports,require){
// meshbuilder.js - port meshbuilder.py. METER, Z = ATAS, muka depan = -Y, origin = TENGAH DASAR, CCW.
'use strict';
const { pyRound } = require('./pyutil.js');
const { pyRandom } = require('./rng.js');
const EPS = 1e-9;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.sqrt(dot(a, a));
function newell(pts) {
  let nx = 0, ny = 0, nz = 0; const n = pts.length;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
  return [nx, ny, nz];
}
function roleFromNormal(nx, nz) {
  const l = Math.hypot(nx, nz) || 1.0; nz /= l;
  if (nz > 0.95) return 'top'; if (nz < -0.95) return 'bottom'; if (nz < -0.3) return 'bottom'; if (Math.abs(nz) < 0.05) return 'side'; return 'slope';
}
const fmt2 = x => x.toFixed(2);
class Mesh {
  constructor() { this.v = []; this.f = []; this.part = []; this.role = []; }
  copy() { const m = new Mesh(); m.v = this.v.map(p => p.slice()); m.f = this.f.map(f => f.slice()); m.part = this.part.slice(); m.role = this.role.slice(); return m; }
  addVert(p) { this.v.push([+p[0], +p[1], +p[2]]); return this.v.length - 1; }
  addFace(ids, role = '', part = '', hint = null, outOf = null) {
    ids = ids.slice(); const pts = ids.map(i => this.v[i]); const n = newell(pts); let d;
    if (hint) d = dot(n, hint);
    else if (outOf) { const c = [0, 1, 2].map(k => pts.reduce((s, p) => s + p[k], 0) / pts.length); d = dot(n, sub(c, outOf)); } else d = 1;
    if (d < 0) ids.reverse();
    this.f.push(ids); this.part.push(part); this.role.push(role); return this.f.length - 1;
  }
  bbox() { if (!this.v.length) return [[0, 0, 0], [0, 0, 0]]; const lo = [0, 1, 2].map(k => this.v.reduce((m, p) => Math.min(m, p[k]), Infinity)), hi = [0, 1, 2].map(k => this.v.reduce((m, p) => Math.max(m, p[k]), -Infinity)); return [lo, hi]; }
  center() { const [lo, hi] = this.bbox(); return [0, 1, 2].map(k => (lo[k] + hi[k]) / 2); }
  // bbox untuk penempatan: genteng ('deco') diabaikan supaya dasar atap tetap pas di atas dinding
  placeBBox() {
    if (!this.part.includes('deco')) return this.bbox();
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    this.f.forEach((f, i) => { if (this.part[i] === 'deco') return; for (const vi of f) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], this.v[vi][k]); hi[k] = Math.max(hi[k], this.v[vi][k]); } });
    return lo[0] === Infinity ? this.bbox() : [lo, hi];
  }
  move(x = 0, y = 0, z = 0) { for (const p of this.v) { p[0] += x; p[1] += y; p[2] += z; } return this; }
  flip() { this.f = this.f.map(f => f.slice().reverse()); return this; }
  rotate(deg, axis = 'z', pivot = [0, 0, 0]) {
    const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180);
    for (const p of this.v) {
      let x = p[0] - pivot[0], y = p[1] - pivot[1], z = p[2] - pivot[2];
      if (axis === 'z') [x, y] = [x * c - y * s, x * s + y * c]; else if (axis === 'x') [y, z] = [y * c - z * s, y * s + z * c]; else if (axis === 'y') [x, z] = [x * c + z * s, -x * s + z * c]; else throw new Error("axis harus 'x', 'y', atau 'z'");
      p[0] = x + pivot[0]; p[1] = y + pivot[1]; p[2] = z + pivot[2];
    }
    return this;
  }
  addMesh(o) { const off = this.v.length; for (const p of o.v) this.v.push(p.slice()); for (const f of o.f) this.f.push(f.map(i => i + off)); for (const p of o.part) this.part.push(p); for (const r of o.role) this.role.push(r); return this; }
  mirror(axis = 'x', keep = true, at = 0) { const k = { x: 0, y: 1, z: 2 }[axis]; const m = this.copy(); for (const p of m.v) p[k] = 2 * at - p[k]; m.flip(); if (!keep) return m; return this.copy().addMesh(m); }
  array(count, step = [1, 0, 0]) { const out = new Mesh(); const n = Math.max(1, Math.trunc(count)); for (let i = 0; i < n; i++) out.addMesh(this.copy().move(step[0] * i, step[1] * i, step[2] * i)); return out; }
  radial(count, axis = 'z', pivot = [0, 0, 0]) { const out = new Mesh(); const n = Math.max(1, Math.trunc(count)); for (let i = 0; i < n; i++) out.addMesh(this.copy().rotate(360 * i / n, axis, pivot)); return out; }
  submesh(faceIds) {
    const out = new Mesh(), remap = new Map();
    for (const fi of faceIds) { const ids = []; for (const vi of this.f[fi]) { if (!remap.has(vi)) remap.set(vi, out.addVert(this.v[vi])); ids.push(remap.get(vi)); } out.f.push(ids); out.part.push(this.part[fi]); out.role.push(this.role[fi]); }
    return out;
  }
  weld(tol = 1e-6) {
    const keyOf = new Map(), remap = [], nv = [];
    for (const p of this.v) { const key = pyRound(p[0] / tol) + ',' + pyRound(p[1] / tol) + ',' + pyRound(p[2] / tol); if (!keyOf.has(key)) { keyOf.set(key, nv.length); nv.push(p); } remap.push(keyOf.get(key)); }
    const nf = [], npart = [], nrole = [];
    this.f.forEach((f, n) => { const ids = []; for (const i of f) { const j = remap[i]; if (!ids.length || ids[ids.length - 1] !== j) ids.push(j); } if (ids.length > 1 && ids[0] === ids[ids.length - 1]) ids.pop(); if (ids.length >= 3) { nf.push(ids); npart.push(this.part[n]); nrole.push(this.role[n]); } });
    this.v = nv; this.f = nf; this.part = npart; this.role = nrole; return this;
  }
  putOn(other, dx = 0, dy = 0, gap = 0) { const [, ohi] = other.bbox(), [slo, shi] = this.placeBBox(); const oc = other.center(), sc = [0, 1, 2].map(k => (slo[k] + shi[k]) / 2); return this.move(oc[0] - sc[0] + dx, oc[1] - sc[1] + dy, ohi[2] + gap - slo[2]); }
  putBeside(other, side = '+x', gap = 0, offset = [0, 0, 0], ground = true) {
    if (!['+x', '-x', '+y', '-y', '+z', '-z'].includes(side)) throw new Error('side harus salah satu dari +x -x +y -y +z -z');
    const k = 'xyz'.indexOf(side[1]); const [olo, ohi] = other.bbox(), [slo, shi] = this.placeBBox(); const oc = other.center(), sc = [0, 1, 2].map(a => (slo[a] + shi[a]) / 2); const d = [0, 0, 0];
    for (let a = 0; a < 3; a++) { if (a === k) d[a] = side[0] === '+' ? (ohi[a] + gap - slo[a]) : (olo[a] - gap - shi[a]); else if (a === 2 && ground) d[a] = olo[2] - slo[2]; else d[a] = oc[a] - sc[a]; }
    return this.move(d[0] + offset[0], d[1] + offset[1], d[2] + offset[2]);
  }
}
function merge(meshes) { const out = new Mesh(); for (const m of meshes) out.addMesh(m); return out; }
function clipPoly(poly, n, d, keepInside, eps) {
  const out = [], m = poly.length; const ds = poly.map(p => dot(n, p) - d);
  for (let k = 0; k < m; k++) { const a = poly[k], b = poly[(k + 1) % m], da = ds[k], db = ds[(k + 1) % m]; const ina = keepInside ? da <= eps : da >= -eps; if (ina) out.push(a); if ((da > eps && db < -eps) || (da < -eps && db > eps)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); } }
  const ded = []; for (const p of out) if (!ded.length || len(sub(p, ded[ded.length - 1])) > 1e-9) ded.push(p);
  if (ded.length > 1 && len(sub(ded[0], ded[ded.length - 1])) <= 1e-9) ded.pop();
  return ded.length >= 3 ? ded : null;
}
const area = poly => 0.5 * len(newell(poly));
function subtractConvex(poly, nf, planes, keepSame, eps) {
  const out = []; let rem = poly;
  for (const [n, d] of planes) {
    const dist = rem.map(p => dot(n, p) - d);
    if (dist.every(x => Math.abs(x) <= eps)) { if (dot(nf, n) > 0 && keepSame) { out.push(rem); rem = null; break; } continue; }
    if (dist.every(x => x <= eps)) continue;
    if (dist.every(x => x >= -eps)) { out.push(rem); rem = null; break; }
    const o = clipPoly(rem, n, d, false, eps); if (o !== null && area(o) > 1e-8) out.push(o);
    rem = clipPoly(rem, n, d, true, eps); if (rem === null || area(rem) <= 1e-8) { rem = null; break; }
  }
  return out;
}
function unionConvex(meshes, eps = 1e-6) {
  const ms = meshes.filter(m => m.f.length); if (ms.length === 1) return ms[0].copy();
  const solids = ms.map(m => { const faces = [], planes = []; for (const f of m.f) { const pts = f.map(i => m.v[i].slice()); const nv = newell(pts), ln = len(nv); if (ln < 1e-12) { faces.push([pts, null]); continue; } const n = [nv[0] / ln, nv[1] / ln, nv[2] / ln]; faces.push([pts, n]); planes.push([n, dot(n, pts[0])]); } return [m, faces, planes]; });
  const out = new Mesh();
  solids.forEach(([m, faces], i) => { faces.forEach(([pts, nf], fi) => { if (nf === null) return; let pieces = [pts]; for (let j = 0; j < solids.length; j++) { if (j === i) continue; const nxt = []; for (const pc of pieces) nxt.push(...subtractConvex(pc, nf, solids[j][2], i < j, eps)); pieces = nxt; if (!pieces.length) break; } for (const pc of pieces) { const ids = pc.map(p => out.addVert(p)); out.f.push(ids); out.part.push(m.part[fi]); out.role.push(m.role[fi]); } }); });
  return out.weld(1e-6);
}
function extrude(profile, depth, part = '', front = 'front', back = 'back') {
  const pts = profile.map(([x, z]) => [+x, +z]);
  if (pts.length < 3) throw new Error('extrude: profil butuh minimal 3 titik');
  let ar = 0; for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; ar += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; }
  if (Math.abs(ar) < 1e-12) throw new Error('extrude: profil luasnya nol');
  if (ar < 0) pts.reverse();
  const m = new Mesh(), y0 = -depth / 2, y1 = depth / 2;
  const fr = pts.map(([x, z]) => m.addVert([x, y0, z])), bk = pts.map(([x, z]) => m.addVert([x, y1, z]));
  m.addFace(fr, front, part, [0, -1, 0]); m.addFace(bk.slice().reverse(), back, part, [0, 1, 0]);
  const n = pts.length;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; const dx = pts[j][0] - pts[i][0], dz = pts[j][1] - pts[i][1]; if (Math.hypot(dx, dz) < EPS) continue; const nx = dz, nz = -dx; m.addFace([fr[i], fr[j], bk[j], bk[i]], roleFromNormal(nx, nz), part, [nx, 0, nz]); }
  return m;
}
function box(w, d, h, part = '') { if (Math.min(w, d, h) <= 0) throw new Error('box: ukuran harus > 0'); return extrude([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], d, part); }
function cylinder(r, h, seg = 8, rTop = null, rot = 0.5, part = '') {
  if (r <= 0 || h <= 0 || seg < 3) throw new Error('cylinder: r,h > 0 dan seg >= 3');
  rTop = rTop === null ? r : rTop; const m = new Mesh();
  const ang = Array.from({ length: seg }, (_, i) => 2 * Math.PI * (i + rot) / seg);
  const bot = ang.map(a => m.addVert([r * Math.cos(a), r * Math.sin(a), 0])); const outOf = [0, 0, h / 2];
  const role = Math.abs(r - rTop) < 1e-9 ? 'side' : 'slope';
  if (rTop > EPS) { const top = ang.map(a => m.addVert([rTop * Math.cos(a), rTop * Math.sin(a), h])); for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; m.addFace([bot[i], bot[j], top[j], top[i]], role, part, null, outOf); } m.addFace(top, 'top', part, [0, 0, 1]); }
  else { const apex = m.addVert([0, 0, h]); for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; m.addFace([bot[i], bot[j], apex], role, part, null, outOf); } }
  m.addFace(bot, 'bottom', part, [0, 0, -1]); return m;
}
function gable(w, d, h, overhang = 0, ends = 0, ridge = 'y', part = '') {
  if (ridge === 'x') return gable(d, w, h, overhang, ends, 'y', part).rotate(90, 'z');
  const W = w + 2 * overhang, D = d + 2 * ends; return extrude([[-W / 2, 0], [W / 2, 0], [0, h]], D, part, 'gable', 'gable');
}
function hip(w, d, h, part = '') {
  if (w < d) return hip(d, w, h, part).rotate(90, 'z');
  const rl = Math.max(0, w - d), m = new Mesh();
  const b = [[-w / 2, -d / 2, 0], [w / 2, -d / 2, 0], [w / 2, d / 2, 0], [-w / 2, d / 2, 0]].map(p => m.addVert(p)); const oo = [0, 0, h * 0.3];
  m.addFace([b[0], b[3], b[2], b[1]], 'bottom', part, [0, 0, -1]);
  if (rl > EPS) { const r0 = m.addVert([-rl / 2, 0, h]), r1 = m.addVert([rl / 2, 0, h]); m.addFace([b[0], b[1], r1, r0], 'slope', part, null, oo); m.addFace([b[1], b[2], r1], 'slope', part, null, oo); m.addFace([b[2], b[3], r0, r1], 'slope', part, null, oo); m.addFace([b[3], b[0], r0], 'slope', part, null, oo); }
  else { const a = m.addVert([0, 0, h]); for (let i = 0; i < 4; i++) m.addFace([b[i], b[(i + 1) % 4], a], 'slope', part, null, oo); }
  return m;
}
// ---------- genteng 3D: tiap genteng = balok tebal yang menumpuk, plus tutup bubungan ----------
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vmul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vnorm = a => { const l = len(a) || 1; return vmul(a, 1 / l); };
const vmid = (a, b) => vmul(vadd(a, b), 0.5);
// benda tertutup dari dua cincin titik (urutan sama). Arah muka dibetulkan lewat volume bertanda, aman untuk profil cekung.
function addPrism(m, ringA, ringB, roleA, roleB, roleSide) {
  const n = ringA.length, a = ringA.map(p => m.addVert(p)), b = ringB.map(p => m.addVert(p)), faces = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([[a[i], a[j], b[j], b[i]], roleSide]); }
  faces.push([a.slice().reverse(), roleA]); faces.push([b.slice(), roleB]);
  let vol = 0; const o = ringA[0];
  for (const [ids] of faces) { const q = ids.map(i => sub(m.v[i], o)); for (let k = 1; k < q.length - 1; k++) vol += dot(q[0], vcross(q[k], q[k + 1])); }
  for (const [ids, role] of faces) { m.f.push(vol < 0 ? ids.reverse() : ids); m.part.push('deco'); m.role.push(role); }
}
// potong poligon 2D (u,v): simpan sisi fn(p) <= 0 (fn linear)
function clip2(poly, fn) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = fn(a), db = fn(b);
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return out.length < 2 || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-5; });
}
// satu lereng: eave e0 (kiri) -> e1 (kanan) dilihat dari luar, t0/t1 = titik atas di sisi yang sama
function shingleFace(m, e0, e1, t0, t1, edge, o, rnd) {
  const M = vmid(e0, e1), Tm = vmid(t0, t1), S = len(sub(Tm, M));
  const U = vnorm(sub(e1, e0)), V = vnorm(sub(Tm, M)), N = vnorm(vcross(U, V));
  const halfB = len(sub(e1, e0)) / 2, halfT = len(sub(t1, t0)) / 2, kk = (halfT - halfB) / S;
  const [tw, th] = o.size, jit = o.jitter;
  const q = () => Math.floor(rnd.random() * 3) - 1;   // variasi hanya 3 tingkat: ukuran bidang UV sering berulang
  const rows = Math.max(1, Math.round(S / th)), rh = S / rows;
  if (rows * (2 * Math.max(halfB, halfT) / tw) > 2000) throw new Error('shingle: genteng terlalu banyak, perbesar "size"');
  for (let i = 0; i < rows; i++) {
    const base = i === 0 ? -rh * 0.2 : i * rh;
    const span = 2 * (halfB + kk * Math.max(0, i * rh) + edge);
    const cols = Math.max(1, Math.round(span / tw)), cw = span / cols;
    const shift = i % 2 ? cw / 2 : 0, count = i % 2 ? cols + 1 : cols;
    const xs = []; for (let j = 0; j <= count; j++) xs.push(-span / 2 - shift + j * cw + q() * jit * cw * 0.18);
    for (let j = 0; j < count; j++) {
      const L = xs[j] + o.gap / 2, R = xs[j + 1] - o.gap / 2, w = R - L; if (w < 0.04) continue;
      const va = base + q() * jit * rh * 0.16, vb = va + q() * jit * rh * 0.12;
      const top = Math.min(i * rh + rh * o.overlap + (i === 0 ? 0 : q() * jit * rh * 0.08), S);
      const lo = Math.min(va, vb), L_ = top - lo; if (L_ < 0.04) continue;
      const mid = (L + R) / 2; let poly;
      if (o.style === 'runcing') { const p = L_ * 0.3; poly = [[L, va + p], [mid, lo], [R, vb + p], [R, top], [L, top]]; }
      else if (o.style === 'bulat') { const p = Math.min(L_ * 0.35, w / 2); poly = []; for (let k = 0; k <= 4; k++) { const a = Math.PI + Math.PI * k / 4; poly.push([mid + w / 2 * Math.cos(a), lo + p + p * Math.sin(a)]); } poly.push([R, top], [L, top]); }
      else { const c = Math.min(w, L_) * 0.16; poly = [[L, va + c], [L + c, va], [R - c, vb], [R, vb + c], [R, top], [L, top]]; }
      poly = clip2(poly, p => p[0] - (halfB + kk * p[1] + edge));
      poly = clip2(poly, p => -p[0] - (halfB + kk * p[1] + edge));
      if (poly.length < 3) continue;
      let ar = 0; for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length]; ar += a[0] * b[1] - b[0] * a[1]; }
      if (Math.abs(ar) / 2 < 0.004) continue;
      const t = o.thick * (1 + q() * jit * 0.25), lift = t * 0.6;
      const tone = ['tile', 'tile2', 'tile3'][Math.floor(rnd.random() * 3)];
      const at = (p, n) => vadd(vadd(vadd(M, vmul(U, p[0])), vmul(V, p[1])), vmul(N, n));
      const f = p => (p[1] - lo) / L_;   // linear terhadap v, jadi muka atas & bawah tetap rata
      addPrism(m, poly.map(p => at(p, lift + (-0.005 - lift) * f(p))), poly.map(p => at(p, lift + t + (t * 0.35 - lift - t) * f(p))), 'bottom', tone, 'side');
    }
  }
}
// tutup sepanjang garis temu dua lereng (bubungan / jurai). a, b = {n: normal muka, c: titik tengah muka}
function ridgeCap(m, p0, p1, a, b, o, rnd) {
  const total = len(sub(p1, p0)); if (total < 0.05) return;
  const e = vnorm(sub(p1, p0));
  const into = face => { const d = sub(face.c, p0); return vnorm(sub(d, vmul(e, dot(d, e)))); };
  const d1 = into(a), d2 = into(b), n1 = a.n, n2 = b.n, k = Math.max(0.1, 1 + dot(n1, n2));
  const t = o.thick, cw = Math.max(o.size[0] * 0.34, t * 2), nOut = t * 1.9, nIn = t * 0.2, bis = vnorm(vadd(n1, n2));
  const count = Math.max(1, Math.round(total / (o.size[0] * 0.9))), seg = total / count;
  for (let i = 0; i < count; i++) {
    const s = 1 + (Math.floor(rnd.random() * 3) - 1) * o.jitter * 0.12;
    const P = vadd(p0, vmul(e, i * seg)), apex = n => vadd(P, vmul(vadd(n1, n2), n / k));
    const side = (d, nn, n) => vadd(vadd(P, vmul(d, cw * s)), vmul(nn, n));
    const ring = [side(d1, n1, nOut), apex(nOut), side(d2, n2, nOut), side(d2, n2, nIn), apex(nIn), side(d1, n1, nIn)];
    const lift = vmul(bis, t * 0.4), run = vmul(e, seg * (i === count - 1 ? 1 : 1.08));
    addPrism(m, ring.map(p => vadd(p, lift)), ring.map(p => vadd(p, run)), 'side', 'side', 'tile');
  }
}
const faceInfo = pts => ({ n: vnorm(newell(pts)), c: [0, 1, 2].map(k => pts.reduce((s, p) => s + p[k], 0) / pts.length) });
function shingleGable(w, d, h, overhang, ends, ridge, o) {
  if (ridge === 'x') return shingleGable(d, w, h, overhang, ends, 'y', o).rotate(90, 'z');
  const hw = w / 2 + overhang, hd = d / 2 + ends, m = new Mesh(), rnd = pyRandom(o.seed);
  const r0 = [0, -hd, h], r1 = [0, hd, h];
  const right = [[hw, -hd, 0], [hw, hd, 0], r1, r0], left = [[-hw, hd, 0], [-hw, -hd, 0], r0, r1];
  shingleFace(m, right[0], right[1], r0, r1, o.edge, o, rnd);
  shingleFace(m, left[0], left[1], r1, r0, o.edge, o, rnd);
  if (o.cap) { const e = o.edge + 0.02; ridgeCap(m, [0, -hd - e, h], [0, hd + e, h], faceInfo(left), faceInfo(right), o, rnd); }
  return m;
}
function shingleHip(w, d, h, o) {
  if (w < d) return shingleHip(d, w, h, o).rotate(90, 'z');
  const rl = Math.max(0, w - d), m = new Mesh(), rnd = pyRandom(o.seed);
  const b = [[-w / 2, -d / 2, 0], [w / 2, -d / 2, 0], [w / 2, d / 2, 0], [-w / 2, d / 2, 0]];
  const r0 = [-rl / 2, 0, h], r1 = [rl / 2, 0, h];
  // [eave kiri, eave kanan, atas kiri, atas kanan] untuk depan, kanan, belakang, kiri
  const faces = [[b[0], b[1], r0, r1], [b[1], b[2], r1, r1], [b[2], b[3], r1, r0], [b[3], b[0], r0, r0]];
  for (const [e0, e1, t0, t1] of faces) shingleFace(m, e0, e1, t0, t1, 0, o, rnd);
  if (o.cap) {
    const info = faces.map(([e0, e1, t0, t1]) => faceInfo(len(sub(t1, t0)) > EPS ? [e0, e1, t1, t0] : [e0, e1, t0]));
    ridgeCap(m, b[0], r0, info[3], info[0], o, rnd); ridgeCap(m, b[1], r1, info[0], info[1], o, rnd);
    ridgeCap(m, b[2], r1, info[1], info[2], o, rnd); ridgeCap(m, b[3], r0, info[2], info[3], o, rnd);
    if (rl > EPS) ridgeCap(m, r0, r1, info[0], info[2], o, rnd);
  }
  return m;
}
// genteng di setiap tepi profil extrude yang miring menghadap atas dan cukup panjang
function shingleExtrude(profile, depth, o) {
  const pts = profile.map(([x, z]) => [+x, +z]);
  let ar = 0; for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; ar += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; }
  if (ar < 0) pts.reverse();
  const m = new Mesh(), rnd = pyRandom(o.seed), hd = depth / 2, faces = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
    if (L < o.min_edge) continue;
    const up = -dx / L; if (up < 0.3 || up > 0.98) continue;   // komponen Z dari normal luar
    const lo = a[1] <= b[1] ? a : b, hi = lo === a ? b : a;
    let e0 = [lo[0], -hd, lo[1]], e1 = [lo[0], hd, lo[1]], t0 = [hi[0], -hd, hi[1]], t1 = [hi[0], hd, hi[1]];
    if (vcross(sub(e1, e0), sub(t0, e0))[2] < 0) { [e0, e1] = [e1, e0]; [t0, t1] = [t1, t0]; }
    shingleFace(m, e0, e1, t0, t1, o.edge, o, rnd);
    faces.push({ hi, info: faceInfo([e0, e1, t1, t0]) });
  }
  if (!faces.length) throw new Error('shingle: tidak ada tepi miring yang cukup panjang di profil (cek "min_edge")');
  if (o.cap) for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) {
    if (faces[i].hi !== faces[j].hi) continue;
    const [x, z] = faces[i].hi, e = hd + o.edge + 0.02;
    ridgeCap(m, [x, -e, z], [x, e, z], faces[i].info, faces[j].info, o, rnd);
  }
  return m;
}
function stairs(w, d, h, steps, part = '') {
  const n = Math.trunc(steps); if (n < 1) throw new Error('stairs: steps >= 1');
  const pts = [[-d / 2, 0], [d / 2, 0]];
  for (let k = n - 1; k >= 0; k--) { const xs = -d / 2 + d * k / n, xe = -d / 2 + d * (k + 1) / n, hk = h * (k + 1) / n; pts.push([xe, hk]); pts.push([xs, hk]); }
  const clean = []; for (const p of pts) { const l = clean[clean.length - 1]; if (!l || Math.abs(l[0] - p[0]) > EPS || Math.abs(l[1] - p[1]) > EPS) clean.push(p); }
  return extrude(clean, w, part, 'side', 'side').rotate(90, 'z');
}
function dedupe(vals, tol = 1e-6) { const out = []; for (const v of vals.slice().sort((a, b) => a - b)) if (!out.length || v - out[out.length - 1] > tol) out.push(v); return out; }
function wall(w, t, h, openings = [], part = '', tol = 1e-6) {
  if (Math.min(w, t, h) <= 0) throw new Error('wall: w,t,h harus > 0');
  const hw = w / 2, ht = t / 2, ops = [];
  (openings || []).forEach((o, k) => {
    const ow = +o.w, oh = +o.h, cx = +(o.x !== undefined ? o.x : 0), sill = +(o.z !== undefined ? o.z : 0);
    if (ow <= 0 || oh <= 0) throw new Error(`wall: lubang ${k} ukurannya harus > 0`);
    const x0 = cx - ow / 2, x1 = cx + ow / 2, z0 = sill, z1 = sill + oh;
    if (x0 < -hw - tol || x1 > hw + tol || z0 < -tol || z1 > h + tol) throw new Error(`wall: lubang ${k} keluar dari dinding (x ${fmt2(x0)}..${fmt2(x1)} dari -${fmt2(hw)}..${fmt2(hw)}, z ${fmt2(z0)}..${fmt2(z1)} dari 0..${fmt2(h)})`);
    ops.push([Math.max(x0, -hw), Math.min(x1, hw), Math.max(z0, 0), Math.min(z1, h)]);
  });
  for (let a = 0; a < ops.length; a++) for (let b = a + 1; b < ops.length; b++) { const A = ops[a], B = ops[b]; if (A[0] < B[1] - tol && A[1] > B[0] + tol && A[2] < B[3] - tol && A[3] > B[2] + tol) throw new Error(`wall: lubang ${a} dan ${b} bertumpuk`); }
  const xs = dedupe([-hw, hw, ...ops.flatMap(o => [o[0], o[1]])], tol), zs = dedupe([0, h, ...ops.flatMap(o => [o[2], o[3]])], tol);
  const nx = xs.length - 1, nz = zs.length - 1;
  const isHole = (i, j) => { if (i < 0 || j < 0 || i >= nx || j >= nz) return false; const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2; return ops.some(o => o[0] < cx && cx < o[1] && o[2] < cz && cz < o[3]); };
  const m = new Mesh(), cache = new Map();
  const vid = (layer, i, j) => { const key = layer + ',' + i + ',' + j; if (!cache.has(key)) cache.set(key, m.addVert([xs[i], layer === 0 ? -ht : ht, zs[j]])); return cache.get(key); };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    if (isHole(i, j)) continue;
    m.addFace([vid(0, i, j), vid(0, i + 1, j), vid(0, i + 1, j + 1), vid(0, i, j + 1)], 'outer', part, [0, -1, 0]);
    m.addFace([vid(1, i, j), vid(1, i + 1, j), vid(1, i + 1, j + 1), vid(1, i, j + 1)], 'inner', part, [0, 1, 0]);
    if (i === 0 || isHole(i - 1, j)) m.addFace([vid(0, i, j), vid(1, i, j), vid(1, i, j + 1), vid(0, i, j + 1)], i === 0 ? 'side' : 'reveal', part, [-1, 0, 0]);
    if (i === nx - 1 || isHole(i + 1, j)) m.addFace([vid(0, i + 1, j), vid(0, i + 1, j + 1), vid(1, i + 1, j + 1), vid(1, i + 1, j)], i === nx - 1 ? 'side' : 'reveal', part, [1, 0, 0]);
    if (j === 0 || isHole(i, j - 1)) m.addFace([vid(0, i, j), vid(0, i + 1, j), vid(1, i + 1, j), vid(1, i, j)], j === 0 ? 'bottom' : 'reveal', part, [0, 0, -1]);
    if (j === nz - 1 || isHole(i, j + 1)) m.addFace([vid(0, i, j + 1), vid(1, i, j + 1), vid(1, i + 1, j + 1), vid(0, i + 1, j + 1)], j === nz - 1 ? 'top' : 'reveal', part, [0, 0, 1]);
  }
  if (!m.f.length) throw new Error('wall: seluruh dinding terpotong lubang');
  return m;
}
function shell(w, d, h, t = 0.2, openings = null, part = '') {
  const ops = openings || {};
  for (const k of Object.keys(ops)) if (!['front', 'back', 'left', 'right'].includes(k)) throw new Error(`shell: sisi '${k}' tidak dikenal (front, back, left, right)`);
  if (t * 2 >= Math.min(w, d)) throw new Error('shell: tebal dinding terlalu besar');
  const out = new Mesh();
  out.addMesh(wall(w, t, h, ops.front, 'front').move(0, -d / 2 + t / 2, 0));
  out.addMesh(wall(w, t, h, ops.back, 'back').rotate(180).move(0, d / 2 - t / 2, 0));
  out.addMesh(wall(d - 2 * t, t, h, ops.left, 'left').rotate(-90).move(-w / 2 + t / 2, 0, 0));
  out.addMesh(wall(d - 2 * t, t, h, ops.right, 'right').rotate(90).move(w / 2 - t / 2, 0, 0));
  if (part) out.part = out.part.map(p => part + '.' + p);
  return out;
}
function frame(w, h, bar, depth, part = '') { return wall(w + 2 * bar, depth, h + 2 * bar, [{ x: 0, z: bar, w, h }], part); }
class Scene {
  constructor() { this.parts = {}; }
  add(pid, mesh, o = {}) {
    const { yaw = 0, on = null, beside = null, side = '+x', gap = 0, at = [0, 0, 0], dx = 0, dy = 0 } = o;
    if (pid in this.parts) throw new Error(`Scene: part '${pid}' sudah ada`);
    const m = mesh.copy(); if (yaw) m.rotate(yaw, 'z');
    if (on !== null && beside !== null) throw new Error("Scene.add: pilih salah satu, 'on' atau 'beside'");
    if (on !== null) m.putOn(this._get(on), dx, dy, gap); else if (beside !== null) m.putBeside(this._get(beside), side, gap);
    m.move(at[0], at[1], at[2]);
    if (m.f.length) m.part = m.part.map(p => pid + (p ? '.' + p : ''));
    this.parts[pid] = m; return m;
  }
  _get(pid) { if (!(pid in this.parts)) throw new Error(`Scene: part '${pid}' belum ada (urutan penting: tambahkan dulu)`); return this.parts[pid]; }
  combined(weld = false) { const out = merge(Object.values(this.parts)); return weld ? out.weld() : out; }
}
module.exports = { Mesh, merge, unionConvex, extrude, box, cylinder, gable, hip, shingleGable, shingleHip, shingleExtrude, stairs, wall, shell, frame, Scene, newell, EPS };

};
R.d['./cutter.js']=function(module,exports,require){
// cutter.js - port cutter.py
'use strict';
const { pyRandom } = require('./rng.js');
const { isNum, isInt, pyRepr } = require('./pyutil.js');
const EPS = 1e-9, SIDES = ['bottom', 'top', 'left', 'right'];
const SPEC_KEYS = new Set(['pos', 'len', 'auto', 'style', 'curve', 'base', 'n']);
const AUTO_KEYS = new Set(['count', 'len', 'jitter', 'seed']);
const MIN_LEN = 0.05;
const isObj = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const sorted = s => [...s].sort().join(', ');
function ccw(pts) { let a = 0; for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; a += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]; } return a >= 0 ? pts : pts.slice().reverse(); }
const ellipse = t => Math.sqrt(Math.max(0, 1 - t * t));
function shape(style, curve, t) { const a = Math.abs(t), start = { step: 1.0, point: 1.0 - a, round: 1.0 }[style]; return start * (1 - curve) + ellipse(t) * curve; }
function sideCurve(spec, path) {
  if (!isObj(spec)) throw new Error(`${path}: harus objek, mis. {"pos":[..],"len":[..]} atau {"auto":{"count":20}}`);
  let bad = Object.keys(spec).filter(k => !SPEC_KEYS.has(k));
  if (bad.length) throw new Error(`${path}: kunci tidak dikenal '${bad[0]}'. Yang valid: ${sorted(SPEC_KEYS)}`);
  const style = 'style' in spec ? spec.style : 'round';
  if (!['step', 'point', 'round'].includes(style)) throw new Error(`${path}.style: harus step, point, atau round, bukan ${pyRepr(style)}`);
  const curve = 'curve' in spec ? spec.curve : (style === 'round' ? 1.0 : 0.0);
  if (!isNum(curve) || !(curve >= 0 && curve <= 1)) throw new Error(`${path}.curve: harus angka 0..1`);
  const n = 'n' in spec ? spec.n : 8;
  if (!isInt(n) || !(n >= 2 && n <= 24)) throw new Error(`${path}.n: harus bilangan bulat 2..24`);
  let pos, lens;
  if ('auto' in spec) {
    const au = spec.auto;
    if (!isObj(au)) throw new Error(`${path}.auto: harus objek {count, len, jitter, seed}`);
    bad = Object.keys(au).filter(k => !AUTO_KEYS.has(k));
    if (bad.length) throw new Error(`${path}.auto: kunci tidak dikenal '${bad[0]}'. Yang valid: ${sorted(AUTO_KEYS)}`);
    const cnt = 'count' in au ? au.count : 12;
    if (!isInt(cnt) || !(cnt >= 1 && cnt <= 200)) throw new Error(`${path}.auto.count: bilangan bulat 1..200`);
    const lr = 'len' in au ? au.len : [0.5, 1.0];
    if (!(Array.isArray(lr) && lr.length === 2 && lr.every(x => isNum(x) && x >= 0 && x <= 1) && lr[0] <= lr[1])) throw new Error(`${path}.auto.len: harus [min, maks] di 0..1`);
    const jit = 'jitter' in au ? au.jitter : 0.4;
    if (!isNum(jit) || !(jit >= 0 && jit <= 0.9)) throw new Error(`${path}.auto.jitter: angka 0..0.9`);
    const rr = pyRandom(Math.trunc('seed' in au ? au.seed : 1));
    pos = Array.from({ length: cnt }, (_, i) => (i + 0.5 + jit * (rr.random() - 0.5)) / cnt);
    lens = Array.from({ length: cnt }, () => lr[0] + (lr[1] - lr[0]) * rr.random());
  } else {
    pos = spec.pos; lens = spec.len;
    if (!(Array.isArray(pos) && Array.isArray(lens) && pos.length && pos.length === lens.length)) throw new Error(`${path}: butuh 'pos' dan 'len' (daftar sama panjang), atau 'auto'`);
    if (!pos.every(x => isNum(x) && x >= 0 && x <= 1)) throw new Error(`${path}.pos: semua angka harus di 0..1`);
    if (!lens.every(x => isNum(x) && x >= 0 && x <= 1)) throw new Error(`${path}.len: semua angka harus di 0..1`);
    for (let i = 0; i < pos.length - 1; i++) if (pos[i] >= pos[i + 1]) throw new Error(`${path}.pos: harus naik berurutan (tidak boleh sama)`);
  }
  lens = lens.map(x => Math.max(MIN_LEN, x));
  let base = 'base' in spec ? spec.base : null;
  if (base === null) base = Math.max(MIN_LEN, 0.6 * Math.min(...lens));
  else if (!isNum(base) || !(base >= 0 && base <= 1)) throw new Error(`${path}.base: angka 0..1`);
  base = Math.max(MIN_LEN, base);
  const edges = [0.0].concat(pos.slice(0, -1).map((p, i) => (p + pos[i + 1]) / 2), [1.0]);
  let ts;
  if (style === 'step' && curve === 0) ts = [-1.0, 1.0]; else if (style === 'point' && curve === 0) ts = [-1.0, 0.0, 1.0];
  else ts = Array.from({ length: n + 1 }, (_, k) => -1.0 + 2.0 * k / n);
  const out = [];
  lens.forEach((ln, i) => { for (const t of ts) { const L = (style === 'step' && curve === 0) ? ln : base + (ln - base) * shape(style, curve, t); out.push([edges[i] + (t + 1) / 2 * (edges[i + 1] - edges[i]), Math.min(1.0, Math.max(MIN_LEN, L))]); } });
  return out;
}
function walk(pts, i0, i1) { const n = pts.length, out = [pts[i0]]; let i = i0; while (i !== i1) { i = (i + 1) % n; out.push(pts[i]); } return out; }
function interp(chain, x, pick) {
  let cand = [];
  for (let k = 0; k < chain.length - 1; k++) { const [x0, z0] = chain[k], [x1, z1] = chain[k + 1]; const lo = Math.min(x0, x1), hi = Math.max(x0, x1); if (x < lo - EPS || x > hi + EPS) continue; if (hi - lo < EPS) cand.push(z0, z1); else cand.push(z0 + (z1 - z0) * (x - x0) / (x1 - x0)); }
  if (!cand.length) { let b = chain[0]; for (const q of chain) if (Math.abs(q[0] - x) < Math.abs(b[0] - x)) b = q; cand = [b[1]]; }
  return pick(...cand);
}
const argBy = (arr, key, better) => { let b = arr[0]; for (const i of arr) if (better(key(i), key(b))) b = i; return b; };
function cutAxis(pts, lo, hi) {
  const xs = pts.map(p => p[0]), xmin = Math.min(...xs), xmax = Math.max(...xs);
  if (xmax - xmin < EPS) throw new Error('cut: profil terlalu sempit');
  const tol = (xmax - xmin) * 1e-6 + EPS, idx = pts.map((_, i) => i);
  const left = idx.filter(i => pts[i][0] <= xmin + tol), right = idx.filter(i => pts[i][0] >= xmax - tol);
  const iBL = argBy(left, i => pts[i][1], (a, b) => a < b), iTL = argBy(left, i => pts[i][1], (a, b) => a > b);
  const iBR = argBy(right, i => pts[i][1], (a, b) => a < b), iTR = argBy(right, i => pts[i][1], (a, b) => a > b);
  const lower = walk(pts, iBL, iBR); let rightInt = iBR !== iTR ? walk(pts, iBR, iTR).slice(1, -1) : [];
  const upper = walk(pts, iTR, iTL); let leftInt = iTL !== iBL ? walk(pts, iTL, iBL).slice(1, -1) : [];
  const zlo = x => interp(lower, x, Math.min), zup = x => interp(upper, x, Math.max);
  const carve = (samples, up) => samples.map(([p, L]) => { const x = xmin + p * (xmax - xmin), a = zlo(x), b = zup(x), c = (a + b) / 2; return [x, c + L * ((up ? b : a) - c)]; });
  const nl = lo ? carve(lo, false) : lower, nu = hi ? carve(hi, true).reverse() : upper;
  const zloR = nl[nl.length - 1][1], zupR = nu[0][1], zloL = nl[0][1], zupL = nu[nu.length - 1][1];
  rightInt = rightInt.filter(q => zloR + EPS < q[1] && q[1] < zupR - EPS);
  leftInt = leftInt.filter(q => zloL + EPS < q[1] && q[1] < zupL - EPS);
  return nl.concat(rightInt, nu, leftInt);
}
function applyCut(profile, cut, path = 'cut') {
  if (!isObj(cut) || !Object.keys(cut).length) throw new Error(`${path}: harus objek dengan sisi: ${SIDES.join(', ')}`);
  const bad = Object.keys(cut).filter(k => !SIDES.includes(k));
  if (bad.length) throw new Error(`${path}: sisi tidak dikenal '${bad[0]}'. Sisi: ${SIDES.join(', ')}`);
  const horiz = 'bottom' in cut || 'top' in cut, vert = 'left' in cut || 'right' in cut;
  if (horiz && vert) throw new Error(`${path}: pakai bottom/top ATAU left/right dalam satu part, tidak keduanya`);
  const pts = ccw(profile.map(([x, z]) => [+x, +z]));
  const curves = {}; for (const k of Object.keys(cut)) curves[k] = sideCurve(cut[k], `${path}.${k}`);
  let out;
  if (horiz) out = cutAxis(pts, curves.bottom, curves.top);
  else { const tp = ccw(pts.map(([x, z]) => [z, x])); out = ccw(cutAxis(tp, curves.left, curves.right)).map(([a, b]) => [b, a]); }
  return ccw(out);
}
module.exports = { applyCut, sideCurve, SIDES };

};
R.d['./rng.js']=function(module,exports,require){
// rng.js - PRNG identik dengan Python: random.Random (MT19937) dan numpy default_rng (PCG64).
'use strict';
function pyRandom(seed) {
  const N = 624, M = 397, mt = new Uint32Array(N); let mti = N + 1;
  const initGenrand = s => { mt[0] = s >>> 0; for (mti = 1; mti < N; mti++) { const p = mt[mti - 1] ^ (mt[mti - 1] >>> 30); mt[mti] = (Math.imul(1812433253, p) + mti) >>> 0; } };
  const initByArray = key => {
    initGenrand(19650218); let i = 1, j = 0;
    for (let k = Math.max(N, key.length); k; k--) { const p = mt[i - 1] ^ (mt[i - 1] >>> 30); mt[i] = ((mt[i] ^ Math.imul(p, 1664525)) + key[j] + j) >>> 0; i++; j++; if (i >= N) { mt[0] = mt[N - 1]; i = 1; } if (j >= key.length) j = 0; }
    for (let k = N - 1; k; k--) { const p = mt[i - 1] ^ (mt[i - 1] >>> 30); mt[i] = ((mt[i] ^ Math.imul(p, 1566083941)) - i) >>> 0; i++; if (i >= N) { mt[0] = mt[N - 1]; i = 1; } }
    mt[0] = 0x80000000;
  };
  let n = BigInt(Math.trunc(Math.abs(seed))); const key = [];
  if (n === 0n) key.push(0);
  while (n > 0n) { key.push(Number(n & 0xFFFFFFFFn)); n >>= 32n; }
  initByArray(key);
  const genrand = () => {
    if (mti >= N) {
      let kk = 0, y;
      for (; kk < N - M; kk++) { y = (mt[kk] & 0x80000000) | (mt[kk + 1] & 0x7fffffff); mt[kk] = mt[kk + M] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0); }
      for (; kk < N - 1; kk++) { y = (mt[kk] & 0x80000000) | (mt[kk + 1] & 0x7fffffff); mt[kk] = mt[kk + (M - N)] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0); }
      y = (mt[N - 1] & 0x80000000) | (mt[0] & 0x7fffffff); mt[N - 1] = mt[M - 1] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0); mti = 0;
    }
    let y = mt[mti++]; y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >>> 18; return y >>> 0;
  };
  return { random() { const a = genrand() >>> 5, b = genrand() >>> 6; return (a * 67108864 + b) / 9007199254740992; } };
}
const M32 = 0xFFFFFFFFn, M64 = (1n << 64n) - 1n, M128 = (1n << 128n) - 1n;
function seedSequenceState(seed, nWords64) {
  const INIT_A = 0x43b0d7e5n, MULT_A = 0x931e8875n, INIT_B = 0x8b51f9ddn, MULT_B = 0x58f38dedn, MIX_L = 0xca01f9ddn, MIX_R = 0x4973f715n;
  const ent = []; let n = BigInt(seed); if (n === 0n) ent.push(0n);
  while (n > 0n) { ent.push(n & M32); n >>= 32n; }
  const pool = [0n, 0n, 0n, 0n]; let hc = INIT_A;
  const hashmix = v => { v = (v ^ hc) & M32; hc = (hc * MULT_A) & M32; v = (v * hc) & M32; return (v ^ (v >> 16n)) & M32; };
  const mix = (x, y) => { const r = ((MIX_L * x) - (MIX_R * y)) & M32; return (r ^ (r >> 16n)) & M32; };
  for (let i = 0; i < 4; i++) pool[i] = hashmix(i < ent.length ? ent[i] : 0n);
  for (let s = 0; s < 4; s++) for (let d = 0; d < 4; d++) if (s !== d) pool[d] = mix(pool[d], hashmix(pool[s]));
  for (let s = 4; s < ent.length; s++) for (let d = 0; d < 4; d++) pool[d] = mix(pool[d], hashmix(ent[s]));
  let hb = INIT_B; const w32 = [];
  for (let i = 0; i < nWords64 * 2; i++) { let v = pool[i % 4]; v = (v ^ hb) & M32; hb = (hb * MULT_B) & M32; v = (v * hb) & M32; v = (v ^ (v >> 16n)) & M32; w32.push(v); }
  const out = []; for (let i = 0; i < nWords64; i++) out.push(w32[2 * i] | (w32[2 * i + 1] << 32n)); return out;
}
function defaultRng(seed) {
  const st = seedSequenceState(seed, 4), MULT = (0x2360ED051FC65DA4n << 64n) | 0x4385DF649FCCF645n;
  const initstate = (st[0] << 64n) | st[1], initseq = (st[2] << 64n) | st[3];
  const inc = ((initseq << 1n) | 1n) & M128; let state = 0n;
  const step = () => { state = (state * MULT + inc) & M128; };
  step(); state = (state + initstate) & M128; step();
  const next64 = () => { step(); const hi = state >> 64n, lo = state & M64, x = hi ^ lo, rot = state >> 122n; return ((x >> rot) | (x << ((64n - rot) & 63n))) & M64; };
  return { random() { return Number(next64() >> 11n) * (1 / 9007199254740992); } };
}
module.exports = { pyRandom, defaultRng };

};
R.d['./presets.js']=function(module,exports,require){
// presets.js - preset tekstur bernama (digenerate dari presets.py). Ukuran sel dalam METER.
'use strict';
function hexToRgb(h) { h = h.trim().replace(/^#+/, ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255.0); }
const shade = (rgb, f) => rgb.slice(0, 3).map(c => Math.max(0, Math.min(1, c * f)));
const lighten = (rgb, amt) => rgb.slice(0, 3).map(c => Math.max(0, Math.min(1, c + (1 - c) * amt)));
function expandColors(rgbs, vary = 0) { if (rgbs.length === 1 && vary > 0) { const c = rgbs[0]; return [c, shade(c, 1.0 - vary), lighten(c, vary * 0.9)]; } return rgbs.slice(0, 3); }
const PRESETS = {"polos": {"desc": "warna rata tanpa sel (kaca, cat, logam sederhana)", "colors": ["#8c8c8c"], "p": {"rows": 1, "cols": 1, "bevel": 0.0, "brush": "off", "mode": "kolom"}}, "bata": {"desc": "susunan bata, sel 0.5x0.2 m", "colors": ["#b5651d"], "p": {"cell_w": 0.5, "cell_h": 0.2, "gap": 0.03, "bevel": 0.3, "mode": "acak", "irregular": 0.05, "rusak": 0.05, "vary": 0.12, "gap_shade": 0.55, "brush": "halus", "brush_strength": 0.3}}, "batu": {"desc": "batu alam tak beraturan, sel 0.6x0.4 m", "colors": ["#8c8c91"], "p": {"cell_w": 0.6, "cell_h": 0.4, "gap": 0.04, "bevel": 0.5, "mode": "acak", "irregular": 0.35, "rusak": 0.08, "vary": 0.15, "gap_shade": 0.5, "brush": "kasar", "brush_strength": 0.3}}, "genteng": {"desc": "atap genteng, sel 0.3x0.25 m", "colors": ["#a04637"], "p": {"cell_w": 0.3, "cell_h": 0.25, "gap": 0.02, "bevel": 0.45, "mode": "acak", "vary": 0.1, "gap_shade": 0.5, "brush": "halus", "brush_strength": 0.25}}, "jerami": {"desc": "atap/tumpukan jerami berhelai: jumbai menggantung, ujung bergerigi, bayangan antar lapisan", "colors": ["#f1cd62"], "p": {"cell_w": 0.9, "cell_h": 0.6, "gap": 0.0, "bevel": 0.0, "mode": "acak", "vary": 0.05, "stagger": 1, "jerami": 1, "gap_shade": 0.9, "brush": "off"}}, "kayu_lapuk": {"desc": "papan kayu vertikal lapuk, lebar 0.18 m", "colors": ["#6e4628"], "p": {"rows": 1, "cell_w": 0.18, "gap": 0.012, "bevel": 0.15, "mode": "kolom", "vary": 0.1, "rusak": 0.05, "gap_shade": 0.45, "brush": "kasar", "brush_strength": 0.5}}, "papan": {"desc": "papan kayu horizontal, tinggi 0.2 m (lantai, dek)", "colors": ["#a07a4a"], "p": {"cols": 1, "cell_h": 0.2, "gap": 0.012, "bevel": 0.15, "mode": "baris", "vary": 0.1, "gap_shade": 0.5, "brush": "halus", "brush_strength": 0.4}}, "plester": {"desc": "plester/cat dinding dengan bercak halus", "colors": ["#d8c9a8"], "p": {"rows": 1, "cols": 1, "bevel": 0.0, "brush": "halus", "brush_strength": 0.3, "use_bercak": true, "bercak_color": [0.5411764705882353, 0.47843137254901963, 0.35294117647058826], "bercak_cover": 0.3, "bercak_scale": 0.8, "bercak_soft": 0.8, "bercak_opacity": 0.12, "bercak_blend": "multiply"}}, "beton": {"desc": "panel beton, sel 1.2x1.2 m", "colors": ["#9a9a9a"], "p": {"cell_w": 1.2, "cell_h": 1.2, "gap": 0.02, "bevel": 0.0, "mode": "acak", "vary": 0.05, "gap_shade": 0.6, "brush": "halus", "brush_strength": 0.3, "use_bulat": true, "bulat_count": 8, "bulat_size": 0.04, "bulat_opacity": 0.25}}, "ubin": {"desc": "ubin lantai papan catur, sel 0.5x0.5 m", "colors": ["#c8b89a"], "p": {"cell_w": 0.5, "cell_h": 0.5, "gap": 0.02, "bevel": 0.4, "mode": "catur", "vary": 0.12, "gap_shade": 0.6}}, "rumput": {"desc": "rumput bercak dua nada", "colors": ["#6e9650"], "p": {"rows": 1, "cols": 1, "bevel": 0.0, "brush": "kasar", "brush_strength": 0.4, "use_bercak": true, "bercak_color": [0.5607843137254902, 0.7019607843137254, 0.37254901960784315], "bercak_cover": 0.45, "bercak_scale": 0.5, "bercak_soft": 0.8, "bercak_opacity": 0.5, "bercak_blend": "mix"}}, "daun": {"desc": "dedaunan/semak bercak dua nada", "colors": ["#3c823c"], "p": {"rows": 1, "cols": 1, "bevel": 0.0, "brush": "kasar", "brush_strength": 0.35, "use_bercak": true, "bercak_color": [0.37254901960784315, 0.6588235294117647, 0.3137254901960784], "bercak_cover": 0.4, "bercak_scale": 0.35, "bercak_soft": 0.7, "bercak_opacity": 0.5, "bercak_blend": "mix"}}, "pasir": {"desc": "pasir/tanah dengan bercak", "colors": ["#d6c08a"], "p": {"rows": 1, "cols": 1, "bevel": 0.0, "brush": "halus", "brush_strength": 0.3, "use_bercak": true, "bercak_color": [0.6588235294117647, 0.5607843137254902, 0.35294117647058826], "bercak_cover": 0.35, "bercak_scale": 0.6, "bercak_soft": 0.9, "bercak_opacity": 0.2, "bercak_blend": "multiply"}}};
module.exports = { PRESETS, hexToRgb, shade, lighten, expandColors, getPreset: n => (Object.prototype.hasOwnProperty.call(PRESETS, n) ? PRESETS[n] : null), presetNames: () => Object.keys(PRESETS) };

};
R.d['./prompt_tpl.js']=function(module,exports,require){
module.exports = "Kamu menulis TEMPLATE JSON untuk generator mesh low-poly + tekstur. Balas HANYA dengan satu blok JSON valid, tanpa penjelasan.\n\nATURAN DASAR\n- Satuan meter. Sumbu Z = atas. Muka depan benda = -Y. Origin tiap bentuk = tengah dasar.\n- JANGAN menulis koordinat absolut kalau bisa pakai penempatan relatif. Urutan \"parts\" penting: part acuan harus ditulis SEBELUM part yang menempel padanya.\n- Skala acuan (kalau ada bukaan): pintu 1.0 x 2.1, jendela 1.2 x 1.0 dengan ambang z=0.9, tinggi lantai 2.6-3.0, dinding 0.2, kemiringan atap 1.5-2 m untuk lebar 4-6 m.\n- Pakai \"palette\" 5-8 warna yang serasi lalu rujuk dengan \"$nama\". Jaga gaya konsisten: low poly, warna hangat/pastel.\n\nSTRUKTUR\n{\"name\": str, \"palette\": {nama: \"#rrggbb\"}, \"atlas\": {\"ppm\": 32}, \"output\": \"per_part\"|\"single\", \"parts\": [ ... ]}\n\nBENTUK (\"shape\") dan parameternya\n- box: size [w,d,h]\n- cylinder: radius, height, segments (3-48, default 8), radius_top (opsional; 0 = kerucut)\n- cone: radius, height, segments\n- gable (atap pelana): size [w,d,h] = ukuran dinding yang ditutup + tinggi atap; overhang (sirip lereng), ends (sirip ujung), ridge \"x\"|\"y\" (arah bubungan)\n- hip (atap limas; w==d jadi piramida): size [w,d,h]\n  \"shingle\" (opsional: gable, hip, extrude; di extrude genteng dipasang pada tiap tepi miring profil yang panjangnya >= \"min_edge\", default 0.5): genteng 3D tebal yang menumpuk + tutup bubungan. true atau {\"size\":[lebar,tinggi_baris] (default [0.45,0.35]), \"thick\":0.07, \"overlap\":1.35, \"gap\":0.025, \"jitter\":0-1 (default 0.4), \"style\":\"kotak|runcing|bulat\", \"edge\":0.06 (lebih keluar di ujung gable), \"cap\":true, \"seed\":1}. Untuk atap ber-shingle pakai tex \"polos\" (JANGAN preset \"genteng\"); warnai lewat roles: \"tile\",\"tile2\",\"tile3\" = variasi warna muka genteng (kalau kosong pakai \"slope\"), \"slope\" = alas atap di celah genteng, \"side\" = tebal genteng, \"gable\" = segitiga dinding.\n- stairs: size [lebar,panjang,tinggi], steps (naik ke arah +Y)\n- wall: size [lebar,tebal,tinggi], openings [..]\n- shell (bangunan berongga 4 dinding): size [w,d,h], wall (tebal, default 0.2), openings {\"front\":[..],\"back\":[..],\"left\":[..],\"right\":[..]}\n- frame (bingkai pintu/jendela): size [lebar_lubang,tinggi_lubang,tebal], bar (lebar bingkai); origin = tengah bawah lubang\n- extrude: profile [[x,z],...] (>=3 titik, bidang XZ), depth\n- cut (opsional untuk box & extrude): potong tepi jadi helai/jumbai. {\"bottom\": {\"pos\":[0..1,...], \"len\":[0..1,...], \"style\":\"step|point|round\", \"curve\":0-1, \"base\":0-1, \"n\":8}} atau {\"bottom\":{\"auto\":{\"count\":20,\"len\":[0.5,1],\"jitter\":0.4,\"seed\":1}}}. Sisi: bottom, top, left, right (pakai bottom/top ATAU left/right). pos = posisi helai di sisi (0..1), len = panjang dari TENGAH part (1 = penuh sampai tepi, 0 = sampai tengah). Papan harus cukup tebal agar ada yang dipotong.\nBukaan: {\"x\": tengah dari tengah dinding (+ ke kanan dilihat dari LUAR), \"z\": tinggi ambang bawah (0 = pintu), \"w\":, \"h\":}\n\nPENEMPATAN (pilih satu per part; tanpa ketiganya = di origin)\n- \"on\": \"id\"  -> duduk di atas part itu (terpusat). Opsi: \"dx\",\"dy\",\"gap\".\n- \"beside\": \"id\", \"side\": \"+x\"|\"-x\"|\"+y\"|\"-y\" -> di samping, dasar sejajar. Opsi: \"gap\".\n- \"fill\": {\"in\":\"id_shell\",\"side\":\"front\",\"opening\":0} -> pintu/jendela/bingkai pas di bukaan itu (otomatis menghadap keluar).\n- Tambahan untuk semua: \"at\":[x,y,z] (geser SETELAH penempatan), \"yaw\": derajat, \"array\": {\"count\":n,\"step\":[dx,dy,dz]}, \"radial\": {\"count\":n,\"pivot\":[x,y,z]}, \"mirror\": \"x\"|\"y\"|\"z\".\n\nTEKSTUR (\"tex\" per part; \"roles\" untuk menimpa per jenis permukaan)\n- \"tex\": \"nama_preset\" ATAU {\"preset\": nama, \"colors\": [\"$wall\"], ...override}\n- Preset:\n@@PRE@@\n- Override (semua opsional): colors (1-3, kalau cuma 1 variasi otomatis), cell [lebar,tinggi] meter, rows, cols, gap (m), gap_color, mode (\"kolom\",\"baris\",\"catur\",\"acak\"), bevel 0-1, irregular 0-0.9, rusak 0-1 (sel retak), tambal 0-1, brush (\"off\",\"halus\",\"kasar\"), bentuk (siluet kartu transparan: \"bulat\",\"daun\",\"tetes\",\"kelopak\",\"bintang\"; pakai pada box tipis size [w,0.01,h]), brush_strength, seed, vary 0-0.4,\n  bercak {color, cover, scale, soft, opacity, blend}, bulat {color, count, size, soft, opacity}, kotor {color, height, opacity} (noda tepi bawah).\n- \"roles\": {role: tex} dengan role: outer, inner, side, top, bottom, slope, reveal, front, back, gable, tile, tile2, tile3. Contoh: dinding luar bata tapi \"inner\":\"plester\", \"reveal\" (sisi lubang) warna trim.\n- Tanpa \"tex\" = abu polos.\n\nCONTOH LENGKAP (menara pengawas dengan pagar, pohon, dan tumpukan jerami; bentuknya bebas, ini hanya contoh sintaks)\n@@EX@@\n";

};
R.d['./template.js']=function(module,exports,require){
// template.js - port template.py: JSON template -> mesh (meshbuilder) + tekstur per muka (presets/core). JS murni.
'use strict';
const mb = require('./meshbuilder.js');
const core = require('./core.js');
const pr = require('./presets.js');
const cutter = require('./cutter.js');
const { getCloseMatches } = require('./difflib.js');
const { isNum, pyRepr } = require('./pyutil.js');

const ROLES = ['outer', 'inner', 'side', 'top', 'bottom', 'slope', 'reveal', 'front', 'back', 'gable', 'tile', 'tile2', 'tile3'];
const SIDES_XY = ['+x', '-x', '+y', '-y', '+z', '-z'];
const WALL_SIDES = ['front', 'back', 'left', 'right'];
const MAX_DIM = 500.0, MAX_FACES = 60000, MAX_PARTS = 300;
const S = a => new Set(a);
const SHAPE_KEYS = {
  box: S(['size', 'cut']), cylinder: S(['radius', 'height', 'segments', 'radius_top']), cone: S(['radius', 'height', 'segments']),
  gable: S(['size', 'overhang', 'ends', 'ridge', 'shingle']), hip: S(['size', 'shingle']), stairs: S(['size', 'steps']), wall: S(['size', 'openings']),
  shell: S(['size', 'wall', 'openings']), frame: S(['size', 'bar']), extrude: S(['profile', 'depth', 'cut', 'shingle']), union: S(['items']),
};
const COMMON_KEYS = S(['id', 'shape', 'tex', 'roles', 'sway', 'at', 'yaw', 'on', 'beside', 'side', 'gap', 'dx', 'dy', 'fill', 'array', 'radial', 'mirror']);
const TOP_KEYS = S(['name', 'format', 'units', 'palette', 'atlas', 'output', 'parts']);
const TEX_SIMPLE = {
  rows: ['rows', true, 1, 64], cols: ['cols', true, 1, 64], gap: ['gap', false, 0.0, 0.3], bevel: ['bevel', false, 0.0, 1.0],
  bevel_lv: ['bevel_lv', true, 1, 3], irregular: ['irregular', false, 0.0, 0.9], rusak: ['rusak', false, 0.0, 1.0], tambal: ['tambal', false, 0.0, 1.0],
  seed: ['seed', true, 0, 99999], brush_strength: ['brush_strength', false, 0.0, 1.5], vary: [null, false, 0.0, 0.4], stagger: ['stagger', true, 0, 1], jerami: ['jerami', true, 0, 2],
  image_scale: ['base_scale', false, 0.05, 50.0], image_amount: ['base_amount', false, 0.0, 1.0],
};
const TEX_ENUM = { mode: ['mode', ['kolom', 'baris', 'catur', 'acak']], brush: ['brush', ['off', 'halus', 'kasar']], bentuk: ['bentuk', ['off', 'bulat', 'daun', 'tetes', 'kelopak', 'bintang']], image_blend: ['base_blend', ['multiply', 'mix']] };
const TEX_NESTED = {
  bercak: ['use_bercak', 'bercak_', { cover: ['cover', false, 0.0, 1.0], scale: ['scale', false, 0.05, 4.0], soft: ['soft', false, 0.0, 1.0], opacity: ['opacity', false, 0.0, 1.0] }, { blend: ['multiply', 'mix'] }],
  bulat: ['use_bulat', 'bulat_', { count: ['count', true, 0, 60], size: ['size', false, 0.005, 0.3], soft: ['soft', false, 0.0, 1.0], opacity: ['opacity', false, 0.0, 1.0] }, {}],
  kotor: ['use_kotor', 'kotor_', { height: ['height', false, 0.02, 1.0], opacity: ['opacity', false, 0.0, 1.0] }, {}],
};
const TEX_KEYS = S(['name', 'preset', 'colors', 'cell', 'gap_color', 'image', ...Object.keys(TEX_SIMPLE), ...Object.keys(TEX_ENUM), ...Object.keys(TEX_NESTED)]);
const HEXRE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const isObj = o => o !== null && typeof o === 'object' && !Array.isArray(o);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const nz = x => x === undefined ? null : x;
const sortedArr = s => [...s].sort();

class TemplateError extends Error { constructor(errors) { super(errors.join('\n')); this.errors = errors.slice(); this.name = 'TemplateError'; } }

function parseJson(text) {
  if (text !== null && typeof text === 'object') return text;
  let t = String(text).trim();
  const m = /```(?:json|JSON)?\s*([\s\S]*?)```/.exec(t);
  if (m) t = m[1].trim();
  else if (!t.startsWith('{') && t.includes('{') && t.includes('}')) t = t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1);
  try { return JSON.parse(t); }
  catch (e) {
    let pos = -1; const mm = /position (\d+)/.exec(e.message || ''); if (mm) pos = +mm[1];
    let line = 1, col = 1; if (pos >= 0) { for (let i = 0; i < Math.min(pos, t.length); i++) { if (t[i] === '\n') { line++; col = 1; } else col++; } }
    const ctx = (t.split('\n')[line - 1] || '').trim().slice(0, 80);
    throw new TemplateError([`JSON tidak valid: ${String(e.message).replace(/ in JSON at position \d+.*/, '')} (baris ${line}, kolom ${col}) dekat: ${pyRepr(ctx)}`]);
  }
}

class V {
  constructor() { this.errors = []; this.warnings = []; }
  err(path, msg) { this.errors.push(`${path}: ${msg}`); }
  warn(path, msg) { this.warnings.push(`${path}: ${msg}`); }
  keys(path, d, allowed) {
    let ok = true;
    for (const k of Object.keys(d)) if (!allowed.has(k)) {
      const near = getCloseMatches(k, sortedArr(allowed), 1);
      this.err(path, `kunci tidak dikenal '${k}'${near.length ? ` (maksud Anda '${near[0]}'?)` : ''}. Yang valid: ${sortedArr(allowed).join(', ')}`); ok = false;
    }
    return ok;
  }
  num(path, val, lo = null, hi = null, def = null, integer = false) {
    if (val == null) return def;
    if (!isNum(val) || (integer && Math.trunc(val) !== val)) { this.err(path, `harus ${integer ? 'bilangan bulat' : 'angka'}, bukan ${pyRepr(val)}`); return def; }
    if ((lo !== null && val < lo) || (hi !== null && val > hi)) { this.err(path, `${val} di luar rentang ${lo}..${hi}`); return def; }
    return val;
  }
  vec(path, val, n, lo = null, hi = null, positive = false, def = null) {
    if (val == null) return def;
    if (!Array.isArray(val) || val.length !== n) { this.err(path, `harus daftar ${n} angka, mis. ${pyRepr(Array(n).fill(1))}, bukan ${pyRepr(val)}`); return def; }
    const out = [];
    for (let i = 0; i < val.length; i++) {
      const x = val[i];
      if (!isNum(x)) { this.err(`${path}[${i}]`, `harus angka, bukan ${pyRepr(x)}`); return def; }
      if (positive && x <= 0) { this.err(`${path}[${i}]`, `harus > 0, bukan ${x}`); return def; }
      if ((lo !== null && x < lo) || (hi !== null && x > hi)) { this.err(`${path}[${i}]`, `${x} di luar rentang ${lo}..${hi}`); return def; }
      out.push(x);
    }
    return out;
  }
  color(path, val, palette) {
    if (typeof val === 'string' && val.startsWith('$')) {
      const name = val.slice(1);
      if (!has(palette, name)) { const near = getCloseMatches(name, Object.keys(palette), 1); this.err(path, `warna '${val}' tidak ada di palette${near.length ? ` (maksud Anda '$${near[0]}'?)` : ''}. Palette: ${Object.keys(palette).join(', ') || '(kosong)'}`); return null; }
      return palette[name];
    }
    if (typeof val === 'string' && HEXRE.test(val)) return val;
    this.err(path, `warna harus '#rrggbb' atau '$nama_palette', bukan ${pyRepr(val)}`); return null;
  }
}

function resolveTex(v, spec, path, palette, seedBase = 0) {
  if (typeof spec === 'string' && spec[0] === '=') {      // pakai ulang tekstur dari daftar atlas bersama
    const nm = spec.slice(1), got = LIB ? LIB.get(nm) : null;
    if (!got) { const names = LIB ? LIB.names() : [], near = getCloseMatches(nm, names, 1); v.err(path, `tekstur '${spec}' tidak ada di daftar atlas` + (near.length ? ` (maksud Anda '=${near[0]}'?)` : '') + `. Yang ada: ${names.join(', ') || '(kosong)'}`); return null; }
    return got;
  }
  if (spec == null) spec = 'polos';
  if (typeof spec === 'string') spec = { preset: spec };
  if (!isObj(spec)) { v.err(path, `tex harus nama preset atau objek, bukan ${pyRepr(spec)}`); return null; }
  const name = 'preset' in spec ? spec.preset : 'polos';
  const preset = typeof name === 'string' ? pr.getPreset(name) : null;
  if (preset === null) {
    const near = getCloseMatches(String(name), pr.presetNames(), 2);
    v.err(path + '.preset', `preset '${name}' tidak ada` + (near.length ? ` (maksud Anda ${pyRepr(near)}?)` : '') + `. Preset: ${pr.presetNames().join(', ')}`); return null;
  }
  const n0 = v.errors.length;
  v.keys(path, spec, TEX_KEYS);
  let given = null;
  if ('name' in spec) { if (typeof spec.name === 'string' && /^[A-Za-z0-9_\-]{1,32}$/.test(spec.name)) given = spec.name; else v.err(`${path}.name`, 'harus 1-32 karakter huruf/angka/_/-'); }
  const P = core.clone(core.DEFAULTS), pp = Object.assign({}, preset.p);
  let vary = 0.0, gapShade = 0.45;
  if ('vary' in pp) { vary = pp.vary; delete pp.vary; }
  if ('gap_shade' in pp) { gapShade = pp.gap_shade; delete pp.gap_shade; }
  Object.assign(P, core.clone(pp));
  for (const k of Object.keys(TEX_SIMPLE)) {
    if (!(k in spec)) continue;
    const [pk, integer, lo, hi] = TEX_SIMPLE[k];
    const x = v.num(`${path}.${k}`, spec[k], lo, hi, null, integer);
    if (x === null) continue;
    if (k === 'vary') vary = x; else { P[pk] = x; if (k === 'rows') P.cell_h = 0.0; if (k === 'cols') P.cell_w = 0.0; }
  }
  for (const k of Object.keys(TEX_ENUM)) {
    if (!(k in spec)) continue;
    const [pk, allowed] = TEX_ENUM[k];
    if (allowed.includes(spec[k])) P[pk] = spec[k]; else v.err(`${path}.${k}`, `harus salah satu dari ${pyRepr(allowed)}, bukan ${pyRepr(spec[k])}`);
  }
  {   // gambar dasar (dimuat editor dari file yang dipilih): "image" di tex, atau "base" di preset
    const pb = (preset.base && typeof preset.base === 'object') ? preset.base : {};
    const bi = 'image' in spec ? spec.image : pb.image;
    if (bi != null && bi !== false && bi !== '') { if (typeof bi === 'string') P.base_image = bi; else v.err(`${path}.image`, `harus nama file gambar (teks), mis. "kayu01.png", bukan ${pyRepr(bi)}`); }
    if (bi && !('image_scale' in spec) && pb.scale != null) P.base_scale = +pb.scale;
    if (bi && !('image_blend' in spec) && (pb.blend === 'multiply' || pb.blend === 'mix')) P.base_blend = pb.blend;
    if (bi && !('image_amount' in spec) && pb.amount != null) P.base_amount = +pb.amount;
  }
  if ('cell' in spec) { const c = v.vec(`${path}.cell`, spec.cell, 2, 0.0, 200.0); if (c) { P.cell_w = c[0]; P.cell_h = c[1]; } }
  for (const k of Object.keys(TEX_NESTED)) {
    if (!(k in spec)) continue;
    const [flag, prefix, nums, enums] = TEX_NESTED[k], sub = spec[k];
    if (typeof sub === 'boolean') { P[flag] = sub; continue; }
    if (!isObj(sub)) { v.err(`${path}.${k}`, `harus objek atau true/false, bukan ${pyRepr(sub)}`); continue; }
    v.keys(`${path}.${k}`, sub, S([...Object.keys(nums), ...Object.keys(enums), 'color', 'on']));
    P[flag] = 'on' in sub ? !!sub.on && sub.on !== 0 && sub.on !== '' : true;
    if ('color' in sub) { const c = v.color(`${path}.${k}.color`, sub.color, palette); if (c) P[prefix + 'color'] = pr.hexToRgb(c); }
    for (const nk of Object.keys(nums)) if (nk in sub) {
      const [pk, integer, lo, hi] = nums[nk]; const x = v.num(`${path}.${k}.${nk}`, sub[nk], lo, hi, null, integer);
      if (x !== null) P[prefix + pk] = x;
    }
    for (const nk of Object.keys(enums)) if (nk in sub) { if (enums[nk].includes(sub[nk])) P[prefix + nk] = sub[nk]; else v.err(`${path}.${k}.${nk}`, `harus salah satu dari ${pyRepr(enums[nk])}`); }
  }
  let cols = 'colors' in spec ? spec.colors : preset.colors;
  if (typeof cols === 'string') cols = [cols];
  if (!Array.isArray(cols) || !(cols.length >= 1 && cols.length <= 3)) { v.err(`${path}.colors`, `harus daftar 1-3 warna, bukan ${pyRepr(cols)}`); return null; }
  const rgbs = [];
  cols.forEach((c, i) => { const hx = v.color(`${path}.colors[${i}]`, c, palette); if (hx) rgbs.push(pr.hexToRgb(hx)); });
  let gc = null;
  if (spec.gap_color != null) { const hx = v.color(`${path}.gap_color`, spec.gap_color, palette); gc = hx ? pr.hexToRgb(hx) : null; }
  if (v.errors.length > n0 || !rgbs.length) return null;
  const slots = pr.expandColors(rgbs, vary);
  P.ncolors = slots.length;
  for (let i = 0; i < 3; i++) P['c' + (i + 1)] = slots[Math.min(i, slots.length - 1)];
  P.gap_color = gc ? gc : pr.shade(slots[0], gapShade);
  P.seed = Math.trunc(P.seed) + Math.trunc(seedBase);
  P._name = given || (name + '_' + core.hexc(slots[0]).slice(1));
  const unpal = x => (typeof x === 'string' && x[0] === '$' && has(palette, x.slice(1))) ? palette[x.slice(1)] : Array.isArray(x) ? x.map(unpal) : isObj(x) ? Object.fromEntries(Object.entries(x).map(([kk, y]) => [kk, unpal(y)])) : x;
  P._spec = unpal(JSON.parse(JSON.stringify(spec)));   // spec tekstur versi mandiri (tanpa $palette), untuk Save ke Library
  return P;
}
const GK_SKIP = ['ppm', 'max_size', 'pad', '_name', '_spec'];
const groupKey = P => JSON.stringify(P, (k, val) => (GK_SKIP.includes(k) ? undefined : isObj(val) ? Object.keys(val).sort().reduce((o, kk) => (o[kk] = val[kk], o), {}) : val));
let LIB = null;
const setLibrary = l => { LIB = l; };

function parseOpenings(v, path, lst) {
  const out = [];
  if (!Array.isArray(lst)) { v.err(path, `harus daftar bukaan [{"x":..,"z":..,"w":..,"h":..}], bukan ${pyRepr(lst)}`); return out; }
  lst.forEach((o, i) => {
    const p = `${path}[${i}]`;
    if (!isObj(o)) { v.err(p, `harus objek {"x","z","w","h"}, bukan ${pyRepr(o)}`); return; }
    v.keys(p, o, S(['x', 'z', 'w', 'h']));
    const w = v.num(p + '.w', nz(o.w), 0.05, MAX_DIM), h = v.num(p + '.h', nz(o.h), 0.05, MAX_DIM);
    if (o.w == null) v.err(p, "wajib punya 'w' (lebar)");
    if (o.h == null) v.err(p, "wajib punya 'h' (tinggi)");
    const x = v.num(p + '.x', nz(o.x), -MAX_DIM, MAX_DIM, 0.0), z = v.num(p + '.z', nz(o.z), 0.0, MAX_DIM, 0.0);
    if (w !== null && h !== null) out.push({ x, z, w, h });
  });
  return out;
}

// "shingle": true atau {size:[lebar,tinggi baris], thick, overlap, gap, jitter, style, edge, cap, seed}
function parseShingle(v, path, s) {
  if (s == null || s === false) return null;
  const o = { size: [0.45, 0.35], thick: 0.07, overlap: 1.35, gap: 0.025, jitter: 0.4, style: 'kotak', edge: 0.06, cap: true, seed: 1, min_edge: 0.5 };
  if (s === true) return o;
  if (!isObj(s)) { v.err(path, `harus true atau objek, bukan ${pyRepr(s)}`); return null; }
  v.keys(path, s, S(Object.keys(o)));
  o.size = v.vec(path + '.size', nz(s.size), 2, 0.1, 20.0, true, o.size);
  const num = (k, lo, hi, integer = false) => { o[k] = v.num(`${path}.${k}`, nz(s[k]), lo, hi, o[k], integer); };
  num('thick', 0.01, 1.0); num('overlap', 1.0, 2.0); num('gap', 0.0, 0.2); num('jitter', 0.0, 1.0); num('edge', 0.0, 2.0); num('seed', 0, 99999, true); num('min_edge', 0.1, 50.0);
  if (s.style != null) { if (['kotak', 'runcing', 'bulat'].includes(s.style)) o.style = s.style; else v.err(path + '.style', `harus 'kotak', 'runcing', atau 'bulat', bukan ${pyRepr(s.style)}`); }
  if (s.cap != null) o.cap = !!s.cap;
  return o;
}

function makeShape(v, path, p, palette) {
  const s = p.shape, info = { shape: s }, NONE = [null, null];
  try {
    if (s === 'box') {
      const bs = v.vec(path + '.size', nz(p.size), 3, 0.001, MAX_DIM, true);
      if (bs === null) return NONE;
      if (p.cut != null) { const [w_, d_, h_] = bs; const prof = cutter.applyCut([[-w_ / 2, 0], [w_ / 2, 0], [w_ / 2, h_], [-w_ / 2, h_]], p.cut, path + '.cut'); return [mb.extrude(prof, d_), info]; }
      return [mb.box(bs[0], bs[1], bs[2]), info];
    }
    if (s === 'cylinder' || s === 'cone') {
      const r = v.num(path + '.radius', nz(p.radius), 0.001, MAX_DIM), h = v.num(path + '.height', nz(p.height), 0.001, MAX_DIM);
      const seg = v.num(path + '.segments', nz(p.segments), 3, 48, 8, true);
      if (r === null || h === null) { v.err(path, "wajib: 'radius' dan 'height'"); return NONE; }
      const rt = s === 'cone' ? 0.0 : v.num(path + '.radius_top', nz(p.radius_top), 0.0, MAX_DIM);
      return [mb.cylinder(r, h, seg, rt), info];
    }
    if (s === 'gable' || s === 'hip' || s === 'stairs') {
      const size = v.vec(path + '.size', nz(p.size), 3, 0.001, MAX_DIM, true);
      if (size === null) { v.err(path, "wajib: 'size' [w,d,h]"); return NONE; }
      if (s === 'hip') {
        const sh = parseShingle(v, path + '.shingle', p.shingle), m = mb.hip(size[0], size[1], size[2]);
        if (sh) m.addMesh(mb.shingleHip(size[0], size[1], size[2], sh));
        return [m, info];
      }
      if (s === 'stairs') { const n = v.num(path + '.steps', nz(p.steps), 1, 50, 3, true); return [mb.stairs(size[0], size[1], size[2], n), info]; }
      let ridge = 'ridge' in p ? p.ridge : 'y';
      if (ridge !== 'x' && ridge !== 'y') { v.err(path + '.ridge', `harus 'x' atau 'y', bukan ${pyRepr(ridge)}`); ridge = 'y'; }
      const ov = v.num(path + '.overhang', nz(p.overhang), 0.0, 20.0, 0.0), en = v.num(path + '.ends', nz(p.ends), 0.0, 20.0, 0.0);
      const sh = parseShingle(v, path + '.shingle', p.shingle), m = mb.gable(size[0], size[1], size[2], ov, en, ridge);
      if (sh) m.addMesh(mb.shingleGable(size[0], size[1], size[2], ov, en, ridge, sh));
      return [m, info];
    }
    if (s === 'wall') {
      const size = v.vec(path + '.size', nz(p.size), 3, 0.001, MAX_DIM, true);
      const ops = parseOpenings(v, path + '.openings', 'openings' in p ? p.openings : []);
      if (size === null) { v.err(path, "wajib: 'size' [lebar, tebal, tinggi]"); return NONE; }
      Object.assign(info, { openings: { front: ops }, size, t: size[1] });
      return [mb.wall(size[0], size[1], size[2], ops), info];
    }
    if (s === 'shell') {
      const size = v.vec(path + '.size', nz(p.size), 3, 0.001, MAX_DIM, true), t = v.num(path + '.wall', nz(p.wall), 0.02, 5.0, 0.2), ops = {};
      let raw = 'openings' in p ? p.openings : {};
      if (!isObj(raw)) { v.err(path + '.openings', `harus objek {front:[..], back:[..], left:[..], right:[..]}, bukan ${pyRepr(raw)}`); raw = {}; }
      for (const side of Object.keys(raw)) {
        if (!WALL_SIDES.includes(side)) { const near = getCloseMatches(side, WALL_SIDES, 1); v.err(`${path}.openings.${side}`, 'sisi tidak dikenal' + (near.length ? ` (maksud Anda '${near[0]}'?)` : '') + `. Sisi: ${WALL_SIDES.join(', ')}`); continue; }
        ops[side] = parseOpenings(v, `${path}.openings.${side}`, raw[side]);
      }
      if (size === null) { v.err(path, "wajib: 'size' [lebar, kedalaman, tinggi]"); return NONE; }
      Object.assign(info, { openings: ops, size, t });
      return [mb.shell(size[0], size[1], size[2], t, ops), info];
    }
    if (s === 'frame') {
      const size = v.vec(path + '.size', nz(p.size), 3, 0.001, MAX_DIM, true), bar = v.num(path + '.bar', nz(p.bar), 0.01, 2.0, 0.08);
      if (size === null) { v.err(path, "wajib: 'size' [lebar_lubang, tinggi_lubang, tebal]"); return NONE; }
      return [mb.frame(size[0], size[1], bar, size[2]).move(0, 0, -bar), info];
    }
    if (s === 'union') {
      const items = p.items;
      if (!Array.isArray(items) || !(items.length >= 2 && items.length <= 16)) { v.err(path + '.items', 'harus daftar 2-16 bentuk cembung [{shape, size, at, ...}]'); return NONE; }
      const metas = [];
      items.forEach((it, k) => {
        const ip = `${path}.items[${k}]`;
        if (!isObj(it) || !['gable', 'hip', 'box'].includes(it.shape)) { v.err(ip, "tiap item harus objek dengan shape 'gable', 'hip', atau 'box'"); return; }
        v.keys(ip, it, S([...[...SHAPE_KEYS[it.shape]].filter(k => k !== 'shingle'), 'shape', 'at']));
        const sub = {}; for (const kk of Object.keys(it)) if (kk !== 'at') sub[kk] = it[kk];
        const [mm] = makeShape(v, ip, sub, palette);
        const at_ = v.vec(ip + '.at', nz(it.at), 3, -MAX_DIM, MAX_DIM, false, [0.0, 0.0, 0.0]);
        if (mm !== null) { mm.move(at_[0], at_[1], at_[2]); metas.push(mm); }
      });
      if (metas.length < 2) return NONE;
      return [mb.unionConvex(metas), info];
    }
    if (s === 'extrude') {
      let prof = p.profile; const depth = v.num(path + '.depth', nz(p.depth), 0.001, MAX_DIM);
      if (!Array.isArray(prof) || prof.length < 3 || !prof.every(q => Array.isArray(q) && q.length === 2 && q.every(isNum))) { v.err(path + '.profile', 'harus daftar >= 3 titik [x,z], mis. [[0,0],[2,0],[1,1.5]]'); return NONE; }
      if (depth === null) { v.err(path, "wajib: 'depth'"); return NONE; }
      if (p.cut != null) prof = cutter.applyCut(prof, p.cut, path + '.cut');
      const sh = parseShingle(v, path + '.shingle', p.shingle), m = mb.extrude(prof, depth);
      if (sh) m.addMesh(mb.shingleExtrude(prof, depth, sh));
      return [m, info];
    }
  } catch (e) {
    if (e instanceof TypeError) return NONE;
    v.err(path, e.message); return NONE;
  }
  return NONE;
}
function fillAnchor(info, side, idx) {
  const o = info.openings[side] || [], op = o[idx], [W, D] = info.size, t = info.t, ox = op.x, z = op.z;
  if (info.shape === 'wall') return [[ox, 0.0, z], 0.0];
  if (side === 'front') return [[ox, -D / 2 + t / 2, z], 0.0];
  if (side === 'back') return [[-ox, D / 2 - t / 2, z], 180.0];
  if (side === 'left') return [[-W / 2 + t / 2, -ox, z], -90.0];
  return [[W / 2 - t / 2, ox, z], 90.0];
}

function build(data) {
  const v = new V();
  if (typeof data === 'string') data = parseJson(data);
  const res = buildInner(v, data);
  if (v.errors.length) throw new TemplateError(v.errors);
  res.warnings = v.warnings; return res;
}
function buildInner(v, data) {
  if (!isObj(data)) { v.err('(root)', 'JSON harus berupa objek {...} dengan kunci "parts"'); return null; }
  v.keys('(root)', data, TOP_KEYS);
  if (('units' in data ? data.units : 'm') !== 'm') v.err('units', "hanya 'm' (meter) yang didukung");
  let name = 'name' in data ? data.name : 'template';
  if (typeof name !== 'string' || !name.trim() || name.length > 64) { v.err('name', 'harus teks 1-64 karakter'); name = 'template'; }
  const palette = {}, rawPal = 'palette' in data ? data.palette : {};
  if (!isObj(rawPal)) v.err('palette', "harus objek {nama: '#rrggbb'}");
  else for (const k of Object.keys(rawPal)) {
    const c = rawPal[k];
    if (!/^[A-Za-z0-9_]+$/.test(k)) v.err(`palette.${k}`, 'nama palette hanya huruf/angka/underscore');
    else if (!(typeof c === 'string' && HEXRE.test(c))) v.err(`palette.${k}`, `harus '#rrggbb', bukan ${pyRepr(c)}`);
    else palette[k] = c;
  }
  let atlas = 'atlas' in data ? data.atlas : {};
  if (!isObj(atlas)) { v.err('atlas', 'harus objek {ppm, max_size, seed, island_angle}'); atlas = {}; }
  v.keys('atlas', atlas, S(['ppm', 'max_size', 'seed', 'island_angle']));
  const ppm = v.num('atlas.ppm', nz(atlas.ppm), 4, 256, 32, true), maxSize = v.num('atlas.max_size', nz(atlas.max_size), 256, 4096, 2048, true);
  const seedBase = v.num('atlas.seed', nz(atlas.seed), 0, 99999, 0, true), angle = v.num('atlas.island_angle', nz(atlas.island_angle), 1, 90, 15.0);
  let output = 'output' in data ? data.output : 'per_part';
  if (output !== 'per_part' && output !== 'single') { v.err('output', "harus 'per_part' atau 'single'"); output = 'per_part'; }
  const parts = data.parts;
  if (!Array.isArray(parts) || !parts.length) { v.err('parts', 'wajib daftar part yang tidak kosong'); return null; }
  if (parts.length > MAX_PARTS) { v.err('parts', `terlalu banyak part (${parts.length} > ${MAX_PARTS})`); return null; }

  const scene = new mb.Scene(), partTex = {}, infos = {}, failed = new Set(), seen = new Set(), swayMap = {};
  let totalFaces = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]; let path = `parts[${i}]`;
    if (!isObj(p)) { v.err(path, `harus objek, bukan ${pyRepr(p)}`); continue; }
    const pid = nz(p.id);
    if (typeof pid === 'string') path = `parts[${i}](${pid})`;
    if (typeof pid !== 'string' || !/^[A-Za-z0-9_\-]+$/.test(pid)) { v.err(path, "wajib punya 'id' berupa huruf/angka/_/- tanpa spasi atau titik"); continue; }
    if (seen.has(pid)) { v.err(path, `id '${pid}' dobel`); failed.add(pid); continue; }
    seen.add(pid);
    const shape = nz(p.shape);
    if (!has(SHAPE_KEYS, shape)) {
      const near = getCloseMatches(String(shape), Object.keys(SHAPE_KEYS), 1);
      v.err(path + '.shape', `bentuk '${shape}' tidak dikenal` + (near.length ? ` (maksud Anda '${near[0]}'?)` : '') + `. Bentuk: ${Object.keys(SHAPE_KEYS).join(', ')}`);
      failed.add(pid); continue;
    }
    const n0 = v.errors.length;
    v.keys(path, p, S([...COMMON_KEYS, ...SHAPE_KEYS[shape]]));
    let [mesh, info] = makeShape(v, path, p, palette);
    if (mesh !== null) {
      if ('mirror' in p) {
        let mi = p.mirror; if (typeof mi === 'string') mi = { axis: mi };
        if (!isObj(mi) || !['x', 'y', 'z'].includes(mi.axis)) v.err(path + '.mirror', "harus 'x'/'y'/'z' atau {axis, at, keep}");
        else { v.keys(path + '.mirror', mi, S(['axis', 'at', 'keep'])); const at_ = v.num(path + '.mirror.at', nz(mi.at), -MAX_DIM, MAX_DIM, 0.0); mesh = mesh.mirror(mi.axis, 'keep' in mi ? !!mi.keep : true, at_); info.transformed = true; }
      }
      if ('array' in p) {
        const a = p.array;
        if (!isObj(a)) v.err(path + '.array', 'harus {count, step:[dx,dy,dz]}');
        else { v.keys(path + '.array', a, S(['count', 'step'])); const cnt = v.num(path + '.array.count', nz(a.count), 1, 200, null, true), stp = v.vec(path + '.array.step', nz(a.step), 3, -MAX_DIM, MAX_DIM);
          if (cnt === null || stp === null) v.err(path + '.array', "wajib: 'count' dan 'step'"); else { mesh = mesh.array(cnt, stp); info.transformed = true; } }
      }
      if ('radial' in p) {
        const a = p.radial;
        if (!isObj(a)) v.err(path + '.radial', 'harus {count, pivot:[x,y,z]}');
        else { v.keys(path + '.radial', a, S(['count', 'pivot'])); const cnt = v.num(path + '.radial.count', nz(a.count), 2, 64, null, true), pv = v.vec(path + '.radial.pivot', nz(a.pivot), 3, -MAX_DIM, MAX_DIM, false, [0.0, 0.0, 0.0]);
          if (cnt === null) v.err(path + '.radial', "wajib: 'count'"); else { mesh = mesh.radial(cnt, 'z', pv); info.transformed = true; } }
      }
    }
    let swayInfo = null;   // goyang di editor: {amp (m), base (z titik diam), h (jarak sampai goyang penuh), dir 1 = makin ke atas, -1 = makin ke bawah, type 'bend' lentur atau 'swing' ayun}
    if ('sway' in p) {
      const sw = p.sway;
      if (!isObj(sw)) v.err(path + '.sway', 'harus {"amp":0.05,"base":0.4,"h":0.5,"dir":1}');
      else {
        v.keys(path + '.sway', sw, S(['amp', 'base', 'h', 'dir', 'type']));
        const amp = v.num(path + '.sway.amp', nz(sw.amp), 0, 1, null), base = v.num(path + '.sway.base', nz(sw.base), -MAX_DIM, MAX_DIM, 0), h = v.num(path + '.sway.h', nz(sw.h), 0.01, MAX_DIM, null);
        let dir = 1; if (sw.dir != null) { if (sw.dir === 1 || sw.dir === -1) dir = sw.dir; else v.err(path + '.sway.dir', 'harus 1 atau -1'); }
        let type = 'bend'; if (sw.type != null) { if (sw.type === 'bend' || sw.type === 'swing') type = sw.type; else v.err(path + '.sway.type', 'harus "bend" (lentur, default) atau "swing" (ayun dari titik gantung)'); }
        if (amp === null || h === null) v.err(path + '.sway', "wajib: 'amp' dan 'h'"); else swayInfo = { amp, base, h, dir, type };
      }
    }
    const yaw = v.num(path + '.yaw', nz(p.yaw), -3600, 3600, 0.0), at = v.vec(path + '.at', nz(p.at), 3, -MAX_DIM, MAX_DIM, false, [0.0, 0.0, 0.0]);
    const gap = v.num(path + '.gap', nz(p.gap), -MAX_DIM, MAX_DIM, 0.0), dx = v.num(path + '.dx', nz(p.dx), -MAX_DIM, MAX_DIM, 0.0), dy = v.num(path + '.dy', nz(p.dy), -MAX_DIM, MAX_DIM, 0.0);
    const modes = ['on', 'beside', 'fill'].filter(k => k in p);
    if (modes.length > 1) v.err(path, `pilih salah satu dari 'on' / 'beside' / 'fill', bukan ${pyRepr(modes)}`);
    const place = {}; let ref = null;
    if ('on' in p) ref = p.on;
    else if ('beside' in p) { ref = p.beside; const side = 'side' in p ? p.side : '+x'; if (!SIDES_XY.includes(side)) v.err(path + '.side', `harus salah satu dari ${pyRepr(SIDES_XY)}, bukan ${pyRepr(side)}`); place.side = side; }
    if ('side' in p && !('beside' in p)) v.err(path + '.side', "'side' hanya dipakai bersama 'beside'");
    if (ref !== null) {
      if (typeof ref !== 'string') v.err(path, `'on'/'beside' harus id part, bukan ${pyRepr(ref)}`);
      else if (failed.has(ref)) { /* sudah dilaporkan */ }
      else if (!(ref in scene.parts)) {
        const later = parts.some(q => isObj(q) && q.id === ref), where = later ? 'nanti (urutan penting, part acuan harus ditulis SEBELUM part ini)' : 'tidak ada';
        const near = getCloseMatches(ref, Object.keys(scene.parts), 1);
        v.err(path, `acuan '${ref}' ${where}` + (near.length ? `. Maksud Anda '${near[0]}'?` : ''));
      }
    }
    let fillInfo = null;
    if ('fill' in p) {
      const f = p.fill;
      if (!isObj(f)) v.err(path + '.fill', 'harus {"in": id_dinding, "side": "front", "opening": 0}');
      else {
        v.keys(path + '.fill', f, S(['in', 'side', 'opening']));
        const tgt = f.in, side = 'side' in f ? f.side : 'front', oi = v.num(path + '.fill.opening', nz(f.opening), 0, 99, 0, true);
        if (failed.has(tgt)) { /* sudah dilaporkan */ }
        else if (!has(infos, tgt) || !('openings' in infos[tgt])) v.err(path + '.fill.in', `'${tgt}' bukan part 'shell'/'wall' yang sudah ditulis sebelumnya`);
        else if (infos[tgt].transformed) v.err(path + '.fill.in', `'${tgt}' memakai array/mirror/radial, tidak bisa dipakai untuk fill`);
        else if (!WALL_SIDES.includes(side) || oi >= (infos[tgt].openings[side] || []).length) {
          const cnt = {}; for (const s_ of Object.keys(infos[tgt].openings)) cnt[s_] = infos[tgt].openings[s_].length;
          v.err(path + '.fill', `bukaan ${side}[${oi}] tidak ada di '${tgt}'. Bukaan yang ada: ${pyRepr(cnt)}`);
        } else fillInfo = [tgt, side, oi];
      }
    }
    const tex = resolveTex(v, nz(p.tex), path + '.tex', palette, seedBase), roles = {};
    if ('roles' in p) {
      if (!isObj(p.roles)) v.err(path + '.roles', 'harus objek {role: tex}');
      else for (const role of Object.keys(p.roles)) {
        if (!ROLES.includes(role)) { const near = getCloseMatches(role, ROLES, 1); v.err(`${path}.roles.${role}`, 'role tidak dikenal' + (near.length ? ` (maksud Anda '${near[0]}'?)` : '') + `. Role: ${ROLES.join(', ')}`); continue; }
        const rp = resolveTex(v, p.roles[role], `${path}.roles.${role}`, palette, seedBase); if (rp) roles[role] = rp;
      }
    }
    if (v.errors.length > n0 || mesh === null) { failed.add(pid); continue; }
    let placed, local;
    try {
      local = mesh.copy();
      if (fillInfo) {
        const [tgt, side, oi] = fillInfo, tinfo = infos[tgt], [[lx, ly, lz], sideYaw] = fillAnchor(tinfo, side, oi), pyaw = tinfo.yaw;
        const c = Math.cos(pyaw * Math.PI / 180), s_ = Math.sin(pyaw * Math.PI / 180), wx = lx * c - ly * s_, wy = lx * s_ + ly * c, [tx, ty, tz] = tinfo.tr;
        placed = scene.add(pid, mesh, { yaw: yaw + sideYaw + pyaw, at: [wx + tx + at[0], wy + ty + at[1], lz + tz + at[2]] });
      } else placed = scene.add(pid, mesh, { yaw, on: 'on' in p ? ref : null, beside: 'beside' in p ? ref : null, side: place.side || '+x', gap, at, dx, dy });
    } catch (e) { v.err(path, e.message); failed.add(pid); continue; }
    if ('openings' in info) {
      const lm = yaw ? local.copy().rotate(yaw) : local, lol = lm.bbox()[0], lof = placed.bbox()[0];
      info.tr = [0, 1, 2].map(k => lof[k] - lol[k]); info.yaw = yaw;
    }
    infos[pid] = info; partTex[pid] = { default: tex, roles }; if (swayInfo) swayMap[pid] = swayInfo;
    totalFaces += placed.f.length;
    if (totalFaces > MAX_FACES) { v.err('parts', `total muka melebihi ${MAX_FACES}`); return null; }
    const [lo, hi] = placed.bbox();
    if (Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) > 150) v.warn(path, 'ukuran part > 150 m, apakah satuannya sudah meter?');
  }
  if (v.errors.length) return null;
  const res = { name, output, scene, mesh: scene.combined(), part_infos: infos, sway: swayMap };
  const groups = [], index = new Map(), faceGroup = [];
  res.mesh.part.forEach((part, k) => {
    const pt = partTex[part.split('.')[0]], rl = res.mesh.role[k];
    const P = pt.roles[rl] || (rl.startsWith('tile') && (pt.roles.tile || pt.roles.slope)) || pt.default, key = groupKey(P);
    if (!index.has(key)) { index.set(key, groups.length); groups.push(P); }
    faceGroup.push(index.get(key));
  });
  res.groups = groups; res.face_group = faceGroup;
  const base = core.clone(core.DEFAULTS); base.ppm = ppm; base.max_size = maxSize;
  res.base_P = base; res.island_angle = angle; res.warnings = [];
  return res;
}

const EXAMPLE = {
  name: 'menara_pengawas',
  palette: { stone: '#8c8c91', roof: '#a04637', wood: '#6e4628', hay: '#f1cd62', grass: '#6e9650', leaf: '#3c823c', glass: '#96c8e6' },
  atlas: { ppm: 32 },
  parts: [
    { id: 'ground', shape: 'box', size: [14, 12, 0.1], at: [0, 0, -0.1], tex: { preset: 'rumput', colors: ['$grass'] } },
    { id: 'tower', shape: 'shell', size: [3, 3, 5], wall: 0.25, openings: { front: [{ x: 0, z: 0, w: 1.0, h: 2.1 }], back: [{ x: 0, z: 2.5, w: 0.8, h: 1.2 }] }, tex: { preset: 'batu', colors: ['$stone'] }, roles: { inner: 'plester' } },
    { id: 'door', shape: 'box', size: [0.96, 0.06, 2.06], fill: { in: 'tower', side: 'front', opening: 0 }, tex: { preset: 'kayu_lapuk', colors: ['$wood'] } },
    { id: 'roof', shape: 'hip', size: [3.8, 3.8, 1.6], on: 'tower', tex: { preset: 'genteng', colors: ['$roof'] } },
    { id: 'fence', shape: 'box', size: [0.1, 0.1, 0.9], array: { count: 8, step: [0.5, 0, 0] }, at: [-5, 3, 0], tex: { preset: 'kayu_lapuk', colors: ['$wood'] } },
    { id: 'trunk', shape: 'cylinder', radius: 0.18, height: 1.4, segments: 6, at: [5, -2, 0], tex: { preset: 'kayu_lapuk', colors: ['$wood'] } },
    { id: 'crown', shape: 'cone', radius: 1.0, height: 2.0, segments: 6, on: 'trunk', gap: -0.4, tex: { preset: 'daun', colors: ['$leaf'] } },
    { id: 'haystack', shape: 'cylinder', radius: 0.8, height: 1.0, segments: 8, radius_top: 0.5, at: [-3, -3, 0], tex: { preset: 'jerami', colors: ['$hay'] } },
    { id: 'thatch', shape: 'box', size: [2.0, 0.12, 0.8], at: [3, -4, 1.2], tex: { preset: 'jerami', colors: ['$hay'], jerami: 2 }, cut: { bottom: { auto: { count: 14, len: [0.4, 1], jitter: 0.5, seed: 3 }, style: 'point' } } },
  ],
};
function aiPrompt(lib, styleRef) {
  const pre = pr.presetNames().map(n => `  - ${n}: ${pr.PRESETS[n].desc} (warna dasar ${pr.PRESETS[n].colors[0]})`).join('\n');
  let t = require('./prompt_tpl.js').replace('@@PRE@@', () => pre).replace('@@EX@@', () => JSON.stringify(EXAMPLE, null, 1));
  t += '\nTEKSTUR BERSAMA (satu atlas untuk semua model)\n' +
    '- Tiap "tex" yang unik (preset + warna + detail) = satu entri baru di atlas bersama. Makin sedikit tekstur makin ringan, jadi pakai ulang sebanyak mungkin.\n' +
    '- Pakai ulang tekstur yang sudah ada dengan "tex": "=nama" (contoh "tex": "=bata_b5651d"). Berlaku juga di "roles": {"inner": "=plester_d8c9a8"}.\n' +
    '- Kalau perlu tekstur baru, tulis spec lengkap dan beri "name" pendek (huruf/angka/_), mis. {"name":"atap_biru","preset":"genteng","colors":["#3a5f9a"]}.\n' +
    '- Kalau diminta "senada" atau "gaya yang sama", utamakan tekstur dari daftar di bawah dan jangan menambah warna baru tanpa alasan.\n';
  t += lib && lib.length ? 'Tekstur yang sudah ada:\n' + lib.map(l => '- ' + l).join('\n') + '\n' : 'Belum ada tekstur di atlas.\n';
  if (styleRef) t += '\nACUAN GAYA (model yang sudah jadi; pakai tekstur dan palette yang sama):\n' + styleRef + '\n';
  return t;
}
module.exports = { build, parseJson, TemplateError, aiPrompt, setLibrary, EXAMPLE, ROLES };

};
})();

// Templatebake.js - atlas BERSAMA (bank) + UV island + bercak (core/bake/bank), pane "Template" di tab Object, dan tab Object di panel Atlas.
// Butuh Template.js lebih dulu serta global editor (THREE, scene, objs, select, __req).
(function(){
'use strict';
const R = (window.__tm = window.__tm || (function () { const d = {}, c = {}; function req(n) { if (c[n]) return c[n].exports; if (!d[n]) throw new Error('modul tidak ada: ' + n); const m = { exports: {} }; c[n] = m; d[n](m, m.exports, req); return m.exports; } return { d, c, req }; })());
R.d['./core.js']=function(module,exports,require){
// core.js - port core.py: spec tile, bercak (float32 meniru numpy), frame bidang, atlas. JS murni.
'use strict';
const { defaultRng } = require('./rng.js');
const { pyRound, jround } = require('./pyutil.js');
const fr = Math.fround;
let T = null;
const setTexturer = t => { T = t; };
const DEFAULTS = {
  rows: 4, cols: 8, cell_w: 0.0, cell_h: 0.0, gap: 0.02, gap_color: [0.10, 0.07, 0.04],
  mode: 'acak', ncolors: 3, c1: [0.71, 0.40, 0.11], c2: [0.63, 0.32, 0.18], c3: [0.79, 0.48, 0.24],
  bevel: 0.3, bevel_lv: 2, irregular: 0.0, rusak: 0.0, tambal: 0.0, seed: 1, stagger: 0, jerami: 0, bentuk: 'off',
  brush: 'off', brush_strength: 0.6,
  base_image: '', base_scale: 1, base_blend: 'multiply', base_amount: 1,
  use_bercak: false, bercak_color: [0.12, 0.09, 0.06], bercak_cover: 0.25, bercak_scale: 0.6, bercak_soft: 0.5, bercak_opacity: 0.6, bercak_blend: 'multiply',
  use_bulat: false, bulat_color: [0.10, 0.08, 0.06], bulat_count: 12, bulat_size: 0.05, bulat_soft: 0.4, bulat_opacity: 0.6,
  use_kotor: false, kotor_color: [0.08, 0.10, 0.05], kotor_height: 0.3, kotor_opacity: 0.7,
  ppm: 64, max_size: 1024, pad: 2,
};
const clone = o => JSON.parse(JSON.stringify(o));
const hexc = rgb => '#' + rgb.slice(0, 3).map(v => Math.max(0, Math.min(255, pyRound(v * 255))).toString(16).padStart(2, '0')).join('');
function buildTileSpec(P, L, H, ppm, seedOff = 0) {
  const slots = [hexc(P.c1), hexc(P.c2), hexc(P.c3)].slice(0, Math.max(1, Math.trunc(P.ncolors)));
  let rows = Math.trunc(P.rows), cols = Math.trunc(P.cols);
  const cw = +(P.cell_w || 0), ch = +(P.cell_h || 0);
  if (cw > 0) cols = Math.max(1, Math.min(256, Math.trunc(L / cw + 0.5)));
  if (ch > 0) rows = Math.max(1, Math.min(256, Math.trunc(H / ch + 0.5)));
  const spec = { kind: 'surface', size: [L, H], ppm, tiles: { rows, cols, gap: +P.gap, gapColor: hexc(P.gap_color), noise: +P.irregular, seed: Math.trunc(P.seed) + seedOff, mode: P.mode, slots, bevel: +P.bevel, bevelLv: Math.trunc(P.bevel_lv), rusak: +P.rusak, tambal: +P.tambal, stagger: Math.trunc(P.stagger || 0), jerami: Math.trunc(P.jerami || 0) } };
  if (P.bevel_color) spec.tiles.bevelColor = hexc(P.bevel_color);
  if (P.bevel_shade) spec.tiles.bevelShade = hexc(P.bevel_shade);
  if (P.bevel_dark != null) spec.tiles.bevelDark = Math.min(1, Math.max(0, +P.bevel_dark));
  if (P.brush !== 'off') spec.brush = { style: P.brush, strength: +P.brush_strength, scope: 'surface', seed: Math.trunc(P.seed) + seedOff };
  // gambar dasar: ditempel setelah sel (kali / ganti warna sel). Gambar dimuat editor ke window.__tm.images (kunci: nama file huruf kecil).
  const bi = P.base_image && window.__tm && window.__tm.images ? window.__tm.images.get(String(P.base_image).split(/[\\/]/).pop().toLowerCase()) : null;
  if (bi) spec.mask = [{ with: { image: bi, scale: +P.base_scale > 0 ? +P.base_scale : 1, filter: 'linear' }, blend: P.base_blend === 'mix' ? 'mix' : 'multiply', amount: Math.min(1, Math.max(0, P.base_amount == null ? 1 : +P.base_amount)) }];
  return spec;
}
const U32 = x => x >>> 0;
function hash2(ix, iy, seed) {
  const a = U32(ix), b = U32(iy);
  let h = U32(Math.imul(a, 374761393) + Math.imul(b, 668265263) + Number(BigInt.asUintN(32, BigInt(Math.trunc(seed)) * 2246822519n)));
  h = U32(h ^ (h >>> 13)); h = U32(Math.imul(h, 1274126177)); h = U32(h ^ (h >>> 16));
  return fr(fr(h) / 4294967296);
}
function npFbm(x, y, seed, octaves = 3) {
  let tot = 0, amp = 1.0, norm = 0.0;
  for (let o = 0; o < octaves; o++) {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = fr(x - x0), fy = fr(y - y0);
    const sx = fr(fr(fx * fx) * fr(3 - fr(2 * fx))), sy = fr(fr(fy * fy) * fr(3 - fr(2 * fy)));
    const s = seed + o * 101;
    const a = hash2(x0, y0, s), b = hash2(fr(x0 + 1), y0, s), c = hash2(x0, fr(y0 + 1), s), d = hash2(fr(x0 + 1), fr(y0 + 1), s);
    const top = fr(a + fr(fr(b - a) * sx)), bot = fr(c + fr(fr(d - c) * sx));
    const v = fr(fr(top * fr(1 - sy)) + fr(bot * sy));
    tot = fr(tot + fr(amp * v)); norm += amp;
    x = fr(x * 2.0); y = fr(y * 2.0); amp *= 0.5;
  }
  return fr(tot / fr(norm));
}
const smooth32 = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return fr(fr(t * t) * fr(3 - fr(2 * t))); };
function quantile32(vals, q) {
  const s = Float32Array.from(vals).sort(); const n = s.length;
  const idx = (n - 1) * q, lo = Math.floor(idx), hi = Math.min(lo + 1, n - 1), g = idx - lo;
  const a = s[lo], b = s[hi], diff = fr(b - a);
  const r = g >= 0.5 ? b - diff * (1 - g) : a + diff * g;
  return fr(r);
}
function blend(rgb, m, color, mode, n) {
  const col = color.slice(0, 3).map(c => fr(fr(c) * 255.0));
  for (let i = 0; i < n; i++) {
    const mm = m[i], om = fr(1 - mm);
    for (let k = 0; k < 3; k++) {
      const r = rgb[i * 3 + k];
      rgb[i * 3 + k] = mode === 'multiply' ? fr(fr(r * om) + fr(fr(r * fr(col[k] / 255.0)) * mm)) : fr(fr(r * om) + fr(col[k] * mm));
    }
  }
}
function applyStains(arr, P, L, H, seed, w, h) {
  if (!(P.use_bercak || P.use_bulat || P.use_kotor)) return arr;
  const ppx = w / L, ppy = h / H, n = w * h, f_ppx = fr(ppx), f_ppy = fr(ppy);
  const X = new Float32Array(w), Y = new Float32Array(h);
  for (let i = 0; i < w; i++) X[i] = fr(fr(fr(i) + 0.5) / f_ppx);
  for (let j = 0; j < h; j++) Y[j] = fr(fr(fr(h - j) - 0.5) / f_ppy);
  const rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { rgb[i * 3] = arr[i * 4]; rgb[i * 3 + 1] = arr[i * 4 + 1]; rgb[i * 3 + 2] = arr[i * 4 + 2]; }
  if (P.use_bercak && P.bercak_cover > 0) {
    const sc = fr(Math.max(0.02, +P.bercak_scale)), f = new Float32Array(n);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) f[j * w + i] = npFbm(fr(X[i] / sc), fr(Y[j] / sc), seed + 11, 3);
    const cov = +P.bercak_cover, thr = cov >= 1 ? -1.0 : quantile32(f, 1 - cov);
    const wd = 0.01 + 0.10 * +P.bercak_soft, fthr = fr(thr), fwd = fr(2 * wd), fwd1 = fr(wd), op = fr(+P.bercak_opacity);
    const m = new Float32Array(n);
    for (let i = 0; i < n; i++) m[i] = fr(smooth32(fr(fr(fr(f[i] - fthr) + fwd1) / fwd)) * op);
    blend(rgb, m, P.bercak_color, P.bercak_blend, n);
  }
  if (P.use_bulat && P.bulat_count > 0) {
    const rng = defaultRng(Math.trunc(seed) + 7), u = Math.min(L, H), rmax = Math.max(1e-3, +P.bulat_size * u), m = new Float32Array(n);
    for (let q = 0; q < Math.trunc(P.bulat_count); q++) {
      const r = rmax * (0.35 + 0.65 * Math.pow(rng.random(), 1.5));
      const cx = rng.random() * L, cy = rng.random() * H;
      for (let lobe = 0; lobe < 3; lobe++) {
        let ox, oy, rr;
        if (lobe) { const ang = rng.random() * 6.2832, dd = r * 0.55 * Math.sqrt(rng.random()); ox = cx + Math.cos(ang) * dd; oy = cy + Math.sin(ang) * dd; rr = r * (0.5 + 0.5 * rng.random()); }
        else { ox = cx; oy = cy; rr = r; }
        const soft = Math.max(1e-4, rr * +P.bulat_soft), ext = rr + soft;
        const x0 = Math.max(0, Math.trunc((ox - ext) * ppx)), x1 = Math.min(w, Math.trunc((ox + ext) * ppx) + 2);
        const y0 = Math.max(0, Math.trunc(h - (oy + ext) * ppy) - 1), y1 = Math.min(h, Math.trunc(h - (oy - ext) * ppy) + 2);
        if (x1 <= x0 || y1 <= y0) continue;
        const fox = fr(ox), foy = fr(oy), frr = fr(rr), fsoft = fr(soft);
        for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
          const d = fr(Math.hypot(fr(X[i] - fox), fr(Y[j] - foy)));
          const fo = fr(1 - smooth32(fr(fr(d - frr) / fsoft)));
          if (fo > m[j * w + i]) m[j * w + i] = fo;
        }
      }
    }
    const op = fr(+P.bulat_opacity); for (let i = 0; i < n; i++) m[i] = fr(m[i] * op);
    blend(rgb, m, P.bulat_color, 'multiply', n);
  }
  if (P.use_kotor) {
    const fH = fr(H), kh = fr(Math.max(0.02, +P.kotor_height)), m = new Float32Array(n), op = fr(+P.kotor_opacity);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      let base = fr(1 - fr(fr(Y[j] / fH) / kh)); base = base < 0 ? 0 : base > 1 ? 1 : base;
      const rag = npFbm(fr(X[i] / fr(0.3)), fr(Y[j] / fr(0.3)), seed + 23, 3);
      const bp = fr(Math.pow(base, fr(0.8)));
      let v = fr(bp + fr(fr(fr(rag - 0.5) * 0.5) * base)); v = v < 0 ? 0 : v > 1 ? 1 : v;
      m[j * w + i] = fr(v * op);
    }
    blend(rgb, m, P.kotor_color, 'multiply', n);
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = fr(rgb[i * 3 + k] + 0.5); arr[i * 4 + k] = v < 0 ? 0 : v > 255 ? 255 : Math.trunc(v); }
  return arr;
}
// bentuk kartu: potong alpha tekstur jadi siluet (bulat/daun/tetes/kelopak/bintang). Dihitung dari posisi piksel di bidang, bukan dari geometri.
// u = 0..1 kiri-kanan, v = 0..1 bawah-atas. Alpha 0/255 saja (material pakai alphaTest 0.5).
const BENTUK = ['off', 'bulat', 'daun', 'tetes', 'kelopak', 'bintang'];
function inBentuk(b, u, v) {
  const x = 2 * u - 1, y = 2 * v - 1;
  if (b === 'bulat') return x * x + y * y <= 1;
  if (b === 'daun') return Math.abs(x) <= Math.cos(Math.PI / 2 * Math.abs(y)) * 0.98;
  if (b === 'tetes') { const t = v; return t > 0 && t < 1 && Math.abs(x) <= Math.sin(Math.PI * Math.pow(t, 0.7)) * 0.98; }
  if (b === 'kelopak') { const t = v; return t >= 0 && t < 1 && Math.abs(x) <= (0.12 + 0.88 * Math.sin(Math.PI * Math.pow(t, 0.62))); }
  if (b === 'bintang') { const r = Math.hypot(x, y), a = Math.atan2(y, x); return r <= 0.6 + 0.4 * Math.abs(Math.cos(4 * a)); }
  return true;
}
const hasBentuk = P => !!P.bentuk && P.bentuk !== 'off';
function applyBentuk(arr, w, h, P) {
  if (!hasBentuk(P)) return;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) arr[(j * w + i) * 4 + 3] = inBentuk(P.bentuk, (i + 0.5) / w, 1 - (j + 0.5) / h) ? 255 : 0;
}
const isAlphaTex = P => Math.trunc(P.jerami || 0) === 2 || hasBentuk(P);
const nrm = v => { const l = Math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2); return l > 1e-12 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 1]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function newell(pts) { let nx = 0, ny = 0, nz = 0; const n = pts.length; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); } return [nx, ny, nz]; }
function makeFrame(nsum, pts) {
  const n = nrm(nsum); const t = Math.abs(n[2]) > 0.9995 ? [1, 0, 0] : nrm(cross([0, 0, 1], n)); const b = cross(n, t);
  let smin = Infinity, smax = -Infinity, rmin = Infinity, rmax = -Infinity;
  for (const p of pts) { const s = dot(p, t), r = dot(p, b); if (s < smin) smin = s; if (s > smax) smax = s; if (r < rmin) rmin = r; if (r > rmax) rmax = r; }
  return { n, t, b, smin, rmin, L: Math.max(smax - smin, 0.01), H: Math.max(rmax - rmin, 0.01) };
}
const frameUV = (f, p) => [(dot(p, f.t) - f.smin) / f.L, (dot(p, f.b) - f.rmin) / f.H];
function planAtlas(sizes, ppm, maxSize, pad) { return window.Atlas.packShelf(sizes, { ppm, maxSize, pad }); }
function isSolid(P) { return Math.trunc(P.rows) === 1 && Math.trunc(P.cols) === 1 && !+(P.cell_w || 0) && !+(P.cell_h || 0) && +P.bevel === 0 && P.brush === 'off' && +P.rusak === 0 && !P.base_image; }
function buildAtlas(P, islands, progress) {
  const pad = Math.trunc(P.pad);
  const { ppm, rects, AW, AH } = planAtlas(islands.map(i => [i.L, i.H]), +P.ppm, Math.trunc(P.max_size), pad);
  const gc = P.gap_color.slice(0, 3).map(v => pyRound(v * 255)).concat([255]);
  const items = rects.map(r => ({ x: r[0], y: r[1], ow: r[2], oh: r[3], w: r[4], h: r[5] }));
  // penyusunan dan penyalinan piksel (termasuk tepi pad) ada di atlas.js: Atlas.compose
  const out = window.Atlas.compose(items, AW, AH, { variants: 1, pad, fit: 'clamp', bg: gc, Type: Uint8ClampedArray,
    onItem: k => { if (progress) progress((k + 1) / islands.length); } }, (it, v, k) => {
    const isl = islands[k], r = rects[k], Pi = isl.P ? Object.assign({}, P, isl.P) : P;
    let arr, w, h;
    if (isSolid(Pi)) { w = r[4]; h = r[5]; arr = new Uint8ClampedArray(w * h * 4); const c = Pi.c1.slice(0, 3).map(v => pyRound(v * 255)).concat([255]); for (let i = 0; i < w * h; i++) arr.set(c, i * 4); }
    else { const res = T.texturer(buildTileSpec(Pi, isl.L, isl.H, ppm, k * 17)); const im = res.image; w = im.w; h = im.h; arr = new Uint8ClampedArray(im.data); r[4] = w; r[5] = h; }
    applyStains(arr, Pi, isl.L, isl.H, Math.trunc(Pi.seed) + k * 17, w, h);
    if (Math.trunc(Pi.jerami || 0) !== 2) for (let i = 0; i < w * h; i++) arr[i * 4 + 3] = 255;
    applyBentuk(arr, w, h, Pi);
    return { w, h, data: arr };
  });
  return { AW, AH, pixels: out.pixels, rects, ppm };
}
function islandUV(f, rect, AW, AH, pad, p) {
  const [u, v] = frameUV(f, p); const px = rect[0] + pad + u * rect[4], py = rect[1] + pad + (1 - v) * rect[5];
  return [px / AW, 1 - py / AH];
}
module.exports = { BENTUK, applyBentuk, isAlphaTex, isSolid, DEFAULTS, clone, hexc, buildTileSpec, applyStains, npFbm, quantile32, newell, makeFrame, frameUV, planAtlas, buildAtlas, islandUV, nrm, dot, setTexturer };

};
R.d['./bake.js']=function(module,exports,require){
// bake.js - port bake.py: hasil template.build() -> atlas + UV per muka. JS murni.
'use strict';
const core = require('./core.js');
const IGNORE = ['ppm', 'max_size', 'pad'];
function makeIslands(mesh, faceIds, faceGroup, cosLim) {
  const pts = new Map(), nrm = new Map();
  for (const fi of faceIds) { const p = mesh.f[fi].map(i => mesh.v[i]); pts.set(fi, p); nrm.set(fi, core.nrm(core.newell(p))); }
  const edges = new Map();
  for (const fi of faceIds) { const f = mesh.f[fi]; for (let k = 0; k < f.length; k++) { const a = f[k], b = f[(k + 1) % f.length], key = a < b ? a + '_' + b : b + '_' + a; if (!edges.has(key)) edges.set(key, []); edges.get(key).push(fi); } }
  const nb = new Map(); for (const fi of faceIds) nb.set(fi, new Set());
  for (const fl of edges.values()) for (const x of fl) for (const y of fl) if (y !== x) nb.get(x).add(y);
  const seen = new Set(), out = [];
  for (const fi of faceIds) {
    if (seen.has(fi)) continue; seen.add(fi);
    const stack = [fi], isl = [];
    while (stack.length) {
      const cur = stack.pop(); isl.push(cur);
      for (const o of nb.get(cur)) if (!seen.has(o) && faceGroup[o] === faceGroup[fi] && core.dot(nrm.get(o), nrm.get(fi)) >= cosLim && core.dot(nrm.get(o), nrm.get(cur)) >= cosLim) { seen.add(o); stack.push(o); }
    }
    out.push(isl.sort((a, b) => a - b));
  }
  return { islands: out, pts };
}
function bakeFaces(res, faceIds, name, progress) {
  const mesh = res.mesh, cosLim = Math.cos(res.island_angle * Math.PI / 180);
  const { islands, pts } = makeIslands(mesh, faceIds, res.face_group, cosLim);
  const frames = [], islIn = [];
  for (const isl of islands) {
    const nsum = [0, 0, 0], allp = [];
    for (const fi of isl) { const nf = core.newell(pts.get(fi)); for (let k = 0; k < 3; k++) nsum[k] += nf[k]; for (const p of pts.get(fi)) allp.push(p); }
    const fr = core.makeFrame(nsum, allp); frames.push(fr);
    const P = {}; const g = res.groups[res.face_group[isl[0]]]; for (const k of Object.keys(g)) if (!IGNORE.includes(k)) P[k] = g[k];
    islIn.push({ L: fr.L, H: fr.H, P });
  }
  const atlas = core.buildAtlas(res.base_P, islIn, progress), pad = Math.trunc(res.base_P.pad), uvOf = new Map();
  islands.forEach((isl, k) => { for (const fi of isl) uvOf.set(fi, pts.get(fi).map(p => core.islandUV(frames[k], atlas.rects[k], atlas.AW, atlas.AH, pad, p))); });
  const cnt = new Map(); for (const fi of faceIds) { const g = res.face_group[fi]; cnt.set(g, (cnt.get(g) || 0) + 1); }
  let mainG = null, best = -1; for (const [g, c] of cnt) if (c > best) { best = c; mainG = g; }
  const params = {}; for (const k of Object.keys(res.groups[mainG])) if (!IGNORE.includes(k)) params[k] = res.groups[mainG][k];
  params.ppm = res.base_P.ppm; params.max_size = res.base_P.max_size;
  return { name, mesh: mesh.submesh(faceIds), uv: faceIds.map(fi => uvOf.get(fi)), atlas, islands: islands.length, params };
}
function bake(res, progress) {
  const n = res.mesh.f.length;
  if (res.output === 'single') return [bakeFaces(res, Array.from({ length: n }, (_, i) => i), res.name, progress)];
  const byPart = new Map();
  res.mesh.part.forEach((part, fi) => { const k = part.split('.')[0]; if (!byPart.has(k)) byPart.set(k, []); byPart.get(k).push(fi); });
  const out = [], total = byPart.size; let i = 0;
  for (const [pid, ids] of byPart) { const ii = i++; out.push(bakeFaces(res, ids, pid, progress ? p => progress((ii + p) / total) : null)); }
  return out;
}
module.exports = { bake, makeIslands };

};
R.d['./bank.js']=Atlas.bankModule;   // isi modul ada di atlas.js (harus dimuat sebelum objtemplate.js)
})();
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const pane = $('obj-pane-template'), R = window.__tm;
  if (!pane || !R || typeof THREE === 'undefined') return;
  let TPL, BK, CORE, BM, TX;
  try { TPL = R.req('./template.js'); BK = R.req('./bake.js'); CORE = R.req('./core.js'); BM = R.req('./bank.js'); TX = __req('./texturer.js'); CORE.setTexturer(TX); }
  catch (e) { console.error(e); pane.innerHTML = '<p class="hint">Template tidak bisa dimuat: ' + String(e && e.message).replace(/</g, '&lt;') + '</p>'; return; }

  // ---------- atlas BERSAMA: satu bank, satu texture, satu material untuk semua model template ----------
  const bank = new BM.Bank(); bank.setTexturer(TX);
  try { bank.maxSize = Math.min(4096, (renderer.capabilities && renderer.capabilities.maxTextureSize) || 4096); } catch (e) { bank.maxSize = 2048; }
  TPL.setLibrary({ get: n => bank.get(n), names: () => bank.names() });
  // ---------- setelan tab Preset: menimpa isi JSON, hanya untuk field yang diubah. Disimpan di browser. ----------
  const PR = R.req('./presets.js');
  const OV_KEY = 'tpl_preset_ov';
  let OV = { preset: {}, tex: {} };
  try { const o = JSON.parse(localStorage.getItem(OV_KEY)); if (o) OV = { preset: o.preset || {}, tex: o.tex || {} }; } catch (e) {}
  const saveOV = () => { try { localStorage.setItem(OV_KEY, JSON.stringify(OV)); return true; } catch (e) { return false; } };
  const presetOf = t => (t.src && t.src.preset) || 'polos';
  function applyLayer(P, o) {
    if (!o) return;
    // sama seperti aturan JSON: mengisi baris/kolom mematikan ukuran sel dalam meter
    if ('rows' in o) P.cell_h = 0;
    if ('cols' in o) P.cell_w = 0;
    Object.assign(P, JSON.parse(JSON.stringify(o)));
    if (!('ncolors' in o)) { if ('c3' in o) P.ncolors = 3; else if ('c2' in o) P.ncolors = Math.max(2, P.ncolors || 1); }
  }
  // urutan menang: setelan per tekstur > setelan per preset > JSON
  bank.styler = t => { const P = Object.assign({}, t.base); applyLayer(P, OV.preset[presetOf(t)]); applyLayer(P, OV.tex[t.key]); return P; };

  // ---------- gambar dasar preset ----------
  // Sumber gambar: (1) folder yang dipilih sekali (Chrome/Edge, handle disimpan di IndexedDB, izin diminta lagi kalau perlu), (2) file yang dipilih manual.
  // Gambar didecode jadi {w,h,data} dan disimpan di R.images (kunci: nama file huruf kecil); dibaca texturer lewat buildTileSpec.
  if (!R.images) R.images = new Map();
  const IMGNAMES = new Map();   // kunci huruf kecil -> nama file asli
  const IMG_MAX = 1024;         // sisi terpanjang; gambar lebih besar diperkecil
  const IMG_RE = /\.(png|jpe?g|webp|gif|bmp)$/i;
  const imgKey = n => String(n || '').split(/[\\/]/).pop().toLowerCase();
  const IMGOPTS = [['', 'Tanpa gambar']];   // dipakai grup Gambar di tab Preset; isinya diperbarui syncImgOpts()
  const FS_OK = typeof window.showDirectoryPicker === 'function';
  const FOLDER = { handle: null, index: new Map(), state: FS_OK ? 'none' : 'unsupported' };   // state: none | prompt | ready | unsupported

  function referencedImages() {
    const out = new Map();
    const add = n => { if (n) out.set(imgKey(n), String(n).split(/[\\/]/).pop()); };
    for (const k of ['preset', 'tex']) for (const id of Object.keys(OV[k])) add(OV[k][id].base_image);
    for (const t of bank.textures.values()) { add(t.P && t.P.base_image); add(t.base && t.base.base_image); }
    return out;
  }
  const loadable = k => R.images.has(k) || FOLDER.index.has(k);
  function syncImgOpts() {
    const names = new Map();
    IMGNAMES.forEach((orig, k) => names.set(k, orig));
    referencedImages().forEach((orig, k) => { if (!names.has(k)) names.set(k, orig); });
    IMGOPTS.length = 0; IMGOPTS.push(['', 'Tanpa gambar']);
    [...names.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([k, n]) => IMGOPTS.push([n, loadable(k) ? n : n + ' (belum dimuat)']));
  }
  const missingImages = () => [...referencedImages()].filter(([k]) => !loadable(k)).map(([, n]) => n);
  const pendingImages = () => [...referencedImages()].filter(([k]) => !R.images.has(k) && FOLDER.index.has(k)).map(([, n]) => n);

  function decodeImage(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        try {
          let w = im.naturalWidth, h = im.naturalHeight;
          if (!(w > 0 && h > 0)) throw new Error('ukuran gambar 0');
          const k = Math.min(1, IMG_MAX / Math.max(w, h)); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
          const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(im, 0, 0, w, h);
          const d = c.getImageData(0, 0, w, h); URL.revokeObjectURL(url); res({ w, h, data: d.data });
        } catch (e) { URL.revokeObjectURL(url); rej(e); }
      };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bukan gambar yang bisa dibaca')); };
      im.src = url;
    });
  }
  // dari file yang dipilih manual
  async function loadImageFiles(files) {
    const ok = [], bad = [];
    for (const f of files) {
      try { const im = await decodeImage(f); const k = imgKey(f.name); R.images.set(k, im); IMGNAMES.set(k, f.name); ok.push(f.name); }
      catch (e) { bad.push(f.name + ' (' + (e && e.message || e) + ')'); }
    }
    syncImgOpts();
    let n = 0;
    try { n = bank.restyle(true); if (n) { syncAtlas(); refreshAll(); } } catch (e) { console.error(e); bad.push('gambar ulang gagal: ' + (e && e.message || e)); }
    return { ok, bad, n };
  }
  function pickFiles(accept, multiple) {
    return new Promise(res => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !!multiple; i.style.display = 'none';
      i.addEventListener('change', () => { res([...i.files]); i.remove(); });
      i.addEventListener('cancel', () => { res([]); i.remove(); });
      document.body.appendChild(i); i.click();
    });
  }

  // ----- folder gambar -----
  const idb = (mode, fn) => new Promise((res, rej) => {
    const rq = indexedDB.open('tpl_fs', 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore('h');
    rq.onerror = () => rej(rq.error);
    rq.onsuccess = () => {
      const db = rq.result, tx = db.transaction('h', mode), st = tx.objectStore('h'); let out;
      const r = fn(st); if (r) r.onsuccess = () => { out = r.result; };
      tx.oncomplete = () => { db.close(); res(out); }; tx.onerror = () => { db.close(); rej(tx.error); };
    };
  });
  const saveHandle = h => idb('readwrite', st => st.put(h, 'imgdir')).catch(e => console.warn('folder tidak bisa disimpan:', e));
  const loadHandle = () => idb('readonly', st => st.get('imgdir')).catch(() => null);
  async function scanDir(dir, prefix, depth, out) {
    for await (const [name, h] of dir.entries()) {
      if (h.kind === 'file') { if (IMG_RE.test(name)) out.push({ name, rel: prefix + name, h }); }
      else if (depth > 0) await scanDir(h, prefix + name + '/', depth - 1, out);
    }
  }
  async function indexFolder() {
    const list = []; await scanDir(FOLDER.handle, '', 3, list);
    list.sort((a, b) => a.rel.length - b.rel.length);   // nama kembar: yang paling dekat root menang
    FOLDER.index = new Map();
    for (const e of list) { const k = imgKey(e.name); if (!FOLDER.index.has(k)) FOLDER.index.set(k, e); if (!IMGNAMES.has(k)) IMGNAMES.set(k, e.name); }
    FOLDER.state = 'ready';
    return FOLDER.index.size;
  }
  // decode satu gambar dari folder kalau belum ada di memori
  async function ensureImage(name) {
    const k = imgKey(name);
    if (R.images.has(k)) return true;
    const e = FOLDER.index.get(k); if (!e) return false;
    try { const im = await decodeImage(await e.h.getFile()); R.images.set(k, im); IMGNAMES.set(k, e.name); return true; }
    catch (err) { console.error(err); return false; }
  }
  // muat gambar yang dipakai tekstur tapi belum didecode, lalu gambar ulang teksturnya
  let fixBusy = false;
  async function fixMissing() {
    if (fixBusy) return; fixBusy = true;
    try {
      let any = false;
      for (const n of pendingImages()) if (await ensureImage(n)) any = true;
      if (any) { syncImgOpts(); const n = bank.restyle(true); if (n) { syncAtlas(); refreshAll(); } refreshBankUI(); }
    } catch (e) { console.error(e); } finally { fixBusy = false; }
  }
  const fixMissingSoon = () => { if (FOLDER.state === 'ready' && pendingImages().length) setTimeout(fixMissing, 0); };
  async function chooseFolder() {
    if (!FS_OK) return { err: 'Browser ini tidak punya pilih-folder (pakai Chrome atau Edge). Pakai Muat gambar… sebagai gantinya.' };
    let h;
    try { h = await window.showDirectoryPicker({ id: 'tplimg', mode: 'read' }); }
    catch (e) { return e && e.name === 'AbortError' ? null : { err: 'Pilih folder gagal: ' + (e && e.message || e) }; }
    FOLDER.handle = h; await saveHandle(h);
    try { const n = await indexFolder(); await fixMissing(); syncImgOpts(); return { n }; }
    catch (e) { console.error(e); return { err: 'Folder tidak bisa dibaca: ' + (e && e.message || e) }; }
  }
  async function allowFolder() {
    const h = FOLDER.handle; if (!h) return { err: 'Belum ada folder yang dipilih.' };
    let st; try { st = await h.requestPermission({ mode: 'read' }); } catch (e) { return { err: 'Izin gagal: ' + (e && e.message || e) }; }
    if (st !== 'granted') return { err: 'Izin ditolak.' };
    try { const n = await indexFolder(); await fixMissing(); syncImgOpts(); return { n }; }
    catch (e) { console.error(e); return { err: 'Folder tidak bisa dibaca: ' + (e && e.message || e) }; }
  }
  function showFolderBar() {
    if (document.getElementById('tpl_folderbar')) return;
    const d = document.createElement('div'); d.id = 'tpl_folderbar';
    d.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99998;display:flex;gap:8px;align-items:center;background:var(--panel,#fff);color:var(--text,#111);border:1px solid var(--line,#888);border-radius:10px;padding:8px 10px;box-shadow:0 4px 16px rgba(0,0,0,.35);font-size:12px;max-width:90vw';
    const t = document.createElement('span'); t.textContent = 'Folder gambar "' + ((FOLDER.handle && FOLDER.handle.name) || '') + '" butuh izin.';
    const y = document.createElement('button'); y.type = 'button'; y.textContent = 'Izinkan'; y.style.fontWeight = '600';
    const x = document.createElement('button'); x.type = 'button'; x.textContent = 'Nanti';
    y.onclick = async () => { const r = await allowFolder(); if (r.err) t.textContent = r.err; else d.remove(); refreshBankUI(); };
    x.onclick = () => d.remove();
    d.append(t, y, x); document.body.appendChild(d);
  }
  // dipanggil sekali saat editor mulai: pulihkan folder terakhir; kalau izinnya belum ada, tampilkan bar kecil
  async function restoreFolder() {
    if (!FS_OK) return;
    const h = await loadHandle(); if (!h) return;
    FOLDER.handle = h;
    let st = 'prompt'; try { st = await h.queryPermission({ mode: 'read' }); } catch (e) {}
    if (st === 'granted') {
      try { await indexFolder(); await fixMissing(); } catch (e) { console.error(e); FOLDER.state = 'prompt'; showFolderBar(); }
    } else { FOLDER.state = 'prompt'; showFolderBar(); }
    syncImgOpts(); refreshBankUI();
  }
  function folderStatus() {
    if (FOLDER.state === 'unsupported') return 'Browser ini nggak punya pilih-folder (pakai Chrome atau Edge). Pakai Muat gambar… untuk pilih file.';
    if (!FOLDER.handle) return 'Belum ada folder gambar. Pilih sekali; Chrome mengingatnya.';
    if (FOLDER.state === 'ready') return 'Folder "' + FOLDER.handle.name + '": ' + FOLDER.index.size + ' gambar.';
    return 'Folder "' + FOLDER.handle.name + '" butuh izin. Klik Izinkan folder.';
  }
  async function runLoadFiles() {
    const files = await pickFiles('image/*', true); if (!files.length) return;
    const r = await loadImageFiles(files), miss = missingImages();
    const note = (r.ok.length ? 'Gambar dimuat: ' + r.ok.join(', ') + '. ' : '') + (r.bad.length ? 'Gagal: ' + r.bad.join('; ') + '. ' : '') + (miss.length ? 'Belum dimuat: ' + miss.join(', ') + '.' : '');
    setNote(note, r.bad.length > 0); refreshBankUI();
  }


  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  mat.name = 'template_atlas';
  // goyang hanya di editor: lihat Anim.swayTemplate di animation.js
  Anim.swayTemplate(mat);
  let atlasTx = null, atlasCv = null;
  function syncAtlas() {
    if (!bank.pixels) return;
    const cv = document.createElement('canvas'); cv.width = bank.AW; cv.height = bank.AH;
    const ctx = cv.getContext('2d'), id = ctx.createImageData(bank.AW, bank.AH); id.data.set(bank.pixels); ctx.putImageData(id, 0, 0);
    const tx = new THREE.CanvasTexture(cv);
    tx.encoding = THREE.sRGBEncoding;   // dibaca sama seperti tekstur model GLB hasil import
    tx.generateMipmaps = false; tx.wrapS = tx.wrapT = THREE.ClampToEdgeWrapping; tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.needsUpdate = true;
    const old = atlasTx; atlasTx = tx; atlasCv = cv; mat.map = tx;
    mat.alphaTest = bank.hasAlpha ? 0.5 : 0; mat.side = bank.hasAlpha ? THREE.DoubleSide : THREE.FrontSide; mat.needsUpdate = true;
    if (old) old.dispose();
  }

  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function triangulate(pts) {
    const n = pts.length;
    if (n < 3) return [];
    if (n === 3) return [[0, 1, 2]];
    const nv = CORE.newell(pts);
    if (n === 4) {
      let convex = true;
      for (let i = 0; i < 4; i++) { const c = cross3(sub3(pts[(i + 1) % 4], pts[i]), sub3(pts[(i + 2) % 4], pts[(i + 1) % 4])); if (dot3(c, nv) < -1e-12) convex = false; }
      if (convex) return [[0, 1, 2], [0, 2, 3]];
    }
    const fr = CORE.makeFrame(nv, pts);
    const contour = pts.map(p => new THREE.Vector2(dot3(p, fr.t), dot3(p, fr.b)));
    let tri = [];
    try { tri = THREE.ShapeUtils.triangulateShape(contour, []); } catch (e) { tri = []; }
    if (!tri.length) { for (let i = 1; i < n - 1; i++) tri.push([0, i, i + 1]); }
    return tri.map(t => {
      const c = cross3(sub3(pts[t[1]], pts[t[0]]), sub3(pts[t[2]], pts[t[0]]));
      return dot3(c, nv) < 0 ? [t[0], t[2], t[1]] : [t[0], t[1], t[2]];
    });
  }
  // atribut 'tplId' (id entri atlas) dan 'tplUV' (u,v lokal 0..1 di dalam entri) disimpan per vertex,
  // supaya UV bisa dihitung ulang kapan pun atlas disusun ulang (tekstur baru masuk, atau dibuang).
  function refreshGeo(g) {
    const id = g.attributes.tplId, lu = g.attributes.tplUV, uv = g.attributes.uv;
    if (!id || !lu || !uv) return;
    for (let i = 0; i < id.count; i++) { const eid = id.getX(i); if (!bank.byId.has(eid)) continue; const r = bank.uv(eid, lu.getX(i), lu.getY(i)); uv.setXY(i, r[0], r[1]); }
    uv.needsUpdate = true;
  }
  function geometryOf(m, corners, sway) {
    const pos = [], ids = [], lu = [], sw = [];
    m.f.forEach((f, fi) => {
      const pts = f.map(i => m.v[i]), cs = corners[fi], sp = sway && sway[String(m.part[fi]).split('.')[0]];
      for (const t of triangulate(pts)) for (const k of t) {
        const p = pts[k]; pos.push(p[0], p[2], -p[1]); ids.push(cs[k][0]); lu.push(cs[k][1], cs[k][2]);
        let w = 0; if (sp) { let q = sp.dir * (p[2] - sp.base) / sp.h; q = q < 0 ? 0 : q > 1 ? 1 : q; w = sp.type === 'swing' ? -sp.amp * q : sp.amp * q * q; }   // swing: nilai negatif = tanda ayun untuk shader
        sw.push(w);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(ids.length * 2).fill(0), 2));
    g.setAttribute('tplId', new THREE.Float32BufferAttribute(ids, 1));
    g.setAttribute('tplUV', new THREE.Float32BufferAttribute(lu, 2));
    g.setAttribute('tplSway', new THREE.Float32BufferAttribute(sw, 1));   // amplitudo goyang per titik (m), 0 = diam
    refreshGeo(g);
    g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  const isTplMesh = ch => ch.isMesh && ch.geometry && ch.geometry.attributes && ch.geometry.attributes.tplId;
  const allTplMeshes = () => { const out = []; scene.traverse(ch => { if (isTplMesh(ch)) out.push(ch); }); return out; };
  const refreshAll = () => allTplMeshes().forEach(m => refreshGeo(m.geometry));
  function modelOf(ch) { let o = ch; while (o.parent && o.parent !== scene && !(o.userData && o.userData.template)) o = o.parent; return o; }

  let counter = 0;
  function makeObject(res, g, src) {
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true; m.receiveShadow = true;
    m.name = (res.name || 'template') + ' ' + (++counter);
    m.userData = Object.assign({}, m.userData, { template: src });
    return m;
  }
  function removeObj(o) {
    try { if (typeof tc !== 'undefined' && tc) tc.detach(); } catch (e) {}
    scene.remove(o); const i = objs.indexOf(o); if (i >= 0) objs.splice(i, 1);
    o.traverse(ch => { if (ch.geometry) ch.geometry.dispose(); });   // material dan atlas dipakai bersama: jangan dibuang
  }
  function build(spec, opts) {
    opts = opts || {};
    const t0 = performance.now(); let res, mp, changed = false;
    const nTex0 = bank.textures.size;
    try { res = TPL.build(spec); } catch (e) { return { ok: false, errors: e && e.errors ? e.errors : [String(e && e.message || e)] }; }
    try { mp = BM.mapResult(bank, res, BK.makeIslands); changed = bank.commit(); }
    catch (e) { bank.rollback(); return { ok: false, errors: ['atlas: ' + (e && e.message || e)] }; }
    if (changed || !mat.map) { syncAtlas(); refreshAll(); }
    const src = typeof spec === 'string' ? spec : JSON.stringify(spec);
    const obj = makeObject(res, geometryOf(res.mesh, mp.corners, res.sway), src);
    const old = opts.replaceObj ? (objs.indexOf(opts.replaceObj) >= 0 ? opts.replaceObj : null) : (opts.replace && typeof sel !== 'undefined' && sel && sel.userData && sel.userData.template ? sel : null);
    if (opts.libFile) obj.userData.libFile = opts.libFile;
    if (old) { obj.position.copy(old.position); obj.rotation.copy(old.rotation); obj.scale.copy(old.scale); if (old.userData && old.userData.libFile) obj.userData.libFile = old.userData.libFile; removeObj(old); }
    else {
      const tg = typeof target !== 'undefined' && target ? target : { x: 0, y: 0, z: 0 };
      obj.position.set(Number.isFinite(opts.x) ? opts.x : tg.x, Number.isFinite(opts.y) ? opts.y : (tg.y || 0), Number.isFinite(opts.z) ? opts.z : tg.z);
    }
    scene.add(obj); objs.push(obj); (window.select || select)(obj);
    const warnings = (res.warnings || []).slice();
    let rawOut = null; try { rawOut = (typeof spec === 'string' ? JSON.parse(spec) : spec).output; } catch (e) {}
    if (rawOut === 'per_part') warnings.push("output 'per_part' diabaikan: semua model berbagi satu atlas dan satu mesh.");
    const usedTex = new Set(mp.used.map(id => bank.byId.get(id).tex.name));
    refreshBankUI();
    fixMissingSoon();
    return { ok: true, obj, warnings, info: { faces: res.mesh.f.length, islands: mp.islands, atlas: bank.AW + '×' + bank.AH, used: usedTex.size, fresh: bank.textures.size - nTex0, ms: Math.round(performance.now() - t0) } };
  }

  // ---------- pemakaian tekstur per model ----------
  function usage() {
    const byTex = new Map(), used = new Set(), models = new Set();
    scene.traverse(ch => {
      if (!isTplMesh(ch)) return;
      const nm = modelOf(ch).name || '(tanpa nama)'; models.add(nm);
      const a = ch.geometry.attributes.tplId, ids = new Set();
      for (let i = 0; i < a.count; i++) ids.add(a.getX(i));
      ids.forEach(id => { const e = bank.byId.get(id); if (!e) return; used.add(id); if (!byTex.has(e.tex.name)) byTex.set(e.tex.name, new Set()); byTex.get(e.tex.name).add(nm); });
    });
    return { byTex, used, models };
  }
  function afterBankChange() { syncAtlas(); refreshAll(); refreshBankUI(); }
  function pruneUnused() {
    const u = usage(), n = bank.prune(u.used);
    if (n) afterBankChange(); else refreshBankUI();
    return n;
  }
  function dropTexture(name) {
    const t = bank.byName.get(name); if (!t) return false;
    const u = usage(); if (u.byTex.has(name)) return false;
    const keep = new Set(u.used);
    bank.prune(keep); afterBankChange(); return true;
  }

  window.__tplAPI = {
    build(spec, opts) { const r = build(spec, opts); return r.ok ? null : r.errors.join(' | ').slice(0, 1500); },
    buildEx(spec, opts) { const r = build(spec, opts); return r.ok ? { ok: true, name: r.obj.name, info: r.info, warnings: r.warnings } : { ok: false, errors: r.errors }; },
    textures: () => bank.library().map(t => ({ name: t.name, desc: t.desc })),
    selectedInfo() { const o = typeof sel !== 'undefined' ? sel : null; if (!o || !o.userData || !o.userData.template) return null; let spec = null; try { spec = JSON.parse(o.userData.template); } catch (e) { return null; } return { obj: o, name: o.name, lib: o.userData.libFile || null, spec }; },
    prompt: () => aiPrompt(false), example: () => TPL.EXAMPLE
  };
  window.__tplBank = { bank, usage, pruneUnused, refresh: () => refreshBankUI() };

  function libLines() { return bank.library().map(t => t.name + ' - ' + t.desc); }
  function aiPrompt(withStyle) {
    let ref = null;
    if (withStyle && typeof sel !== 'undefined' && sel && sel.userData && sel.userData.template) { try { ref = JSON.stringify(JSON.parse(sel.userData.template)); } catch (e) { ref = sel.userData.template; } }
    return TPL.aiPrompt(libLines(), ref);
  }

  // spec mandiri untuk disimpan: "=nama" diganti spec tekstur lengkapnya (supaya file library bisa dibangun di sesi baru)
  function expandSpec(spec) {
    const ex = t => {
      if (typeof t === 'string' && t[0] === '=') {
        const nm = t.slice(1), tx = bank.byName.get(nm);
        if (!tx || !tx.src) throw new Error('tekstur "=' + nm + '" sudah tidak ada di atlas, tidak bisa disimpan mandiri');
        return Object.assign({}, JSON.parse(JSON.stringify(tx.src)), { name: nm });
      }
      return t;
    };
    const walk = o => {
      if (Array.isArray(o)) return o.map(walk);
      if (o && typeof o === 'object') {
        const r = {};
        for (const k of Object.keys(o)) {
          if (k === 'tex') r[k] = ex(o[k]);
          else if (k === 'roles' && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) { r[k] = {}; for (const rk of Object.keys(o[k])) r[k][rk] = ex(o[k][rk]); }
          else r[k] = walk(o[k]);
        }
        return r;
      }
      return o;
    };
    return walk(spec);
  }
  function yesNo(text) {
    return new Promise(res => {
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45)';
      d.innerHTML = '<div style="background:var(--panel,#fff);color:var(--text,#111);border:1px solid var(--line,#888);border-radius:10px;padding:16px 18px;min-width:240px;max-width:90vw;box-shadow:0 8px 30px rgba(0,0,0,.4)"><div style="font-weight:600;margin-bottom:12px" class="yn_t"></div><div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="yn_n">Tidak</button><button type="button" class="yn_y" style="font-weight:700">Ya</button></div></div>';
      d.querySelector('.yn_t').textContent = text;
      document.body.appendChild(d);
      const fin = v => { document.removeEventListener('keydown', key, true); d.remove(); res(v); };
      function key(e) { if (e.key === 'Enter' || e.key === 'y' || e.key === 'Y') { e.preventDefault(); e.stopPropagation(); fin(true); } else if (e.key === 'Escape' || e.key === 'n' || e.key === 'N') { e.preventDefault(); e.stopPropagation(); fin(false); } }
      document.addEventListener('keydown', key, true);
      d.querySelector('.yn_y').onclick = () => fin(true); d.querySelector('.yn_n').onclick = () => fin(false);
      d.onclick = e => { if (e.target === d) fin(false); };
      d.querySelector('.yn_y').focus();
    });
  }

  // ---------- pane Template (tab Object) ----------
  pane.innerHTML =
    '<p class="hint">Bangun benda apa saja dari JSON template (bentuk dasar + tekstur preset). Semua model berbagi <b>satu atlas, satu material</b>; tekstur yang sama dipakai ulang. Tekan <b>Salin Prompt AI</b>, tempel ke AI beserta permintaanmu, lalu tempel balasan JSON-nya di bawah.</p>' +
    '<div class="row"><input type="text" id="tp_req" placeholder="Permintaan ke AI (opsional), mis. pagar kayu dengan tiang" style="flex:1"></div>' +
    '<label class="chk"><input type="checkbox" id="tp_style" checked> Sertakan model terpilih sebagai acuan gaya</label>' +
    '<div class="row"><button type="button" id="tp_prompt" style="flex:1">Salin Prompt AI</button></div>' +
    '<textarea id="tp_json" rows="10" spellcheck="false" placeholder="Tempel JSON template di sini" style="width:100%;box-sizing:border-box;font:11px/1.35 monospace;margin:6px 0"></textarea>' +
    '<div class="row"><button type="button" id="tp_build" style="flex:2;font-weight:600">Bangun</button><button type="button" id="tp_paste" style="flex:1">Tempel</button><button type="button" id="tp_ex" style="flex:1">Contoh</button></div>' +
    '<label class="chk"><input type="checkbox" id="tp_repl"> Ganti objek template yang sedang terpilih</label>' +
    '<div class="row"><button type="button" id="tp_load" style="flex:1">Muat JSON dari objek terpilih</button></div>' +
    '<div class="row" style="align-items:center"><span id="tp_bank" style="flex:1;font-size:11px;opacity:.85"></span><button type="button" id="tp_open">Daftar tekstur</button></div>' +
    '<pre id="tp_msg" style="white-space:pre-wrap;word-break:break-word;font:11px/1.4 monospace;margin:6px 0"></pre>' +
    '<div class="row" id="tp_errrow" hidden><button type="button" id="tp_copyerr" style="flex:1">Salin error untuk AI</button></div>';
  const msg = $('tp_msg'), box = $('tp_json');
  const say = (t, bad) => { msg.textContent = t; msg.style.color = bad ? '#e5484d' : ''; };
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
    try { const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; }
  }
  let lastErr = '';
  $('tp_prompt').onclick = async () => {
    const req = $('tp_req').value.trim(), t = aiPrompt($('tp_style').checked) + (req ? '\nPERMINTAAN: ' + req + '\n' : '');
    say((await copy(t)) ? 'Prompt AI disalin (' + t.length + ' karakter, ' + bank.textures.size + ' tekstur di daftar). Tempel ke AI.' : 'Browser menolak menyalin otomatis. Tekan lagi setelah mengetuk halaman, atau pakai https/localhost.', false);
  };
  $('tp_paste').onclick = async () => {
    try { box.value = await navigator.clipboard.readText(); say('Dibaca dari clipboard.', false); }
    catch (e) { say('Browser menolak membaca clipboard (sering terjadi kalau file dibuka dari file://). Tekan lama di kotak lalu pilih Tempel.', true); }
  };
  $('tp_ex').onclick = () => { box.value = JSON.stringify(TPL.EXAMPLE, null, 1); say('Contoh dimuat. Tekan Bangun.', false); };
  $('tp_load').onclick = () => {
    const s = typeof sel !== 'undefined' ? sel : null;
    if (s && s.userData && s.userData.template) { try { box.value = JSON.stringify(JSON.parse(s.userData.template), null, 1); } catch (e) { box.value = s.userData.template; } say('JSON objek "' + s.name + '" dimuat.', false); }
    else say('Pilih dulu objek yang dibuat dari template.', true);
  };
  $('tp_copyerr').onclick = async () => { say((await copy(lastErr)) ? 'Error disalin. Tempel ke AI minta diperbaiki, lalu tempel JSON barunya.' : 'Gagal menyalin; salin manual dari teks merah.', false); };
  $('tp_build').onclick = () => {
    const txt = box.value.trim(); if (!txt) return say('Kotak masih kosong.', true);
    say('Membangun…', false); $('tp_errrow').hidden = true;
    setTimeout(() => {
      let r; try { r = build(txt, { replace: $('tp_repl').checked }); } catch (e) { console.error(e); bank.rollback(); r = { ok: false, errors: ['Kesalahan tak terduga: ' + (e && e.message)] }; }
      if (!r.ok) {
        lastErr = 'JSON template tadi punya error berikut. Perbaiki dan balas HANYA dengan JSON yang sudah benar:\n' + r.errors.map(e => '- ' + e).join('\n');
        say(r.errors.length + ' error:\n' + r.errors.join('\n'), true); $('tp_errrow').hidden = false; return;
      }
      const i = r.info;
      say('Jadi: ' + r.obj.name + '\n' + i.faces + ' muka, ' + i.islands + ' bidang UV, ' + i.used + ' tekstur dipakai (' + i.fresh + ' baru), atlas bersama ' + i.atlas + ', ' + i.ms + ' ms' + (r.warnings.length ? '\nPeringatan:\n' + r.warnings.join('\n') : ''), false);
    }, 20);
  };
  $('tp_open').onclick = () => { openObjTab(); };

  // ---------- tab "Object" dan "Preset" di panel Atlas: kodenya ada di atlas.js (Atlas.objectTab). Di sini cuma penghubung ----------
  const TABUI = Atlas.objectTab({
    get CORE(){return CORE;},get FOLDER(){return FOLDER;},get IMGOPTS(){return IMGOPTS;},get PR(){return PR;},get allowFolder(){return allowFolder;},get bank(){return bank;},get copy(){return copy;},get chooseFolder(){return chooseFolder;},get dropTexture(){return dropTexture;},get ensureImage(){return ensureImage;},get folderStatus(){return folderStatus;},get presetOf(){return presetOf;},get pruneUnused(){return pruneUnused;},get refreshAll(){return refreshAll;},get runLoadFiles(){return runLoadFiles;},get saveOV(){return saveOV;},get say(){return say;},get syncAtlas(){return syncAtlas;},get syncImgOpts(){return syncImgOpts;},get usage(){return usage;},get yesNo(){return yesNo;},
    get OV(){return OV;},set OV(v){OV=v;},
    get atlasCv(){return atlasCv;}
  });
  const { openObjTab, refreshBankUI } = TABUI;
  const setNote = TABUI.setNote;

  refreshBankUI();
  setTimeout(restoreFolder, 400);

  // ---------- tab "Library": folder Object (namafile.json), pilih item -> ketuk terrain untuk memasang ----------
  (function () {
    const lp = $('obj-pane-library'), view = $('view');
    if (!lp) return;
    const KEY = 'chubby_lib_active';
    let files = [], src = null, dirH = null, needPerm = false, active = null, tmsg = '';
    try { active = localStorage.getItem(KEY) || null; } catch (e) {}
    lp.innerHTML =
      '<p class="hint">Isi folder <b>Object</b> (sejajar dengan editor): satu file <code>namafile.json</code> per model (template JSON lengkap). Ketuk nama item sampai muncul tanda ✓ (aktif), lalu <b>ketuk terrain</b> untuk memasang modelnya. Ketuk nama lagi untuk menonaktifkan.</p>' +
      '<div class="row"><button type="button" id="lb_reload" style="flex:1">Muat ulang</button><button type="button" id="lb_pick" style="flex:2">Pilih folder Object…</button></div>' +
      '<div id="lb_src" class="hint"></div><div id="lb_list"></div>' +
      '<pre id="lb_msg" style="white-space:pre-wrap;word-break:break-word;font:11px/1.4 monospace;margin:6px 0"></pre>';
    const css = document.createElement('style');
    css.textContent = '#lb_list .lb_row{display:flex;gap:4px;align-items:center;margin:2px 0}#lb_list .lb_row .lb_del{flex:none;min-height:0;padding:4px 8px;font-size:11px}#tp_savebtn{background:#1b9e4b;color:#fff;border-color:#1b9e4b;font-weight:700}#lb_list .lb_it{display:flex;align-items:center;gap:8px;flex:1;min-width:0;text-align:left}#lb_list .lb_ck{width:16px;height:16px;flex:none;display:inline-flex;align-items:center;justify-content:center;border:1.5px solid var(--line);border-radius:4px}' +
      '#lb_list .lb_it.on .lb_ck{background:#1b9e4b;border-color:#1b9e4b;color:#fff}#lb_list .lb_ck svg{width:12px;height:12px;stroke:currentColor;fill:none;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;display:none}#lb_list .lb_it.on .lb_ck svg{display:block}';
    css.textContent += '#lb_list .lb_flat{flex:none;width:34%;max-width:150px;min-width:0;font-size:11px;padding:3px;background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:4px}';
    document.head.appendChild(css);
    const lsay = (t, bad) => { const m = $('lb_msg'); m.textContent = t; m.style.color = bad ? '#e5484d' : ''; if (bad && t) { try { m.scrollIntoView({ block: 'nearest' }); } catch (e) {} } };
    const serverBase = () => { try { return new URL(window.BOT_SERVER || 'http://localhost:8787/bot').origin; } catch (e) { return 'http://localhost:8787'; } };
    const idb = (op, val) => new Promise((res, rej) => {
      const q = indexedDB.open('chubby_lib', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('h');
      q.onerror = () => rej(q.error);
      q.onsuccess = () => { const st = q.result.transaction('h', op === 'get' ? 'readonly' : 'readwrite').objectStore('h'), rq = op === 'get' ? st.get('dir') : st.put(val, 'dir'); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); };
    });
    async function dirNames(h) { const out = []; for await (const [n, e] of h.entries()) if (e.kind === 'file' && /\.json$/i.test(n)) out.push(n); return out.sort((a, b) => a.localeCompare(b)); }
    async function loadList() {
      files = []; src = null; needPerm = false;
      try {   // 1. server.js (folder Object di sebelah server.js)
        const c = new AbortController(), tm = setTimeout(() => c.abort(), 1500);
        const r = await fetch(serverBase() + '/library', { signal: c.signal }); clearTimeout(tm);
        if (r.ok) { const j = await r.json(); if (Array.isArray(j.files) && !j.missing) { files = j.files; src = { type: 'server', label: 'server.js, folder Object di sebelahnya' }; } }
      } catch (e) {}
      if (!src) {   // 2. folder yang dipilih lewat browser
        try {
          if (!dirH) dirH = await idb('get');
          if (dirH) { const p = await dirH.queryPermission({ mode: 'read' }); if (p === 'granted') { files = await dirNames(dirH); src = { type: 'dir', label: 'folder "' + dirH.name + '" (dipilih di browser)' }; } else needPerm = true; }
        } catch (e) {}
      }
      draw();
    }
    async function readText(fn) {
      if (src && src.type === 'server') { const r = await fetch(serverBase() + '/library/' + encodeURIComponent(fn)); if (!r.ok) throw new Error('server: ' + r.status); return await r.text(); }
      if (src && src.type === 'dir' && dirH) return await (await (await dirH.getFileHandle(fn)).getFile()).text();
      throw new Error('library belum terhubung ke folder Object');
    }
    const strip = fn => fn.replace(/\.json$/i, '');
    function draw() {
      const pk = $('lb_pick'), has = 'showDirectoryPicker' in window;
      pk.textContent = needPerm && dirH ? 'Izinkan folder "' + dirH.name + '"' : 'Pilih folder Object…';
      $('lb_src').textContent = src ? 'Sumber: ' + src.label + ' - ' + files.length + ' file.' : (needPerm ? 'Folder sudah pernah dipilih, tekan tombol Izinkan untuk membukanya lagi.' : 'Belum terhubung. Jalankan server.js (folder Object ditaruh di sebelahnya)' + (has ? ' atau tekan Pilih folder Object.' : '. Browser ini tidak bisa memilih folder.'));
      const box = $('lb_list'); box.innerHTML = '';
      if (active && src && !files.includes(active)) active = null;
      for (const fn of files) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'lb_it' + (fn === active ? ' on' : '');
        b.innerHTML = '<span class="lb_ck"><svg viewBox="0 0 24 24"><polyline points="5 12.5 10 17.5 19 7"/></svg></span><span class="lb_n"></span>';
        b.querySelector('.lb_n').textContent = strip(fn);
        b.onclick = () => { active = active === fn ? null : fn; try { if (active) localStorage.setItem(KEY, active); else localStorage.removeItem(KEY); } catch (e) {} lsay(active ? '"' + strip(active) + '" aktif. Ketuk terrain untuk memasang.' : 'Tidak ada item aktif.', false); draw(); };
        const row = document.createElement('div'); row.className = 'lb_row';
        const dl = document.createElement('button'); dl.type = 'button'; dl.className = 'lb_del'; dl.textContent = 'Hapus'; dl.title = 'Hapus ' + fn + ' dari folder Object';
        dl.onclick = () => removeItem(fn);
        const FA = window.__flatAPI;   // preset ratakan + landai (dari objects.js): tanah di sekeliling item ini diratakan saat dipasang / digeser
        if (FA) {
          const sf = document.createElement('select'); sf.className = 'lb_flat'; sf.title = 'Preset ratakan + landai untuk ' + strip(fn);
          const o0 = document.createElement('option'); o0.value = ''; o0.textContent = 'Tanpa ratakan'; sf.appendChild(o0);
          FA.list().forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; sf.appendChild(o); });
          sf.value = FA.get('l:' + fn);
          sf.onchange = () => { FA.set('l:' + fn, sf.value); lsay(sf.value ? '"' + strip(fn) + '" memakai preset ratakan "' + sf.selectedOptions[0].textContent + '" saat dipasang / digeser.' : '"' + strip(fn) + '" tanpa ratakan.', false); };
          row.append(b, sf, dl);
        } else row.append(b, dl);
        box.appendChild(row);
      }
      if (src && !files.length) box.innerHTML = '<p class="hint">Folder Object kosong. Taruh file .json template di sana, lalu Muat ulang.</p>';
    }
    $('lb_reload').onclick = () => { lsay('', false); loadList(); };
    $('lb_pick').onclick = async () => {
      try {
        if (dirH && needPerm) { const p = await dirH.requestPermission({ mode: 'read' }); if (p !== 'granted') { lsay('Izin ditolak.', true); return; } }
        else {
          if (!('showDirectoryPicker' in window)) { lsay('Browser ini tidak mendukung pilih folder. Pakai Chrome/Edge, atau jalankan server.js.', true); return; }
          dirH = await window.showDirectoryPicker({ mode: 'read' });
          try { await idb('put', dirH); } catch (e) {}
        }
        // kalau server.js menyala dan punya folder Object, dia yang dipakai; selain itu folder pilihan ini
        await loadList();
        if (!src && dirH) { files = await dirNames(dirH); src = { type: 'dir', label: 'folder "' + dirH.name + '" (dipilih di browser)' }; needPerm = false; draw(); }
      } catch (e) { if (e && e.name !== 'AbortError') lsay('Gagal membuka folder: ' + (e.message || e), true); }
    };

    // ---------- tulis / hapus file di folder Object, tombol Save/Update di bar Move/Rotate/Scale ----------
    const SAFE = /^[A-Za-z0-9_\- ]{1,60}$/;
    const toast = t => { try { const b = $('bt'); if (b) b.textContent = t; } catch (e) {} lsay(t, false); };
    async function ensureConn() { if (!src) await loadList(); }
    async function writeFile(fn, text) {
      await ensureConn();
      if (src && src.type === 'server') {
        const r = await fetch(serverBase() + '/library/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: fn, text }) });
        if (!r.ok) throw new Error('server ' + r.status + ': ' + (await r.text()).slice(0, 200));
        return;
      }
      if (dirH) {
        if ((await dirH.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('izin tulis ke folder ditolak');
        const w = await (await dirH.getFileHandle(fn, { create: true })).createWritable(); await w.write(text); await w.close(); return;
      }
      throw new Error('Library belum terhubung. Jalankan server.js atau pilih folder Object di tab Library.');
    }
    async function removeFile(fn) {
      await ensureConn();
      if (src && src.type === 'server') {
        const r = await fetch(serverBase() + '/library/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: fn }) });
        if (!r.ok) throw new Error('server ' + r.status + ': ' + (await r.text()).slice(0, 200));
        return;
      }
      if (dirH) {
        if ((await dirH.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('izin tulis ke folder ditolak');
        await dirH.removeEntry(fn); return;
      }
      throw new Error('Library belum terhubung.');
    }
    async function removeItem(fn) {
      if (!(await yesNo('Hapus "' + strip(fn) + '" dari folder Object? Tidak bisa dibatalkan.'))) return;
      try {
        await removeFile(fn);
        try { if (window.__flatAPI) window.__flatAPI.set('l:' + fn, ''); } catch (e) {}
        if (active === fn) { active = null; try { localStorage.removeItem(KEY); } catch (e) {} }
        scene.traverse(o => { if (o.userData && o.userData.libFile === fn) delete o.userData.libFile; });
        await loadList(); syncSaveBtn(); toast('Dihapus: ' + fn);
      } catch (e) { toast('Gagal menghapus: ' + (e && e.message || e)); }
    }
    async function saveCurrent() {
      const o = typeof sel !== 'undefined' ? sel : null;
      if (!o || !o.userData || !o.userData.template) return;
      let spec; try { spec = JSON.parse(o.userData.template); } catch (e) { toast('JSON objek tidak terbaca.'); return; }
      let ex; try { ex = expandSpec(spec); } catch (e) { toast(e.message); return; }
      let fn = o.userData.libFile;
      if (!fn) {
        await ensureConn();
        let nm = window.prompt('Nama file library (tanpa .json):', String(o.name || 'model').replace(/ \d+$/, '').replace(/[^A-Za-z0-9_\- ]+/g, '_'));
        if (nm === null) return;
        nm = nm.trim().replace(/\.json$/i, '');
        if (!SAFE.test(nm)) { toast('Nama tidak valid (huruf, angka, spasi, _ dan - saja, maks 60 karakter).'); return; }
        fn = nm + '.json';
        if (files.some(f => f.toLowerCase() === fn.toLowerCase()) && !(await yesNo('"' + fn + '" sudah ada. Timpa?'))) return;
      }
      try {
        await writeFile(fn, JSON.stringify(ex, null, 1));
        o.userData.libFile = fn; await loadList(); syncSaveBtn(); toast((files.includes(fn) ? 'Tersimpan: ' : 'Tersimpan (muat ulang untuk melihat): ') + fn);
      } catch (e) { toast('Gagal menyimpan: ' + (e && e.message || e)); }
    }
    const bar = $('bar'); let sbtn = null;
    if (bar) {
      sbtn = document.createElement('button'); sbtn.type = 'button'; sbtn.id = 'tp_savebtn'; sbtn.style.display = 'none';
      const sc = bar.querySelector('[data-mode="scale"]'); bar.insertBefore(sbtn, sc ? sc.nextSibling : null);
      sbtn.onclick = saveCurrent;
    }
    function syncSaveBtn() {
      if (!sbtn) return;
      const o = typeof sel !== 'undefined' ? sel : null, ok = !!(o && o.userData && o.userData.template);
      sbtn.style.display = ok ? '' : 'none';
      if (ok) { const up = !!o.userData.libFile; sbtn.textContent = up ? 'Update' : 'Save'; sbtn.title = up ? 'Timpa ' + o.userData.libFile + ' di folder Object' : 'Simpan model ini ke folder Object (Library)'; }
    }
    const _sel0 = window.select;
    window.select = function () { const r = _sel0.apply(this, arguments); syncSaveBtn(); return r; };
    syncSaveBtn();

    // ketuk terrain -> pasang item aktif
    const rc = new THREE.Raycaster(), mv = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), tmpV = new THREE.Vector3();
    const libOn = () => document.body.dataset.tab === 'obj' && document.body.dataset.om === 'library';
    function aim(e) {
      const r = renderer.domElement.getBoundingClientRect();
      mv.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); rc.setFromCamera(mv, cam);
      const tg = objs.filter(o => o.userData && o.userData.terrain), nb = scene.getObjectByName('Piece lain'); if (nb) tg.push(nb);
      const th = rc.intersectObjects(tg, true).find(h => !h.object.isInstancedMesh);
      const ot = objs.filter(o => !(o.userData && o.userData.terrain) && o.parent === scene), oh = ot.length ? rc.intersectObjects(ot, true).find(h => { for (let p = h.object; p; p = p.parent) if (!p.visible) return false; return true; }) : null;
      if (oh && (!th || oh.distance < th.distance)) return { onObj: true };
      if (th) return { pt: th.point.clone() };
      const p = rc.ray.intersectPlane(plane, tmpV); return p ? { pt: p.clone(), plane: true } : null;
    }
    let t0 = null, busy = false;
    const ptrs = new Set();   // pointer yang sedang menekan; sisa yang pointerup-nya hilang dibuang saat gesture baru
    view.addEventListener('pointerdown', e => {
      if (e.isPrimary) ptrs.clear();
      ptrs.add(e.pointerId);
      t0 = ptrs.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
    }, true);
    const gone = e => { ptrs.delete(e.pointerId); };
    view.addEventListener('pointercancel', gone);
    window.addEventListener('pointerup', gone);
    window.addEventListener('pointercancel', gone, true);
    view.addEventListener('pointerup', async e => {
      const s = t0; t0 = null; ptrs.delete(e.pointerId);
      if (!s || !libOn() || busy) return;
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10 || performance.now() - s.t > 800) return;
      try { if (typeof tc !== 'undefined' && tc && tc.dragging) return; } catch (er) {}
      if (!active) { lsay(files.length ? 'Pilih dulu item di daftar Library (muncul tanda ✓).' : 'Library kosong atau belum terhubung ke folder Object.', true); return; }
      const h = aim(e);
      if (!h || !h.pt) { lsay('Ketukan tidak mengenai terrain.', true); return; }
      if (h.onObj) { lsay('Ketukan mengenai objek lain, bukan terrain. Ketuk bagian terrain yang kosong.', true); return; }
      busy = true;
      try {
        const text = await readText(active);
        const r = build(text, { x: h.pt.x, y: h.pt.y, z: h.pt.z, libFile: active });
        if (!r.ok) lsay('"' + strip(active) + '" gagal dibangun:\n' + r.errors.join('\n'), true);
        else lsay('Terpasang: ' + r.obj.name + ' (' + r.info.faces + ' muka, atlas bersama ' + r.info.atlas + ').' + (h.plane ? '\nTerrain tidak terkena ketukan, objek dipasang di ketinggian y=0 (bisa tertutup tanah).' : '') + (r.warnings.length ? '\n' + r.warnings.join('\n') : ''), !!h.plane);
      } catch (er) { lsay('Gagal memasang "' + strip(active) + '": ' + (er && er.message || er), true); }
      busy = false;
    });
    const findFile = nm => { const k = String(nm || '').replace(/\.json$/i, '').toLowerCase(); return files.find(f => strip(f).toLowerCase() === k); };
    window.__tplLib = {
      reload: loadList, redraw: draw, active: () => active, files: () => files.slice(), names: () => files.map(strip),
      read: async nm => { const fn = findFile(nm); if (!fn) throw new Error('model "' + nm + '" tidak ada di library'); return await readText(fn); }
    };
    loadList();
  })();
})();
