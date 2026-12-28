export interface SalConfig {
  siteUrl: string;
  apiUrl: string;
  logUrl: string;
  mcpUrl: string;
  origin: string;
  gatewayUrl: string;
}

export interface SalEnvSource {
  VITE_SAL_SITE_URL?: string;
  VITE_SAL_API_URL?: string;
  VITE_SAL_LOG_URL?: string;
  VITE_SAL_MCP_URL?: string;
  VITE_SAL_ORIGIN?: string;
  VITE_SAL_GATEWAY_URL?: string;
}

export const DEFAULT_SAL_CONFIG: Readonly<SalConfig> = {
  siteUrl: 'https://sal.arflabs.dev',
  apiUrl: 'https://sal-api.arflabs.dev',
  logUrl: 'https://sal-log.arflabs.dev',
  mcpUrl: 'https://sal-mcp.arflabs.dev/mcp',
  origin: 'arflabs.dev/sal/v1',
  gatewayUrl: '',
};

function stripTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function resolveSalConfig(env: SalEnvSource): SalConfig {
  const siteUrl = stripTrailingSlash(env.VITE_SAL_SITE_URL || DEFAULT_SAL_CONFIG.siteUrl);
  const apiUrl = stripTrailingSlash(env.VITE_SAL_API_URL || DEFAULT_SAL_CONFIG.apiUrl);
  const logUrl = stripTrailingSlash(env.VITE_SAL_LOG_URL || DEFAULT_SAL_CONFIG.logUrl);
  const mcpUrl = stripTrailingSlash(env.VITE_SAL_MCP_URL || DEFAULT_SAL_CONFIG.mcpUrl);
  const origin = (env.VITE_SAL_ORIGIN || DEFAULT_SAL_CONFIG.origin).trim();
  const gatewayUrl = env.VITE_SAL_GATEWAY_URL ? stripTrailingSlash(env.VITE_SAL_GATEWAY_URL) : '';

  return {
    siteUrl,
    apiUrl,
    logUrl,
    mcpUrl,
    origin,
    gatewayUrl,
  };
}

export const salConfig: SalConfig = resolveSalConfig(import.meta.env);
