import type { Asset, BackupPayload, Ticket } from '../types';
import { getAppOrigin } from './assetUrl';
import { resolveAssetLifecycleStatus } from './assetPresets';
import { getTicketSlaInfo } from './ticketSla';

/** Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) */
function csvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  if (/[",\n\r]/.test(str)) {
    str = '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

export function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportTicketsToCSV(tickets: Ticket[]): void {
  const headers = [
    'Kode Tiket',
    'Judul',
    'Sumber',
    'Pelapor',
    'Divisi',
    'Kode Aset',
    'Lokasi/Aset',
    'Kategori',
    'Prioritas',
    'Status',
    'Status SLA',
    'PIC/Teknisi',
    'Waktu Mulai',
    'Waktu Selesai',
    'Catatan',
    'Catatan Penyelesaian',
    'Status Arsip',
    'Jumlah Lampiran',
  ];

  const rows = tickets.map((t) => {
    const sla = getTicketSlaInfo(t);
    return [
      t.ticket_code,
      t.title,
      t.source,
      t.reporter_name,
      t.reporter_division,
      t.asset_code || '',
      t.location_asset,
      t.category,
      t.priority,
      t.status,
      sla ? sla.badgeLabel : t.status === 'Resolved' ? 'Selesai' : '-',
      t.pic_name,
      formatDateTimeID(t.started_at),
      t.resolved_at ? formatDateTimeID(t.resolved_at) : '',
      t.notes,
      t.resolution_note || t.solution,
      t.is_archived ? 'Diarsipkan' : 'Aktif',
      t.attachments?.length ?? 0,
    ];
  });

  // UTF-8 BOM for proper Microsoft Excel rendering in Indonesia
  const csv =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');

  const stamp = new Date().toISOString().slice(0, 10);
  downloadFile(csv, `it-ops-log-${stamp}.csv`, 'text/csv;charset=utf-8;');
}

export function exportTicketsToJSON(tickets: Ticket[]): void {
  const stamp = new Date().toISOString().slice(0, 10);
  const data = JSON.stringify(tickets, null, 2);
  downloadFile(data, `it-ops-log-${stamp}.json`, 'application/json;charset=utf-8;');
}

export function exportAssetsToCSV(
  assets: Asset[],
  ticketCountByAsset?: Map<string, number>
): void {
  const headers = [
    'Kode Aset',
    'Nama Aset',
    'Serial Number (S/N)',
    'Kategori',
    'Divisi/Lokasi',
    'Status Siklus Hidup',
    'Kondisi',
    'Tanggal Pembelian',
    'Garansi s/d',
    'Interval Maintenance (Hari)',
    'Maintenance Terakhir',
    'Jadwal Maintenance Berikutnya',
    'Catatan Maintenance',
    'Status Arsip',
    'Total Tiket Perbaikan',
    'Catatan',
    'Tanggal Input',
  ];

  const rows = assets.map((a) => [
    a.asset_code,
    a.name,
    a.serial_number || '',
    a.category,
    a.division_location || '',
    resolveAssetLifecycleStatus(a),
    a.condition,
    a.purchase_date || '',
    a.warranty_until || '',
    a.maintenance_interval_days ?? '',
    a.last_maintenance_at || '',
    a.next_maintenance_date || '',
    a.maintenance_notes || '',
    a.is_archived ? 'Diarsipkan' : 'Aktif',
    ticketCountByAsset?.get(a.id) ?? 0,
    a.notes || '',
    formatDateTimeID(a.created_at),
  ]);

  const csv =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');

  const stamp = new Date().toISOString().slice(0, 10);
  downloadFile(csv, `laporan-aset-it-${stamp}.csv`, 'text/csv;charset=utf-8;');
}

export function exportAssetsToJSON(assets: Asset[]): void {
  const stamp = new Date().toISOString().slice(0, 10);
  const data = JSON.stringify(assets, null, 2);
  downloadFile(data, `laporan-aset-it-${stamp}.json`, 'application/json;charset=utf-8;');
}

export function exportBackupJSON(payload: BackupPayload): void {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  downloadFile(
    JSON.stringify(payload, null, 2),
    `it-ops-log-backup-${stamp}.json`,
    'application/json;charset=utf-8;'
  );
}

export function validateBackupPayload(raw: unknown): BackupPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<BackupPayload>;
  if (obj.app !== 'IT Ops Log') return null;
  if (!Array.isArray(obj.tickets) || !Array.isArray(obj.roles) || !Array.isArray(obj.role_permissions)) {
    return null;
  }
  return {
    app: 'IT Ops Log',
    version: 1,
    exported_at: typeof obj.exported_at === 'string' ? obj.exported_at : new Date().toISOString(),
    roles: obj.roles,
    role_permissions: obj.role_permissions,
    profiles: Array.isArray(obj.profiles) ? obj.profiles : [],
    categories: Array.isArray(obj.categories) ? obj.categories : [],
    divisions: Array.isArray(obj.divisions) ? obj.divisions : [],
    assets: Array.isArray(obj.assets) ? obj.assets : [],
    asset_history: Array.isArray(obj.asset_history) ? obj.asset_history : [],
    tickets: obj.tickets,
    ticket_history: Array.isArray(obj.ticket_history) ? obj.ticket_history : [],
    ticket_attachments: Array.isArray(obj.ticket_attachments) ? obj.ticket_attachments : [],
  };
}

export function formatDateTimeID(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDurationMinutes(startIso?: string | null, endIso?: string | null): string {
  if (!startIso || !endIso) return '-';
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return '-';
  const mins = Math.round((end - start) / 60000);
  if (mins < 60) return `${mins} mnt`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hrs} jam` : `${hrs} jam ${rem} mnt`;
}

export function formatWhatsAppSummary(ticket: Ticket): string {
  const resolutionText = (ticket.resolution_note || ticket.solution || '').trim();
  const assetText = [
    ticket.asset_code ? `[${ticket.asset_code}]` : '',
    ticket.location_asset || '',
  ]
    .filter(Boolean)
    .join(' ')
    .trim();
  const lines = [
    `*Laporan IT Ops Log — ${ticket.ticket_code}*`,
    `Ringkasan: ${ticket.title}`,
    `Status: ${ticket.status} | Prioritas: ${ticket.priority}`,
    `Kategori: ${ticket.category} | Sumber: ${ticket.source}`,
    `Pelapor: ${ticket.reporter_name}${ticket.reporter_division ? ` (${ticket.reporter_division})` : ''}`,
    `Lokasi/Aset: ${assetText || '-'}`,
    `PIC Teknisi: ${ticket.pic_name || '-'}`,
    `Mulai: ${formatDateTimeID(ticket.started_at)}`,
  ];
  if (ticket.resolved_at) {
    lines.push(`Selesai: ${formatDateTimeID(ticket.resolved_at)} (${formatDurationMinutes(ticket.started_at, ticket.resolved_at)})`);
  }
  if (ticket.notes) lines.push(`Catatan: ${ticket.notes}`);
  if (resolutionText) lines.push(`Catatan Penyelesaian: ${resolutionText}`);
  if (ticket.attachments && ticket.attachments.length > 0) {
    lines.push(`Bukti Terlampir: ${ticket.attachments.length} file`);
  }
  const appOrigin = getAppOrigin();
  const link = ticket.asset_code
    ? `${appOrigin}/asset/${encodeURIComponent(ticket.asset_code)}`
    : appOrigin;
  lines.push(`Tautan: ${link}`);
  return lines.join('\n');
}

export function buildWhatsAppShareUrl(ticket: Ticket): string {
  const text = formatWhatsAppSummary(ticket);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function toLocalDateTimeInput(iso?: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalDateTimeInput(val: string): string {
  if (!val) return new Date().toISOString();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}
