import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  DEFAULT_RESET_PASSWORD_LABEL,
  deriveUsernameFromProfile,
  normalizeUsername,
  usernameToSyntheticEmail,
  validateUsername,
} from '../lib/authHelpers';
import { formatDateTimeID } from '../lib/exportUtils';
import type { UserProfile } from '../types';
import { UsersSkeleton } from './MotionPrimitives';

const LAST_RESET_KEY = 'it-ops-log-pw-reset-timestamps';
const RESET_COOLDOWN_SEC = 5;

function readResetTimestamps(): Record<string, string> {
  try {
    const raw = localStorage.getItem(LAST_RESET_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

type ConfirmActionState = {
  mode: 'deactivate' | 'activate' | 'delete';
  user: UserProfile;
} | null;

export const UsersView: React.FC = () => {
  const {
    profiles,
    roles,
    divisions,
    currentUser,
    effectiveRole,
    connectionMode,
    loadingData,
    can,
    setActiveTab,
    saveUserProfile,
    adminCreateUser,
    toggleUserActive,
    deleteUserProfile,
    resetUserPasswordToDefault,
  } = useApp();

  // Search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Add / Edit User Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [division, setDivision] = useState('');
  const [phone, setPhone] = useState('');
  const [roleId, setRoleId] = useState(roles[1]?.id || roles[0]?.id || '');
  const [isActive, setIsActive] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  // Reset Password Modal state (direct reset to default 123456 via Edge Function)
  const [resetTarget, setResetTarget] = useState<UserProfile | null>(null);
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const resettingRef = useRef(false);
  const [resetCooldown, setResetCooldown] = useState(0);
  const [resetFeedback, setResetFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [lastResetMap, setLastResetMap] = useState<Record<string, string>>(() =>
    readResetTimestamps()
  );

  // Deactivate / Activate / Delete Confirmation Modal state
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState>(null);
  const [actionSubmitting, setActionSubmitting] = useState(false);
  const actionRef = useRef(false);
  const [actionFeedback, setActionFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const sendingReset = resettingUserId !== null;

  // Cooldown countdown after successful password reset
  useEffect(() => {
    if (resetCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setResetCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [resetCooldown]);

  const activeDivisions = useMemo(
    () =>
      divisions
        .filter((d) => d.is_active)
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    [divisions]
  );

  const canCreate = can('users', 'create');
  const canEdit = can('users', 'edit');
  const canDelete = can('users', 'delete');
  const isAdminIT = effectiveRole?.slug === 'admin_it' || canEdit;

  const summary = useMemo(() => {
    const total = profiles.length;
    const active = profiles.filter((p) => p.is_active).length;
    const inactive = total - active;
    const mustChange = profiles.filter((p) => Boolean(p.must_change_password)).length;
    return { total, active, inactive, mustChange };
  }, [profiles]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((u) => {
      if (roleFilter !== 'all' && u.role_id !== roleFilter) return false;
      if (statusFilter === 'active' && !u.is_active) return false;
      if (statusFilter === 'inactive' && u.is_active) return false;
      if (!q) return true;
      const uname = deriveUsernameFromProfile(u);
      const roleName = (roles.find((r) => r.id === u.role_id)?.name || u.role_name || '').toLowerCase();
      return (
        u.full_name.toLowerCase().includes(q) ||
        uname.includes(q) ||
        (u.division || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        roleName.includes(q)
      );
    });
  }, [profiles, roleFilter, roles, searchQuery, statusFilter]);

  // Live duplicate username check while adding new user
  const normalizedUsername = normalizeUsername(username);
  const duplicateUsernameProfile = useMemo(() => {
    if (editing || !normalizedUsername) return null;
    return profiles.find((p) => deriveUsernameFromProfile(p) === normalizedUsername) || null;
  }, [editing, normalizedUsername, profiles]);

  // Lock Escape while saving in Add/Edit User Modal (never close on backdrop click)
  useEffect(() => {
    if (!modalOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) setModalOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [modalOpen, isSubmitting]);

  // Lock Escape while resetting password (never close on backdrop click)
  useEffect(() => {
    if (!resetTarget) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sendingReset) {
        setResetTarget(null);
        setResetFeedback(null);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [resetTarget, sendingReset]);

  // Lock Escape while confirming deactivate/activate/delete (never close on backdrop click)
  useEffect(() => {
    if (!confirmAction) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !actionSubmitting) {
        setConfirmAction(null);
        setActionFeedback(null);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [confirmAction, actionSubmitting]);

  const openCreate = () => {
    setEditing(null);
    setUsername('');
    setPassword('');
    setShowPassword(false);
    setFullName('');
    setDivision(activeDivisions[0]?.name || '');
    setPhone('');
    setRoleId(roles.find((r) => r.slug === 'technician')?.id || roles[0]?.id || '');
    setIsActive(true);
    setFeedback(null);
    setModalOpen(true);
  };

  const openEdit = (u: UserProfile) => {
    setEditing(u);
    setUsername(deriveUsernameFromProfile(u));
    setPassword('');
    setFullName(u.full_name);
    setDivision(u.division || activeDivisions[0]?.name || '');
    setPhone(u.phone || '');
    setRoleId(u.role_id);
    setIsActive(u.is_active);
    setFeedback(null);
    setModalOpen(true);
  };

  const openResetModal = (u: UserProfile) => {
    if (sendingReset) return;
    setResetTarget(u);
    setResetFeedback(null);
  };

  const openConfirmAction = (mode: 'deactivate' | 'activate' | 'delete', user: UserProfile) => {
    if (actionSubmitting) return;
    setConfirmAction({ mode, user });
    setActionFeedback(null);
  };

  const handleConfirmReset = async () => {
    if (!resetTarget || resettingRef.current || resetCooldown > 0) return;
    resettingRef.current = true;
    setResettingUserId(resetTarget.id);
    setResetFeedback(null);
    try {
      const res = await resetUserPasswordToDefault(resetTarget);
      if (res.ok) {
        const resetAt = res.resetAt || new Date().toISOString();
        setLastResetMap((prev) => {
          const next = { ...prev, [resetTarget.id]: resetAt };
          try {
            localStorage.setItem(LAST_RESET_KEY, JSON.stringify(next));
          } catch {
            // ignore storage errors
          }
          return next;
        });
        setResetFeedback({ type: 'ok', text: res.message });
        setResetCooldown(RESET_COOLDOWN_SEC);
      } else {
        setResetFeedback({ type: 'err', text: res.message });
      }
    } finally {
      resettingRef.current = false;
      setResettingUserId(null);
    }
  };

  const handleConfirmUserAction = async () => {
    if (!confirmAction || actionRef.current) return;
    actionRef.current = true;
    setActionSubmitting(true);
    setActionFeedback(null);
    try {
      if (confirmAction.mode === 'delete') {
        const res = await deleteUserProfile(confirmAction.user);
        if (res.ok) {
          setConfirmAction(null);
        } else {
          setActionFeedback({ type: 'err', text: res.message });
        }
      } else {
        const res = await toggleUserActive(confirmAction.user);
        if (res.ok) {
          setConfirmAction(null);
        } else {
          setActionFeedback({ type: 'err', text: res.message });
        }
      }
    } finally {
      actionRef.current = false;
      setActionSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setFeedback(null);

    if (!editing) {
      const check = validateUsername(username);
      if (!check.valid) {
        setFeedback({ type: 'err', text: check.error || 'Format username tidak valid.' });
        return;
      }
      if (duplicateUsernameProfile) {
        setFeedback({
          type: 'err',
          text: 'Username tersebut sudah digunakan. Silakan pilih username lain.',
        });
        return;
      }
      if (connectionMode === 'supabase' && password.length < 6) {
        setFeedback({ type: 'err', text: 'Kata sandi awal minimal 6 karakter.' });
        return;
      }
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      if (editing) {
        const res = await saveUserProfile({
          id: editing.id,
          email: editing.email,
          username: deriveUsernameFromProfile(editing),
          full_name: fullName,
          division,
          phone,
          role_id: roleId,
          is_active: isActive,
        });
        if (res.ok) setModalOpen(false);
        else setFeedback({ type: 'err', text: res.message });
      } else {
        const res = await adminCreateUser({
          username: normalizedUsername,
          password,
          full_name: fullName,
          division,
          phone,
          role_id: roleId,
        });
        if (res.ok) {
          setFeedback({ type: 'ok', text: res.message });
          if (connectionMode !== 'supabase') {
            setModalOpen(false);
          } else {
            setUsername('');
            setPassword('');
            setFullName('');
            setPhone('');
            setDivision(activeDivisions[0]?.name || '');
          }
        } else {
          setFeedback({ type: 'err', text: res.message });
        }
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Preserve editing user's historical/inactive division inside dropdown if not currently active
  const editingDivisionMissing =
    Boolean(editing?.division?.trim()) &&
    !activeDivisions.some((d) => d.name.toLowerCase() === (editing?.division || '').trim().toLowerCase());

  const getLastResetText = (u: UserProfile): string | null => {
    const iso = lastResetMap[u.id];
    return iso ? formatDateTimeID(iso) : null;
  };

  const resetTargetUsername = resetTarget ? deriveUsernameFromProfile(resetTarget) : '';
  const resetTargetLastSent = resetTarget ? getLastResetText(resetTarget) : null;
  const confirmTargetUsername = confirmAction ? deriveUsernameFromProfile(confirmAction.user) : '';

  const hasFilters = Boolean(searchQuery.trim()) || roleFilter !== 'all' || statusFilter !== 'all';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Manajemen User
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Kelola akun berbasis Username (<code className="font-mono">@ops.local</code>), divisi, role, aktivasi, hapus, dan reset kata sandi ke default <code className="font-mono">{DEFAULT_RESET_PASSWORD_LABEL}</code>.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-all cursor-pointer"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>Tambah Akun Baru</span>
          </button>
        )}
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Akun</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {summary.total}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Aktif</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {summary.active}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Nonaktif</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-red-700 dark:text-red-400">
            {summary.inactive}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Wajib Ganti Sandi</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
            {summary.mustChange}
          </div>
        </div>
      </div>

      {/* Info Edge Function */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-4 py-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
        <strong className="text-slate-800 dark:text-slate-200">Catatan Server Edge Function:</strong>{' '}
        Pembuatan akun baru memakai{' '}
        <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800">
          clever-endpoint
        </code>{' '}
        dan reset password default memakai{' '}
        <code className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800">
          clever-action
        </code>{' '}
        dengan header <code className="font-mono text-[11px]">Authorization: Bearer</code> &amp;{' '}
        <code className="font-mono text-[11px]">apikey</code> (tanpa <code className="font-mono text-[11px]">service_role</code> di frontend).
      </div>

      {/* Empty Master Divisions hint */}
      {activeDivisions.length === 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Daftar <strong>Master Divisi</strong> aktif masih kosong. Tambahkan divisi terlebih dahulu agar dropdown Divisi pada form user terisi otomatis.
            </span>
          </div>
          {can('master_data', 'view') && (
            <button
              type="button"
              onClick={() => setActiveTab('master_data')}
              className="min-h-[34px] px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Buka Master Divisi
            </button>
          )}
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, username, divisi, atau no. HP..."
            className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          aria-label="Filter berdasarkan role"
          className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm"
        >
          <option value="all">Semua Role</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
          aria-label="Filter berdasarkan status akun"
          className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm"
        >
          <option value="all">Semua Status</option>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
        </select>
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setRoleFilter('all');
              setStatusFilter('all');
            }}
            className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            Reset Filter
          </button>
        )}
      </div>

      {/* Users Table */}
      {loadingData && profiles.length === 0 ? (
        <UsersSkeleton />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Nama &amp; Username</th>
                  <th className="py-3 px-4 whitespace-nowrap">Divisi</th>
                  <th className="py-3 px-4 whitespace-nowrap">No. HP / WA</th>
                  <th className="py-3 px-4 whitespace-nowrap">Role / Hak Akses</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  {(canEdit || canDelete || isAdminIT) && (
                    <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filteredProfiles.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400"
                    >
                      {hasFilters
                        ? 'Tidak ada akun yang sesuai dengan filter pencarian.'
                        : 'Belum ada data pengguna di tabel profiles.'}
                    </td>
                  </tr>
                ) : (
                  filteredProfiles.map((u) => {
                    const uname = deriveUsernameFromProfile(u);
                    const roleName =
                      roles.find((r) => r.id === u.role_id)?.name || u.role_name || '-';
                    const isSelf = u.id === currentUser?.id;
                    const lastReset = getLastResetText(u);
                    const isRowResetting = resettingUserId === u.id;
                    return (
                      <tr
                        key={u.id}
                        className="itops-interactive-row hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-3 px-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {u.full_name}
                            </span>
                            {isSelf && (
                              <span className="text-[11px] font-normal text-blue-700 dark:text-blue-400">
                                (Anda)
                              </span>
                            )}
                            {u.must_change_password && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                                Wajib ganti sandi
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono text-slate-600 dark:text-slate-400">
                            @{uname}
                          </div>
                          {lastReset && (
                            <div className="mt-0.5 text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                              Reset terakhir: {lastReset}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {u.division || '-'}
                        </td>
                        <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {u.phone || '-'}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {roleName}
                        </td>
                        <td
                          className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${
                            u.is_active
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {u.is_active ? 'Aktif' : 'Nonaktif'}
                        </td>
                        {(canEdit || canDelete || isAdminIT) && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {canEdit && (
                                <button
                                  type="button"
                                  disabled={isRowResetting || actionSubmitting}
                                  onClick={() => openEdit(u)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-400 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>
                              )}
                              {isAdminIT && (
                                <button
                                  type="button"
                                  disabled={sendingReset || actionSubmitting}
                                  onClick={() => openResetModal(u)}
                                  title={`Reset kata sandi @${uname} menjadi default ${DEFAULT_RESET_PASSWORD_LABEL}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-xs font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                                >
                                  {isRowResetting ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <KeyRound className="w-3.5 h-3.5" />
                                  )}
                                  <span>{isRowResetting ? 'Memproses...' : 'Reset'}</span>
                                </button>
                              )}
                              {canEdit && !isSelf && (
                                <button
                                  type="button"
                                  disabled={sendingReset || actionSubmitting}
                                  onClick={() =>
                                    openConfirmAction(u.is_active ? 'deactivate' : 'activate', u)
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                                >
                                  {u.is_active ? (
                                    <>
                                      <UserX className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                                      <span>Nonaktifkan</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                      <span>Aktifkan</span>
                                    </>
                                  )}
                                </button>
                              )}
                              {canDelete && !isSelf && (
                                <button
                                  type="button"
                                  disabled={sendingReset || actionSubmitting}
                                  onClick={() => openConfirmAction('delete', u)}
                                  title={`Hapus profil @${uname}`}
                                  aria-label={`Hapus profil @${uname}`}
                                  className="inline-flex items-center justify-center p-1.5 rounded-md border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit User Modal (never closes on backdrop click) */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Edit Profil User' : 'Tambah Akun Baru'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="itops-modal-enter w-full max-w-md max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {editing ? 'Edit Profil User' : 'Tambah Akun Baru'}
              </h3>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal user"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="overflow-y-auto p-5 pb-[calc(env(safe-area-inset-bottom)+6rem)] sm:pb-6 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  required
                  disabled={isSubmitting}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Username *
                </label>
                <input
                  type="text"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={Boolean(editing) || isSubmitting}
                  value={username}
                  onChange={(e) =>
                    setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''))
                  }
                  placeholder="contoh: budi.santoso"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60 text-sm font-mono"
                />
                {!editing && duplicateUsernameProfile ? (
                  <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                    Username tersebut sudah digunakan. Silakan pilih username lain.
                  </p>
                ) : !editing ? (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    3–32 karakter (huruf kecil, angka, titik, underscore). Email internal:{' '}
                    <code className="font-mono text-slate-700 dark:text-slate-300">
                      {normalizedUsername ? usernameToSyntheticEmail(normalizedUsername) : '<username>@ops.local'}
                    </code>
                  </p>
                ) : null}
              </div>

              {!editing && connectionMode === 'supabase' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kata Sandi Awal *
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      disabled={isSubmitting}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="w-full min-h-[40px] pl-3 pr-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm disabled:opacity-60"
                    />
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-40 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Divisi (Master Divisi)
                    </label>
                    {activeDivisions.length === 0 && can('master_data', 'view') && (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => {
                          setModalOpen(false);
                          setActiveTab('master_data');
                        }}
                        className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        + Kelola
                      </button>
                    )}
                  </div>
                  <select
                    disabled={isSubmitting}
                    value={division}
                    onChange={(e) => setDivision(e.target.value)}
                    aria-label="Pilih divisi dari Master Divisi"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm disabled:opacity-60"
                  >
                    <option value="">
                      {activeDivisions.length > 0
                        ? '— Pilih Divisi —'
                        : '— Belum ada divisi aktif —'}
                    </option>
                    {editingDivisionMissing && editing?.division && (
                      <option value={editing.division}>
                        {editing.division} (Lama / Nonaktif)
                      </option>
                    )}
                    {activeDivisions.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    No. HP / WA
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitting}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm disabled:opacity-60"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Role / Hak Akses *
                </label>
                <select
                  required
                  disabled={isSubmitting}
                  value={roleId}
                  onChange={(e) => setRoleId(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm disabled:opacity-60"
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              {editing && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    disabled={isSubmitting || editing.id === currentUser?.id}
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 rounded accent-blue-600 disabled:opacity-50"
                  />
                  <span>
                    Akun Aktif
                    {editing.id === currentUser?.id ? ' (akun Anda sendiri tidak bisa dinonaktifkan)' : ''}
                  </span>
                </label>
              )}

              {feedback && (
                <div
                  role={feedback.type === 'err' ? 'alert' : 'status'}
                  className={`rounded-lg border p-3 text-xs leading-relaxed ${
                    feedback.type === 'ok'
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                      : 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              <div className="flex flex-wrap justify-start gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setModalOpen(false)}
                  className="min-h-[40px] px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || Boolean(!editing && duplicateUsernameProfile)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
                >
                  {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {isSubmitting ? 'Memproses...' : editing ? 'Simpan Perubahan' : 'Buat Akun'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Direct Reset Password Confirmation Modal (never closes on backdrop click) */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Reset Password"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
        >
          <div className="itops-modal-enter w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Reset Password ke Default</span>
              </div>
              <button
                type="button"
                disabled={sendingReset}
                onClick={() => {
                  setResetTarget(null);
                  setResetFeedback(null);
                }}
                aria-label="Tutup konfirmasi reset password"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                Reset kata sandi akun{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {resetTargetUsername}
                </strong>{' '}
                menjadi default{' '}
                <code className="font-mono font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300">
                  {DEFAULT_RESET_PASSWORD_LABEL}
                </code>
                ?
              </p>

              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-1">
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {resetTarget.full_name}
                </div>
                <div className="text-xs font-mono text-blue-700 dark:text-blue-400">
                  @{resetTargetUsername}
                </div>
                {resetTargetLastSent && (
                  <div className="pt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Reset terakhir: {resetTargetLastSent}
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Tidak ada email yang dikirim. Akun akan otomatis ditandai{' '}
                <strong>wajib ganti kata sandi</strong> (<code className="font-mono">must_change_password = true</code>) saat pengguna login berikutnya.
              </p>

              {resetFeedback && (
                <div
                  role={resetFeedback.type === 'err' ? 'alert' : 'status'}
                  className={`rounded-lg border p-3 text-xs leading-relaxed ${
                    resetFeedback.type === 'ok'
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                      : 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200'
                  }`}
                >
                  {resetFeedback.text}
                </div>
              )}

              <div className="flex flex-wrap justify-start gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={sendingReset}
                  onClick={() => {
                    setResetTarget(null);
                    setResetFeedback(null);
                  }}
                  className="min-h-[40px] px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={sendingReset || resetCooldown > 0}
                  onClick={() => void handleConfirmReset()}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
                >
                  {sendingReset ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {sendingReset
                      ? 'Memproses...'
                      : resetCooldown > 0
                      ? `Tunggu ${resetCooldown} dtk`
                      : `Reset ke ${DEFAULT_RESET_PASSWORD_LABEL}`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Deactivate / Activate / Delete Confirmation Modal (never closes on backdrop click) */}
      {confirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Aksi Akun"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
        >
          <div className="itops-modal-enter w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                {confirmAction.mode === 'delete' ? (
                  <Trash2 className="w-4 h-4 text-red-600 dark:text-red-400" />
                ) : confirmAction.mode === 'deactivate' ? (
                  <UserX className="w-4 h-4 text-red-600 dark:text-red-400" />
                ) : (
                  <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                )}
                <span>
                  {confirmAction.mode === 'delete'
                    ? 'Hapus Profil User'
                    : confirmAction.mode === 'deactivate'
                    ? 'Nonaktifkan Akun'
                    : 'Aktifkan Kembali Akun'}
                </span>
              </div>
              <button
                type="button"
                disabled={actionSubmitting}
                onClick={() => {
                  setConfirmAction(null);
                  setActionFeedback(null);
                }}
                aria-label="Tutup konfirmasi aksi user"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {confirmAction.mode === 'delete' ? (
                  <>
                    Yakin ingin menghapus profil akun{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      @{confirmTargetUsername}
                    </strong>{' '}
                    dari tabel <code className="font-mono">profiles</code>?
                  </>
                ) : confirmAction.mode === 'deactivate' ? (
                  <>
                    Nonaktifkan sementara (suspend) akun{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      @{confirmTargetUsername}
                    </strong>
                    ? Pengguna tidak akan bisa login sampai diaktifkan kembali.
                  </>
                ) : (
                  <>
                    Aktifkan kembali akun{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      @{confirmTargetUsername}
                    </strong>{' '}
                    agar pengguna dapat login ke IT Ops Log?
                  </>
                )}
              </p>

              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-0.5">
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {confirmAction.user.full_name}
                </div>
                <div className="text-xs font-mono text-slate-600 dark:text-slate-400">
                  @{confirmTargetUsername} · {confirmAction.user.division || '-'}
                </div>
              </div>

              {confirmAction.mode === 'delete' && (
                <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg p-2.5 leading-relaxed">
                  <strong>Saran:</strong> Gunakan <strong>Nonaktifkan</strong> bila pengguna masih tercatat pada histori tiket/aset agar jejak audit tetap utuh. Menghapus profil tidak menghapus akun di Supabase Auth bila masih diperlukan.
                </p>
              )}

              {actionFeedback && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-900 dark:text-red-200 leading-relaxed"
                >
                  {actionFeedback.text}
                </div>
              )}

              <div className="flex flex-wrap justify-start gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={actionSubmitting}
                  onClick={() => {
                    setConfirmAction(null);
                    setActionFeedback(null);
                  }}
                  className="min-h-[40px] px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={actionSubmitting}
                  onClick={() => void handleConfirmUserAction()}
                  className={`min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-lg text-white text-xs font-semibold disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer ${
                    confirmAction.mode === 'activate'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {actionSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {actionSubmitting
                      ? 'Memproses...'
                      : confirmAction.mode === 'delete'
                      ? 'Ya, Hapus Profil'
                      : confirmAction.mode === 'deactivate'
                      ? 'Ya, Nonaktifkan'
                      : 'Ya, Aktifkan'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
