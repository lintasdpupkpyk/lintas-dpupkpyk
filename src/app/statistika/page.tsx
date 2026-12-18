"use client";

import Header from "@/components/Header";
import { useCallback, useEffect, useMemo, useState } from "react";
import "./statistika.css";
import Link from "next/link";

const DATA_URL = "/api/geojson/jembatan";

const MODEL_3D = [
  { name: "Jembatan Kewek", id: "22" },
  { name: "Jembatan Kleringan", id: "21" },
  { name: "Muja Muju Utara", id: "47" },
  { name: "Muja Muju Selatan", id: "48" },
  { name: "Winong Utara", id: "50" },
  { name: "Winong Selatan", id: "51" },
  { name: "Taman Sari Baru", id: "16" },
  { name: "Sarjito", id: "19" },
  { name: "Pingit", id: "10" },
  { name: "Serangan", id: "14" },
  { name: "Sudirman", id: "20" },
  { name: "Juminahan", id: "24" },
  { name: "Tungkak", id: "29" },
] as const;

const COMPONENTS = [
  { name: "Struktur atas", type: "tipe_sa", condition: "kondisi_sa" },
  { name: "Lapis permukaan", type: "tipe_sl", condition: "kondisi_sl" },
  { name: "Pilar", type: "tipe_p", condition: "kondisi_p" },
  { name: "Abutment", type: "tipe_ab", condition: "kondisi_ab" },
  { name: "Fondasi", type: "tipe_fon", condition: "kondisi_po" },
  { name: "Dinding", type: "tipe_din", condition: "kondisi_di" },
  { name: "Komponen HU", type: "", condition: "kondisi_hu" },
] as const;

type Raw = Record<string, unknown>;
type Bridge = {
  id: string;
  nama: string;
  kemantren: string;
  kelurahan: string;
  tahun: string;
  status: string;
  kondisi: string;
  kemantapan: string;
  sungai: string;
  ruasJalan: string;
  noRuas: string;
  geotagging: string;
  tipeSa: string;
  rekap: number | null;
  panjang: number | null;
  lebar: number | null;
  bentang: number | null;
  longitude: number | null;
  latitude: number | null;
  components: { name: string; type: string; code: string }[];
};

type Tab = "overview" | "structure" | "spatial" | "inventory";

function getText(p: Raw, key: string): string {
  const value = p[key] ?? p[key.toUpperCase()];
  if (
    value === null ||
    value === undefined ||
    String(value).trim() === "" ||
    String(value).toLowerCase() === "null"
  )
    return "";
  return String(value).trim();
}
function getNumber(value: unknown): number | null {
  if (
    value === null ||
    value === undefined ||
    String(value).trim() === "" ||
    String(value).toLowerCase() === "null"
  )
    return null;
  const n = Number(String(value).trim().replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
function normalize(feature: any, index: number): Bridge {
  const p: Raw = feature.properties ?? {};
  const id = getText(p, "id") || String(feature.id ?? index + 1);
  return {
    id,
    nama: getText(p, "nama") || `Jembatan ${index + 1}`,
    kemantren: getText(p, "kemantren") || "Belum diisi",
    kelurahan: getText(p, "kelurahan") || "Belum diisi",
    tahun: getText(p, "tahun") || "Belum diisi",
    status: getText(p, "status_op") || "Belum diisi",
    kondisi: getText(p, "kondisi") || "Belum diisi",
    kemantapan: getText(p, "kemantapan") || "Belum diisi",
    panjang: getNumber(p.panjang),
    lebar: getNumber(p.lebar),
    bentang: getNumber(p.bentang),
    longitude: getNumber(p.longitude),
    latitude: getNumber(p.latitude),
    components: COMPONENTS.map((c) => ({
      name: c.name,
      type: c.type ? getText(p, c.type) : "",
      code: getText(p, c.condition),
    })),
    sungai: getText(p, "sungai") || "Belum diisi",
    ruasJalan: getText(p, "ruas_jalan") || "—",
    noRuas: getText(p, "no_ruas") || "—",
    geotagging: getText(p, "geotagging"),
    tipeSa: getText(p, "tipe_sa") || "Belum diisi",
    rekap: getNumber(p.rekap),
  };
}
function fmt(value: number | null, digits = 1) {
  if (value === null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: digits,
  }).format(value);
}
function pct(value: number, total: number) {
  return total ? (value / total) * 100 : 0;
}
function average(values: (number | null)[]) {
  const valid = values.filter((v): v is number => v !== null);
  return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
}
function median(values: (number | null)[]) {
  const valid = values
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);
  if (!valid.length) return null;
  const m = Math.floor(valid.length / 2);
  return valid.length % 2 ? valid[m] : (valid[m - 1] + valid[m]) / 2;
}
function groupData(values: string[]) {
  const counts = new Map<string, number>();
  values.forEach((v) =>
    counts.set(v || "Belum diisi", (counts.get(v || "Belum diisi") ?? 0) + 1),
  );
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}
function conditionColor(label: string) {
  const v = label.toLowerCase();
  if (v.includes("baik")) return "#16845b";
  if (v.includes("ringan")) return "#eab308";
  if (v.includes("sedang")) return "#3987bb";
  if (v.includes("berat")) return "#e07832";
  if (v.includes("kritis")) return "#bd3f43";
  return "#8295a8";
}
function parseYear(tahun: string): number | null {
  const match = tahun.match(/\d{4}/);
  if (!match) return null;
  const y = Number(match[0]);
  return y >= 1900 && y <= 2030 ? y : null;
}

// Skor Prioritas Penanganan 0–100 (berbasis atribut GeoJSON)
function priorityScore(b: Bridge): {
  score: number;
  label: string;
  reason: string;
} {
  const rekapScore = ((b.rekap ?? 0) / 4) * 55; // maks 55 poin
  const opScore = b.status.toLowerCase().includes("tidak") ? 15 : 0; // maks 15 poin
  const saCode = Number(
    b.components.find((c) => c.name === "Struktur atas")?.code ?? 0,
  );
  const saScore = Number.isFinite(saCode) ? (Math.min(saCode, 4) / 4) * 15 : 0; // maks 15 poin
  const year = parseYear(b.tahun);
  const age = year ? Math.max(0, new Date().getFullYear() - year) : 0;
  const ageScore = year ? Math.min(age / 80, 1) * 15 : 5; // 5 poin netral jika tahun kosong
  const total = Math.round(
    Math.min(100, rekapScore + opScore + saScore + ageScore),
  );

  const label =
    total >= 75
      ? "Sangat Tinggi"
      : total >= 55
        ? "Tinggi"
        : total >= 35
          ? "Sedang"
          : "Rendah";
  const reason =
    [
      b.status.toLowerCase().includes("tidak") ? "Non-aktif" : "",
      year && age >= 40 ? `Usia ${age} thn` : "",
      saCode >= 3 ? "Struktur atas berat/kritis" : "",
    ]
      .filter(Boolean)
      .join(" · ") || "Pantauan rutin";

  return { score: total, label, reason };
}
function heatCellStyle(count: number, max: number, rgb: string) {
  if (!count || !max) return undefined;
  const alpha = 0.12 + (count / max) * 0.45;
  return {
    background: `rgba(${rgb}, ${alpha.toFixed(2)})`,
    color: "#ffffff",
    fontWeight: 700,
    borderRadius: "6px",
  };
}

function DonutChart({
  data,
  total,
  onSelect,
}: {
  data: { label: string; count: number }[];
  total: number;
  onSelect?: (label: string) => void;
}) {
  let cursor = 0;
  const stops = data
    .map((item) => {
      const start = pct(cursor, total);
      cursor += item.count;
      return `${conditionColor(item.label)} ${start}% ${pct(cursor, total)}%`;
    })
    .join(", ");
  return (
    <div className="st-donut-layout">
      <div
        className="st-donut"
        style={{ background: total ? `conic-gradient(${stops})` : "#e8eef4" }}
      >
        <div>
          <strong>{total}</strong>
        </div>
      </div>
      <div className="st-donut-legend">
        {data.map((item) => (
          <div
            key={item.label}
            onClick={() => onSelect?.(item.label)}
            style={{ cursor: onSelect ? "pointer" : "default" }}
          >
            <i style={{ background: conditionColor(item.label) }} />
            <span>{item.label}</span>
            <strong>{item.count}</strong>
            <small>{fmt(pct(item.count, total), 1)}%</small>
          </div>
        ))}
        {!data.length && (
          <p className="st-empty-inline">Belum ada data kondisi.</p>
        )}
      </div>
    </div>
  );
}

export default function StatistikaPage() {
  const [bridges, setBridges] = useState<Bridge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState("");
  const [kemantren, setKemantren] = useState("Semua");
  const [condition, setCondition] = useState("Semua");
  const [status, setStatus] = useState("Semua");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("kondisi");
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [river, setRiver] = useState("Semua");
  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(DATA_URL, { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const json = await response.json();
      if (!Array.isArray(json.features))
        throw new Error("Format GeoJSON tidak valid.");
      setBridges(json.features.map(normalize));
      setUpdated(new Date().toLocaleString("id-ID"));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengambil data GeoJSON.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bridges.filter(
      (b) =>
        (kemantren === "Semua" || b.kemantren === kemantren) &&
        (river === "Semua" || b.sungai === river) &&
        (condition === "Semua" || b.kondisi === condition) &&
        (status === "Semua" || b.status === status) &&
        (!q ||
          [b.nama, b.kelurahan, b.kemantren, b.sungai, b.ruasJalan].some((v) =>
            v.toLowerCase().includes(q),
          )),
    );
  }, [bridges, kemantren, river, condition, status, search]);

  const conditions = useMemo(
    () => groupData(filtered.map((b) => b.kondisi)),
    [filtered],
  );
  const regions = useMemo(
    () => groupData(filtered.map((b) => b.kemantren)),
    [filtered],
  );
  const operating = filtered.filter(
    (b) => b.status.toLowerCase() === "beroperasi",
  ).length;
  const notOperating = filtered.filter(
    (b) => b.status.toLowerCase() === "tidak beroperasi",
  ).length;
  const mantap = filtered.filter(
    (b) => b.kemantapan.toLowerCase() === "mantap",
  ).length;
  const mapped = filtered.filter(
    (b) => b.longitude !== null && b.latitude !== null,
  ).length;

  const modelIds = new Set(
    MODEL_3D.filter((m) => m.id !== null).map((m) => m.id),
  );
  const matchedModelCount = MODEL_3D.filter(
    (m) => m.id !== null && bridges.some((b) => b.id === m.id),
  ).length;
  const modelInFilter = filtered.filter((b) =>
    modelIds.has(b.id as never),
  ).length;
  const riverStats = useMemo(() => {
    const map = new Map<
      string,
      {
        total: number;
        baik: number;
        ringan: number;
        sedang: number;
        berat: number;
        kritis: number;
      }
    >();
    filtered.forEach((b) => {
      const cur = map.get(b.sungai) ?? {
        total: 0,
        baik: 0,
        ringan: 0,
        sedang: 0,
        berat: 0,
        kritis: 0,
      };
      cur.total += 1;
      const k = b.kondisi.toLowerCase();
      if (k.includes("baik")) cur.baik += 1;
      else if (k.includes("ringan")) cur.ringan += 1;
      else if (k.includes("sedang")) cur.sedang += 1;
      else if (k.includes("berat")) cur.berat += 1;
      else if (k.includes("kritis")) cur.kritis += 1;
      map.set(b.sungai, cur);
    });
    return [...map.entries()]
      .map(([name, s]) => ({
        name,
        ...s,
        riskPct: pct(s.berat + s.kritis, s.total),
      }))
      .sort((a, b) => b.total - a.total);
  }, [filtered]);
  const activeFilters = [
  kemantren !== "Semua" ? { key: "kemantren", label: `Kemantren: ${kemantren}`, clear: () => setKemantren("Semua") } : null,
  river !== "Semua" ? { key: "river", label: `Sungai: ${river}`, clear: () => setRiver("Semua") } : null,
  condition !== "Semua" ? { key: "condition", label: `Kondisi: ${condition}`, clear: () => setCondition("Semua") } : null,
  status !== "Semua" ? { key: "status", label: `Status: ${status}`, clear: () => setStatus("Semua") } : null,
].filter((x): x is { key: string; label: string; clear: () => void } => Boolean(x));



  const superstructures = useMemo(
    () => groupData(filtered.map((b) => b.tipeSa)),
    [filtered],
  );
  const componentStats = COMPONENTS.map((c) => {
    const values = filtered
      .map((b) => b.components.find((x) => x.name === c.name)?.code)
      .filter((v): v is string => Boolean(v));
    return {
      name: c.name,
      code0: values.filter((v) => v === "0").length,
      code1: values.filter((v) => v === "1").length,
      code2: values.filter((v) => v === "2").length,
      code3: values.filter((v) => v === "3").length,
      code4: values.filter((v) => v === "4").length,
      filled: values.length,
      missing: filtered.length - values.length,
    };
  });

  const dimensions = {
    lengthAverage: average(filtered.map((b) => b.panjang)),
    lengthMedian: median(filtered.map((b) => b.panjang)),
    widthAverage: average(filtered.map((b) => b.lebar)),
    widthMedian: median(filtered.map((b) => b.lebar)),
    spanAverage: average(filtered.map((b) => b.bentang)),
  };

  const attention = useMemo(() => {
    return [...filtered]
      .filter(
        (b) =>
          ["Rusak Berat", "Kritis"].includes(b.kondisi) ||
          b.kemantapan.toLowerCase() === "tidak mantap" ||
          b.status.toLowerCase() === "tidak beroperasi",
      )
      .map((b) => ({ bridge: b, priority: priorityScore(b) }))
      .sort((a, b) => b.priority.score - a.priority.score);
  }, [filtered]);
const autoInsight = useMemo(() => {
  if (!filtered.length) return "Tidak ada data jembatan yang cocok dengan filter aktif.";
  const topRiver = [...riverStats].sort((a, b) => b.riskPct - a.riskPct)[0];
  const nonOp = filtered.filter((b) => b.status.toLowerCase().includes("tidak"));
  const parts = [`${attention.length} dari ${filtered.length} jembatan memerlukan peninjauan prioritas`];
  if (topRiver && topRiver.berat + topRiver.kritis > 0) {
    parts.push(`dengan rasio risiko tertinggi di ${topRiver.name} (${fmt(topRiver.riskPct, 0)}%)`);
  }
  if (nonOp.length > 0) {
    parts.push(`serta ${nonOp.length} jembatan tidak beroperasi (${nonOp.map((b) => b.nama).slice(0, 2).join(", ")})`);
  }
  return parts.join(", ") + ".";
}, [filtered, attention.length, riverStats]);
  const decadeStats = useMemo(() => {
    const buckets = [
      { label: "< 1980", count: 0 },
      { label: "1980–1999", count: 0 },
      { label: "2000–2015", count: 0 },
      { label: "2016+", count: 0 },
      { label: "Belum Tercatat", count: 0 },
    ];
    filtered.forEach((b) => {
      const y = parseYear(b.tahun);
      if (!y) buckets[4].count += 1;
      else if (y < 1980) buckets[0].count += 1;
      else if (y <= 1999) buckets[1].count += 1;
      else if (y <= 2015) buckets[2].count += 1;
      else buckets[3].count += 1;
    });
    return buckets;
  }, [filtered]);
const coverage3D = useMemo(() => {
  const order = ["Kritis", "Rusak Berat", "Rusak Sedang", "Rusak Ringan", "Baik"];
  return order
    .map((label) => {
      const group = filtered.filter((b) => b.kondisi === label);
      const modeled = group.filter((b) => modelIds.has(b.id as never)).length;
      return { label, total: group.length, modeled, pct: pct(modeled, group.length) };
    })
    .filter((item) => item.total > 0);
}, [filtered, modelIds]);

const totalLengthMeters = useMemo(
  () => filtered.reduce((sum, b) => sum + (b.panjang ?? 0), 0),
  [filtered],
);
const sortedBridges = useMemo(() => {
  const rows = [...filtered];
  if (sortBy === "prioritas") {
    rows.sort((a, b) => priorityScore(b).score - priorityScore(a).score);
  } else if (sortBy === "nama") {
    rows.sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  } else if (sortBy === "wilayah") {
    rows.sort((a, b) => a.kemantren.localeCompare(b.kemantren, "id"));
  } else {
    const rank = (v: string) =>
      v === "Kritis" ? 4 : v === "Rusak Berat" ? 3 : v === "Rusak Sedang" ? 2 : v === "Rusak Ringan" ? 1 : 0;
    rows.sort((a, b) => rank(b.kondisi) - rank(a.kondisi));
  }
  return rows;
}, [filtered, sortBy]);
  const exportCsv = () => {
    const headers = [
      "ID",
      "Nama",
      "Kemantren",
      "Kelurahan",
      "Sungai",
      "Ruas Jalan",
      "Tahun",
      "Tipe Struktur Atas",
      "Kondisi",
      "Status Operasional",
      "Panjang (m)",
      "Lebar (m)",
      "Bentang",
      "Google Maps",
    ];
    const rows = filtered.map((b) =>
      [
        b.id,
        b.nama,
        b.kemantren,
        b.kelurahan,
        b.sungai,
        b.ruasJalan,
        b.tahun,
        b.tipeSa,
        b.kondisi,
        b.status,
        b.panjang ?? "",
        b.lebar ?? "",
        b.bentang ?? "",
        b.geotagging,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    );
    const blob = new Blob([[headers.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rekap-jembatan-lintas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const resetFilters = () => {
    setKemantren("Semua");
    setCondition("Semua");
    setStatus("Semua");
    setSearch("");
    setSortBy("kondisi");
    setRiver("Semua");
  };

  const tabs: { id: Tab; label: string; number: string }[] = [
    { id: "overview", label: "Overview", number: "01" },
    { id: "structure", label: "Kondisi & Struktur", number: "02" },
    { id: "spatial", label: "Geospasial & 3D", number: "03" },
    { id: "inventory", label: "Inventarisasi", number: "04" },
  ];

  return (
    <div className="statistika-page">
      <Header />

      {/* BACKGROUND NAVY — SELARAS DENGAN HALAMAN PEMODELAN 3D */}
      <div className="st-digital-twin-bg" aria-hidden="true">
        <div className="st-reference-grid" />
      </div>

      <main className="statistika-main">
        <header className="st-hero">
          <div className="st-hero-side">
            <span className="st-live">
              <i />
              {loading
                ? "Memuat Data"
                : `${filtered.length} Jembatan Terintegrasi`}
            </span>

            <small className="st-updated">
              <span className="st-updated-icon">◷</span>
              {updated ? `Diperbarui ${updated}` : "Menunggu pembaruan data"}
            </small>
          </div>
        </header>

        <section className="st-filter-panel">
  <div className="st-filter-title">
    <div>
      <strong>Filter &amp; Kontrol Data</strong>
    </div>
    <div className="st-filter-actions">
      <button className="st-text-button" onClick={resetFilters} type="button">Reset</button>
      <button className="st-util-btn" type="button" onClick={exportCsv} disabled={!filtered.length}>↓ CSV</button>
      <button className="st-util-btn" type="button" onClick={() => window.print()}>⎙ PDF</button>
      <button className="st-refresh-button" type="button" onClick={() => void loadData()} disabled={loading}>
        {loading ? "Memuat..." : "↻ Perbarui"}
      </button>
    </div>
  </div>

  <div className="st-filter-controls">
    <label>
      Kemantren
      <select value={kemantren} onChange={(e) => setKemantren(e.target.value)}>
        <option>Semua</option>
        {[...new Set(bridges.map((b) => b.kemantren))].filter((v) => v !== "Belum diisi").sort().map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
    <label>
      Kondisi
      <select value={condition} onChange={(e) => setCondition(e.target.value)}>
        <option>Semua</option>
        {[...new Set(bridges.map((b) => b.kondisi))].filter((v) => v !== "Belum diisi").sort().map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
    <label>
      Status operasional
      <select value={status} onChange={(e) => setStatus(e.target.value)}>
        <option>Semua</option>
        {[...new Set(bridges.map((b) => b.status))].filter((v) => v !== "Belum diisi").sort().map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
    <label>
      Koridor sungai
      <select value={river} onChange={(e) => setRiver(e.target.value)}>
        <option>Semua</option>
        {[...new Set(bridges.map((b) => b.sungai))].filter((v) => v !== "Belum diisi").sort().map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  </div>
</section>

{/* Auto-Insight Strip + Active Filter Chips */}
{!loading && (
  <div className="st-insight-bar">
    <span className="st-insight-dot" aria-hidden="true" />
    <p>{autoInsight}</p>
  </div>
)}

{activeFilters.length > 0 && (
  <div className="st-active-chips" aria-label="Filter aktif">
    {activeFilters.map((f) => (
      <button key={f.key} type="button" className="st-active-chip" onClick={f.clear}>
        <span>{f.label}</span>
        <b aria-hidden="true">×</b>
      </button>
    ))}
    <button type="button" className="st-chip-reset" onClick={resetFilters}>
      Hapus semua filter
    </button>
  </div>
)}


        {error && (
          <div className="st-error">
            <strong>Data belum dapat dimuat.</strong>
            <span>{error}</span>
            <button onClick={() => void loadData()}>Coba lagi</button>
          </div>
        )}

        <nav className="st-tabs" aria-label="Navigasi statistik">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={activeTab === tab.id ? "is-active" : ""}
              onClick={() => setActiveTab(tab.id)}
            >
              <span>{tab.number}</span>
              {tab.label}
            </button>
          ))}
        </nav>

        {activeTab === "overview" && (
          <section className="st-tab-content st-executive-overview">
            <div className="st-exec-kpis">
              <article className="st-exec-card st-exec-total">
                <span>Total Jembatan</span>
                <strong>{loading ? "…" : filtered.length}</strong>
                <small>Jembatan berdasarkan filter data</small>
              </article>
              <article className="st-exec-card st-exec-risk">
                <span>Perlu Peninjauan</span>
                <strong>{loading ? "…" : attention.length}</strong>
                <small>Jembatan berstatus kritis & rusak berat</small>
              </article>
              <article className="st-exec-card st-exec-stable">
                <span>Jembatan Berkondisi Mantap</span>
                <strong>
                  {loading ? "…" : `${fmt(pct(mantap, filtered.length))}%`}
                </strong>
                <small>
                  {mantap} dari {filtered.length} jembatan
                </small>
              </article>
              <article className="st-exec-card st-exec-spatial">
                <span>Jembatan 2D Terpetakan</span>
                <strong>
                  {loading ? "…" : `${fmt(pct(mapped, filtered.length), 0)}%`}
                </strong>
                <small>
                  {mapped} dari {filtered.length} jembatan
                </small>
              </article>
              <article className="st-exec-card st-exec-model">
                <span>Jembatan 3D Tervisualisasi</span>
                <strong>{loading ? "…" : modelInFilter}</strong>
                <small>Dari {MODEL_3D.length} model terdaftar</small>
              </article>
            </div>

            <div className="st-exec-grid">
              <article className="st-panel st-exec-condition-panel">
                <div className="st-panel-heading">
                  <div>
                    <span className="st-panel-kicker">KONDISI JEMBATAN</span>
                  </div>
                  <span className="st-panel-number">
                    {filtered.length} jembatan
                  </span>
                </div>
                <DonutChart
                  data={conditions}
                  total={filtered.length}
                  onSelect={(label) =>
                    setCondition((prev) => (prev === label ? "Semua" : label))
                  }
                />

                <div className="st-exec-condition-summary">
                  <span>
                    <i className="is-risk" />
                    Rusak berat + kritis
                  </span>
                  <strong>
                    {conditions
                      .filter((x) =>
                        ["Rusak Berat", "Kritis"].includes(x.label),
                      )
                      .reduce((sum, x) => sum + x.count, 0)}{" "}
                    jembatan
                  </strong>
                </div>
              </article>

              <article className="st-panel st-exec-region-panel">
                <div className="st-panel-heading">
                  <div>
                    <span className="st-panel-kicker">DISTRIBUSI JEMBATAN</span>
                  </div>
                  <span className="st-panel-number">
                    {regions.length} wilayah
                  </span>
                </div>

                <div className="st-exec-region-list">
                  {regions.map((item, index) => (
                    <div
                      key={item.label}
                      onClick={() =>
                        setKemantren((prev) =>
                          prev === item.label ? "Semua" : item.label,
                        )
                      }
                      className={`st-exec-region-row is-clickable ${kemantren === item.label ? "is-selected" : ""}`}
                    >
                      <div className="st-exec-region-meta">
                        <span>{String(index + 1).padStart(2, "0")}</span>
                        <strong>{item.label}</strong>
                        <b>
                          {item.count} jembatan{" "}
                          <em>{fmt(pct(item.count, filtered.length), 1)}%</em>
                        </b>
                      </div>
                      <div className="st-exec-region-track">
                        <i
                          style={{
                            width: `${pct(item.count, filtered.length)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                  {!regions.length && (
                    <p className="st-empty-inline">Belum ada data wilayah.</p>
                  )}
                </div>
              </article>

              <article className="st-panel st-exec-attention-panel">
                <div className="st-panel-heading">
                  <div>
                    <span className="st-panel-kicker">
                      TINDAK LANJUT JEMBATAN
                    </span>
                  </div>
                  <span className="st-panel-number st-exec-alert-number">
                    {attention.length} jembatan
                  </span>
                </div>
                <div className="st-exec-attention-list">
                  {attention.map(({ bridge: b, priority }) => {
                    const has3D = modelIds.has(b.id as never);
                    return (
                      <div key={b.id} className="st-action-item">
                        <span className="st-exec-alert-dot" />
                        <div className="st-action-main">
                          <strong>{b.nama}</strong>
                          <small>
                            {b.kemantren} · {b.kondisi} · {priority.reason}
                          </small>
                          <div className="st-priority-bar">
                            <i style={{ width: `${priority.score}%` }} />
                          </div>
                          <div className="st-action-links">
                            <Link
                              href={`/persebaran?jembatan=${encodeURIComponent(b.id)}`}
                              className="st-inline-link"
                            >
                              Peta 2D ↗
                            </Link>
                            {has3D && (
                              <Link
                                href="/pemodelan-3d"
                                className="st-inline-link is-3d"
                              >
                                Model 3D ↗
                              </Link>
                            )}
                            {b.geotagging && (
                              <a
                                href={b.geotagging}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="st-inline-link is-maps"
                              >
                                Maps ↗
                              </a>
                            )}
                          </div>
                        </div>
                        <div className="st-priority-badge">
                          <strong>{priority.score}</strong>
                          <small>{priority.label}</small>
                        </div>
                      </div>
                    );
                  })}

                  {!attention.length && (
                    <p className="st-empty-inline">
                      Tidak ada jembatan yang memenuhi indikator perhatian pada
                      filter ini.
                    </p>
                  )}
                </div>
              </article>
            </div>
            <div className="st-two-column">
              <article className="st-panel">
                <div className="st-panel-heading">
                  <div>
                    <span className="st-panel-kicker">
                      ANALISIS KORIDOR SUNGAI
                    </span>
                    <h2>Risiko Kondisi per Sungai</h2>
                  </div>
                  <span className="st-panel-number">
                    {riverStats.length} sungai
                  </span>
                </div>
                <div className="st-river-list">
                  {riverStats.map((r) => (
                    <div
                      key={r.name}
                      onClick={() =>
                        setRiver((prev) => (prev === r.name ? "Semua" : r.name))
                      }
                      className={`st-river-row is-clickable ${river === r.name ? "is-selected" : ""}`}
                    >
                      <div className="st-river-meta">
                        <strong>{r.name}</strong>
                        <span>
                          {r.total} jembatan ·{" "}
                          <em
                            className={
                              r.berat + r.kritis > 0 ? "is-risk-txt" : ""
                            }
                          >
                            {r.berat + r.kritis} berat/kritis (
                            {fmt(r.riskPct, 0)}%)
                          </em>
                        </span>
                      </div>
                      <div
                        className="st-river-stack"
                        role="img"
                        aria-label={`${r.name}: ${r.baik} baik, ${r.ringan} ringan, ${r.sedang} sedang, ${r.berat} berat, ${r.kritis} kritis`}
                      >
                        {r.baik > 0 && (
                          <i
                            className="c0"
                            style={{ width: `${pct(r.baik, r.total)}%` }}
                            title={`Baik: ${r.baik}`}
                          />
                        )}
                        {r.ringan > 0 && (
                          <i
                            className="c1"
                            style={{ width: `${pct(r.ringan, r.total)}%` }}
                            title={`Rusak Ringan: ${r.ringan}`}
                          />
                        )}
                        {r.sedang > 0 && (
                          <i
                            className="c2"
                            style={{ width: `${pct(r.sedang, r.total)}%` }}
                            title={`Rusak Sedang: ${r.sedang}`}
                          />
                        )}
                        {r.berat > 0 && (
                          <i
                            className="c3"
                            style={{ width: `${pct(r.berat, r.total)}%` }}
                            title={`Rusak Berat: ${r.berat}`}
                          />
                        )}
                        {r.kritis > 0 && (
                          <i
                            className="c4"
                            style={{ width: `${pct(r.kritis, r.total)}%` }}
                            title={`Kritis: ${r.kritis}`}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </article>

              <article className="st-panel">
                <div className="st-panel-heading">
                  <div>
                    <span className="st-panel-kicker">TIPOLOGI KONSTRUKSI</span>
                    <h2>Tipe Struktur Atas</h2>
                  </div>
                  <span className="st-panel-number">
                    {superstructures.length} tipe
                  </span>
                </div>
                <div className="st-exec-region-list">
                  {superstructures.slice(0, 7).map((item) => (
                    <div className="st-exec-region-row" key={item.label}>
                      <div className="st-exec-region-meta">
                        <span>•</span>
                        <strong>{item.label}</strong>
                        <b>
                          {item.count}{" "}
                          <em>{fmt(pct(item.count, filtered.length), 1)}%</em>
                        </b>
                      </div>
                      <div className="st-exec-region-track">
                        <i
                          style={{
                            width: `${pct(item.count, filtered.length)}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            </div>
          </section>
        )}

        {activeTab === "structure" && (
          <section className="st-tab-content">
            <div className="st-two-column">
              <article className="st-panel st-operational-panel">
                <div className="st-panel-heading">
                  <div>
                    <span className="st-panel-kicker">STATUS OPERASIONAL</span>
                    <h2>Status jembatan</h2>
                  </div>
                  <span className="st-panel-number">
                    {filtered.length} jembatan
                  </span>
                </div>

                <div className="st-status-cards">
                  <div>
                    <strong>{operating}</strong>
                    <span>Beroperasi</span>
                    <small>
                      {fmt(pct(operating, filtered.length), 1)}% dari total
                    </small>
                  </div>

                  <div className="is-warning">
                    <strong>{notOperating}</strong>
                    <span>Tidak beroperasi</span>
                    <small>
                      {fmt(pct(notOperating, filtered.length), 1)}% dari total
                    </small>
                  </div>
                </div>

                <div
                  className="st-stacked-track"
                  role="img"
                  aria-label={`${operating} jembatan beroperasi dan ${notOperating} tidak beroperasi`}
                >
                  <i style={{ width: `${pct(operating, filtered.length)}%` }} />
                  <b
                    style={{ width: `${pct(notOperating, filtered.length)}%` }}
                  />
                </div>

                <div className="st-operational-legend">
                  <span>
                    <i className="is-operating" />
                    Beroperasi
                  </span>
                  <span>
                    <i className="is-not-operating" />
                    Tidak beroperasi
                  </span>
                </div>

                <div className="st-operational-summary">
                  <span>Ringkasan operasional</span>
                  <strong>
                    {operating} dari {filtered.length} jembatan beroperasi
                  </strong>
                  <p>
                    {notOperating > 0
                      ? `${notOperating} jembatan tercatat tidak beroperasi dan memerlukan perhatian.`
                      : "Seluruh jembatan dalam filter tercatat beroperasi."}
                  </p>
                </div>
              </article>

              <article className="st-panel">
                <div className="st-panel-heading">
                  <div>
                    <span className="st-panel-kicker">INDIKATOR PERHATIAN</span>
                    <h2>Jembatan yang perlu ditinjau</h2>
                  </div>
                  <span className="st-panel-number">
                    {attention.length} jembatan
                  </span>
                </div>
                {attention.length ? (
                  <div className="st-attention-list">
                    {attention.map(({ bridge: b, priority }) => (
                      <div key={b.id}>
                        <strong>{b.nama}</strong>
                        <span>{b.kemantren}</span>
                        <em>
                          Skor {priority.score} · {b.kondisi}
                        </em>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="st-empty-inline">
                    Tidak ada jembatan yang memenuhi indikator pada filter ini.
                  </p>
                )}
              </article>
            </div>
            <article className="st-panel st-table-panel">
              <div className="st-panel-heading">
                <div>
                  <span className="st-panel-kicker">KONDISI KOMPONEN</span>
                  <h2>Rekap kondisi konstruksi</h2>
                </div>
                <span className="st-panel-number">
                  {filtered.length} jembatan
                </span>
              </div>
              <div className="st-table-wrap">
                <table className="st-table">
                  <thead>
                    <tr>
                      <th>Komponen</th>
                      <th>Kode 0</th>
                      <th>Kode 1</th>
                      <th>Kode 2</th>
                      <th>Kode 3</th>
                      <th>Kode 4</th>
                      <th>Terisi</th>
                      <th>Kosong</th>
                      <th>Kelengkapan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {componentStats.map((item) => (
                      <tr key={item.name}>
                        <td>
                          <strong>{item.name}</strong>
                        </td>
                        <td
                          style={heatCellStyle(
                            item.code0,
                            filtered.length,
                            "22, 163, 74",
                          )}
                        >
                          {item.code0}
                        </td>
                        <td
                          style={heatCellStyle(
                            item.code1,
                            filtered.length,
                            "234, 179, 8",
                          )}
                        >
                          {item.code1}
                        </td>
                        <td
                          style={heatCellStyle(
                            item.code2,
                            filtered.length,
                            "56, 189, 248",
                          )}
                        >
                          {item.code2}
                        </td>
                        <td
                          style={heatCellStyle(
                            item.code3,
                            filtered.length,
                            "249, 115, 22",
                          )}
                        >
                          {item.code3}
                        </td>
                        <td
                          style={heatCellStyle(
                            item.code4,
                            filtered.length,
                            "239, 68, 68",
                          )}
                        >
                          {item.code4}
                        </td>

                        <td
                          style={{
                            color: item.code3 > 0 ? "#fdba74" : undefined,
                            fontWeight: item.code3 > 0 ? 700 : undefined,
                          }}
                        >
                          {item.code3}
                        </td>
                        <td
                          style={{
                            color: item.code4 > 0 ? "#fca5a5" : undefined,
                            fontWeight: item.code4 > 0 ? 700 : undefined,
                          }}
                        >
                          {item.code4}
                        </td>
                        <td>{item.filled}</td>
                        <td>{item.missing}</td>
                        <td>
                          <div className="st-completion">
                            <span>
                              <i
                                style={{
                                  width: `${pct(item.filled, filtered.length)}%`,
                                }}
                              />
                            </span>
                            {fmt(pct(item.filled, filtered.length), 0)}%
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="st-footnote">
                Rekap ditampilkan berdasarkan kode kondisi 0–4 yang tersimpan
                pada data inventaris (0 Baik, 1 Rusak Ringan, 2 Rusak Sedang, 3
                Rusak Berat, 4 Kritis). Nilai kosong tidak dihitung sebagai
                kondisi.
              </p>
            </article>
            <article className="st-panel">
  <div className="st-panel-heading">
    <div>
      <span className="st-panel-kicker">USIA ASET &amp; AUDIT DATA</span>
      <h2>Distribusi Dekade Bangun</h2>
    </div>
    <span className="st-panel-number">{filtered.length} jembatan</span>
  </div>

  <div className="st-exec-region-list">
    {decadeStats.map((d) => (
      <div className="st-exec-region-row" key={d.label}>
        <div className="st-exec-region-meta">
          <span>•</span>
          <strong>{d.label}</strong>
          <b>
            {d.count} jembatan{" "}
            <em>{fmt(pct(d.count, filtered.length), 1)}%</em>
          </b>
        </div>
        <div className="st-exec-region-track">
          <i
            style={{
              width: `${pct(d.count, filtered.length)}%`,
              background: d.label === "Belum Tercatat"
                ? "linear-gradient(90deg, #64748b, #94a3b8)"
                : d.label === "< 1980"
                  ? "linear-gradient(90deg, #f97316, #ef4444)"
                  : undefined,
            }}
          />
        </div>
      </div>
    ))}
  </div>

  {(decadeStats.find((d) => d.label === "Belum Tercatat")?.count ?? 0) > 0 && (
    <p className="st-gap-note">
      <strong>Audit Kelengkapan Data:</strong>{" "}
      {decadeStats.find((d) => d.label === "Belum Tercatat")?.count} jembatan belum memiliki atribut tahun bangun resmi.
    </p>
  )}
</article>

          </section>
        )}

        {activeTab === "spatial" && (
          <section className="st-tab-content">
            <div className="st-two-column st-spatial-grid">
              <article className="st-panel">
                <div className="st-panel-heading">
                  <div>
                    <span className="st-panel-kicker">
                      DIMENSI INVENTARISASI
                    </span>
                    <h2>Karakteristik dimensi jembatan</h2>
                  </div>
                </div>
                <div className="st-dimension-list">
                  <div>
                    <span>Rata-rata panjang</span>
                    <strong>
                      {fmt(dimensions.lengthAverage)} <small>m</small>
                    </strong>
                    <em>Median {fmt(dimensions.lengthMedian)} m</em>
                  </div>
                  <div>
                    <span>Rata-rata lebar</span>
                    <strong>
                      {fmt(dimensions.widthAverage)} <small>m</small>
                    </strong>
                    <em>Median {fmt(dimensions.widthMedian)} m</em>
                  </div>
                  <div>
                    <span>Rata-rata jumlah bentang</span>
                    <strong>
                      {fmt(dimensions.spanAverage)} <small>bentang</small>
                    </strong>
                    <em>Berdasarkan atribut yang tersedia</em>
                  </div>
                </div>
              </article>
              <article className="st-panel">
                <div className="st-panel-heading">
                  <div>
                    <span className="st-panel-kicker">DAFTAR MODEL 3D</span>
                    <h2>Pencocokan model</h2>
                  </div>
                  <span className="st-panel-number">
                    {MODEL_3D.length} model
                  </span>
                </div>
                <div className="st-model-list">
                  {MODEL_3D.map((item, index) => {
                    const matched =
                      item.id !== null && bridges.some((b) => b.id === item.id);
                    const bridge = bridges.find((b) => b.id === item.id);
                    return (
                      <div key={item.name}>
                        <span>{String(index + 1).padStart(2, "0")}</span>
                        <strong>{item.name}</strong>
                        <small>
                          {bridge?.nama ?? "Belum cocok dengan GeoJSON"}
                        </small>
                        <em className={matched ? "is-matched" : "is-pending"}>
                          {matched ? "Terhubung" : "Perlu cocok"}
                        </em>
                      </div>
                    );
                  })}
                </div>
                <p className="st-footnote">
                  Daftar ini mengikuti konfigurasi model 3D pada halaman
                  statistik. Model tanpa ID pasangan tidak dihitung sebagai
                  jembatan yang telah terhubung.
                </p>
              </article>
            </div>
            <div className="st-two-column">
  <article className="st-panel">
    <div className="st-panel-heading">
      <div>
        <span className="st-panel-kicker">KORELASI GEOMETRI</span>
        <h2>Sebaran Panjang × Lebar</h2>
      </div>
      <span className="st-panel-number">
        {filtered.filter((b) => b.panjang !== null && b.lebar !== null).length} titik
      </span>
    </div>

    {(() => {
      const pts = filtered.filter((b) => b.panjang !== null && b.lebar !== null) as (Bridge & { panjang: number; lebar: number })[];
      const maxX = Math.max(10, ...pts.map((p) => p.panjang));
      const maxY = Math.max(5, ...pts.map((p) => p.lebar));
      return (
        <svg className="st-scatter-svg" viewBox="0 0 420 220" role="img" aria-label="Sebaran panjang dan lebar jembatan">
          {[0.25, 0.5, 0.75, 1].map((t) => (
            <g key={t}>
              <line x1="42" y1={188 - t * 164} x2="404" y2={188 - t * 164} stroke="rgba(148,194,224,0.12)" />
              <text x="36" y={192 - t * 164} textAnchor="end" fontSize="9" fill="#8ea6bf">
                {Math.round(t * maxY)}m
              </text>
              <line x1={42 + t * 362} y1="24" x2={42 + t * 362} y2="188" stroke="rgba(148,194,224,0.08)" />
              <text x={42 + t * 362} y="204" textAnchor="middle" fontSize="9" fill="#8ea6bf">
                {Math.round(t * maxX)}m
              </text>
            </g>
          ))}
          <text x="223" y="217" textAnchor="middle" fontSize="9.5" fill="#cbd5e1">Panjang Jembatan (m)</text>
          {pts.map((b) => {
            const cx = 42 + (b.panjang / maxX) * 362;
            const cy = 188 - (b.lebar / maxY) * 164;
            return (
              <circle
                key={b.id}
                cx={cx}
                cy={cy}
                r={modelIds.has(b.id as never) ? 6 : 4.5}
                fill={conditionColor(b.kondisi)}
                stroke={modelIds.has(b.id as never) ? "#ffc747" : "rgba(255,255,255,0.45)"}
                strokeWidth={modelIds.has(b.id as never) ? 2 : 1}
                opacity="0.9"
              >
                <title>{`${b.nama} (${b.sungai})\nPanjang: ${fmt(b.panjang)} m · Lebar: ${fmt(b.lebar)} m\nKondisi: ${b.kondisi}${modelIds.has(b.id as never) ? " · Ada Model 3D" : ""}`}</title>
              </circle>
            );
          })}
        </svg>
      );
    })()}
    <p className="st-footnote">Arahkan kursor ke titik untuk detail. Lingkaran bertepi kuning menandakan jembatan sudah memiliki model 3D Revit.</p>
  </article>

  <article className="st-panel">
    <div className="st-panel-heading">
      <div>
        <span className="st-panel-kicker">PRIORITAS PEMODELAN BIM</span>
        <h2>Cakupan Model 3D per Kondisi</h2>
      </div>
      <span className="st-panel-number">{modelInFilter}/{filtered.length} terpetakan 3D</span>
    </div>

    <div className="st-exec-region-list">
      {coverage3D.map((item) => (
        <div className="st-exec-region-row" key={item.label}>
          <div className="st-exec-region-meta">
            <i style={{ width: 9, height: 9, borderRadius: "50%", background: conditionColor(item.label), display: "inline-block" }} />
            <strong>{item.label}</strong>
            <b>
              {item.modeled}/{item.total} model <em>{fmt(item.pct, 0)}%</em>
            </b>
          </div>
          <div className="st-exec-region-track">
            <i
              style={{
                width: `${item.pct}%`,
                background: conditionColor(item.label),
              }}
            />
          </div>
        </div>
      ))}
    </div>
  </article>
</div>

          </section>
        )}

        {activeTab === "inventory" && (
          <section className="st-tab-content">
            <article className="st-panel st-register-panel">
  <div className="st-register-toolbar">
    <label className="st-search">
      <span>⌕</span>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Cari nama jembatan, sungai, ruas jalan, atau kemantren..."
      />
    </label>
    <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
      <option value="prioritas">Urutkan: Prioritas tertinggi</option>
      <option value="kondisi">Urutkan: Kondisi</option>
      <option value="nama">Urutkan: Nama</option>
      <option value="wilayah">Urutkan: Wilayah</option>
    </select>
  </div>

  <div className="st-table-wrap">
    <table className="st-table st-register-table">
      <thead>
        <tr>
          <th>Nama jembatan</th>
          <th>Wilayah / Sungai</th>
          <th>Kondisi</th>
          <th>Skor Prioritas</th>
          <th>Panjang</th>
          <th>Aksi &amp; 3D</th>
        </tr>
      </thead>
      <tbody>
        {sortedBridges.map((b) => {
          const prio = priorityScore(b);
          return (
            <tr key={b.id}>
              <td>
                <strong>{b.nama}</strong>
                <small>ID {b.id} · {b.ruasJalan}</small>
              </td>
              <td>
                <strong>{b.kemantren}</strong>
                <small>{b.sungai}</small>
              </td>
              <td>
                <span className="st-condition-pill" data-condition={b.kondisi}>
                  {b.kondisi}
                </span>
              </td>
              <td>
                <span className={`st-prio-pill ${prio.score >= 70 ? "is-high" : prio.score >= 45 ? "is-mid" : ""}`}>
                  {prio.score}
                </span>
              </td>
              <td>{fmt(b.panjang)} m</td>
              <td>
                <div className="st-action-links" style={{ marginTop: 0 }}>
                  <Link href={`/persebaran?jembatan=${encodeURIComponent(b.id)}`} className="st-inline-link">2D ↗</Link>
                  {modelIds.has(b.id as never) && (
                    <Link href="/pemodelan-3d" className="st-inline-link is-3d">3D ↗</Link>
                  )}
                  {b.geotagging && (
                    <a href={b.geotagging} target="_blank" rel="noopener noreferrer" className="st-inline-link is-maps">Maps ↗</a>
                  )}
                </div>
              </td>
            </tr>
          );
        })}
        {!sortedBridges.length && (
          <tr>
            <td colSpan={6} className="st-no-data">Tidak ada data yang sesuai dengan filter.</td>
          </tr>
        )}
      </tbody>
    </table>
  </div>

  <div className="st-register-footer">
    Menampilkan {sortedBridges.length} dari {bridges.length} jembatan · Total panjang terfilter:{" "}
    <strong style={{ color: "#ffc747" }}>{fmt(totalLengthMeters, 1)} m</strong>
  </div>
</article>

          </section>
        )}

        <footer className="st-footer">
          <span>
            {updated ? `Terakhir diperbarui ${updated}` : "Menunggu data"}
          </span>
          <span>Sumber: Inventarisasi LINTAS</span>
        </footer>
      </main>
    </div>
  );
}
