// ANIMATION: semua kode goyang di satu tempat.
//  - Anim.uTime        : satu jam bersama (satu loop requestAnimationFrame), maju sesuai Anim.speed
//  - Anim.wind         : kekuatan angin global (pengali 0..2) untuk rumput, pohon/semak/pakis/jamur, dan objek template
//  - Anim.swayTree     : shader goyang pohon/semak/pakis/jamur (dipakai Itemdefault.js)
//  - Anim.swayTemplate : shader goyang objek template, atribut tplSway (dipakai objtemplate.js)
//      tplSway > 0 : lentur, titik bergeser menurut tinggi (q kuadrat)  | tplSway < 0 : ayun, satu benda kaku berayun dari titik gantung (q linear)
//  - Anim.mountUI(el)  : dua slider (angin global dan kecepatan), disimpan di browser
//  - Anim.boneKeys / Anim.templateGroups / Anim.gridZones : gerak dan zona bone angin untuk export Roblox/FBX (penulis FBX-nya tetap di editor_rumput.html)
// Kecepatan dasar semua goyang sama: fase = uTime*1.5 + posisi*(.8, .6). (Rumput dulu 1.6, sekarang disamakan.)
// Dimuat SEBELUM Itemdefault.js dan objtemplate.js.
(function () {
  if (window.Anim) return;
  const PK = 'anim_prefs_v1', prefs = { wind: 1, speed: 1 };
  try { const o = JSON.parse(localStorage.getItem(PK) || 'null'); if (o) { if (isFinite(o.wind)) prefs.wind = Math.max(0, Math.min(2, +o.wind)); if (isFinite(o.speed)) prefs.speed = Math.max(0, Math.min(3, +o.speed)); } } catch (e) {}
  const save = () => { try { localStorage.setItem(PK, JSON.stringify(prefs)); } catch (e) {} };
  const wind = { value: prefs.wind };           // uniform bersama: semua shader membaca objek yang sama
  let last = performance.now() / 1000;
  const uTime = { value: last };
  (function tick() {
    requestAnimationFrame(tick);
    const now = performance.now() / 1000, dt = Math.min(0.1, Math.max(0, now - last)); last = now;   // dt dibatasi: tab di-background tidak bikin lompat
    uTime.value += dt * prefs.speed;
  })();

  // H = tinggi acuan (m), amp = amplitudo (m), bob = napas naik-turun 0..1 (napas bukan angin, jadi tidak ikut pengali angin)
  function swayTree(m, H, amp, bob) {
    m.customProgramCacheKey = () => 'tree_sway_v2';
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = uTime; sh.uniforms.uWindK = wind; sh.uniforms.uAmp = { value: amp }; sh.uniforms.uH = { value: H }; sh.uniforms.uBob = { value: bob || 0 };
      sh.vertexShader = 'uniform float uTime,uAmp,uH,uBob,uWindK;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n{\n vec3 ip=vec3(0.0);\n#ifdef USE_INSTANCING\n ip=vec3(instanceMatrix[3][0],instanceMatrix[3][1],instanceMatrix[3][2]);\n#endif\n' +
        ' float hh=clamp((position.y+0.6*length(position.xz))/uH,0.0,1.3);hh*=hh;\n float ph=uTime*1.5+ip.x*.8+ip.z*.6;\n' +
        ' transformed.x+=(sin(ph)+.5*sin(ph*2.3+1.7))*uAmp*uWindK*hh;\n transformed.z+=(cos(ph*.9)+.5*sin(ph*2.1+.6))*uAmp*uWindK*.7*hh;\n transformed.y*=1.0+uBob*sin(uTime*1.8+ip.x*1.3+ip.z*.9)*clamp(position.y/uH,0.0,1.0);\n}');
    };
  }

  // titik dengan atribut tplSway != 0 bergeser pelan. Bayangan tidak ikut goyang.
  // tplSway > 0: lentur (fase ikut posisi titik). tplSway < 0: ayun (fase satu untuk seluruh benda, jadi bentuknya tidak melar).
  function swayTemplate(mat) {
    mat.customProgramCacheKey = () => 'tpl_sway_v2';
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = uTime; sh.uniforms.uWindK = wind;
      sh.vertexShader = 'attribute float tplSway;\nuniform float uTime,uWindK;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nif(tplSway!=0.0){\n float sa=abs(tplSway)*uWindK;\n vec3 ip=vec3(modelMatrix[3][0],modelMatrix[3][1],modelMatrix[3][2]);\n' +
        ' if(tplSway>0.0){\n  float ph=uTime*1.5+(ip.x+position.x)*.8+(ip.z+position.z)*.6;\n  transformed.x+=(sin(ph)+.5*sin(ph*2.3+1.7))*sa;\n  transformed.z+=(cos(ph*.9)+.5*sin(ph*2.1+.6))*sa*.7;\n }else{\n' +
        '  float ph=uTime*1.5+ip.x*.8+ip.z*.6;\n  transformed.x+=(sin(ph)+.3*sin(ph*2.3+1.7))*sa;\n  transformed.z+=cos(ph*.9)*sa*.7;\n }\n}');
    };
  }

  // dua slider global. el = elemen tempat slider ditambahkan (markup sama seperti slider panel rumput).
  function mountUI(el) {
    const mk = (lbl, key, min, max, step, apply) => {
      const d = document.createElement('div');
      d.innerHTML = '<div class="row"><label style="width:auto"></label></div><div class="row"><input type="range"></div>';
      const l = d.querySelector('label'), r = d.querySelector('input'); r.min = min; r.max = max; r.step = step; r.value = prefs[key];
      const t = () => { l.textContent = lbl + ': ' + Math.round(prefs[key] * 100) + '%'; }; t();
      r.oninput = () => { prefs[key] = +r.value; if (apply) apply(); t(); save(); };
      el.appendChild(d);
    };
    mk('Angin global (rumput, pohon, template)', 'wind', 0, 2, .05, () => { wind.value = prefs.wind; });
    mk('Kecepatan goyang global', 'speed', 0, 3, .05, null);
  }


  // ----- RIG BONE EXPORT (Roblox/FBX): bagian gerak. Penulisan node FBX (bone, kurva, cluster) tetap di editor_rumput.html. -----
  // Kunci gerak satu bone angin, satu siklus yang menyambung (kunci terakhir = kunci pertama). Pasangan shader goyang lentur:
  // fase ikut posisi bone dengan pengali (.8, .6) yang sama dengan shader; gust = dua gelombang.
  // wb {x,y,z} posisi bone (m), amp amplitudo (m), h tinggi acuan (m), nKeys jumlah kunci. Hasil: {x,y,z} Float32Array.
  function boneKeys(wb, amp, h, nKeys) {
    const x = new Float32Array(nKeys), y = new Float32Array(nKeys), z = new Float32Array(nKeys);
    for (let k = 0; k < nKeys; k++) {
      const ph = (k / (nKeys - 1)) * Math.PI * 2 + wb.x * 0.8 + wb.z * 0.6;
      const gust = Math.sin(ph) + 0.45 * Math.sin(ph * 2 + 1.7);
      const dx = 0.8 * gust * amp, dz = 0.5 * gust * amp;
      const dy = -0.16 * (dx * dx + dz * dz) / Math.max(0.25, h);
      x[k] = wb.x + dx; y[k] = wb.y + dy; z[k] = wb.z + dz;
    }
    x[nKeys - 1] = x[0]; y[nKeys - 1] = y[0]; z[nKeys - 1] = z[0];
    return { x, y, z };
  }

  // grup bone dari objek template yang punya bagian goyang. roots [{key,max,cx,cy,cz,items:[mesh dengan _swayA]}].
  // Satu bone angin per objek; bobot tiap titik = amplitudonya dibagi amplitudo terbesar. Mengisi skinMeta tiap mesh, lalu mengembalikan daftar grup.
  function templateGroups(roots) {
    const groups = [];
    for (const ri of roots) {
      if (ri.max <= 0) continue;
      groups.push({ key: ri.key, zones: [{ name: 'Wind_0', cx: ri.cx, cy: ri.cy, cz: ri.cz }], amp: ri.max, h: 1 });
      for (const m of ri.items) {
        const wv = new Float32Array(m._swayA.length), zv = new Int16Array(m._swayA.length);
        for (let i = 0; i < wv.length; i++) wv[i] = Math.min(1, m._swayA[i] / ri.max);
        m.skinMeta = { zoneOfVert: zv, weightOfVert: wv, groupKey: ri.key };
        delete m._swayA;
      }
    }
    return groups;
  }


  // zona bone rumput: area rumput dibagi grid kotak (default 36 zona), tiap tuft masuk kotak tempat ia berdiri. Satu bone angin per kotak, di titik rata-rata tuftnya.
  // pos = Float64Array [x,y,z, ...] posisi dunia tuft (double, supaya batas kotak sama persis dengan hitungan lama), zoneCount = jumlah zona yang diinginkan.
  // Hasil: {zones:[{name,cx,cy,cz}], tuftZone:Int16Array (indeks zona tiap tuft)}. Urutan zona = urutan kemunculan pertama.
  function gridZones(pos, zoneCount) {
    const n = pos.length / 3, gridN = Math.max(2, Math.round(Math.sqrt(zoneCount || 36)));
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], z = pos[i * 3 + 2];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const spanX = Math.max(0.1, maxX - minX), spanZ = Math.max(0.1, maxZ - minZ);
    const cellMap = new Map(), tuftZone = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      const gx = Math.min(gridN - 1, Math.max(0, Math.floor((x - minX) / spanX * gridN)));
      const gz = Math.min(gridN - 1, Math.max(0, Math.floor((z - minZ) / spanZ * gridN)));
      const key = gz * gridN + gx;
      let cell = cellMap.get(key);
      if (!cell) { cell = { idx: cellMap.size, sx: 0, sy: 0, sz: 0, cnt: 0 }; cellMap.set(key, cell); }
      cell.sx += x; cell.sy += y; cell.sz += z; cell.cnt++;
      tuftZone[i] = cell.idx;
    }
    const zones = [];
    for (const cell of cellMap.values()) zones.push({ name: 'Wind_' + cell.idx, cx: cell.sx / cell.cnt, cy: cell.sy / cell.cnt, cz: cell.sz / cell.cnt });
    return { zones, tuftZone };
  }

  window.Anim = { uTime, wind, swayTree, swayTemplate, mountUI, boneKeys, templateGroups, gridZones };
})();
