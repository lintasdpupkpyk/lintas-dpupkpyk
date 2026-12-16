"use client";

import { useMemo, useState, useEffect } from "react";
import { r2Asset } from "@/lib/assets";

interface Bridge3DItem {
  name: string;
  slug: string;
  river: "Kali Code" | "Kali Winongo" | "Kali Gajah Wong";
  district: string;
  span: string;
  condition: "Baik" | "Sedang" | "Kritis";
  image: string;
}

const BRIDGES_3D: Bridge3DItem[] = [
  { name: "Jembatan Kewek", slug: "kewek", river: "Kali Code", district: "Danurejan", span: "26 m", condition: "Kritis", image: r2Asset("landscape/kewek.jpg") },
  { name: "Jembatan Gondolayu", slug: "gondolayu", river: "Kali Code", district: "Jetis", span: "42 m", condition: "Baik", image: r2Asset("landscape/gondolayu.jpg") },
  { name: "Jembatan Sayidan", slug: "sayidan", river: "Kali Code", district: "Gondomanan", span: "34 m", condition: "Baik", image: r2Asset("landscape/sayidan.jpg") },
  { name: "Jembatan Kleringan", slug: "kleringan", river: "Kali Code", district: "Danurejan", span: "38 m", condition: "Sedang", image: r2Asset("landscape/kleringan.jpg") },
  { name: "Jembatan Suroto", slug: "suroto", river: "Kali Code", district: "Gondokusuman", span: "28 m", condition: "Baik", image: r2Asset("landscape/suroto.jpg") },
  { name: "Jembatan Janti", slug: "janti", river: "Kali Gajah Wong", district: "Umbulharjo", span: "45 m", condition: "Baik", image: r2Asset("landscape/janti.jpg") },
  { name: "Jembatan Tungkak", slug: "tungkak", river: "Kali Code", district: "Mergangsan", span: "30 m", condition: "Sedang", image: r2Asset("landscape/tungkak.jpg") },
  { name: "Jembatan Serangan", slug: "serangan", river: "Kali Winongo", district: "Ngampilan", span: "32 m", condition: "Baik", image: r2Asset("landscape/serangan.jpg") },
  { name: "Jembatan Tamansari", slug: "tamansari", river: "Kali Winongo", district: "Wirobrajan", span: "24 m", condition: "Sedang", image: r2Asset("landscape/tamansari.jpg") },
  { name: "Jembatan Bausasran", slug: "bausasran", river: "Kali Code", district: "Danurejan", span: "22 m", condition: "Baik", image: r2Asset("landscape/bausasran.jpg") },
  { name: "Jembatan Muja-Muju", slug: "muja-muju", river: "Kali Gajah Wong", district: "Umbulharjo", span: "36 m", condition: "Baik", image: r2Asset("landscape/mujamuju.jpg") },
  { name: "Jembatan Pakuncen", slug: "pakuncen", river: "Kali Winongo", district: "Wirobrajan", span: "29 m", condition: "Sedang", image: r2Asset("landscape/pakuncen.jpg") },
  { name: "Jembatan Segoro Amarto", slug: "segoro-amarto", river: "Kali Code", district: "Tegalrejo", span: "35 m", condition: "Baik", image: r2Asset("landscape/segoro-amarto.jpg") },
];

const CONDITION_SUMMARY = [
  { label: "Baik", count: 36, pct: 66.7, cls: "cond-good" },
  { label: "Sedang", count: 14, pct: 25.9, cls: "cond-warn" },
  { label: "Kritis", count: 4, pct: 7.4, cls: "cond-crit" },
];

export default function HomeAdvancedShowcase() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [query, setQuery] = useState("");
  const [riverFilter, setRiverFilter] = useState<string>("Semua");
  const [paused, setPaused] = useState(false);

  const filteredList = useMemo(() => {
    return BRIDGES_3D.filter((b) => {
      const matchRiver = riverFilter === "Semua" || b.river === riverFilter;
      const matchQuery =
        !query.trim() ||
        b.name.toLowerCase().includes(query.toLowerCase()) ||
        b.district.toLowerCase().includes(query.toLowerCase());
      return matchRiver && matchQuery;
    });
  }, [query, riverFilter]);

  const current = BRIDGES_3D[activeIdx] ?? BRIDGES_3D[0];

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % BRIDGES_3D.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [paused]);

  const prevSlide = () => setActiveIdx((prev) => (prev - 1 + BRIDGES_3D.length) % BRIDGES_3D.length);
  const nextSlide = () => setActiveIdx((prev) => (prev + 1) % BRIDGES_3D.length);

  return (
    <section className="adv-showcase" aria-labelledby="adv-showcase-title">
      <div className="wrap">
        {/* BAGIAN ATAS: Live Analytics & Smart Search */}
        <div className="adv-topbar">
          <div className="adv-analytics">
            <div className="adv-analytics-head">
              <span className="kicker">Rekap Kondisi 54 Jembatan</span>
              <div className="adv-legend">
                {CONDITION_SUMMARY.map((c) => (
                  <span key={c.label} className="legend-item">
                    <i className={`dot ${c.cls}`} aria-hidden="true" />
                    {c.label}: <strong>{c.count}</strong>
                  </span>
                ))}
              </div>
            </div>
            <div className="cond-bar" role="img" aria-label="Proporsi kondisi jembatan: 36 Baik, 14 Sedang, 4 Kritis">
              {CONDITION_SUMMARY.map((c) => (
                <div
                  key={c.label}
                  className={`cond-seg ${c.cls}`}
                  style={{ width: `${c.pct}%` }}
                  title={`${c.label}: ${c.count} jembatan (${c.pct}%)`}
                />
              ))}
            </div>
          </div>

          <div className="adv-search-box">
            <label htmlFor="bridge-quick-search" className="sr-only">
              Cari jembatan model 3D
            </label>
            <i className="bi bi-search" aria-hidden="true" />
            <input
              id="bridge-quick-search"
              type="search"
              placeholder="Cari jembatan atau kemantren (mis. Kewek)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" className="search-clear" onClick={() => setQuery("")} aria-label="Hapus pencarian">
                <i className="bi bi-x-lg" />
              </button>
            )}
          </div>
        </div>

        {/* BAGIAN UTAMA: Kiri Carousel Foto 13 Jembatan, Kanan Live Spec & Selector */}
        <div className="showcase-grid">
          <div
            className="carousel-frame"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            <img
              src={current.image}
              alt={current.name}
              className="carousel-img"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = r2Asset("background.jpg");
              }}
            />
            <div className="carousel-overlay">
              <div className="carousel-top-row">
                <span className="carousel-counter">
                  {String(activeIdx + 1).padStart(2, "0")} / {String(BRIDGES_3D.length).padStart(2, "0")}
                </span>
                <span className="carousel-model-tag">
                  <i className="bi bi-box" aria-hidden="true" /> Model 3D Revit
                </span>
              </div>

              <div className="carousel-caption">
                <span className={`status-pill status-${current.condition.toLowerCase()}`}>
                  Kondisi {current.condition}
                </span>
                <h3>{current.name}</h3>
                <p>
                  {current.river} • Kemantren {current.district}
                </p>
              </div>
            </div>

            <button type="button" className="carousel-btn prev" onClick={prevSlide} aria-label="Jembatan sebelumnya">
              <i className="bi bi-chevron-left" />
            </button>
            <button type="button" className="carousel-btn next" onClick={nextSlide} aria-label="Jembatan berikutnya">
              <i className="bi bi-chevron-right" />
            </button>
          </div>

          <div className="showcase-info">
            <p className="kicker">Galeri 13 Model 3D</p>
            <h2 id="adv-showcase-title">Eksplorasi Jembatan Terpilih.</h2>

            {/* Spec Card Dinamis */}
            <div className="spec-card">
              <div className="spec-item">
                <span>Koridor Sungai</span>
                <strong>{current.river}</strong>
              </div>
              <div className="spec-item">
                <span>Kemantren</span>
                <strong>{current.district}</strong>
              </div>
              <div className="spec-item">
                <span>Panjang Bentang</span>
                <strong>{current.span}</strong>
              </div>
            </div>

            {/* Filter Sungai */}
            <div className="river-tabs" role="tablist" aria-label="Filter koridor sungai">
              {["Semua", "Kali Code", "Kali Winongo", "Kali Gajah Wong"].map((r) => (
                <button
                  key={r}
                  type="button"
                  role="tab"
                  aria-selected={riverFilter === r}
                  className={`river-tab ${riverFilter === r ? "is-active" : ""}`}
                  onClick={() => setRiverFilter(r)}
                >
                  {r}
                </button>
              ))}
            </div>

            {/* Daftar Chip 13 Jembatan */}
            <div className="bridge-chips">
              {filteredList.length > 0 ? (
                filteredList.map((item) => {
                  const realIdx = BRIDGES_3D.findIndex((b) => b.slug === item.slug);
                  return (
                    <button
                      key={item.slug}
                      type="button"
                      className={`bridge-chip ${realIdx === activeIdx ? "is-active" : ""}`}
                      onClick={() => setActiveIdx(realIdx)}
                    >
                      {item.name}
                    </button>
                  );
                })
              ) : (
                <p className="empty-filter">Tidak ada jembatan yang cocok dengan pencarian.</p>
              )}
            </div>

            <div className="showcase-actions">
              <a href={`/pemodelan-3d/${current.slug}`} className="btn btn-gold">
                <span>Inspeksi 3D {current.name}</span>
                <i className="bi bi-arrow-up-right" aria-hidden="true" />
              </a>
              <a href="/persebaran" className="btn btn-outline-dark">
                <span>Lihat di Peta 2D</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
