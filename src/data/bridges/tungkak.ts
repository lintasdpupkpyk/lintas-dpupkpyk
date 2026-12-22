import type { BridgeData } from "./types";
import { r2Asset } from "@/lib/assets";
export const tungkak: BridgeData = {
  id: null,
  slug: "tungkak",
  name: "Jembatan Tungkak",

  identity: {
    roadNumber: "N_2051",
    roadName: "Jalan Kol. Sugiyono",
    village: "Keparakan",
    district: "Mergangsan",
    city: "Kota Yogyakarta",
    latitude: -7.815547222222222,
    longitude: 110.37466111111111,

    latitudeText: `7°48'55.97" LS`,
    longitudeText: `110°22'28.78" BT`,

    yearBuilt: 1981,
    operationalStatus: "Beroperasi",
    riverValue: 1,
    riverCondition: "Baik",

    lebar_trotoar: "1 meter",
    guiding_block: "Ada",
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
    construction: "Struktur Baja Komposit",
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
    imageryAssetId: 6259897,
    mainAssetId: 6253340,
    areaAssetId: 6257230,
    riverAssetId: 6253369,
  },
  streetView: {
    embedUrl:
      "https://www.google.com/maps/embed?pb=!4v1797240646414!6m8!1m7!1sx3fusxLl2Hc1OPaX7F3CKw!2m2!1d-7.815590881419863!2d110.3748605146153!3f287.4973362694158!4f0.7893932649379138!5f0.7820865974627469",
    mapillaryKey: "4958072444292363",
  },
  photos: [
    {
      title: "Foto Jembatan Tungkak Tampak Oblique",
      url: r2Asset("landscape/tungkak 1.JPG"),
    },
    {
      title: "Foto Jembatan Tungkak Tampak Atas",
      url: r2Asset("landscape/tungkak 2.jpeg"),
    },
    {
      title: "Foto Jembatan Tungkak Tampak Samping",
      url: r2Asset("landscape/tungkak 3.jpeg"),
    },
    {
      title: "Foto Jembatan Tungkak Tampak Bawah",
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
    {
      title: "Peta Topografi Situasi Jembatan Tungkak",
      type: "pdf",
      url: r2Asset("peta_topografi/Peta Topografi Situasi Jembatan Tungkak.pdf", "data"),
    },
    {
      title: "Peta Kontur Jembatan Tungkak",
      type: "pdf",
      url: r2Asset("peta_kontur/Peta Kontur Jembatan Tungkak.pdf", "data"),
    },
    {
      title: "Data Kontur Jembatan Tungkak",
      type: "zip",
      url: r2Asset("Kontur Tungkak.zip", "data"),
    },
    {
      title: "Model 3D SketchUp Jembatan Tungkak",
      url: r2Asset("sketchup/Jembatan Tungkak.skp", "data"),
      type: "skp",
    },
    {
      title: "Model 3D Revit Jembatan Tungkak",
      url: r2Asset("revit/JEMBATAN TUNGKAK (RVT 2025).rvt", "data"),
      type: "rvt",
    },
  ],
};
