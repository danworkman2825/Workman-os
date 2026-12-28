/** Which deploy this code came from. Fixed at build time (next.config.ts), so an open page knows its own version. */
export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";
export const VERSION_HEADER = "x-app-version";
