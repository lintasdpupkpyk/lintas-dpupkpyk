import type { BridgeData } from "./types";
import { r2Asset } from "@/lib/assets";

export const pingit: BridgeData = {
  id: null,
  slug: "pingit",
  name: "Jembatan Pingit",

  identity: {
    roadNumber: "N_2051",
    roadName: "Jalan Kol. Sugiyono",
    village: "Keparakan",
    district: "Mergangsan",
    city: "Kota Yogyakarta",

    // Titik tengah bounding envelope CityGML
    latitude: -7.815547222222222,
    longitude: 110.37466111111111,

    latitudeText: `7°48'55.97" LS`,
    longitudeText: `110°22'28.78" BT`,

    yearBuilt: 1981,
    operationalStatus: "Beroperasi",
    riverValue: 1,
    riverCondition: "Baik",
  },

  dimensions: {
    length: 29,
    width: 15.3,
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
    construction: "Rangka Baja",
    damage: ["Struktur Baja Mulai Terjadi Korosi"],
    recommendations: ["Pengecatan Ulang Struktur Baja"],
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
        type: "Beton dan Pas. Bata",
        value: 1,
      },
    ],

    substructure: [
      {
        name: "Abutmen/Pilar",
        type: "Beton Bertulang",
        value: 2,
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
    imageryAssetId: 6259858,
    mainAssetId: 6204297,
    areaAssetId: 6252556,
    riverAssetId: 6255987,
  },

  photos: [
    {
    title: "Foto Jembatan Pingit Tampak Bawah",
    url: r2Asset("landscape/pingit.png"),
  },
    {
    title: "Foto Jembatan Pingit 2",
    url: r2Asset("landscape/pingit 2.jpeg"),
  },
    {
    title: "Foto Jembatan Pingit 3",
    url: r2Asset("landscape/pingit 3.jpeg"),
  },
    {
    title: "Foto Jembatan Pingit 4",
    url: r2Asset("landscape/pingit 4.jpeg"),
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
