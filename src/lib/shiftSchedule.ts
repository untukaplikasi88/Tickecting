export interface ShiftEmployee {
  nik: string;
  name: string;
}

export const INITIAL_SHIFT_EMPLOYEES: ShiftEmployee[] = [
  { nik: '001200', name: 'Ahmad Sururi' },
  { nik: '003401', name: 'I Wayan Aditya Wijaya' },
  { nik: '003030', name: 'Admad Widayad' },
  { nik: '003726', name: 'Sondang Gloria Sijabat' },
  { nik: '003665', name: 'Farchan Nurazmi' },
  { nik: '004581', name: 'Muhammad Aji Massaid' },
];

const SHIFT_EMP_STORAGE_KEY = 'it-ops-log-shift-employees-v1';

export function getShiftEmployees(): ShiftEmployee[] {
  try {
    const raw = localStorage.getItem(SHIFT_EMP_STORAGE_KEY);
    if (!raw) return INITIAL_SHIFT_EMPLOYEES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((e) => ({
        nik: String(e.nik || '').trim(),
        name: String(e.name || '').trim(),
      })).filter((e) => e.nik && e.name);
    }
    return INITIAL_SHIFT_EMPLOYEES;
  } catch {
    return INITIAL_SHIFT_EMPLOYEES;
  }
}

export function saveShiftEmployees(employees: ShiftEmployee[]): void {
  try {
    localStorage.setItem(SHIFT_EMP_STORAGE_KEY, JSON.stringify(employees));
    window.dispatchEvent(new Event('itops-shift-employees-updated'));
  } catch {
    // ignore storage errors
  }
}

export function resetShiftEmployeesToDefault(): ShiftEmployee[] {
  try {
    localStorage.removeItem(SHIFT_EMP_STORAGE_KEY);
    window.dispatchEvent(new Event('itops-shift-employees-updated'));
  } catch {
    // ignore
  }
  return INITIAL_SHIFT_EMPLOYEES;
}

/** Anchor Date: 13 Juli 2026 (Date.UTC(2026, 6, 13)) */
export const SHIFT_ANCHOR_UTC_MS = Date.UTC(2026, 6, 13);

/** Mapping P1 and P2 per 6-week cycle */
export const SHIFT_CYCLE_MAPPING: Record<number, { p1: string; p2: string }> = {
  0: { p1: '004581', p2: '003665' },
  1: { p1: '001200', p2: '003401' },
  2: { p1: '003030', p2: '003726' },
  3: { p1: '003665', p2: '004581' },
  4: { p1: '003401', p2: '001200' },
  5: { p1: '003726', p2: '003030' },
};

/**
 * Returns dynamic national holidays for the specified year.
 */
export function getHolidayMapForYear(year: number): Map<string, string> {
  const map = new Map<string, string>();
  const add = (m: number, d: number, name: string) => {
    const mm = String(m).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    map.set(`${year}-${mm}-${dd}`, name);
  };

  // Fixed National Holidays
  add(1, 1, 'Tahun Baru Masehi');
  add(5, 1, 'Hari Buruh Internasional');
  add(6, 1, 'Hari Lahir Pancasila');
  add(8, 17, 'Hari Kemerdekaan RI');
  add(12, 25, 'Hari Raya Natal');

  // Dynamic / Year-specific known holidays for 2026 & surrounding years
  if (year === 2026) {
    add(1, 16, 'Isra Mikraj Nabi Muhammad SAW');
    add(2, 17, 'Tahun Baru Imlek 2577');
    add(3, 19, 'Hari Suci Nyepi (Tahun Baru Saka 1948)');
    add(3, 21, 'Hari Raya Idul Fitri 1447 H');
    add(3, 22, 'Cuti Bersama Idul Fitri');
    add(4, 3, 'Wafat Isa Almasih');
    add(5, 14, 'Kenaikan Isa Almasih');
    add(5, 27, 'Hari Raya Idul Adha 1447 H');
    add(6, 17, 'Tahun Baru Islam 1448 H');
    add(8, 25, 'Maulid Nabi Muhammad SAW');
  } else if (year === 2027) {
    add(1, 5, 'Isra Mikraj Nabi Muhammad SAW');
    add(2, 6, 'Tahun Baru Imlek 2578');
    add(3, 8, 'Hari Raya Idul Fitri 1448 H');
    add(3, 9, 'Cuti Bersama Idul Fitri');
    add(3, 10, 'Hari Suci Nyepi (Tahun Baru Saka 1949)');
    add(3, 26, 'Wafat Isa Almasih');
    add(5, 6, 'Kenaikan Isa Almasih');
    add(5, 17, 'Hari Raya Idul Adha 1448 H');
    add(6, 7, 'Tahun Baru Islam 1449 H');
    add(8, 14, 'Maulid Nabi Muhammad SAW');
  } else {
    add(4, 1, 'Hari Libur Nasional');
    add(8, 17, 'Hari Kemerdekaan RI');
  }

  return map;
}

export function computeShiftForDate(date: Date): { shift: string; holidayName?: string } {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();

  const utcDateMs = Date.UTC(year, month, day);
  const dayOfWeek = date.getDay();

  const holidayMap = getHolidayMapForYear(year);
  const mm = String(month + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const dateKey = `${year}-${mm}-${dd}`;
  const holidayName = holidayMap.get(dateKey);

  if (holidayName || dayOfWeek === 0) {
    return { shift: 'LBR', holidayName: holidayName || 'Hari Minggu' };
  }
  if (dayOfWeek === 6) {
    return { shift: 'LBR', holidayName: 'Hari Sabtu' };
  }

  return { shift: 'P3', holidayName: undefined };
}

export function getEmployeeShiftCode(employeeNik: string, date: Date): string {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();

  const utcDateMs = Date.UTC(year, month, day);
  const dayOfWeek = date.getDay();
  const holidayMap = getHolidayMapForYear(year);
  const mm = String(month + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const dateKey = `${year}-${mm}-${dd}`;

  if (holidayMap.has(dateKey) || dayOfWeek === 0 || dayOfWeek === 6) {
    return 'LBR';
  }

  const diffDays = Math.floor((utcDateMs - SHIFT_ANCHOR_UTC_MS) / 86_400_000);
  const indeksGelombang = Math.floor(diffDays / 7);
  const posisiSiklus = ((indeksGelombang % 6) + 6) % 6;
  const mapping = SHIFT_CYCLE_MAPPING[posisiSiklus];

  if (mapping) {
    if (employeeNik === mapping.p1) return 'P1';
    if (employeeNik === mapping.p2) return 'P2';
  }

  return 'P3';
}
