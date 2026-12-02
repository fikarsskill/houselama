/*!
 * ChubbyHouseMaker v1.0 — Non-Stiff Stylized Procedural House Maker
 * Terhubung ke Tab "Rumah" di ChubbyEditor (Three.js r128+ compatible)
 */
(function (global) {
  'use strict';

  var DEFAULT_PARAMS = {
    preset: 'tavern',
    seed: 42,
    // Dimensi utama
    width: 2.35,
    depth: 2.25,
    height1: 1.95,
    floors: 2,
    gable1: true,
    gable2: true,
    floorTrim: true,
    upperScale: 0.78,
    upperHeight: 1.85,
    upperOffsetX: 0,
    upperOffsetZ: -0.14,
    wingEnabled: true,
    wingSide: 'right',
    wingWidth: 1.25,
    wingDepth: 1.45,
    wingHeight: 1.38,
    // Anti-kaku (Deformasi Organik)
    leanX: 0.06,
    leanZ: -0.04,
    flare: 0.14,
    bulge: 0.075,
    wobble: 0.055,
    // Atap & Genteng 3D
    roofPitch: 1.25,
    roofOverhang: 0.28,
    roofSag: 0.11,
    shingleRows: 4,
    shingleChaos: 0.42,
    ridgeProtrude: 0.24,
    // Bagian & Detail
    chimneyEnabled: true,
    chimneySide: 'left',
    chimneyBend: 0.45,
    balconyEnabled: true,
    doorSide: 'wing',
    doorSteps: 3,
    windowCount: 4,
    windowSkew: 0.05,
    signEnabled: true,
    lanternEnabled: true,
    plinthEnabled: true,
    quoinsCount: 10,
    baseSlabEnabled: true,
    foliageDensity: 0.75,
    // Warna & Clay Mode
    clayMode: true,
    palette: 'tavern',
    colorWall: '#e9dccb',
    colorRoof: '#9e4737',
    colorTimber: '#5c3c28',
    colorStone: '#8c867e',
    colorAccent: '#c4833f',
    colorWindow: '#ffb85c',
    colorFoliage: '#6a8e4e'
  };

  var PALETTES = {
    tavern: {
      name: 'Tavern Hangat',
      colorWall: '#eadcc9',
      colorRoof: '#a34636',
      colorTimber: '#5e3b26',
      colorStone: '#8b857d',
      colorAccent: '#c9883b',
      colorWindow: '#ffbe5c',
      colorFoliage: '#688c4b'
    },
    witch: {
      name: 'Pondok Penyihir',
      colorWall: '#82778c',
      colorRoof: '#383d5e',
      colorTimber: '#3c2e2d',
      colorStone: '#626470',
      colorAccent: '#7c5394',
      colorWindow: '#7cf5b6',
      colorFoliage: '#4f7a5a'
    },
    cottage: {
      name: 'Desa Cerah',
      colorWall: '#f2e8d5',
      colorRoof: '#4d7a5b',
      colorTimber: '#7a5235',
      colorStone: '#999288',
      colorAccent: '#d99b43',
      colorWindow: '#ffd478',
      colorFoliage: '#6fa34b'
    },
    nordic: {
      name: 'Kayu Nordik',
      colorWall: '#c8b8a4',
      colorRoof: '#495a69',
      colorTimber: '#473327',
      colorStone: '#737980',
      colorAccent: '#b0533c',
      colorWindow: '#ffa94d',
      colorFoliage: '#537352'
    },
    medit: {
      name: 'Mediterania',
      colorWall: '#f5eadc',
      colorRoof: '#c96838',
      colorTimber: '#875c3e',
      colorStone: '#b5a898',
      colorAccent: '#3c7a99',
      colorWindow: '#ffe18c',
      colorFoliage: '#769948'
    }
  };

  var PRESETS = {
    tavern: {
      label: 'Tavern Bertingkat',
      patch: {
        seed: 42,
        width: 2.35, depth: 2.25, height1: 1.95,
        floors: 2, gable1: true, gable2: true, floorTrim: true, upperScale: 0.78, upperHeight: 1.85, upperOffsetX: 0, upperOffsetZ: -0.14,
        wingEnabled: true, wingSide: 'right', wingWidth: 1.25, wingDepth: 1.45, wingHeight: 1.38,
        leanX: 0.06, leanZ: -0.04, flare: 0.14, bulge: 0.075, wobble: 0.055,
        roofPitch: 1.25, roofOverhang: 0.28, roofSag: 0.11, shingleRows: 4, shingleChaos: 0.42, ridgeProtrude: 0.24,
        chimneyEnabled: true, chimneySide: 'left', chimneyBend: 0.45,
        balconyEnabled: true, doorSide: 'wing', doorSteps: 3,
        windowCount: 4, windowSkew: 0.05, signEnabled: true, lanternEnabled: true,
        plinthEnabled: true, quoinsCount: 10, baseSlabEnabled: true, foliageDensity: 0.75
      }
    },
    nogable: {
      label: 'Pondok Tanpa Gabel',
      patch: {
        seed: 291,
        width: 2.25, depth: 2.15, height1: 1.85,
        floors: 2, gable1: false, gable2: false, floorTrim: false, upperScale: 1.0, upperHeight: 1.55, upperOffsetX: 0, upperOffsetZ: 0,
        wingEnabled: true, wingSide: 'right', wingWidth: 1.35, wingDepth: 1.55, wingHeight: 1.38,
        leanX: 0.04, leanZ: -0.02, flare: 0.14, bulge: 0.06, wobble: 0.045,
        roofPitch: 1.28, roofOverhang: 0.26, roofSag: 0.09, shingleRows: 4, shingleChaos: 0.38, ridgeProtrude: 0.22,
        chimneyEnabled: true, chimneySide: 'right', chimneyBend: 0.42,
        balconyEnabled: false, doorSide: 'front', doorSteps: 2,
        windowCount: 4, windowSkew: 0.04, signEnabled: true, lanternEnabled: false,
        plinthEnabled: true, quoinsCount: 9, baseSlabEnabled: true, foliageDensity: 0.8
      }
    },
    cottage: {
      label: 'Pondok Hangat',
      patch: {
        seed: 108,
        width: 2.8, depth: 2.4, height1: 1.78,
        floors: 1, gable1: false, gable2: false, floorTrim: true, upperScale: 0.8, upperHeight: 1.4, upperOffsetX: 0, upperOffsetZ: 0,
        wingEnabled: true, wingSide: 'left', wingWidth: 1.2, wingDepth: 1.5, wingHeight: 1.25,
        leanX: -0.04, leanZ: 0.03, flare: 0.12, bulge: 0.09, wobble: 0.05,
        roofPitch: 1.35, roofOverhang: 0.34, roofSag: 0.14, shingleRows: 5, shingleChaos: 0.36, ridgeProtrude: 0.28,
        chimneyEnabled: true, chimneySide: 'right', chimneyBend: 0.32,
        balconyEnabled: false, doorSide: 'front', doorSteps: 2,
        windowCount: 3, windowSkew: 0.04, signEnabled: false, lanternEnabled: true,
        plinthEnabled: true, quoinsCount: 8, baseSlabEnabled: true, foliageDensity: 0.9
      }
    },
    witch: {
      label: 'Menara Miring',
      patch: {
        seed: 777,
        width: 2.05, depth: 2.05, height1: 2.1,
        floors: 2, gable1: true, gable2: true, floorTrim: true, upperScale: 0.8, upperHeight: 2.25, upperOffsetX: 0, upperOffsetZ: 0,
        wingEnabled: true, wingSide: 'right', wingWidth: 1.05, wingDepth: 1.2, wingHeight: 1.28,
        leanX: 0.12, leanZ: -0.08, flare: 0.2, bulge: 0.08, wobble: 0.075,
        roofPitch: 1.65, roofOverhang: 0.36, roofSag: 0.18, shingleRows: 5, shingleChaos: 0.62, ridgeProtrude: 0.34,
        chimneyEnabled: true, chimneySide: 'left', chimneyBend: 0.65,
        balconyEnabled: true, doorSide: 'wing', doorSteps: 3,
        windowCount: 4, windowSkew: 0.09, signEnabled: true, lanternEnabled: true,
        plinthEnabled: true, quoinsCount: 12, baseSlabEnabled: true, foliageDensity: 0.85
      }
    },
    shop: {
      label: 'Kedai Sudut',
      patch: {
        seed: 314,
        width: 2.65, depth: 2.15, height1: 1.85,
        floors: 2, gable1: true, gable2: true, floorTrim: true, upperScale: 0.72, upperHeight: 1.55, upperOffsetX: 0, upperOffsetZ: 0,
        wingEnabled: true, wingSide: 'right', wingWidth: 1.45, wingDepth: 1.6, wingHeight: 1.42,
        leanX: -0.05, leanZ: 0.03, flare: 0.11, bulge: 0.06, wobble: 0.045,
        roofPitch: 1.08, roofOverhang: 0.26, roofSag: 0.08, shingleRows: 4, shingleChaos: 0.3, ridgeProtrude: 0.2,
        chimneyEnabled: true, chimneySide: 'back', chimneyBend: 0.35,
        balconyEnabled: true, doorSide: 'wing', doorSteps: 2,
        windowCount: 5, windowSkew: 0.04, signEnabled: true, lanternEnabled: true,
        plinthEnabled: true, quoinsCount: 9, baseSlabEnabled: true, foliageDensity: 0.65
      }
    },
    barn: {
      label: 'Rumah Pedesaan',
      patch: {
        seed: 512,
        width: 3.1, depth: 2.6, height1: 1.9,
        floors: 1, gable1: true, gable2: true, floorTrim: true, upperScale: 0.78, upperHeight: 1.5, upperOffsetX: 0, upperOffsetZ: 0,
        wingEnabled: false, wingSide: 'right', wingWidth: 1.1, wingDepth: 1.3, wingHeight: 1.2,
        leanX: 0.03, leanZ: 0.02, flare: 0.09, bulge: 0.07, wobble: 0.04,
        roofPitch: 1.4, roofOverhang: 0.3, roofSag: 0.12, shingleRows: 5, shingleChaos: 0.32, ridgeProtrude: 0.22,
        chimneyEnabled: true, chimneySide: 'left', chimneyBend: 0.24,
        balconyEnabled: false, doorSide: 'front', doorSteps: 2,
        windowCount: 4, windowSkew: 0.03, signEnabled: false, lanternEnabled: true,
        plinthEnabled: true, quoinsCount: 10, baseSlabEnabled: true, foliageDensity: 0.7
      }
    }
  };

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function mulberry32(seed) {
    var a = (seed | 0) + 0x6d2b79f5;
    return function () {
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      a = (a + 0x6d2b79f5) | 0;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function mergeParams(raw) {
    var p = {};
    var k;
    for (k in DEFAULT_PARAMS) p[k] = DEFAULT_PARAMS[k];
    if (raw) {
      for (k in raw) {
        if (raw[k] !== undefined && raw[k] !== null) p[k] = raw[k];
      }
    }
    return p;
  }

  function colorWithJitter(THREE, hex, lumShift, clayMode) {
    var baseHex = clayMode ? '#cfc3b6' : hex;
    var c = new THREE.Color(baseHex);
    if (lumShift) {
      c.offsetHSL(0, clayMode ? -0.02 : 0, lumShift);
    }
    return c;
  }

  function bakeColor(THREE, geom, hex, lumShift, clayMode, vertJitter) {
    var pos = geom.attributes.position;
    var count = pos.count;
    var colors = new Float32Array(count * 3);
    var c = colorWithJitter(THREE, hex, lumShift, clayMode);
    var minY = Infinity;
    var maxY = -Infinity;
    var i;
    if (vertJitter) {
      for (i = 0; i < count; i++) {
        var y = pos.getY(i);
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    var spanY = Math.max(0.001, maxY - minY);
    var tmp = new THREE.Color();
    for (i = 0; i < count; i++) {
      tmp.copy(c);
      if (vertJitter) {
        var ny = (pos.getY(i) - minY) / spanY;
        tmp.offsetHSL(0, 0, (ny - 0.45) * vertJitter * 0.55);
      }
      colors[i * 3] = clamp(tmp.r, 0, 1);
      colors[i * 3 + 1] = clamp(tmp.g, 0, 1);
      colors[i * 3 + 2] = clamp(tmp.b, 0, 1);
    }
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geom;
  }

  function deformOrganic(geom, opts) {
    var pos = geom.attributes.position;
    var h = opts.height || 2;
    var w = opts.width || 2;
    var d = opts.depth || 2;
    var flare = opts.flare || 0;
    var bulge = opts.bulge || 0;
    var leanX = opts.leanX || 0;
    var leanZ = opts.leanZ || 0;
    var wobble = opts.wobble || 0;
    var seed = opts.seed || 1;
    var yOffset = opts.yCenter || 0;
    var gablePeakPitch = opts.gablePeakPitch || 0;
    var gableRoofHalfW = opts.gableRoofHalfW || 0;
    var gableRoofDepth = opts.gableRoofDepth || 0;
    var gableSag = opts.gableSag || 0;

    var phX = (seed * 1.371) % (Math.PI * 2);
    var phZ = (seed * 2.193) % (Math.PI * 2);
    var phY = (seed * 3.079) % (Math.PI * 2);

    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i);
      var y = pos.getY(i);
      var z = pos.getZ(i);

      var ny = clamp((y - yOffset + h * 0.5) / Math.max(0.001, h), 0, 1);
      var flareCurve = (ny - 0.22) * flare * 1.15;
      var belly = Math.sin(ny * Math.PI) * bulge;
      var breath = wobble > 0 ? Math.sin(ny * Math.PI * 2.1 + phY) * wobble * 0.42 : 0;
      var sx = 1 + flareCurve + belly + breath;
      var sz = 1 + flareCurve + belly - breath * 0.45;

      var nx = x * sx + leanX * ny * h * 0.55;
      var nz = z * sz + leanZ * ny * h * 0.55;
      var dy = 0;

      if (wobble > 0) {
        var groundPin = clamp(ny * 2.1, 0.16, 1);
        var peakDamp = (gablePeakPitch > 0 && ny > 0.99) ? 0.25 : 1;
        var swayX = (Math.sin(ny * Math.PI * 1.55 + phX) - Math.sin(phX) * (1 - ny)) * wobble * 0.85 * groundPin;
        var swayZ = (Math.sin(ny * Math.PI * 1.35 + phZ) - Math.sin(phZ) * (1 - ny)) * wobble * 0.85 * groundPin;
        var nxNorm = x / Math.max(0.05, w * 0.5);
        var nzNorm = z / Math.max(0.05, d * 0.5);
        nx += swayX;
        nz += swayZ;
        dy += (Math.sin(nxNorm * 1.3 + phX) * 0.42 + Math.cos(nzNorm * 1.3 + phZ) * 0.42) * wobble * 0.3 * groundPin * peakDamp;
      }

      if (gablePeakPitch > 0 && ny > 0.999) {
        var relX = x * sx;
        var relZ = z * sz;
        var halfSpan = Math.max(0.05, gableRoofHalfW || w * 0.5 + 0.25);
        var rDepth = Math.max(0.1, gableRoofDepth || d + 0.5);
        var absT = clamp(Math.abs(relX) / halfSpan, 0, 1);
        var uZ = clamp((relZ + rDepth * 0.5) / rDepth, 0, 1);
        var centerSag = Math.sin(uZ * Math.PI) * gableSag;
        var eaveCurl = Math.pow(absT, 2.2) * 0.06;
        dy += (1 - absT) * gablePeakPitch - centerSag * (1 - absT * 0.55) + eaveCurl - 0.11;
      }

      pos.setXYZ(i, nx, y + dy, nz);
    }
    pos.needsUpdate = true;
    var flat = geom.index ? geom.toNonIndexed() : geom;
    flat.computeVertexNormals();
    return flat;
  }

  function buildStylizedWall(THREE, opts) {
    var w = opts.width || 2;
    var h = opts.height || 2;
    var d = opts.depth || 2;
    var flare = opts.flare || 0;
    var bulge = opts.bulge || 0;
    var leanX = opts.leanX || 0;
    var leanZ = opts.leanZ || 0;
    var wobble = opts.wobble || 0;
    var seed = opts.seed || 1;
    var gablePeakPitch = opts.gablePeakPitch || 0;
    var gableRoofHalfW = opts.gableRoofHalfW || 0;
    var gableRoofDepth = opts.gableRoofDepth || 0;
    var gableSag = opts.gableSag || 0;

    var hw = w * 0.5;
    var hd = d * 0.5;
    var segY = 4;
    var phX = (seed * 1.371) % (Math.PI * 2);
    var phZ = (seed * 2.193) % (Math.PI * 2);
    var phY = (seed * 3.079) % (Math.PI * 2);

    function transformPt(x, y, z, nyOverride) {
      var ny = nyOverride !== undefined ? nyOverride : clamp((y + h * 0.5) / Math.max(0.001, h), 0, 1);
      var flareCurve = (ny - 0.22) * flare * 1.15;
      var belly = Math.sin(ny * Math.PI) * bulge;
      var breath = wobble > 0 ? Math.sin(ny * Math.PI * 2.1 + phY) * wobble * 0.42 : 0;
      var sx = 1 + flareCurve + belly + breath;
      var sz = 1 + flareCurve + belly - breath * 0.45;
      var nx = x * sx + leanX * ny * h * 0.55;
      var nz = z * sz + leanZ * ny * h * 0.55;
      var dy = 0;

      if (wobble > 0) {
        var groundPin = clamp(ny * 2.1, 0.16, 1);
        var peakDamp = (gablePeakPitch > 0 && ny >= 0.999) ? 0.25 : 1;
        var swayX = (Math.sin(ny * Math.PI * 1.55 + phX) - Math.sin(phX) * (1 - ny)) * wobble * 0.85 * groundPin;
        var swayZ = (Math.sin(ny * Math.PI * 1.35 + phZ) - Math.sin(phZ) * (1 - ny)) * wobble * 0.85 * groundPin;
        var nxNorm = x / Math.max(0.05, hw);
        var nzNorm = z / Math.max(0.05, hd);
        nx += swayX;
        nz += swayZ;
        dy += (Math.sin(nxNorm * 1.3 + phX) * 0.42 + Math.cos(nzNorm * 1.3 + phZ) * 0.42) * wobble * 0.3 * groundPin * peakDamp;
      }

      if (gablePeakPitch > 0 && ny >= 0.999) {
        var relX = x * sx;
        var relZ = z * sz;
        var halfSpan = Math.max(0.05, gableRoofHalfW || hw + 0.25);
        var rDepth = Math.max(0.1, gableRoofDepth || d + 0.5);
        var absT = clamp(Math.abs(relX) / halfSpan, 0, 1);
        var uZ = clamp((relZ + rDepth * 0.5) / rDepth, 0, 1);
        var centerSag = Math.sin(uZ * Math.PI) * gableSag;
        var eaveCurl = Math.pow(absT, 2.2) * 0.06;
        dy += (1 - absT) * gablePeakPitch - centerSag * (1 - absT * 0.55) + eaveCurl - 0.11;
      }

      return [nx, y + dy, nz];
    }

    var positions = [];
    var indices = [];
    var iy, ny, y, c, pt, r0, r1, iz, k;

    if (gablePeakPitch <= 0) {
      var corners = [
        [-hw, -hd],
        [hw, -hd],
        [hw, hd],
        [-hw, hd]
      ];
      for (iy = 0; iy <= segY; iy++) {
        ny = iy / segY;
        y = -h * 0.5 + ny * h;
        for (c = 0; c < 4; c++) {
          pt = transformPt(corners[c][0], y, corners[c][1], ny);
          positions.push(pt[0], pt[1], pt[2]);
        }
      }
      for (iy = 0; iy < segY; iy++) {
        r0 = iy * 4;
        r1 = (iy + 1) * 4;
        indices.push(r0 + 3, r0 + 2, r1 + 2, r0 + 3, r1 + 2, r1 + 3);
        indices.push(r0 + 2, r0 + 1, r1 + 1, r0 + 2, r1 + 1, r1 + 2);
        indices.push(r0 + 1, r0 + 0, r1 + 0, r0 + 1, r1 + 0, r1 + 1);
        indices.push(r0 + 0, r0 + 3, r1 + 3, r0 + 0, r1 + 3, r1 + 0);
      }
      var top = segY * 4;
      indices.push(3, 0, 1, 3, 1, 2);
      indices.push(top + 0, top + 3, top + 2, top + 0, top + 2, top + 1);
    } else {
      var segZ = 4;
      var ringCoords = [
        [-hw, -hd, false],
        [0, -hd, true],
        [hw, -hd, false]
      ];
      for (iz = 1; iz < segZ; iz++) {
        ringCoords.push([hw, -hd + (iz / segZ) * d, false]);
      }
      ringCoords.push([hw, hd, false], [0, hd, true], [-hw, hd, false]);
      for (iz = segZ - 1; iz >= 1; iz--) {
        ringCoords.push([-hw, -hd + (iz / segZ) * d, false]);
      }
      var ringN = ringCoords.length;

      for (iy = 0; iy <= segY; iy++) {
        ny = iy / segY;
        y = -h * 0.5 + ny * h;
        var isTopEave = iy === segY;
        for (k = 0; k < ringN; k++) {
          pt = transformPt(ringCoords[k][0], y, ringCoords[k][1], (isTopEave && ringCoords[k][2]) ? 0.995 : ny);
          positions.push(pt[0], pt[1], pt[2]);
        }
      }

      for (iy = 0; iy < segY; iy++) {
        r0 = iy * ringN;
        r1 = (iy + 1) * ringN;
        for (k = 0; k < ringN; k++) {
          var kn = (k + 1) % ringN;
          if (k === 1 || k === 6) {
            indices.push(r0 + kn, r0 + k, r1 + kn, r0 + k, r1 + k, r1 + kn);
          } else {
            indices.push(r0 + kn, r0 + k, r1 + k, r0 + kn, r1 + k, r1 + kn);
          }
        }
      }

      var ridgeStart = positions.length / 3;
      for (iz = 0; iz <= segZ; iz++) {
        var rz = -hd + (iz / segZ) * d;
        pt = transformPt(0, h * 0.5, rz, 1.0);
        positions.push(pt[0], pt[1], pt[2]);
      }

      var topRing = segY * ringN;
      var leftTopIndices = [0, 11, 10, 9, 8];
      var rightTopIndices = [2, 3, 4, 5, 6];
      for (iz = 0; iz < segZ; iz++) {
        var l0 = topRing + leftTopIndices[iz];
        var l1 = topRing + leftTopIndices[iz + 1];
        var p0 = ridgeStart + iz;
        var p1 = ridgeStart + iz + 1;
        indices.push(l0, l1, p0, p0, l1, p1);

        var rr0 = topRing + rightTopIndices[iz];
        var rr1 = topRing + rightTopIndices[iz + 1];
        indices.push(p0, rr1, rr0, p0, p1, rr1);
      }

      indices.push(topRing + 2, topRing + 1, ridgeStart);
      indices.push(topRing + 1, topRing + 0, ridgeStart);
      indices.push(topRing + 8, topRing + 7, ridgeStart + segZ);
      indices.push(topRing + 7, topRing + 6, ridgeStart + segZ);

      var botCenterIdx = positions.length / 3;
      var botCenter = transformPt(0, -h * 0.5, 0, 0);
      positions.push(botCenter[0], botCenter[1], botCenter[2]);
      for (k = 0; k < ringN; k++) {
        indices.push(botCenterIdx, k, (k + 1) % ringN);
      }
    }

    var geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);
    var flat = geom.toNonIndexed();
    flat.computeVertexNormals();
    return flat;
  }

  function buildGableRoofCore(THREE, width, depth, pitch, eaveDrop, sag, wobble, seed, openGableBottom) {
    openGableBottom = !!openGableBottom;
    var hw = width * 0.5;
    var hd = depth * 0.5;
    var segZ = 4;
    var segSlope = 2;
    var positions = [];
    var indices = [];
    var phX = (seed * 1.43) % (Math.PI * 2);
    var phY = (seed * 2.31) % (Math.PI * 2);

    function sampleCross(t, uZ) {
      var z = -hd + uZ * depth;
      var flareOut = 1 + Math.sin(uZ * Math.PI) * 0.04;
      var x = t * hw * flareOut;
      var absT = Math.abs(t);
      var ridgeProfile = 1 - absT;
      var centerSag = Math.sin(uZ * Math.PI) * sag;
      var eaveCurl = Math.pow(absT, 2.2) * 0.06;
      var y = ridgeProfile * pitch - centerSag * (1 - absT * 0.55) + eaveCurl - eaveDrop;
      if (wobble > 0) {
        x += Math.sin(uZ * Math.PI * 1.4 + phX) * wobble * 0.55;
        y += Math.sin(uZ * Math.PI * 1.8 + phY) * wobble * 0.35 * (0.4 + 0.6 * absT);
      }
      return [x, y, z];
    }

    var thick = 0.14;
    var cols = segSlope * 2 + 1;
    var rows = segZ + 1;
    var topStart = 0;
    var iz, ic, t, uZ, pt;

    for (iz = 0; iz < rows; iz++) {
      uZ = iz / segZ;
      for (ic = 0; ic < cols; ic++) {
        t = (ic / (cols - 1)) * 2 - 1;
        pt = sampleCross(t, uZ);
        positions.push(pt[0], pt[1], pt[2]);
      }
    }
    var botStart = positions.length / 3;
    for (iz = 0; iz < rows; iz++) {
      uZ = iz / segZ;
      for (ic = 0; ic < cols; ic++) {
        t = (ic / (cols - 1)) * 2 - 1;
        pt = sampleCross(t, uZ);
        positions.push(pt[0] * 0.985, pt[1] - thick, pt[2]);
      }
    }

    for (iz = 0; iz < segZ; iz++) {
      for (ic = 0; ic < cols - 1; ic++) {
        var a = topStart + iz * cols + ic;
        var b = a + 1;
        var c = a + cols;
        var d = c + 1;
        var a2 = botStart + iz * cols + ic;
        var b2 = a2 + 1;
        var c2 = a2 + cols;
        var d2 = c2 + 1;
        if (ic < segSlope) {
          indices.push(a, c, b, b, c, d);
          indices.push(a2, b2, c2, b2, d2, c2);
        } else {
          indices.push(a, c, d, a, d, b);
          indices.push(a2, b2, d2, a2, d2, c2);
        }
      }
    }
    // Side eaves caps (ic=0 and ic=cols-1)
    for (iz = 0; iz < segZ; iz++) {
      var lt0 = topStart + iz * cols;
      var lt1 = lt0 + cols;
      var lb0 = botStart + iz * cols;
      var lb1 = lb0 + cols;
      indices.push(lt0, lb0, lt1, lt1, lb0, lb1);

      var rt0 = topStart + iz * cols + (cols - 1);
      var rt1 = rt0 + cols;
      var rb0 = botStart + iz * cols + (cols - 1);
      var rb1 = rb0 + cols;
      indices.push(rt0, rt1, rb0, rt1, rb1, rb0);
    }
    // Front & Back gable faces (solid triangular fill + fascia edge)
    // Add center-bottom apex helpers for front (z=-hd) & back (z=+hd)
    var frontBaseIdx = positions.length / 3;
    var fMid = sampleCross(0, 0);
    positions.push(0, -eaveDrop - thick, fMid[2]);
    var backBaseIdx = positions.length / 3;
    var bMid = sampleCross(0, 1);
    positions.push(0, -eaveDrop - thick, bMid[2]);

    for (ic = 0; ic < cols - 1; ic++) {
      // Back (+Z, iz = segZ)
      var bt0 = topStart + segZ * cols + ic;
      var bt1 = bt0 + 1;
      var bb0 = botStart + segZ * cols + ic;
      var bb1 = bb0 + 1;
      indices.push(bt0, bb0, bt1, bt1, bb0, bb1);
      if (!openGableBottom) {
        indices.push(bb0, backBaseIdx, bb1);
      }

      // Front (-Z, iz = 0)
      var ft0 = topStart + ic;
      var ft1 = ft0 + 1;
      var fb0 = botStart + ic;
      var fb1 = fb0 + 1;
      indices.push(ft0, ft1, fb0, ft1, fb1, fb0);
      if (!openGableBottom) {
        indices.push(fb0, fb1, frontBaseIdx);
      }
    }

    var geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);
    var flat = geom.toNonIndexed();
    flat.computeVertexNormals();
    return flat;
  }

  /**
   * Builds a multi-part pitched roof group: solid gable core, chunky ridge beam with protruding caps,
   * and staggered non-stiff 3D shingle tiles on both slopes.
   */
  function createPitchedRoof(THREE, opts) {
    var group = new THREE.Group();
    var w = opts.width;
    var d = opts.depth;
    var pitch = opts.pitch;
    var sag = opts.sag || 0;
    var wobble = opts.wobble || 0;
    var seed = opts.seed || 1;
    var rows = clamp(Math.round(opts.shingleRows || 4), 2, 7);
    var chaos = opts.shingleChaos !== undefined ? opts.shingleChaos : 0.4;
    var ridgeProtrude = opts.ridgeProtrude !== undefined ? opts.ridgeProtrude : 0.24;
    var backRidgeProtrude = opts.backRidgeProtrude !== undefined ? opts.backRidgeProtrude : ridgeProtrude;
    var hideBackCap = !!opts.hideBackCap;
    var clay = opts.clayMode;
    var openGableBottom = !!opts.openGableBottom;
    var rng = mulberry32(seed + 55);

    var coreGeom = buildGableRoofCore(THREE, w, d, pitch, 0.02, sag, wobble * 0.8, seed, openGableBottom);
    bakeColor(THREE, coreGeom, opts.colorRoof, -0.05, clay, 0.04);
    var mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: clay ? 0.84 : 0.78,
      metalness: 0.04,
      flatShading: true
    });
    var coreMesh = new THREE.Mesh(coreGeom, mat);
    coreMesh.castShadow = true;
    coreMesh.receiveShadow = true;
    group.add(coreMesh);

    var ridgeLen = d + ridgeProtrude + backRidgeProtrude;
    var ridgeZOffset = (ridgeProtrude - backRidgeProtrude) * 0.5;
    var ridgeGeom = new THREE.BoxGeometry(0.19, 0.22, ridgeLen, 1, 1, 4);
    var rPos = ridgeGeom.attributes.position;
    var rPh = (seed * 1.71) % (Math.PI * 2);
    for (var i = 0; i < rPos.count; i++) {
      var rx = rPos.getX(i);
      var ry = rPos.getY(i);
      var rz = rPos.getZ(i);
      var worldZ = rz + ridgeZOffset;
      var uZ = clamp((worldZ + d * 0.5) / Math.max(0.1, d), 0, 1);
      var endFlare = Math.pow(Math.abs(rz) / Math.max(0.1, ridgeLen * 0.5), 2.5);
      var sagY = -Math.sin(uZ * Math.PI) * sag * 0.95 + endFlare * 0.09;
      var waveX = wobble > 0 ? Math.sin(uZ * Math.PI * 1.5 + rPh) * wobble * 0.35 : 0;
      rPos.setXYZ(
        i,
        rx * (1 + endFlare * 0.32) + waveX,
        ry * (1 + endFlare * 0.45) + sagY,
        rz
      );
    }
    rPos.needsUpdate = true;
    var ridgeFlat = ridgeGeom.toNonIndexed();
    ridgeFlat.computeVertexNormals();
    bakeColor(THREE, ridgeFlat, opts.colorTimber, clay ? 0.03 : 0.02, clay, 0.03);
    var ridgeMesh = new THREE.Mesh(ridgeFlat, mat);
    ridgeMesh.position.set(0, pitch + 0.04, ridgeZOffset);
    ridgeMesh.castShadow = true;
    ridgeMesh.receiveShadow = true;
    group.add(ridgeMesh);

    [-1, 1].forEach(function (dirZ) {
      if (dirZ === -1 && hideBackCap) return;
      var capG = new THREE.BoxGeometry(0.28, 0.26, 0.16, 1, 1, 1);
      capG = deformOrganic(capG, {
        width: 0.28, height: 0.26, depth: 0.16,
        flare: 0.35, bulge: 0.05, wobble: 0.012, seed: seed + (dirZ > 0 ? 401 : 409)
      });
      bakeColor(THREE, capG, opts.colorRoof, 0.04, clay, 0.025);
      var cap = new THREE.Mesh(capG, mat);
      cap.position.set(0, pitch + 0.09, ridgeZOffset + dirZ * (ridgeLen * 0.5 - 0.04));
      cap.rotation.x = dirZ * -0.18;
      cap.castShadow = true;
      cap.receiveShadow = true;
      group.add(cap);
    });

    var slopeLen = Math.hypot(w * 0.5, pitch);
    var slopeAngle = Math.atan2(pitch, w * 0.5);
    var tileDepthBase = (d - 0.04) / Math.max(3, Math.round(d * 2.1));
    var numCols = Math.max(3, Math.round(d / tileDepthBase));
    var rowStep = (slopeLen * 0.94) / rows;

    [-1, 1].forEach(function (sideSign) {
      for (var r = 0; r < rows; r++) {
        var frac = (r + 0.45) / rows;
        var xBase = sideSign * (w * 0.5) * frac;
        var yBase = pitch * (1 - frac);
        var zCursor = -d * 0.5 - 0.02;
        var stagger = (r % 2) * 0.11;
        zCursor += stagger * (rng() > 0.5 ? 0.5 : 0.1);

        var colIdx = 0;
        while (zCursor < d * 0.5 - 0.08 && colIdx < numCols + 2) {
          colIdx++;
          var tileZ = tileDepthBase * (0.72 + rng() * 0.58);
          if (zCursor + tileZ > d * 0.5 + 0.05) tileZ = d * 0.5 + 0.04 - zCursor;
          if (tileZ < 0.14) break;

          if (r === rows - 1 && chaos > 0.25 && rng() < chaos * 0.16) {
            zCursor += tileZ * 0.85;
            continue;
          }

          var tileW = rowStep * (1.06 + rng() * 0.22);
          var tileThick = 0.065 + rng() * 0.045 * (0.4 + chaos);
          var sg = new THREE.BoxGeometry(tileW, tileThick, tileZ * 0.94, 1, 1, 1);
          var sp = sg.attributes.position;
          for (var k = 0; k < sp.count; k++) {
            var sx = sp.getX(k);
            var sy = sp.getY(k);
            var sz = sp.getZ(k);
            sp.setXYZ(
              k,
              sx,
              sy + (sx * sideSign > 0 ? 0.015 : 0),
              sz * (sy > 0 ? 0.92 : 1.0)
            );
          }
          sp.needsUpdate = true;
          var sFlat = sg.toNonIndexed();
          sFlat.computeVertexNormals();
          var shade = (rng() - 0.5) * 0.1;
          bakeColor(THREE, sFlat, opts.colorRoof, shade, clay, 0.02);

          var shingle = new THREE.Mesh(sFlat, mat);
          var zCenter = zCursor + tileZ * 0.5;
          var uZ = clamp((zCenter + d * 0.5) / Math.max(0.1, d), 0, 1);
          var sagOffset = -Math.sin(uZ * Math.PI) * sag * (1 - frac * 0.55);

          shingle.position.set(
            xBase + sideSign * 0.02,
            yBase + sagOffset + 0.04 + (rows - r) * 0.008,
            zCenter
          );
          var curl = frac * 0.09;
          shingle.rotation.z = -sideSign * (slopeAngle - curl - (rng() - 0.35) * 0.12 * (0.35 + chaos));
          shingle.rotation.y = (rng() - 0.5) * 0.14 * chaos;
          shingle.rotation.x = (rng() - 0.5) * 0.11 * chaos;
          shingle.castShadow = true;
          shingle.receiveShadow = true;
          group.add(shingle);

          zCursor += tileZ * 0.98;
        }
      }
    });

    return group;
  }

  function createShedRoof(THREE, opts) {
    var group = new THREE.Group();
    var w = opts.width;
    var d = opts.depth;
    var drop = opts.drop || 0.42;
    var sag = opts.sag || 0.06;
    var seed = opts.seed || 77;
    var clay = opts.clayMode;
    var chaos = opts.shingleChaos !== undefined ? opts.shingleChaos : 0.4;
    var sideSign = opts.slopeDir || 1;
    var rng = mulberry32(seed + 19);

    var mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: clay ? 0.84 : 0.78,
      metalness: 0.04,
      flatShading: true
    });

    var slab = new THREE.BoxGeometry(w, 0.15, d, 1, 1, 4);
    var sp = slab.attributes.position;
    for (var i = 0; i < sp.count; i++) {
      var x = sp.getX(i);
      var y = sp.getY(i);
      var z = sp.getZ(i);
      var uX = (x / Math.max(0.1, w)) * sideSign + 0.5;
      var uZ = z / Math.max(0.1, d) + 0.5;
      var slopeY = (0.5 - uX) * drop - Math.sin(uZ * Math.PI) * sag * 0.6;
      sp.setXYZ(i, x, y + slopeY, z);
    }
    sp.needsUpdate = true;
    var slabFlat = slab.toNonIndexed();
    slabFlat.computeVertexNormals();
    bakeColor(THREE, slabFlat, opts.colorRoof, -0.05, clay, 0.03);
    var mesh = new THREE.Mesh(slabFlat, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // 2 rows of overlapping chunky shingles on the shed roof (following sag curve)
    var slopeAngle = Math.atan2(drop, w);
    var rows = 2;
    var cols = Math.max(3, Math.round(d / 0.38));
    for (var r = 0; r < rows; r++) {
      var fx = -0.22 + r * 0.48;
      for (var c = 0; c < cols; c++) {
        var fz = -0.5 + (c + 0.5) / cols;
        var zCenter = fz * d * 0.94;
        var uZ = clamp(zCenter / Math.max(0.1, d) + 0.5, 0, 1);
        var sagOffset = -Math.sin(uZ * Math.PI) * sag * 0.6;
        var sagTiltX = Math.atan(Math.cos(uZ * Math.PI) * (Math.PI / Math.max(0.2, d)) * sag * 0.6);

        var tw = (w / rows) * (0.98 + rng() * 0.15);
        var td = (d / cols) * (0.88 + rng() * 0.18);
        var sg = new THREE.BoxGeometry(tw, 0.075, td, 1, 1, 1).toNonIndexed();
        sg.computeVertexNormals();
        bakeColor(THREE, sg, opts.colorRoof, (rng() - 0.5) * 0.1, clay, 0.03);
        var sh = new THREE.Mesh(sg, mat);
        var sx = fx * w * sideSign;
        var sy = (0.5 - (fx + 0.5)) * drop + sagOffset + 0.088;
        sh.position.set(sx, sy, zCenter);
        sh.rotation.z = -sideSign * (slopeAngle - (rng() - 0.3) * 0.1 * (0.4 + chaos));
        sh.rotation.y = (rng() - 0.5) * 0.12 * chaos;
        sh.rotation.x = sagTiltX + (rng() - 0.5) * 0.08 * chaos;
        sh.castShadow = true;
        sh.receiveShadow = true;
        group.add(sh);
      }
    }

    return group;
  }

  /**
   * Builds a recessed, thick-timber-framed stylized window with optional skew and crossbars.
   */
  function createWindow(THREE, opts) {
    var g = new THREE.Group();
    var w = opts.width || 0.52;
    var h = opts.height || 0.62;
    var skew = opts.skew || 0;
    var clay = opts.clayMode;
    var seed = opts.seed || 5;

    var frameMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: clay ? 0.85 : 0.78,
      metalness: 0.04,
      flatShading: true
    });
    var paneMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: clay ? 0.88 : 0.35,
      metalness: 0.05,
      emissive: clay ? new THREE.Color(0x000000) : new THREE.Color(opts.colorWindow || '#ffbe5c'),
      emissiveIntensity: clay ? 0 : 0.35,
      flatShading: true
    });

    // Dark/glowing recessed backing pane (deepened to anchor cleanly into deformed walls)
    var paneG = new THREE.BoxGeometry(w * 0.78, h * 0.8, 0.16).toNonIndexed();
    paneG.computeVertexNormals();
    bakeColor(THREE, paneG, clay ? '#9e9285' : opts.colorWindow, clay ? -0.14 : 0, clay, 0.02);
    var pane = new THREE.Mesh(paneG, paneMat);
    pane.position.z = -0.04;
    pane.receiveShadow = true;
    g.add(pane);

    function addBar(bw, bh, bd, px, py, pz, rz, colorHex, lum) {
      var bg = new THREE.BoxGeometry(bw, bh, bd, 1, 1, 1);
      bg = deformOrganic(bg, {
        width: bw, height: bh, depth: bd,
        flare: 0.06, bulge: 0.02, wobble: 0.008, seed: seed + Math.round((px + py) * 50)
      });
      bakeColor(THREE, bg, colorHex, lum, clay, 0.02);
      var m = new THREE.Mesh(bg, frameMat);
      m.position.set(px, py, pz);
      m.rotation.z = rz;
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }

    var timber = opts.colorTimber;
    var t = 0.1;
    addBar(t, h + 0.04, 0.22, -w * 0.42, 0, -0.01, skew * 0.4, timber, 0.02);
    addBar(t, h + 0.04, 0.22, w * 0.42, 0, -0.01, -skew * 0.35, timber, -0.02);
    addBar(w + 0.16, 0.12, 0.24, 0, h * 0.47, 0.01, skew * 0.65, timber, 0.04);
    addBar(w + 0.2, 0.12, 0.26, 0, -h * 0.47, 0.02, -skew * 0.4, timber, 0.03);
    addBar(w * 0.72, 0.065, 0.12, 0, 0.02, 0.02, skew * 0.3, timber, -0.03);
    if (opts.verticalBar) {
      addBar(0.06, h * 0.72, 0.12, 0, 0, 0.02, -skew * 0.2, timber, -0.02);
    }

    return g;
  }

  function createDoorAssembly(THREE, opts) {
    var g = new THREE.Group();
    var w = opts.width || 0.72;
    var h = opts.height || 1.05;
    var steps = clamp(Math.round(opts.steps || 3), 0, 4);
    var clay = opts.clayMode;
    var seed = opts.seed || 21;

    var mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: clay ? 0.85 : 0.78,
      metalness: 0.04,
      flatShading: true
    });

    var frameGroup = new THREE.Group();
    frameGroup.name = 'doorFrame';
    g.add(frameGroup);

    for (var p = -1; p <= 1; p++) {
      var pw = w * 0.26;
      var pg = new THREE.BoxGeometry(pw, h * 0.88, 0.16, 1, 1, 1);
      pg = deformOrganic(pg, { width: pw, height: h * 0.88, depth: 0.16, wobble: 0.008, seed: seed + p * 7 });
      bakeColor(THREE, pg, opts.colorTimber, -0.08 + p * 0.025, clay, 0.02);
      var pm = new THREE.Mesh(pg, mat);
      pm.position.set(p * (pw + 0.012), h * 0.46, -0.03);
      pm.castShadow = true;
      pm.receiveShadow = true;
      frameGroup.add(pm);
    }

    [-1, 1].forEach(function (s) {
      var jg = new THREE.BoxGeometry(0.13, h * 0.96, 0.24, 1, 2, 1);
      jg = deformOrganic(jg, { width: 0.13, height: h * 0.96, depth: 0.24, flare: 0.08, wobble: 0.01, seed: seed + s * 13 });
      bakeColor(THREE, jg, opts.colorTimber, 0.03, clay, 0.02);
      var jm = new THREE.Mesh(jg, mat);
      jm.position.set(s * (w * 0.45), h * 0.48, 0.0);
      jm.rotation.z = s * -0.025;
      jm.castShadow = true;
      jm.receiveShadow = true;
      frameGroup.add(jm);
    });

    var lg = new THREE.BoxGeometry(w + 0.22, 0.16, 0.26, 1, 1, 1);
    lg = deformOrganic(lg, { width: w + 0.22, height: 0.16, depth: 0.26, flare: 0.1, wobble: 0.01, seed: seed + 99 });
    bakeColor(THREE, lg, opts.colorTimber, 0.06, clay, 0.02);
    var lm = new THREE.Mesh(lg, mat);
    lm.position.set(0, h * 0.95, 0.02);
    lm.rotation.z = 0.035;
    lm.castShadow = true;
    lm.receiveShadow = true;
    frameGroup.add(lm);
    g.userData.frameGroup = frameGroup;

    var rng = mulberry32(seed + 44);
    for (var sIdx = 0; sIdx < steps; sIdx++) {
      var frac = (sIdx + 1) / steps;
      var sw = w * (0.98 + frac * 0.3);
      var sd = 0.28 + frac * 0.26;
      var sh = 0.12;
      var stG = new THREE.BoxGeometry(sw, sh, sd, 1, 1, 1);
      stG = deformOrganic(stG, { width: sw, height: sh, depth: sd, flare: 0.04, wobble: 0.01, seed: seed + sIdx * 17 });
      bakeColor(THREE, stG, opts.colorStone, (rng() - 0.5) * 0.07, clay, 0.02);
      var stM = new THREE.Mesh(stG, mat);
      stM.position.set((rng() - 0.5) * 0.03, (steps - 1 - sIdx) * 0.095 + sh * 0.45, 0.1 + sIdx * 0.17);
      stM.rotation.y = (rng() - 0.5) * 0.05;
      stM.castShadow = true;
      stM.receiveShadow = true;
      g.add(stM);
    }

    return g;
  }

  function createBentChimney(THREE, opts) {
    var g = new THREE.Group();
    var bend = clamp(opts.bend !== undefined ? Number(opts.bend) : 0.45, 0, 1.2);
    var outReach = clamp(opts.outReach !== undefined ? Number(opts.outReach) : 0.5, 0.34, 1.55);
    var eaveClearY = clamp(opts.eaveClearY !== undefined ? Number(opts.eaveClearY) : 0.45, 0.22, 1.65);
    var sc = clamp(opts.scale !== undefined ? Number(opts.scale) : 1, 0.55, 1.75);
    var elbowY = Math.max(0.14 * sc, eaveClearY * 0.48 - 0.02);
    var rawTopRiseY = Math.max(eaveClearY + 0.72 * sc, opts.topRiseY !== undefined ? Number(opts.topRiseY) : 1.25);
    var midY = Math.max(elbowY + 0.28 * sc, eaveClearY + (rawTopRiseY - eaveClearY) * 0.48);
    var topRiseY = Math.max(midY + 0.28 * sc, rawTopRiseY);
    var clay = opts.clayMode;
    var seed = opts.seed || 33;
    var mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: clay ? 0.85 : 0.82,
      metalness: 0.04,
      flatShading: true
    });

    var zSway1 = Math.sin(seed * 1.13) * 0.018 * sc;
    var zSway2 = Math.sin(seed * 2.27) * 0.024 * sc;
    var p0 = { x: -0.1, y: 0 };
    var p1 = { x: outReach * 0.96, y: elbowY };
    var p2 = { x: outReach * (1.06 + bend * 0.22), y: midY };
    var p3 = { x: outReach * (1.03 + bend * 0.1), y: topRiseY };

    function norm2(x, y) {
      var l = Math.sqrt(x * x + y * y) || 1;
      return [x / l, y / l];
    }
    var d0 = norm2(p1.x - p0.x, p1.y - p0.y);
    var d1 = norm2(p2.x - p1.x, p2.y - p1.y);
    var d2 = norm2(p3.x - p2.x, p3.y - p2.y);

    var t1 = norm2(d0[0] + d1[0], d0[1] + d1[1]);
    var m1 = 1 / Math.max(0.58, t1[0] * d0[0] + t1[1] * d0[1]);
    var t2 = norm2(d1[0] + d2[0], d1[1] + d2[1]);
    var m2 = 1 / Math.max(0.58, t2[0] * d1[0] + t2[1] * d1[1]);

    var tiltAngle = -0.04 * bend;
    var tCrown = [Math.sin(tiltAngle), Math.cos(tiltAngle)];
    var tNeck = norm2(d2[0] + tCrown[0], d2[1] + tCrown[1]);
    var m3 = 1 / Math.max(0.65, tNeck[0] * d2[0] + tNeck[1] * d2[1]);

    var sockDist = Math.min(0.14 * sc, Math.sqrt((p1.x - p0.x) * (p1.x - p0.x) + (p1.y - p0.y) * (p1.y - p0.y)) * 0.35);
    var sockX = p0.x + d0[0] * (0.1 + sockDist);
    var sockY = p0.y + d0[1] * (0.1 + sockDist);

    var collarH = 0.13 * sc;
    var capH = 0.4 * sc;
    var flueDepth = 0.08 * sc;

    var rings = [
      { cx: p0.x, cy: p0.y, cz: 0, rx: 0.168 * sc, rz: 0.168 * sc, tx: d0[0], ty: d0[1] },
      { cx: sockX, cy: sockY, cz: 0, rx: 0.18 * sc, rz: 0.18 * sc, tx: d0[0], ty: d0[1] },
      { cx: sockX, cy: sockY, cz: 0, rx: 0.142 * sc, rz: 0.142 * sc, tx: d0[0], ty: d0[1] },
      { cx: p1.x, cy: p1.y, cz: zSway1, rx: 0.145 * sc * m1, rz: 0.145 * sc, tx: t1[0], ty: t1[1] },
      { cx: p2.x, cy: p2.y, cz: zSway2, rx: 0.138 * sc * m2, rz: 0.138 * sc, tx: t2[0], ty: t2[1] },
      { cx: p3.x, cy: p3.y, cz: zSway1 * 0.5, rx: 0.155 * sc * m3, rz: 0.155 * sc, tx: tCrown[0], ty: tCrown[1] },
      { cx: p3.x, cy: p3.y, cz: zSway1 * 0.5, rx: 0.21 * sc, rz: 0.21 * sc, tx: tCrown[0], ty: tCrown[1] },
      { cx: p3.x + tCrown[0] * collarH, cy: p3.y + tCrown[1] * collarH, cz: zSway1 * 0.5, rx: 0.225 * sc, rz: 0.225 * sc, tx: tCrown[0], ty: tCrown[1] },
      { cx: p3.x + tCrown[0] * collarH, cy: p3.y + tCrown[1] * collarH, cz: zSway1 * 0.5, rx: 0.195 * sc, rz: 0.195 * sc, tx: tCrown[0], ty: tCrown[1] },
      { cx: p3.x + tCrown[0] * capH, cy: p3.y + tCrown[1] * capH, cz: zSway1 * 0.5, rx: 0.305 * sc, rz: 0.305 * sc, tx: tCrown[0], ty: tCrown[1] },
      { cx: p3.x + tCrown[0] * capH, cy: p3.y + tCrown[1] * capH, cz: zSway1 * 0.5, rx: 0.205 * sc, rz: 0.205 * sc, tx: tCrown[0], ty: tCrown[1], dark: true },
      { cx: p3.x + tCrown[0] * (capH - flueDepth), cy: p3.y + tCrown[1] * (capH - flueDepth), cz: zSway1 * 0.5, rx: 0.18 * sc, rz: 0.18 * sc, tx: tCrown[0], ty: tCrown[1], dark: true }
    ];

    var positions = [];
    var indices = [];
    var vertDarkFlag = [];
    var ri, ci;

    for (ri = 0; ri < rings.length; ri++) {
      var r = rings[ri];
      var nx = r.ty;
      var ny = -r.tx;
      var cPts = [
        [r.cx - r.rx * nx, r.cy - r.rx * ny, r.cz - r.rz],
        [r.cx + r.rx * nx, r.cy + r.rx * ny, r.cz - r.rz],
        [r.cx + r.rx * nx, r.cy + r.rx * ny, r.cz + r.rz],
        [r.cx - r.rx * nx, r.cy - r.rx * ny, r.cz + r.rz]
      ];
      for (ci = 0; ci < 4; ci++) {
        positions.push(cPts[ci][0], cPts[ci][1], cPts[ci][2]);
        vertDarkFlag.push(!!r.dark);
      }
    }

    for (ri = 0; ri < rings.length - 1; ri++) {
      var i0 = ri * 4;
      var j0 = (ri + 1) * 4;
      indices.push(i0 + 3, i0 + 2, j0 + 2, i0 + 3, j0 + 2, j0 + 3);
      indices.push(i0 + 2, i0 + 1, j0 + 1, i0 + 2, j0 + 1, j0 + 2);
      indices.push(i0 + 1, i0 + 0, j0 + 0, i0 + 1, j0 + 0, j0 + 1);
      indices.push(i0 + 0, i0 + 3, j0 + 3, i0 + 0, j0 + 3, j0 + 0);
    }
    indices.push(3, 0, 1, 3, 1, 2);
    var last = (rings.length - 1) * 4;
    indices.push(last + 0, last + 3, last + 2, last + 0, last + 2, last + 1);

    var indexed = new THREE.BufferGeometry();
    indexed.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    indexed.setIndex(indices);
    var flat = indexed.toNonIndexed();
    flat.computeVertexNormals();
    bakeColor(THREE, flat, opts.colorStone, 0.02, clay, 0.04);

    var colAttr = flat.attributes.color;
    for (var ti = 0; ti < indices.length; ti++) {
      if (vertDarkFlag[indices[ti]]) {
        colAttr.setXYZ(ti, colAttr.getX(ti) * 0.42, colAttr.getY(ti) * 0.42, colAttr.getZ(ti) * 0.42);
      }
    }
    colAttr.needsUpdate = true;

    var mesh = new THREE.Mesh(flat, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);

    return g;
  }

  function createBalcony(THREE, opts) {
    var g = new THREE.Group();
    var w = opts.width || 1.15;
    var d = opts.depth || 0.48;
    var clay = opts.clayMode;
    var seed = opts.seed || 71;
    var rng = mulberry32(seed);
    var mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: clay ? 0.85 : 0.78,
      metalness: 0.04,
      flatShading: true
    });

    var deckDepth = d + 0.22;
    var deckG = new THREE.BoxGeometry(w, 0.13, deckDepth, 1, 1, 1);
    deckG = deformOrganic(deckG, { width: w, height: 0.13, depth: deckDepth, flare: 0.08, wobble: 0.008, seed: seed + 3 });
    bakeColor(THREE, deckG, opts.colorTimber, 0.03, clay, 0.02);
    var deck = new THREE.Mesh(deckG, mat);
    deck.position.set(0, 0, (d - 0.22) * 0.5);
    deck.castShadow = true;
    deck.receiveShadow = true;
    g.add(deck);

    [-0.36, 0.36].forEach(function (fx, idx) {
      var bg = new THREE.BoxGeometry(0.11, 0.26, d * 0.85, 1, 2, 1);
      bg = deformOrganic(bg, { width: 0.11, height: 0.26, depth: d * 0.85, flare: 0.35, wobble: 0.006, seed: seed + 11 + idx });
      bakeColor(THREE, bg, opts.colorTimber, -0.05, clay, 0.02);
      var br = new THREE.Mesh(bg, mat);
      br.position.set(fx * w, -0.17, d * 0.3);
      br.rotation.x = 0.22;
      br.castShadow = true;
      br.receiveShadow = true;
      g.add(br);
    });

    var railH = 0.42;
    var numPosts = 5;
    for (var i = 0; i < numPosts; i++) {
      var isEnd = (i === 0 || i === numPosts - 1);
      var px = -w * 0.43 + (i / (numPosts - 1)) * w * 0.86;
      var pw = isEnd ? 0.1 : 0.065;
      var ph = isEnd ? railH + 0.08 : railH;
      var pg = new THREE.BoxGeometry(pw, ph, pw, 1, 1, 1);
      pg = deformOrganic(pg, { width: pw, height: ph, depth: pw, flare: 0.08, wobble: 0.006, seed: seed + 40 + i });
      bakeColor(THREE, pg, opts.colorTimber, isEnd ? 0.04 : -0.02, clay, 0.02);
      var post = new THREE.Mesh(pg, mat);
      post.position.set(px, ph * 0.5 + 0.03, d * 0.88);
      post.rotation.z = (rng() - 0.5) * (isEnd ? 0.07 : 0.13);
      post.rotation.x = (rng() - 0.5) * 0.08;
      post.castShadow = true;
      post.receiveShadow = true;
      g.add(post);
    }

    [-1, 1].forEach(function (sx) {
      var sg = new THREE.BoxGeometry(0.075, 0.085, d * 0.92, 1, 1, 1);
      sg = deformOrganic(sg, { width: 0.075, height: 0.085, depth: d * 0.92, wobble: 0.006, seed: seed + 90 + sx });
      bakeColor(THREE, sg, opts.colorTimber, 0.02, clay, 0.02);
      var sr = new THREE.Mesh(sg, mat);
      sr.position.set(sx * w * 0.43, railH, d * 0.46);
      sr.castShadow = true;
      sr.receiveShadow = true;
      g.add(sr);
    });

    var trG = new THREE.BoxGeometry(w * 0.98, 0.095, 0.11, 1, 1, 1);
    trG = deformOrganic(trG, { width: w * 0.98, height: 0.095, depth: 0.11, flare: 0.08, wobble: 0.008, seed: seed + 123 });
    bakeColor(THREE, trG, opts.colorTimber, 0.05, clay, 0.02);
    var topRail = new THREE.Mesh(trG, mat);
    topRail.position.set(0, railH + 0.02, d * 0.88);
    topRail.rotation.z = 0.025;
    topRail.castShadow = true;
    topRail.receiveShadow = true;
    g.add(topRail);

    return g;
  }

  function createHangingSign(THREE, opts) {
    var g = new THREE.Group();
    var clay = opts.clayMode;
    var seed = opts.seed || 88;
    var mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: clay ? 0.84 : 0.78,
      metalness: 0.04,
      flatShading: true
    });

    var armG = new THREE.BoxGeometry(1.05, 0.11, 0.12, 2, 1, 1);
    armG = deformOrganic(armG, { width: 1.05, height: 0.11, depth: 0.12, flare: 0.14, wobble: 0.01, seed: seed + 5 });
    bakeColor(THREE, armG, opts.colorTimber, 0.02, clay, 0.02);
    var arm = new THREE.Mesh(armG, mat);
    arm.position.set(0.45, 0, 0);
    arm.rotation.z = 0.04;
    arm.castShadow = true;
    arm.receiveShadow = true;
    g.add(arm);

    [-0.19, 0.19].forEach(function (dx, idx) {
      var stG = new THREE.BoxGeometry(0.05, 0.18, 0.05).toNonIndexed();
      stG.computeVertexNormals();
      bakeColor(THREE, stG, opts.colorTimber, -0.06, clay, 0.02);
      var st = new THREE.Mesh(stG, mat);
      st.position.set(0.56 + dx, -0.1, 0);
      st.rotation.z = (idx === 0 ? 0.04 : -0.04);
      st.castShadow = true;
      g.add(st);
    });

    var boardG = new THREE.BoxGeometry(0.68, 0.48, 0.065, 1, 2, 1);
    boardG = deformOrganic(boardG, { width: 0.68, height: 0.48, depth: 0.065, flare: 0.09, bulge: 0.02, wobble: 0.01, seed: seed + 19 });
    bakeColor(THREE, boardG, opts.colorAccent, 0.04, clay, 0.03);
    var board = new THREE.Mesh(boardG, mat);
    board.position.set(0.56, -0.4, 0);
    board.rotation.z = -0.035;
    board.rotation.y = 0.06;
    board.castShadow = true;
    board.receiveShadow = true;
    g.add(board);

    return g;
  }

  function createLantern(THREE, opts) {
    var g = new THREE.Group();
    var clay = opts.clayMode;
    var seed = opts.seed || 93;
    var mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: clay ? 0.84 : 0.72,
      metalness: 0.08,
      flatShading: true
    });
    var glowMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: clay ? 0.84 : 0.3,
      metalness: 0.02,
      emissive: clay ? new THREE.Color(0x000000) : new THREE.Color(opts.colorWindow || '#ffbe5c'),
      emissiveIntensity: clay ? 0 : 0.75,
      flatShading: true
    });

    var armG = new THREE.BoxGeometry(0.42, 0.075, 0.075, 1, 1, 1);
    armG = deformOrganic(armG, { width: 0.42, height: 0.075, depth: 0.075, wobble: 0.006, seed: seed + 1 });
    bakeColor(THREE, armG, opts.colorTimber, 0.02, clay, 0.02);
    var arm = new THREE.Mesh(armG, mat);
    arm.position.set(0.18, 0.14, 0);
    arm.castShadow = true;
    g.add(arm);

    var braceG = new THREE.BoxGeometry(0.24, 0.055, 0.06).toNonIndexed();
    braceG.computeVertexNormals();
    bakeColor(THREE, braceG, opts.colorTimber, -0.03, clay, 0.02);
    var brace = new THREE.Mesh(braceG, mat);
    brace.position.set(0.1, 0.05, 0);
    brace.rotation.z = 0.72;
    brace.castShadow = true;
    g.add(brace);

    // Lantern cap
    var capG = new THREE.CylinderGeometry(0.05, 0.12, 0.09, 5).toNonIndexed();
    capG.computeVertexNormals();
    bakeColor(THREE, capG, opts.colorTimber, -0.05, clay, 0.03);
    var cap = new THREE.Mesh(capG, mat);
    cap.position.set(0.32, 0.04, 0);
    cap.castShadow = true;
    g.add(cap);

    // Glowing lantern body
    var bodyG = new THREE.CylinderGeometry(0.09, 0.068, 0.15, 5).toNonIndexed();
    bodyG.computeVertexNormals();
    bakeColor(THREE, bodyG, clay ? '#dcd0c4' : opts.colorWindow, 0.04, clay, 0.02);
    var body = new THREE.Mesh(bodyG, glowMat);
    body.position.set(0.32, -0.07, 0);
    body.castShadow = true;
    g.add(body);

    // Bottom finial
    var botG = new THREE.CylinderGeometry(0.075, 0.025, 0.06, 5).toNonIndexed();
    botG.computeVertexNormals();
    bakeColor(THREE, botG, opts.colorTimber, -0.06, clay, 0.02);
    var bot = new THREE.Mesh(botG, mat);
    bot.position.set(0.32, -0.17, 0);
    g.add(bot);

    return g;
  }

  /**
   * Builds a spiky stylized plant tuft (matching the cute spiky clusters at the corners of ref image)
   */
  function createSpikyPlant(THREE, opts) {
    var g = new THREE.Group();
    var clay = opts.clayMode;
    var rng = mulberry32(opts.seed || 303);
    var mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: clay ? 0.85 : 0.76,
      metalness: 0.02,
      flatShading: true
    });

    var blades = 3 + Math.floor(rng() * 3);
    for (var i = 0; i < blades; i++) {
      var bh = (0.18 + rng() * 0.26) * (opts.scale || 1);
      var br = (0.045 + rng() * 0.03) * (opts.scale || 1);
      var cg = new THREE.CylinderGeometry(br * 0.25, br, bh, 5).toNonIndexed();
      cg.computeVertexNormals();
      bakeColor(THREE, cg, opts.colorFoliage, (rng() - 0.5) * 0.08, clay, 0.03);
      var b = new THREE.Mesh(cg, mat);
      var angle = (i / blades) * Math.PI * 2 + rng() * 0.5;
      var tilt = i === 0 ? 0.08 : 0.28 + rng() * 0.34;
      b.position.set(Math.cos(angle) * br * 0.6, bh * 0.45, Math.sin(angle) * br * 0.6);
      b.rotation.set(Math.sin(angle) * tilt, rng() * Math.PI, -Math.cos(angle) * tilt);
      b.castShadow = true;
      b.receiveShadow = true;
      g.add(b);
    }
    return g;
  }

  /**
   * Main non-stiff procedural house builder.
   * Returns a THREE.Group centered horizontally near (0,z=0) with bottom resting exactly at y = 0.
   */
  function buildHouse(rawParams, THREE_LIB) {
    var THREE = THREE_LIB || global.THREE;
    if (!THREE) throw new Error('THREE library is required by ChubbyHouseMaker');

    var p = mergeParams(rawParams);
    var seed = Math.round(p.seed || 1);
    var rng = mulberry32(seed);
    var clay = !!p.clayMode;

    var root = new THREE.Group();
    root.name = 'Rumah_' + (PRESETS[p.preset] ? PRESETS[p.preset].label.replace(/\s+/g, '_') : 'Kustom');

    var wallMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: clay ? 0.86 : 0.82,
      metalness: 0.03,
      flatShading: true
    });

    var W = clamp(Number(p.width) || 2.35, 1.3, 4.5);
    var D = clamp(Number(p.depth) || 2.25, 1.3, 4.5);
    var H1 = clamp(Number(p.height1) || 1.95, 1.2, 3.6);
    var baseTopY = p.baseSlabEnabled ? 0.14 : 0;

    if (p.baseSlabEnabled) {
      var slabW = W + (p.wingEnabled ? p.wingWidth * 0.85 : 0.8) + 0.95;
      var slabD = D + 1.25;
      var slabG = new THREE.BoxGeometry(slabW, 0.15, slabD, 1, 1, 1);
      slabG = deformOrganic(slabG, {
        width: slabW, height: 0.15, depth: slabD,
        flare: 0.04, bulge: 0.02, wobble: 0.022, seed: seed + 1
      });
      bakeColor(THREE, slabG, p.colorStone, 0.06, clay, 0.02);
      var slabMesh = new THREE.Mesh(slabG, wallMat);
      slabMesh.position.set(p.wingEnabled ? (p.wingSide === 'left' ? -p.wingWidth * 0.3 : p.wingWidth * 0.3) : 0, 0.075, 0.18);
      slabMesh.castShadow = true;
      slabMesh.receiveShadow = true;
      root.add(slabMesh);
    }

    var hasFloor2 = Number(p.floors) >= 2;
    var g1 = p.gable1 !== undefined ? !!p.gable1 : true;
    var g2 = p.gable2 !== undefined ? !!p.gable2 : true;
    var floorTrim = p.floorTrim !== undefined ? !!p.floorTrim : true;
    var uDepthRaw = clamp(Number(p.upperScale) || 0.78, 0.55, 1.0);
    var uScaleD = g1 ? Math.min(uDepthRaw, 0.84) : uDepthRaw;
    var uH = clamp(Number(p.upperHeight) || 1.85, 1.1, 3.4);

    var unifiedFlush = hasFloor2 && !g1 && !g2 && !floorTrim && uScaleD >= 0.94;
    var singleFlush = !hasFloor2 && !g1;

    var mainWallH = unifiedFlush ? (H1 + uH * 0.82) : H1;
    var f1FlareScale = 1 + 0.897 * (p.flare || 0);
    var mainWallFlushToRoof = singleFlush || unifiedFlush;
    var mainRoofW = W * f1FlareScale + p.roofOverhang * 2;
    var mainRoofD = D * f1FlareScale + p.roofOverhang * 2;

    var f1G = buildStylizedWall(THREE, {
      width: W, height: mainWallH, depth: D,
      flare: p.flare,
      bulge: p.bulge,
      leanX: p.leanX * (unifiedFlush ? 0.75 : 0.6),
      leanZ: p.leanZ * (unifiedFlush ? 0.75 : 0.6),
      wobble: p.wobble,
      seed: seed + 11,
      gablePeakPitch: mainWallFlushToRoof ? p.roofPitch : 0,
      gableRoofHalfW: mainRoofW * 0.5,
      gableRoofDepth: mainRoofD,
      gableSag: p.roofSag
    });
    bakeColor(THREE, f1G, p.colorWall, 0, clay, 0.025);
    var f1Mesh = new THREE.Mesh(f1G, wallMat);
    f1Mesh.position.set(0, baseTopY + mainWallH * 0.5, 0);
    f1Mesh.castShadow = true;
    f1Mesh.receiveShadow = true;
    f1Mesh.userData.wallKey = 'f1';
    f1Mesh.userData.wallMeta = {
      wallKey: 'f1',
      cx: 0,
      cy: baseTopY + mainWallH * 0.5,
      cz: 0,
      spanX: W,
      spanY: mainWallH,
      spanZ: D,
      minY: baseTopY,
      maxY: baseTopY + mainWallH
    };
    root.add(f1Mesh);

    var f1TopX = p.leanX * (unifiedFlush ? 0.75 : 0.6) * mainWallH * 0.55;
    var f1TopZ = p.leanZ * (unifiedFlush ? 0.75 : 0.6) * mainWallH * 0.55;
    var f1TopY = baseTopY + mainWallH;
    var f1TopW = W * f1FlareScale;
    var f1TopD = D * f1FlareScale;
    var f1MinX = f1TopX - f1TopW * 0.5;
    var f1MaxX = f1TopX + f1TopW * 0.5;
    var f1MaxZ = f1TopZ + f1TopD * 0.5;

    var f2Flare = p.flare * 1.18;
    var f2BotScale = Math.max(0.5, 1 - 0.253 * f2Flare);
    var f2BotW = f1TopW;
    var f2BotD = f1TopD * uScaleD;
    var uW = f2BotW / f2BotScale;
    var uD = f2BotD / f2BotScale;
    var maxShiftZ = Math.max(0, (f1TopD - f2BotD) * 0.5);
    var uOffX = 0;
    var uOffZ = (hasFloor2 && !unifiedFlush) ? -maxShiftZ : 0;

    var raycaster = new THREE.Raycaster();
    function probeWallSurface(mesh, face, posX, posY, posZ, fpW, fpH) {
      mesh.updateMatrixWorld(true);
      var nx = 0, nz = 0, tx = 0, tz = 0, ry = 0;
      if (face === 'front') { nx = 0; nz = 1; tx = 1; tz = 0; ry = 0; }
      else if (face === 'back') { nx = 0; nz = -1; tx = -1; tz = 0; ry = Math.PI; }
      else if (face === 'right') { nx = 1; nz = 0; tx = 0; tz = -1; ry = Math.PI * 0.5; }
      else { nx = -1; nz = 0; tx = 0; tz = 1; ry = -Math.PI * 0.5; }

      var dir = new THREE.Vector3(-nx, 0, -nz);
      var hw = Math.max(0.05, fpW * 0.4);
      var hh = Math.max(0.05, fpH * 0.4);
      var offsets = [
        [0, 0],
        [-hw, hh],
        [hw, hh],
        [-hw, -hh],
        [hw, -hh]
      ];

      var maxDot = -Infinity;
      var topSum = 0, topCnt = 0;
      var botSum = 0, botCnt = 0;
      var hitCount = 0;

      for (var i = 0; i < offsets.length; i++) {
        var du = offsets[i][0], dv = offsets[i][1];
        var ox = posX + tx * du + nx * 6.0;
        var oy = posY + dv;
        var oz = posZ + tz * du + nz * 6.0;
        raycaster.set(new THREE.Vector3(ox, oy, oz), dir);
        var hits = raycaster.intersectObject(mesh, false);
        if (hits.length > 0) {
          hitCount++;
          var pt = hits[0].point;
          var dOut = pt.x * nx + pt.z * nz;
          if (dOut > maxDot) maxDot = dOut;
          if (dv > 0) { topSum += dOut; topCnt++; }
          if (dv < 0) { botSum += dOut; botCnt++; }
        }
      }

      if (maxDot === -Infinity) {
        return { x: posX, y: posY, z: posZ, ry: ry, tiltX: 0, hit: false };
      }

      var tiltX = 0;
      if (topCnt > 0 && botCnt > 0) {
        tiltX = clamp(Math.atan2(topSum / topCnt - botSum / botCnt, hh * 2), -0.35, 0.35);
      }

      var ok = hitCount >= 3;
      if (face === 'front') return { x: posX, y: posY, z: maxDot, ry: ry, tiltX: tiltX, hit: ok };
      if (face === 'back') return { x: posX, y: posY, z: -maxDot, ry: ry, tiltX: tiltX, hit: ok };
      if (face === 'right') return { x: maxDot, y: posY, z: posZ, ry: ry, tiltX: tiltX, hit: ok };
      return { x: -maxDot, y: posY, z: posZ, ry: ry, tiltX: tiltX, hit: ok };
    }

    var f2MeshRef = null;
    var f2BaseYVal = f1TopY - 0.12;
    var f1CenterX = 0;
    var f1CenterZ = 0;
    var frontGableCenterX = null;
    var frontGableWidth = 0;
    var frontGablePeakY = 0;
    var hostRoofGroup = null;
    var roofEaveY = f1TopY - 0.05;

    // 3. Lower Roof or Floor 2 Stacked Tower (or Unified Flush Wall)
    if (hasFloor2 && !unifiedFlush) {
      var f2Cx = f1TopX;
      var f2Cz = f1TopZ + uOffZ;
      var f2MinZ = f2Cz - f2BotD * 0.5;
      var f2MaxZ = f2Cz + f2BotD * 0.5;
      var gapFront = Math.max(0, f1MaxZ - f2MaxZ);

      if (g1 && gapFront > 0.06) {
        var fgMinX = f1MinX - p.roofOverhang * 0.65;
        var fgMaxX = f1MaxX + p.roofOverhang * 0.65;
        var fgBackZ = Math.max(f2MinZ + 0.2, f2MaxZ - 0.16);
        var fgFrontZ = f1MaxZ + p.roofOverhang * 0.68;
        var fgW = Math.max(0.9, fgMaxX - fgMinX);
        var fgD = Math.max(0.65, fgFrontZ - fgBackZ);
        var fgCx = (fgMinX + fgMaxX) * 0.5;
        var fgCz = (fgBackZ + fgFrontZ) * 0.5;
        var fgPitch = Math.min(p.roofPitch * 0.48, uH * 0.34);

        var frontGable = createPitchedRoof(THREE, {
          width: fgW,
          depth: fgD,
          pitch: fgPitch,
          sag: p.roofSag * 0.45,
          wobble: p.wobble * 0.65,
          seed: seed + 50,
          shingleRows: Math.max(2, Math.round(p.shingleRows * 0.65)),
          shingleChaos: p.shingleChaos,
          ridgeProtrude: Math.min(p.ridgeProtrude * 0.45, 0.12),
          backRidgeProtrude: 0,
          hideBackCap: true,
          colorRoof: p.colorRoof,
          colorTimber: p.colorTimber,
          clayMode: clay
        });
        frontGable.position.set(fgCx, f1TopY - 0.04, fgCz);
        root.add(frontGable);
        frontGableCenterX = fgCx;
        frontGableWidth = fgW;
        frontGablePeakY = f1TopY - 0.04 + fgPitch;
      } else if (!g1 && gapFront > 0.08) {
        var fsMinX = f1MinX - p.roofOverhang * 0.42;
        var fsMaxX = f1MaxX + p.roofOverhang * 0.42;
        var fsLenX = Math.max(0.7, fsMaxX - fsMinX);
        var fsBackZ = f2MaxZ - 0.14;
        var fsFrontZ = f1MaxZ + p.roofOverhang * 0.45;
        var fsLenZ = Math.max(0.45, fsFrontZ - fsBackZ);
        var frontShed = createShedRoof(THREE, {
          width: fsLenZ,
          depth: fsLenX,
          drop: Math.min(0.32, fsLenZ * 0.45),
          sag: p.roofSag * 0.35,
          seed: seed + 61,
          shingleChaos: p.shingleChaos,
          slopeDir: 1,
          colorRoof: p.colorRoof,
          clayMode: clay
        });
        frontShed.rotation.y = -Math.PI * 0.5;
        frontShed.position.set((fsMinX + fsMaxX) * 0.5, f1TopY + 0.06, (fsBackZ + fsFrontZ) * 0.5);
        root.add(frontShed);
      }

      var f2TopScale = 1 + 0.897 * f2Flare;
      var f2FlushToRoof = !g2;
      var topRoofW = uW * f2TopScale + p.roofOverhang * 2;
      var topRoofD = uD * f2TopScale + p.roofOverhang * 2;

      var f2G = buildStylizedWall(THREE, {
        width: uW, height: uH, depth: uD,
        flare: f2Flare,
        bulge: p.bulge * 0.9,
        leanX: p.leanX * 1.1,
        leanZ: p.leanZ * 1.1,
        wobble: p.wobble * 1.05,
        seed: seed + 123,
        gablePeakPitch: f2FlushToRoof ? p.roofPitch : 0,
        gableRoofHalfW: topRoofW * 0.5,
        gableRoofDepth: topRoofD,
        gableSag: p.roofSag
      });
      bakeColor(THREE, f2G, p.colorWall, 0.015, clay, 0.025);
      var f2Mesh = new THREE.Mesh(f2G, wallMat);
      f2BaseYVal = f1TopY - 0.06;
      f2Mesh.position.set(f2Cx, f2BaseYVal + uH * 0.5, f2Cz);
      f2Mesh.castShadow = true;
      f2Mesh.receiveShadow = true;
      f2Mesh.userData.wallKey = 'f2';
      f2Mesh.userData.wallMeta = {
        wallKey: 'f2',
        cx: f2Cx,
        cy: f2BaseYVal + uH * 0.5,
        cz: f2Cz,
        spanX: uW,
        spanY: uH,
        spanZ: uD,
        minY: f2BaseYVal + 0.14,
        maxY: f2BaseYVal + uH
      };
      root.add(f2Mesh);
      f2MeshRef = f2Mesh;

      if (floorTrim) {
        var bandW = f2BotW + 0.14;
        var bandD = f2BotD + 0.14;
        var bandG = new THREE.BoxGeometry(bandW, 0.13, bandD, 1, 1, 1);
        bandG = deformOrganic(bandG, { width: bandW, height: 0.13, depth: bandD, wobble: 0.008, seed: seed + 131 });
        bakeColor(THREE, bandG, p.colorTimber, 0.02, clay, 0.02);
        var band = new THREE.Mesh(bandG, wallMat);
        band.position.set(f2Cx, f2BaseYVal + 0.08, f2Cz);
        band.castShadow = true;
        band.receiveShadow = true;
        root.add(band);
      }

      var f2TopX = f2Cx + p.leanX * 1.1 * uH * 0.55;
      var f2TopZ = f2Cz + p.leanZ * 1.1 * uH * 0.55;
      var f2TopY = f2BaseYVal + uH;

      var topRoof = createPitchedRoof(THREE, {
        width: topRoofW,
        depth: topRoofD,
        pitch: p.roofPitch,
        sag: p.roofSag,
        wobble: p.wobble * 0.9,
        seed: seed + 200,
        shingleRows: p.shingleRows,
        shingleChaos: p.shingleChaos,
        ridgeProtrude: p.ridgeProtrude,
        colorRoof: p.colorRoof,
        colorTimber: p.colorTimber,
        clayMode: clay,
        openGableBottom: f2FlushToRoof
      });
      topRoof.position.set(f2TopX, f2TopY - 0.05, f2TopZ);
      root.add(topRoof);
      hostRoofGroup = topRoof;
      roofEaveY = f2TopY - 0.05;
    } else {
      var mainRoof = createPitchedRoof(THREE, {
        width: mainRoofW,
        depth: mainRoofD,
        pitch: p.roofPitch,
        sag: p.roofSag,
        wobble: p.wobble * 0.9,
        seed: seed + 200,
        shingleRows: p.shingleRows,
        shingleChaos: p.shingleChaos,
        ridgeProtrude: p.ridgeProtrude,
        colorRoof: p.colorRoof,
        colorTimber: p.colorTimber,
        clayMode: clay,
        openGableBottom: mainWallFlushToRoof
      });
      mainRoof.position.set(f1TopX, f1TopY - 0.05, f1TopZ);
      root.add(mainRoof);
      hostRoofGroup = mainRoof;
      roofEaveY = f1TopY - 0.05;
    }

    // 4. Side Wing / Porch Annex (with Shed Roof)
    var wingDir = p.wingSide === 'left' ? -1 : 1;
    var wingCenterX = 0;
    var wingCenterZ = 0;
    var ww = clamp(Number(p.wingWidth) || 1.25, 0.75, 2.5);
    var wd = clamp(Number(p.wingDepth) || 1.45, 0.85, 2.8);
    var wh = clamp(Number(p.wingHeight) || 1.38, 0.9, H1 * 0.92);
    var wMeshRef = null;

    if (p.wingEnabled) {
      wingCenterX = wingDir * (W * 0.5 + ww * 0.42);
      wingCenterZ = D * 0.14;
      var wingGroup = new THREE.Group();
      wingGroup.userData.partId = 'wing';
      wingGroup.userData.partKind = 'wing';
      wingGroup.userData.partLabel = 'Bangunan Sayap Kecil';
      wingGroup.userData.outAxis = 'none';

      var wG = buildStylizedWall(THREE, {
        width: ww, height: wh, depth: wd,
        flare: p.flare * 0.85,
        bulge: p.bulge * 0.75,
        leanX: p.leanX * 0.4,
        leanZ: p.leanZ * 0.4,
        wobble: p.wobble * 0.85,
        seed: seed + 333
      });
      bakeColor(THREE, wG, p.colorWall, -0.02, clay, 0.025);
      var wMesh = new THREE.Mesh(wG, wallMat.clone());
      wMesh.position.set(wingCenterX, baseTopY + wh * 0.5, wingCenterZ);
      wMesh.castShadow = true;
      wMesh.receiveShadow = true;
      wMesh.userData.wallKey = 'wing';
      wMesh.userData.wallMeta = {
        wallKey: 'wing',
        cx: wingCenterX,
        cy: baseTopY + wh * 0.5,
        cz: wingCenterZ,
        spanX: ww,
        spanY: wh,
        spanZ: wd,
        minY: baseTopY,
        maxY: baseTopY + wh
      };
      wingGroup.add(wMesh);
      wMeshRef = wMesh;

      var shed = createShedRoof(THREE, {
        width: ww * 1.18 + p.roofOverhang * 0.7,
        depth: wd * 1.15 + p.roofOverhang * 0.8,
        drop: 0.36,
        sag: p.roofSag * 0.5,
        seed: seed + 355,
        shingleChaos: p.shingleChaos,
        slopeDir: wingDir,
        colorRoof: p.colorRoof,
        clayMode: clay
      });
      shed.position.set(wingCenterX + wingDir * 0.08, baseTopY + wh + 0.08, wingCenterZ);
      wingGroup.add(shed);
      root.add(wingGroup);
    }

    // Track occupied 2D regions per wall+face (quoin margins + tight part-to-part collision boxes)
    var obstacles = [];
    function addObstacle(mesh, face, uCenter, yCenter, halfU, halfY, partId, tightHalfU, tightHalfY) {
      var pid = partId || 'quoin';
      var tu = tightHalfU !== undefined ? tightHalfU : Math.max(0.06, halfU - 0.12);
      var ty = tightHalfY !== undefined ? tightHalfY : Math.max(0.06, halfY - 0.12);
      obstacles.push({
        wallKey: (mesh.userData && mesh.userData.wallKey) || 'f1',
        mesh: mesh,
        face: face,
        uMin: uCenter - halfU,
        uMax: uCenter + halfU,
        yMin: yCenter - halfY,
        yMax: yCenter + halfY,
        tightUMin: uCenter - tu,
        tightUMax: uCenter + tu,
        tightYMin: yCenter - ty,
        tightYMax: yCenter + ty,
        partId: pid
      });
    }
    function hasObstacleOverlap(mesh, face, uMin, uMax, yMin, yMax, ignorePartId, useTight) {
      for (var i = 0; i < obstacles.length; i++) {
        var o = obstacles[i];
        if (ignorePartId && o.partId === ignorePartId) continue;
        if (o.mesh === mesh && o.face === face) {
          var ouMin = useTight ? o.tightUMin : o.uMin;
          var ouMax = useTight ? o.tightUMax : o.uMax;
          var oyMin = useTight ? o.tightYMin : o.yMin;
          var oyMax = useTight ? o.tightYMax : o.yMax;
          if (uMax > ouMin && uMin < ouMax && yMax > oyMin && yMin < oyMax) {
            return true;
          }
        }
      }
      return false;
    }

    if (p.wingEnabled && wMeshRef) {
      addObstacle(f1Mesh, p.wingSide === 'left' ? 'left' : 'right', wingCenterZ, baseTopY + wh * 0.5, wd * 0.5 + 0.18, wh * 0.5 + 0.22, 'wing-junction', wd * 0.52, wh * 0.52 + 0.16);
    }

    var overrides = p.partOverrides || {};
    function resolveHostMesh(wallKey) {
      if (wallKey === 'f2' && f2MeshRef) return f2MeshRef;
      if (wallKey === 'wing' && wMeshRef) return wMeshRef;
      return f1Mesh;
    }
    function getWallCenter(mesh) {
      if (mesh === f2MeshRef) return { cx: f1TopX + uOffX, cz: f1TopZ + uOffZ };
      if (mesh === wMeshRef) return { cx: wingCenterX, cz: wingCenterZ };
      return { cx: f1CenterX, cz: f1CenterZ };
    }
    function faceNormal2D(face) {
      if (face === 'front') return [0, 1];
      if (face === 'back') return [0, -1];
      if (face === 'right') return [1, 0];
      return [-1, 0];
    }
    function outAxisXRotation(face) {
      if (face === 'left') return Math.PI;
      if (face === 'right') return 0;
      if (face === 'front') return -Math.PI * 0.5;
      return Math.PI * 0.5;
    }

    // 5. Door & Stepped Stone Porch (raycast-adapted + override-capable!)
    var doorOv = overrides.door;
    var doorTargetWing = !!(p.wingEnabled && p.doorSide === 'wing' && wMeshRef);
    var baseDoorW = doorTargetWing ? Math.min(0.76, ww * 0.62) : Math.min(0.78, W * 0.42);
    var baseDoorH = doorTargetWing ? Math.min(1.06, wh * 0.78) : Math.min(1.15, H1 * 0.66);
    var doorW = clamp(baseDoorW * (doorOv && doorOv.scaleW !== undefined ? doorOv.scaleW : 1), 0.45, 1.45);
    var doorH = clamp(baseDoorH * (doorOv && doorOv.scaleH !== undefined ? doorOv.scaleH : 1), 0.6, 1.75);
    var centerFrontDoor = !doorTargetWing && !p.balconyEnabled && hasFloor2 && unifiedFlush && p.wingEnabled;
    var doorFrontOffset = (!doorTargetWing && !p.balconyEnabled && !centerFrontDoor) ? W * 0.2 : 0;

    var doorWallMesh = (doorOv && doorOv.wall) ? resolveHostMesh(doorOv.wall) : ((doorTargetWing && wMeshRef) ? wMeshRef : f1Mesh);
    var doorFace = (doorOv && doorOv.face) ? doorOv.face : 'front';
    var doorWallCenter = getWallCenter(doorWallMesh);
    var doorBaseY = doorWallMesh === f2MeshRef ? f2BaseYVal : baseTopY;
    var defaultDoorU = doorTargetWing
      ? (wingCenterX + p.leanX * 0.25)
      : (f1CenterX + doorFrontOffset + p.leanX * 0.25);
    var doorU = (doorOv && doorOv.u !== undefined) ? doorOv.u : defaultDoorU;
    var doorProbeX = (doorFace === 'front' || doorFace === 'back') ? doorU : doorWallCenter.cx;
    var doorProbeZ = (doorFace === 'front' || doorFace === 'back') ? doorWallCenter.cz : doorU;

    var door = createDoorAssembly(THREE, {
      width: doorW,
      height: doorH,
      steps: p.doorSteps,
      colorTimber: p.colorTimber,
      colorStone: p.colorStone,
      clayMode: clay,
      seed: seed + 44
    });
    var doorHit = probeWallSurface(
      doorWallMesh,
      doorFace,
      doorProbeX,
      doorBaseY + doorH * 0.5,
      doorProbeZ,
      doorW,
      doorH
    );
    var dNorm = faceNormal2D(doorFace);
    door.position.set(doorHit.x + dNorm[0] * 0.01, doorBaseY, doorHit.z + dNorm[1] * 0.01);
    door.rotation.y = doorHit.ry;
    if (door.userData.frameGroup) {
      door.userData.frameGroup.rotation.x = doorHit.tiltX * 0.65;
    }
    door.userData.partId = 'door';
    door.userData.partKind = 'door';
    door.userData.partLabel = 'Pintu';
    door.userData.outAxis = 'z';
    door.userData.partExtent = {
      wall: (doorWallMesh.userData && doorWallMesh.userData.wallKey) || 'f1',
      face: doorFace,
      u: doorU,
      y: doorBaseY,
      halfU: doorW * 0.5 + 0.04,
      halfY: doorH * 0.5 + 0.04,
      yIsBase: true
    };
    root.add(door);
    addObstacle(doorWallMesh, doorFace, doorU, doorBaseY + doorH * 0.5, doorW * 0.5 + 0.18, doorH * 0.5 + 0.16, 'door', doorW * 0.48, doorH * 0.48);

    // 6. Second-floor Balcony (raycast-adapted + override-capable!)
    var alignedBalcX = (frontGableCenterX !== null && frontGableWidth >= 0.9)
      ? clamp(frontGableCenterX, -W * 0.34, W * 0.34)
      : (hasFloor2 ? clamp(f1TopX + uOffX * 0.35, -W * 0.25, W * 0.25) : 0);
    if (p.balconyEnabled) {
      var balcOv = overrides.balcony;
      var baseBalcW = Math.min(1.22, W * 0.58);
      var balcWScale = balcOv ? (balcOv.scaleW !== undefined ? balcOv.scaleW : (balcOv.scale !== undefined ? balcOv.scale : 1)) : 1;
      var balcW = clamp(baseBalcW * balcWScale, 0.62, 2.25);
      var balc = createBalcony(THREE, {
        width: balcW,
        depth: 0.5,
        colorTimber: p.colorTimber,
        clayMode: clay,
        seed: seed + 77
      });
      var balcHost = (balcOv && balcOv.wall) ? resolveHostMesh(balcOv.wall) : f1Mesh;
      var balcFace = (balcOv && balcOv.face) ? balcOv.face : 'front';
      var balcWallCenter = getWallCenter(balcHost);
      var balcU = (balcOv && balcOv.u !== undefined) ? balcOv.u : (!doorTargetWing ? -W * 0.18 : alignedBalcX);
      var balcY = (balcOv && balcOv.y !== undefined) ? balcOv.y : (baseTopY + H1 * 0.45);
      var balcProbeX = (balcFace === 'front' || balcFace === 'back') ? balcU : balcWallCenter.cx;
      var balcProbeZ = (balcFace === 'front' || balcFace === 'back') ? balcWallCenter.cz : balcU;
      var balcHit = probeWallSurface(balcHost, balcFace, balcProbeX, balcY, balcProbeZ, balcW, 0.35);
      var bNorm = faceNormal2D(balcFace);
      balc.position.set(balcHit.x + bNorm[0] * 0.005, balcY, balcHit.z + bNorm[1] * 0.005);
      balc.rotation.y = balcHit.ry;
      balc.userData.partId = 'balcony';
      balc.userData.partKind = 'balcony';
      balc.userData.partLabel = 'Balkon Kayu';
      balc.userData.outAxis = 'z';
      balc.userData.partExtent = {
        wall: (balcHost.userData && balcHost.userData.wallKey) || 'f1',
        face: balcFace,
        u: balcU,
        y: balcY,
        halfU: balcW * 0.5 + 0.04,
        halfY: 0.3
      };
      root.add(balc);
      addObstacle(balcHost, balcFace, balcU, balcY + 0.08, balcW * 0.5 + 0.14, 0.42, 'balcony', balcW * 0.5 + 0.03, 0.3);
    }

    // 7. Recessed Framed Windows (every slot raycasts onto its exact host wall, honors overrides & avoids collisions!)
    var winCount = clamp(Math.round(p.windowCount || 0), 0, 6);
    var skewAmt = Number(p.windowSkew) || 0;
    var winSlots = [];

    if (centerFrontDoor && wMeshRef && !(doorOv && doorOv.wall)) {
      winSlots.push({
        mesh: wMeshRef,
        face: 'front',
        x: wingCenterX,
        y: baseTopY + wh * 0.52,
        z: wingCenterZ,
        w: Math.min(0.48, ww * 0.45),
        h: Math.min(0.52, wh * 0.44),
        vBar: true
      });
    } else if (p.balconyEnabled || !doorTargetWing) {
      var s1x = p.balconyEnabled
        ? (!doorTargetWing ? -W * 0.18 : alignedBalcX)
        : -W * 0.24;
      var s1y = baseTopY + H1 * (p.balconyEnabled ? 0.72 : 0.56);
      winSlots.push({
        mesh: f1Mesh,
        face: 'front',
        x: s1x,
        y: s1y,
        z: f1CenterZ,
        w: 0.52,
        h: 0.6,
        vBar: false
      });
    } else {
      winSlots.push({
        mesh: f1Mesh,
        face: 'front',
        x: 0,
        y: baseTopY + H1 * 0.56,
        z: f1CenterZ,
        w: 0.52,
        h: 0.6,
        vBar: false
      });
    }

    var upperMesh = f2MeshRef ? f2MeshRef : f1Mesh;
    var upperAnchorX = f2MeshRef ? (f1TopX + uOffX) : f1CenterX;
    var upperAnchorZ = f2MeshRef ? (f1TopZ + uOffZ) : f1CenterZ;

    if (hasFloor2) {
      var minWinYForGable = frontGablePeakY > 0 ? (frontGablePeakY + 0.42) : 0;
      var maxWinYTop = f2BaseYVal + uH - 0.4;
      var f2FrontWinY = f2MeshRef
        ? clamp(Math.max(f2BaseYVal + uH * 0.56, minWinYForGable), f2BaseYVal + 0.45, maxWinYTop)
        : (baseTopY + H1 + uH * 0.24);
      winSlots.push({
        mesh: upperMesh,
        face: 'front',
        x: upperAnchorX + p.leanX * 0.55,
        y: f2FrontWinY,
        z: upperAnchorZ,
        w: 0.54,
        h: 0.6,
        vBar: true
      });
      var f2SideFace = (p.chimneyEnabled && p.chimneySide === 'right') ? 'left' : 'right';
      winSlots.push({
        mesh: upperMesh,
        face: f2SideFace,
        x: upperAnchorX,
        y: f2MeshRef ? (f2BaseYVal + uH * 0.52) : (baseTopY + H1 + uH * 0.22),
        z: upperAnchorZ + p.leanZ * 0.35,
        w: 0.48,
        h: 0.56,
        vBar: true
      });
    }

    if (p.wingEnabled && wMeshRef) {
      winSlots.push({
        mesh: wMeshRef,
        face: wingDir > 0 ? 'right' : 'left',
        x: wingCenterX,
        y: baseTopY + wh * 0.52,
        z: wingCenterZ,
        w: Math.min(0.46, wd * 0.45),
        h: Math.min(0.52, wh * 0.45),
        vBar: false
      });
    } else {
      winSlots.push({
        mesh: f1Mesh,
        face: 'right',
        x: f1CenterX,
        y: baseTopY + H1 * 0.48,
        z: f1CenterZ,
        w: 0.5,
        h: 0.56,
        vBar: false
      });
    }

    winSlots.push({
      mesh: f1Mesh,
      face: wingDir > 0 ? 'left' : 'right',
      x: f1CenterX,
      y: baseTopY + H1 * 0.55,
      z: f1CenterZ,
      w: 0.52,
      h: 0.58,
      vBar: true
    });

    winSlots.push({
      mesh: f1Mesh,
      face: 'back',
      x: f1CenterX,
      y: baseTopY + H1 * 0.58,
      z: f1CenterZ,
      w: 0.52,
      h: 0.58,
      vBar: true
    });

    var chimOv = overrides.chimney;
    var chimHostTarget = (chimOv && chimOv.wall) ? resolveHostMesh(chimOv.wall) : (hasFloor2 ? upperMesh : f1Mesh);
    var chimFaceTarget = (chimOv && chimOv.face) ? chimOv.face : (p.chimneySide === 'left' ? 'left' : (p.chimneySide === 'right' ? 'right' : 'back'));

    var placedWins = 0;
    for (var wi = 0; wi < winSlots.length && placedWins < winCount; wi++) {
      var winId = 'window-' + placedWins;
      var wOv = overrides[winId];
      var origSl = winSlots[wi];
      var sl = {
        mesh: origSl.mesh,
        face: origSl.face,
        x: origSl.x,
        y: origSl.y,
        z: origSl.z,
        w: origSl.w,
        h: origSl.h,
        vBar: origSl.vBar
      };

      if (wOv) {
        if (wOv.wall) sl.mesh = resolveHostMesh(wOv.wall);
        if (wOv.face) sl.face = wOv.face;
        var wc = getWallCenter(sl.mesh);
        sl.x = wc.cx;
        sl.z = wc.cz;
        if (wOv.u !== undefined) {
          if (sl.face === 'front' || sl.face === 'back') sl.x = wOv.u;
          else sl.z = wOv.u;
        }
        if (wOv.y !== undefined) sl.y = wOv.y;
        sl.w = clamp(sl.w * (wOv.scaleW !== undefined ? wOv.scaleW : 1), 0.28, 1.35);
        sl.h = clamp(sl.h * (wOv.scaleH !== undefined ? wOv.scaleH : 1), 0.3, 1.45);
      } else {
        if (p.chimneyEnabled && sl.mesh === chimHostTarget && sl.face === chimFaceTarget) {
          var faceSpan = (sl.face === 'back' || sl.face === 'front')
            ? (sl.mesh === f2MeshRef ? uW : W)
            : (sl.mesh === f2MeshRef ? uD : D);
          if (faceSpan < 1.85) {
            continue;
          }
          var shiftAmt = Math.min(0.55, faceSpan * 0.22);
          if (sl.face === 'left' || sl.face === 'right') {
            sl.z += shiftAmt;
          } else if (sl.face === 'back') {
            sl.x -= shiftAmt;
          }
        }

        var uCheck = (sl.face === 'front' || sl.face === 'back') ? sl.x : sl.z;
        if (hasObstacleOverlap(
          sl.mesh,
          sl.face,
          uCheck - sl.w * 0.5 - 0.1,
          uCheck + sl.w * 0.5 + 0.1,
          sl.y - sl.h * 0.5 - 0.1,
          sl.y + sl.h * 0.5 + 0.1
        )) {
          continue;
        }
      }

      var uCoordPre = (sl.face === 'front' || sl.face === 'back') ? sl.x : sl.z;
      var win = createWindow(THREE, {
        width: sl.w,
        height: sl.h,
        skew: (placedWins % 2 === 0 ? 1 : -1) * skewAmt,
        verticalBar: sl.vBar,
        colorTimber: p.colorTimber,
        colorWindow: p.colorWindow,
        clayMode: clay,
        seed: seed + placedWins * 23
      });
      var wHit = probeWallSurface(sl.mesh, sl.face, sl.x, sl.y, sl.z, sl.w, sl.h);
      win.position.set(wHit.x, wHit.y, wHit.z);
      win.rotation.order = 'YXZ';
      win.rotation.y = wHit.ry;
      win.rotation.x = wHit.tiltX * 0.85;
      win.userData.partId = winId;
      win.userData.partKind = 'window';
      win.userData.partLabel = 'Jendela #' + (placedWins + 1);
      win.userData.outAxis = 'z';
      win.userData.partExtent = {
        wall: (sl.mesh.userData && sl.mesh.userData.wallKey) || 'f1',
        face: sl.face,
        u: uCoordPre,
        y: sl.y,
        halfU: sl.w * 0.5 + 0.04,
        halfY: sl.h * 0.5 + 0.04
      };
      root.add(win);
      addObstacle(sl.mesh, sl.face, uCoordPre, sl.y, sl.w * 0.5 + 0.18, sl.h * 0.5 + 0.18, winId, sl.w * 0.47, sl.h * 0.47);
      placedWins++;
    }

    // 8. Crooked Bent Chimney (adaptive to deformed wall, wing, windows/obstacles, overrides & actual roof bounding box)
    if (p.chimneyEnabled && hostRoofGroup) {
      hostRoofGroup.updateMatrixWorld(true);
      var roofBox = new THREE.Box3().setFromObject(hostRoofGroup);
      var roofMinY = Math.min(roofEaveY, roofBox.min.y);

      var hostMesh = chimHostTarget;
      var hostCenter = getWallCenter(hostMesh);
      var anchorX = hostMesh === f1Mesh ? f1CenterX : hostCenter.cx;
      var anchorZ = hostMesh === f1Mesh ? f1CenterZ : hostCenter.cz;
      var chimFace = chimFaceTarget;
      var chimScale = clamp(chimOv && chimOv.scale !== undefined ? chimOv.scale : 1, 0.55, 1.75);

      var baseAnchorY;
      var minAllowedY;
      if (hostMesh === f2MeshRef) {
        minAllowedY = f2BaseYVal + 0.34;
        baseAnchorY = clamp(Math.min(f2BaseYVal + uH * 0.56, roofMinY - 0.46), minAllowedY, roofMinY - 0.3);
      } else if (hostMesh === wMeshRef) {
        minAllowedY = baseTopY + 0.32;
        baseAnchorY = clamp(baseTopY + wh * 0.55, minAllowedY, baseTopY + wh - 0.25);
      } else if (hasFloor2) {
        minAllowedY = baseTopY + H1 * 0.45;
        baseAnchorY = Math.min(baseTopY + mainWallH * 0.62, roofMinY - 0.44);
      } else {
        minAllowedY = (p.wingEnabled && chimFace === p.wingSide && (f1TopY - (baseTopY + wh)) >= 0.78)
          ? (baseTopY + wh + 0.26)
          : (baseTopY + H1 * 0.38);
        baseAnchorY = clamp(Math.min(baseTopY + H1 * 0.62, roofMinY - 0.44), minAllowedY, roofMinY - 0.3);
      }

      var wallSpan = (chimFace === 'back' || chimFace === 'front')
        ? (hostMesh === f2MeshRef ? uW : (hostMesh === wMeshRef ? ww : W))
        : (hostMesh === f2MeshRef ? uD : (hostMesh === wMeshRef ? wd : D));
      var baseU = (chimFace === 'back' || chimFace === 'front') ? anchorX : anchorZ;
      var maxUOffset = Math.max(0.12, wallSpan * 0.5 - 0.32);

      var wingLowConflict = hostMesh === f1Mesh && !hasFloor2 && p.wingEnabled && chimFace === p.wingSide && (f1TopY - (baseTopY + wh)) < 0.78;
      var wingSafeMaxZ = wingCenterZ - wd * 0.62 - 0.24;

      var chosenU = baseU;
      var anchorY = baseAnchorY;

      if (chimOv && (chimOv.u !== undefined || chimOv.y !== undefined)) {
        chosenU = chimOv.u !== undefined ? chimOv.u : baseU;
        anchorY = chimOv.y !== undefined ? chimOv.y : baseAnchorY;
      } else {
        var rawUCands = [
          baseU - 0.08,
          baseU - Math.min(maxUOffset, wallSpan * 0.24),
          baseU - maxUOffset,
          baseU + Math.min(maxUOffset, wallSpan * 0.24),
          baseU + maxUOffset,
          baseU
        ];
        var candUs = [];
        for (var ci = 0; ci < rawUCands.length; ci++) {
          var cuVal = clamp(rawUCands[ci], baseU - maxUOffset, baseU + maxUOffset);
          if (wingLowConflict && chimFace !== 'back' && chimFace !== 'front') {
            cuVal = Math.max(f1CenterZ - D * 0.36, Math.min(cuVal, wingSafeMaxZ));
          }
          var dup = false;
          for (var di = 0; di < candUs.length; di++) {
            if (Math.abs(candUs[di] - cuVal) < 0.03) { dup = true; break; }
          }
          if (!dup) candUs.push(cuVal);
        }

        var candYs = [
          baseAnchorY,
          clamp(baseAnchorY + 0.26, minAllowedY, roofMinY - 0.28),
          clamp(baseAnchorY - 0.26, minAllowedY, roofMinY - 0.28)
        ];

        chosenU = candUs[0];
        var foundClear = false;
        for (var yi = 0; yi < candYs.length && !foundClear; yi++) {
          var cy = candYs[yi];
          for (var ui = 0; ui < candUs.length; ui++) {
            var cuTest = candUs[ui];
            if (!hasObstacleOverlap(hostMesh, chimFace, cuTest - 0.26, cuTest + 0.26, cy - 0.32, cy + 0.32)) {
              chosenU = cuTest;
              anchorY = cy;
              foundClear = true;
              break;
            }
          }
        }
      }

      var chimZ = (chimFace === 'back' || chimFace === 'front') ? anchorZ : chosenU;
      var chimProbeX = (chimFace === 'back' || chimFace === 'front') ? chosenU : anchorX;
      var cHit = probeWallSurface(hostMesh, chimFace, chimProbeX, anchorY, chimZ, 0.28 * chimScale, 0.38 * chimScale);

      var outReach = 0.5;
      var scaleMargin = 0.22 + 0.12 * chimScale;
      if (chimFace === 'left') {
        outReach = Math.max(0.36, cHit.x - roofBox.min.x + scaleMargin);
      } else if (chimFace === 'right') {
        outReach = Math.max(0.36, roofBox.max.x - cHit.x + scaleMargin);
      } else if (chimFace === 'front') {
        outReach = Math.max(0.36, roofBox.max.z - cHit.z + scaleMargin);
      } else {
        outReach = Math.max(0.36, cHit.z - roofBox.min.z + scaleMargin);
      }

      var eaveClearY = Math.max(0.24, roofMinY - anchorY);
      var topRiseY = Math.max(
        eaveClearY + 0.76 * chimScale,
        roofEaveY + Math.min(p.roofPitch * 0.85, 1.15) - anchorY
      );

      var chim = createBentChimney(THREE, {
        bend: p.chimneyBend,
        outReach: outReach,
        eaveClearY: eaveClearY,
        topRiseY: topRiseY,
        scale: chimScale,
        colorStone: p.colorStone,
        clayMode: clay,
        seed: seed + 511
      });

      if (chimFace === 'left' || chimFace === 'right') {
        chim.position.set(cHit.x, anchorY, chimZ);
      } else {
        chim.position.set(chimProbeX, anchorY, cHit.z);
      }
      chim.rotation.y = outAxisXRotation(chimFace);
      chim.userData.partId = 'chimney';
      chim.userData.partKind = 'chimney';
      chim.userData.partLabel = 'Cerobong Asap';
      chim.userData.outAxis = 'x';
      chim.userData.partExtent = {
        wall: (hostMesh.userData && hostMesh.userData.wallKey) || 'f1',
        face: chimFace,
        u: chosenU,
        y: anchorY,
        halfU: 0.2 * chimScale,
        halfY: 0.24 * chimScale
      };
      root.add(chim);
      var cu = (chimFace === 'back' || chimFace === 'front') ? chimProbeX : chimZ;
      addObstacle(hostMesh, chimFace, cu, anchorY + 0.05, 0.28 * chimScale, 0.34 * chimScale, 'chimney', 0.16 * chimScale, 0.18 * chimScale);
    }

    // 9. Hanging Tavern Signboard (mounted cleanly on unobstructed side wall or overridden wall)
    if (p.signEnabled) {
      var signOv = overrides.sign;
      var signScale = clamp(signOv && signOv.scale !== undefined ? signOv.scale : 1, 0.55, 1.75);
      var sign = createHangingSign(THREE, {
        colorTimber: p.colorTimber,
        colorAccent: p.colorAccent,
        clayMode: clay,
        seed: seed + 613
      });
      var signHost = (signOv && signOv.wall) ? resolveHostMesh(signOv.wall) : (hasFloor2 ? upperMesh : f1Mesh);
      var signWallCenter = getWallCenter(signHost);
      var signFace = (signOv && signOv.face) ? signOv.face : ((p.chimneyEnabled && chimFaceTarget === 'right') ? 'left' : 'right');
      var defaultSignY = hasFloor2
        ? (f2MeshRef ? (f2BaseYVal + uH * 0.72) : (baseTopY + mainWallH * 0.68))
        : (baseTopY + H1 * 0.82);
      var defaultSignU = hasFloor2 ? (upperAnchorZ + (f2MeshRef ? uD : D) * 0.1) : (D * 0.1);
      var signU = (signOv && signOv.u !== undefined) ? signOv.u : defaultSignU;
      var sy = (signOv && signOv.y !== undefined) ? signOv.y : defaultSignY;
      var sx = (signFace === 'front' || signFace === 'back') ? signU : signWallCenter.cx;
      var sz = (signFace === 'front' || signFace === 'back') ? signWallCenter.cz : signU;
      var sHit = probeWallSurface(signHost, signFace, sx, sy, sz, 0.2 * signScale, 0.2 * signScale);
      sign.position.set(sHit.x, sy, sHit.z);
      sign.rotation.y = outAxisXRotation(signFace);
      sign.scale.setScalar(signScale);
      sign.userData.partId = 'sign';
      sign.userData.partKind = 'sign';
      sign.userData.partLabel = 'Papan Gantung';
      sign.userData.outAxis = 'x';
      sign.userData.partExtent = {
        wall: (signHost.userData && signHost.userData.wallKey) || 'f1',
        face: signFace,
        u: signU,
        y: sy,
        halfU: 0.16 * signScale,
        halfY: 0.22 * signScale
      };
      root.add(sign);
      addObstacle(signHost, signFace, signU, sy - 0.12 * signScale, 0.22 * signScale, 0.25 * signScale, 'sign', 0.13 * signScale, 0.16 * signScale);
    }

    // 10. Wall Lantern (mounted beside doorway/corner or overridden wall)
    if (p.lanternEnabled) {
      var lantOv = overrides.lantern;
      var lantScale = clamp(lantOv && lantOv.scale !== undefined ? lantOv.scale : 1, 0.55, 1.75);
      var lant = createLantern(THREE, {
        colorTimber: p.colorTimber,
        colorWindow: p.colorWindow,
        clayMode: clay,
        seed: seed + 719
      });
      var lantHost = (lantOv && lantOv.wall) ? resolveHostMesh(lantOv.wall) : doorWallMesh;
      var lantWallCenter = getWallCenter(lantHost);
      var lantFace = (lantOv && lantOv.face) ? lantOv.face : ((lantOv && lantOv.wall) ? 'front' : doorFace);
      var defaultLantU = (lantHost === wMeshRef && doorTargetWing)
        ? (wingCenterX - wingDir * (ww * 0.34))
        : (doorU + (wingDir > 0 ? 1 : -1) * (doorW * 0.65));
      var defaultLantY = (doorTargetWing && lantHost === wMeshRef) ? (baseTopY + wh * 0.72) : (doorBaseY + H1 * 0.62);
      var lantU = (lantOv && lantOv.u !== undefined) ? lantOv.u : defaultLantU;
      var ly = (lantOv && lantOv.y !== undefined) ? lantOv.y : defaultLantY;
      var lx = (lantFace === 'front' || lantFace === 'back') ? lantU : lantWallCenter.cx;
      var lz = (lantFace === 'front' || lantFace === 'back') ? lantWallCenter.cz : lantU;
      var lHit = probeWallSurface(lantHost, lantFace, lx, ly, lz, 0.15 * lantScale, 0.15 * lantScale);
      var lNorm = faceNormal2D(lantFace);
      lant.position.set(lHit.x - lNorm[0] * 0.04 * lantScale, ly, lHit.z - lNorm[1] * 0.04 * lantScale);
      lant.rotation.y = outAxisXRotation(lantFace);
      lant.scale.setScalar(lantScale);
      lant.userData.partId = 'lantern';
      lant.userData.partKind = 'lantern';
      lant.userData.partLabel = 'Lampu Dinding';
      lant.userData.outAxis = 'x';
      lant.userData.partExtent = {
        wall: (lantHost.userData && lantHost.userData.wallKey) || 'f1',
        face: lantFace,
        u: lantU,
        y: ly,
        halfU: 0.055 * lantScale,
        halfY: 0.12 * lantScale
      };
      root.add(lant);
      addObstacle(lantHost, lantFace, lantU, ly, 0.24 * lantScale, 0.28 * lantScale, 'lantern', 0.045 * lantScale, 0.11 * lantScale);
    }

    // Compute tight part-to-part overlaps
    var overlappedParts = [];
    for (var oi = 0; oi < obstacles.length; oi++) {
      var oa = obstacles[oi];
      if (oa.partId === 'wing-junction' || oa.partId === 'quoin') continue;
      for (var oj = 0; oj < obstacles.length; oj++) {
        if (oi === oj) continue;
        var ob = obstacles[oj];
        if (ob.partId === oa.partId || ob.partId === 'quoin') continue;
        if (oa.mesh === ob.mesh && oa.face === ob.face) {
          if (oa.tightUMax > ob.tightUMin && oa.tightUMin < ob.tightUMax && oa.tightYMax > ob.tightYMin && oa.tightYMin < ob.tightYMax) {
            if (overlappedParts.indexOf(oa.partId) < 0) overlappedParts.push(oa.partId);
          }
        }
      }
    }

    // 11. Stone Plinth Skirt & Adaptive Wall Quoins (never overlap windows, doors, balcony, wing, or each other!)
    if (p.plinthEnabled) {
      var stoneFaces = [
        { face: 'front', len: W * 0.98 },
        { face: 'back', len: W * 0.98 },
        { face: 'left', len: D * 0.98 },
        { face: 'right', len: D * 0.98 }
      ];
      stoneFaces.forEach(function (sf, fi) {
        var cnt = 4;
        for (var si = 0; si < cnt; si++) {
          var bw = (sf.len / cnt) * (0.88 + rng() * 0.24);
          var bh = 0.24 + rng() * 0.16;
          var bd = 0.22 + rng() * 0.05;
          var sg = new THREE.BoxGeometry(bw, bh, bd, 1, 1, 1);
          sg = deformOrganic(sg, { width: bw, height: bh, depth: bd, flare: 0.06, wobble: 0.01, seed: seed + fi * 41 + si });
          bakeColor(THREE, sg, p.colorStone, (rng() - 0.5) * 0.09, clay, 0.02);
          var sm = new THREE.Mesh(sg, wallMat);
          var offset = -sf.len * 0.5 + (si + 0.5) * (sf.len / cnt);
          var px = sf.face === 'front' ? offset : (sf.face === 'back' ? -offset : 0);
          var pz = sf.face === 'right' ? -offset : (sf.face === 'left' ? offset : 0);
          var py = baseTopY + bh * 0.45;
          var hit = probeWallSurface(f1Mesh, sf.face, px, py, pz, bw * 0.7, bh * 0.7);
          sm.position.set(hit.x, hit.y, hit.z);
          sm.rotation.order = 'YXZ';
          sm.rotation.y = hit.ry + (rng() - 0.5) * 0.06;
          sm.rotation.x = hit.tiltX * 0.6;
          sm.rotation.z = (rng() - 0.5) * 0.04;
          sm.castShadow = true;
          sm.receiveShadow = true;
          root.add(sm);
        }
      });
    }

    var quoins = clamp(Math.round(p.quoinsCount || 0), 0, 20);
    for (var qi = 0; qi < quoins; qi++) {
      var onUpper = !!(hasFloor2 && f2MeshRef && qi % 2 === 1);
      var qHostMesh = (onUpper && f2MeshRef) ? f2MeshRef : f1Mesh;
      var qw = 0.19 + rng() * 0.12;
      var qh = 0.095 + rng() * 0.05;
      var qd = 0.15;

      var tW = onUpper ? uW : W;
      var tD = onUpper ? uD : D;
      var tH = onUpper ? uH : mainWallH;
      var baseY = onUpper ? f2BaseYVal : baseTopY;
      var offX = onUpper ? (f1TopX + uOffX) : f1CenterX;
      var offZ = onUpper ? (f1TopZ + uOffZ) : f1CenterZ;
      var yLo = baseY + (onUpper ? 0.22 : 0.42);
      var yHi = baseY + tH * (onUpper && !g2 ? 0.78 : 0.84);

      for (var attempt = 0; attempt < 22; attempt++) {
        var faceIdx = (qi + attempt) % 3;
        var qFace = faceIdx === 0 ? 'front' : (faceIdx === 1 ? 'right' : 'left');
        var uSpan = qFace === 'front' ? tW : tD;
        var uCenter = qFace === 'front' ? offX : offZ;
        var uCand = uCenter + (rng() - 0.5) * uSpan * 0.74;
        var qy = yLo + rng() * Math.max(0.15, yHi - yLo);

        var uMargin = qw * 0.5 + 0.07;
        var yMargin = qh * 0.5 + 0.07;
        if (hasObstacleOverlap(qHostMesh, qFace, uCand - uMargin, uCand + uMargin, qy - yMargin, qy + yMargin)) {
          continue;
        }

        var qProbeX = qFace === 'front' ? uCand : offX;
        var qProbeZ = qFace === 'front' ? offZ : uCand;
        var qHit = probeWallSurface(qHostMesh, qFace, qProbeX, qy, qProbeZ, qw, qh);
        if (!qHit.hit) continue;

        var qg = new THREE.BoxGeometry(qw, qh, qd, 1, 1, 1).toNonIndexed();
        qg.computeVertexNormals();
        bakeColor(THREE, qg, p.colorStone, 0.04 + (rng() - 0.5) * 0.07, clay, 0.02);
        var qm = new THREE.Mesh(qg, wallMat);
        qm.position.set(qHit.x, qHit.y, qHit.z);
        qm.rotation.order = 'YXZ';
        qm.rotation.y = qHit.ry;
        qm.rotation.x = qHit.tiltX * 0.85;
        qm.rotation.z = (rng() - 0.5) * 0.08;
        qm.castShadow = true;
        qm.receiveShadow = true;
        root.add(qm);
        addObstacle(qHostMesh, qFace, uCand, qy, uMargin, yMargin);
        break;
      }
    }

    // 12. Base Ground Boulders, Stepping Stones & Spiky Plants
    var foliage = clamp(Number(p.foliageDensity) || 0, 0, 1);
    if (foliage > 0.05) {
      var rockCount = Math.round(2 + foliage * 4);
      var cornerSpots = [
        [-W * 0.62, D * 0.62],
        [W * 0.52, D * 0.64],
        [W * 0.52 + (p.wingEnabled ? ww * 0.7 : 0.25), D * 0.62],
        [-W * 0.66, -D * 0.45],
        [W * 0.68, -D * 0.42],
        [0, D * 0.85]
      ];
      for (var ri = 0; ri < Math.min(rockCount, cornerSpots.length); ri++) {
        var rSize = 0.14 + rng() * 0.16;
        var rgRaw = new THREE.DodecahedronGeometry(rSize, 0);
        var rg = rgRaw.index ? rgRaw.toNonIndexed() : rgRaw;
        rg.computeVertexNormals();
        bakeColor(THREE, rg, p.colorStone, (rng() - 0.5) * 0.08, clay, 0.03);
        var rm = new THREE.Mesh(rg, wallMat);
        rm.position.set(
          cornerSpots[ri][0] + (rng() - 0.5) * 0.22,
          baseTopY + rSize * 0.55,
          cornerSpots[ri][1] + (rng() - 0.5) * 0.2
        );
        rm.scale.set(1 + rng() * 0.4, 0.72 + rng() * 0.4, 1 + rng() * 0.3);
        rm.rotation.set(rng(), rng(), rng());
        rm.castShadow = true;
        rm.receiveShadow = true;
        root.add(rm);
      }

      var plantCount = Math.round(2 + foliage * 4);
      var plantSpots = [
        [-W * 0.72, D * 0.72],
        [W * 0.34, D * 0.76],
        [W * 0.55 + (p.wingEnabled ? ww * 0.82 : 0.35), D * 0.58],
        [-W * 0.74, -D * 0.2],
        [W * 0.65, -D * 0.55],
        [-W * 0.22, D * 0.82]
      ];
      for (var pi = 0; pi < Math.min(plantCount, plantSpots.length); pi++) {
        var pl = createSpikyPlant(THREE, {
          colorFoliage: p.colorFoliage,
          clayMode: clay,
          scale: 0.8 + rng() * 0.55,
          seed: seed + 900 + pi * 17
        });
        pl.position.set(
          plantSpots[pi][0] + (rng() - 0.5) * 0.15,
          baseTopY,
          plantSpots[pi][1] + (rng() - 0.5) * 0.15
        );
        root.add(pl);
      }
    }

    // Center X/Z nicely and ground exact min.y to y = 0
    root.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(root);
    var cx = (box.min.x + box.max.x) * 0.5;
    var cz = (box.min.z + box.max.z) * 0.5;
    var minY = box.min.y;
    for (var ci = 0; ci < root.children.length; ci++) {
      root.children[ci].position.x -= cx;
      root.children[ci].position.y -= minY;
      root.children[ci].position.z -= cz;
    }

    var wallMeshes = [f1Mesh];
    if (f2MeshRef) wallMeshes.push(f2MeshRef);
    if (wMeshRef) wallMeshes.push(wMeshRef);

    root.userData.houseMaker = {
      version: 1,
      params: JSON.parse(JSON.stringify(p))
    };
    root.userData.centerOffset = { x: cx, y: minY, z: cz };
    root.userData.wallMeshes = wallMeshes;
    root.userData.obstacles = obstacles;
    root.userData.overlappedParts = overlappedParts;

    return root;
  }

  function findSelectablePart(obj) {
    var curr = obj;
    while (curr) {
      if (curr.userData && typeof curr.userData.partId === 'string') {
        return curr;
      }
      if (curr.userData && curr.userData.houseMaker) break;
      curr = curr.parent;
    }
    return null;
  }

  function findHousePartById(houseGroup, partId) {
    if (!houseGroup || !partId) return null;
    var found = null;
    houseGroup.traverse(function (ch) {
      if (!found && ch.userData && ch.userData.partId === partId) {
        found = ch;
      }
    });
    return found;
  }

  function tintPartGroup(partGrp, mode) {
    partGrp.traverse(function (ch) {
      if (!ch.isMesh || !ch.material) return;
      var mats = Array.isArray(ch.material) ? ch.material : [ch.material];
      for (var i = 0; i < mats.length; i++) {
        var m = mats[i];
        if (!m || !m.color || !m.emissive) continue;
        if (!m.userData._origHighlight) {
          m.userData._origHighlight = {
            colorHex: m.color.getHex(),
            emissiveHex: m.emissive.getHex(),
            emissiveIntensity: m.emissiveIntensity || 0
          };
        }
        var orig = m.userData._origHighlight;
        if (mode === 'none') {
          m.color.setHex(orig.colorHex);
          m.emissive.setHex(orig.emissiveHex);
          m.emissiveIntensity = orig.emissiveIntensity;
        } else if (mode === 'red') {
          m.color.setHex(0xff7777);
          m.emissive.setHex(0xff1e1e);
          m.emissiveIntensity = 0.72;
        } else if (mode === 'valid') {
          m.color.setHex(orig.colorHex);
          m.emissive.setHex(0x16a34a);
          m.emissiveIntensity = 0.36;
        } else {
          m.color.setHex(orig.colorHex);
          m.emissive.setHex(0x2563eb);
          m.emissiveIntensity = 0.28;
        }
      }
    });
  }

  function setPartHighlight(houseGroup, selectedPartId, mode, alwaysRedIds) {
    if (!houseGroup) return;
    var reds = alwaysRedIds || [];
    houseGroup.traverse(function (ch) {
      if (!ch.userData || typeof ch.userData.partId !== 'string') return;
      var pid = ch.userData.partId;
      if (pid === selectedPartId) {
        tintPartGroup(ch, mode || 'selected');
      } else if (reds.indexOf(pid) >= 0) {
        tintPartGroup(ch, 'red');
      } else {
        tintPartGroup(ch, 'none');
      }
    });
  }

  function evaluateWallDrop(THREE_LIB, houseGroup, partId, hitPointWorld, hitNormalWorld, hitMesh) {
    var THREE = THREE_LIB || global.THREE;
    if (!THREE || !houseGroup || !hitMesh) return null;
    var partGrp = findHousePartById(houseGroup, partId);
    var wallKey = hitMesh.userData && hitMesh.userData.wallKey;
    var wallMeta = hitMesh.userData && hitMesh.userData.wallMeta;
    if (!partGrp || !wallKey || !wallMeta) return null;

    var partKind = partGrp.userData.partKind;
    if (partKind === 'wing') return null;
    var partExtent = partGrp.userData.partExtent || {};
    var halfU = partExtent.halfU || 0.25;
    var halfY = partExtent.halfY || 0.28;
    var yIsBase = !!partExtent.yIsBase;

    houseGroup.updateMatrixWorld(true);
    var centerOffset = houseGroup.userData.centerOffset || { x: 0, y: 0, z: 0 };

    var localPt = houseGroup.worldToLocal(hitPointWorld.clone());
    var preX = localPt.x + centerOffset.x;
    var preY = localPt.y + centerOffset.y;
    var preZ = localPt.z + centerOffset.z;

    var qWorld = new THREE.Quaternion();
    houseGroup.getWorldQuaternion(qWorld);
    var invQ = qWorld.clone().inverse ? qWorld.clone().inverse() : qWorld.clone().invert();
    var localNorm = hitNormalWorld.clone().applyQuaternion(invQ);
    var face;
    if (Math.abs(localNorm.x) >= Math.abs(localNorm.z)) {
      face = localNorm.x >= 0 ? 'right' : 'left';
    } else {
      face = localNorm.z >= 0 ? 'front' : 'back';
    }

    var spanU = (face === 'front' || face === 'back') ? wallMeta.spanX : wallMeta.spanZ;
    var centerU = (face === 'front' || face === 'back') ? wallMeta.cx : wallMeta.cz;
    var rawU = (face === 'front' || face === 'back') ? preX : preZ;

    var minU = centerU - spanU * 0.5 + halfU + 0.04;
    var maxU = centerU + spanU * 0.5 - halfU - 0.04;
    var wallTooNarrow = minU > maxU;
    var clampedU = wallTooNarrow ? centerU : clamp(rawU, minU, maxU);

    var clampedY, obsCenterY;
    var wallTooShort = false;
    if (yIsBase) {
      clampedY = wallMeta.minY;
      obsCenterY = wallMeta.minY + halfY;
      if (wallMeta.maxY - wallMeta.minY < halfY * 2 + 0.06) wallTooShort = true;
    } else {
      var minY = wallMeta.minY + halfY + 0.08;
      var maxY = wallMeta.maxY - halfY - 0.08;
      wallTooShort = minY > maxY;
      clampedY = wallTooShort ? (wallMeta.minY + wallMeta.maxY) * 0.5 : clamp(preY, minY, maxY);
      obsCenterY = clampedY;
    }

    var obstacles = houseGroup.userData.obstacles || [];
    var overlap = wallTooNarrow || wallTooShort;
    var reason = overlap ? 'Ukuran dinding ini terlalu sempit untuk part ini.' : '';

    if (!overlap) {
      var tMinU = clampedU - halfU;
      var tMaxU = clampedU + halfU;
      var tMinY = obsCenterY - halfY;
      var tMaxY = obsCenterY + halfY;
      for (var i = 0; i < obstacles.length; i++) {
        var o = obstacles[i];
        if (o.partId === partId || o.partId === 'quoin') continue;
        if (o.wallKey === wallKey && o.face === face) {
          if (tMaxU > o.tightUMin && tMinU < o.tightUMax && tMaxY > o.tightYMin && tMinY < o.tightYMax) {
            overlap = true;
            reason = 'Overlap dengan part lain! Geser ke area dinding yang kosong.';
            break;
          }
        }
      }
    }

    var probePostX = ((face === 'front' || face === 'back') ? clampedU : wallMeta.cx) - centerOffset.x;
    var probePostY = obsCenterY - centerOffset.y;
    var probePostZ = ((face === 'front' || face === 'back') ? wallMeta.cz : clampedU) - centerOffset.z;

    var nx = 0, nz = 0, ryZ = 0;
    if (face === 'front') { nx = 0; nz = 1; ryZ = 0; }
    else if (face === 'back') { nx = 0; nz = -1; ryZ = Math.PI; }
    else if (face === 'right') { nx = 1; nz = 0; ryZ = Math.PI * 0.5; }
    else { nx = -1; nz = 0; ryZ = -Math.PI * 0.5; }

    var rayLocalOrigin = new THREE.Vector3(probePostX + nx * 6.0, probePostY, probePostZ + nz * 6.0);
    var rayWorldOrigin = houseGroup.localToWorld(rayLocalOrigin);
    var rayWorldDir = new THREE.Vector3(-nx, 0, -nz).applyQuaternion(qWorld).normalize();

    var rc = new THREE.Raycaster(rayWorldOrigin, rayWorldDir);
    var surfHits = rc.intersectObject(hitMesh, false);
    var posLocal = new THREE.Vector3(probePostX, clampedY - centerOffset.y, probePostZ);
    if (surfHits.length > 0) {
      var spLocal = houseGroup.worldToLocal(surfHits[0].point.clone());
      var offsetOut = partKind === 'lantern' ? -0.04 : (partKind === 'door' ? 0.01 : 0.005);
      posLocal = new THREE.Vector3(
        (face === 'left' || face === 'right') ? spLocal.x + nx * offsetOut : probePostX,
        clampedY - centerOffset.y,
        (face === 'front' || face === 'back') ? spLocal.z + nz * offsetOut : probePostZ
      );
    }

    var outAxis = partGrp.userData.outAxis || 'z';
    var rotY = outAxis === 'x'
      ? (face === 'left' ? Math.PI : (face === 'right' ? 0 : (face === 'front' ? -Math.PI * 0.5 : Math.PI * 0.5)))
      : ryZ;

    return {
      valid: !overlap,
      overlap: overlap,
      reason: reason,
      wall: wallKey,
      face: face,
      u: +clampedU.toFixed(3),
      y: +clampedY.toFixed(3),
      posLocal: posLocal,
      rotY: rotY
    };
  }

  function randomizeParams(baseParams) {
    var p = mergeParams(baseParams);
    var seed = Math.floor(Math.random() * 99999) + 1;
    var r = mulberry32(seed);
    var palKeys = Object.keys(PALETTES);
    var palKey = palKeys[Math.floor(r() * palKeys.length)];
    var pal = PALETTES[palKey];

    p.seed = seed;
    p.width = +(1.9 + r() * 1.1).toFixed(2);
    p.depth = +(1.8 + r() * 0.9).toFixed(2);
    p.height1 = +(1.6 + r() * 0.7).toFixed(2);
    p.floors = r() > 0.25 ? 2 : 1;
    p.gable1 = r() > 0.4;
    p.gable2 = r() > 0.4;
    p.floorTrim = r() > 0.35;
    p.upperScale = +(0.65 + r() * 0.35).toFixed(2);
    p.upperHeight = +(1.5 + r() * 0.85).toFixed(2);
    p.upperOffsetX = 0;
    p.upperOffsetZ = 0;
    p.wingEnabled = r() > 0.2;
    p.wingSide = r() > 0.5 ? 'right' : 'left';
    p.wingWidth = +(0.95 + r() * 0.55).toFixed(2);
    p.wingDepth = +(1.15 + r() * 0.55).toFixed(2);
    p.wingHeight = +(1.15 + r() * 0.45).toFixed(2);
    p.leanX = +((r() - 0.5) * 0.22).toFixed(3);
    p.leanZ = +((r() - 0.5) * 0.18).toFixed(3);
    p.flare = +(0.08 + r() * 0.16).toFixed(3);
    p.bulge = +(0.04 + r() * 0.08).toFixed(3);
    p.wobble = +(0.035 + r() * 0.045).toFixed(3);
    p.roofPitch = +(1.05 + r() * 0.65).toFixed(2);
    p.roofSag = +(0.06 + r() * 0.14).toFixed(3);
    p.shingleRows = 3 + Math.floor(r() * 3);
    p.shingleChaos = +(0.25 + r() * 0.45).toFixed(2);
    p.chimneyEnabled = r() > 0.15;
    p.chimneySide = ['left', 'right', 'back'][Math.floor(r() * 3)];
    p.chimneyBend = +(0.25 + r() * 0.45).toFixed(2);
    p.balconyEnabled = p.floors === 2 && r() > 0.25;
    p.doorSide = p.wingEnabled && r() > 0.35 ? 'wing' : 'front';
    p.windowCount = 3 + Math.floor(r() * 3);
    p.windowSkew = +(0.02 + r() * 0.08).toFixed(3);
    p.signEnabled = r() > 0.3;
    p.lanternEnabled = r() > 0.2;
    p.palette = palKey;
    p.colorWall = pal.colorWall;
    p.colorRoof = pal.colorRoof;
    p.colorTimber = pal.colorTimber;
    p.colorStone = pal.colorStone;
    p.colorAccent = pal.colorAccent;
    p.colorWindow = pal.colorWindow;
    p.colorFoliage = pal.colorFoliage;
    p.partOverrides = undefined;
    return p;
  }

  /**
   * Generates a standalone Wavefront .OBJ string with vertex normals and RGB vertex colors
   */
  function exportOBJ(group, THREE_LIB) {
    var THREE = THREE_LIB || global.THREE;
    if (!group || !THREE) return '';
    group.updateMatrixWorld(true);
    var lines = ['# ChubbyHouseMaker OBJ Export', 'o ' + (group.name || 'ChubbyHouse')];
    var vOffset = 1;
    var vnOffset = 1;
    var v = new THREE.Vector3();
    var n = new THREE.Vector3();
    var nm = new THREE.Matrix3();

    group.traverse(function (ch) {
      if (!ch.isMesh || !ch.geometry || !ch.geometry.attributes.position) return;
      var geom = ch.geometry;
      var pos = geom.attributes.position;
      var norm = geom.attributes.normal;
      var col = geom.attributes.color;
      var idx = geom.index;
      var mw = ch.matrixWorld;
      nm.getNormalMatrix(mw);

      lines.push('g ' + (ch.name || 'part_' + vOffset));
      var i;
      for (i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mw);
        if (col) {
          lines.push(
            'v ' + v.x.toFixed(5) + ' ' + v.y.toFixed(5) + ' ' + v.z.toFixed(5) + ' ' +
            col.getX(i).toFixed(4) + ' ' + col.getY(i).toFixed(4) + ' ' + col.getZ(i).toFixed(4)
          );
        } else {
          lines.push('v ' + v.x.toFixed(5) + ' ' + v.y.toFixed(5) + ' ' + v.z.toFixed(5));
        }
      }
      if (norm) {
        for (i = 0; i < norm.count; i++) {
          n.fromBufferAttribute(norm, i).applyMatrix3(nm).normalize();
          lines.push('vn ' + n.x.toFixed(5) + ' ' + n.y.toFixed(5) + ' ' + n.z.toFixed(5));
        }
      }
      var triCount = idx ? idx.count : pos.count;
      for (i = 0; i < triCount; i += 3) {
        var a = idx ? idx.getX(i) : i;
        var b = idx ? idx.getX(i + 1) : i + 1;
        var c = idx ? idx.getX(i + 2) : i + 2;
        if (norm) {
          lines.push(
            'f ' + (vOffset + a) + '//' + (vnOffset + a) + ' ' +
            (vOffset + b) + '//' + (vnOffset + b) + ' ' +
            (vOffset + c) + '//' + (vnOffset + c)
          );
        } else {
          lines.push('f ' + (vOffset + a) + ' ' + (vOffset + b) + ' ' + (vOffset + c));
        }
      }
      vOffset += pos.count;
      if (norm) vnOffset += norm.count;
    });
    return lines.join('\n');
  }

  var CRC_TBL = (function () {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) c = CRC_TBL[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function buildStoreZip(entries) {
    var te = new TextEncoder();
    var locals = [], centrals = [], offset = 0, cSize = 0, i;
    for (i = 0; i < entries.length; i++) {
      var e = entries[i];
      var nameB = te.encode(e.name);
      var data = typeof e.data === 'string' ? te.encode(e.data) : e.data;
      var crc = crc32(data);
      var sz = data.length;

      var lh = new Uint8Array(30 + nameB.length + sz);
      var lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, sz, true);
      lv.setUint32(22, sz, true);
      lv.setUint16(26, nameB.length, true);
      lh.set(nameB, 30);
      lh.set(data, 30 + nameB.length);
      locals.push(lh);

      var ch = new Uint8Array(46 + nameB.length);
      var cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, sz, true);
      cv.setUint32(24, sz, true);
      cv.setUint16(28, nameB.length, true);
      cv.setUint32(42, offset, true);
      ch.set(nameB, 46);
      centrals.push(ch);
      offset += lh.length;
      cSize += ch.length;
    }
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cSize, true);
    ev.setUint32(16, offset, true);
    var total = new Uint8Array(offset + cSize + 22);
    var p = 0;
    for (i = 0; i < locals.length; i++) { total.set(locals[i], p); p += locals[i].length; }
    for (i = 0; i < centrals.length; i++) { total.set(centrals[i], p); p += centrals[i].length; }
    total.set(eocd, p);
    return total;
  }

  function exportOBJZip(group, baseName, THREE_LIB) {
    var THREE = THREE_LIB || global.THREE;
    if (!group || !THREE) return new Uint8Array(0);
    var safeBase = (baseName || group.name || 'chubby_house').replace(/[^a-zA-Z0-9_-]+/g, '_');
    var mtlName = safeBase + '.mtl';
    var objName = safeBase + '.obj';
    group.updateMatrixWorld(true);
    var objLines = ['# ChubbyHouseMaker Colored OBJ + MTL Export', 'mtllib ' + mtlName, 'o ' + safeBase];
    var materials = {};
    var vOffset = 1, vnOffset = 1;
    var v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();

    group.traverse(function (ch) {
      if (!ch.isMesh || !ch.geometry || !ch.geometry.attributes.position) return;
      var geom = ch.geometry, pos = geom.attributes.position, norm = geom.attributes.normal, col = geom.attributes.color, idx = geom.index;
      var mw = ch.matrixWorld;
      nm.getNormalMatrix(mw);
      var mat = Array.isArray(ch.material) ? ch.material[0] : ch.material;
      var avgR = 0.8, avgG = 0.76, avgB = 0.72, i;
      if (col && col.count > 0) {
        var sr = 0, sg = 0, sb = 0;
        for (i = 0; i < col.count; i++) { sr += col.getX(i); sg += col.getY(i); sb += col.getZ(i); }
        avgR = clamp(sr / col.count, 0, 1);
        avgG = clamp(sg / col.count, 0, 1);
        avgB = clamp(sb / col.count, 0, 1);
      }
      var er = 0, eg = 0, eb = 0;
      if (mat && mat.emissive && mat.emissiveIntensity > 0) {
        er = clamp(mat.emissive.r * mat.emissiveIntensity, 0, 1);
        eg = clamp(mat.emissive.g * mat.emissiveIntensity, 0, 1);
        eb = clamp(mat.emissive.b * mat.emissiveIntensity, 0, 1);
      }
      var hexKey =
        ('0' + Math.round(avgR * 255).toString(16)).slice(-2) +
        ('0' + Math.round(avgG * 255).toString(16)).slice(-2) +
        ('0' + Math.round(avgB * 255).toString(16)).slice(-2) +
        (er + eg + eb > 0.01 ? '_glow' : '');
      var matKey = 'Mat_' + hexKey;
      if (!materials[matKey]) materials[matKey] = { r: avgR, g: avgG, b: avgB, er: er, eg: eg, eb: eb };

      objLines.push('g part_' + vOffset);
      objLines.push('usemtl ' + matKey);
      for (i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mw);
        if (col) {
          objLines.push('v ' + v.x.toFixed(5) + ' ' + v.y.toFixed(5) + ' ' + v.z.toFixed(5) + ' ' + col.getX(i).toFixed(4) + ' ' + col.getY(i).toFixed(4) + ' ' + col.getZ(i).toFixed(4));
        } else {
          objLines.push('v ' + v.x.toFixed(5) + ' ' + v.y.toFixed(5) + ' ' + v.z.toFixed(5));
        }
      }
      if (norm) {
        for (i = 0; i < norm.count; i++) {
          n.fromBufferAttribute(norm, i).applyMatrix3(nm).normalize();
          objLines.push('vn ' + n.x.toFixed(5) + ' ' + n.y.toFixed(5) + ' ' + n.z.toFixed(5));
        }
      }
      var triCount = idx ? idx.count : pos.count;
      for (i = 0; i < triCount; i += 3) {
        var a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2;
        if (norm) objLines.push('f ' + (vOffset + a) + '//' + (vnOffset + a) + ' ' + (vOffset + b) + '//' + (vnOffset + b) + ' ' + (vOffset + c) + '//' + (vnOffset + c));
        else objLines.push('f ' + (vOffset + a) + ' ' + (vOffset + b) + ' ' + (vOffset + c));
      }
      vOffset += pos.count;
      if (norm) vnOffset += norm.count;
    });

    var mtlLines = ['# ChubbyHouseMaker Material Library'];
    for (var mk in materials) {
      var m = materials[mk];
      mtlLines.push('newmtl ' + mk, 'Ka 0.120 0.120 0.120', 'Kd ' + m.r.toFixed(4) + ' ' + m.g.toFixed(4) + ' ' + m.b.toFixed(4), 'Ks 0.040 0.040 0.040');
      if (m.er + m.eg + m.eb > 0.01) mtlLines.push('Ke ' + m.er.toFixed(4) + ' ' + m.eg.toFixed(4) + ' ' + m.eb.toFixed(4));
      mtlLines.push('Ns 16.0', 'd 1.0', 'illum 2', '');
    }
    return buildStoreZip([
      { name: objName, data: objLines.join('\n') + '\n' },
      { name: mtlName, data: mtlLines.join('\n') }
    ]);
  }

  /**
   * Compact zero-dependency glTF 2.0 binary (.glb) writer preserving vertex colors & emissive glow (r128 compatible)
   */
  function exportGLB(group, THREE_LIB) {
    var THREE = THREE_LIB || global.THREE;
    if (!group || !THREE) return new Uint8Array(0);
    group.updateMatrixWorld(true);
    var v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    var binChunks = [], binByteLen = 0;
    var bufferViews = [], accessors = [], meshes = [], materials = [], matMap = {};

    function pushBin(typedArr) {
      var u8 = new Uint8Array(typedArr.buffer, typedArr.byteOffset, typedArr.byteLength);
      var pad = (4 - (u8.byteLength % 4)) % 4;
      var out = pad ? new Uint8Array(u8.byteLength + pad) : u8;
      if (pad) out.set(u8);
      var offset = binByteLen;
      binChunks.push(out);
      binByteLen += out.byteLength;
      return { offset: offset, length: u8.byteLength };
    }

    function getMatIndex(mat) {
      var rough = (mat && typeof mat.roughness === 'number') ? mat.roughness : 0.82;
      var metal = (mat && typeof mat.metalness === 'number') ? mat.metalness : 0.04;
      var er = 0, eg = 0, eb = 0;
      if (mat && mat.emissive && mat.emissiveIntensity > 0) {
        er = clamp(mat.emissive.r * mat.emissiveIntensity, 0, 1);
        eg = clamp(mat.emissive.g * mat.emissiveIntensity, 0, 1);
        eb = clamp(mat.emissive.b * mat.emissiveIntensity, 0, 1);
      }
      var key = rough.toFixed(2) + '_' + metal.toFixed(2) + '_' + er.toFixed(2) + '_' + eg.toFixed(2) + '_' + eb.toFixed(2);
      if (matMap[key] !== undefined) return matMap[key];
      var mObj = {
        pbrMetallicRoughness: {
          baseColorFactor: [1, 1, 1, 1],
          roughnessFactor: rough,
          metallicFactor: metal
        }
      };
      if (er + eg + eb > 0.01) mObj.emissiveFactor = [er, eg, eb];
      var idx = materials.length;
      materials.push(mObj);
      matMap[key] = idx;
      return idx;
    }

    var buckets = [];
    group.traverse(function (ch) {
      if (!ch.isMesh || !ch.geometry || !ch.geometry.attributes.position) return;
      var g = ch.geometry.index ? ch.geometry.toNonIndexed() : ch.geometry;
      var pos = g.attributes.position, norm = g.attributes.normal, col = g.attributes.color;
      var count = pos.count;
      if (!count) return;
      var mat = Array.isArray(ch.material) ? ch.material[0] : ch.material;
      var matIdx = getMatIndex(mat);
      if (!buckets[matIdx]) {
        buckets[matIdx] = { posChunks: [], normChunks: [], colChunks: [], totalVerts: 0 };
      }
      var b = buckets[matIdx];
      var mw = ch.matrixWorld;
      nm.getNormalMatrix(mw);

      var posArr = new Float32Array(count * 3);
      var i;
      for (i = 0; i < count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mw);
        posArr[i * 3] = v.x; posArr[i * 3 + 1] = v.y; posArr[i * 3 + 2] = v.z;
      }
      b.posChunks.push(posArr);

      var nArr = new Float32Array(count * 3);
      if (norm) {
        for (i = 0; i < count; i++) {
          n.fromBufferAttribute(norm, i).applyMatrix3(nm).normalize();
          nArr[i * 3] = n.x; nArr[i * 3 + 1] = n.y; nArr[i * 3 + 2] = n.z;
        }
      }
      b.normChunks.push(nArr);

      var cArr = new Float32Array(count * 3);
      if (col) {
        for (i = 0; i < count; i++) {
          // Convert sRGB vertex color in r128 to linear for glTF COLOR_0
          cArr[i * 3] = Math.pow(clamp(col.getX(i), 0, 1), 2.2);
          cArr[i * 3 + 1] = Math.pow(clamp(col.getY(i), 0, 1), 2.2);
          cArr[i * 3 + 2] = Math.pow(clamp(col.getZ(i), 0, 1), 2.2);
        }
      } else {
        for (i = 0; i < count * 3; i++) cArr[i] = 1;
      }
      b.colChunks.push(cArr);
      b.totalVerts += count;
    });

    function concatFloats(chunks, totalFloats) {
      var out = new Float32Array(totalFloats);
      var off = 0, ci;
      for (ci = 0; ci < chunks.length; ci++) {
        out.set(chunks[ci], off);
        off += chunks[ci].length;
      }
      return out;
    }

    var primitives = [];
    for (var bi = 0; bi < buckets.length; bi++) {
      var bk = buckets[bi];
      if (!bk || !bk.totalVerts) continue;
      var mPos = concatFloats(bk.posChunks, bk.totalVerts * 3);
      var mNorm = concatFloats(bk.normChunks, bk.totalVerts * 3);
      var mCol = concatFloats(bk.colChunks, bk.totalVerts * 3);

      var min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (var vi = 0; vi < bk.totalVerts; vi++) {
        var px = mPos[vi * 3], py = mPos[vi * 3 + 1], pz = mPos[vi * 3 + 2];
        if (px < min[0]) min[0] = px; if (py < min[1]) min[1] = py; if (pz < min[2]) min[2] = pz;
        if (px > max[0]) max[0] = px; if (py > max[1]) max[1] = py; if (pz > max[2]) max[2] = pz;
      }

      var pv = pushBin(mPos);
      var pView = bufferViews.length;
      bufferViews.push({ buffer: 0, byteOffset: pv.offset, byteLength: pv.length, target: 34962 });
      var pAcc = accessors.length;
      accessors.push({ bufferView: pView, componentType: 5126, count: bk.totalVerts, type: 'VEC3', min: min, max: max });

      var nv = pushBin(mNorm);
      var nView = bufferViews.length;
      bufferViews.push({ buffer: 0, byteOffset: nv.offset, byteLength: nv.length, target: 34962 });
      var nAcc = accessors.length;
      accessors.push({ bufferView: nView, componentType: 5126, count: bk.totalVerts, type: 'VEC3' });

      var cv = pushBin(mCol);
      var cView = bufferViews.length;
      bufferViews.push({ buffer: 0, byteOffset: cv.offset, byteLength: cv.length, target: 34962 });
      var cAcc = accessors.length;
      accessors.push({ bufferView: cView, componentType: 5126, count: bk.totalVerts, type: 'VEC3' });

      primitives.push({
        attributes: { POSITION: pAcc, NORMAL: nAcc, COLOR_0: cAcc },
        material: bi
      });
    }

    meshes.push({ name: group.name || 'ChubbyHouse', primitives: primitives });
    var gltfJson = {
      asset: { version: '2.0', generator: 'ChubbyHouseMaker' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, name: group.name || 'ChubbyHouse' }],
      meshes: meshes,
      materials: materials,
      bufferViews: bufferViews,
      accessors: accessors,
      buffers: [{ byteLength: binByteLen }]
    };

    var te = new TextEncoder();
    var jsonBytesRaw = te.encode(JSON.stringify(gltfJson));
    var jsonPad = (4 - (jsonBytesRaw.byteLength % 4)) % 4;
    var jsonBytes = new Uint8Array(jsonBytesRaw.byteLength + jsonPad);
    jsonBytes.set(jsonBytesRaw);
    for (var jp = 0; jp < jsonPad; jp++) jsonBytes[jsonBytesRaw.byteLength + jp] = 0x20;

    var totalLen = 12 + 8 + jsonBytes.byteLength + 8 + binByteLen;
    var glb = new Uint8Array(totalLen);
    var dv = new DataView(glb.buffer);
    dv.setUint32(0, 0x46546c67, true);
    dv.setUint32(4, 2, true);
    dv.setUint32(8, totalLen, true);
    dv.setUint32(12, jsonBytes.byteLength, true);
    dv.setUint32(16, 0x4e4f534a, true);
    glb.set(jsonBytes, 20);
    var binHeaderOff = 20 + jsonBytes.byteLength;
    dv.setUint32(binHeaderOff, binByteLen, true);
    dv.setUint32(binHeaderOff + 4, 0x004e4942, true);
    var bp = binHeaderOff + 8;
    for (var bi = 0; bi < binChunks.length; bi++) {
      glb.set(binChunks[bi], bp);
      bp += binChunks[bi].byteLength;
    }
    return glb;
  }

  // ===== AUTO-INTEGRATION WITH CHUBBYEDITOR DOM =====
  function initChubbyEditorTab() {
    var nav = document.getElementById('nav');
    var side = document.getElementById('side');
    if (!nav || !side || typeof THREE === 'undefined' || typeof scene === 'undefined') return;

    // Ensure #tab-house section exists
    var pane = document.getElementById('tab-house');
    if (!pane) {
      pane = document.createElement('section');
      pane.className = 'tab';
      pane.id = 'tab-house';
      pane.hidden = true;
      side.appendChild(pane);
    }

    // Ensure nav button exists
    if (!nav.querySelector('button[data-tab="house"]')) {
      var navBtn = document.createElement('button');
      navBtn.dataset.tab = 'house';
      navBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M9.5 20v-5.5h5V20"/></svg>Rumah';
      nav.appendChild(navBtn);
      navBtn.onclick = function () {
        var tabs = ['spn', 'ter', 'tex', 'scu', 'obj', 'gen', 'opt', 'house'];
        var wasOpen = !document.body.classList.contains('closed');
        var same = document.body.dataset.tab === 'house';
        var nextOpen = same ? !wasOpen : true;
        document.body.dataset.tab = 'house';
        document.body.classList.toggle('closed', !nextOpen);
        tabs.forEach(function (t) {
          var el = document.getElementById('tab-' + t);
          if (el) el.hidden = (t !== 'house');
        });
        nav.querySelectorAll('button').forEach(function (b) {
          b.classList.toggle('on', nextOpen && b.dataset.tab === 'house');
        });
        if (typeof tc !== 'undefined' && tc) tc.detach();
        if (window.__objSync) window.__objSync('house');
      };
    }

    var state = mergeParams({});
    var hmSelPart = null;
    var hmMoveMode = false;
    var hmLiveOverlap = false;
    var hmLiveWarning = '';

    var hmView = document.getElementById('view');
    var hmCard = null;
    if (hmView) {
      hmCard = document.createElement('div');
      hmCard.id = 'hm_part_card';
      hmCard.style.cssText = 'position:absolute;left:10px;top:10px;z-index:8;width:248px;background:var(--panel,#fff);color:var(--text,#16181d);border:1px solid var(--line,#dcdfe5);border-radius:8px;box-shadow:var(--sh,0 6px 20px rgba(0,0,0,.22));padding:10px;font-size:12px;display:none';
      ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'click'].forEach(function (evName) {
        hmCard.addEventListener(evName, function (ev) {
          ev.stopPropagation();
        });
      });
      hmView.appendChild(hmCard);
    }

    function syncHouseHighlights() {
      for (var i = 0; i < objs.length; i++) {
        var o = objs[i];
        if (!o || !o.userData || !o.userData.houseMaker) continue;
        var ovList = o.userData.overlappedParts || [];
        if (typeof sel !== 'undefined' && o === sel && hmSelPart) {
          var isRed = hmLiveOverlap || ovList.indexOf(hmSelPart.partId) >= 0;
          setPartHighlight(o, hmSelPart.partId, isRed ? 'red' : (hmMoveMode ? 'valid' : 'selected'), ovList);
        } else {
          setPartHighlight(o, null, 'none', ovList);
        }
      }
    }

    function restorePreviewTransform() {
      if (typeof sel === 'undefined' || !sel || !hmSelPart) return;
      var partGrp = findHousePartById(sel, hmSelPart.partId);
      if (partGrp && partGrp.userData._previewBasePos) {
        partGrp.position.copy(partGrp.userData._previewBasePos);
        partGrp.rotation.y = partGrp.userData._previewBaseRotY;
        delete partGrp.userData._previewBasePos;
        delete partGrp.userData._previewBaseRotY;
      }
    }

    function clearPartSelection() {
      restorePreviewTransform();
      hmSelPart = null;
      hmMoveMode = false;
      hmLiveOverlap = false;
      hmLiveWarning = '';
      syncHouseHighlights();
      renderPartCard();
    }

    function renderPartCard() {
      if (!hmCard) return;
      if (!hmSelPart || typeof sel === 'undefined' || !sel || !sel.userData || !sel.userData.houseMaker) {
        hmCard.style.display = 'none';
        hmCard.innerHTML = '';
        return;
      }
      var partGrp = findHousePartById(sel, hmSelPart.partId);
      if (!partGrp) {
        hmSelPart = null;
        hmMoveMode = false;
        hmCard.style.display = 'none';
        hmCard.innerHTML = '';
        return;
      }

      hmCard.style.display = 'block';
      var ovMap = state.partOverrides || {};
      var ov = ovMap[hmSelPart.partId] || {};
      var ovList = sel.userData.overlappedParts || [];
      var isRed = hmLiveOverlap || ovList.indexOf(hmSelPart.partId) >= 0;

      var html =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;border-bottom:1px solid var(--line,#dcdfe5);padding-bottom:6px;margin-bottom:8px">' +
          '<div>' +
            '<div style="font-size:10px;opacity:.65;font-weight:700;text-transform:uppercase">Detail Terpilih</div>' +
            '<div style="font-weight:700;font-size:12px">' + hmSelPart.partLabel + '</div>' +
          '</div>' +
          '<button type="button" id="hmc_close" style="min-height:24px;padding:2px 7px;font-size:11px">✕</button>' +
        '</div>';

      if (isRed) {
        html += '<div style="background:#fef2f2;border:1px solid #fca5a5;color:#b91c1c;border-radius:6px;padding:6px 8px;margin-bottom:8px;font-size:11px;line-height:1.35;font-weight:600">' +
          (hmLiveWarning || 'Part ini overlap / bertabrakan dengan part lain! Pindahkan ke area dinding kosong atau perkecil ukurannya.') +
          '</div>';
      } else if (hmMoveMode) {
        html += '<div style="background:#eff6ff;border:1px solid #bfdbfe;color:#1d4ed8;border-radius:6px;padding:6px 8px;margin-bottom:8px;font-size:11px;line-height:1.35">' +
          'Arahkan &amp; klik tembok (Lt.1 / Lt.2 / Sayap) untuk memindahkan part.' +
          '</div>';
      }

      function cardSlider(id, label, val, min, max, step) {
        return '<div style="margin-bottom:6px">' +
          '<div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:2px"><span>' + label + '</span><span id="' + id + '_v">' + (+val).toFixed(2) + '</span></div>' +
          '<input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" style="width:100%;margin:0">' +
        '</div>';
      }

      if (hmSelPart.partKind === 'window' || hmSelPart.partKind === 'door') {
        html += cardSlider('hmc_sw', 'Lebar', ov.scaleW !== undefined ? ov.scaleW : 1, 0.55, 1.8, 0.05);
        html += cardSlider('hmc_sh', 'Tinggi', ov.scaleH !== undefined ? ov.scaleH : 1, 0.55, 1.8, 0.05);
      } else if (hmSelPart.partKind === 'chimney' || hmSelPart.partKind === 'sign' || hmSelPart.partKind === 'lantern') {
        html += cardSlider('hmc_sc', 'Ukuran', ov.scale !== undefined ? ov.scale : 1, 0.55, 1.75, 0.05);
      } else if (hmSelPart.partKind === 'balcony') {
        var bVal = ov.scaleW !== undefined ? ov.scaleW : (ov.scale !== undefined ? ov.scale : 1);
        html += cardSlider('hmc_bw', 'Lebar Balkon', bVal, 0.6, 1.75, 0.05);
      } else if (hmSelPart.partKind === 'wing') {
        html += '<div style="display:flex;gap:4px;margin-bottom:6px">' +
          '<button type="button" id="hmc_wl" class="' + (state.wingSide === 'left' ? 'on' : '') + '" style="flex:1;min-height:28px;padding:3px 6px;font-size:11px">Sisi Kiri</button>' +
          '<button type="button" id="hmc_wr" class="' + (state.wingSide === 'right' ? 'on' : '') + '" style="flex:1;min-height:28px;padding:3px 6px;font-size:11px">Sisi Kanan</button>' +
        '</div>';
        html += cardSlider('hmc_ww', 'Lebar Sayap', state.wingWidth, 0.75, 2.2, 0.05);
        html += cardSlider('hmc_wd', 'Panjang Sayap', state.wingDepth, 0.85, 2.4, 0.05);
        html += cardSlider('hmc_wh', 'Tinggi Sayap', state.wingHeight, 0.9, 2.2, 0.05);
      }

      html += '<div style="display:flex;gap:6px;margin-top:6px">';
      if (hmSelPart.partKind !== 'wing') {
        html += '<button type="button" id="hmc_move" class="' + (hmMoveMode ? 'on' : '') + '" style="flex:1;min-height:30px;padding:4px 8px;font-size:11px;font-weight:600">' +
          (hmMoveMode ? 'Batal Pindah' : 'Pindah ke Tembok') + '</button>';
      }
      if (ovMap[hmSelPart.partId] || hmSelPart.partKind === 'wing') {
        html += '<button type="button" id="hmc_reset" style="min-height:30px;padding:4px 8px;font-size:11px">Reset' + (hmSelPart.partKind === 'wing' ? ' Sayap' : '') + '</button>';
      }
      html += '</div>';

      hmCard.innerHTML = html;

      document.getElementById('hmc_close').onclick = clearPartSelection;

      function updateOv(patch) {
        if (!state.partOverrides) state.partOverrides = {};
        var cur = state.partOverrides[hmSelPart.partId] || {};
        for (var pk in patch) cur[pk] = patch[pk];
        state.partOverrides[hmSelPart.partId] = cur;
        updateSelectedHouse(true);
      }

      function bindCardRange(id, cb) {
        var el = document.getElementById(id);
        var valEl = document.getElementById(id + '_v');
        if (!el) return;
        el.oninput = function () {
          var v = parseFloat(el.value);
          if (valEl) valEl.textContent = v.toFixed(2);
          cb(v);
        };
      }

      bindCardRange('hmc_sw', function (v) { updateOv({ scaleW: v }); });
      bindCardRange('hmc_sh', function (v) { updateOv({ scaleH: v }); });
      bindCardRange('hmc_sc', function (v) { updateOv({ scale: v }); });
      bindCardRange('hmc_bw', function (v) { updateOv({ scaleW: v }); });
      bindCardRange('hmc_ww', function (v) { state.wingWidth = v; updateSelectedHouse(true); });
      bindCardRange('hmc_wd', function (v) { state.wingDepth = v; updateSelectedHouse(true); });
      bindCardRange('hmc_wh', function (v) { state.wingHeight = v; updateSelectedHouse(true); });

      var btnWl = document.getElementById('hmc_wl');
      var btnWr = document.getElementById('hmc_wr');
      if (btnWl) btnWl.onclick = function () { state.wingSide = 'left'; updateSelectedHouse(true); };
      if (btnWr) btnWr.onclick = function () { state.wingSide = 'right'; updateSelectedHouse(true); };

      var btnMove = document.getElementById('hmc_move');
      if (btnMove) {
        btnMove.onclick = function () {
          if (hmMoveMode) {
            restorePreviewTransform();
            hmLiveOverlap = false;
            hmLiveWarning = '';
          }
          hmMoveMode = !hmMoveMode;
          syncHouseHighlights();
          renderPartCard();
        };
      }

      var btnReset = document.getElementById('hmc_reset');
      if (btnReset) {
        btnReset.onclick = function () {
          if (hmSelPart.partKind === 'wing') {
            state.wingWidth = 1.25;
            state.wingDepth = 1.45;
            state.wingHeight = 1.38;
          } else if (state.partOverrides) {
            delete state.partOverrides[hmSelPart.partId];
            if (!Object.keys(state.partOverrides).length) state.partOverrides = undefined;
          }
          hmMoveMode = false;
          hmLiveOverlap = false;
          hmLiveWarning = '';
          updateSelectedHouse(true);
        };
      }
    }

    function getTerrainHeightAt(x, z) {
      try {
        var F = window.__getF && window.__getF();
        if (!F || !F.GX || !F.GZ || !F.Y) return 0;
        var X = F.GX, Z = F.GZ, W = X.length, H = Z.length;
        if (x < X[0] || x > X[W - 1] || z < Z[0] || z > Z[H - 1]) return 0;
        var i = 0, hi = W - 1;
        while (hi - i > 1) { var m = (i + hi) >> 1; if (X[m] <= x) i = m; else hi = m; }
        var j = 0; hi = H - 1;
        while (hi - j > 1) { var m2 = (j + hi) >> 1; if (Z[m2] <= z) j = m2; else hi = m2; }
        var u = (x - X[i]) / (X[i + 1] - X[i]);
        var v = (z - Z[j]) / (Z[j + 1] - Z[j]);
        var a = F.Y[j * W + i], b = F.Y[j * W + i + 1], c = F.Y[(j + 1) * W + i], d = F.Y[(j + 1) * W + i + 1];
        return u + v <= 1 ? a + u * (b - a) + v * (c - a) : d + (1 - u) * (c - d) + (1 - v) * (b - d);
      } catch (e) {
        return 0;
      }
    }

    function spawnHouse() {
      var group = buildHouse(state, THREE);
      var count = objs.filter(function (o) { return o && o.userData && o.userData.houseMaker; }).length + 1;
      group.name = 'Rumah ' + count;
      var y = getTerrainHeightAt(0, 0);
      group.position.set(0, y, 0);
      scene.add(group);
      objs.push(group);
      select(group);
      clearPartSelection();
      setStatus('Rumah dipasang ke scene! Klik detail (jendela/pintu/cerobong/sayap) untuk edit.');
    }

    function updateSelectedHouse(keepPartCard) {
      if (typeof sel === 'undefined' || !sel || !sel.userData || !sel.userData.houseMaker) {
        setStatus('Pilih rumah dulu di scene atau klik "Pasang Rumah Baru".');
        return;
      }
      var oldPos = sel.position.clone();
      var oldRot = sel.rotation.clone();
      var oldScale = sel.scale.clone();
      var oldName = sel.name;
      var idx = objs.indexOf(sel);
      try { if (typeof tc !== 'undefined' && tc) tc.detach(); } catch (e) {}
      scene.remove(sel);
      sel.traverse(function (ch) { if (ch.isMesh && ch.geometry) ch.geometry.dispose(); });

      var next = buildHouse(state, THREE);
      next.name = oldName;
      next.position.copy(oldPos);
      next.rotation.copy(oldRot);
      next.scale.copy(oldScale);
      scene.add(next);
      if (idx >= 0) objs[idx] = next;
      else objs.push(next);
      select(next);
      if (!keepPartCard) {
        hmSelPart = null;
        hmMoveMode = false;
      }
      hmLiveOverlap = false;
      hmLiveWarning = '';
      syncHouseHighlights();
      renderPartCard();
      setStatus('Rumah terpilih diperbarui.');
    }

    // Interactive viewport raycasting in ChubbyEditor (detail selection + wall-move + red overlap warning)
    if (hmView && typeof cam !== 'undefined' && typeof renderer !== 'undefined') {
      var hmRay = new THREE.Raycaster();
      var hmMouse = new THREE.Vector2();
      var hmDownPos = { x: 0, y: 0 };
      var hmPointerDown = false;

      function updateHmRay(e) {
        var r = renderer.domElement.getBoundingClientRect();
        hmMouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        hmRay.setFromCamera(hmMouse, cam);
      }

      hmView.addEventListener('pointerdown', function (e) {
        if (hmCard && hmCard.contains(e.target)) return;
        hmDownPos = { x: e.clientX, y: e.clientY };
        hmPointerDown = true;
      });

      hmView.addEventListener('pointermove', function (e) {
        if (hmCard && hmCard.contains(e.target)) return;
        if (hmPointerDown) return;
        if (!hmMoveMode || !hmSelPart || hmSelPart.partKind === 'wing') return;
        if (typeof sel === 'undefined' || !sel || !sel.userData || !sel.userData.houseMaker) return;

        updateHmRay(e);
        var wallMeshes = sel.userData.wallMeshes || [];
        var hits = hmRay.intersectObjects(wallMeshes, false);
        if (hits.length > 0) {
          var hit = hits[0];
          var hitMesh = hit.object;
          var nWorld = hit.face
            ? hit.face.normal.clone().transformDirection(hitMesh.matrixWorld)
            : new THREE.Vector3(0, 0, 1);
          var ev = evaluateWallDrop(THREE, sel, hmSelPart.partId, hit.point, nWorld, hitMesh);
          if (ev) {
            var partGrp = findHousePartById(sel, hmSelPart.partId);
            if (partGrp) {
              if (!partGrp.userData._previewBasePos) {
                partGrp.userData._previewBasePos = partGrp.position.clone();
                partGrp.userData._previewBaseRotY = partGrp.rotation.y;
              }
              partGrp.position.copy(ev.posLocal);
              partGrp.rotation.y = ev.rotY;
            }
            hmLiveOverlap = ev.overlap;
            hmLiveWarning = ev.overlap ? ev.reason : '';
            syncHouseHighlights();
            renderPartCard();
          }
        }
      });

      hmView.addEventListener('pointerup', function (e) {
        hmPointerDown = false;
        if (hmCard && hmCard.contains(e.target)) return;
        if (typeof tc !== 'undefined' && tc && tc.dragging) return;
        if (Math.hypot(e.clientX - hmDownPos.x, e.clientY - hmDownPos.y) > 6) return;

        updateHmRay(e);

        if (hmMoveMode && hmSelPart && hmSelPart.partKind !== 'wing' && typeof sel !== 'undefined' && sel && sel.userData && sel.userData.houseMaker) {
          var wallMeshes = sel.userData.wallMeshes || [];
          var whits = hmRay.intersectObjects(wallMeshes, false);
          if (whits.length > 0) {
            var hit = whits[0];
            var hitMesh = hit.object;
            var nWorld = hit.face
              ? hit.face.normal.clone().transformDirection(hitMesh.matrixWorld)
              : new THREE.Vector3(0, 0, 1);
            var ev = evaluateWallDrop(THREE, sel, hmSelPart.partId, hit.point, nWorld, hitMesh);
            if (ev) {
              if (ev.overlap) {
                hmLiveOverlap = true;
                hmLiveWarning = ev.reason || 'Overlap dengan part lain! Pilih posisi dinding kosong.';
                syncHouseHighlights();
                renderPartCard();
                return;
              }
              if (!state.partOverrides) state.partOverrides = {};
              var prevOv = state.partOverrides[hmSelPart.partId] || {};
              state.partOverrides[hmSelPart.partId] = {
                wall: ev.wall,
                face: ev.face,
                u: ev.u,
                y: ev.y,
                scaleW: prevOv.scaleW,
                scaleH: prevOv.scaleH,
                scale: prevOv.scale
              };
              hmMoveMode = false;
              hmLiveOverlap = false;
              hmLiveWarning = '';
              updateSelectedHouse(true);
              return;
            }
          }
          restorePreviewTransform();
          hmMoveMode = false;
          hmLiveOverlap = false;
          hmLiveWarning = '';
          syncHouseHighlights();
          renderPartCard();
          return;
        }

        // Standard click: check if selected house & clicked a selectable detail part
        if (typeof sel !== 'undefined' && sel && sel.userData && sel.userData.houseMaker) {
          state = mergeParams(sel.userData.houseMaker.params);
          if (sel.userData.houseMaker.params && sel.userData.houseMaker.params.partOverrides) {
            state.partOverrides = JSON.parse(JSON.stringify(sel.userData.houseMaker.params.partOverrides));
          } else {
            state.partOverrides = undefined;
          }
          renderPanel();

          var hits = hmRay.intersectObject(sel, true);
          if (hits.length > 0) {
            var hitPart = findSelectablePart(hits[0].object);
            if (hitPart) {
              hmSelPart = {
                partId: hitPart.userData.partId,
                partKind: hitPart.userData.partKind,
                partLabel: hitPart.userData.partLabel || 'Detail'
              };
              hmMoveMode = false;
              hmLiveOverlap = false;
              hmLiveWarning = '';
              syncHouseHighlights();
              renderPartCard();
              return;
            }
          }
        }

        clearPartSelection();
      });
    }

    function renderPanel() {
      var presetBtns = Object.keys(PRESETS).map(function (k) {
        return '<button type="button" data-hp="' + k + '" class="' + (state.preset === k ? 'on' : '') + '" style="flex:1;min-width:92px;padding:5px 6px;min-height:30px;font-size:11px">' + PRESETS[k].label + '</button>';
      }).join('');

      var palOpts = Object.keys(PALETTES).map(function (k) {
        return '<option value="' + k + '"' + (state.palette === k ? ' selected' : '') + '>' + PALETTES[k].name + '</option>';
      }).join('');

      pane.innerHTML =
        '<h4>House Maker (Anti-Kaku)</h4>' +
        '<p class="hint">Buat rumah 3D stylized organik bertingkat, genteng 3D tak beraturan, cerobong bengkok, dan detail clay.</p>' +
        '<div class="row" style="gap:6px;margin:6px 0">' +
          '<button type="button" id="hm_spawn" class="on" style="flex:1;font-weight:600">+ Pasang Rumah</button>' +
          '<button type="button" id="hm_update" style="flex:1">Update Terpilih</button>' +
        '</div>' +
        '<div class="row" style="gap:6px;margin:4px 0">' +
          '<button type="button" id="hm_rand" style="flex:1;font-weight:600">Acak OP!</button>' +
          '<button type="button" id="hm_glb" style="flex:1;font-weight:600">Download .GLB</button>' +
        '</div>' +
        '<div class="row" style="gap:6px;margin:4px 0">' +
          '<button type="button" id="hm_obj" style="flex:1">Download .OBJ + .MTL (.zip)</button>' +
        '</div>' +
        '<p class="hint" id="hm_msg" style="min-height:1.2em"></p>' +
        '<h4>Preset Gaya</h4>' +
        '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px">' + presetBtns + '</div>' +
        '<details open><summary>Bentuk &amp; Anti-Kaku</summary>' +
          '<div class="row"><label style="width:auto">Lantai</label><select id="hm_floors"><option value="1"' + (state.floors === 1 ? ' selected' : '') + '>1 Lantai</option><option value="2"' + (state.floors === 2 ? ' selected' : '') + '>2 Lantai Bertingkat</option></select></div>' +
          '<div class="row" style="gap:4px;margin:4px 0">' +
            '<button type="button" id="hm_gall" class="' + (state.gable1 && (state.floors < 2 || state.gable2) ? 'on' : '') + '" style="flex:1;font-size:11px;padding:4px">Semua Gabel</button>' +
            '<button type="button" id="hm_gnone" class="' + (!state.gable1 && (state.floors < 2 || !state.gable2) ? 'on' : '') + '" style="flex:1;font-size:11px;padding:4px">Tanpa Gabel</button>' +
          '</div>' +
          '<label class="chk"><input type="checkbox" id="hm_gable1"' + (state.gable1 ? ' checked' : '') + '> Gabel Lt.1 (Dinding Rata jika Off)</label>' +
          (state.floors >= 2
            ? '<label class="chk"><input type="checkbox" id="hm_gable2"' + (state.gable2 ? ' checked' : '') + '> Gabel Lt.2 (Dinding Rata jika Off)</label>' +
              '<label class="chk"><input type="checkbox" id="hm_ftrim"' + (state.floorTrim ? ' checked' : '') + '> Sekat Kayu Per Lantai</label>' +
              sliderRow('hm_uScale', 'Kedalaman Lt.2 (Mundur)', Math.min(1, state.upperScale), 0.55, 1.0, 0.02) +
              '<p class="hint">Kiri &amp; kanan Lt.2 selalu full sejajar Lt.1; perkecil Kedalaman agar Lt.2 mundur dan depannya diisi genteng.</p>'
            : '') +
          sliderRow('hm_width', 'Lebar Dasar', state.width, 1.4, 4.0, 0.05) +
          sliderRow('hm_depth', 'Panjang', state.depth, 1.4, 3.8, 0.05) +
          sliderRow('hm_height1', 'Tinggi Lt.1', state.height1, 1.2, 3.2, 0.05) +
          sliderRow('hm_flare', 'Flare Dinding (Taper)', state.flare, 0, 0.3, 0.01) +
          sliderRow('hm_bulge', 'Chubby Bulge', state.bulge, 0, 0.16, 0.005) +
          sliderRow('hm_leanX', 'Kemiringan X', state.leanX, -0.25, 0.25, 0.01) +
          sliderRow('hm_wobble', 'Wobble Organik', state.wobble, 0, 0.12, 0.005) +
          '<label class="chk"><input type="checkbox" id="hm_wing"' + (state.wingEnabled ? ' checked' : '') + '> Sayap Pintu Samping (Shed Roof)</label>' +
        '</details>' +
        '<details><summary>Atap &amp; Genteng 3D</summary>' +
          sliderRow('hm_roofPitch', 'Tinggi Atap', state.roofPitch, 0.6, 2.2, 0.05) +
          sliderRow('hm_roofSag', 'Kelengkungan Atap (Sag)', state.roofSag, 0, 0.28, 0.01) +
          sliderRow('hm_shingleRows', 'Baris Genteng 3D', state.shingleRows, 2, 6, 1) +
          sliderRow('hm_shingleChaos', 'Ketidakaturan Genteng', state.shingleChaos, 0, 1, 0.05) +
        '</details>' +
        '<details><summary>Detail Arsitektur</summary>' +
          '<label class="chk"><input type="checkbox" id="hm_chimney"' + (state.chimneyEnabled ? ' checked' : '') + '> Cerobong Bengkok</label>' +
          sliderRow('hm_chimneyBend', 'Lekuk Cerobong', state.chimneyBend, 0, 0.85, 0.05) +
          '<label class="chk"><input type="checkbox" id="hm_balcony"' + (state.balconyEnabled ? ' checked' : '') + '> Balkon Kayu Lt.2</label>' +
          '<label class="chk"><input type="checkbox" id="hm_sign"' + (state.signEnabled ? ' checked' : '') + '> Papan Nama Gantung</label>' +
          '<label class="chk"><input type="checkbox" id="hm_lantern"' + (state.lanternEnabled ? ' checked' : '') + '> Lentera Dinding</label>' +
          '<label class="chk"><input type="checkbox" id="hm_plinth"' + (state.plinthEnabled ? ' checked' : '') + '> Pondasi Batu &amp; Bata Dinding</label>' +
          '<label class="chk"><input type="checkbox" id="hm_slab"' + (state.baseSlabEnabled ? ' checked' : '') + '> Alas Tanah + Batu + Tanaman</label>' +
          sliderRow('hm_winCount', 'Jumlah Jendela', state.windowCount, 0, 6, 1) +
        '</details>' +
        '<details><summary>Warna &amp; Mode Clay</summary>' +
          '<label class="chk"><input type="checkbox" id="hm_clay"' + (state.clayMode ? ' checked' : '') + '> Mode Clay Sculpt (Monokrom)</label>' +
          '<div class="row"><label style="width:auto">Palet</label><select id="hm_pal">' + palOpts + '</select></div>' +
          '<div class="row"><label style="width:auto;flex:1">Dinding</label><input type="color" id="hm_cw" value="' + state.colorWall + '"></div>' +
          '<div class="row"><label style="width:auto;flex:1">Atap</label><input type="color" id="hm_cr" value="' + state.colorRoof + '"></div>' +
          '<div class="row"><label style="width:auto;flex:1">Kayu</label><input type="color" id="hm_ct" value="' + state.colorTimber + '"></div>' +
          '<div class="row"><label style="width:auto;flex:1">Batu</label><input type="color" id="hm_cs" value="' + state.colorStone + '"></div>' +
        '</details>';

      wirePanelEvents();
    }

    function sliderRow(id, label, val, min, max, step) {
      return '<div class="row"><label style="width:auto" id="' + id + '_l">' + label + ': ' + val + '</label></div>' +
        '<div class="row"><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"></div>';
    }

    function setStatus(txt) {
      var el = document.getElementById('hm_msg');
      if (el) el.textContent = txt;
    }

    function wirePanelEvents() {
      var onHouseSelectedUpdate = function () {
        if (typeof sel !== 'undefined' && sel && sel.userData && sel.userData.houseMaker) {
          updateSelectedHouse(true);
        }
      };

      document.getElementById('hm_spawn').onclick = spawnHouse;
      document.getElementById('hm_update').onclick = function () { updateSelectedHouse(true); };
      document.getElementById('hm_rand').onclick = function () {
        state = randomizeParams(state);
        renderPanel();
        if (typeof sel !== 'undefined' && sel && sel.userData && sel.userData.houseMaker) {
          updateSelectedHouse(false);
        } else {
          spawnHouse();
        }
      };
      document.getElementById('hm_glb').onclick = function () {
        var target = (typeof sel !== 'undefined' && sel && sel.userData && sel.userData.houseMaker) ? sel : buildHouse(state, THREE);
        if (target && target.userData && target.userData.houseMaker) setPartHighlight(target, null, 'none', []);
        var glbBytes = exportGLB(target, THREE);
        if (target === sel) syncHouseHighlights();
        var blob = new Blob([glbBytes], { type: 'model/gltf-binary' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = (target.name || 'chubby_house') + '.glb';
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        setStatus('File .GLB berwarna berhasil diunduh.');
      };
      document.getElementById('hm_obj').onclick = function () {
        var target = (typeof sel !== 'undefined' && sel && sel.userData && sel.userData.houseMaker) ? sel : buildHouse(state, THREE);
        if (target && target.userData && target.userData.houseMaker) setPartHighlight(target, null, 'none', []);
        var zipBytes = exportOBJZip(target, target.name || 'chubby_house', THREE);
        if (target === sel) syncHouseHighlights();
        var blob = new Blob([zipBytes], { type: 'application/zip' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = (target.name || 'chubby_house') + '_OBJ_MTL.zip';
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        setStatus('Paket .OBJ + .MTL (.zip) berhasil diunduh.');
      };

      pane.querySelectorAll('button[data-hp]').forEach(function (b) {
        b.onclick = function () {
          var key = b.dataset.hp;
          var patch = PRESETS[key].patch;
          state.preset = key;
          for (var k in patch) state[k] = patch[k];
          state.partOverrides = undefined;
          renderPanel();
          if (typeof sel !== 'undefined' && sel && sel.userData && sel.userData.houseMaker) {
            updateSelectedHouse(false);
          }
        };
      });

      function bindRange(id, label, prop, isInt) {
        var el = document.getElementById(id);
        var lbl = document.getElementById(id + '_l');
        if (!el) return;
        el.oninput = function () {
          var v = isInt ? parseInt(el.value, 10) : parseFloat(el.value);
          state[prop] = v;
          if (lbl) lbl.textContent = label + ': ' + v;
          onHouseSelectedUpdate();
        };
      }
      function bindChk(id, prop) {
        var el = document.getElementById(id);
        if (!el) return;
        el.onchange = function () {
          state[prop] = el.checked;
          onHouseSelectedUpdate();
        };
      }

      document.getElementById('hm_floors').onchange = function (e) {
        state.floors = parseInt(e.target.value, 10);
        renderPanel();
        onHouseSelectedUpdate();
      };
      var btnGall = document.getElementById('hm_gall');
      if (btnGall) {
        btnGall.onclick = function () {
          state.gable1 = true;
          state.gable2 = true;
          renderPanel();
          onHouseSelectedUpdate();
        };
      }
      var btnGnone = document.getElementById('hm_gnone');
      if (btnGnone) {
        btnGnone.onclick = function () {
          state.gable1 = false;
          state.gable2 = false;
          renderPanel();
          onHouseSelectedUpdate();
        };
      }
      var chkG1 = document.getElementById('hm_gable1');
      if (chkG1) {
        chkG1.onchange = function () {
          state.gable1 = chkG1.checked;
          renderPanel();
          onHouseSelectedUpdate();
        };
      }
      var chkG2 = document.getElementById('hm_gable2');
      if (chkG2) {
        chkG2.onchange = function () {
          state.gable2 = chkG2.checked;
          renderPanel();
          onHouseSelectedUpdate();
        };
      }
      var chkFTrim = document.getElementById('hm_ftrim');
      if (chkFTrim) {
        chkFTrim.onchange = function () {
          state.floorTrim = chkFTrim.checked;
          renderPanel();
          onHouseSelectedUpdate();
        };
      }
      bindRange('hm_uScale', 'Kedalaman Lt.2 (Mundur)', 'upperScale', false);
      bindRange('hm_width', 'Lebar Dasar', 'width', false);
      bindRange('hm_depth', 'Panjang', 'depth', false);
      bindRange('hm_height1', 'Tinggi Lt.1', 'height1', false);
      bindRange('hm_flare', 'Flare Dinding (Taper)', 'flare', false);
      bindRange('hm_bulge', 'Chubby Bulge', 'bulge', false);
      bindRange('hm_leanX', 'Kemiringan X', 'leanX', false);
      bindRange('hm_wobble', 'Wobble Organik', 'wobble', false);
      bindChk('hm_wing', 'wingEnabled');

      bindRange('hm_roofPitch', 'Tinggi Atap', 'roofPitch', false);
      bindRange('hm_roofSag', 'Kelengkungan Atap (Sag)', 'roofSag', false);
      bindRange('hm_shingleRows', 'Baris Genteng 3D', 'shingleRows', true);
      bindRange('hm_shingleChaos', 'Ketidakaturan Genteng', 'shingleChaos', false);

      bindChk('hm_chimney', 'chimneyEnabled');
      bindRange('hm_chimneyBend', 'Lekuk Cerobong', 'chimneyBend', false);
      bindChk('hm_balcony', 'balconyEnabled');
      bindChk('hm_sign', 'signEnabled');
      bindChk('hm_lantern', 'lanternEnabled');
      bindChk('hm_plinth', 'plinthEnabled');
      bindChk('hm_slab', 'baseSlabEnabled');
      bindRange('hm_winCount', 'Jumlah Jendela', 'windowCount', true);

      bindChk('hm_clay', 'clayMode');
      document.getElementById('hm_pal').onchange = function (e) {
        var pal = PALETTES[e.target.value];
        if (!pal) return;
        state.palette = e.target.value;
        state.colorWall = pal.colorWall;
        state.colorRoof = pal.colorRoof;
        state.colorTimber = pal.colorTimber;
        state.colorStone = pal.colorStone;
        state.colorAccent = pal.colorAccent;
        state.colorWindow = pal.colorWindow;
        state.colorFoliage = pal.colorFoliage;
        state.clayMode = false;
        renderPanel();
        onHouseSelectedUpdate();
      };

      function bindColor(id, prop) {
        var el = document.getElementById(id);
        if (!el) return;
        el.oninput = function () {
          state[prop] = el.value;
          state.clayMode = false;
          var chk = document.getElementById('hm_clay');
          if (chk) chk.checked = false;
          onHouseSelectedUpdate();
        };
      }
      bindColor('hm_cw', 'colorWall');
      bindColor('hm_cr', 'colorRoof');
      bindColor('hm_ct', 'colorTimber');
      bindColor('hm_cs', 'colorStone');
    }

    renderPanel();
  }

  global.ChubbyHouseMaker = {
    DEFAULT_PARAMS: DEFAULT_PARAMS,
    PALETTES: PALETTES,
    PRESETS: PRESETS,
    mergeParams: mergeParams,
    buildHouse: buildHouse,
    randomizeParams: randomizeParams,
    findSelectablePart: findSelectablePart,
    findHousePartById: findHousePartById,
    setPartHighlight: setPartHighlight,
    evaluateWallDrop: evaluateWallDrop,
    exportOBJ: exportOBJ,
    exportOBJZip: exportOBJZip,
    exportGLB: exportGLB,
    initChubbyEditorTab: initChubbyEditorTab
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initChubbyEditorTab);
    } else {
      setTimeout(initChubbyEditorTab, 0);
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
