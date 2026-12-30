import React, { useEffect, useState } from 'react';
import { Pencil, Plus, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { APP_MODULES } from '../types';

const PERM_COLUMNS = [
  { key: 'can_view' as const, label: 'View' },
  { key: 'can_create' as const, label: 'Create' },
  { key: 'can_edit' as const, label: 'Edit' },
  { key: 'can_delete' as const, label: 'Delete' },
  { key: 'can_export' as const, label: 'Export' },
];

export const RolesView: React.FC = () => {
  const { roles, permissions, can, createCustomRole, updateRoleInfo, updateRolePermission } = useApp();

  const [selectedRoleId, setSelectedRoleId] = useState<string>(roles[0]?.id || '');
  const [showAdd, setShowAdd] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);

  const canEdit = can('roles', 'edit');
  const canCreate = can('roles', 'create');

  useEffect(() => {
    if (!showAdd) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !creating) setShowAdd(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [creating, showAdd]);

  const activeRole = roles.find((r) => r.id === selectedRoleId) || roles[0];

  const openAddRole = () => {
    setEditingRoleId(null);
    setNewName('');
    setNewDesc('');
    setShowAdd(true);
  };

  const openEditRole = (role: { id: string; name: string; description: string }) => {
    setEditingRoleId(role.id);
    setNewName(role.name);
    setNewDesc(role.description || '');
    setShowAdd(true);
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const ok = editingRoleId
        ? await updateRoleInfo(editingRoleId, newName, newDesc)
        : await createCustomRole(newName, newDesc);
      if (ok) {
        setNewName('');
        setNewDesc('');
        setEditingRoleId(null);
        setShowAdd(false);
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Hak Akses / Role (RBAC)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Atur izin view, create, edit, delete, dan export per modul. Menu navigasi langsung menyesuaikan secara dinamis.
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openAddRole}
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Tambah Role</span>
          </button>
        )}
      </div>

      {/* Role Selector Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {roles.map((role) => {
          const isSelected = activeRole?.id === role.id;
          return (
            <button
              key={role.id}
              type="button"
              onClick={() => setSelectedRoleId(role.id)}
              className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                isSelected
                  ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {role.name}
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                {role.description || 'Role kustom'}
              </p>
            </button>
          );
        })}
      </div>

      {/* Permission Matrix */}
      {activeRole && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Matriks Izin — {activeRole.name}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Perubahan langsung aktif pada menu navigasi dan tombol aksi.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => openEditRole(activeRole)}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Nama Role</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-5">Modul Aplikasi</th>
                  {PERM_COLUMNS.map((col) => (
                    <th key={col.key} className="py-3 px-3 text-center whitespace-nowrap">
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {APP_MODULES.map((mod) => {
                  const perm = permissions.find(
                    (p) => p.role_id === activeRole.id && p.module === mod.key
                  );
                  return (
                    <tr key={mod.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-5">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 text-xs sm:text-sm">
                          {mod.label}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {mod.description}
                        </div>
                      </td>
                      {PERM_COLUMNS.map((col) => {
                        const checked = perm ? perm[col.key] : false;
                        return (
                          <td key={col.key} className="py-3 px-3 text-center">
                            <input
                              type="checkbox"
                              aria-label={`${mod.label} ${col.label}`}
                              checked={checked}
                              disabled={!canEdit}
                              onChange={(e) =>
                                void updateRolePermission(
                                  activeRole.id,
                                  mod.key,
                                  col.key,
                                  e.target.checked
                                )
                              }
                              className="w-4 h-4 rounded accent-blue-600 cursor-pointer disabled:opacity-50"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Custom Role Modal */}
      {showAdd && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div
            className="itops-modal-enter w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {editingRoleId ? 'Edit Nama & Deskripsi Role' : 'Buat Role Kustom'}
              </h3>
              <button
                type="button"
                disabled={creating}
                onClick={() => setShowAdd(false)}
                aria-label="Tutup modal role"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveRole} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Role *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Contoh: Magang IT / Auditor"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Deskripsi Singkat
                </label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Ringkasan tanggung jawab dan batasan akses role ini..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div className="flex flex-wrap justify-start gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => setShowAdd(false)}
                  className="min-h-[40px] px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-[40px] px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {creating ? 'Membuat...' : 'Simpan Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
