import type { BridgeData } from "./types";
import { r2Asset } from "@/lib/assets";

export const sudirman: BridgeData = {
  id: null,
  slug: "sudirman",
  name: "Jembatan Jendral Sudirman",

  identity: {
    roadNumber: "N_1105",
    roadName: "Jalan Jend. Sudirman",
    village: "Cokrodiningratan",
    district: "Jetis",
    city: "Kota Yogyakarta",

    // Titik tengah bounding envelope CityGML
    latitude: -7.815547222222222,
    longitude: 110.37466111111111,

    latitudeText: `7°48'55.97" LS`,
    longitudeText: `110°22'28.78" BT`,

    yearBuilt: "1958 & 2002",
    operationalStatus: "Beroperasi",
    riverValue: 1,
    riverCondition: "Baik",

    lebar_trotoar: "1.8 meter",
    guiding_block: "Ada",
  },

  dimensions: {
    length: 72,
    width: 22.15,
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
    construction: "Balok Lengkung & Girder Prategang",
    damage: ["Aspal Aus"],
    recommendations: ["Pelapisan Ulang Aspal"],
  },

  components: {
    superstructure: [
      {
        name: "Struktur Atas",
        type: "Balok Lengkung & Girder Prategang",
        value: 0,
      },
      {
        name: "Sistem Lantai",
        type: "Aspal",
        value: 2,
      },
      {
        name: "Perlengkapan (Sandaran, Railing, Pipa Cucuran)",
        type: "Beton",
        value: 0,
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
        value: 0,
      },
    ],
  },

  model: {
    terrainAssetId: 6247607,
    imageryAssetId: 6259889,
    mainAssetId: 6253438,
    areaAssetId: 6265767,
    riverAssetId: 6265763,
  },

  photos: [
    {
      title: "Foto Jembatan Sudirman Atas",
      url: r2Asset("landscape/sudirman 1.JPG"),
    },
    {
      title: "Foto Jembatan Sudirman Samping",
      url: r2Asset("landscape/sudirman 2.jpeg"),
    },
    {
      title: "Foto Jembatan Sudirman Bawah",
      url: r2Asset("landscape/sudirman 3.jpeg"),
    },
    {
      title: "Foto Jembatan Sudirman Oblique",
      url: r2Asset("landscape/sudirman 4.jpeg"),
    },
  ],

  documents: [
    {
      title: "Dokumen Teknis Jembatan Sudirman",
      type: "pdf",
      url: r2Asset("Jembatan Sudirman.pdf", "data"),
    },
    {
      title: "Data DWG Jembatan Sudirman",
      type: "zip",
      url: r2Asset("jembatan_sudirman.zip", "data"),
    },
    {
      title: "Peta Topografi Situasi Jembatan Sudirman",
      type: "pdf",
      url: r2Asset("peta_topografi/Peta Topografi Situasi Jembatan Sudirman.pdf", "data"),
    },
    {
      title: "Peta Kontur Jembatan Sudirman",
      type: "pdf",
      url: r2Asset("peta_kontur/Peta Kontur Jembatan Sudirman.pdf", "data"),
    },
    {
      title: "Data Kontur Jembatan Sudirman",
      type: "zip",
      url: r2Asset("Kontur Sudirman.zip", "data"),
    },
    {
      title: "Model 3D SketchUp Jembatan Sudirman",
      url: r2Asset("sketchup/Jembatan Sudirman.skp", "data"),
      type: "skp",
    },
    {
      title: "Model 3D Revit Jembatan Sudirman",
      url: r2Asset("revit/JEMBATAN SUDIRMAN.rvt", "data"),
      type: "rvt",
    },
  ],
};
