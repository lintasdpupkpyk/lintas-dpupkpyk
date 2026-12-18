
export const CESIUM_ACCOUNTS = {
  account: {
    label: "Cesium Account",
    token: process.env.NEXT_PUBLIC_CESIUM_ION_TOKEN ?? "",
  },
} as const;

export type CesiumAccount = keyof typeof CESIUM_ACCOUNTS;

export function getCesiumToken(
  account: CesiumAccount = "accountA"
): string {
  const token = CESIUM_ACCOUNTS[account].token;

  if (!token) {
    throw new Error(
      `Cesium token untuk ${account} belum dikonfigurasi`
    );
  }

  return token;
}
