import type { BridgeData } from "./types";
import { r2Asset } from "@/lib/assets";

export const pingit: BridgeData = {
  id: null,
  slug: "pingit",
  name: "Jembatan Pingit",

  identity: {
    roadNumber: "N_4068",
    roadName: "Jalan Kyai Mojo",
    village: "Bumijo",
    district: "Jetis",
    city: "Kota Yogyakarta",

    // Titik tengah bounding envelope CityGML
    latitude: -7.782694444444444,
    longitude: 110.35716666666666,

    latitudeText: `7°46'57.70" LS`,
    longitudeText: `110°21'25.80" BT`,

    yearBuilt: null,
    operationalStatus: "Beroperasi",
    riverValue: 0,
    riverCondition: "Baik",

    lebar_trotoar: "1.3 meter",
    guiding_block: "Tidak Ada",
  },

  dimensions: {
    length: 38,
    width: 16,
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
      value: 1,
      note: "Rusak Ringan",
    },
    {
      year: 2024,
      value: 1,
      note: "Rusak Ringan",
    },],

  currentCondition: {
    score: 1,
    condition: "Rusak Ringan",
    stability: "Mantap",
    handlingPlan: "Memerlukan Perbaikan Secara Rutin",
    construction: "Rangka Baja",
    damage: ["Perbaikan Pasangan Batu"],
    recommendations: ["Terdapat Pasangan Batu Keropos"],
  },

  components: {
    superstructure: [
      {
        name: "Struktur Atas",
        type: "Rangka Baja",
        value: 0,
      },
      {
        name: "Sistem Lantai",
        type: "Aspal",
        value: 1,
      },
      {
        name: "Perlengkapan (Sandaran, Railing, Pipa Cucuran)",
        type: "Beton dan Pipa Baja",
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
        type: "Beton",
        value: 0,
      },
      {
        name: "Dinding Penahan",
        type: "Pasangan Batu",
        value: 1,
      },
    ],
  },

  model: {
    terrainAssetId: 6247607,
    imageryAssetId: 6259858,
    mainAssetId: 6204297,
    areaAssetId: 6252556,
    riverAssetId: 6255987,
  },

  photos: [
    {
    title: "Foto Jembatan Pingit Tampak Bawah",
    url: r2Asset("landscape/Pingit Tampak Samping.JPG"),
  },
    {
    title: "Foto Jembatan Pingit 2",
    url: r2Asset("landscape/Pingit Tampak Bawah.jpeg"),
  },
    {
    title: "Foto Jembatan Pingit 3",
    url: r2Asset("landscape/Pingit Rangka.jpeg"),
  },
    {
    title: "Foto Jembatan Pingit 4",
    url: r2Asset("landscape/Pingit Tampak Depan.jpeg"),
  },
  ],

  documents: [
    {
      title: "Dokumen Teknis Jembatan Pingit",
      type: "pdf",
      url: r2Asset("Jembatan Pingit.pdf", "data"),
    },
    {
      title: "Data DWG Jembatan Pingit",
      type: "zip",
      url: r2Asset("jembatan_pingit.zip", "data"),
    },
    {
      title: "Peta Topografi Situasi Jembatan Pingit",
      type: "pdf",
      url: r2Asset("peta_topografi/Peta Topografi Situasi Jembatan Pingit.pdf", "data"),
    },
    {
      title: "Peta Kontur Jembatan Pingit",
      type: "pdf",
      url: r2Asset("peta_kontur/Peta Kontur Pingit.pdf", "data"),
    },
    {
      title: "Data Kontur Jembatan Pingit",
      type: "zip",
      url: r2Asset("Kontur Pingit.zip", "data"),
    },
    {
      title: "Model 3D SketchUp (.SKP) — Jembatan Pingit",
      url: r2Asset("sketchup/Jembatan Pingit.skp", "data"),
      type: "skp",
    },
    {
      title: "Model 3D Revit (.RVT) — Jembatan Juminahan",
      url: r2Asset("revit/JEMBATAN PINGIT.rvt", "data"),
      type: "rvt",
    },
  ],
};
