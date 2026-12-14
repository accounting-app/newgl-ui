export type CheckType = "voucher" | "standard";
export type CheckPrintSettings = { checkType: CheckType; offsetXmm: number; offsetYmm: number };

export const DEFAULT_CHECK_SETTINGS: CheckPrintSettings = { checkType: "voucher", offsetXmm: 0, offsetYmm: 0 };
export const MAX_CHECK_OFFSET_MM = 25;

export const checkSettingsKey = (companyName: string) => `newgl:phase1:${companyName}:check-print-settings`;

/** Never trust what is in storage: a bad type becomes the default and offsets stay within +-25 mm, one decimal. */
export function sanitizeCheckSettings(raw: unknown): CheckPrintSettings {
  const value = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof CheckPrintSettings, unknown>>;
  const offset = (input: unknown) => {
    const number = typeof input === "number" ? input : Number(input);
    return Number.isFinite(number) ? Math.round(Math.max(-MAX_CHECK_OFFSET_MM, Math.min(MAX_CHECK_OFFSET_MM, number)) * 10) / 10 : 0;
  };
  return { checkType: value.checkType === "standard" ? "standard" : "voucher", offsetXmm: offset(value.offsetXmm), offsetYmm: offset(value.offsetYmm) };
}
