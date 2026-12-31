import type { Asset, Ticket, TicketPriority } from '../types';

/** Target batas waktu respons SLA (jam) berdasarkan prioritas */
export const SLA_THRESHOLDS_HOURS: Record<TicketPriority, number> = {
  Critical: 1,
  Tinggi: 2,
  Sedang: 24,
  Rendah: 72,
};

export interface TicketSlaInfo {
  thresholdHours: number;
  elapsedMinutes: number;
  agingLabel: string;
  isWarning: boolean;
  isOverdue: boolean;
  badgeLabel: string;
  badgeClass: string;
}

export function formatAgingShort(minutes: number): string {
  const m = Math.max(0, Math.floor(minutes));
  if (m < 60) return `${m}m`;
  const hrs = Math.floor(m / 60);
  if (hrs < 24) {
    const remM = m % 60;
    return remM > 0 ? `${hrs}j ${remM}m` : `${hrs}j`;
  }
  const days = Math.floor(hrs / 24);
  const remH = hrs % 24;
  return remH > 0 ? `${days}h ${remH}j` : `${days}h`;
}

/**
 * Hitung status SLA/aging untuk tiket berstatus Open atau In Progress.
 * Tiket Resolved / Pending yang tidak aktif mengembalikan null.
 */
export function getTicketSlaInfo(
  ticket: Pick<Ticket, 'status' | 'priority' | 'started_at' | 'created_at'>,
  nowMs: number = Date.now()
): TicketSlaInfo | null {
  if (ticket.status !== 'Open' && ticket.status !== 'In Progress') {
    return null;
  }
  const baseIso = ticket.created_at || ticket.started_at;
  const startMs = new Date(baseIso).getTime();
  if (Number.isNaN(startMs)) return null;

  const thresholdHours = SLA_THRESHOLDS_HOURS[ticket.priority] ?? 24;
  const thresholdMinutes = thresholdHours * 60;
  const elapsedMinutes = Math.max(0, Math.floor((nowMs - startMs) / 60000));
  const agingLabel = formatAgingShort(elapsedMinutes);
  const isOverdue = elapsedMinutes > thresholdMinutes;
  const isWarning = !isOverdue && elapsedMinutes >= thresholdMinutes * 0.75;

  if (isOverdue) {
    return {
      thresholdHours,
      elapsedMinutes,
      agingLabel,
      isWarning: false,
      isOverdue: true,
      badgeLabel: `Lewat SLA · ${agingLabel}`,
      badgeClass:
        'bg-red-100 text-red-800 border-red-300 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
    };
  }

  if (isWarning) {
    return {
      thresholdHours,
      elapsedMinutes,
      agingLabel,
      isWarning: true,
      isOverdue: false,
      badgeLabel: `Mendekati SLA · ${agingLabel}`,
      badgeClass:
        'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
    };
  }

  return {
    thresholdHours,
    elapsedMinutes,
    agingLabel,
    isWarning: false,
    isOverdue: false,
    badgeLabel: `Aging ${agingLabel}`,
    badgeClass:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };
}

export interface PrioritySuggestion {
  priority: TicketPriority;
  reason: string;
}

const CRITICAL_KEYWORDS = [
  'server down',
  'server mati',
  'internet mati',
  'jaringan mati',
  'mati total',
  'listrik padam',
  'ransomware',
  'firewall',
  'core switch',
  'database down',
  'sistem down',
  'tidak bisa transaksi',
  'kasir mati',
];

const HIGH_KEYWORDS = [
  'kasir',
  'pos ',
  'printer kasir',
  'edc',
  'server',
  'switch',
  'router',
  'wifi mati',
  'jaringan putus',
  'error fatal',
  'rusak berat',
  'tidak bisa cetak',
  'urgent',
  'mendesak',
  'segera',
  'bluescreen',
  'bsod',
];

/** Saran prioritas otomatis non-blocking berdasarkan aset, kategori, dan kata kunci judul */
export function suggestPriorityForTicket(input: {
  category: string;
  title: string;
  notes?: string;
  asset?: Pick<Asset, 'category' | 'name' | 'condition' | 'lifecycle_status'> | null;
}): PrioritySuggestion | null {
  const hay = `${input.title || ''} ${input.notes || ''} ${input.asset?.name || ''}`.toLowerCase();
  const catLower = (input.category || '').toLowerCase();
  const assetCatLower = (input.asset?.category || '').toLowerCase();

  if (CRITICAL_KEYWORDS.some((kw) => hay.includes(kw))) {
    return {
      priority: 'Critical',
      reason: 'Kata kunci gangguan kritikal terdeteksi (target SLA 1 jam).',
    };
  }

  if (assetCatLower === 'server') {
    return {
      priority: 'Critical',
      reason: 'Aset tergolong infrastruktur Server kritikal (target SLA 1 jam).',
    };
  }

  if (
    input.asset?.condition === 'Rusak Berat' ||
    input.asset?.lifecycle_status === 'Rusak/Dihapuskan'
  ) {
    return {
      priority: 'Tinggi',
      reason: 'Kondisi aset tercatat Rusak Berat / perlu penanganan cepat.',
    };
  }

  if (
    catLower === 'jaringan' ||
    assetCatLower === 'jaringan' ||
    HIGH_KEYWORDS.some((kw) => hay.includes(kw))
  ) {
    return {
      priority: 'Tinggi',
      reason:
        catLower === 'jaringan' || assetCatLower === 'jaringan'
          ? 'Kategori Jaringan / konektivitas berdampak pada operasional (target SLA 2 jam).'
          : 'Aset/gejala berdampak langsung pada operasional (target SLA 2 jam).',
    };
  }

  if (catLower === 'printer' || catLower === 'hardware') {
    return {
      priority: 'Sedang',
      reason: 'Standar prioritas untuk kendala perangkat harian (target SLA 24 jam).',
    };
  }

  return null;
}

const STOPWORDS = new Set([
  'yang',
  'dan',
  'di',
  'ke',
  'dari',
  'untuk',
  'pada',
  'tidak',
  'bisa',
  'ada',
  'ini',
  'itu',
  'dengan',
  'akan',
  'sudah',
  'belum',
  'mau',
  'mohon',
  'tolong',
  'bantu',
  'cek',
  'masalah',
  'error',
  'rusak',
]);

function tokenizeKeywords(text: string): string[] {
  return Array.from(
    new Set(
      (text || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
    )
  );
}

/**
 * Cari tiket Open yang dibuat dalam 24 jam terakhir dengan aset sama
 * atau minimal 2 kata kunci serupa untuk mencegah duplikasi laporan (non-blocking).
 */
export function findPotentialDuplicateTickets(input: {
  tickets: Ticket[];
  title: string;
  assetId?: string | null;
  assetCode?: string | null;
  locationAsset?: string;
  nowMs?: number;
}): Ticket[] {
  const nowMs = input.nowMs ?? Date.now();
  const windowStart = nowMs - 24 * 60 * 60 * 1000;
  const cleanAssetId = (input.assetId || '').trim();
  const cleanAssetCode = (input.assetCode || '').trim().toLowerCase();
  const titleTokens = tokenizeKeywords(`${input.title} ${input.locationAsset || ''}`);

  if (!cleanAssetId && !cleanAssetCode && titleTokens.length < 2) {
    return [];
  }

  return input.tickets
    .filter((t) => {
      if (t.is_archived) return false;
      if (t.status !== 'Open') return false;
      const createdMs = new Date(t.created_at).getTime();
      if (Number.isNaN(createdMs) || createdMs < windowStart) return false;

      if (cleanAssetId && t.asset_id === cleanAssetId) return true;
      if (cleanAssetCode && (t.asset_code || '').trim().toLowerCase() === cleanAssetCode) {
        return true;
      }

      if (titleTokens.length >= 2) {
        const candidateTokens = new Set(tokenizeKeywords(`${t.title} ${t.location_asset || ''}`));
        let overlap = 0;
        for (const kw of titleTokens) {
          if (candidateTokens.has(kw)) overlap += 1;
          if (overlap >= 2) return true;
        }
      }
      return false;
    })
    .slice(0, 3);
}
