import type { BridgeData } from "./types";
import { r2Asset } from "@/lib/assets";

export const juminahan: BridgeData = {
  id: null,
  slug: "juminahan",
  name: "Jembatan Juminahan",

  identity: {
    roadNumber: "N_1020",
    roadName: "Jalan Juminahan",
    village: "Suryatmajan",
    district: "Danurejan",
    city: "Kota Yogyakarta",

    // Titik tengah bounding envelope CityGML
    latitude: -7.796741666666667,
    longitude: 110.3701111111111,

    latitudeText: `7°47'48.27" LS`,
    longitudeText: `110°22'12.40" BT`,

    yearBuilt: 1989,
    operationalStatus: "Beroperasi",
    riverValue: 1,
    riverCondition: "Baik",

    lebar_trotoar: "1 meter",
    guiding_block: "Tidak Ada",
  },

  dimensions: {
    length: 41,
    width: 9.4,
    spans: 1,
  },

  history: [{
    year: 2020,
    value: 2,
    note: "Rusak Sedang",
  },
  {
    year: 2021,
    value: 2,
    note: "Rusak Sedang",
  },
  {
    year: 2022,
    value: 2,
    note: "Rusak Sedang",
  },
  {
    year: 2023,
    value: 2,
    note: "Rusak Sedang",
  },
  {
    year: 2024,
    value: 2,
    note: "Rusak Sedang",
  },],

  currentCondition: {
    score: 2,
    condition: "Rusak Sedang",
    stability: "Mantap",
    handlingPlan: "Memerlukan Perbaikan Berkala",
    construction: "Struktur Baja Komposit",
    damage: ["Terjadi Korosi Beberapa bagian Gelagar Baja"],
    recommendations: ["Melakukan Pengecatan Gelagar Baja Dengan Cat Antikarat"],
  },

  components: {
    superstructure: [
      {
        name: "Struktur Atas",
        type: "Struktur Baja Komposit",
        value: 2,
      },
      {
        name: "Sistem Lantai",
        type: "Aspal",
        value: 1,
      },
      {
        name: "Perlengkapan (Sandaran, Railing, Pipa Cucuran)",
        type: "Pipa Baja",
        value: 1,
      },
    ],

    substructure: [
      {
        name: "Abutmen/Pilar",
        type: "Beton Bertulang",
        value: 1,
      },
      {
        name: "Pondasi",
        type: "Beton",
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
    imageryAssetId: 6259856,
    mainAssetId: 6247959,
    areaAssetId: 6252473,
    riverAssetId: 6252471,
  },

  photos: [
    {
      title: "Foto Jembatan Juminahan Tampak Bawah",
      url: r2Asset("landscape/juminahan.png"),
    },
    {
      title: "Foto Jembatan Juminahan Tampak Atas",
      url: r2Asset("landscape/juminahan 3.jpg"),
    },
    {
      title: "Foto Jembatan Juminahan Tampak Samping",
      url: r2Asset("landscape/juminahan 2.jpg"),
    },
    {
      title: "Foto Jembatan Juminahan Tampak Samping Bawah",
      url: r2Asset("landscape/juminahan 4.jpg"),
    },
  ],

  documents: [
    {
      title: "Dokumen Teknis Jembatan Juminahan",
      type: "pdf",
      url: r2Asset("Jembatan Juminahan.pdf", "data"),
    },
    {
      title: "Data DWG Jembatan Juminahan",
      type: "zip",
      url: r2Asset("jembatan_juminahan.zip", "data"),
    },
    {
      title: "Peta Topografi Situasi Jembatan Juminahan",
      type: "pdf",
      url: r2Asset("peta_topografi/Peta Topografi Situasi Jembatan Juminahan.pdf", "data"),
    },
    {
      title: "Peta Kontur Jembatan Juminahan",
      type: "pdf",
      url: r2Asset("peta_kontur/Peta Kontur Juminahan.pdf", "data"),
    },
    {
      title: "Data Kontur Jembatan Juminahan",
      type: "zip",
      url: r2Asset("Kontur Juminahan.zip", "data"),
    },
    {
      title: "Model 3D SketchUp (.SKP) — Jembatan Juminahan",
      url: r2Asset("sketchup/Jembatan Juminahan.skp", "data"),
      type: "skp",
    },
    {
      title: "Model 3D Revit (.RVT) — Jembatan Juminahan",
      url: r2Asset("revit/JEMBATAN JUMINAHAN (RVT 2025).rvt", "data"),
      type: "rvt",
    },
  ],
};
