import type { BridgeData } from "./types";
import { r2Asset } from "@/lib/assets";
export const sardjito: BridgeData = {
  id: null,
  slug: "sardjito",
  name: "Jembatan Sardjito",

  identity: {
    roadNumber: "N_1138",
    roadName: "Jalan Prof. Dr. Sardjito",
    village: "Cokrodiningratan",
    district: "Jetis",
    city: "Kota Yogyakarta",
    latitude: -7.7624667,
    longitude: 110.3706388,
    latitudeText: `-7°45'44.88" LS`,
    longitudeText: `110°22'14.30" BT`,
    yearBuilt: 1984,
    operationalStatus: "Beroperasi",
    riverValue: 3,
    riverCondition: "Rusak Berat",
    lebar_trotoar: "0.78 meter",
    guiding_block: "Tidak Ada",
  },
  dimensions: {
    length: 62,
    width: 8.9,
    spans: 1,
  },
  history: [{
    year: 2020,
    value: 3,
    note: "Rusak Berat",
  },
  {
    year: 2021,
    value: 3,
    note: "Rusak Berat",
  },
  {
    year: 2022,
    value: 3,
    note: "Rusak Berat",
  },
  {
    year: 2023,
    value: 3,
    note: "Rusak Berat",
  },
  {
    year: 2024,
    value: 3,
    note: "Rusak Berat",
  },],
  currentCondition: {
    score: 3,
    condition: "Rusak Berat",
    stability: "Tidak Mantap",
    handlingPlan: "Memerlukan Perbaikan Secepatnya Dalam 1 tahun",
    construction: "Rangka Baja",
    damage: [
      "Cat Rangka Baja Secara Keseluruhan Sudah Mengelupas.",
      "Baja Penopang Lantai Jembatan Sudah Mengalami Krosi.",
      "Baja Tulangan Plat Lantai Sudah Terlihat dan Korosi."
    ],
    recommendations: [
      "Pengecatan Kembali Rangka Baja.",
      "Membongkar Lantai Jembatan.",
      "Memperbaiki Rangka Baja Penopang Lantai."
    ],
  },
  components: {
    superstructure: [
      {
        name: "Struktur Atas",
        type: "Rangka Baja",
        value: 3,
      },
      {
        name: "Sistem Lantai",
        type: "Aspal",
        value: 2,
      },
      {
        name: "Perlengkapan (Sandaran, Railing, Pipa Cucuran)",
        type: "Beton dan Pas. Bata",
        value: 1,
      },
    ],
    substructure: [
      {
        name: "Abutmen/Pilar",
        type: "Beton Bertulang",
        value: 0,
      },
      {
        name: "Pondasi",
        type: "Beton Bertulang",
        value: 0,
      },
      {
        name: "Dinding Penahan",
        type: "Pasangan Batu",
        value: 0,
      },
    ],
  },

  model: {
    terrainAssetId: 6247607,
    imageryAssetId: 6259883,
    mainAssetId: 6268351,
    areaAssetId: 6268345,
    riverAssetId: 6268368,
  },

  streetView: {
    embedUrl:
      "https://www.google.com/maps/embed?pb=!4v1797218404625!6m8!1m7!1sEvIqcgszAsvYd-wHGam6Aw!2m2!1d-7.778451398869!2d110.3703204366867!3f103.39245667765964!4f-6.010814168882675!5f0.4000000000000002",
    mapillaryKey: "507933367876307",
  },

  photos: [
    {
      title: "Foto Jembatan Tampak Atas",
      url: r2Asset("landscape/sardjito.JPG"),
    },
    {
      title: "Foto Jembatan Sardjito Sisi Kiri",
      url: r2Asset("landscape/sardjito2.jpeg"),
    },
    {
      title: "Foto Jembatan Sardjito Sisi Kanan",
      url: r2Asset("landscape/sardjito3.jpeg"),
    },
    {
      title: "Foto Jembatan Sardjito Bawah",
      url: r2Asset("landscape/sardjito4.jpeg"),
    },
  ],

  documents: [
    {
      title: "Dokumen Teknis Jembatan Sardjito",
      type: "pdf",
      url: r2Asset("Jembatan Sardjito.pdf", "data"),
    },
    {
      title: "Data DWG Jembatan Sardjito",
      type: "zip",
      url: r2Asset("jembatan_sardjito.zip", "data"),
    },
    {
      title: "Peta Topografi Situasi Jembatan Sardjito",
      type: "pdf",
      url: r2Asset("peta_topografi/Peta Topografi Situasi Jembatan Sardjito.pdf", "data"),
    },
    {
      title: "Peta Kontur Jembatan Sardjito",
      type: "pdf",
      url: r2Asset("peta_kontur/Peta Kontur Jembatan Sardjito.pdf", "data"),
    },
    {
      title: "Data Kontur Jembatan Sardjito",
      type: "zip",
      url: r2Asset("Kontur Sardjito.zip", "data"),
    },
    {
      title: "Model 3D SketchUp Jembatan Sardjito",
      url: r2Asset("sketchup/Jembatan Sardjito.skp", "data"),
      type: "skp",
    },
    {
      title: "Model 3D Revit Jembatan Sardjito",
      url: r2Asset("revit/JEMBATAN SARDJITO (RVT 2025).rvt", "data"),
      type: "rvt",
    },
  ],
};
