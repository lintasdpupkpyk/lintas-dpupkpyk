import type { BridgeData } from "./types";
import { r2Asset } from "@/lib/assets";
export const tamansariBaru: BridgeData = {
  id: null,
  slug: "tamansariBaru",
  name: "Jembatan Tamansari Baru",

  identity: {
    roadNumber: "N_3048",
    roadName:
      "Jl. Sugeng Jeroni (Sisi Barat) dan Jl. Sugeng Jeroni (Sisi Timur)",
    village: "Patangpuluhan",
    district: "Wirobrajan",
    city: "Kota Yogyakarta",
    latitude: -7.812283,
    longitude: 110.3520840,
    latitudeText: `7°48'44.22" LS`,
    longitudeText: `110°21'07.50" BT`,
    yearBuilt: 1980,
    operationalStatus: "Beroperasi",
    riverValue: 0,
    riverCondition: "Baik",
    lebar_trotoar: "0.98 meter",
    guiding_block: "Tidak Ada",
  },
  dimensions: {
    length: 51,
    width: 14.5,
    spans: 1,
  },
  history: [
    {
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
      value: 2,
      note: "Rusak Sedang",
    },
    {
      year: 2024,
      value: 2,
      note: "Rusak Sedang",
    },
  ],
  currentCondition: {
    score: 2,
    condition: "Rusak Sedang",
    stability: "Tidak Mantap",
    handlingPlan: "Memerlukan Penanganan Segera",
    construction: "Rangka Baja",
    damage: [
      "Permukaan aspal sudah aus.",
    ],
    recommendations: [
      "Pelapisan permukaan aspal ulang.",
    ],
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
        value: 2,
      },
      {
        name: "Perlengkapan (Sandaran, Railing, Pipa Cucuran)",
        type: "Beton dan Pipa Baja",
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
    imageryAssetId: 6259895,
    mainAssetId: 6257338,
    areaAssetId: 6257342,
    riverAssetId: 6252097,
  },

  streetView: {
    embedUrl:
      "https://www.google.com/maps/embed?pb=!4v1797234398001!6m8!1m7!1sagXeuJEJ7rtO6m0jwXnDqQ!2m2!1d-7.812261783926201!2d110.351978178236!3f103.9475164727343!4f-6.986107354161945!5f0.7820865974627469",

    mapillaryKey: "1587571199066388",
  },

  photos: [
    {
      title: "Foto Jembatan Tamansari Baru Tampak Oblique",
      url: r2Asset("landscape/tamansaribaru_1.JPG"),
    },
    {
      title: "Foto Jembatan Tamansari Baru Tampak Atas",
      url: r2Asset("landscape/tamansaribaru_2.JPG"),
    },
    {
      title: "Foto Jembatan Tamansari Baru Sisi Kiri",
      url: r2Asset("landscape/tamansaribaru_3.JPG"),
    },
    {
      title: "Foto Jembatan Tamansari Baru Tampak Bawah",
      url: r2Asset("landscape/tamansaribaru_4.jpeg"),
    },
  ],

  documents: [
    {
      title: "Dokumen Teknis Jembatan Tamansari Baru",
      type: "pdf",
      url: r2Asset("Jembatan Taman Sari Baru.pdf", "data"),
    },
    {
      title: "Data DWG Jembatan Tamansari Baru",
      type: "zip",
      url: r2Asset("jembatan_taman_sari_baru.zip", "data"),
    },
    {
      title: "Peta Topografi Situasi Jembatan Sardjito",
      type: "pdf",
      url: r2Asset("peta_topografi/Peta Topografi Situasi Jembatan Sugeng Jeroni.pdf", "data"),
    },
    {
      title: "Peta Kontur Jembatan Sardjito",
      type: "pdf",
      url: r2Asset("peta_kontur/Peta Kontur Jembatan Sugeng Jeroni.pdf", "data"),
    },
    {
      title: "Data Kontur Jembatan Tamansari Baru",
      type: "zip",
      url: r2Asset("Kontur Sugeng Jeroni.zip", "data"),
    },
    {
      title: "Model 3D SketchUp Jembatan Tamansari Baru",
      url: r2Asset("sketchup/Jembatan Tamansari Baru.skp", "data"),
      type: "skp",
    },
    {
      title: "Model 3D Revit Jembatan Tamansari Baru",
      url: r2Asset("revit/JEMBATAN SUGENG JERONI (RVT 2025).rvt", "data"),
      type: "rvt",
    },
  ],

};
