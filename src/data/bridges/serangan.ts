import type { BridgeData } from "./types";
import { r2Asset } from "@/lib/assets";

export const serangan: BridgeData = {
  id: null,
  slug: "serangan",
  name: "Jembatan Serangan",

  identity: {
    roadNumber: "N_4002",
    roadName: "Jembatan Serangan",
    village: "Wirobrajan",
    district: "Wirobrajan",
    city: "Kota Yogyakarta",
    latitude: -7.801075,
    longitude: 110.35479722,
    latitudeText: `-7°48'3.87" LS`,
    longitudeText: `110°21'17.27" BT`,
    yearBuilt: null,
    operationalStatus: "Beroperasi",
    riverValue: 2,
    riverCondition: "Rusak Sedang",
    lebar_trotoar: "1.68 meter",
    guiding_block: "Ada",
  },
  dimensions: {
    length: 32.5,
    width: 15.2,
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
    stability: "Tidak Mantap",
    handlingPlan: "Memerlukan Perbaikan Berkala",
    construction: "Girder Prategang",
    damage: ["Pas. Batu Depan Abt Sudah Mulai Tergerus"],
    recommendations: ["Perbaikan Pas. Batu"],
  },
  components: {
    superstructure: [
      {
        name: "Struktur Atas",
        type: "Girder Prategang",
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
        value: 1,
      },
    ],
  },

  model: {
    terrainAssetId: 6247607,
    imageryAssetId: 6259885,
    mainAssetId: 6195655,
    areaAssetId: 6252596,
    riverAssetId: 6255993,
  },
  streetView: {
    embedUrl:
      "https://www.google.com/maps/embed?pb=!4v1797238202036!6m8!1m7!1s8djg4LWZWPfPnSkqX662nQ!2m2!1d-7.801075363063291!2d110.3549480736865!3f273.82984399648007!4f-1.6625129955594247!5f0.7820865974627469",
    mapillaryKey: "1342547607160062",
  },
  photos: [
    {
      title: "Foto Jembatan Serangan Tampak Oblique",
      url: r2Asset("landscape/serangan.jpg"),
    },
    {
      title: "Foto Jembatan Serangan Tampak Bawah",
      url: r2Asset("landscape/serangan 2.jpeg"),
    },
    {
      title: "Foto Jembatan Serangan Sisi Kiri",
      url: r2Asset("landscape/serangan 3.jpeg"),
    },
    {
      title: "Foto Jembatan Serangan Sisi Kanan",
      url: r2Asset("landscape/serangan4.jpeg"),
    },
  ],

  documents: [
    {
      title: "Dokumen Teknis Jembatan Serangan",
      type: "pdf",
      url: r2Asset("Jembatan Serangan.pdf", "data"),
    },
    {
      title: "Data DWG Jembatan Serangan",
      type: "zip",
      url: r2Asset("jembatan_serangan.zip", "data"),
    },
    {
      title: "Peta Topografi Situasi Jembatan Serangan",
      type: "pdf",
      url: r2Asset("peta_topografi/Peta Topografi Situasi Serangan.pdf", "data"),
    },
    {
      title: "Peta Kontur Jembatan Serangan",
      type: "pdf",
      url: r2Asset("peta_kontur/Peta Kontur Serangan.pdf", "data"),
    },
    {
      title: "Data Kontur Jembatan Serangan",
      type: "zip",
      url: r2Asset("Kontur Serangan.zip", "data"),
    },
    {
      title: "Model 3D SketchUp Jembatan Serangan",
      url: r2Asset("sketchup/Jembatan Serangan.skp", "data"),
      type: "skp",
    },
    {
      title: "Model 3D Revit Jembatan Serangan",
      url: r2Asset("revit/JEMBATAN SERANGAN.rvt", "data"),
      type: "rvt",
    },
  ],
};
