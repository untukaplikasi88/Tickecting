import React, { useEffect, useState } from 'react';
import {
  Building2,
  Database,
  Pencil,
  Plus,
  Power,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { CategoryScope, MasterCategory, MasterDivision } from '../types';

const SCOPE_LABELS: Record<CategoryScope, string> = {
  ticket: 'Tiket saja',
  asset: 'Aset saja',
  both: 'Tiket & Aset',
};

const COLOR_PRESETS = [
  '#2563EB',
  '#4F46E5',
  '#0891B2',
  '#059669',
  '#7C3AED',
  '#D97706',
  '#DC2626',
  '#334155',
];

const ICON_OPTIONS = ['Tag', 'Printer', 'Monitor', 'Laptop', 'Wifi', 'Server', 'Cpu', 'AppWindow', 'KeyRound', 'Tv', 'HardDrive'];

export const MasterDataView: React.FC = () => {
  const {
    categories,
    divisions,
    connectionMode,
    masterDataSchemaReady,
    can,
    saveCategory,
    toggleCategoryActive,
    deleteCategory,
    saveDivision,
    toggleDivisionActive,
    deleteDivision,
    setActiveTab,
  } = useApp();

  const [tab, setTab] = useState<'categories' | 'divisions'>('categories');

  // Category modal state
  const [catOpen, setCatOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<MasterCategory | null>(null);
  const [catName, setCatName] = useState('');
  const [catScope, setCatScope] = useState<CategoryScope>('both');
  const [catColor, setCatColor] = useState('#2563EB');
  const [catIcon, setCatIcon] = useState('Tag');
  const [catOrder, setCatOrder] = useState(1);
  const [catActive, setCatActive] = useState(true);
  const [savingCat, setSavingCat] = useState(false);
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);

  // Division modal state
  const [divOpen, setDivOpen] = useState(false);
  const [editingDiv, setEditingDiv] = useState<MasterDivision | null>(null);
  const [divName, setDivName] = useState('');
  const [divCode, setDivCode] = useState('');
  const [divDesc, setDivDesc] = useState('');
  const [divOrder, setDivOrder] = useState(1);
  const [divActive, setDivActive] = useState(true);
  const [savingDiv, setSavingDiv] = useState(false);
  const [confirmDeleteDivId, setConfirmDeleteDivId] = useState<string | null>(null);

  const canCreate = can('master_data', 'create');
  const canEdit = can('master_data', 'edit');
  const canDelete = can('master_data', 'delete');

  useEffect(() => {
    if (!catOpen && !divOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (catOpen && !savingCat) setCatOpen(false);
      else if (divOpen && !savingDiv) setDivOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [catOpen, divOpen, savingCat, savingDiv]);

  const openAddCategory = () => {
    setEditingCat(null);
    setCatName('');
    setCatScope('both');
    setCatColor('#2563EB');
    setCatIcon('Tag');
    setCatOrder(categories.length + 1);
    setCatActive(true);
    setCatOpen(true);
  };

  const openEditCategory = (cat: MasterCategory) => {
    setEditingCat(cat);
    setCatName(cat.name);
    setCatScope(cat.scope);
    setCatColor(cat.color || '#2563EB');
    setCatIcon(cat.icon || 'Tag');
    setCatOrder(cat.sort_order);
    setCatActive(cat.is_active);
    setCatOpen(true);
  };

  const handleSubmitCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCat(true);
    try {
      const ok = await saveCategory({
        id: editingCat?.id,
        name: catName,
        scope: catScope,
        color: catColor,
        icon: catIcon,
        is_active: catActive,
        sort_order: Number(catOrder) || 0,
      });
      if (ok) setCatOpen(false);
    } finally {
      setSavingCat(false);
    }
  };

  const openAddDivision = () => {
    setEditingDiv(null);
    setDivName('');
    setDivCode('');
    setDivDesc('');
    setDivOrder(divisions.length + 1);
    setDivActive(true);
    setDivOpen(true);
  };

  const openEditDivision = (div: MasterDivision) => {
    setEditingDiv(div);
    setDivName(div.name);
    setDivCode(div.code);
    setDivDesc(div.description);
    setDivOrder(div.sort_order);
    setDivActive(div.is_active);
    setDivOpen(true);
  };

  const handleSubmitDivision = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDiv(true);
    try {
      const ok = await saveDivision({
        id: editingDiv?.id,
        name: divName,
        code: divCode,
        description: divDesc,
        is_active: divActive,
        sort_order: Number(divOrder) || 0,
      });
      if (ok) setDivOpen(false);
    } finally {
      setSavingDiv(false);
    }
  };

  return (
    <div className="space-y-5">
      {connectionMode === 'supabase' && !masterDataSchemaReady && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-start gap-2.5">
            <Database className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                Tabel Master Kategori &amp; Divisi belum terpasang di Supabase
              </div>
              <p className="mt-0.5 text-amber-800/90 dark:text-amber-200/90">
                Data sementara disimpan lokal. Jalankan skrip{' '}
                <strong>Migrasi 004 (004_master_data_categories_divisions.sql)</strong> di Supabase
                SQL Editor agar seluruh perangkat menggunakan daftar dinamis yang sama.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="min-h-[34px] px-3 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Buka SQL Migrasi 004
          </button>
        </div>
      )}

      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/80 dark:bg-slate-800 w-fit">
          <button
            type="button"
            onClick={() => setTab('categories')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'categories'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Master Kategori ({categories.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('divisions')}
            className={`min-h-[38px] inline-flex items-center gap-1.5 px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'divisions'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Master Divisi ({divisions.length})</span>
          </button>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={tab === 'categories' ? openAddCategory : openAddDivision}
            className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{tab === 'categories' ? 'Tambah Kategori' : 'Tambah Divisi'}</span>
          </button>
        )}
      </div>

      {/* Categories Table */}
      {tab === 'categories' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4 whitespace-nowrap">Peruntukan</th>
                  <th className="py-3 px-4 whitespace-nowrap">Ikon</th>
                  <th className="py-3 px-4 whitespace-nowrap">Urutan</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  {(canEdit || canDelete) && (
                    <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {categories.map((cat) => (
                  <tr
                    key={cat.id}
                    className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                      !cat.is_active ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/10"
                          style={{ backgroundColor: cat.color || '#2563EB' }}
                        />
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {cat.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {SCOPE_LABELS[cat.scope]}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-500 dark:text-slate-400">
                      {cat.icon || 'Tag'}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {cat.sort_order}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          cat.is_active
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {cat.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    {(canEdit || canDelete) && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditCategory(cat)}
                                className="min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void toggleCategoryActive(cat)}
                                title={cat.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {canDelete &&
                            (confirmDeleteCatId === cat.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void deleteCategory(cat.id);
                                    setConfirmDeleteCatId(null);
                                  }}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteCatId(null)}
                                  className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteCatId(cat.id)}
                                aria-label={`Hapus ${cat.name}`}
                                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Divisions Table */}
      {tab === 'divisions' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Divisi / Lokasi</th>
                  <th className="py-3 px-4 whitespace-nowrap">Kode</th>
                  <th className="py-3 px-4">Keterangan</th>
                  <th className="py-3 px-4 whitespace-nowrap">Urutan</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  {(canEdit || canDelete) && (
                    <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {divisions.map((div) => (
                  <tr
                    key={div.id}
                    className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                      !div.is_active ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                      {div.name}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono font-semibold text-blue-700 dark:text-blue-400">
                      {div.code || '-'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400">
                      {div.description || '-'}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {div.sort_order}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          div.is_active
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {div.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    {(canEdit || canDelete) && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditDivision(div)}
                                className="min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void toggleDivisionActive(div)}
                                title={div.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {canDelete &&
                            (confirmDeleteDivId === div.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void deleteDivision(div.id);
                                    setConfirmDeleteDivId(null);
                                  }}
                                  className="min-h-[34px] px-2.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteDivId(null)}
                                  className="min-h-[34px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDivId(div.id)}
                                aria-label={`Hapus ${div.name}`}
                                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Category Modal */}
      {catOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div
            className="itops-modal-enter w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {editingCat ? 'Edit Kategori' : 'Tambah Kategori Baru'}
              </h3>
              <button
                type="button"
                disabled={savingCat}
                onClick={() => setCatOpen(false)}
                aria-label="Tutup modal kategori"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitCategory} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Kategori *
                </label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Contoh: CCTV / UPS / Proyektor"
                  className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Peruntukan
                  </label>
                  <select
                    value={catScope}
                    onChange={(e) => setCatScope(e.target.value as CategoryScope)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    <option value="both">Tiket &amp; Aset</option>
                    <option value="ticket">Tiket saja</option>
                    <option value="asset">Aset saja</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Urutan
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={catOrder}
                    onChange={(e) => setCatOrder(Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Ikon Opsional
                  </label>
                  <select
                    value={catIcon}
                    onChange={(e) => setCatIcon(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  >
                    {ICON_OPTIONS.map((ic) => (
                      <option key={ic} value={ic}>{ic}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Warna Aksen
                  </label>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {COLOR_PRESETS.map((clr) => (
                      <button
                        key={clr}
                        type="button"
                        onClick={() => setCatColor(clr)}
                        aria-label={`Pilih warna ${clr}`}
                        className={`w-6 h-6 rounded-full cursor-pointer border-2 ${
                          catColor === clr
                            ? 'border-slate-900 dark:border-white scale-110'
                            : 'border-transparent'
                        }`}
                        style={{ backgroundColor: clr }}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={catActive}
                  onChange={(e) => setCatActive(e.target.checked)}
                  className="rounded accent-blue-600"
                />
                <span>Kategori aktif (tampil di dropdown form)</span>
              </label>
              <div className="flex flex-wrap justify-start gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={savingCat}
                  onClick={() => setCatOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingCat ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Division Modal */}
      {divOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div
            className="itops-modal-enter w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {editingDiv ? 'Edit Divisi / Lokasi' : 'Tambah Divisi / Lokasi Baru'}
              </h3>
              <button
                type="button"
                disabled={savingDiv}
                onClick={() => setDivOpen(false)}
                aria-label="Tutup modal divisi"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitDivision} className="p-5 space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nama Divisi / Lokasi *
                  </label>
                  <input
                    type="text"
                    required
                    value={divName}
                    onChange={(e) => setDivName(e.target.value)}
                    placeholder="Contoh: Logistik Lantai 2"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Kode
                  </label>
                  <input
                    type="text"
                    value={divCode}
                    onChange={(e) => setDivCode(e.target.value)}
                    placeholder="LOG"
                    className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono uppercase"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Deskripsi / Area
                </label>
                <textarea
                  rows={2}
                  value={divDesc}
                  onChange={(e) => setDivDesc(e.target.value)}
                  placeholder="Contoh: Area gudang belakang dan loading dock..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={divActive}
                    onChange={(e) => setDivActive(e.target.checked)}
                    className="rounded accent-blue-600"
                  />
                  <span>Divisi aktif</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">Urutan</span>
                  <input
                    type="number"
                    min={0}
                    value={divOrder}
                    onChange={(e) => setDivOrder(Number(e.target.value))}
                    className="w-20 min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="flex flex-wrap justify-start gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={savingDiv}
                  onClick={() => setDivOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingDiv}
                  className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingDiv ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
