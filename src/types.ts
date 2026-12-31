export type AppModule =
  | 'dashboard'
  | 'tickets'
  | 'quick_log'
  | 'assets'
  | 'scan_asset'
  | 'asset_reports'
  | 'master_data'
  | 'users'
  | 'roles'
  | 'shift_schedule'
  | 'settings';

export type CategoryScope = 'ticket' | 'asset' | 'both';

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'export';

export type TicketSource =
  | 'Telepon'
  | 'WhatsApp'
  | 'Walk-in'
  | 'Email'
  | 'Internal';

export type TicketCategory = string;

export type TicketPriority = 'Rendah' | 'Sedang' | 'Tinggi' | 'Critical';

export type TicketStatus = 'Open' | 'In Progress' | 'Resolved' | 'Pending';

export type AttachmentType =
  | 'Foto Masalah'
  | 'Screenshot WA'
  | 'Foto Setelah Perbaikan';

export type AssetCategory = string;

export type AssetCondition =
  | 'Baik'
  | 'Perlu Perbaikan'
  | 'Rusak Berat'
  | 'Cadangan/Spare'
  | 'Retired';

export type AssetLifecycleStatus =
  | 'Aktif'
  | 'Dalam Perbaikan'
  | 'Cadangan/Spare'
  | 'Rusak/Dihapuskan';

export type ConnectionMode = 'checking' | 'supabase' | 'demo_offline';

export interface RoleRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  is_system: boolean;
  created_at: string;
}

export interface RolePermission {
  id: string;
  role_id: string;
  module: AppModule;
  can_view: boolean;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
  can_export: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  username?: string;
  must_change_password?: boolean;
  full_name: string;
  division: string;
  phone: string;
  role_id: string;
  role_slug?: string;
  role_name?: string;
  is_active: boolean;
  avatar_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface MasterCategory {
  id: string;
  name: string;
  slug: string;
  scope: CategoryScope;
  color: string;
  icon: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface MasterDivision {
  id: string;
  name: string;
  code: string;
  description: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Asset {
  id: string;
  asset_code: string;
  name: string;
  serial_number: string;
  category: AssetCategory;
  category_id?: string | null;
  division_location: string;
  division_id?: string | null;
  condition: AssetCondition;
  lifecycle_status?: AssetLifecycleStatus | null;
  purchase_date: string | null;
  warranty_until: string | null;
  maintenance_interval_days?: number | null;
  last_maintenance_at?: string | null;
  next_maintenance_date?: string | null;
  maintenance_notes?: string;
  is_archived?: boolean;
  archived_at?: string | null;
  archived_by?: string | null;
  notes: string;
  photo_path: string;
  photo_url: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssetHistory {
  id: string;
  asset_id: string;
  actor_id: string | null;
  actor_name: string;
  action: string;
  field_changed: string | null;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
}

export interface TicketAttachment {
  id: string;
  ticket_id: string;
  file_path: string;
  preview_url: string;
  file_name: string;
  attachment_type: AttachmentType;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string | null;
  created_at: string;
}

export interface TicketHistory {
  id: string;
  ticket_id: string;
  actor_id: string | null;
  actor_name: string;
  action: string;
  field_changed: string | null;
  old_value: string | null;
  new_value: string | null;
  note?: string | null;
  created_at: string;
}

export interface Ticket {
  id: string;
  ticket_code: string;
  title: string;
  source: TicketSource;
  reporter_name: string;
  reporter_division: string;
  location_asset: string;
  asset_id?: string | null;
  asset_code?: string | null;
  category: TicketCategory;
  category_id?: string | null;
  division_id?: string | null;
  priority: TicketPriority;
  status: TicketStatus;
  notes: string;
  solution: string;
  resolution_note?: string;
  started_at: string;
  resolved_at: string | null;
  pic_id: string | null;
  pic_name: string;
  is_archived?: boolean;
  archived_at?: string | null;
  archived_by?: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  attachments?: TicketAttachment[];
}

export interface PendingAttachmentDraft {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  original_size_bytes: number;
  attachment_type: AttachmentType;
  blob: Blob;
  preview_url: string;
}

export interface BackupPayload {
  app: 'IT Ops Log';
  version: 1;
  exported_at: string;
  roles: RoleRecord[];
  role_permissions: RolePermission[];
  profiles: UserProfile[];
  categories?: MasterCategory[];
  divisions?: MasterDivision[];
  assets?: Asset[];
  asset_history?: AssetHistory[];
  tickets: Ticket[];
  ticket_history: TicketHistory[];
  ticket_attachments: TicketAttachment[];
}

export const TICKET_SOURCES: TicketSource[] = [
  'WhatsApp',
  'Telepon',
  'Walk-in',
  'Email',
  'Internal',
];

export const TICKET_CATEGORIES: TicketCategory[] = [
  'Hardware',
  'Software',
  'Jaringan',
  'Printer',
  'Akun/Akses',
  'Lainnya',
];

export const TICKET_PRIORITIES: TicketPriority[] = [
  'Rendah',
  'Sedang',
  'Tinggi',
  'Critical',
];

export const TICKET_STATUSES: TicketStatus[] = [
  'Open',
  'In Progress',
  'Pending',
  'Resolved',
];

export const ATTACHMENT_TYPES: AttachmentType[] = [
  'Foto Masalah',
  'Screenshot WA',
  'Foto Setelah Perbaikan',
];

export const ASSET_CATEGORIES: AssetCategory[] = [
  'Printer',
  'PC',
  'Laptop',
  'Jaringan',
  'Monitor',
  'Server',
  'Lainnya',
];

export const ASSET_CONDITIONS: AssetCondition[] = [
  'Baik',
  'Perlu Perbaikan',
  'Rusak Berat',
  'Cadangan/Spare',
  'Retired',
];

export const ASSET_LIFECYCLE_STATUSES: AssetLifecycleStatus[] = [
  'Aktif',
  'Dalam Perbaikan',
  'Cadangan/Spare',
  'Rusak/Dihapuskan',
];

export const APP_MODULES: { key: AppModule; label: string; description: string }[] = [
  { key: 'dashboard', label: 'Dashboard', description: 'Ringkasan KPI, grafik, dan ekspor laporan' },
  { key: 'tickets', label: 'Daftar Tiket', description: 'Lihat, cari, filter, dan ubah status tiket' },
  { key: 'quick_log', label: 'Catat Cepat', description: 'Input log baru dan unggah bukti foto/WA' },
  { key: 'assets', label: 'Master Aset', description: 'Master inventaris perangkat, foto, QR, dan riwayat' },
  { key: 'scan_asset', label: 'Scan Aset', description: 'Pindai QR/Barcode (S/N & kode) dan ubah kondisi' },
  { key: 'asset_reports', label: 'Laporan Aset', description: 'Filter periode, kategori, divisi, foto, QR, & PDF' },
  { key: 'master_data', label: 'Master Data', description: 'Kelola Master Kategori & Master Divisi dinamis' },
  { key: 'users', label: 'Manajemen User', description: 'Tambah, ubah profil, dan nonaktifkan user' },
  { key: 'roles', label: 'Hak Akses / Role', description: 'Tambah/edit role dan kustomisasi matriks izin' },
  { key: 'shift_schedule', label: 'Jadwal Dinas', description: 'Matriks rotasi shift dan kalender libur nasional' },
  { key: 'settings', label: 'Pengaturan & SQL', description: 'Status koneksi, SQL migration, dan backup' },
];
