"use client";

import Header from "@/components/Header";
import { bridges } from "@/data/bridges";
import type { BridgeData } from "@/data/bridges/types";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type ConditionFilter = "all" | "good" | "damaged" | "critical";

function getLatestCondition(bridge: BridgeData) {
  return (
    [...bridge.history]
      .filter((item) => item.value !== null)
      .sort((a, b) => b.year - a.year)[0] ?? null
  );
}

function getConditionMeta(value: number | null) {
  if (value === null) {
    return { label: "Belum tersedia", bg: "rgba(148,163,184,0.2)", color: "#e2e8f0", border: "rgba(148,163,184,0.4)", dot: "#94a3b8" };
  }
  const map: Record<number, { label: string; bg: string; color: string; border: string; dot: string }> = {
    0: { label: "Kondisi Baik", bg: "rgba(16,185,129,0.22)", color: "#a7f3d0", border: "rgba(52,211,153,0.48)", dot: "#34d399" },
    1: { label: "Rusak Ringan", bg: "rgba(234,179,8,0.22)", color: "#fef08a", border: "rgba(250,204,21,0.48)", dot: "#facc15" },
    2: { label: "Rusak Sedang", bg: "rgba(56,189,248,0.22)", color: "#bae6fd", border: "rgba(56,189,248,0.48)", dot: "#38bdf8" },
    3: { label: "Rusak Berat", bg: "rgba(249,115,22,0.24)", color: "#fed7aa", border: "rgba(251,146,60,0.5)", dot: "#fb923c" },
    4: { label: "Kritis", bg: "rgba(239,68,68,0.28)", color: "#fecaca", border: "rgba(248,113,113,0.55)", dot: "#f87171" },
    5: { label: "Runtuh", bg: "rgba(190,18,60,0.32)", color: "#fecdd3", border: "rgba(251,113,133,0.55)", dot: "#fb7185" },
  };
  return map[value] ?? { label: "Tidak diketahui", bg: "rgba(148,163,184,0.2)", color: "#e2e8f0", border: "rgba(148,163,184,0.4)", dot: "#94a3b8" };
}

function getConditionGroup(value: number | null): ConditionFilter {
  if (value === null) return "all";
  if (value === 0) return "good";
  if (value >= 1 && value <= 3) return "damaged";
  return "critical";
}

function getLocation(bridge: BridgeData) {
  return [bridge.identity.village, bridge.identity.district].filter(Boolean).join(", ");
}

function BridgeCard({ bridge }: { bridge: BridgeData }) {
  const router = useRouter();
  const latest = getLatestCondition(bridge);
  const meta = getConditionMeta(latest?.value ?? null);
  const photo = bridge.photos[0];

  return (
    <article
      className="bridge-card"
      onClick={() => router.push(`/pemodelan-3d/${bridge.slug}`)}
      tabIndex={0}
      role="link"
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          router.push(`/pemodelan-3d/${bridge.slug}`);
        }
      }}
      aria-label={`Lihat detail ${bridge.name}`}
    >
      <div className="bridge-card-image">
        {photo?.url ? (
          <img src={photo.url} alt={photo.title || bridge.name} loading="lazy" />
        ) : (
          <div className="bridge-image-placeholder">
            <i className="bi bi-image" aria-hidden="true" />
            <small>Dokumentasi belum tersedia</small>
          </div>
        )}

        <div className="bridge-image-overlay" />

        <span className="bridge-image-category">
          <i className="bi bi-box" aria-hidden="true" />
          BIM • 3D
        </span>

        <span
          className="bridge-condition-badge"
          style={{
            backgroundColor: meta.bg,
            color: meta.color,
            borderColor: meta.border,
          }}
        >
          <i style={{ backgroundColor: meta.dot }} />
          {meta.label}
        </span>
      </div>

      <div className="bridge-card-content">
        <h3>{bridge.name}</h3>

        <div className="bridge-location">
          <i className="bi bi-geo-alt-fill" aria-hidden="true" />
          <span>{getLocation(bridge) || "Lokasi belum tersedia"}</span>
        </div>

        <div className="bridge-card-divider" />

        <div className="bridge-card-meta">
          <div>
            <span>Tahun dibangun</span>
            <strong>{bridge.identity.yearBuilt ?? "—"}</strong>
          </div>
          <div>
            <span>Panjang</span>
            <strong>{bridge.dimensions.length !== null ? `${bridge.dimensions.length} m` : "—"}</strong>
          </div>
          <div>
            <span>Data kondisi</span>
            <strong>{latest?.year ?? "—"}</strong>
          </div>
        </div>

        <button
          className="bridge-card-button"
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            router.push(`/pemodelan-3d/${bridge.slug}`);
          }}
        >
          <span>Buka Model 3D</span>
          <i className="bi bi-arrow-up-right" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

export default function Pemodelan3DPage() {
  const [search, setSearch] = useState("");
  const [districtFilter, setDistrictFilter] = useState("all");
  const [conditionFilter, setConditionFilter] = useState<ConditionFilter>("all");

  const districts = useMemo(() => {
    return Array.from(
      new Set(bridges.map((bridge) => bridge.identity.district).filter(Boolean))
    ).sort();
  }, []);

  const filteredBridges = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return bridges.filter((bridge) => {
      const searchable = [
        bridge.name,
        bridge.identity.roadName,
        bridge.identity.village,
        bridge.identity.district,
        bridge.identity.city,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      const matchesSearch = !keyword || searchable.includes(keyword);
      const matchesDistrict = districtFilter === "all" || bridge.identity.district === districtFilter;
      const latest = getLatestCondition(bridge);
      const group = getConditionGroup(latest?.value ?? null);
      const matchesCondition = conditionFilter === "all" || group === conditionFilter;

      return matchesSearch && matchesDistrict && matchesCondition;
    });
  }, [search, districtFilter, conditionFilter]);

  const criticalCount = useMemo(() => {
    return bridges.filter((b) => (getLatestCondition(b)?.value ?? 0) >= 4).length;
  }, []);

  const resetFilters = () => {
    setSearch("");
    setDistrictFilter("all");
    setConditionFilter("all");
  };

  return (
    <>
      <Header />

      <main className="lintas-directory">
        <div className="directory-container">
          <section className="directory-section" id="direktori">
            <div className="directory-heading">
              <div>
                <span className="section-eyebrow">GALERI MODEL 3D • CESIUMJS &amp; REVIT</span>
                <h2>Direktori Jembatan 3D Kota Yogyakarta</h2>
              </div>
              <div className="directory-stats-pills">
                <span className="stat-pill">
                  <strong>{filteredBridges.length}</strong> / {bridges.length} model ditampilkan
                </span>
                {criticalCount > 0 && (
                  <span className="stat-pill is-crit">
                    <i /> {criticalCount} kritis
                  </span>
                )}
              </div>
            </div>

            <div className="directory-toolbar">
              <div className="search-box">
                <i className="bi bi-search search-icon" aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Cari nama jembatan, ruas jalan, atau lokasi..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                {search && (
                  <button type="button" onClick={() => setSearch("")} aria-label="Hapus pencarian">
                    <i className="bi bi-x-lg" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="filter-control">
                <select
                  id="district-filter"
                  value={districtFilter}
                  onChange={(event) => setDistrictFilter(event.target.value)}
                >
                  <option value="all">Semua Kemantren</option>
                  {districts.map((district) => (
                    <option key={district} value={district}>
                      {district}
                    </option>
                  ))}
                </select>
              </div>

              <div className="filter-control">
                <select
                  id="condition-filter"
                  value={conditionFilter}
                  onChange={(event) => setConditionFilter(event.target.value as ConditionFilter)}
                >
                  <option value="all">Semua Kondisi</option>
                  <option value="good">Baik</option>
                  <option value="damaged">Rusak Ringan–Berat</option>
                  <option value="critical">Kritis / Runtuh</option>
                </select>
              </div>

              <button className="reset-filter" type="button" onClick={resetFilters}>
                <i className="bi bi-arrow-counterclockwise" aria-hidden="true" />
                Reset
              </button>
            </div>

            <div className="directory-results">
              {filteredBridges.length > 0 ? (
                <div className="bridge-directory-grid">
                  {filteredBridges.map((bridge) => (
                    <BridgeCard key={bridge.slug} bridge={bridge} />
                  ))}
                </div>
              ) : (
                <div className="directory-empty">
                  <i className="bi bi-search" aria-hidden="true" />
                  <h3>Jembatan tidak ditemukan</h3>
                  <p>Coba gunakan kata kunci atau filter yang berbeda.</p>
                  <button type="button" onClick={resetFilters}>
                    Tampilkan Semua Jembatan
                  </button>
                </div>
              )}
            </div>
          </section>

          <section className="directory-information">
            <div className="information-icon">
              <i className="bi bi-info-circle-fill" aria-hidden="true" />
            </div>
            <div>
              <strong>Informasi Infrastruktur Terintegrasi</strong>
              <p>
                Setiap aset jembatan memiliki halaman inspeksi tersendiri yang menyatukan profil teknis,
                riwayat kondisi, dokumentasi lapangan, serta visualisasi model 3D BIM di atas mesin CesiumJS.
              </p>
            </div>
          </section>
        </div>
      </main>

      <DirectoryStyles />
    </>
  );
}

function DirectoryStyles() {
  return (
    <style jsx global>{`
      .lintas-directory {
        --d-card: linear-gradient(160deg, rgba(28, 76, 122, 0.94), rgba(18, 52, 88, 0.92));
        --d-input: rgba(11, 35, 62, 0.94);
        --d-border: rgba(160, 212, 245, 0.32);
        --d-border-hover: rgba(255, 209, 102, 0.6);
        --d-gold: #ffd166;
        --d-cyan: #5fd0ff;
        --d-text: #ffffff;
        --d-sub: #e2eef7;
        --d-muted: #b6cde0;

        position: relative;
        isolation: isolate;
        width: 100%;
        min-height: 100vh;
        padding-top: 108px;
        padding-bottom: 44px;
        background: linear-gradient(135deg, #061d35 0%, #082743 48%, #061b32 100%);
        color: var(--d-text);
        font-family: "Roboto", system-ui, sans-serif;
      }

      .lintas-directory::before {
        content: "";
        position: fixed;
        inset: 0;
        z-index: -1;
        pointer-events: none;
        opacity: 0.78;
        background-image:
          linear-gradient(90deg, transparent 0, transparent 49px, rgba(37, 133, 170, 0.15) 50px, transparent 51px),
          linear-gradient(0deg, transparent 0, transparent 49px, rgba(37, 133, 170, 0.13) 50px, transparent 51px),
          repeating-linear-gradient(45deg, transparent 0, transparent 118px, rgba(35, 119, 157, 0.1) 119px, rgba(35, 119, 157, 0.1) 121px, transparent 122px, transparent 238px),
          repeating-linear-gradient(-45deg, transparent 0, transparent 178px, rgba(35, 119, 157, 0.08) 179px, rgba(35, 119, 157, 0.08) 181px, transparent 182px, transparent 356px);
        background-size: 100px 100px, 100px 100px, 340px 340px, 420px 420px;
        background-position: center top;
      }

      .directory-container {
        position: relative;
        z-index: 1;
        width: min(1440px, calc(100% - 48px));
        margin: 0 auto;
      }

      .directory-heading {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: flex-end;
        gap: 16px;
        margin-bottom: 18px;
      }

      .section-eyebrow {
        display: block;
        color: var(--d-gold);
        font-size: 11.5px;
        font-weight: 800;
        letter-spacing: 1.4px;
      }

      .directory-heading h2 {
        margin: 6px 0 0;
        color: var(--d-text);
        font-size: clamp(22px, 2.4vw, 28px);
        font-weight: 800;
        letter-spacing: -0.4px;
      }

      .directory-stats-pills {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
      }

      .stat-pill {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 7px 14px;
        border-radius: 999px;
        background: rgba(22, 62, 102, 0.9);
        border: 1px solid var(--d-border);
        color: var(--d-sub);
        font-size: 12.5px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }

      .stat-pill strong {
        color: var(--d-gold);
      }

      .stat-pill.is-crit {
        background: rgba(239, 68, 68, 0.2);
        border-color: rgba(248, 113, 113, 0.45);
        color: #fecaca;
      }

      .stat-pill.is-crit i {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #f87171;
      }

      /* ---------- Toolbar ---------- */
      .directory-toolbar {
        display: grid;
        grid-template-columns: minmax(240px, 1fr) 210px 210px auto;
        gap: 12px;
        align-items: center;
        margin-bottom: 22px;
        padding: 14px 16px;
        background: var(--d-card);
        border: 1px solid var(--d-border);
        border-radius: 16px;
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.26), inset 0 1px 0 rgba(255, 255, 255, 0.12);
      }

      .search-box {
        height: 44px;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 0 14px;
        background: var(--d-input);
        border: 1px solid var(--d-border);
        border-radius: 10px;
      }

      .search-box:focus-within {
        border-color: var(--d-gold);
        box-shadow: 0 0 0 3px rgba(255, 209, 102, 0.16);
      }

      .search-icon {
        color: var(--d-cyan);
        font-size: 15px;
      }

      .search-box input {
        width: 100%;
        min-width: 0;
        color: #fff;
        background: transparent;
        border: 0;
        outline: none;
        font-size: 14px;
      }

      .search-box input::placeholder {
        color: #93b0c7;
      }

      .search-box button {
        color: var(--d-muted);
        background: transparent;
        border: 0;
        cursor: pointer;
      }

      .filter-control select {
        width: 100%;
        height: 44px;
        padding: 0 12px;
        color: #fff;
        background: var(--d-input);
        border: 1px solid var(--d-border);
        border-radius: 10px;
        outline: none;
        font-size: 13.5px;
      }

      .filter-control select option {
        background: #0d2b49;
        color: #fff;
      }

      .filter-control select:focus {
        border-color: var(--d-gold);
      }

      .reset-filter {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        height: 44px;
        padding: 0 16px;
        color: var(--d-gold);
        background: rgba(255, 209, 102, 0.14);
        border: 1px solid rgba(255, 209, 102, 0.38);
        border-radius: 10px;
        font-size: 13.5px;
        font-weight: 700;
        cursor: pointer;
        transition: background 0.18s ease, color 0.18s ease;
      }

      .reset-filter:hover {
        background: var(--d-gold);
        color: #082038;
      }

      /* ---------- Grid & Card ---------- */
      .bridge-directory-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 20px;
      }

      .bridge-card {
        display: flex;
        flex-direction: column;
        min-width: 0;
        overflow: hidden;
        background: var(--d-card);
        border: 1px solid var(--d-border);
        border-radius: 18px;
        cursor: pointer;
        box-shadow: 0 14px 32px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.12);
        transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
      }

      .bridge-card:hover,
      .bridge-card:focus-visible {
        transform: translateY(-5px);
        border-color: var(--d-border-hover);
        box-shadow: 0 20px 44px rgba(0, 0, 0, 0.38);
        outline: none;
      }

      .bridge-card-image {
        height: 200px;
        position: relative;
        overflow: hidden;
        background: #0d2640;
      }

      .bridge-card-image > img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
        transition: transform 0.45s ease;
      }

      .bridge-card:hover .bridge-card-image > img {
        transform: scale(1.06);
      }

      .bridge-image-placeholder {
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 8px;
        color: var(--d-muted);
      }

      .bridge-image-placeholder i {
        font-size: 32px;
      }

      .bridge-image-overlay {
        position: absolute;
        inset: 0;
        pointer-events: none;
        background: linear-gradient(180deg, rgba(6, 26, 48, 0.42) 0%, transparent 45%, rgba(6, 26, 48, 0.65) 100%);
      }

      .bridge-image-category {
        position: absolute;
        top: 12px;
        left: 12px;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 10px;
        color: var(--d-gold);
        background: rgba(6, 26, 48, 0.82);
        border: 1px solid rgba(255, 209, 102, 0.38);
        border-radius: 999px;
        backdrop-filter: blur(8px);
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.6px;
      }

      .bridge-condition-badge {
        position: absolute;
        right: 12px;
        bottom: 12px;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 11px;
        border: 1px solid transparent;
        border-radius: 999px;
        backdrop-filter: blur(8px);
        font-size: 11.5px;
        font-weight: 700;
      }

      .bridge-condition-badge i {
        width: 7px;
        height: 7px;
        border-radius: 50%;
      }

      .bridge-card-content {
        display: flex;
        flex-direction: column;
        flex: 1;
        padding: 18px;
      }

      .bridge-card h3 {
        margin: 0 0 6px;
        color: #ffffff;
        font-size: 18.5px;
        font-weight: 800;
        letter-spacing: -0.3px;
      }

      .bridge-location {
        display: flex;
        align-items: center;
        gap: 6px;
        color: var(--d-muted);
        font-size: 13px;
      }

      .bridge-location i {
        color: var(--d-cyan);
        font-size: 13px;
      }

      .bridge-card-divider {
        height: 1px;
        margin: 15px 0 13px;
        background: rgba(160, 212, 245, 0.18);
      }

      .bridge-card-meta {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
        font-variant-numeric: tabular-nums;
      }

      .bridge-card-meta span {
        display: block;
        color: var(--d-muted);
        font-size: 11.5px;
      }

      .bridge-card-meta strong {
        display: block;
        margin-top: 3px;
        color: #ffffff;
        font-size: 13.5px;
        font-weight: 700;
      }

      .bridge-card-button {
        margin-top: auto;
        width: 100%;
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-top: 16px;
        padding: 11px 14px;
        color: #082038;
        background: linear-gradient(90deg, #ffd166, #ffc043);
        border: 0;
        border-radius: 10px;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        transition: filter 0.18s ease, transform 0.18s ease;
      }

      .bridge-card-button:hover {
        filter: brightness(1.08);
      }

      /* ---------- Empty & Info ---------- */
      .directory-empty {
        padding: 60px 24px;
        background: var(--d-card);
        border: 1px dashed var(--d-border);
        border-radius: 18px;
        text-align: center;
      }

      .directory-empty i {
        color: var(--d-cyan);
        font-size: 32px;
      }

      .directory-empty h3 {
        margin: 12px 0 6px;
        color: #fff;
      }

      .directory-empty p {
        color: var(--d-muted);
        font-size: 13px;
      }

      .directory-empty button {
        margin-top: 14px;
        padding: 10px 18px;
        color: #082038;
        background: var(--d-gold);
        border: 0;
        border-radius: 10px;
        font-weight: 700;
        cursor: pointer;
      }

      .directory-information {
        display: flex;
        align-items: flex-start;
        gap: 14px;
        margin-top: 28px;
        padding: 18px 20px;
        background: var(--d-card);
        border: 1px solid var(--d-border);
        border-radius: 14px;
      }

      .information-icon {
        width: 38px;
        height: 38px;
        flex: 0 0 auto;
        display: grid;
        place-items: center;
        color: var(--d-cyan);
        background: rgba(95, 208, 255, 0.14);
        border-radius: 10px;
        font-size: 18px;
      }

      .directory-information strong {
        display: block;
        color: #fff;
        font-size: 14px;
      }

      .directory-information p {
        margin: 5px 0 0;
        color: var(--d-muted);
        font-size: 13px;
        line-height: 1.6;
      }

      @media (max-width: 1100px) {
        .bridge-directory-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .directory-toolbar {
          grid-template-columns: 1fr 1fr;
        }
        .search-box {
          grid-column: 1 / -1;
        }
      }

      @media (max-width: 680px) {
        .directory-container {
          width: calc(100% - 28px);
        }
        .bridge-directory-grid {
          grid-template-columns: 1fr;
        }
        .directory-toolbar {
          grid-template-columns: 1fr;
        }
      }
    `}</style>
  );
}
