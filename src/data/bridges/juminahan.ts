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

    latitudeText: `7° 47' 48.27" LS`,
    longitudeText: `110° 22' 12.40" BT`,

    yearBuilt: 1989,
    operationalStatus: "Beroperasi",
    riverValue: 1,
    riverCondition: "Baik",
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
    damage: ["Terjadi Korosi Beberapa Bagian Gelagar Baja"],
    recommendations: ["Melakukan Pengecatan Gelagar Baja Dengan Cat Anti Karat"],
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
    mainAssetId: 6247959,
    areaAssetId: 6252473,
    riverAssetId: 6252471,
  },

  photos: [
    {
    title: "Foto Jembatan Juminahan 1",
    url: r2Asset("landscape/tungkak 1.JPG"),
  },
    {
    title: "Foto Jembatan Juminahan 2",
    url: r2Asset("landscape/tungkak 2.jpeg"),
  },
    {
    title: "Foto Jembatan Juminahan 3",
    url: r2Asset("landscape/tungkak 3.jpeg"),
  },
    {
    title: "Foto Jembatan Juminahan 4",
    url: r2Asset("landscape/tungkak 4.jpeg"),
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
  ],
};
