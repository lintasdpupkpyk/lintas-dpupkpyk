import type { BridgeData } from "./types";
import { r2Asset } from "@/lib/assets";

export const juminahan: BridgeData = {
  id: null,
  slug: "juminahan",
  name: "Jembatan Juminahan",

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
    mainAssetId: 6204253,
    areaAssetId: 6252495,
    riverAssetId: 6252491,
  },

  photos: [
    {
    title: "Foto Jembatan Tungkak 1",
    url: r2Asset("landscape/tungkak 1.JPG"),
  },
    {
    title: "Foto Jembatan Tungkak 2",
    url: r2Asset("landscape/tungkak 2.jpeg"),
  },
    {
    title: "Foto Jembatan Tungkak 3",
    url: r2Asset("landscape/tungkak 3.jpeg"),
  },
    {
    title: "Foto Jembatan Tungkak 4",
    url: r2Asset("landscape/tungkak 4.jpeg"),
  },
  ],

  documents: [
    {
      title: "Dokumen Teknis Jembatan Tungkak",
      type: "pdf",
      url: r2Asset("Jembatan Tungkak.pdf", "data"),
    },
    {
      title: "Data DWG Jembatan Tungkak",
      type: "zip",
      url: r2Asset("jembatan_tungkak.zip", "data"),
    },
  ],
};
