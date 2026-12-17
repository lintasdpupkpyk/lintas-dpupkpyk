
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Header from "@/components/Header";
import type { BridgeMapItem } from "./types";
import "./persebaran.css";
import {
  getBridgeOperationalStatus,
  hasBridge3DModel,
} from "./bridgeAssets";

const CesiumViewer = dynamic(() => import("./CesiumViewer"), {
  ssr: false,
  loading: () => (
    <div className="lintas-map-loading">
      <div className="lintas-spinner" />
      <span>Menyiapkan Cesium 3D...</span>
    </div>
  ),
});

const DATA_URL = "/api/geojson/jembatan";

type MeasurementMode =
  | "none"
  | "distance"
  | "area"
  | "identify"
  | "profile"
  | "slope";

type MeasurementResult = {
  mode: MeasurementMode;
  distanceM?: number;
  areaM2?: number;
  longitude?: number;
  latitude?: number;
  elevationM?: number;
  pointCount: number;

  profileSamples?: {
    distanceM: number;
    elevationM: number;
  }[];

  minElevationM?: number;
  maxElevationM?: number;
  meanElevationM?: number;
  highestElevationDistanceM?: number;
  lowestElevationDistanceM?: number;
  elevationRangeM?: number;

  minSlopeDeg?: number;
  maxSlopeDeg?: number;
  meanSlopeDeg?: number;
  maxSlopePercent?: number;
  meanSlopePercent?: number;
  slopeSampleCount?: number;
};

type BasemapType =
  | "esri"
  | "osm"
  | "topographic";

type PanelType = "inventory" | "layers" | "analysis" | "info" | null;
type InventoryTab = "2d" | "3d";
type Raw = Record<string, any>;

const BASEMAPS: {
  id: BasemapType;
  name: string;
  description: string;
  preview: string;
}[] = [
  {
    id: "esri",
    name: "Esri Satellite",
    description: "Citra satelit",
    preview: "satellite",
  },
  {
    id: "osm",
    name: "OpenStreetMap",
    description: "Peta jalan dan bangunan",
    preview: "street",
  },
  {
    id: "topographic",
    name: "Esri Topographic",
    description: "Peta topografi",
    preview: "topographic",
  },
];

const CONDITION_LABELS = [
  "Baik",
  "Rusak Ringan",
  "Rusak Sedang",
  "Rusak Berat",
  "Kritis",
  "Runtuh",
];

function textValue(value: unknown, fallback = "Belum diisi") {
  if (
    value === null ||
    value === undefined ||
    String(value).trim() === "" ||
    String(value).toLowerCase() === "null"
  ) {
    return fallback;
  }

  return String(value).trim();
}

function numberValue(value: unknown): number | null {
  if (
    value === null ||
    value === undefined ||
    String(value).trim() === ""
  ) {
    return null;
  }

  const result = Number(String(value).trim().replace(",", "."));
  return Number.isFinite(result) ? result : null;
}

function normalizeAreaName(value: unknown) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function conditionCode(value: unknown): number | null {
  const text = String(value ?? "").trim().toLowerCase();
  const numeric = text.match(/^([0-5])(?:\s|[:.-]|$)/);

  if (numeric) return Number(numeric[1]);
  if (/^(baik|mantap)$/.test(text)) return 0;
  if (text.includes("rusak ringan")) return 1;
  if (text.includes("rusak sedang")) return 2;
  if (text.includes("rusak berat")) return 3;
  if (text.includes("kritis")) return 4;
  if (text.includes("runtuh")) return 5;

  return null;
}

function findValue(properties: Raw, keys: string[]) {
  for (const key of keys) {
    const value = properties[key];

    if (
      value !== undefined &&
      value !== null &&
      String(value).trim() !== ""
    ) {
      return value;
    }
  }

  return "";
}

function normalizeFeature(feature: Raw, index: number): BridgeMapItem {
  const properties: Raw = feature.properties ?? {};
  const coordinates = feature.geometry?.coordinates;

  let longitude = numberValue(properties.longitude);
  let latitude = numberValue(properties.latitude);

  if (
    feature.geometry?.type === "Point" &&
    Array.isArray(coordinates)
  ) {
    longitude = numberValue(coordinates[0]);
    latitude = numberValue(coordinates[1]);
  }

  if (
    longitude === null ||
    latitude === null ||
    longitude < -180 ||
    longitude > 180 ||
    latitude < -90 ||
    latitude > 90
  ) {
    longitude = null;
    latitude = null;
  }

  const rawPhoto = findValue(properties, [
    "foto_url",
    "photo_url",
    "foto",
    "gambar",
    "image_url",
    "thumbnail",
  ]);

  const rawModel = findValue(properties, [
    "model_url",
    "model3d_url",
    "glb_url",
    "gltf_url",
    "url_model",
    "model_3d",
  ]);

  const resolveR2 = (value: unknown) => {
    const url = String(value ?? "").trim();

    if (!url) return "";
    if (/^https?:\/\//i.test(url)) return url;

    const key = url
      .replace(/^\/+/, "")
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");

    return key ? `/api/r2/${key}` : "";
  };

  const nama = textValue(properties.nama, `Jembatan ${index + 1}`);

  return {
    id: textValue(
      properties.id,
      String(feature.id ?? index + 1)
    ),
    nama,
    kemantren: textValue(properties.kemantren),
    kelurahan: textValue(properties.kelurahan),
    kabupaten: textValue(properties.kabupaten),
    ruasJalan: textValue(properties.ruas_jalan),
    status: getBridgeOperationalStatus({ nama }),
    kondisi: textValue(properties.kondisi),
    kemantapan: textValue(properties.kemantapan),
    longitude,
    latitude,
    photoUrl: resolveR2(rawPhoto),
    modelUrl: resolveR2(rawModel),
  };
}

export default function PersebaranPage() {
  const [bridges, setBridges] = useState<BridgeMapItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState("");

  // Inventaris
  const [search, setSearch] = useState("");
  const [inventoryTab, setInventoryTab] =
    useState<InventoryTab>("2d");

  // Pilihan aset
  const [selectedBridge, setSelectedBridge] =
    useState<BridgeMapItem | null>(null);

  const [selectedKelurahan, setSelectedKelurahan] = useState<{
    nama: string;
    kemantren: string;
  } | null>(null);

  // Sinyal kontrol Cesium
  const [flyToSignal, setFlyToSignal] = useState(0);
  const [modelSignal, setModelSignal] = useState(0);
  const [compassSignal, setCompassSignal] = useState(0);
const [finishMeasurementSignal, setFinishMeasurementSignal] = useState(0);
const [undoMeasurementSignal, setUndoMeasurementSignal] = useState(0);
  // Basemap
  const [basemap, setBasemap] = useState<BasemapType>("esri");

  // Visibilitas layer
  const [showBridges, setShowBridges] = useState(true);
  const [showKelurahan, setShowKelurahan] = useState(true);

  // Sidebar dan detail
  const [activeTool, setActiveTool] = useState<PanelType>(null);
  const [showInspector, setShowInspector] = useState(false);

  // Pengukuran
  const [measurementMode, setMeasurementMode] =
    useState<MeasurementMode>("none");

  const [measurementResult, setMeasurementResult] =
    useState<MeasurementResult | null>(null);

  const [clearMeasurementSignal, setClearMeasurementSignal] =
    useState(0);

  const startMeasurement = (mode: MeasurementMode) => {
    setMeasurementResult(null);
    setMeasurementMode(mode);
    setClearMeasurementSignal((value) => value + 1);
  };

  // Menghentikan pengambilan titik, tetapi mempertahankan hasil.
  const finishMeasurement = () => {
    setMeasurementMode("none");
  };

  // Menghapus hasil dan seluruh objek pengukuran dari peta.
  const clearMeasurement = () => {
    setMeasurementMode("none");
    setMeasurementResult(null);
    setClearMeasurementSignal((value) => value + 1);
  };

  // Menutup sidebar sekaligus menghentikan dan membersihkan pengukuran.
  const closeFeaturePanel = () => {
    setMeasurementMode("none");
    setMeasurementResult(null);
    setClearMeasurementSignal((value) => value + 1);
    setActiveTool(null);
  };

const handleMeasurementUpdate = (
  result: MeasurementResult
) => {
  setMeasurementResult(result);

  if (
    result.mode === "identify" ||
    result.mode === "profile"
  ) {
    setMeasurementMode("none");
  }
};

  const openTool = (tool: Exclude<PanelType, null>) => {
    if (activeTool === tool) {
      closeFeaturePanel();
      return;
    }

    // Jika berpindah fitur ketika pengukuran aktif,
    // hentikan dan bersihkan sesi pengukuran.
    if (measurementMode !== "none" || measurementResult !== null) {
      setMeasurementMode("none");
      setMeasurementResult(null);
      setClearMeasurementSignal((value) => value + 1);
    }

    setActiveTool(tool);
  };

  // Memuat data inventaris
  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(DATA_URL, {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const json = await response.json();

      if (!Array.isArray(json.features)) {
        throw new Error("Struktur GeoJSON tidak memiliki features.");
      }

      const normalized: BridgeMapItem[] = (
        json.features as Raw[]
      ).map((feature, index) => normalizeFeature(feature, index));

      setBridges(normalized);
      setUpdated(new Date().toLocaleString("id-ID"));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengambil data."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Daftar inventaris berdasarkan tab
  const modelBridges = useMemo(
    () => bridges.filter((bridge) => hasBridge3DModel(bridge)),
    [bridges]
  );

  const mappedBridges = useMemo(
    () =>
      bridges.filter(
        (bridge) =>
          bridge.longitude !== null && bridge.latitude !== null
      ),
    [bridges]
  );

  const inventoryBridges = useMemo(() => {
    const source =
      inventoryTab === "3d" ? modelBridges : mappedBridges;

    const keyword = search.trim().toLowerCase();

    if (!keyword) return source;

    return source.filter((bridge) =>
      bridge.nama.toLowerCase().includes(keyword)
    );
  }, [bridges, mappedBridges, modelBridges, inventoryTab, search]);

  const mappedCount = mappedBridges.length;

  // Statistik kelurahan yang dipilih
  const selectedKelurahanStats = useMemo(() => {
    if (!selectedKelurahan) return null;

    const key = normalizeAreaName(selectedKelurahan.nama);

    const inArea = bridges.filter(
      (bridge) =>
        normalizeAreaName(bridge.kelurahan) === key
    );

    const counts = CONDITION_LABELS.map((label, code) => ({
      label,
      count: inArea.filter(
        (bridge) => conditionCode(bridge.kondisi) === code
      ).length,
    }));

    const unknown = inArea.filter(
      (bridge) => conditionCode(bridge.kondisi) === null
    ).length;

    return {
      total: inArea.length,
      counts,
      unknown,
    };
  }, [bridges, selectedKelurahan]);

  // Pemilihan wilayah
  const handleSelectKelurahan = (
    nama: string,
    kemantren: string
  ) => {
    setSelectedBridge(null);
    setSelectedKelurahan({ nama, kemantren });
    setShowInspector(false);
  };

  // Fokus kamera ke jembatan
  const handleFlyTo = (bridge: BridgeMapItem) => {
    setSelectedKelurahan(null);
    setSelectedBridge(bridge);
    setShowInspector(true);
    setFlyToSignal((value) => value + 1);
  };

  // Memuat model 3D
  const handleLoadModel = (bridge: BridgeMapItem) => {
    setSelectedKelurahan(null);
    setSelectedBridge(bridge);
    setShowInspector(true);
    setModelSignal((value) => value + 1);
  };
const finishProfileMeasurement = () => {
  if (measurementMode !== "profile") return;

  setFinishMeasurementSignal((value) => value + 1);
  setMeasurementMode("none");
};
const undoProfileMeasurement = () => {
  if (measurementMode !== "profile") return;

  setUndoMeasurementSignal((value) => value + 1);
};
  const activeBasemapName =
    BASEMAPS.find((item) => item.id === basemap)?.name ??
    "Esri Satellite";

  const measurementDisplayMode =
    measurementMode !== "none"
      ? measurementMode
      : measurementResult?.mode ?? "none";

  return (
    <div className="lintas-persebaran-page">
      <Header />

      <main className="lintas-workspace">
        <section className="lintas-map-stage">
          <CesiumViewer
            bridges={bridges}
            selectedKelurahan={selectedKelurahan?.nama ?? null}
            onSelectKelurahan={handleSelectKelurahan}
            selectedBridge={selectedBridge}
            flyToSignal={flyToSignal}
            modelSignal={modelSignal}
            onSelect={handleFlyTo}
            basemap={basemap}
            compassSignal={compassSignal}
            measurementMode={measurementMode}
            clearMeasurementSignal={clearMeasurementSignal}
            onMeasurementUpdate={handleMeasurementUpdate}
            showBridges={showBridges}
            showKelurahan={showKelurahan}
              finishMeasurementSignal={finishMeasurementSignal}
              onFinishMeasurement={finishProfileMeasurement}
  undoMeasurementSignal={undoMeasurementSignal}
          />

          
{/* FLOATING CONTROL RAIL */}
<nav className="lintas-rail" aria-label="Navigasi fitur peta">
  {[
    { id: "inventory", label: "Inventaris", icon: "inventory" },
    { id: "layers", label: "Layer Peta", icon: "layers" },
    { id: "analysis", label: "Analisis Spasial", icon: "analysis" },
    { id: "info", label: "Informasi", icon: "info" },
  ].map((item, index) => (
    <button
      key={item.id}
      type="button"
      className={`${activeTool === item.id ? "active" : ""} ${
        index === 2 ? "rail-break" : ""
      }`}
      onClick={() => openTool(item.id as Exclude<PanelType, null>)}
      aria-pressed={activeTool === item.id}
      aria-label={item.label}
      title={item.label}
    >
      <span className="rail-icon">
        {item.icon === "inventory" && (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="4" y="4" width="16" height="16" rx="2" />
            <path d="M8 8h8M8 12h8M8 16h5" />
          </svg>
        )}

        {item.icon === "layers" && (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m12 3 9 5-9 5-9-5 9-5Z" />
            <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
          </svg>
        )}

        {item.icon === "analysis" && (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 19V5M4 19h16" />
            <path d="m7 15 4-5 3 2 5-7" />
            <path d="M16 5h3v3" />
          </svg>
        )}

        {item.icon === "info" && (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5M12 7h.01" />
          </svg>
        )}
      </span>

      <span className="rail-tooltip">{item.label}</span>
    </button>
  ))}
</nav>


          {/* Panel fitur */}
          {activeTool && (
            <aside className="lintas-feature-panel">
              <div className="lintas-feature-head">
                <div>

                  <h1>
                    {activeTool === "inventory"
                      ? "Inventaris Jembatan"
                      : activeTool === "layers"
                        ? "Layer Peta"
                        : activeTool === "analysis"
                          ? "Analisis Spasial"
                          : "Informasi"}
                  </h1>
                </div>

                <button
                  type="button"
                  className="lintas-panel-close"
                  onClick={closeFeaturePanel}
                  aria-label="Tutup panel"
                >
                  ×
                </button>
              </div>

              {/* INVENTARIS */}
              {activeTool === "inventory" && (
                <div className="lintas-feature-content lintas-inventory-content">
                  <div className="lintas-inventory-tabs">
                    <button
                      type="button"
                      className={
                        inventoryTab === "2d" ? "active" : ""
                      }
                      onClick={() => {
                        setInventoryTab("2d");
                        setSearch("");
                      }}
                    >
                      <span>Jembatan 2D</span>
                      <strong>{mappedBridges.length}</strong>
                    </button>

                    <button
                      type="button"
                      className={
                        inventoryTab === "3d" ? "active" : ""
                      }
                      onClick={() => {
                        setInventoryTab("3d");
                        setSearch("");
                      }}
                    >
                      <span>Jembatan 3D</span>
                      <strong>{modelBridges.length}</strong>
                    </button>
                  </div>

                  <label className="lintas-search-box">
                    <span>⌕</span>
                    <input
                      type="search"
                      placeholder="Cari nama jembatan..."
                      value={search}
                      onChange={(event) =>
                        setSearch(event.target.value)
                      }
                    />

                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch("")}
                        aria-label="Hapus pencarian"
                      >
                        ×
                      </button>
                    )}
                  </label>

                  <div className="lintas-list-toolbar">
                    <strong>
                      {loading
                        ? "Memuat data..."
                        : `${inventoryBridges.length} jembatan`}
                    </strong>

                    <button
                      type="button"
                      onClick={() => void loadData()}
                      disabled={loading}
                      title="Muat ulang data"
                    >
                      ↻
                    </button>
                  </div>

                  {error && (
                    <div className="lintas-error-box">
                      <b>Data gagal dimuat</b>
                      <span>{error}</span>
                      <button
                        type="button"
                        onClick={() => void loadData()}
                      >
                        Coba lagi
                      </button>
                    </div>
                  )}

                  <div className="lintas-asset-list">
                    {inventoryBridges.map((bridge) => (
                      <article
                        key={bridge.id}
                        className={`lintas-asset-card ${
                          selectedBridge?.id === bridge.id
                            ? "active"
                            : ""
                        }`}
                      >
                        <button
                          type="button"
                          className="lintas-asset-main"
                          onClick={() => handleFlyTo(bridge)}
                        >
                          {bridge.photoUrl ? (
                            <img
                              src={bridge.photoUrl}
                              alt={bridge.nama}
                              loading="lazy"
                            />
                          ) : (
                            <div className="lintas-asset-placeholder">
                              <span>▤</span>
                            </div>
                          )}

                          <div className="lintas-asset-info">
                            <strong>{bridge.nama}</strong>
                            <small>
                              {bridge.kelurahan !== "Belum diisi"
                                ? `${bridge.kelurahan}, `
                                : ""}
                              {bridge.kemantren}
                            </small>
                          </div>
                        </button>

                        <div className="lintas-asset-actions">
                          <span className="lintas-condition">
                            {bridge.kondisi}
                          </span>

                          <button
                            type="button"
                            className="lintas-fly-button"
                            onClick={() => handleFlyTo(bridge)}
                          >
                            Lokasi ↗
                          </button>

                          {inventoryTab === "3d" && (
                            <button
                              type="button"
                              className="lintas-load-button"
                              onClick={() => handleLoadModel(bridge)}
                            >
                              Muat 3D
                            </button>
                          )}
                        </div>
                      </article>
                    ))}

                    {!loading && inventoryBridges.length === 0 && (
                      <div className="lintas-empty">
                        {search
                          ? "Nama jembatan tidak ditemukan."
                          : "Belum ada data jembatan pada kategori ini."}
                      </div>
                    )}
                  </div>

                  <div className="lintas-sidebar-footer">
                    <span>
                      {updated ? `Update: ${updated}` : "Menunggu data"}
                    </span>
                    <span>GeoJSON · Cloudflare R2</span>
                  </div>
                </div>
              )}

              {/* LAYER PETA */}
              {activeTool === "layers" && (
                <div className="lintas-feature-content">
                  <div className="lintas-section-title">
                    Peta dasar
                  </div>

                  <div className="lintas-basemap-list">
                    {BASEMAPS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`lintas-layer-choice ${
                          basemap === item.id ? "active" : ""
                        }`}
                        onClick={() => setBasemap(item.id)}
                      >
                        <span
                          className={`lintas-layer-preview ${item.preview}`}
                        />

                        <span>
                          <b>{item.name}</b>
                          <small>{item.description}</small>
                        </span>

                        <i>
                          {basemap === item.id ? "✓" : "○"}
                        </i>
                      </button>
                    ))}
                  </div>

                  <div className="lintas-section-title">
                    Layer tematik
                  </div>

                  <label className="lintas-layer-toggle">
                    <span className="lintas-layer-dot" />
                    <span className="lintas-layer-toggle-info">
                      <b>Titik jembatan</b>
                      <small>
                        {mappedCount} titik koordinat valid
                      </small>
                    </span>
                    <input
                      type="checkbox"
                      checked={showBridges}
                      onChange={(event) =>
                        setShowBridges(event.target.checked)
                      }
                    />
                  </label>

                  <label className="lintas-layer-toggle">
                    <span className="lintas-layer-dot area" />
                    <span className="lintas-layer-toggle-info">
                      <b>Batas administrasi kelurahan</b>
                      <small>Area administrasi pada peta</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={showKelurahan}
                      onChange={(event) =>
                        setShowKelurahan(event.target.checked)
                      }
                    />
                  </label>

                  <p className="lintas-panel-hint">
                    Aktifkan atau nonaktifkan layer sesuai
                    kebutuhan visualisasi peta.
                  </p>
                </div>
              )}


{/* ANALISIS SPASIAL */}
{activeTool === "analysis" && (
  <div className="lintas-feature-content">
    <div className="lintas-section-title">
      Kontrol navigasi
    </div>

    <button
      type="button"
      className="lintas-analysis-action"
      onClick={() =>
        setCompassSignal((value) => value + 1)
      }
    >
      <span className="lintas-analysis-icon">⌖</span>
      <span>
        <b>Reset orientasi peta</b>
        <small>Kembali ke arah utara</small>
      </span>
      <span>↻</span>
    </button>

    <div className="lintas-section-title">
      Pengukuran
    </div>

    <button
      type="button"
      className={`lintas-analysis-action ${
        measurementDisplayMode === "distance" ? "active" : ""
      }`}
      onClick={() => startMeasurement("distance")}
    >
      <span className="lintas-analysis-icon">↔</span>
      <span>
        <b>Pengukuran jarak</b>
        <small>Mengukur jarak antar titik</small>
      </span>
      <span>›</span>
    </button>

    {measurementDisplayMode === "distance" && (
      <div className="lintas-measure-sidebar">
        <div className="lintas-measure-status">
          <span
            className={
              measurementMode === "none"
                ? "lintas-measure-dot-finished"
                : ""
            }
          />
          {measurementMode === "distance"
            ? "Klik titik pada peta untuk mengukur jarak"
            : "Pengukuran selesai"}
        </div>

        {measurementResult?.mode === "distance" && (
          <div className="lintas-measure-result">
            <div>
              <span>Total jarak</span>
              <strong>
                {measurementResult.distanceM !== undefined
                  ? measurementResult.distanceM >= 1000
                    ? `${(measurementResult.distanceM / 1000).toFixed(3)} km`
                    : `${measurementResult.distanceM.toFixed(2)} m`
                  : "-"}
              </strong>
            </div>
            <div>
              <span>Jumlah titik</span>
              <strong>{measurementResult.pointCount}</strong>
            </div>
          </div>
        )}

        <div className="lintas-measure-actions">
          <button type="button" onClick={clearMeasurement}>
            Hapus hasil
          </button>
          {measurementMode === "distance" && (
            <button type="button" onClick={finishMeasurement}>
              Selesai
            </button>
          )}
        </div>
      </div>
    )}

    <button
      type="button"
      className={`lintas-analysis-action ${
        measurementDisplayMode === "area" ? "active" : ""
      }`}
      onClick={() => startMeasurement("area")}
    >
      <span className="lintas-analysis-icon">◇</span>
      <span>
        <b>Pengukuran luas</b>
        <small>Menghitung luas area pada peta</small>
      </span>
      <span>›</span>
    </button>

    {measurementDisplayMode === "area" && (
      <div className="lintas-measure-sidebar">
        <div className="lintas-measure-status">
          <span
            className={
              measurementMode === "none"
                ? "lintas-measure-dot-finished"
                : ""
            }
          />
          {measurementMode === "area"
            ? "Klik minimal tiga titik untuk membentuk area"
            : "Pengukuran selesai"}
        </div>

        {measurementResult?.mode === "area" && (
          <div className="lintas-measure-result">
            <div>
              <span>Luas area</span>
              <strong>
                {measurementResult.areaM2 !== undefined
                  ? measurementResult.areaM2 >= 10000
                    ? `${(measurementResult.areaM2 / 10000).toFixed(4)} ha`
                    : `${measurementResult.areaM2.toFixed(2)} m²`
                  : "-"}
              </strong>
            </div>
            <div>
              <span>Jumlah titik</span>
              <strong>{measurementResult.pointCount}</strong>
            </div>
          </div>
        )}

        <div className="lintas-measure-actions">
          <button type="button" onClick={clearMeasurement}>
            Hapus hasil
          </button>
          {measurementMode === "area" && (
            <button type="button" onClick={finishMeasurement}>
              Selesai
            </button>
          )}
        </div>
      </div>
    )}

    <div className="lintas-section-title">
      Analisis elevasi
    </div>

    <button
      type="button"
      className={`lintas-analysis-action ${
        measurementDisplayMode === "identify" ? "active" : ""
      }`}
      onClick={() => startMeasurement("identify")}
    >
      <span className="lintas-analysis-icon">⌁</span>
      <span>
        <b>Identifikasi elevasi</b>
        <small>
          Klik lokasi untuk melihat koordinat dan elevasi DTM
        </small>
      </span>
      <span>›</span>
    </button>

    {measurementDisplayMode === "identify" && (
      <div className="lintas-measure-sidebar">
        <div className="lintas-measure-status">
          <span
            className={
              measurementMode === "none"
                ? "lintas-measure-dot-finished"
                : ""
            }
          />
          {measurementResult?.mode === "identify"
            ? "Identifikasi titik selesai"
            : "Klik satu lokasi pada peta"}
        </div>

        {measurementResult?.mode === "identify" && (
          <div className="lintas-measure-result">
            <div>
              <span>Longitude</span>
              <strong>
                {measurementResult.longitude?.toFixed(7) ?? "-"}
              </strong>
            </div>
            <div>
              <span>Latitude</span>
              <strong>
                {measurementResult.latitude?.toFixed(7) ?? "-"}
              </strong>
            </div>
            <div>
              <span>Elevasi DTM</span>
              <strong>
                {measurementResult.elevationM !== undefined
                  ? `${measurementResult.elevationM.toFixed(2)} m`
                  : "Tidak tersedia"}
              </strong>
            </div>
          </div>
        )}

        {measurementResult?.mode === "identify" && (
          <div className="lintas-measure-actions">
            <button type="button" onClick={clearMeasurement}>
              Hapus hasil
            </button>
          </div>
        )}
      </div>
    )}

    <button
  type="button"
  className={`lintas-analysis-action ${
    measurementDisplayMode === "profile" ? "active" : ""
  }`}
  onClick={() => startMeasurement("profile")}
>
  <span className="lintas-analysis-icon">⌁</span>
  <span>
    <b>Profil elevasi</b>
    <small>Grafik elevasi sepanjang garis A–B</small>
  </span>
  <span>›</span>
</button>

{measurementDisplayMode === "profile" && (
  <div className="lintas-measure-sidebar">
    <div className="lintas-measure-status">
      <span
        className={
          measurementMode === "none"
            ? "lintas-measure-dot-finished"
            : ""
        }
      />
      {measurementMode === "profile"
        ? "Pilih minimal dua titik pada peta"
        : measurementResult?.mode === "profile"
          ? "Profil elevasi berhasil dihitung"
          : "Belum ada hasil profil elevasi"}
    </div>

    {measurementMode === "profile" && (
      <>
        <p className="lintas-panel-hint">
          Klik beberapa titik untuk membentuk lintasan profil.
          Tekan Selesai setelah titik terakhir dipilih.
        </p>

        <div className="lintas-measure-actions">
          <button
            type="button"
            onClick={undoProfileMeasurement}
          >
            Undo Titik
          </button>

          <button
            type="button"
            onClick={finishProfileMeasurement}
          >
            Selesai
          </button>
        </div>
      </>
    )}

    {measurementResult?.mode === "profile" && (
      <>
        <div className="lintas-measure-result">
          <div>
            <span>Jarak lintasan</span>
            <strong>
              {measurementResult.distanceM !== undefined
                ? measurementResult.distanceM >= 1000
                  ? `${(measurementResult.distanceM / 1000).toFixed(3)} km`
                  : `${measurementResult.distanceM.toFixed(2)} m`
                : "-"}
            </strong>
          </div>

          <div>
            <span>Elevasi minimum</span>
            <strong>
              {measurementResult.minElevationM?.toFixed(2) ?? "-"} m
            </strong>
          </div>

          <div>
            <span>Elevasi maksimum</span>
            <strong>
              {measurementResult.maxElevationM?.toFixed(2) ?? "-"} m
            </strong>
          </div>

          <div>
            <span>Elevasi rata-rata</span>
            <strong>
              {measurementResult.meanElevationM?.toFixed(2) ?? "-"} m
            </strong>
          </div>

          <div>
            <span>Perbedaan elevasi</span>
            <strong>
              {measurementResult.elevationRangeM?.toFixed(2) ?? "-"} m
            </strong>
          </div>

          <div>
            <span>Jumlah titik gambar</span>
            <strong>{measurementResult.pointCount}</strong>
          </div>
        </div>

        <div className="lintas-profile-chart">
          <svg
            viewBox="0 0 340 190"
            role="img"
            aria-label="Grafik profil elevasi"
          >
            {(() => {
              const samples =
                measurementResult.profileSamples ?? [];

              if (samples.length < 2) return null;

              const width = 270;
              const height = 125;
              const left = 48;
              const top = 12;
              const bottom = top + height;

              const minDistance = 0;
              const maxDistance =
                samples[samples.length - 1].distanceM || 1;

              const elevations = samples.map(
                (sample) => sample.elevationM
              );

              const minElevation = Math.min(...elevations);
              const maxElevation = Math.max(...elevations);
              const elevationRange = Math.max(
                maxElevation - minElevation,
                0.1
              );

              const getX = (distance: number) =>
                left +
                ((distance - minDistance) / maxDistance) * width;

              const getY = (elevation: number) =>
                top +
                height -
                ((elevation - minElevation) / elevationRange) *
                  height;

              const points = samples
                .map(
                  (sample) =>
                    `${getX(sample.distanceM)},${getY(sample.elevationM)}`
                )
                .join(" ");

              return (
                <>
                  {[0, 1, 2, 3, 4].map((index) => {
                    const y = top + (height / 4) * index;
                    const elevation =
                      maxElevation -
                      (elevationRange / 4) * index;

                    return (
                      <g key={`y-${index}`}>
                        <line
                          x1={left}
                          y1={y}
                          x2={left + width}
                          y2={y}
                          stroke="currentColor"
                          opacity=".15"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={left - 7}
                          y={y + 4}
                          fontSize="9"
                          textAnchor="end"
                          fill="currentColor"
                        >
                          {elevation.toFixed(1)}
                        </text>
                      </g>
                    );
                  })}

                  {[0, 1, 2, 3, 4].map((index) => {
                    const distance =
                      (maxDistance / 4) * index;
                    const x = left + (width / 4) * index;

                    return (
                      <g key={`x-${index}`}>
                        <line
                          x1={x}
                          y1={top}
                          x2={x}
                          y2={bottom}
                          stroke="currentColor"
                          opacity=".12"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={x}
                          y={bottom + 14}
                          fontSize="9"
                          textAnchor="middle"
                          fill="currentColor"
                        >
                          {distance.toFixed(0)}
                        </text>
                      </g>
                    );
                  })}

                  <line
                    x1={left}
                    y1={top}
                    x2={left}
                    y2={bottom}
                    stroke="currentColor"
                    opacity=".65"
                  />

                  <line
                    x1={left}
                    y1={bottom}
                    x2={left + width}
                    y2={bottom}
                    stroke="currentColor"
                    opacity=".65"
                  />

                  <polyline
                    points={points}
                    fill="none"
                    stroke="#34D399"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />

                  <text
                    x={left + width / 2}
                    y="185"
                    fontSize="10"
                    textAnchor="middle"
                    fill="currentColor"
                  >
                    Jarak (m)
                  </text>

                  <text
                    x="10"
                    y={top + height / 2}
                    fontSize="10"
                    textAnchor="middle"
                    fill="currentColor"
                    transform={`rotate(-90 10 ${top + height / 2})`}
                  >
                    Elevasi (m)
                  </text>
                </>
              );
            })()}
          </svg>
        </div>

        <div className="lintas-measure-result">
          <div>
            <span>Lokasi elevasi tertinggi</span>
            <strong>
              {measurementResult.highestElevationDistanceM?.toFixed(1) ?? "-"} m
              {" dari awal"}
            </strong>
          </div>

          <div>
            <span>Lokasi elevasi terendah</span>
            <strong>
              {measurementResult.lowestElevationDistanceM?.toFixed(1) ?? "-"} m
              {" dari awal"}
            </strong>
          </div>

          <div>
            <span>Kemiringan maksimum</span>
            <strong>
              {measurementResult.maxSlopeDeg?.toFixed(2) ?? "-"}°
              {" / "}
              {measurementResult.maxSlopePercent?.toFixed(2) ?? "-"}%
            </strong>
          </div>

          <div>
            <span>Kemiringan rata-rata</span>
            <strong>
              {measurementResult.meanSlopeDeg?.toFixed(2) ?? "-"}°
              {" / "}
              {measurementResult.meanSlopePercent?.toFixed(2) ?? "-"}%
            </strong>
          </div>
        </div>
      </>
    )}

    <div className="lintas-measure-actions">
      <button type="button" onClick={clearMeasurement}>
        Hapus Hasil
      </button>
    </div>
  </div>
)}

<button
  type="button"
  className={`lintas-analysis-action ${
    measurementDisplayMode === "slope" ? "active" : ""
  }`}
  onClick={() => startMeasurement("slope")}
>
  <span className="lintas-analysis-icon">◩</span>
  <span>
    <b>Kemiringan lereng</b>
    <small>Analisis gradien permukaan berdasarkan DTM</small>
  </span>
  <span>›</span>
</button>

{measurementDisplayMode === "slope" && (
  <div className="lintas-measure-sidebar">
    <div className="lintas-measure-status">
      {measurementMode === "slope"
        ? "Gambar area dengan minimal tiga titik"
        : "Analisis area selesai"}
    </div>

    {measurementResult?.mode === "slope" && (
      <div className="lintas-measure-result">
        <div>
          <span>Luas area</span>
          <strong>
            {measurementResult.areaM2 !== undefined
              ? measurementResult.areaM2 >= 10000
                ? `${(measurementResult.areaM2 / 10000).toFixed(3)} ha`
                : `${measurementResult.areaM2.toFixed(2)} m²`
              : "-"}
          </strong>
        </div>
        <div>
          <span>Kemiringan minimum</span>
          <strong>
            {measurementResult.minSlopeDeg?.toFixed(2)}°
          </strong>
        </div>
        <div>
          <span>Kemiringan maksimum</span>
          <strong>
            {measurementResult.maxSlopeDeg?.toFixed(2)}°
          </strong>
        </div>
        <div>
          <span>Rata-rata kemiringan</span>
          <strong>
            {measurementResult.meanSlopeDeg?.toFixed(2)}°
          </strong>
        </div>
        <div>
          <span>Rata-rata kemiringan (%)</span>
          <strong>
            {measurementResult.meanSlopePercent?.toFixed(2)}%
          </strong>
        </div>
        <div>
          <span>Jumlah sampel</span>
          <strong>
            {measurementResult.slopeSampleCount}
          </strong>
        </div>
      </div>
    )}

    <div className="lintas-measure-actions">
      <button type="button" onClick={clearMeasurement}>
        Hapus hasil
      </button>
      {measurementMode === "slope" && (
        <button type="button" onClick={finishMeasurement}>
          Selesai
        </button>
      )}
    </div>
  </div>
)}
    <p className="lintas-panel-hint">
      Hasil pengukuran ditampilkan langsung di bawah alat
      yang digunakan. Klik Hapus hasil untuk membersihkan
      pengukuran dari peta.
    </p>
  </div>
)}


              {/* INFORMASI */}
              {activeTool === "info" && (
                <div className="lintas-feature-content">
                  <div className="lintas-section-title">
                    Informasi sistem
                  </div>

                  <div className="lintas-system-card">
                    <span>Sistem koordinat</span>
                    <b>WGS 84 · EPSG:4326</b>

                    <span>Data inventaris</span>
                    <b>GeoJSON</b>

                    <span>Penyimpanan aset</span>
                    <b>Cloudflare R2</b>

                    <span>Visualisasi peta</span>
                    <b>CesiumJS</b>

                    <span>Terrain</span>
                    <b>DTM / 3D Terrain</b>

                    <span>Basemap aktif</span>
                    <b>{activeBasemapName}</b>

                    <span>Pembaruan data</span>
                    <b>{updated || "Belum tersedia"}</b>
                  </div>

            

                  <div className="lintas-section-title">
                    Panduan penggunaan
                  </div>

                  <div className="lintas-info-guide">
                    <p>
                      <b>1. Inventaris</b>
                      <span>
                        Pilih jembatan 2D atau 3D untuk melihat
                        lokasi dan informasi aset.
                      </span>
                    </p>

                    <p>
                      <b>2. Layer Peta</b>
                      <span>
                        Ganti peta dasar dan atur tampilan layer
                        tematik.
                      </span>
                    </p>

                    <p>
                      <b>3. Analisis Spasial</b>
                      <span>
                        Gunakan alat pengukuran dan identifikasi
                        elevasi pada peta.
                      </span>
                    </p>
                  </div>

                  <div className="lintas-data-note">
                    <span className="lintas-live-dot" />
                    Data inventaris
                    <b>
                      {error ? "Perlu pemeriksaan" : "Terhubung"}
                    </b>
                  </div>

                  {error && (
                    <div className="lintas-error-box">
                      <b>Data belum berhasil dimuat</b>
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    className="lintas-info-refresh"
                    onClick={() => void loadData()}
                    disabled={loading}
                  >
                    {loading ? "Memuat data..." : "↻ Perbarui data"}
                  </button>
                </div>
              )}
            </aside>
          )}

          {/* Ringkasan wilayah terpilih */}
          {selectedKelurahan && selectedKelurahanStats && (
            <aside className="lintas-kelurahan-summary">
              <div className="lintas-kelurahan-summary-head">
                <div>
                  <strong>{selectedKelurahan.nama}</strong>
                  <span>
                    {selectedKelurahan.kemantren || "Kota Yogyakarta"}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedKelurahan(null)}
                  aria-label="Tutup statistik kelurahan"
                >
                  ×
                </button>
              </div>

              <div className="lintas-kelurahan-total">
                <strong>{selectedKelurahanStats.total}</strong>
                <span>Jumlah jembatan</span>
              </div>

              <div className="lintas-kelurahan-breakdown">
                {selectedKelurahanStats.counts.map((item) => (
                  <div key={item.label}>
                    <span>{item.label}</span>
                    <strong>{item.count}</strong>
                  </div>
                ))}

                {selectedKelurahanStats.unknown > 0 && (
                  <div>
                    <span>Kondisi belum terklasifikasi</span>
                    <strong>{selectedKelurahanStats.unknown}</strong>
                  </div>
                )}
              </div>
            </aside>
          )}

          {/* Detail jembatan */}
          {showInspector && selectedBridge && (
            <aside className="lintas-inspector">
              <div className="lintas-inspector-heading">
                <span>BRIDGE ASSET · DETAIL</span>
                <button
                  type="button"
                  onClick={() => setShowInspector(false)}
                  aria-label="Tutup panel"
                >
                  ×
                </button>
              </div>

              <h2>{selectedBridge.nama}</h2>
              <p>
                {selectedBridge.kelurahan},{" "}
                {selectedBridge.kemantren}
              </p>

              {selectedBridge.photoUrl && (
                <img
                  className="lintas-inspector-photo"
                  src={selectedBridge.photoUrl}
                  alt={selectedBridge.nama}
                />
              )}

              <div className="lintas-inspector-grid">
                <div>
                  <span>Kondisi</span>
                  <strong>{selectedBridge.kondisi}</strong>
                </div>

                <div>
                  <span>Status</span>
                  <strong>{selectedBridge.status}</strong>
                </div>

                <div>
                  <span>Kemantapan</span>
                  <strong>{selectedBridge.kemantapan}</strong>
                </div>

                <div>
                  <span>Kabupaten/Kota</span>
                  <strong>{selectedBridge.kabupaten}</strong>
                </div>

                <div>
                  <span>Ruas jalan</span>
                  <strong>{selectedBridge.ruasJalan}</strong>
                </div>

                <div>
                  <span>Koordinat</span>
                  <strong>
                    {selectedBridge.longitude !== null &&
                    selectedBridge.latitude !== null
                      ? `${selectedBridge.longitude.toFixed(6)}, ${selectedBridge.latitude.toFixed(6)}`
                      : "Belum tersedia"}
                  </strong>
                </div>
              </div>

              <button
                type="button"
                className="lintas-inspector-load"
                onClick={() => handleLoadModel(selectedBridge)}
                disabled={!hasBridge3DModel(selectedBridge)}
              >
                {hasBridge3DModel(selectedBridge)
                  ? "Muat model 3D"
                  : "Model 3D belum tersedia"}
              </button>
            </aside>
          )}

          

          {/* Metadata peta */}
          <div className="lintas-map-bottom">
            <span>WGS 84 · EPSG:4326</span>
            <span>
              {mappedCount} / {bridges.length} titik terpetakan
            </span>
            <span>{activeBasemapName}</span>
          </div>
        </section>
      </main>
    </div>
  );
}
