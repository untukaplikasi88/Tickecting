import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  ASSET_STORAGE_BUCKET,
  EDGE_FN_CREATE_USER,
  EDGE_FN_RESET_PASSWORD,
  STORAGE_BUCKET,
  checkSupabaseHealth,
  getSupabaseClient,
  invokeAdminEdgeFunction,
} from '../lib/supabase';
import {
  deriveUsernameFromProfile,
  mapAuthErrorMessage,
  normalizeUsername,
  usernameToSyntheticEmail,
  validateUsername,
} from '../lib/authHelpers';
import {
  deleteLocalItem,
  loadLocalSnapshot,
  putLocalItem,
  restoreLocalBackup,
} from '../lib/indexedDb';
import { blobToDataUrl } from '../lib/imageCompress';
import {
  hideNativeSplash,
  subscribeNetworkStatus,
  syncNativeStatusBar,
} from '../lib/nativeBridge';
import {
  enqueueOfflineAction,
  readOfflineQueue,
  removeOfflineAction,
} from '../lib/offlineQueue';
import {
  buildAssetDetailPath,
  extractAssetCodeFromInput,
  parseRouteAssetCodeFromLocation,
} from '../lib/assetUrl';
import type {
  AppModule,
  Asset,
  AssetCategory,
  AssetCondition,
  AssetHistory,
  AttachmentType,
  BackupPayload,
  CategoryScope,
  ConnectionMode,
  MasterCategory,
  MasterDivision,
  PendingAttachmentDraft,
  PermissionAction,
  RolePermission,
  RoleRecord,
  Ticket,
  TicketAttachment,
  TicketHistory,
  TicketStatus,
  UserProfile,
} from '../types';

export type NavTab =
  | 'home'
  | 'dashboard'
  | 'tickets'
  | 'quick_log'
  | 'reports'
  | 'assets'
  | 'scan_asset'
  | 'asset_detail'
  | 'asset_reports'
  | 'master_data'
  | 'history'
  | 'users'
  | 'roles'
  | 'shift_schedule'
  | 'settings';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface CreateTicketInput {
  title: string;
  source: Ticket['source'];
  reporter_name: string;
  reporter_division: string;
  location_asset: string;
  asset_id?: string | null;
  category: Ticket['category'];
  priority: Ticket['priority'];
  status: Ticket['status'];
  notes: string;
  solution: string;
  started_at: string;
  resolved_at: string | null;
  pic_id: string | null;
  pic_name: string;
  attachments: PendingAttachmentDraft[];
}

export interface SaveAssetInput {
  id?: string;
  asset_code: string;
  name: string;
  serial_number: string;
  category: AssetCategory;
  division_location: string;
  condition: AssetCondition;
  purchase_date: string | null;
  warranty_until: string | null;
  notes: string;
  preset_photo_token?: string;
  photo_blob?: Blob | null;
  photo_mime?: string;
  photo_file_name?: string;
}

export interface AdminAuditLogEntry {
  id: string;
  timestamp: string;
  actor_name: string;
  actor_username: string;
  action: string;
  target: string;
  detail: string;
}

export interface AppContextValue {
  // Connection & Auth
  connectionMode: ConnectionMode;
  connectionDetail: string;
  supabaseSchemaReady: boolean;
  assetsSchemaReady: boolean;
  masterDataSchemaReady: boolean;
  realtimeStatus: 'connected' | 'connecting' | 'offline';
  offlineQueueCount: number;
  syncOfflineQueue: () => Promise<void>;
  isOnline: boolean;
  isInitializing: boolean;
  currentUser: UserProfile | null;
  effectiveRole: RoleRecord | null;
  simulatedRoleId: string | null;
  setSimulatedRoleId: (roleId: string | null) => void;
  loginWithSupabase: (usernameOrEmail: string, password: string) => Promise<{ ok: boolean; message: string }>;
  registerWithSupabase: (
    email: string,
    password: string,
    fullName: string,
    division: string
  ) => Promise<{ ok: boolean; message: string }>;
  enterDemoMode: (roleSlug?: string) => Promise<void>;
  logout: () => Promise<void>;
  retryConnection: () => Promise<void>;

  // Data
  roles: RoleRecord[];
  permissions: RolePermission[];
  profiles: UserProfile[];
  categories: MasterCategory[];
  divisions: MasterDivision[];
  ticketCategoryOptions: string[];
  assetCategoryOptions: string[];
  divisionOptions: string[];
  assets: Asset[];
  assetHistory: AssetHistory[];
  tickets: Ticket[];
  history: TicketHistory[];
  attachments: TicketAttachment[];
  loadingData: boolean;
  isRefreshing: boolean;

  // Navigation, Theme & Visual Effects
  appName: string;
  updateAppName: (nextName: string) => Promise<{ ok: boolean; message: string }>;
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  routeAssetCode: string | null;
  openAssetRoute: (code: string) => void;
  clearAssetRoute: () => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  reducedMotion: boolean;
  setReducedMotion: (val: boolean) => void;
  toggleReducedMotion: () => void;
  can: (module: AppModule, action?: PermissionAction) => boolean;

  // Ticket Actions
  createTicket: (input: CreateTicketInput) => Promise<Ticket | null>;
  updateTicket: (id: string, patch: Partial<Ticket>, actionLabel?: string) => Promise<boolean>;
  advanceTicketStatus: (ticket: Ticket) => Promise<void>;
  deleteTicket: (id: string) => Promise<boolean>;
  addAttachmentsToTicket: (ticketId: string, drafts: PendingAttachmentDraft[]) => Promise<void>;
  deleteAttachment: (attachment: TicketAttachment) => Promise<void>;

  // Asset Actions
  saveAsset: (input: SaveAssetInput) => Promise<Asset | null>;
  changeAssetCondition: (asset: Asset, condition: AssetCondition) => Promise<boolean>;
  deleteAsset: (id: string) => Promise<boolean>;
  findAssetByCode: (code: string) => Asset | undefined;

  // User & Role Actions
  saveUserProfile: (profile: Partial<UserProfile> & { email: string; full_name: string; role_id: string }) => Promise<{ ok: boolean; message: string }>;
  updateSelfProfile: (input: { full_name: string; phone: string }) => Promise<{ ok: boolean; message: string }>;
  adminCreateUser: (input: {
    username: string;
    password: string;
    full_name: string;
    division: string;
    phone: string;
    role_id: string;
  }) => Promise<{ ok: boolean; message: string }>;
  toggleUserActive: (user: UserProfile) => Promise<{ ok: boolean; message: string }>;
  deleteUserProfile: (user: UserProfile) => Promise<{ ok: boolean; message: string }>;
  resetUserPasswordToDefault: (user: UserProfile) => Promise<{ ok: boolean; message: string; resetAt?: string }>;
  passwordRecoveryActive: boolean;
  passwordChangeForced: boolean;
  completePasswordRecovery: (newPassword: string) => Promise<{ ok: boolean; message: string }>;
  dismissPasswordRecovery: () => void;
  createCustomRole: (name: string, description: string) => Promise<boolean>;
  updateRoleInfo: (roleId: string, name: string, description: string) => Promise<boolean>;
  saveCategory: (input: {
    id?: string;
    name: string;
    scope: CategoryScope;
    color: string;
    icon: string;
    is_active: boolean;
    sort_order: number;
  }) => Promise<boolean>;
  toggleCategoryActive: (cat: MasterCategory) => Promise<void>;
  deleteCategory: (id: string) => Promise<boolean>;
  saveDivision: (input: {
    id?: string;
    name: string;
    code: string;
    description: string;
    is_active: boolean;
    sort_order: number;
  }) => Promise<boolean>;
  toggleDivisionActive: (div: MasterDivision) => Promise<void>;
  deleteDivision: (id: string) => Promise<boolean>;
  updateRolePermission: (
    roleId: string,
    module: AppModule,
    field: 'can_view' | 'can_create' | 'can_edit' | 'can_delete' | 'can_export',
    value: boolean
  ) => Promise<void>;

  // Backup & Notifications
  adminAuditLogs: AdminAuditLogEntry[];
  clearAdminAuditLogs: () => void;
  buildBackupPayload: () => BackupPayload;
  importBackupPayload: (payload: BackupPayload) => Promise<void>;
  toasts: ToastMessage[];
  pushToast: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;
  refreshData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const THEME_KEY = 'it-ops-log-theme';
const REDUCED_MOTION_KEY = 'it-ops-log-reduced-motion';
const APP_NAME_KEY = 'it-ops-log-app-name';
const ADMIN_AUDIT_KEY = 'it-ops-log-admin-audit';
export const DEFAULT_APP_NAME = 'IT Ops Log';

function genId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function generateTicketCode(existing: Ticket[]): string {
  const year = new Date().getFullYear();
  const maxNum = existing.reduce((max, t) => {
    const match = t.ticket_code.match(/(\d+)$/);
    const n = match ? parseInt(match[1], 10) : 0;
    return n > max ? n : max;
  }, 100);
  return `IT-${year}-${String(maxNum + 1).padStart(4, '0')}`;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('checking');
  const [connectionDetail, setConnectionDetail] = useState('Memeriksa koneksi ke Supabase...');
  const [supabaseSchemaReady, setSupabaseSchemaReady] = useState(false);
  const [assetsSchemaReady, setAssetsSchemaReady] = useState(false);
  const [masterDataSchemaReady, setMasterDataSchemaReady] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState<'connected' | 'connecting' | 'offline'>('offline');
  const [offlineQueueCount, setOfflineQueueCount] = useState(() => readOfflineQueue().length);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [isInitializing, setIsInitializing] = useState(true);

  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [simulatedRoleId, setSimulatedRoleId] = useState<string | null>(null);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [permissions, setPermissions] = useState<RolePermission[]>([]);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [categories, setCategories] = useState<MasterCategory[]>([]);
  const [divisions, setDivisions] = useState<MasterDivision[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [assetHistory, setAssetHistory] = useState<AssetHistory[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [history, setHistory] = useState<TicketHistory[]>([]);
  const [attachments, setAttachments] = useState<TicketAttachment[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [passwordRecoveryActive, setPasswordRecoveryActive] = useState(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.location.hash.includes('type=recovery') ||
      window.location.search.includes('type=recovery')
    );
  });
  const [passwordChangeForced, setPasswordChangeForced] = useState(false);

  const [routeAssetCode, setRouteAssetCode] = useState<string | null>(() =>
    parseRouteAssetCodeFromLocation()
  );
  const [activeTab, setActiveTabState] = useState<NavTab>(() =>
    parseRouteAssetCodeFromLocation() ? 'asset_detail' : 'home'
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [appName, setAppName] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(APP_NAME_KEY)?.trim();
      return saved && saved.length > 0 ? saved : DEFAULT_APP_NAME;
    } catch {
      return DEFAULT_APP_NAME;
    }
  });
  const [adminAuditLogs, setAdminAuditLogs] = useState<AdminAuditLogEntry[]>(() => {
    try {
      const raw = localStorage.getItem(ADMIN_AUDIT_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as AdminAuditLogEntry[]).slice(0, 200) : [];
    } catch {
      return [];
    }
  });

  const recordAdminAudit = useCallback(
    (action: string, target: string, detail = '') => {
      const actorName = currentUser?.full_name || 'Sistem';
      const actorUsername = currentUser ? deriveUsernameFromProfile(currentUser) : 'system';
      const entry: AdminAuditLogEntry = {
        id: genId('audit'),
        timestamp: new Date().toISOString(),
        actor_name: actorName,
        actor_username: actorUsername,
        action,
        target,
        detail,
      };
      setAdminAuditLogs((prev) => {
        const next = [entry, ...prev].slice(0, 200);
        try {
          localStorage.setItem(ADMIN_AUDIT_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
      if (connectionMode === 'supabase' && currentUser?.id) {
        void Promise.resolve(
          getSupabaseClient().from('audit_logs').insert({
            actor_id: currentUser.id,
            actor_name: actorName,
            actor_username: actorUsername,
            action,
            target,
            detail,
          })
        ).catch(() => {
          // ignore gracefully if migration 006 has not been applied yet
        });
      }
    },
    [connectionMode, currentUser]
  );

  const clearAdminAuditLogs = useCallback(() => {
    setAdminAuditLogs([]);
    try {
      localStorage.removeItem(ADMIN_AUDIT_KEY);
    } catch {
      // ignore storage errors
    }
    if (connectionMode === 'supabase' && currentUser?.id) {
      void Promise.resolve(
        getSupabaseClient()
          .from('audit_logs')
          .delete()
          .not('id', 'is', null)
      ).catch(() => {
        // ignore gracefully if migration 006 has not been applied yet
      });
    }
  }, [connectionMode, currentUser?.id]);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(REDUCED_MOTION_KEY);
      if (saved === 'true' || saved === 'false') return saved === 'true';
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage quota errors
    }
    void syncNativeStatusBar(theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = reducedMotion ? 'true' : 'false';
    try {
      localStorage.setItem(REDUCED_MOTION_KEY, String(reducedMotion));
    } catch {
      // ignore storage quota errors
    }
  }, [reducedMotion]);

  useEffect(() => {
    try {
      localStorage.setItem(APP_NAME_KEY, appName);
    } catch {
      // ignore storage quota errors
    }
    if (typeof document !== 'undefined') {
      document.title = `${appName} — Pencatatan Operasional IT`;
    }
  }, [appName]);

  useEffect(() => {
    return subscribeNetworkStatus((online) => setIsOnline(online));
  }, []);

  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = genId('toast');
    setToasts((prev) => [...prev, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const toggleReducedMotion = useCallback(() => {
    setReducedMotion((prev) => !prev);
  }, []);

  // Load Demo / IndexedDB snapshot
  const loadDemoData = useCallback(async () => {
    setLoadingData(true);
    try {
      const snap = await loadLocalSnapshot();
      const roleMap = new Map(snap.roles.map((r) => [r.id, r]));
      const enrichedProfiles = snap.profiles.map((p) => {
        const role = roleMap.get(p.role_id);
        return { ...p, role_name: role?.name ?? p.role_name, role_slug: role?.slug ?? p.role_slug };
      });
      setRoles(snap.roles);
      setPermissions(snap.role_permissions);
      setProfiles(enrichedProfiles);
      setCategories(
        [...(snap.categories || [])].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      );
      setDivisions(
        [...(snap.divisions || [])].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      );
      setMasterDataSchemaReady(true);
      setAssets(
        [...(snap.assets || [])].sort(
          (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        )
      );
      setAssetHistory(
        [...(snap.asset_history || [])].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
      );
      setTickets(
        [...snap.tickets].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
      );
      setHistory(
        [...snap.ticket_history].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
      );
      setAttachments(snap.ticket_attachments);
      setAssetsSchemaReady(true);
      return { roles: snap.roles, profiles: enrichedProfiles };
    } finally {
      setLoadingData(false);
    }
  }, []);

  // Load live Supabase data
  const loadSupabaseData = useCallback(async (authUserId?: string) => {
    setLoadingData(true);
    const client = getSupabaseClient();
    try {
      const [rolesRes, permsRes, profilesRes, ticketsRes, historyRes, attRes] = await Promise.all([
        client.from('roles').select('*').order('created_at', { ascending: true }),
        client.from('role_permissions').select('*'),
        client.from('profiles').select('*').order('full_name', { ascending: true }),
        client.from('tickets').select('*').order('created_at', { ascending: false }),
        client.from('ticket_history').select('*').order('created_at', { ascending: false }).limit(500),
        client.from('ticket_attachments').select('*').order('created_at', { ascending: false }),
      ]);

      if (rolesRes.error) throw rolesRes.error;
      if (permsRes.error) throw permsRes.error;
      if (profilesRes.error) throw profilesRes.error;
      if (ticketsRes.error) throw ticketsRes.error;

      const loadedRoles = (rolesRes.data || []) as RoleRecord[];
      const roleMap = new Map(loadedRoles.map((r) => [r.id, r]));
      const loadedProfiles = ((profilesRes.data || []) as UserProfile[]).map((p) => {
        const role = roleMap.get(p.role_id);
        return {
          ...p,
          username: deriveUsernameFromProfile(p),
          must_change_password: Boolean(p.must_change_password),
          role_name: role?.name ?? '',
          role_slug: role?.slug ?? '',
        };
      });

      const rawAtts = (attRes.data || []) as Array<{
        id: string;
        ticket_id: string;
        file_path: string;
        public_url: string;
        file_name: string;
        attachment_type: AttachmentType;
        mime_type: string;
        size_bytes: number;
        uploaded_by: string | null;
        created_at: string;
      }>;

      // Resolve signed URLs for private ticket-attachments bucket
      const paths = rawAtts.map((a) => a.file_path).filter(Boolean);
      const signedMap = new Map<string, string>();
      if (paths.length > 0) {
        const { data: signedData } = await client.storage
          .from(STORAGE_BUCKET)
          .createSignedUrls(paths, 60 * 60 * 6);
        if (signedData) {
          for (const item of signedData) {
            if (item.path && item.signedUrl) signedMap.set(item.path, item.signedUrl);
          }
        }
      }

      const loadedAttachments: TicketAttachment[] = rawAtts.map((a) => ({
        id: a.id,
        ticket_id: a.ticket_id,
        file_path: a.file_path,
        preview_url: signedMap.get(a.file_path) || a.public_url || '',
        file_name: a.file_name,
        attachment_type: a.attachment_type,
        mime_type: a.mime_type,
        size_bytes: a.size_bytes,
        uploaded_by: a.uploaded_by,
        created_at: a.created_at,
      }));

      setRoles(loadedRoles);
      setPermissions((permsRes.data || []) as RolePermission[]);
      setProfiles(loadedProfiles);
      setTickets((ticketsRes.data || []) as Ticket[]);
      setHistory((historyRes.data || []) as TicketHistory[]);
      setAttachments(loadedAttachments);

      // Load optional assets module (migration 002) gracefully without breaking core app
      const [assetsRes, assetHistRes] = await Promise.all([
        client.from('assets').select('*').order('updated_at', { ascending: false }),
        client.from('asset_history').select('*').order('created_at', { ascending: false }).limit(500),
      ]);

      if (!assetsRes.error) {
        setAssetsSchemaReady(true);
        const rawAssets = (assetsRes.data || []) as Asset[];
        const assetPaths = rawAssets.map((a) => a.photo_path).filter(Boolean);
        const assetSignedMap = new Map<string, string>();
        if (assetPaths.length > 0) {
          const { data: signedAssets } = await client.storage
            .from(ASSET_STORAGE_BUCKET)
            .createSignedUrls(assetPaths, 60 * 60 * 6);
          if (signedAssets) {
            for (const item of signedAssets) {
              if (item.path && item.signedUrl) assetSignedMap.set(item.path, item.signedUrl);
            }
          }
        }
        setAssets(
          rawAssets.map((a) => ({
            ...a,
            photo_url: a.photo_path ? assetSignedMap.get(a.photo_path) || a.photo_url : a.photo_url,
          }))
        );
        setAssetHistory((assetHistRes.data || []) as AssetHistory[]);
      } else {
        setAssetsSchemaReady(false);
        const localSnap = await loadLocalSnapshot();
        setAssets(localSnap.assets || []);
        setAssetHistory(localSnap.asset_history || []);
      }

      // Load optional Master Data tables (migration 004) gracefully
      const [catsRes, divsRes] = await Promise.all([
        client.from('categories').select('*').order('sort_order', { ascending: true }).order('name', { ascending: true }),
        client.from('divisions').select('*').order('sort_order', { ascending: true }).order('name', { ascending: true }),
      ]);
      if (!catsRes.error && !divsRes.error) {
        setMasterDataSchemaReady(true);
        setCategories((catsRes.data || []) as MasterCategory[]);
        setDivisions((divsRes.data || []) as MasterDivision[]);
      } else {
        setMasterDataSchemaReady(false);
        const localSnap = await loadLocalSnapshot();
        setCategories(localSnap.categories || []);
        setDivisions(localSnap.divisions || []);
      }

      // Load optional app_settings (migration 006) gracefully so Header/Login/title stay synced
      try {
        const settingsRes = await client
          .from('app_settings')
          .select('app_name')
          .eq('id', 'default')
          .maybeSingle();
        if (!settingsRes.error && settingsRes.data?.app_name) {
          const remoteName = String(settingsRes.data.app_name).trim().slice(0, 48);
          if (remoteName.length >= 2) {
            setAppName(remoteName);
            try {
              localStorage.setItem(APP_NAME_KEY, remoteName);
            } catch {
              // ignore storage quota errors
            }
          }
        }
      } catch {
        // table may not exist before migration 006
      }

      if (authUserId) {
        const me = loadedProfiles.find((p) => p.id === authUserId) || null;
        setCurrentUser(me);
        if (!me) {
          setPasswordChangeForced(false);
          throw new Error(
            'Profil akun belum ditemukan di tabel profiles atau akun nonaktif. Jika akun dibuat sebelum SQL migration dijalankan, hubungi Admin IT.'
          );
        }
        if (!me.is_active) {
          setCurrentUser(null);
          setPasswordChangeForced(false);
          throw new Error('Akun Anda sedang dinonaktifkan oleh Admin IT.');
        }
        setPasswordChangeForced(Boolean(me.must_change_password));

        // Load remote audit_logs (migration 006) for Admin IT gracefully
        const myRole = loadedRoles.find((r) => r.id === me.role_id);
        if (myRole?.slug === 'admin_it') {
          try {
            const auditRes = await client
              .from('audit_logs')
              .select('id, created_at, actor_name, actor_username, action, target, detail')
              .order('created_at', { ascending: false })
              .limit(200);
            if (!auditRes.error && Array.isArray(auditRes.data) && auditRes.data.length > 0) {
              const mapped: AdminAuditLogEntry[] = auditRes.data.map((row) => ({
                id: String(row.id),
                timestamp: String(row.created_at),
                actor_name: String(row.actor_name || 'Sistem'),
                actor_username: String(row.actor_username || 'system'),
                action: String(row.action || ''),
                target: String(row.target || ''),
                detail: String(row.detail || ''),
              }));
              setAdminAuditLogs(mapped);
              try {
                localStorage.setItem(ADMIN_AUDIT_KEY, JSON.stringify(mapped));
              } catch {
                // ignore storage quota errors
              }
            }
          } catch {
            // table may not exist before migration 006
          }
        }
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  // Boot check
  const boot = useCallback(async () => {
    setIsInitializing(true);
    setConnectionMode('checking');
    const health = await checkSupabaseHealth();
    setSupabaseSchemaReady(health.schemaReady);
    setConnectionDetail(health.detail);

    if (health.reachable && health.schemaReady) {
      setConnectionMode('supabase');
      try {
        const client = getSupabaseClient();
        const { data } = await client.auth.getSession();
        if (data.session?.user) {
          await loadSupabaseData(data.session.user.id);
        } else {
          setCurrentUser(null);
          // Fetch shared app_name for Login screen (migration 006)
          try {
            const settingsRes = await client
              .from('app_settings')
              .select('app_name')
              .eq('id', 'default')
              .maybeSingle();
            if (!settingsRes.error && settingsRes.data?.app_name) {
              const remoteName = String(settingsRes.data.app_name).trim().slice(0, 48);
              if (remoteName.length >= 2) {
                setAppName(remoteName);
                try {
                  localStorage.setItem(APP_NAME_KEY, remoteName);
                } catch {
                  // ignore storage errors
                }
              }
            }
          } catch {
            // ignore gracefully before migration 006
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal memuat sesi';
        setCurrentUser(null);
        setConnectionDetail(`Terhubung ke Supabase, namun gagal memuat profil: ${msg}`);
      }
    } else {
      setConnectionMode('demo_offline');
      await loadDemoData();
    }
    setIsInitializing(false);
    void hideNativeSplash();
  }, [loadDemoData, loadSupabaseData]);

  useEffect(() => {
    void boot();
  }, [boot]);

  // Listen for Supabase PASSWORD_RECOVERY event when user opens reset email link
  useEffect(() => {
    if (connectionMode !== 'supabase') return;
    const client = getSupabaseClient();
    const { data } = client.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryActive(true);
      }
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, [connectionMode]);

  // Supabase Realtime sync across Web Netlify & Android APK
  useEffect(() => {
    if (connectionMode !== 'supabase' || !currentUser || !isOnline) {
      setRealtimeStatus('offline');
      return;
    }

    const client = getSupabaseClient();
    setRealtimeStatus('connecting');
    let debounceTimer: number | null = null;
    const scheduleRefresh = () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        void loadSupabaseData(currentUser.id).catch(() => {});
      }, 450);
    };

    const channel = client
      .channel('it-ops-log-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ticket_history' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ticket_attachments' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'assets' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'divisions' }, scheduleRefresh)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setRealtimeStatus('connected');
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setRealtimeStatus('offline');
        }
      });

    return () => {
      if (debounceTimer) window.clearTimeout(debounceTimer);
      void client.removeChannel(channel);
    };
  }, [connectionMode, currentUser, isOnline, loadSupabaseData]);

  // Sync queued offline actions automatically when back online
  const syncOfflineQueue = useCallback(async () => {
    if (connectionMode !== 'supabase' || !currentUser || !isOnline) return;
    const queue = readOfflineQueue();
    if (queue.length === 0) {
      setOfflineQueueCount(0);
      return;
    }
    const client = getSupabaseClient();
    let synced = 0;
    for (const item of queue) {
      try {
        if (item.type === 'UPDATE_TICKET') {
          const cleanPayload: Record<string, unknown> = { ...(item.payload as Record<string, unknown>) };
          delete cleanPayload.attachments;
          delete cleanPayload.id;
          const { error } = await client.from('tickets').update(cleanPayload).eq('id', item.targetId);
          if (error) throw error;
          removeOfflineAction(item.id);
          synced += 1;
        } else if (item.type === 'CHANGE_ASSET_CONDITION' && assetsSchemaReady) {
          const p = item.payload as { condition: AssetCondition };
          const { error } = await client
            .from('assets')
            .update({ condition: p.condition, updated_at: new Date().toISOString() })
            .eq('id', item.targetId);
          if (error) throw error;
          removeOfflineAction(item.id);
          synced += 1;
        }
      } catch {
        // Keep failed item queued for next retry
      }
    }
    setOfflineQueueCount(readOfflineQueue().length);
    if (synced > 0) {
      pushToast('success', `${synced} perubahan offline berhasil disinkronkan ke Supabase.`);
      void loadSupabaseData(currentUser.id).catch(() => {});
    }
  }, [assetsSchemaReady, connectionMode, currentUser, isOnline, loadSupabaseData, pushToast]);

  useEffect(() => {
    if (isOnline && connectionMode === 'supabase' && currentUser && offlineQueueCount > 0) {
      void syncOfflineQueue();
    }
  }, [connectionMode, currentUser, isOnline, offlineQueueCount, syncOfflineQueue]);

  const retryConnection = useCallback(async () => {
    await boot();
    pushToast('info', 'Pemeriksaan koneksi Supabase selesai.');
  }, [boot, pushToast]);

  const refreshData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      if (connectionMode === 'supabase' && currentUser) {
        await loadSupabaseData(currentUser.id);
      } else {
        await loadDemoData();
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [connectionMode, currentUser, loadDemoData, loadSupabaseData]);

  const loginWithSupabase = useCallback(
    async (usernameOrEmail: string, password: string) => {
      if (!supabaseSchemaReady) {
        return {
          ok: false,
          message: 'Tabel database belum tersedia. Jalankan skrip migrasi SQL di Supabase terlebih dahulu.',
        };
      }
      const rawIdentifier = normalizeUsername(usernameOrEmail);
      if (!rawIdentifier || !password) {
        return { ok: false, message: 'Username dan kata sandi wajib diisi.' };
      }

      try {
        const client = getSupabaseClient();
        let resolvedEmail = rawIdentifier;

        if (!rawIdentifier.includes('@')) {
          // Lookup real/internal email via safe SECURITY DEFINER RPC (migration 005); fallback to <username>@ops.local
          try {
            const { data: rpcEmail, error: rpcErr } = await client.rpc('resolve_login_email', {
              p_username: rawIdentifier,
            });
            if (!rpcErr && typeof rpcEmail === 'string' && rpcEmail.includes('@')) {
              resolvedEmail = rpcEmail.trim().toLowerCase();
            } else {
              resolvedEmail = usernameToSyntheticEmail(rawIdentifier);
            }
          } catch {
            resolvedEmail = usernameToSyntheticEmail(rawIdentifier);
          }
        }

        const { data, error } = await client.auth.signInWithPassword({
          email: resolvedEmail,
          password,
        });
        if (error) {
          return { ok: false, message: mapAuthErrorMessage(error, 'login') };
        }
        if (data.user) {
          setConnectionMode('supabase');
          setSimulatedRoleId(null);
          await loadSupabaseData(data.user.id);
          const pendingAsset = routeAssetCode || parseRouteAssetCodeFromLocation();
          if (pendingAsset) {
            setRouteAssetCode(pendingAsset);
            setActiveTabState('asset_detail');
          }
          pushToast('success', 'Berhasil masuk ke IT Ops Log.');
          return { ok: true, message: 'Berhasil login.' };
        }
        return { ok: false, message: 'Sesi login tidak ditemukan. Silakan coba lagi.' };
      } catch (err) {
        return { ok: false, message: mapAuthErrorMessage(err, 'login') };
      }
    },
    [loadSupabaseData, pushToast, routeAssetCode, supabaseSchemaReady]
  );

  const registerWithSupabase = useCallback(
    async (email: string, password: string, fullName: string, division: string) => {
      if (!supabaseSchemaReady) {
        return {
          ok: false,
          message: 'Tabel Supabase belum dibuat. Jalankan SQL migration dulu di Supabase SQL Editor.',
        };
      }
      try {
        const client = getSupabaseClient();
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName, division },
          },
        });
        if (error) return { ok: false, message: error.message };
        if (data.session && data.user) {
          setConnectionMode('supabase');
          setSimulatedRoleId(null);
          await loadSupabaseData(data.user.id);
          pushToast('success', 'Akun berhasil dibuat dan langsung masuk.');
          return { ok: true, message: 'Akun berhasil dibuat.' };
        }
        return {
          ok: true,
          message: 'Pendaftaran berhasil. Silakan cek email verifikasi lalu login.',
        };
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : 'Gagal mendaftar.' };
      }
    },
    [loadSupabaseData, pushToast, supabaseSchemaReady]
  );

  const enterDemoMode = useCallback(
    async (roleSlug = 'admin_it') => {
      setConnectionMode('demo_offline');
      setSimulatedRoleId(null);
      const { profiles: loadedProfiles, roles: loadedRoles } = await loadDemoData();
      const targetRole = loadedRoles.find((r) => r.slug === roleSlug) || loadedRoles[0];
      const matchedProfile =
        loadedProfiles.find((p) => p.role_id === targetRole?.id) || loadedProfiles[0];
      if (matchedProfile) {
        setCurrentUser(matchedProfile);
        setActiveTabState(routeAssetCode ? 'asset_detail' : 'home');
        pushToast('info', `Masuk Mode Demo / Offline sebagai ${targetRole?.name || 'Admin IT'}.`);
      }
    },
    [loadDemoData, pushToast, routeAssetCode]
  );

  const clearAssetRoute = useCallback(() => {
    setRouteAssetCode(null);
    if (typeof window !== 'undefined' && /^\/asset\//i.test(window.location.pathname)) {
      window.history.replaceState({}, '', '/');
    }
  }, []);

  const setActiveTab = useCallback((tab: NavTab) => {
    setActiveTabState(tab);
    if (tab !== 'asset_detail') {
      setRouteAssetCode(null);
      if (
        typeof window !== 'undefined' &&
        (/^\/asset\//i.test(window.location.pathname) ||
          window.location.search.includes('asset=') ||
          window.location.search.includes('returnTo=') ||
          window.location.hash.includes('/asset/'))
      ) {
        window.history.replaceState({}, '', '/');
      }
    }
  }, []);

  const openAssetRoute = useCallback((code: string) => {
    const cleaned = extractAssetCodeFromInput(code);
    if (!cleaned) return;
    setRouteAssetCode(cleaned);
    setActiveTabState('asset_detail');
    if (typeof window !== 'undefined') {
      const targetPath = buildAssetDetailPath(cleaned);
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ assetCode: cleaned }, '', targetPath);
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const code = parseRouteAssetCodeFromLocation();
      if (code) {
        setRouteAssetCode(code);
        setActiveTabState('asset_detail');
      } else {
        setRouteAssetCode(null);
        setActiveTabState((prev) => (prev === 'asset_detail' ? 'home' : prev));
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const logout = useCallback(async () => {
    if (connectionMode === 'supabase') {
      try {
        await getSupabaseClient().auth.signOut();
      } catch {
        // ignore sign out error
      }
    }
    setCurrentUser(null);
    setPasswordChangeForced(false);
    setPasswordRecoveryActive(false);
    setSimulatedRoleId(null);
    if (!routeAssetCode) {
      setActiveTabState('home');
    }
  }, [connectionMode, routeAssetCode]);

  // Effective role (supports "Simulasi Ganti Role")
  const effectiveRole = useMemo(() => {
    const roleId = simulatedRoleId || currentUser?.role_id;
    return roles.find((r) => r.id === roleId) || null;
  }, [currentUser?.role_id, roles, simulatedRoleId]);

  const can = useCallback(
    (module: AppModule, action: PermissionAction = 'view'): boolean => {
      const roleId = simulatedRoleId || currentUser?.role_id;
      if (!roleId) return false;
      const perm = permissions.find((p) => p.role_id === roleId && p.module === module);
      if (!perm) {
        const slug = roles.find((r) => r.id === roleId)?.slug || '';
        if (module === 'assets' || module === 'scan_asset') {
          if (slug === 'admin_it') return true;
          if (slug === 'technician') return action !== 'delete';
          if (slug === 'supervisor') return action === 'view' || (module === 'assets' && action === 'export');
        }
        if (module === 'asset_reports') {
          if (slug === 'admin_it') return true;
          if (slug === 'technician' || slug === 'supervisor') return action === 'view' || action === 'export';
        }
        if (module === 'master_data' || module === 'users' || module === 'roles' || module === 'settings') {
          return slug === 'admin_it';
        }
        if (module === 'shift_schedule') {
          return Boolean(currentUser);
        }
        return false;
      }
      switch (action) {
        case 'view':
          return perm.can_view;
        case 'create':
          return perm.can_create;
        case 'edit':
          return perm.can_edit;
        case 'delete':
          return perm.can_delete;
        case 'export':
          return perm.can_export;
        default:
          return false;
      }
    },
    [currentUser?.role_id, permissions, roles, simulatedRoleId]
  );

  // Automatically redirect back to home launcher if current module becomes forbidden after role switch
  useEffect(() => {
    if (!currentUser || activeTab === 'home') return;
    if (activeTab === 'asset_detail') {
      if (!can('assets', 'view') && !can('scan_asset', 'view')) {
        setActiveTab('home');
      }
      return;
    }
    if (activeTab === 'history' || activeTab === 'reports') {
      if (!can('tickets', 'view') && !can('dashboard', 'view') && !can('dashboard', 'export')) {
        setActiveTab('home');
      }
      return;
    }
    if (!can(activeTab, 'view')) {
      setActiveTab('home');
    }
  }, [activeTab, can, currentUser, setActiveTab]);

  // Merge attachments onto tickets for easy UI reading
  const ticketsWithAttachments = useMemo(() => {
    const byTicket = new Map<string, TicketAttachment[]>();
    for (const att of attachments) {
      const list = byTicket.get(att.ticket_id) || [];
      list.push(att);
      byTicket.set(att.ticket_id, list);
    }
    return tickets.map((t) => ({
      ...t,
      attachments: byTicket.get(t.id) || [],
    }));
  }, [attachments, tickets]);

  // Add attachments helper
  const uploadAttachmentsInternal = useCallback(
    async (ticketId: string, drafts: PendingAttachmentDraft[]): Promise<TicketAttachment[]> => {
      if (drafts.length === 0) return [];
      const created: TicketAttachment[] = [];

      if (connectionMode === 'supabase') {
        const client = getSupabaseClient();
        for (const draft of drafts) {
          const safeName = draft.file_name.replace(/[^a-zA-Z0-9._-]/g, '_');
          const filePath = `${ticketId}/${Date.now()}_${safeName}`;
          const { error: uploadErr } = await client.storage
            .from(STORAGE_BUCKET)
            .upload(filePath, draft.blob, {
              contentType: draft.mime_type,
              upsert: false,
            });
          if (uploadErr) {
            pushToast('error', `Gagal upload ${draft.file_name}: ${uploadErr.message}`);
            continue;
          }

          const { data: signed } = await client.storage
            .from(STORAGE_BUCKET)
            .createSignedUrl(filePath, 60 * 60 * 6);

          const row = {
            ticket_id: ticketId,
            file_path: filePath,
            public_url: '',
            file_name: draft.file_name,
            attachment_type: draft.attachment_type,
            mime_type: draft.mime_type,
            size_bytes: draft.size_bytes,
            uploaded_by: currentUser?.id || null,
          };

          const { data: inserted, error: dbErr } = await client
            .from('ticket_attachments')
            .insert(row)
            .select('*')
            .single();

          if (!dbErr && inserted) {
            created.push({
              id: inserted.id,
              ticket_id: inserted.ticket_id,
              file_path: inserted.file_path,
              preview_url: signed?.signedUrl || draft.preview_url,
              file_name: inserted.file_name,
              attachment_type: inserted.attachment_type,
              mime_type: inserted.mime_type,
              size_bytes: inserted.size_bytes,
              uploaded_by: inserted.uploaded_by,
              created_at: inserted.created_at,
            });
          }
        }
      } else {
        for (const draft of drafts) {
          const dataUrl = await blobToDataUrl(draft.blob);
          const item: TicketAttachment = {
            id: genId('att'),
            ticket_id: ticketId,
            file_path: `local/${ticketId}/${draft.file_name}`,
            preview_url: dataUrl,
            file_name: draft.file_name,
            attachment_type: draft.attachment_type,
            mime_type: draft.mime_type,
            size_bytes: draft.size_bytes,
            uploaded_by: currentUser?.id || null,
            created_at: new Date().toISOString(),
          };
          await putLocalItem('ticket_attachments', item);
          created.push(item);
        }
      }
      return created;
    },
    [connectionMode, currentUser?.id, pushToast]
  );

  const recordHistoryInternal = useCallback(
    async (
      ticketId: string,
      action: string,
      fieldChanged: string | null,
      oldValue: string | null,
      newValue: string | null
    ) => {
      const entry: TicketHistory = {
        id: genId('hst'),
        ticket_id: ticketId,
        actor_id: currentUser?.id || null,
        actor_name: currentUser?.full_name || 'Pengguna',
        action,
        field_changed: fieldChanged,
        old_value: oldValue,
        new_value: newValue,
        created_at: new Date().toISOString(),
      };

      if (connectionMode === 'supabase') {
        const { data, error } = await getSupabaseClient()
          .from('ticket_history')
          .insert({
            ticket_id: entry.ticket_id,
            actor_id: entry.actor_id,
            actor_name: entry.actor_name,
            action: entry.action,
            field_changed: entry.field_changed,
            old_value: entry.old_value,
            new_value: entry.new_value,
          })
          .select('*')
          .single();
        if (!error && data) {
          setHistory((prev) => [data as TicketHistory, ...prev]);
        }
      } else {
        await putLocalItem('ticket_history', entry);
        setHistory((prev) => [entry, ...prev]);
      }
    },
    [connectionMode, currentUser?.full_name, currentUser?.id]
  );

  const createTicket = useCallback(
    async (input: CreateTicketInput): Promise<Ticket | null> => {
      const nowIso = new Date().toISOString();
      const ticketCode = generateTicketCode(tickets);
      const newTicket: Ticket = {
        id: genId('tkt'),
        ticket_code: ticketCode,
        title: input.title.trim(),
        source: input.source,
        reporter_name: input.reporter_name.trim(),
        reporter_division: input.reporter_division.trim(),
        location_asset: input.location_asset.trim(),
        asset_id: input.asset_id || null,
        category: input.category,
        priority: input.priority,
        status: input.status,
        notes: input.notes.trim(),
        solution: input.solution.trim(),
        started_at: input.started_at || nowIso,
        resolved_at:
          input.status === 'Resolved' ? input.resolved_at || nowIso : input.resolved_at || null,
        pic_id: input.pic_id,
        pic_name: input.pic_name.trim() || currentUser?.full_name || '',
        created_by: currentUser?.id || null,
        created_at: nowIso,
        updated_at: nowIso,
      };

      try {
        let savedTicket = newTicket;
        if (connectionMode === 'supabase') {
          const payload: Record<string, unknown> = {
            ticket_code: newTicket.ticket_code,
            title: newTicket.title,
            source: newTicket.source,
            reporter_name: newTicket.reporter_name,
            reporter_division: newTicket.reporter_division,
            location_asset: newTicket.location_asset,
            category: newTicket.category,
            priority: newTicket.priority,
            status: newTicket.status,
            notes: newTicket.notes,
            solution: newTicket.solution,
            started_at: newTicket.started_at,
            resolved_at: newTicket.resolved_at,
            pic_id: newTicket.pic_id,
            pic_name: newTicket.pic_name,
            created_by: newTicket.created_by,
          };
          if (assetsSchemaReady && newTicket.asset_id) {
            payload.asset_id = newTicket.asset_id;
          }
          const { data, error } = await getSupabaseClient()
            .from('tickets')
            .insert(payload)
            .select('*')
            .single();
          if (error) throw error;
          savedTicket = data as Ticket;
        } else {
          await putLocalItem('tickets', savedTicket);
        }

        setTickets((prev) => [savedTicket, ...prev]);

        if (input.attachments.length > 0) {
          const uploaded = await uploadAttachmentsInternal(savedTicket.id, input.attachments);
          if (uploaded.length > 0) {
            setAttachments((prev) => [...uploaded, ...prev]);
          }
        }

        await recordHistoryInternal(
          savedTicket.id,
          `Tiket dibuat (${savedTicket.source})`,
          'status',
          null,
          savedTicket.status
        );

        pushToast('success', `Tiket ${savedTicket.ticket_code} berhasil disimpan.`);
        return savedTicket;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menyimpan tiket.';
        pushToast('error', msg);
        return null;
      }
    },
    [
      assetsSchemaReady,
      connectionMode,
      currentUser?.full_name,
      currentUser?.id,
      pushToast,
      recordHistoryInternal,
      tickets,
      uploadAttachmentsInternal,
    ]
  );

  const updateTicket = useCallback(
    async (id: string, patch: Partial<Ticket>, actionLabel?: string): Promise<boolean> => {
      const existing = tickets.find((t) => t.id === id);
      if (!existing) return false;

      const updatedAt = new Date().toISOString();
      const nextPatch: Partial<Ticket> = { ...patch, updated_at: updatedAt };
      if (patch.status === 'Resolved' && !existing.resolved_at && !patch.resolved_at) {
        nextPatch.resolved_at = updatedAt;
      }

      try {
        if (connectionMode === 'supabase' && !isOnline) {
          const nextQueue = enqueueOfflineAction({
            type: 'UPDATE_TICKET',
            targetId: id,
            payload: nextPatch,
            label: `${existing.ticket_code}: ${actionLabel || 'Perubahan tiket'}`,
          });
          setOfflineQueueCount(nextQueue.length);
          await putLocalItem('tickets', { ...existing, ...nextPatch });
          setTickets((prev) =>
            prev.map((t) => (t.id === id ? { ...t, ...nextPatch } : t))
          );
          pushToast('info', 'Offline: perubahan masuk antrean & otomatis sinkron saat online.');
          return true;
        }

        if (connectionMode === 'supabase') {
          const cleanPayload: Record<string, unknown> = { ...nextPatch };
          delete cleanPayload.attachments;
          delete cleanPayload.id;
          const { error } = await getSupabaseClient()
            .from('tickets')
            .update(cleanPayload)
            .eq('id', id);
          if (error) throw error;
        } else {
          await putLocalItem('tickets', { ...existing, ...nextPatch });
        }

        setTickets((prev) =>
          prev.map((t) => (t.id === id ? { ...t, ...nextPatch } : t))
        );

        if (patch.status && patch.status !== existing.status) {
          await recordHistoryInternal(
            id,
            actionLabel || 'Status diperbarui',
            'status',
            existing.status,
            patch.status
          );
        } else if (patch.priority && patch.priority !== existing.priority) {
          await recordHistoryInternal(
            id,
            actionLabel || 'Prioritas diubah',
            'priority',
            existing.priority,
            patch.priority
          );
        } else if (patch.pic_name && patch.pic_name !== existing.pic_name) {
          await recordHistoryInternal(
            id,
            actionLabel || 'PIC dialihkan',
            'pic_name',
            existing.pic_name,
            patch.pic_name
          );
        } else {
          await recordHistoryInternal(
            id,
            actionLabel || 'Detail tiket diperbarui',
            'notes',
            null,
            patch.solution ? 'Solusi diperbarui' : null
          );
        }

        pushToast('success', 'Perubahan tiket tersimpan.');
        return true;
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Gagal memperbarui tiket.');
        return false;
      }
    },
    [connectionMode, pushToast, recordHistoryInternal, tickets]
  );

  const advanceTicketStatus = useCallback(
    async (ticket: Ticket) => {
      if (!can('tickets', 'edit')) {
        pushToast('error', 'Role Anda hanya memiliki akses baca.');
        return;
      }
      const nextMap: Record<TicketStatus, TicketStatus> = {
        Open: 'In Progress',
        Pending: 'In Progress',
        'In Progress': 'Resolved',
        Resolved: 'Open',
      };
      const nextStatus = nextMap[ticket.status];
      await updateTicket(
        ticket.id,
        {
          status: nextStatus,
          resolved_at: nextStatus === 'Resolved' ? new Date().toISOString() : null,
        },
        `Status cepat: ${ticket.status} -> ${nextStatus}`
      );
    },
    [can, pushToast, updateTicket]
  );

  const deleteTicket = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        let storageWarnings: string[] = [];
        if (connectionMode === 'supabase') {
          const client = getSupabaseClient();
          const pathSet = new Set<string>();
          for (const a of attachments.filter((x) => x.ticket_id === id)) {
            if (a.file_path && !a.file_path.startsWith('local/')) {
              pathSet.add(a.file_path);
            }
          }
          // Also fetch directly from DB in case attachments state was stale
          const { data: dbAtts } = await client
            .from('ticket_attachments')
            .select('file_path')
            .eq('ticket_id', id);
          if (Array.isArray(dbAtts)) {
            for (const row of dbAtts as { file_path?: string }[]) {
              if (row.file_path && !row.file_path.startsWith('local/')) {
                pathSet.add(row.file_path);
              }
            }
          }
          const pathsToRemove = Array.from(pathSet);
          if (pathsToRemove.length > 0) {
            const { error: rmErr } = await client.storage
              .from(STORAGE_BUCKET)
              .remove(pathsToRemove);
            if (rmErr) {
              storageWarnings.push(rmErr.message);
            }
          }
          const { error } = await client.from('tickets').delete().eq('id', id);
          if (error) throw error;
        } else {
          await deleteLocalItem('tickets', id);
          for (const h of history.filter((x) => x.ticket_id === id)) {
            await deleteLocalItem('ticket_history', h.id);
          }
          for (const a of attachments.filter((x) => x.ticket_id === id)) {
            await deleteLocalItem('ticket_attachments', a.id);
          }
        }
        const deletedTicket = tickets.find((t) => t.id === id);
        setTickets((prev) => prev.filter((t) => t.id !== id));
        setHistory((prev) => prev.filter((h) => h.ticket_id !== id));
        setAttachments((prev) => prev.filter((a) => a.ticket_id !== id));
        recordAdminAudit(
          'Hapus Tiket',
          deletedTicket?.ticket_code || id,
          deletedTicket
            ? `${deletedTicket.title} (${storageWarnings.length > 0 ? 'file Storage ada peringatan' : 'berserta lampiran'})`
            : ''
        );
        if (storageWarnings.length > 0) {
          pushToast(
            'error',
            `Tiket dihapus, namun file Storage gagal dihapus: ${storageWarnings.join('; ')}`
          );
        } else {
          pushToast('success', 'Tiket dan file lampiran terkait berhasil dihapus.');
        }
        return true;
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Gagal menghapus tiket.');
        return false;
      }
    },
    [attachments, connectionMode, history, pushToast, recordAdminAudit, tickets]
  );

  const addAttachmentsToTicket = useCallback(
    async (ticketId: string, drafts: PendingAttachmentDraft[]) => {
      if (drafts.length === 0) return;
      const uploaded = await uploadAttachmentsInternal(ticketId, drafts);
      if (uploaded.length > 0) {
        setAttachments((prev) => [...uploaded, ...prev]);
        await recordHistoryInternal(
          ticketId,
          `Menambahkan ${uploaded.length} lampiran bukti`,
          'attachments',
          null,
          uploaded.map((u) => u.attachment_type).join(', ')
        );
        pushToast('success', `${uploaded.length} bukti foto/screenshot berhasil ditambahkan.`);
      }
    },
    [pushToast, recordHistoryInternal, uploadAttachmentsInternal]
  );

  const deleteAttachment = useCallback(
    async (attachment: TicketAttachment) => {
      try {
        let storageErrMsg = '';
        if (connectionMode === 'supabase') {
          const client = getSupabaseClient();
          if (attachment.file_path && !attachment.file_path.startsWith('local/')) {
            const { error: rmErr } = await client.storage
              .from(STORAGE_BUCKET)
              .remove([attachment.file_path]);
            if (rmErr) {
              storageErrMsg = rmErr.message;
            }
          }
          const { error } = await client
            .from('ticket_attachments')
            .delete()
            .eq('id', attachment.id);
          if (error) throw error;
        } else {
          await deleteLocalItem('ticket_attachments', attachment.id);
        }
        setAttachments((prev) => prev.filter((a) => a.id !== attachment.id));
        await recordHistoryInternal(
          attachment.ticket_id,
          storageErrMsg
            ? `Lampiran dihapus (${attachment.file_name}) — gagal hapus Storage`
            : `Lampiran & file Storage dihapus (${attachment.file_name})`,
          'attachments',
          attachment.attachment_type,
          null
        );
        if (storageErrMsg) {
          pushToast(
            'error',
            `Data lampiran dihapus, namun file di Storage gagal dihapus: ${storageErrMsg}`
          );
        } else {
          pushToast('success', 'Lampiran dan file di Storage berhasil dihapus.');
        }
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Gagal menghapus lampiran.');
      }
    },
    [connectionMode, pushToast, recordHistoryInternal]
  );

  const saveUserProfile = useCallback(
    async (profileInput: Partial<UserProfile> & { email: string; full_name: string; role_id: string }) => {
      const role = roles.find((r) => r.id === profileInput.role_id);
      const nowIso = new Date().toISOString();

      try {
        if (profileInput.id) {
          // Edit existing user
          const updatedPatch = {
            full_name: profileInput.full_name.trim(),
            division: (profileInput.division || '').trim(),
            phone: (profileInput.phone || '').trim(),
            role_id: profileInput.role_id,
            is_active: profileInput.is_active ?? true,
            updated_at: nowIso,
          };
          if (connectionMode === 'supabase') {
            const { error } = await getSupabaseClient()
              .from('profiles')
              .update(updatedPatch)
              .eq('id', profileInput.id);
            if (error) throw error;
          } else {
            const existing = profiles.find((p) => p.id === profileInput.id);
            if (existing) {
              await putLocalItem('profiles', {
                ...existing,
                ...updatedPatch,
                role_name: role?.name,
                role_slug: role?.slug,
              });
            }
          }
          setProfiles((prev) =>
            prev.map((p) =>
              p.id === profileInput.id
                ? { ...p, ...updatedPatch, role_name: role?.name, role_slug: role?.slug }
                : p
            )
          );
          if (currentUser?.id === profileInput.id) {
            setCurrentUser((prev) =>
              prev ? { ...prev, ...updatedPatch, role_name: role?.name, role_slug: role?.slug } : prev
            );
          }
          pushToast('success', 'Profil pengguna diperbarui.');
          return { ok: true, message: 'Profil diperbarui.' };
        }

        // Create new user record (Demo mode creates locally; Supabase uses Auth signUp invitation note)
        if (connectionMode === 'supabase') {
          return {
            ok: false,
            message:
              `Pembuatan akun baru dilakukan melalui tombol "Tambah Akun Baru" (Edge Function ${EDGE_FN_CREATE_USER}) agar tidak memerlukan konfirmasi email.`,
          };
        }

        const cleanEmail = profileInput.email.trim().toLowerCase();
        const newUser: UserProfile = {
          id: genId('user'),
          email: cleanEmail,
          username: deriveUsernameFromProfile({ username: profileInput.username, email: cleanEmail }),
          must_change_password: Boolean(profileInput.must_change_password),
          full_name: profileInput.full_name.trim(),
          division: (profileInput.division || 'IT Support').trim(),
          phone: (profileInput.phone || '').trim(),
          role_id: profileInput.role_id,
          role_name: role?.name || '',
          role_slug: role?.slug || '',
          is_active: profileInput.is_active ?? true,
          created_at: nowIso,
          updated_at: nowIso,
        };
        await putLocalItem('profiles', newUser);
        setProfiles((prev) => [...prev, newUser]);
        pushToast('success', `Pengguna ${newUser.full_name} ditambahkan ke database lokal.`);
        return { ok: true, message: 'Pengguna berhasil ditambahkan.' };
      } catch (err) {
        return { ok: false, message: mapAuthErrorMessage(err, 'general') };
      }
    },
    [connectionMode, currentUser?.id, profiles, pushToast, roles]
  );

  const adminCreateUser = useCallback(
    async (input: {
      username: string;
      password: string;
      full_name: string;
      division: string;
      phone: string;
      role_id: string;
    }) => {
      const check = validateUsername(input.username);
      if (!check.valid) {
        return { ok: false, message: check.error || 'Format username tidak valid.' };
      }
      const cleanUsername = check.username;
      const internalEmail = usernameToSyntheticEmail(cleanUsername);
      const cleanName = input.full_name.trim();
      const cleanDivision = input.division.trim();
      const cleanPhone = input.phone.trim();
      const role = roles.find((r) => r.id === input.role_id);

      if (!cleanName) {
        return { ok: false, message: 'Nama lengkap wajib diisi.' };
      }
      if (!input.role_id) {
        return { ok: false, message: 'Role / Hak Akses wajib dipilih.' };
      }

      const duplicate = profiles.some(
        (p) => deriveUsernameFromProfile(p) === cleanUsername
      );
      if (duplicate) {
        return {
          ok: false,
          message: 'Username tersebut sudah digunakan. Silakan pilih username lain.',
        };
      }

      if (connectionMode === 'supabase') {
        if (!input.password || input.password.length < 6) {
          return { ok: false, message: 'Kata sandi awal minimal 6 karakter.' };
        }
        try {
          // Call deployed Edge Function clever-endpoint with explicit Authorization Bearer + apikey headers
          const res = await invokeAdminEdgeFunction<{
            ok?: boolean;
            id?: string;
            username?: string;
            error?: string;
          }>(EDGE_FN_CREATE_USER, {
            username: cleanUsername,
            email: internalEmail,
            password: input.password,
            full_name: cleanName,
            division: cleanDivision,
            phone: cleanPhone,
            role_id: input.role_id,
            must_change_password: false,
          });

          if (!res.ok) {
            return {
              ok: false,
              message: mapAuthErrorMessage(
                res.errorMessage || `HTTP ${res.status}`,
                'create_user',
                res.status || undefined
              ),
            };
          }

          if (currentUser?.id) {
            await loadSupabaseData(currentUser.id);
          }

          recordAdminAudit(
            'Buat User Baru',
            `@${cleanUsername}`,
            `${cleanName} · ${cleanDivision || '-'} · Role: ${role?.name || '-'}`
          );
          pushToast('success', `Akun "${cleanUsername}" berhasil dibuat.`);
          return {
            ok: true,
            message: `Akun "${cleanUsername}" aktif dan siap login dengan role ${role?.name || '-'}.`,
          };
        } catch (err) {
          return { ok: false, message: mapAuthErrorMessage(err, 'create_user') };
        }
      }

      // Demo / Offline IndexedDB mode
      return saveUserProfile({
        username: cleanUsername,
        email: internalEmail,
        full_name: cleanName,
        division: cleanDivision || 'IT Support',
        phone: cleanPhone,
        role_id: input.role_id,
        is_active: true,
        must_change_password: false,
      });
    },
    [connectionMode, currentUser?.id, loadSupabaseData, profiles, pushToast, recordAdminAudit, roles, saveUserProfile]
  );

  const toggleUserActive = useCallback(
    async (user: UserProfile): Promise<{ ok: boolean; message: string }> => {
      if (user.id === currentUser?.id) {
        const msg = 'Anda tidak dapat menonaktifkan akun Anda sendiri.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const nextActive = !user.is_active;
      const res = await saveUserProfile({
        ...user,
        is_active: nextActive,
      });
      if (!res.ok) {
        pushToast('error', res.message);
        return res;
      }
      const uname = deriveUsernameFromProfile(user);
      recordAdminAudit(
        nextActive ? 'Aktifkan User' : 'Nonaktifkan User',
        `@${uname}`,
        user.full_name
      );
      return {
        ok: true,
        message: nextActive
          ? `Akun "@${uname}" berhasil diaktifkan kembali.`
          : `Akun "@${uname}" berhasil dinonaktifkan.`,
      };
    },
    [currentUser?.id, pushToast, recordAdminAudit, saveUserProfile]
  );

  const deleteUserProfile = useCallback(
    async (user: UserProfile): Promise<{ ok: boolean; message: string }> => {
      if (user.id === currentUser?.id) {
        const msg = 'Anda tidak dapat menghapus akun Anda sendiri.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const uname = deriveUsernameFromProfile(user);
      try {
        if (connectionMode === 'supabase') {
          const { error } = await getSupabaseClient().from('profiles').delete().eq('id', user.id);
          if (error) {
            const msg = mapAuthErrorMessage(error, 'delete_user');
            pushToast('error', msg);
            return { ok: false, message: msg };
          }
        } else {
          await deleteLocalItem('profiles', user.id);
        }
        setProfiles((prev) => prev.filter((p) => p.id !== user.id));
        recordAdminAudit('Hapus Profil User', `@${uname}`, user.full_name);
        const msg = `Profil akun "@${uname}" telah dihapus dari daftar user.`;
        pushToast('success', msg);
        return { ok: true, message: msg };
      } catch (err) {
        const msg = mapAuthErrorMessage(err, 'delete_user');
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
    },
    [connectionMode, currentUser?.id, pushToast, recordAdminAudit]
  );

  const resetUserPasswordToDefault = useCallback(
    async (user: UserProfile): Promise<{ ok: boolean; message: string; resetAt?: string }> => {
      const uname = deriveUsernameFromProfile(user);
      const resetAt = new Date().toISOString();

      if (connectionMode !== 'supabase') {
        const updated: UserProfile = {
          ...user,
          must_change_password: true,
          updated_at: resetAt,
        };
        await putLocalItem('profiles', updated);
        setProfiles((prev) => prev.map((p) => (p.id === user.id ? updated : p)));
        pushToast(
          'success',
          `Simulasi (Mode Offline): kata sandi "${uname}" direset ke default 123456.`
        );
        return {
          ok: true,
          resetAt,
          message: `Simulasi (Mode Offline): kata sandi akun "${uname}" telah disetel ke default 123456 dan wajib diganti saat login berikutnya.`,
        };
      }

      try {
        // Call deployed Edge Function clever-action with explicit Bearer + apikey headers; send both user_id & userId
        const res = await invokeAdminEdgeFunction<{
          ok?: boolean;
          reset_at?: string;
          error?: string;
        }>(EDGE_FN_RESET_PASSWORD, {
          user_id: user.id,
          userId: user.id,
          username: uname,
        });

        if (!res.ok) {
          const msg = mapAuthErrorMessage(
            res.errorMessage || `HTTP ${res.status}`,
            'reset_password',
            res.status || undefined
          );
          pushToast('error', msg);
          return { ok: false, message: msg };
        }

        const serverResetAt =
          typeof res.data?.reset_at === 'string' ? res.data.reset_at : resetAt;

        setProfiles((prev) =>
          prev.map((p) =>
            p.id === user.id
              ? { ...p, must_change_password: true, updated_at: serverResetAt }
              : p
          )
        );
        if (currentUser?.id === user.id) {
          setCurrentUser((prev) =>
            prev ? { ...prev, must_change_password: true, updated_at: serverResetAt } : prev
          );
          setPasswordChangeForced(true);
        }

        recordAdminAudit('Reset Password', `@${uname}`, 'Reset ke kata sandi default (wajib ganti sandi)');
        pushToast('success', `Kata sandi akun "${uname}" berhasil direset ke default.`);
        return {
          ok: true,
          resetAt: serverResetAt,
          message: `Kata sandi akun "${uname}" berhasil direset ke default 123456. Pengguna akan diminta mengganti kata sandi saat login berikutnya.`,
        };
      } catch (err) {
        const msg = mapAuthErrorMessage(err, 'reset_password');
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
    },
    [connectionMode, currentUser?.id, pushToast, recordAdminAudit]
  );

  const completePasswordRecovery = useCallback(
    async (newPassword: string): Promise<{ ok: boolean; message: string }> => {
      if (!newPassword || newPassword.length < 6) {
        return { ok: false, message: 'Kata sandi baru minimal 6 karakter.' };
      }
      if (connectionMode !== 'supabase') {
        setPasswordRecoveryActive(false);
        setPasswordChangeForced(false);
        if (currentUser) {
          const updated: UserProfile = { ...currentUser, must_change_password: false };
          await putLocalItem('profiles', updated);
          setCurrentUser(updated);
          setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }
        pushToast('success', 'Kata sandi baru berhasil disimpan.');
        return { ok: true, message: 'Kata sandi berhasil diperbarui.' };
      }
      try {
        const client = getSupabaseClient();
        const { error } = await client.auth.updateUser({
          password: newPassword,
        });
        if (error) return { ok: false, message: mapAuthErrorMessage(error, 'change_password') };

        // Clear must_change_password flag via safe self-only RPC (fallback direct update)
        if (currentUser?.id) {
          const { error: rpcErr } = await client.rpc('clear_must_change_password');
          if (rpcErr) {
            await client
              .from('profiles')
              .update({ must_change_password: false, updated_at: new Date().toISOString() })
              .eq('id', currentUser.id);
          }
          setCurrentUser((prev) => (prev ? { ...prev, must_change_password: false } : prev));
          setProfiles((prev) =>
            prev.map((p) =>
              p.id === currentUser.id ? { ...p, must_change_password: false } : p
            )
          );
        }

        setPasswordRecoveryActive(false);
        setPasswordChangeForced(false);
        if (typeof window !== 'undefined' && window.location.hash.includes('type=recovery')) {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        }
        pushToast('success', 'Kata sandi baru berhasil disimpan.');
        return { ok: true, message: 'Kata sandi berhasil diperbarui.' };
      } catch (err) {
        return { ok: false, message: mapAuthErrorMessage(err, 'change_password') };
      }
    },
    [connectionMode, currentUser, pushToast]
  );

  const updateAppName = useCallback(
    async (nextName: string): Promise<{ ok: boolean; message: string }> => {
      const trimmed = nextName.trim().slice(0, 48);
      if (trimmed.length < 2) {
        return { ok: false, message: 'Nama aplikasi minimal 2 karakter.' };
      }
      setAppName(trimmed);
      try {
        localStorage.setItem(APP_NAME_KEY, trimmed);
      } catch {
        // ignore storage quota errors
      }
      if (connectionMode === 'supabase' && currentUser?.id) {
        try {
          const client = getSupabaseClient();
          const { error } = await client.from('app_settings').upsert(
            {
              id: 'default',
              app_name: trimmed,
              updated_by: currentUser.id,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'id' }
          );
          if (error) {
            recordAdminAudit('Ubah Nama Aplikasi', trimmed, `Sebelumnya: ${appName} (cache lokal)`);
            const msg = `Nama aplikasi diperbarui di perangkat ini (${trimmed}). Jalankan Migrasi 006 agar tersinkron ke semua perangkat.`;
            pushToast('success', msg);
            return { ok: true, message: msg };
          }
        } catch {
          recordAdminAudit('Ubah Nama Aplikasi', trimmed, `Sebelumnya: ${appName} (cache lokal)`);
          const msg = `Nama aplikasi diperbarui di perangkat ini (${trimmed}).`;
          pushToast('success', msg);
          return { ok: true, message: msg };
        }
      }
      recordAdminAudit('Ubah Nama Aplikasi', trimmed, `Sebelumnya: ${appName}`);
      const okMsg = `Nama aplikasi berhasil diubah menjadi "${trimmed}".`;
      pushToast('success', okMsg);
      return { ok: true, message: okMsg };
    },
    [appName, connectionMode, currentUser?.id, pushToast, recordAdminAudit]
  );

  const updateSelfProfile = useCallback(
    async (input: { full_name: string; phone: string }): Promise<{ ok: boolean; message: string }> => {
      if (!currentUser) {
        return { ok: false, message: 'Sesi pengguna tidak ditemukan.' };
      }
      const cleanName = input.full_name.trim();
      const cleanPhone = input.phone.trim();
      if (cleanName.length < 2) {
        return { ok: false, message: 'Nama lengkap minimal 2 karakter.' };
      }

      if (connectionMode !== 'supabase') {
        const updated: UserProfile = {
          ...currentUser,
          full_name: cleanName,
          phone: cleanPhone,
        };
        await putLocalItem('profiles', updated);
        setCurrentUser(updated);
        setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        pushToast('success', 'Profil diri berhasil diperbarui.');
        return { ok: true, message: 'Profil diri berhasil diperbarui.' };
      }

      try {
        const client = getSupabaseClient();
        const { error } = await client
          .from('profiles')
          .update({
            full_name: cleanName,
            phone: cleanPhone,
            updated_at: new Date().toISOString(),
          })
          .eq('id', currentUser.id);

        if (error) {
          return { ok: false, message: error.message || 'Gagal memperbarui profil diri.' };
        }
        setCurrentUser((prev) =>
          prev ? { ...prev, full_name: cleanName, phone: cleanPhone } : prev
        );
        setProfiles((prev) =>
          prev.map((p) =>
            p.id === currentUser.id
              ? { ...p, full_name: cleanName, phone: cleanPhone }
              : p
          )
        );
        pushToast('success', 'Profil diri berhasil diperbarui.');
        return { ok: true, message: 'Profil diri berhasil diperbarui.' };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal memperbarui profil diri.';
        return { ok: false, message: msg };
      }
    },
    [connectionMode, currentUser, pushToast]
  );

  const dismissPasswordRecovery = useCallback(() => {
    if (passwordChangeForced) return;
    setPasswordRecoveryActive(false);
    if (typeof window !== 'undefined' && window.location.hash.includes('type=recovery')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, [passwordChangeForced]);

  const createCustomRole = useCallback(
    async (name: string, description: string): Promise<boolean> => {
      const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      if (!slug) {
        pushToast('error', 'Nama role tidak valid.');
        return false;
      }
      try {
        const nowIso = new Date().toISOString();
        let createdRole: RoleRecord = {
          id: genId('role'),
          slug: `${slug}_${Date.now().toString().slice(-3)}`,
          name: name.trim(),
          description: description.trim(),
          is_system: false,
          created_at: nowIso,
        };
        if (connectionMode === 'supabase') {
          const { data, error } = await getSupabaseClient()
            .from('roles')
            .insert({
              slug: createdRole.slug,
              name: createdRole.name,
              description: createdRole.description,
              is_system: false,
            })
            .select('*')
            .single();
          if (error) throw error;
          createdRole = data as RoleRecord;
        } else {
          await putLocalItem('roles', createdRole);
        }

        const modules: AppModule[] = [
          'dashboard',
          'tickets',
          'quick_log',
          'assets',
          'scan_asset',
          'asset_reports',
          'master_data',
          'users',
          'roles',
          'settings',
        ];
        const newPerms: RolePermission[] = [];
        for (const mod of modules) {
          const perm: RolePermission = {
            id: genId('perm'),
            role_id: createdRole.id,
            module: mod,
            can_view: mod === 'dashboard' || mod === 'tickets',
            can_create: false,
            can_edit: false,
            can_delete: false,
            can_export: mod === 'dashboard',
          };
          if (connectionMode === 'supabase') {
            const { data } = await getSupabaseClient()
              .from('role_permissions')
              .insert({
                role_id: perm.role_id,
                module: perm.module,
                can_view: perm.can_view,
                can_create: perm.can_create,
                can_edit: perm.can_edit,
                can_delete: perm.can_delete,
                can_export: perm.can_export,
              })
              .select('*')
              .single();
            if (data) newPerms.push(data as RolePermission);
          } else {
            await putLocalItem('role_permissions', perm);
            newPerms.push(perm);
          }
        }

        setRoles((prev) => [...prev, createdRole]);
        setPermissions((prev) => [...prev, ...newPerms]);
        pushToast('success', `Role "${createdRole.name}" berhasil dibuat.`);
        return true;
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Gagal membuat role.');
        return false;
      }
    },
    [connectionMode, pushToast]
  );

  const updateRolePermission = useCallback(
    async (
      roleId: string,
      module: AppModule,
      field: 'can_view' | 'can_create' | 'can_edit' | 'can_delete' | 'can_export',
      value: boolean
    ) => {
      const existing = permissions.find((p) => p.role_id === roleId && p.module === module);
      const updated: RolePermission = existing
        ? { ...existing, [field]: value }
        : {
            id: genId('perm'),
            role_id: roleId,
            module,
            can_view: field === 'can_view' ? value : false,
            can_create: field === 'can_create' ? value : false,
            can_edit: field === 'can_edit' ? value : false,
            can_delete: field === 'can_delete' ? value : false,
            can_export: field === 'can_export' ? value : false,
          };

      try {
        if (connectionMode === 'supabase') {
          if (existing) {
            const { error } = await getSupabaseClient()
              .from('role_permissions')
              .update({ [field]: value })
              .eq('id', existing.id);
            if (error) throw error;
          } else {
            const { data, error } = await getSupabaseClient()
              .from('role_permissions')
              .insert({
                role_id: updated.role_id,
                module: updated.module,
                can_view: updated.can_view,
                can_create: updated.can_create,
                can_edit: updated.can_edit,
                can_delete: updated.can_delete,
                can_export: updated.can_export,
              })
              .select('*')
              .single();
            if (error) throw error;
            if (data) updated.id = (data as RolePermission).id;
          }
        } else {
          await putLocalItem('role_permissions', updated);
        }

        setPermissions((prev) => {
          const exists = prev.some((p) => p.role_id === roleId && p.module === module);
          if (exists) {
            return prev.map((p) =>
              p.role_id === roleId && p.module === module ? updated : p
            );
          }
          return [...prev, updated];
        });
        pushToast('success', 'Hak akses diperbarui.');
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Gagal memperbarui hak akses.');
      }
    },
    [connectionMode, permissions, pushToast]
  );

  const recordAssetHistoryInternal = useCallback(
    async (
      assetId: string,
      action: string,
      fieldChanged: string | null,
      oldValue: string | null,
      newValue: string | null
    ) => {
      const entry: AssetHistory = {
        id: genId('ahst'),
        asset_id: assetId,
        actor_id: currentUser?.id || null,
        actor_name: currentUser?.full_name || 'Pengguna',
        action,
        field_changed: fieldChanged,
        old_value: oldValue,
        new_value: newValue,
        created_at: new Date().toISOString(),
      };
      if (connectionMode === 'supabase' && assetsSchemaReady) {
        const { data, error } = await getSupabaseClient()
          .from('asset_history')
          .insert({
            asset_id: entry.asset_id,
            actor_id: entry.actor_id,
            actor_name: entry.actor_name,
            action: entry.action,
            field_changed: entry.field_changed,
            old_value: entry.old_value,
            new_value: entry.new_value,
          })
          .select('*')
          .single();
        if (!error && data) {
          setAssetHistory((prev) => [data as AssetHistory, ...prev]);
        }
      } else {
        await putLocalItem('asset_history', entry);
        setAssetHistory((prev) => [entry, ...prev]);
      }
    },
    [assetsSchemaReady, connectionMode, currentUser?.full_name, currentUser?.id]
  );

  const saveAsset = useCallback(
    async (input: SaveAssetInput): Promise<Asset | null> => {
      const nowIso = new Date().toISOString();
      const useSupabaseAssets = connectionMode === 'supabase' && assetsSchemaReady;
      const existing = input.id ? assets.find((a) => a.id === input.id) : undefined;
      const cleanCode = input.asset_code.trim().toUpperCase();

      if (!cleanCode || !input.name.trim()) {
        pushToast('error', 'Kode Aset dan Nama Aset wajib diisi.');
        return null;
      }

      const duplicate = assets.find(
        (a) => a.asset_code.toUpperCase() === cleanCode && a.id !== input.id
      );
      if (duplicate) {
        pushToast('error', `Kode aset ${cleanCode} sudah digunakan oleh "${duplicate.name}".`);
        return null;
      }

      let photoPath = existing?.photo_path || '';
      let photoUrl = input.preset_photo_token ?? existing?.photo_url ?? `preset:${input.category}`;
      const oldPhotoPath =
        existing?.photo_path && !existing.photo_path.startsWith('local/')
          ? existing.photo_path
          : '';
      let newlyUploadedPath = '';
      let replacingOldPhoto = false;

      try {
        if (input.photo_blob) {
          replacingOldPhoto = Boolean(oldPhotoPath);
          if (useSupabaseAssets) {
            const safeName = (input.photo_file_name || `asset_${Date.now()}.webp`).replace(
              /[^a-zA-Z0-9._-]/g,
              '_'
            );
            const path = `${cleanCode}/${Date.now()}_${safeName}`;
            const { error: upErr } = await getSupabaseClient()
              .storage.from(ASSET_STORAGE_BUCKET)
              .upload(path, input.photo_blob, {
                contentType: input.photo_mime || 'image/webp',
                upsert: false,
              });
            if (upErr) {
              throw new Error(`Gagal upload foto aset: ${upErr.message}`);
            }
            photoPath = path;
            newlyUploadedPath = path;
            const { data: signed } = await getSupabaseClient()
              .storage.from(ASSET_STORAGE_BUCKET)
              .createSignedUrl(path, 60 * 60 * 6);
            photoUrl = signed?.signedUrl || '';
          } else {
            photoPath = `local/assets/${cleanCode}_${Date.now()}`;
            photoUrl = await blobToDataUrl(input.photo_blob);
          }
        } else if (input.preset_photo_token) {
          replacingOldPhoto = Boolean(oldPhotoPath);
          photoPath = '';
          photoUrl = input.preset_photo_token;
        }

        const recordPayload = {
          asset_code: cleanCode,
          name: input.name.trim(),
          serial_number: input.serial_number.trim(),
          category: input.category,
          division_location: input.division_location.trim(),
          condition: input.condition,
          purchase_date: input.purchase_date || null,
          warranty_until: input.warranty_until || null,
          notes: input.notes.trim(),
          photo_path: photoPath,
          photo_url: photoPath && useSupabaseAssets ? '' : photoUrl,
        };

        let saved: Asset;
        if (useSupabaseAssets) {
          const client = getSupabaseClient();
          if (existing) {
            const { data, error } = await client
              .from('assets')
              .update(recordPayload)
              .eq('id', existing.id)
              .select('*')
              .single();
            if (error) throw error;
            saved = { ...(data as Asset), photo_url: photoUrl };
          } else {
            const { data, error } = await client
              .from('assets')
              .insert({ ...recordPayload, created_by: currentUser?.id || null })
              .select('*')
              .single();
            if (error) throw error;
            saved = { ...(data as Asset), photo_url: photoUrl };
          }
        } else {
          saved = {
            id: existing?.id || genId('ast'),
            ...recordPayload,
            photo_url: photoUrl,
            created_by: existing?.created_by ?? currentUser?.id ?? null,
            created_at: existing?.created_at || nowIso,
            updated_at: nowIso,
          };
          await putLocalItem('assets', saved);
        }

        // Remove old photo from Storage after DB save succeeds
        let oldPhotoWarn = '';
        if (useSupabaseAssets && replacingOldPhoto && oldPhotoPath && oldPhotoPath !== photoPath) {
          const { error: rmOldErr } = await getSupabaseClient()
            .storage.from(ASSET_STORAGE_BUCKET)
            .remove([oldPhotoPath]);
          if (rmOldErr) oldPhotoWarn = rmOldErr.message;
        }

        setAssets((prev) => {
          const filtered = prev.filter((a) => a.id !== saved.id);
          return [saved, ...filtered];
        });

        if (existing) {
          if (existing.condition !== saved.condition) {
            await recordAssetHistoryInternal(
              saved.id,
              'Kondisi aset diperbarui',
              'condition',
              existing.condition,
              saved.condition
            );
          } else {
            await recordAssetHistoryInternal(saved.id, 'Data aset diperbarui', null, null, null);
          }
          if (oldPhotoWarn) {
            pushToast('error', `Aset diperbarui, namun foto lama gagal dihapus dari Storage: ${oldPhotoWarn}`);
          } else {
            pushToast('success', `Aset ${saved.asset_code} diperbarui.`);
          }
        } else {
          await recordAssetHistoryInternal(
            saved.id,
            'Aset didaftarkan',
            'condition',
            null,
            saved.condition
          );
          pushToast('success', `Aset ${saved.asset_code} berhasil ditambahkan.`);
        }
        return saved;
      } catch (err) {
        // Cleanup newly uploaded file if DB insert/update failed
        if (useSupabaseAssets && newlyUploadedPath) {
          await getSupabaseClient()
            .storage.from(ASSET_STORAGE_BUCKET)
            .remove([newlyUploadedPath])
            .catch(() => {});
        }
        pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan aset.');
        return null;
      }
    },
    [assets, assetsSchemaReady, connectionMode, currentUser?.id, pushToast, recordAssetHistoryInternal]
  );

  const changeAssetCondition = useCallback(
    async (asset: Asset, condition: AssetCondition): Promise<boolean> => {
      if (asset.condition === condition) return true;
      const useSupabaseAssets = connectionMode === 'supabase' && assetsSchemaReady;
      const updatedAt = new Date().toISOString();
      try {
        if (useSupabaseAssets && !isOnline) {
          const nextQueue = enqueueOfflineAction({
            type: 'CHANGE_ASSET_CONDITION',
            targetId: asset.id,
            payload: { condition, asset_code: asset.asset_code, name: asset.name },
            label: `${asset.asset_code}: kondisi -> ${condition}`,
          });
          setOfflineQueueCount(nextQueue.length);
          await putLocalItem('assets', { ...asset, condition, updated_at: updatedAt });
          setAssets((prev) =>
            prev.map((a) => (a.id === asset.id ? { ...a, condition, updated_at: updatedAt } : a))
          );
          pushToast('info', 'Offline: perubahan kondisi masuk antrean sinkronisasi.');
          return true;
        }

        if (useSupabaseAssets) {
          const { error } = await getSupabaseClient()
            .from('assets')
            .update({ condition, updated_at: updatedAt })
            .eq('id', asset.id);
          if (error) throw error;
        } else {
          await putLocalItem('assets', { ...asset, condition, updated_at: updatedAt });
        }
        setAssets((prev) =>
          prev.map((a) => (a.id === asset.id ? { ...a, condition, updated_at: updatedAt } : a))
        );
        await recordAssetHistoryInternal(
          asset.id,
          'Kondisi diubah cepat',
          'condition',
          asset.condition,
          condition
        );
        pushToast('success', `Kondisi ${asset.asset_code} diubah ke ${condition}.`);
        return true;
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Gagal mengubah kondisi aset.');
        return false;
      }
    },
    [assetsSchemaReady, connectionMode, isOnline, pushToast, recordAssetHistoryInternal]
  );

  const deleteAsset = useCallback(
    async (id: string): Promise<boolean> => {
      const target = assets.find((a) => a.id === id);
      const useSupabaseAssets = connectionMode === 'supabase' && assetsSchemaReady;
      try {
        let storageErrMsg = '';
        if (useSupabaseAssets) {
          const client = getSupabaseClient();
          let photoPath = target?.photo_path || '';
          if (!photoPath) {
            const { data: dbRow } = await client
              .from('assets')
              .select('photo_path')
              .eq('id', id)
              .maybeSingle();
            photoPath = (dbRow as { photo_path?: string } | null)?.photo_path || '';
          }
          if (photoPath && !photoPath.startsWith('local/') && !photoPath.startsWith('preset:')) {
            const { error: rmErr } = await client.storage
              .from(ASSET_STORAGE_BUCKET)
              .remove([photoPath]);
            if (rmErr) {
              storageErrMsg = rmErr.message;
            }
          }
          const { error } = await client.from('assets').delete().eq('id', id);
          if (error) throw error;
        } else {
          await deleteLocalItem('assets', id);
          for (const h of assetHistory.filter((x) => x.asset_id === id)) {
            await deleteLocalItem('asset_history', h.id);
          }
        }
        setAssets((prev) => prev.filter((a) => a.id !== id));
        setAssetHistory((prev) => prev.filter((h) => h.asset_id !== id));
        recordAdminAudit(
          'Hapus Aset',
          target?.asset_code || id,
          target ? `${target.name} (${target.division_location || '-'})` : ''
        );
        if (storageErrMsg) {
          pushToast(
            'error',
            `Aset dihapus, namun file foto di Storage gagal dihapus: ${storageErrMsg}`
          );
        } else {
          pushToast('success', 'Aset dan file foto terkait berhasil dihapus.');
        }
        return true;
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Gagal menghapus aset.');
        return false;
      }
    },
    [assetHistory, assets, assetsSchemaReady, connectionMode, pushToast, recordAdminAudit]
  );

  const findAssetByCode = useCallback(
    (rawCode: string): Asset | undefined => {
      const extracted = extractAssetCodeFromInput(rawCode);
      const code = extracted.trim().toUpperCase();
      if (!code) return undefined;
      return assets.find(
        (a) =>
          a.asset_code.toUpperCase() === code ||
          (a.serial_number && a.serial_number.toUpperCase() === code) ||
          a.id.toUpperCase() === code
      );
    },
    [assets]
  );

  const updateRoleInfo = useCallback(
    async (roleId: string, name: string, description: string): Promise<boolean> => {
      const target = roles.find((r) => r.id === roleId);
      if (!target) return false;
      const trimmedName = name.trim();
      if (!trimmedName) {
        pushToast('error', 'Nama role wajib diisi.');
        return false;
      }
      const next: RoleRecord = {
        ...target,
        name: trimmedName,
        description: description.trim(),
      };
      try {
        if (connectionMode === 'supabase') {
          const { error } = await getSupabaseClient()
            .from('roles')
            .update({ name: next.name, description: next.description })
            .eq('id', roleId);
          if (error) throw error;
        } else {
          await putLocalItem('roles', next);
        }
        setRoles((prev) => prev.map((r) => (r.id === roleId ? next : r)));
        pushToast('success', `Role "${next.name}" diperbarui.`);
        return true;
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Gagal memperbarui role.');
        return false;
      }
    },
    [connectionMode, pushToast, roles]
  );

  const saveCategory = useCallback(
    async (input: {
      id?: string;
      name: string;
      scope: CategoryScope;
      color: string;
      icon: string;
      is_active: boolean;
      sort_order: number;
    }): Promise<boolean> => {
      const cleanName = input.name.trim();
      if (!cleanName) {
        pushToast('error', 'Nama kategori wajib diisi.');
        return false;
      }
      const slug = cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const nowIso = new Date().toISOString();
      const useSupabase = connectionMode === 'supabase' && masterDataSchemaReady;
      try {
        if (input.id) {
          const existing = categories.find((c) => c.id === input.id);
          if (!existing) return false;
          const updated: MasterCategory = {
            ...existing,
            name: cleanName,
            slug: slug || existing.slug,
            scope: input.scope,
            color: input.color || '#2563EB',
            icon: input.icon || 'Tag',
            is_active: input.is_active,
            sort_order: input.sort_order,
            updated_at: nowIso,
          };
          if (useSupabase) {
            const { error } = await getSupabaseClient()
              .from('categories')
              .update({
                name: updated.name,
                slug: updated.slug,
                scope: updated.scope,
                color: updated.color,
                icon: updated.icon,
                is_active: updated.is_active,
                sort_order: updated.sort_order,
              })
              .eq('id', input.id);
            if (error) throw error;
          } else {
            await putLocalItem('categories', updated);
          }
          setCategories((prev) =>
            prev
              .map((c) => (c.id === input.id ? updated : c))
              .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
          );
          pushToast('success', `Kategori "${cleanName}" diperbarui.`);
          return true;
        }

        let created: MasterCategory = {
          id: genId('cat'),
          name: cleanName,
          slug: slug || `kat-${Date.now()}`,
          scope: input.scope,
          color: input.color || '#2563EB',
          icon: input.icon || 'Tag',
          is_active: input.is_active,
          sort_order: input.sort_order,
          created_at: nowIso,
          updated_at: nowIso,
        };
        if (useSupabase) {
          const { data, error } = await getSupabaseClient()
            .from('categories')
            .insert({
              name: created.name,
              slug: created.slug,
              scope: created.scope,
              color: created.color,
              icon: created.icon,
              is_active: created.is_active,
              sort_order: created.sort_order,
            })
            .select('*')
            .single();
          if (error) throw error;
          created = data as MasterCategory;
        } else {
          await putLocalItem('categories', created);
        }
        setCategories((prev) =>
          [...prev, created].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
        );
        pushToast('success', `Kategori "${cleanName}" ditambahkan.`);
        return true;
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan kategori.');
        return false;
      }
    },
    [categories, connectionMode, masterDataSchemaReady, pushToast]
  );

  const toggleCategoryActive = useCallback(
    async (cat: MasterCategory) => {
      await saveCategory({
        id: cat.id,
        name: cat.name,
        scope: cat.scope,
        color: cat.color,
        icon: cat.icon,
        is_active: !cat.is_active,
        sort_order: cat.sort_order,
      });
    },
    [saveCategory]
  );

  const deleteCategory = useCallback(
    async (id: string): Promise<boolean> => {
      const useSupabase = connectionMode === 'supabase' && masterDataSchemaReady;
      try {
        if (useSupabase) {
          const { error } = await getSupabaseClient().from('categories').delete().eq('id', id);
          if (error) throw error;
        } else {
          await deleteLocalItem('categories', id);
        }
        setCategories((prev) => prev.filter((c) => c.id !== id));
        pushToast('success', 'Kategori dihapus.');
        return true;
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Gagal menghapus kategori.');
        return false;
      }
    },
    [connectionMode, masterDataSchemaReady, pushToast]
  );

  const saveDivision = useCallback(
    async (input: {
      id?: string;
      name: string;
      code: string;
      description: string;
      is_active: boolean;
      sort_order: number;
    }): Promise<boolean> => {
      const cleanName = input.name.trim();
      if (!cleanName) {
        pushToast('error', 'Nama divisi / lokasi wajib diisi.');
        return false;
      }
      const nowIso = new Date().toISOString();
      const useSupabase = connectionMode === 'supabase' && masterDataSchemaReady;
      try {
        if (input.id) {
          const existing = divisions.find((d) => d.id === input.id);
          if (!existing) return false;
          const updated: MasterDivision = {
            ...existing,
            name: cleanName,
            code: input.code.trim().toUpperCase(),
            description: input.description.trim(),
            is_active: input.is_active,
            sort_order: input.sort_order,
            updated_at: nowIso,
          };
          if (useSupabase) {
            const { error } = await getSupabaseClient()
              .from('divisions')
              .update({
                name: updated.name,
                code: updated.code,
                description: updated.description,
                is_active: updated.is_active,
                sort_order: updated.sort_order,
              })
              .eq('id', input.id);
            if (error) throw error;
          } else {
            await putLocalItem('divisions', updated);
          }
          setDivisions((prev) =>
            prev
              .map((d) => (d.id === input.id ? updated : d))
              .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
          );
          pushToast('success', `Divisi "${cleanName}" diperbarui.`);
          return true;
        }

        let created: MasterDivision = {
          id: genId('div'),
          name: cleanName,
          code: input.code.trim().toUpperCase(),
          description: input.description.trim(),
          is_active: input.is_active,
          sort_order: input.sort_order,
          created_at: nowIso,
          updated_at: nowIso,
        };
        if (useSupabase) {
          const { data, error } = await getSupabaseClient()
            .from('divisions')
            .insert({
              name: created.name,
              code: created.code,
              description: created.description,
              is_active: created.is_active,
              sort_order: created.sort_order,
            })
            .select('*')
            .single();
          if (error) throw error;
          created = data as MasterDivision;
        } else {
          await putLocalItem('divisions', created);
        }
        setDivisions((prev) =>
          [...prev, created].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
        );
        pushToast('success', `Divisi "${cleanName}" ditambahkan.`);
        return true;
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Gagal menyimpan divisi.');
        return false;
      }
    },
    [connectionMode, divisions, masterDataSchemaReady, pushToast]
  );

  const toggleDivisionActive = useCallback(
    async (div: MasterDivision) => {
      await saveDivision({
        id: div.id,
        name: div.name,
        code: div.code,
        description: div.description,
        is_active: !div.is_active,
        sort_order: div.sort_order,
      });
    },
    [saveDivision]
  );

  const deleteDivision = useCallback(
    async (id: string): Promise<boolean> => {
      const useSupabase = connectionMode === 'supabase' && masterDataSchemaReady;
      try {
        if (useSupabase) {
          const { error } = await getSupabaseClient().from('divisions').delete().eq('id', id);
          if (error) throw error;
        } else {
          await deleteLocalItem('divisions', id);
        }
        setDivisions((prev) => prev.filter((d) => d.id !== id));
        pushToast('success', 'Divisi dihapus.');
        return true;
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : 'Gagal menghapus divisi.');
        return false;
      }
    },
    [connectionMode, masterDataSchemaReady, pushToast]
  );

  const ticketCategoryOptions = useMemo(() => {
    const active = categories
      .filter((c) => c.is_active && (c.scope === 'ticket' || c.scope === 'both'))
      .map((c) => c.name);
    return active.length > 0
      ? active
      : ['Hardware', 'Software', 'Jaringan', 'Printer', 'Akun/Akses', 'Lainnya'];
  }, [categories]);

  const assetCategoryOptions = useMemo(() => {
    const active = categories
      .filter((c) => c.is_active && (c.scope === 'asset' || c.scope === 'both'))
      .map((c) => c.name);
    return active.length > 0
      ? active
      : ['Printer', 'PC', 'Laptop', 'Jaringan', 'Monitor', 'Server', 'Lainnya'];
  }, [categories]);

  const divisionOptions = useMemo(() => {
    const active = divisions.filter((d) => d.is_active).map((d) => d.name);
    return active.length > 0
      ? active
      : ['Finance', 'Kasir', 'Akunting', 'Gudang', 'HRD', 'Operasional', 'Sales & Marketing', 'IT Operations'];
  }, [divisions]);

  const buildBackupPayload = useCallback((): BackupPayload => {
    return {
      app: 'IT Ops Log',
      version: 1,
      exported_at: new Date().toISOString(),
      roles,
      role_permissions: permissions,
      profiles,
      categories,
      divisions,
      assets,
      asset_history: assetHistory,
      tickets,
      ticket_history: history,
      ticket_attachments: attachments,
    };
  }, [assetHistory, assets, attachments, categories, divisions, history, permissions, profiles, roles, tickets]);

  const importBackupPayload = useCallback(
    async (payload: BackupPayload) => {
      await restoreLocalBackup(payload);
      await loadDemoData();
      pushToast('success', `Restore berhasil (${payload.tickets.length} tiket dimuat ke IndexedDB lokal).`);
    },
    [loadDemoData, pushToast]
  );

  const value: AppContextValue = {
    connectionMode,
    connectionDetail,
    supabaseSchemaReady,
    assetsSchemaReady,
    masterDataSchemaReady,
    realtimeStatus,
    offlineQueueCount,
    syncOfflineQueue,
    isOnline,
    isInitializing,
    currentUser,
    effectiveRole,
    simulatedRoleId,
    setSimulatedRoleId,
    loginWithSupabase,
    registerWithSupabase,
    enterDemoMode,
    logout,
    retryConnection,
    roles,
    permissions,
    profiles,
    categories,
    divisions,
    ticketCategoryOptions,
    assetCategoryOptions,
    divisionOptions,
    assets,
    assetHistory,
    tickets: ticketsWithAttachments,
    history,
    attachments,
    loadingData,
    isRefreshing,
    activeTab,
    setActiveTab,
    routeAssetCode,
    openAssetRoute,
    clearAssetRoute,
    appName,
    updateAppName,
    theme,
    toggleTheme,
    reducedMotion,
    setReducedMotion,
    toggleReducedMotion,
    can,
    createTicket,
    updateTicket,
    advanceTicketStatus,
    deleteTicket,
    addAttachmentsToTicket,
    deleteAttachment,
    saveAsset,
    changeAssetCondition,
    deleteAsset,
    findAssetByCode,
    saveUserProfile,
    updateSelfProfile,
    adminCreateUser,
    toggleUserActive,
    deleteUserProfile,
    resetUserPasswordToDefault,
    passwordRecoveryActive,
    passwordChangeForced,
    completePasswordRecovery,
    dismissPasswordRecovery,
    createCustomRole,
    updateRoleInfo,
    saveCategory,
    toggleCategoryActive,
    deleteCategory,
    saveDivision,
    toggleDivisionActive,
    deleteDivision,
    updateRolePermission,
    adminAuditLogs,
    clearAdminAuditLogs,
    buildBackupPayload,
    importBackupPayload,
    toasts,
    pushToast,
    dismissToast,
    refreshData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus digunakan di dalam AppProvider.');
  return ctx;
}
