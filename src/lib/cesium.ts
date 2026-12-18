
export const CESIUM_ION_TOKEN =
  process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN ?? "";

export function getCesiumToken(): string {
  if (!CESIUM_ION_TOKEN) {
    throw new Error("Cesium ion token belum dikonfigurasi");
  }

  return CESIUM_ION_TOKEN;
}
