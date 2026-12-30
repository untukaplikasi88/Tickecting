import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Plus, Printer, Trash2, Edit2, Users, X, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  type ShiftEmployee,
  getEmployeeShiftCode,
  getHolidayMapForYear,
  getShiftEmployees,
  resetShiftEmployeesToDefault,
  saveShiftEmployees,
} from '../lib/shiftSchedule';

const SHORT_DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const ShiftScheduleView: React.FC = () => {
  const { currentUser, effectiveRole, pushToast } = useApp();
  const isAdminIT = effectiveRole?.slug === 'admin_it';

  const now = new Date();
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [employees, setEmployees] = useState<ShiftEmployee[]>(() => getShiftEmployees());

  // Kelola Karyawan Modal State
  const [manageModalOpen, setManageModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<ShiftEmployee | null>(null);
  const [nikInput, setNikInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Sync employees on storage event or custom trigger
  useEffect(() => {
    const handleSync = () => {
      setEmployees(getShiftEmployees());
    };
    window.addEventListener('itops-shift-employees-updated', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('itops-shift-employees-updated', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  // Available Years: current year - 1 up to current year + 4
  const yearOptions = useMemo(() => {
    const curY = now.getFullYear();
    const out: number[] = [];
    for (let y = curY - 1; y <= curY + 4; y++) {
      out.push(y);
    }
    return out;
  }, [now]);

  // Days in selected month
  const daysInMonth = useMemo(() => {
    const total = new Date(selectedYear, selectedMonth + 1, 0).getDate();
    const list: { dayNum: number; dateObj: Date; dayName: string; isWeekend: boolean }[] = [];
    for (let d = 1; d <= total; d++) {
      const dateObj = new Date(selectedYear, selectedMonth, d);
      const dayOfWeek = dateObj.getDay();
      list.push({
        dayNum: d,
        dateObj,
        dayName: SHORT_DAYS_ID[dayOfWeek] || '',
        isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
      });
    }
    return list;
  }, [selectedMonth, selectedYear]);

  const holidayMap = useMemo(() => getHolidayMapForYear(selectedYear), [selectedYear]);

  // Quick summary stats for active month
  const monthSummary = useMemo(() => {
    let holidaysCount = 0;
    let workdaysCount = 0;
    for (const d of daysInMonth) {
      const mm = String(selectedMonth + 1).padStart(2, '0');
      const dd = String(d.dayNum).padStart(2, '0');
      const isHoliday = holidayMap.has(`${selectedYear}-${mm}-${dd}`) || d.isWeekend;
      if (isHoliday) holidaysCount += 1;
      else workdaysCount += 1;
    }
    return { holidaysCount, workdaysCount };
  }, [daysInMonth, holidayMap, selectedMonth, selectedYear]);

  const handlePrint = () => {
    document.body.classList.add('printing-jadwal-dinas');
    const cleanup = () => {
      document.body.classList.remove('printing-jadwal-dinas');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(() => {
      document.body.classList.remove('printing-jadwal-dinas');
    }, 1500);
  };

  const handleOpenAdd = () => {
    setEditingEmployee(null);
    setNikInput('');
    setNameInput('');
    setManageModalOpen(true);
  };

  const handleOpenEdit = (emp: ShiftEmployee) => {
    setEditingEmployee(emp);
    setNikInput(emp.nik);
    setNameInput(emp.name);
    setManageModalOpen(true);
  };

  const handleSaveEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNik = nikInput.trim();
    const cleanName = nameInput.trim();
    if (!cleanNik || !cleanName) {
      pushToast('error', 'NIK dan Nama Karyawan wajib diisi.');
      return;
    }

    let next = [...employees];
    if (editingEmployee) {
      // Edit existing NIK/Name (1-to-1 replacement)
      next = next.map((item) =>
        item.nik === editingEmployee.nik ? { nik: cleanNik, name: cleanName } : item
      );
      pushToast('success', `Karyawan ${cleanName} berhasil diperbarui.`);
    } else {
      // Add new employee
      if (next.some((item) => item.nik === cleanNik)) {
        pushToast('error', `NIK ${cleanNik} sudah terdaftar.`);
        return;
      }
      next.push({ nik: cleanNik, name: cleanName });
      pushToast('success', `Karyawan ${cleanName} berhasil ditambahkan.`);
    }

    saveShiftEmployees(next);
    setEmployees(next);
    setManageModalOpen(false);
  };

  const handleDeleteEmployee = (nik: string, name: string) => {
    if (employees.length <= 1) {
      pushToast('error', 'Minimal harus ada 1 karyawan dalam jadwal.');
      return;
    }
    if (window.confirm(`Hapus karyawan ${name} (NIK: ${nik}) dari daftar jadwal?`)) {
      const next = employees.filter((item) => item.nik !== nik);
      saveShiftEmployees(next);
      setEmployees(next);
      pushToast('info', `Karyawan ${name} dihapus.`);
    }
  };

  const handleResetSeed = () => {
    const fresh = resetShiftEmployeesToDefault();
    setEmployees(fresh);
    setConfirmResetOpen(false);
    pushToast('success', 'Jadwal karyawan dikembalikan ke 6 data seed awal.');
  };

  return (
    <div className="space-y-5 print:p-0 print:space-y-3" data-print-scope="jadwal-dinas">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <span>Jadwal Dinas &amp; Rotasi Shift IT</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Matriks rotasi shift 6 mingguan otomatis beserta hari libur nasional untuk {MONTH_NAMES_ID[selectedMonth]} {selectedYear}. ({monthSummary.workdaysCount} Hari Kerja, {monthSummary.holidaysCount} Hari Libur)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Kelola Karyawan Button (Admin IT Guarded) */}
          {isAdminIT && (
            <button
              type="button"
              onClick={handleOpenAdd}
              aria-label="Kelola Data Karyawan Shift"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors cursor-pointer shadow-xs"
            >
              <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Kelola Karyawan</span>
            </button>
          )}

          {/* Month Dropdown */}
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 shadow-xs">
            <span>Bulan:</span>
            <select
              aria-label="Pilih Bulan Jadwal"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="bg-transparent font-bold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
            >
              {MONTH_NAMES_ID.map((m, idx) => (
                <option key={m} value={idx} className="bg-white dark:bg-slate-900">
                  {m}
                </option>
              ))}
            </select>
          </label>

          {/* Year Dropdown */}
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 shadow-xs">
            <span>Tahun:</span>
            <select
              aria-label="Pilih Tahun Jadwal"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="bg-transparent font-bold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y} className="bg-white dark:bg-slate-900">
                  {y}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={handlePrint}
            aria-label="Cetak atau Unduh PDF Jadwal Dinas"
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak / PDF</span>
          </button>
        </div>
      </div>

      {/* Responsive Matrix Table Container with 3 Sticky Left Columns */}
      <section
        aria-label="Tabel Matriks Jadwal Shift"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden"
      >
        <div className="overflow-x-auto max-w-full">
          <table className="w-full text-left border-collapse min-w-[1200px]">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-950/90 text-slate-700 dark:text-slate-300 text-xs border-b border-slate-200 dark:border-slate-800">
                <th className="sticky left-0 z-20 bg-slate-100 dark:bg-slate-950 px-3 py-3 w-12 text-center font-bold border-r border-slate-200 dark:border-slate-800">
                  No
                </th>
                <th className="sticky left-12 z-20 bg-slate-100 dark:bg-slate-950 px-3 py-3 w-24 font-bold border-r border-slate-200 dark:border-slate-800">
                  NIK
                </th>
                <th className="sticky left-36 z-20 bg-slate-100 dark:bg-slate-950 px-4 py-3 min-w-[180px] font-bold border-r-2 border-slate-300 dark:border-slate-700 shadow-[4px_0_8px_rgba(0,0,0,0.06)]">
                  Nama Karyawan
                </th>
                {daysInMonth.map((d) => {
                  const mm = String(selectedMonth + 1).padStart(2, '0');
                  const dd = String(d.dayNum).padStart(2, '0');
                  const holiday = holidayMap.get(`${selectedYear}-${mm}-${dd}`);
                  const isRed = holiday || d.dayName === 'Min';
                  const isSat = d.dayName === 'Sab';

                  return (
                    <th
                      key={d.dayNum}
                      className={`px-1.5 py-2.5 text-center min-w-[42px] border-r border-slate-200 dark:border-slate-800 text-[11px] ${
                        isRed
                          ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 font-bold'
                          : isSat
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-900 dark:text-indigo-200 font-semibold'
                          : 'bg-slate-100 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="font-mono font-bold">{d.dayNum}</div>
                      <div className="text-[10px] uppercase font-medium leading-tight">{d.dayName}</div>
                      {holiday && (
                        <div
                          className="mt-0.5 text-[8px] font-normal leading-tight text-red-600 dark:text-red-400 truncate max-w-[42px]"
                          title={holiday}
                        >
                          {holiday}
                        </div>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {employees.map((emp, idx) => (
                <tr
                  key={emp.nik}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors group"
                >
                  <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 px-3 py-3 text-center font-mono font-semibold text-slate-500 border-r border-slate-200 dark:border-slate-800">
                    {idx + 1}
                  </td>
                  <td className="sticky left-12 z-10 bg-white dark:bg-slate-900 px-3 py-3 font-mono font-bold text-slate-800 dark:text-slate-200 border-r border-slate-200 dark:border-slate-800">
                    {emp.nik}
                  </td>
                  <td className="sticky left-36 z-10 bg-white dark:bg-slate-900 px-4 py-3 font-bold text-slate-900 dark:text-slate-100 border-r-2 border-slate-300 dark:border-slate-700 shadow-[4px_0_8px_rgba(0,0,0,0.06)] flex items-center justify-between gap-2">
                    <span className="truncate">{emp.name}</span>
                    {isAdminIT && (
                      <div className="hidden group-hover:flex items-center gap-1 shrink-0 print:hidden">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(emp)}
                          title="Edit NIK / Nama"
                          className="p-1 rounded text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEmployee(emp.nik, emp.name)}
                          title="Hapus Karyawan"
                          className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                  {daysInMonth.map((d) => {
                    const shiftCode = getEmployeeShiftCode(emp.nik, d.dateObj);
                    const isHolidayOrSun = holidayMap.has(
                      `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-${String(d.dayNum).padStart(2, '0')}`
                    ) || d.dayName === 'Min';

                    let badgeStyle =
                      'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 italic';
                    if (shiftCode === 'P1') {
                      badgeStyle = 'bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-200 font-bold';
                    } else if (shiftCode === 'P2') {
                      badgeStyle = 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 font-bold';
                    } else if (shiftCode === 'P3') {
                      badgeStyle = 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-semibold';
                    }

                    return (
                      <td
                        key={d.dayNum}
                        className={`px-1 py-2 text-center border-r border-slate-100 dark:border-slate-800 ${
                          isHolidayOrSun ? 'bg-red-50/30 dark:bg-red-950/15' : ''
                        }`}
                      >
                        <span
                          className={`inline-flex items-center justify-center w-8 h-7 rounded-lg text-[11px] font-mono ${badgeStyle}`}
                        >
                          {shiftCode}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Legend & Summary Info */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400 px-1">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-semibold text-slate-800 dark:text-slate-200">Keterangan Shift:</span>
          <span className="inline-flex items-center gap-1">
            <span className="w-5 h-5 rounded bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-200 font-bold flex items-center justify-center text-[10px]">
              P1
            </span>
            <span>07.00 - 15.00 On Call</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-5 h-5 rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 font-bold flex items-center justify-center text-[10px]">
              P2
            </span>
            <span>08.00 - 16.00</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-5 h-5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-bold flex items-center justify-center text-[10px]">
              P3
            </span>
            <span>08.00 - 17.00</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 italic flex items-center justify-center text-[10px]">
              LBR
            </span>
            <span>Libur Dinas / Nasional</span>
          </span>
        </div>

        <div className="font-mono text-[11px] text-slate-500">
          Anchor Rotasi: 13 Juli 2026 (Siklus 6 Mingguan)
        </div>
      </div>

      {/* Kelola Karyawan Modal / Drawer */}
      {manageModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-fadeIn"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>{editingEmployee ? 'Edit Data Karyawan' : 'Tambah Karyawan Shift'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setManageModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEmployee} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nomor Induk Karyawan (NIK)
                </label>
                <input
                  type="text"
                  required
                  value={nikInput}
                  onChange={(e) => setNikInput(e.target.value)}
                  placeholder="Contoh: 001200"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nama Lengkap Karyawan
                </label>
                <input
                  type="text"
                  required
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Contoh: Ahmad Sururi"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  className="min-h-[38px] px-3 rounded-xl border border-rose-300 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-400 text-xs font-semibold cursor-pointer"
                >
                  Reset ke Seed Awal
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setManageModalOpen(false)}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
                  >
                    Simpan
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Reset Seed Modal */}
      {confirmResetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Reset ke Seed Karyawan Awal?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Tindakan ini akan mengembalikan daftar 6 karyawan ke konfigurasi awal (Ahmad Sururi, I Wayan Aditya Wijaya, dll).
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="min-h-[38px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleResetSeed}
                className="min-h-[38px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
              >
                Ya, Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
