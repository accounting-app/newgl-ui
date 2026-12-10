export type AppEnv = "local" | "development" | "staging" | "production";

export const APP_ENV = (process.env.APP_ENV as AppEnv) || "local";
export const NEXT_PUBLIC_APP_ENV = (process.env.NEXT_PUBLIC_APP_ENV as AppEnv) || "local";

export const LOCAL_BASE_API_URL = "http://localhost:3001/api";
export const DEV_BASE_API_URL = "http://localhost:3001/api";
export const STAGING_BASE_API_URL = "https://newgl.serveousercontent.com/api";
export const PRODUCTION_BASE_API_URL = "https://newgl-api.fly.dev/api";

export const APP_ENV_CONFIG: Record<AppEnv, { BASE_API_URL: string }> = {
  local: { BASE_API_URL: LOCAL_BASE_API_URL },
  development: { BASE_API_URL: DEV_BASE_API_URL },
  staging: { BASE_API_URL: STAGING_BASE_API_URL },
  production: { BASE_API_URL: PRODUCTION_BASE_API_URL }
};

// NEXT_PUBLIC_API_URL, when set, overrides the per-environment default.
export const BASE_API_URL =
  process.env.NEXT_PUBLIC_API_URL || APP_ENV_CONFIG[NEXT_PUBLIC_APP_ENV].BASE_API_URL;

// Every tenant has exactly one ledger today, created at bootstrap with this
// name (mirrors newgl-api's LEDGER_NAME default -- see configuration/index.ts
// there). Revisit once multiple ledgers per tenant are exposed in the UI.
export const PRIMARY_LEDGER_NAME = "company";

// Google Drive picker for receipts. Both are public by design (they identify the app, not a secret) and must be
// restricted in Google Cloud to this site's address. Empty means the Drive option stays off.
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
export const GOOGLE_PICKER_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_PICKER_API_KEY ?? "";

// Where "Order checks" sends people: the check-printing partner's ordering page. Empty keeps the option off.
export const ORDER_CHECKS_URL = process.env.NEXT_PUBLIC_ORDER_CHECKS_URL ?? "";

// "Give feedback" opens an email to this address; "Help" opens this page. Each stays hidden until its value is set.
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? "";
export const HELP_URL = process.env.NEXT_PUBLIC_HELP_URL ?? "";
