// texturer.js - mesin gambar tekstur, dipisah dari editor_rumput.html (isi tidak diubah).
// Muat SESUDAH skrip engine (yang membuat __d) dan SEBELUM skrip utama editor_rumput.html.
__d['./texturer.js']=function(module,exports,require){
// TEXTURER: satu fungsi untuk semua tekstur (tile/bata, papan, warna rata, gradient, atlas slot, noise, triplanar) + brush dan mask sebagai parameter.
// Matematika murni: menggambar ke buffer RGBA sendiri (tanpa canvas / DOM / Blockbench), jadi bisa dites di mana saja.
// Pasangan placer.js dan cutter.js: cutter menghasilkan lubang, texturer memakai lubang itu supaya bata berhenti rapi di tepi bukaan.
// Menggantikan: paintWall, drawBevelTile, slotTexture/tileUV, gradTexture/gradPointUV, flatTexture, paintCube, brushedTile, brush.overlay,
// serta pengatur tata letak sel (gridCells, slotIdx, jitterBounds, cellDamage) milik builder/roof/wear.
//
//   const { texturer } = require('./texturer');
//   const r = texturer(spec);     // -> { image:{w,h,data}, ... }  (lihat tiap kind)
//
// ---------- kind: 'surface' (default): satu muka (dinding, sisi atap, papan) ----------
//   size [L, H]      meter. Koordinat permukaan: a = 0..L sepanjang panjang, y = 0..H dari BAWAH.
//   ppm              piksel per meter (kosong = otomatis dari ukuran sel dan celah, maks 1024 px per sisi)
//   palette          { peran: '#hex' }   MASKING WARNA: warna apa pun di spec boleh ditulis '$peran' dan baru diisi di sini
//   base             warna latar '#hex' | '$peran' | { gradient:{ c1, c2, dir:'y'|'x'|'radial' } }   (default = tiles.gapColor)
//   tiles            (opsional) grid sel:
//        rows, cols, gap (m), noise 0..0.9, seed, mode 'kolom'|'baris'|'catur'|'acak'|'daftar', off, list [slot...] (mode 'daftar', dipakai berulang)
//        slots [{ color | role }]  atau ['#hex'...]       gapColor (warna celah; juga warna tepi bevel kalau bevelColor kosong)   bevelColor (warna tepi bevel sendiri)   bevelDark 0..1 (kekuatan sisi gelap bevel, 1 = bawaan)   bevelShade (warna sisi gelap bevel; kosong = warna ubin digelapkan)
//        bevel 0..1, bevelLv 1..3                         rusak 0..1 (peluang sel patah), tambal 0..1 (peluang patahan ditambal sel tetangga)
//        colWeights [..]   papan: 1 baris, lebar kolom = bobot (rows diabaikan, gap diabaikan), noise tetap berlaku
//        holes [{a1,a2,y1,y2}]  atau  cutters + wall   -> tata letak ikut lubang: baris dipatah di tinggi lubang, bata berhenti di tepi lubang
//        fit 'grid' (rata, default tanpa lubang) | 'holes' (hole-aware, default bila ada lubang)
//   brush            { style:'halus'|'kasar'|{tebal,panjang,luas,alpha,goyang}, strength 0.6, dir 'auto'|'h'|'v'|'any' (any = arah acak tiap goresan), scope 'surface'|'tile', seed }
//   -> { image, ppm, cells, uv(a,y)=>[u,v] (0..1, v=0 di atas), info }
//
// ---------- kind: 'atlas': banyak slot warna dalam satu gambar (untuk part yang berbagi tekstur) ----------
//   slots [{color|role, flat?}]   bevel { level 1..3, ar (aspek tile 0.25..4), bf (lebar tepi 0.02..0.45) } | null   brush (scope selalu per tile)   palette
//   -> { image, G, uv(i,tu,tv), rect(i,lo?,hi?) }   (semua 0..1)
//
// ---------- kind: 'flat'  { color, palette }  -> { image 16x16 } ----------
// ---------- kind: 'gradient' { c1, c2, dir 'x'|'y'|'radial', size 64, palette } -> { image, project(bbox, p) } ----------
//   project = proyeksi titik 3D ke uv dalam bbox {x0,x1,y0,y1,z0,z1} (rumus gradPointUV lama, hasil 0..1)
//
// ---------- Helper yang juga diekspor ----------
//   layout(tiles, L, H)  daftar sel tanpa menggambar (untuk geometri per-sel)    holesFromCutters(wall, cutters)  cutter -> holes koordinat permukaan
//   toPNG(image) Buffer PNG    brushOverlay    bevelTile    slotIdx    jitterBounds    cellDamage    shadeHex / varyHex (variasi warna per elemen)

// ================= UPGRADE: mask, noise, triplanar =================
// Semua parameter lama tidak berubah. Tanpa 'mask' dan tanpa kind baru, hasilnya identik piksel per piksel dengan versi sebelumnya.
//
// ---------- mask (parameter untuk SEMUA kind): lapisan bahan yang dicampur lewat medan 0..1 ----------
//   mask: { with, by, amount, blend }   atau array lapisan (dipakai berurutan, yang belakang di atas)
//     with    bahan: '#hex' | '$peran' | { color } | { role } | { texture: <spec texturer lain>, scale, filter } | { image:{w,h,data}, scale, filter }
//             scale = meter per ulangan. Surface tanpa scale = direntangkan memenuhi permukaan. Surface dengan texture tanpa size/ppm ikut ukuran permukaan.
//     by      medan 0..1 (angka, atau { type, ..., remap:[lo,hi], invert, amount }). Kosong = seluruh permukaan.
//     amount  0..1 pengali lapisan (default 1)           blend 'mix' (default) | 'multiply' | 'add'
//   Urutan kerja surface: base -> tiles -> brush -> mask.   Kind lain: mask dipasang di atas image jadi (ukuran meter = maskSize, default [1,1]).
//
//   type  parameter (meter, kecuali norm:true = pecahan 0..1 dari ukuran permukaan / bbox mesh)
//   const   { value }
//   ramp    { axis:'x'|'y'|'z'|'radial'|'dir', from, to, norm, c, dir }       turun / naik linear (lumut di bawah: axis 'y', from 0.5, to 0)
//   noise   { scale (angka atau [sx,sy,sz]), octaves 1..6, seed }             noise 3D; scale beda per sumbu = goresan (hujan = [2,0.2,2])
//   curve   { points:[[a,y]...], width, soft, closed, norm, plane }           jalur / garis (plane 'xz' | 'xy' | 'zy' hanya di triplanar)
//   shape   { shape:'rect'|'ellipse', box:[a1,y1,a2,y2], soft, norm, plane }
//   dots    { count, rmin, rmax, seed, soft, bias (default 2 = lebih banyak yang kecil), grow, shift [da,dy], spread (default true = tidak tumpang tindih), wrap, norm, lobes (default 1; >1 = gumpalan tak beraturan), lobeSpread, lobeMin }   bercak BULAT acak; norm:true -> rmin/rmax = pecahan sisi terpendek
//   holes   { margin, soft }              dekat lubang bukaan (surface; lubang dari tiles.holes, holes, atau cutters + wall)
//   edge    { margin, soft }              dekat tepi permukaan (surface)
//   slope   { from, to, up:[0,1,0] }      berdasar normal titik: arah atas = 1 (lumut di sisi atas)
//   image   { image, channel:'lum'|'a'|'r'|'g'|'b', box | repeat, norm, plane }   stamp / cetakan; box = tempat cap, tanpa box = direntangkan
//   combine { op:'mul'|'add'|'max'|'min'|'sub', of:[field, field, ...] }
//   Surface: normal permukaan = spec.normal (default [0,0,1]), untuk field slope.
//
// ---------- kind: 'noise' { size px 64, cells 4, octaves 2, seed, contrast 1, c1, c2 | colors:[...] } -> { image }  tile prosedural yang mulus diulang ----------
//
// ---------- kind: 'triplanar': bake tekstur untuk mesh bebas (rumah hasil cutter, blob, hewan) ----------
//   mesh            { verts, faces }  (muka berlawanan jarum jam dari luar; boxMesh(part) membuat dari part)
//   base            bahan dasar (sama dengan 'with'); tekstur disampel triplanar: tiga proyeksi dicampur menurut normal
//   scale           meter per ulangan tile (default 1)       sharp 4 (makin besar makin tegas antar sumbu)       filter 'nearest' | 'linear'
//   mask            sama dengan di atas; field slope / ramp / noise memakai posisi dan normal dunia titik itu
//   normals         'flat' (default) | 'smooth' (normal vertex dirata-rata lalu diinterpolasi)       orient 'winding' (default) | 'centroid' (balik normal yang menghadap ke dalam)
//   ppm 16          piksel per meter        maxSize 1024  (ppm turun otomatis kalau tidak muat, tercatat di warn)       pad 2  pot true
//   -> { image, uvs[muka][titik]=[u,v] (v=0 di atas), uvPx (piksel), uv(muka,titik), faceRect, sample(p,n)=>[r,g,b], warn, info }
//   Tiap muka dapat petak sendiri; isi petak dihitung dari posisi dunia, jadi tidak ada sambungan antar muka.

// ================= UPGRADE 2: poly, strip, tint / flip, filter linear =================
// Hanya MENAMBAH. Tipe dan parameter lama tidak berubah (hasil lama identik piksel per piksel). Semua tambahan ini generik (tidak tahu apa itu tile / kurva Texturing).
// Konvensi: koordinat permukaan memakai y KE ATAS (0 = bawah). Opsi ydown:true = titik ditulis dengan y ke BAWAH (konvensi gambar, 0 = atas).
//
//   field  poly   { polys:[[[a,y]...], ...], norm, ydown, soft, band:{ width, side:'in'|'out' } }
//       Isi poligon (aturan genap-ganjil, gabungan semua polys). 1 di dalam, 0 di luar, halus selebar soft (meter; bawaan 2 piksel).
//       band: bukan isi, tapi pita di dekat BATAS poligon: 1 tepat di batas, turun linear ke 0 sejauh band.width, hanya di sisi 'in' atau 'out'.
//       norm: titik 0..1 dari ukuran permukaan.
//   field  image  + { filter:'linear' }   sampel bilinear (bawaan tetap terdekat)
//   with   { image | texture, ..., tint:'#hex'|'$peran', flip:[x,y] }   tint = dikali warna; flip = cermin gambar sebelum dipakai
//   with   { strip:{ image, width, period, fit, norm, ydown, strips:[{ path:[[a,y]...], offset, flip, repeat, draw:[bool per segmen] }] } }   (hanya 2D)
//       Gambar (boleh transparan) ditempel MENGIKUTI jalur. Sumbu x gambar = sepanjang jalur, sumbu y gambar = menyilang jalur.
//       Jarak bertanda v dari jalur, v positif = SISI KANAN arah jalan (dilihat di layar). Pita: v dari offset sampai offset + width (bawaan offset = -width/2, di tengah).
//       Baris atas gambar ada di v = offset. flip: cerminkan gambar menyilang jalur. period: panjang satu ulangan (bawaan: lebar gambar x width / tinggi gambar).
//       fit (bawaan true): jumlah ulangan dibulatkan supaya jalur memuat kelipatan bulat. repeat: paksa jumlah ulangan.
//       draw: per segmen jalur, false = tidak digambar tapi fase tetap dihitung. Alpha gambar ikut menjadi kekuatan lapisan.
//       Satu strip saja boleh ditulis langsung: strip:{ image, path, offset, flip, ... }.
//   material boleh mengisi alpha (out[3]); lapisan mengalikan kekuatannya dengan alpha itu. Bahan lama tidak mengisinya (255), jadi tidak berubah.

// ================= util =================
const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
const HEXRE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
function hexRgb(h) { h = String(h).replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

function makeResolver(palette) {
  const pal = palette || {};
  return function col(c, what = 'warna') {
    if (c && typeof c === 'object') c = c.color !== undefined ? c.color : c.role !== undefined ? '$' + c.role : undefined;
    if (typeof c === 'string' && c[0] === '$') { const v = pal[c.slice(1)]; if (!HEXRE.test(v || '')) throw new Error(`texturer: peran warna '${c.slice(1)}' tidak ada di palette (${what})`); return v; }
    if (!HEXRE.test(c || '')) throw new Error(`texturer: ${what} bukan hex atau '$peran': ${JSON.stringify(c)}`);
    return c;
  };
}

// ================= buffer gambar =================
const newImage = (w, h, rgb) => {
  const data = new Uint8ClampedArray(w * h * 4);
  if (rgb) for (let i = 0; i < w * h; i++) { data[i * 4] = rgb[0]; data[i * 4 + 1] = rgb[1]; data[i * 4 + 2] = rgb[2]; data[i * 4 + 3] = 255; }
  return { w, h, data };
};
function fillRectA(img, x, y, w, h, rgb, a) {
  const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(img.w, x + w), y1 = Math.min(img.h, y + h), d = img.data;
  for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
    const o = (py * img.w + px) * 4;
    d[o] = d[o] * (1 - a) + rgb[0] * a; d[o + 1] = d[o + 1] * (1 - a) + rgb[1] * a; d[o + 2] = d[o + 2] * (1 - a) + rgb[2] * a; d[o + 3] = 255;
  }
}
const rint = x => { const f = Math.floor(x), d = x - f; return d < 0.5 ? f : d > 0.5 ? f + 1 : (f % 2 === 0 ? f : f + 1); };
const c8 = x => x !== x || x <= 0 ? 0 : x >= 255 ? 255 : rint(x);
function blitAlpha(dst, src, ox, oy) {
  const dw = dst.w, dh = dst.h, sw = src.w, sh = src.h;
  const x0 = Math.max(0, ox), y0 = Math.max(0, oy), x1 = Math.min(dw, ox + sw), y1 = Math.min(dh, oy + sh);
  if (x1 <= x0 || y1 <= y0) return;
  const D = dst.data, S = src.data;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const so = ((y - oy) * sw + (x - ox)) * 4, d = (y * dw + x) * 4;
    const a = S[so + 3] / 255, da = D[d + 3] / 255, oa = a + da * (1 - a), safe = oa > 1e-9 ? oa : 1;
    for (let k = 0; k < 3; k++) D[d + k] = c8((S[so + k] * a + D[d + k] * da * (1 - a)) / safe);
    D[d + 3] = c8(oa * 255);
  }
}
function blit(dst, src, ox, oy) {
  if (src.alpha) return blitAlpha(dst, src, ox, oy);
  for (let py = 0; py < src.h; py++) { const y = oy + py; if (y < 0 || y >= dst.h) continue;
    for (let px = 0; px < src.w; px++) { const x = ox + px; if (x < 0 || x >= dst.w) continue; const s = (py * src.w + px) * 4, o = (y * dst.w + x) * 4;
      dst.data[o] = src.data[s]; dst.data[o + 1] = src.data[s + 1]; dst.data[o + 2] = src.data[s + 2]; dst.data[o + 3] = 255; } }
}
const inPoly = (x, y, P) => { let ins = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const u = P[i], v = P[j], xi = u[0], yi = u[1], xj = v[0], yj = v[1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins; } return ins; };
// salin src ke dst di (ox,oy) hanya di dalam poligon P (koordinat piksel dst), tepi diperhalus 2x2 (padanan ctx.clip)
// Hasil sama dengan versi lama; bedanya: hanya memindai kotak pembatas poligon, dan tanpa membuat array / destructuring per sampel (itu yang membuat GC berat).
function blitPoly(dst, src, ox, oy, P) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < P.length; i++) { const q = P[i]; if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
  const pa = Math.max(0, Math.floor(y0 - oy) - 1), pb = Math.min(src.h, Math.ceil(y1 - oy) + 1), qa = Math.max(0, Math.floor(x0 - ox) - 1), qb = Math.min(src.w, Math.ceil(x1 - ox) + 1);
  for (let py = pa; py < pb; py++) { const y = oy + py; if (y < 0 || y >= dst.h) continue;
    for (let px = qa; px < qb; px++) { const x = ox + px; if (x < 0 || x >= dst.w) continue;
      let c = 0;
      if (inPoly(x + .25, y + .25, P)) c++;
      if (inPoly(x + .75, y + .25, P)) c++;
      if (inPoly(x + .25, y + .75, P)) c++;
      if (inPoly(x + .75, y + .75, P)) c++;
      if (!c) continue;
      const a = c / 4, s = (py * src.w + px) * 4, o = (y * dst.w + x) * 4;
      for (let k = 0; k < 3; k++) dst.data[o + k] = dst.data[o + k] * (1 - a) + src.data[s + k] * a; dst.data[o + 3] = 255; } }
}

// ================= bevel (port drawBevelTile) =================
function bevelTile(Nw, Nh, color, level, B, edgeCol, bd, shCol) {
  if (bd == null) bd = 1;   // kekuatan gelap bevel 0..1: mengalikan sisi gelap dan AO level 3 (1 = seperti semula)
  const img = newImage(Nw, Nh), d = img.data, [r, g, b] = hexRgb(color), eg = edgeCol ? hexRgb(edgeCol) : [r * 0.4, g * 0.4, b * 0.4], sh = shCol ? hexRgb(shCol) : null;
  const Lx = -0.5 / Math.hypot(0.5, 0.7), Ly = -0.7 / Math.hypot(0.5, 0.7), gain = level === 1 ? 0.45 : 0.6;
  const ss = (a, c, v) => { const t = Math.min(Math.max((v - a) / (c - a), 0), 1); return t * t * (3 - 2 * t); };
  for (let py = 0; py < Nh; py++) for (let px = 0; px < Nw; px++) {
    const X = px + 0.5, Y = py + 0.5, dx = X - Math.min(Math.max(X, B), Nw - B), dy = Y - Math.min(Math.max(Y, B), Nh - B), len = Math.hypot(dx, dy), dist = len / B;
    let R = r, G = g, Bc = b;
    if (len > 0) {
      const th = level === 1 ? Math.PI / 4 : Math.min(dist, 1) * Math.PI / 2, lit = ((dx / len) * Lx + (dy / len) * Ly) * Math.sin(th) * gain * (edgeCol ? 1 - ss(0.7, 1.0, dist) : 1);
      if (lit > 0) { R += (255 - R) * lit; G += (255 - G) * lit; Bc += (255 - Bc) * lit; } else if (sh) { const m = Math.min(1, -lit * bd * 1.6); R += (sh[0] - R) * m; G += (sh[1] - G) * m; Bc += (sh[2] - Bc) * m; }   // sisi bayangan ditarik ke warna pilihan
      else { R *= 1 + lit * bd; G *= 1 + lit * bd; Bc *= 1 + lit * bd; }
      if (level === 3) { const a3 = 0.25 * bd * ss(0.55, 1, dist); if (sh) { R += (sh[0] - R) * a3; G += (sh[1] - G) * a3; Bc += (sh[2] - Bc) * a3; } else { const ao = 1 - a3; R *= ao; G *= ao; Bc *= ao; } }
      const t = ss(0.88, 1.0, dist);
      R += (eg[0] - R) * t; G += (eg[1] - G) * t; Bc += (eg[2] - Bc) * t;
    }
    const o = (py * Nw + px) * 4; d[o] = R; d[o + 1] = G; d[o + 2] = Bc; d[o + 3] = 255;
  }
  return img;
}

// cache bevel lintas pemanggilan: bevelTile hanya bergantung pada argumennya, dan hasilnya hanya dibaca (blit / blitPoly), tidak diubah.
// Tiap tile Detail membuat pola Sel dengan seed sendiri, tapi ukuran sel, warna, dan lebar bevelnya sama, jadi bevel tidak perlu digambar ulang per tile.
const BEV_CACHE = new Map();
function bevelCached(Nw, Nh, color, level, B, edgeCol, bd, shCol) {
  const k = Nw + 'x' + Nh + '|' + color + '|' + level + '|' + B + '|' + (edgeCol || '') + '|' + (bd == null ? 1 : bd) + '|' + (shCol || '');
  let im = BEV_CACHE.get(k);
  if (!im) { im = bevelTile(Nw, Nh, color, level, B, edgeCol, bd, shCol); if (BEV_CACHE.size > 400) BEV_CACHE.clear(); BEV_CACHE.set(k, im); }
  return im;
}

// ================= brush (port brush.overlay, style bisa inline) =================
const STYLES = {
  halus: { tebal: [1, 2], panjang: [0.3, 1], luas: 60, alpha: 0.1, goyang: 0 },
  kasar: { tebal: [1, 3], panjang: [0.15, 0.7], luas: 35, alpha: 0.18, goyang: 1 },
};
function rng(seed) { let a = seed | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const mkRng = rng;   // alias: di compileField nama 'rng' dipakai lagi untuk rentang bidang
function hashSeed(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const brushOn = b => !!b && b.style !== 'off' && b.style !== undefined && b.style !== null;
function brushStyle(s) {
  if (s && typeof s === 'object') { const d = { ...STYLES.halus, ...s }; return d; }
  const S = STYLES[s]; if (!S) throw new Error('texturer: brush.style tidak dikenal: ' + s + ' (halus, kasar, atau objek {tebal,panjang,luas,alpha,goyang})');
  return S;
}
function brushOverlay(img, { dir = 'v', style, strength = 0.6, seed = 0 }) {
  const S = brushStyle(style), w = img.w, h = img.h, R = rng(seed), any = dir === 'any';   // 'any': tiap goresan memilih arahnya sendiri (tanah, tanpa serat searah)
  let vert = dir === 'v', along = vert ? h : w, across = vert ? w : h;
  const n = Math.max(1, Math.round(w * h / S.luas));
  for (let i = 0; i < n; i++) {
    if (any) { vert = R() < 0.5; along = vert ? h : w; across = vert ? w : h; }
    const th = Math.round(S.tebal[0] + R() * (S.tebal[1] - S.tebal[0])), len = Math.max(2, Math.round(along * (S.panjang[0] + R() * (S.panjang[1] - S.panjang[0]))));
    const pos = Math.floor(R() * across), start = Math.floor(R() * (along - len + 1)), dark = R() < 0.5;
    const a = Math.min(1, strength * S.alpha * (0.5 + R())), rgb = dark ? [0, 0, 0] : [255, 255, 255];
    const gw = S.goyang ? Math.round((R() - 0.5) * 2 * S.goyang) : 0, half = Math.floor(len / 2);
    if (vert) { fillRectA(img, pos, start, th, half, rgb, a); fillRectA(img, pos + gw, start + half, th, len - half, rgb, a); }
    else { fillRectA(img, start, pos, half, th, rgb, a); fillRectA(img, start + half, pos + gw, len - half, th, rgb, a); }
  }
}

// ================= tata letak sel (port jitterBounds, slotIdx, cellDamage, gridCells) =================
function jitterBounds(n, amp, seed, key) {
  const a = Math.min(Math.max(amp || 0, 0), 0.9), out = [];
  for (let i = 0; i <= n; i++) {
    const s = Math.sin((i + 1) * 127.1 + (key + 7) * 311.7 + (seed || 0) * 74.7) * 43758.5453, rnd = s - Math.floor(s);
    out.push(i / n + (i > 0 && i < n ? (rnd - 0.5) * a / n : 0));
  }
  return out;
}
function slotIdx(c, r, k) {
  const n = c.slots ? c.slots.length : 0; if (!n) return -1;
  if (c.mode === 'daftar') { const l = c.list && c.list.length ? c.list : [0]; return clamp(Math.round(l[k % l.length]), 0, n - 1); }
  if (c.mode === 'acak') {
    let prev = -1;
    for (let j = 0; j <= k; j++) {
      const s = Math.sin((r + 1) * 12.9898 + (j + 1) * 78.233 + (c.seed || 0) * 37.719) * 43758.5453;
      let v = Math.floor((s - Math.floor(s)) * n) % n;
      if (n > 1 && v === prev) v = (v + 1) % n;
      prev = v;
    }
    return prev;
  }
  const v = c.mode === 'baris' ? r + k * c.off : c.mode === 'catur' ? r + k : k + r * c.off;
  return ((v % n) + n) % n;
}
function hash01(a, b, c, d) { const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719 + d * 4.1414) * 43758.5453; return s - Math.floor(s); }
function cellDamage(c, r, k, rows, cols) {
  const dmg = c.rusak || 0; if (!(dmg > 0)) return null;
  const sd = c.seed || 0;
  if (hash01(sd, r + 1, k + 1, 1) >= dmg) return null;
  const cut = 0.15 + 0.5 * hash01(sd, r + 1, k + 1, 2), sl = (hash01(sd, r + 1, k + 1, 3) - 0.5) * 0.4;
  const cl = x => Math.min(0.95, Math.max(0.25, x));
  const d = { hl: cl(1 - cut + sl), hr: cl(1 - cut - sl), src: null };
  if (hash01(sd, r + 1, k + 1, 4) < (c.tambal || 0)) {
    const cand = [];
    if (r + 1 < rows) cand.push({ r: r + 1, k });
    if (k > 0) cand.push({ r, k: k - 1 });
    if (k < cols - 1) cand.push({ r, k: k + 1 });
    if (cand.length) d.src = cand[Math.min(cand.length - 1, Math.floor(hash01(sd, r + 1, k + 1, 5) * cand.length))];
  }
  return d;
}
function gridCells(c, a0, L, y0, H, holesA) {   // tata letak ikut lubang: baris dipatah di tinggi lubang, segmen dipotong di tepi lubang
  const rh = H / c.rows, cellL = L / c.cols, aE = a0 + L, yE = y0 + H, cand = [];
  holesA.forEach(h => { cand.push(h.y1, h.y2); });
  const ysB = cand.filter(v => v > y0 + 1e-6 && v < yE - 1e-6).sort((x, y) => x - y), br = [y0];
  ysB.forEach(v => { if (v - br[br.length - 1] >= 0.5 * rh) br.push(v); });
  if (br.length > 1 && yE - br[br.length - 1] < 0.5 * rh) br.pop();
  br.push(yE);
  const bands = [];
  for (let i = 0; i < br.length - 1; i++) {
    const a = br[i], b = br[i + 1], n = Math.max(1, Math.round((b - a) / rh)), fr = jitterBounds(n, c.noise, c.seed, 1000 + i);
    for (let j = 0; j < n; j++) bands.push([a + (b - a) * fr[j], a + (b - a) * fr[j + 1]]);
  }
  const out = [], nr = bands.length;
  bands.forEach(([ya, yb], r) => {
    const hit = holesA.filter(h => h.y1 < yb - 1e-6 && h.y2 > ya + 1e-6).map(h => [Math.max(h.a1, a0), Math.min(h.a2, aE)]).filter(q => q[1] > q[0]).sort((p, q) => p[0] - q[0]);
    const segs = []; let cur = a0;
    hit.forEach(([x, y]) => { if (x > cur + 1e-6) segs.push([cur, x]); cur = Math.max(cur, y); });
    if (aE > cur + 1e-6) segs.push([cur, aE]);
    segs.forEach(([s1, s2], si) => {
      const len = s2 - s1, n = Math.max(1, Math.round(len / cellL)), fr = jitterBounds(n, c.noise, c.seed, r * 31 + si + 7);
      for (let k = 0; k < n; k++) out.push({ r, k, nr, nk: n, aa0: s1 + len * fr[k], ab0: s1 + len * fr[k + 1], ya0: ya, yb0: yb });
    });
  });
  return out;
}

// cutter (keluaran placer: {c,s,axes}) -> lubang di koordinat permukaan dinding {c,s:[panjang,tinggi,tebal],yaw}
function holesFromCutters(wall, cutters) {
  const yaw = wall.yaw || 0, cs = Math.cos(yaw), sn = Math.sin(yaw), L = wall.s[0], H = wall.s[1];
  const toLocal = p => { const r = [p[0] - wall.c[0], p[1] - wall.c[1], p[2] - wall.c[2]]; return [r[0] * cs - r[2] * sn, r[1], r[0] * sn + r[2] * cs]; };
  return (cutters || []).map(c => {
    const ax = [c.axes.x, c.axes.y, c.axes.z], pts = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) {
      const l = [a * c.s[0] / 2, b * c.s[1] / 2, d * c.s[2] / 2];
      pts.push(toLocal([0, 1, 2].map(k => c.c[k] + ax[0][k] * l[0] + ax[1][k] * l[1] + ax[2][k] * l[2])));
    }
    const a1 = Math.max(0, Math.min(...pts.map(p => p[0])) + L / 2), a2 = Math.min(L, Math.max(...pts.map(p => p[0])) + L / 2);
    const y1 = Math.max(0, Math.min(...pts.map(p => p[1])) + H / 2), y2 = Math.min(H, Math.max(...pts.map(p => p[1])) + H / 2);
    return { a1, a2, y1, y2 };
  }).filter(h => h.a2 - h.a1 > 1e-6 && h.y2 - h.y1 > 1e-6);
}

function strawTile(w, h, color, shadow, seed, tembus) {
  const R = rng(seed), base = hexRgb(color);
  const dark = base.map(c => c * 0.92), light = base.map(c => c + (255 - c) * 0.18), mid = base.map(c => c * 0.98);
  const A = new Float64Array(w * h * 4);
  const under = Math.trunc(h * (tembus ? 0.3 : 0.8));
  for (let x = 0; x < w; x++) for (let y = 0; y < under && y < h; y++) { const o = (y * w + x) * 4; A[o] = mid[0]; A[o + 1] = mid[1]; A[o + 2] = mid[2]; A[o + 3] = 255; }
  const n = Math.trunc(w / (tembus ? 1.1 : 1.7)) + 6, strands = [];
  for (let i = 0; i < n; i++) {
    const x0 = -2 + R() * (w + 4);
    const ln = h * (tembus ? (0.35 + 0.65 * R()) : (0.8 + 0.2 * Math.pow(R(), 0.6)));
    const lean = ((x0 - w / 2) / Math.max(w, 1) * 0.35 + (R() - 0.5) * 0.25) * w * 0.35;
    const ph = R() * 6.28, tone = R(), wd = R() < 0.4 ? 3 : 2;
    strands.push([tone, x0, ln, lean, ph, wd]);
  }
  strands.sort((a, b) => a[0] - b[0]);
  for (const [tone, x0, ln, lean, ph, wd] of strands) {
    const col = tone < 0.28 ? dark : (tone < 0.55 ? mid : (tone < 0.82 ? base : light));
    const L = Math.max(2, Math.trunc(ln));
    for (let y = 0; y < L; y++) {
      const t = y / L, x = x0 + lean * Math.pow(t, 1.4) + Math.sin(t * 3.2 + ph) * 0.7;
      const ww = t < 0.55 ? wd : (t < 0.85 ? Math.max(1, wd - 1) : 1);
      for (let dx = 0; dx < ww; dx++) {
        const xi = Math.floor(x) + dx;
        if (xi >= 0 && xi < w && y < h) {
          const sh = 0.88 + 0.12 * Math.min(1.0, y / Math.max(1.0, h * 0.3)), o = (y * w + xi) * 4;
          A[o] = col[0] * sh; A[o + 1] = col[1] * sh; A[o + 2] = col[2] * sh; A[o + 3] = 255;
        }
      }
    }
  }
  const yb = Math.trunc(h * 0.3) + 1;
  for (let y = 0; y < yb && y < h; y++) {
    const f = 0.86 + 0.14 * (y / Math.max(1.0, h * 0.3));
    for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; A[o] *= f; A[o + 1] *= f; A[o + 2] *= f; }
  }
  if (tembus) for (let i = 0; i < w * h; i++) if (A[i * 4 + 3] === 0) { A[i * 4] = mid[0]; A[i * 4 + 1] = mid[1]; A[i * 4 + 2] = mid[2]; }
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i++) data[i] = rint(A[i]);
  return { w, h, data, alpha: true };
}
function normTiles(t, col) {
  const slots = (Array.isArray(t.slots) ? t.slots : []).slice(0, 64).map((s, i) => col(s, `slot ${i + 1}`));
  const hasW = Array.isArray(t.colWeights) && t.colWeights.length > 0;
  const holes = t.holes || (t.cutters && t.wall ? holesFromCutters(t.wall, t.cutters) : []);
  return {
    rows: hasW ? 1 : Math.round(clamp(num(t.rows, 1), 1, 256)), cols: hasW ? t.colWeights.length : Math.round(clamp(num(t.cols, 1), 1, 256)), gap: Math.max(0, num(t.gap, 0)),
    noise: clamp(num(t.noise, 0), 0, 0.9), seed: num(t.seed, 1), mode: ['kolom', 'baris', 'catur', 'acak', 'daftar'].includes(t.mode) ? t.mode : 'kolom', off: Math.round(num(t.off, 0)), stagger: Math.trunc(num(t.stagger, 0)), jerami: Math.trunc(num(t.jerami, 0)), list: t.list || null,
    slots, gapColor: col(t.gapColor || '#1b1209', 'gapColor'), bevelColor: t.bevelColor ? col(t.bevelColor, 'bevelColor') : null, bevelDark: clamp(num(t.bevelDark, 1), 0, 1), bevelShade: t.bevelShade ? col(t.bevelShade, 'bevelShade') : null, bevel: clamp(num(t.bevel, 0), 0, 1), bevelLv: Math.round(clamp(num(t.bevelLv, 2), 1, 3)),
    rusak: clamp(num(t.rusak, 0), 0, 1), tambal: clamp(num(t.tambal, 0), 0, 1), colWeights: hasW ? t.colWeights.map(w => Math.max(1e-6, num(w, 1))) : null, holes, fit: t.fit || (holes.length ? 'holes' : 'grid'),
  };
}

// daftar sel di koordinat permukaan (a sepanjang L, y dari bawah). slot: indeks slot. dm: { hl, hr, gi, src (indeks slot tambalan | -1) } atau null
function layout(tilesIn, L, H, palette) {
  const t = tilesIn._norm ? tilesIn : { ...normTiles(tilesIn, makeResolver(palette)), _norm: true };
  const dh = H / t.rows, dl = L / t.cols, g = Math.min(t.gap, dh / 4, dl / 4), gy = t.rows > 1 ? g : 0, ga = t.cols > 1 ? g : 0, cells = [];
  const dmOf = (r, k, nr, nk) => { const dm = cellDamage(t, r, k, nr, nk); return dm ? { hl: dm.hl, hr: dm.hr, gi: dm.src ? g / 2 : 0, src: dm.src ? slotIdx(t, dm.src.r, dm.src.k) : -1 } : null; };
  if (t.colWeights) {   // papan: lebar kolom = bobot, noise dibatasi 0.5 (padanan paintCube)
    const n = t.cols, sum = t.colWeights.reduce((a, b) => a + b, 0), jb = jitterBounds(n, Math.min(t.noise, 0.5), t.seed, 1000), edge = [0]; let cum = 0;
    for (let i = 1; i <= n; i++) { cum += t.colWeights[i - 1] / sum; const e = i === n ? 1 : cum + (jb[i] - i / n); edge.push(Math.max(e, edge[i - 1] + 1e-3)); }
    for (let k = 0; k < n; k++) cells.push({ r: 0, k, nr: 1, nk: n, aa: edge[k] * L, ab: edge[k + 1] * L, ya: 0, yb: H, slot: slotIdx(t, 0, k), dm: (d => d ? { hl: d.hl, hr: d.hr, gi: 0, src: d.src ? slotIdx(t, d.src.r, d.src.k) : -1 } : null)(cellDamage(t, 0, k, 1, n)) });
    return cells;
  }
  if (t.fit === 'holes') {
    gridCells(t, 0, L, 0, H, t.holes).forEach(cg => cells.push({ r: cg.r, k: cg.k, nr: cg.nr, nk: cg.nk, aa: cg.aa0 + ga / 2, ab: cg.ab0 - ga / 2, ya: cg.ya0 + gy / 2, yb: cg.yb0 - gy / 2, slot: slotIdx(t, cg.r, cg.k), dm: dmOf(cg.r, cg.k, cg.nr, cg.nk) }));
    return cells;
  }
  const ys = jitterBounds(t.rows, t.noise, t.seed, -1);
  for (let r = 0; r < t.rows; r++) {
    let nc = t.cols, xr = jitterBounds(nc, t.noise, t.seed, r);
    if (t.stagger && r % 2 === 1 && nc > 1) {
      nc = t.cols + 1;
      const jb = jitterBounds(nc, t.noise, t.seed, r);
      const bs = [0].concat(Array.from({ length: t.cols }, (_, k) => (k + 0.5) / t.cols), [1]);
      xr = bs.map((b, i) => b + ((i > 0 && i < nc) ? (jb[i] - i / nc) : 0));
    }
    for (let k = 0; k < nc; k++) cells.push({ r, k, nr: t.rows, nk: nc, aa: L * xr[k] + ga / 2, ab: L * xr[k + 1] - ga / 2, ya: H * ys[r] + gy / 2, yb: H * ys[r + 1] - gy / 2, slot: slotIdx(t, r, k), dm: dmOf(r, k, t.rows, t.cols) }); }
  return cells;
}

// ================= gradient / variasi warna (port) =================
function gradientImage(w, h, c1, c2, dir) {
  const img = newImage(w, h), d = img.data, a = hexRgb(c1), b = hexRgb(c2);
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const u = (px + 0.5) / w, v = (py + 0.5) / h, t = dir === 'x' ? u : dir === 'radial' ? Math.min(1, Math.hypot(u - 0.5, v - 0.5) / 0.5) : v, o = (py * w + px) * 4;
    d[o] = a[0] + (b[0] - a[0]) * t; d[o + 1] = a[1] + (b[1] - a[1]) * t; d[o + 2] = a[2] + (b[2] - a[2]) * t; d[o + 3] = 255;
  }
  return img;
}
function gradientProject(dir, bb, p) {
  const rng2 = (lo, hi) => (hi - lo) || 1, c01 = v => clamp(v, 0, 1);
  const U = c01((p[0] - bb.x0) / rng2(bb.x0, bb.x1)), V = c01((p[2] - bb.z0) / rng2(bb.z0, bb.z1)), T = c01((bb.y1 - p[1]) / rng2(bb.y0, bb.y1));
  if (dir === 'x') return [U, 0.5];
  if (dir === 'y') return [0.5, T];
  if (dir === 'radial') return [U, V];
  return [0.5, V];
}
function shadeHex(hex, k) { const n = parseInt(hex.slice(1), 16), ch = s => Math.min(255, Math.max(0, Math.round(s * k))); return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(ch).map(v => v.toString(16).padStart(2, '0')).join(''); }
function keyHash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 9999 * 2 - 1; }
const varyHex = (hex, key, seed, vary) => shadeHex(hex, 1 + (vary || 0) * keyHash(key + '|' + (seed || 0)));   // variasi kecerahan stabil per elemen

// ================= kind: surface =================
function surface(spec, col) {
  const [L, Hm] = spec.size || []; if (!(L > 0 && Hm > 0)) throw new Error('texturer: surface butuh size [panjang, tinggi] > 0');
  const t = spec.tiles ? { ...normTiles(spec.tiles, col), _norm: true } : null;
  const dl = t ? L / t.cols : L, dh = t ? Hm / t.rows : Hm, g = t ? Math.min(t.gap, dh / 4, dl / 4) : 0;
  const ppm = spec.ppm || (t ? Math.min(Math.max(16 / Math.min(dl, dh), g > 0 ? 1.5 / g : 0), 1024 / Math.max(L, Hm)) : Math.min(32, 1024 / Math.max(L, Hm)));
  const W = Math.max(2, Math.round(L * ppm)), H = Math.max(2, Math.round(Hm * ppm));
  const br = brushOn(spec.brush) ? { strength: 0.6, scope: 'surface', dir: 'auto', ...spec.brush } : null;
  if (br) brushStyle(br.style);   // validasi lebih awal

  let img;
  const base = spec.base !== undefined ? spec.base : (t ? t.gapColor : '#808080');
  if (base && typeof base === 'object' && base.gradient) { const gd = base.gradient; img = gradientImage(W, H, col(gd.c1, 'gradient.c1'), col(gd.c2, 'gradient.c2'), gd.dir); }
  else img = newImage(W, H, hexRgb(col(base, 'base')));
  const tembus = !!(t && t.jerami === 2);
  if (tembus) {
    img = newImage(W, H, hexRgb(t.slots.length ? t.slots[0] : '#f1cd62'));
    for (let i = 0; i < W * H; i++) img.data[i * 4 + 3] = 0;
  }

  const info = { w: W, h: H, ppm, cells: 0, tiles: 0 }; let cells = [];
  if (t && t.rows * t.cols >= 1 && (t.slots.length || t.cols * t.rows > 1)) {
    cells = layout(t, L, Hm); info.cells = cells.length;
    const colorOf = sl => (t.slots.length ? t.slots[sl >= 0 ? Math.min(sl, t.slots.length - 1) : 0] : '#c0763a');
    const bf = Math.min(0.45, Math.max(0, t.bevel) * 0.5), cache = new Map();
    const tile = (w, h, color, v = 0) => {
      const key = w + 'x' + h + color + (t.jerami ? '#' + v + (tembus ? 'True' : 'False') : '');
      if (!cache.has(key)) {
        let im;
        if (t.jerami) im = strawTile(w, h, color, t.gapColor, hashSeed(color) + Math.trunc(t.seed) * 131 + v * 977, tembus);
        else if (bf > 0) im = (br && br.scope === 'tile' ? bevelTile : bevelCached)(w, h, color, t.bevelLv, Math.max(1, bf * Math.min(w, h)), t.bevelColor || t.gapColor, t.bevelDark, t.bevelShade); else im = newImage(w, h, hexRgb(color));
        if (br && br.scope === 'tile') brushOverlay(im, { dir: br.dir === 'auto' ? (w >= h ? 'h' : 'v') : br.dir, style: br.style, strength: br.strength, seed: br.seed !== undefined ? br.seed : hashSeed(color) });
        cache.set(key, im);
      }
      return cache.get(key);
    };
    cells.forEach(c => {
      const x0 = Math.round(c.aa * ppm), x1 = Math.round(c.ab * ppm), yT = H - Math.round(c.yb * ppm), yB = H - Math.round(c.ya * ppm), w = x1 - x0, h = yB - yT;
      if (w < 1 || h < 1) return;
      const vv = (c.r * 7 + c.k * 3) % 6;
      if (!c.dm) { blit(img, tile(w, h, colorOf(c.slot), vv), x0, yT); return; }
      const Hc = c.yb - c.ya, d = c.dm, pl = hh => Math.max(0, (Hc * hh - d.gi) * ppm), ph = hh => Math.max(0, (Hc * hh + d.gi) * ppm);
      blitPoly(img, tile(w, h, colorOf(c.slot), vv), x0, yT, [[x0, yB], [x1, yB], [x1, yB - pl(d.hr)], [x0, yB - pl(d.hl)]]);
      if (d.src >= 0) blitPoly(img, tile(w, h, colorOf(d.src)), x0, yT, [[x0, yB - ph(d.hl)], [x1, yB - ph(d.hr)], [x1, yT], [x0, yT]]);
    });
    info.tiles = cache.size;
  }
  if (br && br.scope === 'surface') {
    const dir = br.dir === 'auto' ? (t && t.colWeights ? 'v' : t && cells.length ? (dl >= dh ? 'h' : 'v') : (W >= H ? 'h' : 'v')) : br.dir;
    brushOverlay(img, { dir, style: br.style, strength: br.strength, seed: br.seed !== undefined ? br.seed : (t ? t.seed : 0) });
  }
  if (spec.mask) applyMask2D(img, spec, col, { size: [L, Hm], ppm, normal: spec.normal, holes: (t && t.holes.length) ? t.holes : (spec.holes || (spec.cutters && spec.wall ? holesFromCutters(spec.wall, spec.cutters) : [])) });
  return { kind: 'surface', image: img, ppm, cells, uv: (a, y) => [a / L, 1 - y / Hm], info };
}

// ================= kind: atlas =================
function atlas(spec, col) {
  const slots = (spec.slots || []).map((s, i) => ({ color: col(s, `slot ${i + 1}`), flat: !!(s && s.flat) }));
  if (!slots.length) throw new Error('texturer: atlas butuh slots');
  const G = slots.length <= 1 ? 1 : slots.length <= 4 ? 2 : 4, bv = spec.bevel || null;
  let Nw = 64, Nh = 64, B = 16;
  if (bv) { const ar = clamp(bv.ar || 1, 0.25, 4); if (ar >= 1) Nw = Math.round(64 * ar); else Nh = Math.round(64 / ar); B = clamp(bv.bf || 0.25, 0.02, 0.45) * Math.min(Nw, Nh); }
  const tw = bv ? Nw : Math.round(16 / G), th = bv ? Nh : Math.round(16 / G);
  const img = newImage(G * tw, G * th), br = brushOn(spec.brush) ? { strength: 0.6, ...spec.brush } : null;
  if (br) brushStyle(br.style);
  slots.forEach((s, i) => {
    const x0 = (i % G) * tw, y0 = Math.floor(i / G) * th;
    let im;
    if (bv && !s.flat) im = bevelTile(Nw, Nh, s.color, bv.level || 2, B); else im = newImage(tw, th, hexRgb(s.color));
    if (br && !s.flat) brushOverlay(im, { dir: br.dir ? br.dir : (tw >= th ? 'h' : 'v'), style: br.style, strength: br.strength, seed: br.seed !== undefined ? br.seed : hashSeed(s.color) });
    blit(img, im, x0, y0);
  });
  const edge = !!bv;
  return {
    kind: 'atlas', image: img, G, Nw: tw, Nh: th,
    uv: (i, tu, tv) => { const eu = 0.5 / Nw, ev = 0.5 / Nh; return [((i % G) + eu + tu * (1 - 2 * eu)) / G, (Math.floor(i / G) + ev + tv * (1 - 2 * ev)) / G]; },
    rect: (i, lo = edge ? 0.46 : 0.25, hi = edge ? 0.54 : 0.75) => { const u0 = i % G, v0 = Math.floor(i / G); return [(u0 + lo) / G, (v0 + lo) / G, (u0 + hi) / G, (v0 + hi) / G]; },
  };
}

// ================= MASK: medan 0..1 + lapisan bahan =================
// ctx tiap titik: { a, y, u, v, p:[x,y,z], n:[nx,ny,nz], fi }
//   surface (2D): a = meter sepanjang panjang, y = meter dari bawah, u = a/L, v = y/H (v naik ke atas), p = [a, y, 0], n = spec.normal ([0,0,1])
//   triplanar (3D): p = posisi dunia titik, n = normal titik, fi = indeks muka
const smooth = (a, b, v) => { if (a === b) return v < a ? 0 : 1; const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const falloff = (d, inner, soft) => d <= inner ? 1 : (soft > 0 ? 1 - smooth(inner, inner + soft, d) : 0);   // 1 sampai jarak inner, lalu turun halus selebar soft
const frac = x => x - Math.floor(x);
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vnorm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function h3(ix, iy, iz, seed) {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(iz | 0, 1274126177) + Math.imul(seed | 0, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}
// value noise 3D. per = [px,py,pz] periode kisi (bilangan bulat) supaya hasilnya bisa diulang mulus (tile), atau null.
function vnoise(x, y, z, seed, per) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const W = per ? (i, p) => ((i % p) + p) % p : i => i;
  const g = (dx, dy, dz) => h3(per ? W(xi + dx, per[0]) : xi + dx, per ? W(yi + dy, per[1]) : yi + dy, per ? W(zi + dz, per[2]) : zi + dz, seed);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(g(0, 0, 0), g(1, 0, 0), u), l(g(0, 1, 0), g(1, 1, 0), u), v), l(l(g(0, 0, 1), g(1, 0, 1), u), l(g(0, 1, 1), g(1, 1, 1), u), v), w);
}
function fbm(x, y, z, seed, oct, per) {
  let s = 0, a = 1, n = 0, f = 1;
  for (let o = 0; o < oct; o++) { s += a * vnoise(x * f, y * f, z * f, seed + o * 101, per ? [per[0] * f, per[1] * f, per[2] * f] : null); n += a; a *= 0.5; f *= 2; }
  return s / n;
}

function imgChannel(img, x, y, ch) {   // x,y piksel (sudah di dalam gambar), kembalikan 0..1
  const o = (y * img.w + x) * 4, d = img.data;
  if (ch === 'a') return d[o + 3] / 255;
  if (ch === 'r') return d[o] / 255; if (ch === 'g') return d[o + 1] / 255; if (ch === 'b') return d[o + 2] / 255;
  return (0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2]) / 255;
}

function imgChannelLin(img, fx, fy, ch) {   // [UPGRADE 2] bilinear, fx, fy 0..1 (tepi dijepit)
  const gx = fx * img.w - 0.5, gy = fy * img.h - 0.5, x0 = Math.floor(gx), y0 = Math.floor(gy), tx = gx - x0, ty = gy - y0;
  const cx = v => Math.min(img.w - 1, Math.max(0, v)), cy = v => Math.min(img.h - 1, Math.max(0, v));
  const a = imgChannel(img, cx(x0), cy(y0), ch), b = imgChannel(img, cx(x0 + 1), cy(y0), ch), c = imgChannel(img, cx(x0), cy(y0 + 1), ch), e = imgChannel(img, cx(x0 + 1), cy(y0 + 1), ch);
  const top = a + (b - a) * tx, bot = c + (e - c) * tx;
  return top + (bot - top) * ty;
}

// ---- field ----
//   { type, ...parameter, remap:[lo,hi], invert, amount }   atau angka 0..1
//   remap: nilai mentah dilewatkan smoothstep(lo, hi) (mengeraskan / menggeser batas).  invert: 1 - nilai.  amount: pengali akhir.
//   type: const | ramp | noise | curve | shape | holes | edge | slope | image | combine   (lihat header file)
function compileField(f, env) {
  if (typeof f === 'number') { const v = clamp(f, 0, 1); return () => v; }
  if (!f || typeof f !== 'object' || !f.type) throw new Error("texturer: mask.by butuh angka atau objek { type, ... } (const, ramp, noise, curve, shape, dots, poly, holes, edge, slope, image, combine)");
  const is3 = env.mode === '3d', T = f.type;
  const plane = f.plane || 'xz';
  if (is3 && !['xz', 'xy', 'zy'].includes(plane)) throw new Error("texturer: field.plane harus 'xz', 'xy', atau 'zy'");
  const ix = is3 ? (plane === 'zy' ? 2 : 0) : 0, iy = is3 ? (plane === 'xz' ? 2 : 1) : 1;
  const rng = k => is3 ? [env.bbox.lo[k], env.bbox.hi[k]] : (k === 0 ? [0, env.size[0]] : k === 1 ? [0, env.size[1]] : [0, 1]);
  const rx = rng(ix), ry = rng(iy);
  const px = pt => f.norm ? [rx[0] + pt[0] * (rx[1] - rx[0]), ry[0] + pt[1] * (ry[1] - ry[0])] : pt;   // titik 2D di bidang field, norm = 0..1 dari ukuran
  let fn;
  switch (T) {
    case 'const': { const v = clamp(num(f.value, 1), 0, 1); fn = () => v; break; }
    case 'ramp': {
      const ax = f.axis || 'y', from = num(f.from, 0), to = num(f.to, 1), k = (ax === 'x' || ax === 'a') ? 0 : ax === 'y' ? 1 : ax === 'z' ? 2 : -1;
      let get;
      if (k >= 0) { const [lo, hi] = rng(k); get = f.norm ? c => (c.p[k] - lo) / ((hi - lo) || 1) : c => c.p[k]; }
      else if (ax === 'radial') { const ctr = f.c || (is3 ? [0, 1, 2].map(q => (env.bbox.lo[q] + env.bbox.hi[q]) / 2) : [env.size[0] / 2, env.size[1] / 2, 0]); get = c => Math.hypot(c.p[0] - ctr[0], c.p[1] - ctr[1], c.p[2] - ctr[2]); }
      else if (ax === 'dir') { const d = vnorm(f.dir || [0, 1, 0]); get = c => vdot(c.p, d); }
      else throw new Error("texturer: ramp.axis harus 'x','y','z','radial', atau 'dir'");
      fn = to === from ? c => (get(c) >= to ? 1 : 0) : c => clamp((get(c) - from) / (to - from), 0, 1);
      break;
    }
    case 'noise': {
      const sc = Array.isArray(f.scale) ? f.scale : [num(f.scale, 0.5), num(f.scale, 0.5), num(f.scale, 0.5)], oct = Math.round(clamp(num(f.octaves, 3), 1, 6)), seed = num(f.seed, 1);
      fn = c => fbm(c.p[0] / sc[0], c.p[1] / sc[1], c.p[2] / sc[2], seed, oct, null);
      break;
    }
    case 'curve': {
      const pts = (f.points || []).map(px); if (pts.length < 2) throw new Error('texturer: curve butuh points (minimal 2)');
      const half = num(f.width, 0.2) / 2, soft = num(f.soft, 0.1), segs = [];
      for (let i = 0; i < pts.length - (f.closed ? 0 : 1); i++) segs.push([pts[i], pts[(i + 1) % pts.length]]);
      fn = c => {
        const x = c.p[ix], y = c.p[iy]; let d = Infinity;
        for (const [A, B] of segs) { const dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy, t = l2 > 0 ? clamp(((x - A[0]) * dx + (y - A[1]) * dy) / l2, 0, 1) : 0; d = Math.min(d, Math.hypot(x - (A[0] + t * dx), y - (A[1] + t * dy))); }
        return falloff(d, half, soft);
      };
      break;
    }
    case 'shape': {
      const b = f.box; if (!Array.isArray(b) || b.length < 4) throw new Error('texturer: shape butuh box [a1,y1,a2,y2]');
      const [A1, Y1] = px([b[0], b[1]]), [A2, Y2] = px([b[2], b[3]]), soft = num(f.soft, 0), shape = f.shape || 'rect';
      if (shape === 'rect') fn = c => falloff(Math.hypot(Math.max(A1 - c.p[ix], 0, c.p[ix] - A2), Math.max(Y1 - c.p[iy], 0, c.p[iy] - Y2)), 0, soft);
      else if (shape === 'ellipse') { const cx = (A1 + A2) / 2, cy = (Y1 + Y2) / 2, ex = Math.max(1e-9, (A2 - A1) / 2), ey = Math.max(1e-9, (Y2 - Y1) / 2), m = Math.min(ex, ey); fn = c => falloff((Math.hypot((c.p[ix] - cx) / ex, (c.p[iy] - cy) / ey) - 1) * m, 0, soft); }
      else throw new Error("texturer: shape.shape harus 'rect' atau 'ellipse'");
      break;
    }
    case 'dots': {   // bercak bulat acak: count buah, radius rmin..rmax (meter; norm = pecahan dari sisi terpendek), tersebar tanpa tumpang tindih bila spread
      const n = Math.round(clamp(num(f.count, 5), 0, 500)), seed = num(f.seed, 1), soft = Math.max(0, num(f.soft, 0)), pw = Math.max(0.1, num(f.bias, 2));
      const W = rx[1] - rx[0], Hh = ry[1] - ry[0], u = f.norm ? Math.min(W, Hh) : 1, r0 = num(f.rmin, 0.05) * u, r1 = Math.max(r0, num(f.rmax, 0.15) * u);
      const R = mkRng(seed), dots = [], wrap = !!f.wrap, spread = f.spread !== false;
      const grow = num(f.grow, 0) * u, sh = Array.isArray(f.shift) ? [f.shift[0] * u, f.shift[1] * u] : [0, 0];   // grow: tambah radius saat digambar (letak tetap), shift: geser gambar (untuk rim / kilap)
      const dist = (a, b) => { let dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]); if (wrap) { dx = Math.min(dx, W - dx); dy = Math.min(dy, Hh - dy); } return Math.hypot(dx, dy); };
      for (let i = 0; i < n; i++) {
        let best = null;
        for (let t = 0; t < 40; t++) {
          const r = r0 + (r1 - r0) * Math.pow(R(), pw), d = [rx[0] + R() * W, ry[0] + R() * Hh, r];
          if (!best) best = d;
          if (!spread || dots.every(o => dist(d, o) >= d[2] + o[2])) { best = d; break; }
        }
        dots.push(best);
      }
      // lobes (default 1 = bulat): tiap bercak jadi gumpalan dari beberapa lingkaran yang menempel di sekitar pusatnya,
      // radiusnya acak dan tepinya jadi tidak rata. Tidak mengubah hasil bila lobes tidak diisi.
      const lobes = Math.round(clamp(num(f.lobes, 1), 1, 8)), lobeSpread = clamp(num(f.lobeSpread, 0.55), 0, 1), lobeMin = clamp(num(f.lobeMin, 0.5), 0.1, 1);
      const parts = [];
      for (const d of dots) {
        if (lobes <= 1) { parts.push(d); continue; }
        parts.push(d);
        for (let k = 1; k < lobes; k++) {
          const a = R() * Math.PI * 2, dd = d[2] * lobeSpread * Math.sqrt(R());
          const rr = d[2] * (lobeMin + (1 - lobeMin) * R());
          parts.push([d[0] + Math.cos(a) * dd, d[1] + Math.sin(a) * dd, rr]);
        }
      }
      fn = c => {
        const x = c.p[ix], y = c.p[iy]; let v = 0;
        for (const d of parts) { v = Math.max(v, falloff(dist([x, y], [d[0] + sh[0], d[1] + sh[1], 0]), Math.max(0, d[2] + grow), soft)); if (v >= 1) break; }
        return v;
      };
      break;
    }
    case 'poly': {   // [UPGRADE 2]
      if (is3) throw new Error('texturer: field poly hanya untuk surface / kind 2D');
      const flipY = pt => (f.ydown ? [pt[0], ry[0] + ry[1] - pt[1]] : pt);
      const polys = (f.polys || (f.points ? [f.points] : [])).map(P => { if (!Array.isArray(P) || P.length < 3) throw new Error('texturer: poly butuh polys: [[[a,y],...]] (tiap poligon minimal 3 titik)'); return P.map(pt => flipY(px(pt))); });
      if (!polys.length) throw new Error('texturer: poly butuh polys');
      const S = []; polys.forEach(P => { for (let i = 0; i < P.length; i++) { const A = P[i], B = P[(i + 1) % P.length]; S.push(A[0], A[1], B[0], B[1]); } });
      const px1 = env.ppm > 0 ? 1 / env.ppm : 0.01, soft = f.soft !== undefined ? Math.max(0, num(f.soft, 0)) : 2 * px1, band = f.band || null;
      const bw = band ? Math.max(1e-9, num(band.width, 0.02)) : 0, bside = band && band.side === 'out' ? 'out' : 'in', hh = px1 / 2;
      fn = c => {
        const x = c.p[ix], y = c.p[iy]; let inside = false, d2 = Infinity;
        for (let k = 0; k < S.length; k += 4) {
          const ax = S[k], ay = S[k + 1], bx = S[k + 2], by = S[k + 3];
          if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
          const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 > 0 ? clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1) : 0, ex = x - (ax + t * dx), ey = y - (ay + t * dy), q = ex * ex + ey * ey;
          if (q < d2) d2 = q;
        }
        const dist = Math.sqrt(d2), sd = inside ? dist : -dist;   // jarak bertanda: positif di dalam
        if (!band) return soft > 0 ? smooth(-soft / 2, soft / 2, sd) : (sd > 0 ? 1 : 0);
        const cov = smooth(-hh, hh, bside === 'in' ? sd : -sd);
        return cov * clamp(1 - dist / bw, 0, 1);
      };
      break;
    }
    case 'holes': {
      if (is3) throw new Error('texturer: field holes hanya untuk surface (butuh lubang di koordinat permukaan)');
      const hs = env.holes || [], margin = num(f.margin, 0.1), soft = num(f.soft, 0.1);
      fn = c => { if (!hs.length) return 0; let d = Infinity; for (const h of hs) d = Math.min(d, Math.hypot(Math.max(h.a1 - c.a, 0, c.a - h.a2), Math.max(h.y1 - c.y, 0, c.y - h.y2))); return falloff(d, margin, soft); };
      break;
    }
    case 'edge': {
      if (is3) throw new Error('texturer: field edge hanya untuk surface');
      const margin = num(f.margin, 0.1), soft = num(f.soft, 0.1), L = env.size[0], H = env.size[1];
      fn = c => falloff(Math.min(c.a, L - c.a, c.y, H - c.y), margin, soft);
      break;
    }
    case 'slope': {
      const up = vnorm(f.up || [0, 1, 0]), from = num(f.from, 0.3), to = num(f.to, 0.7);
      fn = c => smooth(from, to, vdot(c.n, up));
      break;
    }
    case 'image': {
      const im = f.image; if (!im || !(im.w > 0) || !im.data) throw new Error('texturer: field image butuh image {w,h,data}');
      const ch = f.channel || 'lum', lin = f.filter === 'linear', at = (fx, fy) => lin ? imgChannelLin(im, fx, fy, ch) : imgChannel(im, Math.min(im.w - 1, Math.max(0, Math.floor(fx * im.w))), Math.min(im.h - 1, Math.max(0, Math.floor(fy * im.h))), ch);
      if (f.box) {
        const [A1, Y1] = px([f.box[0], f.box[1]]), [A2, Y2] = px([f.box[2], f.box[3]]);
        fn = c => { const x = c.p[ix], y = c.p[iy]; if (x < A1 || x > A2 || y < Y1 || y > Y2) return 0; return at((x - A1) / ((A2 - A1) || 1), 1 - (y - Y1) / ((Y2 - Y1) || 1)); };
      } else if (f.repeat > 0) fn = c => at(frac(c.p[ix] / f.repeat), frac(-c.p[iy] / f.repeat));
      else fn = c => at((c.p[ix] - rx[0]) / ((rx[1] - rx[0]) || 1), 1 - (c.p[iy] - ry[0]) / ((ry[1] - ry[0]) || 1));
      break;
    }
    case 'combine': {
      const parts = (f.of || []).map(q => compileField(q, env)); if (parts.length < 2) throw new Error('texturer: combine butuh of: [field, field, ...]');
      const op = f.op || 'mul';
      if (op === 'mul') fn = c => { let v = 1; for (const p of parts) v *= p(c); return v; };
      else if (op === 'add') fn = c => { let v = 0; for (const p of parts) v += p(c); return Math.min(1, v); };
      else if (op === 'max') fn = c => { let v = 0; for (const p of parts) v = Math.max(v, p(c)); return v; };
      else if (op === 'min') fn = c => { let v = 1; for (const p of parts) v = Math.min(v, p(c)); return v; };
      else if (op === 'sub') fn = c => { let v = parts[0](c); for (let i = 1; i < parts.length; i++) v -= parts[i](c); return Math.max(0, v); };
      else throw new Error("texturer: combine.op harus 'mul','add','max','min', atau 'sub'");
      break;
    }
    default: throw new Error('texturer: field.type tidak dikenal: ' + T + ' (const, ramp, noise, curve, shape, dots, poly, holes, edge, slope, image, combine)');
  }
  const rm = Array.isArray(f.remap) ? f.remap : null, inv = !!f.invert, amt = f.amount !== undefined ? clamp(num(f.amount, 1), 0, 1) : 1;
  if (!rm && !inv && amt === 1) return fn;
  return c => { let v = fn(c); if (rm) v = smooth(rm[0], rm[1], v); if (inv) v = 1 - v; return clamp(v * amt, 0, 1); };
}

// ---- sampling gambar tile ----
function texel(img, fx, fy, filter, out) {   // fx, fy tak terbatas (diulang), fy = 0 di atas
  fx -= Math.floor(fx); fy -= Math.floor(fy);
  const w = img.w, h = img.h, d = img.data;
  if (filter === 'linear') {
    const gx = fx * w - 0.5, gy = fy * h - 0.5, x0 = Math.floor(gx), y0 = Math.floor(gy), tx = gx - x0, ty = gy - y0;
    const W = (i, n) => ((i % n) + n) % n;
    for (let k = 0; k < 3; k++) {
      const a = d[(W(y0, h) * w + W(x0, w)) * 4 + k], b = d[(W(y0, h) * w + W(x0 + 1, w)) * 4 + k], c = d[(W(y0 + 1, h) * w + W(x0, w)) * 4 + k], e = d[(W(y0 + 1, h) * w + W(x0 + 1, w)) * 4 + k];
      out[k] = (a + (b - a) * tx) + ((c + (e - c) * tx) - (a + (b - a) * tx)) * ty;
    }
    return;
  }
  const o = (Math.min(h - 1, Math.floor(fy * h)) * w + Math.min(w - 1, Math.floor(fx * w))) * 4;
  out[0] = d[o]; out[1] = d[o + 1]; out[2] = d[o + 2];
}
const _tri = [0, 0, 0];
function triSample(img, p, n, scale, sharp, filter, out) {
  let wx = Math.pow(Math.abs(n[0]), sharp), wy = Math.pow(Math.abs(n[1]), sharp), wz = Math.pow(Math.abs(n[2]), sharp);
  if (wx < 1e-3 * (wx + wy + wz)) wx = 0; if (wy < 1e-3 * (wx + wy + wz)) wy = 0; if (wz < 1e-3 * (wx + wy + wz)) wz = 0;
  const s = wx + wy + wz || 1; out[0] = out[1] = out[2] = 0;
  const add = (wgt, fx, fy) => { texel(img, fx / scale, fy / scale, filter, _tri); out[0] += _tri[0] * wgt; out[1] += _tri[1] * wgt; out[2] += _tri[2] * wgt; };
  if (wx) add(wx / s, p[2], -p[1]);      // sumbu X: bidang (z, y)
  if (wy) add(wy / s, p[0], p[2]);       // sumbu Y: bidang (x, z)
  if (wz) add(wz / s, p[0], -p[1]);      // sumbu Z: bidang (x, y)
}

// ---- material (isi lapisan) ----
//   '#hex' | '$peran' | { color } | { role }            warna rata
//   { texture: <spec texturer>, scale, filter }          tekstur dari spec lain (bata, noise, papan, ...). scale = meter per ulangan. surface: tanpa scale = direntangkan memenuhi permukaan.
//   { image: {w,h,data}, scale, filter }                 gambar jadi
function adjustImage(img, tint, flip) {   // [UPGRADE 2] salinan gambar yang dikali tint dan / atau dicerminkan
  const o = { w: img.w, h: img.h, data: new Uint8ClampedArray(img.data.length) }, fx = !!(flip && flip[0]), fy = !!(flip && flip[1]);
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    const si = ((fy ? img.h - 1 - y : y) * img.w + (fx ? img.w - 1 - x : x)) * 4, di = (y * img.w + x) * 4;
    for (let k = 0; k < 3; k++) o.data[di + k] = tint ? img.data[si + k] * tint[k] / 255 : img.data[si + k];
    o.data[di + 3] = img.data[si + 3];
  }
  return o;
}
// [UPGRADE 2] gambar menelusuri jalur (lihat header). Hanya 2D.
function compileStrip(sp, env, what) {
  if (env.mode !== '2d') throw new Error(`texturer: ${what}.strip hanya untuk surface / kind 2D`);
  const im = sp.image; if (!im || !(im.w > 0) || !im.data) throw new Error(`texturer: ${what}.strip.image bukan {w,h,data}`);
  const L = env.size[0], H = env.size[1], width = Math.max(1e-9, num(sp.width, 0.08) * (sp.norm ? L : 1));
  const period = sp.period > 0 ? sp.period * (sp.norm ? L : 1) : Math.max(1e-9, im.w * (width / im.h));
  const raw = sp.strips || (sp.path ? [sp] : []); if (!raw.length) throw new Error(`texturer: ${what}.strip butuh path atau strips`);
  const items = raw.map(it => {
    if (!Array.isArray(it.path) || it.path.length < 2) throw new Error(`texturer: ${what}.strip.path butuh minimal 2 titik`);
    const P = it.path.map(pt => { const a = sp.norm ? pt[0] * L : pt[0], y = sp.norm ? pt[1] * H : pt[1]; return [a, sp.ydown ? H - y : y]; });
    const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const tot = cum[cum.length - 1];
    if (!(tot > 0)) throw new Error(`texturer: ${what}.strip.path panjangnya nol`);
    const n = it.repeat > 0 ? it.repeat : (sp.fit === false ? tot / period : Math.max(1, Math.round(tot / period)));
    const off = it.offset !== undefined ? num(it.offset, 0) * (sp.norm ? L : 1) : (sp.offset !== undefined ? num(sp.offset, 0) * (sp.norm ? L : 1) : -width / 2);
    return { P, cum, tot, n, off, flip: it.flip !== undefined ? !!it.flip : !!sp.flip, draw: Array.isArray(it.draw) ? it.draw : null };
  });
  const iw = im.w, ih = im.h, d = im.data, acc = [0, 0, 0], q = [0, 0, 0, 0];
  const Wr = (i, n) => ((i % n) + n) % n;
  function texA(u, row, out) {   // bilinear, x diulang, y dijepit, rata-rata berbobot alpha (tanpa pinggiran gelap dari piksel transparan)
    const gx = u * iw - 0.5, gy = clamp(row * ih - 0.5, 0, ih - 1), x0 = Math.floor(gx), y0 = Math.floor(gy), tx = gx - x0, ty = gy - y0;
    const xs = [Wr(x0, iw), Wr(x0 + 1, iw)], ys = [y0, Math.min(ih - 1, y0 + 1)], ws = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty];
    let a = 0, r = 0, g = 0, b = 0;
    for (let k = 0; k < 4; k++) { const o = (ys[k >> 1] * iw + xs[k & 1]) * 4, wa = ws[k] * d[o + 3]; a += wa; r += d[o] * wa; g += d[o + 1] * wa; b += d[o + 2] * wa; }
    if (a <= 0) { out[3] = 0; return; }
    out[0] = r / a; out[1] = g / a; out[2] = b / a; out[3] = a / 255;
  }
  return {
    sample: (ctx, out) => {
      const x = ctx.p[0], y = ctx.p[1]; let aA = 0; acc[0] = acc[1] = acc[2] = 0;
      for (const it of items) {
        const P = it.P, last = P.length - 2; let best = Infinity, bi = -1, bt = 0, bv = 0;
        for (let i = 0; i <= last; i++) {
          const ax = P[i][0], ay = P[i][1], dx = P[i + 1][0] - ax, dy = P[i + 1][1] - ay, l2 = dx * dx + dy * dy; if (l2 <= 0) continue;
          const tr = ((x - ax) * dx + (y - ay) * dy) / l2, t = clamp(tr, 0, 1), ex = x - (ax + t * dx), ey = y - (ay + t * dy), qd = ex * ex + ey * ey;
          if (qd < best) { best = qd; bi = i; bt = tr; bv = ((x - ax) * dy - (y - ay) * dx) / Math.sqrt(l2); }   // v > 0 = sisi kanan arah jalan (y ke atas)
        }
        if (bi < 0) continue;
        if ((bi === 0 && bt < 0) || (bi === last && bt > 1)) continue;   // di luar ujung jalur
        if (it.draw && it.draw[bi] === false) continue;
        const rel = bv - it.off; if (rel < 0 || rel > width) continue;
        const s = it.cum[bi] + clamp(bt, 0, 1) * (it.cum[bi + 1] - it.cum[bi]);
        let row = rel / width; if (it.flip) row = 1 - row;
        texA(frac(s / it.tot * it.n), row, q);
        const a = q[3]; if (!(a > 0)) continue;
        const na = a + aA * (1 - a);
        for (let k = 0; k < 3; k++) acc[k] = (q[k] * a + acc[k] * aA * (1 - a)) / na;
        aA = na;
      }
      out[0] = acc[0]; out[1] = acc[1]; out[2] = acc[2]; out[3] = aA * 255;
    }
  };
}
function compileMaterial(w, env, col, what) {
  if (w && typeof w === 'object' && w.strip) return compileStrip(w.strip, env, what);   // [UPGRADE 2]
  if (typeof w === 'string' || (w && typeof w === 'object' && !w.texture && !w.image && (w.color !== undefined || w.role !== undefined))) {
    const c = hexRgb(col(w, what)); return { sample: (ctx, out) => { out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; } };
  }
  if (!w || typeof w !== 'object' || (!w.texture && !w.image)) throw new Error(`texturer: ${what} butuh '#hex', '$peran', { color | role }, { texture: spec } atau { image }`);
  let img;
  if (w.image) { if (!(w.image.w > 0) || !w.image.data) throw new Error(`texturer: ${what}.image bukan {w,h,data}`); img = w.image; }
  else {
    const ns = { ...w.texture, palette: { ...(env.palette || {}), ...(w.texture.palette || {}) } };
    if ((ns.kind || 'surface') === 'surface' && !ns.size) {
      if (env.mode === '2d' && !(w.scale > 0)) { ns.size = env.size.slice(); if (!ns.ppm) ns.ppm = env.ppm; }
      else { const sc = w.scale > 0 ? w.scale : (env.scale || 1); ns.size = [sc, sc]; }
    }
    const r = texturer(ns); if (!r.image) throw new Error(`texturer: ${what}.texture tidak menghasilkan image`); img = r.image;
  }
  if (w.tint !== undefined || w.flip) img = adjustImage(img, w.tint !== undefined ? hexRgb(col(w.tint, what + '.tint')) : null, w.flip);   // [UPGRADE 2]
  const filter = w.filter || env.filter || 'nearest';
  if (env.mode === '2d') {
    const sc = w.scale > 0 ? w.scale : 0;
    return { sample: (ctx, out) => { if (sc) texel(img, ctx.a / sc, -ctx.y / sc, filter, out); else texel(img, ctx.u, 1 - ctx.v, filter, out); } };
  }
  const sc = w.scale > 0 ? w.scale : (env.scale || 1);
  return { sample: (ctx, out) => triSample(img, ctx.p, ctx.n, sc, env.sharp, filter, out) };
}

// ---- lapisan: [{ with, by, amount, blend }] ----
function compileLayers(maskSpec, env, col) {
  const arr = Array.isArray(maskSpec) ? maskSpec : [maskSpec];
  return arr.map((l, i) => {
    if (!l || typeof l !== 'object') throw new Error(`texturer: mask[${i}] harus objek { with, by }`);
    if (l.with === undefined) throw new Error(`texturer: mask[${i}] butuh 'with' (bahan: '#hex', '$peran', { texture }, { image })`);
    const blend = l.blend || 'mix'; if (!['mix', 'multiply', 'add'].includes(blend)) throw new Error(`texturer: mask[${i}].blend harus 'mix', 'multiply', atau 'add'`);
    return { field: compileField(l.by === undefined ? 1 : l.by, env), mat: compileMaterial(l.with, env, col, `mask[${i}].with`), amount: clamp(num(l.amount, 1), 0, 1), blend };
  });
}
const _lt = [0, 0, 0, 255];
function runLayers(layers, ctx, rgb) {
  for (const L of layers) {
    let m = L.field(ctx) * L.amount; if (!(m > 0)) continue; if (m > 1) m = 1;
    _lt[3] = 255; L.mat.sample(ctx, _lt);   // [UPGRADE 2] bahan boleh mengisi alpha (strip)
    if (_lt[3] < 255) { m *= _lt[3] / 255; if (!(m > 0)) continue; }
    if (L.blend === 'multiply') for (let k = 0; k < 3; k++) rgb[k] = rgb[k] * (1 - m) + rgb[k] * _lt[k] / 255 * m;
    else if (L.blend === 'add') for (let k = 0; k < 3; k++) rgb[k] = Math.min(255, rgb[k] + _lt[k] * m);
    else for (let k = 0; k < 3; k++) rgb[k] = rgb[k] * (1 - m) + _lt[k] * m;
  }
}

// terapkan mask ke gambar 2D (surface atau kind lain). env0: { size:[L,H] meter, ppm, holes, normal }
function applyMask2D(img, spec, col, env0) {
  const env = { ...env0, mode: '2d', palette: spec.palette }, layers = compileLayers(spec.mask, env, col);
  const n = vnorm(env0.normal || spec.normal || [0, 0, 1]), ppm = env0.ppm, L = env0.size[0], H = env0.size[1], d = img.data, rgb = [0, 0, 0];
  const ctx = { a: 0, y: 0, u: 0, v: 0, p: [0, 0, 0], n, fi: -1 };
  for (let py = 0; py < img.h; py++) for (let px = 0; px < img.w; px++) {
    const o = (py * img.w + px) * 4;
    ctx.a = (px + 0.5) / ppm; ctx.y = (img.h - py - 0.5) / ppm; ctx.u = ctx.a / L; ctx.v = ctx.y / H; ctx.p[0] = ctx.a; ctx.p[1] = ctx.y;
    rgb[0] = d[o]; rgb[1] = d[o + 1]; rgb[2] = d[o + 2];
    runLayers(layers, ctx, rgb);
    d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2];
  }
}

// ================= kind: noise (tekstur tile prosedural, bisa diulang mulus) =================
function noiseTile(spec, col) {
  const N = Math.round(clamp(num(spec.size, 64), 4, 1024)), f = Math.round(clamp(num(spec.cells, 4), 1, 256)), oct = Math.round(clamp(num(spec.octaves, 2), 1, 6)), seed = num(spec.seed, 1), contrast = num(spec.contrast, 1);
  const stops = (Array.isArray(spec.colors) && spec.colors.length >= 2 ? spec.colors : [spec.c1, spec.c2]).map((c, i) => hexRgb(col(c, `noise warna ${i + 1}`)));
  const img = newImage(N, N), d = img.data, per = [f, f, 1];
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    const t = clamp((fbm((px + 0.5) / N * f, (py + 0.5) / N * f, 0, seed, oct, per) - 0.5) * contrast + 0.5, 0, 1), q = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(q)), k = q - i, o = (py * N + px) * 4;
    for (let c = 0; c < 3; c++) d[o + c] = stops[i][c] + (stops[i + 1][c] - stops[i][c]) * k; d[o + 3] = 255;
  }
  return { kind: 'noise', image: img };
}

// ================= kind: triplanar (bake tekstur untuk mesh bebas) =================
function boxMesh(p) {   // part {c, s:[w,h,d], yaw} -> mesh {verts, faces}, muka berurutan berlawanan jarum jam dilihat dari luar
  const [w, h, d] = p.s, yaw = p.yaw || 0, cs = Math.cos(yaw), sn = Math.sin(yaw), c = p.c || [0, 0, 0], verts = [];
  for (const [x, y, z] of [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]) {
    const lx = x * w / 2, lz = z * d / 2; verts.push([c[0] + lx * cs + lz * sn, c[1] + y * h / 2, c[2] - lx * sn + lz * cs]);
  }
  return { verts, faces: [[4, 5, 6, 7], [1, 0, 3, 2], [5, 1, 2, 6], [0, 4, 7, 3], [7, 6, 2, 3], [0, 1, 5, 4]] };
}
function bboxOf(verts) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  verts.forEach(p => { for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } });
  return { lo, hi };
}
function newell(pts) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
  return [nx, ny, nz];   // panjang = 2 x luas
}
const nextPow2 = x => { let p = 1; while (p < x) p *= 2; return p; };

function triplanar(spec, col) {
  const mesh = spec.mesh;
  if (!mesh || !Array.isArray(mesh.verts) || !Array.isArray(mesh.faces)) throw new Error('texturer: triplanar butuh mesh { verts, faces }');
  const V = mesh.verts, F = mesh.faces, bb = bboxOf(V), ctr = [0, 1, 2].map(k => (bb.lo[k] + bb.hi[k]) / 2);
  const env = { mode: '3d', bbox: bb, palette: spec.palette, scale: num(spec.scale, 1), sharp: Math.max(0.5, num(spec.sharp, 4)), filter: spec.filter || 'nearest' };
  const base = compileMaterial(spec.base !== undefined ? spec.base : '#808080', env, col, 'base');
  const layers = spec.mask ? compileLayers(spec.mask, env, col) : [];
  const smoothN = spec.normals === 'smooth', centroid = spec.orient === 'centroid', pad = Math.max(1, Math.round(num(spec.pad, 2)));
  const maxSize = Math.round(clamp(num(spec.maxSize, 1024), 16, 4096)), reqPpm = Math.max(0.5, num(spec.ppm, 16)), pot = spec.pot !== false;

  // bingkai tiap muka
  const warn = [], frames = F.map((f, fi) => {
    if (!Array.isArray(f) || f.length < 3) { warn.push(`muka ${fi}: kurang dari 3 titik, dilewati`); return null; }
    const pts = f.map(i => V[i]); if (pts.some(p => !p)) throw new Error(`texturer: muka ${fi} merujuk titik yang tidak ada`);
    let nv = newell(pts); const area = Math.hypot(nv[0], nv[1], nv[2]) / 2; if (area < 1e-12) { warn.push(`muka ${fi}: luas nol, dilewati`); return null; }
    const o = [0, 1, 2].map(k => pts.reduce((s, p) => s + p[k], 0) / pts.length);
    let n = vnorm(nv); if (centroid && vdot(n, [o[0] - ctr[0], o[1] - ctr[1], o[2] - ctr[2]]) < 0) { n = [-n[0], -n[1], -n[2]]; nv = [-nv[0], -nv[1], -nv[2]]; }
    const t = Math.abs(n[1]) > 0.999 ? [1, 0, 0] : vnorm([n[2], 0, -n[0]]);        // cross([0,1,0], n): sumbu s horizontal
    const b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];   // cross(n, t): sumbu r ke atas
    const S = pts.map(p => (p[0] - o[0]) * t[0] + (p[1] - o[1]) * t[1] + (p[2] - o[2]) * t[2]), R = pts.map(p => (p[0] - o[0]) * b[0] + (p[1] - o[1]) * b[1] + (p[2] - o[2]) * b[2]);
    return { n, nv, o, t, b, S, R, smin: Math.min(...S), smax: Math.max(...S), rmin: Math.min(...R), rmax: Math.max(...R), idx: f };
  });
  let vn = null;
  if (smoothN) {
    vn = V.map(() => [0, 0, 0]);
    frames.forEach(fr => { if (fr) fr.idx.forEach(i => { for (let k = 0; k < 3; k++) vn[i][k] += fr.nv[k]; }); });
    vn = vn.map(vnorm);
  }

  // susun atlas (shelf packing); kalau tidak muat, kecilkan ppm
  let ppm = reqPpm, rects, W, H;
  for (let iter = 0; ; iter++) {
    rects = frames.map(fr => fr ? { w: Math.max(1, Math.ceil((fr.smax - fr.smin) * ppm - 1e-9)) + 2 * pad, h: Math.max(1, Math.ceil((fr.rmax - fr.rmin) * ppm - 1e-9)) + 2 * pad, x: 0, y: 0 } : null);
    const live = rects.filter(Boolean), area = live.reduce((s, r) => s + r.w * r.h, 0), maxW = Math.max(1, ...live.map(r => r.w));
    W = Math.max(maxW, Math.ceil(Math.sqrt(area) * 1.15)); if (pot) W = nextPow2(W);
    let x = 0, y = 0, sh = 0;
    live.slice().sort((p, q) => q.h - p.h).forEach(r => { if (x + r.w > W) { x = 0; y += sh; sh = 0; } r.x = x; r.y = y; x += r.w; sh = Math.max(sh, r.h); });
    H = y + sh; if (pot) H = nextPow2(H);
    if (W <= maxSize && H <= maxSize) break;
    if (ppm <= 0.5 || iter > 40) throw new Error(`texturer: triplanar tidak muat di ${maxSize}px walau ppm ${ppm.toFixed(2)}; naikkan maxSize atau kurangi muka`);
    ppm *= 0.85;
  }
  if (ppm < reqPpm - 1e-9) warn.push(`ppm diturunkan ${reqPpm} -> ${ppm.toFixed(2)} supaya muat di ${maxSize}px`);

  // gambar tiap muka
  const img = newImage(W, H), d = img.data, rgb = [0, 0, 0], ctx = { a: 0, y: 0, u: 0, v: 0, p: [0, 0, 0], n: [0, 0, 1], fi: -1 };
  const nAt = (fr, s, r) => {   // normal halus di (s,r): interpolasi barisentrik pada segitiga kipas yang paling mengandung titik itu
    let best = -Infinity, res = fr.n; const m = fr.idx.length;
    for (let i = 1; i < m - 1; i++) {
      const ax = fr.S[0], ay = fr.R[0], bx = fr.S[i], by = fr.R[i], cx = fr.S[i + 1], cy = fr.R[i + 1], det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(det) < 1e-14) continue;
      const l1 = ((by - cy) * (s - cx) + (cx - bx) * (r - cy)) / det, l2 = ((cy - ay) * (s - cx) + (ax - cx) * (r - cy)) / det, l3 = 1 - l1 - l2, mn = Math.min(l1, l2, l3);
      if (mn > best) { best = mn; const A = vn[fr.idx[0]], B = vn[fr.idx[i]], C = vn[fr.idx[i + 1]]; res = vnorm([A[0] * l1 + B[0] * l2 + C[0] * l3, A[1] * l1 + B[1] * l2 + C[1] * l3, A[2] * l1 + B[2] * l2 + C[2] * l3]); }
    }
    return res;
  };
  frames.forEach((fr, fi) => {
    if (!fr) return; const R = rects[fi]; ctx.fi = fi;
    for (let j = 0; j < R.h; j++) for (let i = 0; i < R.w; i++) {
      const s = fr.smin + (i + 0.5 - pad) / ppm, r = fr.rmax - (j + 0.5 - pad) / ppm;
      ctx.p[0] = fr.o[0] + fr.t[0] * s + fr.b[0] * r; ctx.p[1] = fr.o[1] + fr.t[1] * s + fr.b[1] * r; ctx.p[2] = fr.o[2] + fr.t[2] * s + fr.b[2] * r;
      ctx.n = smoothN ? nAt(fr, s, r) : fr.n;
      base.sample(ctx, rgb); runLayers(layers, ctx, rgb);
      const o = ((R.y + j) * W + (R.x + i)) * 4; d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = 255;
    }
  });

  // UV tiap titik tiap muka (v = 0 di atas, sama dengan kind surface)
  const uvPx = frames.map((fr, fi) => fr ? fr.S.map((s, k) => [rects[fi].x + pad + (s - fr.smin) * ppm, rects[fi].y + pad + (fr.rmax - fr.R[k]) * ppm]) : null);
  const uvs = uvPx.map(a => a ? a.map(q => [q[0] / W, q[1] / H]) : null);
  const smp = (p, n) => { const c = { a: 0, y: 0, u: 0, v: 0, p, n: n || [0, 1, 0], fi: -1 }, out = [0, 0, 0]; base.sample(c, out); runLayers(layers, c, out); return out.map(Math.round); };
  return {
    kind: 'triplanar', image: img, uvs, uvPx, uv: (fi, k) => (uvs[fi] ? uvs[fi][k] : null),
    faceRect: rects.map(r => r && { x: r.x, y: r.y, w: r.w, h: r.h }), sample: smp, warn,
    info: { w: W, h: H, ppm, requested: reqPpm, faces: F.length, skipped: frames.filter(f => !f).length, pad },
  };
}

// ================= FUNGSI UTAMA =================
function texturerBase(spec = {}) {
  const kind = spec.kind || 'surface', col = makeResolver(spec.palette);
  if (kind === 'surface') return surface(spec, col);        // mask sudah diterapkan di dalam surface
  if (kind === 'triplanar') return triplanar(spec, col);
  let r;
  if (kind === 'atlas') r = atlas(spec, col);
  else if (kind === 'flat') r = { kind, image: newImage(16, 16, hexRgb(col(spec.color, 'color'))) };
  else if (kind === 'gradient') {
    const N = spec.size || 64, dir = spec.dir || 'y';
    r = { kind, image: gradientImage(N, N, col(spec.c1, 'c1'), col(spec.c2, 'c2'), dir), project: (bb, p) => gradientProject(dir, bb, p) };
  }
  else if (kind === 'noise') r = noiseTile(spec, col);
  else throw new Error('texturer: kind tidak dikenal: ' + kind + " (surface, atlas, flat, gradient, noise, triplanar)");
  if (spec.mask) { const ms = spec.maskSize || [1, 1]; applyMask2D(r.image, spec, col, { size: ms, ppm: r.image.w / ms[0], normal: spec.normal, holes: spec.holes || [] }); }
  return r;
}

// ================= PNG =================
// ---------- alpha (latar transparan) ----------
//   alpha: { key:'#hex'|'$peran', tol 0..255 (default 12), soft 0..255 (default 24), clean (default 160), tint (default 10) }   dipasang di spec kind mana pun, dikerjakan PALING AKHIR.
//   Piksel yang warnanya dekat 'key' (jarak RGB terbesar <= tol) jadi transparan; sampai tol+soft naik linear ke opaque.
//   Pakai warna key yang tidak muncul di batu (mis. celah gapColor '#ff00ff'). Piksel semi-transparan dibersihkan dari sisa warna key supaya tepi batu tidak berpinggiran warna latar.
function keyAlpha(img, a, col) {
  const k = hexRgb(col(a.key, 'alpha.key')), tol = num(a.tol, 12), soft = Math.max(0, num(a.soft, 24)), safe = num(a.clean, 160), d = img.data, W = img.w, H = img.h;
  const fa = new Float32Array(W * H), clean = new Uint8Array(W * H);
  const km = (k[0] + k[1] + k[2]) / 3, kc = [k[0] - km, k[1] - km, k[2] - km], kcn = Math.hypot(kc[0], kc[1], kc[2]) || 1, maxTint = num(a.tint, 10);   // key abu-abu (kroma 0): tint tidak dipakai (kcn = 1, kc = 0)
  for (let i = 0; i < d.length; i += 4) {
    const p = i >> 2, dist = Math.max(Math.abs(d[i] - k[0]), Math.abs(d[i + 1] - k[1]), Math.abs(d[i + 2] - k[2]));
    const f = dist <= tol ? 0 : (soft > 0 ? Math.min(1, (dist - tol) / soft) : 1);
    fa[p] = f; d[i + 3] = Math.round(d[i + 3] * f);
    // piksel "bersih" = opaque dan jauh dari key (jarak RGB euclid >= clean). Piksel opaque tapi dekat key itu campuran tepi (pinggiran ungu).
    // dan tidak condong ke arah warna key (proyeksi kroma ke kroma key <= tint): campuran gelap + sedikit key tetap tampak ungu walau jauh dari key
    const pm = (d[i] + d[i + 1] + d[i + 2]) / 3, tint = ((d[i] - pm) * kc[0] + (d[i + 1] - pm) * kc[1] + (d[i + 2] - pm) * kc[2]) / kcn;
    clean[p] = f >= 1 && Math.hypot(d[i] - k[0], d[i + 1] - k[1], d[i + 2] - k[2]) >= safe && tint <= maxTint ? 1 : 0;
  }
  // tepi (semi-transparan atau tercampur key): warna diganti warna piksel bersih terdekat dalam radius 8; bila tak ada, key dikurangi secara hitungan
  const out = new Uint8ClampedArray(d);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x, f = fa[p]; if (clean[p] || f <= 0) continue;
    let best = -1, bd = 1e9;
    for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const q = yy * W + xx; if (!clean[q]) continue;
      const dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = q; }
    }
    if (best >= 0) for (let c = 0; c < 3; c++) out[p * 4 + c] = d[best * 4 + c];
    else if (f < 1) for (let c = 0; c < 3; c++) out[p * 4 + c] = Math.min(255, Math.max(0, Math.round((d[p * 4 + c] - k[c] * (1 - f)) / f)));
  }
  d.set(out);
  return img;
}
function texturer(spec = {}) {
  const r = texturerBase(spec);
  if (spec.alpha && r && r.image) keyAlpha(r.image, spec.alpha, makeResolver(spec.palette));
  return r;
}

function toPNG(img) {
  const zlib = require('zlib'), crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(img.w, 0); ihdr.writeUInt32BE(img.h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((img.w * 4 + 1) * img.h);
  for (let y = 0; y < img.h; y++) { raw[y * (img.w * 4 + 1)] = 0; Buffer.from(img.data.buffer, img.data.byteOffset + y * img.w * 4, img.w * 4).copy(raw, y * (img.w * 4 + 1) + 1); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const FEATURES = ['poly', 'strip', 'tint', 'flip', 'filter-linear'];   // [UPGRADE 2] untuk deteksi fitur oleh pemakai
module.exports = { FEATURES, texturer, keyAlpha, layout, holesFromCutters, toPNG, brushOverlay, bevelTile, slotIdx, jitterBounds, cellDamage, gridCells, shadeHex, varyHex, STYLES, hexRgb, boxMesh, vnoise, fbm };
};
