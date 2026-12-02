import type {
  HouseParams,
  PaletteKey,
  PartKind,
  PresetKey,
  RumahStyleJson,
  SliderSectionSchema,
  SparepartVariant,
  TopologyConfig,
  TopologyPresetKey,
} from '../engine/types';

import palettesJson from './palettes.json';
import sparepartsJson from './spareparts.json';
import slidersJson from './sliders.json';
import topologyJson from './topology.json';

import tavernStyle from './styles/tavern.json';
import nogableStyle from './styles/nogable.json';
import cottageStyle from './styles/cottage.json';
import witchStyle from './styles/witch.json';
import shopStyle from './styles/shop.json';
import barnStyle from './styles/barn.json';
import openBarnStyle from './styles/open_barn.json';
import clayCottageStyle from './styles/clay_cottage.json';

export const RUMAH_PALETTES = palettesJson as Record<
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
>;

export const RUMAH_STYLES: Record<PresetKey, RumahStyleJson> = {
  tavern: tavernStyle as RumahStyleJson,
  nogable: nogableStyle as RumahStyleJson,
  cottage: cottageStyle as RumahStyleJson,
  witch: witchStyle as RumahStyleJson,
  shop: shopStyle as RumahStyleJson,
  barn: barnStyle as RumahStyleJson,
  open_barn: openBarnStyle as RumahStyleJson,
  clay_cottage: clayCottageStyle as RumahStyleJson,
};

export const RUMAH_SPAREPARTS = sparepartsJson as Record<
  Exclude<PartKind, 'wing' | 'porch' | 'floor1' | 'floor2'>,
  SparepartVariant[]
>;

export const RUMAH_SLIDERS = slidersJson as {
  sections: SliderSectionSchema[];
};

export const RUMAH_TOPOLOGY_PRESETS = topologyJson as Record<
  TopologyPresetKey,
  { label: string; description: string; config: Partial<TopologyConfig> }
>;

export function getSparepartVariants(kind: PartKind): SparepartVariant[] {
  if (kind === 'wing' || kind === 'porch' || kind === 'floor1' || kind === 'floor2') return [];
  return RUMAH_SPAREPARTS[kind] ?? [];
}

export function getDefaultVariantId(kind: PartKind): string | undefined {
  const list = getSparepartVariants(kind);
  return list.length > 0 ? list[0].id : undefined;
}

export function exportStyleAsJson(params: HouseParams, label?: string): string {
  const payload: RumahStyleJson = {
    id: params.preset,
    label: label || RUMAH_STYLES[params.preset]?.label || 'Rumah Kustom',
    description: 'Style & sparepart JSON diekspor dari Chubby House Maker',
    patch: { ...params },
  };
  return JSON.stringify(payload, null, 2);
}

export function parseImportedStyleJson(rawText: string): Partial<HouseParams> | null {
  const parsed = JSON.parse(rawText) as unknown;
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  if (obj.patch && typeof obj.patch === 'object') {
    return obj.patch as Partial<HouseParams>;
  }
  if (obj.params && typeof obj.params === 'object') {
    return obj.params as Partial<HouseParams>;
  }
  return obj as Partial<HouseParams>;
}
