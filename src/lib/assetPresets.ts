import type {
  Asset,
  AssetCategory,
  AssetCondition,
  AssetLifecycleStatus,
  TicketCategory,
} from '../types';

export const PRESET_PREFIX = 'preset:';

interface PresetMeta {
  bg: string;
  fg: string;
  accent: string;
  subtitle: string;
  svgPath: string;
}

const PRESET_MAP: Record<AssetCategory, PresetMeta> = {
  Printer: {
    bg: '#EEF2FF',
    fg: '#312E81',
    accent: '#4F46E5',
    subtitle: 'Perangkat Cetak',
    svgPath:
      '<rect x="74" y="34" width="92" height="32" rx="6" fill="#4F46E5" opacity="0.22"/><rect x="48" y="62" width="144" height="62" rx="12" fill="#4F46E5"/><rect x="74" y="102" width="92" height="44" rx="5" fill="#FFFFFF"/><rect x="86" y="114" width="54" height="6" rx="3" fill="#CBD5E1"/><rect x="86" y="126" width="68" height="6" rx="3" fill="#CBD5E1"/><circle cx="170" cy="80" r="6" fill="#A5B4FC"/>',
  },
  PC: {
    bg: '#EFF6FF',
    fg: '#1E3A8A',
    accent: '#2563EB',
    subtitle: 'Komputer Desktop',
    svgPath:
      '<rect x="48" y="42" width="106" height="78" rx="10" fill="#2563EB"/><rect x="58" y="52" width="86" height="58" rx="4" fill="#DBEAFE"/><rect x="88" y="120" width="26" height="16" fill="#1E40AF"/><rect x="72" y="136" width="58" height="8" rx="4" fill="#1E3A8A"/><rect x="166" y="44" width="38" height="98" rx="8" fill="#1E40AF"/><circle cx="185" cy="64" r="5" fill="#60A5FA"/><rect x="176" y="84" width="18" height="5" rx="2.5" fill="#93C5FD"/>',
  },
  Laptop: {
    bg: '#ECFEFF',
    fg: '#164E63',
    accent: '#0891B2',
    subtitle: 'Perangkat Portabel',
    svgPath:
      '<rect x="58" y="42" width="124" height="78" rx="10" fill="#0891B2"/><rect x="68" y="52" width="104" height="58" rx="4" fill="#CFFAFE"/><path d="M36 126h168l-10 14a8 8 0 01-7 4H53a8 8 0 01-7-4l-10-14z" fill="#155E75"/><rect x="102" y="129" width="36" height="5" rx="2.5" fill="#67E8F9"/>',
  },
  Jaringan: {
    bg: '#ECFDF5',
    fg: '#064E3B',
    accent: '#059669',
    subtitle: 'Router / Switch / AP',
    svgPath:
      '<rect x="52" y="92" width="136" height="40" rx="10" fill="#059669"/><circle cx="76" cy="112" r="5" fill="#6EE7B7"/><circle cx="94" cy="112" r="5" fill="#6EE7B7"/><circle cx="112" cy="112" r="5" fill="#D1FAE5"/><path d="M90 76a42 42 0 0160 0" stroke="#059669" stroke-width="8" stroke-linecap="round" fill="none"/><path d="M104 60a22 22 0 0132 0" stroke="#10B981" stroke-width="8" stroke-linecap="round" fill="none"/><rect x="150" y="106" width="24" height="12" rx="3" fill="#047857"/>',
  },
  Monitor: {
    bg: '#F5F3FF',
    fg: '#4C1D95',
    accent: '#7C3AED',
    subtitle: 'Layar Display',
    svgPath:
      '<rect x="44" y="38" width="152" height="90" rx="12" fill="#7C3AED"/><rect x="56" y="50" width="128" height="66" rx="5" fill="#EDE9FE"/><rect x="104" y="128" width="32" height="14" fill="#6D28D9"/><rect x="82" y="140" width="76" height="8" rx="4" fill="#5B21B6"/>',
  },
  Server: {
    bg: '#F1F5F9',
    fg: '#0F172A',
    accent: '#334155',
    subtitle: 'Infrastruktur / NAS',
    svgPath:
      '<rect x="54" y="30" width="132" height="32" rx="7" fill="#1E293B"/><rect x="54" y="70" width="132" height="32" rx="7" fill="#334155"/><rect x="54" y="110" width="132" height="32" rx="7" fill="#1E293B"/><circle cx="76" cy="46" r="5" fill="#22C55E"/><circle cx="76" cy="86" r="5" fill="#38BDF8"/><circle cx="76" cy="126" r="5" fill="#22C55E"/><rect x="96" y="42" width="72" height="8" rx="4" fill="#475569"/><rect x="96" y="82" width="72" height="8" rx="4" fill="#64748B"/><rect x="96" y="122" width="72" height="8" rx="4" fill="#475569"/>',
  },
  Lainnya: {
    bg: '#FFFBEB',
    fg: '#78350F',
    accent: '#D97706',
    subtitle: 'Perangkat Pendukung',
    svgPath:
      '<rect x="64" y="38" width="112" height="106" rx="16" fill="#D97706"/><circle cx="120" cy="82" r="22" fill="#FEF3C7"/><rect x="92" y="116" width="56" height="10" rx="5" fill="#FDE68A"/>',
  },
};

export function getPresetSvgDataUrl(category: AssetCategory): string {
  const meta = PRESET_MAP[category] || PRESET_MAP.Lainnya;
  const safeLabel = String(category || 'Lainnya')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 176"><rect width="240" height="176" fill="${meta.bg}"/>${meta.svgPath}<text x="120" y="164" font-family="sans-serif" font-size="11" font-weight="600" fill="${meta.fg}" text-anchor="middle" opacity="0.75">${safeLabel} · ${meta.subtitle}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function isAssetPresetUrl(url: string): boolean {
  return url.startsWith(PRESET_PREFIX);
}

export function makePresetToken(category: AssetCategory): string {
  return `${PRESET_PREFIX}${category}`;
}

export function resolveAssetDisplayPhoto(asset: Pick<Asset, 'photo_url' | 'category'>): string {
  const url = asset.photo_url || '';
  if (url.startsWith(PRESET_PREFIX)) {
    const cat = url.slice(PRESET_PREFIX.length) as AssetCategory;
    return getPresetSvgDataUrl(PRESET_MAP[cat] ? cat : asset.category);
  }
  if (
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('blob:') ||
    /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(url)
  ) {
    return url;
  }
  return getPresetSvgDataUrl(asset.category);
}

export function mapAssetCategoryToTicketCategory(cat: AssetCategory): TicketCategory {
  switch (cat) {
    case 'Printer':
      return 'Printer';
    case 'Jaringan':
      return 'Jaringan';
    case 'PC':
    case 'Laptop':
    case 'Monitor':
    case 'Server':
      return 'Hardware';
    default:
      return 'Lainnya';
  }
}

export function getConditionTextClass(condition: AssetCondition): string {
  switch (condition) {
    case 'Baik':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Perlu Perbaikan':
      return 'text-amber-700 dark:text-amber-400';
    case 'Rusak Berat':
      return 'text-red-700 dark:text-red-400';
    case 'Cadangan/Spare':
      return 'text-blue-700 dark:text-blue-400';
    default:
      return 'text-slate-500 dark:text-slate-400';
  }
}

export function conditionToLifecycleStatus(condition: AssetCondition): AssetLifecycleStatus {
  switch (condition) {
    case 'Baik':
      return 'Aktif';
    case 'Perlu Perbaikan':
      return 'Dalam Perbaikan';
    case 'Cadangan/Spare':
      return 'Cadangan/Spare';
    case 'Rusak Berat':
    case 'Retired':
      return 'Rusak/Dihapuskan';
    default:
      return 'Aktif';
  }
}

export function lifecycleStatusToCondition(status: AssetLifecycleStatus): AssetCondition {
  switch (status) {
    case 'Aktif':
      return 'Baik';
    case 'Dalam Perbaikan':
      return 'Perlu Perbaikan';
    case 'Cadangan/Spare':
      return 'Cadangan/Spare';
    case 'Rusak/Dihapuskan':
      return 'Rusak Berat';
  }
}

export function resolveAssetLifecycleStatus(
  asset: Pick<Asset, 'condition' | 'lifecycle_status'>
): AssetLifecycleStatus {
  if (
    asset.lifecycle_status === 'Aktif' ||
    asset.lifecycle_status === 'Dalam Perbaikan' ||
    asset.lifecycle_status === 'Cadangan/Spare' ||
    asset.lifecycle_status === 'Rusak/Dihapuskan'
  ) {
    return asset.lifecycle_status;
  }
  return conditionToLifecycleStatus(asset.condition);
}

export function getLifecycleBadgeClass(status: AssetLifecycleStatus): string {
  switch (status) {
    case 'Aktif':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800';
    case 'Dalam Perbaikan':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800';
    case 'Cadangan/Spare':
      return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800';
    case 'Rusak/Dihapuskan':
      return 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800';
  }
}

export interface MaintenanceDueInfo {
  label: string;
  isOverdue: boolean;
  isDueSoon: boolean;
  className: string;
}

export function getMaintenanceDueStatus(
  asset: Pick<Asset, 'next_maintenance_date'>
): MaintenanceDueInfo | null {
  if (!asset.next_maintenance_date) return null;
  const target = new Date(`${asset.next_maintenance_date}T00:00:00`).getTime();
  if (Number.isNaN(target)) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((target - today.getTime()) / 86400000);
  if (diffDays < 0) {
    return {
      label: `Maintenance terlambat ${Math.abs(diffDays)} hari`,
      isOverdue: true,
      isDueSoon: false,
      className:
        'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800',
    };
  }
  if (diffDays <= 7) {
    return {
      label: diffDays === 0 ? 'Maintenance hari ini' : `Maintenance ${diffDays} hari lagi`,
      isOverdue: false,
      isDueSoon: true,
      className:
        'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    };
  }
  return {
    label: `Jadwal: ${asset.next_maintenance_date}`,
    isOverdue: false,
    isDueSoon: false,
    className:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };
}

export function generateAssetCodePrefix(category: AssetCategory): string {
  switch (category) {
    case 'Printer':
      return 'AST-PRN';
    case 'PC':
      return 'AST-PC';
    case 'Laptop':
      return 'AST-LPT';
    case 'Jaringan':
      return 'AST-NET';
    case 'Monitor':
      return 'AST-MON';
    case 'Server':
      return 'AST-SRV';
    default: {
      const cleaned = String(category || '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');
      const tag = cleaned.slice(0, 3) || 'ETC';
      return `AST-${tag}`;
    }
  }
}

/** Format: AST-<KATEGORI>-<TAHUN>-<URUT3>, e.g. AST-PRN-2026-001 */
export function generateAutoAssetCode(
  category: AssetCategory,
  existingAssets: Pick<Asset, 'asset_code'>[],
  year: number = new Date().getFullYear()
): string {
  const prefix = `${generateAssetCodePrefix(category)}-${year}`;
  const regex = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  let maxSeq = 0;
  for (const a of existingAssets) {
    const code = (a.asset_code || '').trim().toUpperCase();
    const match = code.match(regex);
    if (match) {
      const n = parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return `${prefix}-${String(maxSeq + 1).padStart(3, '0')}`;
}
