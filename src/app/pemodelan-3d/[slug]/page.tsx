"use client";

import Header from "@/components/Header";
import { bridges, getBridgeBySlug, getBridgeConditionLabel } from "@/data/bridges";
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
function getConditionBadgeStyle(value: number | null) {
  const palette: Record<number, { color: string; bg: string; border: string }> = {
    0: { color: "#6ee7b7", bg: "rgba(16, 185, 129, 0.2)", border: "rgba(52, 211, 153, 0.5)" },
    1: { color: "#fde68a", bg: "rgba(245, 158, 11, 0.2)", border: "rgba(251, 191, 36, 0.5)" },
    2: { color: "#fdba74", bg: "rgba(249, 115, 22, 0.22)", border: "rgba(251, 146, 60, 0.5)" },
    3: { color: "#fca5a5", bg: "rgba(239, 68, 68, 0.22)", border: "rgba(248, 113, 113, 0.55)" },
    4: { color: "#fecaca", bg: "rgba(220, 38, 38, 0.3)", border: "rgba(248, 113, 113, 0.65)" },
    5: { color: "#f5d0fe", bg: "rgba(162, 28, 175, 0.28)", border: "rgba(217, 70, 239, 0.55)" },
  };
  return (
    palette[value ?? -1] ?? {
      color: "#cbd5e1",
      bg: "rgba(148, 163, 184, 0.18)",
      border: "rgba(148, 163, 184, 0.4)",
    }
  );
}
function getTrendSummary(history: BridgeData["history"]) {
  const valid = [...history]
    .filter((item) => item.value !== null)
    .sort((a, b) => a.year - b.year);

  if (valid.length < 2) {
    return { label: "Data terbatas", tone: "neutral" as const, detail: "Minimal 2 tahun data untuk analisis tren." };
  }

  const first = valid[0];
  const last = valid[valid.length - 1];
  const diff = (last.value ?? 0) - (first.value ?? 0);

  if (diff > 0) {
    return {
      label: `Menurun (+${diff} skor)`,
      tone: "danger" as const,
      detail: `Memburuk dari ${first.value} (${first.year}) ke ${last.value} (${last.year}).`,
    };
  }
  if (diff < 0) {
    return {
      label: `Membaik (${diff} skor)`,
      tone: "good" as const,
      detail: `Membaik dari ${first.value} (${first.year}) ke ${last.value} (${last.year}).`,
    };
  }
  return {
    label: "Stabil",
    tone: "warn" as const,
    detail: `Tetap di skor ${last.value} sejak ${first.year} hingga ${last.year}.`,
  };
}

function getPriorityInfo(score: number | null) {
  if (score === null) return { label: "Perlu Survei", color: "#cbd5e1", bg: "rgba(148,163,184,0.18)" };
  if (score >= 4) return { label: "Prioritas Darurat", color: "#fecaca", bg: "rgba(220,38,38,0.32)" };
  if (score === 3) return { label: "Prioritas Tinggi", color: "#fca5a5", bg: "rgba(239,68,68,0.24)" };
  if (score === 2) return { label: "Prioritas Sedang", color: "#fdba74", bg: "rgba(249,115,22,0.22)" };
  if (score === 1) return { label: "Pemeliharaan Rutin", color: "#fde68a", bg: "rgba(245,158,11,0.2)" };
  return { label: "Kondisi Optimal", color: "#6ee7b7", bg: "rgba(16,185,129,0.2)" };
}

function computeBridgeAnalytics(bridge: BridgeData, allBridges: BridgeData[]) {
  const currentYear = new Date().getFullYear();
  const parsedYear = Number(bridge.identity.yearBuilt);
  const age = Number.isFinite(parsedYear) && parsedYear > 1800 ? currentYear - parsedYear : null;

  const allComponents = [
    ...bridge.components.superstructure,
    ...bridge.components.substructure,
  ];
  const scoredComponents = allComponents.filter((c) => c.value !== null);
  const severeComponents = scoredComponents.filter((c) => (c.value ?? 0) >= 3).length;
  const damagedComponents = scoredComponents.filter((c) => (c.value ?? 0) >= 2).length;
  const nonOperating = (bridge.identity.operationalStatus || "")
    .toLowerCase()
    .includes("tidak");

  const mainScore = bridge.currentCondition.score;
  const scorePoints = mainScore !== null ? (mainScore / 5) * 55 : 15;
  const agePoints = age !== null ? Math.min(20, (age / 80) * 20) : 6;
  const compPoints = Math.min(15, severeComponents * 5 + Math.max(0, damagedComponents - severeComponents) * 2);
  const statusPoints = nonOperating ? 10 : 0;
  const riskScore = Math.min(100, Math.round(scorePoints + agePoints + compPoints + statusPoints));

  const riskTier =
    riskScore >= 75
      ? { label: "Sangat Kritis", color: "#fecaca", stroke: "#f87171", bg: "rgba(220,38,38,0.26)" }
      : riskScore >= 55
        ? { label: "Risiko Tinggi", color: "#fdba74", stroke: "#fb923c", bg: "rgba(249,115,22,0.22)" }
        : riskScore >= 35
          ? { label: "Risiko Sedang", color: "#fde68a", stroke: "#fbbf24", bg: "rgba(245,158,11,0.2)" }
          : { label: "Risiko Rendah", color: "#6ee7b7", stroke: "#34d399", bg: "rgba(16,185,129,0.2)" };

  const cityScores = allBridges
    .map((b) => b.currentCondition.score)
    .filter((v): v is NonNullable<typeof v> => v !== null);
  const districtScores = allBridges
    .filter((b) => b.identity.district && b.identity.district === bridge.identity.district)
    .map((b) => b.currentCondition.score)
    .filter((v): v is NonNullable<typeof v> => v !== null);

  const cityAvg = cityScores.length
    ? cityScores.reduce<number>((s, v) => s + v, 0) / cityScores.length
    : null;
  const districtAvg = districtScores.length
    ? districtScores.reduce<number>((s, v) => s + v, 0) / districtScores.length
    : null;


  const worseOrEqualCount =
    mainScore !== null ? cityScores.filter((v) => v <= mainScore).length : 0;
  const percentileRisk =
    mainScore !== null && cityScores.length
      ? Math.round((worseOrEqualCount / cityScores.length) * 100)
      : null;
  const validHist = [...bridge.history]
    .filter(
      (item): item is { year: number; value: NonNullable<BridgeData["history"][number]["value"]> } =>
        item.value !== null,
    )
    .sort((a, b) => a.year - b.year);

  let velocityPerYear: number | null = null;
  if (validHist.length >= 2) {
    const first = validHist[0];
    const last = validHist[validHist.length - 1];
    const spanYears = Math.max(1, last.year - first.year);
    velocityPerYear = (last.value - first.value) / spanYears;
  }

  const supScored = bridge.components.superstructure.filter((c) => c.value !== null);
  const subScored = bridge.components.substructure.filter((c) => c.value !== null);
  const supAvg = supScored.length
    ? supScored.reduce((s, c) => s + (c.value ?? 0), 0) / supScored.length
    : null;
  const subAvg = subScored.length
    ? subScored.reduce((s, c) => s + (c.value ?? 0), 0) / subScored.length
    : null;

  const weakestComponent =
    scoredComponents.length > 0
      ? [...scoredComponents].sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0]
      : null;

  const healthPct = mainScore !== null ? Math.max(0, Math.round(100 - mainScore * 20)) : null;

  return {
    age,
    mainScore,
    riskScore,
    riskTier,
    scorePoints: Math.round(scorePoints),
    agePoints: Math.round(agePoints),
    compPoints: Math.round(compPoints),
    statusPoints,
    severeComponents,
    damagedComponents,
    totalScoredComponents: scoredComponents.length,
    cityAvg,
    districtAvg,
    percentileRisk,
    velocityPerYear,
    supAvg,
    subAvg,
    weakestComponent,
    healthPct,
    allComponents,
    cityCount: cityScores.length,
    districtCount: districtScores.length,
  };
}

function ComponentRadarChart({
  superstructure,
  substructure,
}: {
  superstructure: BridgeData["components"]["superstructure"];
  substructure: BridgeData["components"]["substructure"];
}) {
  const items = useMemo(() => {
    const combined = [
      ...superstructure.map((c) => ({ ...c, group: "Atas" })),
      ...substructure.map((c) => ({ ...c, group: "Bawah" })),
    ];
    return combined.slice(0, 10);
  }, [superstructure, substructure]);

  const size = 340;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 104;
  const maxVal = 5;

  if (items.length < 3) {
    return (
      <div className="empty-text">
        Minimal 3 komponen struktur diperlukan untuk menampilkan radar risiko.
      </div>
    );
  }

  const angleFor = (idx: number) => (Math.PI * 2 * idx) / items.length - Math.PI / 2;
  const pointAt = (idx: number, val: number) => {
    const r = (Math.max(0, Math.min(maxVal, val)) / maxVal) * radius;
    const a = angleFor(idx);
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as const;
  };

  const polygonPoints = (level: number) =>
    items.map((_, i) => pointAt(i, level).join(",")).join(" ");

  const dataPoints = items
    .map((item, i) => pointAt(i, item.value ?? 0).join(","))
    .join(" ");

  const shortLabel = (name: string) =>
    name.length > 15 ? `${name.slice(0, 14).trim()}…` : name;

  return (
    <div className="radar-wrap">
      <svg
        viewBox={`0 0 ${size} ${size}`}
        className="radar-svg"
        role="img"
        aria-label="Radar profil kerusakan komponen struktur"
      >
        {[1, 2, 3, 4, 5].map((lvl) => (
          <polygon
            key={lvl}
            points={polygonPoints(lvl)}
            fill={lvl === 5 ? "rgba(11, 35, 62, 0.55)" : "none"}
            stroke={lvl === 4 ? "rgba(248, 113, 113, 0.32)" : "rgba(160, 212, 245, 0.2)"}
            strokeWidth={lvl === 5 ? "1.2" : "1"}
            strokeDasharray={lvl < 5 ? "3 3" : undefined}
          />
        ))}

        {items.map((item, i) => {
          const [ex, ey] = pointAt(i, maxVal);
          const [lx, ly] = pointAt(i, maxVal + 1.05);
          const anchor =
            Math.abs(lx - cx) < 18 ? "middle" : lx > cx ? "start" : "end";
          return (
            <g key={`${item.name}-${i}`}>
              <line
                x1={cx}
                y1={cy}
                x2={ex}
                y2={ey}
                stroke="rgba(160, 212, 245, 0.18)"
                strokeWidth="1"
              />
              <text
                x={lx}
                y={ly + 4}
                textAnchor={anchor}
                fill="#d8eaf8"
                fontSize="10.5"
                fontWeight="700"
              >
                {shortLabel(item.name)}
              </text>
            </g>
          );
        })}

        <polygon
          points={dataPoints}
          fill="rgba(95, 208, 255, 0.26)"
          stroke="#5fd0ff"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {items.map((item, i) => {
          const [px, py] = pointAt(i, item.value ?? 0);
          const color = getConditionColor(item.value);
          return (
            <circle
              key={`pt-${item.name}-${i}`}
              cx={px}
              cy={py}
              r="5.5"
              fill={color}
              stroke="#ffffff"
              strokeWidth="2"
            >
              <title>{`${item.name} (${item.group}): ${item.value === null ? "Belum dinilai" : `Skor ${item.value} — ${getBridgeConditionLabel(item.value)}`}`}</title>
            </circle>
          );
        })}
      </svg>
    </div>
  );
}

function buildSmartBrief(
  bridge: BridgeData,
  analytics: ReturnType<typeof computeBridgeAnalytics>,
) {
  const findings: Array<{ icon: string; tone: "danger" | "warn" | "info" | "good"; text: string }> = [];
  const nonOperating = (bridge.identity.operationalStatus || "")
    .toLowerCase()
    .includes("tidak");

  if (nonOperating) {
    findings.push({
      icon: "bi-octagon-fill",
      tone: "danger",
      text: `${bridge.name} saat ini berstatus Tidak Beroperasi — prioritaskan asesmen struktur menyeluruh dan rekayasa lalu lintas sementara.`,
    });
  }

  if (analytics.mainScore !== null && analytics.cityAvg !== null) {
    const diff = analytics.mainScore - analytics.cityAvg;
    if (diff >= 1) {
      findings.push({
        icon: "bi-exclamation-diamond-fill",
        tone: "danger",
        text: `Skor kerusakan (${analytics.mainScore.toFixed(1)}) berada ${diff.toFixed(2)} poin lebih berat dibanding rata-rata direktori 3D (${analytics.cityAvg.toFixed(2)}).`,
      });
    } else if (diff <= -0.5) {
      findings.push({
        icon: "bi-shield-check",
        tone: "good",
        text: `Kondisi utama lebih baik ${Math.abs(diff).toFixed(2)} poin dibanding rata-rata direktori 3D (${analytics.cityAvg.toFixed(2)}).`,
      });
    } else {
      findings.push({
        icon: "bi-activity",
        tone: "info",
        text: `Skor kondisi (${analytics.mainScore.toFixed(1)}) berada di sekitar rata-rata direktori 3D (${analytics.cityAvg.toFixed(2)}).`,
      });
    }
  }

    if (analytics.weakestComponent && analytics.weakestComponent.value !== null) {
    const w = analytics.weakestComponent;
    const wValue = w.value;
    if (wValue !== null) {
      findings.push({
        icon: "bi-wrench-adjustable-circle",
        tone: wValue >= 3 ? "danger" : wValue >= 2 ? "warn" : "info",
        text: `Titik paling rentan ada pada komponen ${w.name} (skor ${wValue} — ${getBridgeConditionLabel(wValue)}).`,
      });
    }
  }


  if (analytics.velocityPerYear !== null) {
    if (analytics.velocityPerYear > 0.15) {
      findings.push({
        icon: "bi-graph-down-arrow",
        tone: "danger",
        text: `Laju penurunan cukup cepat (+${analytics.velocityPerYear.toFixed(2)} skor/tahun). Tanpa intervensi, kondisi berisiko memburuk dalam 2 tahun ke depan.`,
      });
    } else if (analytics.velocityPerYear < 0) {
      findings.push({
        icon: "bi-graph-up-arrow",
        tone: "good",
        text: `Tren membaik sebesar ${analytics.velocityPerYear.toFixed(2)} skor/tahun berdasarkan riwayat pemantauan.`,
      });
    } else {
      findings.push({
        icon: "bi-dash-circle",
        tone: "warn",
        text: `Kondisi relatif stabil (${analytics.velocityPerYear.toFixed(2)} skor/tahun), namun pemantauan rutin tetap disarankan.`,
      });
    }
  }

  if (analytics.age !== null && analytics.age >= 40) {
    findings.push({
      icon: "bi-hourglass-split",
      tone: "warn",
      text: `Usia layanan sudah mencapai ${analytics.age} tahun (dibangun ${bridge.identity.yearBuilt}) — direkomendasikan inspeksi berkala lebih ketat.`,
    });
  }
  const checks = [
    { label: "Model 3D", ok: Boolean(bridge.model.mainAssetId) },
    { label: "Foto Lapangan", ok: bridge.photos.length > 0 },
    { label: "Dokumen Teknis", ok: bridge.documents.length > 0 },
    { label: "Street View", ok: Boolean(bridge.streetView?.embedUrl) },
    { label: "Riwayat ≥3 thn", ok: bridge.history.filter((h) => h.value !== null).length >= 3 },
    { label: "Tahun Bangun", ok: Boolean(bridge.identity.yearBuilt) },
  ];
  const completenessPct = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
  const currentYear = new Date().getFullYear();
  const baseScore = analytics.mainScore ?? 0;
  const historyPointsCount = bridge.history.filter((h) => h.value !== null).length;

  const baseHistRate = analytics.velocityPerYear !== null ? Math.max(0, analytics.velocityPerYear) : 0;
  const ageFactor =
    analytics.age === null
      ? 0.02
      : analytics.age >= 60
        ? 0.08
        : analytics.age >= 40
          ? 0.05
          : analytics.age >= 25
            ? 0.03
            : 0.01;

  const constructionLower = (bridge.currentCondition.construction || "").toLowerCase();
  const materialFactor = constructionLower.includes("prategang")
    ? 0.01
    : constructionLower.includes("beton") || constructionLower.includes("plat")
      ? 0.02
      : constructionLower.includes("baja") || constructionLower.includes("rangka")
        ? 0.03
        : 0.02;

  const compFactor =
    analytics.severeComponents >= 2
      ? 0.06
      : analytics.severeComponents === 1
        ? 0.04
        : analytics.damagedComponents >= 2
          ? 0.02
          : 0;

  const annualRate = Number((baseHistRate + ageFactor + materialFactor + compFactor).toFixed(3));
  const maintainedRate = Number((annualRate * 0.35).toFixed(3));

  const proj2 = Math.min(5, Number((baseScore + annualRate * 2).toFixed(1)));
  const proj4 = Math.min(5, Number((baseScore + annualRate * 4).toFixed(1)));
  const proj2Maint = Math.min(5, Number(Math.max(0, baseScore + maintainedRate * 2 - 0.15).toFixed(1)));
  const proj4Maint = Math.min(5, Number(Math.max(0, baseScore + maintainedRate * 4 - 0.25).toFixed(1)));

  const confidence =
    historyPointsCount >= 5
      ? { label: "Tinggi", tone: "good" as const, note: `${historyPointsCount} titik tahun riwayat tersedia.` }
      : historyPointsCount >= 3
        ? { label: "Sedang", tone: "warn" as const, note: `${historyPointsCount} titik tahun riwayat tersedia.` }
        : { label: "Indikatif", tone: "danger" as const, note: `Baru ${historyPointsCount} titik tahun riwayat.` };

  const plainText = [
    `RINGKASAN EKSEKUTIF LINTAS — ${bridge.name}`,
    `Lokasi: ${bridge.identity.roadName || "-"}, ${bridge.identity.district}, ${bridge.identity.city}`,
    `Skor Kondisi: ${analytics.mainScore ?? "-"} / 5 (${bridge.currentCondition.condition || "-"}) | Indeks Kerentanan: ${analytics.riskScore}/100 (${analytics.riskTier.label})`,
    `Proyeksi Multi-Faktor (${confidence.label}): +2 thn ${proj2.toFixed(1)} | +4 thn ${proj4.toFixed(1)} (Tanpa Intervensi) vs +2 thn ${proj2Maint.toFixed(1)} | +4 thn ${proj4Maint.toFixed(1)} (Dengan Pemeliharaan)`,
    `Kelengkapan Arsip Digital: ${completenessPct}%`,
    "",
    ...findings.map((f) => `- ${f.text}`),
  ].join("\n");

  return {
    findings: findings.slice(0, 4),
    checks,
    completenessPct,
    currentYear,
    proj2,
    proj4,
    proj2Maint,
    proj4Maint,
    annualRate,
    baseHistRate,
    ageFactor,
    materialFactor,
    compFactor,
    confidence,
    historyPointsCount,
    plainText,
  };
}

function IntegrityArcGauge({
  healthPct,
  riskScore,
  stroke,
}: {
  healthPct: number | null;
  riskScore: number;
  stroke: string;
}) {
  const pct = healthPct ?? Math.max(0, 100 - riskScore);
  const r = 52;
  const circ = 2 * Math.PI * r;
  const dash = (Math.max(0, Math.min(100, pct)) / 100) * circ;

  return (
    <div className="arc-gauge">
      <svg viewBox="0 0 130 130" className="arc-gauge-svg" role="img" aria-label={`Skor kesehatan ${pct}%`}>
        <circle cx="65" cy="65" r={r} fill="none" stroke="rgba(160,212,245,0.16)" strokeWidth="11" />
        <circle
          cx="65"
          cy="65"
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circ}`}
          transform="rotate(-90 65 65)"
        />
        <text x="65" y="61" textAnchor="middle" fill="#ffffff" fontSize="26" fontWeight="800">
          {pct}%
        </text>
        <text x="65" y="81" textAnchor="middle" fill="#b6cde0" fontSize="10.5" fontWeight="700">
          KESEHATAN
        </text>
      </svg>
    </div>
  );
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

        const token = getCesiumToken("account");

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
      if (bridge.model.imageryAssetId) {
        try {
          const imagery =
            await CesiumRuntime.IonImageryProvider.fromAssetId(
              bridge.model.imageryAssetId,
            );

          if (cancelled) return;

          localViewer.imageryLayers.addImageryProvider(imagery);

        } catch (err) {
          console.warn(
            "Imagery overlay tidak berhasil dimuat:",
            err
          );
        }
      }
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
        if (bridge.model.additionalAssetIds?.length) {
          for (const assetId of bridge.model.additionalAssetIds) {
            try {
              const additionalTileset =
                await CesiumRuntime.Cesium3DTileset.fromIonAssetId(
                  assetId,
                );

              if (cancelled) return;

              localViewer.scene.primitives.add(additionalTileset);

              console.info(
                `Additional asset ${assetId} berhasil dimuat`,
              );
            } catch (err) {
              console.error(
                `Additional asset ${assetId} gagal dimuat:`,
                err,
              );
            }
          }
        }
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

  useEffect(() => {
    if (tilesetsRef.current.area) {
      tilesetsRef.current.area.show = layers.area;
    }

    if (tilesetsRef.current.river) {
      tilesetsRef.current.river.show = layers.river;
    }
  }, [layers, loading]);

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

  useEffect(() => {
    const main = mainTilesetRef.current;
    const CesiumRuntime = cesiumModuleRef.current;

    if (!main || !CesiumRuntime || main.isDestroyed()) return;

    if (!clipping) {
      if (main.clippingPlanes) {
        main.clippingPlanes.enabled = false;
      }
      return;
    }

    // Normal lokal berdasarkan frame ENU di pusat bounding sphere model
    const normal =
      clipAxis === "x"
        ? new CesiumRuntime.Cartesian3(1, 0, 0)
        : clipAxis === "y"
          ? new CesiumRuntime.Cartesian3(0, 1, 0)
          : new CesiumRuntime.Cartesian3(
              0,
              0,
              clipDirection === "top-down" ? -1 : 1,
            );

    // Samakan arti posisi bidang: top-down (z <= pos), bottom-up (z >= pos)
    const distance =
      clipAxis === "z" && clipDirection === "bottom-up"
        ? -clipPosition
        : clipPosition;

    // Hitung transform ENU relatif terhadap root transform tileset
    const enuFrame = CesiumRuntime.Transforms.eastNorthUpToFixedFrame(
      main.boundingSphere.center,
    );
    const invRoot = CesiumRuntime.Matrix4.inverse(
      main.root?.transform ?? CesiumRuntime.Matrix4.IDENTITY,
      new CesiumRuntime.Matrix4(),
    );
    const localModelMatrix = CesiumRuntime.Matrix4.multiply(
      invRoot,
      enuFrame,
      new CesiumRuntime.Matrix4(),
    );

    if (main.clippingPlanes && !main.clippingPlanes.isDestroyed()) {
      main.clippingPlanes.enabled = true;
      main.clippingPlanes.modelMatrix = localModelMatrix;
      if (main.clippingPlanes.length > 0) {
        const plane = main.clippingPlanes.get(0);
        plane.normal = normal;
        plane.distance = distance;
      } else {
        main.clippingPlanes.add(new CesiumRuntime.ClippingPlane(normal, distance));
      }
    } else {
      main.clippingPlanes = new CesiumRuntime.ClippingPlaneCollection({
        modelMatrix: localModelMatrix,
        planes: [new CesiumRuntime.ClippingPlane(normal, distance)],
        edgeWidth: 1.5,
        edgeColor: CesiumRuntime.Color.CYAN,
        enabled: true,
      });
    }
  }, [clipping, clipAxis, clipPosition, clipDirection, loading]);


  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    const bloomStage = viewer.scene.postProcessStages.bloom;
    if (bloomStage) {
      bloomStage.enabled = bloom;
    }
  }, [bloom, loading]);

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


    return (
    <div className="viewer-shell" data-panel-open={Boolean(activePanel)}>
      <div className="cesium-map" ref={containerRef} />
      <nav className="cesium-tool-rail" aria-label="Kontrol peta">
        {[
          { id: "layers", icon: "layers", label: "Manajer Lapisan" },
          { id: "visual", icon: "contrast", label: "Pengaturan Visual" },
          { id: "measurement", icon: "ruler", label: "Pengukuran" },
          { id: "camera", icon: "target", label: "Kamera & Navigasi" },
          { id: "environment", icon: "sun", label: "Lingkungan" },
          { id: "advanced", icon: "settings", label: "Alat Lanjutan" },
        ].map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={`${activePanel === item.id ? "active" : ""} ${index === 3 ? "rail-break" : ""}`}
            aria-label={item.label}
            aria-pressed={activePanel === item.id}
            title={activePanel ? undefined : item.label}
            onClick={() =>
              setActivePanel((current) => (current === item.id ? null : (item.id as typeof current)))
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
                layers: "Manajer Lapisan",
                visual: "Pengaturan Visual",
                measurement: "Pengukuran",
                camera: "Kamera & Navigasi",
                environment: "Lingkungan",
                advanced: "Alat Lanjutan",
              }[activePanel ?? "layers"]}
            </strong>
          </div>
          <div className="cesium-panel-actions">
            <button
              type="button"
              className="cesium-panel-fullscreen"
              onClick={toggleFullscreen}
              aria-label={fullscreen ? "Keluar layar penuh" : "Layar penuh"}
              title={fullscreen ? "Keluar layar penuh" : "Layar penuh"}
            >
              <i className={`bi ${fullscreen ? "bi-fullscreen-exit" : "bi-arrows-fullscreen"}`} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="cesium-panel-close"
              onClick={() => setActivePanel(null)}
              aria-label="Tutup panel"
            >
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          </div>
        </div>

        {activePanel === "visual" && (
          <>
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
            <div className="cesium-control-group">
              <div className="cesium-control-title">
                <h4><i className="bi bi-scissors" aria-hidden="true" /> Pemotongan Model</h4>
                <label className="cesium-switch">
                  <input
                    type="checkbox"
                    checked={clipping}
                    onChange={(e) => setClipping(e.target.checked)}
                  />
                  <span />
                </label>
              </div>

              <span className="cs-sub-label">Orientasi Potongan</span>
              <div className="cs-segmented">
                <button
                  type="button"
                  className={clipAxis !== "z" ? "is-active" : ""}
                  onClick={() => {
                    if (clipAxis === "z") setClipAxis("x");
                  }}
                >
                  <i className="bi bi-layout-split" aria-hidden="true" /> Vertikal
                </button>
                <button
                  type="button"
                  className={clipAxis === "z" ? "is-active" : ""}
                  onClick={() => setClipAxis("z")}
                >
                  <i className="bi bi-layers-half" aria-hidden="true" /> Horizontal
                </button>
              </div>

              {clipAxis !== "z" ? (
                <>
                  <span className="cs-sub-label">Arah Sumbu Vertikal</span>
                  <div className="cs-segmented">
                    <button
                      type="button"
                      className={clipAxis === "x" ? "is-active" : ""}
                      onClick={() => setClipAxis("x")}
                    >
                      Sumbu X
                    </button>
                    <button
                      type="button"
                      className={clipAxis === "y" ? "is-active" : ""}
                      onClick={() => setClipAxis("y")}
                    >
                      Sumbu Y
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <span className="cs-sub-label">Arah Potongan Horizontal</span>
                  <div className="cs-segmented">
                    <button
                      type="button"
                      className={clipDirection === "top-down" ? "is-active" : ""}
                      onClick={() => setClipDirection("top-down")}
                    >
                      <i className="bi bi-arrow-down-short" aria-hidden="true" /> Atas ke Bawah
                    </button>
                    <button
                      type="button"
                      className={clipDirection === "bottom-up" ? "is-active" : ""}
                      onClick={() => setClipDirection("bottom-up")}
                    >
                      <i className="bi bi-arrow-up-short" aria-hidden="true" /> Bawah ke Atas
                    </button>
                  </div>
                </>
              )}

              <div className="cs-range-head">
                <span>Posisi Bidang</span>
                <strong>{clipPosition} m</strong>
              </div>
              <input
                className="cesium-range"
                type="range"
                min="-100"
                max="100"
                value={clipPosition}
                onChange={(e) => setClipPosition(Number(e.target.value))}
              />
              <button
                type="button"
                className="cs-ghost-btn"
                onClick={() => setClipPosition(0)}
              >
                <i className="bi bi-arrow-counterclockwise" aria-hidden="true" /> Pusatkan Potongan (0 m)
              </button>
            </div>

            <div className="cesium-control-group">
              <h4><i className="bi bi-arrow-repeat" aria-hidden="true" /> Atur Ulang Tampilan</h4>
              <button className="cesium-full-button cesium-reset-button" onClick={resetSceneSettings} type="button">
                <i className="bi bi-arrow-counterclockwise" aria-hidden="true" /> Pulihkan Pengaturan Awal
              </button>
            </div>
          </>
        )}


        {activePanel === "visual" && (
          <>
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
          </>
        )}

        {activePanel === "layers" && (
          <>
        <div className="cesium-control-group cesium-layer-list">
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

      {loading && (
        <div className="viewer-loading">
          <div className="loading-spinner" />
          <strong>Memuat Visualisasi 3D</strong>
          <span>
            Menyiapkan terrain dan model 3D jembatan...
          </span>
        </div>
      )}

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

  const validPoints = history
    .map((item, idx) => ({ year: item.year, value: item.value, idx }))
    .filter(
      (item): item is { year: number; value: NonNullable<BridgeData["history"][number]["value"]>; idx: number } =>
        item.value !== null,
    );

  const width = 760;
  const height = 220;
  const padX = 48;
  const padY = 26;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const getX = (idx: number) =>
    history.length <= 1 ? width / 2 : padX + (idx / (history.length - 1)) * innerW;
  const getY = (val: number) => padY + (1 - val / 5) * innerH;

  const linePath = validPoints
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${getX(pt.idx).toFixed(1)} ${getY(pt.value).toFixed(1)}`)
    .join(" ");

  const areaPath =
    validPoints.length >= 2
      ? `${linePath} L ${getX(validPoints[validPoints.length - 1].idx).toFixed(1)} ${(height - padY).toFixed(1)} L ${getX(validPoints[0].idx).toFixed(1)} ${(height - padY).toFixed(1)} Z`
      : "";

  return (
    <div className="history-chart-svg-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="history-trend-svg" role="img" aria-label="Grafik tren kondisi jembatan">
        <defs>
          <linearGradient id="lintasTrendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5fd0ff" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#5fd0ff" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 1, 2, 3, 4, 5].map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="rgba(160,212,245,0.16)" strokeDasharray="4 4" />
              <text x={padX - 12} y={y + 4} textAnchor="end" fill="#b6cde0" fontSize="11">
                {tick}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#lintasTrendFill)" />}
        {linePath && <path d={linePath} fill="none" stroke="#5fd0ff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}

        {history.map((item, idx) => {
          const x = getX(idx);
          return (
            <g key={item.year}>
              <text x={x} y={height - 6} textAnchor="middle" fill="#e2eef7" fontSize="12" fontWeight="700">
                {item.year}
              </text>
              {item.value !== null ? (
                <>
                  <circle
                    cx={x}
                    cy={getY(item.value)}
                    r="7"
                    fill={getConditionColor(item.value)}
                    stroke="#ffffff"
                    strokeWidth="2.5"
                  >
                    <title>{`${item.year}: Skor ${item.value} (${getBridgeConditionLabel(item.value)})`}</title>
                  </circle>
                  <text
                    x={x}
                    y={getY(item.value) - 13}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="11"
                    fontWeight="800"
                  >
                    {item.value}
                  </text>
                </>
              ) : (
                <text x={x} y={height / 2} textAnchor="middle" fill="#89a5bc" fontSize="12">
                  —
                </text>
              )}
            </g>
          );
        })}
      </svg>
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
type ArchiveCategory = "ded" | "peta" | "revit" | "skp";

function getArchiveCategory(doc: BridgeData["documents"][number]): ArchiveCategory {
  const t = doc.type.toLowerCase();
  const title = doc.title.toLowerCase();

  if (t === "skp" || title.includes("sketchup")) return "skp";
  if (t === "rvt" || title.includes("revit")) return "revit";
  if (title.includes("peta") || title.includes("topografi") || title.includes("situasi")) {
    return "peta";
  }
  return "ded";
}

const ARCHIVE_META: Record<
  ArchiveCategory,
  { label: string; badge: string; icon: string; subtitle: string; downloadable: boolean }
> = {
  ded: {
    label: "DED & Data",
    badge: "DED",
    icon: "bi-file-earmark-text",
    subtitle: "Dokumen DED / Data Teknis",
    downloadable: false,
  },
  peta: {
    label: "Peta",
    badge: "PETA",
    icon: "bi-map",
    subtitle: "Peta Topografi / Kontur",
    downloadable: false,
  },
  revit: {
    label: "Revit",
    badge: "RVT",
    icon: "bi-buildings",
    subtitle: "Model 3D Revit (.RVT) · Klik untuk unduh",
    downloadable: true,
  },
  skp: {
    label: "SketchUp",
    badge: "SKP",
    icon: "bi-box",
    subtitle: "Model 3D SketchUp (.SKP) · Klik untuk unduh",
    downloadable: true,
  },
};

export default function BridgeDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();

  const slug = Array.isArray(params.slug) ? params.slug[0] : params.slug;
  const bridge = getBridgeBySlug(slug);
  const latest = bridge ? getLatestHistory(bridge) : undefined;

  const [copiedCoord, setCopiedCoord] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);

  const [showMethod, setShowMethod] = useState(false);
  const [componentFilter, setComponentFilter] = useState<"all" | "issue" | "good">("all");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxIndex(null);
      if (!bridge?.photos.length) return;
      if (e.key === "ArrowRight") setLightboxIndex((i) => ((i ?? 0) + 1) % bridge.photos.length);
      if (e.key === "ArrowLeft") setLightboxIndex((i) => ((i ?? 0) - 1 + bridge.photos.length) % bridge.photos.length);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex, bridge]);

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
  const archiveCounts = bridge.documents.reduce(
    (acc, doc) => {
      acc[getArchiveCategory(doc)] += 1;
      return acc;
    },
    { ded: 0, peta: 0, revit: 0, skp: 0 } as Record<ArchiveCategory, number>,
  );
  const [archiveFilter, setArchiveFilter] = useState<"all" | ArchiveCategory>("all");
  const filteredDocuments = bridge.documents.filter((doc) =>
    archiveFilter === "all" ? true : getArchiveCategory(doc) === archiveFilter,
  );
  const [activeSection, setActiveSection] = useState<string>("top");
  const [showBackTop, setShowBackTop] = useState(false);

  useEffect(() => {
    const ids = ["sec-3d", "sec-analisis", "sec-profil", "sec-riwayat", "sec-komponen", "sec-foto", "sec-arsip"];
    const onScroll = () => {
      setShowBackTop(window.scrollY > 380);
      let current = "top";
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 180) {
          current = id;
        }
      }
      setActiveSection(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollToTopClean = () => {
    window.history.replaceState(null, "", window.location.pathname);
    window.scrollTo({ top: 0, behavior: "smooth" });
    setActiveSection("top");
  };

  const badgeStyle = getConditionBadgeStyle(bridge.currentCondition.score);
  const mapsUrl = `https://www.google.com/maps?q=${bridge.identity.latitude},${bridge.identity.longitude}`;
  const currentYear = new Date().getFullYear();
  const parsedYear = Number(bridge.identity.yearBuilt);
  const bridgeAge = Number.isFinite(parsedYear) && parsedYear > 1800 ? currentYear - parsedYear : null;
  const trend = getTrendSummary(bridge.history);
  const priority = getPriorityInfo(bridge.currentCondition.score);
  const analytics = computeBridgeAnalytics(bridge, bridges);
  const smartBrief = buildSmartBrief(bridge, analytics);

  const currentIdx = bridges.findIndex((b) => b.slug === bridge.slug);
  const prevBridge = currentIdx > 0 ? bridges[currentIdx - 1] : null;
  const nextBridge = currentIdx >= 0 && currentIdx < bridges.length - 1 ? bridges[currentIdx + 1] : null;

  const handleCopyBrief = async () => {
    try {
      await navigator.clipboard.writeText(smartBrief.plainText);
      setCopiedBrief(true);
      setTimeout(() => setCopiedBrief(false), 1800);
    } catch {
      setCopiedBrief(false);
    }
  };

  const filterComponents = (items: BridgeData["components"]["superstructure"]) => {
    if (componentFilter === "all") return items;
    if (componentFilter === "good") return items.filter((item) => item.value === 0);
    return items.filter((item) => item.value !== null && item.value >= 1);
  };

  const handleCopyCoordinates = async () => {
    try {
      await navigator.clipboard.writeText(`${bridge.identity.latitude}, ${bridge.identity.longitude}`);
      setCopiedCoord(true);
      setTimeout(() => setCopiedCoord(false), 1800);
    } catch {
      setCopiedCoord(false);
    }
  };

  return (
    <>
      <Header />

      <main className="bridge-detail-page">
        <div className="bridge-container">
          <div className="bridge-top-actions">
            <div className="switcher-group">
              <button
                type="button"
                className="action-chip"
                onClick={() => router.push("/pemodelan-3d")}
              >
                <i className="bi bi-arrow-left" aria-hidden="true" />
                Galeri 3D
              </button>

              <div className="bridge-switcher" aria-label="Pindah cepat jembatan 3D">
                <button
                  type="button"
                  disabled={!prevBridge}
                  onClick={() => prevBridge && router.push(`/pemodelan-3d/${prevBridge.slug}`)}
                  title={prevBridge ? `Sebelumnya: ${prevBridge.name}` : "Jembatan pertama"}
                  aria-label="Jembatan sebelumnya"
                >
                  <i className="bi bi-chevron-left" aria-hidden="true" />
                </button>
                <select
                  value={bridge.slug}
                  onChange={(e) => router.push(`/pemodelan-3d/${e.target.value}`)}
                  aria-label="Pilih jembatan"
                >
                  {bridges.map((b) => (
                    <option key={b.slug} value={b.slug}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!nextBridge}
                  onClick={() => nextBridge && router.push(`/pemodelan-3d/${nextBridge.slug}`)}
                  title={nextBridge ? `Berikutnya: ${nextBridge.name}` : "Jembatan terakhir"}
                  aria-label="Jembatan berikutnya"
                >
                  <i className="bi bi-chevron-right" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="action-chip-group">
              <button
                type="button"
                className="action-chip"
                onClick={() => router.push("/persebaran")}
              >
                <i className="bi bi-map" aria-hidden="true" />
                Peta 2D
                <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
              </button>
              <a
                className="action-chip action-chip-gold"
                href={mapsUrl}
                target="_blank"
                rel="noreferrer"
              >
                <i className="bi bi-geo-alt" aria-hidden="true" />
                Google Maps
                <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
              </a>
              <button type="button" className="action-chip" onClick={handleCopyCoordinates}>
  <i className={`bi ${copiedCoord ? "bi-check2" : "bi-clipboard"}`} aria-hidden="true" />
  {copiedCoord ? "Koordinat Tersalin" : "Salin Koordinat"}
</button>
<button type="button" className="action-chip" onClick={() => window.print()}>
  <i className="bi bi-printer" aria-hidden="true" />
  Cetak PDF
</button>

            </div>
          </div>

          <section className="bridge-heading">
            <div>
              <div className="eyebrow">
                VISUALISASI 3D INFRASTRUKTUR JEMBATAN &amp; AREA SEKITAR
              </div>

              <h1>{bridge.name}</h1>

              <p>
                <i className="bi bi-geo-alt-fill" aria-hidden="true" />{" "}
                {bridge.identity.roadName || "Ruas jalan belum tersedia"}
                {" · "}
                {bridge.identity.district}, {bridge.identity.city}
              </p>
            </div>

            <div
              className="condition-pill"
              style={{
                backgroundColor: badgeStyle.bg,
                color: badgeStyle.color,
                borderColor: badgeStyle.border,
              }}
            >
              <span
                className="condition-dot"
                style={{ backgroundColor: badgeStyle.color }}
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

            <div className="kpi-card kpi-card-highlight">
              <span className="kpi-label">
                KONDISI TERBARU {latest?.year ?? "—"}
              </span>
              <strong style={{ color: badgeStyle.color }}>
                {latest ? getBridgeConditionLabel(latest.value) : "Belum tersedia"}
              </strong>
            </div>
          </section>

          <div className="insight-strip insight-strip-4">
            <div className="insight-item insight-risk-card">
              <span className="insight-kicker">INDEKS KERENTANAN</span>
              <div className="risk-inline">
                <strong className="risk-big" style={{ color: analytics.riskTier.color }}>
                  {analytics.riskScore}
                  <span className="risk-max">/100</span>
                </strong>
                <span
                  className="insight-pill"
                  style={{ color: analytics.riskTier.color, background: analytics.riskTier.bg }}
                >
                  {analytics.riskTier.label}
                </span>
              </div>
              <div className="risk-bar-track">
                <div
                  className="risk-bar-fill"
                  style={{
                    width: `${analytics.riskScore}%`,
                    background: analytics.riskTier.stroke,
                  }}
                />
              </div>
            </div>

            <div className="insight-item">
              <span className="insight-kicker">PRIORITAS PENANGANAN</span>
              <span className="insight-pill" style={{ color: priority.color, background: priority.bg }}>
                {priority.label}
              </span>
              <small>
                {analytics.severeComponents > 0
                  ? `${analytics.severeComponents} komponen rusak berat/kritis`
                  : `${analytics.damagedComponents} komponen perlu perhatian`}
              </small>
            </div>

            <div className="insight-item">
              <span className="insight-kicker">USIA KONSTRUKSI</span>
              <strong>{bridgeAge !== null ? `${bridgeAge} tahun` : "Belum tercatat"}</strong>
              <small>
                {bridge.identity.yearBuilt ? `Dibangun tahun ${bridge.identity.yearBuilt}` : "Tahun belum tersedia"}
              </small>
            </div>

            <div className="insight-item">
              <span className="insight-kicker">LAJU TREN 2020–2024</span>
              <strong className={`trend-${trend.tone}`}>{trend.label}</strong>
              <small>
                {analytics.velocityPerYear !== null
                  ? `${analytics.velocityPerYear > 0 ? "+" : ""}${analytics.velocityPerYear.toFixed(2)} skor/tahun`
                  : trend.detail}
              </small>
            </div>
          </div>

          <nav className="quick-jump-bar quick-jump-sticky" aria-label="Navigasi cepat bagian">
            <button
              type="button"
              className={activeSection === "top" ? "active" : ""}
              onClick={scrollToTopClean}
            >
              <i className="bi bi-arrow-up-circle" /> Ringkasan Atas
            </button>
            <a href="#sec-3d" className={activeSection === "sec-3d" ? "active" : ""}>
              <i className="bi bi-badge-3d" /> Visualisasi 3D
            </a>
            <a href="#sec-analisis" className={activeSection === "sec-analisis" ? "active" : ""}>
              <i className="bi bi-radar" /> Analisis Risiko
            </a>
            <a href="#sec-profil" className={activeSection === "sec-profil" ? "active" : ""}>
              <i className="bi bi-info-circle" /> Profil &amp; Kondisi
            </a>
            <a href="#sec-riwayat" className={activeSection === "sec-riwayat" ? "active" : ""}>
              <i className="bi bi-graph-up" /> Riwayat
            </a>
            <a href="#sec-komponen" className={activeSection === "sec-komponen" ? "active" : ""}>
              <i className="bi bi-layers" /> Komponen
            </a>
            <a href="#sec-foto" className={activeSection === "sec-foto" ? "active" : ""}>
              <i className="bi bi-images" /> Dokumentasi
            </a>
            <a href="#sec-arsip" className={activeSection === "sec-arsip" ? "active" : ""}>
              <i className="bi bi-folder2-open" /> Arsip &amp; SKP
            </a>
          </nav>


          <section className="detail-section" id="sec-3d">
            <div className="section-heading">
              <div>
                <span className="section-eyebrow">VISUALISASI SPASIAL 3D</span>
              </div>

              <span className="section-tag">
                <i className="bi bi-badge-3d" aria-hidden="true" /> CESIUM 3D
              </span>
            </div>

            <CesiumBridgeViewer bridge={bridge} />
          </section>

          <section className="detail-section" id="sec-analisis">
            <div className="section-heading">
              <div>
                <span className="section-eyebrow">ANALISIS RISIKO &amp; BENCHMARKING</span>
              </div>
              <span className="section-tag">
                <i className="bi bi-cpu" aria-hidden="true" /> DECISION SUPPORT
              </span>
            </div>

            <div className="analysis-bento">
              <div className="detail-panel radar-panel">
                <div className="panel-heading">
                  <div>
                    <span className="section-eyebrow">RADAR 7+ KOMPONEN STRUKTUR</span>
                  </div>
                  <span className="panel-icon">
                    <i className="bi bi-pentagon" aria-hidden="true" />
                  </span>
                </div>

                <ComponentRadarChart
                  superstructure={bridge.components.superstructure}
                  substructure={bridge.components.substructure}
                />

                <div className="radar-summary-row">
                  <div>
                    <span>Rata-rata Atas</span>
                    <strong>{analytics.supAvg !== null ? analytics.supAvg.toFixed(1) : "—"}</strong>
                  </div>
                  <div>
                    <span>Rata-rata Bawah</span>
                    <strong>{analytics.subAvg !== null ? analytics.subAvg.toFixed(1) : "—"}</strong>
                  </div>
                  <div>
                    <span>Titik Terlemah</span>
                    <strong className="weak-text">
                      {analytics.weakestComponent ? analytics.weakestComponent.name : "—"}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="detail-panel benchmark-panel">
                <div className="panel-heading">
                  <div>
                    <span className="section-eyebrow">BENCHMARKING &amp; BOBOT RISIKO</span>
                  </div>
                  <span className="panel-icon">
                    <i className="bi bi-bar-chart-steps" aria-hidden="true" />
                  </span>
                </div>

                <div className="bench-list">
                  <div className="bench-row">
                    <div className="bench-meta">
                      <span>{bridge.name}</span>
                      <strong style={{ color: badgeStyle.color }}>
                        {analytics.mainScore !== null ? `${analytics.mainScore.toFixed(1)} / 5` : "—"}
                      </strong>
                    </div>
                    <div className="bench-track">
                      <div
                        className="bench-fill"
                        style={{
                          width: `${((analytics.mainScore ?? 0) / 5) * 100}%`,
                          background: badgeStyle.color,
                        }}
                      />
                    </div>
                  </div>

                  <div className="bench-row">
                    <div className="bench-meta">
                      <span>Rata-rata {bridge.identity.district || "Kecamatan"} ({analytics.districtCount} model)</span>
                      <strong>{analytics.districtAvg !== null ? `${analytics.districtAvg.toFixed(2)} / 5` : "—"}</strong>
                    </div>
                    <div className="bench-track">
                      <div
                        className="bench-fill bench-fill-cyan"
                        style={{ width: `${((analytics.districtAvg ?? 0) / 5) * 100}%` }}
                      />
                    </div>
                  </div>

                  <div className="bench-row">
                    <div className="bench-meta">
                      <span>Rata-rata Direktori 3D ({analytics.cityCount} model)</span>
                      <strong>{analytics.cityAvg !== null ? `${analytics.cityAvg.toFixed(2)} / 5` : "—"}</strong>
                    </div>
                    <div className="bench-track">
                      <div
                        className="bench-fill bench-fill-gold"
                        style={{ width: `${((analytics.cityAvg ?? 0) / 5) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>

                {analytics.percentileRisk !== null && (
                  <div className="bench-callout">
                    <i className="bi bi-graph-up-arrow" aria-hidden="true" />
                    <span>
                      Kondisi jembatan ini memiliki tingkat risiko sama atau lebih tinggi dari{" "}
                      <strong>{analytics.percentileRisk}%</strong> model 3D di direktori LINTAS.
                    </span>
                  </div>
                )}

                <div className="risk-breakdown">
                  <div className="rb-item">
                    <span>Kondisi Utama</span>
                    <strong>+{analytics.scorePoints}</strong>
                  </div>
                  <div className="rb-item">
                    <span>Usia Konstruksi</span>
                    <strong>+{analytics.agePoints}</strong>
                  </div>
                  <div className="rb-item">
                    <span>Komponen Rusak</span>
                    <strong>+{analytics.compPoints}</strong>
                  </div>
                  <div className="rb-item">
                    <span>Operasional</span>
                    <strong>+{analytics.statusPoints}</strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="smart-intel-grid">
              <div className="detail-panel smart-brief-panel">
                <div className="panel-heading">
                  <div>
                    <span className="section-eyebrow">
                      <i className="bi bi-stars" aria-hidden="true" /> RINGKASAN PINTAR EKSEKUTIF
                    </span>
                  </div>
                  <button type="button" className="copy-brief-btn" onClick={handleCopyBrief}>
                    <i className={`bi ${copiedBrief ? "bi-check2" : "bi-clipboard-check"}`} aria-hidden="true" />
                    {copiedBrief ? "Tersalin" : "Salin Ringkasan Rapat"}
                  </button>
                </div>

                <ul className="smart-findings">
                  {smartBrief.findings.map((item, idx) => (
                    <li key={idx} className={`finding-${item.tone}`}>
                      <i className={`bi ${item.icon}`} aria-hidden="true" />
                      <span>{item.text}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="detail-panel smart-forecast-panel">
                <div className="panel-heading">
                  <div>
                    <span className="section-eyebrow">KESEHATAN, PROYEKSI &amp; ARSIP</span>
                  </div>
                  <span className="panel-icon">
                    <i className="bi bi-speedometer2" aria-hidden="true" />
                  </span>
                </div>

                <div className="forecast-top">
                  <IntegrityArcGauge
                    healthPct={analytics.healthPct}
                    riskScore={analytics.riskScore}
                    stroke={analytics.riskTier.stroke}
                  />
                  <div className="forecast-metrics">
                    <div className="fm-row">
                      <span>Saat ini ({smartBrief.currentYear})</span>
                      <strong>{analytics.mainScore !== null ? analytics.mainScore.toFixed(1) : "—"} / 5</strong>
                    </div>
                                        <div className="fm-row">
                      <span>+2 thn ({smartBrief.currentYear + 2})</span>
                      <span className="fm-compare">
                        <span className="fm-tag fm-tag-warn">
                          Dibiarkan <b>{smartBrief.proj2.toFixed(1)}</b>
                        </span>
                        <span className="fm-tag fm-tag-good">
                          Dirawat <b>{smartBrief.proj2Maint.toFixed(1)}</b>
                        </span>
                      </span>
                    </div>
                    <div className="fm-row">
                      <span>+4 thn ({smartBrief.currentYear + 4})</span>
                      <span className="fm-compare">
                        <span className="fm-tag fm-tag-danger">
                          Dibiarkan <b>{smartBrief.proj4.toFixed(1)}</b>
                        </span>
                        <span className="fm-tag fm-tag-good">
                          Dirawat <b>{smartBrief.proj4Maint.toFixed(1)}</b>
                        </span>
                      </span>
                    </div>
                    <div className="fm-meta-bar">
                      <span className={`conf-pill conf-${smartBrief.confidence.tone}`}>
                        Keyakinan: {smartBrief.confidence.label}
                      </span>
                      <button
                        type="button"
                        className="method-toggle-btn"
                        onClick={() => setShowMethod((v) => !v)}
                      >
                        <i className={`bi ${showMethod ? "bi-chevron-up" : "bi-calculator"}`} aria-hidden="true" />
                        {showMethod ? "Tutup Rumus" : "Dasar Hitung"}
                      </button>
                    </div>
                    <small className="fm-note">
                      Format: <b>Tanpa intervensi</b> vs <b className="fm-good">Pemeliharaan rutin</b> (skala BMS 0–5).
                    </small>
                  </div>
                </div>
                {showMethod && (
                  <div className="method-drawer">
                    <div className="method-drawer-title">
                      <i className="bi bi-info-circle-fill" aria-hidden="true" />
                      Rincian Laju Degradasi Multi-Faktor (+{smartBrief.annualRate.toFixed(3)} skor/thn)
                    </div>
                    <div className="method-grid">
                      <div><span>Historis</span><strong>+{smartBrief.baseHistRate.toFixed(3)}</strong></div>
                      <div><span>Usia</span><strong>+{smartBrief.ageFactor.toFixed(3)}</strong></div>
                      <div><span>Material</span><strong>+{smartBrief.materialFactor.toFixed(3)}</strong></div>
                      <div><span>Komponen</span><strong>+{smartBrief.compFactor.toFixed(3)}</strong></div>
                    </div>
                    <p>{smartBrief.confidence.note} Bersifat proyeksi indikatif skenario <em>business-as-usual</em> (belum mencakup beban LHR atau debit banjir aktual).</p>
                  </div>
                )}

                <div className="completeness-wrap">
                  <div className="completeness-head">
                    <span>Kelengkapan Arsip Digital</span>
                    <strong>{smartBrief.completenessPct}%</strong>
                  </div>
                  <div className="bench-track">
                    <div
                      className="bench-fill bench-fill-cyan"
                      style={{ width: `${smartBrief.completenessPct}%` }}
                    />
                  </div>
                  <div className="completeness-chips">
                    {smartBrief.checks.map((c) => (
                      <span key={c.label} className={c.ok ? "ok" : "miss"}>
                        <i className={`bi ${c.ok ? "bi-check-circle-fill" : "bi-circle"}`} aria-hidden="true" />
                        {c.label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="detail-grid" id="sec-profil">
            <div className="detail-panel identity-panel">
              <div className="panel-heading">
                <div>
                  <span className="section-eyebrow">PROFIL JEMBATAN</span>
                </div>
                <span className="panel-icon">
                  <i className="bi bi-info-circle" aria-hidden="true" />
                </span>
              </div>

              <div className="identity-table">
                <div>
                  <span>Nama Jembatan</span>
                  <strong>{bridge.name}</strong>
                </div>
                <div>
                  <span>Nama Ruas Jalan</span>
                  <strong>{bridge.identity.roadName || "Belum tersedia"}</strong>
                </div>
                <div>
                  <span>Nomor Ruas Jalan</span>
                  <strong>{bridge.identity.roadNumber || "Belum tersedia"}</strong>
                </div>
                <div>
                  <span>Kelurahan</span>
                  <strong>{bridge.identity.village || "Belum tersedia"}</strong>
                </div>
                <div>
                  <span>Kecamatan</span>
                  <strong>{bridge.identity.district || "Belum tersedia"}</strong>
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
                <div>
                  <span>Lebar Trotoar</span>
                  <strong>{bridge.identity.lebar_trotoar || "Belum tersedia"}</strong>
                </div>
                <div>
                  <span>Guiding Block</span>
                  <strong>{bridge.identity.guiding_block || "Belum tersedia"}</strong>
                </div>
              </div>
            </div>

            <div className="detail-panel condition-panel">
              <div className="panel-heading">
                <div>
                  <span className="section-eyebrow">KONDISI STRUKTUR</span>
                </div>
                <span className="panel-icon">
                  <i className="bi bi-shield-exclamation" aria-hidden="true" />
                </span>
              </div>

              <div
                className="condition-score"
                style={{
                  borderColor: badgeStyle.border,
                  backgroundColor: badgeStyle.bg,
                }}
              >
                <strong style={{ color: badgeStyle.color }}>
                  {bridge.currentCondition.score ?? "—"}
                </strong>
                <span>Skor</span>
              </div>

              <h3>{bridge.currentCondition.condition || "Belum tersedia"}</h3>

              <p className="condition-description">
                {getConditionDescription(bridge.currentCondition.score)}
              </p>

              <div className="condition-info-row">
                <span>Kemantapan</span>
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

          <section className="detail-section" id="sec-riwayat">
            <div className="section-heading">
              <div>
                <span className="section-eyebrow">RIWAYAT PEMANTAUAN</span>
              </div>
            </div>

            <div className="detail-panel history-panel">
              <div className="history-header">
                <div>
                  <strong>Perkembangan Kondisi Jembatan 2020–2024</strong>
                </div>

                <div className="history-legend">
                  {[
                    ["#34d399", "Baik"],
                    ["#fbbf24", "Rusak Ringan"],
                    ["#fb923c", "Rusak Sedang"],
                    ["#f87171", "Rusak Berat"],
                    ["#ef4444", "Kritis"],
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
                <i className="bi bi-info-circle" aria-hidden="true" />
                Skor 0 menunjukkan kondisi baik, sedangkan skor 5 menunjukkan
                kondisi kritis/runtuh. Data yang tidak tersedia tidak ditampilkan
                sebagai nilai.
              </div>
            </div>
          </section>

          <section className="detail-section">
            <div className="section-heading">
              <div>
                <span className="section-eyebrow">LINGKUNGAN SUNGAI</span>
              </div>
              <span className="section-tag">PENILAIAN SUNGAI</span>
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

          <section className="detail-section" id="sec-komponen">
            <div className="section-heading">
              <div>
                <span className="section-eyebrow">KOMPONEN STRUKTUR</span>
              </div>
              <div className="comp-filter-pills">
  {[
    { id: "all", label: "Semua" },
    { id: "issue", label: "Perlu Perhatian" },
    { id: "good", label: "Baik" },
  ].map((f) => (
    <button
      key={f.id}
      type="button"
      className={componentFilter === f.id ? "active" : ""}
      onClick={() => setComponentFilter(f.id as typeof componentFilter)}
    >
      {f.label}
    </button>
  ))}
</div>

            </div>

            <div className="detail-grid component-grid">
              <ComponentList
                title="Struktur Bangunan Atas"
                items={filterComponents(bridge.components.superstructure)}
              />

              <ComponentList
                title="Struktur Bangunan Bawah"
                items={filterComponents(bridge.components.substructure)}
              />
            </div>
          </section>

          <section className="detail-grid">
            <div className="detail-panel damage-panel">
              <div className="panel-heading">
                <div>
                  <span className="section-eyebrow">IDENTIFIKASI KERUSAKAN</span>
                </div>
                <span className="panel-icon panel-icon-danger">
                  <i className="bi bi-exclamation-triangle" aria-hidden="true" />
                </span>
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
                  <span className="section-eyebrow">RENCANA PENANGANAN</span>
                </div>
                <span className="panel-icon panel-icon-success">
                  <i className="bi bi-check2-circle" aria-hidden="true" />
                </span>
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

          <section className="detail-section" id="sec-foto">
            <div className="section-heading">
              <div>
                <span className="section-eyebrow">DOKUMENTASI LAPANGAN</span>
              </div>

              <span className="section-tag">{bridge.photos.length} FOTO</span>
            </div>

            {bridge.photos.length > 0 ? (
              <div className="photo-grid">
                {bridge.photos.map((photo, index) => (
                  <button
                    type="button"
                    className="photo-card photo-card-btn"
                    onClick={() => setLightboxIndex(index)}
                    key={`${photo.url}-${index}`}
                  >
                    <img src={photo.url} alt={photo.title} loading="lazy" />
                    <div className="photo-caption">
                      <strong>{photo.title}</strong>
                      <i className="bi bi-arrows-fullscreen" aria-hidden="true" />
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div className="empty-panel">
                Dokumentasi foto belum tersedia.
              </div>
            )}
          </section>

           <section className="detail-section" id="sec-arsip">
            <div className="section-heading">
              <div>
                <span className="section-eyebrow">ARSIP TEKNIS &amp; MODEL 3D</span>
              </div>
              <div className="arsip-head-tools">
                {bridge.documents.length > 0 && (
                  <div className="comp-filter-pills">
                    <button
                      type="button"
                      className={archiveFilter === "all" ? "active" : ""}
                      onClick={() => setArchiveFilter("all")}
                    >
                      Semua ({bridge.documents.length})
                    </button>
                    {(["ded", "peta", "revit", "skp"] as ArchiveCategory[]).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className={archiveFilter === cat ? "active" : ""}
                        onClick={() => setArchiveFilter(cat)}
                      >
                        {ARCHIVE_META[cat].label} ({archiveCounts[cat]})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {filteredDocuments.length > 0 ? (
              <div className="document-grid">
                {filteredDocuments.map((document, index) => {
                  const cat = getArchiveCategory(document);
                  const meta = ARCHIVE_META[cat];
                  const ext = document.type.toUpperCase();
                  return (
                    <a
                      className={`document-card document-card-${cat}`}
                      href={document.url}
                      target="_blank"
                      rel="noreferrer"
                      download={meta.downloadable ? true : undefined}
                      key={`${document.url}-${index}`}
                    >
                      <div className="document-icon document-icon-cat">
                        <i className={`bi ${meta.icon}`} aria-hidden="true" />
                        <span>{ext}</span>
                      </div>

                      <div className="document-info">
                        <strong>{document.title}</strong>
                        <span>
                          {meta.label} · {ext}
                        </span>
                      </div>

                      <span className="document-arrow">
                        <i
                          className={`bi ${meta.downloadable ? "bi-download" : "bi-box-arrow-up-right"}`}
                          aria-hidden="true"
                        />
                      </span>
                    </a>
                  );
                })}
              </div>
            ) : (
              <div className="empty-panel">
                Belum ada file pada kategori ini.
              </div>
            )}
          </section>

          {bridge.streetView?.embedUrl && (
            <section className="detail-section">
              <div className="section-heading">
                <div>
                  <span className="section-eyebrow">TAMPILAN TINGKAT JALAN</span>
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

          {lightboxIndex !== null && bridge.photos[lightboxIndex] && (
            <div
              className="lintas-lightbox"
              role="dialog"
              aria-modal="true"
              onClick={() => setLightboxIndex(null)}
            >
              <div className="lintas-lightbox-inner" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="lb-close"
                  onClick={() => setLightboxIndex(null)}
                  aria-label="Tutup"
                >
                  <i className="bi bi-x-lg" aria-hidden="true" />
                </button>
                <img
                  src={bridge.photos[lightboxIndex].url}
                  alt={bridge.photos[lightboxIndex].title}
                />
                <div className="lb-bar">
                  <span>
                    <strong>{bridge.photos[lightboxIndex].title}</strong> ({lightboxIndex + 1}/{bridge.photos.length})
                  </span>
                  <div className="lb-actions">
                    {bridge.photos.length > 1 && (
                      <>
                        <button
                          type="button"
                          aria-label="Foto sebelumnya"
                          onClick={() =>
                            setLightboxIndex(
                              (lightboxIndex - 1 + bridge.photos.length) % bridge.photos.length,
                            )
                          }
                        >
                          <i className="bi bi-chevron-left" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label="Foto berikutnya"
                          onClick={() =>
                            setLightboxIndex((lightboxIndex + 1) % bridge.photos.length)
                          }
                        >
                          <i className="bi bi-chevron-right" aria-hidden="true" />
                        </button>
                      </>
                    )}
                    <a
                      href={bridge.photos[lightboxIndex].url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Asli <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          )}
                    {showBackTop && (
            <button
              type="button"
              className="floating-back-top"
              onClick={scrollToTopClean}
              aria-label="Kembali ke atas"
              title="Kembali ke atas"
            >
              <i className="bi bi-arrow-up" aria-hidden="true" />
            </button>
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

.cesium-tool-rail {
  position: absolute; z-index: 12; top: 50%; right: 16px;
  transform: translateY(-50%); display: flex; flex-direction: column;
  align-items: center; gap: 5px; width: 58px; padding: 10px 7px;
  border: 1px solid rgba(165, 194, 215, .16); border-radius: 18px;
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
.cesium-profile-result span{font-size:10px;color:#8fa3b6}.cesium-profile-legend{display:flex;gap:12px;flex-wrap:wrap;margin:4px 0 8px}.cesium-profile-legend span{display:flex;align-items:center;gap:5px}.cesium-profile-legend i{width:9px;height:9px;border-radius:50%;display:inline-block}.cesium-profile-stats{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:9px 0}.cesium-profile-stats span{padding:7px;border-radius:7px;background:rgba(255,255,255,.045);display:flex;flex-direction:column;gap:3px}.cesium-profile-stats b{color:#f2f6fa;font-size:11px}


.bridge-detail-page {
  color: #e8f1f8;
  font-family: "Roboto", system-ui, -apple-system, sans-serif;
}

.bridge-top-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 18px;
}

.action-chip-group {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.action-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 14px;
  border-radius: 10px;
  border: 1px solid rgba(160, 212, 245, 0.32);
  background: rgba(16, 46, 78, 0.88);
  color: #e2eef7;
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
  transition: 0.18s ease;
}

.action-chip:hover {
  border-color: rgba(255, 209, 102, 0.65);
  color: #ffffff;
  background: rgba(24, 64, 106, 0.94);
}

.action-chip-gold {
  border-color: rgba(255, 209, 102, 0.45);
  color: #ffd166;
}

.bridge-heading h1 {
  color: #ffffff;
  letter-spacing: -0.02em;
}

.bridge-heading p {
  color: #b6cde0;
}

.bridge-heading p i {
  color: #ffd166;
}

.eyebrow,
.section-eyebrow {
  color: #ffd166;
  font-size: 13px;
  letter-spacing: 1.4px;
}

.condition-pill {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.02em;
  backdrop-filter: blur(8px);
}

.section-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #5fd0ff;
  background: rgba(18, 52, 88, 0.92);
  border: 1px solid rgba(95, 208, 255, 0.38);
  border-radius: 999px;
  padding: 6px 13px;
}

.kpi-card {
  background: linear-gradient(160deg, rgba(28, 76, 122, 0.94), rgba(18, 52, 88, 0.92));
  border: 1px solid rgba(160, 212, 245, 0.34);
  box-shadow: 0 10px 28px rgba(2, 12, 27, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(12px);
}

.kpi-label {
  color: #b6cde0;
  font-size: 12px;
  font-weight: 700;
  margin-bottom: 8px;
}

.kpi-card strong {
  color: #ffffff;
  font-size: 28px;
}

.kpi-card-highlight {
  border-color: rgba(255, 209, 102, 0.48);
}

.detail-panel,
.component-card,
.photo-card,
.document-card,
.empty-panel,
.not-found-card {
  background: linear-gradient(160deg, rgba(28, 76, 122, 0.92), rgba(18, 52, 88, 0.9)) !important;
  border: 1px solid rgba(160, 212, 245, 0.3) !important;
  color: #e2eef7 !important;
  box-shadow: 0 12px 30px rgba(2, 12, 27, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.07) !important;
}

.panel-heading h2,
.component-card h3,
.condition-panel h3,
.identity-table strong,
.condition-info-row strong,
.condition-score span,
.history-header > div:first-child strong,
.history-header > div:first-child span,
.history-legend span,
.history-axis,
.history-year,
.component-row strong,
.assessment-list li,
.photo-caption,
.photo-caption strong,
.document-info strong,
.not-found-card h1 {
  color: #ffffff !important;
}

.identity-table span,
.condition-info-row span,
.condition-description,
.component-row div > span,
.document-info span,
.empty-text,
.empty-panel,
.not-found-card p {
  color: #b6cde0 !important;
}

.identity-table > div,
.condition-info-row,
.component-row {
  border-color: rgba(160, 212, 245, 0.2) !important;
}

.panel-icon {
  display: grid;
  place-items: center;
  color: #5fd0ff !important;
  background: rgba(11, 35, 62, 0.72) !important;
  border: 1px solid rgba(95, 208, 255, 0.32);
  border-radius: 10px;
}

.panel-icon-danger {
  color: #fca5a5 !important;
  border-color: rgba(248, 113, 113, 0.42);
}

.panel-icon-success {
  color: #6ee7b7 !important;
  border-color: rgba(52, 211, 153, 0.42);
}

.history-note {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  background: rgba(11, 35, 62, 0.85) !important;
  border: 1px solid rgba(160, 212, 245, 0.26) !important;
  color: #e2eef7 !important;
}

.history-note i {
  color: #5fd0ff;
  margin-top: 2px;
}

.photo-card:hover,
.document-card:hover {
  border-color: rgba(255, 209, 102, 0.62) !important;
  transform: translateY(-2px);
}

.document-icon {
  background: rgba(11, 35, 62, 0.9) !important;
  color: #ffd166 !important;
  border: 1px solid rgba(255, 209, 102, 0.38);
}

.document-arrow,
.photo-caption i {
  color: #5fd0ff;
}

.bridge-not-found {
  background: linear-gradient(135deg, #061d35 0%, #082743 48%, #061b32 100%) !important;
}

.cesium-tool-rail {
  background: linear-gradient(180deg, rgba(13, 34, 53, 0.96), rgba(5, 19, 33, 0.97));
}

.viewer-shell[data-panel-open="true"] .cesium-tool-rail .rail-tooltip {
  opacity: 0 !important;
  visibility: hidden !important;
  pointer-events: none !important;
}

.cesium-panel-fullscreen i,
.cesium-panel-close i {
  font-size: 14px;
  line-height: 1;
}

@media (max-width: 768px) {
  .bridge-top-actions {
    flex-direction: column;
    align-items: stretch;
  }
  .action-chip-group {
    justify-content: flex-start;
  }
  .kpi-card strong {
    font-size: 22px;
  }
}

html { scroll-behavior: smooth; }
.detail-section, .detail-grid { scroll-margin-top: 96px; }

.insight-strip {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: -22px 0 18px;
}

.insight-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  border-radius: 13px;
  background: linear-gradient(160deg, rgba(22, 62, 102, 0.9), rgba(14, 42, 74, 0.9));
  border: 1px solid rgba(160, 212, 245, 0.28);
}

.insight-kicker {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.9px;
  color: #9ec0db;
}

.insight-item strong { color: #ffffff; font-size: 16px; }
.insight-item small { color: #b6cde0; font-size: 12px; }
.insight-pill {
  display: inline-flex;
  width: fit-content;
  padding: 4px 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 800;
}
.trend-danger { color: #fca5a5 !important; }
.trend-good { color: #6ee7b7 !important; }
.trend-warn { color: #fde68a !important; }
.trend-neutral { color: #e2eef7 !important; }

.quick-jump-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 24px;
}

.quick-jump-bar a {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: 999px;
  background: rgba(14, 42, 74, 0.85);
  border: 1px solid rgba(160, 212, 245, 0.26);
  color: #e2eef7;
  font-size: 12.5px;
  font-weight: 600;
  text-decoration: none;
  transition: 0.16s ease;
}

.quick-jump-bar a:hover {
  border-color: rgba(255, 209, 102, 0.6);
  color: #ffd166;
}

.history-chart-svg-wrap { width: 100%; overflow-x: auto; padding: 8px 0; }
.history-trend-svg { width: 100%; min-width: 520px; height: auto; display: block; }

.comp-filter-pills { display: flex; flex-wrap: wrap; gap: 6px; }
.comp-filter-pills button {
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  color: #b6cde0;
  background: rgba(11, 35, 62, 0.85);
  border: 1px solid rgba(160, 212, 245, 0.28);
  cursor: pointer;
  transition: 0.16s ease;
}

.comp-filter-pills button:hover {
  border-color: rgba(255, 209, 102, 0.5);
  color: #ffffff;
}

.comp-filter-pills button.active {
  color: #0b1f36;
  background: #ffd166;
  border-color: #ffd166;
}

.photo-card-btn {
  padding: 0;
  text-align: left;
  cursor: zoom-in;
  font-family: inherit;
  width: 100%;
}

.lintas-lightbox {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(3, 12, 24, 0.9);
  backdrop-filter: blur(8px);
}

.lintas-lightbox-inner {
  position: relative;
  max-width: min(1080px, 94vw);
  width: 100%;
  background: #0c2642;
  border: 1px solid rgba(160, 212, 245, 0.35);
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.6);
}

.lintas-lightbox-inner img {
  width: 100%;
  max-height: 76vh;
  object-fit: contain;
  background: #051324;
  display: block;
}

.lb-close {
  position: absolute;
  top: 12px;
  right: 12px;
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: rgba(8, 28, 52, 0.88);
  color: #fff;
  border: 1px solid rgba(160, 212, 245, 0.4);
  cursor: pointer;
}

.lb-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px;
  color: #e2eef7;
  font-size: 13px;
}

.lb-actions { display: flex; align-items: center; gap: 8px; }
.lb-actions button,
.lb-actions a {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 11px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  background: rgba(24, 64, 106, 0.9);
  border: 1px solid rgba(160, 212, 245, 0.35);
  text-decoration: none;
  cursor: pointer;
}

@media (max-width: 900px) {
  .insight-strip {
    grid-template-columns: 1fr;
    margin-top: -16px;
  }
}

@media print {
  .lintas-header,
  .bridge-top-actions,
  .quick-jump-bar,
  .cesium-tool-rail,
  .cesium-control-panel,
  .comp-filter-pills,
  .lintas-lightbox {
    display: none !important;
  }
  .bridge-detail-page {
    padding: 12px 0 !important;
    background: #ffffff !important;
    color: #0f172a !important;
  }
  .kpi-card,
  .detail-panel,
  .component-card,
  .insight-item {
    background: #ffffff !important;
    color: #0f172a !important;
    border: 1px solid #cbd5e1 !important;
    box-shadow: none !important;
    break-inside: avoid;
  }
  .kpi-card strong,
  .insight-item strong,
  .bridge-heading h1 {
    color: #0f172a !important;
  }
}

.bridge-kpis {
  display: grid !important;
  grid-template-columns: repeat(5, minmax(0, 1fr)) !important;
  gap: 14px !important;
  margin-bottom: 16px !important;
  align-items: stretch;
}

.kpi-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 118px !important;
  padding: 20px 18px !important;
  border-radius: 14px !important;
}

.kpi-label {
  font-size: 13px !important;
  font-weight: 800 !important;
  letter-spacing: 0.9px !important;
  color: #c8dcee !important;
  margin-bottom: 8px !important;
}

.kpi-card strong {
  font-size: 34px !important;
  line-height: 1.12 !important;
  font-weight: 800 !important;
  font-variant-numeric: tabular-nums;
}

.kpi-card-highlight {
  background: linear-gradient(160deg, rgba(34, 86, 136, 0.96), rgba(20, 58, 96, 0.94)) !important;
  border-color: rgba(255, 209, 102, 0.58) !important;
}

.insight-strip.insight-strip-4 {
  grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
  gap: 14px !important;
  margin: 0 0 18px !important;
}

.insight-item {
  padding: 18px 20px !important;
  gap: 8px !important;
  justify-content: center;
}

.insight-kicker {
  font-size: 12px !important;
  letter-spacing: 1px !important;
  color: #c8dcee !important;
}

.insight-item strong {
  font-size: 20px !important;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
}

.insight-item small {
  font-size: 13px !important;
  line-height: 1.4;
  color: #d4e6f5 !important;
}

.insight-pill {
  font-size: 13px !important;
  padding: 5px 13px !important;
}

.risk-inline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.risk-big {
  font-size: 32px !important;
  line-height: 1 !important;
}

.risk-max {
  font-size: 14px;
  font-weight: 700;
  color: #9ec0db;
  margin-left: 2px;
}

.risk-bar-track {
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: rgba(8, 28, 52, 0.85);
  overflow: hidden;
}

.risk-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.35s ease;
}

.quick-jump-bar a {
  font-size: 13.5px !important;
  padding: 9px 15px !important;
}

.analysis-bento {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1.2fr);
  gap: 16px;
}

.radar-wrap {
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 6px 0 12px;
}

.radar-svg {
  width: 100%;
  max-width: 360px;
  height: auto;
  display: block;
}

.radar-summary-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 8px;
}

.radar-summary-row > div {
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(11, 35, 62, 0.82);
  border: 1px solid rgba(160, 212, 245, 0.22);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.radar-summary-row span {
  font-size: 11.5px;
  color: #b6cde0;
}

.radar-summary-row strong {
  font-size: 15px;
  color: #ffffff;
  font-variant-numeric: tabular-nums;
}

.weak-text {
  color: #fca5a5 !important;
  font-size: 13.5px !important;
}

.bench-list {
  display: grid;
  gap: 16px;
  margin: 10px 0 18px;
}

.bench-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 7px;
  font-size: 13.5px;
  color: #d4e6f5;
}

.bench-meta strong {
  font-size: 15px;
  color: #ffffff;
  font-variant-numeric: tabular-nums;
}

.bench-track {
  width: 100%;
  height: 11px;
  border-radius: 999px;
  background: rgba(8, 28, 52, 0.9);
  border: 1px solid rgba(160, 212, 245, 0.16);
  overflow: hidden;
}

.bench-fill {
  height: 100%;
  border-radius: 999px;
}

.bench-fill-cyan {
  background: linear-gradient(90deg, #0ea5e9, #5fd0ff);
}

.bench-fill-gold {
  background: linear-gradient(90deg, #f59e0b, #ffd166);
}

.bench-callout {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 13px 15px;
  border-radius: 11px;
  background: rgba(11, 35, 62, 0.86);
  border: 1px solid rgba(255, 209, 102, 0.36);
  color: #e2eef7;
  font-size: 13.5px;
  line-height: 1.45;
  margin-bottom: 16px;
}

.bench-callout i {
  color: #ffd166;
  margin-top: 2px;
}

.risk-breakdown {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.rb-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 11px 12px;
  border-radius: 10px;
  background: rgba(11, 35, 62, 0.82);
  border: 1px solid rgba(160, 212, 245, 0.22);
  text-align: center;
}

.rb-item span {
  font-size: 11.5px;
  color: #b6cde0;
}

.rb-item strong {
  font-size: 18px;
  color: #ffd166;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 1120px) {
  .bridge-kpis {
    grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
  }
  .kpi-card-highlight {
    grid-column: span 2;
  }
  .insight-strip.insight-strip-4 {
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  }
  .analysis-bento {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 680px) {
  .bridge-kpis {
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  }
  .kpi-card-highlight {
    grid-column: 1 / -1;
  }
  .kpi-card {
    min-height: 102px !important;
    padding: 16px 14px !important;
  }
  .kpi-card strong {
    font-size: 26px !important;
  }
  .insight-strip.insight-strip-4,
  .radar-summary-row {
    grid-template-columns: 1fr !important;
  }
  .risk-breakdown {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.switcher-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.bridge-switcher {
  display: inline-flex;
  align-items: center;
  border-radius: 10px;
  border: 1px solid rgba(160, 212, 245, 0.34);
  background: rgba(11, 35, 62, 0.92);
  overflow: hidden;
}

.bridge-switcher button {
  width: 34px;
  height: 36px;
  display: grid;
  place-items: center;
  background: transparent;
  border: 0;
  color: #e2eef7;
  cursor: pointer;
  transition: 0.15s ease;
}

.bridge-switcher button:hover:not(:disabled) {
  background: rgba(255, 209, 102, 0.18);
  color: #ffd166;
}

.bridge-switcher button:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.bridge-switcher select {
  height: 36px;
  max-width: 220px;
  padding: 0 10px;
  border: 0;
  border-left: 1px solid rgba(160, 212, 245, 0.22);
  border-right: 1px solid rgba(160, 212, 245, 0.22);
  background: transparent;
  color: #ffffff;
  font-size: 13px;
  font-weight: 700;
  outline: none;
  cursor: pointer;
}

.bridge-switcher select option {
  background: #0c2642;
  color: #ffffff;
}

.smart-intel-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 16px;
  margin-top: 16px;
}

.copy-brief-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 9px;
  border: 1px solid rgba(255, 209, 102, 0.45);
  background: rgba(255, 209, 102, 0.12);
  color: #ffd166;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: 0.15s ease;
}

.copy-brief-btn:hover {
  background: rgba(255, 209, 102, 0.22);
  color: #ffffff;
}

.smart-findings {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: grid;
  gap: 10px;
}

.smart-findings li {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 11px;
  background: rgba(11, 35, 62, 0.84);
  border: 1px solid rgba(160, 212, 245, 0.2);
  color: #e8f1f8;
  font-size: 13.5px;
  line-height: 1.48;
}

.smart-findings li i {
  font-size: 15px;
  margin-top: 2px;
  flex-shrink: 0;
}

.finding-danger i { color: #f87171; }
.finding-danger { border-color: rgba(248, 113, 113, 0.36) !important; }
.finding-warn i { color: #fbbf24; }
.finding-warn { border-color: rgba(251, 191, 36, 0.32) !important; }
.finding-info i { color: #5fd0ff; }
.finding-good i { color: #34d399; }
.finding-good { border-color: rgba(52, 211, 153, 0.35) !important; }

.forecast-top {
  display: flex;
  align-items: center;
  gap: 18px;
  margin: 8px 0 18px;
}

.arc-gauge { flex-shrink: 0; }
.arc-gauge-svg { width: 126px; height: 126px; display: block; }

.forecast-metrics {
  flex: 1;
  display: grid;
  gap: 9px;
}

.fm-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 8px 11px;
  border-radius: 9px;
  background: rgba(11, 35, 62, 0.82);
  border: 1px solid rgba(160, 212, 245, 0.18);
  font-size: 13px;
  color: #c8dcee;
}

.fm-row strong {
  color: #ffffff;
  font-size: 14.5px;
  font-variant-numeric: tabular-nums;
}

.fm-warn { color: #fde68a !important; }
.fm-danger { color: #fca5a5 !important; }
.fm-note { color: #9ec0db; font-size: 11.5px; line-height: 1.4; }

.completeness-wrap {
  padding-top: 14px;
  border-top: 1px solid rgba(160, 212, 245, 0.2);
}

.completeness-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  font-size: 13px;
  color: #d4e6f5;
}

.completeness-head strong {
  color: #5fd0ff;
  font-size: 15px;
  font-variant-numeric: tabular-nums;
}

.completeness-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 11px;
}

.completeness-chips span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
}

.completeness-chips span.ok {
  color: #6ee7b7;
  background: rgba(16, 185, 129, 0.16);
  border: 1px solid rgba(52, 211, 153, 0.36);
}

.completeness-chips span.miss {
  color: #9eb7cc;
  background: rgba(11, 35, 62, 0.72);
  border: 1px solid rgba(160, 212, 245, 0.2);
}

@media (max-width: 1020px) {
  .smart-intel-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .forecast-top {
    flex-direction: column;
    align-items: stretch;
  }
  .arc-gauge {
    display: flex;
    justify-content: center;
  }
  .bridge-switcher select {
    max-width: 165px;
  }
}

.quick-jump-sticky {
  position: sticky;
  top: 82px;
  z-index: 30;
  padding: 8px 10px;
  border-radius: 14px;
  background: rgba(8, 28, 52, 0.88);
  border: 1px solid rgba(160, 212, 245, 0.28);
  backdrop-filter: blur(14px);
  box-shadow: 0 10px 26px rgba(2, 12, 27, 0.34);
}

.quick-jump-bar button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 15px;
  border-radius: 999px;
  background: rgba(14, 42, 74, 0.85);
  border: 1px solid rgba(160, 212, 245, 0.26);
  color: #e2eef7;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: 0.16s ease;
}

.quick-jump-bar a.active,
.quick-jump-bar button.active {
  background: #ffd166 !important;
  color: #0b1f36 !important;
  border-color: #ffd166 !important;
  font-weight: 800;
}

.floating-back-top {
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 60;
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border-radius: 12px;
  background: linear-gradient(145deg, #ffd166, #f59e0b);
  color: #0b1f36;
  border: 0;
  font-size: 18px;
  font-weight: 800;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.38);
  cursor: pointer;
  transition: 0.16s ease;
}

.floating-back-top:hover {
  transform: translateY(-2px);
}

.document-card-skp {
  border-color: rgba(95, 208, 255, 0.52) !important;
}

.document-card-skp .document-icon {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  color: #5fd0ff !important;
  border-color: rgba(95, 208, 255, 0.48) !important;
}

.document-card-skp .document-icon span {
  font-size: 10px;
  font-weight: 800;
}
/* MULTI-FACTOR FORECAST, CONFIDENCE, METHODOLOGY & ARSIP FILTER */
.fm-compare { display: inline-flex; align-items: center; gap: 6px; }
.fm-compare small { color: #9ec0db; font-size: 11px; }
.fm-good { color: #6ee7b7 !important; }

.fm-meta-bar {
  display: flex; flex-wrap: wrap; align-items: center;
  justify-content: space-between; gap: 8px; margin-top: 2px;
}

.conf-pill {
  display: inline-flex; align-items: center; padding: 4px 10px;
  border-radius: 999px; font-size: 11.5px; font-weight: 800;
}
.conf-good { color: #6ee7b7; background: rgba(16, 185, 129, 0.18); border: 1px solid rgba(52, 211, 153, 0.4); }
.conf-warn { color: #fde68a; background: rgba(245, 158, 11, 0.18); border: 1px solid rgba(251, 191, 36, 0.4); }
.conf-danger { color: #fca5a5; background: rgba(239, 68, 68, 0.2); border: 1px solid rgba(248, 113, 113, 0.42); }

.method-toggle-btn {
  display: inline-flex; align-items: center; gap: 5px;
  padding: 4px 10px; border-radius: 8px;
  border: 1px solid rgba(95, 208, 255, 0.36);
  background: rgba(11, 35, 62, 0.85); color: #5fd0ff;
  font-size: 11.5px; font-weight: 700; cursor: pointer;
}
.method-toggle-btn:hover { border-color: rgba(255, 209, 102, 0.55); color: #ffd166; }

.method-drawer {
  margin: 0 0 16px; padding: 13px 14px; border-radius: 12px;
  background: rgba(8, 28, 52, 0.9); border: 1px solid rgba(95, 208, 255, 0.3);
}
.method-drawer-title {
  display: flex; align-items: center; gap: 7px;
  color: #5fd0ff; font-size: 12.5px; font-weight: 800; margin-bottom: 10px;
}
.method-grid {
  display: grid; grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px; margin-bottom: 9px;
}
.method-grid > div {
  padding: 8px 9px; border-radius: 8px;
  background: rgba(18, 52, 88, 0.85);
  border: 1px solid rgba(160, 212, 245, 0.18);
  text-align: center; display: flex; flex-direction: column; gap: 2px;
}
.method-grid span { font-size: 11px; color: #b6cde0; }
.method-grid strong { font-size: 13.5px; color: #ffd166; font-variant-numeric: tabular-nums; }
.method-drawer p { margin: 0; font-size: 11.5px; line-height: 1.45; color: #b6cde0; }

.arsip-head-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }

@media (max-width: 640px) {
  .method-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

.document-icon-cat {
  display: flex !important;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
}
.document-icon-cat span { font-size: 9.5px; font-weight: 800; line-height: 1; }

.document-card-ded { border-color: rgba(96, 165, 250, 0.42) !important; }
.document-card-ded .document-icon-cat { color: #93c5fd !important; border-color: rgba(96, 165, 250, 0.42) !important; }

.document-card-peta { border-color: rgba(52, 211, 153, 0.44) !important; }
.document-card-peta .document-icon-cat { color: #6ee7b7 !important; border-color: rgba(52, 211, 153, 0.44) !important; }

.document-card-revit { border-color: rgba(251, 191, 36, 0.48) !important; }
.document-card-revit .document-icon-cat { color: #fde68a !important; border-color: rgba(251, 191, 36, 0.48) !important; }

.document-card-skp { border-color: rgba(95, 208, 255, 0.52) !important; }
.document-card-skp .document-icon-cat { color: #5fd0ff !important; border-color: rgba(95, 208, 255, 0.52) !important; }
.fm-tag {
  display: inline-flex; align-items: center; gap: 5px;
  padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 600;
}
.fm-tag b { font-size: 13px; font-variant-numeric: tabular-nums; }
.fm-tag-warn { color: #fde68a; background: rgba(245, 158, 11, 0.16); border: 1px solid rgba(251, 191, 36, 0.38); }
.fm-tag-danger { color: #fca5a5; background: rgba(239, 68, 68, 0.18); border: 1px solid rgba(248, 113, 113, 0.4); }
.fm-tag-good { color: #6ee7b7; background: rgba(16, 185, 129, 0.16); border: 1px solid rgba(52, 211, 153, 0.38); }
.cesium-control-group h4 i {
  font-size: 14px;
  color: #ffd166;
}

.cs-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 13px;
  border-radius: 11px;
  background: rgba(11, 35, 62, 0.72);
  border: 1px solid rgba(160, 212, 245, 0.18);
  transition: 0.15s ease;
}

.cs-toggle-row:hover {
  border-color: rgba(160, 212, 245, 0.34);
}

.cs-toggle-row > span {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  color: #e6f0f8;
  font-size: 13px;
  font-weight: 600;
}

.cs-toggle-row > span i {
  color: #5fd0ff;
  font-size: 14px;
}

.cesium-button-grid {
  display: grid !important;
  grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  gap: 9px !important;
}

.cesium-control-buttons {
  display: grid !important;
  gap: 9px !important;
}

.cesium-button-grid button,
.cesium-control-buttons button,
.cesium-full-button {
  display: inline-flex !important;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 40px !important;
  padding: 9px 12px !important;
  border-radius: 10px !important;
  background: rgba(16, 48, 82, 0.85) !important;
  border: 1px solid rgba(160, 212, 245, 0.28) !important;
  color: #e6f0f8 !important;
  font-size: 13px !important;
  font-weight: 650 !important;
  cursor: pointer;
  transition: 0.16s ease !important;
}

.cesium-control-buttons button {
  justify-content: flex-start;
}

.cesium-button-grid button:hover,
.cesium-control-buttons button:hover,
.cesium-full-button:hover {
  background: rgba(24, 68, 112, 0.94) !important;
  border-color: rgba(95, 208, 255, 0.55) !important;
  color: #ffffff !important;
}

.cesium-button-grid button.is-active,
.cesium-control-buttons button.is-active {
  background: linear-gradient(145deg, rgba(255, 209, 102, 0.26), rgba(245, 158, 11, 0.14)) !important;
  border-color: rgba(255, 209, 102, 0.72) !important;
  color: #ffd166 !important;
  box-shadow: 0 4px 16px rgba(255, 209, 102, 0.14);
}

.cesium-control-buttons button.cs-danger-btn {
  background: rgba(127, 29, 29, 0.28) !important;
  border-color: rgba(248, 113, 113, 0.36) !important;
  color: #fca5a5 !important;
}

.cesium-control-buttons button.cs-danger-btn:hover {
  background: rgba(185, 28, 28, 0.42) !important;
  color: #ffffff !important;
}

.cesium-zoom-controls {
  display: grid !important;
  grid-template-columns: 1fr 1fr !important;
  gap: 9px !important;
}

.cesium-zoom-controls button {
  justify-content: center !important;
}

.cesium-reset-button {
  background: rgba(255, 209, 102, 0.14) !important;
  border-color: rgba(255, 209, 102, 0.46) !important;
  color: #ffd166 !important;
}

.cesium-reset-button:hover {
  background: rgba(255, 209, 102, 0.24) !important;
  color: #ffffff !important;
}

.cs-sub-label {
  display: block;
  margin-top: 4px;
  font-size: 11.5px;
  font-weight: 700;
  color: #b6cde0;
}

.cs-segmented {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7px;
  padding: 5px;
  border-radius: 11px;
  background: rgba(6, 20, 38, 0.85);
  border: 1px solid rgba(160, 212, 245, 0.22);
}

.cs-segmented button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 9px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: #b6cde0;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: 0.15s ease;
}

.cs-segmented button:hover {
  color: #ffffff;
  background: rgba(255, 255, 255, 0.06);
}

.cs-segmented button.is-active {
  background: rgba(95, 208, 255, 0.2);
  border-color: rgba(95, 208, 255, 0.58);
  color: #5fd0ff;
}

.cs-range-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 2px;
}

.cs-range-head span {
  font-size: 12px;
  color: #b6cde0;
  font-weight: 600;
}

.cs-range-head strong {
  font-size: 13px;
  color: #ffd166;
  font-variant-numeric: tabular-nums;
}

.cs-ghost-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 10px;
  border-radius: 9px;
  border: 1px dashed rgba(160, 212, 245, 0.3);
  background: transparent;
  color: #b6cde0;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.cs-ghost-btn:hover {
  color: #ffffff;
  border-color: rgba(255, 209, 102, 0.55);
}

.cesium-layer-status {
  margin-top: 4px !important;
  padding: 12px !important;
  gap: 9px !important;
  background: rgba(8, 26, 48, 0.72) !important;
  border: 1px solid rgba(160, 212, 245, 0.18) !important;
}

.cesium-layer-status span {
  font-size: 12px !important;
  color: #c8dcee !important;
}
  
.cesium-layer-list {
  display: flex;
  flex-direction: column;
  gap: 15px;
}

.cesium-layer-list > .cesium-control-title {
  min-height: 26px;
}

.cesium-layer-list > .cesium-terrain-card {
  margin-top: 5px;
  padding: 16px 12px;
  border: 1px solid rgba(164, 194, 214, 0.18);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.035);
}

.cesium-layer-status {
  margin-top: 8px;
  gap: 11px;
}
  
.cesium-layer-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cesium-layer-list > .cesium-control-title {
  min-height: 30px;
}

.cesium-layer-list > .cesium-terrain-card {
  margin-top: 0;
  padding: 15px 12px;
  border: 1px solid rgba(164, 194, 214, 0.18);
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.035);
}

.cesium-layer-list > .cesium-layer-status {
  margin-top: 0;
  gap: 11px;
}
`}</style>
  );
}
