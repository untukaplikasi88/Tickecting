import type { RoleRecord, Ticket } from '../types';

/**
 * Shared validation bounds mirrored by Supabase CHECK constraints
 * in migration 007_rbac_user_role_and_ticket_rls.sql.
 */
export const TICKET_FIELD_LIMITS = {
  TITLE_MIN: 3,
  TITLE_MAX: 160,
  REPORTER_MIN: 2,
  REPORTER_MAX: 100,
  DIVISION_MAX: 80,
  LOCATION_MAX: 160,
  CATEGORY_MAX: 60,
  NOTES_MIN: 5,
  NOTES_MAX: 2000,
  SOLUTION_MAX: 2000,
} as const;

export const USER_ALLOWED_TICKET_STATUSES = ['Open'] as const;

export const TICKET_STAFF_ROLE_SLUGS = ['admin_it', 'technician'] as const;
export const SUPERVISOR_ROLE_SLUG = 'supervisor' as const;

function getNormalizedSlug(
  role: Pick<RoleRecord, 'slug' | 'name'> | null | undefined
): string {
  return (role?.slug || '').trim().toLowerCase();
}

/**
 * Only Admin IT and Teknisi / Staff IT are allowed to advance/change ticket
 * status (Open -> In Progress -> Resolved -> Buka Lagi) and use Aksi Cepat.
 */
export function isTicketStaffRole(
  role: Pick<RoleRecord, 'slug' | 'name'> | null | undefined
): boolean {
  if (!role) return false;
  const slug = getNormalizedSlug(role);
  return slug === 'admin_it' || slug === 'technician';
}

/**
 * Supervisor / Viewer has read-only access to all tickets & statuses.
 */
export function isSupervisorRole(
  role: Pick<RoleRecord, 'slug' | 'name'> | null | undefined
): boolean {
  if (!role) return false;
  return getNormalizedSlug(role) === SUPERVISOR_ROLE_SLUG;
}

/**
 * All roles outside (Admin IT, Teknisi / Staff IT, Supervisor / Viewer) —
 * including "User", "User / Karyawan", "Aset", and custom roles — are treated
 * as restricted end-users for ticketing:
 * - New tickets are always created as "Open"
 * - Cannot change ticket status or press Aksi Cepat / Buka Lagi
 * - Can only view, edit, and delete/cancel their own tickets while status is "Open"
 */
export function isRegularUserRole(
  role: Pick<RoleRecord, 'slug' | 'name'> | null | undefined
): boolean {
  if (!role) return false;
  return !isTicketStaffRole(role) && !isSupervisorRole(role);
}

export function isTicketOpenStatus(
  ticket: Pick<Ticket, 'status'> | null | undefined
): boolean {
  return Boolean(ticket && ticket.status === 'Open');
}

export function isTicketOwnedByUser(
  ticket: Pick<Ticket, 'created_by'> | null | undefined,
  userId: string | null | undefined
): boolean {
  if (!ticket || !userId) return false;
  return Boolean(ticket.created_by && ticket.created_by === userId);
}

export type TicketValidationField =
  | 'title'
  | 'category'
  | 'reporter_name'
  | 'reporter_division'
  | 'location_asset'
  | 'notes'
  | 'solution'
  | 'resolved_at';

export type TicketValidationErrors = Partial<Record<TicketValidationField, string>>;

export function validateTicketFields(
  input: {
    title: string;
    category: string;
    reporter_name?: string;
    reporter_division?: string;
    location_asset?: string;
    notes?: string;
    solution?: string;
    started_at?: string | null;
    resolved_at?: string | null;
  },
  options: {
    requireReporter?: boolean;
    requireNotes?: boolean;
  } = {}
): { valid: boolean; errors: TicketValidationErrors; firstError: string | null } {
  const errors: TicketValidationErrors = {};
  const title = (input.title || '').trim();
  const category = (input.category || '').trim();
  const reporter = (input.reporter_name || '').trim();
  const division = (input.reporter_division || '').trim();
  const location = (input.location_asset || '').trim();
  const notes = (input.notes || '').trim();
  const solution = (input.solution || '').trim();

  if (!title) {
    errors.title = 'Judul / ringkasan masalah wajib diisi (tidak boleh spasi saja).';
  } else if (title.length < TICKET_FIELD_LIMITS.TITLE_MIN) {
    errors.title = `Judul minimal ${TICKET_FIELD_LIMITS.TITLE_MIN} karakter.`;
  } else if (title.length > TICKET_FIELD_LIMITS.TITLE_MAX) {
    errors.title = `Judul maksimal ${TICKET_FIELD_LIMITS.TITLE_MAX} karakter.`;
  }

  if (!category) {
    errors.category = 'Kategori wajib dipilih.';
  } else if (category.length > TICKET_FIELD_LIMITS.CATEGORY_MAX) {
    errors.category = `Kategori maksimal ${TICKET_FIELD_LIMITS.CATEGORY_MAX} karakter.`;
  }

  if (options.requireReporter !== false) {
    if (!reporter) {
      errors.reporter_name = 'Nama pelapor wajib diisi (tidak boleh spasi saja).';
    } else if (reporter.length < TICKET_FIELD_LIMITS.REPORTER_MIN) {
      errors.reporter_name = `Nama pelapor minimal ${TICKET_FIELD_LIMITS.REPORTER_MIN} karakter.`;
    } else if (reporter.length > TICKET_FIELD_LIMITS.REPORTER_MAX) {
      errors.reporter_name = `Nama pelapor maksimal ${TICKET_FIELD_LIMITS.REPORTER_MAX} karakter.`;
    }
  } else if (reporter.length > TICKET_FIELD_LIMITS.REPORTER_MAX) {
    errors.reporter_name = `Nama pelapor maksimal ${TICKET_FIELD_LIMITS.REPORTER_MAX} karakter.`;
  }

  if (division.length > TICKET_FIELD_LIMITS.DIVISION_MAX) {
    errors.reporter_division = `Divisi maksimal ${TICKET_FIELD_LIMITS.DIVISION_MAX} karakter.`;
  }

  if (location.length > TICKET_FIELD_LIMITS.LOCATION_MAX) {
    errors.location_asset = `Lokasi / detail aset maksimal ${TICKET_FIELD_LIMITS.LOCATION_MAX} karakter.`;
  }

  if (options.requireNotes) {
    if (!notes) {
      errors.notes = 'Deskripsi / catatan kendala wajib diisi (tidak boleh spasi saja).';
    } else if (notes.length < TICKET_FIELD_LIMITS.NOTES_MIN) {
      errors.notes = `Deskripsi kendala minimal ${TICKET_FIELD_LIMITS.NOTES_MIN} karakter.`;
    }
  }
  if (!errors.notes && notes.length > TICKET_FIELD_LIMITS.NOTES_MAX) {
    errors.notes = `Catatan kendala maksimal ${TICKET_FIELD_LIMITS.NOTES_MAX} karakter.`;
  }

  if (solution.length > TICKET_FIELD_LIMITS.SOLUTION_MAX) {
    errors.solution = `Tindakan / solusi maksimal ${TICKET_FIELD_LIMITS.SOLUTION_MAX} karakter.`;
  }

  if (input.started_at && input.resolved_at) {
    const startMs = new Date(input.started_at).getTime();
    const endMs = new Date(input.resolved_at).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs < startMs) {
      errors.resolved_at = 'Waktu selesai tidak boleh lebih awal dari waktu mulai.';
    }
  }

  const keys = Object.keys(errors) as TicketValidationField[];
  return {
    valid: keys.length === 0,
    errors,
    firstError: keys.length > 0 ? errors[keys[0]] || null : null,
  };
}
