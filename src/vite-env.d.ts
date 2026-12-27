/// <reference types="vite/client" />

/** Set in vite.config.ts */
declare const __PASSPORT_AI__: boolean;

interface ImportMetaEnv {
  readonly VITE_GEMINI_API_KEY?: string;
  readonly VITE_GEMINI_MODEL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

