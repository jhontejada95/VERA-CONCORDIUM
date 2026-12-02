import { frontendEnv } from '@/lib/env';
import type { ContractRef } from '@/types/vera';

export function shortHash(hash: string | null | undefined, head = 8, tail = 6): string {
  if (!hash) return '—';
  if (hash.length <= head + tail + 1) return hash;
  return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}

export function fmt(value: unknown, digits = 2): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
  }
  if (value === null || value === undefined) return '—';
  return String(value);
}

/* ───────── HTML escaping (para documentos generados como texto HTML) ───────── */

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** `fmt()` escapado para interpolarlo dentro de una plantilla HTML. */
export function fmtHtml(value: unknown, digits = 2): string {
  return escapeHtml(fmt(value, digits));
}

export function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function microToCcd(micro: number | undefined): string {
  if (micro === undefined) return '—';
  return (micro / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 6 });
}

export function fmtDate(iso: string | number | undefined, withTime = true): string {
  if (iso === undefined || iso === '') return '—';
  const date = typeof iso === 'number' ? new Date(iso * 1000) : new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    ...(withTime ? { hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short' } : {}),
  });
}

export function stringifyValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return fmt(value, 4);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return JSON.stringify(value);
}

/* ───────── CCDScan links (base URL always from env, never hardcoded) ───────── */

export function contractUrl(ref: ContractRef | undefined): string {
  const base = frontendEnv.explorerBaseUrl;
  if (!ref) return base;
  return `${base}/?dcount=1&dentity=contract&dcontractAddressIndex=${ref.index}&dcontractAddressSubindex=${ref.subindex}`;
}

export function txUrl(hash: string | undefined): string {
  const base = frontendEnv.explorerBaseUrl;
  if (!hash) return base;
  return `${base}/?dcount=1&dentity=transaction&dhash=${hash}`;
}

export function accountUrl(address: string | undefined): string {
  const base = frontendEnv.explorerBaseUrl;
  if (!address) return base;
  return `${base}/?dcount=1&dentity=account&daddress=${address}`;
}

export function contractLabel(ref: ContractRef | undefined): string {
  return ref ? `<${ref.index},${ref.subindex}>` : '<—,—>';
}

/* ───────── Downloads & clipboard ───────── */

export function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Abre una ventana de impresión con un documento HTML ya escapado.
 *
 * No se usa `noopener` en `window.open`: con esa feature el navegador devuelve
 * `null` y no se puede escribir el documento. En su lugar se corta el vínculo
 * con la ventana de origen (`opener = null`) antes de escribir el contenido.
 */
export function openPrintWindow(html: string, features?: string): boolean {
  const win = window.open('', '_blank', features);
  if (!win) return false;
  win.opener = null;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export const GITHUB_REPO_URL = 'https://github.com/jhontejada95/VERA-CONCORDIUM';
