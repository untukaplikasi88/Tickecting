import type {
  AppModule,
  Asset,
  AssetHistory,
  BackupPayload,
  MasterCategory,
  MasterDivision,
  RolePermission,
  RoleRecord,
  Ticket,
  TicketAttachment,
  TicketHistory,
  UserProfile,
} from '../types';

const DB_NAME = 'it_ops_log_db';
const DB_VERSION = 3;

export interface LocalStoreSnapshot {
  roles: RoleRecord[];
  role_permissions: RolePermission[];
  profiles: UserProfile[];
  categories: MasterCategory[];
  divisions: MasterDivision[];
  assets: Asset[];
  asset_history: AssetHistory[];
  tickets: Ticket[];
  ticket_history: TicketHistory[];
  ticket_attachments: TicketAttachment[];
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const stores = [
        'roles',
        'role_permissions',
        'profiles',
        'categories',
        'divisions',
        'assets',
        'asset_history',
        'tickets',
        'ticket_history',
        'ticket_attachments',
      ];
      for (const name of stores) {
        if (!db.objectStoreNames.contains(name)) {
          db.createObjectStore(name, { keyPath: 'id' });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Gagal membuka IndexedDB.'));
  });
}

function getAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

function putAll<T>(db: IDBDatabase, storeName: string, items: T[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function replaceAll<T>(db: IDBDatabase, storeName: string, items: T[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    store.clear();
    for (const item of items) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function buildDefaultDemoMasterData(): {
  categories: MasterCategory[];
  divisions: MasterDivision[];
} {
  const now = new Date().toISOString();
  const categories: MasterCategory[] = [
    { id: 'cat-printer', name: 'Printer', slug: 'printer', scope: 'both', color: '#4F46E5', icon: 'Printer', is_active: true, sort_order: 1, created_at: now, updated_at: now },
    { id: 'cat-pc', name: 'PC', slug: 'pc', scope: 'asset', color: '#2563EB', icon: 'Monitor', is_active: true, sort_order: 2, created_at: now, updated_at: now },
    { id: 'cat-laptop', name: 'Laptop', slug: 'laptop', scope: 'asset', color: '#0891B2', icon: 'Laptop', is_active: true, sort_order: 3, created_at: now, updated_at: now },
    { id: 'cat-jaringan', name: 'Jaringan', slug: 'jaringan', scope: 'both', color: '#059669', icon: 'Wifi', is_active: true, sort_order: 4, created_at: now, updated_at: now },
    { id: 'cat-monitor', name: 'Monitor', slug: 'monitor', scope: 'asset', color: '#7C3AED', icon: 'Tv', is_active: true, sort_order: 5, created_at: now, updated_at: now },
    { id: 'cat-server', name: 'Server', slug: 'server', scope: 'asset', color: '#334155', icon: 'Server', is_active: true, sort_order: 6, created_at: now, updated_at: now },
    { id: 'cat-hardware', name: 'Hardware', slug: 'hardware', scope: 'ticket', color: '#1D4ED8', icon: 'Cpu', is_active: true, sort_order: 7, created_at: now, updated_at: now },
    { id: 'cat-software', name: 'Software', slug: 'software', scope: 'ticket', color: '#0284C7', icon: 'AppWindow', is_active: true, sort_order: 8, created_at: now, updated_at: now },
    { id: 'cat-akun', name: 'Akun/Akses', slug: 'akun-akses', scope: 'ticket', color: '#D97706', icon: 'KeyRound', is_active: true, sort_order: 9, created_at: now, updated_at: now },
    { id: 'cat-lainnya', name: 'Lainnya', slug: 'lainnya', scope: 'both', color: '#64748B', icon: 'Tag', is_active: true, sort_order: 10, created_at: now, updated_at: now },
  ];

  const divisions: MasterDivision[] = [
    { id: 'div-finance', name: 'Finance', code: 'FIN', description: 'Bagian keuangan dan pembayaran', is_active: true, sort_order: 1, created_at: now, updated_at: now },
    { id: 'div-kasir', name: 'Kasir', code: 'KSR', description: 'Loket transaksi dan kasir lantai 1', is_active: true, sort_order: 2, created_at: now, updated_at: now },
    { id: 'div-akunting', name: 'Akunting', code: 'ACC', description: 'Pembukuan, pajak, dan audit internal', is_active: true, sort_order: 3, created_at: now, updated_at: now },
    { id: 'div-gudang', name: 'Gudang', code: 'GDG', description: 'Inventaris stok dan distribusi barang', is_active: true, sort_order: 4, created_at: now, updated_at: now },
    { id: 'div-hrd', name: 'HRD', code: 'HRD', description: 'Sumber daya manusia dan kepegawaian', is_active: true, sort_order: 5, created_at: now, updated_at: now },
    { id: 'div-ops', name: 'Operasional', code: 'OPS', description: 'Operasional umum kantor dan cabang', is_active: true, sort_order: 6, created_at: now, updated_at: now },
    { id: 'div-sales', name: 'Sales & Marketing', code: 'SLS', description: 'Tim penjualan, ruang meeting, promosi', is_active: true, sort_order: 7, created_at: now, updated_at: now },
    { id: 'div-it', name: 'IT Operations', code: 'IT', description: 'Ruang server, helpdesk, dan cadangan IT', is_active: true, sort_order: 8, created_at: now, updated_at: now },
  ];

  return { categories, divisions };
}

export function buildDefaultDemoAssets(): { assets: Asset[]; asset_history: AssetHistory[] } {
  const now = Date.now();
  const d = (daysAgo: number) => new Date(now - daysAgo * 86400 * 1000).toISOString();

  const assets: Asset[] = [
    {
      id: 'ast-001',
      asset_code: 'AST-PRN-001',
      name: 'Epson LQ-2190 Dot Matrix Kasir 1',
      serial_number: 'SN-EPS-2190-8821',
      category: 'Printer',
      division_location: 'Finance / Kasir Lantai 1',
      condition: 'Perlu Perbaikan',
      purchase_date: '2024-03-14',
      warranty_until: '2026-03-14',
      notes: 'Digunakan untuk cetak faktur rangkap 3 setiap hari.',
      photo_path: '',
      photo_url: 'preset:Printer',
      created_by: 'user-admin',
      created_at: d(120),
      updated_at: d(1),
    },
    {
      id: 'ast-002',
      asset_code: 'AST-PC-003',
      name: 'PC Akunting #03 Dell OptiPlex',
      serial_number: 'SN-DLL-OP7090-334',
      category: 'PC',
      division_location: 'Akunting Lantai 2',
      condition: 'Rusak Berat',
      purchase_date: '2023-08-05',
      warranty_until: '2026-08-05',
      notes: 'RAM 16GB, SSD 512GB NVMe. Indikasi PSU bermasalah.',
      photo_path: '',
      photo_url: 'preset:PC',
      created_by: 'user-admin',
      created_at: d(90),
      updated_at: d(0.2),
    },
    {
      id: 'ast-003',
      asset_code: 'AST-NET-002',
      name: 'UniFi U6 Pro Access Point Lt.2',
      serial_number: 'SN-UBNT-U6P-9910',
      category: 'Jaringan',
      division_location: 'Ruang Meeting Lantai 2',
      condition: 'Baik',
      purchase_date: '2025-01-20',
      warranty_until: '2027-01-20',
      notes: 'Terhubung ke PoE Switch Port 8.',
      photo_path: '',
      photo_url: 'preset:Jaringan',
      created_by: 'user-tech-2',
      created_at: d(60),
      updated_at: d(1),
    },
    {
      id: 'ast-004',
      asset_code: 'AST-SRV-001',
      name: 'Synology NAS RS822+ Rack A',
      serial_number: 'SN-SYN-822P-4412',
      category: 'Server',
      division_location: 'Ruang Server Rack A',
      condition: 'Baik',
      purchase_date: '2024-11-10',
      warranty_until: '2027-11-10',
      notes: 'Backup otomatis harian pukul 22.00 WIB, RAID 5.',
      photo_path: '',
      photo_url: 'preset:Server',
      created_by: 'user-admin',
      created_at: d(150),
      updated_at: d(2),
    },
    {
      id: 'ast-005',
      asset_code: 'AST-LPT-007',
      name: 'Lenovo ThinkPad L14 Gen 3',
      serial_number: 'SN-LNV-L14-7719',
      category: 'Laptop',
      division_location: 'Gudang Cadangan IT',
      condition: 'Cadangan/Spare',
      purchase_date: '2024-06-18',
      warranty_until: '2027-06-18',
      notes: 'Unit cadangan siap pakai jika ada laptop user rusak.',
      photo_path: '',
      photo_url: 'preset:Laptop',
      created_by: 'user-tech-1',
      created_at: d(80),
      updated_at: d(10),
    },
  ];

  const asset_history: AssetHistory[] = [
    {
      id: 'ahst-1',
      asset_id: 'ast-001',
      actor_id: 'user-tech-1',
      actor_name: 'Dimas Pratama',
      action: 'Kondisi diperbarui',
      field_changed: 'condition',
      old_value: 'Baik',
      new_value: 'Perlu Perbaikan',
      created_at: d(0.1),
    },
    {
      id: 'ahst-2',
      asset_id: 'ast-002',
      actor_id: 'user-admin',
      actor_name: 'Hendra Wijaya',
      action: 'Kondisi diperbarui',
      field_changed: 'condition',
      old_value: 'Baik',
      new_value: 'Rusak Berat',
      created_at: d(0.2),
    },
  ];

  return { assets, asset_history };
}

export function buildDefaultDemoSnapshot(): LocalStoreSnapshot {
  const now = Date.now();
  const h = (hoursAgo: number) => new Date(now - hoursAgo * 3600 * 1000).toISOString();
  const d = (daysAgo: number) => new Date(now - daysAgo * 86400 * 1000).toISOString();

  const roles: RoleRecord[] = [
    {
      id: 'role-admin',
      slug: 'admin_it',
      name: 'Admin IT',
      description: 'Akses penuh ke seluruh menu termasuk Manajemen Aset, User, Hak Akses, Dashboard, dan Hapus Data.',
      is_system: true,
      created_at: d(30),
    },
    {
      id: 'role-tech',
      slug: 'technician',
      name: 'Teknisi / Staff IT',
      description: 'Dapat mencatat log cepat, kelola & scan aset, unggah bukti foto/WA, dan update status tiket.',
      is_system: true,
      created_at: d(30),
    },
    {
      id: 'role-supervisor',
      slug: 'supervisor',
      name: 'Supervisor / Viewer',
      description: 'Hanya dapat melihat Dashboard, Daftar Tiket, Aset, bukti foto/screenshot, dan Ekspor Laporan.',
      is_system: true,
      created_at: d(30),
    },
    {
      id: 'role-user',
      slug: 'user',
      name: 'User / Karyawan',
      description: 'Hanya dapat membuat, mengedit (status Open/Pending), dan membatalkan tiket miliknya sendiri.',
      is_system: true,
      created_at: d(30),
    },
  ];

  const mkPerm = (
    role_id: string,
    module: AppModule,
    view: boolean,
    create: boolean,
    edit: boolean,
    del: boolean,
    exp: boolean
  ): RolePermission => ({
    id: `perm-${role_id}-${module}`,
    role_id,
    module,
    can_view: view,
    can_create: create,
    can_edit: edit,
    can_delete: del,
    can_export: exp,
  });

  const role_permissions: RolePermission[] = [
    mkPerm('role-admin', 'dashboard', true, true, true, true, true),
    mkPerm('role-admin', 'tickets', true, true, true, true, true),
    mkPerm('role-admin', 'quick_log', true, true, true, true, true),
    mkPerm('role-admin', 'assets', true, true, true, true, true),
    mkPerm('role-admin', 'scan_asset', true, true, true, true, true),
    mkPerm('role-admin', 'asset_reports', true, true, true, true, true),
    mkPerm('role-admin', 'master_data', true, true, true, true, true),
    mkPerm('role-admin', 'users', true, true, true, true, true),
    mkPerm('role-admin', 'roles', true, true, true, true, true),
    mkPerm('role-admin', 'shift_schedule', true, true, true, true, true),
    mkPerm('role-admin', 'settings', true, true, true, true, true),

    mkPerm('role-tech', 'dashboard', true, false, false, false, true),
    mkPerm('role-tech', 'tickets', true, true, true, false, true),
    mkPerm('role-tech', 'quick_log', true, true, true, false, false),
    mkPerm('role-tech', 'assets', true, true, true, false, true),
    mkPerm('role-tech', 'scan_asset', true, true, true, false, false),
    mkPerm('role-tech', 'asset_reports', true, false, false, false, true),
    mkPerm('role-tech', 'master_data', false, false, false, false, false),
    mkPerm('role-tech', 'users', false, false, false, false, false),
    mkPerm('role-tech', 'roles', false, false, false, false, false),
    mkPerm('role-tech', 'shift_schedule', true, false, false, false, true),
    mkPerm('role-tech', 'settings', true, false, false, false, false),

    mkPerm('role-supervisor', 'dashboard', true, false, false, false, true),
    mkPerm('role-supervisor', 'tickets', true, false, false, false, true),
    mkPerm('role-supervisor', 'quick_log', false, false, false, false, false),
    mkPerm('role-supervisor', 'assets', true, false, false, false, true),
    mkPerm('role-supervisor', 'scan_asset', true, false, false, false, false),
    mkPerm('role-supervisor', 'asset_reports', true, false, false, false, true),
    mkPerm('role-supervisor', 'master_data', false, false, false, false, false),
    mkPerm('role-supervisor', 'users', false, false, false, false, false),
    mkPerm('role-supervisor', 'roles', false, false, false, false, false),
    mkPerm('role-supervisor', 'shift_schedule', true, false, false, false, true),
    mkPerm('role-supervisor', 'settings', true, false, false, false, false),

    mkPerm('role-user', 'dashboard', false, false, false, false, false),
    mkPerm('role-user', 'tickets', true, true, true, true, false),
    mkPerm('role-user', 'quick_log', true, true, false, false, false),
    mkPerm('role-user', 'assets', false, false, false, false, false),
    mkPerm('role-user', 'scan_asset', false, false, false, false, false),
    mkPerm('role-user', 'asset_reports', false, false, false, false, false),
    mkPerm('role-user', 'master_data', false, false, false, false, false),
    mkPerm('role-user', 'users', false, false, false, false, false),
    mkPerm('role-user', 'roles', false, false, false, false, false),
    mkPerm('role-user', 'shift_schedule', false, false, false, false, false),
    mkPerm('role-user', 'settings', false, false, false, false, false),
  ];

  const profiles: UserProfile[] = [
    {
      id: 'user-admin',
      email: 'admin.it@perusahaan.local',
      full_name: 'Hendra Wijaya',
      division: 'IT Operations',
      phone: '0812-3456-7801',
      role_id: 'role-admin',
      role_slug: 'admin_it',
      role_name: 'Admin IT',
      is_active: true,
      created_at: d(30),
      updated_at: d(1),
    },
    {
      id: 'user-tech-1',
      email: 'dimas.teknisi@perusahaan.local',
      full_name: 'Dimas Pratama',
      division: 'IT Support',
      phone: '0812-3456-7802',
      role_id: 'role-tech',
      role_slug: 'technician',
      role_name: 'Teknisi / Staff IT',
      is_active: true,
      created_at: d(25),
      updated_at: d(2),
    },
    {
      id: 'user-tech-2',
      email: 'sari.network@perusahaan.local',
      full_name: 'Sari Kusuma',
      division: 'IT Infrastruktur',
      phone: '0812-3456-7803',
      role_id: 'role-tech',
      role_slug: 'technician',
      role_name: 'Teknisi / Staff IT',
      is_active: true,
      created_at: d(20),
      updated_at: d(3),
    },
    {
      id: 'user-sup',
      email: 'budi.supervisor@perusahaan.local',
      full_name: 'Budi Santoso',
      division: 'Manajemen IT',
      phone: '0812-3456-7804',
      role_id: 'role-supervisor',
      role_slug: 'supervisor',
      role_name: 'Supervisor / Viewer',
      is_active: true,
      created_at: d(20),
      updated_at: d(4),
    },
  ];

  const { assets, asset_history } = buildDefaultDemoAssets();

  const tickets: Ticket[] = [
    {
      id: 'tkt-101',
      ticket_code: 'IT-2026-0101',
      title: 'Printer kasir lantai 1 macet kertas & tinta bergaris',
      source: 'Telepon',
      reporter_name: 'Mbak Dewi',
      reporter_division: 'Finance / Kasir',
      location_asset: 'Printer Epson LQ-2190 Kasir 1',
      asset_id: 'ast-001',
      category: 'Printer',
      priority: 'Critical',
      status: 'In Progress',
      notes: 'Antrean pembayaran menumpuk, kertas nyangkut di roller belakang.',
      solution: 'Pembersihan roller dan sedang uji cetak ulang struk.',
      started_at: h(1.5),
      resolved_at: null,
      pic_id: 'user-tech-1',
      pic_name: 'Dimas Pratama',
      created_by: 'user-tech-1',
      created_at: h(1.5),
      updated_at: h(0.6),
    },
    {
      id: 'tkt-102',
      ticket_code: 'IT-2026-0102',
      title: 'Komputer akunting mati total sejak pagi',
      source: 'WhatsApp',
      reporter_name: 'Bu Rina',
      reporter_division: 'Akunting',
      location_asset: 'PC Akunting #03',
      asset_id: 'ast-002',
      category: 'Hardware',
      priority: 'Tinggi',
      status: 'Open',
      notes: 'Bu Rina WA: komputer akunting mati total dari tadi pagi, lampu PSU tidak menyala.',
      solution: '',
      started_at: h(2.8),
      resolved_at: null,
      pic_id: 'user-admin',
      pic_name: 'Hendra Wijaya',
      created_by: 'user-admin',
      created_at: h(2.8),
      updated_at: h(2.8),
    },
    {
      id: 'tkt-103',
      ticket_code: 'IT-2026-0103',
      title: 'WiFi ruang rapat lantai 2 putus-putus',
      source: 'Walk-in',
      reporter_name: 'Pak Arif',
      reporter_division: 'Sales & Marketing',
      location_asset: 'Access Point Lt.2 Ruang Meeting',
      asset_id: 'ast-003',
      category: 'Jaringan',
      priority: 'Sedang',
      status: 'Resolved',
      notes: 'Koneksi Zoom sering terputus setiap 10 menit saat presentasi klien.',
      solution: 'Ganti channel 5GHz non-overlap dan reboot PoE switch port 8.',
      started_at: h(5),
      resolved_at: h(3.9),
      pic_id: 'user-tech-2',
      pic_name: 'Sari Kusuma',
      created_by: 'user-tech-2',
      created_at: h(5),
      updated_at: h(3.9),
    },
    {
      id: 'tkt-105',
      ticket_code: 'IT-2026-0105',
      title: 'Update rutin backup server lokal & cek kapasitas RAID',
      source: 'Internal',
      reporter_name: 'Jadwal Rutin IT',
      reporter_division: 'IT Operations',
      location_asset: 'NAS Server Ruang Rack A',
      asset_id: 'ast-004',
      category: 'Hardware',
      priority: 'Rendah',
      status: 'Pending',
      notes: 'Menunggu jadwal maintenance malam pukul 21.00 untuk verifikasi snapshot mingguan.',
      solution: '',
      started_at: d(2),
      resolved_at: null,
      pic_id: 'user-tech-2',
      pic_name: 'Sari Kusuma',
      created_by: 'user-tech-2',
      created_at: d(2),
      updated_at: d(1),
    },
  ];

  const ticket_history: TicketHistory[] = [
    {
      id: 'hst-1',
      ticket_id: 'tkt-101',
      actor_id: 'user-tech-1',
      actor_name: 'Dimas Pratama',
      action: 'Tiket dibuat',
      field_changed: 'status',
      old_value: null,
      new_value: 'Open',
      created_at: h(1.5),
    },
    {
      id: 'hst-2',
      ticket_id: 'tkt-101',
      actor_id: 'user-tech-1',
      actor_name: 'Dimas Pratama',
      action: 'Status diperbarui',
      field_changed: 'status',
      old_value: 'Open',
      new_value: 'In Progress',
      created_at: h(0.6),
    },
    {
      id: 'hst-3',
      ticket_id: 'tkt-102',
      actor_id: 'user-admin',
      actor_name: 'Hendra Wijaya',
      action: 'Tiket dibuat via Paste Chat WA',
      field_changed: 'status',
      old_value: null,
      new_value: 'Open',
      created_at: h(2.8),
    },
    {
      id: 'hst-4',
      ticket_id: 'tkt-103',
      actor_id: 'user-tech-2',
      actor_name: 'Sari Kusuma',
      action: 'Tiket diselesaikan',
      field_changed: 'status',
      old_value: 'In Progress',
      new_value: 'Resolved',
      created_at: h(3.9),
    },
  ];

  const { categories, divisions } = buildDefaultDemoMasterData();

  return {
    roles,
    role_permissions,
    profiles,
    categories,
    divisions,
    assets,
    asset_history,
    tickets,
    ticket_history,
    ticket_attachments: [],
  };
}

export async function loadLocalSnapshot(): Promise<LocalStoreSnapshot> {
  const db = await openDB();
  try {
    const [
      roles,
      role_permissions,
      profiles,
      categories,
      divisions,
      assets,
      asset_history,
      tickets,
      ticket_history,
      ticket_attachments,
    ] = await Promise.all([
      getAll<RoleRecord>(db, 'roles'),
      getAll<RolePermission>(db, 'role_permissions'),
      getAll<UserProfile>(db, 'profiles'),
      getAll<MasterCategory>(db, 'categories'),
      getAll<MasterDivision>(db, 'divisions'),
      getAll<Asset>(db, 'assets'),
      getAll<AssetHistory>(db, 'asset_history'),
      getAll<Ticket>(db, 'tickets'),
      getAll<TicketHistory>(db, 'ticket_history'),
      getAll<TicketAttachment>(db, 'ticket_attachments'),
    ]);

    if (roles.length === 0) {
      const seed = buildDefaultDemoSnapshot();
      await saveLocalSnapshot(seed);
      return seed;
    }

    let finalCategories = categories;
    let finalDivisions = divisions;
    if (finalCategories.length === 0 || finalDivisions.length === 0) {
      const defaults = buildDefaultDemoMasterData();
      if (finalCategories.length === 0) {
        finalCategories = defaults.categories;
        await putAll(db, 'categories', finalCategories);
      }
      if (finalDivisions.length === 0) {
        finalDivisions = defaults.divisions;
        await putAll(db, 'divisions', finalDivisions);
      }
    }

    // Non-destructively backfill missing shift_schedule permissions for cached snapshots
    let finalPermissions = role_permissions;
    const shiftBackfill: RolePermission[] = [];
    for (const r of roles) {
      const hasShift = finalPermissions.some(
        (p) => p.role_id === r.id && p.module === 'shift_schedule'
      );
      if (!hasShift) {
        const slug = r.slug.toLowerCase();
        const isAdmin = slug === 'admin_it';
        const isStaff = slug === 'technician' || slug === 'supervisor';
        shiftBackfill.push({
          id: `perm-${r.id}-shift_schedule`,
          role_id: r.id,
          module: 'shift_schedule',
          can_view: isAdmin || isStaff,
          can_create: isAdmin,
          can_edit: isAdmin,
          can_delete: isAdmin,
          can_export: isAdmin || isStaff,
        });
      }
    }
    if (shiftBackfill.length > 0) {
      finalPermissions = [...finalPermissions, ...shiftBackfill];
      await putAll(db, 'role_permissions', shiftBackfill);
    }

    return {
      roles,
      role_permissions: finalPermissions,
      profiles,
      categories: finalCategories,
      divisions: finalDivisions,
      assets,
      asset_history,
      tickets,
      ticket_history,
      ticket_attachments,
    };
  } finally {
    db.close();
  }
}

export async function saveLocalSnapshot(snapshot: LocalStoreSnapshot): Promise<void> {
  const db = await openDB();
  try {
    await Promise.all([
      putAll(db, 'roles', snapshot.roles),
      putAll(db, 'role_permissions', snapshot.role_permissions),
      putAll(db, 'profiles', snapshot.profiles),
      putAll(db, 'categories', snapshot.categories || []),
      putAll(db, 'divisions', snapshot.divisions || []),
      putAll(db, 'assets', snapshot.assets),
      putAll(db, 'asset_history', snapshot.asset_history),
      putAll(db, 'tickets', snapshot.tickets),
      putAll(db, 'ticket_history', snapshot.ticket_history),
      putAll(db, 'ticket_attachments', snapshot.ticket_attachments),
    ]);
  } finally {
    db.close();
  }
}

export async function restoreLocalBackup(payload: BackupPayload): Promise<void> {
  const db = await openDB();
  try {
    await Promise.all([
      replaceAll(db, 'roles', payload.roles),
      replaceAll(db, 'role_permissions', payload.role_permissions),
      replaceAll(db, 'profiles', payload.profiles),
      replaceAll(db, 'categories', payload.categories || []),
      replaceAll(db, 'divisions', payload.divisions || []),
      replaceAll(db, 'assets', payload.assets || []),
      replaceAll(db, 'asset_history', payload.asset_history || []),
      replaceAll(db, 'tickets', payload.tickets),
      replaceAll(db, 'ticket_history', payload.ticket_history),
      replaceAll(db, 'ticket_attachments', payload.ticket_attachments),
    ]);
  } finally {
    db.close();
  }
}

export async function deleteLocalItem(storeName: string, id: string): Promise<void> {
  const db = await openDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function putLocalItem<T>(storeName: string, item: T): Promise<void> {
  const db = await openDB();
  try {
    await putAll(db, storeName, [item]);
  } finally {
    db.close();
  }
}
