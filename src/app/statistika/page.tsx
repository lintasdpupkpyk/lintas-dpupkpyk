 "use client";

import Header from "@/components/Header";
import { useCallback, useEffect, useMemo, useState } from "react";
import "./statistika.css";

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
  id: string; nama: string; kemantren: string; kelurahan: string; tahun: string;
  status: string; kondisi: string; kemantapan: string;
  panjang: number | null; lebar: number | null; bentang: number | null;
  longitude: number | null; latitude: number | null;
  components: { name: string; type: string; code: string }[];
};
type Tab = "overview" | "structure" | "spatial" | "inventory";

function getText(p: Raw, key: string): string {
  const value = p[key] ?? p[key.toUpperCase()];
  if (value === null || value === undefined || String(value).trim() === "" || String(value).toLowerCase() === "null") return "";
  return String(value).trim();
}
function getNumber(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === "" || String(value).toLowerCase() === "null") return null;
  const n = Number(String(value).trim().replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
function normalize(feature: any, index: number): Bridge {
  const p: Raw = feature.properties ?? {};
  const id = getText(p, "id") || String(feature.id ?? index + 1);
  return {
    id, nama: getText(p, "nama") || `Jembatan ${index + 1}`,
    kemantren: getText(p, "kemantren") || "Belum diisi",
    kelurahan: getText(p, "kelurahan") || "Belum diisi",
    tahun: getText(p, "tahun") || "Belum diisi",
    status: getText(p, "status_op") || "Belum diisi",
    kondisi: getText(p, "kondisi") || "Belum diisi",
    kemantapan: getText(p, "kemantapan") || "Belum diisi",
    panjang: getNumber(p.panjang), lebar: getNumber(p.lebar), bentang: getNumber(p.bentang),
    longitude: getNumber(p.longitude), latitude: getNumber(p.latitude),
    components: COMPONENTS.map(c => ({ name: c.name, type: c.type ? getText(p, c.type) : "", code: getText(p, c.condition) })),
  };
}
function fmt(value: number | null, digits = 1) {
  if (value === null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: digits }).format(value);
}
function pct(value: number, total: number) { return total ? value / total * 100 : 0; }
function average(values: (number | null)[]) {
  const valid = values.filter((v): v is number => v !== null);
  return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
}
function median(values: (number | null)[]) {
  const valid = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (!valid.length) return null;
  const m = Math.floor(valid.length / 2);
  return valid.length % 2 ? valid[m] : (valid[m - 1] + valid[m]) / 2;
}
function groupData(values: string[]) {
  const counts = new Map<string, number>();
  values.forEach(v => counts.set(v || "Belum diisi", (counts.get(v || "Belum diisi") ?? 0) + 1));
  return [...counts.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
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

function DonutChart({ data, total }: { data: { label: string; count: number }[]; total: number }) {
  let cursor = 0;
  const stops = data.map(item => {
    const start = pct(cursor, total); cursor += item.count;
    return `${conditionColor(item.label)} ${start}% ${pct(cursor, total)}%`;
  }).join(", ");
  return (
    <div className="st-donut-layout">
      <div className="st-donut" style={{ background: total ? `conic-gradient(${stops})` : "#e8eef4" }}>
        <div><strong>{total}</strong></div>
      </div>
      <div className="st-donut-legend">
        {data.map(item => <div key={item.label}>
          <i style={{ background: conditionColor(item.label) }} />
          <span>{item.label}</span><strong>{item.count}</strong>
          <small>{fmt(pct(item.count, total), 1)}%</small>
        </div>)}
        {!data.length && <p className="st-empty-inline">Belum ada data kondisi.</p>}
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

  const loadData = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(DATA_URL, { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const json = await response.json();
      if (!Array.isArray(json.features)) throw new Error("Format GeoJSON tidak valid.");
      setBridges(json.features.map(normalize));
      setUpdated(new Date().toLocaleString("id-ID"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengambil data GeoJSON.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bridges.filter(b =>
      (kemantren === "Semua" || b.kemantren === kemantren) &&
      (condition === "Semua" || b.kondisi === condition) &&
      (status === "Semua" || b.status === status) &&
      (!q || [b.nama, b.kelurahan, b.kemantren].some(v => v.toLowerCase().includes(q)))
    );
  }, [bridges, kemantren, condition, status, search]);

  const conditions = useMemo(() => groupData(filtered.map(b => b.kondisi)), [filtered]);
  const regions = useMemo(() => groupData(filtered.map(b => b.kemantren)), [filtered]);
  const operating = filtered.filter(b => b.status.toLowerCase() === "beroperasi").length;
  const notOperating = filtered.filter(b => b.status.toLowerCase() === "tidak beroperasi").length;
  const mantap = filtered.filter(b => b.kemantapan.toLowerCase() === "mantap").length;
  const mapped = filtered.filter(b => b.longitude !== null && b.latitude !== null).length;

  const modelIds = new Set(MODEL_3D.filter(m => m.id !== null).map(m => m.id));
  const matchedModelCount = MODEL_3D.filter(m => m.id !== null && bridges.some(b => b.id === m.id)).length;
  const modelInFilter = filtered.filter(b => modelIds.has(b.id as never)).length;

  const componentStats = COMPONENTS.map(c => {
    const values = filtered.map(b => b.components.find(x => x.name === c.name)?.code).filter((v): v is string => Boolean(v));
    return { name: c.name, good: values.filter(v => v === "0").length, code1: values.filter(v => v === "1").length,
      code2: values.filter(v => v === "2").length, other: values.filter(v => !["0", "1", "2"].includes(v)).length,
      filled: values.length, missing: filtered.length - values.length };
  });

  const dimensions = {
    lengthAverage: average(filtered.map(b => b.panjang)), lengthMedian: median(filtered.map(b => b.panjang)),
    widthAverage: average(filtered.map(b => b.lebar)), widthMedian: median(filtered.map(b => b.lebar)),
    spanAverage: average(filtered.map(b => b.bentang)),
  };

  const attention = [...filtered].filter(b =>
    ["Rusak Berat", "Kritis"].includes(b.kondisi) ||
    b.kemantapan.toLowerCase() === "tidak mantap" ||
    b.status.toLowerCase() === "tidak beroperasi"
  ).sort((a, b) => {
    const rank = (v: string) => v === "Kritis" ? 4 : v === "Rusak Berat" ? 3 : v === "Rusak Sedang" ? 2 : v === "Rusak Ringan" ? 1 : 0;
    return rank(b.kondisi) - rank(a.kondisi);
  });

  const sortedBridges = useMemo(() => {
    const rows = [...filtered];
    if (sortBy === "nama") rows.sort((a, b) => a.nama.localeCompare(b.nama, "id"));
    else if (sortBy === "wilayah") rows.sort((a, b) => a.kemantren.localeCompare(b.kemantren, "id"));
    else {
      const rank = (v: string) => v === "Kritis" ? 4 : v === "Rusak Berat" ? 3 : v === "Rusak Sedang" ? 2 : v === "Rusak Ringan" ? 1 : 0;
      rows.sort((a, b) => rank(b.kondisi) - rank(a.kondisi));
    }
    return rows;
  }, [filtered, sortBy]);

  const resetFilters = () => { setKemantren("Semua"); setCondition("Semua"); setStatus("Semua"); setSearch(""); setSortBy("kondisi"); };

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
      {loading ? "Memuat Data" : `${filtered.length} Jembatan Terintegrasi`}
    </span>

    <small className="st-updated">
      <span className="st-updated-icon">◷</span>
      {updated ? `Diperbarui ${updated}` : "Menunggu pembaruan data"}
    </small>
  </div>
</header>

        <section className="st-filter-panel">
          <div className="st-filter-title">
            <div><strong>Filter data</strong></div>
            <button className="st-text-button" onClick={resetFilters} type="button">Reset filter</button>
          </div>
          <div className="st-filter-controls">
            <label>Kemantren<select value={kemantren} onChange={e => setKemantren(e.target.value)}>
              <option>Semua</option>{[...new Set(bridges.map(b => b.kemantren))].filter(v => v !== "Belum diisi").sort().map(v => <option key={v}>{v}</option>)}
            </select></label>
            <label>Kondisi<select value={condition} onChange={e => setCondition(e.target.value)}>
              <option>Semua</option>{[...new Set(bridges.map(b => b.kondisi))].filter(v => v !== "Belum diisi").sort().map(v => <option key={v}>{v}</option>)}
            </select></label>
            <label>Status operasional<select value={status} onChange={e => setStatus(e.target.value)}>
              <option>Semua</option>{[...new Set(bridges.map(b => b.status))].filter(v => v !== "Belum diisi").sort().map(v => <option key={v}>{v}</option>)}
            </select></label>
            <button className="st-refresh-button" type="button" onClick={() => void loadData()} disabled={loading}>{loading ? "Memuat..." : "↻ Perbarui"}</button>
          </div>
        </section>

        {error && <div className="st-error"><strong>Data belum dapat dimuat.</strong><span>{error}</span><button onClick={() => void loadData()}>Coba lagi</button></div>}

        <nav className="st-tabs" aria-label="Navigasi statistik">
          {tabs.map(tab => <button key={tab.id} type="button" className={activeTab === tab.id ? "is-active" : ""} onClick={() => setActiveTab(tab.id)}>
            <span>{tab.number}</span>{tab.label}
          </button>)}
        </nav>

        {activeTab === "overview" && <section className="st-tab-content st-executive-overview">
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
              <strong>{loading ? "…" : `${fmt(pct(mantap, filtered.length))}%`}</strong>
              <small>{mantap} dari {filtered.length} jembatan</small>
            </article>
            <article className="st-exec-card st-exec-spatial">
              <span>Jembatan 2D Terpetakan</span>
              <strong>{loading ? "…" : `${fmt(pct(mapped, filtered.length), 0)}%`}</strong>
              <small>{mapped} dari {filtered.length} jembatan</small>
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
                <div><span className="st-panel-kicker">KONDISI JEMBATAN</span></div>
                <span className="st-panel-number">{filtered.length} jembatan</span>
              </div>
              <DonutChart data={conditions} total={filtered.length} />
              <div className="st-exec-condition-summary">
                <span><i className="is-risk" />Rusak berat + kritis</span>
                <strong>{conditions.filter(x => ["Rusak Berat", "Kritis"].includes(x.label)).reduce((sum, x) => sum + x.count, 0)} jembatan</strong>
              </div>
            </article>

            <article className="st-panel st-exec-region-panel">
              <div className="st-panel-heading">
                <div><span className="st-panel-kicker">DISTRIBUSI JEMBATAN</span></div>
                <span className="st-panel-number">{regions.length} wilayah</span>
              </div>

<div className="st-exec-region-list">
  {regions.map((item, index) => (
    <div className="st-exec-region-row" key={item.label}>
      <div className="st-exec-region-meta">
        <span>{String(index + 1).padStart(2, "0")}</span>
        <strong>{item.label}</strong>
        <b>
          {item.count} jembatan{" "}
          <em>{fmt(pct(item.count, filtered.length), 1)}%</em>
        </b>
      </div>
      <div className="st-exec-region-track">
        <i style={{ width: `${pct(item.count, filtered.length)}%` }} />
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
                <div><span className="st-panel-kicker">TINDAK LANJUT JEMBATAN</span></div>
                <span className="st-panel-number st-exec-alert-number">{attention.length} jembatan</span>
              </div>
<div className="st-exec-attention-list">
  {attention.map(b => (
    <div key={b.id}>
      <span className="st-exec-alert-dot" />
      <div>
        <strong>{b.nama}</strong>
        <small>{b.kemantren} · {b.kondisi}</small>
      </div>
      <em>
        {b.status.toLowerCase() === "tidak beroperasi"
          ? "Tidak beroperasi"
          : b.kondisi}
      </em>
    </div>
  ))}

  {!attention.length && (
    <p className="st-empty-inline">
      Tidak ada jembatan yang memenuhi indikator perhatian pada filter ini.
    </p>
  )}
</div>
            </article>
          </div>

        </section>}

        {activeTab === "structure" && <section className="st-tab-content">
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
      <small>{fmt(pct(operating, filtered.length), 1)}% dari total</small>
    </div>

    <div className="is-warning">
      <strong>{notOperating}</strong>
      <span>Tidak beroperasi</span>
      <small>{fmt(pct(notOperating, filtered.length), 1)}% dari total</small>
    </div>
  </div>

  <div
    className="st-stacked-track"
    role="img"
    aria-label={`${operating} jembatan beroperasi dan ${notOperating} tidak beroperasi`}
  >
    <i style={{ width: `${pct(operating, filtered.length)}%` }} />
    <b style={{ width: `${pct(notOperating, filtered.length)}%` }} />
  </div>

  <div className="st-operational-legend">
    <span><i className="is-operating" />Beroperasi</span>
    <span><i className="is-not-operating" />Tidak beroperasi</span>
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
              <div className="st-panel-heading"><div><span className="st-panel-kicker">INDIKATOR PERHATIAN</span><h2>Jembatan yang perlu ditinjau</h2></div><span className="st-panel-number">{attention.length} jembatan</span></div>
              {attention.length ? <div className="st-attention-list">{attention.map(b => <div key={b.id}><strong>{b.nama}</strong><span>{b.kemantren}</span><em>{b.kondisi}</em></div>)}</div> : <p className="st-empty-inline">Tidak ada jembatan yang memenuhi indikator pada filter ini.</p>}
            </article>
          </div>
          <article className="st-panel st-table-panel">
            <div className="st-panel-heading"><div><span className="st-panel-kicker">KONDISI KOMPONEN</span><h2>Rekap kondisi konstruksi</h2></div><span className="st-panel-number">{filtered.length} jembatan</span></div>
            <div className="st-table-wrap"><table className="st-table"><thead><tr><th>Komponen</th><th>Kode 0</th><th>Kode 1</th><th>Kode 2</th><th>Terisi</th><th>Kosong</th><th>Kelengkapan</th></tr></thead><tbody>
              {componentStats.map(item => <tr key={item.name}><td><strong>{item.name}</strong></td><td>{item.good}</td><td>{item.code1}</td><td>{item.code2}</td><td>{item.filled}</td><td>{item.missing}</td><td><div className="st-completion"><span><i style={{ width: `${pct(item.filled, filtered.length)}%` }} /></span>{fmt(pct(item.filled, filtered.length), 0)}%</div></td></tr>)}
            </tbody></table></div>
            <p className="st-footnote">
  Rekap ditampilkan berdasarkan kode kondisi yang tersimpan pada data inventaris.
  Interpretasi kode 0, 1, dan 2 perlu mengikuti kamus data resmi.
  Nilai kosong tidak dihitung sebagai kondisi.
</p>
          </article>
        </section>}

        {activeTab === "spatial" && <section className="st-tab-content">

          <div className="st-two-column st-spatial-grid">
            <article className="st-panel">
              <div className="st-panel-heading"><div><span className="st-panel-kicker">DIMENSI INVENTARISASI</span><h2>Karakteristik dimensi jembatan</h2></div></div>
              <div className="st-dimension-list">
                <div><span>Rata-rata panjang</span><strong>{fmt(dimensions.lengthAverage)} <small>m</small></strong><em>Median {fmt(dimensions.lengthMedian)} m</em></div>
                <div><span>Rata-rata lebar</span><strong>{fmt(dimensions.widthAverage)} <small>m</small></strong><em>Median {fmt(dimensions.widthMedian)} m</em></div>
                <div><span>Rata-rata jumlah bentang</span><strong>{fmt(dimensions.spanAverage)} <small>bentang</small></strong><em>Berdasarkan atribut yang tersedia</em></div>
              </div>
            </article>
            <article className="st-panel">
              <div className="st-panel-heading"><div><span className="st-panel-kicker">DAFTAR MODEL 3D</span><h2>Pencocokan model</h2></div><span className="st-panel-number">{MODEL_3D.length} model</span></div>
              <div className="st-model-list">{MODEL_3D.map((item, index) => {
                const matched = item.id !== null && bridges.some(b => b.id === item.id);
                const bridge = bridges.find(b => b.id === item.id);
                return <div key={item.name}><span>{String(index + 1).padStart(2, "0")}</span><strong>{item.name}</strong><small>{bridge?.nama ?? "Belum cocok dengan GeoJSON"}</small><em className={matched ? "is-matched" : "is-pending"}>{matched ? "Terhubung" : "Perlu cocok"}</em></div>;
              })}</div>
              <p className="st-footnote">Daftar ini mengikuti konfigurasi model 3D pada halaman statistik. Model tanpa ID pasangan tidak dihitung sebagai jembatan yang telah terhubung.</p>
            </article>
          </div>
        </section>}

        {activeTab === "inventory" && <section className="st-tab-content">
        
          <article className="st-panel st-register-panel">
            <div className="st-register-toolbar">
              <label className="st-search"><span>⌕</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari nama jembatan, kelurahan, atau Kemantren..." /></label>
              <select value={sortBy} onChange={e => setSortBy(e.target.value)}><option value="kondisi">Urutkan: kondisi</option><option value="nama">Urutkan: nama</option><option value="wilayah">Urutkan: wilayah</option></select>
            </div>
            <div className="st-table-wrap"><table className="st-table st-register-table"><thead><tr><th>Nama jembatan</th><th>Kemantren</th><th>Kelurahan</th><th>Kondisi</th><th>Operasional</th><th>Kemantapan</th><th>Panjang</th><th>Model 3D</th></tr></thead><tbody>
              {sortedBridges.map(b => <tr key={b.id}><td><strong>{b.nama}</strong><small>ID {b.id}</small></td><td>{b.kemantren}</td><td>{b.kelurahan}</td><td><span className="st-condition-pill" data-condition={b.kondisi}>{b.kondisi}</span></td><td>{b.status}</td><td>{b.kemantapan}</td><td>{fmt(b.panjang)} m</td><td><span className={`st-model-pill ${modelIds.has(b.id as never) ? "is-matched" : "is-pending"}`}>{modelIds.has(b.id as never) ? "Tersedia" : "—"}</span></td></tr>)}
              {!sortedBridges.length && <tr><td colSpan={8} className="st-no-data">Tidak ada data yang sesuai dengan filter.</td></tr>}
            </tbody></table></div>
            <div className="st-register-footer">Menampilkan {sortedBridges.length} dari {bridges.length} jembatan</div>
          </article>
        </section>}

        <footer className="st-footer"><span>{updated ? `Terakhir diperbarui ${updated}` : "Menunggu data"}</span><span>Sumber: Inventarisasi LINTAS</span></footer>
      </main>

      <style jsx global>{`
        .statistika-page {
          position: relative;
          isolation: isolate;
          min-height: 100vh;
          overflow: hidden;
          background: linear-gradient(
            135deg,
            #061d35 0%,
            #082743 48%,
            #061b32 100%
          );
          color: #eaf3f8;
        }

        .st-digital-twin-bg {
          position: absolute;
          inset: 0;
          z-index: -1;
          overflow: hidden;
          pointer-events: none;
          background:
            radial-gradient(
              ellipse at 14% 8%,
              rgba(20, 91, 130, 0.16),
              transparent 38%
            ),
            linear-gradient(
              135deg,
              #061d35 0%,
              #082743 48%,
              #061b32 100%
            );
        }

        .st-reference-grid {
          position: absolute;
          inset: 0;
          opacity: 0.78;
          background-image:
            linear-gradient(
              90deg,
              transparent 0,
              transparent 49px,
              rgba(37, 133, 170, 0.15) 50px,
              transparent 51px
            ),
            linear-gradient(
              0deg,
              transparent 0,
              transparent 49px,
              rgba(37, 133, 170, 0.13) 50px,
              transparent 51px
            ),
            repeating-linear-gradient(
              45deg,
              transparent 0,
              transparent 118px,
              rgba(35, 119, 157, 0.10) 119px,
              rgba(35, 119, 157, 0.10) 121px,
              transparent 122px,
              transparent 238px
            ),
            repeating-linear-gradient(
              -45deg,
              transparent 0,
              transparent 178px,
              rgba(35, 119, 157, 0.08) 179px,
              rgba(35, 119, 157, 0.08) 181px,
              transparent 182px,
              transparent 356px
            );
          background-size:
            100px 100px,
            100px 100px,
            340px 340px,
            420px 420px;
          background-position: center top;
        }

        .statistika-main {
          position: relative;
          z-index: 1;
        }
      `}</style>
    </div>
  );
}
