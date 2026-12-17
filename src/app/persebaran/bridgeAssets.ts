
import type { BridgeMapItem } from "./types";

export function normalizeBridgeText(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

export function getBridgeAssetIds(bridge: BridgeMapItem): number[] {
  const nama = normalizeBridgeText(bridge.nama);

  // Winong Utara dan Winong Selatan
  if (nama.includes("winong")) return [4203737];

  // Kewek
  if (nama.includes("kewek")) return [4203746, 4203751];

  // Kleringan
  if (nama.includes("kleringan")) return [4203750, 4203751];

  // Muja Muju Utara dan Muja Muju Selatan
  if (nama.includes("mujamuju")) return [4204004];

  // Sardjito
  if (nama.includes("sardjito")) return [6194239];

  // Taman Sari Baru
  if (nama.includes("tamansaribaru")) return [6194297];

  // Serangan
  if (nama.includes("serangan")) return [6195655];

  // Tungkak
  if (nama.includes("tungkak")) return [6204253];

  // Sudirman
  if (nama.includes("sudirman")) return [6204263];

  // Pingit
  if (nama.includes("pingit")) return [6204297];

  // Juminahan
  if (nama.includes("juminahan")) return [6247959];

  return [];
}

export function hasBridge3DModel(bridge: BridgeMapItem): boolean {
  return getBridgeAssetIds(bridge).length > 0;
}

export function getBridgeOperationalStatus(
  bridge: Pick<BridgeMapItem, "nama">
): string {
  const nama = normalizeBridgeText(bridge.nama);

  return nama.includes("kewek")
    ? "Tidak Beroperasi"
    : "Beroperasi";
}
