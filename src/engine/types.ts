export type PresetKey =
  | 'tavern'
  | 'nogable'
  | 'cottage'
  | 'witch'
  | 'shop'
  | 'barn'
  | 'open_barn'
  | 'clay_cottage';
export type Floor1WallStyle = 'solid' | 'half_open' | 'open_posts' | 'semi_open';
export type PaletteKey =
  | 'tavern'
  | 'witch'
  | 'cottage'
  | 'nordic'
  | 'medit'
  | 'clay_pastoral';
export type WallKey = 'f1' | 'f2' | 'wing' | 'porch';
export type WallFace = 'front' | 'back' | 'left' | 'right';
export type PartKind =
  | 'door'
  | 'window'
  | 'chimney'
  | 'balcony'
  | 'sign'
  | 'lantern'
  | 'wing'
  | 'porch'
  | 'floor1'
  | 'floor2';

export interface PartOverride {
  wall?: WallKey;
  face?: WallFace;
  u?: number;
  y?: number;
  scaleW?: number;
  scaleH?: number;
  scale?: number;
  variant?: string;
}

export interface HouseParams {
  preset: PresetKey;
  seed: number;
  width: number;
  depth: number;
  height1: number;
  floor1WallStyle: Floor1WallStyle;
  openWallKneeHeight: number;
  openWallRails: number;
  feedTroughEnabled: boolean;
  floors: number;
  gable1: boolean;
  gable2: boolean;
  floorTrim: boolean;
  upperScale: number;
  upperWidthScale: number;
  upperHeight: number;
  upperOffsetX: number;
  upperOffsetZ: number;
  terraceEnabled: boolean;
  balconyDoorEnabled: boolean;
  cornerRoundness: number;
  ridgeAxis: 'z' | 'x';
  wingEnabled: boolean;
  wingSide: 'left' | 'right';
  wingRoofType: 'shed' | 'pitched';
  wingWidth: number;
  wingDepth: number;
  wingHeight: number;
  porchEnabled: boolean;
  porchSide: 'left' | 'center' | 'right';
  porchWidth: number;
  porchDepth: number;
  porchHeight: number;
  dormerEnabled: boolean;
  leanX: number;
  leanZ: number;
  flare: number;
  bulge: number;
  wobble: number;
  roofPitch: number;
  roofOverhang: number;
  roofSag: number;
  roofTileStyle: 'flat' | 'barrel' | 'scallop';
  roofTrimThick: number;
  shingleRows: number;
  shingleChaos: number;
  ridgeProtrude: number;
  chimneyEnabled: boolean;
  chimneySide: 'left' | 'right' | 'back';
  chimneyBend: number;
  balconyEnabled: boolean;
  doorSide: 'wing' | 'front' | 'porch';
  doorSteps: number;
  windowCount: number;
  windowSkew: number;
  signEnabled: boolean;
  lanternEnabled: boolean;
  plinthEnabled: boolean;
  quoinsCount: number;
  baseSlabEnabled: boolean;
  foliageDensity: number;
  clayMode: boolean;
  palette: PaletteKey;
  colorWall: string;
  colorRoof: string;
  colorTimber: string;
  colorStone: string;
  colorAccent: string;
  colorWindow: string;
  colorFoliage: string;
  partOverrides?: Record<string, PartOverride>;
}

export type TopologyPresetKey = 'original' | 'clean_quad' | 'game_lowpoly' | 'precision_cad';

export interface TopologyConfig {
  enabled: boolean;
  preset: TopologyPresetKey;
  weldVertices: boolean;
  weldThreshold: number;
  quadify: boolean;
  quadMaxAngle: number;
  planarSimplify: boolean;
  planarAngle: number;
  planarTol: number;
  collapseEnabled: boolean;
  collapseRatio: number;
  cullHiddenFaces: boolean;
  cullGroundFaces: boolean;
  creaseAngle: number;
  preserveColors: boolean;
  mergeByMaterial: boolean;
}

export interface TopologyStats {
  rawVertices: number;
  rawEdges: number;
  rawFaces: number;
  rawTriangles: number;
  cleanVertices: number;
  cleanEdges: number;
  cleanFaces: number;
  quadCount: number;
  triCount: number;
  quadPercent: number;
  culledFaces: number;
  dissolvedVerts: number;
  collapsedFaces: number;
  vertexReductionPct: number;
  faceReductionPct: number;
  meshPartsBefore: number;
  meshPartsAfter: number;
}

export type ViewportOverlayMode = 'shaded' | 'quad_wire' | 'edit_mode' | 'xray_topo';
export type ViewportBackdrop = 'draft_dark' | 'studio_light' | 'clay_warm';

export interface PartExtent {
  wall: WallKey;
  face: WallFace;
  u: number;
  y: number;
  halfU: number;
  halfY: number;
  yIsBase?: boolean;
}

export interface SelectedPartInfo {
  partId: string;
  partKind: PartKind;
  partLabel: string;
  partVariant?: string;
}

export interface SparepartVariant {
  id: string;
  name: string;
  description: string;
  defaultScaleW?: number;
  defaultScaleH?: number;
}

export interface SliderSchemaItem {
  prop: keyof HouseParams;
  label: string;
  min: number;
  max: number;
  step: number;
  isInt?: boolean;
  condition?: 'floors2' | 'chimney' | 'wing' | 'porch' | 'openWall' | 'openKneeWall';
}

export interface ToggleSchemaItem {
  prop: keyof HouseParams;
  label: string;
  condition?: 'floors2' | 'wing' | 'porch' | 'openWall' | 'openKneeWall';
}

export interface SliderSectionSchema {
  id: 'shape' | 'roof' | 'detail';
  title: string;
  toggles?: ToggleSchemaItem[];
  sliders: SliderSchemaItem[];
}

export interface RumahStyleJson {
  id: PresetKey;
  label: string;
  description: string;
  patch: Partial<HouseParams>;
}
