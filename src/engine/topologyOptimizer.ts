import * as THREE from 'three';
import type { TopologyConfig, TopologyPresetKey, TopologyStats } from './types';
import { RUMAH_TOPOLOGY_PRESETS } from '../rumah';

export const TOPOLOGY_PRESETS: Record<
  TopologyPresetKey,
  { label: string; description: string; config: Partial<TopologyConfig> }
> = RUMAH_TOPOLOGY_PRESETS;

export const DEFAULT_TOPOLOGY_CONFIG: TopologyConfig = {
  enabled: true,
  preset: 'clean_quad',
  weldVertices: true,
  weldThreshold: 0.0008,
  quadify: true,
  quadMaxAngle: 22,
  planarSimplify: true,
  planarAngle: 3.5,
  planarTol: 0.0012,
  collapseEnabled: false,
  collapseRatio: 0.85,
  cullHiddenFaces: true,
  cullGroundFaces: true,
  creaseAngle: 42,
  preserveColors: true,
  mergeByMaterial: false,
};

const D2R = Math.PI / 180;

export interface PolyFaceData {
  /** Unique positional vertices [x, y, z, ...] */
  pos: Float32Array;
  /** Per-positional-vertex color [r, g, b, ...] (average) */
  posColor: Float32Array | null;
  /** Polygon faces referencing positional vertices (3 or 4 indices each) */
  faces: number[][];
  /** Per-face crease normals matching face corners or flat face normal */
  faceCornerNormals: Float32Array[][];
  quadCount: number;
  triCount: number;
  edgeCount: number;
  culledFaces: number;
  dissolvedVerts: number;
  collapsedFaces: number;
}

interface InternalMesh {
  nv: number;
  nf: number;
  faceCount: number;
  pos: Float32Array;
  color: Float32Array | null;
  FV: Int32Array;
  FC: Float32Array | null; // per corner RGB (nf * 3 * 3)
  alive: Uint8Array;
  valive: Uint8Array;
  vf: Set<number>[];
  locked: Uint8Array;
  diag: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function triNormal(
  P: Float32Array,
  a: number,
  b: number,
  c: number,
  out: [number, number, number],
): number {
  const ax = P[b * 3] - P[a * 3];
  const ay = P[b * 3 + 1] - P[a * 3 + 1];
  const az = P[b * 3 + 2] - P[a * 3 + 2];
  const bx = P[c * 3] - P[a * 3];
  const by = P[c * 3 + 1] - P[a * 3 + 1];
  const bz = P[c * 3 + 2] - P[a * 3 + 2];
  const nx = ay * bz - az * by;
  const ny = az * bx - ax * bz;
  const nz = ax * by - ay * bx;
  out[0] = nx;
  out[1] = ny;
  out[2] = nz;
  return Math.hypot(nx, ny, nz);
}

function nrmPts(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  out: [number, number, number],
): number {
  const ux = bx - ax,
    uy = by - ay,
    uz = bz - az;
  const vx = cx - ax,
    vy = cy - ay,
    vz = cz - az;
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  out[0] = nx;
  out[1] = ny;
  out[2] = nz;
  return Math.hypot(nx, ny, nz);
}

function colorDist(
  FC: Float32Array | null,
  cornerA: number,
  cornerB: number,
): number {
  if (!FC) return 0;
  const dr = Math.abs(FC[cornerA * 3] - FC[cornerB * 3]);
  const dg = Math.abs(FC[cornerA * 3 + 1] - FC[cornerB * 3 + 1]);
  const db = Math.abs(FC[cornerA * 3 + 2] - FC[cornerB * 3 + 2]);
  return Math.max(dr, dg, db);
}

function buildInternalMesh(
  rawPos: Float32Array,
  rawColor: Float32Array | null,
  rawIndex: Uint32Array | null,
  weldVertices: boolean,
  weldEps: number,
  preserveColors: boolean,
): InternalMesh {
  const totalCorners = rawIndex ? rawIndex.length : rawPos.length / 3;
  const nfRaw = Math.floor(totalCorners / 3);

  const posMap = new Map<string, number>();
  const weldedPos: number[] = [];
  const srcToWelded = new Int32Array(rawPos.length / 3);

  const eps = Math.max(1e-6, weldEps);
  for (let i = 0; i < rawPos.length / 3; i++) {
    const x = rawPos[i * 3];
    const y = rawPos[i * 3 + 1];
    const z = rawPos[i * 3 + 2];
    if (weldVertices) {
      const key = `${Math.round(x / eps)}_${Math.round(y / eps)}_${Math.round(z / eps)}`;
      let id = posMap.get(key);
      if (id === undefined) {
        id = weldedPos.length / 3;
        posMap.set(key, id);
        weldedPos.push(x, y, z);
      }
      srcToWelded[i] = id;
    } else {
      const id = weldedPos.length / 3;
      weldedPos.push(x, y, z);
      srcToWelded[i] = id;
    }
  }

  const nv = weldedPos.length / 3;
  const P = Float32Array.from(weldedPos);
  const FVList: number[] = [];
  const FCList: number[] = [];
  const tmpN: [number, number, number] = [0, 0, 0];

  for (let f = 0; f < nfRaw; f++) {
    const i0 = rawIndex ? rawIndex[f * 3] : f * 3;
    const i1 = rawIndex ? rawIndex[f * 3 + 1] : f * 3 + 1;
    const i2 = rawIndex ? rawIndex[f * 3 + 2] : f * 3 + 2;
    const a = srcToWelded[i0];
    const b = srcToWelded[i1];
    const c = srcToWelded[i2];
    if (a === b || b === c || c === a) continue;
    const l = triNormal(P, a, b, c, tmpN);
    if (l < 1e-12) continue;

    FVList.push(a, b, c);
    if (rawColor && preserveColors) {
      FCList.push(
        rawColor[i0 * 3],
        rawColor[i0 * 3 + 1],
        rawColor[i0 * 3 + 2],
        rawColor[i1 * 3],
        rawColor[i1 * 3 + 1],
        rawColor[i1 * 3 + 2],
        rawColor[i2 * 3],
        rawColor[i2 * 3 + 1],
        rawColor[i2 * 3 + 2],
      );
    }
  }

  const nf = FVList.length / 3;
  const FV = Int32Array.from(FVList);
  const FC = rawColor && preserveColors && FCList.length === nf * 9 ? Float32Array.from(FCList) : null;
  const alive = new Uint8Array(nf).fill(1);
  const valive = new Uint8Array(nv).fill(1);
  const vf: Set<number>[] = Array.from({ length: nv }, () => new Set<number>());

  for (let f = 0; f < nf; f++) {
    vf[FV[f * 3]].add(f);
    vf[FV[f * 3 + 1]].add(f);
    vf[FV[f * 3 + 2]].add(f);
  }
  for (let v = 0; v < nv; v++) {
    if (vf[v].size === 0) valive[v] = 0;
  }

  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  for (let v = 0; v < nv; v++) {
    if (!valive[v]) continue;
    const x = P[v * 3],
      y = P[v * 3 + 1],
      z = P[v * 3 + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  const diag = Math.max(1e-5, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ));

  // Vertex average color
  let vColor: Float32Array | null = null;
  if (FC) {
    vColor = new Float32Array(nv * 3);
    const counts = new Uint16Array(nv);
    for (let f = 0; f < nf; f++) {
      for (let k = 0; k < 3; k++) {
        const v = FV[f * 3 + k];
        const ci = f * 3 + k;
        vColor[v * 3] += FC[ci * 3];
        vColor[v * 3 + 1] += FC[ci * 3 + 1];
        vColor[v * 3 + 2] += FC[ci * 3 + 2];
        counts[v]++;
      }
    }
    for (let v = 0; v < nv; v++) {
      if (counts[v] > 0) {
        vColor[v * 3] /= counts[v];
        vColor[v * 3 + 1] /= counts[v];
        vColor[v * 3 + 2] /= counts[v];
      }
    }
  }

  const M: InternalMesh = {
    nv,
    nf,
    faceCount: nf,
    pos: P,
    color: vColor,
    FV,
    FC,
    alive,
    valive,
    vf,
    locked: new Uint8Array(nv),
    diag,
  };

  for (let v = 0; v < nv; v++) {
    M.locked[v] = computeLock(M, v) ? 1 : 0;
  }

  return M;
}

function computeLock(M: InternalMesh, v: number): boolean {
  if (!M.valive[v] || M.vf[v].size === 0) return true;
  const edgeCnt = new Map<number, number>();
  let refCorner = -1;
  for (const f of M.vf[v]) {
    const o = f * 3;
    for (let k = 0; k < 3; k++) {
      const w = M.FV[o + k];
      if (w === v) {
        if (M.FC) {
          if (refCorner < 0) refCorner = o + k;
          else if (colorDist(M.FC, refCorner, o + k) > 0.06) return true;
        }
      } else {
        edgeCnt.set(w, (edgeCnt.get(w) || 0) + 1);
      }
    }
  }
  for (const c of edgeCnt.values()) {
    if (c !== 2) return true; // boundary or non-manifold
  }
  return false;
}

function faceHasEdge(M: InternalMesh, f: number, a: number, b: number): boolean {
  const o = f * 3;
  const v0 = M.FV[o],
    v1 = M.FV[o + 1],
    v2 = M.FV[o + 2];
  return (v0 === a || v1 === a || v2 === a) && (v0 === b || v1 === b || v2 === b);
}

function adjacentVerts(M: InternalMesh, a: number, b: number, exclude: Set<number>): boolean {
  for (const f of M.vf[a]) {
    if (exclude.has(f)) continue;
    const o = f * 3;
    if (M.FV[o] === b || M.FV[o + 1] === b || M.FV[o + 2] === b) return true;
  }
  return false;
}

function planarSimplify(
  M: InternalMesh,
  angleDeg: number,
  tol: number,
  maxVal = 14,
  passes = 6,
): number {
  const cosA = Math.cos(clamp(angleDeg, 0.2, 35) * D2R);
  const P = M.pos;
  const tmp: [number, number, number] = [0, 0, 0];

  const flatness = (v: number): number => {
    const fs = M.vf[v];
    if (fs.size < 3 || fs.size > maxVal) return -2;
    let sx = 0,
      sy = 0,
      sz = 0;
    const ns: [number, number, number][] = [];
    for (const f of fs) {
      const o = f * 3;
      const l = triNormal(P, M.FV[o], M.FV[o + 1], M.FV[o + 2], tmp);
      if (l < 1e-16) return -2;
      ns.push([tmp[0] / l, tmp[1] / l, tmp[2] / l]);
      sx += tmp[0];
      sy += tmp[1];
      sz += tmp[2];
    }
    const sl = Math.hypot(sx, sy, sz);
    if (sl < 1e-16) return -2;
    sx /= sl;
    sy /= sl;
    sz /= sl;
    let m = 2;
    for (const n of ns) {
      const d = n[0] * sx + n[1] * sy + n[2] * sz;
      if (d < m) m = d;
    }
    return m;
  };

  let total = 0;
  const tryRemove = (v: number): boolean => {
    if (!M.valive[v] || M.locked[v]) return false;
    const faces = Array.from(M.vf[v]);
    const k = faces.length;
    if (k < 3 || k > maxVal) return false;

    let sx = 0,
      sy = 0,
      sz = 0;
    const ns: [number, number, number][] = [];
    for (const f of faces) {
      const o = f * 3;
      const l = triNormal(P, M.FV[o], M.FV[o + 1], M.FV[o + 2], tmp);
      if (l < 1e-16) return false;
      ns.push([tmp[0] / l, tmp[1] / l, tmp[2] / l]);
      sx += tmp[0];
      sy += tmp[1];
      sz += tmp[2];
    }
    const sl = Math.hypot(sx, sy, sz);
    if (sl < 1e-16) return false;
    const av: [number, number, number] = [sx / sl, sy / sl, sz / sl];
    for (const n of ns) {
      if (n[0] * av[0] + n[1] * av[1] + n[2] * av[2] < cosA) return false;
    }

    const next = new Map<number, number>();
    const indeg = new Map<number, number>();
    const cornerColor = new Map<number, [number, number, number]>();

    for (const f of faces) {
      const o = f * 3;
      let i0 = 0;
      for (let q = 0; q < 3; q++) if (M.FV[o + q] === v) i0 = q;
      const a = M.FV[o + ((i0 + 1) % 3)];
      const b = M.FV[o + ((i0 + 2) % 3)];
      if (next.has(a)) return false;
      next.set(a, b);
      indeg.set(b, (indeg.get(b) || 0) + 1);
      if ((indeg.get(b) || 0) > 1) return false;
      if (M.FC) {
        const caIdx = o + ((i0 + 1) % 3);
        const cbIdx = o + ((i0 + 2) % 3);
        for (const [w, ci] of [
          [a, caIdx],
          [b, cbIdx],
        ] as const) {
          const rgb: [number, number, number] = [
            M.FC[ci * 3],
            M.FC[ci * 3 + 1],
            M.FC[ci * 3 + 2],
          ];
          const prev = cornerColor.get(w);
          if (prev) {
            if (
              Math.max(
                Math.abs(prev[0] - rgb[0]),
                Math.abs(prev[1] - rgb[1]),
                Math.abs(prev[2] - rgb[2]),
              ) > 0.05
            ) {
              return false;
            }
          } else {
            cornerColor.set(w, rgb);
          }
        }
      }
    }

    for (const a of next.keys()) if (!indeg.has(a)) return false; // closed ring only when unlocked
    const ring: number[] = [];
    let c = next.keys().next().value as number;
    const first = c;
    do {
      ring.push(c);
      const nx = next.get(c);
      if (nx === undefined) return false;
      c = nx;
      if (ring.length > k + 1) return false;
    } while (c !== first);
    if (ring.length !== k) return false;

    const m = ring.length;
    if (m < 3) return false;

    const ax0 = Math.abs(av[0]),
      ay0 = Math.abs(av[1]),
      az0 = Math.abs(av[2]);
    let ux: number, uy: number, uz: number;
    if (ax0 <= ay0 && ax0 <= az0) {
      ux = 0;
      uy = av[2];
      uz = -av[1];
    } else if (ay0 <= az0) {
      ux = -av[2];
      uy = 0;
      uz = av[0];
    } else {
      ux = av[1];
      uy = -av[0];
      uz = 0;
    }
    const ul = Math.hypot(ux, uy, uz);
    ux /= ul;
    uy /= ul;
    uz /= ul;
    const wx = av[1] * uz - av[2] * uy;
    const wy = av[2] * ux - av[0] * uz;
    const wz = av[0] * uy - av[1] * ux;

    const X = new Float64Array(m);
    const Y = new Float64Array(m);
    for (let i = 0; i < m; i++) {
      const w = ring[i];
      const dx = P[w * 3] - P[v * 3];
      const dy = P[w * 3 + 1] - P[v * 3 + 1];
      const dz = P[w * 3 + 2] - P[v * 3 + 2];
      X[i] = dx * ux + dy * uy + dz * uz;
      Y[i] = dx * wx + dy * wy + dz * wz;
    }

    const removed = new Set(faces);
    const idx = Array.from({ length: m }, (_, i) => i);
    const tris: [number, number, number][] = [];
    const cross2 = (i: number, j: number, l: number) =>
      (X[j] - X[i]) * (Y[l] - Y[i]) - (Y[j] - Y[i]) * (X[l] - X[i]);
    const minAng = (i: number, j: number, l: number) => {
      const pts = [
        [X[i], Y[i]],
        [X[j], Y[j]],
        [X[l], Y[l]],
      ];
      let mn = 9;
      for (let q = 0; q < 3; q++) {
        const p0 = pts[q],
          p1 = pts[(q + 1) % 3],
          p2 = pts[(q + 2) % 3];
        const a1x = p1[0] - p0[0],
          a1y = p1[1] - p0[1];
        const a2x = p2[0] - p0[0],
          a2y = p2[1] - p0[1];
        const l1 = Math.hypot(a1x, a1y),
          l2 = Math.hypot(a2x, a2y);
        if (l1 < 1e-16 || l2 < 1e-16) return 0;
        const cos = clamp((a1x * a2x + a1y * a2y) / (l1 * l2), -1, 1);
        const ang = Math.acos(cos);
        if (ang < mn) mn = ang;
      }
      return mn;
    };

    let scale2 = 1e-16;
    for (let i = 0; i < m; i++) {
      const s = Math.abs(X[i]) + Math.abs(Y[i]);
      if (s > scale2) scale2 = s;
    }
    const inTri = (i: number, j: number, l: number, p: number) => {
      const e = -1e-10 * scale2 * scale2;
      return cross2(i, j, p) >= e && cross2(j, l, p) >= e && cross2(l, i, p) >= e;
    };

    while (idx.length > 3) {
      let bestI = -1,
        bestS = -1;
      for (let q = 0; q < idx.length; q++) {
        const i = idx[(q + idx.length - 1) % idx.length];
        const j = idx[q];
        const l = idx[(q + 1) % idx.length];
        if (cross2(i, j, l) <= 1e-9 * scale2 * scale2) continue;
        let ok = true;
        for (const p of idx) {
          if (p === i || p === j || p === l) continue;
          if (inTri(i, j, l, p)) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        if (adjacentVerts(M, ring[i], ring[l], removed)) continue;
        const sc = minAng(i, j, l);
        if (sc > bestS) {
          bestS = sc;
          bestI = q;
        }
      }
      if (bestI < 0) return false;
      const i = idx[(bestI + idx.length - 1) % idx.length];
      const j = idx[bestI];
      const l = idx[(bestI + 1) % idx.length];
      tris.push([i, j, l]);
      idx.splice(bestI, 1);
    }
    if (cross2(idx[0], idx[1], idx[2]) <= 1e-9 * scale2 * scale2) return false;
    tris.push([idx[0], idx[1], idx[2]]);

    let dBest = 1e30;
    for (const t of tris) {
      const A = ring[t[0]],
        B = ring[t[1]],
        C = ring[t[2]];
      const l = triNormal(P, A, B, C, tmp);
      if (l < 1e-16) return false;
      const nx = tmp[0] / l,
        ny = tmp[1] / l,
        nz = tmp[2] / l;
      if (nx * av[0] + ny * av[1] + nz * av[2] < cosA) return false;
      const dist = Math.abs(
        (P[v * 3] - P[A * 3]) * nx +
          (P[v * 3 + 1] - P[A * 3 + 1]) * ny +
          (P[v * 3 + 2] - P[A * 3 + 2]) * nz,
      );
      if (dist < dBest) dBest = dist;
    }
    if (dBest > tol + 1e-7 * M.diag) return false;

    const slots = faces.slice();
    for (const f of faces) {
      const o = f * 3;
      for (let q = 0; q < 3; q++) M.vf[M.FV[o + q]].delete(f);
      M.alive[f] = 0;
    }
    M.faceCount -= faces.length;

    for (let ti = 0; ti < tris.length; ti++) {
      const f = slots[ti];
      const t = tris[ti];
      const o = f * 3;
      for (let q = 0; q < 3; q++) {
        const w = ring[t[q]];
        M.FV[o + q] = w;
        if (M.FC) {
          const rgb = cornerColor.get(w)!;
          M.FC[(o + q) * 3] = rgb[0];
          M.FC[(o + q) * 3 + 1] = rgb[1];
          M.FC[(o + q) * 3 + 2] = rgb[2];
        }
        M.vf[w].add(f);
      }
      M.alive[f] = 1;
      M.faceCount++;
    }
    M.valive[v] = 0;
    M.vf[v].clear();
    for (const w of ring) M.locked[w] = computeLock(M, w) ? 1 : 0;
    total++;
    return true;
  };

  for (let pass = 0; pass < passes; pass++) {
    const cand: [number, number][] = [];
    for (let v = 0; v < M.nv; v++) {
      if (!M.valive[v] || M.locked[v]) continue;
      const fl = flatness(v);
      if (fl >= cosA) cand.push([fl, v]);
    }
    cand.sort((a, b) => b[0] - a[0]);
    let ch = 0;
    for (const c of cand) if (tryRemove(c[1])) ch++;
    if (!ch) break;
  }
  return total;
}

function collapseMesh(M: InternalMesh, targetRatio: number, maxErr: number): number {
  const target = Math.max(4, Math.round(M.faceCount * clamp(targetRatio, 0.1, 1)));
  if (M.faceCount <= target) return 0;

  const P = M.pos;
  const Q = new Float64Array(M.nv * 10);
  const Wt = new Float64Array(M.nv);
  const tmp: [number, number, number] = [0, 0, 0];

  const addPlane = (v: number, a: number, b: number, c: number, d: number, w: number) => {
    const o = v * 10;
    Q[o] += w * a * a;
    Q[o + 1] += w * a * b;
    Q[o + 2] += w * a * c;
    Q[o + 3] += w * a * d;
    Q[o + 4] += w * b * b;
    Q[o + 5] += w * b * c;
    Q[o + 6] += w * b * d;
    Q[o + 7] += w * c * c;
    Q[o + 8] += w * c * d;
    Q[o + 9] += w * d * d;
  };

  for (let f = 0; f < M.nf; f++) {
    if (!M.alive[f]) continue;
    const o = f * 3;
    const va = M.FV[o],
      vb = M.FV[o + 1],
      vc = M.FV[o + 2];
    const l = triNormal(P, va, vb, vc, tmp);
    if (l < 1e-16) continue;
    const a = tmp[0] / l,
      b = tmp[1] / l,
      c = tmp[2] / l;
    const d = -(a * P[va * 3] + b * P[va * 3 + 1] + c * P[va * 3 + 2]);
    const area = 0.5 * l;
    addPlane(va, a, b, c, d, area);
    addPlane(vb, a, b, c, d, area);
    addPlane(vc, a, b, c, d, area);
    Wt[va] += area;
    Wt[vb] += area;
    Wt[vc] += area;
  }

  const evalQ = (q: Float64Array, off: number, x: number, y: number, z: number) =>
    q[off] * x * x +
    2 * q[off + 1] * x * y +
    2 * q[off + 2] * x * z +
    2 * q[off + 3] * x +
    q[off + 4] * y * y +
    2 * q[off + 5] * y * z +
    2 * q[off + 6] * y +
    q[off + 7] * z * z +
    2 * q[off + 8] * z +
    q[off + 9];

  const ver = new Int32Array(M.nv);
  const maxErr2 = maxErr * maxErr;

  const evalEdge = (a: number, b: number) => {
    if (!M.valive[a] || !M.valive[b]) return null;
    if (M.locked[a] && M.locked[b]) return null;
    if (M.color) {
      const dr = Math.abs(M.color[a * 3] - M.color[b * 3]);
      const dg = Math.abs(M.color[a * 3 + 1] - M.color[b * 3 + 1]);
      const db = Math.abs(M.color[a * 3 + 2] - M.color[b * 3 + 2]);
      if (Math.max(dr, dg, db) > 0.05) return null;
    }

    const surv = M.locked[a] ? a : b;
    const rem = surv === a ? b : a;
    const x = P[surv * 3],
      y = P[surv * 3 + 1],
      z = P[surv * 3 + 2];

    const qa = a * 10,
      qb = b * 10;
    const sum = new Float64Array(10);
    for (let k = 0; k < 10; k++) sum[k] = Q[qa + k] + Q[qb + k];
    const w = Wt[a] + Wt[b];
    const err2 = w > 1e-16 ? Math.max(0, evalQ(sum, 0, x, y, z) / w) : 0;
    return { surv, rem, x, y, z, cost: err2 };
  };

  interface HeapItem {
    a: number;
    b: number;
    va: number;
    vb: number;
    c: number;
  }
  const heap: HeapItem[] = [];
  const pushHeap = (item: HeapItem) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].c <= heap[i].c) break;
      const t = heap[p];
      heap[p] = heap[i];
      heap[i] = t;
      i = p;
    }
  };
  const popHeap = (): HeapItem | undefined => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length && last) {
      heap[0] = last;
      let i = 0;
      const n = heap.length;
      while (true) {
        let m = i;
        const l = i * 2 + 1,
          r = l + 1;
        if (l < n && heap[l].c < heap[m].c) m = l;
        if (r < n && heap[r].c < heap[m].c) m = r;
        if (m === i) break;
        const t = heap[i];
        heap[i] = heap[m];
        heap[m] = t;
        i = m;
      }
    }
    return top;
  };

  const edgeKeys = new Set<string>();
  const pushEdge = (u: number, v: number) => {
    const a = u < v ? u : v;
    const b = u < v ? v : u;
    const r = evalEdge(a, b);
    if (!r || r.cost > maxErr2) return;
    pushHeap({ a, b, va: ver[a], vb: ver[b], c: r.cost });
  };

  for (let f = 0; f < M.nf; f++) {
    if (!M.alive[f]) continue;
    const o = f * 3;
    for (let k = 0; k < 3; k++) {
      const u = M.FV[o + k],
        v = M.FV[o + ((k + 1) % 3)];
      const a = u < v ? u : v,
        b = u < v ? v : u;
      const key = `${a}_${b}`;
      if (!edgeKeys.has(key)) {
        edgeKeys.add(key);
        pushEdge(a, b);
      }
    }
  }

  const neighbors = (v: number) => {
    const s = new Set<number>();
    for (const f of M.vf[v]) {
      const o = f * 3;
      for (let k = 0; k < 3; k++) {
        const w = M.FV[o + k];
        if (w !== v) s.add(w);
      }
    }
    return s;
  };

  const n0: [number, number, number] = [0, 0, 0];
  const n1: [number, number, number] = [0, 0, 0];
  const canCollapse = (r: number, s: number, px: number, py: number, pz: number) => {
    const shared: number[] = [];
    for (const f of M.vf[r]) if (faceHasEdge(M, f, r, s)) shared.push(f);
    if (shared.length < 1 || shared.length > 2) return false;
    const opp = new Set<number>();
    for (const f of shared) {
      const o = f * 3;
      for (let k = 0; k < 3; k++) {
        const w = M.FV[o + k];
        if (w !== r && w !== s) opp.add(w);
      }
    }
    const nr = neighbors(r),
      ns = neighbors(s);
    let common = 0;
    for (const w of nr) if (ns.has(w)) common++;
    if (common !== opp.size) return false;

    const sharedSet = new Set(shared);
    for (const f of M.vf[r]) {
      if (sharedSet.has(f)) continue;
      const o = f * 3;
      const x: number[] = [];
      const y: number[] = [];
      for (let k = 0; k < 3; k++) {
        const w = M.FV[o + k];
        const vx = P[w * 3],
          vy = P[w * 3 + 1],
          vz = P[w * 3 + 2];
        x.push(vx, vy, vz);
        if (w === r) y.push(px, py, pz);
        else y.push(vx, vy, vz);
      }
      const l0 = nrmPts(x[0], x[1], x[2], x[3], x[4], x[5], x[6], x[7], x[8], n0);
      const l1 = nrmPts(y[0], y[1], y[2], y[3], y[4], y[5], y[6], y[7], y[8], n1);
      if (l0 < 1e-16) continue;
      if (l1 <= l0 * 1e-3) return false;
      if ((n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]) / (l0 * l1) <= 0.35) return false;
    }
    return true;
  };

  const before = M.faceCount;
  while (M.faceCount > target && heap.length > 0) {
    const e = popHeap()!;
    if (!M.valive[e.a] || !M.valive[e.b] || ver[e.a] !== e.va || ver[e.b] !== e.vb) continue;
    if (e.c > maxErr2) break;
    const r = evalEdge(e.a, e.b);
    if (!r) continue;
    if (!canCollapse(r.rem, r.surv, r.x, r.y, r.z)) continue;
    const rem = r.rem,
      s = r.surv;
    for (const f of Array.from(M.vf[rem])) {
      if (faceHasEdge(M, f, rem, s)) {
        const o = f * 3;
        for (let k = 0; k < 3; k++) M.vf[M.FV[o + k]].delete(f);
        M.alive[f] = 0;
        M.faceCount--;
      }
    }
    for (const f of Array.from(M.vf[rem])) {
      const o = f * 3;
      for (let k = 0; k < 3; k++) if (M.FV[o + k] === rem) M.FV[o + k] = s;
      M.vf[s].add(f);
    }
    M.vf[rem].clear();
    M.valive[rem] = 0;
    for (let k = 0; k < 10; k++) Q[s * 10 + k] += Q[rem * 10 + k];
    Wt[s] += Wt[rem];
    ver[s]++;
    M.locked[s] = computeLock(M, s) ? 1 : 0;
    for (const w of neighbors(s)) pushEdge(s, w);
  }
  return before - M.faceCount;
}

/**
 * Tri-to-Quad Retopology:
 * Pairs adjacent triangles sharing an interior diagonal edge into convex, near-coplanar quads.
 */
function quadifyMesh(
  M: InternalMesh,
  quadMaxAngleDeg: number,
  preserveColors: boolean,
): { faces: number[][]; quadCount: number; triCount: number } {
  const cosQ = Math.cos(clamp(quadMaxAngleDeg, 1, 60) * D2R);
  const P = M.pos;
  const fNorm = new Map<number, [number, number, number]>();
  const tmp: [number, number, number] = [0, 0, 0];

  for (let f = 0; f < M.nf; f++) {
    if (!M.alive[f]) continue;
    const o = f * 3;
    const l = triNormal(P, M.FV[o], M.FV[o + 1], M.FV[o + 2], tmp);
    if (l < 1e-16) {
      M.alive[f] = 0;
      continue;
    }
    fNorm.set(f, [tmp[0] / l, tmp[1] / l, tmp[2] / l]);
  }

  interface HalfEdgeInfo {
    f: number;
    u: number;
    v: number;
    opp: number;
    cu: number;
    cv: number;
    copp: number;
  }

  const edgeMap = new Map<string, HalfEdgeInfo[]>();
  for (let f = 0; f < M.nf; f++) {
    if (!M.alive[f]) continue;
    const o = f * 3;
    for (let k = 0; k < 3; k++) {
      const u = M.FV[o + k];
      const v = M.FV[o + ((k + 1) % 3)];
      const opp = M.FV[o + ((k + 2) % 3)];
      const a = u < v ? u : v;
      const b = u < v ? v : u;
      const key = `${a}_${b}`;
      let list = edgeMap.get(key);
      if (!list) {
        list = [];
        edgeMap.set(key, list);
      }
      list.push({
        f,
        u,
        v,
        opp,
        cu: o + k,
        cv: o + ((k + 1) % 3),
        copp: o + ((k + 2) % 3),
      });
    }
  }

  interface QuadCand {
    f0: number;
    f1: number;
    quad: [number, number, number, number];
    score: number;
  }

  const candidates: QuadCand[] = [];

  for (const list of edgeMap.values()) {
    if (list.length !== 2) continue;
    const e0 = list[0];
    const e1 = list[1];
    // Opposite half-edges ensure consistent winding
    if (e0.u !== e1.v || e0.v !== e1.u) continue;
    if (e0.opp === e1.opp) continue;

    const n0 = fNorm.get(e0.f)!;
    const n1 = fNorm.get(e1.f)!;
    const dotN = n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2];
    if (dotN < cosQ) continue;

    if (preserveColors && M.FC) {
      if (
        colorDist(M.FC, e0.cu, e1.cv) > 0.06 ||
        colorDist(M.FC, e0.cv, e1.cu) > 0.06 ||
        colorDist(M.FC, e0.copp, e1.copp) > 0.08
      ) {
        continue;
      }
    }

    // Quad cycle preserving winding of both triangles: [e0.u, e1.opp, e0.v, e0.opp]
    const q: [number, number, number, number] = [e0.u, e1.opp, e0.v, e0.opp];

    // Average plane projection for convexity & rectangularity checks
    let ax = n0[0] + n1[0],
      ay = n0[1] + n1[1],
      az = n0[2] + n1[2];
    const al = Math.hypot(ax, ay, az);
    if (al < 1e-12) continue;
    ax /= al;
    ay /= al;
    az /= al;

    // Cross product check on all 4 corners against average normal
    let convex = true;
    let minSin = 1;
    for (let i = 0; i < 4; i++) {
      const pPrev = q[(i + 3) % 4];
      const pCurr = q[i];
      const pNext = q[(i + 1) % 4];
      const e1x = P[pCurr * 3] - P[pPrev * 3];
      const e1y = P[pCurr * 3 + 1] - P[pPrev * 3 + 1];
      const e1z = P[pCurr * 3 + 2] - P[pPrev * 3 + 2];
      const e2x = P[pNext * 3] - P[pCurr * 3];
      const e2y = P[pNext * 3 + 1] - P[pCurr * 3 + 1];
      const e2z = P[pNext * 3 + 2] - P[pCurr * 3 + 2];
      const l1 = Math.hypot(e1x, e1y, e1z);
      const l2 = Math.hypot(e2x, e2y, e2z);
      if (l1 < 1e-9 || l2 < 1e-9) {
        convex = false;
        break;
      }
      const cx = e1y * e2z - e1z * e2y;
      const cy = e1z * e2x - e1x * e2z;
      const cz = e1x * e2y - e1y * e2x;
      const sinAngle = (cx * ax + cy * ay + cz * az) / (l1 * l2);
      if (sinAngle <= 0.14) {
        convex = false;
        break;
      }
      if (sinAngle < minSin) minSin = sinAngle;
    }
    if (!convex) continue;

    // Diagonal vs edge ratio: prefer merging across the longest interior diagonal (classic rectangle diagonal)
    const dShared = Math.hypot(
      P[e0.u * 3] - P[e0.v * 3],
      P[e0.u * 3 + 1] - P[e0.v * 3 + 1],
      P[e0.u * 3 + 2] - P[e0.v * 3 + 2],
    );
    const dOther = Math.hypot(
      P[e1.opp * 3] - P[e0.opp * 3],
      P[e1.opp * 3 + 1] - P[e0.opp * 3 + 1],
      P[e1.opp * 3 + 2] - P[e0.opp * 3 + 2],
    );
    const diagRatio = Math.min(dShared, dOther) / Math.max(dShared, dOther, 1e-9);
    const score = Math.pow(Math.max(0, dotN), 4) * 2.0 + minSin * 0.8 + diagRatio * 0.6;
    candidates.push({ f0: e0.f, f1: e1.f, quad: q, score });
  }

  candidates.sort((a, b) => b.score - a.score);

  const used = new Uint8Array(M.nf);
  const faces: number[][] = [];
  let quadCount = 0;
  let triCount = 0;

  for (const c of candidates) {
    if (used[c.f0] || used[c.f1]) continue;
    used[c.f0] = 1;
    used[c.f1] = 1;
    faces.push([c.quad[0], c.quad[1], c.quad[2], c.quad[3]]);
    quadCount++;
  }

  for (let f = 0; f < M.nf; f++) {
    if (!M.alive[f] || used[f]) continue;
    const o = f * 3;
    faces.push([M.FV[o], M.FV[o + 1], M.FV[o + 2]]);
    triCount++;
  }

  return { faces, quadCount, triCount };
}

/**
 * Compacts positional vertices to only alive vertices used in faces,
 * computes crease-aware split normals & indexed BufferGeometry for WebGL rendering,
 * plus clean quad wireframe segments and unique vertex point cloud!
 */
function buildPolyOutput(
  M: InternalMesh,
  faces: number[][],
  quadCount: number,
  triCount: number,
  creaseDeg: number,
  culledFaces: number,
  dissolvedVerts: number,
  collapsedFaces: number,
): {
  geometry: THREE.BufferGeometry;
  poly: PolyFaceData;
  quadEdges: Float32Array;
  triEdges: Float32Array;
  vertPositions: Float32Array;
} {
  const cosC = Math.cos(clamp(creaseDeg, 1, 179) * D2R);
  const P = M.pos;

  // Compact positional vertices
  const oldToNew = new Int32Array(M.nv).fill(-1);
  const compactPos: number[] = [];
  const compactCol: number[] = [];
  const compactFaces: number[][] = [];
  const vertToFaces: number[][] = [];

  for (let fi = 0; fi < faces.length; fi++) {
    const face = faces[fi];
    const nf: number[] = [];
    for (let k = 0; k < face.length; k++) {
      const ov = face[k];
      let nvId = oldToNew[ov];
      if (nvId < 0) {
        nvId = compactPos.length / 3;
        oldToNew[ov] = nvId;
        compactPos.push(P[ov * 3], P[ov * 3 + 1], P[ov * 3 + 2]);
        if (M.color) {
          compactCol.push(M.color[ov * 3], M.color[ov * 3 + 1], M.color[ov * 3 + 2]);
        }
        vertToFaces.push([]);
      }
      nf.push(nvId);
      vertToFaces[nvId].push(fi);
    }
    compactFaces.push(nf);
  }

  const posArr = Float32Array.from(compactPos);
  const posColorArr = M.color ? Float32Array.from(compactCol) : null;

  // Compute polygon face normals (weighted by area via Newell / first 3)
  const faceNormals: [number, number, number, number][] = [];
  for (let fi = 0; fi < compactFaces.length; fi++) {
    const f = compactFaces[fi];
    let nx = 0,
      ny = 0,
      nz = 0;
    for (let i = 0; i < f.length; i++) {
      const a = f[i],
        b = f[(i + 1) % f.length];
      const ax = posArr[a * 3],
        ay = posArr[a * 3 + 1],
        az = posArr[a * 3 + 2];
      const bx = posArr[b * 3],
        by = posArr[b * 3 + 1],
        bz = posArr[b * 3 + 2];
      nx += (ay - by) * (az + bz);
      ny += (az - bz) * (ax + bx);
      nz += (ax - bx) * (ay + by);
    }
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-12) {
      faceNormals.push([0, 1, 0, 1e-6]);
    } else {
      faceNormals.push([nx / len, ny / len, nz / len, len]);
    }
  }

  // Unique edges for Blender-style stats & wireframe overlay
  const seenEdges = new Set<string>();
  const quadEdgeCoords: number[] = [];
  const triEdgeCoords: number[] = [];

  for (let fi = 0; fi < compactFaces.length; fi++) {
    const f = compactFaces[fi];
    const isQuad = f.length === 4;
    for (let k = 0; k < f.length; k++) {
      const u = f[k];
      const v = f[(k + 1) % f.length];
      const a = u < v ? u : v;
      const b = u < v ? v : u;
      const key = `${a}_${b}`;
      if (!seenEdges.has(key)) {
        seenEdges.add(key);
        const target = isQuad ? quadEdgeCoords : triEdgeCoords;
        target.push(
          posArr[a * 3],
          posArr[a * 3 + 1],
          posArr[a * 3 + 2],
          posArr[b * 3],
          posArr[b * 3 + 1],
          posArr[b * 3 + 2],
        );
      }
    }
  }

  // Build indexed WebGL BufferGeometry (splitting only across crease/color seams)
  const glPos: number[] = [];
  const glNor: number[] = [];
  const glCol: number[] = [];
  const glIdx: number[] = [];
  const glCache = new Map<string, number>();

  for (let fi = 0; fi < compactFaces.length; fi++) {
    const f = compactFaces[fi];
    const fn = faceNormals[fi];
    const cornerVertIds: number[] = [];

    for (let k = 0; k < f.length; k++) {
      const v = f[k];
      let sx = 0,
        sy = 0,
        sz = 0;
      for (const adjFi of vertToFaces[v]) {
        const ng = faceNormals[adjFi];
        if (fn[0] * ng[0] + fn[1] * ng[1] + fn[2] * ng[2] >= cosC) {
          sx += ng[0] * ng[3];
          sy += ng[1] * ng[3];
          sz += ng[2] * ng[3];
        }
      }
      let l = Math.hypot(sx, sy, sz);
      if (l < 1e-12) {
        sx = fn[0];
        sy = fn[1];
        sz = fn[2];
        l = 1;
      }
      sx /= l;
      sy /= l;
      sz /= l;

      const key = `${v}|${Math.round(sx * 400)},${Math.round(sy * 400)},${Math.round(sz * 400)}`;
      let glId = glCache.get(key);
      if (glId === undefined) {
        glId = glPos.length / 3;
        glCache.set(key, glId);
        glPos.push(posArr[v * 3], posArr[v * 3 + 1], posArr[v * 3 + 2]);
        glNor.push(sx, sy, sz);
        if (posColorArr) {
          glCol.push(posColorArr[v * 3], posColorArr[v * 3 + 1], posColorArr[v * 3 + 2]);
        }
      }
      cornerVertIds.push(glId);
    }

    if (cornerVertIds.length === 4) {
      glIdx.push(
        cornerVertIds[0],
        cornerVertIds[1],
        cornerVertIds[2],
        cornerVertIds[0],
        cornerVertIds[2],
        cornerVertIds[3],
      );
    } else {
      glIdx.push(cornerVertIds[0], cornerVertIds[1], cornerVertIds[2]);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(glPos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(glNor, 3));
  if (posColorArr && glCol.length === glPos.length) {
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(glCol, 3));
  }
  geometry.setIndex(glIdx);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return {
    geometry,
    poly: {
      pos: posArr,
      posColor: posColorArr,
      faces: compactFaces,
      faceCornerNormals: [],
      quadCount,
      triCount,
      edgeCount: seenEdges.size,
      culledFaces,
      dissolvedVerts,
      collapsedFaces,
    },
    quadEdges: Float32Array.from(quadEdgeCoords),
    triEdges: Float32Array.from(triEdgeCoords),
    vertPositions: posArr,
  };
}

function cullMeshFaces(
  mesh: THREE.Mesh,
  config: TopologyConfig,
): { pos: Float32Array; color: Float32Array | null; index: Uint32Array | null; culled: number } {
  const geom = mesh.geometry;
  const posAttr = geom.attributes.position;
  const colAttr = geom.attributes.color;
  const idxAttr = geom.index;

  const totalIdx = idxAttr ? idxAttr.count : posAttr.count;
  const nf = Math.floor(totalIdx / 3);

  const cullBottom = config.cullHiddenFaces && !!mesh.userData.cullBottom;
  const cullNegZ = config.cullHiddenFaces && !!mesh.userData.cullLocalNegZ;
  const cullGround = config.cullGroundFaces && !!mesh.userData.cullGround;

  const posOut = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    posOut[i * 3] = posAttr.getX(i);
    posOut[i * 3 + 1] = posAttr.getY(i);
    posOut[i * 3 + 2] = posAttr.getZ(i);
  }

  let colOut: Float32Array | null = null;
  if (colAttr) {
    colOut = new Float32Array(colAttr.count * 3);
    for (let i = 0; i < colAttr.count; i++) {
      colOut[i * 3] = colAttr.getX(i);
      colOut[i * 3 + 1] = colAttr.getY(i);
      colOut[i * 3 + 2] = colAttr.getZ(i);
    }
  }

  if (!cullBottom && !cullNegZ && !cullGround) {
    let indexArr: Uint32Array | null = null;
    if (idxAttr) {
      indexArr = new Uint32Array(idxAttr.count);
      for (let i = 0; i < idxAttr.count; i++) indexArr[i] = idxAttr.getX(i);
    }
    return { pos: posOut, color: colOut, index: indexArr, culled: 0 };
  }

  let minY = Infinity;
  let minZ = Infinity;
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
  }

  const kept: number[] = [];
  let culled = 0;
  const tmpN: [number, number, number] = [0, 0, 0];

  for (let f = 0; f < nf; f++) {
    const i0 = idxAttr ? idxAttr.getX(f * 3) : f * 3;
    const i1 = idxAttr ? idxAttr.getX(f * 3 + 1) : f * 3 + 1;
    const i2 = idxAttr ? idxAttr.getX(f * 3 + 2) : f * 3 + 2;

    const l = triNormal(posOut, i0, i1, i2, tmpN);
    if (l < 1e-16) {
      culled++;
      continue;
    }
    const nx = tmpN[0] / l;
    const ny = tmpN[1] / l;
    const nz = tmpN[2] / l;

    const cy = (posOut[i0 * 3 + 1] + posOut[i1 * 3 + 1] + posOut[i2 * 3 + 1]) / 3;
    const cz = (posOut[i0 * 3 + 2] + posOut[i1 * 3 + 2] + posOut[i2 * 3 + 2]) / 3;

    if ((cullBottom || cullGround) && ny < -0.9 && cy <= minY + 0.03) {
      culled++;
      continue;
    }
    if (cullNegZ && nz < -0.9 && cz <= minZ + 0.03) {
      culled++;
      continue;
    }

    kept.push(i0, i1, i2);
  }

  return {
    pos: posOut,
    color: colOut,
    index: Uint32Array.from(kept),
    culled,
  };
}

export interface OptimizedHouseResult {
  stats: TopologyStats;
  quadWirePositions: Float32Array;
  triWirePositions: Float32Array;
  vertexPositions: Float32Array;
  partPolyMap: WeakMap<THREE.Mesh, PolyFaceData>;
}

/**
 * Applies automatic topology optimization to an entire generated house group.
 * Mutates mesh geometries in-place (cleanly disposing replaced geometries) and builds
 * world-space quad/tri wireframe & vertex buffers for Blender-style Edit Mode inspection.
 */
export function applyTopologyAutomation(
  houseGroup: THREE.Group,
  config: TopologyConfig,
): OptimizedHouseResult {
  houseGroup.updateMatrixWorld(true);

  const meshes: THREE.Mesh[] = [];
  houseGroup.traverse((ch) => {
    const m = ch as THREE.Mesh;
    if (m.isMesh && m.geometry && m.geometry.attributes.position) {
      meshes.push(m);
    }
  });

  // 1. Raw counts (matching exact Blender Edit Mode count of raw non-indexed geometry)
  let rawVertices = 0;
  let rawTriangles = 0;
  for (const m of meshes) {
    const g = m.geometry;
    const pCount = g.attributes.position.count;
    const tCount = g.index ? g.index.count / 3 : pCount / 3;
    rawVertices += pCount;
    rawTriangles += tCount;
  }
  const rawEdges = rawVertices; // Unwelded triangle soup has 3 unique edges per triangle = rawVertices
  const rawFaces = rawTriangles;

  const partPolyMap = new WeakMap<THREE.Mesh, PolyFaceData>();

  if (!config.enabled) {
    // Original un-welded triangle soup visualization
    const triWireCoords: number[] = [];
    const vertCoords: number[] = [];
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const vC = new THREE.Vector3();

    for (const m of meshes) {
      const g = m.geometry;
      const p = g.attributes.position;
      const idx = g.index;
      const mw = m.matrixWorld;
      const tCount = idx ? idx.count / 3 : p.count / 3;

      for (let i = 0; i < p.count; i++) {
        vA.fromBufferAttribute(p, i).applyMatrix4(mw);
        vertCoords.push(vA.x, vA.y, vA.z);
      }

      for (let f = 0; f < tCount; f++) {
        const i0 = idx ? idx.getX(f * 3) : f * 3;
        const i1 = idx ? idx.getX(f * 3 + 1) : f * 3 + 1;
        const i2 = idx ? idx.getX(f * 3 + 2) : f * 3 + 2;
        vA.fromBufferAttribute(p, i0).applyMatrix4(mw);
        vB.fromBufferAttribute(p, i1).applyMatrix4(mw);
        vC.fromBufferAttribute(p, i2).applyMatrix4(mw);
        triWireCoords.push(
          vA.x,
          vA.y,
          vA.z,
          vB.x,
          vB.y,
          vB.z,
          vB.x,
          vB.y,
          vB.z,
          vC.x,
          vC.y,
          vC.z,
          vC.x,
          vC.y,
          vC.z,
          vA.x,
          vA.y,
          vA.z,
        );
      }
    }

    return {
      stats: {
        rawVertices,
        rawEdges,
        rawFaces,
        rawTriangles,
        cleanVertices: rawVertices,
        cleanEdges: rawEdges,
        cleanFaces: rawFaces,
        quadCount: 0,
        triCount: rawTriangles,
        quadPercent: 0,
        culledFaces: 0,
        dissolvedVerts: 0,
        collapsedFaces: 0,
        vertexReductionPct: 0,
        faceReductionPct: 0,
        meshPartsBefore: meshes.length,
        meshPartsAfter: meshes.length,
      },
      quadWirePositions: new Float32Array(0),
      triWirePositions: Float32Array.from(triWireCoords),
      vertexPositions: Float32Array.from(vertCoords),
      partPolyMap,
    };
  }

  let cleanVertices = 0;
  let cleanEdges = 0;
  let cleanFaces = 0;
  let quadCount = 0;
  let triCount = 0;
  let culledFaces = 0;
  let dissolvedVerts = 0;
  let collapsedFaces = 0;

  const worldQuadEdges: number[] = [];
  const worldTriEdges: number[] = [];
  const worldVerts: number[] = [];
  const tmpV = new THREE.Vector3();

  for (const m of meshes) {
    const culledData = cullMeshFaces(m, config);
    culledFaces += culledData.culled;

    const M = buildInternalMesh(
      culledData.pos,
      culledData.color,
      culledData.index,
      config.weldVertices,
      config.weldThreshold,
      config.preserveColors,
    );

    let dVerts = 0;
    if (config.planarSimplify && M.faceCount > 4) {
      dVerts = planarSimplify(M, config.planarAngle, config.planarTol);
      dissolvedVerts += dVerts;
    }

    let cFaces = 0;
    if (config.collapseEnabled && M.faceCount > 16) {
      const maxErr = Math.max(0.0025, config.planarTol * 2.5) * M.diag;
      cFaces = collapseMesh(M, config.collapseRatio, maxErr);
      collapsedFaces += cFaces;
    }

    let qResult: { faces: number[][]; quadCount: number; triCount: number };
    if (config.quadify) {
      qResult = quadifyMesh(M, config.quadMaxAngle, config.preserveColors);
    } else {
      const rawFacesList: number[][] = [];
      for (let f = 0; f < M.nf; f++) {
        if (!M.alive[f]) continue;
        const o = f * 3;
        rawFacesList.push([M.FV[o], M.FV[o + 1], M.FV[o + 2]]);
      }
      qResult = { faces: rawFacesList, quadCount: 0, triCount: rawFacesList.length };
    }

    const out = buildPolyOutput(
      M,
      qResult.faces,
      qResult.quadCount,
      qResult.triCount,
      config.creaseAngle,
      culledData.culled,
      dVerts,
      cFaces,
    );

    const oldGeom = m.geometry;
    m.geometry = out.geometry;
    oldGeom.dispose();

    // Update material to use smooth split normals instead of forced flatShading
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      const std = mat as THREE.MeshStandardMaterial;
      if (std && std.flatShading) {
        std.flatShading = false;
        std.needsUpdate = true;
      }
    }

    partPolyMap.set(m, out.poly);

    cleanVertices += out.poly.pos.length / 3;
    cleanEdges += out.poly.edgeCount;
    cleanFaces += out.poly.faces.length;
    quadCount += out.poly.quadCount;
    triCount += out.poly.triCount;

    const mw = m.matrixWorld;
    for (let i = 0; i < out.quadEdges.length; i += 3) {
      tmpV.set(out.quadEdges[i], out.quadEdges[i + 1], out.quadEdges[i + 2]).applyMatrix4(mw);
      worldQuadEdges.push(tmpV.x, tmpV.y, tmpV.z);
    }
    for (let i = 0; i < out.triEdges.length; i += 3) {
      tmpV.set(out.triEdges[i], out.triEdges[i + 1], out.triEdges[i + 2]).applyMatrix4(mw);
      worldTriEdges.push(tmpV.x, tmpV.y, tmpV.z);
    }
    for (let i = 0; i < out.vertPositions.length; i += 3) {
      tmpV
        .set(out.vertPositions[i], out.vertPositions[i + 1], out.vertPositions[i + 2])
        .applyMatrix4(mw);
      worldVerts.push(tmpV.x, tmpV.y, tmpV.z);
    }
  }

  const totalExportFaces = Math.max(1, quadCount + triCount);
  const quadPercent = Math.round((quadCount / totalExportFaces) * 100);
  const vertexReductionPct =
    rawVertices > 0 ? Math.max(0, Math.round((1 - cleanVertices / rawVertices) * 100)) : 0;
  const faceReductionPct =
    rawFaces > 0 ? Math.max(0, Math.round((1 - cleanFaces / rawFaces) * 100)) : 0;

  return {
    stats: {
      rawVertices,
      rawEdges,
      rawFaces,
      rawTriangles,
      cleanVertices,
      cleanEdges,
      cleanFaces,
      quadCount,
      triCount,
      quadPercent,
      culledFaces,
      dissolvedVerts,
      collapsedFaces,
      vertexReductionPct,
      faceReductionPct,
      meshPartsBefore: meshes.length,
      meshPartsAfter: config.mergeByMaterial ? 2 : meshes.length,
    },
    quadWirePositions: Float32Array.from(worldQuadEdges),
    triWirePositions: Float32Array.from(worldTriEdges),
    vertexPositions: Float32Array.from(worldVerts),
    partPolyMap,
  };
}

// ---------- EXPORTERS (CLEAN INDEXED + QUADS) ----------

const CRC_TBL = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TBL[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function buildStoreZip(entries: { name: string; data: string | Uint8Array }[]): Uint8Array {
  const te = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  let cSize = 0;

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const nameB = te.encode(e.name);
    const data = typeof e.data === 'string' ? te.encode(e.data) : e.data;
    const crc = crc32(data);
    const sz = data.length;

    const lh = new Uint8Array(30 + nameB.length + sz);
    const lv = new DataView(lh.buffer);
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

    const ch = new Uint8Array(46 + nameB.length);
    const cv = new DataView(ch.buffer);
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

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cSize, true);
  ev.setUint32(16, offset, true);

  const total = new Uint8Array(offset + cSize + 22);
  let p = 0;
  for (let i = 0; i < locals.length; i++) {
    total.set(locals[i], p);
    p += locals[i].length;
  }
  for (let i = 0; i < centrals.length; i++) {
    total.set(centrals[i], p);
    p += centrals[i].length;
  }
  total.set(eocd, p);
  return total;
}

function linearToSRGBScalar(x: number): number {
  const c = clamp(x, 0, 1);
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function buildCleanOBJPayload(
  group: THREE.Group,
  partPolyMap: WeakMap<THREE.Mesh, PolyFaceData>,
  withMtl: boolean,
  safeBase: string,
  mergeByMaterial: boolean,
): { obj: string; mtl: string } {
  group.updateMatrixWorld(true);
  const mtlName = safeBase + '.mtl';
  const objLines: string[] = [
    '# ChubbyHouseMaker Auto-Topology OBJ Export (Clean Welded + Quads)',
  ];
  if (withMtl) objLines.push('mtllib ' + mtlName);
  objLines.push('o ' + safeBase);

  const materials: Record<
    string,
    { r: number; g: number; b: number; er: number; eg: number; eb: number }
  > = {};

  let vOffset = 1;
  let vnOffset = 1;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const nm = new THREE.Matrix3();

  group.traverse((ch) => {
    const mesh = ch as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || !mesh.geometry.attributes.position) return;

    const poly = partPolyMap.get(mesh);
    const mw = mesh.matrixWorld;
    nm.getNormalMatrix(mw);

    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as
      | THREE.MeshStandardMaterial
      | undefined;

    const col = mesh.geometry.attributes.color;
    let avgR = 0.8,
      avgG = 0.76,
      avgB = 0.72;
    if (col && col.count > 0) {
      let sr = 0,
        sg = 0,
        sb = 0;
      for (let i = 0; i < col.count; i++) {
        sr += linearToSRGBScalar(col.getX(i));
        sg += linearToSRGBScalar(col.getY(i));
        sb += linearToSRGBScalar(col.getZ(i));
      }
      avgR = clamp(sr / col.count, 0, 1);
      avgG = clamp(sg / col.count, 0, 1);
      avgB = clamp(sb / col.count, 0, 1);
    }

    let er = 0,
      eg = 0,
      eb = 0;
    if (mat && mat.emissive && mat.emissiveIntensity > 0) {
      er = clamp(linearToSRGBScalar(mat.emissive.r) * mat.emissiveIntensity, 0, 1);
      eg = clamp(linearToSRGBScalar(mat.emissive.g) * mat.emissiveIntensity, 0, 1);
      eb = clamp(linearToSRGBScalar(mat.emissive.b) * mat.emissiveIntensity, 0, 1);
    }

    const hexKey =
      ('0' + Math.round(avgR * 255).toString(16)).slice(-2) +
      ('0' + Math.round(avgG * 255).toString(16)).slice(-2) +
      ('0' + Math.round(avgB * 255).toString(16)).slice(-2) +
      (er + eg + eb > 0.01 ? '_glow' : '');
    const matKey = 'Mat_' + hexKey;
    if (!materials[matKey]) {
      materials[matKey] = { r: avgR, g: avgG, b: avgB, er, eg, eb };
    }

    if (!mergeByMaterial) {
      objLines.push('g ' + (mesh.name || 'part_' + vOffset));
    }
    if (withMtl) objLines.push('usemtl ' + matKey);

    if (poly) {
      const pCount = poly.pos.length / 3;
      for (let i = 0; i < pCount; i++) {
        v.set(poly.pos[i * 3], poly.pos[i * 3 + 1], poly.pos[i * 3 + 2]).applyMatrix4(mw);
        if (poly.posColor) {
          objLines.push(
            `v ${v.x.toFixed(5)} ${v.y.toFixed(5)} ${v.z.toFixed(5)} ${linearToSRGBScalar(poly.posColor[i * 3]).toFixed(4)} ${linearToSRGBScalar(poly.posColor[i * 3 + 1]).toFixed(4)} ${linearToSRGBScalar(poly.posColor[i * 3 + 2]).toFixed(4)}`,
          );
        } else {
          objLines.push(`v ${v.x.toFixed(5)} ${v.y.toFixed(5)} ${v.z.toFixed(5)}`);
        }
      }

      // Write face normals (one clean vn per polygon or per vertex if smooth)
      for (let fi = 0; fi < poly.faces.length; fi++) {
        const f = poly.faces[fi];
        let nx = 0,
          ny = 0,
          nz = 0;
        for (let i = 0; i < f.length; i++) {
          const a = f[i],
            b = f[(i + 1) % f.length];
          nx += (poly.pos[a * 3 + 1] - poly.pos[b * 3 + 1]) * (poly.pos[a * 3 + 2] + poly.pos[b * 3 + 2]);
          ny += (poly.pos[a * 3 + 2] - poly.pos[b * 3 + 2]) * (poly.pos[a * 3] + poly.pos[b * 3]);
          nz += (poly.pos[a * 3] - poly.pos[b * 3]) * (poly.pos[a * 3 + 1] + poly.pos[b * 3 + 1]);
        }
        n.set(nx, ny, nz).applyMatrix3(nm).normalize();
        if (n.lengthSq() < 1e-8) n.set(0, 1, 0);
        objLines.push(`vn ${n.x.toFixed(5)} ${n.y.toFixed(5)} ${n.z.toFixed(5)}`);
        const vnIdx = vnOffset + fi;
        const faceTokens = f.map((vi) => `${vOffset + vi}//${vnIdx}`);
        objLines.push(`f ${faceTokens.join(' ')}`);
      }
      vOffset += pCount;
      vnOffset += poly.faces.length;
    } else {
      const geom = mesh.geometry;
      const pos = geom.attributes.position;
      const norm = geom.attributes.normal;
      const idx = geom.index;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mw);
        if (col) {
          objLines.push(
            `v ${v.x.toFixed(5)} ${v.y.toFixed(5)} ${v.z.toFixed(5)} ${linearToSRGBScalar(col.getX(i)).toFixed(4)} ${linearToSRGBScalar(col.getY(i)).toFixed(4)} ${linearToSRGBScalar(col.getZ(i)).toFixed(4)}`,
          );
        } else {
          objLines.push(`v ${v.x.toFixed(5)} ${v.y.toFixed(5)} ${v.z.toFixed(5)}`);
        }
      }
      if (norm) {
        for (let i = 0; i < norm.count; i++) {
          n.fromBufferAttribute(norm, i).applyMatrix3(nm).normalize();
          objLines.push(`vn ${n.x.toFixed(5)} ${n.y.toFixed(5)} ${n.z.toFixed(5)}`);
        }
      }
      const triIndices = idx ? idx.count : pos.count;
      for (let i = 0; i < triIndices; i += 3) {
        const a = idx ? idx.getX(i) : i;
        const b = idx ? idx.getX(i + 1) : i + 1;
        const c = idx ? idx.getX(i + 2) : i + 2;
        if (norm) {
          objLines.push(
            `f ${vOffset + a}//${vnOffset + a} ${vOffset + b}//${vnOffset + b} ${vOffset + c}//${vnOffset + c}`,
          );
        } else {
          objLines.push(`f ${vOffset + a} ${vOffset + b} ${vOffset + c}`);
        }
      }
      vOffset += pos.count;
      if (norm) vnOffset += norm.count;
    }
  });

  const mtlLines = ['# ChubbyHouseMaker Material Library'];
  for (const mk in materials) {
    const m = materials[mk];
    mtlLines.push(
      'newmtl ' + mk,
      'Ka 0.120 0.120 0.120',
      `Kd ${m.r.toFixed(4)} ${m.g.toFixed(4)} ${m.b.toFixed(4)}`,
      'Ks 0.040 0.040 0.040',
    );
    if (m.er + m.eg + m.eb > 0.01) {
      mtlLines.push(`Ke ${m.er.toFixed(4)} ${m.eg.toFixed(4)} ${m.eb.toFixed(4)}`);
    }
    mtlLines.push('Ns 16.0', 'd 1.0', 'illum 2', '');
  }

  return {
    obj: objLines.join('\n') + '\n',
    mtl: mtlLines.join('\n'),
  };
}

export function exportCleanOBJ(
  group: THREE.Group,
  partPolyMap: WeakMap<THREE.Mesh, PolyFaceData>,
  mergeByMaterial = false,
): string {
  const safeBase = (group.name || 'chubby_house').replace(/[^a-zA-Z0-9_-]+/g, '_');
  return buildCleanOBJPayload(group, partPolyMap, false, safeBase, mergeByMaterial).obj;
}

export function exportCleanOBJZip(
  group: THREE.Group,
  baseName: string,
  partPolyMap: WeakMap<THREE.Mesh, PolyFaceData>,
  mergeByMaterial = false,
): Uint8Array {
  const safeBase = (baseName || group.name || 'chubby_house').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const { obj, mtl } = buildCleanOBJPayload(group, partPolyMap, true, safeBase, mergeByMaterial);
  return buildStoreZip([
    { name: safeBase + '.obj', data: obj },
    { name: safeBase + '.mtl', data: mtl },
  ]);
}

/**
 * Indexed glTF 2.0 binary (.glb) writer preserving welded shared vertices, normals,
 * and linear vertex colors (no forced toNonIndexed 3x bloat!).
 */
export function exportCleanGLB(group: THREE.Group): Uint8Array {
  group.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const nm = new THREE.Matrix3();

  const binChunks: Uint8Array[] = [];
  let binByteLen = 0;
  const bufferViews: unknown[] = [];
  const accessors: unknown[] = [];
  const materials: unknown[] = [];
  const matMap: Record<string, number> = {};

  function pushBin(typedArr: ArrayBufferView) {
    const u8 = new Uint8Array(typedArr.buffer, typedArr.byteOffset, typedArr.byteLength);
    const pad = (4 - (u8.byteLength % 4)) % 4;
    const out = pad ? new Uint8Array(u8.byteLength + pad) : u8;
    if (pad) out.set(u8);
    const offset = binByteLen;
    binChunks.push(out);
    binByteLen += out.byteLength;
    return { offset, length: u8.byteLength };
  }

  function getMatIndex(mat?: THREE.MeshStandardMaterial) {
    const rough = mat && typeof mat.roughness === 'number' ? mat.roughness : 0.82;
    const metal = mat && typeof mat.metalness === 'number' ? mat.metalness : 0.04;
    let er = 0,
      eg = 0,
      eb = 0;
    if (mat && mat.emissive && mat.emissiveIntensity > 0) {
      er = clamp(mat.emissive.r * mat.emissiveIntensity, 0, 1);
      eg = clamp(mat.emissive.g * mat.emissiveIntensity, 0, 1);
      eb = clamp(mat.emissive.b * mat.emissiveIntensity, 0, 1);
    }
    const key = `${rough.toFixed(2)}_${metal.toFixed(2)}_${er.toFixed(2)}_${eg.toFixed(2)}_${eb.toFixed(2)}`;
    if (matMap[key] !== undefined) return matMap[key];
    const mObj: Record<string, unknown> = {
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        roughnessFactor: rough,
        metallicFactor: metal,
      },
    };
    if (er + eg + eb > 0.01) mObj.emissiveFactor = [er, eg, eb];
    const idx = materials.length;
    materials.push(mObj);
    matMap[key] = idx;
    return idx;
  }

  interface Bucket {
    pos: number[];
    norm: number[];
    col: number[];
    indices: number[];
  }
  const buckets: Bucket[] = [];

  group.traverse((ch) => {
    const mesh = ch as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || !mesh.geometry.attributes.position) return;

    const g = mesh.geometry;
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const col = g.attributes.color;
    const idxAttr = g.index;

    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as
      | THREE.MeshStandardMaterial
      | undefined;
    const matIdx = getMatIndex(mat);
    if (!buckets[matIdx]) {
      buckets[matIdx] = { pos: [], norm: [], col: [], indices: [] };
    }
    const b = buckets[matIdx];
    const vBase = b.pos.length / 3;
    const mw = mesh.matrixWorld;
    nm.getNormalMatrix(mw);

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mw);
      b.pos.push(v.x, v.y, v.z);
      if (norm) {
        n.fromBufferAttribute(norm, i).applyMatrix3(nm).normalize();
        b.norm.push(n.x, n.y, n.z);
      } else {
        b.norm.push(0, 1, 0);
      }
      if (col) {
        b.col.push(clamp(col.getX(i), 0, 1), clamp(col.getY(i), 0, 1), clamp(col.getZ(i), 0, 1));
      } else {
        b.col.push(1, 1, 1);
      }
    }

    if (idxAttr) {
      for (let i = 0; i < idxAttr.count; i++) {
        b.indices.push(vBase + idxAttr.getX(i));
      }
    } else {
      for (let i = 0; i < pos.count; i++) {
        b.indices.push(vBase + i);
      }
    }
  });

  const primitives: unknown[] = [];
  for (let bi = 0; bi < buckets.length; bi++) {
    const bk = buckets[bi];
    if (!bk || bk.pos.length === 0 || bk.indices.length === 0) continue;

    const mPos = Float32Array.from(bk.pos);
    const mNorm = Float32Array.from(bk.norm);
    const mCol = Float32Array.from(bk.col);
    const mIdx = Uint32Array.from(bk.indices);
    const vertCount = mPos.length / 3;

    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let vi = 0; vi < vertCount; vi++) {
      const px = mPos[vi * 3],
        py = mPos[vi * 3 + 1],
        pz = mPos[vi * 3 + 2];
      if (px < min[0]) min[0] = px;
      if (py < min[1]) min[1] = py;
      if (pz < min[2]) min[2] = pz;
      if (px > max[0]) max[0] = px;
      if (py > max[1]) max[1] = py;
      if (pz > max[2]) max[2] = pz;
    }

    const pv = pushBin(mPos);
    const pView = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: pv.offset, byteLength: pv.length, target: 34962 });
    const pAcc = accessors.length;
    accessors.push({
      bufferView: pView,
      componentType: 5126,
      count: vertCount,
      type: 'VEC3',
      min,
      max,
    });

    const nv = pushBin(mNorm);
    const nView = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: nv.offset, byteLength: nv.length, target: 34962 });
    const nAcc = accessors.length;
    accessors.push({ bufferView: nView, componentType: 5126, count: vertCount, type: 'VEC3' });

    const cv = pushBin(mCol);
    const cView = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: cv.offset, byteLength: cv.length, target: 34962 });
    const cAcc = accessors.length;
    accessors.push({ bufferView: cView, componentType: 5126, count: vertCount, type: 'VEC3' });

    const iv = pushBin(mIdx);
    const iView = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: iv.offset, byteLength: iv.length, target: 34963 });
    const iAcc = accessors.length;
    accessors.push({
      bufferView: iView,
      componentType: 5125, // UNSIGNED_INT
      count: mIdx.length,
      type: 'SCALAR',
    });

    primitives.push({
      attributes: { POSITION: pAcc, NORMAL: nAcc, COLOR_0: cAcc },
      indices: iAcc,
      material: bi,
    });
  }

  const gltfJson = {
    asset: { version: '2.0', generator: 'ChubbyHouseMaker AutoTopology' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: group.name || 'ChubbyHouse' }],
    meshes: [{ name: group.name || 'ChubbyHouse', primitives }],
    materials,
    bufferViews,
    accessors,
    buffers: [{ byteLength: binByteLen }],
  };

  const te = new TextEncoder();
  const jsonBytesRaw = te.encode(JSON.stringify(gltfJson));
  const jsonPad = (4 - (jsonBytesRaw.byteLength % 4)) % 4;
  const jsonBytes = new Uint8Array(jsonBytesRaw.byteLength + jsonPad);
  jsonBytes.set(jsonBytesRaw);
  for (let jp = 0; jp < jsonPad; jp++) jsonBytes[jsonBytesRaw.byteLength + jp] = 0x20;

  const totalLen = 12 + 8 + jsonBytes.byteLength + 8 + binByteLen;
  const glb = new Uint8Array(totalLen);
  const dv = new DataView(glb.buffer);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, totalLen, true);
  dv.setUint32(12, jsonBytes.byteLength, true);
  dv.setUint32(16, 0x4e4f534a, true);
  glb.set(jsonBytes, 20);
  const binHeaderOff = 20 + jsonBytes.byteLength;
  dv.setUint32(binHeaderOff, binByteLen, true);
  dv.setUint32(binHeaderOff + 4, 0x004e4942, true);
  let bp = binHeaderOff + 8;
  for (let bi = 0; bi < binChunks.length; bi++) {
    glb.set(binChunks[bi], bp);
    bp += binChunks[bi].byteLength;
  }
  return glb;
}
