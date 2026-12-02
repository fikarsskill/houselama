import React from 'react';
import {
  Sparkles,
  Layers,
  Grid2x2Check,
  Scissors,
  SlidersHorizontal,
  Download,
  EyeOff,
  Check,
} from 'lucide-react';
import type { TopologyConfig, TopologyPresetKey, TopologyStats } from '../engine/types';
import { TOPOLOGY_PRESETS } from '../engine/topologyOptimizer';

interface TopologyPanelProps {
  config: TopologyConfig;
  stats: TopologyStats | null;
  onChange: (next: TopologyConfig) => void;
  onSelectPreset: (key: TopologyPresetKey) => void;
  onDownloadPlugin: () => void;
}

const PRESET_ORDER: TopologyPresetKey[] = [
  'clean_quad',
  'game_lowpoly',
  'precision_cad',
  'original',
];

export const TopologyPanel: React.FC<TopologyPanelProps> = ({
  config,
  stats,
  onChange,
  onSelectPreset,
  onDownloadPlugin,
}) => {
  const patch = (p: Partial<TopologyConfig>) => {
    onChange({ ...config, ...p });
  };

  return (
    <div className="space-y-4 text-xs text-slate-200 pb-6">
      {/* Quick A/B Master Toggle */}
      <div className="bg-[#1b1f29] border border-slate-700/80 rounded-lg p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="font-semibold text-slate-100 text-[13px]">
              Automasi Topologi
            </div>
            <div className="text-[11px] text-slate-400">
              Weld vertex, planar dissolve &amp; Tri → Quad
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              patch({
                enabled: !config.enabled,
                preset: !config.enabled
                  ? config.preset === 'original'
                    ? 'clean_quad'
                    : config.preset
                  : 'original',
              })
            }
            className={`px-3 py-1.5 rounded-md font-semibold text-[11px] transition-colors border ${
              config.enabled
                ? 'bg-sky-500 text-slate-950 border-sky-400 hover:bg-sky-400'
                : 'bg-slate-800 text-slate-300 border-slate-600 hover:bg-slate-700'
            }`}
          >
            {config.enabled ? 'Aktif' : 'Nonaktif'}
          </button>
        </div>

        {/* Before vs After Summary Grid */}
        {stats && (
          <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-700/70 font-mono-tabular">
            <div className="bg-[#13161e] rounded p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400">Vertices</div>
              <div className="text-xs font-semibold text-slate-100 mt-0.5">
                {stats.cleanVertices.toLocaleString('id-ID')}
              </div>
              <div className="text-[10px] text-emerald-400">
                Asli {stats.rawVertices.toLocaleString('id-ID')}
              </div>
            </div>
            <div className="bg-[#13161e] rounded p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400">Faces</div>
              <div className="text-xs font-semibold text-slate-100 mt-0.5">
                {stats.cleanFaces.toLocaleString('id-ID')}
              </div>
              <div className="text-[10px] text-sky-400">
                {stats.quadPercent}% Quad
              </div>
            </div>
            <div className="bg-[#13161e] rounded p-2 border border-slate-800">
              <div className="text-[10px] text-slate-400">Dibersihkan</div>
              <div className="text-xs font-semibold text-slate-100 mt-0.5">
                -{(stats.culledFaces + stats.collapsedFaces).toLocaleString('id-ID')}F
              </div>
              <div className="text-[10px] text-amber-400">
                -{stats.dissolvedVerts.toLocaleString('id-ID')}V
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Topology Presets */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-sky-400" />
          Preset Pipeline Topologi
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {PRESET_ORDER.map((key) => {
            const p = TOPOLOGY_PRESETS[key];
            const active =
              (key === 'original' && !config.enabled) ||
              (config.enabled && config.preset === key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectPreset(key)}
                className={`text-left p-2.5 rounded-lg border transition-colors ${
                  active
                    ? 'bg-sky-500/15 border-sky-500/80 text-slate-100'
                    : 'bg-[#171a23] border-slate-800 hover:border-slate-700 text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-xs">{p.label}</span>
                  {active && <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  {p.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 1: Vertex Welding & Hidden Face Culling */}
      <div className="bg-[#171a23] border border-slate-800 rounded-lg p-3 space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <EyeOff className="w-3.5 h-3.5 text-amber-400" />
          Weld Vertex &amp; Face Tersembunyi
        </div>

        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span className="text-slate-200">Weld Vertex Duplikat</span>
          <input
            type="checkbox"
            checked={config.weldVertices}
            disabled={!config.enabled}
            onChange={(e) => patch({ weldVertices: e.target.checked })}
            className="accent-sky-500 w-4 h-4"
          />
        </label>

        {config.weldVertices && (
          <div>
            <div className="flex justify-between text-[11px] text-slate-400 mb-1">
              <span>Ambang Weld (Epsilon)</span>
              <span className="font-mono-tabular text-slate-200">
                {config.weldThreshold.toFixed(4)}
              </span>
            </div>
            <input
              type="range"
              min={0.0002}
              max={0.004}
              step={0.0002}
              disabled={!config.enabled}
              value={config.weldThreshold}
              onChange={(e) => patch({ weldThreshold: parseFloat(e.target.value) })}
              className="w-full"
            />
          </div>
        )}

        <label className="flex items-center justify-between gap-2 cursor-pointer pt-1 border-t border-slate-800">
          <div>
            <div className="text-slate-200">Hapus Face Tersembunyi</div>
            <div className="text-[10px] text-slate-400">
              Buang sisi bawah balok &amp; belakang quoin/plinth
            </div>
          </div>
          <input
            type="checkbox"
            checked={config.cullHiddenFaces}
            disabled={!config.enabled}
            onChange={(e) => patch({ cullHiddenFaces: e.target.checked })}
            className="accent-sky-500 w-4 h-4 shrink-0"
          />
        </label>

        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <div>
            <div className="text-slate-200">Hapus Alas Bawah (Ground)</div>
            <div className="text-[10px] text-slate-400">
              Hapus poligon tertutup tanah (y ≈ 0)
            </div>
          </div>
          <input
            type="checkbox"
            checked={config.cullGroundFaces}
            disabled={!config.enabled}
            onChange={(e) => patch({ cullGroundFaces: e.target.checked })}
            className="accent-sky-500 w-4 h-4 shrink-0"
          />
        </label>
      </div>

      {/* Section 2: Quadify & Planar Simplify */}
      <div className="bg-[#171a23] border border-slate-800 rounded-lg p-3 space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <Grid2x2Check className="w-3.5 h-3.5 text-sky-400" />
          Retopologi Quad &amp; Planar Dissolve
        </div>

        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <div>
            <div className="text-slate-200">Konversi Tri → Quad</div>
            <div className="text-[10px] text-slate-400">
              Gabung pasangan segitiga koplanar jadi Quad bersih
            </div>
          </div>
          <input
            type="checkbox"
            checked={config.quadify}
            disabled={!config.enabled}
            onChange={(e) => patch({ quadify: e.target.checked })}
            className="accent-sky-500 w-4 h-4 shrink-0"
          />
        </label>

        {config.quadify && (
          <div>
            <div className="flex justify-between text-[11px] text-slate-400 mb-1">
              <span>Sudut Maksimal Quad</span>
              <span className="font-mono-tabular text-slate-200">
                {config.quadMaxAngle}°
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={42}
              step={1}
              disabled={!config.enabled}
              value={config.quadMaxAngle}
              onChange={(e) => patch({ quadMaxAngle: parseInt(e.target.value, 10) })}
              className="w-full"
            />
          </div>
        )}

        <label className="flex items-center justify-between gap-2 cursor-pointer pt-2 border-t border-slate-800">
          <div>
            <div className="text-slate-200">Planar Dissolve</div>
            <div className="text-[10px] text-slate-400">
              Sederhanakan vertex berlebih di permukaan datar
            </div>
          </div>
          <input
            type="checkbox"
            checked={config.planarSimplify}
            disabled={!config.enabled}
            onChange={(e) => patch({ planarSimplify: e.target.checked })}
            className="accent-sky-500 w-4 h-4 shrink-0"
          />
        </label>

        {config.planarSimplify && (
          <div className="space-y-2.5">
            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Sudut Planar</span>
                <span className="font-mono-tabular text-slate-200">
                  {config.planarAngle.toFixed(1)}°
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={16}
                step={0.5}
                disabled={!config.enabled}
                value={config.planarAngle}
                onChange={(e) => patch({ planarAngle: parseFloat(e.target.value) })}
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span>Toleransi Datar</span>
                <span className="font-mono-tabular text-slate-200">
                  {config.planarTol.toFixed(4)}
                </span>
              </div>
              <input
                type="range"
                min={0.0002}
                max={0.008}
                step={0.0002}
                disabled={!config.enabled}
                value={config.planarTol}
                onChange={(e) => patch({ planarTol: parseFloat(e.target.value) })}
                className="w-full"
              />
            </div>
          </div>
        )}
      </div>

      {/* Section 3: QEM Collapse & Normals */}
      <div className="bg-[#171a23] border border-slate-800 rounded-lg p-3 space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <Scissors className="w-3.5 h-3.5 text-emerald-400" />
          QEM Decimate &amp; Shading Normal
        </div>

        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <div>
            <div className="text-slate-200">QEM Edge Collapse (Low-Poly)</div>
            <div className="text-[10px] text-slate-400">
              Kurangi poligon secara adaptif untuk aset game
            </div>
          </div>
          <input
            type="checkbox"
            checked={config.collapseEnabled}
            disabled={!config.enabled}
            onChange={(e) => patch({ collapseEnabled: e.target.checked })}
            className="accent-sky-500 w-4 h-4 shrink-0"
          />
        </label>

        {config.collapseEnabled && (
          <div>
            <div className="flex justify-between text-[11px] text-slate-400 mb-1">
              <span>Target Rasio Face</span>
              <span className="font-mono-tabular text-slate-200">
                {Math.round(config.collapseRatio * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.25}
              max={1}
              step={0.05}
              disabled={!config.enabled}
              value={config.collapseRatio}
              onChange={(e) => patch({ collapseRatio: parseFloat(e.target.value) })}
              className="w-full"
            />
          </div>
        )}

        <div>
          <div className="flex justify-between text-[11px] text-slate-400 mb-1">
            <span className="flex items-center gap-1">
              <SlidersHorizontal className="w-3 h-3" />
              Sudut Crease Normal
            </span>
            <span className="font-mono-tabular text-slate-200">
              {config.creaseAngle}°
            </span>
          </div>
          <input
            type="range"
            min={10}
            max={85}
            step={1}
            disabled={!config.enabled}
            value={config.creaseAngle}
            onChange={(e) => patch({ creaseAngle: parseInt(e.target.value, 10) })}
            className="w-full"
          />
        </div>

        <label className="flex items-center justify-between gap-2 cursor-pointer pt-1 border-t border-slate-800">
          <span className="text-slate-200">Pertahankan Batas Warna Vertex</span>
          <input
            type="checkbox"
            checked={config.preserveColors}
            disabled={!config.enabled}
            onChange={(e) => patch({ preserveColors: e.target.checked })}
            className="accent-sky-500 w-4 h-4"
          />
        </label>

        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <div className="flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-200">Gabung Grup Material di .OBJ</span>
          </div>
          <input
            type="checkbox"
            checked={config.mergeByMaterial}
            disabled={!config.enabled}
            onChange={(e) => patch({ mergeByMaterial: e.target.checked })}
            className="accent-sky-500 w-4 h-4"
          />
        </label>
      </div>

      {/* Companion Script Download */}
      <div className="bg-[#171a23] border border-slate-800 rounded-lg p-3 space-y-2">
        <div className="text-xs font-semibold text-slate-200">
          Add-on Script untuk ChubbyEditor HTML
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Unduh skrip <span className="font-mono-tabular text-slate-200">housemaker_autotopo.js</span> untuk memasang automasi topologi &amp; ekspor Quad langsung di editor HTML lama Anda.
        </p>
        <button
          type="button"
          onClick={onDownloadPlugin}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-medium text-xs transition-colors"
        >
          <Download className="w-3.5 h-3.5 text-sky-400" />
          Unduh housemaker_autotopo.js
        </button>
      </div>
    </div>
  );
};
