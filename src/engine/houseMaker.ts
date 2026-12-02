import * as THREE from 'three';
import type {
  HouseParams,
  PaletteKey,
  PartExtent,
  PartKind,
  PresetKey,
  RumahStyleJson,
  WallFace,
  WallKey,
} from './types';
import { RUMAH_PALETTES, RUMAH_STYLES } from '../rumah';

export const DEFAULT_PARAMS: HouseParams = {
  preset: 'tavern',
  seed: 42,
  width: 2.35,
  depth: 2.25,
  height1: 1.95,
  floor1WallStyle: 'solid',
  openWallKneeHeight: 0.38,
  openWallRails: 2,
  feedTroughEnabled: true,
  floors: 2,
  gable1: true,
  gable2: true,
  floorTrim: true,
  upperScale: 0.78,
  upperWidthScale: 1,
  upperHeight: 1.85,
  upperOffsetX: 0,
  upperOffsetZ: 0,
  terraceEnabled: false,
  balconyDoorEnabled: true,
  cornerRoundness: 0,
  ridgeAxis: 'z',
  wingEnabled: true,
  wingSide: 'right',
  wingRoofType: 'shed',
  wingWidth: 1.25,
  wingDepth: 1.45,
  wingHeight: 1.38,
  porchEnabled: false,
  porchSide: 'right',
  porchWidth: 1.08,
  porchDepth: 0.9,
  porchHeight: 1.15,
  dormerEnabled: false,
  leanX: 0.06,
  leanZ: -0.04,
  flare: 0.14,
  bulge: 0.075,
  wobble: 0.055,
  roofPitch: 1.25,
  roofOverhang: 0.28,
  roofSag: 0.11,
  roofTileStyle: 'flat',
  roofTrimThick: 0,
  shingleRows: 4,
  shingleChaos: 0.42,
  ridgeProtrude: 0.24,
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
  baseSlabEnabled: false,
  foliageDensity: 0.75,
  clayMode: false,
  palette: 'tavern',
  colorWall: '#eadcc9',
  colorRoof: '#a34636',
  colorTimber: '#5e3b26',
  colorStone: '#8b857d',
  colorAccent: '#c9883b',
  colorWindow: '#ffbe5c',
  colorFoliage: '#688c4b',
};

export const PALETTES: Record<
  PaletteKey,
  {
    name: string;
    colorWall: string;
    colorRoof: string;
    colorTimber: string;
    colorStone: string;
    colorAccent: string;
    colorWindow: string;
    colorFoliage: string;
  }
> = RUMAH_PALETTES;

export const PRESETS: Record<PresetKey, RumahStyleJson> = RUMAH_STYLES;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function mulberry32(seed: number): () => number {
  let a = (seed | 0) + 0x6d2b79f5;
  return () => {
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    a = (a + 0x6d2b79f5) | 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function mergeParams(raw?: Partial<HouseParams>): HouseParams {
  return { ...DEFAULT_PARAMS, ...(raw ?? {}) };
}

function colorWithJitter(hex: string, lumShift: number, clayMode: boolean): THREE.Color {
  const baseHex = clayMode ? '#cfc3b6' : hex;
  const c = new THREE.Color(baseHex);
  if (lumShift) {
    c.offsetHSL(0, clayMode ? -0.02 : 0, lumShift);
  }
  return c;
}

function bakeColor(
  geom: THREE.BufferGeometry,
  hex: string,
  lumShift: number,
  clayMode: boolean,
  vertJitter: number,
): THREE.BufferGeometry {
  const pos = geom.attributes.position;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const c = colorWithJitter(hex, lumShift, clayMode);
  let minY = Infinity;
  let maxY = -Infinity;
  if (vertJitter) {
    for (let i = 0; i < count; i++) {
      const y = pos.getY(i);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const spanY = Math.max(0.001, maxY - minY);
  const tmp = new THREE.Color();
  for (let i = 0; i < count; i++) {
    tmp.copy(c);
    if (vertJitter) {
      const ny = (pos.getY(i) - minY) / spanY;
      tmp.offsetHSL(0, 0, (ny - 0.45) * vertJitter * 0.55);
    }
    colors[i * 3] = clamp(tmp.r, 0, 1);
    colors[i * 3 + 1] = clamp(tmp.g, 0, 1);
    colors[i * 3 + 2] = clamp(tmp.b, 0, 1);
  }
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geom;
}

interface DeformOpts {
  width?: number;
  height?: number;
  depth?: number;
  flare?: number;
  bulge?: number;
  leanX?: number;
  leanZ?: number;
  wobble?: number;
  seed?: number;
  yCenter?: number;
  cornerRoundness?: number;
  ridgeAxis?: 'z' | 'x';
  gablePeakPitch?: number;
  gableRoofHalfW?: number;
  gableRoofDepth?: number;
  gableSag?: number;
}

function deformOrganic(geom: THREE.BufferGeometry, opts: DeformOpts): THREE.BufferGeometry {
  const pos = geom.attributes.position;
  const h = opts.height || 2;
  const w = opts.width || 2;
  const d = opts.depth || 2;
  const flare = opts.flare || 0;
  const bulge = opts.bulge || 0;
  const leanX = opts.leanX || 0;
  const leanZ = opts.leanZ || 0;
  const wobble = opts.wobble || 0;
  const seed = opts.seed || 1;
  const yOffset = opts.yCenter || 0;
  const gablePeakPitch = opts.gablePeakPitch || 0;
  const gableRoofHalfW = opts.gableRoofHalfW || 0;
  const gableRoofDepth = opts.gableRoofDepth || 0;
  const gableSag = opts.gableSag || 0;

  const phX = (seed * 1.371) % (Math.PI * 2);
  const phZ = (seed * 2.193) % (Math.PI * 2);
  const phY = (seed * 3.079) % (Math.PI * 2);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const ny = clamp((y - yOffset + h * 0.5) / Math.max(0.001, h), 0, 1);
    const flareCurve = (ny - 0.22) * flare * 1.15;
    const belly = Math.sin(ny * Math.PI) * bulge;
    const breath = wobble > 0 ? Math.sin(ny * Math.PI * 2.1 + phY) * wobble * 0.42 : 0;
    const sx = 1 + flareCurve + belly + breath;
    const sz = 1 + flareCurve + belly - breath * 0.45;

    let nx = x * sx + leanX * ny * h * 0.55;
    let nz = z * sz + leanZ * ny * h * 0.55;
    let dy = 0;

    if (wobble > 0) {
      const groundPin = clamp(ny * 2.1, 0.16, 1);
      const peakDamp = gablePeakPitch > 0 && ny > 0.99 ? 0.25 : 1;
      const swayX =
        (Math.sin(ny * Math.PI * 1.55 + phX) - Math.sin(phX) * (1 - ny)) * wobble * 0.85 * groundPin;
      const swayZ =
        (Math.sin(ny * Math.PI * 1.35 + phZ) - Math.sin(phZ) * (1 - ny)) * wobble * 0.85 * groundPin;
      const nxNorm = x / Math.max(0.05, w * 0.5);
      const nzNorm = z / Math.max(0.05, d * 0.5);
      nx += swayX;
      nz += swayZ;
      dy +=
        (Math.sin(nxNorm * 1.3 + phX) * 0.42 + Math.cos(nzNorm * 1.3 + phZ) * 0.42) *
        wobble *
        0.3 *
        groundPin *
        peakDamp;
    }

    if (gablePeakPitch > 0 && ny > 0.999) {
      const relX = x * sx;
      const relZ = z * sz;
      const halfSpan = Math.max(0.05, gableRoofHalfW || w * 0.5 + 0.25);
      const rDepth = Math.max(0.1, gableRoofDepth || d + 0.5);
      const absT = clamp(Math.abs(relX) / halfSpan, 0, 1);
      const uZ = clamp((relZ + rDepth * 0.5) / rDepth, 0, 1);
      const centerSag = Math.sin(uZ * Math.PI) * gableSag;
      const eaveCurl = Math.pow(absT, 2.2) * 0.06;
      dy += (1 - absT) * gablePeakPitch - centerSag * (1 - absT * 0.55) + eaveCurl - 0.11;
    }

    pos.setXYZ(i, nx, y + dy, nz);
  }
  pos.needsUpdate = true;
  const flat = geom.index ? geom.toNonIndexed() : geom;
  flat.computeVertexNormals();
  return flat;
}

function createWallTransform(opts: DeformOpts) {
  const w = opts.width || 2;
  const h = opts.height || 2;
  const d = opts.depth || 2;
  const flare = opts.flare || 0;
  const bulge = opts.bulge || 0;
  const leanX = opts.leanX || 0;
  const leanZ = opts.leanZ || 0;
  const wobble = opts.wobble || 0;
  const seed = opts.seed || 1;
  const ridgeAxis: 'z' | 'x' = opts.ridgeAxis === 'x' ? 'x' : 'z';
  const gablePeakPitch = opts.gablePeakPitch || 0;
  const gableRoofHalfW = opts.gableRoofHalfW || 0;
  const gableRoofDepth = opts.gableRoofDepth || 0;
  const gableSag = opts.gableSag || 0;

  const hw = w * 0.5;
  const hd = d * 0.5;
  const phX = (seed * 1.371) % (Math.PI * 2);
  const phZ = (seed * 2.193) % (Math.PI * 2);
  const phY = (seed * 3.079) % (Math.PI * 2);

  return function transformPt(
    x: number,
    y: number,
    z: number,
    nyOverride?: number,
  ): [number, number, number] {
    const ny =
      nyOverride !== undefined ? nyOverride : clamp((y + h * 0.5) / Math.max(0.001, h), 0, 1);
    const flareCurve = (ny - 0.22) * flare * 1.15;
    const belly = Math.sin(ny * Math.PI) * bulge;
    const breath = wobble > 0 ? Math.sin(ny * Math.PI * 2.1 + phY) * wobble * 0.42 : 0;
    const sx = 1 + flareCurve + belly + breath;
    const sz = 1 + flareCurve + belly - breath * 0.45;
    let nx = x * sx + leanX * ny * h * 0.55;
    let nz = z * sz + leanZ * ny * h * 0.55;
    let dy = 0;

    if (wobble > 0) {
      const groundPin = clamp(ny * 2.1, 0.16, 1);
      const peakDamp = gablePeakPitch > 0 && ny >= 0.999 ? 0.25 : 1;
      const swayX =
        (Math.sin(ny * Math.PI * 1.55 + phX) - Math.sin(phX) * (1 - ny)) *
        wobble *
        0.85 *
        groundPin;
      const swayZ =
        (Math.sin(ny * Math.PI * 1.35 + phZ) - Math.sin(phZ) * (1 - ny)) *
        wobble *
        0.85 *
        groundPin;
      const nxNorm = x / Math.max(0.05, hw);
      const nzNorm = z / Math.max(0.05, hd);
      nx += swayX;
      nz += swayZ;
      dy +=
        (Math.sin(nxNorm * 1.3 + phX) * 0.42 + Math.cos(nzNorm * 1.3 + phZ) * 0.42) *
        wobble *
        0.3 *
        groundPin *
        peakDamp;
    }

    if (gablePeakPitch > 0 && ny >= 0.999) {
      const relX = x * sx;
      const relZ = z * sz;
      if (ridgeAxis === 'x') {
        const halfSpan = Math.max(0.05, gableRoofHalfW || hd + 0.25);
        const rLen = Math.max(0.1, gableRoofDepth || w + 0.5);
        const absT = clamp(Math.abs(relZ) / halfSpan, 0, 1);
        const uX = clamp((relX + rLen * 0.5) / rLen, 0, 1);
        const centerSag = Math.sin(uX * Math.PI) * gableSag;
        const eaveCurl = Math.pow(absT, 2.2) * 0.06;
        dy += (1 - absT) * gablePeakPitch - centerSag * (1 - absT * 0.55) + eaveCurl - 0.11;
      } else {
        const halfSpan = Math.max(0.05, gableRoofHalfW || hw + 0.25);
        const rDepth = Math.max(0.1, gableRoofDepth || d + 0.5);
        const absT = clamp(Math.abs(relX) / halfSpan, 0, 1);
        const uZ = clamp((relZ + rDepth * 0.5) / rDepth, 0, 1);
        const centerSag = Math.sin(uZ * Math.PI) * gableSag;
        const eaveCurl = Math.pow(absT, 2.2) * 0.06;
        dy += (1 - absT) * gablePeakPitch - centerSag * (1 - absT * 0.55) + eaveCurl - 0.11;
      }
    }

    return [nx, y + dy, nz];
  };
}

function buildWallPerimeterRing(
  hw: number,
  hd: number,
  cornerRoundness: number,
  ridgeAxis: 'z' | 'x',
  gablePeakPitch: number,
): [number, number, boolean][] {
  if (gablePeakPitch <= 0 && cornerRoundness <= 0.02) {
    return [
      [-hw, -hd, false],
      [hw, -hd, false],
      [hw, hd, false],
      [-hw, hd, false],
    ];
  }

  const cr = cornerRoundness > 0.02 ? cornerRoundness * Math.min(hw, hd) * 0.68 : 0;
  const arcSteps = cr > 0.01 ? 3 : 0;
  const ringCoords: [number, number, boolean][] = [];

  const pushPt = (px: number, pz: number, isPeak: boolean) => {
    if (ringCoords.length > 0) {
      const last = ringCoords[ringCoords.length - 1];
      if (Math.hypot(last[0] - px, last[1] - pz) < 1e-4) {
        if (isPeak) last[2] = true;
        return;
      }
    }
    ringCoords.push([px, pz, isPeak]);
  };

  const addEdge = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    steps: number,
    peakMid: boolean,
  ) => {
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = x0 + (x1 - x0) * t;
      const pz = z0 + (z1 - z0) * t;
      const isPeak = peakMid && Math.abs(t - 0.5) < 1e-3;
      pushPt(px, pz, isPeak);
    }
  };

  const addCornerArc = (cx: number, cz: number, a0: number, a1: number) => {
    if (arcSteps === 0) return;
    for (let s = 1; s < arcSteps; s++) {
      const a = a0 + ((a1 - a0) * s) / arcSteps;
      pushPt(cx + Math.cos(a) * cr, cz + Math.sin(a) * cr, false);
    }
  };

  addEdge(-hw + cr, -hd, hw - cr, -hd, ridgeAxis === 'z' ? 2 : 4, ridgeAxis === 'z');
  addCornerArc(hw - cr, -hd + cr, Math.PI * 1.5, Math.PI * 2);
  addEdge(hw, -hd + cr, hw, hd - cr, ridgeAxis === 'x' ? 2 : 4, ridgeAxis === 'x');
  addCornerArc(hw - cr, hd - cr, 0, Math.PI * 0.5);
  addEdge(hw - cr, hd, -hw + cr, hd, ridgeAxis === 'z' ? 2 : 4, ridgeAxis === 'z');
  addCornerArc(-hw + cr, hd - cr, Math.PI * 0.5, Math.PI);
  addEdge(-hw, hd - cr, -hw, -hd + cr, ridgeAxis === 'x' ? 2 : 4, ridgeAxis === 'x');
  addCornerArc(-hw + cr, -hd + cr, Math.PI, Math.PI * 1.5);

  if (
    ringCoords.length > 1 &&
    Math.hypot(
      ringCoords[0][0] - ringCoords[ringCoords.length - 1][0],
      ringCoords[0][1] - ringCoords[ringCoords.length - 1][1],
    ) < 1e-4
  ) {
    ringCoords.pop();
  }
  return ringCoords;
}

function computeRingOutwardNormals(
  ringXZ: [number, number][],
  closed: boolean,
): [number, number][] {
  const n = ringXZ.length;
  if (n < 2) return ringXZ.map(() => [0, 0]);
  const edgeCount = closed ? n : n - 1;
  const edgeNormals: [number, number][] = [];
  for (let i = 0; i < edgeCount; i++) {
    const a = ringXZ[i];
    const b = ringXZ[(i + 1) % n];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    edgeNormals.push([dz / len, -dx / len]);
  }
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    if (!closed && i === 0) {
      out.push(edgeNormals[0]);
      continue;
    }
    if (!closed && i === n - 1) {
      out.push(edgeNormals[edgeNormals.length - 1]);
      continue;
    }
    const prevN = edgeNormals[(i - 1 + edgeCount) % edgeCount];
    const nextN = edgeNormals[i % edgeCount];
    const bx = prevN[0] + nextN[0];
    const bz = prevN[1] + nextN[1];
    const bLen = Math.hypot(bx, bz);
    if (bLen < 1e-4) {
      out.push(nextN);
    } else {
      const ux = bx / bLen;
      const uz = bz / bLen;
      const dot = ux * nextN[0] + uz * nextN[1];
      const miter = Math.min(1.45, 1 / Math.max(0.45, dot));
      out.push([ux * miter, uz * miter]);
    }
  }
  return out;
}

function buildContourBand(
  opts: DeformOpts,
  layers: { ny: number; yRelCenter: number; outOffset: number }[],
): THREE.BufferGeometry {
  const w = opts.width || 2;
  const h = opts.height || 2;
  const d = opts.depth || 2;
  const cornerRoundness = clamp(opts.cornerRoundness || 0, 0, 1);
  const ridgeAxis: 'z' | 'x' = opts.ridgeAxis === 'x' ? 'x' : 'z';
  const transformPt = createWallTransform({ ...opts, gablePeakPitch: 0 });
  const ringCoords = buildWallPerimeterRing(w * 0.5, d * 0.5, cornerRoundness, ridgeAxis, 0);
  const ringN = ringCoords.length;

  const positions: number[] = [];
  const indices: number[] = [];

  for (let li = 0; li < layers.length; li++) {
    const layer = layers[li];
    const baseY = -h * 0.5 + layer.ny * h;
    const basePts: [number, number, number][] = [];
    for (let k = 0; k < ringN; k++) {
      const pt = transformPt(ringCoords[k][0], baseY, ringCoords[k][1], layer.ny);
      basePts.push(pt);
    }
    const norms = computeRingOutwardNormals(
      basePts.map((p) => [p[0], p[2]]),
      true,
    );
    for (let k = 0; k < ringN; k++) {
      const dy = basePts[k][1] - baseY;
      positions.push(
        basePts[k][0] + norms[k][0] * layer.outOffset,
        layer.yRelCenter + dy,
        basePts[k][2] + norms[k][1] * layer.outOffset,
      );
    }
  }

  for (let li = 0; li < layers.length - 1; li++) {
    const r0 = li * ringN;
    const r1 = (li + 1) * ringN;
    for (let k = 0; k < ringN; k++) {
      const kn = (k + 1) % ringN;
      indices.push(r0 + kn, r0 + k, r1 + k, r0 + kn, r1 + k, r1 + kn);
    }
  }

  const botLayer = layers[0];
  const topLayer = layers[layers.length - 1];
  const botBaseY = -h * 0.5 + botLayer.ny * h;
  const topBaseY = -h * 0.5 + topLayer.ny * h;
  const botCenterPt = transformPt(0, botBaseY, 0, botLayer.ny);
  const topCenterPt = transformPt(0, topBaseY, 0, topLayer.ny);

  const botCenterIdx = positions.length / 3;
  positions.push(
    botCenterPt[0],
    botLayer.yRelCenter + (botCenterPt[1] - botBaseY),
    botCenterPt[2],
  );
  for (let k = 0; k < ringN; k++) {
    indices.push(botCenterIdx, k, (k + 1) % ringN);
  }

  const topRing = (layers.length - 1) * ringN;
  const topCenterIdx = positions.length / 3;
  positions.push(
    topCenterPt[0],
    topLayer.yRelCenter + (topCenterPt[1] - topBaseY),
    topCenterPt[2],
  );
  for (let k = 0; k < ringN; k++) {
    const kn = (k + 1) % ringN;
    indices.push(topCenterIdx, topRing + kn, topRing + k);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  const flat = geom.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

function distToPolygonXZ(px: number, pz: number, poly: [number, number][]): number {
  let inside = false;
  let minD2 = Infinity;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i][0],
      zi = poly[i][1];
    const xj = poly[j][0],
      zj = poly[j][1];
    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;

    const dx = xj - xi;
    const dz = zj - zi;
    const len2 = dx * dx + dz * dz;
    const t = len2 > 1e-8 ? clamp(((px - xi) * dx + (pz - zi) * dz) / len2, 0, 1) : 0;
    const cx = xi + dx * t;
    const cz = zi + dz * t;
    const d2 = (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
    if (d2 < minD2) minD2 = d2;
  }
  return inside ? 0 : Math.sqrt(minD2);
}

function buildContourRibbonMesh(
  pts: [number, number, number][],
  normals: [number, number][],
  closed: boolean,
  outOff: number,
  inOff: number,
  yBot: number,
  yTop: number,
): THREE.BufferGeometry {
  const n = pts.length;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    const [px, py, pz] = pts[i];
    const [nx, nz] = normals[i];
    positions.push(px + nx * outOff, py + yBot, pz + nz * outOff); // 0: outBot
    positions.push(px + nx * outOff, py + yTop, pz + nz * outOff); // 1: outTop
    positions.push(px + nx * inOff, py + yTop, pz + nz * inOff); // 2: inTop
    positions.push(px + nx * inOff, py + yBot, pz + nz * inOff); // 3: inBot
  }

  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const i0 = i * 4;
    const i1 = ((i + 1) % n) * 4;
    // Outer wall (CCW outward)
    indices.push(i0 + 0, i0 + 1, i1 + 1, i0 + 0, i1 + 1, i1 + 0);
    // Top cap (+Y)
    indices.push(i0 + 1, i0 + 2, i1 + 2, i0 + 1, i1 + 2, i1 + 1);
    // Inner wall (CCW inward)
    indices.push(i0 + 2, i0 + 3, i1 + 3, i0 + 2, i1 + 3, i1 + 2);
    // Bottom cap (-Y)
    indices.push(i0 + 3, i0 + 0, i1 + 0, i0 + 3, i1 + 0, i1 + 3);
  }

  if (!closed && n >= 2) {
    // Start cap (faces -tangent)
    indices.push(0, 3, 2, 0, 2, 1);
    // End cap (faces +tangent)
    const e = (n - 1) * 4;
    indices.push(e + 0, e + 1, e + 2, e + 0, e + 2, e + 3);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  const flat = geom.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

function buildTransformedWallBox(
  transformPt: (vx: number, vy: number, vz: number, ny: number) => [number, number, number],
  totalH: number,
  x0: number,
  x1: number,
  y0Local: number,
  y1Local: number,
  z0: number,
  z1: number,
  segX = 1,
  segY = 2,
  segZ = 2,
): THREE.BufferGeometry {
  const bx = Math.max(0.01, x1 - x0);
  const by = Math.max(0.01, y1Local - y0Local);
  const bz = Math.max(0.01, z1 - z0);
  const cx = (x0 + x1) * 0.5;
  const cy = (y0Local + y1Local) * 0.5;
  const cz = (z0 + z1) * 0.5;
  const boxG = new THREE.BoxGeometry(bx, by, bz, segX, segY, segZ);
  const pos = boxG.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + cx;
    const wy = pos.getY(i) + cy;
    const wz = pos.getZ(i) + cz;
    const ny = clamp((wy + totalH * 0.5) / Math.max(0.1, totalH), 0, 1);
    const pt = transformPt(wx, wy, wz, ny);
    pos.setXYZ(i, pt[0], pt[1], pt[2]);
  }
  pos.needsUpdate = true;
  const flat = boxG.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

function buildStylizedWall(opts: DeformOpts): THREE.BufferGeometry {
  const w = opts.width || 2;
  const h = opts.height || 2;
  const d = opts.depth || 2;
  const cornerRoundness = clamp(opts.cornerRoundness || 0, 0, 1);
  const ridgeAxis: 'z' | 'x' = opts.ridgeAxis === 'x' ? 'x' : 'z';
  const gablePeakPitch = opts.gablePeakPitch || 0;

  const hw = w * 0.5;
  const hd = d * 0.5;
  const segY = cornerRoundness > 0.05 ? 5 : 4;
  const transformPt = createWallTransform(opts);

  const positions: number[] = [];
  const indices: number[] = [];

  if (gablePeakPitch <= 0 && cornerRoundness <= 0.02) {
    const corners: [number, number][] = [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ];
    for (let iy = 0; iy <= segY; iy++) {
      const ny = iy / segY;
      const y = -h * 0.5 + ny * h;
      for (let c = 0; c < 4; c++) {
        const pt = transformPt(corners[c][0], y, corners[c][1], ny);
        positions.push(pt[0], pt[1], pt[2]);
      }
    }
    for (let iy = 0; iy < segY; iy++) {
      const r0 = iy * 4;
      const r1 = (iy + 1) * 4;
      indices.push(r0 + 3, r0 + 2, r1 + 2, r0 + 3, r1 + 2, r1 + 3);
      indices.push(r0 + 2, r0 + 1, r1 + 1, r0 + 2, r1 + 1, r1 + 2);
      indices.push(r0 + 1, r0 + 0, r1 + 0, r0 + 1, r1 + 0, r1 + 1);
      indices.push(r0 + 0, r0 + 3, r1 + 3, r0 + 0, r1 + 3, r1 + 0);
    }
    const top = segY * 4;
    indices.push(3, 0, 1, 3, 1, 2);
    indices.push(top + 0, top + 3, top + 2, top + 0, top + 2, top + 1);
  } else {
    const ringCoords = buildWallPerimeterRing(hw, hd, cornerRoundness, ridgeAxis, gablePeakPitch);
    const ringN = ringCoords.length;
    for (let iy = 0; iy <= segY; iy++) {
      const ny = iy / segY;
      const y = -h * 0.5 + ny * h;
      const isTopEave = iy === segY && gablePeakPitch > 0;
      for (let k = 0; k < ringN; k++) {
        const pt = transformPt(
          ringCoords[k][0],
          y,
          ringCoords[k][1],
          isTopEave && ringCoords[k][2] ? 0.995 : ny,
        );
        positions.push(pt[0], pt[1], pt[2]);
      }
    }

    for (let iy = 0; iy < segY; iy++) {
      const r0 = iy * ringN;
      const r1 = (iy + 1) * ringN;
      for (let k = 0; k < ringN; k++) {
        const kn = (k + 1) % ringN;
        indices.push(r0 + kn, r0 + k, r1 + k, r0 + kn, r1 + k, r1 + kn);
      }
    }

    const topRing = segY * ringN;
    if (gablePeakPitch > 0) {
      const ridgeIdx: number[] = [];
      for (let k = 0; k < ringN; k++) {
        const rx = ridgeAxis === 'x' ? ringCoords[k][0] : 0;
        const rz = ridgeAxis === 'x' ? 0 : ringCoords[k][1];
        const rPt = transformPt(rx, h * 0.5, rz, 1.0);
        ridgeIdx.push(positions.length / 3);
        positions.push(rPt[0], rPt[1], rPt[2]);
      }
      for (let k = 0; k < ringN; k++) {
        const kn = (k + 1) % ringN;
        const v0 = topRing + k;
        const v1 = topRing + kn;
        const r0 = ridgeIdx[k];
        const r1 = ridgeIdx[kn];
        const d0 =
          ridgeAxis === 'x' ? Math.abs(ringCoords[k][1]) : Math.abs(ringCoords[k][0]);
        const d1 =
          ridgeAxis === 'x' ? Math.abs(ringCoords[kn][1]) : Math.abs(ringCoords[kn][0]);
        if (d0 > 1e-4 || d1 > 1e-4) {
          indices.push(v0, r0, v1);
          indices.push(r0, r1, v1);
        }
      }
    } else {
      const topCenterIdx = positions.length / 3;
      const topCenter = transformPt(0, h * 0.5, 0, 1.0);
      positions.push(topCenter[0], topCenter[1], topCenter[2]);
      for (let k = 0; k < ringN; k++) {
        const kn = (k + 1) % ringN;
        indices.push(topCenterIdx, topRing + kn, topRing + k);
      }
    }

    const botCenterIdx = positions.length / 3;
    const botCenter = transformPt(0, -h * 0.5, 0, 0);
    positions.push(botCenter[0], botCenter[1], botCenter[2]);
    for (let k = 0; k < ringN; k++) {
      indices.push(botCenterIdx, k, (k + 1) % ringN);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  const flat = geom.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

function buildGableRoofCore(
  width: number,
  depth: number,
  pitch: number,
  eaveDrop: number,
  sag: number,
  wobble: number,
  seed: number,
  openGableBottom?: boolean,
): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const segZ = 4;
  const segSlope = 2;
  const positions: number[] = [];
  const indices: number[] = [];
  const phX = (seed * 1.43) % (Math.PI * 2);
  const phY = (seed * 2.31) % (Math.PI * 2);

  function sampleCross(t: number, uZ: number): [number, number, number] {
    const z = -hd + uZ * depth;
    const flareOut = 1 + Math.sin(uZ * Math.PI) * 0.04;
    let x = t * hw * flareOut;
    const absT = Math.abs(t);
    const ridgeProfile = 1 - absT;
    const centerSag = Math.sin(uZ * Math.PI) * sag;
    const eaveCurl = Math.pow(absT, 2.2) * 0.06;
    let y = ridgeProfile * pitch - centerSag * (1 - absT * 0.55) + eaveCurl - eaveDrop;
    if (wobble > 0) {
      x += Math.sin(uZ * Math.PI * 1.4 + phX) * wobble * 0.55;
      y += Math.sin(uZ * Math.PI * 1.8 + phY) * wobble * 0.35 * (0.4 + 0.6 * absT);
    }
    return [x, y, z];
  }

  const thick = 0.14;
  const cols = segSlope * 2 + 1;
  const rows = segZ + 1;
  const topStart = 0;

  for (let iz = 0; iz < rows; iz++) {
    const uZ = iz / segZ;
    for (let ic = 0; ic < cols; ic++) {
      const t = (ic / (cols - 1)) * 2 - 1;
      const pt = sampleCross(t, uZ);
      positions.push(pt[0], pt[1], pt[2]);
    }
  }
  const botStart = positions.length / 3;
  for (let iz = 0; iz < rows; iz++) {
    const uZ = iz / segZ;
    for (let ic = 0; ic < cols; ic++) {
      const t = (ic / (cols - 1)) * 2 - 1;
      const pt = sampleCross(t, uZ);
      positions.push(pt[0] * 0.985, pt[1] - thick, pt[2]);
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ic = 0; ic < cols - 1; ic++) {
      const a = topStart + iz * cols + ic;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      const a2 = botStart + iz * cols + ic;
      const b2 = a2 + 1;
      const c2 = a2 + cols;
      const d2 = c2 + 1;
      if (ic < segSlope) {
        indices.push(a, c, b, b, c, d);
        indices.push(a2, b2, c2, b2, d2, c2);
      } else {
        indices.push(a, c, d, a, d, b);
        indices.push(a2, b2, d2, a2, d2, c2);
      }
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    const lt0 = topStart + iz * cols;
    const lt1 = lt0 + cols;
    const lb0 = botStart + iz * cols;
    const lb1 = lb0 + cols;
    indices.push(lt0, lb0, lt1, lt1, lb0, lb1);

    const rt0 = topStart + iz * cols + (cols - 1);
    const rt1 = rt0 + cols;
    const rb0 = botStart + iz * cols + (cols - 1);
    const rb1 = rb0 + cols;
    indices.push(rt0, rt1, rb0, rt1, rb1, rb0);
  }

  const frontBaseIdx = positions.length / 3;
  const fMid = sampleCross(0, 0);
  positions.push(0, -eaveDrop - thick, fMid[2]);
  const backBaseIdx = positions.length / 3;
  const bMid = sampleCross(0, 1);
  positions.push(0, -eaveDrop - thick, bMid[2]);

  for (let ic = 0; ic < cols - 1; ic++) {
    const bt0 = topStart + segZ * cols + ic;
    const bt1 = bt0 + 1;
    const bb0 = botStart + segZ * cols + ic;
    const bb1 = bb0 + 1;
    indices.push(bt0, bb0, bt1, bt1, bb0, bb1);
    if (!openGableBottom) {
      indices.push(bb0, backBaseIdx, bb1);
    }

    const ft0 = topStart + ic;
    const ft1 = ft0 + 1;
    const fb0 = botStart + ic;
    const fb1 = fb0 + 1;
    indices.push(ft0, ft1, fb0, ft1, fb1, fb0);
    if (!openGableBottom) {
      indices.push(fb0, fb1, frontBaseIdx);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  const flat = geom.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

function createPitchedRoof(opts: {
  width: number;
  depth: number;
  pitch: number;
  sag: number;
  wobble: number;
  seed: number;
  shingleRows: number;
  shingleChaos: number;
  ridgeProtrude: number;
  backRidgeProtrude?: number;
  hideBackCap?: boolean;
  colorRoof: string;
  colorTimber: string;
  colorWall?: string;
  clayMode: boolean;
  openGableBottom?: boolean;
  openTruss?: boolean;
  trussInsetZ?: number;
  trussHalfSpan?: number;
  tileStyle?: 'flat' | 'barrel' | 'scallop';
  trimThick?: number;
}): THREE.Group {
  const group = new THREE.Group();
  const w = opts.width;
  const d = opts.depth;
  const pitch = opts.pitch;
  const sag = opts.sag || 0;
  const wobble = opts.wobble || 0;
  const seed = opts.seed || 1;
  const rows = clamp(Math.round(opts.shingleRows || 4), 2, 7);
  const chaos = opts.shingleChaos !== undefined ? opts.shingleChaos : 0.4;
  const ridgeProtrude = opts.ridgeProtrude !== undefined ? opts.ridgeProtrude : 0.24;
  const backRidgeProtrude =
    opts.backRidgeProtrude !== undefined ? opts.backRidgeProtrude : ridgeProtrude;
  const hideBackCap = !!opts.hideBackCap;
  const clay = opts.clayMode;
  const openGableBottom = !!opts.openGableBottom;
  const openTruss = !!opts.openTruss;
  const tileStyle = opts.tileStyle || 'flat';
  const trimThick = clamp(opts.trimThick || 0, 0, 1);
  const rng = mulberry32(seed + 55);

  const coreGeom = buildGableRoofCore(w, d, pitch, 0.02, sag, wobble * 0.8, seed, openGableBottom);
  bakeColor(coreGeom, opts.colorRoof, -0.05, clay, 0.04);
  if (openTruss) {
    // Warm dark timber ceiling on downward-facing underside of open-air barn roof
    const normAttr = coreGeom.attributes.normal;
    const colAttr = coreGeom.attributes.color;
    const woodUnder = colorWithJitter(opts.colorTimber, -0.06, clay);
    for (let vi = 0; vi < normAttr.count; vi++) {
      if (normAttr.getY(vi) < -0.22) {
        colAttr.setXYZ(vi, woodUnder.r, woodUnder.g, woodUnder.b);
      }
    }
    colAttr.needsUpdate = true;
  }
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: clay ? 0.84 : 0.78,
    metalness: 0.04,
    flatShading: true,
  });
  const coreMesh = new THREE.Mesh(coreGeom, mat);
  coreMesh.name = 'Roof_Core';
  coreMesh.userData.meshRole = 'roofCore';
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  group.add(coreMesh);

  // Open King-Post Gable Timber Truss, Exposed Interior Rafters & Cut-Wood Log Ends
  if (openTruss) {
    const insetZ = clamp(opts.trussInsetZ ?? 0.24, 0.04, d * 0.35);
    const trussHalfSpan = clamp(opts.trussHalfSpan ?? (w * 0.5 - 0.18), 0.35, w * 0.5 - 0.02);
    const beamY = -0.04;
    const apexUnderY = pitch - 0.14;
    const vergeLen = Math.hypot(w * 0.5 + 0.03, pitch);
    const vergeAng = Math.atan2(pitch, w * 0.5 + 0.03);
    const endSigns = hideBackCap ? [1] : [-1, 1];
    const logHeartHex = '#' + colorWithJitter(opts.colorTimber, 0.19, clay).getHexString();

    const addLogEnd = (lx: number, ly: number, lz: number, dirSign: number, rad: number) => {
      const barkG = new THREE.CylinderGeometry(rad, rad * 0.96, 0.095, 10).toNonIndexed();
      barkG.rotateX(Math.PI * 0.5);
      barkG.computeVertexNormals();
      bakeColor(barkG, opts.colorTimber, -0.04, clay, 0.02);
      const bark = new THREE.Mesh(barkG, mat);
      bark.name = 'Barn_LogEnd';
      bark.userData.meshRole = 'timber';
      bark.position.set(lx, ly, lz);
      bark.castShadow = true;
      bark.receiveShadow = true;
      group.add(bark);

      const heartG = new THREE.CylinderGeometry(rad * 0.72, rad * 0.72, 0.024, 10).toNonIndexed();
      heartG.rotateX(Math.PI * 0.5);
      heartG.computeVertexNormals();
      bakeColor(heartG, logHeartHex, 0.02, clay, 0.015);
      const heart = new THREE.Mesh(heartG, mat);
      heart.name = 'Barn_LogEnd';
      heart.userData.meshRole = 'timber';
      heart.position.set(lx, ly, lz + dirSign * 0.044);
      heart.castShadow = true;
      group.add(heart);
    };

    endSigns.forEach((endSign, eIdx) => {
      const trussZ = endSign * Math.max(0.06, d * 0.5 - insetZ - 0.05);
      const vergeZ = endSign * Math.max(0.08, d * 0.5 - 0.075);
      const logZ = endSign * (d * 0.5 - 0.035);

      // Horizontal tie beam
      const tieLen = trussHalfSpan * 2 + 0.14;
      let tieG: THREE.BufferGeometry = new THREE.BoxGeometry(tieLen, 0.105, 0.105, 2, 1, 1);
      tieG = deformOrganic(tieG, {
        width: tieLen,
        height: 0.105,
        depth: 0.105,
        wobble: 0.008,
        seed: seed + 701 + eIdx,
      });
      bakeColor(tieG, opts.colorTimber, 0.02, clay, 0.025);
      const tie = new THREE.Mesh(tieG, mat);
      tie.name = 'Barn_TrussBeam';
      tie.userData.meshRole = 'timber';
      tie.position.set(0, beamY, trussZ);
      tie.castShadow = true;
      tie.receiveShadow = true;
      group.add(tie);

      // Vertical King Post from tie beam up to ridge apex
      const kingH = Math.max(0.24, apexUnderY - beamY + 0.04);
      let kingG: THREE.BufferGeometry = new THREE.BoxGeometry(0.1, kingH, 0.1, 1, 2, 1);
      kingG = deformOrganic(kingG, {
        width: 0.1,
        height: kingH,
        depth: 0.1,
        wobble: 0.006,
        seed: seed + 715 + eIdx,
      });
      bakeColor(kingG, opts.colorTimber, 0.04, clay, 0.02);
      const king = new THREE.Mesh(kingG, mat);
      king.name = 'Barn_KingPost';
      king.userData.meshRole = 'timber';
      king.position.set(0, beamY + kingH * 0.5, trussZ);
      king.castShadow = true;
      king.receiveShadow = true;
      group.add(king);

      // Left & right gable verge rafters + diagonal struts + cut log ends
      [-1, 1].forEach((sideSign) => {
        const vrG = new THREE.BoxGeometry(vergeLen, 0.095, 0.095).toNonIndexed();
        vrG.computeVertexNormals();
        bakeColor(vrG, opts.colorTimber, 0.035, clay, 0.02);
        const vr = new THREE.Mesh(vrG, mat);
        vr.name = 'Barn_TrussRafter';
        vr.userData.meshRole = 'timber';
        vr.position.set(sideSign * (w * 0.25 + 0.015), pitch * 0.5 - 0.075, vergeZ);
        vr.rotation.z = -sideSign * vergeAng;
        vr.castShadow = true;
        vr.receiveShadow = true;
        group.add(vr);

        if (trussHalfSpan >= 0.55 && pitch >= 0.45) {
          const strutSX = sideSign * trussHalfSpan * 0.46;
          const strutSY = beamY + Math.max(0.18, (apexUnderY - beamY) * 0.46);
          const strutDX = strutSX;
          const strutDY = strutSY - (beamY + 0.04);
          const strutLen = Math.hypot(strutDX, strutDY);
          const stG = new THREE.BoxGeometry(strutLen, 0.074, 0.078).toNonIndexed();
          stG.computeVertexNormals();
          bakeColor(stG, opts.colorTimber, 0.015, clay, 0.02);
          const st = new THREE.Mesh(stG, mat);
          st.name = 'Barn_TrussStrut';
          st.userData.meshRole = 'timber';
          st.position.set(strutSX * 0.5, (beamY + 0.04 + strutSY) * 0.5, trussZ);
          st.rotation.z = sideSign * Math.atan2(strutDY, Math.abs(strutDX));
          st.castShadow = true;
          st.receiveShadow = true;
          group.add(st);
        }

        // Eave cut-wood log end
        addLogEnd(sideSign * trussHalfSpan, beamY + 0.04, logZ, endSign, 0.088);
      });

      // Center ridge cut-wood log end
      addLogEnd(0, apexUnderY + 0.02, logZ, endSign, 0.096);
    });

    // Longitudinal ridge purlin underneath the roof peak
    const purlinLen = Math.max(0.4, d - 0.08);
    const rpG = new THREE.BoxGeometry(0.1, 0.1, purlinLen).toNonIndexed();
    rpG.computeVertexNormals();
    bakeColor(rpG, opts.colorTimber, -0.01, clay, 0.02);
    const rp = new THREE.Mesh(rpG, mat);
    rp.name = 'Barn_RidgePole';
    rp.userData.meshRole = 'timber';
    rp.position.set(0, apexUnderY - 0.02 - sag * 0.35, 0);
    rp.castShadow = true;
    group.add(rp);

    // Exposed interior roof rafter pairs following roof underside
    const innerSpanZ = Math.max(0.4, d - insetZ * 2 - 0.16);
    const rafterPairCount = d > 2.4 ? 3 : 2;
    const rafterLen = Math.hypot(w * 0.46, pitch * 0.92);
    const rafterAng = Math.atan2(pitch * 0.92, w * 0.46);
    for (let ri = 0; ri < rafterPairCount; ri++) {
      const frac = (ri + 1) / (rafterPairCount + 1);
      const rz = -innerSpanZ * 0.5 + frac * innerSpanZ;
      const uZ = clamp((rz + d * 0.5) / Math.max(0.1, d), 0, 1);
      const sagDrop = Math.sin(uZ * Math.PI) * sag * 0.75;
      [-1, 1].forEach((sideSign) => {
        const irG = new THREE.BoxGeometry(rafterLen, 0.072, 0.074).toNonIndexed();
        irG.computeVertexNormals();
        bakeColor(irG, opts.colorTimber, 0.01, clay, 0.02);
        const ir = new THREE.Mesh(irG, mat);
        ir.name = 'Barn_InteriorRafter';
        ir.userData.meshRole = 'timber';
        ir.position.set(sideSign * w * 0.23, pitch * 0.46 - 0.12 - sagDrop, rz);
        ir.rotation.z = -sideSign * rafterAng;
        ir.castShadow = true;
        ir.receiveShadow = true;
        group.add(ir);
      });
    }
  }

  // Optional thick curved clay/timber gable edge trim (vergeboard)
  if (trimThick > 0.05) {
    const trimColor = opts.colorWall || opts.colorTimber;
    const tHeight = 0.075 + trimThick * 0.065;
    const tDepth = 0.08 + trimThick * 0.05;
    const slopeLenTrim = Math.hypot(w * 0.5, pitch);
    const slopeAngTrim = Math.atan2(pitch, w * 0.5);
    [-1, 1].forEach((endSign) => {
      if (endSign === -1 && hideBackCap) return;
      const zEnd = endSign * (d * 0.5 - 0.02);
      [-1, 1].forEach((sideSign) => {
        let bG: THREE.BufferGeometry = new THREE.BoxGeometry(
          slopeLenTrim * 1.04,
          tHeight,
          tDepth,
          3,
          1,
          1,
        );
        bG = deformOrganic(bG, {
          width: slopeLenTrim * 1.04,
          height: tHeight,
          depth: tDepth,
          bulge: 0.05 * trimThick,
          wobble: 0.008,
          seed: seed + endSign * 19 + sideSign * 7,
        });
        bakeColor(bG, trimColor, 0.03, clay, 0.02);
        const bm = new THREE.Mesh(bG, mat);
        bm.name = 'Roof_GableTrim';
        bm.userData.meshRole = 'ridge';
        bm.position.set(sideSign * w * 0.25, pitch * 0.5 - 0.02, zEnd);
        bm.rotation.z = -sideSign * slopeAngTrim;
        bm.castShadow = true;
        bm.receiveShadow = true;
        group.add(bm);
      });
    });
  }

  const ridgeLen = d + ridgeProtrude + backRidgeProtrude;
  const ridgeZOffset = (ridgeProtrude - backRidgeProtrude) * 0.5;
  const ridgeGeom =
    tileStyle === 'barrel'
      ? new THREE.CylinderGeometry(0.11, 0.125, ridgeLen, 6, 4)
      : new THREE.BoxGeometry(0.19, 0.22, ridgeLen, 1, 1, 4);
  if (tileStyle === 'barrel') {
    ridgeGeom.rotateX(Math.PI * 0.5);
  }
  const rPos = ridgeGeom.attributes.position;
  const rPh = (seed * 1.71) % (Math.PI * 2);
  for (let i = 0; i < rPos.count; i++) {
    const rx = rPos.getX(i);
    const ry = rPos.getY(i);
    const rz = rPos.getZ(i);
    const worldZ = rz + ridgeZOffset;
    const uZ = clamp((worldZ + d * 0.5) / Math.max(0.1, d), 0, 1);
    const endFlare = Math.pow(Math.abs(rz) / Math.max(0.1, ridgeLen * 0.5), 2.5);
    const sagY = -Math.sin(uZ * Math.PI) * sag * 0.95 + endFlare * 0.09;
    const waveX = wobble > 0 ? Math.sin(uZ * Math.PI * 1.5 + rPh) * wobble * 0.35 : 0;
    rPos.setXYZ(i, rx * (1 + endFlare * 0.32) + waveX, ry * (1 + endFlare * 0.45) + sagY, rz);
  }
  rPos.needsUpdate = true;
  const ridgeFlat = ridgeGeom.toNonIndexed();
  ridgeFlat.computeVertexNormals();
  bakeColor(
    ridgeFlat,
    tileStyle === 'barrel' ? opts.colorRoof : opts.colorTimber,
    clay ? 0.03 : 0.04,
    clay,
    0.03,
  );
  const ridgeMesh = new THREE.Mesh(ridgeFlat, mat);
  ridgeMesh.name = 'Roof_Ridge';
  ridgeMesh.userData.meshRole = 'ridge';
  ridgeMesh.position.set(0, pitch + 0.04, ridgeZOffset);
  ridgeMesh.castShadow = true;
  ridgeMesh.receiveShadow = true;
  group.add(ridgeMesh);

  [-1, 1].forEach((dirZ) => {
    if (dirZ === -1 && hideBackCap) return;
    let capG: THREE.BufferGeometry = new THREE.BoxGeometry(0.28, 0.26, 0.16, 1, 1, 1);
    capG = deformOrganic(capG, {
      width: 0.28,
      height: 0.26,
      depth: 0.16,
      flare: 0.35,
      bulge: 0.05,
      wobble: 0.012,
      seed: seed + (dirZ > 0 ? 401 : 409),
    });
    bakeColor(capG, opts.colorRoof, 0.04, clay, 0.025);
    const cap = new THREE.Mesh(capG, mat);
    cap.name = 'Roof_RidgeCap';
    cap.userData.meshRole = 'ridge';
    cap.position.set(0, pitch + 0.09, ridgeZOffset + dirZ * (ridgeLen * 0.5 - 0.04));
    cap.rotation.x = dirZ * -0.18;
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);
  });

  const slopeLen = Math.hypot(w * 0.5, pitch);
  const slopeAngle = Math.atan2(pitch, w * 0.5);
  const tileDepthBase =
    tileStyle === 'barrel'
      ? (d - 0.04) / Math.max(4, Math.round(d * 3.1))
      : (d - 0.04) / Math.max(3, Math.round(d * 2.1));
  const numCols = Math.max(3, Math.round(d / tileDepthBase));
  const rowStep = (slopeLen * 0.94) / rows;

  [-1, 1].forEach((sideSign) => {
    for (let r = 0; r < rows; r++) {
      const frac = (r + 0.45) / rows;
      const xBase = sideSign * (w * 0.5) * frac;
      const yBase = pitch * (1 - frac);
      let zCursor = -d * 0.5 - 0.02;
      const stagger = tileStyle === 'barrel' ? (r % 2) * (tileDepthBase * 0.48) : (r % 2) * 0.11;
      zCursor += stagger * (tileStyle === 'barrel' ? 1 : rng() > 0.5 ? 0.5 : 0.1);

      let colIdx = 0;
      while (zCursor < d * 0.5 - 0.08 && colIdx < numCols + 3) {
        colIdx++;
        let tileZ =
          tileStyle === 'barrel'
            ? tileDepthBase * (0.9 + rng() * 0.22)
            : tileDepthBase * (0.72 + rng() * 0.58);
        if (zCursor + tileZ > d * 0.5 + 0.05) tileZ = d * 0.5 + 0.04 - zCursor;
        if (tileZ < 0.12) break;

        if (r === rows - 1 && chaos > 0.25 && rng() < chaos * 0.16) {
          zCursor += tileZ * 0.85;
          continue;
        }

        const tileW = rowStep * (1.08 + rng() * 0.18);
        let sFlat: THREE.BufferGeometry;
        if (tileStyle === 'barrel') {
          const rad = Math.max(0.055, tileZ * 0.46);
          const bg = new THREE.CylinderGeometry(rad * 0.86, rad * 1.06, tileW, 6, 1, false);
          bg.rotateZ(Math.PI * 0.5 * sideSign);
          bg.scale(1, 0.68, 1);
          sFlat = bg.toNonIndexed();
        } else if (tileStyle === 'scallop') {
          const rad = Math.max(0.06, tileZ * 0.48);
          const bg = new THREE.CylinderGeometry(rad * 0.94, rad, 0.065, 6, 1, false);
          bg.scale(tileW / (rad * 1.9), 1, 0.96);
          sFlat = bg.toNonIndexed();
        } else {
          const tileThick = 0.065 + rng() * 0.045 * (0.4 + chaos);
          const sg = new THREE.BoxGeometry(tileW, tileThick, tileZ * 0.94, 1, 1, 1);
          const sp = sg.attributes.position;
          for (let k = 0; k < sp.count; k++) {
            const sx = sp.getX(k);
            const sy = sp.getY(k);
            const sz = sp.getZ(k);
            sp.setXYZ(k, sx, sy + (sx * sideSign > 0 ? 0.015 : 0), sz * (sy > 0 ? 0.92 : 1.0));
          }
          sp.needsUpdate = true;
          sFlat = sg.toNonIndexed();
        }
        sFlat.computeVertexNormals();
        const shade = (rng() - 0.5) * 0.1;
        bakeColor(sFlat, opts.colorRoof, shade, clay, 0.02);

        const shingle = new THREE.Mesh(sFlat, mat);
        shingle.name = 'Roof_Shingle';
        shingle.userData.meshRole = 'shingle';
        const zCenter = zCursor + tileZ * 0.5;
        const uZ = clamp((zCenter + d * 0.5) / Math.max(0.1, d), 0, 1);
        const sagOffset = -Math.sin(uZ * Math.PI) * sag * (1 - frac * 0.55);

        shingle.position.set(
          xBase + sideSign * 0.02,
          yBase + sagOffset + 0.04 + (rows - r) * 0.008,
          zCenter,
        );
        const curl = frac * 0.09;
        shingle.rotation.z =
          -sideSign * (slopeAngle - curl - (rng() - 0.35) * 0.12 * (0.35 + chaos));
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

function createShedRoof(opts: {
  width: number;
  depth: number;
  drop: number;
  sag: number;
  seed: number;
  shingleChaos: number;
  slopeDir: number;
  colorRoof: string;
  clayMode: boolean;
  tileStyle?: 'flat' | 'barrel' | 'scallop';
}): THREE.Group {
  const group = new THREE.Group();
  const w = opts.width;
  const d = opts.depth;
  const drop = opts.drop || 0.42;
  const sag = opts.sag || 0.06;
  const seed = opts.seed || 77;
  const clay = opts.clayMode;
  const chaos = opts.shingleChaos !== undefined ? opts.shingleChaos : 0.4;
  const sideSign = opts.slopeDir || 1;
  const tileStyle = opts.tileStyle || 'flat';
  const rng = mulberry32(seed + 19);

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: clay ? 0.84 : 0.78,
    metalness: 0.04,
    flatShading: true,
  });

  const slab = new THREE.BoxGeometry(w, 0.15, d, 1, 1, 4);
  const sp = slab.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i);
    const y = sp.getY(i);
    const z = sp.getZ(i);
    const uX = (x / Math.max(0.1, w)) * sideSign + 0.5;
    const uZ = z / Math.max(0.1, d) + 0.5;
    const slopeY = (0.5 - uX) * drop - Math.sin(uZ * Math.PI) * sag * 0.6;
    sp.setXYZ(i, x, y + slopeY, z);
  }
  sp.needsUpdate = true;
  const slabFlat = slab.toNonIndexed();
  slabFlat.computeVertexNormals();
  bakeColor(slabFlat, opts.colorRoof, -0.05, clay, 0.03);
  const mesh = new THREE.Mesh(slabFlat, mat);
  mesh.name = 'ShedRoof_Core';
  mesh.userData.meshRole = 'roofCore';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  const slopeAngle = Math.atan2(drop, w);
  const rows = 2;
  const cols = Math.max(3, Math.round(d / (tileStyle === 'barrel' ? 0.3 : 0.38)));
  for (let r = 0; r < rows; r++) {
    const fx = -0.22 + r * 0.48;
    for (let c = 0; c < cols; c++) {
      const fz = -0.5 + (c + 0.5) / cols;
      const zCenter = fz * d * 0.94;
      const uZ = clamp(zCenter / Math.max(0.1, d) + 0.5, 0, 1);
      const sagOffset = -Math.sin(uZ * Math.PI) * sag * 0.6;
      const sagTiltX = Math.atan(
        Math.cos(uZ * Math.PI) * (Math.PI / Math.max(0.2, d)) * sag * 0.6,
      );

      const tw = (w / rows) * (0.98 + rng() * 0.15);
      const td = (d / cols) * (0.88 + rng() * 0.18);
      let sg: THREE.BufferGeometry;
      if (tileStyle === 'barrel') {
        const rad = Math.max(0.055, td * 0.46);
        sg = new THREE.CylinderGeometry(rad * 0.88, rad * 1.06, tw, 6, 1, false);
        sg.rotateZ(Math.PI * 0.5 * sideSign);
        sg.scale(1, 0.68, 1);
        sg = sg.toNonIndexed();
      } else {
        sg = new THREE.BoxGeometry(tw, 0.075, td, 1, 1, 1).toNonIndexed();
      }
      sg.computeVertexNormals();
      bakeColor(sg, opts.colorRoof, (rng() - 0.5) * 0.1, clay, 0.03);
      const sh = new THREE.Mesh(sg, mat);
      sh.name = 'ShedRoof_Shingle';
      sh.userData.meshRole = 'shingle';
      const sx = fx * w * sideSign;
      const sy = (0.5 - (fx + 0.5)) * drop + sagOffset + 0.088;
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

function createWindow(opts: {
  width: number;
  height: number;
  skew: number;
  verticalBar: boolean;
  colorTimber: string;
  colorWindow: string;
  colorAccent?: string;
  colorFoliage?: string;
  clayMode: boolean;
  seed: number;
  variant?: string;
}): THREE.Group {
  const g = new THREE.Group();
  const w = opts.width || 0.52;
  const h = opts.height || 0.62;
  const skew = opts.skew || 0;
  const clay = opts.clayMode;
  const seed = opts.seed || 5;
  const variant = opts.variant || 'classic';

  const frameMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: clay ? 0.85 : 0.78,
    metalness: 0.04,
    flatShading: true,
  });
  const paneMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: clay ? 0.88 : 0.35,
    metalness: 0.05,
    emissive: clay ? new THREE.Color(0x000000) : new THREE.Color(opts.colorWindow || '#ffbe5c'),
    emissiveIntensity: clay ? 0 : 0.35,
    flatShading: true,
  });

  function addBar(
    bw: number,
    bh: number,
    bd: number,
    px: number,
    py: number,
    pz: number,
    rz: number,
    colorHex: string,
    lum: number,
    ry = 0,
  ) {
    let bg: THREE.BufferGeometry = new THREE.BoxGeometry(bw, bh, bd, 1, 1, 1);
    bg = deformOrganic(bg, {
      width: bw,
      height: bh,
      depth: bd,
      flare: 0.06,
      bulge: 0.02,
      wobble: 0.008,
      seed: seed + Math.round((px + py) * 50),
    });
    bakeColor(bg, colorHex, lum, clay, 0.02);
    const m = new THREE.Mesh(bg, frameMat);
    m.name = 'Window_Frame';
    m.userData.meshRole = 'windowFrame';
    m.position.set(px, py, pz);
    m.rotation.set(0, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }

  const timber = opts.colorTimber;
  const t = 0.1;

  if (variant === 'round') {
    const rad = Math.min(w, h) * 0.46;
    const paneG = new THREE.CylinderGeometry(rad * 0.82, rad * 0.82, 0.14, 8).toNonIndexed();
    paneG.rotateX(Math.PI * 0.5);
    paneG.computeVertexNormals();
    bakeColor(paneG, clay ? '#9e9285' : opts.colorWindow, clay ? -0.14 : 0, clay, 0.02);
    const pane = new THREE.Mesh(paneG, paneMat);
    pane.name = 'Window_Pane';
    pane.userData.meshRole = 'windowPane';
    pane.userData.cullLocalNegZ = true;
    pane.position.z = -0.04;
    pane.receiveShadow = true;
    g.add(pane);

    const segs = 8;
    const segLen = (Math.PI * 2 * rad) / segs + 0.05;
    for (let si = 0; si < segs; si++) {
      const ang = (si / segs) * Math.PI * 2 + Math.PI / segs;
      addBar(
        segLen,
        0.095,
        0.22,
        Math.cos(ang) * rad,
        Math.sin(ang) * rad,
        0,
        ang + Math.PI * 0.5,
        timber,
        si % 2 === 0 ? 0.03 : -0.02,
      );
    }
    addBar(rad * 1.68, 0.06, 0.12, 0, 0, 0.02, skew * 0.25, timber, -0.03);
    addBar(0.06, rad * 1.68, 0.12, 0, 0, 0.02, -skew * 0.2, timber, -0.02);
    return g;
  }

  if (variant === 'arched' || variant === 'clay_arch') {
    const isClayArch = variant === 'clay_arch';
    const rectH = h * (isClayArch ? 0.6 : 0.66);
    const archR = w * (isClayArch ? 0.44 : 0.42);
    const frameColor = isClayArch ? opts.colorAccent || timber : timber;
    const paneG = new THREE.BoxGeometry(w * 0.78, rectH, 0.16).toNonIndexed();
    paneG.computeVertexNormals();
    bakeColor(paneG, clay ? '#9e9285' : opts.colorWindow, clay ? -0.14 : 0, clay, 0.02);
    const pane = new THREE.Mesh(paneG, paneMat);
    pane.name = 'Window_Pane';
    pane.userData.meshRole = 'windowPane';
    pane.userData.cullLocalNegZ = true;
    pane.position.set(0, -h * 0.1, -0.04);
    pane.receiveShadow = true;
    g.add(pane);

    const archPaneG = new THREE.CylinderGeometry(
      archR * 0.9,
      archR * 0.9,
      0.16,
      8,
      1,
      false,
      0,
      Math.PI,
    ).toNonIndexed();
    archPaneG.rotateZ(-Math.PI * 0.5);
    archPaneG.rotateY(Math.PI * 0.5);
    archPaneG.computeVertexNormals();
    bakeColor(archPaneG, clay ? '#9e9285' : opts.colorWindow, clay ? -0.14 : 0.02, clay, 0.02);
    const archPane = new THREE.Mesh(archPaneG, paneMat);
    archPane.name = 'Window_ArchPane';
    archPane.userData.meshRole = 'windowPane';
    archPane.position.set(0, rectH * 0.4 - h * 0.1, -0.04);
    g.add(archPane);

    if (isClayArch) {
      // Chunky clay/wood sill & curved arch surround
      addBar(w + 0.24, 0.14, 0.28, 0, -h * 0.46, 0.03, 0, frameColor, 0.04);
      addBar(t * 1.1, rectH + 0.06, 0.24, -w * 0.43, -h * 0.1, 0, 0, frameColor, 0.02);
      addBar(t * 1.1, rectH + 0.06, 0.24, w * 0.43, -h * 0.1, 0, 0, frameColor, -0.02);
      const archCenterY = rectH * 0.4 - h * 0.1;
      for (let ai = 0; ai < 6; ai++) {
        const a = ((ai + 0.5) / 6) * Math.PI;
        const sx = Math.cos(a) * archR;
        const sy = archCenterY + Math.sin(a) * archR * 0.95;
        addBar(archR * 0.58, 0.12, 0.24, sx, sy, 0.015, a - Math.PI * 0.5, frameColor, 0.03);
      }
      // Fine crossbars
      addBar(w * 0.72, 0.045, 0.12, 0, archCenterY, 0.02, 0, timber, -0.02);
      addBar(w * 0.72, 0.045, 0.12, 0, -h * 0.18, 0.02, 0, timber, -0.02);
      addBar(0.045, h * 0.8, 0.12, 0, 0.02, 0.02, 0, timber, -0.02);
    } else {
      addBar(t, rectH + 0.05, 0.22, -w * 0.42, -h * 0.1, -0.01, skew * 0.3, timber, 0.02);
      addBar(t, rectH + 0.05, 0.22, w * 0.42, -h * 0.1, -0.01, -skew * 0.25, timber, -0.02);
      addBar(w + 0.2, 0.12, 0.26, 0, -h * 0.46, 0.02, -skew * 0.35, timber, 0.04);

      const archCenterY = rectH * 0.4 - h * 0.1;
      for (let ai = 0; ai < 5; ai++) {
        const a = ((ai + 0.5) / 5) * Math.PI;
        const sx = Math.cos(a) * archR;
        const sy = archCenterY + Math.sin(a) * archR * 0.95;
        addBar(archR * 0.68, 0.105, 0.23, sx, sy, 0.01, a - Math.PI * 0.5, timber, 0.03);
      }
      addBar(w * 0.72, 0.06, 0.12, 0, archCenterY, 0.02, skew * 0.2, timber, -0.03);
      addBar(0.06, h * 0.78, 0.12, 0, 0.02, 0.02, -skew * 0.2, timber, -0.02);
    }
    return g;
  }

  if (variant === 'bay') {
    // Protruding 3-sided bay window with mini sloped roof & corbel
    const bayDepth = 0.26;
    const paneG = new THREE.BoxGeometry(w * 0.84, h * 0.78, bayDepth + 0.06).toNonIndexed();
    paneG.computeVertexNormals();
    bakeColor(paneG, clay ? '#9e9285' : opts.colorWindow, clay ? -0.14 : 0.02, clay, 0.02);
    const pane = new THREE.Mesh(paneG, paneMat);
    pane.name = 'Window_BayPane';
    pane.userData.meshRole = 'windowPane';
    pane.position.z = bayDepth * 0.35;
    pane.castShadow = true;
    pane.receiveShadow = true;
    g.add(pane);

    // Mini sloped roof cap
    let capG: THREE.BufferGeometry = new THREE.BoxGeometry(w + 0.24, 0.13, bayDepth + 0.22, 1, 1, 1);
    capG = deformOrganic(capG, {
      width: w + 0.24,
      height: 0.13,
      depth: bayDepth + 0.22,
      flare: 0.22,
      wobble: 0.01,
      seed: seed + 17,
    });
    bakeColor(capG, opts.colorAccent || timber, 0.03, clay, 0.02);
    const capM = new THREE.Mesh(capG, frameMat);
    capM.name = 'Window_BayCap';
    capM.userData.meshRole = 'windowFrame';
    capM.position.set(0, h * 0.48, bayDepth * 0.42);
    capM.rotation.x = 0.24;
    capM.castShadow = true;
    g.add(capM);

    // Lower sill & corbel
    addBar(w + 0.22, 0.12, bayDepth + 0.18, 0, -h * 0.45, bayDepth * 0.38, -skew * 0.3, timber, 0.04);
    addBar(w * 0.65, 0.14, bayDepth * 0.75, 0, -h * 0.56, bayDepth * 0.22, 0, timber, -0.04);
    // Vertical mullions on front & sides
    [-w * 0.44, -w * 0.14, w * 0.14, w * 0.44].forEach((px, idx) => {
      addBar(0.08, h * 0.86, 0.09, px, 0, bayDepth * 0.82, (idx % 2 === 0 ? 1 : -1) * skew * 0.2, timber, 0.02);
    });
    addBar(w * 0.86, 0.06, 0.09, 0, 0.02, bayDepth * 0.82, skew * 0.25, timber, -0.02);
    return g;
  }

  // Standard pane for 'classic' and 'shutter'
  const paneG = new THREE.BoxGeometry(w * 0.78, h * 0.8, 0.16).toNonIndexed();
  paneG.computeVertexNormals();
  bakeColor(paneG, clay ? '#9e9285' : opts.colorWindow, clay ? -0.14 : 0, clay, 0.02);
  const pane = new THREE.Mesh(paneG, paneMat);
  pane.name = 'Window_Pane';
  pane.userData.meshRole = 'windowPane';
  pane.userData.cullLocalNegZ = true;
  pane.position.z = -0.04;
  pane.receiveShadow = true;
  g.add(pane);

  addBar(t, h + 0.04, 0.22, -w * 0.42, 0, -0.01, skew * 0.4, timber, 0.02);
  addBar(t, h + 0.04, 0.22, w * 0.42, 0, -0.01, -skew * 0.35, timber, -0.02);
  addBar(w + 0.16, 0.12, 0.24, 0, h * 0.47, 0.01, skew * 0.65, timber, 0.04);
  addBar(w + 0.2, 0.12, 0.26, 0, -h * 0.47, 0.02, -skew * 0.4, timber, 0.03);
  addBar(w * 0.72, 0.065, 0.12, 0, 0.02, 0.02, skew * 0.3, timber, -0.03);
  if (opts.verticalBar || variant === 'shutter') {
    addBar(0.06, h * 0.72, 0.12, 0, 0, 0.02, -skew * 0.2, timber, -0.02);
  }

  if (variant === 'shutter') {
    const shW = Math.max(0.16, w * 0.38);
    const shH = h * 0.88;
    [-1, 1].forEach((side) => {
      addBar(
        shW,
        shH,
        0.075,
        side * (w * 0.48 + shW * 0.52),
        0,
        0.06,
        side * -0.04,
        opts.colorAccent || timber,
        side > 0 ? 0.02 : -0.03,
        side * -0.22,
      );
      // Cross brace on shutter
      addBar(
        shW * 0.85,
        0.06,
        0.095,
        side * (w * 0.48 + shW * 0.52),
        0.02,
        0.07,
        side * -0.04,
        timber,
        0.04,
        side * -0.22,
      );
    });
    // Flower sill box
    addBar(w + 0.1, 0.11, 0.16, 0, -h * 0.55, 0.12, -skew * 0.3, timber, -0.04);
    if (opts.colorFoliage) {
      for (let bi = -1; bi <= 1; bi++) {
        let fg: THREE.BufferGeometry = new THREE.DodecahedronGeometry(0.065, 0);
        if (fg.index) fg = fg.toNonIndexed();
        fg.computeVertexNormals();
        bakeColor(fg, opts.colorFoliage, bi * 0.04, clay, 0.03);
        const fm = new THREE.Mesh(fg, frameMat);
        fm.name = 'Window_PlanterLeaf';
        fm.userData.meshRole = 'foliage';
        fm.position.set(bi * w * 0.25, -h * 0.47, 0.14);
        fm.castShadow = true;
        g.add(fm);
      }
    }
  }

  return g;
}

function createDoorAssembly(opts: {
  width: number;
  height: number;
  steps: number;
  colorTimber: string;
  colorStone: string;
  colorAccent?: string;
  clayMode: boolean;
  seed: number;
  variant?: string;
}): THREE.Group {
  const g = new THREE.Group();
  const w = opts.width || 0.72;
  const h = opts.height || 1.05;
  const steps = clamp(Math.round(opts.steps || 3), 0, 4);
  const clay = opts.clayMode;
  const seed = opts.seed || 21;
  const variant = opts.variant || 'plank_classic';

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: clay ? 0.85 : 0.78,
    metalness: 0.04,
    flatShading: true,
  });

  const frameGroup = new THREE.Group();
  frameGroup.name = 'doorFrame';
  g.add(frameGroup);

  if (variant === 'clay_arched_porch') {
    const rectH = h * 0.62;
    const archR = w * 0.44;
    const plankCount = 4;
    const plankSpan = w * 0.78;
    const pw = plankSpan / plankCount;
    for (let p = 0; p < plankCount; p++) {
      const px = -plankSpan * 0.5 + (p + 0.5) * pw;
      const pg = new THREE.BoxGeometry(pw * 0.94, rectH + archR * 0.65, 0.15).toNonIndexed();
      pg.computeVertexNormals();
      bakeColor(pg, opts.colorTimber, -0.06 + (p % 2) * 0.03, clay, 0.02);
      const pm = new THREE.Mesh(pg, mat);
      pm.name = 'Door_ClayPlank';
      pm.userData.meshRole = 'doorPlank';
      pm.userData.cullLocalNegZ = true;
      pm.position.set(px, (rectH + archR * 0.55) * 0.5, -0.02);
      pm.castShadow = true;
      pm.receiveShadow = true;
      frameGroup.add(pm);
    }
    const archLeafG = new THREE.CylinderGeometry(
      archR * 0.88,
      archR * 0.88,
      0.15,
      10,
      1,
      false,
      0,
      Math.PI,
    ).toNonIndexed();
    archLeafG.rotateZ(-Math.PI * 0.5);
    archLeafG.rotateY(Math.PI * 0.5);
    archLeafG.computeVertexNormals();
    bakeColor(archLeafG, opts.colorTimber, -0.04, clay, 0.02);
    const archLeaf = new THREE.Mesh(archLeafG, mat);
    archLeaf.name = 'Door_ClayArchLeaf';
    archLeaf.userData.meshRole = 'doorPlank';
    archLeaf.position.set(0, rectH, -0.02);
    archLeaf.castShadow = true;
    frameGroup.add(archLeaf);

    const frameCol = opts.colorStone || opts.colorTimber;
    [-1, 1].forEach((s) => {
      let jg: THREE.BufferGeometry = new THREE.BoxGeometry(0.15, rectH, 0.28, 1, 2, 1);
      jg = deformOrganic(jg, {
        width: 0.15,
        height: rectH,
        depth: 0.28,
        bulge: 0.06,
        wobble: 0.008,
        seed: seed + s * 13,
      });
      bakeColor(jg, frameCol, 0.04, clay, 0.02);
      const jm = new THREE.Mesh(jg, mat);
      jm.name = 'Door_ClayJamb';
      jm.userData.meshRole = 'doorTrim';
      jm.position.set(s * (w * 0.46), rectH * 0.5, 0.02);
      jm.castShadow = true;
      frameGroup.add(jm);
    });

    for (let ai = 0; ai < 6; ai++) {
      const a = ((ai + 0.5) / 6) * Math.PI;
      let ag: THREE.BufferGeometry = new THREE.BoxGeometry(archR * 0.62, 0.15, 0.28, 1, 1, 1);
      ag = deformOrganic(ag, {
        width: archR * 0.62,
        height: 0.15,
        depth: 0.28,
        bulge: 0.05,
        wobble: 0.006,
        seed: seed + ai * 17,
      });
      bakeColor(ag, frameCol, ai === 2 || ai === 3 ? 0.06 : 0.02, clay, 0.02);
      const am = new THREE.Mesh(ag, mat);
      am.name = 'Door_ClayArchRim';
      am.userData.meshRole = 'doorTrim';
      am.position.set(Math.cos(a) * archR * 1.02, rectH + Math.sin(a) * archR * 0.96, 0.025);
      am.rotation.z = a - Math.PI * 0.5;
      am.castShadow = true;
      frameGroup.add(am);
    }

    // Round wooden doorknob
    const knobG = new THREE.DodecahedronGeometry(0.065, 0).toNonIndexed();
    knobG.computeVertexNormals();
    bakeColor(knobG, opts.colorAccent || '#d99b43', 0.06, clay, 0.02);
    const knob = new THREE.Mesh(knobG, mat);
    knob.name = 'Door_ClayKnob';
    knob.userData.meshRole = 'doorTrim';
    knob.position.set(-w * 0.24, rectH * 0.72, 0.09);
    knob.castShadow = true;
    frameGroup.add(knob);

    g.userData.frameGroup = frameGroup;

    // Rounded stone/clay doorstep slab
    const stepRad = w * 0.68;
    const stepG = new THREE.CylinderGeometry(stepRad, stepRad * 1.06, 0.13, 10, 1, false).toNonIndexed();
    stepG.scale(1.05, 1, 0.72);
    stepG.computeVertexNormals();
    bakeColor(stepG, frameCol, 0.03, clay, 0.02);
    const stepM = new THREE.Mesh(stepG, mat);
    stepM.name = 'Door_RoundStep';
    stepM.userData.meshRole = 'doorStep';
    stepM.position.set(0, 0.065, 0.18);
    stepM.castShadow = true;
    stepM.receiveShadow = true;
    g.add(stepM);
    return g;
  }

  if (variant === 'hobbit_round') {
    const r = Math.min(w, h) * 0.48;
    const cy = r + 0.05;
    const doorG = new THREE.CylinderGeometry(r * 0.88, r * 0.88, 0.14, 10).toNonIndexed();
    doorG.rotateX(Math.PI * 0.5);
    doorG.computeVertexNormals();
    bakeColor(doorG, opts.colorTimber, -0.05, clay, 0.02);
    const doorM = new THREE.Mesh(doorG, mat);
    doorM.name = 'Door_RoundLeaf';
    doorM.userData.meshRole = 'doorPlank';
    doorM.userData.cullLocalNegZ = true;
    doorM.position.set(0, cy, -0.02);
    doorM.castShadow = true;
    doorM.receiveShadow = true;
    frameGroup.add(doorM);

    const segs = 10;
    const segLen = (Math.PI * 2 * r) / segs + 0.05;
    for (let si = 0; si < segs; si++) {
      const ang = (si / segs) * Math.PI * 2;
      let fg: THREE.BufferGeometry = new THREE.BoxGeometry(segLen, 0.13, 0.24, 1, 1, 1);
      fg = deformOrganic(fg, {
        width: segLen,
        height: 0.13,
        depth: 0.24,
        wobble: 0.008,
        seed: seed + si * 9,
      });
      bakeColor(fg, opts.colorStone, (si % 2 === 0 ? 1 : -1) * 0.03, clay, 0.02);
      const fm = new THREE.Mesh(fg, mat);
      fm.name = 'Door_RoundFrame';
      fm.userData.meshRole = 'doorTrim';
      fm.position.set(Math.cos(ang) * r, cy + Math.sin(ang) * r, 0.02);
      fm.rotation.z = ang + Math.PI * 0.5;
      fm.castShadow = true;
      frameGroup.add(fm);
    }
    const knobG = new THREE.BoxGeometry(0.09, 0.09, 0.1).toNonIndexed();
    knobG.computeVertexNormals();
    bakeColor(knobG, opts.colorAccent || '#d4a24e', 0.08, clay, 0.02);
    const knob = new THREE.Mesh(knobG, mat);
    knob.name = 'Door_Knob';
    knob.userData.meshRole = 'doorTrim';
    knob.position.set(0, cy, 0.08);
    frameGroup.add(knob);
  } else {
    const plankCount = variant === 'double_grand' ? 4 : 3;
    const plankSpan = w * (variant === 'double_grand' ? 0.86 : 0.78);
    const pw = plankSpan / plankCount;
    for (let p = 0; p < plankCount; p++) {
      const px = -plankSpan * 0.5 + (p + 0.5) * pw;
      let pg: THREE.BufferGeometry = new THREE.BoxGeometry(pw * 0.94, h * 0.88, 0.16, 1, 1, 1);
      pg = deformOrganic(pg, {
        width: pw * 0.94,
        height: h * 0.88,
        depth: 0.16,
        wobble: 0.008,
        seed: seed + p * 7,
      });
      bakeColor(pg, opts.colorTimber, -0.08 + (p % 2) * 0.03, clay, 0.02);
      const pm = new THREE.Mesh(pg, mat);
      pm.name = 'Door_Plank';
      pm.userData.meshRole = 'doorPlank';
      pm.userData.cullLocalNegZ = true;
      pm.position.set(px, h * 0.46, -0.03);
      pm.castShadow = true;
      pm.receiveShadow = true;
      frameGroup.add(pm);
    }

    [-1, 1].forEach((s) => {
      let jg: THREE.BufferGeometry = new THREE.BoxGeometry(0.13, h * 0.96, 0.24, 1, 2, 1);
      jg = deformOrganic(jg, {
        width: 0.13,
        height: h * 0.96,
        depth: 0.24,
        flare: 0.08,
        wobble: 0.01,
        seed: seed + s * 13,
      });
      bakeColor(jg, variant === 'arched_tavern' ? opts.colorStone : opts.colorTimber, 0.03, clay, 0.02);
      const jm = new THREE.Mesh(jg, mat);
      jm.name = 'Door_Jamb';
      jm.userData.meshRole = 'doorTrim';
      jm.position.set(s * (w * 0.45), h * 0.48, 0.0);
      jm.rotation.z = s * -0.025;
      jm.castShadow = true;
      jm.receiveShadow = true;
      frameGroup.add(jm);
    });

    if (variant === 'arched_tavern') {
      const archR = w * 0.46;
      for (let ai = 0; ai < 5; ai++) {
        const a = ((ai + 0.5) / 5) * Math.PI;
        let ag: THREE.BufferGeometry = new THREE.BoxGeometry(archR * 0.7, 0.14, 0.26, 1, 1, 1);
        ag = deformOrganic(ag, { width: archR * 0.7, height: 0.14, depth: 0.26, wobble: 0.008, seed: seed + ai * 19 });
        bakeColor(ag, opts.colorStone, (ai === 2 ? 0.07 : 0.02), clay, 0.02);
        const am = new THREE.Mesh(ag, mat);
        am.name = 'Door_ArchStone';
        am.userData.meshRole = 'doorTrim';
        am.position.set(Math.cos(a) * archR, h * 0.86 + Math.sin(a) * archR * 0.55, 0.02);
        am.rotation.z = a - Math.PI * 0.5;
        am.castShadow = true;
        frameGroup.add(am);
      }
      // Iron hinge straps
      [h * 0.3, h * 0.68].forEach((hy) => {
        const hg = new THREE.BoxGeometry(w * 0.58, 0.06, 0.06).toNonIndexed();
        hg.computeVertexNormals();
        bakeColor(hg, '#3b3e45', -0.05, clay, 0.02);
        const hm = new THREE.Mesh(hg, mat);
        hm.name = 'Door_Strap';
        hm.userData.meshRole = 'doorTrim';
        hm.position.set(-w * 0.06, hy, 0.06);
        frameGroup.add(hm);
      });
    } else {
      let lg: THREE.BufferGeometry = new THREE.BoxGeometry(w + 0.24, 0.16, 0.26, 1, 1, 1);
      lg = deformOrganic(lg, {
        width: w + 0.24,
        height: 0.16,
        depth: 0.26,
        flare: 0.1,
        wobble: 0.01,
        seed: seed + 99,
      });
      bakeColor(lg, opts.colorTimber, 0.06, clay, 0.02);
      const lm = new THREE.Mesh(lg, mat);
      lm.name = 'Door_Lintel';
      lm.userData.meshRole = 'doorTrim';
      lm.position.set(0, h * 0.95, 0.02);
      lm.rotation.z = variant === 'double_grand' ? 0 : 0.035;
      lm.castShadow = true;
      lm.receiveShadow = true;
      frameGroup.add(lm);

      if (variant === 'double_grand') {
        const midG = new THREE.BoxGeometry(0.08, h * 0.88, 0.18).toNonIndexed();
        midG.computeVertexNormals();
        bakeColor(midG, opts.colorTimber, 0.08, clay, 0.02);
        const mid = new THREE.Mesh(midG, mat);
        mid.name = 'Door_CenterBeam';
        mid.userData.meshRole = 'doorTrim';
        mid.position.set(0, h * 0.46, 0.02);
        frameGroup.add(mid);
      }
    }

    // Brass handle
    const hdlG = new THREE.BoxGeometry(0.06, 0.14, 0.08).toNonIndexed();
    hdlG.computeVertexNormals();
    bakeColor(hdlG, opts.colorAccent || '#d4a24e', 0.08, clay, 0.02);
    const hdl = new THREE.Mesh(hdlG, mat);
    hdl.name = 'Door_Handle';
    hdl.userData.meshRole = 'doorTrim';
    hdl.position.set(variant === 'double_grand' ? 0.1 : w * 0.26, h * 0.48, 0.07);
    frameGroup.add(hdl);
  }
  g.userData.frameGroup = frameGroup;

  const rng = mulberry32(seed + 44);
  for (let sIdx = 0; sIdx < steps; sIdx++) {
    const frac = (sIdx + 1) / steps;
    const sw = w * (0.98 + frac * 0.3);
    const sd = 0.28 + frac * 0.26;
    const sh = 0.12;
    let stG: THREE.BufferGeometry = new THREE.BoxGeometry(sw, sh, sd, 1, 1, 1);
    stG = deformOrganic(stG, {
      width: sw,
      height: sh,
      depth: sd,
      flare: 0.04,
      wobble: 0.01,
      seed: seed + sIdx * 17,
    });
    bakeColor(stG, opts.colorStone, (rng() - 0.5) * 0.07, clay, 0.02);
    const stM = new THREE.Mesh(stG, mat);
    stM.name = 'Door_Step';
    stM.userData.meshRole = 'doorStep';
    stM.position.set(
      (rng() - 0.5) * 0.03,
      (steps - 1 - sIdx) * 0.095 + sh * 0.45,
      0.1 + sIdx * 0.17,
    );
    stM.rotation.y = (rng() - 0.5) * 0.05;
    stM.castShadow = true;
    stM.receiveShadow = true;
    g.add(stM);
  }

  return g;
}

function createBentChimney(opts: {
  bend: number;
  outReach: number;
  eaveClearY: number;
  topRiseY: number;
  scale: number;
  colorStone: string;
  colorTimber?: string;
  colorWall?: string;
  anchorDropY?: number;
  clayMode: boolean;
  seed: number;
  variant?: string;
}): THREE.Group {
  const g = new THREE.Group();
  const variant = opts.variant || 'bent_stone';
  const bend = clamp(
    variant === 'tall_brick'
      ? (opts.bend !== undefined ? Number(opts.bend) * 0.28 : 0.12)
      : opts.bend !== undefined
        ? Number(opts.bend)
        : 0.45,
    0,
    1.2,
  );
  const outReach = clamp(opts.outReach !== undefined ? Number(opts.outReach) : 0.5, 0.34, 1.55);
  const eaveClearY = clamp(
    opts.eaveClearY !== undefined ? Number(opts.eaveClearY) : 0.45,
    0.22,
    1.65,
  );
  const sc = clamp(opts.scale !== undefined ? Number(opts.scale) : 1, 0.55, 1.75);
  const elbowY = Math.max(0.14 * sc, eaveClearY * 0.48 - 0.02);
  const rawTopRiseY = Math.max(
    eaveClearY + 0.72 * sc,
    opts.topRiseY !== undefined ? Number(opts.topRiseY) : 1.25,
  );
  const midY = Math.max(elbowY + 0.28 * sc, eaveClearY + (rawTopRiseY - eaveClearY) * 0.48);
  const topRiseY = Math.max(midY + 0.28 * sc, rawTopRiseY) + (variant === 'tall_brick' ? 0.28 * sc : 0);
  const clay = opts.clayMode;
  const seed = opts.seed || 33;
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: clay ? 0.85 : variant === 'pipe_forge' ? 0.58 : 0.82,
    metalness: variant === 'pipe_forge' && !clay ? 0.32 : 0.04,
    flatShading: true,
  });

  if (variant === 'clay_hearth') {
    // Chunky tapered clay/plaster hearth chimney rising straight from ground/base up with rounded top lip
    const baseDrop = Math.max(0.45, opts.anchorDropY || 0.8);
    const totalH = baseDrop + topRiseY + 0.32 * sc;
    const hearthX = Math.min(outReach * 0.58, 0.36 * sc);
    const clayColor = opts.colorWall || opts.colorStone;

    // Lower bulbous base
    const baseH = totalH * 0.46;
    const baseG = new THREE.CylinderGeometry(0.24 * sc, 0.32 * sc, baseH, 8, 2).toNonIndexed();
    baseG.computeVertexNormals();
    bakeColor(baseG, clayColor, -0.02, clay, 0.03);
    const baseM = new THREE.Mesh(baseG, mat);
    baseM.name = 'Chimney_ClayBase';
    baseM.userData.meshRole = 'chimney';
    baseM.position.set(hearthX, -baseDrop + baseH * 0.5, 0);
    baseM.castShadow = true;
    baseM.receiveShadow = true;
    g.add(baseM);

    // Upper tapered stack
    const shaftH = totalH * 0.62;
    const shaftG = new THREE.CylinderGeometry(0.165 * sc, 0.245 * sc, shaftH, 8, 2).toNonIndexed();
    shaftG.computeVertexNormals();
    bakeColor(shaftG, clayColor, 0.015, clay, 0.03);
    const shaftM = new THREE.Mesh(shaftG, mat);
    shaftM.name = 'Chimney_ClayShaft';
    shaftM.userData.meshRole = 'chimney';
    shaftM.position.set(hearthX, -baseDrop + baseH * 0.86 + shaftH * 0.5, 0);
    shaftM.castShadow = true;
    shaftM.receiveShadow = true;
    g.add(shaftM);

    const topY = -baseDrop + baseH * 0.86 + shaftH;
    // Chunky rounded top lip collar
    const lipG = new THREE.CylinderGeometry(0.215 * sc, 0.205 * sc, 0.11 * sc, 8, 1).toNonIndexed();
    lipG.computeVertexNormals();
    bakeColor(lipG, clayColor, 0.05, clay, 0.02);
    const lipM = new THREE.Mesh(lipG, mat);
    lipM.name = 'Chimney_ClayLip';
    lipM.userData.meshRole = 'chimney';
    lipM.position.set(hearthX, topY + 0.03 * sc, 0);
    lipM.castShadow = true;
    g.add(lipM);

    // Dark flue opening on top
    const flueG = new THREE.CylinderGeometry(0.13 * sc, 0.13 * sc, 0.04 * sc, 8).toNonIndexed();
    flueG.computeVertexNormals();
    bakeColor(flueG, '#2d2824', -0.1, clay, 0.01);
    const flueM = new THREE.Mesh(flueG, mat);
    flueM.name = 'Chimney_ClayFlue';
    flueM.userData.meshRole = 'chimney';
    flueM.position.set(hearthX, topY + 0.075 * sc, 0);
    g.add(flueM);
    return g;
  }

  if (variant === 'pipe_forge') {
    const r = 0.115 * sc;
    const ironHex = '#484c54';
    const horizLen = outReach + 0.18;
    const hPipe = new THREE.CylinderGeometry(r, r * 1.08, horizLen, 8).toNonIndexed();
    hPipe.rotateZ(-Math.PI * 0.5);
    hPipe.computeVertexNormals();
    bakeColor(hPipe, ironHex, 0.02, clay, 0.02);
    const hm = new THREE.Mesh(hPipe, mat);
    hm.name = 'Chimney_PipeH';
    hm.userData.meshRole = 'chimney';
    hm.position.set(horizLen * 0.5 - 0.12, 0.04, 0);
    hm.castShadow = true;
    g.add(hm);

    const vH = topRiseY + 0.2 * sc;
    const vPipe = new THREE.CylinderGeometry(r * 0.92, r * 1.05, vH, 8).toNonIndexed();
    vPipe.computeVertexNormals();
    bakeColor(vPipe, ironHex, -0.02, clay, 0.02);
    const vm = new THREE.Mesh(vPipe, mat);
    vm.name = 'Chimney_PipeV';
    vm.userData.meshRole = 'chimney';
    vm.position.set(outReach * 0.98, vH * 0.5, 0);
    vm.castShadow = true;
    g.add(vm);

    const collar = new THREE.CylinderGeometry(r * 1.32, r * 1.32, 0.09 * sc, 8).toNonIndexed();
    collar.computeVertexNormals();
    bakeColor(collar, ironHex, 0.08, clay, 0.02);
    const cm = new THREE.Mesh(collar, mat);
    cm.name = 'Chimney_Collar';
    cm.userData.meshRole = 'chimney';
    cm.position.set(outReach * 0.98, vH * 0.65, 0);
    g.add(cm);

    const hood = new THREE.ConeGeometry(r * 2.15, 0.24 * sc, 8).toNonIndexed();
    hood.computeVertexNormals();
    bakeColor(hood, ironHex, 0.06, clay, 0.03);
    const hdm = new THREE.Mesh(hood, mat);
    hdm.name = 'Chimney_RainHood';
    hdm.userData.meshRole = 'chimney';
    hdm.position.set(outReach * 0.98, vH + 0.22 * sc, 0);
    hdm.castShadow = true;
    g.add(hdm);
    return g;
  }

  const zSway1 = Math.sin(seed * 1.13) * 0.018 * sc;
  const zSway2 = Math.sin(seed * 2.27) * 0.024 * sc;
  const p0 = { x: -0.1, y: 0 };
  const p1 = { x: outReach * 0.96, y: elbowY };
  const p2 = { x: outReach * (1.06 + bend * 0.22), y: midY };
  const p3 = { x: outReach * (1.03 + bend * 0.1), y: topRiseY };

  function norm2(x: number, y: number): [number, number] {
    const l = Math.sqrt(x * x + y * y) || 1;
    return [x / l, y / l];
  }
  const d0 = norm2(p1.x - p0.x, p1.y - p0.y);
  const d1 = norm2(p2.x - p1.x, p2.y - p1.y);
  const d2 = norm2(p3.x - p2.x, p3.y - p2.y);

  const t1 = norm2(d0[0] + d1[0], d0[1] + d1[1]);
  const m1 = 1 / Math.max(0.58, t1[0] * d0[0] + t1[1] * d0[1]);
  const t2 = norm2(d1[0] + d2[0], d1[1] + d2[1]);
  const m2 = 1 / Math.max(0.58, t2[0] * d1[0] + t2[1] * d1[1]);

  const tiltAngle = -0.04 * bend;
  const tCrown: [number, number] = [Math.sin(tiltAngle), Math.cos(tiltAngle)];
  const tNeck = norm2(d2[0] + tCrown[0], d2[1] + tCrown[1]);
  const m3 = 1 / Math.max(0.65, tNeck[0] * d2[0] + tNeck[1] * d2[1]);

  const sockDist = Math.min(
    0.14 * sc,
    Math.sqrt((p1.x - p0.x) * (p1.x - p0.x) + (p1.y - p0.y) * (p1.y - p0.y)) * 0.35,
  );
  const sockX = p0.x + d0[0] * (0.1 + sockDist);
  const sockY = p0.y + d0[1] * (0.1 + sockDist);

  const collarH = 0.13 * sc;
  const capH = 0.4 * sc;
  const flueDepth = 0.08 * sc;

  const rings: {
    cx: number;
    cy: number;
    cz: number;
    rx: number;
    rz: number;
    tx: number;
    ty: number;
    dark?: boolean;
  }[] = [
    { cx: p0.x, cy: p0.y, cz: 0, rx: 0.168 * sc, rz: 0.168 * sc, tx: d0[0], ty: d0[1] },
    { cx: sockX, cy: sockY, cz: 0, rx: 0.18 * sc, rz: 0.18 * sc, tx: d0[0], ty: d0[1] },
    { cx: sockX, cy: sockY, cz: 0, rx: 0.142 * sc, rz: 0.142 * sc, tx: d0[0], ty: d0[1] },
    { cx: p1.x, cy: p1.y, cz: zSway1, rx: 0.145 * sc * m1, rz: 0.145 * sc, tx: t1[0], ty: t1[1] },
    { cx: p2.x, cy: p2.y, cz: zSway2, rx: 0.138 * sc * m2, rz: 0.138 * sc, tx: t2[0], ty: t2[1] },
    {
      cx: p3.x,
      cy: p3.y,
      cz: zSway1 * 0.5,
      rx: 0.155 * sc * m3,
      rz: 0.155 * sc,
      tx: tCrown[0],
      ty: tCrown[1],
    },
    {
      cx: p3.x,
      cy: p3.y,
      cz: zSway1 * 0.5,
      rx: 0.21 * sc,
      rz: 0.21 * sc,
      tx: tCrown[0],
      ty: tCrown[1],
    },
    {
      cx: p3.x + tCrown[0] * collarH,
      cy: p3.y + tCrown[1] * collarH,
      cz: zSway1 * 0.5,
      rx: 0.225 * sc,
      rz: 0.225 * sc,
      tx: tCrown[0],
      ty: tCrown[1],
    },
    {
      cx: p3.x + tCrown[0] * collarH,
      cy: p3.y + tCrown[1] * collarH,
      cz: zSway1 * 0.5,
      rx: 0.195 * sc,
      rz: 0.195 * sc,
      tx: tCrown[0],
      ty: tCrown[1],
    },
    {
      cx: p3.x + tCrown[0] * capH,
      cy: p3.y + tCrown[1] * capH,
      cz: zSway1 * 0.5,
      rx: 0.305 * sc,
      rz: 0.305 * sc,
      tx: tCrown[0],
      ty: tCrown[1],
    },
    {
      cx: p3.x + tCrown[0] * capH,
      cy: p3.y + tCrown[1] * capH,
      cz: zSway1 * 0.5,
      rx: 0.205 * sc,
      rz: 0.205 * sc,
      tx: tCrown[0],
      ty: tCrown[1],
      dark: true,
    },
    {
      cx: p3.x + tCrown[0] * (capH - flueDepth),
      cy: p3.y + tCrown[1] * (capH - flueDepth),
      cz: zSway1 * 0.5,
      rx: 0.18 * sc,
      rz: 0.18 * sc,
      tx: tCrown[0],
      ty: tCrown[1],
      dark: true,
    },
  ];

  const positions: number[] = [];
  const indices: number[] = [];
  const vertDarkFlag: boolean[] = [];

  for (let ri = 0; ri < rings.length; ri++) {
    const r = rings[ri];
    const nx = r.ty;
    const ny = -r.tx;
    const cPts = [
      [r.cx - r.rx * nx, r.cy - r.rx * ny, r.cz - r.rz],
      [r.cx + r.rx * nx, r.cy + r.rx * ny, r.cz - r.rz],
      [r.cx + r.rx * nx, r.cy + r.rx * ny, r.cz + r.rz],
      [r.cx - r.rx * nx, r.cy - r.rx * ny, r.cz + r.rz],
    ];
    for (let ci = 0; ci < 4; ci++) {
      positions.push(cPts[ci][0], cPts[ci][1], cPts[ci][2]);
      vertDarkFlag.push(!!r.dark);
    }
  }

  for (let ri = 0; ri < rings.length - 1; ri++) {
    const i0 = ri * 4;
    const j0 = (ri + 1) * 4;
    indices.push(i0 + 3, i0 + 2, j0 + 2, i0 + 3, j0 + 2, j0 + 3);
    indices.push(i0 + 2, i0 + 1, j0 + 1, i0 + 2, j0 + 1, j0 + 2);
    indices.push(i0 + 1, i0 + 0, j0 + 0, i0 + 1, j0 + 0, j0 + 1);
    indices.push(i0 + 0, i0 + 3, j0 + 3, i0 + 0, j0 + 3, j0 + 0);
  }
  indices.push(3, 0, 1, 3, 1, 2);
  const last = (rings.length - 1) * 4;
  indices.push(last + 0, last + 3, last + 2, last + 0, last + 2, last + 1);

  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  indexed.setIndex(indices);
  const flat = indexed.toNonIndexed();
  flat.computeVertexNormals();
  bakeColor(flat, opts.colorStone, 0.02, clay, 0.04);

  const colAttr = flat.attributes.color;
  for (let ti = 0; ti < indices.length; ti++) {
    if (vertDarkFlag[indices[ti]]) {
      colAttr.setXYZ(
        ti,
        colAttr.getX(ti) * 0.42,
        colAttr.getY(ti) * 0.42,
        colAttr.getZ(ti) * 0.42,
      );
    }
  }
  colAttr.needsUpdate = true;

  const mesh = new THREE.Mesh(flat, mat);
  mesh.name = 'Chimney_Stack';
  mesh.userData.meshRole = 'chimney';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);

  if (variant === 'tall_brick') {
    const capSlab = new THREE.BoxGeometry(0.68 * sc, 0.09 * sc, 0.68 * sc).toNonIndexed();
    capSlab.computeVertexNormals();
    bakeColor(capSlab, opts.colorStone, 0.08, clay, 0.02);
    const capM = new THREE.Mesh(capSlab, mat);
    capM.name = 'Chimney_TopCap';
    capM.userData.meshRole = 'chimney';
    capM.position.set(p3.x + tCrown[0] * (capH + 0.16 * sc), p3.y + tCrown[1] * (capH + 0.16 * sc), zSway1 * 0.5);
    capM.castShadow = true;
    g.add(capM);

    [-0.22 * sc, 0.22 * sc].forEach((px) => {
      [-0.22 * sc, 0.22 * sc].forEach((pz) => {
        const legG = new THREE.BoxGeometry(0.08 * sc, 0.14 * sc, 0.08 * sc).toNonIndexed();
        legG.computeVertexNormals();
        bakeColor(legG, opts.colorStone, -0.04, clay, 0.02);
        const lm = new THREE.Mesh(legG, mat);
        lm.name = 'Chimney_CapLeg';
        lm.userData.meshRole = 'chimney';
        lm.position.set(
          p3.x + tCrown[0] * (capH + 0.06 * sc) + px,
          p3.y + tCrown[1] * (capH + 0.06 * sc),
          zSway1 * 0.5 + pz,
        );
        g.add(lm);
      });
    });
  }

  return g;
}

function createBalcony(opts: {
  width: number;
  depth: number;
  colorTimber: string;
  colorStone?: string;
  colorFoliage?: string;
  colorAccent?: string;
  clayMode: boolean;
  seed: number;
  variant?: string;
}): THREE.Group {
  const g = new THREE.Group();
  const w = opts.width || 1.15;
  const d = opts.depth || 0.48;
  const clay = opts.clayMode;
  const seed = opts.seed || 71;
  const variant = opts.variant || 'timber_rail';
  const rng = mulberry32(seed);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: clay ? 0.85 : 0.78,
    metalness: 0.04,
    flatShading: true,
  });

  const deckColor = variant === 'stone_parapet' ? opts.colorStone || opts.colorTimber : opts.colorTimber;
  const deckDepth = d + 0.22;
  let deckG: THREE.BufferGeometry = new THREE.BoxGeometry(w, 0.13, deckDepth, 1, 1, 1);
  deckG = deformOrganic(deckG, {
    width: w,
    height: 0.13,
    depth: deckDepth,
    flare: 0.08,
    wobble: 0.008,
    seed: seed + 3,
  });
  bakeColor(deckG, deckColor, 0.03, clay, 0.02);
  const deck = new THREE.Mesh(deckG, mat);
  deck.name = 'Balcony_Deck';
  deck.userData.meshRole = 'balcony';
  deck.position.set(0, 0, (d - 0.22) * 0.5);
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  [-0.36, 0.36].forEach((fx, idx) => {
    let bg: THREE.BufferGeometry = new THREE.BoxGeometry(0.11, 0.26, d * 0.85, 1, 2, 1);
    bg = deformOrganic(bg, {
      width: 0.11,
      height: 0.26,
      depth: d * 0.85,
      flare: 0.35,
      wobble: 0.006,
      seed: seed + 11 + idx,
    });
    bakeColor(bg, deckColor, -0.05, clay, 0.02);
    const br = new THREE.Mesh(bg, mat);
    br.name = 'Balcony_Bracket';
    br.userData.meshRole = 'balcony';
    br.position.set(fx * w, -0.17, d * 0.3);
    br.rotation.x = 0.22;
    br.castShadow = true;
    br.receiveShadow = true;
    g.add(br);
  });

  const railH = 0.42;

  if (variant === 'stone_parapet') {
    const stone = opts.colorStone || '#8b857d';
    let wallFG: THREE.BufferGeometry = new THREE.BoxGeometry(w * 0.94, railH * 0.86, 0.12, 2, 1, 1);
    wallFG = deformOrganic(wallFG, { width: w * 0.94, height: railH * 0.86, depth: 0.12, flare: 0.06, wobble: 0.01, seed: seed + 55 });
    bakeColor(wallFG, stone, 0, clay, 0.02);
    const wallF = new THREE.Mesh(wallFG, mat);
    wallF.name = 'Balcony_StoneFront';
    wallF.userData.meshRole = 'balcony';
    wallF.position.set(0, railH * 0.46, d * 0.86);
    wallF.castShadow = true;
    g.add(wallF);

    [-1, 1].forEach((sx) => {
      const sWallG = new THREE.BoxGeometry(0.12, railH * 0.86, d * 0.92).toNonIndexed();
      sWallG.computeVertexNormals();
      bakeColor(sWallG, stone, -0.03, clay, 0.02);
      const sw = new THREE.Mesh(sWallG, mat);
      sw.name = 'Balcony_StoneSide';
      sw.userData.meshRole = 'balcony';
      sw.position.set(sx * w * 0.43, railH * 0.46, d * 0.44);
      sw.castShadow = true;
      g.add(sw);

      const pilG = new THREE.BoxGeometry(0.16, railH + 0.12, 0.16).toNonIndexed();
      pilG.computeVertexNormals();
      bakeColor(pilG, stone, 0.06, clay, 0.02);
      const pil = new THREE.Mesh(pilG, mat);
      pil.name = 'Balcony_StonePillar';
      pil.userData.meshRole = 'balcony';
      pil.position.set(sx * w * 0.44, (railH + 0.12) * 0.5, d * 0.86);
      pil.castShadow = true;
      g.add(pil);
    });
    return g;
  }

  const numPosts = 5;
  for (let i = 0; i < numPosts; i++) {
    const isEnd = i === 0 || i === numPosts - 1;
    const px = -w * 0.43 + (i / (numPosts - 1)) * w * 0.86;
    const pw = isEnd ? 0.1 : 0.065;
    const ph = isEnd ? railH + 0.08 : railH;
    let pg: THREE.BufferGeometry = new THREE.BoxGeometry(pw, ph, pw, 1, 1, 1);
    pg = deformOrganic(pg, {
      width: pw,
      height: ph,
      depth: pw,
      flare: 0.08,
      wobble: 0.006,
      seed: seed + 40 + i,
    });
    bakeColor(pg, opts.colorTimber, isEnd ? 0.04 : -0.02, clay, 0.02);
    const post = new THREE.Mesh(pg, mat);
    post.name = 'Balcony_Post';
    post.userData.meshRole = 'balcony';
    post.position.set(px, ph * 0.5 + 0.03, d * 0.88);
    post.rotation.z = (rng() - 0.5) * (isEnd ? 0.07 : 0.13);
    post.rotation.x = (rng() - 0.5) * 0.08;
    post.castShadow = true;
    post.receiveShadow = true;
    g.add(post);
  }

  [-1, 1].forEach((sx) => {
    let sg: THREE.BufferGeometry = new THREE.BoxGeometry(0.075, 0.085, d * 0.92, 1, 1, 1);
    sg = deformOrganic(sg, {
      width: 0.075,
      height: 0.085,
      depth: d * 0.92,
      wobble: 0.006,
      seed: seed + 90 + sx,
    });
    bakeColor(sg, opts.colorTimber, 0.02, clay, 0.02);
    const sr = new THREE.Mesh(sg, mat);
    sr.name = 'Balcony_SideRail';
    sr.userData.meshRole = 'balcony';
    sr.position.set(sx * w * 0.43, railH, d * 0.46);
    sr.castShadow = true;
    sr.receiveShadow = true;
    g.add(sr);
  });

  let trG: THREE.BufferGeometry = new THREE.BoxGeometry(w * 0.98, 0.095, 0.11, 1, 1, 1);
  trG = deformOrganic(trG, {
    width: w * 0.98,
    height: 0.095,
    depth: 0.11,
    flare: 0.08,
    wobble: 0.008,
    seed: seed + 123,
  });
  bakeColor(trG, opts.colorTimber, 0.05, clay, 0.02);
  const topRail = new THREE.Mesh(trG, mat);
  topRail.name = 'Balcony_TopRail';
  topRail.userData.meshRole = 'balcony';
  topRail.position.set(0, railH + 0.02, d * 0.88);
  topRail.rotation.z = 0.025;
  topRail.castShadow = true;
  topRail.receiveShadow = true;
  g.add(topRail);

  if (variant === 'flower_box') {
    const troughG = new THREE.BoxGeometry(w * 0.78, 0.14, 0.18).toNonIndexed();
    troughG.computeVertexNormals();
    bakeColor(troughG, opts.colorAccent || opts.colorTimber, -0.02, clay, 0.02);
    const trough = new THREE.Mesh(troughG, mat);
    trough.name = 'Balcony_FlowerBox';
    trough.userData.meshRole = 'balcony';
    trough.position.set(0, railH - 0.1, d * 1.0);
    trough.castShadow = true;
    g.add(trough);

    const leafHex = opts.colorFoliage || '#688c4b';
    for (let fi = -2; fi <= 2; fi++) {
      let fg: THREE.BufferGeometry = new THREE.DodecahedronGeometry(0.085, 0);
      if (fg.index) fg = fg.toNonIndexed();
      fg.computeVertexNormals();
      bakeColor(fg, fi % 2 === 0 ? leafHex : opts.colorAccent || leafHex, (rng() - 0.5) * 0.08, clay, 0.03);
      const fm = new THREE.Mesh(fg, mat);
      fm.name = 'Balcony_Flower';
      fm.userData.meshRole = 'foliage';
      fm.position.set(fi * w * 0.14, railH - 0.01, d * 1.01);
      fm.castShadow = true;
      g.add(fm);
    }
  }

  return g;
}

function createHangingSign(opts: {
  colorTimber: string;
  colorAccent: string;
  clayMode: boolean;
  seed: number;
  variant?: string;
}): THREE.Group {
  const g = new THREE.Group();
  const clay = opts.clayMode;
  const seed = opts.seed || 88;
  const variant = opts.variant || 'hanging_board';
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: clay ? 0.84 : 0.78,
    metalness: 0.04,
    flatShading: true,
  });

  let armG: THREE.BufferGeometry = new THREE.BoxGeometry(1.05, 0.11, 0.12, 2, 1, 1);
  armG = deformOrganic(armG, {
    width: 1.05,
    height: 0.11,
    depth: 0.12,
    flare: 0.14,
    wobble: 0.01,
    seed: seed + 5,
  });
  bakeColor(armG, opts.colorTimber, 0.02, clay, 0.02);
  const arm = new THREE.Mesh(armG, mat);
  arm.name = 'Sign_Arm';
  arm.userData.meshRole = 'sign';
  arm.position.set(0.45, 0, 0);
  arm.rotation.z = 0.04;
  arm.castShadow = true;
  arm.receiveShadow = true;
  g.add(arm);

  [-0.19, 0.19].forEach((dx, idx) => {
    const stG = new THREE.BoxGeometry(0.05, 0.18, 0.05).toNonIndexed();
    stG.computeVertexNormals();
    bakeColor(stG, opts.colorTimber, -0.06, clay, 0.02);
    const st = new THREE.Mesh(stG, mat);
    st.name = 'Sign_Strap';
    st.userData.meshRole = 'sign';
    st.position.set(0.56 + dx, -0.1, 0);
    st.rotation.z = idx === 0 ? 0.04 : -0.04;
    st.castShadow = true;
    g.add(st);
  });

  if (variant === 'round_emblem') {
    const discG = new THREE.CylinderGeometry(0.32, 0.32, 0.07, 10).toNonIndexed();
    discG.rotateX(Math.PI * 0.5);
    discG.computeVertexNormals();
    bakeColor(discG, opts.colorAccent, 0.04, clay, 0.03);
    const disc = new THREE.Mesh(discG, mat);
    disc.name = 'Sign_RoundBoard';
    disc.userData.meshRole = 'sign';
    disc.position.set(0.56, -0.44, 0);
    disc.rotation.y = 0.06;
    disc.castShadow = true;
    g.add(disc);
    return g;
  }

  if (variant === 'shield_crest') {
    const topG = new THREE.BoxGeometry(0.62, 0.38, 0.07).toNonIndexed();
    topG.computeVertexNormals();
    bakeColor(topG, opts.colorAccent, 0.03, clay, 0.03);
    const topM = new THREE.Mesh(topG, mat);
    topM.name = 'Sign_ShieldTop';
    topM.userData.meshRole = 'sign';
    topM.position.set(0.56, -0.35, 0);
    topM.castShadow = true;
    g.add(topM);

    const tipG = new THREE.CylinderGeometry(0.31, 0.02, 0.26, 4).toNonIndexed();
    tipG.rotateY(Math.PI * 0.25);
    tipG.scale(1.42, 1, 0.22);
    tipG.computeVertexNormals();
    bakeColor(tipG, opts.colorTimber, 0.02, clay, 0.02);
    const tipM = new THREE.Mesh(tipG, mat);
    tipM.name = 'Sign_ShieldTip';
    tipM.userData.meshRole = 'sign';
    tipM.position.set(0.56, -0.66, 0);
    tipM.castShadow = true;
    g.add(tipM);
    return g;
  }

  let boardG: THREE.BufferGeometry = new THREE.BoxGeometry(0.68, 0.48, 0.065, 1, 2, 1);
  boardG = deformOrganic(boardG, {
    width: 0.68,
    height: 0.48,
    depth: 0.065,
    flare: 0.09,
    bulge: 0.02,
    wobble: 0.01,
    seed: seed + 19,
  });
  bakeColor(boardG, opts.colorAccent, 0.04, clay, 0.03);
  const board = new THREE.Mesh(boardG, mat);
  board.name = 'Sign_Board';
  board.userData.meshRole = 'sign';
  board.position.set(0.56, -0.4, 0);
  board.rotation.z = -0.035;
  board.rotation.y = 0.06;
  board.castShadow = true;
  board.receiveShadow = true;
  g.add(board);

  return g;
}

function createLantern(opts: {
  colorTimber: string;
  colorWindow: string;
  clayMode: boolean;
  seed: number;
  variant?: string;
}): THREE.Group {
  const g = new THREE.Group();
  const clay = opts.clayMode;
  const seed = opts.seed || 93;
  const variant = opts.variant || 'classic_cage';
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: clay ? 0.84 : 0.72,
    metalness: 0.08,
    flatShading: true,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: clay ? 0.84 : 0.3,
    metalness: 0.02,
    emissive: clay ? new THREE.Color(0x000000) : new THREE.Color(opts.colorWindow || '#ffbe5c'),
    emissiveIntensity: clay ? 0 : 0.75,
    flatShading: true,
  });

  if (variant === 'wall_sconce') {
    const plateG = new THREE.BoxGeometry(0.06, 0.24, 0.14).toNonIndexed();
    plateG.computeVertexNormals();
    bakeColor(plateG, opts.colorTimber, -0.02, clay, 0.02);
    const plate = new THREE.Mesh(plateG, mat);
    plate.name = 'Lantern_Plate';
    plate.userData.meshRole = 'lantern';
    plate.position.set(0.04, -0.02, 0);
    g.add(plate);

    const torchG = new THREE.CylinderGeometry(0.05, 0.025, 0.26, 6).toNonIndexed();
    torchG.computeVertexNormals();
    bakeColor(torchG, opts.colorTimber, 0.02, clay, 0.02);
    const torch = new THREE.Mesh(torchG, mat);
    torch.name = 'Lantern_SconceArm';
    torch.userData.meshRole = 'lantern';
    torch.position.set(0.14, 0.02, 0);
    torch.rotation.z = -0.58;
    torch.castShadow = true;
    g.add(torch);

    const flameG = new THREE.ConeGeometry(0.075, 0.16, 6).toNonIndexed();
    flameG.computeVertexNormals();
    bakeColor(flameG, clay ? '#dcd0c4' : opts.colorWindow, 0.06, clay, 0.02);
    const flame = new THREE.Mesh(flameG, glowMat);
    flame.name = 'Lantern_Flame';
    flame.userData.meshRole = 'lantern';
    flame.position.set(0.22, 0.16, 0);
    g.add(flame);
    return g;
  }

  let armG: THREE.BufferGeometry = new THREE.BoxGeometry(0.42, 0.075, 0.075, 1, 1, 1);
  armG = deformOrganic(armG, {
    width: 0.42,
    height: 0.075,
    depth: 0.075,
    wobble: 0.006,
    seed: seed + 1,
  });
  bakeColor(armG, opts.colorTimber, 0.02, clay, 0.02);
  const arm = new THREE.Mesh(armG, mat);
  arm.name = 'Lantern_Arm';
  arm.userData.meshRole = 'lantern';
  arm.position.set(0.18, 0.14, 0);
  arm.castShadow = true;
  g.add(arm);

  const braceG = new THREE.BoxGeometry(0.24, 0.055, 0.06).toNonIndexed();
  braceG.computeVertexNormals();
  bakeColor(braceG, opts.colorTimber, -0.03, clay, 0.02);
  const brace = new THREE.Mesh(braceG, mat);
  brace.name = 'Lantern_Brace';
  brace.userData.meshRole = 'lantern';
  brace.position.set(0.1, 0.05, 0);
  brace.rotation.z = 0.72;
  brace.castShadow = true;
  g.add(brace);

  if (variant === 'bell_hood') {
    const hoodG = new THREE.ConeGeometry(0.15, 0.12, 8).toNonIndexed();
    hoodG.computeVertexNormals();
    bakeColor(hoodG, opts.colorTimber, -0.04, clay, 0.02);
    const hood = new THREE.Mesh(hoodG, mat);
    hood.name = 'Lantern_BellHood';
    hood.userData.meshRole = 'lantern';
    hood.position.set(0.32, 0.04, 0);
    hood.castShadow = true;
    g.add(hood);

    const bulbG = new THREE.DodecahedronGeometry(0.085, 0).toNonIndexed();
    bulbG.computeVertexNormals();
    bakeColor(bulbG, clay ? '#dcd0c4' : opts.colorWindow, 0.05, clay, 0.02);
    const bulb = new THREE.Mesh(bulbG, glowMat);
    bulb.name = 'Lantern_BellGlow';
    bulb.userData.meshRole = 'lantern';
    bulb.position.set(0.32, -0.05, 0);
    g.add(bulb);
    return g;
  }

  const capG = new THREE.CylinderGeometry(0.05, 0.12, 0.09, 5).toNonIndexed();
  capG.computeVertexNormals();
  bakeColor(capG, opts.colorTimber, -0.05, clay, 0.03);
  const cap = new THREE.Mesh(capG, mat);
  cap.name = 'Lantern_Cap';
  cap.userData.meshRole = 'lantern';
  cap.position.set(0.32, 0.04, 0);
  cap.castShadow = true;
  g.add(cap);

  const bodyG = new THREE.CylinderGeometry(0.09, 0.068, 0.15, 5).toNonIndexed();
  bodyG.computeVertexNormals();
  bakeColor(bodyG, clay ? '#dcd0c4' : opts.colorWindow, 0.04, clay, 0.02);
  const body = new THREE.Mesh(bodyG, glowMat);
  body.name = 'Lantern_Glow';
  body.userData.meshRole = 'lantern';
  body.position.set(0.32, -0.07, 0);
  body.castShadow = true;
  g.add(body);

  const botG = new THREE.CylinderGeometry(0.075, 0.025, 0.06, 5).toNonIndexed();
  botG.computeVertexNormals();
  bakeColor(botG, opts.colorTimber, -0.06, clay, 0.02);
  const bot = new THREE.Mesh(botG, mat);
  bot.name = 'Lantern_Finial';
  bot.userData.meshRole = 'lantern';
  bot.position.set(0.32, -0.17, 0);
  g.add(bot);

  return g;
}

function createSpikyPlant(opts: {
  colorFoliage: string;
  clayMode: boolean;
  scale: number;
  seed: number;
}): THREE.Group {
  const g = new THREE.Group();
  const clay = opts.clayMode;
  const rng = mulberry32(opts.seed || 303);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: clay ? 0.85 : 0.76,
    metalness: 0.02,
    flatShading: true,
  });

  const blades = 3 + Math.floor(rng() * 3);
  for (let i = 0; i < blades; i++) {
    const bh = (0.18 + rng() * 0.26) * (opts.scale || 1);
    const br = (0.045 + rng() * 0.03) * (opts.scale || 1);
    const cg = new THREE.CylinderGeometry(br * 0.25, br, bh, 5).toNonIndexed();
    cg.computeVertexNormals();
    bakeColor(cg, opts.colorFoliage, (rng() - 0.5) * 0.08, clay, 0.03);
    const b = new THREE.Mesh(cg, mat);
    b.name = 'Foliage_Blade';
    b.userData.meshRole = 'foliage';
    const angle = (i / blades) * Math.PI * 2 + rng() * 0.5;
    const tilt = i === 0 ? 0.08 : 0.28 + rng() * 0.34;
    b.position.set(Math.cos(angle) * br * 0.6, bh * 0.45, Math.sin(angle) * br * 0.6);
    b.rotation.set(Math.sin(angle) * tilt, rng() * Math.PI, -Math.cos(angle) * tilt);
    b.castShadow = true;
    b.receiveShadow = true;
    g.add(b);
  }
  return g;
}

interface ObstacleEntry {
  wallKey: WallKey;
  mesh: THREE.Mesh;
  face: WallFace;
  uMin: number;
  uMax: number;
  yMin: number;
  yMax: number;
  tightUMin: number;
  tightUMax: number;
  tightYMin: number;
  tightYMax: number;
  partId: string;
}

export interface WallMeta {
  wallKey: WallKey;
  cx: number;
  cy: number;
  cz: number;
  spanX: number;
  spanY: number;
  spanZ: number;
  minY: number;
  maxY: number;
}

export function buildHouse(rawParams?: Partial<HouseParams>): THREE.Group {
  const p = mergeParams(rawParams);
  const seed = Math.round(p.seed || 1);
  const rng = mulberry32(seed);
  const clay = !!p.clayMode;

  const root = new THREE.Group();
  root.name =
    'Rumah_' + (PRESETS[p.preset] ? PRESETS[p.preset].label.replace(/\s+/g, '_') : 'Kustom');

  const wallMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: clay ? 0.86 : 0.82,
    metalness: 0.03,
    flatShading: true,
  });

  const W = clamp(Number(p.width) || 2.35, 0.7, 4.8);
  const D = clamp(Number(p.depth) || 2.25, 0.7, 4.8);
  const H1 = clamp(Number(p.height1) || 1.95, 1.1, 3.6);
  const baseTopY = p.baseSlabEnabled ? 0.14 : 0;
  const cornerRound = clamp(Number(p.cornerRoundness) || 0, 0, 1);
  const ridgeAxis: 'z' | 'x' = p.ridgeAxis === 'x' ? 'x' : 'z';
  const tileStyle = p.roofTileStyle || 'flat';
  const trimThick = clamp(Number(p.roofTrimThick) || 0, 0, 1);

  const porchW = clamp(Number(p.porchWidth) || 1.08, 0.75, Math.min(2.1, W * 0.8));
  const porchD = clamp(Number(p.porchDepth) || 0.9, 0.6, 1.6);
  const porchH = clamp(Number(p.porchHeight) || 1.15, 0.85, H1 * 0.92);

  if (p.baseSlabEnabled) {
    const slabW = W + (p.wingEnabled ? p.wingWidth * 0.85 : 0.8) + 0.95;
    const slabD = D + (p.porchEnabled ? porchD * 0.65 : 0) + 1.25;
    let slabG: THREE.BufferGeometry = new THREE.BoxGeometry(slabW, 0.15, slabD, 1, 1, 1);
    slabG = deformOrganic(slabG, {
      width: slabW,
      height: 0.15,
      depth: slabD,
      flare: 0.04,
      bulge: 0.02,
      wobble: 0.022,
      seed: seed + 1,
    });
    bakeColor(slabG, p.colorStone, 0.06, clay, 0.02);
    const slabMesh = new THREE.Mesh(slabG, wallMat);
    slabMesh.name = 'Base_Slab';
    slabMesh.userData.meshRole = 'slab';
    slabMesh.userData.cullGround = true;
    slabMesh.position.set(
      p.wingEnabled ? (p.wingSide === 'left' ? -p.wingWidth * 0.3 : p.wingWidth * 0.3) : 0,
      0.075,
      p.porchEnabled ? 0.18 + porchD * 0.2 : 0.18,
    );
    slabMesh.castShadow = true;
    slabMesh.receiveShadow = true;
    root.add(slabMesh);
  }

  const hasFloor2 = Number(p.floors) >= 2;
  const g1 = p.gable1 !== undefined ? !!p.gable1 : true;
  const g2 = p.gable2 !== undefined ? !!p.gable2 : true;
  const floorTrim = p.floorTrim !== undefined ? !!p.floorTrim : true;
  const uWidthRaw = clamp(Number(p.upperWidthScale) || 1.0, 0.25, 2.8);
  const uDepthRaw = clamp(Number(p.upperScale) || 0.78, 0.25, 2.8);
  const uScaleD = uDepthRaw;
  const uH = clamp(Number(p.upperHeight) || 1.85, 1.1, 3.4);

  const rawOffX = clamp(Number(p.upperOffsetX) || 0, -1.6, 1.6);
  const rawOffZ = clamp(Number(p.upperOffsetZ) || 0, -1.6, 1.6);
  const unifiedFlush =
    hasFloor2 &&
    !g1 &&
    !g2 &&
    !floorTrim &&
    !p.terraceEnabled &&
    Math.abs(uWidthRaw - 1) < 0.06 &&
    uScaleD >= 0.94 &&
    Math.abs(rawOffX) < 0.04 &&
    Math.abs(rawOffZ) < 0.04;
  const wallStyle = p.floor1WallStyle || 'solid';
  const isOpenWall = wallStyle !== 'solid';
  const isSemiOpen = wallStyle === 'semi_open';
  const hasKneeWall = wallStyle === 'half_open' || wallStyle === 'semi_open';

  const singleFlush = !hasFloor2 && !g1;
  const mainWallH = unifiedFlush ? H1 + uH * 0.82 : H1;
  const f1FlareScale = 1 + 0.897 * (p.flare || 0);
  const mainWallFlushToRoof = !isOpenWall && (singleFlush || unifiedFlush);
  const mainRoofW = W * f1FlareScale + p.roofOverhang * 2;
  const mainRoofD = D * f1FlareScale + p.roofOverhang * 2;

  const f1WallOpts: DeformOpts = {
    width: W,
    height: mainWallH,
    depth: D,
    flare: p.flare,
    bulge: p.bulge,
    leanX: p.leanX * (unifiedFlush ? 0.75 : 0.6),
    leanZ: p.leanZ * (unifiedFlush ? 0.75 : 0.6),
    wobble: p.wobble,
    seed: seed + 11,
    cornerRoundness: cornerRound,
    ridgeAxis,
    gablePeakPitch: mainWallFlushToRoof ? p.roofPitch : 0,
    gableRoofHalfW: (ridgeAxis === 'x' ? mainRoofD : mainRoofW) * 0.5,
    gableRoofDepth: ridgeAxis === 'x' ? mainRoofW : mainRoofD,
    gableSag: p.roofSag,
  };
  const f1G = buildStylizedWall(f1WallOpts);
  bakeColor(f1G, p.colorWall, 0, clay, 0.025);
  const f1Mesh = new THREE.Mesh(f1G, wallMat.clone());
  f1Mesh.name = 'Wall_Floor1';
  f1Mesh.userData.meshRole = 'wall';
  f1Mesh.userData.isWall = !isOpenWall;
  f1Mesh.userData.cullBottom = true;
  f1Mesh.position.set(0, baseTopY + mainWallH * 0.5, 0);
  f1Mesh.castShadow = true;
  f1Mesh.receiveShadow = true;
  f1Mesh.userData.partId = 'floor-1';
  f1Mesh.userData.partKind = 'floor1' as PartKind;
  f1Mesh.userData.partLabel = 'Lantai 1 (Utama)';
  f1Mesh.userData.wallKey = 'f1' as WallKey;
  f1Mesh.userData.wallMeta = {
    wallKey: 'f1',
    cx: 0,
    cy: baseTopY + mainWallH * 0.5,
    cz: 0,
    spanX: W,
    spanY: mainWallH,
    spanZ: D,
    minY: baseTopY,
    maxY: baseTopY + mainWallH,
  } satisfies WallMeta;
  if (!isOpenWall) {
    root.add(f1Mesh);
  }

  const f1TopX = p.leanX * (unifiedFlush ? 0.75 : 0.6) * mainWallH * 0.55;
  const f1TopZ = p.leanZ * (unifiedFlush ? 0.75 : 0.6) * mainWallH * 0.55;
  const f1TopY = baseTopY + mainWallH;

  const crOpen = cornerRound > 0.02 ? cornerRound * Math.min(W * 0.5, D * 0.5) * 0.68 : 0;
  const inCOpen = 0.06 + crOpen * 0.293;
  const entryHalfW = isSemiOpen
    ? Math.max(0.45, W * 0.5 - inCOpen)
    : clamp(W * 0.24, 0.34, 0.62);

  if (isOpenWall) {
    const f1OpenGroup = new THREE.Group();
    f1OpenGroup.name = 'Floor1_OpenAir';
    f1OpenGroup.userData.partId = 'floor-1';
    f1OpenGroup.userData.partKind = 'floor1' as PartKind;
    f1OpenGroup.userData.partLabel =
      wallStyle === 'half_open'
        ? 'Lantai 1 (Kandang 1/2 Buka)'
        : wallStyle === 'open_posts'
          ? 'Lantai 1 (Tiang Terbuka)'
          : 'Lantai 1 (Kandang)';

    const f1ContourOpts: DeformOpts = { ...f1WallOpts, gablePeakPitch: 0 };
    const f1Transform = createWallTransform(f1ContourOpts);
    const f1RawRing = buildWallPerimeterRing(W * 0.5, D * 0.5, cornerRound, ridgeAxis, 0);

    // 1. Cobble/earth interior floor pad following exact Floor 1 footprint
    const barnFloorG = buildContourBand(f1ContourOpts, [
      { ny: 0.0, yRelCenter: 0.0, outOffset: 0.026 },
      { ny: clamp(0.06 / mainWallH, 0.01, 0.08), yRelCenter: 0.062, outOffset: 0.016 },
    ]);
    bakeColor(barnFloorG, p.colorStone, -0.05, clay, 0.025);
    const barnFloor = new THREE.Mesh(barnFloorG, wallMat.clone());
    barnFloor.name = 'Barn_Floor';
    barnFloor.userData.meshRole = 'slab';
    barnFloor.position.set(0, baseTopY, 0);
    barnFloor.castShadow = true;
    barnFloor.receiveShadow = true;
    f1OpenGroup.add(barnFloor);

    // 2. Warm Golden Straw Bedding covering interior barn floor
    if (W > 0.8 && D > 0.8) {
      const bedW = Math.max(0.55, W - 0.16);
      const bedD = Math.max(0.55, D - 0.16);
      const strawRaw = new THREE.BoxGeometry(bedW, 0.075, bedD, 6, 1, 6);
      const sp = strawRaw.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        const vx = sp.getX(i);
        const vy = sp.getY(i);
        const vz = sp.getZ(i);
        const nx = vx / Math.max(0.1, bedW * 0.5);
        const nz = vz / Math.max(0.1, bedD * 0.5);
        const edgeDist = Math.max(Math.abs(nx), Math.abs(nz));
        const edgeJitter =
          Math.sin(vx * 7.3 + vz * 5.1 + seed) * 0.035 +
          Math.cos(vz * 8.7 - vx * 4.2) * 0.025;
        const flareSc = 1 - 0.04 * p.flare;
        if (vy > 0) {
          const mound =
            0.038 * (1 - Math.pow(edgeDist, 2.2) * 0.65) +
            Math.sin(vx * 5.8 + vz * 4.4 + seed) * 0.016 +
            Math.cos(vx * 9.1 - vz * 7.2) * 0.012;
          sp.setXYZ(
            i,
            vx * flareSc + nx * edgeJitter * 0.5,
            vy + mound,
            vz * flareSc + (vz > 0 ? Math.max(0, edgeJitter) : edgeJitter * 0.4),
          );
        } else {
          sp.setXYZ(i, vx * flareSc, vy, vz * flareSc);
        }
      }
      sp.needsUpdate = true;
      const strawGeom = strawRaw.toNonIndexed();
      strawGeom.computeVertexNormals();
      bakeColor(strawGeom, '#dfb04f', 0.02, clay, 0.045);
      const strawMesh = new THREE.Mesh(strawGeom, wallMat.clone());
      strawMesh.name = 'Barn_StrawBed';
      strawMesh.userData.meshRole = 'accent';
      strawMesh.position.set(0, baseTopY + 0.072, isSemiOpen ? 0.03 : 0);
      strawMesh.castShadow = true;
      strawMesh.receiveShadow = true;
      f1OpenGroup.add(strawMesh);

      // Cozy scattered straw tufts along the open front entrance threshold
      const tuftCount = Math.max(3, Math.round(W * 1.9));
      for (let ti = 0; ti < tuftCount; ti++) {
        const frac = tuftCount > 1 ? ti / (tuftCount - 1) : 0.5;
        const tx = -bedW * 0.38 + frac * bedW * 0.76 + (rng() - 0.5) * 0.08;
        const tz = bedD * 0.48 + (rng() - 0.5) * 0.08;
        const tw = 0.22 + rng() * 0.14;
        const td = 0.16 + rng() * 0.1;
        const tgRaw = new THREE.BoxGeometry(tw, 0.055, td, 2, 1, 2);
        const tp2 = tgRaw.attributes.position;
        for (let k = 0; k < tp2.count; k++) {
          const kx = tp2.getX(k);
          const ky = tp2.getY(k);
          const kz = tp2.getZ(k);
          if (ky > 0) {
            tp2.setXYZ(
              k,
              kx * 0.78,
              ky + (1 - Math.abs(kx) / Math.max(0.05, tw * 0.5)) * 0.025,
              kz * 0.8,
            );
          }
        }
        tp2.needsUpdate = true;
        const tGeom = tgRaw.toNonIndexed();
        tGeom.computeVertexNormals();
        bakeColor(tGeom, '#dfb04f', (rng() - 0.4) * 0.06, clay, 0.035);
        const tm = new THREE.Mesh(tGeom, wallMat.clone());
        tm.name = 'Barn_StrawBed';
        tm.userData.meshRole = 'accent';
        tm.position.set(tx, baseTopY + 0.068, tz);
        tm.rotation.y = (rng() - 0.5) * 0.65;
        tm.castShadow = true;
        tm.receiveShadow = true;
        f1OpenGroup.add(tm);
      }
    }

    // 3. Contour-following Heavy Timber Top Ring Beam (open inside so roof beams remain visible)
    const topSubSteps = cornerRound <= 0.02 ? 8 : 4;
    const ringTopPts: [number, number, number][] = [];
    const topNy = clamp((mainWallH - 0.085) / mainWallH, 0.72, 0.98);
    const topLocalY = -mainWallH * 0.5 + topNy * mainWallH;
    for (let k = 0; k < f1RawRing.length; k++) {
      const a = f1RawRing[k];
      const b = f1RawRing[(k + 1) % f1RawRing.length];
      for (let s = 0; s < topSubSteps; s++) {
        const t = s / topSubSteps;
        const rx = a[0] + (b[0] - a[0]) * t;
        const rz = a[1] + (b[1] - a[1]) * t;
        const pt = f1Transform(rx, topLocalY, rz, topNy);
        ringTopPts.push([pt[0], pt[1] - topLocalY, pt[2]]);
      }
    }
    const ringNorms = computeRingOutwardNormals(
      ringTopPts.map((pt) => [pt[0], pt[2]]),
      true,
    );
    const ringBeamG = buildContourRibbonMesh(
      ringTopPts,
      ringNorms,
      true,
      0.044,
      -0.105,
      -0.075,
      0.072,
    );
    bakeColor(ringBeamG, p.colorTimber, -0.02, clay, 0.025);
    const ringBeam = new THREE.Mesh(ringBeamG, wallMat.clone());
    ringBeam.name = 'Barn_RingBeam';
    ringBeam.userData.meshRole = 'timber';
    ringBeam.position.set(0, f1TopY - 0.085, 0);
    ringBeam.castShadow = true;
    ringBeam.receiveShadow = true;
    f1OpenGroup.add(ringBeam);

    // 4. Overhead timber tie beams spanning left-to-right under roof / Floor 2
    const crossCount = D > 2.4 ? 3 : 2;
    for (let ci = 0; ci < crossCount; ci++) {
      const frac = (ci + 1) / (crossCount + 1);
      const rz = -D * 0.5 + frac * D;
      const pL = f1Transform(-W * 0.5 + 0.04, topLocalY, rz, topNy);
      const pR = f1Transform(W * 0.5 - 0.04, topLocalY, rz, topNy);
      const spanX = Math.hypot(pR[0] - pL[0], pR[2] - pL[2]);
      if (spanX < 0.4) continue;
      let cbG: THREE.BufferGeometry = new THREE.BoxGeometry(spanX, 0.1, 0.1, 2, 1, 1);
      cbG = deformOrganic(cbG, {
        width: spanX,
        height: 0.1,
        depth: 0.1,
        wobble: 0.01,
        seed: seed + 41 + ci,
      });
      bakeColor(cbG, p.colorTimber, -0.015, clay, 0.02);
      const cb = new THREE.Mesh(cbG, wallMat.clone());
      cb.name = 'Barn_CrossBeam';
      cb.userData.meshRole = 'timber';
      cb.position.set(
        (pL[0] + pR[0]) * 0.5,
        f1TopY - 0.095 + ((pL[1] + pR[1]) * 0.5 - topLocalY),
        (pL[2] + pR[2]) * 0.5,
      );
      cb.rotation.y = -Math.atan2(pR[2] - pL[2], pR[0] - pL[0]);
      cb.castShadow = true;
      cb.receiveShadow = true;
      f1OpenGroup.add(cb);
    }

    // 5. Heavy Timber Posts on Stone Footings + 45-degree Knee Braces
    const inC = inCOpen;
    const inEdge = 0.06;
    const postSpecs: {
      rx: number;
      rz: number;
      braces: [number, number][];
      isEntry?: boolean;
    }[] = [
      { rx: -W * 0.5 + inC, rz: -D * 0.5 + inC, braces: [[1, 0], [0, 1]] },
      { rx: W * 0.5 - inC, rz: -D * 0.5 + inC, braces: [[-1, 0], [0, 1]] },
      { rx: W * 0.5 - inC, rz: D * 0.5 - inC, braces: [[-1, 0], [0, -1]] },
      { rx: -W * 0.5 + inC, rz: D * 0.5 - inC, braces: [[1, 0], [0, -1]] },
    ];

    const hasInnerEntryPosts = !isSemiOpen && W * 0.5 - inC - entryHalfW >= 0.34;
    if (hasInnerEntryPosts) {
      postSpecs.push({ rx: -entryHalfW, rz: D * 0.5 - inEdge, braces: [[-1, 0]], isEntry: true });
      postSpecs.push({ rx: entryHalfW, rz: D * 0.5 - inEdge, braces: [[1, 0]], isEntry: true });
    }
    if (!isSemiOpen && W > 2.15) {
      postSpecs.push({ rx: 0, rz: -D * 0.5 + inEdge, braces: [[-1, 0], [1, 0]] });
    }
    if (!isSemiOpen && D > 2.15) {
      postSpecs.push({ rx: -W * 0.5 + inEdge, rz: 0, braces: [[0, -1], [0, 1]] });
      postSpecs.push({ rx: W * 0.5 - inEdge, rz: 0, braces: [[0, -1], [0, 1]] });
    }

    const postBotY = baseTopY + 0.04;
    const postTopY = f1TopY - 0.09;

    postSpecs.forEach((ps, pidx) => {
      const pBot = f1Transform(ps.rx, -mainWallH * 0.5, ps.rz, 0);
      const pTop = f1Transform(ps.rx, topLocalY, ps.rz, topNy);
      const actualTopY = postTopY + (pTop[1] - topLocalY);
      const actualBotY = postBotY + (pBot[1] + mainWallH * 0.5);

      let footG: THREE.BufferGeometry = new THREE.BoxGeometry(0.21, 0.11, 0.21, 1, 1, 1);
      footG = deformOrganic(footG, {
        width: 0.21,
        height: 0.11,
        depth: 0.21,
        flare: 0.08,
        wobble: 0.01,
        seed: seed + 145 + pidx,
      });
      bakeColor(footG, p.colorStone, 0.02 + (pidx % 2) * 0.02, clay, 0.02);
      const foot = new THREE.Mesh(footG, wallMat.clone());
      foot.name = 'Barn_PostFoot';
      foot.userData.meshRole = 'plinth';
      foot.userData.cullGround = true;
      foot.position.set(pBot[0], baseTopY + 0.055, pBot[2]);
      foot.castShadow = true;
      foot.receiveShadow = true;
      f1OpenGroup.add(foot);

      const segH = Math.max(0.4, actualTopY - actualBotY);
      let postG: THREE.BufferGeometry = new THREE.BoxGeometry(0.132, segH, 0.132, 1, 2, 1);
      postG = deformOrganic(postG, {
        width: 0.132,
        height: segH,
        depth: 0.132,
        flare: -0.04,
        wobble: p.wobble * 0.28,
        seed: seed + 171 + pidx,
      });
      bakeColor(postG, p.colorTimber, 0.015, clay, 0.025);
      const post = new THREE.Mesh(postG, wallMat.clone());
      post.name = 'Barn_Post';
      post.userData.meshRole = 'timber';
      post.position.set(
        (pBot[0] + pTop[0]) * 0.5,
        (actualBotY + actualTopY) * 0.5,
        (pBot[2] + pTop[2]) * 0.5,
      );
      const dx = pTop[0] - pBot[0];
      const dz = pTop[2] - pBot[2];
      post.rotation.z = -Math.atan2(dx, segH);
      post.rotation.x = Math.atan2(dz, segH);
      post.castShadow = true;
      post.receiveShadow = true;
      f1OpenGroup.add(post);

      // 45-degree timber knee braces under Barn_RingBeam
      const bSpan = clamp(Math.min(W, D) * 0.16, 0.24, 0.38);
      const bLen = Math.hypot(bSpan, bSpan);
      ps.braces.forEach(([bxDir, bzDir]) => {
        if (isSemiOpen && bzDir !== 0) return;
        const brG = new THREE.BoxGeometry(
          bxDir !== 0 ? bLen : 0.082,
          0.082,
          bzDir !== 0 ? bLen : 0.082,
        );
        bakeColor(brG, p.colorTimber, 0.03, clay, 0.02);
        const br = new THREE.Mesh(brG, wallMat.clone());
        br.name = 'Barn_CornerBrace';
        br.userData.meshRole = 'timber';
        br.position.set(
          pTop[0] + bxDir * bSpan * 0.5,
          actualTopY - 0.04 - bSpan * 0.5,
          pTop[2] + bzDir * bSpan * 0.5,
        );
        if (bxDir !== 0) br.rotation.z = bxDir * Math.PI * 0.25;
        if (bzDir !== 0) br.rotation.x = -bzDir * Math.PI * 0.25;
        br.castShadow = true;
        br.receiveShadow = true;
        f1OpenGroup.add(br);
      });
    });

    // 6. Low Knee Wall + Cap (full wrap in half_open, tidy back curb under slats in semi_open)
    const kneeH = clamp(Number(p.openWallKneeHeight) || 0.36, 0.16, Math.min(0.85, mainWallH * 0.58));
    const backCurbH = clamp(kneeH * 0.52, 0.13, 0.24);
    const denseSteps = cornerRound <= 0.02 ? 12 : 5;
    const botPerimPts: [number, number, number][] = [];
    for (let k = 0; k < f1RawRing.length; k++) {
      const a = f1RawRing[k];
      const b = f1RawRing[(k + 1) % f1RawRing.length];
      for (let s = 0; s < denseSteps; s++) {
        const t = s / denseSteps;
        const rx = a[0] + (b[0] - a[0]) * t;
        const rz = a[1] + (b[1] - a[1]) * t;
        const pt = f1Transform(rx, -mainWallH * 0.5, rz, 0);
        botPerimPts.push([pt[0], pt[1] + mainWallH * 0.5, pt[2]]);
      }
    }

    if (hasKneeWall) {
      const f1FrontApproxZ = f1Transform(0, -mainWallH * 0.5, D * 0.5, 0)[2];
      const f1BackApproxZ = f1Transform(0, -mainWallH * 0.5, -D * 0.5, 0)[2];
      const segKnee: boolean[] = [];
      for (let i = 0; i < botPerimPts.length; i++) {
        const a = botPerimPts[i];
        const b = botPerimPts[(i + 1) % botPerimPts.length];
        const mx = (a[0] + b[0]) * 0.5;
        const mz = (a[2] + b[2]) * 0.5;
        const isFrontEntry = mz > f1FrontApproxZ * 0.55 && Math.abs(mx) < entryHalfW - 0.02;
        const isBackFace = mz < f1BackApproxZ * 0.72;
        segKnee.push(isSemiOpen ? isBackFace : !isFrontEntry);
      }

      const firstFalse = segKnee.indexOf(false);
      const totalSegs = segKnee.length;
      const chains: number[][] = [];
      if (firstFalse < 0) {
        chains.push(botPerimPts.map((_, i) => i));
      } else {
        let curr: number[] | null = null;
        for (let step = 0; step < totalSegs; step++) {
          const idx = (firstFalse + 1 + step) % totalSegs;
          if (segKnee[idx]) {
            if (!curr) curr = [idx, (idx + 1) % totalSegs];
            else curr.push((idx + 1) % totalSegs);
          } else if (curr) {
            chains.push(curr);
            curr = null;
          }
        }
        if (curr) chains.push(curr);
      }

      const curbTopY = isSemiOpen ? backCurbH : kneeH;
      chains.forEach((chainIdx) => {
        if (chainIdx.length < 2) return;
        const closedChain = firstFalse < 0;
        const chainPts = chainIdx.map((ci) => botPerimPts[ci]);
        const norms = computeRingOutwardNormals(
          chainPts.map((pt) => [pt[0], pt[2]]),
          closedChain,
        );
        const kwG = buildContourRibbonMesh(
          chainPts,
          norms,
          closedChain,
          0.022,
          -0.095,
          0.04,
          curbTopY,
        );
        bakeColor(kwG, isSemiOpen ? p.colorTimber : p.colorWall, -0.025, clay, 0.03);
        const kwMesh = new THREE.Mesh(kwG, wallMat.clone());
        kwMesh.name = 'Barn_KneeWall';
        kwMesh.userData.meshRole = isSemiOpen ? 'timber' : 'wall';
        kwMesh.position.set(0, baseTopY, 0);
        kwMesh.castShadow = true;
        kwMesh.receiveShadow = true;
        f1OpenGroup.add(kwMesh);

        if (!isSemiOpen) {
          const kcG = buildContourRibbonMesh(
            chainPts,
            norms,
            closedChain,
            0.042,
            -0.112,
            kneeH - 0.005,
            kneeH + 0.052,
          );
          bakeColor(kcG, p.colorStone, 0.05, clay, 0.02);
          const kcMesh = new THREE.Mesh(kcG, wallMat.clone());
          kcMesh.name = 'Barn_KneeCap';
          kcMesh.userData.meshRole = 'trim';
          kcMesh.position.set(0, baseTopY, 0);
          kcMesh.castShadow = true;
          kcMesh.receiveShadow = true;
          f1OpenGroup.add(kcMesh);
        }
      });
    }

    // 7. Semi-Open Kandang: Left & Right Timber Plank Side Walls with Real Open Square Window Cutouts + Slatted Vertical Back Fence
    if (isSemiOpen) {
      const sideThick = 0.092;
      const sideZ0 = -D * 0.5 + inC * 0.72;
      const sideZ1 = D * 0.5 - inC * 0.72;
      const sideSpanZ = sideZ1 - sideZ0;
      const wallY0Local = -mainWallH * 0.5 + 0.04;
      const wallY1Local = mainWallH * 0.5 - 0.085;
      const wallSpanY = wallY1Local - wallY0Local;

      (['left', 'right'] as const).forEach((sideName, sIdx) => {
        if (p.wingEnabled && p.wingSide === sideName) return;
        const sx0 = sideName === 'left' ? -W * 0.5 - 0.004 : W * 0.5 - sideThick;
        const sx1 = sideName === 'left' ? -W * 0.5 + sideThick : W * 0.5 + 0.004;

        const addSidePiece = (
          px0: number,
          px1: number,
          py0: number,
          py1: number,
          pz0: number,
          pz1: number,
          name: string,
          colorHex: string,
          shade: number,
          role: string,
          sySeg = 2,
          szSeg = 2,
        ) => {
          const g = buildTransformedWallBox(
            f1Transform,
            mainWallH,
            px0,
            px1,
            py0,
            py1,
            pz0,
            pz1,
            1,
            sySeg,
            szSeg,
          );
          bakeColor(g, colorHex, shade, clay, 0.025);
          const m = new THREE.Mesh(g, wallMat.clone());
          m.name = name;
          m.userData.meshRole = role;
          m.position.set(0, baseTopY + mainWallH * 0.5, 0);
          m.castShadow = true;
          m.receiveShadow = true;
          f1OpenGroup.add(m);
        };

        if (sideSpanZ >= 0.7 && wallSpanY >= 0.62) {
          const winW = clamp(sideSpanZ * 0.44, 0.42, Math.min(0.95, sideSpanZ - 0.28));
          const winH = clamp(wallSpanY * 0.44, 0.4, Math.min(0.88, wallSpanY - 0.26));
          const winCZ = (sideZ0 + sideZ1) * 0.5;
          const winCY = wallY0Local + wallSpanY * 0.54;
          const wz0 = winCZ - winW * 0.5;
          const wz1 = winCZ + winW * 0.5;
          const wy0 = winCY - winH * 0.5;
          const wy1 = winCY + winH * 0.5;

          // 4 solid wall sections cleanly framing the real open-air window hole
          addSidePiece(sx0, sx1, wallY0Local, wy0, sideZ0, sideZ1, 'Barn_SideWall', p.colorWall, -0.015, 'wall', 2, 3);
          addSidePiece(sx0, sx1, wy1, wallY1Local, sideZ0, sideZ1, 'Barn_SideWall', p.colorWall, 0.01, 'wall', 2, 3);
          addSidePiece(sx0, sx1, wy0, wy1, sideZ0, wz0, 'Barn_SideWall', p.colorWall, -0.005, 'wall', 2, 2);
          addSidePiece(sx0, sx1, wy0, wy1, wz1, sideZ1, 'Barn_SideWall', p.colorWall, 0.005, 'wall', 2, 2);

          // Chunky 4-piece timber window frame protruding inside & outside
          const fx0 = sx0 - 0.022;
          const fx1 = sx1 + 0.022;
          const fBar = 0.056;
          addSidePiece(
            fx0,
            fx1,
            wy0 - fBar,
            wy0 + 0.01,
            wz0 - fBar,
            wz1 + fBar,
            'Barn_WindowFrame',
            p.colorTimber,
            0.035,
            'timber',
            1,
            2,
          );
          addSidePiece(
            fx0,
            fx1,
            wy1 - 0.01,
            wy1 + fBar,
            wz0 - fBar,
            wz1 + fBar,
            'Barn_WindowFrame',
            p.colorTimber,
            0.035,
            'timber',
            1,
            2,
          );
          addSidePiece(
            fx0,
            fx1,
            wy0,
            wy1,
            wz0 - fBar,
            wz0 + 0.01,
            'Barn_WindowFrame',
            p.colorTimber,
            0.025,
            'timber',
            2,
            1,
          );
          addSidePiece(
            fx0,
            fx1,
            wy0,
            wy1,
            wz1 - 0.01,
            wz1 + fBar,
            'Barn_WindowFrame',
            p.colorTimber,
            0.025,
            'timber',
            2,
            1,
          );
        } else {
          addSidePiece(
            sx0,
            sx1,
            wallY0Local,
            wallY1Local,
            sideZ0,
            sideZ1,
            'Barn_SideWall',
            p.colorWall,
            sIdx === 0 ? -0.01 : 0.01,
            'wall',
            3,
            3,
          );
        }
      });

      // Slatted Vertical Back Fence (curb -> mid-height horizontal top rail, open-air upper back)
      const backFenceH = clamp(
        backCurbH + 0.44 + clamp(Number(p.openWallKneeHeight) || 0.34, 0.16, 0.7) * 0.35,
        mainWallH * 0.44,
        mainWallH * 0.66,
      );
      const backRailY = baseTopY + backFenceH;
      const railNy = clamp(backFenceH / mainWallH, 0.15, 0.8);
      const railLocalY = -mainWallH * 0.5 + railNy * mainWallH;
      const backZ = -D * 0.5 + 0.055;
      const brL = f1Transform(-W * 0.5 + inC, railLocalY, backZ, railNy);
      const brR = f1Transform(W * 0.5 - inC, railLocalY, backZ, railNy);
      const brSpan = Math.hypot(brR[0] - brL[0], brR[2] - brL[2]);

      if (brSpan >= 0.35) {
        let bRailG: THREE.BufferGeometry = new THREE.BoxGeometry(brSpan, 0.088, 0.072, 2, 1, 1);
        bRailG = deformOrganic(bRailG, {
          width: brSpan,
          height: 0.088,
          depth: 0.072,
          wobble: 0.008,
          seed: seed + 291,
        });
        bakeColor(bRailG, p.colorTimber, 0.03, clay, 0.02);
        const bRail = new THREE.Mesh(bRailG, wallMat.clone());
        bRail.name = 'Barn_BackRail';
        bRail.userData.meshRole = 'timber';
        bRail.position.set(
          (brL[0] + brR[0]) * 0.5,
          backRailY + ((brL[1] + brR[1]) * 0.5 - railLocalY),
          (brL[2] + brR[2]) * 0.5,
        );
        bRail.rotation.y = -Math.atan2(brR[2] - brL[2], brR[0] - brL[0]);
        bRail.castShadow = true;
        bRail.receiveShadow = true;
        f1OpenGroup.add(bRail);

        const slatStartX = -W * 0.5 + inC + 0.1;
        const slatEndX = W * 0.5 - inC - 0.1;
        const slatSpanX = slatEndX - slatStartX;
        const slatCount = clamp(Math.round(slatSpanX / 0.165), 4, 18);
        const botNy = clamp(backCurbH / mainWallH, 0.02, 0.4);
        const botLocalY = -mainWallH * 0.5 + botNy * mainWallH;
        const slatBotY = baseTopY + backCurbH - 0.015;
        const slatTopY = backRailY - 0.015;
        const slatH = Math.max(0.22, slatTopY - slatBotY);

        for (let si = 0; si < slatCount; si++) {
          const frac = slatCount > 1 ? si / (slatCount - 1) : 0.5;
          const rx = slatStartX + frac * slatSpanX;
          const pSBot = f1Transform(rx, botLocalY, backZ, botNy);
          const pSTop = f1Transform(rx, railLocalY, backZ, railNy);
          const slG = new THREE.BoxGeometry(0.068, slatH, 0.044).toNonIndexed();
          slG.computeVertexNormals();
          bakeColor(
            slG,
            si % 2 === 0 ? p.colorWall : p.colorTimber,
            (si % 3 - 1) * 0.025 + 0.02,
            clay,
            0.025,
          );
          const slMesh = new THREE.Mesh(slG, wallMat.clone());
          slMesh.name = 'Barn_Slat';
          slMesh.userData.meshRole = 'timber';
          slMesh.position.set(
            (pSBot[0] + pSTop[0]) * 0.5,
            (slatBotY + slatTopY) * 0.5 + ((pSBot[1] - botLocalY + pSTop[1] - railLocalY) * 0.5),
            (pSBot[2] + pSTop[2]) * 0.5,
          );
          slMesh.rotation.z = -Math.atan2(pSTop[0] - pSBot[0], slatH);
          slMesh.rotation.x = Math.atan2(pSTop[2] - pSBot[2], slatH);
          slMesh.castShadow = true;
          slMesh.receiveShadow = true;
          f1OpenGroup.add(slMesh);
        }
      }
    }

    // 8. Horizontal Timber Cow Rails between posts (half_open & open_posts)
    const railCount = clamp(Math.round(p.openWallRails ?? 2), 0, 3);
    if (!isSemiOpen && railCount > 0) {
      const railStartY = hasKneeWall ? baseTopY + kneeH + 0.06 : baseTopY + 0.24;
      const railEndY = f1TopY - 0.19;
      const railSpans: [number, number, number, number][] = [];

      // Front left & front right flanking bays (skip open center entrance!)
      if (hasInnerEntryPosts) {
        railSpans.push([-W * 0.5 + inC, D * 0.5 - inC, -entryHalfW, D * 0.5 - inEdge]);
        railSpans.push([entryHalfW, D * 0.5 - inEdge, W * 0.5 - inC, D * 0.5 - inC]);
      }
      // Left & Right edge bays
      if (D > 2.15) {
        railSpans.push([-W * 0.5 + inC, -D * 0.5 + inC, -W * 0.5 + inEdge, 0]);
        railSpans.push([-W * 0.5 + inEdge, 0, -W * 0.5 + inC, D * 0.5 - inC]);
        railSpans.push([W * 0.5 - inC, -D * 0.5 + inC, W * 0.5 - inEdge, 0]);
        railSpans.push([W * 0.5 - inEdge, 0, W * 0.5 - inC, D * 0.5 - inC]);
      } else {
        railSpans.push([-W * 0.5 + inC, -D * 0.5 + inC, -W * 0.5 + inC, D * 0.5 - inC]);
        railSpans.push([W * 0.5 - inC, -D * 0.5 + inC, W * 0.5 - inC, D * 0.5 - inC]);
      }
      // Back edge bays
      if (W > 2.15) {
        railSpans.push([-W * 0.5 + inC, -D * 0.5 + inC, 0, -D * 0.5 + inEdge]);
        railSpans.push([0, -D * 0.5 + inEdge, W * 0.5 - inC, -D * 0.5 + inC]);
      } else {
        railSpans.push([-W * 0.5 + inC, -D * 0.5 + inC, W * 0.5 - inC, -D * 0.5 + inC]);
      }

      if (railEndY - railStartY > 0.14) {
        for (let ri = 0; ri < railCount; ri++) {
          const frac = (ri + 1) / (railCount + 1);
          const railY = railStartY + (railEndY - railStartY) * frac;
          const rNy = clamp((railY - baseTopY) / mainWallH, 0.05, 0.92);
          const rLocalY = -mainWallH * 0.5 + rNy * mainWallH;

          railSpans.forEach(([ax, az, bx, bz], si) => {
            const pa = f1Transform(ax, rLocalY, az, rNy);
            const pb = f1Transform(bx, rLocalY, bz, rNy);
            const len = Math.hypot(pb[0] - pa[0], pb[2] - pa[2]);
            if (len < 0.22) return;
            let rg: THREE.BufferGeometry = new THREE.BoxGeometry(len, 0.072, 0.052, 2, 1, 1);
            rg = deformOrganic(rg, {
              width: len,
              height: 0.072,
              depth: 0.052,
              wobble: 0.009,
              seed: seed + 220 + ri * 19 + si,
            });
            bakeColor(rg, p.colorTimber, 0.03 + (ri % 2) * 0.025, clay, 0.02);
            const rm = new THREE.Mesh(rg, wallMat.clone());
            rm.name = 'Barn_Rail';
            rm.userData.meshRole = 'timber';
            rm.position.set(
              (pa[0] + pb[0]) * 0.5,
              railY + ((pa[1] + pb[1]) * 0.5 - rLocalY),
              (pa[2] + pb[2]) * 0.5,
            );
            rm.rotation.y = -Math.atan2(pb[2] - pa[2], pb[0] - pa[0]);
            rm.castShadow = true;
            rm.receiveShadow = true;
            f1OpenGroup.add(rm);
          });
        }
      }
    }

    // 9. Interior Wooden Feeding Trough + Golden Hay Mound
    if (p.feedTroughEnabled !== false && W > 1.2 && D > 1.1) {
      const troughSideSign = p.wingEnabled && p.wingSide === 'right' ? -1 : 1;
      const troughX = troughSideSign * Math.max(0.28, W * 0.5 - 0.36);
      const troughZ = -D * 0.05;
      const troughLen = clamp(D * 0.46, 0.64, 1.34);
      const troughY =
        baseTopY + (hasKneeWall && !isSemiOpen ? clamp(kneeH + 0.05, 0.3, 0.5) : 0.38);

      const troughBoxG = new THREE.BoxGeometry(0.32, 0.16, troughLen, 1, 1, 2);
      const tp = troughBoxG.attributes.position;
      for (let i = 0; i < tp.count; i++) {
        const vx = tp.getX(i);
        const vy = tp.getY(i);
        if (vy < 0) tp.setX(i, vx * 0.62);
      }
      tp.needsUpdate = true;
      const troughGeom = troughBoxG.toNonIndexed();
      troughGeom.computeVertexNormals();
      bakeColor(troughGeom, p.colorTimber, 0.02, clay, 0.03);
      const troughMesh = new THREE.Mesh(troughGeom, wallMat.clone());
      troughMesh.name = 'Barn_Trough';
      troughMesh.userData.meshRole = 'timber';
      troughMesh.position.set(troughX, troughY, troughZ);
      troughMesh.castShadow = true;
      troughMesh.receiveShadow = true;
      f1OpenGroup.add(troughMesh);

      [-troughLen * 0.36, troughLen * 0.36].forEach((lz) => {
        const legH = Math.max(0.14, troughY - baseTopY - 0.03);
        const legG = new THREE.BoxGeometry(0.24, legH, 0.075).toNonIndexed();
        legG.computeVertexNormals();
        bakeColor(legG, p.colorTimber, -0.04, clay, 0.02);
        const leg = new THREE.Mesh(legG, wallMat.clone());
        leg.name = 'Barn_TroughLeg';
        leg.userData.meshRole = 'timber';
        leg.position.set(troughX, baseTopY + 0.05 + legH * 0.5, troughZ + lz);
        leg.castShadow = true;
        f1OpenGroup.add(leg);
      });

      const hayRaw = new THREE.BoxGeometry(0.25, 0.14, troughLen * 0.88, 2, 1, 3);
      const hp = hayRaw.attributes.position;
      for (let i = 0; i < hp.count; i++) {
        const vx = hp.getX(i);
        const vy = hp.getY(i);
        const vz = hp.getZ(i);
        if (vy > 0) {
          const mound = 0.05 * Math.cos((vx / 0.14) * 1.1) * Math.cos((vz / (troughLen * 0.5)) * 1.2);
          hp.setXYZ(i, vx * 0.86, vy + mound + (Math.sin(vz * 9 + vx * 11) * 0.015), vz * 0.94);
        }
      }
      hp.needsUpdate = true;
      const hayGeom = hayRaw.toNonIndexed();
      hayGeom.computeVertexNormals();
      bakeColor(hayGeom, '#dfae4f', 0.04, clay, 0.04);
      const hayMesh = new THREE.Mesh(hayGeom, wallMat.clone());
      hayMesh.name = 'Barn_Hay';
      hayMesh.userData.meshRole = 'accent';
      hayMesh.position.set(troughX, troughY + 0.085, troughZ);
      hayMesh.castShadow = true;
      hayMesh.receiveShadow = true;
      f1OpenGroup.add(hayMesh);
    }

    root.add(f1OpenGroup);
  }
  const f1TopW = W * f1FlareScale;
  const f1TopD = D * f1FlareScale;
  const f1MinX = f1TopX - f1TopW * 0.5;
  const f1MaxX = f1TopX + f1TopW * 0.5;
  const f1MinZ = f1TopZ - f1TopD * 0.5;
  const f1MaxZ = f1TopZ + f1TopD * 0.5;

  const f2Flare = p.flare * 1.18;
  const f2BotScale = Math.max(0.5, 1 - 0.253 * f2Flare);
  const f2BotW = f1TopW * uWidthRaw;
  const f2BotD = f1TopD * uScaleD;
  const uW = f2BotW / f2BotScale;
  const uD = f2BotD / f2BotScale;
  const maxShiftZ = Math.max(0, (f1TopD - f2BotD) * 0.5);
  const autoBackShiftZ =
    hasFloor2 &&
    !unifiedFlush &&
    g1 &&
    !p.terraceEnabled &&
    Math.abs(rawOffZ) < 0.005 &&
    uScaleD < 0.99 &&
    uWidthRaw <= 1.02
      ? -maxShiftZ
      : 0;
  const uOffX = hasFloor2 && !unifiedFlush ? rawOffX : 0;
  const uOffZ = hasFloor2 && !unifiedFlush ? (autoBackShiftZ !== 0 ? autoBackShiftZ : rawOffZ) : 0;

  const raycaster = new THREE.Raycaster();
  function probeWallSurface(
    mesh: THREE.Mesh,
    face: WallFace,
    posX: number,
    posY: number,
    posZ: number,
    fpW: number,
    fpH: number,
  ) {
    mesh.updateMatrixWorld(true);
    let nx = 0,
      nz = 0,
      tx = 0,
      tz = 0,
      ry = 0;
    if (face === 'front') {
      nx = 0;
      nz = 1;
      tx = 1;
      tz = 0;
      ry = 0;
    } else if (face === 'back') {
      nx = 0;
      nz = -1;
      tx = -1;
      tz = 0;
      ry = Math.PI;
    } else if (face === 'right') {
      nx = 1;
      nz = 0;
      tx = 0;
      tz = -1;
      ry = Math.PI * 0.5;
    } else {
      nx = -1;
      nz = 0;
      tx = 0;
      tz = 1;
      ry = -Math.PI * 0.5;
    }

    const dir = new THREE.Vector3(-nx, 0, -nz);
    const hw = Math.max(0.05, fpW * 0.4);
    const hh = Math.max(0.05, fpH * 0.4);
    const offsets: [number, number][] = [
      [0, 0],
      [-hw, hh],
      [hw, hh],
      [-hw, -hh],
      [hw, -hh],
    ];

    let maxDot = -Infinity;
    let topSum = 0,
      topCnt = 0;
    let botSum = 0,
      botCnt = 0;
    let hitCount = 0;

    for (let i = 0; i < offsets.length; i++) {
      const du = offsets[i][0],
        dv = offsets[i][1];
      const ox = posX + tx * du + nx * 6.0;
      const oy = posY + dv;
      const oz = posZ + tz * du + nz * 6.0;
      raycaster.set(new THREE.Vector3(ox, oy, oz), dir);
      const hits = raycaster.intersectObject(mesh, false);
      if (hits.length > 0) {
        hitCount++;
        const pt = hits[0].point;
        const dOut = pt.x * nx + pt.z * nz;
        if (dOut > maxDot) maxDot = dOut;
        if (dv > 0) {
          topSum += dOut;
          topCnt++;
        }
        if (dv < 0) {
          botSum += dOut;
          botCnt++;
        }
      }
    }

    if (maxDot === -Infinity) {
      return { x: posX, y: posY, z: posZ, ry, tiltX: 0, hit: false };
    }

    let tiltX = 0;
    if (topCnt > 0 && botCnt > 0) {
      tiltX = clamp(Math.atan2(topSum / topCnt - botSum / botCnt, hh * 2), -0.35, 0.35);
    }

    const ok = hitCount >= 3;
    if (face === 'front') return { x: posX, y: posY, z: maxDot, ry, tiltX, hit: ok };
    if (face === 'back') return { x: posX, y: posY, z: -maxDot, ry, tiltX, hit: ok };
    if (face === 'right') return { x: maxDot, y: posY, z: posZ, ry, tiltX, hit: ok };
    return { x: -maxDot, y: posY, z: posZ, ry, tiltX, hit: ok };
  }

  let f2MeshRef: THREE.Mesh | null = null;
  let f2BaseYVal = f1TopY - 0.12;
  const f1CenterX = 0;
  const f1CenterZ = 0;
  let frontGableCenterX: number | null = null;
  let frontGableWidth = 0;
  let frontGablePeakY = 0;
  let hostRoofGroup: THREE.Group | null = null;
  let roofEaveY = f1TopY - 0.05;

  const terraceClearance: Record<WallFace, number> = {
    front: 0,
    back: 0,
    left: 0,
    right: 0,
  };

  if (hasFloor2 && !unifiedFlush) {
    const f2Cx = f1TopX + uOffX;
    const f2Cz = f1TopZ + uOffZ;
    const f2MinX = f2Cx - f2BotW * 0.5;
    const f2MaxX = f2Cx + f2BotW * 0.5;
    const f2MinZ = f2Cz - f2BotD * 0.5;
    const f2MaxZ = f2Cz + f2BotD * 0.5;

    const gapLeft = Math.max(0, f2MinX - f1MinX);
    const gapRight = Math.max(0, f1MaxX - f2MaxX);
    const gapBack = Math.max(0, f2MinZ - f1MinZ);
    const gapFront = Math.max(0, f1MaxZ - f2MaxZ);

    const frontTerrace = gapFront >= 0.2 && (p.terraceEnabled || !g1);
    const backTerrace = gapBack >= 0.2;
    const leftTerrace = gapLeft >= 0.2;
    const rightTerrace = gapRight >= 0.2;
    const hasAnyTerrace = frontTerrace || backTerrace || leftTerrace || rightTerrace;

    if (frontTerrace) terraceClearance.front = gapFront;
    if (backTerrace) terraceClearance.back = gapBack;
    if (leftTerrace) terraceClearance.left = gapLeft;
    if (rightTerrace) terraceClearance.right = gapRight;

    if (g1 && !p.terraceEnabled && gapFront > 0.06) {
      const fgMinX = f1MinX - p.roofOverhang * 0.65;
      const fgMaxX = f1MaxX + p.roofOverhang * 0.65;
      const fgBackZ = Math.max(f2MinZ + 0.2, f2MaxZ - 0.16);
      const fgFrontZ = f1MaxZ + p.roofOverhang * 0.68;
      const fgW = Math.max(0.9, fgMaxX - fgMinX);
      const fgD = Math.max(0.65, fgFrontZ - fgBackZ);
      const fgCx = (fgMinX + fgMaxX) * 0.5;
      const fgCz = (fgBackZ + fgFrontZ) * 0.5;
      const fgPitch = Math.min(p.roofPitch * 0.48, uH * 0.34);

      const frontGable = createPitchedRoof({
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
        colorWall: p.colorWall,
        clayMode: clay,
        tileStyle,
        trimThick: trimThick * 0.65,
      });
      frontGable.position.set(fgCx, f1TopY - 0.04, fgCz);
      root.add(frontGable);
      frontGableCenterX = fgCx;
      frontGableWidth = fgW;
      frontGablePeakY = f1TopY - 0.04 + fgPitch;
    }

    const f2TopScale = 1 + 0.897 * f2Flare;
    const f2FlushToRoof = !g2;
    const topRoofW = uW * f2TopScale + p.roofOverhang * 2;
    const topRoofD = uD * f2TopScale + p.roofOverhang * 2;
    const f2WallOpts: DeformOpts = {
      width: uW,
      height: uH,
      depth: uD,
      flare: f2Flare,
      bulge: p.bulge * 0.9,
      leanX: p.leanX * 1.1,
      leanZ: p.leanZ * 1.1,
      wobble: p.wobble * 1.05,
      seed: seed + 123,
      cornerRoundness: cornerRound * 0.9,
      ridgeAxis,
      gablePeakPitch: f2FlushToRoof ? p.roofPitch : 0,
      gableRoofHalfW: (ridgeAxis === 'x' ? topRoofD : topRoofW) * 0.5,
      gableRoofDepth: ridgeAxis === 'x' ? topRoofW : topRoofD,
      gableSag: p.roofSag,
    };

    // Condition 2: Contour-Following Flat-Roof Balcony Terrace + Low Parapet Wall (no shingles)
    if (hasAnyTerrace) {
      const deckG = buildContourBand(f1WallOpts, [
        { ny: 0.955, yRelCenter: -0.042, outOffset: 0.026 },
        { ny: 1.0, yRelCenter: 0.036, outOffset: 0.042 },
      ]);
      bakeColor(deckG, p.colorStone, 0.12, clay, 0.02);
      const deckMesh = new THREE.Mesh(deckG, wallMat.clone());
      deckMesh.name = 'Roof_TerraceDeck';
      deckMesh.userData.meshRole = 'trim';
      deckMesh.position.set(0, f1TopY - 0.002, 0);
      deckMesh.castShadow = true;
      deckMesh.receiveShadow = true;
      root.add(deckMesh);

      const pThick = 0.105;
      const pHeight = 0.34;
      const pBaseY = f1TopY + 0.025;

      // Sample Wall_Floor1's actual top rim contour (world XZ + vertical dy relative to f1TopY)
      const f1Transform = createWallTransform({ ...f1WallOpts, gablePeakPitch: 0 });
      const f1RawRing = buildWallPerimeterRing(W * 0.5, D * 0.5, cornerRound, ridgeAxis, 0);
      const f1RawTopPts: [number, number, number][] = f1RawRing.map(([rx, rz]) => {
        const pt = f1Transform(rx, mainWallH * 0.5, rz, 1.0);
        return [pt[0], pt[1] - mainWallH * 0.5, pt[2]];
      });

      const subSteps = cornerRound <= 0.02 ? 16 : 6;
      const denseTopPts: [number, number, number][] = [];
      for (let k = 0; k < f1RawTopPts.length; k++) {
        const a = f1RawTopPts[k];
        const b = f1RawTopPts[(k + 1) % f1RawTopPts.length];
        for (let s = 0; s < subSteps; s++) {
          const t = s / subSteps;
          denseTopPts.push([
            a[0] + (b[0] - a[0]) * t,
            a[1] + (b[1] - a[1]) * t,
            a[2] + (b[2] - a[2]) * t,
          ]);
        }
      }

      // Build Wall_Floor2 base polygon in world XZ to trim away parapet wherever Lt.2 sits
      const f2Transform = createWallTransform({ ...f2WallOpts, gablePeakPitch: 0 });
      const f2RawRing = buildWallPerimeterRing(
        uW * 0.5,
        uD * 0.5,
        cornerRound * 0.9,
        ridgeAxis,
        0,
      );
      const f2BasePolyXZ: [number, number][] = f2RawRing.map(([rx, rz]) => {
        const pt = f2Transform(rx, -uH * 0.5, rz, 0);
        return [f2Cx + pt[0], f2Cz + pt[2]];
      });

      const f2Pad = floorTrim ? 0.055 : 0.025;
      const segExposed: boolean[] = [];
      for (let i = 0; i < denseTopPts.length; i++) {
        const a = denseTopPts[i];
        const b = denseTopPts[(i + 1) % denseTopPts.length];
        const mx = (a[0] + b[0]) * 0.5;
        const mz = (a[2] + b[2]) * 0.5;
        const distF2 = distToPolygonXZ(mx, mz, f2BasePolyXZ);
        const coveredFrontGable =
          !frontTerrace && gapFront > 0.06 && g1 && !p.terraceEnabled && mz >= f2MaxZ - 0.04;
        const coveredSliver =
          (!frontTerrace && mz >= f2MaxZ - 0.05 && mx >= f2MinX - 0.08 && mx <= f2MaxX + 0.08) ||
          (!backTerrace && mz <= f2MinZ + 0.05 && mx >= f2MinX - 0.08 && mx <= f2MaxX + 0.08) ||
          (!leftTerrace && mx <= f2MinX + 0.05 && mz >= f2MinZ - 0.08 && mz <= f2MaxZ + 0.08) ||
          (!rightTerrace && mx >= f2MaxX - 0.05 && mz >= f2MinZ - 0.08 && mz <= f2MaxZ + 0.08);
        segExposed.push(distF2 > f2Pad && !coveredFrontGable && !coveredSliver);
      }

      const allExposed = segExposed.length > 0 && segExposed.every(Boolean);
      if (allExposed) {
        const norms = computeRingOutwardNormals(
          denseTopPts.map((pt) => [pt[0], pt[2]]),
          true,
        );
        const pg = buildContourRibbonMesh(
          denseTopPts,
          norms,
          true,
          0.034,
          0.034 - pThick,
          0,
          pHeight,
        );
        bakeColor(pg, p.colorWall, -0.025, clay, 0.02);
        const pm = new THREE.Mesh(pg, wallMat.clone());
        pm.name = 'Roof_TerraceParapet';
        pm.userData.meshRole = 'wall';
        pm.position.set(0, pBaseY, 0);
        pm.castShadow = true;
        pm.receiveShadow = true;
        root.add(pm);

        const cg = buildContourRibbonMesh(
          denseTopPts,
          norms,
          true,
          0.05,
          0.018 - pThick,
          pHeight - 0.004,
          pHeight + 0.05,
        );
        bakeColor(cg, p.colorStone, 0.05, clay, 0.02);
        const cm = new THREE.Mesh(cg, wallMat.clone());
        cm.name = 'Roof_TerraceCap';
        cm.userData.meshRole = 'trim';
        cm.position.set(0, pBaseY, 0);
        cm.castShadow = true;
        cm.receiveShadow = true;
        root.add(cm);
      } else {
        const totalSegs = segExposed.length;
        const firstFalse = segExposed.indexOf(false);
        if (firstFalse >= 0) {
          const chains: number[][] = [];
          let curr: number[] | null = null;
          for (let step = 0; step < totalSegs; step++) {
            const idx = (firstFalse + 1 + step) % totalSegs;
            if (segExposed[idx]) {
              if (!curr) {
                curr = [idx, (idx + 1) % totalSegs];
              } else {
                curr.push((idx + 1) % totalSegs);
              }
            } else if (curr) {
              chains.push(curr);
              curr = null;
            }
          }
          if (curr) chains.push(curr);

          chains.forEach((chainIdx) => {
            if (chainIdx.length < 2) return;
            const chainPts = chainIdx.map((ci) => denseTopPts[ci]);
            let arcLen = 0;
            for (let i = 0; i < chainPts.length - 1; i++) {
              arcLen += Math.hypot(
                chainPts[i + 1][0] - chainPts[i][0],
                chainPts[i + 1][2] - chainPts[i][2],
              );
            }
            if (arcLen < 0.18) return;

            const norms = computeRingOutwardNormals(
              chainPts.map((pt) => [pt[0], pt[2]]),
              false,
            );
            const pg = buildContourRibbonMesh(
              chainPts,
              norms,
              false,
              0.034,
              0.034 - pThick,
              0,
              pHeight,
            );
            bakeColor(pg, p.colorWall, -0.025, clay, 0.02);
            const pm = new THREE.Mesh(pg, wallMat.clone());
            pm.name = 'Roof_TerraceParapet';
            pm.userData.meshRole = 'wall';
            pm.position.set(0, pBaseY, 0);
            pm.castShadow = true;
            pm.receiveShadow = true;
            root.add(pm);

            const cg = buildContourRibbonMesh(
              chainPts,
              norms,
              false,
              0.05,
              0.018 - pThick,
              pHeight - 0.004,
              pHeight + 0.05,
            );
            bakeColor(cg, p.colorStone, 0.05, clay, 0.02);
            const cm = new THREE.Mesh(cg, wallMat.clone());
            cm.name = 'Roof_TerraceCap';
            cm.userData.meshRole = 'trim';
            cm.position.set(0, pBaseY, 0);
            cm.castShadow = true;
            cm.receiveShadow = true;
            root.add(cm);
          });
        }
      }
    }

    const f2G = buildStylizedWall(f2WallOpts);
    bakeColor(f2G, p.colorWall, 0.015, clay, 0.025);
    const f2Mesh = new THREE.Mesh(f2G, wallMat.clone());
    f2Mesh.name = 'Wall_Floor2';
    f2Mesh.userData.meshRole = 'wall';
    f2Mesh.userData.isWall = true;
    f2Mesh.userData.cullBottom = true;
    f2BaseYVal = f1TopY - 0.06;
    f2Mesh.position.set(f2Cx, f2BaseYVal + uH * 0.5, f2Cz);
    f2Mesh.castShadow = true;
    f2Mesh.receiveShadow = true;
    f2Mesh.userData.partId = 'floor-2';
    f2Mesh.userData.partKind = 'floor2' as PartKind;
    f2Mesh.userData.partLabel = 'Lantai 2 (Atas)';
    f2Mesh.userData.wallKey = 'f2' as WallKey;
    f2Mesh.userData.wallMeta = {
      wallKey: 'f2',
      cx: f2Cx,
      cy: f2BaseYVal + uH * 0.5,
      cz: f2Cz,
      spanX: uW,
      spanY: uH,
      spanZ: uD,
      minY: f2BaseYVal + 0.14,
      maxY: f2BaseYVal + uH,
    } satisfies WallMeta;
    root.add(f2Mesh);
    f2MeshRef = f2Mesh;

    // Condition 1: Floor 1 < Floor 2 Overhang Support Posts & Corner Braces (NO floor slab underneath)
    const f2CornerSpecs = [
      { sx: -1, sz: -1, x: f2MinX, z: f2MinZ },
      { sx: 1, sz: -1, x: f2MaxX, z: f2MinZ },
      { sx: -1, sz: 1, x: f2MinX, z: f2MaxZ },
      { sx: 1, sz: 1, x: f2MaxX, z: f2MaxZ },
    ];
    const overhangCorners = f2CornerSpecs
      .map((c) => {
        const dx = c.x < f1MinX ? f1MinX - c.x : c.x > f1MaxX ? c.x - f1MaxX : 0;
        const dz = c.z < f1MinZ ? f1MinZ - c.z : c.z > f1MaxZ ? c.z - f1MaxZ : 0;
        return { ...c, dx, dz };
      })
      .filter((c) => c.dx > 0.14 || c.dz > 0.14);

    if (overhangCorners.length > 0) {
      // Contour-following underside timber soffit so Floor 2 overhang matches rounded/organic walls
      const soffitG = buildContourBand(f2WallOpts, [
        { ny: 0.0, yRelCenter: -0.042, outOffset: 0.036 },
        { ny: clamp(0.06 / uH, 0.01, 0.2), yRelCenter: 0.042, outOffset: 0.046 },
      ]);
      bakeColor(soffitG, p.colorTimber, -0.02, clay, 0.02);
      const soffitMesh = new THREE.Mesh(soffitG, wallMat.clone());
      soffitMesh.name = 'Overhang_Soffit';
      soffitMesh.userData.meshRole = 'trim';
      soffitMesh.position.set(f2Cx, f2BaseYVal + 0.02, f2Cz);
      soffitMesh.castShadow = true;
      soffitMesh.receiveShadow = true;
      root.add(soffitMesh);

      const postTopY = f2BaseYVal + 0.02;
      const postPositions: { sx: number; sz: number; px: number; pz: number }[] = [];
      const cr2 =
        cornerRound * 0.9 > 0.02
          ? cornerRound * 0.9 * Math.min(f2BotW * 0.5, f2BotD * 0.5) * 0.68
          : 0;
      const roundInset = cr2 * 0.293;

      overhangCorners.forEach((oc, idx) => {
        const insetX = oc.dx > 0.14 ? Math.min(0.085 + roundInset, oc.dx * 0.8 + 0.02) : 0.085;
        const insetZ = oc.dz > 0.14 ? Math.min(0.085 + roundInset, oc.dz * 0.8 + 0.02) : 0.085;
        const px = oc.x - oc.sx * insetX;
        const pz = oc.z - oc.sz * insetZ;
        postPositions.push({ sx: oc.sx, sz: oc.sz, px, pz });

        // Stone footing directly on ground y = 0 (NO floor slab)
        let footG: THREE.BufferGeometry = new THREE.BoxGeometry(0.19, 0.09, 0.19, 1, 1, 1);
        footG = deformOrganic(footG, {
          width: 0.19,
          height: 0.09,
          depth: 0.19,
          flare: 0.08,
          wobble: 0.008,
          seed: seed + 145 + idx,
        });
        bakeColor(footG, p.colorStone, 0.02, clay, 0.02);
        const footMesh = new THREE.Mesh(footG, wallMat.clone());
        footMesh.name = 'Overhang_Footing';
        footMesh.userData.meshRole = 'plinth';
        footMesh.userData.cullGround = true;
        footMesh.position.set(px, 0.045, pz);
        footMesh.castShadow = true;
        footMesh.receiveShadow = true;
        root.add(footMesh);

        // Vertical corner support post from ground footing up to Floor 2 corner
        const postH = Math.max(0.4, postTopY - 0.04);
        let postG: THREE.BufferGeometry = new THREE.BoxGeometry(0.115, postH, 0.115, 1, 2, 1);
        postG = deformOrganic(postG, {
          width: 0.115,
          height: postH,
          depth: 0.115,
          flare: -0.03,
          wobble: p.wobble * 0.25,
          seed: seed + 151 + idx,
        });
        bakeColor(postG, p.colorTimber, 0.01, clay, 0.02);
        const postMesh = new THREE.Mesh(postG, wallMat.clone());
        postMesh.name = 'Overhang_Post';
        postMesh.userData.meshRole = 'timber';
        postMesh.position.set(px, 0.04 + postH * 0.5, pz);
        postMesh.castShadow = true;
        postMesh.receiveShadow = true;
        root.add(postMesh);

        // Anchor back to Floor 1 wall with header beam & diagonal corner knee brace (palang sudut kosong)
        const anchorX = clamp(px, f1MinX + 0.04, f1MaxX - 0.04);
        const anchorZ = clamp(pz, f1MinZ + 0.04, f1MaxZ - 0.04);
        const gapToWallX = Math.abs(px - anchorX);
        const gapToWallZ = Math.abs(pz - anchorZ);

        if (gapToWallX > 0.12) {
          const hbLen = gapToWallX + 0.06;
          const hbG = new THREE.BoxGeometry(hbLen, 0.095, 0.095);
          bakeColor(hbG, p.colorTimber, -0.01, clay, 0.02);
          const hb = new THREE.Mesh(hbG, wallMat.clone());
          hb.name = 'Overhang_HeaderBeam';
          hb.userData.meshRole = 'timber';
          hb.position.set((px + anchorX) * 0.5, postTopY - 0.06, pz);
          hb.castShadow = true;
          root.add(hb);

          const span = Math.min(gapToWallX, Math.min(0.68, postH * 0.45));
          const bLen = Math.hypot(span, span);
          const brG = new THREE.BoxGeometry(bLen, 0.08, 0.08);
          bakeColor(brG, p.colorTimber, 0.03, clay, 0.02);
          const br = new THREE.Mesh(brG, wallMat.clone());
          br.name = 'Overhang_Brace';
          br.userData.meshRole = 'timber';
          const dirX = Math.sign(anchorX - px);
          br.position.set(px + dirX * span * 0.5, postTopY - 0.06 - span * 0.5, pz);
          br.rotation.z = dirX * Math.PI * 0.25;
          br.castShadow = true;
          root.add(br);
        }

        if (gapToWallZ > 0.12) {
          const hbLen = gapToWallZ + 0.06;
          const hbG = new THREE.BoxGeometry(0.095, 0.095, hbLen);
          bakeColor(hbG, p.colorTimber, -0.01, clay, 0.02);
          const hb = new THREE.Mesh(hbG, wallMat.clone());
          hb.name = 'Overhang_HeaderBeam';
          hb.userData.meshRole = 'timber';
          hb.position.set(px, postTopY - 0.06, (pz + anchorZ) * 0.5);
          hb.castShadow = true;
          root.add(hb);

          const span = Math.min(gapToWallZ, Math.min(0.68, postH * 0.45));
          const bLen = Math.hypot(span, span);
          const brG = new THREE.BoxGeometry(0.08, 0.08, bLen);
          bakeColor(brG, p.colorTimber, 0.03, clay, 0.02);
          const br = new THREE.Mesh(brG, wallMat.clone());
          br.name = 'Overhang_Brace';
          br.userData.meshRole = 'timber';
          const dirZ = Math.sign(anchorZ - pz);
          br.position.set(px, postTopY - 0.06 - span * 0.5, pz + dirZ * span * 0.5);
          br.rotation.x = -dirZ * Math.PI * 0.25;
          br.castShadow = true;
          root.add(br);
        }
      });

      // Perimeter tie beams between adjacent overhanging corner posts
      for (let i = 0; i < postPositions.length; i++) {
        for (let j = i + 1; j < postPositions.length; j++) {
          const a = postPositions[i];
          const b = postPositions[j];
          if (Math.abs(a.sx - b.sx) + Math.abs(a.sz - b.sz) !== 2) continue;
          const alongX = a.sz === b.sz;
          const len = alongX ? Math.abs(a.px - b.px) : Math.abs(a.pz - b.pz);
          if (len < 0.25) continue;
          const tbG = new THREE.BoxGeometry(
            alongX ? len : 0.09,
            0.095,
            alongX ? 0.09 : len,
          );
          bakeColor(tbG, p.colorTimber, -0.015, clay, 0.02);
          const tb = new THREE.Mesh(tbG, wallMat.clone());
          tb.name = 'Overhang_TieBeam';
          tb.userData.meshRole = 'timber';
          tb.position.set((a.px + b.px) * 0.5, postTopY - 0.06, (a.pz + b.pz) * 0.5);
          tb.castShadow = true;
          root.add(tb);
        }
      }
    }

    if (floorTrim) {
      const bandG = buildContourBand(f2WallOpts, [
        { ny: clamp(0.015 / uH, 0.005, 0.05), yRelCenter: -0.065, outOffset: 0.054 },
        { ny: clamp(0.08 / uH, 0.02, 0.12), yRelCenter: 0.0, outOffset: 0.072 },
        { ny: clamp(0.145 / uH, 0.04, 0.18), yRelCenter: 0.065, outOffset: 0.052 },
      ]);
      bakeColor(bandG, p.colorTimber, 0.02, clay, 0.02);
      const band = new THREE.Mesh(bandG, wallMat.clone());
      band.name = 'Floor_Trim';
      band.userData.meshRole = 'trim';
      band.position.set(f2Cx, f2BaseYVal + 0.08, f2Cz);
      band.castShadow = true;
      band.receiveShadow = true;
      root.add(band);
    }

    const f2TopX = f2Cx + p.leanX * 1.1 * uH * 0.55;
    const f2TopZ = f2Cz + p.leanZ * 1.1 * uH * 0.55;
    const f2TopY = f2BaseYVal + uH;

    const topRoof = createPitchedRoof({
      width: ridgeAxis === 'x' ? topRoofD : topRoofW,
      depth: ridgeAxis === 'x' ? topRoofW : topRoofD,
      pitch: p.roofPitch,
      sag: p.roofSag,
      wobble: p.wobble * 0.9,
      seed: seed + 200,
      shingleRows: p.shingleRows,
      shingleChaos: p.shingleChaos,
      ridgeProtrude: p.ridgeProtrude,
      colorRoof: p.colorRoof,
      colorTimber: p.colorTimber,
      colorWall: p.colorWall,
      clayMode: clay,
      openGableBottom: f2FlushToRoof,
      tileStyle,
      trimThick,
    });
    if (ridgeAxis === 'x') topRoof.rotation.y = Math.PI * 0.5;
    topRoof.position.set(f2TopX, f2TopY - 0.05, f2TopZ);
    root.add(topRoof);
    hostRoofGroup = topRoof;
    roofEaveY = f2TopY - 0.05;
  } else {
    const mainRoof = createPitchedRoof({
      width: ridgeAxis === 'x' ? mainRoofD : mainRoofW,
      depth: ridgeAxis === 'x' ? mainRoofW : mainRoofD,
      pitch: p.roofPitch,
      sag: p.roofSag,
      wobble: p.wobble * 0.9,
      seed: seed + 200,
      shingleRows: p.shingleRows,
      shingleChaos: p.shingleChaos,
      ridgeProtrude: p.ridgeProtrude,
      colorRoof: p.colorRoof,
      colorTimber: p.colorTimber,
      colorWall: p.colorWall,
      clayMode: clay,
      openGableBottom: isOpenWall ? true : mainWallFlushToRoof,
      openTruss: isOpenWall,
      trussInsetZ: p.roofOverhang,
      trussHalfSpan: (ridgeAxis === 'x' ? D : W) * f1FlareScale * 0.5 - 0.04,
      tileStyle,
      trimThick,
    });
    if (ridgeAxis === 'x') mainRoof.rotation.y = Math.PI * 0.5;
    mainRoof.position.set(f1TopX, f1TopY - 0.05, f1TopZ);
    root.add(mainRoof);
    hostRoofGroup = mainRoof;
    roofEaveY = f1TopY - 0.05;
  }

  // Optional Roof Dormer (when dormerEnabled and slope faces front or side)
  if (p.dormerEnabled && (ridgeAxis === 'z' || hasFloor2)) {
    const dormW = 0.68;
    const dormD = 0.65;
    const dormH = 0.52;
    const dormPitch = 0.36;
    const dormGroup = new THREE.Group();
    const dormWallG = buildStylizedWall({
      width: dormW,
      height: dormH,
      depth: dormD,
      cornerRoundness: cornerRound * 0.6,
      ridgeAxis: 'z',
      gablePeakPitch: dormPitch,
      gableRoofHalfW: (dormW + 0.22) * 0.5,
      gableRoofDepth: dormD + 0.2,
      seed: seed + 277,
    });
    bakeColor(dormWallG, p.colorWall, 0.02, clay, 0.02);
    const dormWall = new THREE.Mesh(dormWallG, wallMat);
    dormWall.name = 'Roof_DormerWall';
    dormWall.userData.meshRole = 'wall';
    dormWall.castShadow = true;
    dormGroup.add(dormWall);

    const dormRoof = createPitchedRoof({
      width: dormW + 0.24,
      depth: dormD + 0.24,
      pitch: dormPitch,
      sag: p.roofSag * 0.25,
      wobble: p.wobble * 0.4,
      seed: seed + 281,
      shingleRows: Math.max(2, Math.round(p.shingleRows * 0.45)),
      shingleChaos: p.shingleChaos * 0.6,
      ridgeProtrude: 0.08,
      backRidgeProtrude: 0,
      hideBackCap: true,
      colorRoof: p.colorRoof,
      colorTimber: p.colorTimber,
      colorWall: p.colorWall,
      clayMode: clay,
      openGableBottom: true,
      tileStyle,
      trimThick: trimThick * 0.55,
    });
    dormRoof.position.set(0, dormH * 0.5 - 0.04, 0.04);
    dormGroup.add(dormRoof);

    const dormWin = createWindow({
      width: 0.36,
      height: 0.38,
      skew: 0,
      verticalBar: true,
      colorTimber: p.colorTimber,
      colorWindow: p.colorWindow,
      colorAccent: p.colorAccent,
      clayMode: clay,
      seed: seed + 289,
      variant: cornerRound > 0.35 ? 'clay_arch' : 'classic',
    });
    dormWin.position.set(0, 0.04, dormD * 0.5 + 0.01);
    dormGroup.add(dormWin);

    if (ridgeAxis === 'x') {
      dormGroup.position.set(
        hasFloor2 ? f1TopX + uOffX : f1TopX,
        roofEaveY + p.roofPitch * 0.42,
        (hasFloor2 ? uD : D) * 0.26,
      );
    } else {
      dormGroup.rotation.y = Math.PI * 0.5;
      dormGroup.position.set(
        (hasFloor2 ? uW : W) * 0.26,
        roofEaveY + p.roofPitch * 0.42,
        hasFloor2 ? f1TopZ + uOffZ : f1TopZ,
      );
    }
    root.add(dormGroup);
  }

  const wingDir = p.wingSide === 'left' ? -1 : 1;
  let wingCenterX = 0;
  let wingCenterZ = 0;
  const ww = clamp(Number(p.wingWidth) || 1.25, 0.75, 2.5);
  const wd = clamp(Number(p.wingDepth) || 1.45, 0.85, 2.8);
  const wh = clamp(Number(p.wingHeight) || 1.38, 0.9, H1 * 0.95);
  let wMeshRef: THREE.Mesh | null = null;

  if (p.wingEnabled) {
    wingCenterX = wingDir * (W * 0.5 + ww * 0.42);
    wingCenterZ = ridgeAxis === 'x' ? 0.02 : D * 0.14;
    const wingGroup = new THREE.Group();
    wingGroup.userData.partId = 'wing';
    wingGroup.userData.partKind = 'wing' as PartKind;
    wingGroup.userData.partLabel = 'Bangunan Sayap Kecil';
    wingGroup.userData.outAxis = 'none';

    const wingPitched = p.wingRoofType === 'pitched';
    const wingPitch = wingPitched ? Math.min(0.46, wh * 0.42) : 0;
    const wingRoofW = ww * 1.18 + p.roofOverhang * 0.6;
    const wingRoofD = wd * 1.15 + p.roofOverhang * 0.7;

    const wG = buildStylizedWall({
      width: ww,
      height: wh,
      depth: wd,
      flare: p.flare * 0.85,
      bulge: p.bulge * 0.75,
      leanX: p.leanX * 0.4,
      leanZ: p.leanZ * 0.4,
      wobble: p.wobble * 0.85,
      seed: seed + 333,
      cornerRoundness: cornerRound * 0.85,
      ridgeAxis: 'z',
      gablePeakPitch: wingPitch,
      gableRoofHalfW: wingRoofW * 0.5,
      gableRoofDepth: wingRoofD,
      gableSag: p.roofSag * 0.45,
    });
    bakeColor(wG, p.colorWall, -0.02, clay, 0.025);
    const wMesh = new THREE.Mesh(wG, wallMat.clone());
    wMesh.name = 'Wall_Wing';
    wMesh.userData.meshRole = 'wall';
    wMesh.userData.isWall = true;
    wMesh.userData.cullBottom = true;
    wMesh.position.set(wingCenterX, baseTopY + wh * 0.5, wingCenterZ);
    wMesh.castShadow = true;
    wMesh.receiveShadow = true;
    wMesh.userData.wallKey = 'wing' as WallKey;
    wMesh.userData.wallMeta = {
      wallKey: 'wing',
      cx: wingCenterX,
      cy: baseTopY + wh * 0.5,
      cz: wingCenterZ,
      spanX: ww,
      spanY: wh,
      spanZ: wd,
      minY: baseTopY,
      maxY: baseTopY + wh,
    } satisfies WallMeta;
    wingGroup.add(wMesh);
    wMeshRef = wMesh;

    if (wingPitched) {
      const wingRoof = createPitchedRoof({
        width: wingRoofW,
        depth: wingRoofD,
        pitch: wingPitch,
        sag: p.roofSag * 0.45,
        wobble: p.wobble * 0.65,
        seed: seed + 355,
        shingleRows: Math.max(2, Math.round(p.shingleRows * 0.55)),
        shingleChaos: p.shingleChaos,
        ridgeProtrude: Math.min(p.ridgeProtrude * 0.45, 0.1),
        colorRoof: p.colorRoof,
        colorTimber: p.colorTimber,
        colorWall: p.colorWall,
        clayMode: clay,
        openGableBottom: true,
        tileStyle,
        trimThick: trimThick * 0.65,
      });
      wingRoof.position.set(wingCenterX, baseTopY + wh - 0.04, wingCenterZ);
      wingGroup.add(wingRoof);
    } else {
      const shed = createShedRoof({
        width: ww * 1.18 + p.roofOverhang * 0.7,
        depth: wd * 1.15 + p.roofOverhang * 0.8,
        drop: 0.36,
        sag: p.roofSag * 0.5,
        seed: seed + 355,
        shingleChaos: p.shingleChaos,
        slopeDir: wingDir,
        colorRoof: p.colorRoof,
        clayMode: clay,
        tileStyle,
      });
      shed.position.set(wingCenterX + wingDir * 0.08, baseTopY + wh + 0.08, wingCenterZ);
      wingGroup.add(shed);
    }
    root.add(wingGroup);
  }

  // Optional Front Entrance Porch (Serambi Pintu)
  let porchMeshRef: THREE.Mesh | null = null;
  let porchCenterX = 0;
  let porchCenterZ = D * 0.5 + porchD * 0.34;
  if (p.porchEnabled) {
    porchCenterX =
      p.porchSide === 'left'
        ? -W * 0.24
        : p.porchSide === 'right'
          ? W * 0.24
          : 0;
    porchCenterZ = D * 0.5 + porchD * 0.32;
    const porchGroup = new THREE.Group();
    porchGroup.userData.partId = 'porch';
    porchGroup.userData.partKind = 'porch' as PartKind;
    porchGroup.userData.partLabel = 'Serambi Pintu';
    porchGroup.userData.outAxis = 'none';

    const porchPitch = Math.min(0.55, Math.max(0.32, p.roofPitch * 0.4));
    const porchRoofW = porchW * 1.14 + p.roofOverhang * 0.7;
    const porchRoofD = porchD * 1.14 + p.roofOverhang * 0.75;

    const pG = buildStylizedWall({
      width: porchW,
      height: porchH,
      depth: porchD,
      flare: p.flare * 0.55,
      bulge: p.bulge * 0.75,
      leanX: p.leanX * 0.3,
      leanZ: p.leanZ * 0.3,
      wobble: p.wobble * 0.7,
      seed: seed + 377,
      cornerRoundness: cornerRound * 0.9,
      ridgeAxis: 'z',
      gablePeakPitch: porchPitch,
      gableRoofHalfW: porchRoofW * 0.5,
      gableRoofDepth: porchRoofD,
      gableSag: p.roofSag * 0.35,
    });
    bakeColor(pG, p.colorWall, 0.01, clay, 0.025);
    const pMesh = new THREE.Mesh(pG, wallMat.clone());
    pMesh.name = 'Wall_Porch';
    pMesh.userData.meshRole = 'wall';
    pMesh.userData.isWall = true;
    pMesh.userData.cullBottom = true;
    pMesh.position.set(porchCenterX, baseTopY + porchH * 0.5, porchCenterZ);
    pMesh.castShadow = true;
    pMesh.receiveShadow = true;
    pMesh.userData.wallKey = 'porch' as WallKey;
    pMesh.userData.wallMeta = {
      wallKey: 'porch',
      cx: porchCenterX,
      cy: baseTopY + porchH * 0.5,
      cz: porchCenterZ,
      spanX: porchW,
      spanY: porchH,
      spanZ: porchD,
      minY: baseTopY,
      maxY: baseTopY + porchH,
    } satisfies WallMeta;
    porchGroup.add(pMesh);
    porchMeshRef = pMesh;

    const porchRoof = createPitchedRoof({
      width: porchRoofW,
      depth: porchRoofD,
      pitch: porchPitch,
      sag: p.roofSag * 0.35,
      wobble: p.wobble * 0.55,
      seed: seed + 389,
      shingleRows: Math.max(2, Math.round(p.shingleRows * 0.55)),
      shingleChaos: p.shingleChaos,
      ridgeProtrude: Math.min(p.ridgeProtrude * 0.4, 0.1),
      backRidgeProtrude: 0,
      hideBackCap: true,
      colorRoof: p.colorRoof,
      colorTimber: p.colorTimber,
      colorWall: p.colorWall,
      clayMode: clay,
      openGableBottom: true,
      tileStyle,
      trimThick: trimThick * 0.65,
    });
    porchRoof.position.set(porchCenterX, baseTopY + porchH - 0.04, porchCenterZ);
    porchGroup.add(porchRoof);
    root.add(porchGroup);
  }

  const obstacles: ObstacleEntry[] = [];
  function addObstacle(
    mesh: THREE.Mesh,
    face: WallFace,
    uCenter: number,
    yCenter: number,
    halfU: number,
    halfY: number,
    partId?: string,
    tightHalfU?: number,
    tightHalfY?: number,
  ) {
    const pid = partId || 'quoin';
    const tu = tightHalfU !== undefined ? tightHalfU : Math.max(0.06, halfU - 0.12);
    const ty = tightHalfY !== undefined ? tightHalfY : Math.max(0.06, halfY - 0.12);
    obstacles.push({
      wallKey: (mesh.userData && (mesh.userData.wallKey as WallKey)) || 'f1',
      mesh,
      face,
      uMin: uCenter - halfU,
      uMax: uCenter + halfU,
      yMin: yCenter - halfY,
      yMax: yCenter + halfY,
      tightUMin: uCenter - tu,
      tightUMax: uCenter + tu,
      tightYMin: yCenter - ty,
      tightYMax: yCenter + ty,
      partId: pid,
    });
  }

  function hasObstacleOverlap(
    mesh: THREE.Mesh,
    face: WallFace,
    uMin: number,
    uMax: number,
    yMin: number,
    yMax: number,
    ignorePartId?: string,
    useTight?: boolean,
  ): boolean {
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (ignorePartId && o.partId === ignorePartId) continue;
      if (o.mesh === mesh && o.face === face) {
        const ouMin = useTight ? o.tightUMin : o.uMin;
        const ouMax = useTight ? o.tightUMax : o.uMax;
        const oyMin = useTight ? o.tightYMin : o.yMin;
        const oyMax = useTight ? o.tightYMax : o.yMax;
        if (uMax > ouMin && uMin < ouMax && yMax > oyMin && yMin < oyMax) {
          return true;
        }
      }
    }
    return false;
  }

  if (p.wingEnabled && wMeshRef) {
    addObstacle(
      f1Mesh,
      p.wingSide === 'left' ? 'left' : 'right',
      wingCenterZ,
      baseTopY + wh * 0.5,
      wd * 0.5 + 0.18,
      wh * 0.5 + 0.22,
      'wing-junction',
      wd * 0.52,
      wh * 0.52 + 0.16,
    );
  }
  if (p.porchEnabled && porchMeshRef) {
    addObstacle(
      f1Mesh,
      'front',
      porchCenterX,
      baseTopY + porchH * 0.5,
      porchW * 0.5 + 0.18,
      porchH * 0.5 + 0.22,
      'porch-junction',
      porchW * 0.52,
      porchH * 0.52 + 0.15,
    );
  }

  const overrides = p.partOverrides || {};
  function resolveHostMesh(wallKey?: WallKey): THREE.Mesh {
    if (wallKey === 'f2' && f2MeshRef) return f2MeshRef;
    if (wallKey === 'wing' && wMeshRef) return wMeshRef;
    if (wallKey === 'porch' && porchMeshRef) return porchMeshRef;
    return f1Mesh;
  }
  function getWallCenter(mesh: THREE.Mesh): { cx: number; cz: number } {
    if (mesh === f2MeshRef) return { cx: f1TopX + uOffX, cz: f1TopZ + uOffZ };
    if (mesh === wMeshRef) return { cx: wingCenterX, cz: wingCenterZ };
    if (mesh === porchMeshRef) return { cx: porchCenterX, cz: porchCenterZ };
    return { cx: f1CenterX, cz: f1CenterZ };
  }
  function faceNormal2D(face: WallFace): [number, number] {
    if (face === 'front') return [0, 1];
    if (face === 'back') return [0, -1];
    if (face === 'right') return [1, 0];
    return [-1, 0];
  }
  function outAxisXRotation(face: WallFace): number {
    if (face === 'left') return Math.PI;
    if (face === 'right') return 0;
    if (face === 'front') return -Math.PI * 0.5;
    return Math.PI * 0.5;
  }

  // 5. Door
  const doorOv = overrides.door;
  const doorTargetPorch = !!(p.porchEnabled && p.doorSide === 'porch' && porchMeshRef);
  const doorTargetWing = !doorTargetPorch && !!(p.wingEnabled && p.doorSide === 'wing' && wMeshRef);
  const baseDoorW = doorTargetPorch
    ? Math.min(0.72, porchW * 0.66)
    : doorTargetWing
      ? Math.min(0.76, ww * 0.62)
      : Math.min(0.78, W * 0.42);
  const baseDoorH = doorTargetPorch
    ? Math.min(1.04, porchH * 0.86)
    : doorTargetWing
      ? Math.min(1.06, wh * 0.78)
      : Math.min(1.15, H1 * 0.66);
  const doorW = clamp(
    baseDoorW * (doorOv && doorOv.scaleW !== undefined ? doorOv.scaleW : 1),
    0.45,
    1.45,
  );
  const doorH = clamp(
    baseDoorH * (doorOv && doorOv.scaleH !== undefined ? doorOv.scaleH : 1),
    0.6,
    1.75,
  );
  const centerFrontDoor =
    !doorTargetPorch && !doorTargetWing && !p.balconyEnabled && hasFloor2 && unifiedFlush && p.wingEnabled;
  const doorFrontOffset =
    !doorTargetPorch && !doorTargetWing && !p.balconyEnabled && !centerFrontDoor ? W * 0.2 : 0;

  const doorWallMesh =
    doorOv && doorOv.wall
      ? resolveHostMesh(doorOv.wall)
      : doorTargetPorch && porchMeshRef
        ? porchMeshRef
        : doorTargetWing && wMeshRef
          ? wMeshRef
          : f1Mesh;
  const doorFace: WallFace = doorOv && doorOv.face ? doorOv.face : 'front';
  const doorWallCenter = getWallCenter(doorWallMesh);
  const doorBaseY = doorWallMesh === f2MeshRef ? f2BaseYVal : baseTopY;
  const defaultDoorU = doorTargetPorch
    ? porchCenterX + p.leanX * 0.2
    : doorTargetWing
      ? wingCenterX + p.leanX * 0.25
      : f1CenterX + doorFrontOffset + p.leanX * 0.25;
  const doorU = doorOv && doorOv.u !== undefined ? doorOv.u : defaultDoorU;
  const doorProbeX = doorFace === 'front' || doorFace === 'back' ? doorU : doorWallCenter.cx;
  const doorProbeZ = doorFace === 'front' || doorFace === 'back' ? doorWallCenter.cz : doorU;

  const skipDefaultOpenDoor = isOpenWall && !doorTargetPorch && !doorTargetWing && !doorOv;
  if (!skipDefaultOpenDoor) {
    const doorVariant = doorOv?.variant || 'plank_classic';
    const door = createDoorAssembly({
      width: doorW,
      height: doorH,
      steps: p.doorSteps,
      colorTimber: p.colorTimber,
      colorStone: p.colorStone,
      colorAccent: p.colorAccent,
      clayMode: clay,
      seed: seed + 44,
      variant: doorVariant,
    });
    const doorHit = probeWallSurface(
      doorWallMesh,
      doorFace,
      doorProbeX,
      doorBaseY + doorH * 0.5,
      doorProbeZ,
      doorW,
      doorH,
    );
    const dNorm = faceNormal2D(doorFace);
    door.position.set(doorHit.x + dNorm[0] * 0.01, doorBaseY, doorHit.z + dNorm[1] * 0.01);
    door.rotation.y = doorHit.ry;
    if (door.userData.frameGroup) {
      (door.userData.frameGroup as THREE.Group).rotation.x = doorHit.tiltX * 0.65;
    }
    door.userData.partId = 'door';
    door.userData.partKind = 'door' as PartKind;
    door.userData.partLabel = 'Pintu';
    door.userData.partVariant = doorVariant;
    door.userData.outAxis = 'z';
    door.userData.partExtent = {
      wall: (doorWallMesh.userData.wallKey as WallKey) || 'f1',
      face: doorFace,
      u: doorU,
      y: doorBaseY,
      halfU: doorW * 0.5 + 0.04,
      halfY: doorH * 0.5 + 0.04,
      yIsBase: true,
    } satisfies PartExtent;
    root.add(door);
    addObstacle(
      doorWallMesh,
      doorFace,
      doorU,
      doorBaseY + doorH * 0.5,
      doorW * 0.5 + 0.18,
      doorH * 0.5 + 0.16,
      'door',
      doorW * 0.48,
      doorH * 0.48,
    );
  }

  // 5B. Automatic Floor 2 Balcony Door facing Flat Terrace Deck (when terrace is wide enough)
  if (hasFloor2 && !unifiedFlush && f2MeshRef && p.balconyDoorEnabled !== false) {
    const bDoorOv = overrides['door-balcony'];
    const faceOrder: WallFace[] = ['right', 'left', 'front', 'back'];
    const eligibleFaces = faceOrder
      .filter((f) => terraceClearance[f] >= 0.42)
      .sort((a, b) => {
        const isSideA = a === 'left' || a === 'right' ? 1 : 0;
        const isSideB = b === 'left' || b === 'right' ? 1 : 0;
        const gapDiff = terraceClearance[b] - terraceClearance[a];
        if (Math.abs(gapDiff) < 0.14 && isSideA !== isSideB) return isSideB - isSideA;
        if (Math.abs(gapDiff) < 0.08 && p.chimneyEnabled) {
          if (a === p.chimneySide) return 1;
          if (b === p.chimneySide) return -1;
        }
        return gapDiff;
      });

    const chosenFace: WallFace | null =
      bDoorOv && bDoorOv.face
        ? bDoorOv.face
        : eligibleFaces.length > 0
          ? eligibleFaces[0]
          : null;

    if (chosenFace) {
      const bHostMesh = bDoorOv && bDoorOv.wall ? resolveHostMesh(bDoorOv.wall) : f2MeshRef;
      const bHostMeta = bHostMesh.userData.wallMeta as WallMeta;
      const bWallSpan =
        chosenFace === 'front' || chosenFace === 'back' ? bHostMeta.spanX : bHostMeta.spanZ;
      if (bWallSpan >= 0.72 || bDoorOv) {
        const bDoorW = clamp(
          Math.min(0.68, bWallSpan * 0.48) * (bDoorOv?.scaleW ?? 1),
          0.42,
          1.25,
        );
        const bDoorH = clamp(
          Math.min(1.02, bHostMeta.spanY * 0.74) * (bDoorOv?.scaleH ?? 1),
          0.58,
          1.55,
        );
        const bCenterU =
          chosenFace === 'front' || chosenFace === 'back' ? bHostMeta.cx : bHostMeta.cz;
        const bDoorU = bDoorOv && bDoorOv.u !== undefined ? bDoorOv.u : bCenterU;
        const bDoorBaseY =
          bDoorOv && bDoorOv.y !== undefined ? bDoorOv.y : f1TopY + 0.025;
        const bProbeX =
          chosenFace === 'front' || chosenFace === 'back' ? bDoorU : bHostMeta.cx;
        const bProbeZ =
          chosenFace === 'front' || chosenFace === 'back' ? bHostMeta.cz : bDoorU;
        const bVariant = bDoorOv?.variant || 'plank_classic';
        const bDoor = createDoorAssembly({
          width: bDoorW,
          height: bDoorH,
          steps: 0,
          colorTimber: p.colorTimber,
          colorStone: p.colorStone,
          colorAccent: p.colorAccent,
          clayMode: clay,
          seed: seed + 58,
          variant: bVariant,
        });
        const bHit = probeWallSurface(
          bHostMesh,
          chosenFace,
          bProbeX,
          bDoorBaseY + bDoorH * 0.5,
          bProbeZ,
          bDoorW,
          bDoorH,
        );
        const bNorm = faceNormal2D(chosenFace);
        bDoor.position.set(
          bHit.x + bNorm[0] * 0.01,
          bDoorBaseY,
          bHit.z + bNorm[1] * 0.01,
        );
        bDoor.rotation.y = bHit.ry;
        if (bDoor.userData.frameGroup) {
          (bDoor.userData.frameGroup as THREE.Group).rotation.x = bHit.tiltX * 0.65;
        }
        bDoor.userData.partId = 'door-balcony';
        bDoor.userData.partKind = 'door' as PartKind;
        bDoor.userData.partLabel = 'Pintu Balkon Lt.2';
        bDoor.userData.partVariant = bVariant;
        bDoor.userData.outAxis = 'z';
        bDoor.userData.partExtent = {
          wall: (bHostMesh.userData.wallKey as WallKey) || 'f2',
          face: chosenFace,
          u: bDoorU,
          y: bDoorBaseY,
          halfU: bDoorW * 0.5 + 0.04,
          halfY: bDoorH * 0.5 + 0.04,
          yIsBase: true,
        } satisfies PartExtent;
        root.add(bDoor);
        addObstacle(
          bHostMesh,
          chosenFace,
          bDoorU,
          bDoorBaseY + bDoorH * 0.5,
          bDoorW * 0.5 + 0.16,
          bDoorH * 0.5 + 0.14,
          'door-balcony',
          bDoorW * 0.48,
          bDoorH * 0.48,
        );
      }
    }
  }

  // 6. Balcony
  const alignedBalcX =
    frontGableCenterX !== null && frontGableWidth >= 0.9
      ? clamp(frontGableCenterX, -W * 0.34, W * 0.34)
      : hasFloor2
        ? clamp(f1TopX + uOffX * 0.35, -W * 0.25, W * 0.25)
        : 0;
  if (p.balconyEnabled && (!isOpenWall || (hasFloor2 && f2MeshRef) || !!(overrides.balcony?.wall))) {
    const balcOv = overrides.balcony;
    const baseBalcW = Math.min(1.22, W * 0.58);
    const balcWScale = balcOv
      ? balcOv.scaleW !== undefined
        ? balcOv.scaleW
        : balcOv.scale !== undefined
          ? balcOv.scale
          : 1
      : 1;
    const balcW = clamp(baseBalcW * balcWScale, 0.62, 2.25);
    const balcVariant = balcOv?.variant || 'timber_rail';
    const balc = createBalcony({
      width: balcW,
      depth: 0.5,
      colorTimber: p.colorTimber,
      colorStone: p.colorStone,
      colorFoliage: p.colorFoliage,
      colorAccent: p.colorAccent,
      clayMode: clay,
      seed: seed + 77,
      variant: balcVariant,
    });
    const balcHost =
      balcOv && balcOv.wall
        ? resolveHostMesh(balcOv.wall)
        : isOpenWall && f2MeshRef
          ? f2MeshRef
          : f1Mesh;
    const balcFace: WallFace = balcOv && balcOv.face ? balcOv.face : 'front';
    const balcWallCenter = getWallCenter(balcHost);
    const balcU =
      balcOv && balcOv.u !== undefined
        ? balcOv.u
        : balcHost === f2MeshRef
          ? balcWallCenter.cx
          : !doorTargetWing
            ? -W * 0.18
            : alignedBalcX;
    const balcY =
      balcOv && balcOv.y !== undefined
        ? balcOv.y
        : balcHost === f2MeshRef
          ? f2BaseYVal + uH * 0.42
          : baseTopY + H1 * 0.45;
    const balcProbeX = balcFace === 'front' || balcFace === 'back' ? balcU : balcWallCenter.cx;
    const balcProbeZ = balcFace === 'front' || balcFace === 'back' ? balcWallCenter.cz : balcU;
    const balcHit = probeWallSurface(balcHost, balcFace, balcProbeX, balcY, balcProbeZ, balcW, 0.35);
    const bNorm = faceNormal2D(balcFace);
    balc.position.set(balcHit.x + bNorm[0] * 0.005, balcY, balcHit.z + bNorm[1] * 0.005);
    balc.rotation.y = balcHit.ry;
    balc.userData.partId = 'balcony';
    balc.userData.partKind = 'balcony' as PartKind;
    balc.userData.partLabel = 'Balkon Kayu';
    balc.userData.partVariant = balcVariant;
    balc.userData.outAxis = 'z';
    balc.userData.partExtent = {
      wall: (balcHost.userData.wallKey as WallKey) || 'f1',
      face: balcFace,
      u: balcU,
      y: balcY,
      halfU: balcW * 0.5 + 0.04,
      halfY: 0.3,
    } satisfies PartExtent;
    root.add(balc);
    addObstacle(
      balcHost,
      balcFace,
      balcU,
      balcY + 0.08,
      balcW * 0.5 + 0.14,
      0.42,
      'balcony',
      balcW * 0.5 + 0.03,
      0.3,
    );
  }

  // 7. Windows
  const winCount = clamp(Math.round(p.windowCount || 0), 0, 6);
  const skewAmt = Number(p.windowSkew) || 0;
  const winSlots: {
    mesh: THREE.Mesh;
    face: WallFace;
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    vBar: boolean;
  }[] = [];

  if (centerFrontDoor && wMeshRef && !(doorOv && doorOv.wall)) {
    winSlots.push({
      mesh: wMeshRef,
      face: 'front',
      x: wingCenterX,
      y: baseTopY + wh * 0.52,
      z: wingCenterZ,
      w: Math.min(0.48, ww * 0.45),
      h: Math.min(0.52, wh * 0.44),
      vBar: true,
    });
  } else if (p.balconyEnabled || (!doorTargetWing && !doorTargetPorch)) {
    const s1x = p.balconyEnabled
      ? !doorTargetWing && !doorTargetPorch
        ? -W * 0.18
        : alignedBalcX
      : -W * 0.24;
    const s1y = baseTopY + H1 * (p.balconyEnabled ? 0.72 : 0.56);
    winSlots.push({
      mesh: f1Mesh,
      face: 'front',
      x: s1x,
      y: s1y,
      z: f1CenterZ,
      w: 0.52,
      h: 0.6,
      vBar: false,
    });
  } else if (doorTargetPorch) {
    const f1WinSide = p.porchSide === 'right' ? -W * 0.16 : W * 0.16;
    winSlots.push({
      mesh: f1Mesh,
      face: 'front',
      x: f1WinSide,
      y: baseTopY + H1 * 0.52,
      z: f1CenterZ,
      w: 0.48,
      h: 0.54,
      vBar: true,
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
      vBar: false,
    });
  }

  // Side-gable attic window (ridgeAxis === 'x' & single story)
  if (ridgeAxis === 'x' && !hasFloor2 && mainWallFlushToRoof && p.dormerEnabled) {
    const atticFace: WallFace =
      p.chimneyEnabled && p.chimneySide === 'right' ? 'left' : 'right';
    winSlots.push({
      mesh: f1Mesh,
      face: atticFace,
      x: f1CenterX,
      y: baseTopY + H1 + p.roofPitch * 0.28,
      z: f1CenterZ,
      w: 0.42,
      h: 0.44,
      vBar: true,
    });
  }

  const upperMesh = f2MeshRef ? f2MeshRef : f1Mesh;
  const upperAnchorX = f2MeshRef ? f1TopX + uOffX : f1CenterX;
  const upperAnchorZ = f2MeshRef ? f1TopZ + uOffZ : f1CenterZ;

  if (hasFloor2) {
    const minWinYForGable = frontGablePeakY > 0 ? frontGablePeakY + 0.42 : 0;
    const maxWinYTop = f2BaseYVal + uH - 0.4;
    const f2FrontWinY = f2MeshRef
      ? clamp(Math.max(f2BaseYVal + uH * 0.56, minWinYForGable), f2BaseYVal + 0.45, maxWinYTop)
      : baseTopY + H1 + uH * 0.24;
    winSlots.push({
      mesh: upperMesh,
      face: 'front',
      x: upperAnchorX + p.leanX * 0.55,
      y: f2FrontWinY,
      z: upperAnchorZ,
      w: 0.54,
      h: 0.6,
      vBar: true,
    });
    const f2SideFace: WallFace =
      p.chimneyEnabled && p.chimneySide === 'right' ? 'left' : 'right';
    winSlots.push({
      mesh: upperMesh,
      face: f2SideFace,
      x: upperAnchorX,
      y: f2MeshRef ? f2BaseYVal + uH * 0.52 : baseTopY + H1 + uH * 0.22,
      z: upperAnchorZ + p.leanZ * 0.35,
      w: 0.48,
      h: 0.56,
      vBar: true,
    });
  }

  if (p.wingEnabled && wMeshRef) {
    winSlots.push({
      mesh: wMeshRef,
      face: ridgeAxis === 'x' ? 'front' : wingDir > 0 ? 'right' : 'left',
      x: wingCenterX,
      y: baseTopY + wh * 0.52,
      z: wingCenterZ,
      w: Math.min(0.42, (ridgeAxis === 'x' ? ww : wd) * 0.44),
      h: Math.min(0.46, wh * 0.44),
      vBar: true,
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
      vBar: false,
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
    vBar: true,
  });

  winSlots.push({
    mesh: f1Mesh,
    face: 'back',
    x: f1CenterX,
    y: baseTopY + H1 * 0.58,
    z: f1CenterZ,
    w: 0.52,
    h: 0.58,
    vBar: true,
  });

  const chimOv = overrides.chimney;
  const chimHostTarget =
    chimOv && chimOv.wall ? resolveHostMesh(chimOv.wall) : hasFloor2 ? upperMesh : f1Mesh;
  const chimFaceTarget: WallFace =
    chimOv && chimOv.face
      ? chimOv.face
      : p.chimneySide === 'left'
        ? 'left'
        : p.chimneySide === 'right'
          ? 'right'
          : 'back';

  let placedWins = 0;
  for (let wi = 0; wi < winSlots.length && placedWins < winCount; wi++) {
    const winId = 'window-' + placedWins;
    const wOv = overrides[winId];
    const origSl = winSlots[wi];
    const sl = { ...origSl };

    const hasPosOverride = !!(
      wOv &&
      (wOv.wall !== undefined ||
        wOv.face !== undefined ||
        wOv.u !== undefined ||
        wOv.y !== undefined)
    );

    if (wOv) {
      if (wOv.wall !== undefined || wOv.face !== undefined) {
        if (wOv.wall) sl.mesh = resolveHostMesh(wOv.wall);
        if (wOv.face) sl.face = wOv.face;
        const wc = getWallCenter(sl.mesh);
        sl.x = wc.cx;
        sl.z = wc.cz;
      }
      if (wOv.u !== undefined) {
        if (sl.face === 'front' || sl.face === 'back') sl.x = wOv.u;
        else sl.z = wOv.u;
      }
      if (wOv.y !== undefined) sl.y = wOv.y;
      sl.w = clamp(sl.w * (wOv.scaleW !== undefined ? wOv.scaleW : 1), 0.28, 1.35);
      sl.h = clamp(sl.h * (wOv.scaleH !== undefined ? wOv.scaleH : 1), 0.3, 1.45);
    }

    if (!hasPosOverride) {
      if (isOpenWall && sl.mesh === f1Mesh) {
        continue;
      }
      if (p.chimneyEnabled && sl.mesh === chimHostTarget && sl.face === chimFaceTarget) {
        const faceSpan =
          sl.face === 'back' || sl.face === 'front'
            ? sl.mesh === f2MeshRef
              ? uW
              : W
            : sl.mesh === f2MeshRef
              ? uD
              : D;
        if (faceSpan < 1.85) {
          continue;
        }
        const shiftAmt = Math.min(0.55, faceSpan * 0.22);
        if (sl.face === 'left' || sl.face === 'right') {
          sl.z += shiftAmt;
        } else if (sl.face === 'back') {
          sl.x -= shiftAmt;
        }
      }

      const uCheck = sl.face === 'front' || sl.face === 'back' ? sl.x : sl.z;
      if (
        hasObstacleOverlap(
          sl.mesh,
          sl.face,
          uCheck - sl.w * 0.5 - 0.1,
          uCheck + sl.w * 0.5 + 0.1,
          sl.y - sl.h * 0.5 - 0.1,
          sl.y + sl.h * 0.5 + 0.1,
        )
      ) {
        continue;
      }
    }

    const uCoordPre = sl.face === 'front' || sl.face === 'back' ? sl.x : sl.z;
    const winVariant = wOv?.variant || 'classic';
    const win = createWindow({
      width: sl.w,
      height: sl.h,
      skew: (placedWins % 2 === 0 ? 1 : -1) * skewAmt,
      verticalBar: sl.vBar,
      colorTimber: p.colorTimber,
      colorWindow: p.colorWindow,
      colorAccent: p.colorAccent,
      colorFoliage: p.colorFoliage,
      clayMode: clay,
      seed: seed + placedWins * 23,
      variant: winVariant,
    });
    const wHit = probeWallSurface(sl.mesh, sl.face, sl.x, sl.y, sl.z, sl.w, sl.h);
    win.position.set(wHit.x, wHit.y, wHit.z);
    win.rotation.order = 'YXZ';
    win.rotation.y = wHit.ry;
    win.rotation.x = wHit.tiltX * 0.85;
    win.userData.partId = winId;
    win.userData.partKind = 'window' as PartKind;
    win.userData.partLabel = 'Jendela #' + (placedWins + 1);
    win.userData.partVariant = winVariant;
    win.userData.outAxis = 'z';
    win.userData.partExtent = {
      wall: (sl.mesh.userData.wallKey as WallKey) || 'f1',
      face: sl.face,
      u: uCoordPre,
      y: sl.y,
      halfU: sl.w * 0.5 + 0.04,
      halfY: sl.h * 0.5 + 0.04,
    } satisfies PartExtent;
    root.add(win);
    addObstacle(
      sl.mesh,
      sl.face,
      uCoordPre,
      sl.y,
      sl.w * 0.5 + 0.18,
      sl.h * 0.5 + 0.18,
      winId,
      sl.w * 0.47,
      sl.h * 0.47,
    );
    placedWins++;
  }

  // 8. Chimney
  if (p.chimneyEnabled && hostRoofGroup) {
    hostRoofGroup.updateMatrixWorld(true);
    const roofBox = new THREE.Box3().setFromObject(hostRoofGroup);
    const roofMinY = Math.min(roofEaveY, roofBox.min.y);

    const hostMesh = chimHostTarget;
    const hostCenter = getWallCenter(hostMesh);
    const anchorX = hostMesh === f1Mesh ? f1CenterX : hostCenter.cx;
    const anchorZ = hostMesh === f1Mesh ? f1CenterZ : hostCenter.cz;
    const chimFace = chimFaceTarget;
    const chimScale = clamp(chimOv && chimOv.scale !== undefined ? chimOv.scale : 1, 0.55, 1.75);

    let baseAnchorY: number;
    let minAllowedY: number;
    if (hostMesh === f2MeshRef) {
      minAllowedY = f2BaseYVal + 0.34;
      baseAnchorY = clamp(
        Math.min(f2BaseYVal + uH * 0.56, roofMinY - 0.46),
        minAllowedY,
        roofMinY - 0.3,
      );
    } else if (hostMesh === wMeshRef) {
      minAllowedY = baseTopY + 0.32;
      baseAnchorY = clamp(baseTopY + wh * 0.55, minAllowedY, baseTopY + wh - 0.25);
    } else if (hasFloor2) {
      minAllowedY = baseTopY + H1 * 0.45;
      baseAnchorY = Math.min(baseTopY + mainWallH * 0.62, roofMinY - 0.44);
    } else {
      minAllowedY =
        p.wingEnabled && chimFace === p.wingSide && f1TopY - (baseTopY + wh) >= 0.78
          ? baseTopY + wh + 0.26
          : baseTopY + H1 * 0.38;
      baseAnchorY = clamp(
        Math.min(baseTopY + H1 * 0.62, roofMinY - 0.44),
        minAllowedY,
        roofMinY - 0.3,
      );
    }

    const wallSpan =
      chimFace === 'back' || chimFace === 'front'
        ? hostMesh === f2MeshRef
          ? uW
          : hostMesh === wMeshRef
            ? ww
            : W
        : hostMesh === f2MeshRef
          ? uD
          : hostMesh === wMeshRef
            ? wd
            : D;
    const baseU = chimFace === 'back' || chimFace === 'front' ? anchorX : anchorZ;
    const maxUOffset = Math.max(0.12, wallSpan * 0.5 - 0.2);

    const wingLowConflict =
      hostMesh === f1Mesh &&
      !hasFloor2 &&
      p.wingEnabled &&
      chimFace === p.wingSide &&
      f1TopY - (baseTopY + wh) < 0.78;
    const wingSafeMaxZ = wingCenterZ - wd * 0.62 - 0.24;

    let chosenU = baseU;
    let anchorY = baseAnchorY;

    if (chimOv && (chimOv.u !== undefined || chimOv.y !== undefined)) {
      chosenU = chimOv.u !== undefined ? chimOv.u : baseU;
      anchorY = chimOv.y !== undefined ? chimOv.y : baseAnchorY;
    } else {
      const rawUCands = [
        baseU - 0.08,
        baseU - Math.min(maxUOffset, wallSpan * 0.24),
        baseU - maxUOffset,
        baseU + Math.min(maxUOffset, wallSpan * 0.24),
        baseU + maxUOffset,
        baseU,
      ];
      const candUs: number[] = [];
      for (let ci = 0; ci < rawUCands.length; ci++) {
        let cuVal = clamp(rawUCands[ci], baseU - maxUOffset, baseU + maxUOffset);
        if (wingLowConflict) {
          cuVal = Math.max(f1CenterZ - D * 0.36, Math.min(cuVal, wingSafeMaxZ));
        }
        if (!candUs.some((d) => Math.abs(d - cuVal) < 0.03)) candUs.push(cuVal);
      }

      const candYs = [
        baseAnchorY,
        clamp(baseAnchorY + 0.26, minAllowedY, roofMinY - 0.28),
        clamp(baseAnchorY - 0.26, minAllowedY, roofMinY - 0.28),
      ];

      chosenU = candUs[0];
      let foundClear = false;
      for (let yi = 0; yi < candYs.length && !foundClear; yi++) {
        const cy = candYs[yi];
        for (let ui = 0; ui < candUs.length; ui++) {
          const cuTest = candUs[ui];
          if (!hasObstacleOverlap(hostMesh, chimFace, cuTest - 0.26, cuTest + 0.26, cy - 0.32, cy + 0.32)) {
            chosenU = cuTest;
            anchorY = cy;
            foundClear = true;
            break;
          }
        }
      }
    }

    const chimZ = chimFace === 'back' || chimFace === 'front' ? anchorZ : chosenU;
    const chimProbeX = chimFace === 'back' || chimFace === 'front' ? chosenU : anchorX;
    const cHit = probeWallSurface(
      hostMesh,
      chimFace,
      chimProbeX,
      anchorY,
      chimZ,
      0.28 * chimScale,
      0.38 * chimScale,
    );

    let outReach = 0.5;
    const scaleMargin = 0.22 + 0.12 * chimScale;
    if (chimFace === 'left') outReach = Math.max(0.36, cHit.x - roofBox.min.x + scaleMargin);
    else if (chimFace === 'right') outReach = Math.max(0.36, roofBox.max.x - cHit.x + scaleMargin);
    else if (chimFace === 'front') outReach = Math.max(0.36, roofBox.max.z - cHit.z + scaleMargin);
    else outReach = Math.max(0.36, cHit.z - roofBox.min.z + scaleMargin);

    const eaveClearY = Math.max(0.24, roofMinY - anchorY);
    const topRiseY = Math.max(
      eaveClearY + 0.76 * chimScale,
      roofEaveY + Math.min(p.roofPitch * 0.85, 1.15) - anchorY,
    );

    const chimVariant = chimOv?.variant || 'bent_stone';
    const chim = createBentChimney({
      bend: p.chimneyBend,
      outReach,
      eaveClearY,
      topRiseY,
      scale: chimScale,
      colorStone: p.colorStone,
      colorTimber: p.colorTimber,
      colorWall: p.colorWall,
      anchorDropY: anchorY - baseTopY,
      clayMode: clay,
      seed: seed + 511,
      variant: chimVariant,
    });

    if (chimFace === 'left' || chimFace === 'right') chim.position.set(cHit.x, anchorY, chimZ);
    else chim.position.set(chimProbeX, anchorY, cHit.z);
    chim.rotation.y = outAxisXRotation(chimFace);
    chim.userData.partId = 'chimney';
    chim.userData.partKind = 'chimney' as PartKind;
    chim.userData.partLabel = 'Cerobong Asap';
    chim.userData.partVariant = chimVariant;
    chim.userData.outAxis = 'x';
    chim.userData.partExtent = {
      wall: (hostMesh.userData.wallKey as WallKey) || 'f1',
      face: chimFace,
      u: chosenU,
      y: anchorY,
      halfU: 0.2 * chimScale,
      halfY: 0.24 * chimScale,
    } satisfies PartExtent;
    root.add(chim);
    const cu = chimFace === 'back' || chimFace === 'front' ? chimProbeX : chimZ;
    addObstacle(
      hostMesh,
      chimFace,
      cu,
      anchorY + 0.05,
      0.28 * chimScale,
      0.34 * chimScale,
      'chimney',
      0.16 * chimScale,
      0.18 * chimScale,
    );
  }

  // 9. Hanging Sign
  if (p.signEnabled) {
    const signOv = overrides.sign;
    const signScale = clamp(signOv && signOv.scale !== undefined ? signOv.scale : 1, 0.55, 1.75);
    const signVariant = signOv?.variant || 'hanging_board';
    const sign = createHangingSign({
      colorTimber: p.colorTimber,
      colorAccent: p.colorAccent,
      clayMode: clay,
      seed: seed + 613,
      variant: signVariant,
    });
    const signHost = signOv && signOv.wall ? resolveHostMesh(signOv.wall) : hasFloor2 ? upperMesh : f1Mesh;
    const signWallCenter = getWallCenter(signHost);
    const signFace: WallFace =
      signOv && signOv.face
        ? signOv.face
        : p.chimneyEnabled && chimFaceTarget === 'right'
          ? 'left'
          : 'right';
    const signOnOpenBeam = isOpenWall && signHost === f1Mesh;
    const defaultSignY = signOnOpenBeam
      ? f1TopY - 0.085
      : hasFloor2
        ? f2MeshRef
          ? f2BaseYVal + uH * 0.72
          : baseTopY + mainWallH * 0.68
        : baseTopY + H1 * 0.82;
    const signAnchorU =
      signFace === 'front' || signFace === 'back'
        ? signWallCenter.cx
        : hasFloor2
          ? upperAnchorZ
          : f1CenterZ;
    const signSpan =
      signFace === 'front' || signFace === 'back'
        ? signHost === f2MeshRef
          ? uW
          : W
        : signHost === f2MeshRef
          ? uD
          : D;
    const defaultSignU = signAnchorU + signSpan * 0.1;
    let signU = signOv && signOv.u !== undefined ? signOv.u : defaultSignU;
    const sy = signOv && signOv.y !== undefined ? signOv.y : defaultSignY;
    if (!signOv || (signOv.u === undefined && signOv.wall === undefined && signOv.face === undefined)) {
      const sMaxOff = Math.max(0.1, signSpan * 0.5 - 0.2);
      const uCands = [
        defaultSignU,
        signAnchorU + sMaxOff,
        signAnchorU - sMaxOff,
        signAnchorU - signSpan * 0.22,
        signAnchorU + signSpan * 0.22,
      ];
      for (let ui = 0; ui < uCands.length; ui++) {
        const cu = clamp(uCands[ui], signAnchorU - sMaxOff, signAnchorU + sMaxOff);
        if (
          !hasObstacleOverlap(
            signHost,
            signFace,
            cu - 0.22 * signScale,
            cu + 0.22 * signScale,
            sy - 0.34 * signScale,
            sy + 0.16 * signScale,
          )
        ) {
          signU = cu;
          break;
        }
      }
    }
    const sx = signFace === 'front' || signFace === 'back' ? signU : signWallCenter.cx;
    const sz = signFace === 'front' || signFace === 'back' ? signWallCenter.cz : signU;
    const sHit = probeWallSurface(signHost, signFace, sx, sy, sz, 0.2 * signScale, 0.2 * signScale);
    const sNorm = faceNormal2D(signFace);
    const signOutShift = signOnOpenBeam ? 0.032 : 0;
    sign.position.set(sHit.x + sNorm[0] * signOutShift, sy, sHit.z + sNorm[1] * signOutShift);
    sign.rotation.y = outAxisXRotation(signFace);
    sign.scale.setScalar(signScale);
    sign.userData.partId = 'sign';
    sign.userData.partKind = 'sign' as PartKind;
    sign.userData.partLabel = 'Papan Gantung';
    sign.userData.partVariant = signVariant;
    sign.userData.outAxis = 'x';
    sign.userData.partExtent = {
      wall: (signHost.userData.wallKey as WallKey) || 'f1',
      face: signFace,
      u: signU,
      y: sy,
      halfU: 0.16 * signScale,
      halfY: 0.22 * signScale,
    } satisfies PartExtent;
    root.add(sign);
    addObstacle(
      signHost,
      signFace,
      signU,
      sy - 0.12 * signScale,
      0.22 * signScale,
      0.25 * signScale,
      'sign',
      0.13 * signScale,
      0.16 * signScale,
    );
  }

  // 10. Lantern
  if (p.lanternEnabled) {
    const lantOv = overrides.lantern;
    const lantScale = clamp(lantOv && lantOv.scale !== undefined ? lantOv.scale : 1, 0.55, 1.75);
    const lantVariant = lantOv?.variant || 'classic_cage';
    const lant = createLantern({
      colorTimber: p.colorTimber,
      colorWindow: p.colorWindow,
      clayMode: clay,
      seed: seed + 719,
      variant: lantVariant,
    });
    const lantHost = lantOv && lantOv.wall ? resolveHostMesh(lantOv.wall) : doorWallMesh;
    const lantWallCenter = getWallCenter(lantHost);
    const lantFace: WallFace =
      lantOv && lantOv.face ? lantOv.face : lantOv && lantOv.wall ? 'front' : doorFace;
    const lantOnOpenPost = isOpenWall && lantHost === f1Mesh;
    const defaultLantU =
      lantHost === wMeshRef && doorTargetWing
        ? wingCenterX - wingDir * (ww * 0.34)
        : lantOnOpenPost
          ? entryHalfW
          : doorU + (wingDir > 0 ? 1 : -1) * (doorW * 0.65);
    const defaultLantY =
      doorTargetWing && lantHost === wMeshRef
        ? baseTopY + wh * 0.72
        : lantOnOpenPost
          ? Math.min(f1TopY - 0.32, doorBaseY + H1 * 0.68)
          : doorBaseY + H1 * 0.62;
    const lantU = lantOv && lantOv.u !== undefined ? lantOv.u : defaultLantU;
    const ly = lantOv && lantOv.y !== undefined ? lantOv.y : defaultLantY;
    const lx = lantFace === 'front' || lantFace === 'back' ? lantU : lantWallCenter.cx;
    const lz = lantFace === 'front' || lantFace === 'back' ? lantWallCenter.cz : lantU;
    const lHit = probeWallSurface(lantHost, lantFace, lx, ly, lz, 0.15 * lantScale, 0.15 * lantScale);
    const lNorm = faceNormal2D(lantFace);
    const lPullIn = (lantOnOpenPost ? 0.055 : 0.04) * lantScale;
    lant.position.set(lHit.x - lNorm[0] * lPullIn, ly, lHit.z - lNorm[1] * lPullIn);
    lant.rotation.y = outAxisXRotation(lantFace);
    lant.scale.setScalar(lantScale);
    lant.userData.partId = 'lantern';
    lant.userData.partKind = 'lantern' as PartKind;
    lant.userData.partLabel = 'Lampu Dinding';
    lant.userData.partVariant = lantVariant;
    lant.userData.outAxis = 'x';
    lant.userData.partExtent = {
      wall: (lantHost.userData.wallKey as WallKey) || 'f1',
      face: lantFace,
      u: lantU,
      y: ly,
      halfU: 0.055 * lantScale,
      halfY: 0.12 * lantScale,
    } satisfies PartExtent;
    root.add(lant);
    addObstacle(
      lantHost,
      lantFace,
      lantU,
      ly,
      0.24 * lantScale,
      0.28 * lantScale,
      'lantern',
      0.045 * lantScale,
      0.11 * lantScale,
    );
  }

  const overlappedParts: string[] = [];
  for (let oi = 0; oi < obstacles.length; oi++) {
    const oa = obstacles[oi];
    if (
      oa.partId === 'wing-junction' ||
      oa.partId === 'porch-junction' ||
      oa.partId === 'quoin'
    ) {
      continue;
    }
    for (let oj = 0; oj < obstacles.length; oj++) {
      if (oi === oj) continue;
      const ob = obstacles[oj];
      if (ob.partId === oa.partId || ob.partId === 'quoin') continue;
      if (oa.mesh === ob.mesh && oa.face === ob.face) {
        if (
          oa.tightUMax > ob.tightUMin &&
          oa.tightUMin < ob.tightUMax &&
          oa.tightYMax > ob.tightYMin &&
          oa.tightYMin < ob.tightYMax
        ) {
          if (overlappedParts.indexOf(oa.partId) < 0) overlappedParts.push(oa.partId);
        }
      }
    }
  }

  // 11. Plinth & Quoins
  if (p.plinthEnabled) {
    const stoneFaces: { face: WallFace; len: number }[] = [
      { face: 'front', len: W * 0.98 },
      { face: 'back', len: W * 0.98 },
      { face: 'left', len: D * 0.98 },
      { face: 'right', len: D * 0.98 },
    ];
    stoneFaces.forEach((sf, fi) => {
      if (isOpenWall) return;
      const cnt = 4;
      for (let si = 0; si < cnt; si++) {
        const bw = (sf.len / cnt) * (0.88 + rng() * 0.24);
        const bh = 0.24 + rng() * 0.16;
        const bd = 0.22 + rng() * 0.05;
        let sg: THREE.BufferGeometry = new THREE.BoxGeometry(bw, bh, bd, 1, 1, 1);
        sg = deformOrganic(sg, {
          width: bw,
          height: bh,
          depth: bd,
          flare: 0.06,
          wobble: 0.01,
          seed: seed + fi * 41 + si,
        });
        bakeColor(sg, p.colorStone, (rng() - 0.5) * 0.09, clay, 0.02);
        const sm = new THREE.Mesh(sg, wallMat);
        sm.name = 'Plinth_Stone';
        sm.userData.meshRole = 'plinth';
        sm.userData.cullLocalNegZ = true;
        const offset = -sf.len * 0.5 + (si + 0.5) * (sf.len / cnt);
        const px = sf.face === 'front' ? offset : sf.face === 'back' ? -offset : 0;
        const pz = sf.face === 'right' ? -offset : sf.face === 'left' ? offset : 0;
        const py = baseTopY + bh * 0.45;
        const hit = probeWallSurface(f1Mesh, sf.face, px, py, pz, bw * 0.7, bh * 0.7);
        sm.position.set(hit.x, hit.y, hit.z);
        sm.rotation.order = 'YXZ';
        sm.rotation.y = hit.ry + (rng() - 0.5) * 0.06;
        sm.rotation.x = hit.tiltX * 0.6;
        sm.rotation.z = (rng() - 0.5) * 0.04;
        sm.castShadow = true;
        sm.receiveShadow = true;
        root.add(sm);
        sm.updateMatrixWorld(true);
        const smBox = new THREE.Box3().setFromObject(sm);
        if (smBox.min.y < baseTopY) {
          sm.position.y += baseTopY - smBox.min.y;
        }
      }
    });
  }

  const quoins = clamp(Math.round(p.quoinsCount || 0), 0, 20);
  for (let qi = 0; qi < quoins; qi++) {
    const onUpper = !!(hasFloor2 && f2MeshRef && qi % 2 === 1);
    const qHostMesh = onUpper && f2MeshRef ? f2MeshRef : f1Mesh;
    if (isOpenWall && qHostMesh === f1Mesh) continue;
    const qw = 0.19 + rng() * 0.12;
    const qh = 0.095 + rng() * 0.05;
    const qd = 0.15;

    const tW = onUpper ? uW : W;
    const tD = onUpper ? uD : D;
    const tH = onUpper ? uH : mainWallH;
    const baseY = onUpper ? f2BaseYVal : baseTopY;
    const offX = onUpper ? f1TopX + uOffX : f1CenterX;
    const offZ = onUpper ? f1TopZ + uOffZ : f1CenterZ;
    const yLo = baseY + (onUpper ? 0.22 : 0.42);
    const yHi = baseY + tH * (onUpper && !g2 ? 0.78 : 0.84);

    for (let attempt = 0; attempt < 22; attempt++) {
      const faceIdx = (qi + attempt) % 3;
      const qFace: WallFace =
        faceIdx === 0 ? 'front' : faceIdx === 1 ? 'right' : 'left';
      const uSpan = qFace === 'front' ? tW : tD;
      const uCenter = qFace === 'front' ? offX : offZ;
      const uCand = uCenter + (rng() - 0.5) * uSpan * 0.74;
      const qy = yLo + rng() * Math.max(0.15, yHi - yLo);

      const uMargin = qw * 0.5 + 0.07;
      const yMargin = qh * 0.5 + 0.07;
      if (hasObstacleOverlap(qHostMesh, qFace, uCand - uMargin, uCand + uMargin, qy - yMargin, qy + yMargin)) {
        continue;
      }

      const qProbeX = qFace === 'front' ? uCand : offX;
      const qProbeZ = qFace === 'front' ? offZ : uCand;
      const qHit = probeWallSurface(qHostMesh, qFace, qProbeX, qy, qProbeZ, qw, qh);
      if (!qHit.hit) continue;

      const qg = new THREE.BoxGeometry(qw, qh, qd, 1, 1, 1).toNonIndexed();
      qg.computeVertexNormals();
      bakeColor(qg, p.colorStone, 0.04 + (rng() - 0.5) * 0.07, clay, 0.02);
      const qm = new THREE.Mesh(qg, wallMat);
      qm.name = 'Wall_Quoin';
      qm.userData.meshRole = 'quoin';
      qm.userData.cullLocalNegZ = true;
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

  // 12. Ground boulders & spiky foliage
  const foliage = clamp(Number(p.foliageDensity) || 0, 0, 1);
  if (foliage > 0.05) {
    const rockCount = Math.round(2 + foliage * 4);
    const cornerSpots: [number, number][] = [
      [-W * 0.62, D * 0.62],
      [W * 0.52, D * 0.64],
      [W * 0.52 + (p.wingEnabled ? ww * 0.7 : 0.25), D * 0.62],
      [-W * 0.66, -D * 0.45],
      [W * 0.68, -D * 0.42],
      [0, D * 0.85],
    ];
    for (let ri = 0; ri < Math.min(rockCount, cornerSpots.length); ri++) {
      const rSize = 0.14 + rng() * 0.16;
      const rgRaw = new THREE.DodecahedronGeometry(rSize, 0);
      const rg = rgRaw.index ? rgRaw.toNonIndexed() : rgRaw;
      rg.computeVertexNormals();
      bakeColor(rg, p.colorStone, (rng() - 0.5) * 0.08, clay, 0.03);
      const rm = new THREE.Mesh(rg, wallMat);
      rm.name = 'Ground_Boulder';
      rm.userData.meshRole = 'rock';
      rm.position.set(
        cornerSpots[ri][0] + (rng() - 0.5) * 0.22,
        baseTopY + rSize * 0.55,
        cornerSpots[ri][1] + (rng() - 0.5) * 0.2,
      );
      rm.scale.set(1 + rng() * 0.4, 0.72 + rng() * 0.4, 1 + rng() * 0.3);
      rm.rotation.set(rng(), rng(), rng());
      rm.castShadow = true;
      rm.receiveShadow = true;
      root.add(rm);
      rm.updateMatrixWorld(true);
      const rmBox = new THREE.Box3().setFromObject(rm);
      if (rmBox.min.y < baseTopY) {
        rm.position.y += baseTopY - rmBox.min.y;
      }
    }

    const plantCount = Math.round(2 + foliage * 4);
    const plantSpots: [number, number][] = [
      [-W * 0.72, D * 0.72],
      [W * 0.34, D * 0.76],
      [W * 0.55 + (p.wingEnabled ? ww * 0.82 : 0.35), D * 0.58],
      [-W * 0.74, -D * 0.2],
      [W * 0.65, -D * 0.55],
      [-W * 0.22, D * 0.82],
    ];
    for (let pi = 0; pi < Math.min(plantCount, plantSpots.length); pi++) {
      const pl = createSpikyPlant({
        colorFoliage: p.colorFoliage,
        clayMode: clay,
        scale: 0.8 + rng() * 0.55,
        seed: seed + 900 + pi * 17,
      });
      pl.position.set(
        plantSpots[pi][0] + (rng() - 0.5) * 0.15,
        baseTopY,
        plantSpots[pi][1] + (rng() - 0.5) * 0.15,
      );
      root.add(pl);
      pl.updateMatrixWorld(true);
      const plBox = new THREE.Box3().setFromObject(pl);
      if (plBox.min.y < baseTopY) {
        pl.position.y += baseTopY - plBox.min.y;
      }
    }
  }

  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const cx = (box.min.x + box.max.x) * 0.5;
  const cz = (box.min.z + box.max.z) * 0.5;
  const minY = box.min.y;
  for (let ci = 0; ci < root.children.length; ci++) {
    root.children[ci].position.x -= cx;
    root.children[ci].position.y -= minY;
    root.children[ci].position.z -= cz;
  }

  const wallMeshes: THREE.Mesh[] = [];
  if (!isOpenWall) wallMeshes.push(f1Mesh);
  if (f2MeshRef) wallMeshes.push(f2MeshRef);
  if (wMeshRef) wallMeshes.push(wMeshRef);
  if (porchMeshRef) wallMeshes.push(porchMeshRef);

  root.userData.houseMaker = {
    version: 2,
    params: JSON.parse(JSON.stringify(p)),
  };
  root.userData.centerOffset = { x: cx, y: minY, z: cz };
  root.userData.wallMeshes = wallMeshes;
  root.userData.obstacles = obstacles;
  root.userData.overlappedParts = overlappedParts;

  return root;
}

export function findSelectablePart(obj: THREE.Object3D | null): THREE.Object3D | null {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (curr.userData && typeof curr.userData.partId === 'string') {
      return curr;
    }
    if (curr.userData && curr.userData.houseMaker) break;
    curr = curr.parent;
  }
  return null;
}

export function findHousePartById(houseGroup: THREE.Object3D | null, partId: string | null): THREE.Object3D | null {
  if (!houseGroup || !partId) return null;
  let found: THREE.Object3D | null = null;
  houseGroup.traverse((ch) => {
    if (!found && ch.userData && ch.userData.partId === partId) {
      found = ch;
    }
  });
  return found;
}

function tintPartGroup(partGrp: THREE.Object3D, mode: 'none' | 'selected' | 'valid' | 'red') {
  partGrp.traverse((ch) => {
    const mesh = ch as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i] as THREE.MeshStandardMaterial;
      if (!m || !m.color || !m.emissive) continue;
      if (!m.userData._origHighlight) {
        m.userData._origHighlight = {
          colorHex: m.color.getHex(),
          emissiveHex: m.emissive.getHex(),
          emissiveIntensity: m.emissiveIntensity || 0,
        };
      }
      const orig = m.userData._origHighlight as {
        colorHex: number;
        emissiveHex: number;
        emissiveIntensity: number;
      };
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

export function setPartHighlight(
  houseGroup: THREE.Object3D | null,
  selectedPartId: string | null,
  mode: 'none' | 'selected' | 'valid' | 'red',
  alwaysRedIds: string[] = [],
) {
  if (!houseGroup) return;
  houseGroup.traverse((ch) => {
    if (!ch.userData || typeof ch.userData.partId !== 'string') return;
    const pid = ch.userData.partId as string;
    if (pid === selectedPartId) {
      tintPartGroup(ch, mode || 'selected');
    } else if (alwaysRedIds.indexOf(pid) >= 0) {
      tintPartGroup(ch, 'red');
    } else {
      tintPartGroup(ch, 'none');
    }
  });
}

export interface WallDropEvaluation {
  valid: boolean;
  overlap: boolean;
  reason: string;
  wall: WallKey;
  face: WallFace;
  u: number;
  y: number;
  posLocal: THREE.Vector3;
  rotY: number;
}

export function evaluateWallDrop(
  houseGroup: THREE.Group,
  partId: string,
  hitPointWorld: THREE.Vector3,
  hitNormalWorld: THREE.Vector3,
  hitMesh: THREE.Mesh,
): WallDropEvaluation | null {
  const partGrp = findHousePartById(houseGroup, partId);
  const wallKey = hitMesh.userData?.wallKey as WallKey | undefined;
  const wallMeta = hitMesh.userData?.wallMeta as WallMeta | undefined;
  if (!partGrp || !wallKey || !wallMeta) return null;

  const partKind = partGrp.userData.partKind as PartKind;
  if (
    partKind === 'wing' ||
    partKind === 'porch' ||
    partKind === 'floor1' ||
    partKind === 'floor2'
  ) {
    return null;
  }
  const partExtent = (partGrp.userData.partExtent || {}) as Partial<PartExtent>;
  const halfU = partExtent.halfU || 0.25;
  const halfY = partExtent.halfY || 0.28;
  const yIsBase = !!partExtent.yIsBase;

  houseGroup.updateMatrixWorld(true);
  const centerOffset = (houseGroup.userData.centerOffset || { x: 0, y: 0, z: 0 }) as {
    x: number;
    y: number;
    z: number;
  };

  const localPt = houseGroup.worldToLocal(hitPointWorld.clone());
  const preX = localPt.x + centerOffset.x;
  const preY = localPt.y + centerOffset.y;
  const preZ = localPt.z + centerOffset.z;

  const qWorld = new THREE.Quaternion();
  houseGroup.getWorldQuaternion(qWorld);
  const invQ = qWorld.clone().invert();
  const localNorm = hitNormalWorld.clone().applyQuaternion(invQ);
  let face: WallFace;
  if (Math.abs(localNorm.x) >= Math.abs(localNorm.z)) {
    face = localNorm.x >= 0 ? 'right' : 'left';
  } else {
    face = localNorm.z >= 0 ? 'front' : 'back';
  }

  const spanU = face === 'front' || face === 'back' ? wallMeta.spanX : wallMeta.spanZ;
  const centerU = face === 'front' || face === 'back' ? wallMeta.cx : wallMeta.cz;
  const rawU = face === 'front' || face === 'back' ? preX : preZ;

  const minU = centerU - spanU * 0.5 + halfU + 0.04;
  const maxU = centerU + spanU * 0.5 - halfU - 0.04;
  const wallTooNarrow = minU > maxU;
  const clampedU = wallTooNarrow ? centerU : clamp(rawU, minU, maxU);

  let clampedY: number;
  let obsCenterY: number;
  let wallTooShort = false;
  if (yIsBase) {
    clampedY = wallMeta.minY;
    obsCenterY = wallMeta.minY + halfY;
    if (wallMeta.maxY - wallMeta.minY < halfY * 2 + 0.06) wallTooShort = true;
  } else {
    const minY = wallMeta.minY + halfY + 0.08;
    const maxY = wallMeta.maxY - halfY - 0.08;
    wallTooShort = minY > maxY;
    clampedY = wallTooShort ? (wallMeta.minY + wallMeta.maxY) * 0.5 : clamp(preY, minY, maxY);
    obsCenterY = clampedY;
  }

  const obstacles = (houseGroup.userData.obstacles || []) as ObstacleEntry[];
  let overlap = wallTooNarrow || wallTooShort;
  let reason = overlap ? 'Ukuran dinding ini terlalu sempit untuk part ini.' : '';

  if (!overlap) {
    const tMinU = clampedU - halfU;
    const tMaxU = clampedU + halfU;
    const tMinY = obsCenterY - halfY;
    const tMaxY = obsCenterY + halfY;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (o.partId === partId || o.partId === 'quoin') continue;
      if (o.wallKey === wallKey && o.face === face) {
        if (
          tMaxU > o.tightUMin &&
          tMinU < o.tightUMax &&
          tMaxY > o.tightYMin &&
          tMinY < o.tightYMax
        ) {
          overlap = true;
          reason = 'Overlap dengan part lain! Geser ke area dinding yang kosong.';
          break;
        }
      }
    }
  }

  const probePostX = (face === 'front' || face === 'back' ? clampedU : wallMeta.cx) - centerOffset.x;
  const probePostY = obsCenterY - centerOffset.y;
  const probePostZ = (face === 'front' || face === 'back' ? wallMeta.cz : clampedU) - centerOffset.z;

  let nx = 0,
    nz = 0,
    ryZ = 0;
  if (face === 'front') {
    nx = 0;
    nz = 1;
    ryZ = 0;
  } else if (face === 'back') {
    nx = 0;
    nz = -1;
    ryZ = Math.PI;
  } else if (face === 'right') {
    nx = 1;
    nz = 0;
    ryZ = Math.PI * 0.5;
  } else {
    nx = -1;
    nz = 0;
    ryZ = -Math.PI * 0.5;
  }

  const rayLocalOrigin = new THREE.Vector3(
    probePostX + nx * 6.0,
    probePostY,
    probePostZ + nz * 6.0,
  );
  const rayWorldOrigin = houseGroup.localToWorld(rayLocalOrigin);
  const rayWorldDir = new THREE.Vector3(-nx, 0, -nz).applyQuaternion(qWorld).normalize();

  const rc = new THREE.Raycaster(rayWorldOrigin, rayWorldDir);
  const surfHits = rc.intersectObject(hitMesh, false);
  let posLocal = new THREE.Vector3(probePostX, clampedY - centerOffset.y, probePostZ);
  if (surfHits.length > 0) {
    const spLocal = houseGroup.worldToLocal(surfHits[0].point.clone());
    const offsetOut = partKind === 'lantern' ? -0.04 : partKind === 'door' ? 0.01 : 0.005;
    posLocal = new THREE.Vector3(
      face === 'left' || face === 'right' ? spLocal.x + nx * offsetOut : probePostX,
      clampedY - centerOffset.y,
      face === 'front' || face === 'back' ? spLocal.z + nz * offsetOut : probePostZ,
    );
  }

  const outAxis = (partGrp.userData.outAxis as string) || 'z';
  const rotY =
    outAxis === 'x'
      ? face === 'left'
        ? Math.PI
        : face === 'right'
          ? 0
          : face === 'front'
            ? -Math.PI * 0.5
            : Math.PI * 0.5
      : ryZ;

  return {
    valid: !overlap,
    overlap,
    reason,
    wall: wallKey,
    face,
    u: +clampedU.toFixed(3),
    y: +clampedY.toFixed(3),
    posLocal,
    rotY,
  };
}

export function randomizeParams(baseParams: Partial<HouseParams>): HouseParams {
  const p = mergeParams(baseParams);
  const seed = Math.floor(Math.random() * 99999) + 1;
  const r = mulberry32(seed);
  const palKeys = Object.keys(PALETTES) as PaletteKey[];
  const palKey = palKeys[Math.floor(r() * palKeys.length)];
  const pal = PALETTES[palKey];

  p.seed = seed;
  p.width = +(1.9 + r() * 1.1).toFixed(2);
  p.depth = +(1.8 + r() * 0.9).toFixed(2);
  p.height1 = +(1.6 + r() * 0.7).toFixed(2);
  p.floors = r() > 0.25 ? 2 : 1;
  p.gable1 = r() > 0.4;
  p.gable2 = r() > 0.4;
  p.floorTrim = r() > 0.35;
  p.upperScale = +(0.65 + r() * 0.45).toFixed(2);
  p.upperWidthScale = r() > 0.72 ? +(0.68 + r() * 0.52).toFixed(2) : 1;
  p.upperHeight = +(1.5 + r() * 0.85).toFixed(2);
  p.upperOffsetX = 0;
  p.upperOffsetZ = 0;
  p.terraceEnabled = p.floors === 2 && !p.gable1 && (p.upperWidthScale < 0.92 || p.upperScale < 0.92);
  p.balconyDoorEnabled = true;
  p.wingEnabled = r() > 0.2;
  p.wingSide = r() > 0.5 ? 'right' : 'left';
  p.wingRoofType = r() > 0.65 ? 'pitched' : 'shed';
  p.wingWidth = +(0.95 + r() * 0.55).toFixed(2);
  p.wingDepth = +(1.15 + r() * 0.55).toFixed(2);
  p.wingHeight = +(1.15 + r() * 0.45).toFixed(2);
  p.cornerRoundness = r() > 0.7 ? +(0.35 + r() * 0.55).toFixed(2) : 0;
  p.ridgeAxis = r() > 0.72 ? 'x' : 'z';
  p.porchEnabled = r() > 0.72;
  p.porchSide = (['left', 'center', 'right'] as const)[Math.floor(r() * 3)];
  p.dormerEnabled = r() > 0.68;
  p.leanX = +((r() - 0.5) * 0.22).toFixed(3);
  p.leanZ = +((r() - 0.5) * 0.18).toFixed(3);
  p.flare = +(0.08 + r() * 0.16).toFixed(3);
  p.bulge = +(0.04 + r() * 0.08).toFixed(3);
  p.wobble = +(0.035 + r() * 0.045).toFixed(3);
  p.roofPitch = +(1.05 + r() * 0.65).toFixed(2);
  p.roofSag = +(0.06 + r() * 0.14).toFixed(3);
  p.roofTileStyle = r() > 0.68 ? 'barrel' : 'flat';
  p.roofTrimThick = p.cornerRoundness > 0.2 ? 0.65 : 0;
  p.shingleRows = 3 + Math.floor(r() * 3);
  p.shingleChaos = +(0.25 + r() * 0.45).toFixed(2);
  p.chimneyEnabled = r() > 0.15;
  p.chimneySide = (['left', 'right', 'back'] as const)[Math.floor(r() * 3)];
  p.chimneyBend = +(0.25 + r() * 0.45).toFixed(2);
  p.balconyEnabled = p.floors === 2 && r() > 0.25;
  p.doorSide = p.porchEnabled && r() > 0.3 ? 'porch' : p.wingEnabled && r() > 0.35 ? 'wing' : 'front';
  p.windowCount = 3 + Math.floor(r() * 3);
  p.windowSkew = +(0.02 + r() * 0.08).toFixed(3);
  p.signEnabled = r() > 0.3;
  p.lanternEnabled = r() > 0.2;
  if (p.preset === 'open_barn') {
    p.floor1WallStyle = (['half_open', 'open_posts', 'semi_open'] as const)[Math.floor(r() * 3)];
    p.openWallKneeHeight = +(0.26 + r() * 0.26).toFixed(2);
    p.openWallRails = 1 + Math.floor(r() * 3);
    p.feedTroughEnabled = r() > 0.2;
    p.floors = r() > 0.65 ? 2 : 1;
    p.balconyEnabled = p.floors === 2 && r() > 0.4;
    p.plinthEnabled = false;
    p.quoinsCount = 0;
  } else {
    p.floor1WallStyle = 'solid';
  }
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
