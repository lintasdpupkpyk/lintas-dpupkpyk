"use client";

import Header from "@/components/Header";
import { getBridgeBySlug, getBridgeConditionLabel } from "@/data/bridges";
import { getCesiumToken } from "@/lib/cesium";
import type { BridgeData } from "@/data/bridges/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import type * as Cesium from "cesium";

import "cesium/Build/Cesium/Widgets/widgets.css";

type CesiumLayerState = {
  area: boolean;
  river: boolean;
};

const CONDITION_COLORS: Record<number, string> = {
  0: "#16a36a",
  1: "#e5a52e",
  2: "#e67e22",
  3: "#dc5656",
  4: "#a83232",
  5: "#541d35",
};

declare global {
  interface Window {
    CESIUM_BASE_URL: string;
    Cesium?: typeof import("cesium");
  }
}

let cesiumLoadPromise: Promise<typeof import("cesium")> | null = null;

function loadCesiumRuntime(): Promise<typeof import("cesium")> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Cesium hanya dapat dimuat di browser."));
  }

  window.CESIUM_BASE_URL = "/cesium/";

  if (window.Cesium) {
    return Promise.resolve(window.Cesium);
  }

  if (cesiumLoadPromise) {
    return cesiumLoadPromise;
  }

  cesiumLoadPromise = new Promise((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(
      'script[data-cesium-runtime="true"]',
    );

    const handleLoad = () => {
      if (window.Cesium) {
        resolve(window.Cesium);
      } else {
        reject(
          new Error(
            "Cesium.js dimuat, tetapi objek window.Cesium tidak tersedia.",
          ),
        );
      }
    };

    const handleError = () => {
      reject(new Error("Gagal memuat runtime Cesium dari /cesium/Cesium.js."));
    };

    if (!script) {
      script = document.createElement("script");
      script.src = "/cesium/Cesium.js";
      script.async = true;
      script.dataset.cesiumRuntime = "true";
    }

    script.addEventListener("load", handleLoad, { once: true });
    script.addEventListener("error", handleError, { once: true });

    if (!script.isConnected) {
      document.head.appendChild(script);
    }
  });

  return cesiumLoadPromise.catch((error) => {
    cesiumLoadPromise = null;
    throw error;
  });
}

function getConditionColor(value: number | null) {
  if (value === null) return "#8993a4";
  return CONDITION_COLORS[value] ?? "#8993a4";
}

function formatCoordinate(value: number) {
  return Number.isFinite(value) ? value.toFixed(6) : "-";
}

function getLatestHistory(bridge: BridgeData) {
  return [...bridge.history]
    .filter((item) => item.value !== null)
    .sort((a, b) => b.year - a.year)[0];
}

function getConditionDescription(value: number | null) {
  const descriptions: Record<number, string> = {
    0: "Kondisi jembatan tergolong baik.",
    1: "Diperlukan pemeliharaan dan perbaikan rutin.",
    2: "Diperlukan penanganan terhadap kerusakan sedang.",
    3: "Diperlukan penanganan segera terhadap kerusakan berat.",
    4: "Kondisi kritis dan membutuhkan penanganan prioritas.",
    5: "Kondisi runtuh.",
  };

  if (value === null) return "Belum tersedia data kondisi.";
  return descriptions[value] ?? "Status kondisi belum diketahui.";
}

function getCurrentWibMinutes() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);

  return hour * 60 + minute;
}

function getWibJulianDate(
  CesiumRuntime: typeof import("cesium"),
  minutes: number,
) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);

  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;

  // WIB = UTC + 7 jam.
  const date = new Date(
    Date.UTC(year, month - 1, day, hour - 7, minute),
  );

  return CesiumRuntime.JulianDate.fromDate(date);
}

function formatWibTime(minutes: number) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}


function CesiumBridgeViewer({ bridge }: { bridge: BridgeData }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<Cesium.Viewer | null>(null);
  const cesiumModuleRef = useRef<typeof import("cesium") | null>(null);
  const terrainProviderRef = useRef<Cesium.TerrainProvider | null>(null);

  const mainTilesetRef = useRef<Cesium.Cesium3DTileset | null>(null);
  const tilesetsRef = useRef<{
    area?: Cesium.Cesium3DTileset;
    river?: Cesium.Cesium3DTileset;
  }>({});
  const measurementHandlerRef =
    useRef<Cesium.ScreenSpaceEventHandler | null>(null);
  const measurementEntitiesRef = useRef<Cesium.Entity[]>([]);
  const measurementPointsRef = useRef<Cesium.Cartesian3[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fullscreen, setFullscreen] = useState(false);
  const [activePanel, setActivePanel] = useState<
    | "layers"
    | "visual"
    | "measurement"
    | "camera"
    | "environment"
    | "advanced"
    | null
  >(null);

  const [layers, setLayers] = useState<CesiumLayerState>({
    area: true,
    river: true,
  });

  const [lighting, setLighting] = useState("day");
  const [transparency, setTransparency] = useState(100);
  const [clipping, setClipping] = useState(false);
  const [clipAxis, setClipAxis] = useState<"x" | "y" | "z">("x");
  const [clipPosition, setClipPosition] = useState(0);

  const [bloom, setBloom] = useState(false);
  const [streetViewOpen, setStreetViewOpen] = useState(false);
  const [terrainVisible, setTerrainVisible] = useState(true);
  const [fogEnabled, setFogEnabled] = useState(true);
  const [atmosphereEnabled, setAtmosphereEnabled] = useState(true);
  const [shadowsEnabled, setShadowsEnabled] = useState(false);
  const [clipDirection, setClipDirection] = useState<"top-down" | "bottom-up">("top-down");
  const [fxaaEnabled, setFxaaEnabled] = useState(true);
  const [atmosphereBrightness, setAtmosphereBrightness] = useState(0.1);

  const [measurementMode, setMeasurementMode] = useState<
    "none" | "distance" | "area" | "height" | "profile-longitudinal" | "profile-cross" 
  >("none");

  const [measurementResult, setMeasurementResult] = useState("");
  const [profileSamples, setProfileSamples] = useState<Array<{ distance: number; elevation: number }>>([]);

  // =====================================================
  // INITIALIZE CESIUM
  // =====================================================

  useEffect(() => {
    let cancelled = false;
    let localViewer: Cesium.Viewer | null = null;

    async function initializeCesium() {
      if (!containerRef.current) return;

      try {
        setLoading(true);
        setError("");

        const CesiumRuntime = await loadCesiumRuntime();

        if (cancelled || !containerRef.current) return;

        cesiumModuleRef.current = CesiumRuntime;

        const token = getCesiumToken("accountA");

        if (!token) {
          throw new Error(
            "Token Cesium Account A belum tersedia. Periksa environment.",
          );
        }

        CesiumRuntime.Ion.defaultAccessToken = token;

        const terrainProvider = bridge.model.terrainAssetId
          ? await CesiumRuntime.CesiumTerrainProvider.fromIonAssetId(
              bridge.model.terrainAssetId,
            )
          : await CesiumRuntime.CesiumTerrainProvider.fromIonAssetId(1);

        if (cancelled || !containerRef.current) return;
        terrainProviderRef.current = terrainProvider;

        localViewer = new CesiumRuntime.Viewer(containerRef.current, {
          animation: false,
          timeline: false,
          geocoder: false,
          homeButton: false,
          sceneModePicker: false,
          navigationHelpButton: false,
          baseLayerPicker: false,
          fullscreenButton: false,
          infoBox: false,
          selectionIndicator: false,
          scene3DOnly: true,
          shouldAnimate: true,
          terrainProvider,
        });

        viewerRef.current = localViewer;

        localViewer.scene.globe.enableLighting = true;
        localViewer.scene.globe.depthTestAgainstTerrain = false;
        localViewer.scene.globe.baseColor =
          CesiumRuntime.Color.fromCssColorString("#dce5e8");

        if (localViewer.scene.skyAtmosphere) {
          localViewer.scene.skyAtmosphere.show = true;
        }

        localViewer.scene.fog.enabled = true;
        localViewer.scene.screenSpaceCameraController.enableCollisionDetection =
          true;

        // IMAGERY
        if (bridge.model.imageryAssetId) {
          try {
            const imagery =
              await CesiumRuntime.IonImageryProvider.fromAssetId(
                bridge.model.imageryAssetId,
              );

            if (cancelled) return;

            localViewer.imageryLayers.removeAll();
            localViewer.imageryLayers.addImageryProvider(imagery);
          } catch (err) {
            console.warn("Imagery tidak berhasil dimuat:", err);
          }
        }

        // MAIN BRIDGE MODEL
        if (bridge.model.mainAssetId) {
          const mainTileset =
            await CesiumRuntime.Cesium3DTileset.fromIonAssetId(
              bridge.model.mainAssetId,
            );

          if (cancelled) return;

          localViewer.scene.primitives.add(mainTileset);
          mainTilesetRef.current = mainTileset;

          await localViewer.flyTo(mainTileset, {
            duration: 2,
            offset: new CesiumRuntime.HeadingPitchRange(
              0,
              CesiumRuntime.Math.toRadians(-25),
              Math.max(mainTileset.boundingSphere.radius * 2.8, 100),
            ),
          });
        } else {
          await localViewer.camera.flyTo({
            destination: CesiumRuntime.Cartesian3.fromDegrees(
              bridge.identity.longitude,
              bridge.identity.latitude,
              800,
            ),
          });
        }

        if (cancelled) return;

        // AREA MODEL
        if (bridge.model.areaAssetId) {
          try {
            const area = await CesiumRuntime.Cesium3DTileset.fromIonAssetId(
              bridge.model.areaAssetId,
            );

            if (cancelled) return;

            localViewer.scene.primitives.add(area);
            area.show = layers.area;
            tilesetsRef.current.area = area;
          } catch (err) {
            console.warn("Model area tidak berhasil dimuat:", err);
          }
        }

        // RIVER MODEL
        if (bridge.model.riverAssetId) {
          try {
            const river = await CesiumRuntime.Cesium3DTileset.fromIonAssetId(
              bridge.model.riverAssetId,
            );

            if (cancelled) return;

            localViewer.scene.primitives.add(river);
            river.show = layers.river;
            tilesetsRef.current.river = river;
          } catch (err) {
            console.warn("Model sungai tidak berhasil dimuat:", err);
          }
        }

        if (!cancelled) {
          setLoading(false);
        }
      } catch (err) {
        console.error("Cesium initialization error:", err);

        if (localViewer && !localViewer.isDestroyed()) {
          localViewer.destroy();
        }

        if (!cancelled) {
          viewerRef.current = null;
          mainTilesetRef.current = null;
          tilesetsRef.current = {};

          setError(
            err instanceof Error
              ? err.message
              : "Gagal memuat model 3D.",
          );

          setLoading(false);
        }
      }
    }

    initializeCesium();

    return () => {
      cancelled = true;

      if (
        measurementHandlerRef.current &&
        !measurementHandlerRef.current.isDestroyed()
      ) {
        measurementHandlerRef.current.destroy();
      }

      measurementHandlerRef.current = null;

      if (localViewer && !localViewer.isDestroyed()) {
        localViewer.destroy();
      }

      viewerRef.current = null;
      mainTilesetRef.current = null;
      cesiumModuleRef.current = null;
      terrainProviderRef.current = null;
      tilesetsRef.current = {};
      measurementEntitiesRef.current = [];
      measurementPointsRef.current = [];
    };
  }, [bridge]);

  // =====================================================
  // LAYER CONTROL
  // =====================================================

  useEffect(() => {
    if (tilesetsRef.current.area) {
      tilesetsRef.current.area.show = layers.area;
    }

    if (tilesetsRef.current.river) {
      tilesetsRef.current.river.show = layers.river;
    }
  }, [layers, loading]);

  // =====================================================
  // LIGHTING CONTROL
  // =====================================================

  const applyLighting = useCallback(
    (mode: string) => {
      const viewer = viewerRef.current;
      const CesiumRuntime = cesiumModuleRef.current;

      if (!viewer || viewer.isDestroyed() || !CesiumRuntime) return;

      const scene = viewer.scene;
      const atmosphere = scene.skyAtmosphere;

      scene.globe.enableLighting = true;
      
      if (scene.sun) {
        scene.sun.show = true;
      }
      
      if (scene.moon) {
        scene.moon.show = true;
      }

      if (atmosphere) {
        atmosphere.show = true;
        atmosphere.hueShift = 0;
        atmosphere.saturationShift = 0;
        atmosphere.brightnessShift = 0;
      }

      switch (mode) {
        case "day":
          scene.backgroundColor = CesiumRuntime.Color.BLACK;
          if (atmosphere) atmosphere.brightnessShift = 0.1;
          break;

        case "night":
          scene.backgroundColor =
            CesiumRuntime.Color.fromCssColorString("#071426");
          if (atmosphere) {
            atmosphere.brightnessShift = -0.5;
            atmosphere.saturationShift = -0.2;
          }
          break;

        case "sunrise":
          if (atmosphere) {
            atmosphere.hueShift = 0.05;
            atmosphere.saturationShift = 0.3;
            atmosphere.brightnessShift = 0.15;
          }
          break;

        case "sunset":
          if (atmosphere) {
            atmosphere.hueShift = -0.08;
            atmosphere.saturationShift = 0.5;
            atmosphere.brightnessShift = -0.05;
          }
          break;

        case "atmosphere":
          if (atmosphere) {
            atmosphere.show = true;
            atmosphere.saturationShift = 0.4;
            atmosphere.brightnessShift = 0.2;
          }
          break;

        case "sun":
  if (scene.sun) {
    scene.sun.show = true;
  }

  if (scene.moon) {
    scene.moon.show = false;
  }

  scene.globe.enableLighting = true;
  break;
      }

      setLighting(mode);
    },
    [],
  );

  // =====================================================
  // TRANSPARENCY
  // =====================================================

  useEffect(() => {
    const main = mainTilesetRef.current;
    const CesiumRuntime = cesiumModuleRef.current;

    if (!main || !CesiumRuntime || main.isDestroyed()) return;

    if (transparency >= 100) {
      main.style = undefined;
    } else {
      const alpha = Math.max(0.05, transparency / 100);

      main.style = new CesiumRuntime.Cesium3DTileStyle({
        color: `color('white', ${alpha})`,
      });
    }
  }, [transparency, loading]);

  
  // =====================================================
  // CLIPPING
  // =====================================================

  useEffect(() => {
    const main = mainTilesetRef.current;
    const CesiumRuntime = cesiumModuleRef.current;

    if (!main || !CesiumRuntime || main.isDestroyed()) return;

    // Matikan clipping tanpa mengisi undefined.
    if (!clipping) {
      if (main.clippingPlanes) {
        main.clippingPlanes.enabled = false;
      }
      return;
    }

    const normal =
      clipAxis === "x"
        ? new CesiumRuntime.Cartesian3(1, 0, 0)
        : clipAxis === "y"
          ? new CesiumRuntime.Cartesian3(0, 1, 0)
          : new CesiumRuntime.Cartesian3(0, 0, clipDirection === "top-down" ? -1 : 1);

    // Buat collection baru jika belum tersedia.
    main.clippingPlanes = new CesiumRuntime.ClippingPlaneCollection({
      planes: [
        new CesiumRuntime.ClippingPlane(
          normal,
          clipPosition,
        ),
      ],
      edgeWidth: 1.5,
      edgeColor: CesiumRuntime.Color.CYAN,
      enabled: true,
    });

    return () => {
      // Tidak perlu menghapus collection saat efek berjalan ulang.
      // Collection akan diperbarui oleh efek berikutnya.
    };
  }, [clipping, clipAxis, clipPosition, clipDirection, loading]);


  // =====================================================
  // BLOOM
  // =====================================================

  useEffect(() => {
    const viewer = viewerRef.current;

    if (!viewer || viewer.isDestroyed()) return;

    const bloomStage = viewer.scene.postProcessStages.bloom;

    if (bloomStage) {
      bloomStage.enabled = bloom;
    }
  }, [bloom, loading]);

  // =====================================================
  // ENVIRONMENT & TERRAIN CONTROLS
  // =====================================================

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    const scene = viewer.scene;
    scene.globe.show = terrainVisible;
    scene.fog.enabled = fogEnabled;
    if (scene.skyAtmosphere) scene.skyAtmosphere.show = atmosphereEnabled;
    if (scene.shadowMap) scene.shadowMap.enabled = shadowsEnabled;
    if (scene.postProcessStages.fxaa) scene.postProcessStages.fxaa.enabled = fxaaEnabled;
    if (scene.skyAtmosphere) scene.skyAtmosphere.brightnessShift = atmosphereBrightness;
  }, [terrainVisible, fogEnabled, atmosphereEnabled, shadowsEnabled, fxaaEnabled, atmosphereBrightness, loading]);

  // =====================================================
  // NAVIGATION
  // =====================================================

  const resetCamera = useCallback(() => {
    const viewer = viewerRef.current;
    const main = mainTilesetRef.current;
    const CesiumRuntime = cesiumModuleRef.current;

    if (!viewer || viewer.isDestroyed() || !CesiumRuntime) return;

    if (main && !main.isDestroyed()) {
      viewer.flyTo(main, {
        duration: 1.5,
        offset: new CesiumRuntime.HeadingPitchRange(
          0,
          CesiumRuntime.Math.toRadians(-25),
          Math.max(main.boundingSphere.radius * 2.8, 100),
        ),
      });
    } else {
      viewer.camera.flyTo({
        destination: CesiumRuntime.Cartesian3.fromDegrees(
          bridge.identity.longitude,
          bridge.identity.latitude,
          800,
        ),
      });
    }
  }, [bridge]);

 
const setCameraView = useCallback(
  (view: "top" | "north") => {
    const viewer = viewerRef.current;
    const CesiumRuntime = cesiumModuleRef.current;

    if (!viewer || viewer.isDestroyed() || !CesiumRuntime) return;

    const main = mainTilesetRef.current;

    const pitch =
      view === "top"
        ? -CesiumRuntime.Math.PI_OVER_TWO
        : CesiumRuntime.Math.toRadians(-35);

    if (main && !main.isDestroyed()) {
      viewer.camera.flyToBoundingSphere(main.boundingSphere, {
        duration: 1.3,
        offset: new CesiumRuntime.HeadingPitchRange(
          0,
          pitch,
          Math.max(main.boundingSphere.radius * 2.5, 100),
        ),
      });
    } else {
      viewer.camera.flyTo({
        destination: CesiumRuntime.Cartesian3.fromDegrees(
          bridge.identity.longitude,
          bridge.identity.latitude,
          800,
        ),
        orientation: {
          heading: 0,
          pitch,
          roll: 0,
        },
        duration: 1.3,
      });
    }
  },
  [bridge],
);

  const zoomCamera = useCallback((direction: "in" | "out") => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    const height = CesiumRuntimeHeight(viewer);
    const distance = Math.max(height * 0.22, 8);
    if (direction === "in") viewer.camera.zoomIn(distance);
    else viewer.camera.zoomOut(distance);
  }, []);

  function CesiumRuntimeHeight(viewer: Cesium.Viewer) {
    return Math.max(viewer.camera.positionCartographic.height || 0, 40);
  }

  // =====================================================
  // MEASUREMENT
  // =====================================================

  const clearMeasurements = useCallback(() => {
    const viewer = viewerRef.current;

    if (!viewer || viewer.isDestroyed()) return;

    measurementEntitiesRef.current.forEach((entity) => {
      viewer.entities.remove(entity);
    });

    measurementEntitiesRef.current = [];
    measurementPointsRef.current = [];
    setMeasurementResult("");
    setProfileSamples([]);
  }, []);

  const resetSceneSettings = useCallback(() => {
    setLayers({ area: true, river: true });
    setLighting("day");
    applyLighting("day");
    setTransparency(100);
    setClipping(false);
    setClipAxis("x");
    setClipPosition(0);
    setBloom(false);
    setTerrainVisible(true);
    setFogEnabled(true);
    setAtmosphereEnabled(true);
    setShadowsEnabled(false);
    setClipDirection("top-down");
    setFxaaEnabled(true);
    setAtmosphereBrightness(0.1);
    setMeasurementMode("none");
    clearMeasurements();
    setStreetViewOpen(false);
    resetCamera();
  }, [applyLighting, clearMeasurements, resetCamera]);


  useEffect(() => {
    const viewer = viewerRef.current;
    const CesiumRuntime = cesiumModuleRef.current;

    if (
      !viewer ||
      viewer.isDestroyed() ||
      !CesiumRuntime ||
      measurementMode === "none"
    ) {
      return;
    }

    if (
      measurementHandlerRef.current &&
      !measurementHandlerRef.current.isDestroyed()
    ) {
      measurementHandlerRef.current.destroy();
    }

    measurementPointsRef.current = [];

    const handler = new CesiumRuntime.ScreenSpaceEventHandler(
      viewer.scene.canvas,
    );

    measurementHandlerRef.current = handler;

    const addPoint = (position: Cesium.Cartesian3) => {
      measurementPointsRef.current.push(position);

      const entity = viewer.entities.add({
        position,
        point: {
          pixelSize: 9,
          color: CesiumRuntime.Color.YELLOW,
          outlineColor: CesiumRuntime.Color.WHITE,
          outlineWidth: 2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });

      measurementEntitiesRef.current.push(entity);
    };

    const getPosition = (movement: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
      const picked = viewer.scene.pickPosition(movement.position);

      if (CesiumRuntime.defined(picked)) return picked;

      const ray = viewer.camera.getPickRay(movement.position);

      return ray ? viewer.scene.globe.pick(ray, viewer.scene) : undefined;
    };

    const addResultLabel = (
      position: Cesium.Cartesian3,
      text: string,
    ) => {
      const entity = viewer.entities.add({
        position,
        label: {
          text,
          font: "14px sans-serif",
          fillColor: CesiumRuntime.Color.WHITE,
          outlineColor: CesiumRuntime.Color.BLACK,
          outlineWidth: 3,
          style: CesiumRuntime.LabelStyle.FILL_AND_OUTLINE,
          showBackground: true,
          backgroundColor: CesiumRuntime.Color.fromCssColorString(
            "#142638",
          ).withAlpha(0.9),
          pixelOffset: new CesiumRuntime.Cartesian2(0, -20),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
      });

      measurementEntitiesRef.current.push(entity);
    };

    const finishMeasurement = () => {
      const points = measurementPointsRef.current;

      if (measurementMode === "distance" && points.length >= 2) {
        const distance = CesiumRuntime.Cartesian3.distance(
          points[0],
          points[1],
        );

        const distanceLine = viewer.entities.add({
          polyline: {
            positions: points.slice(0, 2),
            width: 4,
            material: CesiumRuntime.Color.YELLOW,
            clampToGround: false,
          },
        });
        measurementEntitiesRef.current.push(distanceLine);

        const midpoint = CesiumRuntime.Cartesian3.midpoint(
          points[0],
          points[1],
          new CesiumRuntime.Cartesian3(),
        );

        addResultLabel(midpoint, `${distance.toFixed(2)} meter`);
        setMeasurementResult(`Jarak: ${distance.toFixed(2)} meter`);
        setMeasurementMode("none");
      }

      if (measurementMode === "height" && points.length >= 2) {
        const first = CesiumRuntime.Cartographic.fromCartesian(points[0]);
        const second = CesiumRuntime.Cartographic.fromCartesian(points[1]);

        const height = Math.abs(second.height - first.height);

        const heightLine = viewer.entities.add({
          polyline: {
            positions: points.slice(0, 2),
            width: 4,
            material: CesiumRuntime.Color.CYAN,
          },
        });
        measurementEntitiesRef.current.push(heightLine);

        const midpoint = CesiumRuntime.Cartesian3.midpoint(
          points[0],
          points[1],
          new CesiumRuntime.Cartesian3(),
        );

        addResultLabel(midpoint, `${height.toFixed(2)} meter`);
        setMeasurementResult(`Tinggi: ${height.toFixed(2)} meter`);
        setMeasurementMode("none");
      }

      if ((measurementMode === "profile-longitudinal" || measurementMode === "profile-cross") && points.length >= 2) {
        const terrainProvider = terrainProviderRef.current;
        if (!terrainProvider) {
          setMeasurementResult("Terrain provider belum tersedia untuk sampling profil.");
          setMeasurementMode("none");
          return;
        }
        const start = CesiumRuntime.Cartographic.fromCartesian(points[0]);
        const end = CesiumRuntime.Cartographic.fromCartesian(points[1]);
        const geodesic = new CesiumRuntime.EllipsoidGeodesic(start, end);
        const totalDistance = geodesic.surfaceDistance;
        const count = 121;
        const positions = Array.from({ length: count }, (_, index) => {
          const fraction = index / (count - 1);
          return geodesic.interpolateUsingFraction(fraction, new CesiumRuntime.Cartographic());
        });
        const profileLine = viewer.entities.add({
          polyline: { positions: points.slice(0, 2), width: 4, material: CesiumRuntime.Color.fromCssColorString("#f2b705"), clampToGround: true },
        });
        measurementEntitiesRef.current.push(profileLine);
        setMeasurementResult("Mengambil sampel elevasi terrain...");
        void CesiumRuntime.sampleTerrainMostDetailed(terrainProvider, positions).then((sampled) => {
          const valid = sampled.map((point, index) => ({ distance: totalDistance * index / (count - 1), elevation: point.height })).filter((item): item is { distance: number; elevation: number } => Number.isFinite(item.elevation));
          if (!valid.length) {
            setMeasurementResult("Tidak ada sampel elevasi valid pada garis ini. Periksa cakupan terrain.");
            return;
          }
          setProfileSamples(valid);
          const elevations = valid.map((item) => item.elevation);

const min = Math.min(...elevations);
const max = Math.max(...elevations);
const mean =
  elevations.reduce((sum, value) => sum + value, 0) /
  elevations.length;

const title =
  measurementMode === "profile-longitudinal"
    ? "Profil memanjang"
    : "Profil melintang";

setMeasurementResult(
  `${title} · Panjang ${totalDistance.toFixed(2)} m · Elevasi min ${min.toFixed(2)} m · maks ${max.toFixed(2)} m · rata-rata ${mean.toFixed(2)} m · ${valid.length}/${count} sampel valid. Elevasi mengikuti datum terrain provider.`
);
        }).catch((sampleError) => {
          console.error("Terrain profile sampling failed:", sampleError);
          setMeasurementResult("Sampling profil gagal. Periksa koneksi dan cakupan terrain provider.");
        });
        setMeasurementMode("none");
      }

      if (measurementMode === "area" && points.length >= 3) {
        const origin = points[0];

        const enu = CesiumRuntime.Transforms.eastNorthUpToFixedFrame(
          origin,
        );

        const inverse = CesiumRuntime.Matrix4.inverseTransformation(
          enu,
          new CesiumRuntime.Matrix4(),
        );

        const localPoints = points.map((point) =>
          CesiumRuntime.Matrix4.multiplyByPoint(
            inverse,
            point,
            new CesiumRuntime.Cartesian3(),
          ),
        );

        let area = 0;

        for (let i = 0; i < localPoints.length; i++) {
          const current = localPoints[i];
          const next = localPoints[(i + 1) % localPoints.length];

          area += current.x * next.y - next.x * current.y;
        }

        area = Math.abs(area) / 2;
        const polygon = viewer.entities.add({
          polygon: {
            hierarchy: new CesiumRuntime.PolygonHierarchy(points),
            material: CesiumRuntime.Color.CYAN.withAlpha(0.3),
            outline: true,
            outlineColor: CesiumRuntime.Color.CYAN,
          },
        });

        measurementEntitiesRef.current.push(polygon);

        addResultLabel(origin, `${area.toFixed(2)} m²`);
        setMeasurementResult(`Luas: ${area.toFixed(2)} m²`);
        setMeasurementMode("none");
      }
    };

    handler.setInputAction(
      (movement: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
        const position = getPosition(movement);

        if (!position) return;

        addPoint(position);

        if (
          (measurementMode === "distance" ||
            measurementMode === "height" ||
            measurementMode === "profile-longitudinal" ||
            measurementMode === "profile-cross") &&
          measurementPointsRef.current.length === 2
        ) {
          finishMeasurement();
        }
      },
      CesiumRuntime.ScreenSpaceEventType.LEFT_CLICK,
    );

    if (measurementMode === "area") {
      handler.setInputAction(() => {
        finishMeasurement();
      }, CesiumRuntime.ScreenSpaceEventType.RIGHT_CLICK);
    }

    return () => {
      if (!handler.isDestroyed()) handler.destroy();

      if (measurementHandlerRef.current === handler) {
        measurementHandlerRef.current = null;
      }
    };
  }, [measurementMode, loading]);

  // =====================================================
  // FULLSCREEN
  // =====================================================

  const toggleFullscreen = useCallback(async () => {
    const element = containerRef.current?.parentElement;

    if (!element) return;

    try {
      if (!document.fullscreenElement) {
        await element.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.error("Fullscreen error:", err);
    }
  }, []);

  useEffect(() => {
    const handleFullscreen = () => {
      setFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener("fullscreenchange", handleFullscreen);

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreen);
    };
  }, []);

  const focusLayer = useCallback((kind: "river" | "terrain" | "area") => {
    const viewer = viewerRef.current;
    const CesiumRuntime = cesiumModuleRef.current;
    if (!viewer || viewer.isDestroyed() || !CesiumRuntime) return;
    if (kind === "river") {
      const target = tilesetsRef.current.river;
      if (target && !target.isDestroyed()) {
        viewer.flyTo(target, { duration: 1.5, offset: new CesiumRuntime.HeadingPitchRange(0, CesiumRuntime.Math.toRadians(-25), Math.max(target.boundingSphere.radius * 2.8, 80)) });
      }
      return;
    }
    const target = kind === "area" ? tilesetsRef.current.area : null;
    if (target && !target.isDestroyed()) {
      viewer.flyTo(target, { duration: 1.5, offset: new CesiumRuntime.HeadingPitchRange(0, CesiumRuntime.Math.toRadians(-35), Math.max(target.boundingSphere.radius * 2.8, 80)) });
    } else {
      viewer.camera.flyTo({ destination: CesiumRuntime.Cartesian3.fromDegrees(bridge.identity.longitude, bridge.identity.latitude, kind === "terrain" ? 500 : 700), duration: 1.5 });
    }
  }, [bridge]);

  // =====================================================
  // USER INTERFACE
  // =====================================================

  return (
    <div className="viewer-shell">

      <div className="cesium-map" ref={containerRef} />

      {/* FLOATING CONTROL RAIL */}
      <nav className="cesium-tool-rail" aria-label="Kontrol peta">
        {[
          { id: "layers", icon: "layers", label: "Layer Manager" },
          { id: "visual", icon: "contrast", label: "Visual Settings" },
          { id: "measurement", icon: "ruler", label: "Measurement" },
          { id: "camera", icon: "target", label: "Camera & Navigation" },
          { id: "environment", icon: "sun", label: "Environment" },
          { id: "advanced", icon: "settings", label: "Advanced Tools" },
        ].map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={`${activePanel === item.id ? "active" : ""} ${index === 3 ? "rail-break" : ""}`}
            aria-label={item.label}
            aria-pressed={activePanel === item.id}
            title={item.label}
            onClick={() =>
              setActivePanel((current) => current === item.id ? null : item.id as typeof current)
            }
          >
            <span className="rail-icon">
              {item.icon === "layers" && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/></svg>}
              {item.icon === "contrast" && <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17Z"/></svg>}
              {item.icon === "ruler" && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16 12-12 4 4L8 20H4v-4Z"/><path d="m13 7 4 4M10 10l2 2M7 13l2 2"/></svg>}
              {item.icon === "target" && <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>}
              {item.icon === "sun" && <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>}
              {item.icon === "settings" && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/><path d="m19.4 15 .1.1 1.2.9-1.2 2.1-1.4-.6a8 8 0 0 1-1.7 1l-.2 1.5h-2.4l-.3-1.5a8 8 0 0 1-1.8-1l-1.3.6-1.2-2.1 1.2-.9a7 7 0 0 1 0-2l-1.2-.9 1.2-2.1 1.4.6a8 8 0 0 1 1.7-1l.2-1.5h2.4l.3 1.5a8 8 0 0 1 1.8 1l1.3-.6 1.2 2.1-1.2.9a7 7 0 0 1 0 1.9Z" transform="translate(-1 -1) scale(1.08)"/></svg>}
            </span>
            <span className="rail-tooltip">{item.label}</span>
          </button>
        ))}
      </nav>

      <aside className={`cesium-control-panel ${activePanel ? "is-open" : ""}`}>
        <div className="cesium-panel-header">
          <div>
            <strong>
              {{
                layers: "Layer Manager",
                visual: "Visual Settings",
                measurement: "Measurement",
                camera: "Camera & Navigation",
                environment: "Environment",
                advanced: "Advanced Tools",
              }[activePanel ?? "layers"]}
            </strong>
          </div>
          <div className="cesium-panel-actions">
            <button
              type="button"
              className="cesium-panel-fullscreen"
              onClick={toggleFullscreen}
              aria-label={fullscreen ? "Keluar fullscreen" : "Fullscreen"}
              title={fullscreen ? "Keluar fullscreen" : "Fullscreen"}
            >
              {fullscreen ? "↙" : "⛶"}
            </button>
            <button
            type="button"
            className="cesium-panel-close"
            onClick={() => setActivePanel(null)}
            aria-label="Tutup panel"
          >
            ×
            </button>
          </div>
        </div>
        {activePanel === "visual" && (
          <>
{/* LIGHTING */}
        <div className="cesium-control-group">
          <h4>💡 Efek Pencahayaan</h4>

          <div className="cesium-button-grid">
            {[
              ["day", "☀ Day"],
              ["night", "🌙 Night"],
              ["sunrise", "🌅 Sunrise"],
              ["sunset", "🌇 Sunset"],
              ["atmosphere", "🌤 Atmosfer"],
              ["sun", "🌞 Sun"],
            ].map(([value, label]) => (
              <button
                key={value}
                className={lighting === value ? "active" : ""}
                onClick={() => applyLighting(value)}
                type="button"
              >
                {label}
              </button>
            ))}
          </div>
        </div>
          </>
        )}

        {activePanel === "advanced" && (
          <>
{/* CLIPPING */}
        <div className="cesium-control-group">
          <div className="cesium-control-title">
            <h4>✂ Pemotongan Model</h4>
            <label className="cesium-switch">
              <input
                type="checkbox"
                checked={clipping}
                onChange={(e) => setClipping(e.target.checked)}
              />
              <span />
            </label>
          </div>

          <div className="cesium-inline-options">
            <label>
              <input
                type="radio"
                checked={clipAxis === "x"}
                onChange={() => setClipAxis("x")}
              />
              Vertikal X
            </label>

            <label>
              <input
                type="radio"
                checked={clipAxis === "y"}
                onChange={() => setClipAxis("y")}
              />
              Vertikal Y
            </label>
            <label>
              <input
                type="radio"
                checked={clipAxis === "z"}
                onChange={() => setClipAxis("z")}
              />
              Horizontal Z
            </label>
          </div>

          <input
            className="cesium-range"
            type="range"
            min="-100"
            max="100"
            value={clipPosition}
            onChange={(e) => setClipPosition(Number(e.target.value))}
          />

          {clipAxis === "z" && (
            <div className="cesium-inline-options cesium-clip-direction">
              <label><input type="radio" checked={clipDirection === "top-down"} onChange={() => setClipDirection("top-down")} /> Dari atas ke bawah</label>
              <label><input type="radio" checked={clipDirection === "bottom-up"} onChange={() => setClipDirection("bottom-up")} /> Dari bawah ke atas</label>
            </div>
          )}
          <span className="cesium-hint">
            {clipAxis === "z" ? "Bidang horizontal bergerak pada elevasi Z. Pilih arah pemotongan sesuai sisi model yang ingin dibuka." : "Bidang vertikal mengikuti sumbu X atau Y model."}
          </span>
        </div>
        <div className="cesium-control-group">
          <h4>🧰 Preset Tampilan</h4>
          <p className="cesium-hint">Pulihkan konfigurasi visual, layer, dan kamera ke pengaturan awal.</p>
          <button className="cesium-full-button cesium-reset-button" onClick={resetSceneSettings} type="button">↺ Pulihkan Pengaturan Awal</button>
        </div>
          </>
        )}

        {activePanel === "visual" && (
          <>
{/* TRANSPARENCY */}
        <div className="cesium-control-group">
          <h4>◧ Transparansi Model</h4>

          <input
            className="cesium-range"
            type="range"
            min="5"
            max="100"
            value={transparency}
            onChange={(e) => setTransparency(Number(e.target.value))}
          />

          <span className="cesium-hint">
            Opasitas model: {transparency}%
          </span>
        </div>
          </>
        )}

        {activePanel === "measurement" && (
        <div className="cesium-control-group">
          <h4>📐 Pengukuran</h4>

          <div className="cesium-control-buttons">
            <button
              className={measurementMode === "distance" ? "active" : ""}
              onClick={() => {
                clearMeasurements();
                setMeasurementMode("distance");
              }}
              type="button"
            >
              📏 Ukur Jarak
            </button>

            <button
              className={measurementMode === "area" ? "active" : ""}
              onClick={() => {
                clearMeasurements();
                setMeasurementMode("area");
              }}
              type="button"
            >
              🗺 Ukur Luas Area
            </button>

            <button
              className={measurementMode === "profile-longitudinal" ? "active" : ""}
              onClick={() => {
                clearMeasurements();
                setMeasurementMode("profile-longitudinal");
              }}
              type="button"
            >
              <span aria-hidden="true">⌁</span> Profil Memanjang
            </button>

            <button
              className={measurementMode === "profile-cross" ? "active" : ""}
              onClick={() => {
                clearMeasurements();
                setMeasurementMode("profile-cross");
              }}
              type="button"
            >
              <span aria-hidden="true">↔</span> Profil Melintang
            </button>
            <button
              className={measurementMode === "height" ? "active" : ""}
              onClick={() => {
                clearMeasurements();
                setMeasurementMode("height");
              }}
              type="button"
            >
              📐 Ukur Tinggi
            </button>

            <button
              onClick={() => {
                setMeasurementMode("none");
                clearMeasurements();
              }}
              type="button"
            >
              ✕ Hapus Pengukuran
            </button>
          </div>

          {measurementMode !== "none" && (
            <p className="cesium-hint">
              {measurementMode === "distance" &&
                "Klik dua titik untuk mengukur jarak."}
              {(measurementMode === "profile-longitudinal" || measurementMode === "profile-cross") &&
                "Klik titik awal dan akhir pada terrain. Sistem mengambil 121 sampel elevasi sepanjang garis untuk menyusun grafik profil elevasi terrain."}
              {measurementMode === "height" &&
                "Klik titik bawah dan titik atas."}
              {measurementMode === "area" &&
                "Klik minimal tiga titik, lalu klik kanan untuk menyelesaikan."}
            </p>
          )}

          
{measurementResult && (
  <div className="cesium-result">
    {measurementResult}
  </div>
)}

{profileSamples.length > 1 && (
  <div className="cesium-profile-result">
    <strong>Profil Elevasi Terrain</strong>

    <svg
      viewBox="0 0 360 190"
      role="img"
      aria-label="Grafik profil elevasi dengan sumbu jarak dan elevasi"
    >
      <line
        x1="42" y1="12" x2="42" y2="150"
        stroke="#8296a8"
        strokeWidth="1"
      />
      <line
        x1="42" y1="150" x2="346" y2="150"
        stroke="#8296a8"
        strokeWidth="1"
      />

      {[0, 1, 2, 3].map((tick) => {
        const elevations = profileSamples.map((v) => v.elevation);
        const min = Math.min(...elevations);
        const max = Math.max(...elevations);
        const value = max - (tick * (max - min)) / 3;

        return (
          <g key={tick}>
            <line
              x1="42"
              y1={18 + tick * 42}
              x2="346"
              y2={18 + tick * 42}
              stroke="rgba(180,200,215,.14)"
              strokeDasharray="3 4"
            />
            <text
              x="36"
              y={21 + tick * 42}
              textAnchor="end"
              fill="#a8bac9"
              fontSize="9"
            >
              {value.toFixed(1)}
            </text>
          </g>
        );
      })}

      {profileSamples.slice(1).map((sample, index) => {
        const prev = profileSamples[index];
        const elevations = profileSamples.map((v) => v.elevation);
        const min = Math.min(...elevations);
        const max = Math.max(...elevations);

        const x1 =
          44 + (index / (profileSamples.length - 1)) * 300;
        const x2 =
          44 + ((index + 1) / (profileSamples.length - 1)) * 300;

        const y1 =
          18 +
          (max === min
            ? 1.5
            : ((max - prev.elevation) / (max - min)) * 126);

        const y2 =
          18 +
          (max === min
            ? 1.5
            : ((max - sample.elevation) / (max - min)) * 126);

        return (
          <line
            key={index}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="#3296ff"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <title>
              {`Jarak ${sample.distance.toFixed(1)} m · Elevasi ${sample.elevation.toFixed(2)} m`}
            </title>
          </line>
        );
      })}

      <text
        x="194"
        y="178"
        textAnchor="middle"
        fill="#c1d0dc"
        fontSize="10"
      >
        Jarak sepanjang garis (m)
      </text>

      <text
        x="10"
        y="84"
        textAnchor="middle"
        fill="#c1d0dc"
        fontSize="10"
        transform="rotate(-90 10 84)"
      >
        Elevasi (m)
      </text>

      <text x="44" y="163" fill="#a8bac9" fontSize="9">
        0
      </text>

      <text
        x="344"
        y="163"
        textAnchor="end"
        fill="#a8bac9"
        fontSize="9"
      >
        {profileSamples[
          profileSamples.length - 1
        ].distance.toFixed(1)}
      </text>
    </svg>

    <div className="cesium-profile-stats">
      <span>
        Elevasi minimum{" "}
        <b>
          {Math.min(
            ...profileSamples.map((v) => v.elevation)
          ).toFixed(2)} m
        </b>
      </span>

      <span>
        Elevasi maksimum{" "}
        <b>
          {Math.max(
            ...profileSamples.map((v) => v.elevation)
          ).toFixed(2)} m
        </b>
      </span>

      <span>
        Rentang elevasi{" "}
        <b>
          {(
            Math.max(...profileSamples.map((v) => v.elevation)) -
            Math.min(...profileSamples.map((v) => v.elevation))
          ).toFixed(2)} m
        </b>
      </span>

      <span>
        Jumlah sampel <b>{profileSamples.length}</b>
      </span>
    </div>

    <span>
      Garis biru menunjukkan perubahan elevasi terrain
      sepanjang garis pengukuran.
    </span>
  </div>
        )}
      </div>
    )}


        {activePanel === "camera" && (
          <>
{/* NAVIGATION */}
        <div className="cesium-control-group">
          <h4>🧭 Navigasi Kamera</h4>

          <div className="cesium-control-buttons">
            <button onClick={resetCamera} type="button">
              ⌖ Reset View
            </button>

            <button onClick={() => setCameraView("top")} type="button">
              ▣ Top View
            </button>

            <button onClick={() => setCameraView("north")} type="button">
              🧭 North / Orientasi Utara
            </button>
            <div className="cesium-zoom-controls">
              <button onClick={() => zoomCamera("in")} type="button" aria-label="Perbesar tampilan">＋ Perbesar</button>
              <button onClick={() => zoomCamera("out")} type="button" aria-label="Perkecil tampilan">－ Perkecil</button>
            </div>
          </div>
        </div>
          </>
        )}

        {activePanel === "visual" && (
          <>
{/* BLOOM */}
        <div className="cesium-control-group">
          <div className="cesium-control-title">
            <h4>✨ Bloom Effect</h4>

            <label className="cesium-switch">
              <input
                type="checkbox"
                checked={bloom}
                onChange={(e) => setBloom(e.target.checked)}
              />
              <span />
            </label>
          </div>
        </div>
        <div className="cesium-control-group">
          <div className="cesium-control-title">
            <h4>▧ Anti-aliasing (FXAA)</h4>
            <label className="cesium-switch">
              <input type="checkbox" checked={fxaaEnabled} onChange={(e) => setFxaaEnabled(e.target.checked)} />
              <span />
            </label>
          </div>
          <span className="cesium-hint">Menghaluskan tepi objek dan garis pada tampilan 3D. Matikan jika perangkat mengalami penurunan performa.</span>
        </div>
        <div className="cesium-control-group">
          <h4>☼ Intensitas atmosfer</h4>
          <input className="cesium-range" type="range" min="-0.5" max="0.5" step="0.05" value={atmosphereBrightness} onChange={(e) => setAtmosphereBrightness(Number(e.target.value))} />
          <span className="cesium-hint">Kecerahan lapisan atmosfer dan horizon: {atmosphereBrightness.toFixed(2)}.</span>
        </div>
          </>
        )}

        {activePanel === "environment" && (
          <>
          <div className="cesium-control-group cesium-environment-group">
            <h4>🌐 Terrain & Atmosfer</h4>
            <div className="cesium-control-title">
              <span className="cesium-secondary-label">Tampilkan permukaan bumi</span>
              <label className="cesium-switch"><input type="checkbox" checked={terrainVisible} onChange={(e) => setTerrainVisible(e.target.checked)} /><span /></label>
            </div>
            <div className="cesium-control-title">
              <span className="cesium-secondary-label">Efek kabut jarak</span>
              <label className="cesium-switch"><input type="checkbox" checked={fogEnabled} onChange={(e) => setFogEnabled(e.target.checked)} /><span /></label>
            </div>
            <div className="cesium-control-title">
              <span className="cesium-secondary-label">Atmosfer langit</span>
              <label className="cesium-switch"><input type="checkbox" checked={atmosphereEnabled} onChange={(e) => setAtmosphereEnabled(e.target.checked)} /><span /></label>
            </div>
            <div className="cesium-control-title">
              <span className="cesium-secondary-label">Bayangan matahari</span>
              <label className="cesium-switch"><input type="checkbox" checked={shadowsEnabled} onChange={(e) => setShadowsEnabled(e.target.checked)} /><span /></label>
            </div>
          </div>
{/* STREET VIEW */}
        <div className="cesium-control-group">
          <h4>🚶 Street View</h4>

          <button
            className="cesium-full-button"
            type="button"
            disabled={!bridge.streetView?.embedUrl}
            onClick={() => setStreetViewOpen((value) => !value)}
          >
            {streetViewOpen ? "Tutup Street View" : "Buka Street View"}
          </button>

          {!bridge.streetView?.embedUrl && (
            <span className="cesium-hint">
              Street View belum tersedia.
            </span>
          )}
        </div>
          </>
        )}

        {activePanel === "layers" && (
          <>
{/* RIVER */}
        <div className="cesium-control-group">
          <div className="cesium-control-title">
            <h4>💧 Model Sungai</h4>

            <label className="cesium-switch">
              <input
                type="checkbox"
                checked={layers.river}
                disabled={!bridge.model.riverAssetId}
                onChange={(e) =>
                  setLayers((previous) => ({
                    ...previous,
                    river: e.target.checked,
                  }))
                }
              />
              <span />
            </label>
          </div>

          <div className="cesium-control-title">
            <span className="cesium-secondary-label"><span aria-hidden="true">▰</span> Daratan / Area sekitar</span>

            <label className="cesium-switch">
              <input
                type="checkbox"
                checked={layers.area}
                disabled={!bridge.model.areaAssetId}
                onChange={(e) =>
                  setLayers((previous) => ({
                    ...previous,
                    area: e.target.checked,
                  }))
                }
              />
              <span />
            </label>
          </div>
          
          <div className="cesium-control-group cesium-terrain-card">
            <div className="cesium-control-title">
              <h4><span aria-hidden="true">⛰</span> Model Terrain</h4>
              <label className="cesium-switch"><input type="checkbox" checked={terrainVisible} onChange={(e) => setTerrainVisible(e.target.checked)} /><span /></label>
            </div>
           
          </div>
          <div className="cesium-layer-status">
            <span><i className={bridge.model.mainAssetId ? "available" : "unavailable"} />Model utama {bridge.model.mainAssetId ? "tersedia" : "belum tersedia"}</span>
            <span><i className={bridge.model.riverAssetId ? "available" : "unavailable"} />Model sungai {bridge.model.riverAssetId ? "tersedia" : "belum tersedia"}</span>
            <span><i className={bridge.model.areaAssetId ? "available" : "unavailable"} />Model area {bridge.model.areaAssetId ? "tersedia" : "belum tersedia"}</span>
          </div>
        </div>
          </>
        )}
      </aside>

      {/* STREET VIEW OVERLAY */}
      {streetViewOpen && bridge.streetView?.embedUrl && (
        <div className="cesium-streetview-overlay">
          <div className="cesium-streetview-header">
            <strong>Street View – {bridge.name}</strong>
            <button
              onClick={() => setStreetViewOpen(false)}
              type="button"
            >
              ✕
            </button>
          </div>

          <iframe
            src={bridge.streetView.embedUrl}
            title={`Street View ${bridge.name}`}
            allowFullScreen
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      )}

      {/* LOADING */}
      {loading && (
        <div className="viewer-loading">
          <div className="loading-spinner" />
          <strong>Memuat Visualisasi 3D</strong>
          <span>
            Menyiapkan terrain dan model 3D jembatan...
          </span>
        </div>
      )}

      {/* ERROR */}
      {error && (
        <div className="viewer-error">
          <strong>Model 3D belum dapat ditampilkan</strong>
          <span>{error}</span>

          <button
            type="button"
            onClick={() => window.location.reload()}
          >
            Muat ulang halaman
          </button>
        </div>
      )}

      <div className="viewer-coordinate">
        {formatCoordinate(bridge.identity.latitude)},{" "}
        {formatCoordinate(bridge.identity.longitude)}
      </div>
    </div>
  );
}

function ConditionHistory({ bridge }: { bridge: BridgeData }) {
  const history = useMemo(
    () => [...bridge.history].sort((a, b) => a.year - b.year),
    [bridge.history],
  );

  return (
    <div className="history-chart">
      <div className="history-axis">
        <span>Kritis / Runtuh</span>
        <span>Rusak Berat</span>
        <span>Rusak Sedang</span>
        <span>Rusak Ringan</span>
        <span>Baik</span>
      </div>

      <div className="history-bars">
        {history.map((item) => (
          <div className="history-column" key={item.year}>
            <div className="history-bar-area">
              {item.value !== null ? (
                <div
                  className="history-bar"
                  style={{
                    height: `${((item.value + 1) / 6) * 100}%`,
                    backgroundColor: getConditionColor(item.value),
                  }}
                  title={getBridgeConditionLabel(item.value)}
                >
                  <span>{item.value}</span>
                </div>
              ) : (
                <div className="history-no-data">-</div>
              )}
            </div>
            <span className="history-year">{item.year}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ComponentList({
  title,
  items,
}: {
  title: string;
  items: BridgeData["components"]["superstructure"];
}) {
  return (
    <div className="component-card">
      <h3>{title}</h3>

      {items.map((item, index) => (
        <div className="component-row" key={`${item.name}-${index}`}>
          <div>
            <strong>{item.name}</strong>
            <span>{item.type || "Belum ada rincian tipe"}</span>
          </div>

          <span
            className="component-status"
            style={{
              color: getConditionColor(item.value),
            }}
          >
            {item.value === null
              ? "Belum dinilai"
              : getBridgeConditionLabel(item.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function BridgeDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();

  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug;

  const bridge = getBridgeBySlug(slug);

  const latest = bridge ? getLatestHistory(bridge) : undefined;

  if (!bridge) {
    return (
      <>
        <Header />
        <main className="bridge-not-found">
          <div className="not-found-card">
            <span className="not-found-icon">!</span>
            <h1>Jembatan Tidak Ditemukan</h1>
            <p>
              Data jembatan dengan alamat tersebut belum tersedia dalam
              direktori LINTAS.
            </p>
          </div>
        </main>
        <BridgeStyles />
      </>
    );
  }

  return (
    <>
      <Header />

      <main className="bridge-detail-page">
        <div className="bridge-container">

          <section className="bridge-heading">
            <div>
              <div className="eyebrow">
                3D VISUALIZATION OF BRIDGE INFRASTRUCTURE AND SURROUNDING AREA
              </div>

              <h1>{bridge.name}</h1>

              <p>
                {bridge.identity.roadName || "Ruas jalan belum tersedia"}
                {" · "}
                {bridge.identity.district}, {bridge.identity.city}
              </p>
            </div>

            <div
              className="condition-pill"
              style={{
                backgroundColor: `${getConditionColor(
                  bridge.currentCondition.score,
                )}18`,
                color: getConditionColor(bridge.currentCondition.score),
                borderColor: `${getConditionColor(
                  bridge.currentCondition.score,
                )}55`,
              }}
            >
              <span
                className="condition-dot"
                style={{
                  backgroundColor: getConditionColor(
                    bridge.currentCondition.score,
                  ),
                }}
              />
              {bridge.currentCondition.condition || "Kondisi belum tersedia"}
            </div>
          </section>

          <section className="bridge-kpis">
            <div className="kpi-card">
              <span className="kpi-label">TAHUN DIBANGUN</span>
              <strong>{bridge.identity.yearBuilt ?? "—"}</strong>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">PANJANG JEMBATAN</span>
              <strong>
                {bridge.dimensions.length !== null
                  ? `${bridge.dimensions.length} m`
                  : "—"}
              </strong>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">LEBAR JEMBATAN</span>
              <strong>
                {bridge.dimensions.width !== null
                  ? `${bridge.dimensions.width} m`
                  : "—"}
              </strong>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">JUMLAH BENTANG</span>
              <strong>{bridge.dimensions.spans ?? "—"}</strong>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">DATA KONDISI TERBARU {latest?.year ?? "—"}</span>
              <strong>{latest
                  ? getBridgeConditionLabel(latest.value)
                  : "Belum tersedia"}</strong>
            </div>
          </section>

          <section className="detail-section">
            <div className="section-heading">
              <div>
                <span className="section-eyebrow">SPATIAL VISUALIZATION</span>
              </div>

              <span className="section-tag">CESIUM 3D</span>
            </div>

            <CesiumBridgeViewer bridge={bridge} />
          </section>

          <section className="detail-grid">
            <div className="detail-panel identity-panel">
              <div className="panel-heading">
                <div>
                  <span className="section-eyebrow">BRIDGE PROFILE</span>
                </div>
                <span className="panel-icon">⌖</span>
              </div>

              <div className="identity-table">
                <div>
                  <span>Nama Jembatan</span>
                  <strong>{bridge.name}</strong>
                </div>

                <div>
                  <span>Nama Ruas Jalan</span>
                  <strong>
                    {bridge.identity.roadName || "Belum tersedia"}
                  </strong>
                </div>
                <div>
                  <span>Nomor Ruas Jalan</span>
                  <strong>
                    {bridge.identity.roadNumber || "Belum tersedia"}
                  </strong>
                </div>
                <div>
                  <span>Kelurahan</span>
                  <strong>{bridge.identity.village || "Belum tersedia"}</strong>
                </div>

                <div>
                  <span>Kecamatan</span>
                  <strong>
                    {bridge.identity.district || "Belum tersedia"}
                  </strong>
                </div>

                <div>
                  <span>Kota</span>
                  <strong>{bridge.identity.city}</strong>
                </div>

                <div>
                  <span>Jenis Konstruksi</span>
                  <strong>
                    {bridge.currentCondition.construction || "Belum tersedia"}
                  </strong>
                </div>

                <div>
                  <span>Status Operasional</span>
                  <strong>
                    {bridge.identity.operationalStatus || "Belum tersedia"}
                  </strong>
                </div>

                <div>
                  <span>Koordinat</span>
                  <strong className="coordinate-value">
                    {bridge.identity.latitudeText}
                    <br />
                    {bridge.identity.longitudeText}
                  </strong>
                </div>
              </div>
            </div>

            <div className="detail-panel condition-panel">
              <div className="panel-heading">
                <div>
                  <span className="section-eyebrow">STRUCTURAL CONDITION</span>
                </div>
                <span className="panel-icon">◈</span>
              </div>

              <div
                className="condition-score"
                style={{
                  borderColor: getConditionColor(bridge.currentCondition.score),
                }}
              >
                <strong
                  style={{
                    color: getConditionColor(bridge.currentCondition.score),
                  }}
                >
                  {bridge.currentCondition.score ?? "—"}
                </strong>
                <span>Skor</span>
              </div>

              <h3>{bridge.currentCondition.condition || "Belum tersedia"}</h3>

              <p className="condition-description">
                {getConditionDescription(bridge.currentCondition.score)}
              </p>

              <div className="condition-info-row">
                <span>Stabilitas</span>
                <strong>
                  {bridge.currentCondition.stability || "Belum tersedia"}
                </strong>
              </div>

              <div className="condition-info-row">
                <span>Rencana Penanganan</span>
                <strong>
                  {bridge.currentCondition.handlingPlan || "Belum tersedia"}
                </strong>
              </div>
            </div>
          </section>

          <section className="detail-section">
            <div className="section-heading">
              <div>
                <span className="section-eyebrow">HISTORICAL MONITORING</span>
              </div>
            </div>

            <div className="detail-panel history-panel">
              <div className="history-header">
                <div>
                  <strong>Perkembangan Kondisi Jembatan 2020–2024</strong>
                </div>

                <div className="history-legend">
                  {[
                    ["#16a36a", "Baik"],
                    ["#e5a52e", "Rusak Ringan"],
                    ["#e67e22", "Rusak Sedang"],
                    ["#dc5656", "Rusak Berat"],
                    ["#a83232", "Kritis"],
                  ].map(([color, label]) => (
                    <span key={label}>
                      <i style={{ backgroundColor: color }} />
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              <ConditionHistory bridge={bridge} />

              <div className="history-note">
                <span>ⓘ</span>
                Skor 0 menunjukkan kondisi baik, sedangkan skor 5 menunjukkan
                kondisi kritis/runtuh. Data yang tidak tersedia tidak ditampilkan
                sebagai nilai.
              </div>
            </div>
          </section>
          <section className="detail-section">
            <div className="section-heading">
              <div>
                <span className="section-eyebrow">RIVER ENVIRONMENT</span>
              </div>
              <span className="section-tag">RIVER ASSESSMENT</span>
            </div>

            <div className="detail-panel">
              <div className="condition-info-row">
                <span>Nilai Aliran Sungai</span>
                <strong>1</strong>
              </div>
              <div className="condition-info-row">
                <span>Kondisi Aliran Sungai</span>
                <strong>Rusak Ringan</strong>
              </div>
            </div>
          </section>
          <section className="detail-section">
            <div className="section-heading">
              <div>
                <span className="section-eyebrow">STRUCTURAL COMPONENTS</span>
              </div>
            </div>

            <div className="detail-grid component-grid">
              <ComponentList
                title="Struktur Bangunan Atas"
                items={bridge.components.superstructure}
              />

              <ComponentList
                title="Struktur Bangunan Bawah"
                items={bridge.components.substructure}
              />
            </div>
          </section>

          <section className="detail-grid">
            <div className="detail-panel damage-panel">
              <div className="panel-heading">
                <div>
                  <span className="section-eyebrow">DAMAGE ASSESSMENT</span>
                </div>
                <span className="panel-icon">⚠</span>
              </div>

              {bridge.currentCondition.damage.length > 0 ? (
                <ul className="assessment-list damage-list">
                  {bridge.currentCondition.damage.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p className="empty-text">
                  Belum tersedia informasi kerusakan.
                </p>
              )}
            </div>

            <div className="detail-panel recommendation-panel">
              <div className="panel-heading">
                <div>
                  <span className="section-eyebrow">MAINTENANCE PLAN</span>
                </div>
                <span className="panel-icon">✓</span>
              </div>

              {bridge.currentCondition.recommendations.length > 0 ? (
                <ul className="assessment-list recommendation-list">
                  {bridge.currentCondition.recommendations.map(
                    (item, index) => (
                      <li key={index}>{item}</li>
                    ),
                  )}
                </ul>
              ) : (
                <p className="empty-text">
                  Belum tersedia rekomendasi penanganan.
                </p>
              )}
            </div>
          </section>

          <section className="detail-section">
            <div className="section-heading">
              <div>
                <span className="section-eyebrow">FIELD DOCUMENTATION</span>
              </div>

              <span className="section-tag">{bridge.photos.length} FOTO</span>
            </div>

            {bridge.photos.length > 0 ? (
              <div className="photo-grid">
                {bridge.photos.map((photo, index) => (
                  <a
                    className="photo-card"
                    href={photo.url}
                    target="_blank"
                    rel="noreferrer"
                    key={`${photo.url}-${index}`}
                  >
                    <img src={photo.url} alt={photo.title} loading="lazy" />
                    <div className="photo-caption">
                      <strong>{photo.title}</strong>
                      <span>↗</span>
                    </div>
                  </a>
                ))}
              </div>
            ) : (
              <div className="empty-panel">
                Dokumentasi foto belum tersedia.
              </div>
            )}
          </section>

          <section className="detail-section">
            <div className="section-heading">
              <div>
                <span className="section-eyebrow">TECHNICAL ARCHIVE</span>
              </div>
            </div>

            {bridge.documents.length > 0 ? (
              <div className="document-grid">
                {bridge.documents.map((document, index) => (
                  <a
                    className="document-card"
                    href={document.url}
                    target="_blank"
                    rel="noreferrer"
                    key={`${document.url}-${index}`}
                  >
                    <div className="document-icon">
                      {document.type === "pdf"
                        ? "PDF"
                        : document.type.toUpperCase()}
                    </div>

                    <div className="document-info">
                      <strong>{document.title}</strong>
                      <span>File {document.type.toUpperCase()}</span>
                    </div>

                    <span className="document-arrow">↗</span>
                  </a>
                ))}
              </div>
            ) : (
              <div className="empty-panel">Dokumen teknis belum tersedia.</div>
            )}
          </section>

          {bridge.streetView?.embedUrl && (
            <section className="detail-section">
              <div className="section-heading">
                <div>
                  <span className="section-eyebrow">GROUND-LEVEL VIEW</span>
                </div>

                <span className="section-tag">GOOGLE STREET VIEW</span>
              </div>

              <div className="streetview-frame">
                <iframe
                  src={bridge.streetView.embedUrl}
                  title={`Street View ${bridge.name}`}
                  loading="lazy"
                  allowFullScreen
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            </section>
          )}

        </div>
      </main>

      <BridgeStyles />
    </>
  );
}

function BridgeStyles() {
  return (
    <style jsx global>{`
.bridge-detail-page {
  position: relative;
  isolation: isolate;
  min-height: 100vh;
  overflow: hidden;

  padding: 104px 0 55px;

  background:
    radial-gradient(
      ellipse at 15% 10%,
      rgba(0, 166, 255, 0.15),
      transparent 40%
    ),
    radial-gradient(
      ellipse at 85% 35%,
      rgba(0, 220, 255, 0.09),
      transparent 38%
    ),
    linear-gradient(
      135deg,
      #06172d 0%,
      #092440 48%,
      #061629 100%
    );

  color: #172638;
  font-family: inherit;
}
.bridge-heading h1,
.section-heading h2 {
  color: #f0f7ff;
}

.panel-heading h2 {
  color: #1d3044;
}
/* DIGITAL TWIN GRID */
.bridge-detail-page::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;

  background:
    linear-gradient(
      rgba(48, 190, 255, 0.075) 1px,
      transparent 1px
    ),
    linear-gradient(
      90deg,
      rgba(48, 190, 255, 0.075) 1px,
      transparent 1px
    );

  background-size: 55px 55px;
  transform: perspective(900px) rotateX(8deg) scale(1.1);
  transform-origin: center top;
  opacity: 0.65;
}

/* HOLOGRAPHIC BRIDGE STRUCTURE */
.bridge-detail-page::after {
  content: "";
  position: absolute;
  z-index: -1;
  pointer-events: none;

  top: 100px;
  right: -8%;
  width: 75%;
  height: 460px;

  opacity: 0.19;

  background:
    repeating-linear-gradient(
      90deg,
      transparent 0 65px,
      rgba(57, 207, 255, 0.7) 66px 67px,
      transparent 68px 130px
    ),
    repeating-linear-gradient(
      0deg,
      transparent 0 65px,
      rgba(57, 207, 255, 0.5) 66px 67px,
      transparent 68px 130px
    ),
    repeating-linear-gradient(
      45deg,
      transparent 0 45px,
      rgba(57, 207, 255, 0.65) 46px 47px,
      transparent 48px 90px
    );

  mask-image: linear-gradient(
    to bottom,
    transparent,
    black 15%,
    black 75%,
    transparent
  );
}

.bridge-container {
  position: relative;
  z-index: 1;
  width: min(1440px, calc(100% - 56px));
  margin: 0 auto;
}

      .bridge-container {
        width: min(1440px, calc(100% - 56px));
        margin: 0 auto;
      }

      .breadcrumb {
        display: flex;
        align-items: center;
        gap: 10px;
        color: #8995a5;
        font-size: 12px;
        margin-bottom: 28px;
      }

      .breadcrumb button {
        background: none;
        border: 0;
        padding: 0;
        color: #54718e;
        cursor: pointer;
      }

      .breadcrumb button:hover {
        color: #0e67a4;
      }

      .bridge-heading {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 20px;
        margin-bottom: 26px;
      }

      .eyebrow,
      .section-eyebrow {
        color: #ffca00;
        font-size: 17px;
        font-weight: 800;
        letter-spacing: 1.6px;
      }

.breadcrumb {
  color: #8daec7;
}

.breadcrumb button {
  color: #65c7f3;
}



      .bridge-heading p {
        margin: 0;
        color: #ffffff;
        font-size: 14px;
      }

      .condition-pill {
        display: inline-flex;
        align-items: center;
        gap: 9px;
        padding: 10px 15px;
        border: 1px solid;
        border-radius: 30px;
        font-size: 12px;
        font-weight: 750;
        white-space: nowrap;
      }

      .condition-dot,
      .live-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        display: inline-block;
      }

      .bridge-kpis {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 13px;
        margin-bottom: 38px;
      }

      .kpi-card {
        min-height: 100px;
        padding: 18px 18px;
        background: #fff;
        border: 1px solid #e8edf2;
        border-radius: 13px;
        box-shadow: 0 3px 12px rgba(30, 50, 75, 0.025);
      }

      .kpi-label {
        display: block;
        color: #000f5f;
        text-align: center;
        font-size: 14px;
        font-weight: 800;
        letter-spacing: 1px;
      }

      .kpi-card strong {
        display: block;
        text-align: center;
        color: #000000;
        font-size: 32px;
        line-height: 1.15;
        font-weight: 800;
      }

      .kpi-subtitle {
        display: block;
        color: #93a0af;
        font-size: 12px;
        margin-top: 7px;
      }

      .detail-section {
        margin-top: 39px;
      }

      .section-heading {
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        gap: 18px;
        margin-bottom: 17px;
      }

      .section-heading h2,
      .panel-heading h2 {
        margin: 6px 0 5px;
        color: #1d3044;
        font-size: 21px;
        font-weight: 800;
        letter-spacing: -0.5px;
      }
.section-heading h2,
.panel-heading h2 {
  color: #f0f7ff;
}
      .section-heading p {
        margin: 0;
        color: #8190a1;
        font-size: 12px;
      }

      .section-tag {
        color: #477da4;
        background: #e9f2f8;
        border: 1px solid #d7e7f2;
        padding: 7px 11px;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.8px;
        white-space: nowrap;
      }

      .viewer-shell {
        height: 590px;
        position: relative;
        overflow: hidden;
        border-radius: 15px;
        background: #101b29;
        border: 1px solid #dce4eb;
        box-shadow: 0 10px 35px rgba(24, 43, 64, 0.09);
      }

      .cesium-map {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      }

      .viewer-topbar {
        position: absolute;
        z-index: 5;
        left: 17px;
        right: 17px;
        top: 15px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        pointer-events: none;
      }

      .viewer-label,
      .viewer-actions {
        pointer-events: auto;
        display: flex;
        align-items: center;
        gap: 9px;
      }

      .viewer-label {
        background: rgba(14, 28, 43, 0.86);
        color: #fff;
        border: 1px solid rgba(255, 255, 255, 0.15);
        border-radius: 7px;
        padding: 10px 13px;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 1px;
        backdrop-filter: blur(12px);
      }

      .live-dot {
        background: #36d49a;
        box-shadow: 0 0 9px #36d49a;
      }

      .viewer-actions button {
        border: 1px solid rgba(255, 255, 255, 0.2);
        background: rgba(14, 28, 43, 0.86);
        color: white;
        border-radius: 7px;
        padding: 9px 12px;
        font-size: 12px;
        cursor: pointer;
        backdrop-filter: blur(12px);
      }

      .viewer-actions button:hover {
        background: #1e5f89;
      }

      .viewer-layer-panel {
        position: absolute;
        z-index: 5;
        right: 17px;
        bottom: 45px;
        width: 155px;
        padding: 13px;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 9px;
        background: rgba(14, 28, 43, 0.87);
        color: #fff;
        backdrop-filter: blur(12px);
      }

      .layer-panel-title {
        font-size: 12px;
        font-weight: 800;
        margin-bottom: 11px;
        color: #dbe9f4;
      }

      .viewer-layer-panel label {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 9px;
        color: #d0dbe6;
        font-size: 12px;
        cursor: pointer;
      }

      .viewer-layer-panel input {
        accent-color: #36a5df;
      }

      .viewer-coordinate {
        position: absolute;
        z-index: 5;
        left: 17px;
        bottom: 15px;
        color: white;
        background: rgba(14, 28, 43, 0.8);
        border-radius: 5px;
        padding: 7px 10px;
        font-size: 12px;
        font-family: monospace;
      }

      .viewer-loading,
      .viewer-error {
        position: absolute;
        z-index: 4;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-direction: column;
        gap: 10px;
        color: #fff;
        background: rgba(10, 22, 36, 0.91);
        text-align: center;
        padding: 25px;
      }

      .viewer-loading strong,
      .viewer-error strong {
        font-size: 16px;
      }

      .viewer-loading span,
      .viewer-error span {
        max-width: 420px;
        color: #aabccc;
        font-size: 12px;
        line-height: 1.6;
      }

      .loading-spinner {
        width: 35px;
        height: 35px;
        border: 3px solid rgba(255, 255, 255, 0.18);
        border-top-color: #46b6ec;
        border-radius: 50%;
        animation: lintas-spin 0.8s linear infinite;
      }

      @keyframes lintas-spin {
        to {
          transform: rotate(360deg);
        }
      }

      .viewer-error button {
        margin-top: 8px;
        padding: 9px 15px;
        color: white;
        background: #226c9a;
        border: 0;
        border-radius: 6px;
        cursor: pointer;
      }

      .detail-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
        margin-top: 25px;
      }

      .detail-panel,
      .component-card {
        background: #fff;
        border: 1px solid #e6ecf1;
        border-radius: 13px;
        padding: 23px;
        box-shadow: 0 3px 12px rgba(30, 50, 75, 0.025);
      }

      .panel-heading {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
      }

      .panel-heading h2 {
        font-size: 18px;
      }

      .panel-icon {
        width: 34px;
        height: 34px;
        display: grid;
        place-items: center;
        color: #397da6;
        background: #edf5fa;
        border-radius: 9px;
        font-size: 18px;
      }

      .identity-table > div {
        display: grid;
        grid-template-columns: 130px minmax(0, 1fr);
        gap: 12px;
        padding: 12px 0;
        border-bottom: 1px solid #edf0f3;
      }

      .identity-table > div:last-child {
        border-bottom: 0;
      }

      .identity-table span,
      .condition-info-row span {
        color: #072b55;
        font-size: 13px;
        font-weight: 800;
      }

      .identity-table strong,
      .condition-info-row strong {
        color: #000000;
        font-size: 13px;
        font-weight: 400;
        overflow-wrap: anywhere;
      }

      .coordinate-value {
        line-height: 1.7;
      }

      .condition-score {
        width: 90px;
        height: 90px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        border: 3px solid;
        border-radius: 50%;
        margin-bottom: 15px;
      }

      .condition-score strong {
        font-size: 30px;
        line-height: 1;
      }

      .condition-score span {
        margin-top: 5px;
        color: #000000;
        font-size: 13px;
        font-weight: 500;
      }

      .condition-panel h3 {
        color: #283d52;
        font-size: 17px;
        margin: 0 0 7px;
      }

      .condition-description {
        color: #002045;
        font-size: 12px;
        line-height: 1.7;
        margin-bottom: 18px;
      }

      .condition-info-row {
        display: flex;
        justify-content: space-between;
        gap: 15px;
        padding: 12px 0;
        border-top: 1px solid #edf0f3;
      }

      .condition-info-row strong {
        max-width: 65%;
        text-align: right;
      }

      .history-panel {
        padding: 24px;
      }

      .history-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 20px;
      }

      .history-header > div:first-child strong,
      .history-header > div:first-child span {
        display: block;
      }

      .history-header > div:first-child strong {
        color: #000000;
        font-size: 13px;
      }

      .history-header > div:first-child span {
        margin-top: 5px;
        color: #000000;
        font-size: 13px;
      }

      .history-legend {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }

      .history-legend span {
        display: flex;
        align-items: center;
        gap: 5px;
        color: #000000;
        font-size: 13px;
      }

      .history-legend i {
        width: 7px;
        height: 7px;
        border-radius: 2px;
      }

      .history-chart {
        display: grid;
        grid-template-columns: 105px minmax(0, 1fr);
        gap: 12px;
        height: 225px;
        margin-top: 26px;
      }

      .history-axis {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: 4px 0 27px;
        color: #000000;
        font-size: 13px;
        font-weight: 700;
      }

      .history-bars {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 15px;
      }

      .history-column {
        display: flex;
        flex-direction: column;
        align-items: center;
      }

      .history-bar-area {
        height: 195px;
        width: 100%;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        border-bottom: 1px solid #dfe5eb;
        background: repeating-linear-gradient(
          to top,
          transparent 0,
          transparent calc(20% - 1px),
          #edf1f4 calc(20% - 1px),
          #edf1f4 20%
        );
      }

      .history-bar {
        width: min(48px, 70%);
        min-height: 5px;
        display: flex;
        justify-content: center;
        align-items: flex-start;
        padding-top: 7px;
        border-radius: 5px 5px 0 0;
        color: #fff;
        font-size: 13px;
        font-weight: 800;
        transition: height 0.3s ease;
      }

      .history-no-data {
        color: #a0aab5;
        margin-bottom: 8px;
      }

      .history-year {
        color: #000000;
        font-size: 13px;
        margin-top: 8px;
        font-weight: 700;
      }

      .history-note {
        margin-top: 18px;
        padding: 11px 13px;
        color: #000000;
        background: #f5f8fa;
        border-radius: 7px;
        font-size: 13px;
        line-height: 1.6;
      }

      .history-note span {
        color: #4386ae;
        margin-right: 6px;
      }

      .component-grid {
        margin-top: 0;
      }

      .component-card h3 {
        margin: 0 0 15px;
        color: #293e52;
        font-size: 15px;
      }

      .component-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        padding: 14px 0;
        border-top: 1px solid #edf0f3;
      }

      .component-row strong,
      .component-row span {
        display: block;
      }

      .component-row strong {
        color: #000000;
        font-size: 13px;
      }

      .component-row div > span {
        margin-top: 4px;
        color: #000000;
        font-size: 12px;
      }

      .component-status {
        font-size: 12px;
        font-weight: 750;
        text-align: right;
        white-space: nowrap;
      }

      .assessment-list {
        padding-left: 20px;
        margin: 0;
      }

      .assessment-list li {
        padding: 10px 0 10px 4px;
        color: #000000;
        border-bottom: 1px solid #edf0f3;
        font-size: 14px;
        line-height: 1.7;
      }

      .assessment-list li:last-child {
        border-bottom: 0;
      }

      .damage-list li::marker {
        color: #d76a60;
      }

      .recommendation-list li::marker {
        color: #279b78;
      }

      .empty-text {
        color: #9aa5b1;
        font-size: 12px;
      }

      .photo-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 13px;
      }

      .photo-card {
        display: block;
        min-width: 0;
        overflow: hidden;
        background: white;
        border: 1px solid #e4eaf0;
        border-radius: 11px;
        text-decoration: none;
        transition:
          transform 0.2s ease,
          box-shadow 0.2s ease;
      }

      .photo-card:hover {
        transform: translateY(-3px);
        box-shadow: 0 8px 22px rgba(26, 48, 71, 0.09);
      }

      .photo-card img {
        display: block;
        width: 100%;
        height: 190px;
        object-fit: cover;
        background: #e9eef2;
      }

      .photo-caption {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        padding: 12px;
        color: #000000;
        font-size: 12px;
      }

      .photo-caption span {
        color: #4286b0;
      }

      .document-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 11px;
      }

      .document-card {
        display: flex;
        align-items: center;
        gap: 13px;
        padding: 16px;
        color: inherit;
        background: white;
        border: 1px solid #e5ebf0;
        border-radius: 10px;
        text-decoration: none;
        transition:
          border-color 0.2s ease,
          transform 0.2s ease;
      }

      .document-card:hover {
        border-color: #8eb8d3;
        transform: translateY(-2px);
      }

      .document-icon {
        width: 43px;
        height: 43px;
        display: grid;
        place-items: center;
        flex: 0 0 auto;
        color: #397da6;
        background: #eaf3f8;
        border-radius: 8px;
        font-size: 12px;
        font-weight: 900;
      }

      .document-info {
        min-width: 0;
        flex: 1;
      }

      .document-info strong,
      .document-info span {
        display: block;
      }

      .document-info strong {
        color: #3c5064;
        font-size: 14px;
        line-height: 1.6;
      }

      .document-info span {
        color: #40546a;
        font-size: 12px;
        margin-top: 5px;
      }

      .document-arrow {
        color: #4b89ae;
        font-size: 16px;
      }

      .empty-panel {
        padding: 30px;
        color: #8d9aa8;
        background: white;
        border: 1px dashed #d8e0e7;
        border-radius: 10px;
        text-align: center;
        font-size: 12px;
      }

      .streetview-frame {
        height: 470px;
        overflow: hidden;
        background: #e7edf1;
        border: 1px solid #e1e8ee;
        border-radius: 13px;
      }

      .streetview-frame iframe {
        width: 100%;
        height: 100%;
        border: 0;
      }

      .bridge-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 15px;
        margin-top: 50px;
        padding-top: 23px;
        border-top: 1px solid #dfe6ec;
      }

      .bridge-footer strong,
      .bridge-footer span {
        display: block;
      }

      .bridge-footer strong {
        color: #315e7e;
        font-size: 14px;
        letter-spacing: 1px;
      }

      .bridge-footer span {
        color: #8a98a7;
        font-size: 12px;
        margin-top: 4px;
      }

      .bridge-footer button {
        padding: 10px 14px;
        color: #427b9e;
        background: #fff;
        border: 1px solid #dce6ed;
        border-radius: 7px;
        font-size: 12px;
        cursor: pointer;
      }

      .bridge-not-found {
        min-height: calc(100vh - 70px);
        display: grid;
        place-items: center;
        padding: 30px;
        background: #f4f6f9;
      }

      .not-found-card {
        width: min(460px, 100%);
        padding: 40px;
        background: white;
        border: 1px solid #e4eaf0;
        border-radius: 15px;
        text-align: center;
      }

      .not-found-icon {
        width: 48px;
        height: 48px;
        display: grid;
        place-items: center;
        margin: 0 auto 18px;
        color: #c56c5d;
        background: #fff0ed;
        border-radius: 50%;
        font-size: 22px;
        font-weight: 800;
      }

      .not-found-card h1 {
        color: #253b50;
        font-size: 21px;
      }

      .not-found-card p {
        color: #8492a1;
        font-size: 12px;
        line-height: 1.7;
      }

      .not-found-card button {
        margin-top: 12px;
        padding: 11px 16px;
        color: white;
        background: #276d98;
        border: 0;
        border-radius: 7px;
        font-size: 12px;
        cursor: pointer;
      }

      @media (max-width: 1050px) {
        .bridge-kpis {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }

        .photo-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }

        .viewer-shell {
          height: 500px;
        }
      }

       .cesium-zoom-controls {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
  margin-top: 7px;
}
.cesium-range-label { display: block; margin-top: 13px; color: #cbd9e4; font-size: 11px; font-weight: 700; }
.cesium-reset-button { margin-top: 3px; background: rgba(226, 176, 53, .14); border-color: rgba(226, 176, 53, .45); color: #ffdc83; }
.cesium-reset-button:hover { background: rgba(226, 176, 53, .24); border-color: #e5b94f; }
.cesium-layer-status { display: grid; gap: 8px; margin-top: 12px; padding: 10px; border: 1px solid rgba(164, 194, 214, .13); border-radius: 9px; background: rgba(255,255,255,.035); }
.cesium-layer-status span { display: flex; align-items: center; gap: 8px; color: #a9bdcc; font-size: 10px; }
.cesium-layer-status i { width: 7px; height: 7px; border-radius: 50%; background: #e0a34a; box-shadow: 0 0 8px currentColor; }
.cesium-layer-status i.available { background: #36c99a; }
.cesium-layer-status i.unavailable { background: #d16c70; }
.cesium-control-panel { width: 350px; max-height: min(84vh, 820px); }
.cesium-control-group h4 { letter-spacing: .2px; }
.cesium-control-buttons button, .cesium-button-grid button, .cesium-full-button { min-height: 36px; border-radius: 8px; }
.cesium-control-panel::-webkit-scrollbar { width: 5px; }
.cesium-control-panel::-webkit-scrollbar-thumb { background: rgba(130, 166, 190, .45); border-radius: 8px; }

@media (max-width: 700px) {
        .bridge-container {
          width: calc(100% - 28px);
        }

        .bridge-detail-page {
          padding-top: 88px;
        }

        .bridge-heading {
          align-items: flex-start;
          flex-direction: column;
        }

        .bridge-kpis {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 9px;
        }

        .kpi-card {
          min-height: 105px;
          padding: 14px;
        }

        .kpi-card strong {
          font-size: 22px;
        }

        .detail-grid {
          grid-template-columns: 1fr;
        }

        .viewer-shell {
          height: 430px;
        }

        .viewer-topbar {
          left: 9px;
          right: 9px;
          top: 9px;
          align-items: flex-start;
          flex-direction: column;
        }

        .viewer-actions {
          flex-wrap: wrap;
        }

        .viewer-layer-panel {
          right: 9px;
          bottom: 42px;
        }

        .history-header {
          flex-direction: column;
        }

        .history-chart {
          grid-template-columns: 75px minmax(0, 1fr);
          gap: 6px;
        }

        .history-axis {
          font-size: 12px;
        }

        .history-bars {
          gap: 7px;
        }

        .photo-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 9px;
        }

        .photo-card img {
          height: 130px;
        }

        .document-grid {
          grid-template-columns: 1fr;
        }

        .streetview-frame {
          height: 330px;
        }

        .bridge-footer {
          align-items: flex-start;
          flex-direction: column;
        }

        .identity-table > div {
          grid-template-columns: 105px minmax(0, 1fr);
        }

        .section-heading {
          align-items: flex-start;
          flex-direction: column;
        }
      }
      
/* =========================================
   LINTAS - 3D ENVIRONMENT CONTROL PANEL
   ========================================= */

.viewer-control-panel {
  position: absolute;
  z-index: 8;
  top: 76px;
  right: 17px;
  bottom: 48px;
  width: 320px;
  max-height: calc(100% - 135px);
  overflow-y: auto;
  padding: 17px;
  color: #f4f5f2;
  background: rgba(31, 32, 29, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: 18px;
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.32);
}

.viewer-control-panel.collapsed {
  bottom: auto;
  width: auto;
  padding: 10px;
}

.control-panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding-bottom: 15px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
}

.control-panel-header > div {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.control-eyebrow {
  color: #a6a99b;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 1.4px;
}

.control-panel-header strong {
  color: #fff;
  font-size: 14px;
}

.control-panel-header button {
  width: 30px;
  height: 30px;
  color: #fff;
  background: rgba(255,255,255,0.09);
  border: 1px solid rgba(255,255,255,0.12);
  border-radius: 50%;
  cursor: pointer;
}

.control-section {
  margin-top: 16px;
  padding: 13px;
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 12px;
}

.control-section-title {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 15px;
}

.control-section-title > span {
  color: #ffba35;
  font-size: 18px;
}

.control-section-title strong {
  color: #f1f1ec;
  font-size: 12px;
  font-weight: 750;
}

.control-time {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 15px;
}

.control-time strong {
  color: #fff;
  font-size: 29px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.control-time span {
  color: #a5a59c;
  font-size: 12px;
}

.time-slider input {
  width: 100%;
  height: 5px;
  accent-color: #ffb000;
  cursor: pointer;
}

.time-scale {
  display: flex;
  justify-content: space-between;
  margin-top: 7px;
  color: #999b91;
  font-size: 12px;
}

.time-presets {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  margin-top: 15px;
}

.time-presets button {
  padding: 9px 3px;
  color: #d3d3cc;
  background: rgba(255,255,255,0.035);
  border: 1px solid rgba(255,255,255,0.12);
  border-radius: 8px;
  font-size: 12px;
  cursor: pointer;
  transition: 0.2s ease;
}

.time-presets button:hover,
.time-presets button.active {
  color: #ffcb54;
  border-color: #e9aa35;
  background: rgba(255, 178, 35, 0.12);
}

.live-time-button {
  width: 100%;
  margin-top: 12px;
  padding: 9px;
  color: #c3c4b9;
  background: transparent;
  border: 1px solid rgba(255,255,255,0.12);
  border-radius: 8px;
  font-size: 12px;
  cursor: pointer;
}

.live-time-button.active {
  color: #42d7a4;
  border-color: rgba(54, 211, 157, 0.4);
}

.environment-toggle {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 11px 0;
  border-top: 1px solid rgba(255,255,255,0.08);
  cursor: pointer;
}

.environment-toggle > span {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.environment-toggle strong {
  color: #ecece5;
  font-size: 12px;
  font-weight: 650;
}

.environment-toggle small {
  color: #999b91;
  font-size: 12px;
}

.environment-toggle input {
  width: 16px;
  height: 16px;
  flex: 0 0 auto;
  accent-color: #e9ad38;
  cursor: pointer;
}

.viewer-control-panel::-webkit-scrollbar {
  width: 4px;
}

.viewer-control-panel::-webkit-scrollbar-thumb {
  background: rgba(255,255,255,0.22);
  border-radius: 10px;
}

/* Fullscreen */
.viewer-shell:fullscreen {
  width: 100vw;
  height: 100vh;
  max-height: 100vh;
  border: 0;
  border-radius: 0;
  background: #101820;
}

.viewer-shell:fullscreen .viewer-control-panel {
  top: 78px;
  right: 22px;
  width: 340px;
  max-height: calc(100% - 125px);
}

.viewer-shell:fullscreen .viewer-topbar {
  top: 20px;
  left: 22px;
  right: 22px;
}

/* Responsive */
@media (max-width: 700px) {
  .viewer-control-panel {
    top: 105px;
    right: 9px;
    bottom: 43px;
    width: min(290px, calc(100% - 18px));
    max-height: calc(100% - 155px);
    padding: 12px;
  }

  .viewer-shell:fullscreen .viewer-control-panel {
    top: 100px;
    right: 9px;
    width: min(290px, calc(100% - 18px));
  }

  .control-time strong {
    font-size: 25px;
  }

  .viewer-coordinate {
    left: 9px;
    bottom: 9px;
  }
}

/* ==========================================
   LINTAS GEOSPATIAL WORKSPACE CONTROLS
   ========================================== */
.cesium-tool-rail {
  position: absolute; z-index: 12; top: 50%; right: 16px;
  transform: translateY(-50%); display: flex; flex-direction: column;
  align-items: center; gap: 5px; width: 58px; padding: 10px 7px;
  border: 1px solid rgba(165, 194, 215, .16); border-radius: 18px;
  background: linear-gradient(180deg, rgba(13,  thirty, 49, .96), rgba(5, 19, 33, .97));
  background: linear-gradient(180deg, rgba(13, 34, 53, .96), rgba(5, 19, 33, .97));
  box-shadow: 0 18px 48px rgba(0,0,0,.34), inset 0 1px 0 rgba(255,255,255,.07);
  backdrop-filter: blur(20px) saturate(145%);
}
.cesium-tool-rail button {
  position: relative; width: 42px; height: 42px; display: grid; place-items: center;
  color: #9eb3c4; background: transparent; border: 1px solid transparent;
  border-radius: 12px; cursor: pointer;
  transition: .18s ease;
}
.cesium-tool-rail button .rail-icon { width: 19px; height: 19px; display: grid; place-items: center; }
.cesium-tool-rail button svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.65; stroke-linecap: round; stroke-linejoin: round; }
.cesium-tool-rail button:hover { color: #fff; background: rgba(130,174,204,.12); border-color: rgba(173,208,229,.12); }
.cesium-tool-rail button.active { color: #f4c75b; background: linear-gradient(145deg, rgba(231,180,66,.2), rgba(231,180,66,.08)); border-color: rgba(231,180,66,.42); box-shadow: inset 3px 0 #e8b94d, 0 5px 18px rgba(0,0,0,.15); }
.cesium-tool-rail button.active svg { stroke: #f4c75b; }
.cesium-tool-rail button.rail-break { margin-top: 9px; }
.cesium-tool-rail button.rail-break::before { content: ""; position: absolute; top: -9px; left: 8px; right: 8px; height: 1px; background: rgba(183,207,223,.17); }
.cesium-tool-rail .rail-tooltip {
  position: absolute; right: calc(100% + 12px); top: 50%; width: max-content; max-width: 190px;
  padding: 8px 11px; color: #edf5fa; background: rgba(5,20,34,.98);
  border: 1px solid rgba(160,194,215,.2); border-radius: 8px;
  box-shadow: 0 8px 24px rgba(0,0,0,.25); font-size: 11px; font-weight: 650; white-space: nowrap;
  opacity: 0; visibility: hidden; pointer-events: none; transform: translate(5px,-50%); transition: .16s ease;
}
.cesium-tool-rail button:hover .rail-tooltip, .cesium-tool-rail button:focus-visible .rail-tooltip { opacity: 1; visibility: visible; transform: translate(0,-50%); }
.cesium-control-panel {
  position: absolute; z-index: 11; top: 50%; right: 84px; width: 354px;
  max-height: min(82vh, 790px); padding: 19px 20px; overflow-y: auto; overflow-x: hidden;
  color: #eaf1f6; background: linear-gradient(155deg, rgba(12,31,48,.985), rgba(5,19,33,.985));
  border: 1px solid rgba(151,190,213,.2); border-radius: 17px;
  box-shadow: 0 22px 60px rgba(0,0,0,.42), inset 0 1px 0 rgba(255,255,255,.045);
  backdrop-filter: blur(22px); scrollbar-width: thin; scrollbar-color: #49677e transparent;
  opacity: 0; visibility: hidden; pointer-events: none; transform: translate(12px,-50%);
  transition: opacity .2s ease, transform .2s ease, visibility .2s ease;
}
.cesium-control-panel.is-open { opacity: 1; visibility: visible; pointer-events: auto; transform: translate(0,-50%); }
.cesium-panel-brand { color: #f1f6fa; font-size: 11px; font-weight: 900; letter-spacing: 1.7px; }
.cesium-panel-brand i { color: #e7b84b; font-style: normal; }
.cesium-panel-kicker { color: #819caf !important; font-size: 9px !important; letter-spacing: 1.5px !important; font-weight: 800 !important; }
.cesium-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid rgba(255,255,255,.14);
}

.cesium-panel-header > div:first-child {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.cesium-panel-header strong {
  color: #f4f7fa;
  font-size: 16px;
  letter-spacing: -.25px;
}

.cesium-panel-header span {
  color: #8da9bf;
  font-size: 10px;
  letter-spacing: 1.2px;
  font-weight: 800;
}

.cesium-panel-actions {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.cesium-panel-fullscreen,
.cesium-panel-close {
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin: 0;
}

.cesium-panel-close {
  color: #dce8f1;
  background: rgba(255,255,255,.07);
  border: 1px solid rgba(255,255,255,.12);
  border-radius: 7px;
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}
.cesium-control-group {
  padding: 15px 0;
  border-bottom: 1px solid rgba(255,255,255,0.14);
}

.cesium-control-group h4 {
  margin: 0 0 11px;
  color: #80cfff;
  font-size: 12px;
  font-weight: 800;
}

.cesium-button-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.cesium-button-grid button,
.cesium-control-buttons button,
.cesium-full-button {
  width: 100%;
  min-height: 32px;
  padding: 7px 9px;
  color: white;
  background: #087ce9;
  border: 1px solid #087ce9;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
  transition: background 0.2s, border-color 0.2s;
}

.cesium-button-grid button:hover,
.cesium-control-buttons button:hover,
.cesium-full-button:hover {
  background: #075fb6;
  border-color: #5cb8f3;
}

.cesium-button-grid button.active,
.cesium-control-buttons button.active {
  background: #145b80;
  border-color: #63c4f3;
}

.cesium-control-buttons {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.cesium-control-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.cesium-control-title h4 {
  margin-bottom: 0;
}

.cesium-secondary-label {
  color: #c5d5e2;
  font-size: 12px;
}

.cesium-inline-options {
  display: flex;
  flex-wrap: wrap;
  gap: 15px;
  margin: 12px 0;
}

.cesium-inline-options label {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #dce8f1;
  font-size: 12px;
}

.cesium-inline-options input {
  accent-color: #1689f5;
}

.cesium-range {
  display: block;
  width: 100%;
  margin: 13px 0 5px;
  accent-color: #1689f5;
  cursor: pointer;
}

.cesium-hint {
  display: block;
  margin-top: 8px;
  color: #9fb1c1;
  font-size: 12px;
  line-height: 1.6;
}

.cesium-result {
  margin-top: 10px;
  padding: 10px;
  color: #9be8c7;
  background: rgba(36, 156, 111, 0.15);
  border: 1px solid rgba(36, 156, 111, 0.3);
  border-radius: 6px;
  font-size: 12px;
  font-weight: 750;
}

.cesium-switch {
  position: relative;
  display: inline-block;
  width: 34px;
  height: 18px;
  flex: 0 0 auto;
}

.cesium-switch input {
  width: 0;
  height: 0;
  opacity: 0;
}

.cesium-switch span {
  position: absolute;
  inset: 0;
  border-radius: 20px;
  background: #526171;
  cursor: pointer;
  transition: 0.2s;
}

.cesium-switch span::before {
  content: "";
  position: absolute;
  width: 12px;
  height: 12px;
  left: 3px;
  top: 3px;
  background: white;
  border-radius: 50%;
  transition: 0.2s;
}

.cesium-switch input:checked + span {
  background: #087ce9;
}

.cesium-switch input:checked + span::before {
  transform: translateX(16px);
}

.cesium-switch input:disabled + span {
  opacity: 0.4;
  cursor: not-allowed;
}

.cesium-fullscreen-button {
  margin-top: 13px;
  min-height: 38px;
}

.cesium-full-button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.cesium-streetview-overlay {
  position: absolute;
  z-index: 20;
  left: 15px;
  bottom: 15px;
  width: min(500px, calc(100% - 330px));
  height: 300px;
  overflow: hidden;
  background: #122337;
  border: 1px solid rgba(255,255,255,0.25);
  border-radius: 10px;
  box-shadow: 0 8px 30px rgba(0,0,0,0.4);
}

.cesium-streetview-header {
  height: 38px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 12px;
  color: white;
  font-size: 12px;
}

.cesium-streetview-header button {
  color: white;
  background: transparent;
  border: 0;
  font-size: 17px;
  cursor: pointer;
}

.cesium-streetview-overlay iframe {
  display: block;
  width: 100%;
  height: calc(100% - 38px);
  border: 0;
}

@media (max-width: 700px) {
  .cesium-tool-rail {
    top: auto;
    right: 10px;
    bottom: 14px;
    transform: none;
    flex-direction: row;
    gap: 3px;
    padding: 6px;
    width: auto;
    max-width: calc(100vw - 20px);
  }

  .cesium-tool-rail button { width: 36px; height: 36px; }

  .cesium-control-panel,
  .cesium-control-panel.is-open {
    top: auto;
    right: 10px;
    bottom: 68px;
    width: min(420px, calc(100vw - 20px));
    max-height: min(62vh, 560px);
    transform: translateY(10px);
  }

  .cesium-control-panel.is-open { transform: translateY(0); }
  .cesium-panel-header strong { font-size: 13px; }
  .cesium-control-group { padding: 11px 0; }

  .cesium-streetview-overlay {
    left: 8px;
    bottom: 68px;
    width: calc(100% - 16px);
    height: 230px;
  }
}

    .cesium-panel-actions{display:flex;align-items:center;gap:7px;flex-shrink:0}
.cesium-panel-fullscreen{width:34px;height:34px;border:1px solid rgba(255,255,255,.12);border-radius:10px;background:rgba(255,255,255,.06);color:#eaf1f8;font-size:19px;cursor:pointer;display:grid;place-items:center}
.cesium-panel-fullscreen:hover{background:rgba(242,183,5,.16);border-color:rgba(242,183,5,.45);color:#f2b705}
.cesium-layer-focus{width:100%;margin-top:9px;padding:9px 11px;border:1px solid rgba(255,255,255,.11);border-radius:9px;background:rgba(255,255,255,.045);color:#dce8f2;text-align:left;font-size:12px;cursor:pointer}
.cesium-layer-focus:hover:not(:disabled){border-color:rgba(242,183,5,.55);color:#f2c94c;background:rgba(242,183,5,.07)}
.cesium-layer-focus:disabled{opacity:.38;cursor:not-allowed}
.cesium-terrain-card{margin-top:18px}.cesium-environment-group .cesium-control-title{margin-top:15px}.cesium-environment-group .cesium-range-label{display:block;margin-top:18px}.cesium-clip-direction{margin-top:12px}
.cesium-inline-options{flex-wrap:wrap}

.cesium-profile-result{margin-top:12px;padding:12px;border:1px solid rgba(255,255,255,.1);border-radius:11px;background:rgba(5,18,31,.45);color:#dce8f2}
.cesium-profile-result strong{display:block;font-size:12px;margin-bottom:8px}
.cesium-profile-result svg{display:block;width:100%;height:auto;overflow:visible}
.cesium-profile-result span{font-size:10px;color:#8fa3b6}.cesium-profile-legend{display:flex;gap:12px;flex-wrap:wrap;margin:4px 0 8px}.cesium-profile-legend span{display:flex;align-items:center;gap:5px}.cesium-profile-legend i{width:9px;height:9px;border-radius:50%;display:inline-block}..cesium-profile-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:9px 0}.cesium-profile-stats span{padding:7px;border-radius:7px;background:rgba(255,255,255,.045);display:flex;flex-direction:column;gap:3px}.cesium-profile-stats b{color:#f2f6fa;font-size:11px}
    `}
</style>
  );
}
