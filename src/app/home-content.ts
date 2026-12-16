const homeContent = `
<div class="home-landing">

  <!-- HERO: Asymmetric Command Center -->
  <section class="hero" aria-labelledby="lintas-hero-title">
    <img class="hero-bg" src="assets/profil.JPG" fetchpriority="high"
         alt="Tampilan udara kawasan jembatan di Kota Yogyakarta">
    <div class="hero-shade"></div>
    <div class="hero-grid" aria-hidden="true"></div>

    <div class="hero-inner">
      <div class="hero-copy">
        <p class="hero-agency">
          <span class="pulse-dot" aria-hidden="true"></span>
          Digital Twin Infrastruktur • DPUPKP Kota Yogyakarta
        </p>
        <h1 id="lintas-hero-title">Layanan Informasi Jembatan Kota Yogyakarta.</h1>
        <p class="lead">
          Platform geospasial terpadu yang menyatukan pemetaan 2D GeoJSON, atribut teknis aset, dan model 3D BIM Revit di atas mesin CesiumJS.
        </p>

        <div class="hero-actions">
          <a href="/persebaran" class="btn btn-gold">
            <span>Jelajahi Peta Interaktif</span>
            <i class="bi bi-arrow-up-right" aria-hidden="true"></i>
          </a>
          <a href="/pemodelan-3d" class="btn btn-glass">
            <i class="bi bi-box" aria-hidden="true"></i>
            <span>Jelajahi Model 3D</span>
          </a>
          <a href="#viewer" class="btn btn-ghost">Lihat Cara Kerja</a>
        </div>
      </div>

      <!-- Command Card Kanan: Telemetri + Navigasi Cepat -->
      <aside class="hero-command" aria-label="Panel ringkasan dan akses cepat">
        <div class="cmd-head">
          <span class="cmd-title"><i class="bi bi-cpu" aria-hidden="true"></i> Ringkasan Sistem</span>
          <span class="cmd-epsg">WGS 84 • EPSG:4326</span>
        </div>

        <div class="cmd-stats">
          <div class="cmd-stat">
            <strong>54</strong>
            <span>Titik Jembatan</span>
          </div>
          <div class="cmd-stat">
            <strong>13</strong>
            <span>Model 3D BIM</span>
          </div>
          <div class="cmd-stat">
            <strong>2D+3D</strong>
            <span>Sinkronisasi</span>
          </div>
        </div>

        <nav class="hero-index" aria-label="Layanan LINTAS">
          <a href="/persebaran" class="hero-link">
            <i class="bi bi-map" aria-hidden="true"></i>
            <span class="hero-link-text">
              <strong>Persebaran Jembatan <em class="hero-badge">GeoJSON</em></strong>
              <small>Peta 2D lokasi &amp; inspeksi atribut</small>
            </span>
            <i class="bi bi-chevron-right hero-arrow" aria-hidden="true"></i>
          </a>
          <a href="/pemodelan-3d" class="hero-link">
            <i class="bi bi-box" aria-hidden="true"></i>
            <span class="hero-link-text">
              <strong>Pemodelan 3D <em class="hero-badge">Cesium</em></strong>
              <small>Eksplorasi struktur Revit &amp; terrain</small>
            </span>
            <i class="bi bi-chevron-right hero-arrow" aria-hidden="true"></i>
          </a>
          <a href="/statistika" class="hero-link">
            <i class="bi bi-bar-chart-line" aria-hidden="true"></i>
            <span class="hero-link-text">
              <strong>Statistika Aset <em class="hero-badge">Rekap</em></strong>
              <small>Grafik jumlah, kondisi &amp; klasifikasi</small>
            </span>
            <i class="bi bi-chevron-right hero-arrow" aria-hidden="true"></i>
          </a>
        </nav>
      </aside>
    </div>
  </section>

  <!-- VIEWER 2D / 3D (Cesium utuh, teks redaksional diperbarui) -->
  <section id="viewer" class="viewer" aria-labelledby="viewer-title">
    <div class="wrap viewer-grid">
      <div class="viewer-copy">
        <p class="kicker">Integrasi Spasial 2D &amp; 3D</p>
        <h2 id="viewer-title">Satu Aset Jembatan, Dua Perspektif Analisis.</h2>
        <p class="sub">
          Pantau sebaran lokasi dan riwayat teknis jembatan melalui peta interaktif 2D, lalu evaluasi detail geometri struktur bangunan secara menyeluruh lewat model 3D berbasis BIM.
        </p>
        <ul class="checks">
          <li><i class="bi bi-check2-circle" aria-hidden="true"></i><span>Identifikasi titik koordinat jembatan beserta data atribut inventaris secara akurat.</span></li>
          <li><i class="bi bi-check2-circle" aria-hidden="true"></i><span>Tinjau elevasi, dimensi konstruksi, dan kondisi lingkungan sekitar dalam tampilan 3D.</span></li>
          <li><i class="bi bi-check2-circle" aria-hidden="true"></i><span>Seluruh data peta, model BIM Revit, dan rekap statistik terhubung dalam satu basis data.</span></li>
        </ul>
        <a href="/pemodelan-3d" class="btn btn-gold"><span>Buka Pemodelan 3D</span><i class="bi bi-arrow-up-right" aria-hidden="true"></i></a>
      </div>

      <div class="vui" role="group" aria-label="Pratinjau tampilan 2D dan 3D">
        <input type="radio" name="vmode" id="vm2d" checked>
        <input type="radio" name="vmode" id="vm3d">

        <div class="vbar">
          <span class="vdots" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="vtitle">Pratinjau Tampilan</span>
          <div class="vswitch">
            <label for="vm2d">Peta 2D</label>
            <label for="vm3d">Model 3D</label>
          </div>
        </div>

        <div class="vstage">
          <svg class="vs v2d" viewBox="0 0 400 250" role="img" aria-label="Ilustrasi peta 2D dengan titik lokasi jembatan di sepanjang sungai">
            <path class="riv" d="M-10 165 C70 110 130 205 215 150 S340 85 410 115"/>
            <path class="rd" d="M15 40 L185 128 L395 55"/>
            <path class="rd" d="M55 245 L170 132 L305 235"/>
            <path class="rd" d="M255 0 L235 140"/>
            <g class="pin"><circle cx="118" cy="150" r="5"/><circle class="ring" cx="118" cy="150" r="5"/></g>
            <g class="pin"><circle cx="228" cy="146" r="5"/><circle class="ring" cx="228" cy="146" r="5"/></g>
            <g class="pin"><circle cx="318" cy="104" r="5"/><circle class="ring" cx="318" cy="104" r="5"/></g>
            <g class="pin"><circle cx="62" cy="178" r="5"/><circle class="ring" cx="62" cy="178" r="5"/></g>
            <text class="lbl" x="236" y="132">Jembatan</text>
          </svg>

          <svg class="vs v3d" viewBox="0 0 400 250" role="img" aria-label="Ilustrasi model 3D jembatan kabel dengan dua pilon">
            <path class="wat" d="M10 205 H390 M30 220 H370 M55 235 H345"/>
            <path class="pyl" d="M135 175 V52 M265 175 V52"/>
            <path class="cab" d="M135 52 L45 175 M135 52 L70 175 M135 52 L95 175 M135 52 L120 175 M135 52 L160 175 M135 52 L185 175 M265 52 L215 175 M265 52 L240 175 M265 52 L280 175 M265 52 L305 175 M265 52 L330 175 M265 52 L355 175"/>
            <path class="deck" d="M20 175 H380"/>
            <path class="pier" d="M135 175 V205 M265 175 V205"/>
            <text class="lbl" x="150" y="40">Pilon</text>
            <text class="lbl" x="300" y="195">Lantai jembatan</text>
          </svg>
        </div>

        <div class="vfoot">
          <span><i class="bi bi-layers" aria-hidden="true"></i>Atribut Teknis</span>
          <span><i class="bi bi-geo-alt" aria-hidden="true"></i>Koordinat Spasial</span>
          <span><i class="bi bi-box" aria-hidden="true"></i>Model BIM 3D</span>
          <small>Pratinjau interaktif 2D &amp; 3D. Masuk ke sistem untuk mengakses data atribut dan model 3D secara penuh.</small>
        </div>
      </div>
    </div>
  </section>

  <!-- SLOT CAROUSEL 13 JEMBATAN & ANALITIK -->
  <div id="home-advanced-slot"></div>

  <!-- TENTANG LINTAS (Redesain Modern Dark Architectural) -->
  <section id="tentang-lintas" class="about about-modern" aria-labelledby="about-title">
    <div class="wrap about-grid">
      <figure class="about-img">
        <img src="assets/background.jpg" alt="Kawasan Tugu Yogyakarta" loading="lazy">
        <div class="about-badge-float">
          <i class="bi bi-shield-check" aria-hidden="true"></i>
          <div>
            <strong>DPUPKP Kota Yogyakarta</strong>
            <small>Sistem Informasi Infrastruktur Jembatan</small>
          </div>
        </div>
        <figcaption>Kawasan Tugu • Kota Yogyakarta</figcaption>
      </figure>

      <div class="about-content">
        <p class="kicker">Tentang Platform</p>
        <h2 id="about-title">Data Terpadu untuk Pengelolaan Jembatan yang Presisi.</h2>
        <p class="about-desc">
          <strong>LINTAS</strong> adalah platform geospasial internal <strong>Dinas Pekerjaan Umum, Perumahan dan Kawasan Permukiman (DPUPKP) Kota Yogyakarta</strong> yang mengintegrasikan inventaris spasial 2D, data atribut teknis, dan pemodelan 3D BIM guna mendukung inspeksi serta perencanaan pemeliharaan infrastruktur kota.
        </p>

        <div class="pipeline-cards">
          <div class="pipe-card">
            <div class="pipe-icon"><i class="bi bi-building-gear" aria-hidden="true"></i></div>
            <div>
              <span class="pipe-tag">01 • Pemodelan BIM</span>
              <strong>Autodesk Revit</strong>
              <small>Detail geometri struktur, material, dan elevasi konstruksi jembatan.</small>
            </div>
          </div>

          <div class="pipe-card">
            <div class="pipe-icon"><i class="bi bi-geo-alt-fill" aria-hidden="true"></i></div>
            <div>
              <span class="pipe-tag">02 • Georeferensi</span>
              <strong>GeoJSON • WGS 84</strong>
              <small>Sinkronisasi 54 titik jembatan dan koridor sungai Kota Yogyakarta.</small>
            </div>
          </div>

          <div class="pipe-card">
            <div class="pipe-icon"><i class="bi bi-globe-asia-australia" aria-hidden="true"></i></div>
            <div>
              <span class="pipe-tag">03 • Engine WebGIS</span>
              <strong>CesiumJS 3D</strong>
              <small>Visualisasi interaktif 2D/3D real-time langsung di peramban web.</small>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- FOOTER -->
  <footer class="footer">
    <div class="footer-main">
      <div class="footer-top">
        <div class="footer-id">
          <div class="footer-logos">
            <img src="assets/logo.png" alt="Logo DPUPKP Kota Yogyakarta" loading="lazy">
            <img src="assets/jogja.png" alt="Logo Pemerintah Kota Yogyakarta" loading="lazy">
          </div>
          <div class="footer-agency">
            <p class="footer-label">Pengelola platform</p>
            <h2>Dinas Pekerjaan Umum, Perumahan dan Kawasan Permukiman</h2>
            <p>Pemerintah Kota Yogyakarta</p>
          </div>
        </div>

        <div class="footer-contact">
          <div>
            <p class="footer-label">Hubungi kami</p>
            <h3>Kontak dan informasi</h3>
          </div>
          <div class="social">
            <a href="https://youtube.com/@dinaspupkpkotayogyakarta" aria-label="YouTube" target="_blank" rel="noopener noreferrer"><i class="bi bi-youtube"></i></a>
            <a href="https://www.instagram.com/dpupkpkotajogja" aria-label="Instagram" target="_blank" rel="noopener noreferrer"><i class="bi bi-instagram"></i></a>
            <a href="https://pu.jogjakota.go.id/" aria-label="Situs web DPUPKP" target="_blank" rel="noopener noreferrer"><i class="bi bi-globe"></i></a>
            <a href="mailto:puperkim@jogjakota.go.id" aria-label="Email"><i class="bi bi-envelope-fill"></i></a>
          </div>
        </div>
      </div>
    </div>
    <div class="footer-bottom">
      <span>© 2026 Dinas Pekerjaan Umum, Perumahan dan Kawasan Permukiman Kota Yogyakarta. Seluruh hak cipta dilindungi.</span>
    </div>
  </footer>

</div>
`;

export default homeContent;
