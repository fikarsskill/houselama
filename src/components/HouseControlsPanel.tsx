import React, { useRef, useState } from 'react';
import {
  Shuffle,
  Home,
  ChevronDown,
  ChevronRight,
  Palette,
  Layers,
  Hammer,
  FileJson,
  Upload,
  Package,
} from 'lucide-react';
import type { HouseParams, PaletteKey, PartKind, PresetKey } from '../engine/types';
import {
  RUMAH_PALETTES,
  RUMAH_SLIDERS,
  RUMAH_SPAREPARTS,
  RUMAH_STYLES,
} from '../rumah';

interface HouseControlsPanelProps {
  params: HouseParams;
  onChange: (next: HouseParams) => void;
  onSelectPreset: (preset: PresetKey) => void;
  onRandomize: () => void;
  onExportJson: () => void;
  onImportJson: (rawText: string) => void;
}

const PRESET_KEYS: PresetKey[] = [
  'tavern',
  'nogable',
  'cottage',
  'witch',
  'shop',
  'barn',
  'open_barn',
  'clay_cottage',
];
const PALETTE_KEYS: PaletteKey[] = [
  'tavern',
  'witch',
  'cottage',
  'nordic',
  'medit',
  'clay_pastoral',
];
const PART_CATEGORIES: {
  kind: Exclude<PartKind, 'wing' | 'porch' | 'floor1' | 'floor2'>;
  label: string;
}[] = [
  { kind: 'window', label: 'Jendela' },
  { kind: 'door', label: 'Pintu' },
  { kind: 'chimney', label: 'Cerobong' },
  { kind: 'balcony', label: 'Balkon' },
  { kind: 'sign', label: 'Papan Nama' },
  { kind: 'lantern', label: 'Lentera' },
];

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  isInt?: boolean;
  onChange: (v: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  isInt,
  onChange,
}) => (
  <div>
    <div className="flex justify-between text-[11px] text-slate-300 mb-1">
      <span>{label}</span>
      <span className="font-mono-tabular text-slate-100">
        {isInt ? Math.round(value) : value.toFixed(2)}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) =>
        onChange(isInt ? parseInt(e.target.value, 10) : parseFloat(e.target.value))
      }
      className="w-full"
    />
  </div>
);

export const HouseControlsPanel: React.FC<HouseControlsPanelProps> = ({
  params,
  onChange,
  onSelectPreset,
  onRandomize,
  onExportJson,
  onImportJson,
}) => {
  const [openSec, setOpenSec] = useState<Record<string, boolean>>({
    shape: true,
    roof: true,
    detail: false,
    color: false,
    parts: false,
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const toggleSec = (k: string) => {
    setOpenSec((s) => ({ ...s, [k]: !s[k] }));
  };

  const patch = (p: Partial<HouseParams>) => {
    onChange({ ...params, ...p });
  };

  const applyPalette = (key: PaletteKey) => {
    const pal = RUMAH_PALETTES[key];
    onChange({
      ...params,
      palette: key,
      clayMode: false,
      colorWall: pal.colorWall,
      colorRoof: pal.colorRoof,
      colorTimber: pal.colorTimber,
      colorStone: pal.colorStone,
      colorAccent: pal.colorAccent,
      colorWindow: pal.colorWindow,
      colorFoliage: pal.colorFoliage,
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const sectionIcon = (id: 'shape' | 'roof' | 'detail') => {
    if (id === 'shape') return <Layers className="w-3.5 h-3.5 text-sky-400" />;
    if (id === 'roof') return <Home className="w-3.5 h-3.5 text-rose-400" />;
    return <Hammer className="w-3.5 h-3.5 text-emerald-400" />;
  };

  return (
    <div className="space-y-3.5 text-xs text-slate-200 pb-6">
      {/* Presets, Randomize & Style JSON */}
      <div className="bg-[#171a23] border border-slate-800 rounded-lg p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <Home className="w-3.5 h-3.5 text-amber-400" />
            Preset Gaya (JSON)
          </div>
          <button
            type="button"
            onClick={onRandomize}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-[11px] transition-colors"
          >
            <Shuffle className="w-3 h-3" />
            Acak OP!
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {PRESET_KEYS.map((key) => {
            const active = params.preset === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectPreset(key)}
                className={`px-2.5 py-1.5 rounded border text-[11px] font-medium text-left truncate transition-colors ${
                  active
                    ? 'bg-amber-500/20 border-amber-500/80 text-amber-200'
                    : 'bg-[#12151c] border-slate-800 hover:border-slate-700 text-slate-300'
                }`}
                title={RUMAH_STYLES[key].description}
              >
                {RUMAH_STYLES[key].label}
              </button>
            );
          })}
        </div>

        {/* JSON Style Export / Import */}
        <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onExportJson}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-[#12151c] hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-medium transition-colors"
          >
            <FileJson className="w-3.5 h-3.5 text-sky-400" />
            Ekspor .JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-[#12151c] hover:bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-medium transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-amber-400" />
            Impor .JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </div>

      {/* Schema-Driven Sections from src/rumah/sliders.json */}
      {RUMAH_SLIDERS.sections.map((sec) => {
        const isOpen = !!openSec[sec.id];
        return (
          <div
            key={sec.id}
            className="bg-[#171a23] border border-slate-800 rounded-lg overflow-hidden"
          >
            <button
              type="button"
              onClick={() => toggleSec(sec.id)}
              className="w-full px-3 py-2.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-300 hover:bg-slate-800/50"
            >
              <span className="flex items-center gap-1.5">
                {sectionIcon(sec.id)}
                {sec.title}
              </span>
              {isOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              )}
            </button>

            {isOpen && (
              <div className="p-3 pt-1 space-y-3 border-t border-slate-800/80">
                {sec.id === 'shape' && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-300">Jumlah Lantai</span>
                      <div className="flex gap-1">
                        {[1, 2].map((fl) => (
                          <button
                            key={fl}
                            type="button"
                            onClick={() => patch({ floors: fl })}
                            className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                              params.floors === fl
                                ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                                : 'bg-[#12151c] border-slate-700 text-slate-300'
                            }`}
                          >
                            {fl} Lantai
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-300">Arah Atap</span>
                      <div className="flex gap-1">
                        {(
                          [
                            ['z', 'Gabel Depan'],
                            ['x', 'Gabel Samping'],
                          ] as const
                        ).map(([axis, lbl]) => (
                          <button
                            key={axis}
                            type="button"
                            onClick={() => patch({ ridgeAxis: axis })}
                            className={`px-2 py-1 rounded text-[11px] font-medium border ${
                              params.ridgeAxis === axis
                                ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                                : 'bg-[#12151c] border-slate-700 text-slate-300'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-300">Posisi Pintu</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => patch({ doorSide: 'front' })}
                          className={`px-2 py-1 rounded text-[11px] font-medium border ${
                            params.doorSide === 'front'
                              ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                              : 'bg-[#12151c] border-slate-700 text-slate-300'
                          }`}
                        >
                          Depan
                        </button>
                        {params.wingEnabled && (
                          <button
                            type="button"
                            onClick={() => patch({ doorSide: 'wing' })}
                            className={`px-2 py-1 rounded text-[11px] font-medium border ${
                              params.doorSide === 'wing'
                                ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                                : 'bg-[#12151c] border-slate-700 text-slate-300'
                            }`}
                          >
                            Sayap
                          </button>
                        )}
                        {params.porchEnabled && (
                          <button
                            type="button"
                            onClick={() => patch({ doorSide: 'porch' })}
                            className={`px-2 py-1 rounded text-[11px] font-medium border ${
                              params.doorSide === 'porch'
                                ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                                : 'bg-[#12151c] border-slate-700 text-slate-300'
                            }`}
                          >
                            Serambi
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-300 block">Dinding Lantai 1</span>
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            ['solid', 'Penuh'],
                            ['half_open', '1/2 Buka'],
                            ['open_posts', 'Tiang'],
                            ['semi_open', 'Kandang'],
                          ] as const
                        ).map(([ws, lbl]) => (
                          <button
                            key={ws}
                            type="button"
                            onClick={() => patch({ floor1WallStyle: ws })}
                            className={`px-1.5 py-1 rounded text-[10px] font-medium border text-center truncate ${
                              (params.floor1WallStyle || 'solid') === ws
                                ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                                : 'bg-[#12151c] border-slate-700 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {sec.id === 'roof' && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-slate-300">Model Genteng</span>
                    <div className="flex gap-1">
                      {(
                        [
                          ['flat', 'Datar'],
                          ['barrel', 'Barrel Clay'],
                          ['scallop', 'Sisik'],
                        ] as const
                      ).map(([style, lbl]) => (
                        <button
                          key={style}
                          type="button"
                          onClick={() => patch({ roofTileStyle: style })}
                          className={`px-2 py-1 rounded text-[11px] font-medium border ${
                            params.roofTileStyle === style
                              ? 'bg-rose-500 text-slate-950 border-rose-400 font-semibold'
                              : 'bg-[#12151c] border-slate-700 text-slate-300'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {sec.toggles && sec.toggles.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {sec.toggles.map((tg) => {
                      if (tg.condition === 'floors2' && params.floors !== 2) return null;
                      if (tg.condition === 'wing' && !params.wingEnabled) return null;
                      if (tg.condition === 'porch' && !params.porchEnabled) return null;
                      if (
                        tg.condition === 'openWall' &&
                        (params.floor1WallStyle || 'solid') === 'solid'
                      ) {
                        return null;
                      }
                      if (
                        tg.condition === 'openKneeWall' &&
                        params.floor1WallStyle !== 'half_open' &&
                        params.floor1WallStyle !== 'semi_open'
                      ) {
                        return null;
                      }
                      return (
                        <label
                          key={String(tg.prop)}
                          className="flex items-center gap-1.5 text-[11px] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(params[tg.prop])}
                            onChange={(e) => patch({ [tg.prop]: e.target.checked })}
                            className="accent-sky-500"
                          />
                          <span>{tg.label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {sec.id === 'shape' && params.wingEnabled && (
                  <div className="space-y-2 pt-1 border-t border-slate-800/70">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-300">Sisi Sayap</span>
                      <div className="flex gap-1">
                        {(
                          [
                            ['left', 'Kiri'],
                            ['right', 'Kanan'],
                          ] as const
                        ).map(([side, lbl]) => (
                          <button
                            key={side}
                            type="button"
                            onClick={() => patch({ wingSide: side })}
                            className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                              params.wingSide === side
                                ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                                : 'bg-[#12151c] border-slate-700 text-slate-300'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-300">Atap Sayap</span>
                      <div className="flex gap-1">
                        {(
                          [
                            ['shed', 'Shed'],
                            ['pitched', 'Pelana'],
                          ] as const
                        ).map(([rt, lbl]) => (
                          <button
                            key={rt}
                            type="button"
                            onClick={() => patch({ wingRoofType: rt })}
                            className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
                              params.wingRoofType === rt
                                ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                                : 'bg-[#12151c] border-slate-700 text-slate-300'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {sec.id === 'shape' && params.porchEnabled && (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/70">
                    <span className="text-[11px] text-slate-300">Posisi Serambi</span>
                    <div className="flex gap-1">
                      {(
                        [
                          ['left', 'Kiri'],
                          ['center', 'Tengah'],
                          ['right', 'Kanan'],
                        ] as const
                      ).map(([side, lbl]) => (
                        <button
                          key={side}
                          type="button"
                          onClick={() => patch({ porchSide: side })}
                          className={`px-2 py-1 rounded text-[11px] font-medium border ${
                            params.porchSide === side
                              ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                              : 'bg-[#12151c] border-slate-700 text-slate-300'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {sec.sliders.map((sl) => {
                  if (sl.condition === 'floors2' && params.floors !== 2) return null;
                  if (sl.condition === 'chimney' && !params.chimneyEnabled) return null;
                  if (sl.condition === 'wing' && !params.wingEnabled) return null;
                  if (sl.condition === 'porch' && !params.porchEnabled) return null;
                  if (
                    sl.condition === 'openWall' &&
                    (params.floor1WallStyle || 'solid') === 'solid'
                  ) {
                    return null;
                  }
                  if (
                    sl.condition === 'openKneeWall' &&
                    params.floor1WallStyle !== 'half_open' &&
                    params.floor1WallStyle !== 'semi_open'
                  ) {
                    return null;
                  }
                  return (
                    <SliderRow
                      key={String(sl.prop)}
                      label={sl.label}
                      value={Number(params[sl.prop] ?? sl.min)}
                      min={sl.min}
                      max={sl.max}
                      step={sl.step}
                      isInt={sl.isInt}
                      onChange={(v) => patch({ [sl.prop]: v })}
                    />
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {/* Section: Katalog Sparepart (rumah/spareparts.json) */}
      <div className="bg-[#171a23] border border-slate-800 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSec('parts')}
          className="w-full px-3 py-2.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-300 hover:bg-slate-800/50"
        >
          <span className="flex items-center gap-1.5">
            <Package className="w-3.5 h-3.5 text-amber-400" />
            Katalog Sparepart (JSON)
          </span>
          {openSec.parts ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          )}
        </button>

        {openSec.parts && (
          <div className="p-3 pt-2 space-y-2 border-t border-slate-800/80">
            <p className="text-[11px] text-slate-400 leading-snug">
              Klik part mana saja di viewport 3D, lalu tekan tombol{' '}
              <span className="text-amber-300 font-semibold">Change</span> di bawah tombol{' '}
              <span className="text-slate-200 font-medium">Pindah ke Tembok</span> untuk mengganti modelnya.
            </p>
            <div className="space-y-1.5">
              {PART_CATEGORIES.map((cat) => {
                const list = RUMAH_SPAREPARTS[cat.kind] || [];
                return (
                  <div
                    key={cat.kind}
                    className="bg-[#12151c] border border-slate-800 rounded px-2.5 py-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-200">{cat.label}</span>
                      <span className="font-mono-tabular text-[10px] text-sky-400">
                        {list.length} varian
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5 truncate">
                      {list.map((v) => v.name).join(' · ')}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Section: Warna & Mode Clay */}
      <div className="bg-[#171a23] border border-slate-800 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => toggleSec('color')}
          className="w-full px-3 py-2.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-300 hover:bg-slate-800/50"
        >
          <span className="flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-purple-400" />
            Warna &amp; Mode Clay
          </span>
          {openSec.color ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          )}
        </button>

        {openSec.color && (
          <div className="p-3 pt-2 space-y-3 border-t border-slate-800/80">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-slate-200">Mode Clay (Tanpa Warna)</span>
              <input
                type="checkbox"
                checked={params.clayMode}
                onChange={(e) => patch({ clayMode: e.target.checked })}
                className="accent-sky-500 w-4 h-4"
              />
            </label>

            <div>
              <div className="text-[11px] text-slate-400 mb-1.5">Palet Warna</div>
              <div className="grid grid-cols-2 gap-1.5">
                {PALETTE_KEYS.map((pk) => {
                  const pal = RUMAH_PALETTES[pk];
                  const active = params.palette === pk && !params.clayMode;
                  return (
                    <button
                      key={pk}
                      type="button"
                      onClick={() => applyPalette(pk)}
                      className={`px-2 py-1.5 rounded border text-[11px] flex items-center gap-1.5 ${
                        active
                          ? 'bg-slate-700/60 border-sky-500 text-slate-100'
                          : 'bg-[#12151c] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 border border-white/20"
                        style={{ backgroundColor: pal.colorRoof }}
                      />
                      <span className="truncate">{pal.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {(
                [
                  ['Dinding', 'colorWall'],
                  ['Atap', 'colorRoof'],
                  ['Kayu', 'colorTimber'],
                  ['Batu', 'colorStone'],
                ] as const
              ).map(([lbl, prop]) => (
                <label
                  key={prop}
                  className="flex items-center justify-between gap-2 bg-[#12151c] border border-slate-800 rounded px-2 py-1.5 cursor-pointer"
                >
                  <span className="text-[11px] text-slate-300">{lbl}</span>
                  <input
                    type="color"
                    value={params[prop]}
                    onChange={(e) => patch({ [prop]: e.target.value, clayMode: false })}
                    className="w-6 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
