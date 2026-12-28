/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SAL_SITE_URL?: string;
  readonly VITE_SAL_API_URL?: string;
  readonly VITE_SAL_LOG_URL?: string;
  readonly VITE_SAL_MCP_URL?: string;
  readonly VITE_SAL_ORIGIN?: string;
  readonly VITE_SAL_GATEWAY_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
