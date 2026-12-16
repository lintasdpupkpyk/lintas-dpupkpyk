"use client";
import { useEffect } from "react";
import type { Entity } from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";

type CesiumModule = typeof import("cesium");
type CColor = InstanceType<CesiumModule["Color"]>;
const DEMO = {
  name: "Jembatan",
  lng: 110.37125173181364,
  lat: -7.801528460434509,
};

const LENGTH = 70; 
const WIDTH = 10;
const DECK_Z = 9;

function mountViewer(stage: HTMLElement): () => void {
  const root = stage.closest<HTMLElement>(".vui");
  const radio2d = root?.querySelector<HTMLInputElement>("#vm2d") ?? null;
  const radio3d = root?.querySelector<HTMLInputElement>("#vm3d") ?? null;

  let destroyed = false;
  let started = false;
  let disposeViewer: (() => void) | null = null;
  let io: IntersectionObserver | null = null;
  let startButton: HTMLButtonElement | null = null;

  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  const lite =
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    window.matchMedia("(max-width: 600px)").matches ||
    nav.connection?.saveData === true;

  const start = async () => {
    if (started || destroyed) return;
    started = true;
    startButton?.remove();
    stage.classList.add("is-loading");

    try {
      const w = window as unknown as { CESIUM_BASE_URL?: string };
      w.CESIUM_BASE_URL = w.CESIUM_BASE_URL || "/cesium";
      const Cesium = await import("cesium");
      if (destroyed) return;
      disposeViewer = build(Cesium, stage, radio2d, radio3d);
      stage.classList.add("is-live");
    } catch (error) {
      console.error("[HomeViewer] gagal memuat Cesium:", error);
      stage.querySelectorAll(".vlive,.vguard").forEach((node) => node.remove());
      started = false;
    } finally {
      stage.classList.remove("is-loading");
    }
  };

  if (lite) {
    startButton = document.createElement("button");
    startButton.type = "button";
    startButton.className = "vstart";
    startButton.textContent = "Aktifkan viewer interaktif";
    startButton.addEventListener("click", () => void start());
    stage.appendChild(startButton);
  } else {
    io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          io?.disconnect();
          void start();
        }
      },
      { rootMargin: "200px" }
    );
    io.observe(stage);
  }

  return () => {
    destroyed = true;
    io?.disconnect();
    startButton?.remove();
    disposeViewer?.();
    stage.classList.remove("is-live", "is-loading");
  };
}

function build(
  Cesium: CesiumModule,
  stage: HTMLElement,
  radio2d: HTMLInputElement | null,
  radio3d: HTMLInputElement | null
): () => void {
  const host = document.createElement("div");
  host.className = "vlive";
  stage.appendChild(host);

  const viewer = new Cesium.Viewer(host, {
    animation: false,
    timeline: false,
    baseLayerPicker: false,
    geocoder: false,
    homeButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    fullscreenButton: false,
    infoBox: false,
    selectionIndicator: false,
    baseLayer: false,
    sceneMode: Cesium.SceneMode.SCENE2D,
  });

  const { scene } = viewer;
  const camera = scene.camera;

  viewer.imageryLayers.addImageryProvider(
    new Cesium.UrlTemplateImageryProvider({
      url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      maximumLevel: 19,
      credit: "Esri, Maxar, Earthstar Geographics",
    })
  );
  scene.globe.enableLighting = false;
  scene.globe.baseColor = Cesium.Color.fromCssColorString("#0b2a47");
  scene.screenSpaceCameraController.minimumZoomDistance = 40;
  scene.screenSpaceCameraController.maximumZoomDistance = 30_000_000;
  scene.screenSpaceCameraController.enableInputs = false;

  /* ---------- Geometri contoh ---------- */
  const origin = Cesium.Cartesian3.fromDegrees(DEMO.lng, DEMO.lat, 0);
  const enu = Cesium.Transforms.eastNorthUpToFixedFrame(origin);
  const at = (x: number, y: number, z: number) =>
    Cesium.Matrix4.multiplyByPoint(enu, new Cesium.Cartesian3(x, y, z), new Cesium.Cartesian3());

  const gold = Cesium.Color.fromCssColorString("#ffc747");
  const cyan = Cesium.Color.fromCssColorString("#3cc8e8");
  const white = Cesium.Color.WHITE;
  const stone = Cesium.Color.fromCssColorString("#9fb3c2");

  const t0 = performance.now();
  viewer.entities.add({
    position: origin,
    point: {
      pixelSize: new Cesium.CallbackProperty(
        () => 9 + 4 * Math.sin((performance.now() - t0) / 350),
        false
      ),
      color: gold,
      outlineColor: gold.withAlpha(0.35),
      outlineWidth: new Cesium.CallbackProperty(
        () => 6 + 5 * Math.sin((performance.now() - t0) / 350 + 1.2),
        false
      ),
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
    label: {
      text: DEMO.name,
      font: "600 14px Roboto, sans-serif",
      fillColor: white,
      outlineColor: Cesium.Color.fromCssColorString("#061a30"),
      outlineWidth: 4,
      style: Cesium.LabelStyle.FILL_AND_OUTLINE,
      pixelOffset: new Cesium.Cartesian2(0, -24),
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
  });

  // Garis sumbu jembatan, terlihat di mode 2D dan 3D.
  viewer.entities.add({
    polyline: {
      positions: [at(-LENGTH / 2, 0, 0.5), at(LENGTH / 2, 0, 0.5)],
      width: 4,
      material: new Cesium.PolylineDashMaterialProperty({ color: gold, dashLength: 12 }),
    },
  });

  // Model jembatan kabel dari bentuk dasar: hanya tampil di mode 3D.
  const model: Entity[] = [];
  const addBox = (x: number, y: number, z: number, dx: number, dy: number, dz: number, color: CColor) => {
    const position = at(x, y, z);
    model.push(
      viewer.entities.add({
        show: false,
        position,
        orientation: Cesium.Transforms.headingPitchRollQuaternion(
          position,
          new Cesium.HeadingPitchRoll(0, 0, 0)
        ),
        box: { dimensions: new Cesium.Cartesian3(dx, dy, dz), material: color },
      })
    );
  };

  addBox(0, 0, DECK_Z, LENGTH, WIDTH, 1.2, gold.withAlpha(0.95));
  const pylonX = [-LENGTH * 0.22, LENGTH * 0.22];
  pylonX.forEach((px) => {
    addBox(px, 0, DECK_Z / 2, 2.4, WIDTH * 0.8, DECK_Z, stone);
    addBox(px, 0, DECK_Z + 11, 1.8, 1.8, 22, white);
    [-26, -19, -12, -6, 6, 12, 19, 26]
      .filter((d) => Math.abs(px + d) < LENGTH / 2 - 2)
      .forEach((d) => {
        [-1, 1].forEach((side) => {
          model.push(
            viewer.entities.add({
              show: false,
              polyline: {
                positions: [at(px, 0, DECK_Z + 21), at(px + d, side * (WIDTH / 2), DECK_Z + 0.6)],
                width: 1.6,
                material: cyan,
              },
            })
          );
        });
      });
  });
  const showModel = (visible: boolean) => model.forEach((entity) => (entity.show = visible));

  /* ---------- Kamera dan mode ---------- */
  const view2D = () =>
    camera.setView({
      destination: Cesium.Rectangle.fromDegrees(
        DEMO.lng - 0.013,
        DEMO.lat - 0.0085,
        DEMO.lng + 0.013,
        DEMO.lat + 0.0085
      ),
    });
  view2D();

  const target = at(0, 0, 10);
  const pitch = Cesium.Math.toRadians(-28);
  const range = 230;
  let heading = Cesium.Math.toRadians(25);
  let orbiting = false;

  const stopOrbit = () => {
    orbiting = false;
    camera.cancelFlight();
  };

  const onPreRender = () => {
    if (!orbiting) return;
    heading += 0.0035;
    camera.lookAt(target, new Cesium.HeadingPitchRange(heading, pitch, range));
  };
  scene.preRender.addEventListener(onPreRender);

  const go2D = () => {
    stopOrbit();
    camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
    showModel(false);
    const off = scene.morphComplete.addEventListener(() => {
      off();
      view2D();
    });
    scene.morphTo2D(1.0);
  };

  const go3D = () => {
    stopOrbit();
    showModel(true);
    const off = scene.morphComplete.addEventListener(() => {
      off();
      // Mulai dari bumi bulat, lalu terbang turun ke jembatan.
      camera.setView({ destination: Cesium.Cartesian3.fromDegrees(DEMO.lng, DEMO.lat, 11_000_000) });
      camera.flyToBoundingSphere(new Cesium.BoundingSphere(target, 45), {
        offset: new Cesium.HeadingPitchRange(heading, pitch, range),
        duration: 4,
        easingFunction: Cesium.EasingFunction.QUADRATIC_IN_OUT,
        complete: () => {
          orbiting = true;
        },
      });
    });
    scene.morphTo3D(1.2);
  };

  const onRadio = () => (radio3d?.checked ? go3D() : go2D());
  radio2d?.addEventListener("change", onRadio);
  radio3d?.addEventListener("change", onRadio);
  if (radio3d?.checked) go3D();

  /* ---------- Penjaga scroll ---------- */
  // Cesium menangkap roda mouse dan sentuhan. Overlay ini menjaga halaman tetap
  // bisa di-scroll sampai pengunjung sengaja mengeklik peta.
  const guard = document.createElement("button");
  guard.type = "button";
  guard.className = "vguard";
  guard.innerHTML = "<span>Klik untuk menggerakkan peta</span>";
  stage.appendChild(guard);

  const activate = () => {
    scene.screenSpaceCameraController.enableInputs = true;
    orbiting = false;
    guard.hidden = true;
  };
  const deactivate = () => {
    scene.screenSpaceCameraController.enableInputs = false;
    guard.hidden = false;
  };
  const onStageLeave = (event: PointerEvent) => {
    if (event.pointerType === "mouse") deactivate();
  };
  const onDocDown = (event: PointerEvent) => {
    if (!stage.contains(event.target as Node)) deactivate();
  };
  guard.addEventListener("click", activate);
  stage.addEventListener("pointerleave", onStageLeave);
  document.addEventListener("pointerdown", onDocDown);

  /* ---------- Hemat daya: berhenti render saat di luar layar ---------- */
  const visibility = new IntersectionObserver((entries) => {
    viewer.useDefaultRenderLoop = entries.some((entry) => entry.isIntersecting);
  });
  visibility.observe(stage);

  return () => {
    visibility.disconnect();
    document.removeEventListener("pointerdown", onDocDown);
    stage.removeEventListener("pointerleave", onStageLeave);
    radio2d?.removeEventListener("change", onRadio);
    radio3d?.removeEventListener("change", onRadio);
    scene.preRender.removeEventListener(onPreRender);
    guard.remove();
    if (!viewer.isDestroyed()) viewer.destroy();
    host.remove();
  };
}

export default function HomeViewer() {
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let observer: MutationObserver | undefined;
    let disposed = false;

    const find = () =>
      document.querySelector<HTMLElement>(".lintas-home-content .vstage");

    const stage = find();
    if (stage) {
      cleanup = mountViewer(stage);
    } else {
      // HomeContent menyuntikkan HTML setelah mount; tunggu sampai panel muncul.
      observer = new MutationObserver(() => {
        const found = find();
        if (found && !disposed) {
          observer?.disconnect();
          cleanup = mountViewer(found);
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }

    return () => {
      disposed = true;
      observer?.disconnect();
      cleanup?.();
    };
  }, []);

  return null;
}
