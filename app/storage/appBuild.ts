declare const __APP_BUILD__: string | undefined;

/** Set by Vite at build time (see vite.config.ts); "dev" when running outside a build. */
export const APP_BUILD = typeof __APP_BUILD__ === "string" ? __APP_BUILD__ : "dev";
