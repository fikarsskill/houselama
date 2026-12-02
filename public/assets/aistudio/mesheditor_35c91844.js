// mesheditor.js - dipisah dari editor_rumput.html
// Isi: (1) engine sculpter, (2) UI sculpt: tab petak, bulatan, kuas, magic wand terrain, bar alat.
// Muat SEBELUM skrip utama editor_rumput.html.
// ED = penghubung ke variabel skrip utama (yang bisa berubah dibaca lewat ED.nama).
// Mesh editor ini tidak tahu apa-apa soal objek maupun ratakan + landai (dua-duanya ada di objects.js). Perluasan dari luar (mis. objects.js) lewat ME.gates (kapan alat aktif) dan pembungkusan wandAct / wandTap / w_go.

// ===================== 1. ENGINE SCULPTER =====================
__d['./sculpter.js']=function(module,exports,require){
// SCULPTER: satu fungsi untuk memahat mesh apa pun (terrain, blob, rumah, hewan). Matematika murni (tanpa Blockbench, tanpa dependency).
// Pasangan placer.js, cutter.js, texturer.js. Topologi tidak berubah (faces sama), hanya posisi titik, kecuali kamu minta subdivide.
//
//   const { sculpter, subdivide, stats, gridMesh, sphereMesh, boxMesh } = require('./sculpter');
//   const r = sculpter(mesh, ops, opts);   // -> { verts, faces, normals, delta, info, warn }
//
// ---------- TARGET ----------
//   mesh { verts:[[x,y,z]...], faces:[[i,j,k,...]...], orig? }   orig = posisi asli untuk mode 'restore' (default: posisi masuk)
//   Muka berlawanan jarum jam dilihat dari luar (normal keluar). Input tidak diubah.
//   (medan tinggi lintas tile dengan titik tepi bersama = tahap berikutnya; gridMesh() membuat terrain sebagai mesh biasa)
//
//   MEDAN TINGGI (terrain lintas tile, titik di tepi bersama dua tile = SATU titik):  { GX, GZ, Y, ...opsional }   (sama dengan data D di sculpt.js, jadi D bisa dipakai langsung)
//     GX [W]  koordinat x tiap kolom titik        GZ [H]  koordinat z tiap baris titik        Y [W*H]  tinggi dunia, indeks gv = j*W + i
//     M, cols, rows   sel per tile, jumlah tile ke samping dan ke bawah (W = cols*M+1, H = rows*M+1). Dengan M: sudut tile di garis luar grup SELALU terkunci.
//     present [cols*rows] 1 = ada tile  (atau tiles:[{ci,cj}...]);  tanpa keduanya: sel dianggap ada kalau 4 sudutnya used[], tanpa used: semua sel ada
//     Y0   tinggi untuk mode 'restore' (default Y masuk)       S   tinggi permukaan asli untuk 'flatten' (default: bidang rata-rata kuas)       used [W*H] opsional
//     makeField({ tile:[sx,sz], cols, rows, level, w, origin:[x,z], y, present }) membuat medan baru dengan kisi yang sama dengan hasil dentSmooth.
//   Aturan medan tinggi: titik hanya bergerak NAIK-TURUN (x dan z tetap). Default metric 'xz', dir [0,1,0], lockEdge TRUE (titik tepi luar grup tidak bergerak).
//     Mode: raise lower smooth flatten restore grab (hanya komponen y) stamp.  inflate / pinch tidak berlaku (error).  opts.subdivide tidak berlaku (error).
//     lock / mask array / mask.ids memakai indeks gv (bukan indeks mesh).  Hasil: { Y (W*H, baru), changed (W*H, 1 = berubah), tiles:[{ci,cj,heights:{'Q<i>_<j>':y}}] siap untuk
//     act.sculpt, normalAt(gi,gj), verts/faces/normals/ids (mesh sementara, ids[v] = gv), delta, info, warn }.
//   Mesh bebas dan medan tinggi memakai kuas yang SAMA, jadi hasil pahat di keduanya konsisten.
//   Padanan kuas tab Sculpt (per dt): up/down = raise/lower strength st*dt;  smooth/flat/restore = strength min(1, 2*st*dt).  tabOp() menerjemahkannya.
//
// ---------- PRESET (tahap 3): bentuk jadi di medan tinggi, rumus dipindah dari action_dent / action_ramp / action_flat ----------
//   const r = preset(field, spec);   -> hasil sama dengan sculpter(medan): { Y, changed, tiles, normalAt, verts, faces, normals, ids, vid, info, warn }
//   Butuh medan bertile (M, cols, rows; makeField membuatnya). Lebar dasar dan level ditentukan kisi (makeField w / level); mengubahnya lewat spec width / level (lihat bawah).
//   Berantai: preset(sculpter(...), ...) tidak bisa; pakai { ...field, Y: r.Y } sebagai medan berikutnya. Tile = { ci, cj } atau [ci, cj].
//   spec.type 'dent'     { tiles, depth, up, zones, join, set, base }
//        lekukan (up:false) / gundukan (up:true) per tile: kisi 4 x 4 titik kontrol, zona 'nw n ne w c e sw s se' (default { c:true } = 33% tengah),
//        dihaluskan smoothstep per sel (sama dengan dentSmooth). join (default true): dua tile terpilih bersebelahan disambung satu alur (titik tengah sisi yang menempel ikut turun).
//        Default MENAMBAH ke Y sekarang (sama dengan tambah / kurangi di action_dent); set:true mengganti jadi base + bentuk (base default field.S).
//        Titik di tepi bersama tile yang tidak terpilih ikut berubah (kisi dipakai bersama), kecuali zona tidak menyentuh tepi.
//   spec.type 'flatten'  { tiles, to, keepEdge, amount }     rata ke tinggi `to` (default field.S). keepEdge (default true): titik yang dipakai bersama tile tidak terpilih tidak disentuh.
//   spec.type 'ramp'     { dir:'n'|'e'|'s'|'w', start:[ci,cj], rows, cols, depth?, banks:'out'|'in', profiles?, S? }
//        tanjakan dari tepi target menjauh ke arah dir. start = tile baris pertama (menempel target) di kolom pertama (kolom naik ke +z untuk dir e/w, ke +x untuk n/s).
//        rows = panjang (tile), cols = lebar (tile). Permukaan naik kurva-S dari kedalaman target sampai rata dengan tanah di ujung jauh (rumus doRamp).
//        banks 'out' (default): satu tile tanggul di tiap sisi (kolom -1 dan cols), landai naik di dalamnya; 'in': tanggul di dalam tile paling pinggir (tanpa tile tambahan).
//        depth & profiles dibaca dari medan di tepi target (titik yang menempel baris pertama) kalau tidak diberi. Tepi target jadi terbuka otomatis (titik tepi dipakai bersama).
//        profiles = [[p0,p1,p2,p3] per kolom] pecahan 0..1 dari depth di 4 titik kontrol sisi target (default [0,1,1,0], sambungan antar kolom 1).
//   spec.type 'width'    { width }   ganti lebar dasar 0.1..0.8, tinggi titik kontrol tetap, kisi dibangun ulang (padanan act.setWidth)
//   spec.type 'level'    { level }   ganti level haluskan 0..7 (padanan act.setLevel). Level turun = baca ulang titik kontrol.
//   width / level juga boleh ditambahkan ke spec dent / flatten / ramp: kisi diganti dulu, preset dijalankan di kisi baru.
//   Kisi dipakai bersama semua tile di medan, jadi lebar dan level berlaku untuk SELURUH medan. Beda lebar per kelompok tile = medan terpisah.
//   Hasil preset sekarang membawa field = { ...medan, Y } (kisi baru kalau lebar / level berubah) untuk berantai.
//   Kalau kisi berubah: info.relattice = true, SEMUA titik ditandai di changed / tiles[].heights (bangun ulang seluruh mesh tile), info.from / info.to = { width, level },
//   info.lossy = true (+ warn) kalau pahatan bebas di antara titik kontrol hilang (info.deviation = selisih terbesar, meter).
//   refield(field, { width?, level? }) -> { field, same, from, to, deviation, lossy };   fieldLayout(field) -> { width, level, N, M, tile, origin, cols, rows }
// ---------- BLOB: bola bebas 3D (gua / lengkungan boleh) ----------
//   const b = blobMesh({ cols, rows, tile:[sx,sz], origin:[x,z], S, level 1..6, hMul });  -> { verts, faces, fu, fv, n, S, info }   elips seukuran kotak tile, titik tidak di bawah lantai S
//   sculpter(b, ops, { floor: b.S, mirror: ... })   memahat seperti mesh bebas;   blobGrounded(mesh, S) -> { ok, gap }  (titik terendah harus menempel lantai, toleransi 0.05)
//
// ---------- OPS: satu objek atau array, dikerjakan berurutan ----------
//   mode      'raise' | 'lower' | 'smooth' | 'flatten' | 'restore' | 'grab' | 'inflate' | 'pinch' | 'stamp'
//   at        [x,y,z] pusat satu cap           path  [[x,y,z]...] sapuan: cap tiap `spacing` (default radius/4), titik akhir ikut
//   radius    jari-jari kuas (default 1)       strength   raise/lower/inflate/grab: METER perpindahan maksimum (default 0.1)
//                                                         smooth/flatten/restore/pinch: pecahan 0..1 (default 0.5)
//   falloff   'smooth' (default) | 'linear' | 'sharp' | 'gauss' | 'constant' | function(t 0..1)->0..1      (t = jarak / radius)
//   metric    '3d' (default) | 'xz' | 'xy' | 'zy'     jarak dihitung di bidang itu (terrain: 'xz' supaya tinggi tidak ikut)
//   dir       raise/lower/stamp: 'normal' (rata-rata normal di bawah kuas, default) | 'vertex' (normal tiap titik) | [x,y,z] arah tetap
//   vec       grab: perpindahan [x,y,z] di pusat kuas (tanpa vec: dir x strength)
//   plane     flatten: { p:[x,y,z], n:[x,y,z] } (default: titik tengah berbobot + normal rata-rata)
//   stamp     { image:{w,h,data}, size:[lebar,tinggi], depth (m, minus = cekung), channel:'lum'|'a'|'r'|'g'|'b', spin, invert }  (radius diabaikan, ukuran = size)
//   mask      bobot per titik 0..1: array | function(p,i)->w | { box:[[lo],[hi]], invert } | { ids:[...], invert }       invert (op) = balik arah raise/lower
//
// ---------- OPTS ----------
//   mirror    'x' | ['x','z'] | { axis | axes, center }      tiap cap digandakan simetris (dihitung dari keadaan yang sama, hasil tetap simetris)
//   lock      indeks titik yang tidak boleh bergerak (array | Set | function(i,p))      lockEdge: titik tepi mesh terbuka dikunci
//   floor     titik tidak boleh di bawah y ini        ceil   tidak boleh di atas y ini
//   mask      bobot global (bentuk sama dengan mask op)
//   subdivide { level 1..3, smooth true }     Catmull-Clark dulu sebelum memahat (butuh titik lebih rapat; hasil jadi quad)
//   budget    batas segitiga per mesh: angka | { tris (default 20000), mode 'warn' (default) | 'clamp' | 'error' } | false (matikan)
//             segitiga = jumlah (sisi - 2) tiap muka. Perkiraan subdivide dihitung SEBELUM membagi: level 1 = 2 x jumlah sisi semua muka, tiap level berikutnya x4.
//             warn: tetap dikerjakan, tercatat di warn.  clamp: level subdivide diturunkan sampai muat (bisa jadi 0 = tidak dibagi).  error: berhenti.
//             Mesh yang SUDAH melewati batas sebelum subdivide cuma diberi warn (clamp tidak bisa memperkecilnya).  info.tris = jumlah segitiga hasil.  Medan tinggi tidak dicek.
//
// ---------- CATATAN ----------
//  - Normal untuk dir 'normal' / 'vertex' / inflate dihitung sekali per cap dari keadaan saat itu.
//  - Cap simetris dan cap sapuan: satu kelompok cap simetris dihitung dari keadaan yang sama lalu dijumlah; antar titik sapuan berurutan.
//  - warn: kuas lebih kecil dari 1.5 x panjang sisi rata-rata (pahatan kasar), cap yang tidak mengenai titik, titik yang terkunci / ter-floor.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = (a, fb = [0, 1, 0]) => { const l = len(a); return l < 1e-12 ? fb : [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };

// ================= mesh util =================
function newell(pts) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]); }
  return [x, y, z];
}
function vertexNormals(verts, faces) {
  const n = verts.map(() => [0, 0, 0]);
  faces.forEach(f => { const nv = newell(f.map(i => verts[i])); f.forEach(i => { n[i][0] += nv[0]; n[i][1] += nv[1]; n[i][2] += nv[2]; }); });
  return n.map(a => norm(a));
}
function adjacency(verts, faces) {
  const nbr = verts.map(() => new Set()), ef = new Map();
  faces.forEach((f, fi) => f.forEach((a, k) => {
    const b = f[(k + 1) % f.length]; nbr[a].add(b); nbr[b].add(a);
    const key = a < b ? a + '_' + b : b + '_' + a; if (!ef.has(key)) ef.set(key, { a: Math.min(a, b), b: Math.max(a, b), faces: [] }); ef.get(key).faces.push(fi);
  }));
  const boundary = new Set(); ef.forEach(e => { if (e.faces.length === 1) { boundary.add(e.a); boundary.add(e.b); } });
  return { nbr, edges: ef, boundary };
}
function stats(mesh) {
  const { verts: V, faces: F } = mesh; let vol = 0, area = 0;
  F.forEach(f => { for (let i = 1; i < f.length - 1; i++) { const a = V[f[0]], b = V[f[i]], c = V[f[i + 1]]; vol += dot(a, cross(b, c)) / 6; area += len(cross(sub(b, a), sub(c, a))) / 2; } });
  const dir = new Map(); let closed = true;
  F.forEach(f => f.forEach((a, k) => { const key = a + '>' + f[(k + 1) % f.length]; dir.set(key, (dir.get(key) || 0) + 1); }));
  dir.forEach((c, key) => { const [a, b] = key.split('>'); if (c !== 1 || dir.get(b + '>' + a) !== 1) closed = false; });
  const edges = new Set(); F.forEach(f => f.forEach((a, k) => { const b = f[(k + 1) % f.length]; edges.add(a < b ? a + '_' + b : b + '_' + a); }));
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; V.forEach(p => { for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } });
  return { volume: vol, area, closed, euler: V.length - edges.size + F.length, edges: edges.size, bbox: { lo, hi } };
}

// ================= primitif =================
function boxMesh(p) {   // part {c, s:[w,h,d], yaw}: 8 titik, 6 quad keluar
  const [w, h, d] = p.s, yaw = p.yaw || 0, cs = Math.cos(yaw), sn = Math.sin(yaw), c = p.c || [0, 0, 0], verts = [];
  for (const [x, y, z] of [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]) { const lx = x * w / 2, lz = z * d / 2; verts.push([c[0] + lx * cs + lz * sn, c[1] + y * h / 2, c[2] - lx * sn + lz * cs]); }
  return { verts, faces: [[4, 5, 6, 7], [1, 0, 3, 2], [5, 1, 2, 6], [0, 4, 7, 3], [7, 6, 2, 3], [0, 1, 5, 4]] };
}
function sphereMesh({ c = [0, 0, 0], r = 1, seg = 16, rings = 8 } = {}) {   // bola UV: kutub atas, (rings-1) cincin, kutub bawah
  const verts = [[c[0], c[1] + r, c[2]]];
  for (let k = 1; k < rings; k++) { const th = Math.PI * k / rings; for (let j = 0; j < seg; j++) { const ph = 2 * Math.PI * j / seg; verts.push([c[0] + r * Math.sin(th) * Math.cos(ph), c[1] + r * Math.cos(th), c[2] + r * Math.sin(th) * Math.sin(ph)]); } }
  verts.push([c[0], c[1] - r, c[2]]);
  const ring = (k, j) => 1 + (k - 1) * seg + ((j % seg) + seg) % seg, faces = [], bot = verts.length - 1;
  for (let j = 0; j < seg; j++) faces.push([0, ring(1, j + 1), ring(1, j)]);
  for (let k = 1; k < rings - 1; k++) for (let j = 0; j < seg; j++) faces.push([ring(k, j), ring(k, j + 1), ring(k + 1, j + 1), ring(k + 1, j)]);
  for (let j = 0; j < seg; j++) faces.push([bot, ring(rings - 1, j), ring(rings - 1, j + 1)]);
  return { verts, faces };
}
function gridMesh({ size = [4, 4], n = [8, 8], y = 0, c = [0, 0] } = {}) {   // bidang rata menghadap atas, quad nx x nz
  const [w, d] = size, [nx, nz] = n, verts = [], faces = [], id = (i, j) => j * (nx + 1) + i;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) verts.push([c[0] + (i / nx - 0.5) * w, y, c[1] + (j / nz - 0.5) * d]);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) faces.push([id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i + 1, j)]);
  return { verts, faces };
}

// ================= subdivide (Catmull-Clark; smooth:false = bagi linear, bentuk tetap) =================
function subdivide(mesh, level = 1, o = {}) {
  let V = mesh.verts.map(p => p.slice()), F = mesh.faces.map(f => f.slice()); const smooth = o.smooth !== false;
  for (let l = 0; l < level; l++) {
    const fp = F.map(f => { const s = [0, 0, 0]; f.forEach(i => { s[0] += V[i][0]; s[1] += V[i][1]; s[2] += V[i][2]; }); return mul(s, 1 / f.length); });
    const { edges, boundary } = adjacency(V, F), ekeys = [...edges.keys()], eidx = new Map(); ekeys.forEach((k, i) => eidx.set(k, i));
    const mid = e => mul(add(V[e.a], V[e.b]), 0.5);
    const ep = ekeys.map(k => { const e = edges.get(k); if (!smooth || e.faces.length !== 2) return mid(e); return mul(add(add(V[e.a], V[e.b]), add(fp[e.faces[0]], fp[e.faces[1]])), 0.25); });
    const vf = V.map(() => []), ve = V.map(() => []);
    F.forEach((f, fi) => f.forEach(i => vf[i].push(fi))); ekeys.forEach((k, i) => { const e = edges.get(k); ve[e.a].push(i); ve[e.b].push(i); });
    const nv = V.map((P, i) => {
      if (!smooth) return P.slice();
      const bE = ve[i].filter(ei => edges.get(ekeys[ei]).faces.length === 1);
      if (bE.length) { if (bE.length !== 2) return P.slice(); const o2 = bE.map(ei => { const e = edges.get(ekeys[ei]); return V[e.a === i ? e.b : e.a]; }); return mul(add(add(o2[0], o2[1]), mul(P, 6)), 1 / 8); }
      const n = vf[i].length; if (n < 3) return P.slice();
      const Fa = mul(vf[i].reduce((s, fi) => add(s, fp[fi]), [0, 0, 0]), 1 / n), Ra = mul(ve[i].reduce((s, ei) => add(s, mid(edges.get(ekeys[ei]))), [0, 0, 0]), 1 / ve[i].length);
      return mul(add(add(Fa, mul(Ra, 2)), mul(P, n - 3)), 1 / n);
    });
    const outV = nv.concat(fp, ep), fpBase = nv.length, epBase = nv.length + fp.length, outF = [];
    const E = (a, b) => epBase + eidx.get(a < b ? a + '_' + b : b + '_' + a);
    F.forEach((f, fi) => f.forEach((v, k) => outF.push([v, E(v, f[(k + 1) % f.length]), fpBase + fi, E(f[(k + f.length - 1) % f.length], v)])));
    V = outV; F = outF;
  }
  return { verts: V, faces: F };
}

// ================= kuas =================
const FALL = {
  smooth: t => { const s = 1 - t; return s * s * (3 - 2 * s); },
  linear: t => 1 - t,
  sharp: t => (1 - t) * (1 - t),
  gauss: t => (Math.exp(-4.5 * t * t) - Math.exp(-4.5)) / (1 - Math.exp(-4.5)),
  constant: () => 1,
};
const METRIC = {
  '3d': (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]),
  xz: (a, c) => Math.hypot(a[0] - c[0], a[2] - c[2]),
  xy: (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1]),
  zy: (a, c) => Math.hypot(a[2] - c[2], a[1] - c[1]),
};
const MODES = ['raise', 'lower', 'smooth', 'flatten', 'restore', 'grab', 'inflate', 'pinch', 'stamp'];
const FRACTION = new Set(['smooth', 'flatten', 'restore', 'pinch']);

function toMask(m, verts, what) {
  if (m === undefined || m === null) return null;
  const out = new Float64Array(verts.length).fill(1);
  if (Array.isArray(m)) { if (m.length !== verts.length) throw new Error(`sculpter: ${what} array harus sepanjang jumlah titik (${verts.length}), dapat ${m.length}`); m.forEach((w, i) => { out[i] = clamp(num(w, 1), 0, 1); }); return out; }
  if (typeof m === 'function') { verts.forEach((p, i) => { out[i] = clamp(num(m(p, i), 0), 0, 1); }); return out; }
  if (m && Array.isArray(m.ids)) { const s = new Set(m.ids); verts.forEach((p, i) => { out[i] = (s.has(i) ? 1 : 0) ^ (m.invert ? 1 : 0); }); return out; }
  if (m && Array.isArray(m.box)) { const [lo, hi] = m.box; verts.forEach((p, i) => { const inside = [0, 1, 2].every(k => p[k] >= lo[k] && p[k] <= hi[k]) ? 1 : 0; out[i] = inside ^ (m.invert ? 1 : 0); }); return out; }
  throw new Error(`sculpter: ${what} harus array, function, { box }, atau { ids }`);
}
function mirrorCfg(m) {
  if (!m) return null;
  let axes, center;
  if (typeof m === 'string') { axes = [m]; center = 0; }
  else if (Array.isArray(m)) { axes = m; center = 0; }
  else { axes = m.axes || (m.axis ? [m.axis] : null); center = m.center ?? 0; if (!axes) throw new Error("sculpter: mirror butuh axis ('x'|'y'|'z') atau axes"); }
  const idx = axes.map(a => { const k = ({ x: 0, y: 1, z: 2 })[a]; if (k === undefined) throw new Error("sculpter: mirror axis harus 'x', 'y', atau 'z'"); return k; });
  return idx.map((k, i) => ({ k, c: Array.isArray(center) ? num(center[i], 0) : num(center, 0) }));
}
// semua kombinasi pembalikan sumbu mirror: [{ flips:[bool...] }]
function mirrorCombos(cfg) {
  const out = [];
  for (let m = 0; m < (1 << cfg.length); m++) out.push(cfg.map((_, i) => !!(m & (1 << i))));
  return out;
}
const mirPt = (p, cfg, fl) => { const q = p.slice(); cfg.forEach((a, i) => { if (fl[i]) q[a.k] = 2 * a.c - q[a.k]; }); return q; };
const mirVec = (v, cfg, fl) => { if (!Array.isArray(v)) return v; const q = v.slice(); cfg.forEach((a, i) => { if (fl[i]) q[a.k] = -q[a.k]; }); return q; };

function imgVal(im, fx, fy, ch) {
  const x = clamp(Math.floor(fx * im.w), 0, im.w - 1), y = clamp(Math.floor(fy * im.h), 0, im.h - 1), o = (y * im.w + x) * 4, d = im.data;
  if (ch === 'a') return d[o + 3] / 255; if (ch === 'r') return d[o] / 255; if (ch === 'g') return d[o + 1] / 255; if (ch === 'b') return d[o + 2] / 255;
  return (0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2]) / 255;
}

// ================= budget segitiga =================
const triCount = faces => faces.reduce((t, f) => t + Math.max(0, f.length - 2), 0);
// perkiraan segitiga setelah `level` kali Catmull-Clark: level 1 = tiap muka k sisi jadi k quad (2k segitiga), level berikutnya x4
function projectTris(faces, level) {
  if (level <= 0) return triCount(faces);
  const sides = faces.reduce((t, f) => t + f.length, 0);
  return 2 * sides * Math.pow(4, level - 1);
}
function budgetCfg(b) {
  if (b === false) return null;
  if (b === undefined || b === null || b === true) return { tris: 20000, mode: 'warn' };
  const o = typeof b === 'number' ? { tris: b } : b;
  if (!o || typeof o !== 'object') throw new Error('sculpter: budget harus angka, { tris, mode }, atau false');
  const tris = o.tris === undefined ? 20000 : Number(o.tris), mode = o.mode || 'warn';
  if (!(tris > 0)) throw new Error('sculpter: budget.tris harus > 0');
  if (!['warn', 'clamp', 'error'].includes(mode)) throw new Error(`sculpter: budget.mode tidak dikenal: ${mode} (warn, clamp, error)`);
  return { tris, mode };
}

// ================= FUNGSI UTAMA =================
function sculpter(target, opsIn, opts = {}) {
  if (!target || !Array.isArray(target.verts) || !Array.isArray(target.faces)) {
    if (isField(target)) return sculpterField(target, opsIn, opts);
    if (target && (target.heights || target.tiles || target.grid)) throw new Error('sculpter: medan tinggi harus berbentuk { GX, GZ, Y, ... } (lihat header), atau beri mesh { verts, faces }');
    throw new Error('sculpter: target harus mesh { verts, faces }');
  }
  const warn = [], info = { ops: 0, dabs: 0, subdivided: 0 };
  let mesh = { verts: target.verts.map(p => p.slice()), faces: target.faces.map(f => f.slice()) };
  mesh.verts.forEach((p, i) => { if (!(p.length >= 3) || p.some(x => !Number.isFinite(x))) throw new Error(`sculpter: titik ${i} tidak valid`); });
  mesh.faces.forEach((f, fi) => { if (f.length < 3 || f.some(i => !(i >= 0 && i < mesh.verts.length))) throw new Error(`sculpter: muka ${fi} tidak valid`); });
  const bud = budgetCfg(opts.budget);
  if (opts.subdivide) {
    const so = typeof opts.subdivide === 'object' ? opts.subdivide : {};
    let lv = Math.round(clamp(num(so.level, 1), 1, 3));
    if (bud) {
      const proj = l => projectTris(mesh.faces, l);
      if (proj(lv) > bud.tris) {
        if (bud.mode === 'error') throw new Error(`sculpter: subdivide level ${lv} memperkirakan ~${proj(lv)} segitiga, melebihi budget ${bud.tris} (mode 'error')`);
        if (bud.mode === 'clamp') { const want = lv; while (lv > 0 && proj(lv) > bud.tris) lv--; warn.push(`budget: subdivide level ${want} (~${proj(want)} segitiga) melebihi batas ${bud.tris}; diturunkan ke level ${lv} (~${proj(lv)} segitiga)`); }
        else warn.push(`budget: subdivide level ${lv} memperkirakan ~${proj(lv)} segitiga, melebihi batas ${bud.tris}`);
      }
    }
    if (lv > 0) mesh = subdivide(mesh, lv, { smooth: so.smooth !== false });
    info.subdivided = lv;
  }
  if (bud) { const t = triCount(mesh.faces); if (t > bud.tris && !opts.subdivide) warn.push(`budget: mesh punya ${t} segitiga, melebihi batas ${bud.tris}`); if (bud.mode === 'error' && t > bud.tris) throw new Error(`sculpter: mesh punya ${t} segitiga, melebihi budget ${bud.tris} (mode 'error')`); }
  const V = mesh.verts, F = mesh.faces, n = V.length;
  const start = V.map(p => p.slice());
  const orig = target.orig && !opts.subdivide ? (target.orig.length === n ? target.orig.map(p => p.slice()) : (() => { throw new Error('sculpter: target.orig harus sepanjang jumlah titik'); })()) : start.map(p => p.slice());

  const { nbr, edges, boundary } = adjacency(V, F);
  let avgEdge = 0; edges.forEach(e => { avgEdge += len(sub(V[e.a], V[e.b])); }); avgEdge = edges.size ? avgEdge / edges.size : 0;

  // kunci
  const lockW = new Float64Array(n).fill(1);
  if (opts.lock) { if (typeof opts.lock === 'function') V.forEach((p, i) => { if (opts.lock(i, p)) lockW[i] = 0; }); else [...opts.lock].forEach(i => { if (i >= 0 && i < n) lockW[i] = 0; }); }
  if (opts.lockEdge) boundary.forEach(i => { lockW[i] = 0; });
  const gmask = toMask(opts.mask, V, 'opts.mask'), mir = mirrorCfg(opts.mirror);
  const ops = (Array.isArray(opsIn) ? opsIn : [opsIn]).filter(Boolean);
  if (!ops.length) throw new Error('sculpter: ops kosong');

  const normals = () => vertexNormals(V, F);

  // hitung kontribusi satu cap ke acc (Float64Array 3n) dari keadaan V saat ini
  function dab(acc, op, c, W, nv) {
    const metric = METRIC[op.metric || '3d'], mode = op.mode, R = op.radius;
    const stamp = mode === 'stamp' ? op.stamp : null;
    const sel = [];
    if (stamp) {
      const dirv = nv.dir, up = Math.abs(dirv[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0]; let u = norm(cross(up, dirv)), v = cross(dirv, u);
      if (op.stamp.spin) { const cs = Math.cos(op.stamp.spin), sn = Math.sin(op.stamp.spin), u0 = u, v0 = v; u = add(mul(u0, cs), mul(v0, sn)); v = add(mul(v0, cs), mul(u0, -sn)); }
      const [sw, sh] = op.stamp.size;
      for (let i = 0; i < n; i++) {
        const rel = sub(V[i], c), a = dot(rel, u), b = dot(rel, v); if (Math.abs(a) > sw / 2 || Math.abs(b) > sh / 2) continue;
        const along = Math.abs(dot(rel, dirv)); if (op.stamp.reach !== undefined && along > op.stamp.reach) continue;   // reach: seberapa jauh dari bidang cap (default tidak dibatasi)
        let val = imgVal(op.stamp.image, a / sw + 0.5, 0.5 - b / sh, op.stamp.channel || 'lum'); if (op.stamp.invert) val = 1 - val;
        const w = val * W[i]; if (w > 0) sel.push({ i, w });
      }
      sel.forEach(s => { const d = mul(dirv, num(op.stamp.depth, 0.1) * s.w); acc[s.i * 3] += d[0]; acc[s.i * 3 + 1] += d[1]; acc[s.i * 3 + 2] += d[2]; });
      return sel.length;
    }
    const fall = op.fall;
    for (let i = 0; i < n; i++) { const d = metric(V[i], c); if (d >= R) continue; const w = fall(d / R) * W[i]; if (w > 0) sel.push({ i, w }); }
    if (!sel.length) return 0;
    const S = op.strength;
    const wsum = sel.reduce((s, q) => s + q.w, 0);
    const avgN = () => norm(sel.reduce((s, q) => add(s, mul(nv.N[q.i], q.w)), [0, 0, 0]));
    const put = (i, d) => { acc[i * 3] += d[0]; acc[i * 3 + 1] += d[1]; acc[i * 3 + 2] += d[2]; };
    if (mode === 'raise' || mode === 'lower') {
      const sg = (mode === 'lower' ? -1 : 1) * (op.invert ? -1 : 1);
      if (op.dir === 'vertex') sel.forEach(q => put(q.i, mul(nv.N[q.i], S * sg * q.w)));
      else { const d = Array.isArray(op.dir) ? norm(op.dir) : avgN(); sel.forEach(q => put(q.i, mul(d, S * sg * q.w))); }
    } else if (mode === 'smooth') {
      const k = clamp(S, 0, 1);
      sel.forEach(q => { const nb = [...nbr[q.i]]; if (!nb.length) return; const a = nb.reduce((s, j) => add(s, V[j]), [0, 0, 0]); put(q.i, mul(sub(mul(a, 1 / nb.length), V[q.i]), k * q.w)); });
    } else if (mode === 'flatten') {
      const k = clamp(S, 0, 1), pl = op.plane || {}, nn = pl.n ? norm(pl.n) : avgN(), p0 = pl.p || mul(sel.reduce((s, q) => add(s, mul(V[q.i], q.w)), [0, 0, 0]), 1 / wsum);
      sel.forEach(q => put(q.i, mul(nn, -dot(sub(V[q.i], p0), nn) * k * q.w)));
    } else if (mode === 'restore') {
      const k = clamp(S, 0, 1); sel.forEach(q => put(q.i, mul(sub(orig[q.i], V[q.i]), k * q.w)));
    } else if (mode === 'grab') {
      const vec = Array.isArray(op.vec) ? op.vec : mul(norm(Array.isArray(op.dir) ? op.dir : [0, 1, 0]), S); sel.forEach(q => put(q.i, mul(vec, q.w)));
    } else if (mode === 'inflate') {
      sel.forEach(q => put(q.i, mul(nv.N[q.i], S * (op.invert ? -1 : 1) * q.w)));
    } else if (mode === 'pinch') {
      const k = clamp(S, 0, 1), nn = avgN();
      sel.forEach(q => { let v = sub(c, V[q.i]); v = sub(v, mul(nn, dot(v, nn))); put(q.i, mul(v, k * q.w)); });
    }
    return sel.length;
  }

  ops.forEach((o, oi) => {
    if (!o || typeof o !== 'object') throw new Error(`sculpter: ops[${oi}] harus objek`);
    if (!MODES.includes(o.mode)) throw new Error(`sculpter: ops[${oi}].mode tidak dikenal: ${o.mode} (${MODES.join(', ')})`);
    const mode = o.mode;
    let fall = o.falloff === undefined ? FALL.smooth : (typeof o.falloff === 'function' ? t => clamp(o.falloff(t), 0, 1) : FALL[o.falloff]);
    if (!fall) throw new Error(`sculpter: ops[${oi}].falloff tidak dikenal: ${o.falloff} (smooth, linear, sharp, gauss, constant, atau function)`);
    const inner = fall; fall = t => (t >= 1 ? 0 : inner(Math.max(0, t)));
    if (o.metric && !METRIC[o.metric]) throw new Error(`sculpter: ops[${oi}].metric tidak dikenal: ${o.metric} (3d, xz, xy, zy)`);
    if (mode === 'stamp') {
      const st = o.stamp; if (!st || !st.image || !(st.image.w > 0) || !Array.isArray(st.size) || st.size.length < 2) throw new Error(`sculpter: ops[${oi}] stamp butuh stamp { image, size:[lebar,tinggi], depth }`);
    }
    const radius = mode === 'stamp' ? Math.hypot(o.stamp.size[0], o.stamp.size[1]) / 2 : num(o.radius, 1);
    if (!(radius > 0)) throw new Error(`sculpter: ops[${oi}].radius harus > 0`);
    const strength = num(o.strength, FRACTION.has(mode) ? 0.5 : 0.1);
    const pts = o.path ? densify(o.path, num(o.spacing, radius / 4)) : o.at ? [o.at] : null;
    if (!pts || !pts.length || pts.some(p => !Array.isArray(p) || p.length < 3)) throw new Error(`sculpter: ops[${oi}] butuh at [x,y,z] atau path [[x,y,z]...]`);
    if (mode !== 'stamp' && avgEdge > 0 && radius < 1.5 * avgEdge && !(o.metric && o.metric !== '3d' && false)) warn.push(`ops[${oi}]: radius ${radius} kurang dari 1.5 x panjang sisi rata-rata (${avgEdge.toFixed(3)}): pahatan kasar, naikkan radius atau subdivide dulu`);
    const W = new Float64Array(n), om = toMask(o.mask, V, `ops[${oi}].mask`);
    for (let i = 0; i < n; i++) W[i] = lockW[i] * (gmask ? gmask[i] : 1) * (om ? om[i] : 1);
    const op = { ...o, mode, fall, radius, strength };
    const cfg = o.mirror !== undefined ? mirrorCfg(o.mirror) : mir, combos = cfg ? mirrorCombos(cfg) : [null];
    info.ops++;
    pts.forEach(c0 => {
      const acc = new Float64Array(n * 3); let hit = 0; const seen = [];
      const needN = ['raise', 'lower', 'flatten', 'inflate', 'pinch', 'stamp'].includes(mode);
      const N = needN ? normals() : null;
      combos.forEach(fl => {
        const c = fl ? mirPt(c0, cfg, fl) : c0;
        if (seen.some(s => len(sub(s, c)) < 1e-9)) return; seen.push(c);   // cap tepat di bidang simetri: jangan dikerjakan dua kali
        const o2 = fl ? { ...op, dir: mirVec(op.dir, cfg, fl), vec: mirVec(op.vec, cfg, fl), plane: op.plane ? { p: op.plane.p ? mirPt(op.plane.p, cfg, fl) : undefined, n: mirVec(op.plane.n, cfg, fl) } : undefined } : op;
        let dirv = null;
        if (mode === 'stamp') {
          if (Array.isArray(o2.dir)) dirv = norm(o2.dir);
          else { // normal rata-rata titik di sekitar pusat
            let s = [0, 0, 0]; for (let i = 0; i < n; i++) { const d = len(sub(V[i], c)); if (d < radius) s = add(s, mul(N[i], 1 - d / radius)); } dirv = norm(s);
          }
        }
        hit += dab(acc, o2, c, W, { N, dir: dirv }); info.dabs++;
      });
      if (!hit) warn.push(`ops[${oi}]: cap di [${c0.map(x => +x.toFixed(3)).join(', ')}] tidak mengenai titik mana pun`);
      if (opts.yOnly) for (let i = 0; i < n; i++) V[i][1] += acc[i * 3 + 1];   // medan tinggi: x dan z tetap
      else for (let i = 0; i < n; i++) { V[i][0] += acc[i * 3]; V[i][1] += acc[i * 3 + 1]; V[i][2] += acc[i * 3 + 2]; }
      if (opts.floor !== undefined) for (let i = 0; i < n; i++) if (V[i][1] < opts.floor) V[i][1] = opts.floor;
      if (opts.ceil !== undefined) for (let i = 0; i < n; i++) if (V[i][1] > opts.ceil) V[i][1] = opts.ceil;
    });
  });

  const delta = V.map((p, i) => sub(p, start[i]));
  info.moved = delta.filter(d => len(d) > 1e-12).length; info.maxDisp = delta.reduce((m, d) => Math.max(m, len(d)), 0);
  info.tris = triCount(F);
  return { verts: V, faces: F, normals: vertexNormals(V, F), delta, info, warn };
}
function densify(path, spacing) {
  const out = [path[0]]; spacing = Math.max(1e-6, spacing);
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1], b = path[k], L = len(sub(b, a)), m = Math.floor(L / spacing);
    for (let s = 1; s <= m; s++) out.push(add(a, mul(sub(b, a), s * spacing / L)));
    if (L - m * spacing > 1e-9) out.push(b.slice());
  }
  return out;
}

// ================= MEDAN TINGGI (tahap 2) =================
const isView = v => Array.isArray(v) || ArrayBuffer.isView(v);
function isField(t) { return !!t && !Array.isArray(t.verts) && isView(t.GX) && isView(t.GZ) && isView(t.Y); }

// kisi titik sama dengan hasil dentSmooth: titik kontrol di 0, u, 1-u, 1 per tile, lalu dibagi rata per kotak
function makeField({ tile = [1, 1], cols = 1, rows = 1, level = 3, w = 1 / 3, origin = [0, 0], y = 0, present } = {}) {
  const N = Math.max(0, Math.round(level)) + 1, M = 3 * N, W = cols * M + 1, H = rows * M + 1, u = (1 - w) / 2, fr = [0, u, 1 - u, 1];
  if (!(cols >= 1 && rows >= 1)) throw new Error('sculpter: makeField butuh cols dan rows >= 1');
  if (!(w >= 0.1 && w <= 0.8)) throw new Error('sculpter: makeField w harus 0.1..0.8');
  const lat = (g, count, o0, size) => { const c = Math.min(count - 1, Math.floor(g / M)), li = g - c * M, a = Math.min(2, Math.floor(li / N)), f = (li - a * N) / N; return o0 + c * size + (fr[a] + (fr[a + 1] - fr[a]) * f) * size; };
  const GX = new Float64Array(W), GZ = new Float64Array(H);
  for (let g = 0; g < W; g++) GX[g] = lat(g, cols, origin[0], tile[0]);
  for (let g = 0; g < H; g++) GZ[g] = lat(g, rows, origin[1], tile[1]);
  const Y = new Float64Array(W * H).fill(y), pr = new Uint8Array(cols * rows).fill(1);
  if (present) { if (present.length !== cols * rows) throw new Error('sculpter: makeField present harus sepanjang cols*rows'); for (let i = 0; i < pr.length; i++) pr[i] = present[i] ? 1 : 0; }
  return { GX, GZ, Y, Y0: Y.slice(), S: y, M, cols, rows, present: pr };
}

// satu cap kuas tab Sculpt (per dt) jadi satu op sculpter. mode tab: up | down | smooth | flat | restore
function tabOp(mode, cx, cz, radius, strength, dt = 1) {
  const m = ({ up: 'raise', down: 'lower', smooth: 'smooth', flat: 'flatten', restore: 'restore' })[mode];
  if (!m) throw new Error(`sculpter: tabOp mode tidak dikenal: ${mode} (up, down, smooth, flat, restore)`);
  const st = m === 'raise' || m === 'lower' ? strength * dt : Math.min(1, strength * dt * 2);
  return { mode: m, at: [cx, 0, cz], radius, strength: st, metric: 'xz', falloff: 'smooth' };
}

// medan tinggi -> mesh quad (hanya titik sudut sel yang ada). Winding sama dengan gridMesh (normal menghadap atas).
function fieldToMesh(F) {
  const GX = F.GX, GZ = F.GZ, W = GX.length, H = GZ.length;
  if (W < 2 || H < 2) throw new Error('sculpter: medan tinggi butuh minimal 2 x 2 titik (GX, GZ)');
  if (F.Y.length !== W * H) throw new Error(`sculpter: Y harus sepanjang GX x GZ (${W * H}), dapat ${F.Y.length}`);
  const M = F.M ? Math.round(F.M) : 0;
  let cols = F.cols, rows = F.rows, present = F.present || null;
  if (M) {
    cols = cols || (W - 1) / M; rows = rows || (H - 1) / M;
    if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols * M + 1 !== W || rows * M + 1 !== H) throw new Error(`sculpter: M=${M}, cols=${cols}, rows=${rows} tidak cocok dengan ukuran kisi ${W} x ${H} (harus W = cols*M+1, H = rows*M+1)`);
    if (!present && Array.isArray(F.tiles) && F.tiles.length && F.tiles[0].ci !== undefined) { present = new Uint8Array(cols * rows); F.tiles.forEach(t => { present[t.cj * cols + t.ci] = 1; }); }
    if (present && present.length !== cols * rows) throw new Error(`sculpter: present harus sepanjang cols*rows (${cols * rows})`);
  } else if (present) throw new Error('sculpter: present butuh M (sel per tile)');
  const U = F.used;
  if (U && U.length !== W * H) throw new Error(`sculpter: used harus sepanjang ${W * H}`);
  const cellOn = (i, j) => {
    if (present) return !!present[Math.floor(j / M) * cols + Math.floor(i / M)];
    if (U) return !!(U[j * W + i] && U[j * W + i + 1] && U[(j + 1) * W + i] && U[(j + 1) * W + i + 1]);
    return true;
  };
  const need = new Uint8Array(W * H), vid = new Int32Array(W * H).fill(-1), ids = [], verts = [], faces = [], quads = [];
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) if (cellOn(i, j)) { quads.push([i, j]); need[j * W + i] = need[j * W + i + 1] = need[(j + 1) * W + i] = need[(j + 1) * W + i + 1] = 1; }
  if (!quads.length) throw new Error('sculpter: medan tinggi tidak punya sel (present / used kosong)');
  for (let gv = 0; gv < W * H; gv++) if (need[gv]) { vid[gv] = verts.length; ids.push(gv); verts.push([GX[gv % W], F.Y[gv], GZ[(gv / W) | 0]]); }
  quads.forEach(([i, j]) => faces.push([vid[j * W + i], vid[(j + 1) * W + i], vid[(j + 1) * W + i + 1], vid[j * W + i + 1]]));
  return { verts, faces, ids, vid, W, H, M, cols, rows, present };
}

function sculpterField(F, opsIn, opts = {}) {
  if (opts.subdivide) throw new Error('sculpter: opts.subdivide tidak berlaku di medan tinggi (kisi ditentukan level tile). Naikkan level lewat makeField atau tab Sculpt');
  const g = fieldToMesh(F), { ids, vid, W, H, M } = g, GX = F.GX, GZ = F.GZ;
  const ops = (Array.isArray(opsIn) ? opsIn : [opsIn]).filter(Boolean);
  if (!ops.length) throw new Error('sculpter: ops kosong');
  const cm = m => {
    if (m === undefined || m === null) return m;
    if (isView(m)) { if (m.length !== W * H) throw new Error(`sculpter: mask array medan tinggi harus sepanjang ${W * H} (W*H), dapat ${m.length}`); return Array.from(ids, gv => m[gv]); }
    if (typeof m === 'function') return (p, i) => m(p, ids[i]);
    if (m && Array.isArray(m.ids)) return { ...m, ids: m.ids.map(gv => vid[gv]).filter(v => v >= 0) };
    return m;
  };
  const ops2 = ops.map((o, oi) => {
    if (!o || typeof o !== 'object') throw new Error(`sculpter: ops[${oi}] harus objek`);
    if (o.mode === 'inflate' || o.mode === 'pinch') throw new Error(`sculpter: ops[${oi}].mode '${o.mode}' tidak berlaku di medan tinggi (titik hanya naik-turun). Pakai raise, lower, smooth, flatten, restore, grab, atau stamp`);
    const q = { ...o };
    if (q.metric === undefined) q.metric = 'xz';
    if ((q.mode === 'raise' || q.mode === 'lower' || q.mode === 'stamp') && q.dir === undefined) q.dir = [0, 1, 0];
    if (q.mode === 'flatten') q.plane = { n: [0, 1, 0], ...(F.S !== undefined ? { p: [0, F.S, 0] } : {}), ...(q.plane || {}) };
    if (q.mask !== undefined) q.mask = cm(q.mask);
    return q;
  });
  // kunci: sudut tile di garis luar grup selalu; sisanya lewat opts.lock (indeks gv) dan lockEdge (default nyala)
  const lockSet = new Set();
  if (M) adjacency(g.verts, g.faces).boundary.forEach(v => { const gv = ids[v]; if ((gv % W) % M === 0 && ((gv / W) | 0) % M === 0) lockSet.add(v); });
  const ul = opts.lock, ulSet = ul && typeof ul !== 'function' ? new Set([...ul]) : null;
  const lock = (i, p) => lockSet.has(i) || (ul ? (ulSet ? ulSet.has(ids[i]) : !!ul(ids[i], p)) : false);
  const opts2 = { ...opts, yOnly: true, lock, mask: cm(opts.mask), lockEdge: opts.lockEdge !== false, budget: false };
  const target = { verts: g.verts, faces: g.faces, orig: ids.map(gv => [GX[gv % W], F.Y0 ? F.Y0[gv] : F.Y[gv], GZ[(gv / W) | 0]]) };
  const r = sculpter(target, ops2, opts2);
  const Y = Float64Array.from(F.Y), changed = new Uint8Array(W * H);
  r.verts.forEach((p, i) => { const gv = ids[i]; if (Math.abs(p[1] - F.Y[gv]) > 1e-12) { Y[gv] = p[1]; changed[gv] = 1; } });
  let tiles = null;
  if (M) {
    tiles = [];
    for (let cj = 0; cj < g.rows; cj++) for (let ci = 0; ci < g.cols; ci++) {
      if (g.present && !g.present[cj * g.cols + ci]) continue;
      const heights = {};
      for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) { const gv = (cj * M + j) * W + ci * M + i; if (changed[gv]) heights['Q' + i + '_' + j] = Y[gv]; }
      tiles.push({ ci, cj, heights });
    }
  }
  const normalAt = (gi, gj) => { const v = vid[gj * W + gi]; return v >= 0 ? r.normals[v] : [0, 1, 0]; };
  const info = { ...r.info, changedPoints: changed.reduce((s, v) => s + v, 0), points: ids.length };
  return { Y, changed, W, H, tiles, normalAt, ids, vid, verts: r.verts, faces: r.faces, normals: r.normals, delta: r.delta, info, warn: r.warn };
}

// ================= PRESET (tahap 3) =================
const EASE = t => t * t * (3 - 2 * t);
const ZONES = { nw: [0, 0], n: [1, 0], ne: [2, 0], w: [0, 1], c: [1, 1], e: [2, 1], sw: [0, 2], s: [1, 2], se: [2, 2] };
const zoneBase = (z, a, b) => Object.keys(ZONES).some(k => z[k] && a >= ZONES[k][0] && a <= ZONES[k][0] + 1 && b >= ZONES[k][1] && b <= ZONES[k][1] + 1);

function presetCtx(F, what) {
  const g = fieldToMesh(F);
  if (!g.M) throw new Error(`sculpter: preset '${what}' butuh medan bertile (M, cols, rows). Buat dengan makeField`);
  if (g.M % 3) throw new Error(`sculpter: M harus kelipatan 3 (dapat ${g.M})`);
  return { g, W: g.W, H: g.H, M: g.M, N: g.M / 3, cols: g.cols, rows: g.rows, present: g.present };
}
const tileOk = (c, ci, cj) => ci >= 0 && cj >= 0 && ci < c.cols && cj < c.rows && (!c.present || !!c.present[cj * c.cols + ci]);
function normTiles(list, c, what) {
  if (!Array.isArray(list) || !list.length) throw new Error(`sculpter: preset '${what}' butuh tiles: [{ci,cj}...]`);
  const seen = new Set(), out = [];
  list.forEach((t, k) => {
    const ci = Array.isArray(t) ? t[0] : t && t.ci, cj = Array.isArray(t) ? t[1] : t && t.cj;
    if (!Number.isInteger(ci) || !Number.isInteger(cj)) throw new Error(`sculpter: tiles[${k}] harus { ci, cj } bilangan bulat`);
    if (!tileOk(c, ci, cj)) throw new Error(`sculpter: tiles[${k}] (${ci}, ${cj}) tidak ada di medan`);
    const key = cj * c.cols + ci; if (!seen.has(key)) { seen.add(key); out.push({ ci, cj }); }
  });
  return out;
}
// hasil preset dibentuk sama dengan hasil sculpter(medan)
function fieldOut(F, c, Ynew, extra, all) {
  const { W, H, M } = c, changed = new Uint8Array(W * H); let cp = 0;
  for (let gv = 0; gv < W * H; gv++) if (all ? c.g.vid[gv] >= 0 : Math.abs(Ynew[gv] - F.Y[gv]) > 1e-12) { changed[gv] = 1; cp++; }   // all: kisi baru, semua titik yang dipakai mesh
  const tiles = [];
  for (let cj = 0; cj < c.rows; cj++) for (let ci = 0; ci < c.cols; ci++) {
    if (!tileOk(c, ci, cj)) continue;
    const heights = {};
    for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) { const gv = (cj * M + j) * W + ci * M + i; if (changed[gv]) heights['Q' + i + '_' + j] = Ynew[gv]; }
    tiles.push({ ci, cj, heights });
  }
  const g2 = fieldToMesh({ ...F, Y: Ynew }), normals = vertexNormals(g2.verts, g2.faces);
  const normalAt = (gi, gj) => { const v = g2.vid[gj * W + gi]; return v >= 0 ? normals[v] : [0, 1, 0]; };
  return { Y: Ynew, changed, W, H, tiles, normalAt, ids: g2.ids, vid: g2.vid, verts: g2.verts, faces: g2.faces, normals, info: { changedPoints: cp, points: g2.ids.length, ...extra }, warn: [], field: { ...F, Y: Ynew } };
}
const loc3 = (g, N) => { const a = Math.min(2, Math.floor(g / N)); return [a, (g - a * N) / N]; };

// jalur cepat (hanya di salinan editor ini): tanpa fieldToMesh dan vertexNormals, karena editor hanya memakai field.Y dan menghitung normal sendiri.
function fastCtx(F) { const M = Math.round(F.M); if (!M || M % 3) throw new Error('sculpter: preset cepat butuh medan bertile (M kelipatan 3)'); return { W: F.GX.length, H: F.GZ.length, M, N: M / 3, cols: F.cols, rows: F.rows, present: F.present || null }; }
function presetDent(F, spec, fast) {
  const c = fast ? fastCtx(F) : presetCtx(F, 'dent'), { W, H, M, N } = c, tiles = normTiles(spec.tiles, c, 'dent');
  const d = Number(spec.depth); if (!(d > 0)) throw new Error("sculpter: preset 'dent' butuh depth > 0 (meter)");
  const dir = spec.up ? 1 : -1, zones = spec.zones || { c: true };
  if (!Object.keys(ZONES).some(k => zones[k])) throw new Error("sculpter: preset 'dent' zones minimal satu zona");
  const sel = new Set(tiles.map(t => t.cj * c.cols + t.ci)), isSel = (ci, cj) => ci >= 0 && cj >= 0 && ci < c.cols && cj < c.rows && sel.has(cj * c.cols + ci);
  const acc = new Float64Array(W * H), cnt = new Uint8Array(W * H);
  tiles.forEach(t => {
    const mg = spec.join === false ? {} : { n: isSel(t.ci, t.cj - 1), s: isSel(t.ci, t.cj + 1), w: isSel(t.ci - 1, t.cj), e: isSel(t.ci + 1, t.cj) };
    const Hc = [];   // titik kontrol Hc[b][a], sama dengan buildDent
    for (let b = 0; b < 4; b++) { Hc.push([]); for (let a = 0; a < 4; a++) {
      let h = 0;
      if (zoneBase(zones, a, b)) h = dir * d;
      else if (b === 0 && a >= 1 && a <= 2 && mg.n) h = dir * d;
      else if (b === 3 && a >= 1 && a <= 2 && mg.s) h = dir * d;
      else if (a === 0 && b >= 1 && b <= 2 && mg.w) h = dir * d;
      else if (a === 3 && b >= 1 && b <= 2 && mg.e) h = dir * d;
      Hc[b].push(h);
    } }
    for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) {
      const [a, u] = loc3(i, N), [b, w] = loc3(j, N), su = EASE(u), sw = EASE(w);
      const y = (1 - su) * (1 - sw) * Hc[b][a] + su * (1 - sw) * Hc[b][a + 1] + (1 - su) * sw * Hc[b + 1][a] + su * sw * Hc[b + 1][a + 1];
      const gv = (t.cj * M + j) * W + t.ci * M + i; acc[gv] += y; cnt[gv]++;
    }
  });
  let base = null;
  if (spec.set) { base = spec.base !== undefined ? Number(spec.base) : F.S; if (!Number.isFinite(base)) throw new Error("sculpter: preset 'dent' set:true butuh base (atau field.S)"); }
  const Y = Float64Array.from(F.Y);
  for (let gv = 0; gv < W * H; gv++) if (cnt[gv]) Y[gv] = (base === null ? F.Y[gv] : base) + acc[gv] / cnt[gv];
  if (fast) return { Y, field: { ...F, Y } };
  return fieldOut(F, c, Y, { preset: 'dent', tiles: tiles.length });
}

function presetFlatten(F, spec) {
  const c = presetCtx(F, 'flatten'), { W, H, M } = c, tiles = normTiles(spec.tiles, c, 'flatten');
  const to = spec.to !== undefined ? Number(spec.to) : F.S; if (!Number.isFinite(to)) throw new Error("sculpter: preset 'flatten' butuh to (atau field.S)");
  const amount = spec.amount === undefined ? 1 : Math.min(1, Math.max(0, Number(spec.amount))), keepEdge = spec.keepEdge !== false;
  const sel = new Set(tiles.map(t => t.cj * c.cols + t.ci)), Y = Float64Array.from(F.Y);
  tiles.forEach(t => {
    for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) {
      let shared = false;
      if (keepEdge) for (const dx of (i === 0 ? [-1, 0] : i === M ? [0, 1] : [0])) for (const dz of (j === 0 ? [-1, 0] : j === M ? [0, 1] : [0])) {
        if ((dx || dz) && tileOk(c, t.ci + dx, t.cj + dz) && !sel.has((t.cj + dz) * c.cols + t.ci + dx)) shared = true;
      }
      if (shared) continue;
      const gv = (t.cj * M + j) * W + t.ci * M + i; Y[gv] = F.Y[gv] + (to - F.Y[gv]) * amount;
    }
  });
  return fieldOut(F, c, Y, { preset: 'flatten', tiles: tiles.length });
}

function presetRamp(F, spec) {
  const c = presetCtx(F, 'ramp'), { W, H, M, N } = c, dir = spec.dir;
  if (!['n', 'e', 's', 'w'].includes(dir)) throw new Error("sculpter: preset 'ramp' dir harus 'n', 'e', 's', atau 'w'");
  const R = Math.round(spec.rows), Wr = Math.round(spec.cols || 1);
  if (!(R >= 1) || !(Wr >= 1)) throw new Error("sculpter: preset 'ramp' rows dan cols minimal 1");
  if (!Array.isArray(spec.start) || !Number.isInteger(spec.start[0]) || !Number.isInteger(spec.start[1])) throw new Error("sculpter: preset 'ramp' butuh start: [ci, cj]");
  const S = spec.S !== undefined ? Number(spec.S) : F.S; if (!Number.isFinite(S)) throw new Error("sculpter: preset 'ramp' butuh S (tinggi tanah, atau field.S)");
  const bankIn = spec.banks === 'in', [i0, j0] = spec.start;
  const tileAt = (r, cc) => dir === 'e' ? [i0 + r, j0 + cc] : dir === 'w' ? [i0 - r, j0 + cc] : dir === 's' ? [i0 + cc, j0 + r] : [i0 + cc, j0 - r];
  const need = (ci, cj, what) => { if (!tileOk(c, ci, cj)) throw new Error(`sculpter: preset 'ramp' butuh tile (${ci}, ${cj}) (${what}) yang tidak ada di medan`); };
  for (let r = 0; r < R; r++) for (let cc = 0; cc < Wr; cc++) { const t = tileAt(r, cc); need(t[0], t[1], 'tanjakan baris ' + r + ' kolom ' + cc); }
  const tsx = ci => F.GX[(ci + 1) * M] - F.GX[ci * M], tsz = cj => F.GZ[(cj + 1) * M] - F.GZ[cj * M];
  const t00 = tileAt(0, 0), u = (F.GX[t00[0] * M + N] - F.GX[t00[0] * M]) / tsx(t00[0]);
  const fr = [0, u, 1 - u, 1];
  // profil sisi target: 4 titik kontrol per kolom di tepi yang menempel baris pertama
  const edgeDepth = cc => {
    const t = tileAt(0, cc), out = [];
    for (let k = 0; k < 4; k++) {
      const idx = k * N, gi = t[0] * M + (dir === 'e' ? 0 : dir === 'w' ? M : idx), gj = t[1] * M + (dir === 's' ? 0 : dir === 'n' ? M : idx);
      out.push(S - F.Y[gj * W + gi]);
    }
    return out;
  };
  let D = spec.depth !== undefined ? Number(spec.depth) : null, pfCol;
  if (spec.profiles) {
    if (!(D > 0)) throw new Error("sculpter: preset 'ramp' dengan profiles butuh depth > 0");
    if (spec.profiles.length !== Wr || spec.profiles.some(p => !Array.isArray(p) || p.length !== 4)) throw new Error(`sculpter: profiles harus ${Wr} kolom x 4 nilai`);
    pfCol = spec.profiles.map(p => p.slice());
  } else {
    const ed = []; for (let cc = 0; cc < Wr; cc++) ed.push(edgeDepth(cc));
    const depths = ed.map(e => Math.max(...e));
    if (D === null) D = Math.max(...depths);
    if (!(D > 0.01)) throw new Error("sculpter: preset 'ramp' tidak bisa membaca kedalaman target (tepi target belum turun). Beri depth, atau buat lekukan dulu dengan preset 'dent'");
    const colDepth = depths.map(dp => (dp > 0.01 ? dp : D));
    pfCol = ed.map((e, k) => (depths[k] > 0.01 ? e.map(x => Math.max(0, Math.min(1, x / D))) : [0, 1, 1, 0].map(x => x * colDepth[k] / D)));
    for (let k = 0; k + 1 < Wr; k++) { const sv = Math.max(pfCol[k][3], pfCol[k + 1][0], ((colDepth[k] + colDepth[k + 1]) / 2) / D); pfCol[k][3] = sv; pfCol[k + 1][0] = sv; }
  }
  // rumus doRamp
  const ss = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const Lw = bankIn ? Math.min(1, Math.max(0.5, 0.4 * R)) : Math.max(0.75, 0.6 * R);
  const fD = lam => 1 - ss(lam / R), mm = lam => ss(lam / Lw);
  const Qf = bankIn ? (x => ss(Math.min(x, Wr - x) / u)) : (x => (x < 0 ? 1 - ss(-x) : x > Wr ? 1 - ss(x - Wr) : 1));
  const Hat = (lam, x, pf) => -D * fD(lam) * ((1 - mm(lam)) * pf + mm(lam) * Qf(x));
  const latInterp = (vals, t) => { let k = 0; while (k < 2 && t > fr[k + 1]) k++; const e = EASE((t - fr[k]) / (fr[k + 1] - fr[k])); return vals[k] * (1 - e) + vals[k + 1] * e; };
  const Y = Float64Array.from(F.Y); let tilesDone = 0, banks = 0;
  const doTile = (r, cc, pfOf) => {
    const [ci, cj] = tileAt(r, cc), pv = [0, 1, 2, 3].map(pfOf), x0 = F.GX[ci * M], z0 = F.GZ[cj * M], sx = tsx(ci), sz = tsz(cj);
    for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) {
      const tx = (F.GX[ci * M + i] - x0) / sx, tz = (F.GZ[cj * M + j] - z0) / sz;
      const a = dir === 'e' ? tx : dir === 'w' ? 1 - tx : dir === 's' ? tz : 1 - tz, l = (dir === 'e' || dir === 'w') ? tz : tx;
      Y[(cj * M + j) * W + ci * M + i] = S + Hat(r + a, cc + l, latInterp(pv, l));
    }
    tilesDone++;
  };
  for (let r = 0; r < R; r++) for (let cc = 0; cc < Wr; cc++) doTile(r, cc, j => pfCol[cc][j]);
  if (!bankIn && spec.banks !== 'none') for (let r = 0; r < R; r++) {
    const lo = tileAt(r, -1), hi = tileAt(r, Wr);
    if (tileOk(c, lo[0], lo[1])) { doTile(r, -1, j => (j === 3 ? pfCol[0][0] : 0)); banks++; }
    if (tileOk(c, hi[0], hi[1])) { doTile(r, Wr, j => (j === 0 ? pfCol[Wr - 1][3] : 0)); banks++; }
  }
  return fieldOut(F, c, Y, { preset: 'ramp', tiles: tilesDone, banks, depth: D, dir });
}

// ---------- lebar dasar + level haluskan (padanan act.setWidth / act.setLevel di action_dent) ----------
// Bentuk tiap tile hanya diwakili 4 x 4 titik kontrol (indeks kisi a*N, N = M/3). Lebar dasar w dan level L (N = L + 1) cuma menentukan letak dan jumlah
// titik di antaranya, yang diisi smoothstep per sel (rumus sama dengan presetDent / dentSmooth). Ganti lebar atau level = baca titik kontrol, bangun kisi
// baru (makeField), isi ulang dari titik kontrol itu. Tinggi titik kontrol TIDAK berubah. Kisi dipakai bersama semua tile: berlaku untuk seluruh medan.
// Pahatan bebas (kuas) di antara titik kontrol hilang saat isi ulang; refield() melaporkan besarnya (deviation / lossy).
const REFIELD_MAX_LEVEL = 7;
function fieldLayout(F) {
  if (!isField(F)) throw new Error('sculpter: fieldLayout butuh medan tinggi (makeField)');
  const M = Math.round(F.M || 0);
  if (!M || M % 3) throw new Error(`sculpter: fieldLayout butuh medan bertile (M kelipatan 3), dapat M=${F.M}`);
  const N = M / 3, GX = F.GX, GZ = F.GZ, tx = GX[M] - GX[0], tz = GZ[M] - GZ[0];
  if (!(tx > 0 && tz > 0)) throw new Error('sculpter: fieldLayout: ukuran tile tidak valid');
  return { M, N, level: N - 1, width: 1 - 2 * (GX[N] - GX[0]) / tx, tile: [tx, tz], origin: [GX[0], GZ[0]], cols: F.cols || (GX.length - 1) / M, rows: F.rows || (GZ.length - 1) / M };
}
// titik kontrol Hc[b][a] satu tile, relatif terhadap base (sama dengan readCtrl: titik di indeks N*a, N*b)
function readControls(Ysrc, c, ci, cj, base) {
  const Hc = [];
  for (let b = 0; b < 4; b++) { Hc.push([]); for (let a = 0; a < 4; a++) Hc[b].push(Ysrc[(cj * c.M + b * c.N) * c.W + ci * c.M + a * c.N] - base); }
  return Hc;
}
// nilai (M+1) x (M+1) titik satu tile dari titik kontrol (smoothstep bilinear per sel, rumus sama dengan presetDent)
function synthTile(Hc, N) {
  const M = 3 * N, s = M + 1, out = new Float64Array(s * s);
  for (let j = 0; j <= M; j++) for (let i = 0; i <= M; i++) {
    const [a, u] = loc3(i, N), [b, w] = loc3(j, N), su = EASE(u), sw = EASE(w);
    out[j * s + i] = (1 - su) * (1 - sw) * Hc[b][a] + su * (1 - sw) * Hc[b][a + 1] + (1 - su) * sw * Hc[b + 1][a] + su * sw * Hc[b + 1][a + 1];
  }
  return out;
}
// medan baru dengan lebar dan / atau level lain, titik kontrol sama. Kembalikan { field, same, from, to, deviation, lossy }.
function refield(F, o = {}) {
  const c = presetCtx(F, 'refield'), L = fieldLayout(F), base = Number.isFinite(F.S) ? F.S : 0, has = v => v !== undefined && v !== null;
  const w2 = has(o.width) ? Number(o.width) : L.width, lv2 = has(o.level) ? Math.round(Number(o.level)) : L.level;
  if (has(o.width) && !(w2 >= 0.1 - 1e-9 && w2 <= 0.8 + 1e-9)) throw new Error(`sculpter: lebar dasar harus 0.1..0.8 (dapat ${o.width})`);
  if (!(lv2 >= 0 && lv2 <= REFIELD_MAX_LEVEL)) throw new Error(`sculpter: level haluskan harus 0..${REFIELD_MAX_LEVEL} (dapat ${o.level})`);
  const wUse = Math.min(0.8, Math.max(0.1, w2)), from = { width: L.width, level: L.level };
  if (Math.abs(wUse - L.width) < 1e-9 && lv2 === L.level) return { field: F, same: true, from, to: { width: L.width, level: L.level }, deviation: 0, lossy: false };
  const G = makeField({ tile: L.tile, cols: c.cols, rows: c.rows, level: lv2, w: wUse, origin: L.origin, y: base, present: c.present });
  const each = fn => { for (let cj = 0; cj < c.rows; cj++) for (let ci = 0; ci < c.cols; ci++) if (tileOk(c, ci, cj)) fn(ci, cj); };
  // kehilangan: selisih terbesar antara medan sekarang dan bentuk yang bisa dibangun ulang dari titik kontrolnya saja
  let dev = 0;
  each((ci, cj) => {
    const v = synthTile(readControls(F.Y, c, ci, cj, base), c.N);
    for (let j = 0; j <= c.M; j++) for (let i = 0; i <= c.M; i++) { const d = Math.abs(base + v[j * (c.M + 1) + i] - F.Y[(cj * c.M + j) * c.W + ci * c.M + i]); if (d > dev) dev = d; }
  });
  const Wn = G.GX.length, Mn = G.M, Nn = lv2 + 1;
  const resample = Ysrc => {
    const acc = new Float64Array(G.Y.length), cnt = new Uint8Array(G.Y.length), Yn = new Float64Array(G.Y.length).fill(base);
    each((ci, cj) => {
      const v = synthTile(readControls(Ysrc, c, ci, cj, base), Nn);
      for (let j = 0; j <= Mn; j++) for (let i = 0; i <= Mn; i++) { const gv = (cj * Mn + j) * Wn + ci * Mn + i; acc[gv] += v[j * (Mn + 1) + i]; cnt[gv]++; }
    });
    for (let gv = 0; gv < Yn.length; gv++) if (cnt[gv]) Yn[gv] = base + acc[gv] / cnt[gv];
    return Yn;
  };
  // Pahatan bebas (kuas) tidak hilang: selisih (residual) antara Y dan bentuk yang bisa dibangun dari titik kontrol disalin ke kisi baru
  // lewat interpolasi bilinear, lalu ditambahkan ke bentuk titik kontrol di kisi baru. Tanpa pahatan bebas residual = 0, hasil sama dengan cara lama.
  const GXo = F.GX, GZo = F.GZ, Wo = GXo.length, Ho = GZo.length;
  const findI = (arr, v) => { let a = 0, b = arr.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (arr[m] <= v) a = m; else b = m - 1; } return a; };
  const resample2 = Ysrc => {
    const aO = new Float64Array(Wo * Ho), cO = new Uint8Array(Wo * Ho), aN = new Float64Array(G.Y.length), cN = new Uint8Array(G.Y.length);
    each((ci, cj) => {
      const Hc = readControls(Ysrc, c, ci, cj, base), vo = synthTile(Hc, c.N), vn = synthTile(Hc, Nn);
      for (let j = 0; j <= c.M; j++) for (let i = 0; i <= c.M; i++) { const gv = (cj * c.M + j) * Wo + ci * c.M + i; aO[gv] += vo[j * (c.M + 1) + i]; cO[gv]++; }
      for (let j = 0; j <= Mn; j++) for (let i = 0; i <= Mn; i++) { const gv = (cj * Mn + j) * Wn + ci * Mn + i; aN[gv] += vn[j * (Mn + 1) + i]; cN[gv]++; }
    });
    const res = new Float64Array(Wo * Ho);
    for (let gv = 0; gv < res.length; gv++) res[gv] = Ysrc[gv] - base - (cO[gv] ? aO[gv] / cO[gv] : 0);
    const Yn2 = new Float64Array(G.Y.length).fill(base);
    for (let gj = 0; gj < G.GZ.length; gj++) {
      const z = G.GZ[gj], j0 = findI(GZo, z), tz = Math.min(1, Math.max(0, (z - GZo[j0]) / (GZo[j0 + 1] - GZo[j0])));
      for (let gi = 0; gi < Wn; gi++) {
        const gv = gj * Wn + gi, x = G.GX[gi], i0 = findI(GXo, x), tx = Math.min(1, Math.max(0, (x - GXo[i0]) / (GXo[i0 + 1] - GXo[i0])));
        const r = (res[j0 * Wo + i0] * (1 - tx) + res[j0 * Wo + i0 + 1] * tx) * (1 - tz) + (res[(j0 + 1) * Wo + i0] * (1 - tx) + res[(j0 + 1) * Wo + i0 + 1] * tx) * tz;
        Yn2[gv] = base + (cN[gv] ? aN[gv] / cN[gv] : 0) + r;
      }
    }
    return Yn2;
  };
  const Yn = resample2(F.Y), Y0n = F.Y0 && F.Y0.length === F.Y.length ? resample2(F.Y0) : Yn.slice();
  return { field: { ...G, Y: Yn, Y0: Y0n }, same: false, from, to: { width: wUse, level: lv2 }, deviation: dev, lossy: false, kept: dev > 1e-6 };
}

function preset(field, spec = {}) {
  if (!isField(field)) throw new Error('sculpter: preset butuh medan tinggi { GX, GZ, Y, M, cols, rows ... } (makeField)');
  if (!spec || typeof spec !== 'object') throw new Error('sculpter: preset butuh spec { type, ... }');
  const type = spec.type, lat = type === 'width' || type === 'level', has = v => v !== undefined && v !== null;
  if (type === 'width' && !has(spec.width)) throw new Error("sculpter: preset 'width' butuh width (0.1..0.8)");
  if (type === 'level' && !has(spec.level)) throw new Error("sculpter: preset 'level' butuh level (0..7)");
  if (spec.fast && type === 'dent' && !has(spec.width) && !has(spec.level)) return presetDent(field, spec, true);
  const rl = has(spec.width) || has(spec.level) ? refield(field, { width: spec.width, level: spec.level }) : null;
  const F = rl ? rl.field : field, moved = !!rl && !rl.same;
  let r;
  if (lat) r = fieldOut(F, presetCtx(F, type), F.Y, { preset: type, same: !moved }, true);   // hanya ganti kisi: semua titik dikembalikan
  else if (type === 'dent') r = presetDent(F, spec);
  else if (type === 'flatten') r = presetFlatten(F, spec);
  else if (type === 'ramp') r = presetRamp(F, spec);
  else throw new Error(`sculpter: preset type tidak dikenal: ${type} (dent, ramp, flatten, width, level)`);
  if (!moved) return r;
  if (!lat) { const { changedPoints, points, ...rest } = r.info; r = fieldOut(r.field, presetCtx(r.field, type), r.Y, rest, true); }   // kisi berubah: tandai semua titik
  r.info = { ...r.info, relattice: true, from: rl.from, to: rl.to, deviation: rl.deviation, lossy: rl.lossy };
  if (rl.lossy) r.warn.push(`kisi diganti (lebar ${rl.from.width.toFixed(2)} -> ${rl.to.width.toFixed(2)}, level ${rl.from.level} -> ${rl.to.level}): pahatan bebas di antara titik kontrol hilang (selisih terbesar ${rl.deviation.toFixed(4)})`);
  return r;
}

// ================= BUKIT (banyak tile, satu puncak) =================
// Murni data. Tinggi tiap titik kontrol 4 x 4 per tile dihitung dari JARAK ke tepi luar seleksi (bukan ke pusat), jadi tepi luar selalu 0 walau bentuk seleksi
// tidak bulat (plus, L, memanjang). Puncak = titik kontrol yang paling jauh dari tepi. Profil kubah cosine: s = 0.5 - 0.5 cos(pi t), t = jarak / jarak terjauh.
// steep (p): tinggi = s^p. p = 1 kubah biasa, p > 1 puncak makin lancip dan kaki makin landai, p < 1 puncak makin datar.
//   tiles  [{ x0, x1, z0, z1 }] dunia, petak berukuran sama dan sejajar        w  lebar dasar 0.1..0.8 (posisi titik kontrol 0, u, 1-u, 1 per tile)
//   -> { P: [4 x 4 per tile, 0..1], links: [{ n, e, s, w }] (sisi yang punya tetangga di seleksi), peak: { x, z }, D (jarak terjauh), count }
function hillPlan({ tiles, w = 1 / 3, steep = 1, level } = {}) {
  if (!Array.isArray(tiles) || !tiles.length) throw new Error('sculpter: hillPlan butuh tiles [{x0,x1,z0,z1}...]');
  if (!(w >= 0.1 - 1e-9 && w <= 0.8 + 1e-9)) throw new Error(`sculpter: hillPlan w harus 0.1..0.8 (dapat ${w})`);
  const p = Number(steep); if (!(p > 0 && p <= 16)) throw new Error(`sculpter: hillPlan steep harus > 0 dan <= 16 (dapat ${steep})`);
  const near = (a, b) => Math.abs(a - b) < 0.01;
  const adj = (A, B, sd) => sd === 'e' ? near(A.x1, B.x0) && near(A.z0, B.z0) && near(A.z1, B.z1)
    : sd === 'w' ? near(A.x0, B.x1) && near(A.z0, B.z0) && near(A.z1, B.z1)
    : sd === 's' ? near(A.z1, B.z0) && near(A.x0, B.x0) && near(A.x1, B.x1)
    : near(A.z0, B.z1) && near(A.x0, B.x0) && near(A.x1, B.x1);
  const links = tiles.map((A, i) => { const o = {}; ['n', 'e', 's', 'w'].forEach(sd => { o[sd] = tiles.some((B, j) => j !== i && adj(A, B, sd)); }); return o; });
  const seg = [];   // tepi luar seleksi: sisi tile yang tidak punya tetangga di seleksi
  tiles.forEach((A, i) => {
    if (!links[i].n) seg.push([A.x0, A.z0, A.x1, A.z0]);
    if (!links[i].s) seg.push([A.x0, A.z1, A.x1, A.z1]);
    if (!links[i].w) seg.push([A.x0, A.z0, A.x0, A.z1]);
    if (!links[i].e) seg.push([A.x1, A.z0, A.x1, A.z1]);
  });
  const segDist = (x, z, q) => {
    const dx = q[2] - q[0], dz = q[3] - q[1], l2 = dx * dx + dz * dz, t = l2 > 0 ? Math.max(0, Math.min(1, ((x - q[0]) * dx + (z - q[1]) * dz) / l2)) : 0;
    return Math.hypot(x - (q[0] + t * dx), z - (q[1] + t * dz));
  };
  const dist = (x, z) => { let best = Infinity; seg.forEach(q => { const d = segDist(x, z, q); if (d < best) best = d; }); return best; };
  const u = (1 - w) / 2, fr = [0, u, 1 - u, 1];
  const ctrlPts = [];   // [tile][b][a] -> [x, z]
  tiles.forEach(A => ctrlPts.push(fr.map(fb => fr.map(fa => [A.x0 + fa * (A.x1 - A.x0), A.z0 + fb * (A.z1 - A.z0)]))));
  const raw = ctrlPts.map(g => g.map(r => r.map(c => dist(c[0], c[1]))));   // jarak keras ke tepi luar (hanya untuk skala)
  let D = 0; raw.forEach(g => g.forEach(r => r.forEach(d => { if (d > D) D = d; })));
  if (!(D > 1e-9)) throw new Error('sculpter: hillPlan: seleksi tidak punya bagian dalam (semua titik di tepi)');
  // Jarak LUNAK (soft-min) ke tepi luar: fungsi kontinu dan mulus di mana pun. Jarak keras punya lipatan di sumbu tengah
  // (diagonal kotak, punggung bukit), dan lipatan itu yang tampak sebagai sisi bersudut. Di tepi luar nilainya tetap 0.
  const K = 5 / D;
  const soft = (x, z) => {
    let m = Infinity; const ds = seg.map(q => { const d = segDist(x, z, q); if (d < m) m = d; return d; });
    let sum = 0; for (let i = 0; i < ds.length; i++) sum += Math.exp(-K * (ds[i] - m));
    return Math.max(0, m - Math.log(sum) / K);
  };
  let sx = 0, sz = 0, n = 0;   // puncak = rata-rata titik kontrol yang paling jauh dari tepi
  tiles.forEach((A, i) => fr.forEach((fb, b) => fr.forEach((fa, a) => { if (raw[i][b][a] > D - 1e-9) { sx += ctrlPts[i][b][a][0]; sz += ctrlPts[i][b][a][1]; n++; } })));
  const peak = { x: sx / n, z: sz / n };
  // skala: level 0 -> permukaan = kisi titik kontrol, jadi titik kontrol tertinggi = 1. Level > 0 -> titik tertinggi permukaan halus = 1.
  let Ds = 0;
  ctrlPts.forEach(g => g.forEach(r => r.forEach(c => { const d = soft(c[0], c[1]); if (d > Ds) Ds = d; })));
  if (level === undefined || Math.round(level) > 0) {
    const d0 = soft(peak.x, peak.z); if (d0 > Ds) Ds = d0;
    tiles.forEach(A => { for (let j = 0; j <= 6; j++) for (let i = 0; i <= 6; i++) { const d = soft(A.x0 + (A.x1 - A.x0) * i / 6, A.z0 + (A.z1 - A.z0) * j / 6); if (d > Ds) Ds = d; } });
  }
  if (!(Ds > 1e-9)) Ds = D;
  // fn(x, z) -> 0..1, kontinu. Profil kubah cosine pada jarak lunak, lalu dipangkatkan steep.
  const fn = (x, z) => {
    const d = soft(x, z); if (d <= 1e-9) return 0;
    const t = Math.min(1, d / Ds), s = 0.5 - 0.5 * Math.cos(Math.PI * t);
    return Math.pow(s, p);
  };
  const P = ctrlPts.map(g => g.map(r => r.map(c => fn(c[0], c[1]))));   // titik kontrol = nilai fn, jadi turun level tetap setia
  return { P, links, peak, D, count: tiles.length, fn };
}

// ================= BLOB =================
const blobTopoCache = {};
function blobTopo(n) {
  if (blobTopoCache[n]) return blobTopoCache[n];
  const m = n + 1, id = new Map(), U = [];
  const vid = (a, b, c) => {
    const k = (a * m + b) * m + c; let i = id.get(k);
    if (i === undefined) {
      i = U.length; id.set(k, i);
      const x = a / n * 2 - 1, y = b / n * 2 - 1, z = c / n * 2 - 1, x2 = x * x, y2 = y * y, z2 = z * z;   // kubus -> bola (rumus bola-kubus)
      U.push([x * Math.sqrt(1 - y2 / 2 - z2 / 2 + y2 * z2 / 3), y * Math.sqrt(1 - z2 / 2 - x2 / 2 + z2 * x2 / 3), z * Math.sqrt(1 - x2 / 2 - y2 / 2 + x2 * y2 / 3)]);
    }
    return i;
  };
  const Q = [];
  for (let a = 0; a < 3; a++) for (let sd = 0; sd < 2; sd++) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    const pt = (i, j) => { const q = [0, 0, 0]; q[a] = sd * n; q[u] = i; q[v] = j; return vid(q[0], q[1], q[2]); };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const p00 = pt(i, j), p10 = pt(i + 1, j), p11 = pt(i + 1, j + 1), p01 = pt(i, j + 1);
      Q.push(sd ? [p00, p10, p11, p01] : [p00, p01, p11, p10]);
    }
  }
  return (blobTopoCache[n] = { n, U, Q });
}
// elips seukuran kotak tile (cols x rows tile); titik tidak boleh di bawah lantai S. level 1..6 -> n = 2^level segmen per sisi kubus (titik 6n^2 + 2)
function blobMesh({ cols = 1, rows = 1, tile = [1, 1], origin = [0, 0], S = 0, level = 3, hMul = 1 } = {}) {
  const lv = Math.round(level); if (!(lv >= 1 && lv <= 6)) throw new Error('sculpter: blobMesh level harus 1..6');
  if (!(cols >= 1 && rows >= 1) || !(tile[0] > 0 && tile[1] > 0)) throw new Error('sculpter: blobMesh butuh cols, rows >= 1 dan tile > 0');
  const tp = blobTopo(Math.pow(2, lv)), W = cols * tile[0], Dp = rows * tile[1], Hh = Math.max(0.1, hMul) * Math.min(W, Dp);
  const cx = origin[0] + W / 2, cz = origin[1] + Dp / 2, verts = [], fu = [], fv = [];
  tp.U.forEach(u => {
    const x = cx + u[0] * W / 2, z = cz + u[2] * Dp / 2, y = Math.max(S, S + Hh / 2 + u[1] * Hh / 2);
    verts.push([x, y, z]); fu.push(Math.min(1, Math.max(0, (x - origin[0]) / W))); fv.push(Math.min(1, Math.max(0, (z - origin[1]) / Dp)));
  });
  return { verts, faces: tp.Q.map(q => q.slice()), fu, fv, n: tp.n, S, info: { points: verts.length, faces: tp.Q.length, W, D: Dp, H: Hh } };
}
function blobGrounded(mesh, S, touch = 0.05) {
  let m = Infinity; mesh.verts.forEach(p => { if (p[1] < m) m = p[1]; });
  const gap = m - S; return { ok: gap <= touch, gap };
}


// ================= TILE MESH =================
// Mesh satu tile (lekukan / gundukan / rata) sebagai DATA murni, padanan buildDent (level 0) dan buildDent + dentSmooth (level > 0) di action_dent.js.
//   const m = tileMesh({ box:[x0,z0,x1,z1], top, y0, H, w, level, up, merged, skin });
//     box     [x0, z0, x1, z1] dunia          top   tinggi permukaan dasar (H relatif ke sini)      y0   tinggi alas
//     H       4 x 4 tinggi titik kontrol relatif top, H[b][a] (b = baris z, a = kolom x)           w    lebar dasar 0.1..0.8 (default 1/3)
//     level   0 = kisi dasar (titik G / B / C), >= 1 = dihaluskan N = level + 1 (titik Q / R)       up   gundukan (alas rata) / lekukan (alas ikut H)
//     merged  { n, e, s, w }: true = sisi tersambung tetangga, tanpa dinding (juga tanpa titik alas)
//     skin    { top:[u0,v0,u1,v1], side:{ n, e, s, w: [u0,v0,u1,v1] } }   UV persegi untuk atas dan tiap dinding (yang dibaca readSkin)
//   -> { vertices:{ kunci:[x,y,z] }, faces:[{ vertices:[kunci...], uv:{ kunci:[u,v] }, side: null | 'n'|'e'|'s'|'w' }], level, H }
//   Mesh dibuat tanpa origin (titik = koordinat dunia). Nama (tag tinggi) dan tekstur ditambahkan pemanggil.
function tileMesh({ box, top, y0, H, w = 1 / 3, level = 0, up = false, merged = {}, skin, surf } = {}) {
  if (!Array.isArray(box) || box.length !== 4) throw new Error('sculpter: tileMesh butuh box [x0, z0, x1, z1]');
  if (!Array.isArray(H) || H.length !== 4 || H.some(r => !Array.isArray(r) || r.length !== 4)) throw new Error('sculpter: tileMesh butuh H 4 x 4');
  if (!(w >= 0.1 - 1e-9 && w <= 0.8 + 1e-9)) throw new Error(`sculpter: tileMesh w harus 0.1..0.8 (dapat ${w})`);
  if (!(Number.isFinite(top) && Number.isFinite(y0))) throw new Error('sculpter: tileMesh butuh top dan y0 (angka)');
  if (!skin || !skin.top || !skin.side) throw new Error('sculpter: tileMesh butuh skin { top, side:{ n, e, s, w } }');
  level = Math.round(level); if (!(level >= 0 && level <= 7)) throw new Error(`sculpter: tileMesh level 0..7 (dapat ${level})`);
  const [x0, z0, x1, z1] = box, sx = x1 - x0, sz = z1 - z0, u = (1 - w) / 2, fr = [0, u, 1 - u, 1];
  const gx = fr.map(f => x0 + f * sx), gz = fr.map(f => z0 + f * sz), xc = (x0 + x1) / 2, zc = (z0 + z1) / 2;
  const mg = { n: !!merged.n, e: !!merged.e, s: !!merged.s, w: !!merged.w };
  const fr01 = (val, lo, hi) => (hi - lo > 1e-6 ? (val - lo) / (hi - lo) : 0);
  const ease = t => t * t * (3 - 2 * t), kab = k => k.slice(1).split('_').map(Number);
  const P = {}, list = [];
  const addFace = (keys, side) => {   // arah muka: atas menghadap atas, dinding menghadap keluar (sama dengan face() lama)
    const p = keys.map(k => P[k]);
    const n = [(p[1][1] - p[0][1]) * (p[2][2] - p[0][2]) - (p[1][2] - p[0][2]) * (p[2][1] - p[0][1]),
      (p[1][2] - p[0][2]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][2] - p[0][2]),
      (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0])];
    const ct = [0, 1, 2].map(i => p.reduce((sum, q) => sum + q[i], 0) / p.length);
    const out = side ? n[0] * (ct[0] - xc) + n[2] * (ct[2] - zc) : n[1];
    list.push({ keys: out >= 0 ? keys : keys.slice().reverse(), side: side });
  };
  const Gy = (a, b) => top + H[b][a], By = (a, b) => y0 + (up ? 0 : H[b][a]);
  if (level === 0) {
    const pos = k => {
      const ty = k.charAt(0), q = kab(k), a = q[0], b = q[1];
      if (ty === 'C') return [x0 + (fr[a] + fr[a + 1]) / 2 * sx, top + (H[b][a] + H[b][a + 1] + H[b + 1][a] + H[b + 1][a + 1]) / 4, z0 + (fr[b] + fr[b + 1]) / 2 * sz];
      return [x0 + fr[a] * sx, ty === 'G' ? Gy(a, b) : By(a, b), z0 + fr[b] * sz];
    };
    const G = (a, b) => 'G' + a + '_' + b, B = (a, b) => 'B' + a + '_' + b, face = (keys, side) => { keys.forEach(k => { if (!P[k]) P[k] = pos(k); }); addFace(keys, side); };
    for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) {
      const c = 'C' + a + '_' + b;
      face([G(a, b), G(a + 1, b), c]); face([G(a + 1, b), G(a + 1, b + 1), c]); face([G(a + 1, b + 1), G(a, b + 1), c]); face([G(a, b + 1), G(a, b), c]);
    }
    for (let k = 0; k < 3; k++) {
      if (!mg.n) face([G(k, 0), G(k + 1, 0), B(k + 1, 0), B(k, 0)], 'n');
      if (!mg.e) face([G(3, k), G(3, k + 1), B(3, k + 1), B(3, k)], 'e');
      if (!mg.s) face([G(k + 1, 3), G(k, 3), B(k, 3), B(k + 1, 3)], 's');
      if (!mg.w) face([G(0, k + 1), G(0, k), B(0, k), B(0, k + 1)], 'w');
    }
  } else {
    const N = level + 1, M = 3 * N, loc = g => { const a = Math.min(2, Math.floor(g / N)); return [a, (g - a * N) / N]; };
    const topPt = (gi, gj) => {
      const [a, uu] = loc(gi), [b, ww] = loc(gj), su = ease(uu), sw = ease(ww);
      if (typeof surf === 'function') {   // permukaan kontinu (bukit): tinggi dihitung langsung di titik ini, tidak lewat smoothstep antar titik kontrol
        const px = gx[a] + (gx[a + 1] - gx[a]) * uu, pz = gz[b] + (gz[b + 1] - gz[b]) * ww;
        return [px, top + surf(px, pz), pz];
      }
      return [gx[a] + (gx[a + 1] - gx[a]) * uu, (1 - su) * (1 - sw) * Gy(a, b) + su * (1 - sw) * Gy(a + 1, b) + (1 - su) * sw * Gy(a, b + 1) + su * sw * Gy(a + 1, b + 1), gz[b] + (gz[b + 1] - gz[b]) * ww];
    };
    const sideCoord = (sd, k) => sd === 'n' ? [k, 0] : sd === 's' ? [k, M] : sd === 'w' ? [0, k] : [M, k];
    const botPt = (sd, k) => {
      const [t, uu] = loc(k);
      if (sd === 'n' || sd === 's') { const b = sd === 'n' ? 0 : 3; return [gx[t] + (gx[t + 1] - gx[t]) * uu, By(t, b) + (By(t + 1, b) - By(t, b)) * ease(uu), gz[b]]; }
      const a = sd === 'w' ? 0 : 3; return [gx[a], By(a, t) + (By(a, t + 1) - By(a, t)) * ease(uu), gz[t] + (gz[t + 1] - gz[t]) * uu];
    };
    const Qk = (gi, gj) => { const k = 'Q' + gi + '_' + gj; if (!P[k]) P[k] = topPt(gi, gj); return k; };
    const Rk = (sd, idx) => { const c = sideCoord(sd, idx), k = 'R' + c[0] + '_' + c[1]; if (!P[k]) P[k] = botPt(sd, idx); return k; };
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const q00 = Qk(i, j), q10 = Qk(i + 1, j), q11 = Qk(i + 1, j + 1), q01 = Qk(i, j + 1);
      addFace([q00, q10, q11], null); addFace([q00, q11, q01], null);
    }
    ['n', 's', 'w', 'e'].forEach(sd => {
      if (mg[sd]) return;
      for (let k = 0; k < M; k++) {
        const c0 = sideCoord(sd, k), c1 = sideCoord(sd, k + 1), t0 = Qk(c0[0], c0[1]), t1 = Qk(c1[0], c1[1]), b0 = Rk(sd, k), b1 = Rk(sd, k + 1);
        addFace([t0, t1, b1], sd); addFace([t0, b1, b0], sd);
      }
    });
  }
  const vertices = {};
  list.forEach(fc => fc.keys.forEach(k => { if (!vertices[k]) vertices[k] = P[k].slice(); }));
  const faces = list.map(fc => {
    const uv = {}, r = fc.side ? skin.side[fc.side] : skin.top;
    if (!r || r.length !== 4) throw new Error(`sculpter: tileMesh skin ${fc.side ? 'side.' + fc.side : 'top'} harus [u0, v0, u1, v1]`);
    fc.keys.forEach(k => {
      const p = vertices[k];
      if (!fc.side) uv[k] = [r[0] + fr01(p[0], x0, x1) * (r[2] - r[0]), r[1] + fr01(p[2], z0, z1) * (r[3] - r[1])];
      else {
        const along = (fc.side === 'n' || fc.side === 's') ? fr01(p[0], x0, x1) : fr01(p[2], z0, z1);
        uv[k] = [r[0] + along * (r[2] - r[0]), (k.charAt(0) === 'G' || k.charAt(0) === 'Q') ? r[1] : r[3]];
      }
    });
    return { vertices: fc.keys, uv: uv, side: fc.side };
  });
  return { vertices, faces, level, H: H.map(r => r.slice()) };
}

module.exports = { tileMesh, hillPlan, sculpter, subdivide, stats, vertexNormals, gridMesh, sphereMesh, boxMesh, FALL, makeField, fieldToMesh, tabOp, preset, refield, fieldLayout, blobMesh, blobGrounded, triCount, projectTris };

};

// ===================== 2. UI SCULPT =====================
window.MeshEditor={
tiles(ED){
const {SC,grp,later,mg,pick,sel}=ED;
// ===== UI tab: isi petak, ratakan, penghitung pilihan =====
document.getElementById('s_flat').onclick=()=>{if(!sel.size){document.getElementById('bt').textContent='pilih petak dulu (ketuk terrain atau pakai grid di panel kanan)';return;}
 try{const t0=performance.now(),r=SC.preset(ED.F,{type:'flatten',tiles:[...sel].map(k=>({ci:k%ED.N,cj:(k/ED.N)|0})),keepEdge:false});ED.F=r.field;ED.geoDirty=true;ED.sculptMs=performance.now()-t0;later();}catch(e){document.getElementById('bt').textContent='ratakan gagal: '+e.message;}};
{const cnt=document.getElementById('cnt');let selVer=0;
 const upd=()=>{selVer++;cnt.textContent=sel.size+' dari '+(ED.N*ED.N)+' petak dipilih';};
 mg.addEventListener('pointerup',upd);mg.addEventListener('pointercancel',upd);
 document.getElementById('sall').addEventListener('click',upd);document.getElementById('snone').addEventListener('click',upd);
 document.getElementById('sn').addEventListener('change',upd);
 // ketuk terrain di layar 3D (tab Sculpt) = pilih petak
 window.tilePick=(e,o)=>{
  if(window.texWandTap&&window.texWandTap(e,o))return true;
  if(window.wandTap&&window.wandTap(e,o))return true;
  const t=document.body.dataset.tab;if(o===null&&t==='scu'&&sel.size){document.getElementById('snone').click();return true;}if(o!==grp||t!=='scu')return false;
  const r=renderer.domElement.getBoundingClientRect();
  mouse.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);ray.setFromCamera(mouse,cam);
  const h=ray.intersectObject(grp,true);if(!h.length)return false;
  const x=Math.floor(h[0].point.x+ED.N/2),z=Math.floor(h[0].point.z+ED.N/2);if(x<0||z<0||x>=ED.N||z>=ED.N)return false;
  ED.selAdd=null;pick(x,z);ED.selAdd=null;upd();return true;
 };
 // sorotan petak terpilih di 3D (ikut tinggi terrain)
 let ovF=null,ovV=-1,ovN=0,ovMesh=null;
 const ovMat=new THREE.MeshBasicMaterial({color:0xffd23f,transparent:true,opacity:.38,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
 function ovBuild(){
  if(ovMesh){scene.remove(ovMesh);ovMesh.geometry.dispose();ovMesh=null;}
  ovF=ED.F;ovV=selVer;ovN=ED.N;if(!sel.size)return;
  const M=ED.F.M,W=ED.F.GX.length,H=ED.F.GZ.length,P=new Float32Array(W*H*3),idx=[];
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){const k=(j*W+i)*3;P[k]=ED.F.GX[i];P[k+1]=ED.F.Y[j*W+i]+.02;P[k+2]=ED.F.GZ[j];}
  sel.forEach(t=>{const ci=t%ED.N,cj=(t/ED.N)|0;for(let j=0;j<M;j++)for(let i=0;i<M;i++){const a=(cj*M+j)*W+ci*M+i,b=a+1,c=a+W,d=c+1;idx.push(a,c,b,b,c,d);}});
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx),1));
  ovMesh=new THREE.Mesh(g,ovMat);ovMesh.frustumCulled=false;ovMesh.renderOrder=5;scene.add(ovMesh);
 }
 (function ovTick(){requestAnimationFrame(ovTick);
  try{if(ED.F!==ovF||selVer!==ovV||ED.N!==ovN)ovBuild();const t=document.body.dataset.tab;if(ovMesh)ovMesh.visible=(t==='scu'&&!window.__empty);}catch(e){}
 })();
 upd();}
},

sculpt(ED){
const {MID,SC,gen,grp,later,mkF,sel}=ED;
 const $s=id=>document.getElementById(id),dockS=$s('scudock'),PXU=16,STEP=.25,VMAX=16,WSTEP=.05,WMIN=.1,WMAX=.8,PICK=24;
 const ZN=[['nw',0,0],['n',.5,0],['ne',1,0],['w',0,.5],['c',.5,.5],['e',1,.5],['sw',0,1],['s',.5,1],['se',1,1]];
 const ZB={nw:[0,0],n:[1,0],ne:[2,0],w:[0,1],c:[1,1],e:[2,1],sw:[0,2],s:[1,2],se:[2,2]};
 const zbase=(z,a,b)=>Object.keys(ZB).some(k=>z[k]&&a>=ZB[k][0]&&a<=ZB[k][0]+1&&b>=ZB[k][1]&&b<=ZB[k][1]+1);
 const gates=[()=>document.body.dataset.tab==='scu'];   // modul lain boleh menambah syarat aktif lewat ME.gates.push(fn)
 const on=()=>!window.__empty&&gates.some(g=>g())&&!document.body.classList.contains('closed');
 const S={zone:'c',zones:{c:true},multi:false,drag:null,saved:null,panel:null,pos:{},ctrl:false,ref:null,hSig:''};
 try{S.saved=JSON.parse(localStorage.getItem('chubby_mini_saved')||'null');}catch(e){}
 const msg=t=>{$s('s_msg').textContent=t;document.getElementById('bt').textContent=t;};
 const fail=(what,e)=>{console.error(e);msg(what+' gagal: '+e.message);};
 const tilesOf=()=>[...sel].map(k=>({ci:k%ED.N,cj:(k/ED.N)|0}));
 // ----- bentuk 3D: bulatan, panah, ghost -----
 const G=new THREE.Group();G.visible=false;scene.add(G);
 const mat=c=>new THREE.MeshBasicMaterial({color:c,depthTest:false,transparent:true});
 const dots={};
 ZN.forEach(z=>{const m=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),mat(0xffffff));m.renderOrder=21;m.frustumCulled=false;G.add(m);dots[z[0]]=m;});
 const mkArrow=c=>{const g=new THREE.Group(),m=mat(c),sh=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.72,8),m),cn=new THREE.Mesh(new THREE.ConeGeometry(.12,.28,12),m);sh.position.y=.36;cn.position.y=.86;g.add(sh,cn);g.children.forEach(o=>{o.renderOrder=22;o.frustumCulled=false;});return g;};
 const aUp=mkArrow(0x4cd964),aW=mkArrow(0x3b82f6);aW.rotation.z=-Math.PI/2;G.add(aUp,aW);
 const wpp=p=>2*cam.position.distanceTo(p)*Math.tan(cam.fov*Math.PI/360)/Math.max(1,view.clientHeight);
 let ghost=null;
 const clearGhost=()=>{if(ghost){scene.remove(ghost);ghost.geometry.dispose();ghost.material.dispose();ghost=null;}};
 const setGhost=(pts,color)=>{clearGhost();if(!pts.length)return;const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
  ghost=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color,depthTest:false,transparent:true}));ghost.renderOrder=19;ghost.frustumCulled=false;scene.add(ghost);};
 // jaring titik kontrol 4 x 4 satu petak; f = pecahan posisi (0,u,1-u,1); dy(a,b) = tambahan tinggi
 const netPts=(t,L,f,dy)=>{const M=L.M,W=ED.F.GX.length,Nn=L.N,x0=ED.F.GX[t.ci*M],x1=ED.F.GX[(t.ci+1)*M],z0=ED.F.GZ[t.cj*M],z1=ED.F.GZ[(t.cj+1)*M];
  const P=(a,b)=>[x0+f[a]*(x1-x0),ED.F.Y[(t.cj*M+b*Nn)*W+t.ci*M+a*Nn]+(dy?dy(a,b):0)+.06,z0+f[b]*(z1-z0)],out=[];
  for(let k=0;k<4;k++)for(let j=0;j<3;j++)out.push(...P(j,k),...P(j+1,k),...P(k,j),...P(k,j+1));return out;};
 const fracs=w=>{const u=(1-w)/2;return [0,u,1-u,1];};
 const capTiles=()=>tilesOf().slice(0,300);
 // ----- petak acuan = petak pertama yang dipilih -----
 function refInfo(){if(!sel.size)return null;const k=[...sel][0],ci=k%ED.N,cj=(k/ED.N)|0,M=Math.round(ED.F.M),W=ED.F.GX.length,Nn=M/3;
  return {ci,cj,M,W,Nn,at:(i,j)=>new THREE.Vector3(ED.F.GX[ci*M+i],ED.F.Y[(cj*M+j)*W+ci*M+i]+.03,ED.F.GZ[cj*M+j])};}
 const scr=p=>{const r=renderer.domElement.getBoundingClientRect(),v=p.clone().project(cam);return {x:r.left+(v.x*.5+.5)*r.width,y:r.top+(-v.y*.5+.5)*r.height,b:v.z>1};};
 // ----- gambar tiap frame -----
 function tick(){requestAnimationFrame(tick);
  try{
   const R=on()&&S.panel!=='brush'&&S.panel!=='wand'?refInfo():null;if(!R){G.visible=false;S.ref=null;if(!S.drag)clearGhost();return;}
   G.visible=true;S.ref=R;
   ZN.forEach(z=>{const p=R.at(Math.round(z[1]*R.M),Math.round(z[2]*R.M));S.pos[z[0]]=p;const m=dots[z[0]];m.position.copy(p);m.scale.setScalar(6*wpp(p));m.material.color.setHex(S.zones[z[0]]?0xffd54a:0xffffff);});
   const D=S.drag,zp=S.pos[S.zone],dv=D&&D.kind==='zone'?D.v/PXU:0;
   aUp.visible=!S.ctrl&&!(D&&D.kind==='width');aUp.position.set(zp.x,zp.y+dv+12*wpp(zp),zp.z);aUp.scale.setScalar(70*wpp(zp));
   const L=SC.fieldLayout(ED.F),x0=ED.F.GX[R.ci*R.M],Lx=ED.F.GX[(R.ci+1)*R.M]-x0,w=D&&D.kind==='width'?D.w:L.width,wp=R.at(2*R.Nn,Math.round(R.M/2));
   aW.visible=!S.ctrl&&!(D&&D.kind==='zone');aW.position.set(x0+Lx*(1-(1-w)/2)+12*wpp(wp),wp.y,wp.z);aW.scale.setScalar(70*wpp(wp));
   if(S.panel==='hill'&&!D){const sg=[...sel].join()+'|'+$s('s_h').value+'|'+$s('s_st').value;if(sg!==S.hSig||S.hF!==ED.F){S.hSig=sg;S.hF=ED.F;hillGhost();}}
  }catch(e){G.visible=false;console.error('[sculpt] frame',e);}
 }
 // ----- pilih bulatan / panah -----
 function pickAt(e){const ck=e.ctrlKey||e.metaKey;let best=null,bd=PICK;
  const test=(p,o,bias)=>{const q=scr(p);if(q.b)return;const d=Math.hypot(q.x-e.clientX,q.y-e.clientY)-bias;if(d<bd){bd=d;best=o;}};
  ZN.forEach(z=>test(S.pos[z[0]],{kind:'dot',zone:z[0]},0));
  if(!ck){const up=new THREE.Vector3(0,1,0),rt=new THREE.Vector3(1,0,0),s1=aUp.scale.x,s2=aW.scale.x;
   [.4,.75,1].forEach(k=>{if(aUp.visible)test(aUp.position.clone().addScaledVector(up,s1*k),{kind:'arrow'},10);if(aW.visible)test(aW.position.clone().addScaledVector(rt,s2*k),{kind:'warrow'},10);});}
  return best;}
 view.addEventListener('pointerdown',e=>{
  if(!on()||!G.visible||!S.ref)return;
  if(S.drag){e.stopImmediatePropagation();e.preventDefault();return;}
  if(e.button>0)return;
  const h=pickAt(e);if(!h)return;
  e.stopImmediatePropagation();e.preventDefault();
  try{view.setPointerCapture(e.pointerId);}catch(_){}
  let collapse=null;
  if(h.kind==='dot'){const z=h.zone,multi=S.multi||e.ctrlKey||e.metaKey,n=Object.keys(S.zones).length;
   if(multi){if(S.zones[z]&&n>1){delete S.zones[z];if(S.zone===z)S.zone=Object.keys(S.zones)[0];}else{S.zones[z]=true;S.zone=z;}}
   else if(S.zones[z]&&n>1){S.zone=z;collapse=z;}
   else{S.zones={};S.zones[z]=true;S.zone=z;}}
  const L=SC.fieldLayout(ED.F);
  if(h.kind==='warrow'){
   const p=aW.position,a=scr(p),b=scr(p.clone().add(new THREE.Vector3(1,0,0)));let sv=[b.x-a.x,b.y-a.y];if(sv[0]*sv[0]+sv[1]*sv[1]<25)sv=[20,0];
   S.drag={kind:'width',sx:e.clientX,sy:e.clientY,sv,len2:sv[0]*sv[0]+sv[1]*sv[1],moved:false,w0:L.width,w:L.width,Lx:ED.F.GX[(S.ref.ci+1)*S.ref.M]-ED.F.GX[S.ref.ci*S.ref.M]};
   msg('Tarik panah biru = lebar dasar ('+Math.round(L.width*100)+'%). Esc = batal.');return;}
  const p0=S.pos[S.zone],a=scr(p0),b=scr(p0.clone().add(new THREE.Vector3(0,1,0)));let sv=[b.x-a.x,b.y-a.y];if(sv[0]*sv[0]+sv[1]*sv[1]<25)sv=[0,-20];
  S.drag={kind:'zone',sx:e.clientX,sy:e.clientY,sv,len2:sv[0]*sv[0]+sv[1]*sv[1],v:0,moved:false,zones:Object.assign({},S.zones),collapse};
  msg('Tarik ke atas = gundukan, ke bawah = lekukan ('+sel.size+' petak, '+Object.keys(S.zones).length+' titik). Esc = batal.');
 },true);
 view.addEventListener('pointermove',e=>{
  S.ctrl=e.ctrlKey||e.metaKey;const D=S.drag;if(!D)return;e.stopImmediatePropagation();
  const dist=((e.clientX-D.sx)*D.sv[0]+(e.clientY-D.sy)*D.sv[1])/D.len2;
  try{
   const L=SC.fieldLayout(ED.F);
   if(D.kind==='width'){const w=Math.round(Math.max(WMIN,Math.min(WMAX,Math.round((D.w0+2*dist/D.Lx)/WSTEP)*WSTEP))*100)/100;if(w===D.w)return;D.w=w;D.moved=true;
    let pts=[];capTiles().forEach(t=>{pts=pts.concat(netPts(t,L,fracs(w),null));});setGhost(pts,0x3b82f6);msg('Lebar dasar '+Math.round(w*100)+'%');return;}
   const v=Math.max(-VMAX,Math.min(VMAX,Math.round(dist*PXU/STEP)*STEP));if(v===D.v)return;D.v=v;D.moved=true;
   let pts=[];capTiles().forEach(t=>{pts=pts.concat(netPts(t,L,fracs(L.width),(a,b)=>zbase(D.zones,a,b)?v/PXU:0));});setGhost(pts,0x00ff99);
   msg((v>0?'Gundukan +':v<0?'Lekukan ':'')+(v?v.toFixed(2):'0'));
  }catch(err){fail('Ghost',err);}
 },true);
 const fin=(e,ok)=>{const D=S.drag;if(!D)return;S.drag=null;clearGhost();try{view.releasePointerCapture(e.pointerId);}catch(_){}
  if(!ok)return;
  if(D.kind==='width'){if(D.moved&&Math.abs(D.w-D.w0)>1e-6)applyWidth(D.w);}
  else if(D.moved&&D.v)applyDent(D.v,D.zones);
  else if(D.collapse){S.zones={};S.zones[D.collapse]=true;S.zone=D.collapse;}};
 view.addEventListener('pointerup',e=>{if(!S.drag)return;e.stopImmediatePropagation();e.preventDefault();fin(e,true);},true);
 view.addEventListener('pointercancel',e=>{if(!S.drag)return;e.stopImmediatePropagation();fin(e,false);},true);
 window.addEventListener('keydown',e=>{if(e.key==='Control'||e.key==='Meta')S.ctrl=true;if(e.key==='Escape'){if(S.drag){S.drag=null;clearGhost();msg('Dibatalkan.');}else if(sel.size&&(on()||(document.body.dataset.tab==='tex'&&!document.body.classList.contains('closed')))){$s('snone').click();msg('Pilihan dikosongkan.');}}});
 window.addEventListener('keyup',e=>{if(e.key==='Control'||e.key==='Meta')S.ctrl=false;});
 window.addEventListener('blur',()=>{S.ctrl=false;});
 // ----- terapkan ke medan -----
 function applyDent(v,zones){if(!sel.size){msg('Pilih petak dulu (ketuk terrain atau pakai grid di panel kanan).');return;}
  try{const t0=performance.now(),r=SC.preset(ED.F,{type:'dent',fast:true,tiles:tilesOf(),depth:Math.abs(v)/PXU,up:v>0,zones});ED.F=r.field;ED.geoDirty=true;ED.sculptMs=performance.now()-t0;later();
   msg((v>0?'Gundukan +':'Lekukan ')+Math.abs(v).toFixed(2)+' di '+sel.size+' petak.');}catch(e){fail('Pahat',e);}}
 function applyWidth(w){try{const r=SC.preset(ED.F,{type:'width',width:w});ED.F=r.field;ED.geoDirty=true;later();msg('Lebar dasar '+Math.round(w*100)+'%.');}catch(e){fail('Lebar',e);}}
 function applyLevel(l){try{const r=SC.preset(ED.F,{type:'level',level:l});ED.F=r.field;ED.geoDirty=true;later();msg('Haluskan level '+l+'.');}catch(e){fail('Haluskan',e);}}
 function hillPlanOf(st){const L=SC.fieldLayout(ED.F),M=L.M,tl=tilesOf();
  const tiles=tl.map(t=>({x0:ED.F.GX[t.ci*M],x1:ED.F.GX[(t.ci+1)*M],z0:ED.F.GZ[t.cj*M],z1:ED.F.GZ[(t.cj+1)*M]}));
  return {L,tl,plan:SC.hillPlan({tiles,w:L.width,steep:st,level:L.level})};}
 function hillGhost(){if(!sel.size){clearGhost();msg('Pilih petak dulu.');return;}
  try{const h=+$s('s_h').value,st=+$s('s_st').value,{L,tl,plan}=hillPlanOf(st);let pts=[];
   tl.slice(0,300).forEach((t,i)=>{pts=pts.concat(netPts(t,L,fracs(L.width),(a,b)=>h/PXU*plan.P[i][b][a]));});setGhost(pts,0x00ff99);
   msg('Bukit: '+tl.length+' petak, puncak di ('+plan.peak.x.toFixed(2)+', '+plan.peak.z.toFixed(2)+')');}
  catch(e){clearGhost();msg('Bukit: '+e.message);}}
 function applyHill(){if(!sel.size){msg('Pilih petak dulu.');return;}
  const h=+$s('s_h').value,st=+$s('s_st').value;if(Math.abs(h)<1e-6){msg('Tinggi puncak 0: geser slider tinggi dulu.');return;}
  try{const {L,tl,plan}=hillPlanOf(st),M=L.M,Nn=L.N,W=ED.F.GX.length,acc=new Float64Array(ED.F.Y.length),cnt=new Uint8Array(ED.F.Y.length);
   const EASE=t=>t*t*(3-2*t),loc3=g=>{const a=Math.min(2,Math.floor(g/Nn));return [a,(g-a*Nn)/Nn];};
   tl.forEach((t,ti)=>{const P=plan.P[ti];for(let j=0;j<=M;j++)for(let i=0;i<=M;i++){const [a,u]=loc3(i),[b,w]=loc3(j),su=EASE(u),sw=EASE(w);
    const y=(1-su)*(1-sw)*P[b][a]+su*(1-sw)*P[b][a+1]+(1-su)*sw*P[b+1][a]+su*sw*P[b+1][a+1],gv=(t.cj*M+j)*W+t.ci*M+i;acc[gv]+=h/PXU*y;cnt[gv]++;}});
   const Y=Float64Array.from(ED.F.Y);for(let gv=0;gv<Y.length;gv++)if(cnt[gv])Y[gv]+=acc[gv]/cnt[gv];
   ED.F={...ED.F,Y};ED.geoDirty=true;ED.sculptMs=0;later();clearGhost();S.hSig='';msg((h>0?'Bukit +':'Lekukan ')+Math.abs(h).toFixed(2)+' di '+tl.length+' petak.');}
  catch(e){fail('Bukit',e);}}
 // ----- KUAS BEBAS: langsung mengubah F.Y (titik kisi), tidak terkunci ke 9 bulatan. Titik di tepi luar terrain tidak bergerak. -----
 const B={mode:'up',R:1.5,s:40,neat:false,fix:false,D:2,hOn:false,H:2,down:false,pid:null,last:null,h0:0,timer:0,moved:false,hp:null};
 const ringGeo=new THREE.BufferGeometry();ringGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(65*3),3));
 const ring=new THREE.Line(ringGeo,new THREE.LineBasicMaterial({color:0xffd23f,depthTest:false,transparent:true}));ring.renderOrder=23;ring.frustumCulled=false;ring.visible=false;scene.add(ring);
 function ringUpd(){if(!B.hp)return;const a=ringGeo.attributes.position.array;for(let k=0;k<=64;k++){const t=k/64*Math.PI*2;a[k*3]=B.hp.x+Math.cos(t)*B.R;a[k*3+1]=B.hp.y+.06;a[k*3+2]=B.hp.z+Math.sin(t)*B.R;}ringGeo.attributes.position.needsUpdate=true;}
 (function rt(){requestAnimationFrame(rt);ring.visible=!!B.hp&&on()&&S.panel==='brush';})();
 function hitAt(e){const r=renderer.domElement.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);ray.setFromCamera(mouse,cam);const h=ray.intersectObject(grp,true);return h.length?h[0].point:null;}
 const lb=(arr,v)=>{let a=0,b=arr.length;while(a<b){const m=(a+b)>>1;if(arr[m]<v)a=m+1;else b=m;}return a;};
 const fallS=t=>{const s=1-t;return s*s*(3-2*s);};

 // ----- LURUSKAN LERENG + TANJAKAN LURUS (hitung dari tinggi titik yang sudah ada, tanpa tebak angka) -----
 function fitDab(px,pz){
  const GX=ED.F.GX,GZ=ED.F.GZ,Y=ED.F.Y,W=GX.length,H=GZ.length,R=B.R;
  const i0=Math.max(0,lb(GX,px-R)),i1=Math.min(W-1,lb(GX,px+R+1e-9)-1),j0=Math.max(0,lb(GZ,pz-R)),j1=Math.min(H-1,lb(GZ,pz+R+1e-9)-1);
  let Sw=0,Su=0,Sv=0,Suu=0,Suv=0,Svv=0,Sy=0,Suy=0,Svy=0,n=0;
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
   const u=GX[i]-px,v=GZ[j]-pz,d=Math.hypot(u,v);if(d>=R)continue;
   const w=fallS(d/R),y=Y[j*W+i];n++;
   Sw+=w;Su+=w*u;Sv+=w*v;Suu+=w*u*u;Suv+=w*u*v;Svv+=w*v*v;Sy+=w*y;Suy+=w*u*y;Svy+=w*v*y;
  }
  if(n<6)return;
  // y = c0 + c1*u + c2*v  (kuadrat terkecil berbobot; sistem 3x3, aturan Cramer)
  const det=(a,b,c,d,e,f,g,h,i)=>a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);
  const D=det(Sw,Su,Sv,Su,Suu,Suv,Sv,Suv,Svv);if(Math.abs(D)<1e-9)return;
  const c0=det(Sy,Su,Sv,Suy,Suu,Suv,Svy,Suv,Svv)/D,c1=det(Sw,Sy,Sv,Su,Suy,Suv,Sv,Svy,Svv)/D,c2=det(Sw,Su,Sy,Su,Suu,Suy,Sv,Suv,Svy)/D;
  const pull=Math.min(1,B.s/100*2);let ch=0;
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
   if(i===0||j===0||i===W-1||j===H-1)continue;
   const u=GX[i]-px,v=GZ[j]-pz,d=Math.hypot(u,v);if(d>=R)continue;
   const gv=j*W+i,t=c0+c1*u+c2*v;Y[gv]+=(t-Y[gv])*pull*fallS(d/R);ch++;
  }
  if(!ch)return;
  ED.F={...ED.F};ED.geoDirty=true;later();
  msg('Luruskan: lereng sekitar '+(Math.hypot(c1,c2)*100).toFixed(0)+'% ('+(Math.atan(Math.hypot(c1,c2))*180/Math.PI).toFixed(0)+'\u00b0), dipertahankan.');
 }
 const rampGeo=new THREE.BufferGeometry();rampGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(6),3));
 const rampLn=new THREE.Line(rampGeo,new THREE.LineBasicMaterial({color:0x66ffcc,depthTest:false,transparent:true}));rampLn.renderOrder=24;rampLn.frustumCulled=false;rampLn.visible=false;scene.add(rampLn);
 function rampPrev(){
  if(B.mode!=='ramp'||!B.A||!B.hp){rampLn.visible=false;return;}
  const a=rampGeo.attributes.position.array;a[0]=B.A.x;a[1]=B.A.y+.08;a[2]=B.A.z;a[3]=B.hp.x;a[4]=B.hp.y+.08;a[5]=B.hp.z;
  rampGeo.attributes.position.needsUpdate=true;rampLn.visible=true;
 }
 function applyRamp(){
  const A=B.A,E=B.hp;if(!A||!E)return;
  const GX=ED.F.GX,GZ=ED.F.GZ,Y=ED.F.Y,W=GX.length,H=GZ.length,R=B.R,dx=E.x-A.x,dz=E.z-A.z,L2=dx*dx+dz*dz,L=Math.sqrt(L2);
  if(L<.3){msg('Tanjakan: seret lebih jauh dari titik awal.');return;}
  const i0=Math.max(0,lb(GX,Math.min(A.x,E.x)-R)),i1=Math.min(W-1,lb(GX,Math.max(A.x,E.x)+R+1e-9)-1),j0=Math.max(0,lb(GZ,Math.min(A.z,E.z)-R)),j1=Math.min(H-1,lb(GZ,Math.max(A.z,E.z)+R+1e-9)-1);
  const s=Math.min(1,B.s/40);let ch=0;
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
   if(i===0||j===0||i===W-1||j===H-1)continue;
   const x=GX[i],z=GZ[j],t=Math.max(0,Math.min(1,((x-A.x)*dx+(z-A.z)*dz)/L2)),d=Math.hypot(x-(A.x+t*dx),z-(A.z+t*dz));if(d>=R)continue;
   const q=d/R,wf=q<.6?1:fallS((q-.6)/.4),gv=j*W+i,target=A.y+t*(E.y-A.y);
   Y[gv]+=(target-Y[gv])*wf*s;ch++;
  }
  if(!ch)return;
  ED.F={...ED.F};ED.geoDirty=true;later();
  const rise=E.y-A.y;msg('Tanjakan: panjang '+L.toFixed(2)+' m, '+(rise>=0?'naik ':'turun ')+Math.abs(rise).toFixed(2)+' m, kemiringan '+(Math.abs(rise)/L*100).toFixed(0)+'%.');
 }

 // ----- KUAS DETAIL TEBING: Keropos / Kasar / Berundak. Hanya menggeser tinggi titik kisi (tidak mengubah level kisi). -----
 const isK=m=>m==='kerop'||m==='kasar'||m==='undak';
 const KP={size:.4,amp:.15,steep:true,seed:1};
 const hsh=(x,y,sd)=>{let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(sd|0,2246822519);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;};
 const vnoise=(x,z,sd)=>{const xi=Math.floor(x),zi=Math.floor(z),fx=x-xi,fz=z-zi,u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz),a=hsh(xi,zi,sd),b=hsh(xi+1,zi,sd),c=hsh(xi,zi+1,sd),d=hsh(xi+1,zi+1,sd);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;};
 const fbm=(x,z,sd)=>vnoise(x,z,sd)*.65+vnoise(x*2.1+7.3,z*2.1+3.1,sd+11)*.35;
 const sst=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
 function kLbl(){$s('b_kzl').textContent=(B.mode==='undak'?'Tinggi undakan: ':'Ukuran bintik: ')+KP.size.toFixed(2)+' m';}
 function kDab(px,pz){
  const base=B.undo;if(!base||base.length!==ED.F.Y.length)return;
  const t0=performance.now(),GX=ED.F.GX,GZ=ED.F.GZ,Y=ED.F.Y,W=GX.length,H=GZ.length,R=B.R,pull=Math.min(1,B.s/100*1.5),sz=KP.size,amp=KP.amp;
  const i0=Math.max(0,lb(GX,px-R)),i1=Math.min(W-1,lb(GX,px+R+1e-9)-1),j0=Math.max(0,lb(GZ,pz-R)),j1=Math.min(H-1,lb(GZ,pz+R+1e-9)-1);
  let ch=0;
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
   if(i===0||j===0||i===W-1||j===H-1)continue;
   const d=Math.hypot(GX[i]-px,GZ[j]-pz);if(d>=R)continue;
   const gv=j*W+i;let st=1;
   if(KP.steep){const sx=(base[gv+1]-base[gv-1])/(GX[i+1]-GX[i-1]),sy=(base[gv+W]-base[gv-W])/(GZ[j+1]-GZ[j-1]);st=sst(.5,1.3,Math.hypot(sx,sy));}
   if(st<.01)continue;
   let tg;
   if(B.mode==='kerop')tg=-amp*sst(.5,.78,fbm(GX[i]/sz,GZ[j]/sz,KP.seed));
   else if(B.mode==='kasar')tg=(fbm(GX[i]/sz,GZ[j]/sz,KP.seed)*2-1)*amp;
   else{const q=base[gv]/sz,f=q-Math.floor(q);tg=((Math.floor(q)+sst(.65,1,f))*sz-base[gv])*Math.min(1,amp/Math.max(sz*.5,1e-6));}
   const target=base[gv]+tg*st;
   Y[gv]+=(target-Y[gv])*pull*fallS(d/R);ch++;
  }
  if(!ch)return;
  ED.F={...ED.F};ED.geoDirty=true;ED.sculptMs=performance.now()-t0;later();
 }
 function dab(px,pz){
  if(isK(B.mode)){kDab(px,pz);return;}
  if(B.mode==='fit'){fitDab(px,pz);return;}if(B.mode==='ramp')return;
  const t0=performance.now(),GX=ED.F.GX,GZ=ED.F.GZ,Y=ED.F.Y,W=GX.length,H=GZ.length,R=B.R,k=B.s/100;
  const i0=Math.max(0,lb(GX,px-R)),i1=Math.min(W-1,lb(GX,px+R+1e-9)-1),j0=Math.max(0,lb(GZ,pz-R)),j1=Math.min(H-1,lb(GZ,pz+R+1e-9)-1),out=[],flo=ED.F.S-B.D,cei=ED.F.S+B.H;
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
   if(i===0||j===0||i===W-1||j===H-1)continue;
   const d=Math.hypot(GX[i]-px,GZ[j]-pz);if(d>=R)continue;
   const w=fallS(d/R),gv=j*W+i;let y=Y[gv];
   const fixM=B.neat&&B.fix&&(B.mode==='up'||B.mode==='down');
   if(fixM){const wf=d/R<0.8?1:fallS((d/R-0.8)/0.2);y+=((B.mode==='down'?flo:cei)-y)*wf;}   // tetap: langsung ke kedalaman / ketinggian yang diset, kekuatan diabaikan
   else if(B.mode==='up')y+=k*.2*w;else if(B.mode==='down')y-=k*.2*w;
   else if(B.mode==='smooth')y+=((Y[gv-1]+Y[gv+1]+Y[gv-W]+Y[gv+W])/4-y)*Math.min(1,k)*w;
   else y+=(B.h0-y)*Math.min(1,k)*w;
   if(B.neat&&!fixM&&y<flo)y=Math.max(y,Math.min(Y[gv],flo));   // mode rapi: tidak bisa lebih dalam dari batas (titik yang sudah lebih dalam tidak dinaikkan)
   if(B.neat&&!fixM&&B.hOn&&y>cei)y=Math.min(y,Math.max(Y[gv],cei));   // batas tinggi: titik yang sudah lebih tinggi tidak diturunkan
   out.push(gv,y);
  }
  if(!out.length)return;
  for(let q=0;q<out.length;q+=2)Y[out[q]]=out[q+1];
  ED.F={...ED.F};ED.geoDirty=true;ED.sculptMs=performance.now()-t0;later();
 }
 view.addEventListener('pointerdown',e=>{
  if(!on()||S.panel!=='brush'||e.button>0||(e.target.closest&&e.target.closest('#scudock')))return;
  if(B.down){e.stopImmediatePropagation();e.preventDefault();return;}
  const p=hitAt(e);if(!p)return;
  e.stopImmediatePropagation();e.preventDefault();try{view.setPointerCapture(e.pointerId);}catch(_){}
  B.down=true;B.pid=e.pointerId;B.last=[p.x,p.z];B.h0=p.y;B.hp=p;B.moved=false;ringUpd();
  if(B.mode==='fit'||B.mode==='ramp'||isK(B.mode))B.undo=ED.F.Y.slice();
  B.A=B.mode==='ramp'?{x:p.x,y:p.y,z:p.z}:null;rampPrev();dab(p.x,p.z);
  clearInterval(B.timer);B.timer=setInterval(()=>{if(B.down&&!B.moved)dab(B.last[0],B.last[1]);B.moved=false;},90);
 },true);
 view.addEventListener('pointermove',e=>{
  if(!on()||S.panel!=='brush')return;
  if(B.down){if(e.pointerId!==B.pid)return;e.stopImmediatePropagation();
   const p=hitAt(e);if(!p)return;B.hp=p;ringUpd();B.moved=true;rampPrev();
   const dx=p.x-B.last[0],dz=p.z-B.last[1],L=Math.hypot(dx,dz),sp=B.R/4;
   if(L>=sp){const n=Math.min(40,Math.floor(L/sp));for(let s=1;s<=n;s++)dab(B.last[0]+dx/L*sp*s,B.last[1]+dz/L*sp*s);B.last=[B.last[0]+dx/L*sp*n,B.last[1]+dz/L*sp*n];}
   return;}
  const p=hitAt(e);if(p){B.hp=p;ringUpd();}
 },true);
 const brushEnd=e=>{if(!B.down||e.pointerId!==B.pid)return;e.stopImmediatePropagation();B.down=false;clearInterval(B.timer);try{view.releasePointerCapture(e.pointerId);}catch(_){}
  if(B.mode==='ramp'&&B.A)applyRamp();B.A=null;rampLn.visible=false;};
 view.addEventListener('pointerup',brushEnd,true);view.addEventListener('pointercancel',brushEnd,true);
 $s('b_mode').onchange=e=>{B.mode=e.target.value;$s('b_krow').hidden=!isK(B.mode);if(isK(B.mode)){kLbl();msg(B.mode==='kerop'?'Keropos: gosok di tebing, muncul lubang acak. Titik di tanah datar tidak berubah selama "Hanya di lereng curam" aktif.':B.mode==='kasar'?'Kasar: gosok di tebing, permukaan jadi benjol-benjol.':'Berundak: gosok di tebing, dinding jadi teras. Ukuran = tinggi tiap undakan.');}else if(B.mode==='fit')msg('Luruskan: gosok di lereng bergerigi. Pakai radius 1.5 atau lebih supaya bidangnya stabil.');else if(B.mode==='ramp')msg('Tanjakan: tekan di kaki lereng, seret ke puncak, lepas. Kemiringan dihitung dari tinggi dua titik itu.');};
 $s('b_r').oninput=e=>{B.R=+e.target.value;$s('b_rl').textContent='Radius: '+B.R.toFixed(2);ringUpd();};
 $s('b_s').oninput=e=>{B.s=+e.target.value;$s('b_sl').textContent='Kekuatan: '+B.s;};
 $s('b_lim').onchange=e=>{B.neat=e.target.value==='neat';$s('b_drow').hidden=!B.neat;msg(B.neat?'Mode rapi: dasar rata di '+B.D.toFixed(2)+' m di bawah tanah, tidak bisa lebih dalam.':'Mode bebas.');};
 $s('b_d').oninput=e=>{B.D=+e.target.value;$s('b_dl').textContent='Kedalaman maks: '+B.D.toFixed(2)+' m';};
 $s('b_fix').onchange=e=>{B.fix=e.target.checked;$s('b_hrow').hidden=!(B.hOn||B.fix);msg(B.fix?'Tetap aktif: Turun = rata di '+B.D.toFixed(2)+' m di bawah tanah, Naik = rata di '+B.H.toFixed(2)+' m di atas tanah, kekuatan diabaikan.':'Tetap mati.');};
 $s('b_hon').onchange=e=>{B.hOn=e.target.checked;$s('b_hrow').hidden=!(B.hOn||B.fix);msg(B.hOn?'Batas tinggi aktif: puncak rata di '+B.H.toFixed(2)+' m di atas tanah.':'Batas tinggi mati.');};
 $s('b_h').oninput=e=>{B.H=+e.target.value;$s('b_hl').textContent='Ketinggian maks: '+B.H.toFixed(2)+' m';};
 $s('b_lv').onclick=()=>applyLevel(3);
 $s('b_kz').oninput=e=>{KP.size=+e.target.value;kLbl();};
 $s('b_ka').oninput=e=>{KP.amp=+e.target.value;$s('b_kal').textContent='Kedalaman: '+KP.amp.toFixed(2)+' m';};
 $s('b_kst').onchange=e=>{KP.steep=e.target.checked;};
 $s('b_kseed').onclick=()=>{KP.seed=(Math.random()*1e6)|0;msg('Pola diacak.');};
 // ----- MAGIC WAND: ketuk bahan (cat / Top image) di terrain -> pilih area bersambung bahan itu -> jadikan bukit / tanjakan -----
 const W={mask:null,n:0,box:null,ver:0,outF:null,outV:-1,line:null,dir:null,mode:'set'};
 window.__scuReset=()=>{B.undo=null;W.mask=null;W.n=0;W.box=null;W.ver++;};
 const wmsg=t=>{$s('w_msg').textContent=t;document.getElementById('bt').textContent=t;};
 function hAt(x,z){const GX=ED.F.GX,GZ=ED.F.GZ,Wg=GX.length,Hg=GZ.length,Y=ED.F.Y;
  const i=Math.min(Wg-2,Math.max(0,lb(GX,x)-1)),j=Math.min(Hg-2,Math.max(0,lb(GZ,z)-1));
  const tx=Math.min(1,Math.max(0,(x-GX[i])/(GX[i+1]-GX[i]))),tz=Math.min(1,Math.max(0,(z-GZ[j])/(GZ[j+1]-GZ[j])));
  return Y[j*Wg+i]*(1-tx)*(1-tz)+Y[j*Wg+i+1]*tx*(1-tz)+Y[(j+1)*Wg+i]*(1-tx)*tz+Y[(j+1)*Wg+i+1]*tx*tz;}
 function wandFill(px,pz){
  const Wp=ED.N*ED.PPT,D=ED.paintD,thr=Math.max(1,Math.round(+$s('w_t').value/100*255));
  const key=c=>{const o=c*4,id=D[o];return id>0&&D[o+1]>=thr?id:0;};
  const c0=pz*Wp+px,k0=key(c0),reg=new Uint8Array(Wp*Wp),st=new Int32Array(Wp*Wp);let sp=0;
  st[sp++]=c0;reg[c0]=1;
  while(sp){const c=st[--sp],x=c%Wp;
   if(x>0&&!reg[c-1]&&key(c-1)===k0){reg[c-1]=1;st[sp++]=c-1;}
   if(x<Wp-1&&!reg[c+1]&&key(c+1)===k0){reg[c+1]=1;st[sp++]=c+1;}
   if(c>=Wp&&!reg[c-Wp]&&key(c-Wp)===k0){reg[c-Wp]=1;st[sp++]=c-Wp;}
   if(c<Wp*Wp-Wp&&!reg[c+Wp]&&key(c+Wp)===k0){reg[c+Wp]=1;st[sp++]=c+Wp;}}
  return {reg,k0};
 }
 function wandStat(){const Wp=ED.N*ED.PPT,M=W.mask;let n=0,x0=Wp,x1=-1,z0=Wp,z1=-1;
  for(let z=0;z<Wp;z++)for(let x=0;x<Wp;x++)if(M[z*Wp+x]){n++;if(x<x0)x0=x;if(x>x1)x1=x;if(z<z0)z0=z;if(z>z1)z1=z;}
  W.n=n;W.box=n?{x0,x1,z0,z1}:null;W.ver++;}
 // jembatan untuk bot: area terpilih (magic wand dan/atau tile) dalam koordinat dunia; 1 petak = 1 satuan
 window.__areaInfo=()=>{
  const half=ED.N/2,out={};
  if(W.n&&W.box){const b=W.box;out.wand={x0:b.x0/ED.PPT-half,x1:(b.x1+1)/ED.PPT-half,z0:b.z0/ED.PPT-half,z1:(b.z1+1)/ED.PPT-half,petak:+(W.n/(ED.PPT*ED.PPT)).toFixed(2)};}
  if(sel.size){let a=1e9,b=-1e9,c=1e9,d=-1e9;sel.forEach(k=>{const ci=k%ED.N,cj=(k/ED.N)|0;if(ci<a)a=ci;if(ci>b)b=ci;if(cj<c)c=cj;if(cj>d)d=cj;});out.tiles={x0:a-half,x1:b+1-half,z0:c-half,z1:d+1-half,petak:sel.size};}
  return out;
 };
 function wandClick(p){
  const Wp=ED.N*ED.PPT,px=Math.min(Wp-1,Math.max(0,Math.floor((p.x+ED.N/2)*ED.PPT))),pz=Math.min(Wp-1,Math.max(0,Math.floor((p.z+ED.N/2)*ED.PPT)));
  if(!W.mask||W.mask.length!==Wp*Wp)W.mask=new Uint8Array(Wp*Wp);
  const {reg,k0}=wandFill(px,pz),M=W.mask,mode=$s('w_mode').value;
  if(mode==='set')W.mask=reg;else if(mode==='add'){for(let i=0;i<M.length;i++)if(reg[i])M[i]=1;}else{for(let i=0;i<M.length;i++)if(reg[i])M[i]=0;}
  wandStat();
  wmsg(W.n?'Terpilih: '+W.n+' piksel (~'+(W.n/(ED.PPT*ED.PPT)).toFixed(1)+' petak), bahan '+(k0>0?MID[k0-1]:'Top image ('+gen.top+')')+'.':'Tidak ada area terpilih.');
 }
 function wandOutline(){
  if(W.line){scene.remove(W.line);W.line.geometry.dispose();W.line=null;}
  if(W.dir){scene.remove(W.dir);W.dir.geometry.dispose();W.dir=null;}
  W.outF=ED.F;W.outV=W.ver;
  const Wp=ED.N*ED.PPT;if(!W.mask||W.mask.length!==Wp*Wp||!W.n)return;
  const M=W.mask,{x0,x1,z0,z1}=W.box,u=1/ED.PPT,hn=ED.N/2,pos=[],ys=.05;
  const seg=(ax,az,bx,bz)=>{const A=[ax*u-hn,az*u-hn],B2=[bx*u-hn,bz*u-hn];pos.push(A[0],hAt(A[0],A[1])+ys,A[1],B2[0],hAt(B2[0],B2[1])+ys,B2[1]);};
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){if(!M[z*Wp+x])continue;
   if(z===0||!M[(z-1)*Wp+x])seg(x,z,x+1,z);
   if(z===Wp-1||!M[(z+1)*Wp+x])seg(x,z+1,x+1,z+1);
   if(x===0||!M[z*Wp+x-1])seg(x,z,x,z+1);
   if(x===Wp-1||!M[z*Wp+x+1])seg(x+1,z,x+1,z+1);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  W.line=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0xffd23f,depthTest:false,transparent:true}));W.line.renderOrder=22;W.line.frustumCulled=false;scene.add(W.line);
  // panah arah tanjakan (ujung = sisi tinggi)
  const a=+$s('w_a').value*Math.PI/180,cx=((x0+x1+1)/2)*u-hn,cz=((z0+z1+1)/2)*u-hn,L=Math.max(.6,Math.hypot(x1-x0+1,z1-z0+1)*u*.4),dx=Math.cos(a),dz=Math.sin(a),tx=cx+dx*L,tz=cz+dz*L;
  const P2=(x,z)=>[x,hAt(x,z)+.12,z],q=[...P2(cx,cz),...P2(tx,tz),...P2(tx,tz),...P2(tx-dx*.25-dz*.15,tz-dz*.25+dx*.15),...P2(tx,tz),...P2(tx-dx*.25+dz*.15,tz-dz*.25-dx*.15)];
  const g2=new THREE.BufferGeometry();g2.setAttribute('position',new THREE.Float32BufferAttribute(q,3));
  W.dir=new THREE.LineSegments(g2,new THREE.LineBasicMaterial({color:0x4cd964,depthTest:false,transparent:true}));W.dir.renderOrder=22;W.dir.frustumCulled=false;scene.add(W.dir);
 }
 (function wt(){requestAnimationFrame(wt);const vis=on()&&S.panel==='wand';
  if(W.line)W.line.visible=vis;if(W.dir)W.dir.visible=vis&&W.rampShow;
  if(vis&&(W.outF!==ED.F||W.outV!==W.ver))wandOutline();})();
 function chamfer(a,w,h){const d1=1,d2=1.4142;
  for(let z=0;z<h;z++)for(let x=0;x<w;x++){const i=z*w+x;let v=a[i];if(v===0)continue;
   if(x>0)v=Math.min(v,a[i-1]+d1);
   if(z>0){v=Math.min(v,a[i-w]+d1);if(x>0)v=Math.min(v,a[i-w-1]+d2);if(x<w-1)v=Math.min(v,a[i-w+1]+d2);}
   a[i]=v;}
  for(let z=h-1;z>=0;z--)for(let x=w-1;x>=0;x--){const i=z*w+x;let v=a[i];if(v===0)continue;
   if(x<w-1)v=Math.min(v,a[i+1]+d1);
   if(z<h-1){v=Math.min(v,a[i+w]+d1);if(x<w-1)v=Math.min(v,a[i+w+1]+d2);if(x>0)v=Math.min(v,a[i+w-1]+d2);}
   a[i]=v;}}
 function wandApply(kind){
  const Wp=ED.N*ED.PPT;
  if(!W.mask||W.mask.length!==Wp*Wp||!W.n){wmsg('Pilih area dulu: ketuk bahan di terrain.');return;}
  const Hh=+$s('w_h').value,k=+$s('w_k').value,skm=+$s('w_sk').value,ang=+$s('w_a').value*Math.PI/180;
  if(Math.abs(Hh)<1e-6){wmsg('Tinggi 0: geser slider tinggi dulu.');return;}
  try{
   const t0=performance.now(),M=W.mask,B0=W.box,sk=skm*ED.PPT,pad=Math.ceil(sk)+2,bx0=B0.x0-pad,bz0=B0.z0-pad,bw=B0.x1-B0.x0+1+2*pad,bh=B0.z1-B0.z0+1+2*pad,BIG=1e9;
   const dIn=new Float32Array(bw*bh),dOut=new Float32Array(bw*bh),cs=Math.cos(ang),sn=Math.sin(ang);let umin=1e9,umax=-1e9;
   for(let z=0;z<bh;z++)for(let x=0;x<bw;x++){const px=bx0+x,pz=bz0+z,s=px>=0&&pz>=0&&px<Wp&&pz<Wp&&M[pz*Wp+px]===1,i=z*bw+x;dIn[i]=s?BIG:0;dOut[i]=s?0:BIG;
    if(s){const uu=(px+.5)*cs+(pz+.5)*sn;if(uu<umin)umin=uu;if(uu>umax)umax=uu;}}
   chamfer(dIn,bw,bh);chamfer(dOut,bw,bh);
   let dMax=0;for(let i=0;i<dIn.length;i++)if(dIn[i]>dMax&&dIn[i]<BIG)dMax=dIn[i];
   const GX=ED.F.GX,GZ=ED.F.GZ,Wg=GX.length,Hg=GZ.length,Y=ED.F.Y;let ch=0;
   for(let j=1;j<Hg-1;j++)for(let i=1;i<Wg-1;i++){   // titik tepi luar terrain terkunci
    const fx=(GX[i]+ED.N/2)*ED.PPT,fz=(GZ[j]+ED.N/2)*ED.PPT,x=Math.floor(fx)-bx0,z=Math.floor(fz)-bz0;if(x<0||z<0||x>=bw||z>=bh)continue;
    const idx=z*bw+x,inside=dIn[idx]>0,sd=inside?dIn[idx]-.5:-(dOut[idx]-.5);let add=0;
    if(kind==='hill'){const s=Math.min(1,Math.max(0,(sd+sk)/(dMax-.5+sk)));if(s<=0)continue;const e=s*s*(3-2*s);add=Hh*Math.pow(e,k);}
    else{const r=Math.min(1,Math.max(0,((fx*cs+fz*sn)-umin)/Math.max(1e-6,umax-umin)));let f=1;if(!inside){if(sk<=0)continue;const q=1+sd/sk;if(q<=0)continue;f=q*q*(3-2*q);}add=Hh*r*f;}
    if(add!==0){Y[j*Wg+i]+=add;ch++;}}
   ED.F={...ED.F};ED.geoDirty=true;ED.sculptMs=performance.now()-t0;later();
   wmsg((kind==='hill'?'Bukit ':'Tanjakan ')+(Hh>0?'+':'')+Hh.toFixed(2)+' m: '+ch+' titik kisi diubah.'+(ch<12?' Sedikit titik: coba Kisi halus (kuas bebas, level 3).':''));
  }catch(err){fail('Magic wand',err);}
 }

 window.wandTap=(e,o)=>{
  if(!on()||S.panel!=='wand')return false;
  if(o!==grp)return true;
  const p=hitAt(e);if(p)wandClick(p);return true;
 };
 $s('w_t').oninput=e=>{$s('w_tl').textContent='Ambang cat: '+e.target.value+'%';};
 $s('w_h').oninput=e=>{const v=+e.target.value;$s('w_hl').textContent='Tinggi: '+(v>0?'+':'')+v.toFixed(2)+' m';};
 $s('w_k').oninput=e=>{const v=+e.target.value;$s('w_kl').textContent='Kelancipan: '+v.toFixed(2)+(v===1?' (kubah)':'');};
 $s('w_sk').oninput=e=>{$s('w_sl').textContent='Landai tepi: '+(+e.target.value).toFixed(2)+' m';};
 $s('w_a').oninput=e=>{$s('w_al').textContent='Arah tanjakan: '+e.target.value+'\u00b0';if(W.mask)wandOutline();};
 
 $s('w_none').onclick=()=>{if(W.mask)W.mask.fill(0);W.n=0;W.box=null;W.ver++;wmsg('Pilihan area dikosongkan.');};
 function wandAct(){const a=$s('w_act').value;$s('w_gh').hidden=false;$s('w_gs').hidden=false;$s('w_gk').hidden=a!=='hill';$s('w_ga').hidden=a!=='ramp';$s('w_go').textContent=a==='hill'?'Jadikan bukit':a==='ramp'?'Jadikan tanjakan':$s('w_go').textContent;W.rampShow=a==='ramp';if(W.mask)wandOutline();}
 $s('w_act').onchange=wandAct;
 $s('w_go').onclick=()=>wandApply($s('w_act').value);

function startToolbar(){
 // ----- bar alat -----
 const setPanel=p=>{S.panel=S.panel===p?null:p;dockS.classList.toggle('collapsed',!S.panel);
  $s('s_smooth').classList.toggle('on',S.panel==='smooth');$s('s_hill').classList.toggle('on',S.panel==='hill');
  $s('sp-smooth').hidden=S.panel!=='smooth';$s('sp-hill').hidden=S.panel!=='hill';
  $s('sp-brush').hidden=S.panel!=='brush';$s('s_brush').classList.toggle('on',S.panel==='brush');$s('sp-wand').hidden=S.panel!=='wand';$s('s_wand').classList.toggle('on',S.panel==='wand');
  $s('sflytitle').textContent=S.panel==='hill'?'Bukit':S.panel==='brush'?'Kuas bebas':S.panel==='wand'?'Magic wand':'Haluskan';
  if(S.panel==='brush')msg('Kuas: geser di terrain untuk memahat.');else B.hp=null;if(S.panel==='wand')msg('Magic wand: ketuk bahan di terrain untuk memilih areanya.');
  if(S.panel==='smooth'){const l=SC.fieldLayout(ED.F).level;$s('s_lv').value=l;$s('s_lvl').textContent='Level: '+l;}
  if(S.panel!=='hill'){clearGhost();}S.hSig='';};
 $s('s_brush').onclick=()=>setPanel('brush');$s('s_wand').onclick=()=>setPanel('wand');$s('s_smooth').onclick=()=>setPanel('smooth');$s('s_hill').onclick=()=>setPanel('hill');
 const ICO={tile:'<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',brush:'<path d="M18 3l3 3-9 9-3-3z"/><path d="M9 12c-2.5 0-4 1.5-4 4 0 2-1 3-2 3.5 3 .8 8 0 8-4"/>'};
 const setMode=m=>{const mt=$s('scutools');
  if(m==='tile'){if(S.panel==='brush'||S.panel==='wand'||S.panel==='smooth')setPanel(S.panel);}
  else if(S.panel==='hill')setPanel('hill');
  mt.dataset.m=m;const b=$s('s_mode');b.firstChild.innerHTML=ICO[m];
  b.title=m==='tile'?'Mode: Tile (ketuk untuk pindah ke Kuas)':'Mode: Kuas (ketuk untuk pindah ke Tile)';
  msg(m==='tile'?'Mode Tile: pilih petak, bukit, simpan dan apply kedalaman.':'Mode Kuas: kuas bebas, magic wand, haluskan, ratakan, reset.');};
 $s('s_mode').onclick=()=>setMode($s('scutools').dataset.m==='tile'?'brush':'tile');
 $s('s_lv').oninput=e=>{$s('s_lvl').textContent='Level: '+e.target.value;};
 $s('s_lv').onchange=e=>applyLevel(+e.target.value);
 const hlab=()=>{const h=+$s('s_h').value,st=+$s('s_st').value;$s('s_hl').textContent='Tinggi puncak: '+(h>0?'gundukan +':h<0?'lekukan ':'')+h.toFixed(2);$s('s_sl').textContent='Kelancipan: '+st.toFixed(2)+(st===1?' (kubah)':'');};
 $s('s_h').oninput=hlab;$s('s_st').oninput=hlab;$s('s_hdo').onclick=applyHill;
 $s('s_multi').onclick=e=>{S.multi=!S.multi;e.currentTarget.classList.toggle('on',S.multi);msg(S.multi?'Pilih ganda aktif: ketuk bulatan untuk tambah / buang.':'Pilih ganda mati.');};
 $s('tools').addEventListener('click',e=>{if(!e.target.closest('#t_clear'))return;e.stopPropagation();$s('snone').click();},true);
 $s('s_clear').onclick=()=>{$s('snone').click();msg('Pilihan dikosongkan.');};
 $s('s_reset').onclick=()=>{ED.F=mkF();ED.geoDirty=true;later();msg('Tinggi direset.');};
 const savedText=()=>S.saved?(S.saved.depth>0?'gundukan +':'lekukan ')+S.saved.depth.toFixed(2)+', lebar '+Math.round(S.saved.width*100)+'%':'belum ada data';
 $s('s_save').onclick=()=>{const R=refInfo();if(!R){msg('Pilih petak dulu.');return;}
  const z=ZB[S.zone],L=SC.fieldLayout(ED.F);let sum=0;for(let b=z[1];b<=z[1]+1;b++)for(let a=z[0];a<=z[0]+1;a++)sum+=ED.F.Y[(R.cj*R.M+b*R.Nn)*R.W+R.ci*R.M+a*R.Nn];
  const d=Math.round((sum/4-ED.F.S)*PXU*100)/100;if(Math.abs(d)<1e-3){msg('Titik ini rata, tidak ada yang disimpan.');return;}
  S.saved={depth:d,width:Math.round(L.width*1e4)/1e4};try{localStorage.setItem('chubby_mini_saved',JSON.stringify(S.saved));}catch(e){}msg('Tersimpan: '+savedText()+'.');};
 $s('s_apply').onclick=()=>{if(!S.saved){msg('Belum ada data. Pilih titik berpahat lalu tekan simpan.');return;}
  applyDent(S.saved.depth,Object.assign({},S.zones));if(Math.abs(SC.fieldLayout(ED.F).width-S.saved.width)>1e-3)applyWidth(S.saved.width);};
 ['pointerdown','pointermove','pointerup','pointercancel','wheel'].forEach(t=>dockS.addEventListener(t,e=>e.stopPropagation()));
 hlab();requestAnimationFrame(tick);
}
return {$s,S,W,chamfer,fail,hAt,lb,on,gates,grp,wandAct,wmsg,startToolbar};
}
};
