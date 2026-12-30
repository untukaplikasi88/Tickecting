import type { Asset } from '../types';
import { PRESET_PREFIX } from './assetPresets';

const FALLBACK_ORIGIN = 'https://tickecting-wkho.netlify.app';

export function getAppOrigin(): string {
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_APP_URL) {
    const envUrl = String(import.meta.env.VITE_APP_URL).trim();
    if (envUrl) return envUrl.replace(/\/+$/, '');
  }
  return FALLBACK_ORIGIN;
}

/**
 * Generates the canonical QR payload URL for an asset:
 *   `${window.location.origin}/asset/${encodeURIComponent(assetCode)}`
 * Falls back to serial_number if asset_code is not yet filled in draft form.
 */
export function buildAssetDetailUrl(
  asset: Pick<Asset, 'asset_code' | 'serial_number'>
): string {
  const code = (asset.asset_code || '').trim() || (asset.serial_number || '').trim();
  if (!code) return '';
  return `${getAppOrigin()}/asset/${encodeURIComponent(code)}`;
}

export function buildAssetDetailPath(code: string): string {
  const clean = code.trim();
  if (!clean) return '/';
  return `/asset/${encodeURIComponent(clean)}`;
}

/** Safe decodeURIComponent helper that never throws on malformed strings */
function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Parses `/asset/:code`, `#/asset/:code`, or `?asset=:code` from a Location-like object.
 */
export function parseRouteAssetCodeFromLocation(
  loc?: Pick<Location, 'pathname' | 'search' | 'hash'>
): string | null {
  const target =
    loc ||
    (typeof window !== 'undefined'
      ? {
          pathname: window.location.pathname,
          search: window.location.search,
          hash: window.location.hash,
        }
      : null);
  if (!target) return null;

  const pathMatch = target.pathname.match(/^\/asset\/([^/?#]+)\/?$/i);
  if (pathMatch?.[1]) {
    const decoded = safeDecode(pathMatch[1]).trim();
    if (decoded) return decoded;
  }

  if (target.hash) {
    const hashMatch = target.hash.match(/^#?\/?asset\/([^/?#]+)\/?$/i);
    if (hashMatch?.[1]) {
      const decoded = safeDecode(hashMatch[1]).trim();
      if (decoded) return decoded;
    }
  }

  if (target.search) {
    try {
      const params = new URLSearchParams(target.search);
      const qAsset = params.get('asset')?.trim();
      if (qAsset) return qAsset;
      const returnTo = params.get('returnTo')?.trim();
      if (returnTo) {
        const retMatch = returnTo.match(/^\/asset\/([^/?#]+)\/?$/i);
        if (retMatch?.[1]) {
          const decoded = safeDecode(retMatch[1]).trim();
          if (decoded) return decoded;
        }
      }
    } catch {
      // Ignore malformed query string
    }
  }

  return null;
}

/**
 * Extracts either the asset code from a scanned QR URL (`https://.../asset/AST-PRN-001`,
 * `/asset/AST-PRN-001`, `#/asset/...`, `?asset=...`) OR returns legacy raw S/N / asset code text intact.
 */
export function extractAssetCodeFromInput(rawInput: string): string {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return '';

  // Direct full URL (http:// or https://)
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const fromUrl = parseRouteAssetCodeFromLocation({
        pathname: parsed.pathname,
        search: parsed.search,
        hash: parsed.hash,
      });
      if (fromUrl) return fromUrl;
    } catch {
      // Fall through to path pattern matching
    }
  }

  // Relative `/asset/:code` or `#/asset/:code`
  const relMatch = trimmed.match(/^(?:#?\/?)asset\/([^/?#]+)/i);
  if (relMatch?.[1]) {
    return safeDecode(relMatch[1]).trim();
  }

  return trimmed;
}

export function hasRealAssetPhoto(asset: Pick<Asset, 'photo_url' | 'photo_path'>): boolean {
  const path = (asset.photo_path || '').trim();
  const url = (asset.photo_url || '').trim();
  if (path) return true;
  if (!url || url.startsWith(PRESET_PREFIX)) return false;
  return (
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('blob:') ||
    /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(url)
  );
}
