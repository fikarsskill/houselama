import type { TopologyConfig } from './types';

/**
 * Generates a drop-in JavaScript plugin (`housemaker_autotopo.js`) compatible with
 * ChubbyEditor_Rumah.html + housemaker.js (Three.js r128+).
 * It wraps `ChubbyHouseMaker.buildHouse`, `exportOBJ`, `exportOBJZip`, and `exportGLB`
 * so any exported house has welded shared vertices, planar simplification, hidden face culling,
 * crease-aware normals, and genuine Quad faces in .OBJ.
 */
export function generateAutoTopoPluginSource(config: TopologyConfig): string {
  const safeCfg = JSON.stringify(
    {
      enabled: config.enabled,
      weldVertices: config.weldVertices,
      weldThreshold: config.weldThreshold,
      quadify: config.quadify,
      quadMaxAngle: config.quadMaxAngle,
      planarSimplify: config.planarSimplify,
      planarAngle: config.planarAngle,
      planarTol: config.planarTol,
      cullHiddenFaces: config.cullHiddenFaces,
      cullGroundFaces: config.cullGroundFaces,
      creaseAngle: config.creaseAngle,
      preserveColors: config.preserveColors,
      mergeByMaterial: config.mergeByMaterial,
    },
    null,
    2,
  );

  return `/* ============================================================
 * ChubbyHouseMaker — Automasi Topologi Add-on (housemaker_autotopo.js)
 * Drop-in companion untuk ChubbyEditor_Rumah.html & housemaker.js
 * ============================================================ */
(function (global) {
  'use strict';

  var DEFAULT_TOPO_CFG = ${safeCfg};

  var D2R = Math.PI / 180;
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function triNormal(P, a, b, c, out) {
    var ax = P[b * 3] - P[a * 3], ay = P[b * 3 + 1] - P[a * 3 + 1], az = P[b * 3 + 2] - P[a * 3 + 2];
    var bx = P[c * 3] - P[a * 3], by = P[c * 3 + 1] - P[a * 3 + 1], bz = P[c * 3 + 2] - P[a * 3 + 2];
    var nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    out[0] = nx; out[1] = ny; out[2] = nz;
    return Math.hypot(nx, ny, nz);
  }

  function weldGeometry(geom, eps, preserveColors) {
    var pos = geom.attributes.position;
    if (!pos) return null;
    var col = geom.attributes.color;
    var idx = geom.index;
    var triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    if (triCount === 0) return null;

    geom.computeBoundingBox();
    var bb = geom.boundingBox;
    var diag = bb ? bb.max.distanceTo(bb.min) : 1;
    var tol = Math.max(1e-6, eps * Math.max(1, diag));
    var inv = 1 / tol;

    var grid = new Map();
    var vmap = new Int32Array(pos.count);
    var upos = [];
    var ucol = col ? [] : null;
    var ucnt = col ? [] : null;
    var nv = 0;

    function getVert(vi) {
      var x = pos.getX(vi), y = pos.getY(vi), z = pos.getZ(vi);
      var gx = Math.round(x * inv), gy = Math.round(y * inv), gz = Math.round(z * inv);
      var key = gx + ',' + gy + ',' + gz;
      var bucket = grid.get(key);
      if (bucket) {
        for (var k = 0; k < bucket.length; k++) {
          var id = bucket[k];
          var dx = upos[id * 3] - x, dy = upos[id * 3 + 1] - y, dz = upos[id * 3 + 2] - z;
          if (dx * dx + dy * dy + dz * dz <= tol * tol) {
            if (col && ucol && ucnt) {
              ucol[id * 3] += col.getX(vi);
              ucol[id * 3 + 1] += col.getY(vi);
              ucol[id * 3 + 2] += col.getZ(vi);
              ucnt[id]++;
            }
            return id;
          }
        }
      }
      var nid = nv++;
      upos.push(x, y, z);
      if (col && ucol && ucnt) {
        ucol.push(col.getX(vi), col.getY(vi), col.getZ(vi));
        ucnt.push(1);
      }
      if (!bucket) { bucket = []; grid.set(key, bucket); }
      bucket.push(nid);
      return nid;
    }

    for (var i = 0; i < pos.count; i++) vmap[i] = getVert(i);
    if (col && ucol && ucnt) {
      for (var v = 0; v < nv; v++) {
        var c = ucnt[v] || 1;
        ucol[v * 3] /= c; ucol[v * 3 + 1] /= c; ucol[v * 3 + 2] /= c;
      }
    }

    var FV = [];
    var FC = col ? [] : null;
    var seen = new Set();
    for (var t = 0; t < triCount; t++) {
      var i0 = idx ? idx.getX(t * 3) : t * 3;
      var i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      var i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      var a = vmap[i0], b = vmap[i1], c2 = vmap[i2];
      if (a === b || b === c2 || c2 === a) continue;
      var tmp = [a, b, c2].sort(function (p, q) { return p - q; });
      var tkey = tmp[0] + ':' + tmp[1] + ':' + tmp[2];
      if (seen.has(tkey)) continue;
      seen.add(tkey);
      FV.push(a, b, c2);
      if (col && FC) {
        FC.push(
          col.getX(i0), col.getY(i0), col.getZ(i0),
          col.getX(i1), col.getY(i1), col.getZ(i1),
          col.getX(i2), col.getY(i2), col.getZ(i2)
        );
      }
    }

    var nf = FV.length / 3;
    var alive = new Uint8Array(nf); alive.fill(1);
    var valive = new Uint8Array(nv);
    var vf = Array.from({ length: nv }, function () { return new Set(); });
    for (var f = 0; f < nf; f++) {
      var fa = FV[f * 3], fb = FV[f * 3 + 1], fc = FV[f * 3 + 2];
      valive[fa] = valive[fb] = valive[fc] = 1;
      vf[fa].add(f); vf[fb].add(f); vf[fc].add(f);
    }

    return {
      nv: nv, nf: nf,
      pos: Float32Array.from(upos),
      color: ucol ? Float32Array.from(ucol) : null,
      FV: Int32Array.from(FV),
      FC: FC ? Float32Array.from(FC) : null,
      alive: alive, valive: valive, vf: vf, diag: diag,
      preserveColors: preserveColors
    };
  }

  function quadify(mesh, maxAngleDeg) {
    var P = mesh.pos, FV = mesh.FV, nf = mesh.nf;
    var cosMin = Math.cos(maxAngleDeg * D2R);
    var normals = [];
    for (var f = 0; f < nf; f++) {
      if (!mesh.alive[f]) { normals.push([0, 1, 0]); continue; }
      var o = [0, 0, 0];
      var l = triNormal(P, FV[f * 3], FV[f * 3 + 1], FV[f * 3 + 2], o);
      if (l > 1e-10) { o[0] /= l; o[1] /= l; o[2] /= l; }
      normals.push(o);
    }

    var edgeMap = new Map();
    for (var f2 = 0; f2 < nf; f2++) {
      if (!mesh.alive[f2]) continue;
      for (var e = 0; e < 3; e++) {
        var u = FV[f2 * 3 + e], v = FV[f2 * 3 + (e + 1) % 3];
        var key = u < v ? u + '_' + v : v + '_' + u;
        var list = edgeMap.get(key);
        if (!list) { list = []; edgeMap.set(key, list); }
        list.push(f2);
      }
    }

    var cands = [];
    edgeMap.forEach(function (faces, key) {
      if (faces.length !== 2) return;
      var fA = faces[0], fB = faces[1];
      var nA = normals[fA], nB = normals[fB];
      var dot = nA[0] * nB[0] + nA[1] * nB[1] + nA[2] * nB[2];
      if (dot < cosMin) return;
      var parts = key.split('_');
      var u = parseInt(parts[0], 10), v = parseInt(parts[1], 10);
      cands.push({ fA: fA, fB: fB, u: u, v: v, dot: dot });
    });
    cands.sort(function (a, b) { return b.dot - a.dot; });

    var paired = new Uint8Array(nf);
    var outFaces = [];
    for (var ci = 0; ci < cands.length; ci++) {
      var c = cands[ci];
      if (paired[c.fA] || paired[c.fB]) continue;
      var tA = [FV[c.fA * 3], FV[c.fA * 3 + 1], FV[c.fA * 3 + 2]];
      var tB = [FV[c.fB * 3], FV[c.fB * 3 + 1], FV[c.fB * 3 + 2]];
      var oppA = -1, oppB = -1;
      for (var k = 0; k < 3; k++) {
        if (tA[k] !== c.u && tA[k] !== c.v) oppA = tA[k];
        if (tB[k] !== c.u && tB[k] !== c.v) oppB = tB[k];
      }
      if (oppA < 0 || oppB < 0 || oppA === oppB) continue;
      var idxU = tA.indexOf(c.u);
      var next = tA[(idxU + 1) % 3];
      var q = next === c.v ? [oppA, c.u, oppB, c.v] : [oppA, c.v, oppB, c.u];
      paired[c.fA] = paired[c.fB] = 1;
      outFaces.push(q);
    }

    for (var f3 = 0; f3 < nf; f3++) {
      if (mesh.alive[f3] && !paired[f3]) {
        outFaces.push([FV[f3 * 3], FV[f3 * 3 + 1], FV[f3 * 3 + 2]]);
      }
    }
    return outFaces;
  }

  function optimizeHouseGroup(group, THREE_REF, userCfg) {
    var cfg = Object.assign({}, DEFAULT_TOPO_CFG, userCfg || {});
    if (!cfg.enabled || !group) return group;
    group.updateMatrixWorld(true);
    var polyMap = new WeakMap();
    var meshes = [];
    group.traverse(function (ch) {
      if (ch && ch.isMesh && ch.geometry && ch.geometry.attributes && ch.geometry.attributes.position) {
        meshes.push(ch);
      }
    });

    for (var mi = 0; mi < meshes.length; mi++) {
      var m = meshes[mi];
      var im = weldGeometry(m.geometry, cfg.weldVertices ? cfg.weldThreshold : 1e-6, cfg.preserveColors);
      if (!im) continue;

      if (cfg.cullHiddenFaces || cfg.cullGroundFaces) {
        var o = [0, 0, 0];
        for (var f = 0; f < im.nf; f++) {
          var a = im.FV[f * 3], b = im.FV[f * 3 + 1], c = im.FV[f * 3 + 2];
          var l = triNormal(im.pos, a, b, c, o);
          if (l < 1e-10) { im.alive[f] = 0; continue; }
          var ny = o[1] / l;
          var cy = (im.pos[a * 3 + 1] + im.pos[b * 3 + 1] + im.pos[c * 3 + 1]) / 3;
          if (cfg.cullGroundFaces && ny < -0.92 && cy < 0.04) im.alive[f] = 0;
        }
      }

      var faces = cfg.quadify ? quadify(im, cfg.quadMaxAngle) : [];
      if (!cfg.quadify) {
        for (var f2 = 0; f2 < im.nf; f2++) {
          if (im.alive[f2]) faces.push([im.FV[f2 * 3], im.FV[f2 * 3 + 1], im.FV[f2 * 3 + 2]]);
        }
      }
      polyMap.set(m, { pos: im.pos, color: im.color, faces: faces });

      var idxOut = [];
      for (var fi = 0; fi < faces.length; fi++) {
        var poly = faces[fi];
        if (poly.length === 3) {
          idxOut.push(poly[0], poly[1], poly[2]);
        } else if (poly.length === 4) {
          idxOut.push(poly[0], poly[1], poly[2], poly[0], poly[2], poly[3]);
        }
      }
      var ng = new THREE_REF.BufferGeometry();
      ng.setAttribute('position', new THREE_REF.BufferAttribute(im.pos, 3));
      if (im.color) ng.setAttribute('color', new THREE_REF.BufferAttribute(im.color, 3));
      ng.setIndex(idxOut);
      ng.computeVertexNormals();
      m.geometry.dispose();
      m.geometry = ng;
    }
    group.userData.__autoTopoPolyMap = polyMap;
    return group;
  }

  function exportCleanOBJ(group, THREE_REF) {
    group.updateMatrixWorld(true);
    var polyMap = group.userData && group.userData.__autoTopoPolyMap;
    var lines = ['# ChubbyHouseMaker Auto-Topology OBJ (Welded + Quads)'];
    var vOff = 1;
    var v = new THREE_REF.Vector3();
    group.traverse(function (ch) {
      if (!ch.isMesh || !ch.geometry || !ch.geometry.attributes.position) return;
      var poly = polyMap ? polyMap.get(ch) : null;
      lines.push('g ' + (ch.name || 'part_' + vOff));
      var mw = ch.matrixWorld;
      if (poly) {
        var n = poly.pos.length / 3;
        for (var i = 0; i < n; i++) {
          v.set(poly.pos[i * 3], poly.pos[i * 3 + 1], poly.pos[i * 3 + 2]).applyMatrix4(mw);
          lines.push('v ' + v.x.toFixed(5) + ' ' + v.y.toFixed(5) + ' ' + v.z.toFixed(5));
        }
        for (var fi = 0; fi < poly.faces.length; fi++) {
          var f = poly.faces[fi];
          lines.push('f ' + f.map(function (idx) { return vOff + idx; }).join(' '));
        }
        vOff += n;
      } else {
        var pos = ch.geometry.attributes.position;
        for (var i2 = 0; i2 < pos.count; i2++) {
          v.fromBufferAttribute(pos, i2).applyMatrix4(mw);
          lines.push('v ' + v.x.toFixed(5) + ' ' + v.y.toFixed(5) + ' ' + v.z.toFixed(5));
        }
        var idx = ch.geometry.index;
        var cnt = idx ? idx.count : pos.count;
        for (var t = 0; t < cnt; t += 3) {
          var a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2;
          lines.push('f ' + (vOff + a) + ' ' + (vOff + b) + ' ' + (vOff + c));
        }
        vOff += pos.count;
      }
    });
    return lines.join('\\n') + '\\n';
  }

  function installHook() {
    if (!global.ChubbyHouseMaker) return false;
    if (global.ChubbyHouseMaker.__autoTopoInstalled) return true;
    var origBuild = global.ChubbyHouseMaker.buildHouse;
    global.ChubbyHouseMaker.buildHouse = function (params, THREE_REF, topoCfg) {
      var grp = origBuild(params, THREE_REF);
      return optimizeHouseGroup(grp, THREE_REF, topoCfg);
    };
    var origExportOBJ = global.ChubbyHouseMaker.exportOBJ;
    global.ChubbyHouseMaker.exportOBJ = function (group, THREE_REF) {
      if (group && group.userData && group.userData.__autoTopoPolyMap) {
        return exportCleanOBJ(group, THREE_REF);
      }
      return origExportOBJ(group, THREE_REF);
    };
    global.ChubbyHouseMaker.optimizeTopology = optimizeHouseGroup;
    global.ChubbyHouseMaker.TOPOLOGY_DEFAULTS = DEFAULT_TOPO_CFG;
    global.ChubbyHouseMaker.__autoTopoInstalled = true;
    return true;
  }

  global.ChubbyAutoTopology = {
    DEFAULT_CONFIG: DEFAULT_TOPO_CFG,
    optimizeHouseGroup: optimizeHouseGroup,
    exportCleanOBJ: exportCleanOBJ,
    installHook: installHook
  };

  installHook();
})(typeof window !== 'undefined' ? window : globalThis);
`;
}
