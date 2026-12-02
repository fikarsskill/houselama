import * as THREE from 'three';
import {
  buildHouse,
  mergeParams,
  randomizeParams,
} from '../src/engine/houseMaker';
import {
  DEFAULT_TOPOLOGY_CONFIG,
  TOPOLOGY_PRESETS,
  applyTopologyAutomation,
} from '../src/engine/topologyOptimizer';
import {
  RUMAH_PALETTES,
  RUMAH_SLIDERS,
  RUMAH_SPAREPARTS,
  RUMAH_STYLES,
  exportStyleAsJson,
  parseImportedStyleJson,
} from '../src/rumah';
import type {
  HouseParams,
  PaletteKey,
  PartKind,
  PresetKey,
  TopologyConfig,
  TopologyPresetKey,
} from '../src/engine/types';

// ChubbyEditor classic-script globals (loaded in ChubbyEditor.html before housemaker.js)
declare const scene: THREE.Scene | undefined;
declare const cam: THREE.Camera | undefined;
declare const renderer: THREE.WebGLRenderer | undefined;
declare const view: HTMLElement | undefined;
declare const objs: THREE.Object3D[] | undefined;
declare const sel: THREE.Object3D | null | undefined;
declare const target: THREE.Vector3 | undefined;
declare const tc:
  | {
      dragging?: boolean;
      object?: THREE.Object3D | null;
      detach?: () => void;
      dispatchEvent?: (ev: { type: string }) => void;
    }
  | null
  | undefined;
declare function select(o: THREE.Object3D | null): void;
declare function refresh(): void;

declare global {
  interface Window {
    select?: (o: THREE.Object3D | null) => void;
    refresh?: () => void;
    __objSync?: (tab: string) => void;
    __houseMakerAPI?: {
      build: (params?: Partial<HouseParams>, opts?: SpawnOptions) => THREE.Group;
      spawnAt: (x: number, y: number, z: number) => THREE.Group | null;
      getParams: () => HouseParams;
      setParams: (next: Partial<HouseParams>) => void;
    };
  }
}

interface SpawnOptions {
  topoPreset?: TopologyPresetKey;
  scaleMul?: number;
  mergeMeshes?: boolean;
  autoFlat?: boolean;
}

interface SavedHouseMeta {
  version: number;
  params: HouseParams;
  topoPreset: TopologyPresetKey;
  scaleMul: number;
  mergeMeshes: boolean;
  autoFlat: boolean;
}

const PRESET_ORDER: PresetKey[] = [
  'tavern',
  'nogable',
  'cottage',
  'witch',
  'shop',
  'barn',
  'open_barn',
  'clay_cottage',
];

const PALETTE_ORDER: PaletteKey[] = [
  'tavern',
  'witch',
  'cottage',
  'nordic',
  'medit',
  'clay_pastoral',
];

const SPAREPART_KINDS: {
  kind: Exclude<PartKind, 'wing' | 'porch' | 'floor1' | 'floor2'>;
  label: string;
}[] = [
  { kind: 'door', label: 'Pintu' },
  { kind: 'window', label: 'Jendela' },
  { kind: 'chimney', label: 'Cerobong' },
  { kind: 'balcony', label: 'Balkon' },
  { kind: 'sign', label: 'Papan Nama' },
  { kind: 'lantern', label: 'Lentera' },
];

function getScene(): THREE.Scene | null {
  return typeof scene !== 'undefined' ? scene : null;
}
function getCam(): THREE.Camera | null {
  return typeof cam !== 'undefined' ? cam : null;
}
function getRenderer(): THREE.WebGLRenderer | null {
  return typeof renderer !== 'undefined' ? renderer : null;
}
function getView(): HTMLElement | null {
  return (typeof view !== 'undefined' ? view : null) || document.getElementById('view');
}
function getObjs(): THREE.Object3D[] | null {
  return typeof objs !== 'undefined' ? objs : null;
}
function getSel(): THREE.Object3D | null {
  return typeof sel !== 'undefined' ? sel : null;
}
function getTc() {
  return typeof tc !== 'undefined' ? tc : null;
}
function callSelect(o: THREE.Object3D | null) {
  if (typeof window.select === 'function') window.select(o);
  else if (typeof select === 'function') select(o);
}
function callRefresh() {
  if (typeof window.refresh === 'function') window.refresh();
  else if (typeof refresh === 'function') refresh();
}

function disposeGroupGeometries(obj: THREE.Object3D) {
  obj.traverse((ch) => {
    const m = ch as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      m.geometry.dispose();
    }
  });
}

function mergeHouseMeshesByMaterial(
  group: THREE.Group,
  params: HouseParams,
): { bodyCount: number; glowCount: number } {
  group.updateMatrixWorld(true);

  const buckets = {
    body: {
      pos: [] as number[],
      nor: [] as number[],
      col: [] as number[],
      idx: [] as number[],
      count: 0,
    },
    glow: {
      pos: [] as number[],
      nor: [] as number[],
      col: [] as number[],
      idx: [] as number[],
      count: 0,
    },
  };

  const tmpV = new THREE.Vector3();
  const tmpN = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  const toDispose: THREE.BufferGeometry[] = [];

  group.traverse((ch) => {
    const m = ch as THREE.Mesh;
    if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;

    const g = m.geometry;
    toDispose.push(g);

    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const firstMat = mats[0] as THREE.MeshStandardMaterial | undefined;
    const isGlow = Boolean(
      firstMat &&
        firstMat.emissive &&
        firstMat.emissive.r + firstMat.emissive.g + firstMat.emissive.b > 0.01 &&
        firstMat.emissiveIntensity > 0.01,
    );
    const targetBucket = isGlow ? buckets.glow : buckets.body;

    const pAttr = g.attributes.position;
    const nAttr = g.attributes.normal;
    const cAttr = g.attributes.color;
    const iAttr = g.index;
    const vCount = pAttr.count;
    if (!vCount) return;

    const mw = m.matrixWorld;
    nm.getNormalMatrix(mw);
    const flipWinding = mw.determinant() < 0;
    const baseVert = targetBucket.pos.length / 3;

    for (let i = 0; i < vCount; i++) {
      tmpV.set(pAttr.getX(i), pAttr.getY(i), pAttr.getZ(i)).applyMatrix4(mw);
      targetBucket.pos.push(tmpV.x, tmpV.y, tmpV.z);

      if (nAttr) {
        tmpN.set(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i)).applyMatrix3(nm).normalize();
        targetBucket.nor.push(tmpN.x, tmpN.y, tmpN.z);
      } else {
        targetBucket.nor.push(0, 1, 0);
      }

      if (cAttr) {
        targetBucket.col.push(cAttr.getX(i), cAttr.getY(i), cAttr.getZ(i));
      } else {
        targetBucket.col.push(1, 1, 1);
      }
    }

    const totalIdx = iAttr ? iAttr.count : vCount;
    for (let k = 0; k + 2 < totalIdx; k += 3) {
      const a = baseVert + (iAttr ? iAttr.getX(k) : k);
      const b = baseVert + (iAttr ? iAttr.getX(k + 1) : k + 1);
      const c = baseVert + (iAttr ? iAttr.getX(k + 2) : k + 2);
      if (flipWinding) {
        targetBucket.idx.push(a, c, b);
      } else {
        targetBucket.idx.push(a, b, c);
      }
    }
    targetBucket.count++;
  });

  while (group.children.length > 0) {
    group.remove(group.children[0]);
  }
  for (const g of toDispose) {
    g.dispose();
  }

  const clay = Boolean(params.clayMode);

  if (buckets.body.pos.length > 0 && buckets.body.idx.length > 0) {
    const bodyGeom = new THREE.BufferGeometry();
    bodyGeom.setAttribute('position', new THREE.Float32BufferAttribute(buckets.body.pos, 3));
    bodyGeom.setAttribute('normal', new THREE.Float32BufferAttribute(buckets.body.nor, 3));
    bodyGeom.setAttribute('color', new THREE.Float32BufferAttribute(buckets.body.col, 3));
    bodyGeom.setIndex(buckets.body.idx);
    bodyGeom.computeBoundingBox();
    bodyGeom.computeBoundingSphere();

    const bodyMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: clay ? 0.9 : 0.85,
      metalness: 0.04,
    });
    const bodyMesh = new THREE.Mesh(bodyGeom, bodyMat);
    bodyMesh.name = 'Rumah_Body';
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    group.add(bodyMesh);
  }

  if (buckets.glow.pos.length > 0 && buckets.glow.idx.length > 0) {
    const glowGeom = new THREE.BufferGeometry();
    glowGeom.setAttribute('position', new THREE.Float32BufferAttribute(buckets.glow.pos, 3));
    glowGeom.setAttribute('normal', new THREE.Float32BufferAttribute(buckets.glow.nor, 3));
    glowGeom.setAttribute('color', new THREE.Float32BufferAttribute(buckets.glow.col, 3));
    glowGeom.setIndex(buckets.glow.idx);
    glowGeom.computeBoundingBox();
    glowGeom.computeBoundingSphere();

    const glowMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.35,
      metalness: 0.05,
      emissive: new THREE.Color(params.colorWindow || '#ffbe5c'),
      emissiveIntensity: clay ? 0 : 0.65,
    });
    const glowMesh = new THREE.Mesh(glowGeom, glowMat);
    glowMesh.name = 'Rumah_Glow';
    glowMesh.castShadow = false;
    glowMesh.receiveShadow = true;
    group.add(glowMesh);
  }

  return { bodyCount: buckets.body.count, glowCount: buckets.glow.count };
}

function sanitizeHouseForChubby(
  group: THREE.Group,
  params: HouseParams,
  topoPreset: TopologyPresetKey,
  scaleMul: number,
  mergeMeshes: boolean,
  autoFlat: boolean,
) {
  group.traverse((ch) => {
    if (ch !== group && ch.userData) {
      delete ch.userData.frameGroup;
      delete ch.userData.wallMeta;
      delete ch.userData.wallMeshes;
      delete ch.userData.obstacles;
    }
    const m = ch as THREE.Mesh;
    if (m.isMesh && m.material) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        if (mat && mat.userData && mat.userData._origHighlight) {
          delete mat.userData._origHighlight;
        }
      }
    }
  });

  const meta: SavedHouseMeta = {
    version: 2,
    params: JSON.parse(JSON.stringify(params)) as HouseParams,
    topoPreset,
    scaleMul,
    mergeMeshes,
    autoFlat,
  };

  group.userData = {
    houseMaker: meta,
    ...(autoFlat ? { flatPre: 'house' } : {}),
  };
}

function resolveTopoConfig(presetKey: TopologyPresetKey): TopologyConfig {
  const preset = TOPOLOGY_PRESETS[presetKey] || TOPOLOGY_PRESETS.clean_quad;
  return {
    ...DEFAULT_TOPOLOGY_CONFIG,
    ...preset.config,
    preset: presetKey,
  };
}

function buildHouseForChubby(
  rawParams: Partial<HouseParams>,
  opts: SpawnOptions = {},
): { group: THREE.Group; info: { verts: number; faces: number; parts: number; ms: number } } {
  const t0 = performance.now();
  const params = mergeParams(rawParams);
  const topoPreset = opts.topoPreset || 'clean_quad';
  const scaleMul = Number.isFinite(opts.scaleMul) ? Number(opts.scaleMul) : 1.0;
  const mergeMeshes = opts.mergeMeshes !== false;
  const autoFlat = opts.autoFlat !== false;

  const group = buildHouse(params);
  const topoCfg = resolveTopoConfig(topoPreset);

  let cleanFaces = 0;
  let cleanVerts = 0;
  if (topoCfg.enabled) {
    const res = applyTopologyAutomation(group, topoCfg);
    cleanFaces = res.stats.cleanFaces;
    cleanVerts = res.stats.cleanVertices;
  } else {
    group.traverse((ch) => {
      const m = ch as THREE.Mesh;
      if (m.isMesh && m.geometry && m.geometry.attributes.position) {
        const g = m.geometry;
        cleanVerts += g.attributes.position.count;
        cleanFaces += Math.floor((g.index ? g.index.count : g.attributes.position.count) / 3);
      }
    });
  }

  if (mergeMeshes) {
    mergeHouseMeshesByMaterial(group, params);
  }

  let parts = 0;
  group.traverse((ch) => {
    if ((ch as THREE.Mesh).isMesh) parts++;
  });

  sanitizeHouseForChubby(group, params, topoPreset, scaleMul, mergeMeshes, autoFlat);

  const label = RUMAH_STYLES[params.preset]?.label || 'Rumah';
  group.name = label;
  group.scale.setScalar(scaleMul);

  return {
    group,
    info: {
      verts: cleanVerts,
      faces: cleanFaces,
      parts,
      ms: Math.round(performance.now() - t0),
    },
  };
}

function findHouseRoot(obj: THREE.Object3D | null): THREE.Group | null {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (curr.userData && curr.userData.houseMaker) {
      return curr as THREE.Group;
    }
    curr = curr.parent;
  }
  return null;
}

function getSelectedHouse(): THREE.Group | null {
  return findHouseRoot(getSel());
}

function ensureHouseTabUI(): HTMLElement | null {
  const existingPane = document.getElementById('obj-pane-house');
  if (existingPane) return existingPane;

  const modesBar = document.getElementById('obj-modes');
  const tabObj = document.getElementById('tab-obj');
  if (!modesBar || !tabObj) return null;

  let btn = modesBar.querySelector('button[data-om="house"]') as HTMLButtonElement | null;
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.om = 'house';
    btn.textContent = 'Rumah';
    modesBar.appendChild(btn);
  }

  const pane = document.createElement('div');
  pane.id = 'obj-pane-house';
  pane.hidden = true;
  tabObj.appendChild(pane);

  const prevSync = window.__objSync;
  window.__objSync = function (tab: string) {
    if (prevSync) prevSync(tab);
    const om = document.body.dataset.om || localStorage.getItem('chubby_obj_mode') || 'wand';
    const isHouse = tab === 'obj' && om === 'house';
    pane.hidden = !isHouse;
    if (btn) btn.classList.toggle('on', om === 'house');
  };

  btn.addEventListener('click', () => {
    try {
      localStorage.setItem('chubby_obj_mode', 'house');
    } catch {
      // ignore storage errors
    }
    document.body.dataset.om = 'house';
    const allBtns = modesBar.querySelectorAll('button');
    allBtns.forEach((b) => b.classList.toggle('on', b === btn));
    ['wand', 'import', 'template', 'library'].forEach((id) => {
      const p = document.getElementById('obj-pane-' + id);
      if (p) p.hidden = true;
    });
    pane.hidden = false;
    if (window.__objSync) window.__objSync(document.body.dataset.tab || 'obj');
  });

  return pane;
}

function injectStyles() {
  if (document.getElementById('hm_chubby_css')) return;
  const css = document.createElement('style');
  css.id = 'hm_chubby_css';
  css.textContent = `
#hm_root{font-size:12px}
#hm_root .hm_sec{border:1px solid var(--line);border-radius:8px;padding:7px 8px;margin:7px 0;background:color-mix(in srgb,var(--bg) 55%,transparent)}
#hm_root details.hm_sec{padding:0;overflow:hidden}
#hm_root details.hm_sec>summary{padding:7px 8px;font-size:12px;font-weight:600;list-style:none;display:flex;align-items:center;justify-content:space-between;cursor:pointer}
#hm_root details.hm_sec>summary::after{content:"▸";opacity:.6;font-size:11px}
#hm_root details.hm_sec[open]>summary::after{content:"▾"}
#hm_root .hm_body{padding:4px 8px 8px;border-top:1px solid var(--line)}
#hm_root .hm_grid2{display:grid;grid-template-columns:1fr 1fr;gap:4px}
#hm_root .hm_grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:3px}
#hm_root .hm_btn{min-height:30px;padding:4px 6px;font-size:11px;font-weight:600;text-align:center}
#hm_root .hm_btn.pri{background:var(--acc);color:var(--onacc);border-color:var(--acc)}
#hm_root .hm_btn.amb{background:#d97706;color:#fff;border-color:#d97706}
#hm_root .hm_btn:disabled{opacity:.45;cursor:not-allowed;transform:none}
#hm_root .hm_seg{display:flex;gap:3px;flex:1;justify-content:flex-end}
#hm_root .hm_seg button{min-height:26px;padding:2px 7px;font-size:11px}
#hm_root .hm_srow{margin:5px 0}
#hm_root .hm_shd{display:flex;justify-content:space-between;font-size:11px;margin-bottom:2px}
#hm_root .hm_shd span:last-child{font-family:monospace;opacity:.85}
#hm_root .hm_srow input[type=range]{width:100%;margin:0}
#hm_root .hm_togs{display:grid;grid-template-columns:1fr 1fr;gap:3px 6px;margin:4px 0}
#hm_root .hm_togs label{font-size:11px;display:flex;align-items:center;gap:4px;margin:0;cursor:pointer}
#hm_root .hm_cols{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:5px}
#hm_root .hm_col{display:flex;align-items:center;justify-content:space-between;gap:4px;border:1px solid var(--line);border-radius:5px;padding:3px 6px;background:var(--bg);font-size:11px}
#hm_root .hm_col input[type=color]{width:24px;height:18px;border:0;padding:0;background:transparent;cursor:pointer}
#hm_root .hm_stat{font:11px/1.4 monospace;white-space:pre-wrap;margin:6px 0 0;opacity:.9}
#hm_root .hm_selbox{font-size:11px;padding:5px 7px;border-radius:6px;border:1px solid var(--line);background:var(--bg);margin-bottom:6px}
#hm_root .hm_selbox.active{border-color:var(--acc);background:color-mix(in srgb,var(--acc) 12%,var(--bg))}
#hm_root .hm_lbl{font-size:11px;font-weight:600;margin:6px 0 3px;opacity:.85}
`;
  document.head.appendChild(css);
}

function initChubbyHouseMaker() {
  const pane = ensureHouseTabUI();
  if (!pane || typeof THREE === 'undefined') return;

  injectStyles();

  let stateParams: HouseParams = mergeParams(RUMAH_STYLES.tavern.patch);
  let stateTopo: TopologyPresetKey = 'clean_quad';
  let stateScale = 1.0;
  let stateMerge = true;
  let stateAutoFlat = true;
  let counter = 0;
  let liveTimer: number | null = null;
  let syncingFromSelection = false;

  pane.innerHTML = `
<div id="hm_root">
  <p class="hint">Generator rumah chubby prosedural (gaya Tavern, Cottage, Kandang Sapi, Clay, dll). Ketuk terrain kosong untuk menaruh rumah, atau ketuk rumah yang sudah ada untuk mengeditnya.</p>
  <div id="hm_selbox" class="hm_selbox">Mode: Siap taruh rumah baru</div>
  <div class="hm_sec">
    <label class="chk"><input type="checkbox" id="hm_tap" checked> Ketuk terrain untuk taruh rumah</label>
    <label class="chk"><input type="checkbox" id="hm_live" checked> Live update rumah terpilih</label>
    <div class="hm_grid2" style="margin-top:6px">
      <button type="button" id="hm_spawn" class="hm_btn pri">Taruh di Tengah</button>
      <button type="button" id="hm_update" class="hm_btn" disabled>Update Terpilih</button>
    </div>
    <div class="hm_grid2" style="margin-top:4px">
      <button type="button" id="hm_rand" class="hm_btn amb">Acak OP!</button>
      <button type="button" id="hm_reset" class="hm_btn">Reset Preset</button>
    </div>
  </div>

  <div class="hm_sec">
    <div class="hm_srow">
      <div class="hm_shd"><span>Skala Ukuran</span><span id="hm_scl_v">1.00x</span></div>
      <input type="range" id="hm_scl" min="0.4" max="3.0" step="0.05" value="1.0">
    </div>
    <div class="row">
      <label style="width:auto">Topologi</label>
      <select id="hm_topo" style="flex:1">
        <option value="clean_quad">Clean Quad (Halus &amp; Rapi)</option>
        <option value="game_lowpoly">Game Low-Poly (Ringan)</option>
        <option value="original">Original (Triangle)</option>
        <option value="precision_cad">Precision CAD</option>
      </select>
    </div>
    <label class="chk"><input type="checkbox" id="hm_merge" checked> Gabung mesh (hemat 2 draw call)</label>
    <label class="chk"><input type="checkbox" id="hm_flat" checked> Ratakan tanah otomatis (flatPre: Rumah)</label>
  </div>

  <div class="hm_sec">
    <div class="hm_lbl" style="margin-top:0">Preset Gaya Bangunan</div>
    <div id="hm_presets" class="hm_grid2"></div>
  </div>

  <details class="hm_sec" open>
    <summary>Bentuk, Lantai &amp; Kandang</summary>
    <div class="hm_body" id="hm_sec_shape"></div>
  </details>

  <details class="hm_sec">
    <summary>Atap &amp; Genteng 3D</summary>
    <div class="hm_body" id="hm_sec_roof"></div>
  </details>

  <details class="hm_sec">
    <summary>Detail Arsitektur</summary>
    <div class="hm_body" id="hm_sec_detail"></div>
  </details>

  <details class="hm_sec">
    <summary>Varian Sparepart</summary>
    <div class="hm_body" id="hm_sec_parts"></div>
  </details>

  <details class="hm_sec">
    <summary>Warna &amp; Mode Clay</summary>
    <div class="hm_body" id="hm_sec_color"></div>
  </details>

  <details class="hm_sec">
    <summary>Ekspor / Impor Gaya .JSON</summary>
    <div class="hm_body">
      <div class="hm_grid2">
        <button type="button" id="hm_expjson" class="hm_btn">Ekspor .JSON</button>
        <button type="button" id="hm_impjson" class="hm_btn">Impor .JSON</button>
      </div>
      <input type="file" id="hm_jsonfile" accept=".json,application/json" hidden>
    </div>
  </details>

  <pre id="hm_msg" class="hm_stat"></pre>
</div>
`;

  const $ = (id: string) => document.getElementById(id);
  const msgEl = $('hm_msg') as HTMLElement;
  const selBoxEl = $('hm_selbox') as HTMLElement;
  const updateBtn = $('hm_update') as HTMLButtonElement;

  function say(text: string, isErr = false) {
    if (!msgEl) return;
    msgEl.textContent = text;
    msgEl.style.color = isErr ? '#e5484d' : '';
  }

  function applyScaleAndMetaToInputs() {
    const sclEl = $('hm_scl') as HTMLInputElement | null;
    const sclV = $('hm_scl_v');
    if (sclEl) sclEl.value = String(stateScale);
    if (sclV) sclV.textContent = stateScale.toFixed(2) + 'x';
    const topoEl = $('hm_topo') as HTMLSelectElement | null;
    if (topoEl) topoEl.value = stateTopo;
    const mergeEl = $('hm_merge') as HTMLInputElement | null;
    if (mergeEl) mergeEl.checked = stateMerge;
    const flatEl = $('hm_flat') as HTMLInputElement | null;
    if (flatEl) flatEl.checked = stateAutoFlat;
  }

  function renderPresetButtons() {
    const box = $('hm_presets');
    if (!box) return;
    box.innerHTML = '';
    for (const key of PRESET_ORDER) {
      const st = RUMAH_STYLES[key];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hm_btn' + (stateParams.preset === key ? ' pri' : '');
      b.textContent = st.label;
      b.title = st.description;
      b.onclick = () => {
        stateParams = mergeParams(st.patch);
        renderAllDynamicControls();
        onParamsEdited();
      };
      box.appendChild(b);
    }
  }

  function checkCondition(cond?: string): boolean {
    if (!cond) return true;
    if (cond === 'floors2') return stateParams.floors === 2;
    if (cond === 'chimney') return stateParams.chimneyEnabled;
    if (cond === 'wing') return stateParams.wingEnabled;
    if (cond === 'porch') return stateParams.porchEnabled;
    if (cond === 'openWall') return (stateParams.floor1WallStyle || 'solid') !== 'solid';
    if (cond === 'openKneeWall') {
      return (
        stateParams.floor1WallStyle === 'half_open' ||
        stateParams.floor1WallStyle === 'semi_open'
      );
    }
    return true;
  }

  function createSegRow(
    labelText: string,
    items: { value: string | number; label: string }[],
    current: string | number,
    onPick: (val: string | number) => void,
  ): HTMLElement {
    const row = document.createElement('div');
    row.className = 'row';
    const lbl = document.createElement('span');
    lbl.style.cssText = 'font-size:11px;flex:1';
    lbl.textContent = labelText;
    const seg = document.createElement('div');
    seg.className = 'hm_seg';
    for (const it of items) {
      const b = document.createElement('button');
      b.type = 'button';
      if (current === it.value) b.className = 'on';
      b.textContent = it.label;
      b.onclick = () => onPick(it.value);
      seg.appendChild(b);
    }
    row.append(lbl, seg);
    return row;
  }

  function createSliderEl(
    label: string,
    val: number,
    min: number,
    max: number,
    step: number,
    isInt: boolean | undefined,
    onVal: (v: number) => void,
  ): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'hm_srow';
    const hd = document.createElement('div');
    hd.className = 'hm_shd';
    const lSpan = document.createElement('span');
    lSpan.textContent = label;
    const vSpan = document.createElement('span');
    vSpan.textContent = isInt ? String(Math.round(val)) : val.toFixed(2);
    hd.append(lSpan, vSpan);

    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(val);
    inp.oninput = () => {
      const n = isInt ? parseInt(inp.value, 10) : parseFloat(inp.value);
      vSpan.textContent = isInt ? String(Math.round(n)) : n.toFixed(2);
      onVal(n);
    };

    wrap.append(hd, inp);
    return wrap;
  }

  function renderSchemaSection(secId: 'shape' | 'roof' | 'detail') {
    const container = $('hm_sec_' + secId);
    if (!container) return;
    container.innerHTML = '';

    const sec = RUMAH_SLIDERS.sections.find((s) => s.id === secId);
    if (!sec) return;

    if (secId === 'shape') {
      container.appendChild(
        createSegRow(
          'Jumlah Lantai',
          [
            { value: 1, label: '1 Lantai' },
            { value: 2, label: '2 Lantai' },
          ],
          stateParams.floors,
          (v) => {
            stateParams = { ...stateParams, floors: Number(v) };
            renderAllDynamicControls();
            onParamsEdited();
          },
        ),
      );
      container.appendChild(
        createSegRow(
          'Arah Atap',
          [
            { value: 'z', label: 'Depan' },
            { value: 'x', label: 'Samping' },
          ],
          stateParams.ridgeAxis,
          (v) => {
            stateParams = { ...stateParams, ridgeAxis: v as 'x' | 'z' };
            renderAllDynamicControls();
            onParamsEdited();
          },
        ),
      );

      const doorOpts: { value: string; label: string }[] = [{ value: 'front', label: 'Depan' }];
      if (stateParams.wingEnabled) doorOpts.push({ value: 'wing', label: 'Sayap' });
      if (stateParams.porchEnabled) doorOpts.push({ value: 'porch', label: 'Serambi' });
      container.appendChild(
        createSegRow('Posisi Pintu', doorOpts, stateParams.doorSide, (v) => {
          stateParams = { ...stateParams, doorSide: v as HouseParams['doorSide'] };
          renderAllDynamicControls();
          onParamsEdited();
        }),
      );

      const wallLbl = document.createElement('div');
      wallLbl.className = 'hm_lbl';
      wallLbl.textContent = 'Dinding Lantai 1';
      container.appendChild(wallLbl);

      const wallGrid = document.createElement('div');
      wallGrid.className = 'hm_grid4';
      const wsList: [HouseParams['floor1WallStyle'], string][] = [
        ['solid', 'Penuh'],
        ['half_open', '1/2 Buka'],
        ['open_posts', 'Tiang'],
        ['semi_open', 'Kandang'],
      ];
      for (const [ws, lbl] of wsList) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'hm_btn' + ((stateParams.floor1WallStyle || 'solid') === ws ? ' pri' : '');
        b.textContent = lbl;
        b.onclick = () => {
          stateParams = { ...stateParams, floor1WallStyle: ws };
          renderAllDynamicControls();
          onParamsEdited();
        };
        wallGrid.appendChild(b);
      }
      container.appendChild(wallGrid);
    }

    if (secId === 'roof') {
      container.appendChild(
        createSegRow(
          'Model Genteng',
          [
            { value: 'flat', label: 'Datar' },
            { value: 'barrel', label: 'Barrel' },
            { value: 'scallop', label: 'Sisik' },
          ],
          stateParams.roofTileStyle,
          (v) => {
            stateParams = { ...stateParams, roofTileStyle: v as HouseParams['roofTileStyle'] };
            renderAllDynamicControls();
            onParamsEdited();
          },
        ),
      );
    }

    if (sec.toggles && sec.toggles.length) {
      const togs = document.createElement('div');
      togs.className = 'hm_togs';
      for (const tg of sec.toggles) {
        if (!checkCondition(tg.condition)) continue;
        const lbl = document.createElement('label');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = Boolean(stateParams[tg.prop]);
        cb.onchange = () => {
          stateParams = { ...stateParams, [tg.prop]: cb.checked };
          renderAllDynamicControls();
          onParamsEdited();
        };
        const sp = document.createElement('span');
        sp.textContent = tg.label;
        lbl.append(cb, sp);
        togs.appendChild(lbl);
      }
      if (togs.children.length) container.appendChild(togs);
    }

    if (secId === 'shape' && stateParams.wingEnabled) {
      container.appendChild(
        createSegRow(
          'Sisi Sayap',
          [
            { value: 'left', label: 'Kiri' },
            { value: 'right', label: 'Kanan' },
          ],
          stateParams.wingSide,
          (v) => {
            stateParams = { ...stateParams, wingSide: v as 'left' | 'right' };
            renderAllDynamicControls();
            onParamsEdited();
          },
        ),
      );
      container.appendChild(
        createSegRow(
          'Atap Sayap',
          [
            { value: 'shed', label: 'Shed' },
            { value: 'pitched', label: 'Pelana' },
          ],
          stateParams.wingRoofType,
          (v) => {
            stateParams = { ...stateParams, wingRoofType: v as 'shed' | 'pitched' };
            renderAllDynamicControls();
            onParamsEdited();
          },
        ),
      );
    }

    if (secId === 'shape' && stateParams.porchEnabled) {
      container.appendChild(
        createSegRow(
          'Posisi Serambi',
          [
            { value: 'left', label: 'Kiri' },
            { value: 'center', label: 'Tengah' },
            { value: 'right', label: 'Kanan' },
          ],
          stateParams.porchSide,
          (v) => {
            stateParams = { ...stateParams, porchSide: v as 'left' | 'center' | 'right' };
            renderAllDynamicControls();
            onParamsEdited();
          },
        ),
      );
    }

    for (const sl of sec.sliders) {
      if (!checkCondition(sl.condition)) continue;
      const curVal = Number(stateParams[sl.prop] ?? sl.min);
      container.appendChild(
        createSliderEl(sl.label, curVal, sl.min, sl.max, sl.step, sl.isInt, (nv) => {
          stateParams = { ...stateParams, [sl.prop]: nv };
          onParamsEdited();
        }),
      );
    }
  }

  function renderSparepartsSection() {
    const container = $('hm_sec_parts');
    if (!container) return;
    container.innerHTML = '';

    const overrides = stateParams.partOverrides || {};
    for (const cat of SPAREPART_KINDS) {
      const list = RUMAH_SPAREPARTS[cat.kind] || [];
      if (!list.length) continue;

      const key = cat.kind === 'window' ? 'window-0' : cat.kind;
      const curVariant = overrides[key]?.variant || list[0].id;

      const row = document.createElement('div');
      row.className = 'row';
      const lbl = document.createElement('label');
      lbl.style.cssText = 'width:72px;font-size:11px';
      lbl.textContent = cat.label;

      const selEl = document.createElement('select');
      selEl.style.flex = '1';
      for (const v of list) {
        const opt = document.createElement('option');
        opt.value = v.id;
        opt.textContent = v.name;
        selEl.appendChild(opt);
      }
      selEl.value = curVariant;
      selEl.onchange = () => {
        const nextOv = { ...(stateParams.partOverrides || {}) };
        if (cat.kind === 'window') {
          for (let wi = 0; wi < 6; wi++) {
            const wk = 'window-' + wi;
            nextOv[wk] = { ...(nextOv[wk] || {}), variant: selEl.value };
          }
        } else {
          nextOv[cat.kind] = { ...(nextOv[cat.kind] || {}), variant: selEl.value };
        }
        stateParams = { ...stateParams, partOverrides: nextOv };
        onParamsEdited();
      };

      row.append(lbl, selEl);
      container.appendChild(row);
    }
  }

  function renderColorSection() {
    const container = $('hm_sec_color');
    if (!container) return;
    container.innerHTML = '';

    const clayLbl = document.createElement('label');
    clayLbl.className = 'chk';
    const clayCb = document.createElement('input');
    clayCb.type = 'checkbox';
    clayCb.checked = Boolean(stateParams.clayMode);
    clayCb.onchange = () => {
      stateParams = { ...stateParams, clayMode: clayCb.checked };
      renderColorSection();
      onParamsEdited();
    };
    const claySpan = document.createElement('span');
    claySpan.textContent = ' Mode Clay (Tanpa Warna)';
    clayLbl.append(clayCb, claySpan);
    container.appendChild(clayLbl);

    const palLbl = document.createElement('div');
    palLbl.className = 'hm_lbl';
    palLbl.textContent = 'Palet Warna';
    container.appendChild(palLbl);

    const palGrid = document.createElement('div');
    palGrid.className = 'hm_grid2';
    for (const pk of PALETTE_ORDER) {
      const pal = RUMAH_PALETTES[pk];
      const b = document.createElement('button');
      b.type = 'button';
      b.className =
        'hm_btn' + (stateParams.palette === pk && !stateParams.clayMode ? ' pri' : '');
      b.style.cssText = 'display:flex;align-items:center;gap:5px;text-align:left';
      const sw = document.createElement('span');
      sw.style.cssText =
        'width:10px;height:10px;border-radius:2px;flex:none;border:1px solid rgba(255,255,255,.3);background:' +
        pal.colorRoof;
      const nm = document.createElement('span');
      nm.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      nm.textContent = pal.name;
      b.append(sw, nm);
      b.onclick = () => {
        stateParams = {
          ...stateParams,
          palette: pk,
          clayMode: false,
          colorWall: pal.colorWall,
          colorRoof: pal.colorRoof,
          colorTimber: pal.colorTimber,
          colorStone: pal.colorStone,
          colorAccent: pal.colorAccent,
          colorWindow: pal.colorWindow,
          colorFoliage: pal.colorFoliage,
        };
        renderColorSection();
        onParamsEdited();
      };
      palGrid.appendChild(b);
    }
    container.appendChild(palGrid);

    const colsGrid = document.createElement('div');
    colsGrid.className = 'hm_cols';
    const colFields: [string, keyof HouseParams][] = [
      ['Dinding', 'colorWall'],
      ['Atap', 'colorRoof'],
      ['Kayu', 'colorTimber'],
      ['Batu', 'colorStone'],
      ['Aksen', 'colorAccent'],
      ['Jendela', 'colorWindow'],
      ['Daun', 'colorFoliage'],
    ];
    for (const [lbl, prop] of colFields) {
      const item = document.createElement('label');
      item.className = 'hm_col';
      const sp = document.createElement('span');
      sp.textContent = lbl;
      const inp = document.createElement('input');
      inp.type = 'color';
      inp.value = String(stateParams[prop] || '#ffffff');
      inp.oninput = () => {
        stateParams = { ...stateParams, [prop]: inp.value, clayMode: false };
        onParamsEdited();
      };
      item.append(sp, inp);
      colsGrid.appendChild(item);
    }
    container.appendChild(colsGrid);
  }

  function renderAllDynamicControls() {
    applyScaleAndMetaToInputs();
    renderPresetButtons();
    renderSchemaSection('shape');
    renderSchemaSection('roof');
    renderSchemaSection('detail');
    renderSparepartsSection();
    renderColorSection();
  }

  function syncSelectionBanner() {
    const h = getSelectedHouse();
    if (h) {
      selBoxEl.className = 'hm_selbox active';
      selBoxEl.textContent = 'Terpilih: ' + (h.name || 'Rumah') + ' (siap diedit)';
      updateBtn.disabled = false;
    } else {
      selBoxEl.className = 'hm_selbox';
      selBoxEl.textContent = 'Mode: Siap taruh rumah baru';
      updateBtn.disabled = true;
    }
  }

  function loadFromSelectedHouse() {
    const h = getSelectedHouse();
    syncSelectionBanner();
    if (!h || !h.userData || !h.userData.houseMaker) return;
    const hm = h.userData.houseMaker as SavedHouseMeta;
    if (!hm.params) return;

    syncingFromSelection = true;
    try {
      stateParams = mergeParams(hm.params);
      stateTopo = hm.topoPreset || 'clean_quad';
      stateScale = Number.isFinite(hm.scaleMul) ? hm.scaleMul : h.scale.x || 1.0;
      stateMerge = hm.mergeMeshes !== false;
      stateAutoFlat = hm.autoFlat !== false;
      renderAllDynamicControls();
    } finally {
      syncingFromSelection = false;
    }
  }

  function updateSelectedHouseInPlace(triggerFlatten = false): boolean {
    const h = getSelectedHouse();
    if (!h) return false;

    try {
      const built = buildHouseForChubby(stateParams, {
        topoPreset: stateTopo,
        scaleMul: stateScale,
        mergeMeshes: stateMerge,
        autoFlat: stateAutoFlat,
      });

      const oldChildren = h.children.slice();
      for (const ch of oldChildren) {
        h.remove(ch);
        disposeGroupGeometries(ch);
      }

      const newChildren = built.group.children.slice();
      for (const ch of newChildren) {
        built.group.remove(ch);
        h.add(ch);
      }

      h.name = built.group.name;
      h.scale.setScalar(stateScale);
      h.userData = built.group.userData;

      callRefresh();

      if (triggerFlatten && stateAutoFlat) {
        const curTc = getTc();
        if (curTc && curTc.object === h && typeof curTc.dispatchEvent === 'function') {
          curTc.dispatchEvent({ type: 'mouseUp' });
        }
      }

      say(
        `Diperbarui: ${h.name}\n${built.info.verts} vert, ${built.info.faces} face, ${built.info.parts} mesh (${built.info.ms} ms)`,
      );
      return true;
    } catch (e) {
      say('Gagal update rumah: ' + (e instanceof Error ? e.message : String(e)), true);
      return false;
    }
  }

  function onParamsEdited() {
    if (syncingFromSelection) return;
    const liveEl = $('hm_live') as HTMLInputElement | null;
    if (!liveEl || !liveEl.checked) return;
    if (!getSelectedHouse()) return;

    if (liveTimer !== null) window.clearTimeout(liveTimer);
    liveTimer = window.setTimeout(() => {
      liveTimer = null;
      updateSelectedHouseInPlace(false);
    }, 55);
  }

  function spawnHouseAt(x: number, y: number, z: number): THREE.Group | null {
    const sc = getScene();
    const obList = getObjs();
    if (!sc || !obList) {
      say('Scene ChubbyEditor belum siap.', true);
      return null;
    }

    try {
      const built = buildHouseForChubby(stateParams, {
        topoPreset: stateTopo,
        scaleMul: stateScale,
        mergeMeshes: stateMerge,
        autoFlat: stateAutoFlat,
      });

      const group = built.group;
      group.name = `${group.name} ${++counter}`;
      group.position.set(x, y, z);

      sc.add(group);
      // Pakai Array.prototype.push asli supaya Auto Optimasi tidak double-decimate topologi rumah,
      // tapi objs.length tetap bertambah sehingga autoFlatObj (objects.js) otomatis meratakan tanah!
      Array.prototype.push.call(obList, group);
      callSelect(group);
      syncSelectionBanner();

      say(
        `Terpasang: ${group.name}\n${built.info.verts} vert, ${built.info.faces} face, ${built.info.parts} mesh (${built.info.ms} ms)`,
      );
      return group;
    } catch (e) {
      say('Gagal membuat rumah: ' + (e instanceof Error ? e.message : String(e)), true);
      return null;
    }
  }

  // Static control listeners
  ($('hm_scl') as HTMLInputElement).oninput = (ev) => {
    stateScale = parseFloat((ev.target as HTMLInputElement).value) || 1.0;
    const sv = $('hm_scl_v');
    if (sv) sv.textContent = stateScale.toFixed(2) + 'x';
    onParamsEdited();
  };

  ($('hm_topo') as HTMLSelectElement).onchange = (ev) => {
    stateTopo = (ev.target as HTMLSelectElement).value as TopologyPresetKey;
    onParamsEdited();
  };

  ($('hm_merge') as HTMLInputElement).onchange = (ev) => {
    stateMerge = (ev.target as HTMLInputElement).checked;
    onParamsEdited();
  };

  ($('hm_flat') as HTMLInputElement).onchange = (ev) => {
    stateAutoFlat = (ev.target as HTMLInputElement).checked;
    onParamsEdited();
  };

  ($('hm_spawn') as HTMLButtonElement).onclick = () => {
    const sc = getScene();
    const tg = typeof target !== 'undefined' && target ? target : new THREE.Vector3(0, 0, 0);
    let y = tg.y || 0;
    if (sc) {
      const obList = getObjs() || [];
      const terrainObjs = obList.filter((o) => o.userData && o.userData.terrain);
      const nb = sc.getObjectByName('Piece lain');
      if (nb) terrainObjs.push(nb);
      if (terrainObjs.length) {
        const downRay = new THREE.Raycaster(
          new THREE.Vector3(tg.x, 500, tg.z),
          new THREE.Vector3(0, -1, 0),
        );
        const hit = downRay.intersectObjects(terrainObjs, true).find((h) => !(h.object as THREE.InstancedMesh).isInstancedMesh);
        if (hit) y = hit.point.y;
      }
    }
    spawnHouseAt(tg.x, y, tg.z);
  };

  updateBtn.onclick = () => {
    if (!updateSelectedHouseInPlace(true)) {
      say('Pilih dulu rumah yang sudah terpasang di 3D untuk mengupdatenya.', true);
    }
  };

  ($('hm_rand') as HTMLButtonElement).onclick = () => {
    stateParams = randomizeParams(stateParams);
    renderAllDynamicControls();
    onParamsEdited();
    if (!getSelectedHouse()) {
      say('Parameter diacak! Ketuk terrain atau tekan "Taruh di Tengah".');
    }
  };

  ($('hm_reset') as HTMLButtonElement).onclick = () => {
    const st = RUMAH_STYLES[stateParams.preset] || RUMAH_STYLES.tavern;
    stateParams = mergeParams(st.patch);
    renderAllDynamicControls();
    onParamsEdited();
    say('Preset dikembalikan ke bawaan "' + st.label + '".');
  };

  ($('hm_expjson') as HTMLButtonElement).onclick = () => {
    const jsonText = exportStyleAsJson(stateParams);
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rumah_${stateParams.preset}_seed${stateParams.seed}.json`;
    a.click();
    URL.revokeObjectURL(url);
    say('Style JSON diekspor.');
  };

  const fileInput = $('hm_jsonfile') as HTMLInputElement;
  ($('hm_impjson') as HTMLButtonElement).onclick = () => {
    fileInput.click();
  };
  fileInput.onchange = () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseImportedStyleJson(String(reader.result || ''));
        if (!parsed) throw new Error('Format JSON tidak valid.');
        stateParams = mergeParams({ ...stateParams, ...parsed });
        renderAllDynamicControls();
        onParamsEdited();
        say('Style JSON "' + file.name + '" dimuat.');
      } catch (e) {
        say('Gagal membaca JSON: ' + (e instanceof Error ? e.message : String(e)), true);
      }
    };
    reader.readAsText(file);
    fileInput.value = '';
  };

  // Hook window.select so selecting a house in 3D or list loads its parameters
  const prevSelect = window.select;
  if (typeof prevSelect === 'function') {
    window.select = function (o: THREE.Object3D | null) {
      const r = prevSelect.call(this, o);
      loadFromSelectedHouse();
      return r;
    };
  }

  // Fallback sync in case ChubbyEditor internal pointerup calls bare `select`
  let lastSelRef: THREE.Object3D | null = null;
  window.setInterval(() => {
    const cur = getSel();
    if (cur !== lastSelRef) {
      lastSelRef = cur;
      loadFromSelectedHouse();
    }
  }, 250);

  // Tap-to-place on terrain (same gesture logic as objtemplate.js Library mode)
  const viewEl = getView();
  if (viewEl) {
    const rc = new THREE.Raycaster();
    const mv = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const tmpPt = new THREE.Vector3();
    const ptrs = new Set<number>();
    let tapStart: { x: number; y: number; t: number } | null = null;

    const houseTapOn = () => {
      const tapCb = $('hm_tap') as HTMLInputElement | null;
      return (
        Boolean(tapCb && tapCb.checked) &&
        document.body.dataset.tab === 'obj' &&
        document.body.dataset.om === 'house'
      );
    };

    const aimAt = (e: PointerEvent) => {
      const ren = getRenderer();
      const c = getCam();
      const sc = getScene();
      const obList = getObjs();
      if (!ren || !c || !sc || !obList) return null;

      const r = ren.domElement.getBoundingClientRect();
      mv.set(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1,
      );
      rc.setFromCamera(mv, c);

      const tg: THREE.Object3D[] = obList.filter((o) => o.userData && o.userData.terrain);
      const nb = sc.getObjectByName('Piece lain');
      if (nb) tg.push(nb);

      const th = rc
        .intersectObjects(tg, true)
        .find((h) => !(h.object as THREE.InstancedMesh).isInstancedMesh);

      const ot = obList.filter(
        (o) => !(o.userData && o.userData.terrain) && o.parent === sc,
      );
      const oh = ot.length
        ? rc.intersectObjects(ot, true).find((h) => {
            for (let p: THREE.Object3D | null = h.object; p; p = p.parent) {
              if (!p.visible) return false;
            }
            return true;
          })
        : null;

      if (oh && (!th || oh.distance < th.distance)) {
        return { onObj: true as const, obj: oh.object };
      }
      if (th) return { pt: th.point.clone(), plane: false };
      const p = rc.ray.intersectPlane(groundPlane, tmpPt);
      return p ? { pt: p.clone(), plane: true } : null;
    };

    viewEl.addEventListener(
      'pointerdown',
      (e: PointerEvent) => {
        if (e.isPrimary) ptrs.clear();
        ptrs.add(e.pointerId);
        tapStart =
          ptrs.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
      },
      true,
    );

    const clearPtr = (e: PointerEvent) => {
      ptrs.delete(e.pointerId);
    };
    viewEl.addEventListener('pointercancel', clearPtr);
    window.addEventListener('pointerup', clearPtr);
    window.addEventListener('pointercancel', clearPtr, true);

    viewEl.addEventListener('pointerup', (e: PointerEvent) => {
      const s = tapStart;
      tapStart = null;
      ptrs.delete(e.pointerId);
      if (!s || !houseTapOn()) return;
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10 || performance.now() - s.t > 800) {
        return;
      }
      const curTc = getTc();
      if (curTc && curTc.dragging) return;

      const hit = aimAt(e);
      if (!hit) return;
      if ('onObj' in hit && hit.onObj) {
        const clickedHouse = findHouseRoot(hit.obj);
        if (clickedHouse) {
          callSelect(clickedHouse);
          loadFromSelectedHouse();
          say('Rumah "' + clickedHouse.name + '" dipilih & dimuat ke editor.');
        } else {
          say('Ketuk terrain yang kosong untuk menaruh rumah baru.', true);
        }
        return;
      }
      if ('pt' in hit && hit.pt) {
        spawnHouseAt(hit.pt.x, hit.pt.y, hit.pt.z);
      }
    });
  }

  renderAllDynamicControls();
  syncSelectionBanner();

  window.__houseMakerAPI = {
    build: (p, opts) => {
      const base =
        p && p.preset && RUMAH_STYLES[p.preset]
          ? { ...RUMAH_STYLES[p.preset].patch, ...p }
          : p || stateParams;
      return buildHouseForChubby(base, opts).group;
    },
    spawnAt: spawnHouseAt,
    getParams: () => JSON.parse(JSON.stringify(stateParams)) as HouseParams,
    setParams: (next) => {
      stateParams = mergeParams({ ...stateParams, ...next });
      renderAllDynamicControls();
      onParamsEdited();
    },
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initChubbyHouseMaker);
} else {
  initChubbyHouseMaker();
}
