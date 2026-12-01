const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
const explorerBaseUrl = (
  import.meta.env.VITE_CONCORDIUM_EXPLORER_URL ?? 'https://testnet.ccdscan.io'
)
  .trim()
  .replace(/\/+$/, '');
const appTitle = (
  import.meta.env.VITE_APP_TITLE ?? 'VERA — Verified Environmental Responsibility Agent'
).trim();

export const frontendEnv = {
  apiBaseUrl,
  explorerBaseUrl,
  appTitle,
} as const;

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return apiBaseUrl ? `${apiBaseUrl}${normalizedPath}` : normalizedPath;
}
