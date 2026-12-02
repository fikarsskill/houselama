import React, { useCallback, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Box,
  Download,
  FileArchive,
  Grid,
  Layers,
  PanelRightClose,
  PanelRightOpen,
  Sparkles,
  Sun,
  Moon,
  Eye,
  CheckCircle2,
} from 'lucide-react';
import type {
  HouseParams,
  PartOverride,
  PresetKey,
  SelectedPartInfo,
  TopologyConfig,
  TopologyPresetKey,
  TopologyStats,
  ViewportBackdrop,
  ViewportOverlayMode,
} from './engine/types';
import {
  DEFAULT_PARAMS,
  PRESETS,
  mergeParams,
  randomizeParams,
  setPartHighlight,
} from './engine/houseMaker';
import {
  DEFAULT_TOPOLOGY_CONFIG,
  TOPOLOGY_PRESETS,
  exportCleanGLB,
  exportCleanOBJ,
  exportCleanOBJZip,
  type PolyFaceData,
} from './engine/topologyOptimizer';
import { generateAutoTopoPluginSource } from './engine/pluginGenerator';
import { exportStyleAsJson, parseImportedStyleJson } from './rumah';
import { HouseViewport, type CameraPreset } from './components/HouseViewport';
import { TopologyPanel } from './components/TopologyPanel';
import { HouseControlsPanel } from './components/HouseControlsPanel';

type InspectorTab = 'topo' | 'house';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export default function App() {
  const [params, setParams] = useState<HouseParams>(() => mergeParams(DEFAULT_PARAMS));
  const [topoConfig, setTopoConfig] = useState<TopologyConfig>(DEFAULT_TOPOLOGY_CONFIG);
  const [overlayMode, setOverlayMode] = useState<ViewportOverlayMode>('edit_mode');
  const [backdrop, setBackdrop] = useState<ViewportBackdrop>('draft_dark');
  const [activeTab, setActiveTab] = useState<InspectorTab>('topo');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedPart, setSelectedPart] = useState<SelectedPartInfo | null>(null);
  const [stats, setStats] = useState<TopologyStats | null>(null);
  const [cameraPresetReq, setCameraPresetReq] = useState<{
    preset: CameraPreset;
    seq: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const exportCtxRef = useRef<{
    houseGroup: THREE.Group | null;
    partPolyMap: WeakMap<THREE.Mesh, PolyFaceData> | null;
  }>({ houseGroup: null, partPolyMap: null });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const handleTopologyComputed = useCallback(
    (
      nextStats: TopologyStats,
      houseGroup: THREE.Group,
      partPolyMap: WeakMap<THREE.Mesh, PolyFaceData>,
    ) => {
      setStats(nextStats);
      exportCtxRef.current = { houseGroup, partPolyMap };
    },
    [],
  );

  const handleSelectHousePreset = useCallback((key: PresetKey) => {
    setSelectedPart(null);
    setParams((prev) =>
      mergeParams({
        ...prev,
        floor1WallStyle: DEFAULT_PARAMS.floor1WallStyle,
        openWallKneeHeight: DEFAULT_PARAMS.openWallKneeHeight,
        openWallRails: DEFAULT_PARAMS.openWallRails,
        feedTroughEnabled: DEFAULT_PARAMS.feedTroughEnabled,
        ...PRESETS[key].patch,
        preset: key,
        partOverrides: undefined,
      }),
    );
  }, []);

  const handleRandomize = useCallback(() => {
    setSelectedPart(null);
    setParams((prev) => randomizeParams(prev));
  }, []);

  const handleSelectTopoPreset = useCallback((key: TopologyPresetKey) => {
    const presetCfg = TOPOLOGY_PRESETS[key].config;
    setTopoConfig((prev) => ({
      ...prev,
      ...presetCfg,
      preset: key,
    }));
  }, []);

  const handleUpdatePartOverride = useCallback(
    (partId: string, patch: Partial<PartOverride> | null) => {
      setParams((prev) => {
        const nextOverrides = { ...(prev.partOverrides || {}) };
        if (patch === null) {
          delete nextOverrides[partId];
        } else {
          nextOverrides[partId] = {
            ...(nextOverrides[partId] || {}),
            ...patch,
          };
        }
        return {
          ...prev,
          partOverrides:
            Object.keys(nextOverrides).length > 0 ? nextOverrides : undefined,
        };
      });
    },
    [],
  );

  const handleUpdateHouseParams = useCallback((patch: Partial<HouseParams>) => {
    setParams((prev) => mergeParams({ ...prev, ...patch }));
  }, []);

  const handleRequestCamera = (preset: CameraPreset) => {
    setCameraPresetReq((prev) => ({ preset, seq: (prev?.seq ?? 0) + 1 }));
  };

  const withCleanExport = (fn: (grp: THREE.Group, polyMap: WeakMap<THREE.Mesh, PolyFaceData>) => void) => {
    const { houseGroup, partPolyMap } = exportCtxRef.current;
    if (!houseGroup || !partPolyMap) return;
    if (selectedPart) setPartHighlight(houseGroup, null, 'none');
    try {
      fn(houseGroup, partPolyMap);
    } finally {
      if (selectedPart) setPartHighlight(houseGroup, selectedPart.partId, 'selected');
    }
  };

  const handleExportGLB = () => {
    withCleanExport((grp) => {
      const bytes = exportCleanGLB(grp);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const fname = `${grp.name || 'chubby_house'}_${topoConfig.enabled ? 'clean' : 'raw'}.glb`;
      triggerDownload(new Blob([copy.buffer], { type: 'model/gltf-binary' }), fname);
      showToast(`Diekspor: ${fname}`);
    });
  };

  const handleExportOBJZip = () => {
    withCleanExport((grp, polyMap) => {
      const baseName = `${grp.name || 'chubby_house'}_${topoConfig.enabled ? 'quad' : 'raw'}`;
      const zipBytes = exportCleanOBJZip(grp, baseName, polyMap, topoConfig.mergeByMaterial);
      const copy = new Uint8Array(zipBytes.byteLength);
      copy.set(zipBytes);
      triggerDownload(new Blob([copy.buffer], { type: 'application/zip' }), `${baseName}_OBJ_MTL.zip`);
      showToast(`Diekspor: ${baseName}_OBJ_MTL.zip (Quad + Material)`);
    });
  };

  const handleExportOBJOnly = () => {
    withCleanExport((grp, polyMap) => {
      const objStr = exportCleanOBJ(grp, polyMap, topoConfig.mergeByMaterial);
      const fname = `${grp.name || 'chubby_house'}_${topoConfig.enabled ? 'quad' : 'raw'}.obj`;
      triggerDownload(new Blob([objStr], { type: 'text/plain;charset=utf-8' }), fname);
      showToast(`Diekspor: ${fname}`);
    });
  };

  const handleDownloadPlugin = () => {
    const src = generateAutoTopoPluginSource(topoConfig);
    triggerDownload(
      new Blob([src], { type: 'application/javascript;charset=utf-8' }),
      'housemaker_autotopo.js',
    );
    showToast('Skrip housemaker_autotopo.js berhasil diunduh.');
  };

  const handleExportStyleJson = useCallback(() => {
    const jsonStr = exportStyleAsJson(params);
    const fname = `${params.preset || 'rumah'}_style.json`;
    triggerDownload(
      new Blob([jsonStr], { type: 'application/json;charset=utf-8' }),
      fname,
    );
    showToast(`Diekspor: ${fname}`);
  }, [params, showToast]);

  const handleImportStyleJson = useCallback(
    (rawText: string) => {
      try {
        const parsed = parseImportedStyleJson(rawText);
        if (!parsed) {
          showToast('Format JSON gaya rumah tidak dikenali.');
          return;
        }
        setSelectedPart(null);
        setParams((prev) => mergeParams({ ...prev, ...parsed }));
        showToast('Style JSON berhasil dimuat.');
      } catch {
        showToast('File JSON tidak valid.');
      }
    },
    [showToast],
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#111319] text-slate-100 overflow-hidden">
      {/* Top CAD Studio Bar */}
      <header className="h-12 px-3 bg-[#161922] border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        {/* Brand */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-md bg-sky-500/20 border border-sky-500/50 flex items-center justify-center shrink-0">
            <Box className="w-4 h-4 text-sky-400" />
          </div>
          <div className="min-w-0 leading-tight">
            <h1 className="text-xs sm:text-sm font-bold tracking-tight text-slate-100 truncate">
              Chubby House Maker
            </h1>
            <p className="text-[10px] text-slate-400 hidden sm:block truncate">
              Generator Rumah Prosedural &amp; Automasi Topologi
            </p>
          </div>
        </div>

        {/* Center Viewport & Mode Controls */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {/* Quick A/B Before/After Toggle */}
          <button
            type="button"
            onClick={() =>
              setTopoConfig((c) => ({
                ...c,
                enabled: !c.enabled,
                preset: !c.enabled
                  ? c.preset === 'original'
                    ? 'clean_quad'
                    : c.preset
                  : 'original',
              }))
            }
            className={`px-2.5 py-1 rounded text-[11px] font-semibold border transition-colors shrink-0 flex items-center gap-1.5 ${
              topoConfig.enabled
                ? 'bg-emerald-500/15 border-emerald-500/70 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-amber-500/15 border-amber-500/70 text-amber-300 hover:bg-amber-500/25'
            }`}
            title="Bandingkan topologi asli vs hasil automasi topologi"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{topoConfig.enabled ? 'Auto-Topo: ON' : 'Asli (Berantakan)'}</span>
          </button>

          {/* Overlay Mode Switcher */}
          <div className="flex items-center bg-[#101218] border border-slate-800 rounded p-0.5 shrink-0">
            {(
              [
                ['shaded', 'Shaded'],
                ['quad_wire', 'Wireframe'],
                ['edit_mode', 'Edit Mode'],
                ['xray_topo', 'X-Ray'],
              ] as [ViewportOverlayMode, string][]
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setOverlayMode(mode)}
                className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                  overlayMode === mode
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Camera Views (Desktop) */}
          <div className="hidden lg:flex items-center bg-[#101218] border border-slate-800 rounded p-0.5 shrink-0">
            {(
              [
                ['iso', 'Iso'],
                ['front', 'Depan'],
                ['side', 'Samping'],
                ['top', 'Atas'],
              ] as [CameraPreset, string][]
            ).map(([preset, lbl]) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleRequestCamera(preset)}
                className="px-2 py-1 rounded text-[11px] text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors"
              >
                {lbl}
              </button>
            ))}
          </div>

          {/* Backdrop Switcher */}
          <button
            type="button"
            onClick={() =>
              setBackdrop((b) =>
                b === 'draft_dark'
                  ? 'studio_light'
                  : b === 'studio_light'
                    ? 'clay_warm'
                    : 'draft_dark',
              )
            }
            className="hidden md:flex items-center gap-1 px-2 py-1 rounded bg-[#101218] border border-slate-800 hover:border-slate-700 text-[11px] text-slate-300 shrink-0"
            title="Ganti latar viewport"
          >
            {backdrop === 'draft_dark' ? (
              <Moon className="w-3.5 h-3.5 text-sky-400" />
            ) : backdrop === 'studio_light' ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-orange-300" />
            )}
            <span className="hidden xl:inline">
              {backdrop === 'draft_dark'
                ? 'Dark'
                : backdrop === 'studio_light'
                  ? 'Terang'
                  : 'Clay'}
            </span>
          </button>
        </div>

        {/* Right Export & Inspector Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleExportGLB}
            className="px-2.5 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-[11px] flex items-center gap-1.5 transition-colors"
            title="Ekspor GLB terindeks dengan vertex ter-weld"
          >
            <Download className="w-3.5 h-3.5" />
            <span>.GLB</span>
          </button>

          <button
            type="button"
            onClick={handleExportOBJZip}
            className="hidden sm:flex px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-medium text-[11px] items-center gap-1.5 transition-colors"
            title="Ekspor paket .OBJ (Quad) + .MTL (.zip)"
          >
            <FileArchive className="w-3.5 h-3.5 text-amber-400" />
            <span>.OBJ+.MTL</span>
          </button>

          <button
            type="button"
            onClick={handleExportOBJOnly}
            className="hidden xl:flex px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium text-[11px] items-center gap-1 transition-colors"
            title="Ekspor file .OBJ (Quad bersih)"
          >
            <Grid className="w-3.5 h-3.5 text-sky-400" />
            <span>.OBJ</span>
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen((s) => !s)}
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
            title={sidebarOpen ? 'Sembunyikan Panel' : 'Buka Panel'}
          >
            {sidebarOpen ? (
              <PanelRightClose className="w-4 h-4" />
            ) : (
              <PanelRightOpen className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      {/* Main Studio Body */}
      <div className="flex-1 min-h-0 flex relative">
        {/* 3D Viewport */}
        <HouseViewport
          params={params}
          topoConfig={topoConfig}
          overlayMode={overlayMode}
          backdrop={backdrop}
          cameraPresetReq={cameraPresetReq}
          selectedPart={selectedPart}
          onSelectPart={setSelectedPart}
          onUpdatePartOverride={handleUpdatePartOverride}
          onUpdateParams={handleUpdateHouseParams}
          onTopologyComputed={handleTopologyComputed}
        />

        {/* Right Inspector Sidebar */}
        {sidebarOpen && (
          <aside className="w-[348px] max-w-[90vw] bg-[#13161e] border-l border-slate-800 flex flex-col h-full shrink-0 z-20">
            {/* Inspector Tabs */}
            <div className="grid grid-cols-2 border-b border-slate-800 bg-[#161922] shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('topo')}
                className={`py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                  activeTab === 'topo'
                    ? 'border-sky-400 text-sky-300 bg-[#13161e]'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Automasi Topologi
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('house')}
                className={`py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                  activeTab === 'house'
                    ? 'border-amber-400 text-amber-300 bg-[#13161e]'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Desain Rumah
              </button>
            </div>

            {/* Scrollable Inspector Content */}
            <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-3">
              {activeTab === 'topo' ? (
                <TopologyPanel
                  config={topoConfig}
                  stats={stats}
                  onChange={setTopoConfig}
                  onSelectPreset={handleSelectTopoPreset}
                  onDownloadPlugin={handleDownloadPlugin}
                />
              ) : (
                <HouseControlsPanel
                  params={params}
                  onChange={setParams}
                  onSelectPreset={handleSelectHousePreset}
                  onRandomize={handleRandomize}
                  onExportJson={handleExportStyleJson}
                  onImportJson={handleImportStyleJson}
                />
              )}
            </div>
          </aside>
        )}

        {/* Non-blocking Export Toast */}
        {toast && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
            <div className="bg-[#161b24] border border-emerald-500/60 text-emerald-200 px-3.5 py-2 rounded-lg shadow-xl text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{toast}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
