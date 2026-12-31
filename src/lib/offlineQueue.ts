import type { AssetCondition, Ticket } from '../types';

export type OfflineActionType =
  | 'UPDATE_TICKET'
  | 'CHANGE_ASSET_CONDITION'
  | 'CREATE_TICKET'
  | 'ASSET_SCAN_NOTE';

export interface OfflineScanNotePayload {
  asset_id: string;
  asset_code: string;
  note: string;
  condition?: AssetCondition;
  actor_id?: string | null;
  actor_name?: string;
}

export interface OfflineQueueItem {
  id: string;
  type: OfflineActionType;
  targetId: string;
  payload:
    | Partial<Ticket>
    | { condition: AssetCondition; asset_code?: string; name?: string }
    | OfflineScanNotePayload;
  label: string;
  createdAt: string;
}

const QUEUE_KEY = 'it-ops-log-offline-queue-v1';

export function readOfflineQueue(): OfflineQueueItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(items: OfflineQueueItem[]): void {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function enqueueOfflineAction(
  item: Omit<OfflineQueueItem, 'id' | 'createdAt'>
): OfflineQueueItem[] {
  const current = readOfflineQueue();
  const next: OfflineQueueItem[] = [
    ...current,
    {
      ...item,
      id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
    },
  ];
  writeOfflineQueue(next);
  return next;
}

export function removeOfflineAction(id: string): OfflineQueueItem[] {
  const next = readOfflineQueue().filter((i) => i.id !== id);
  writeOfflineQueue(next);
  return next;
}

export function clearOfflineQueue(): void {
  writeOfflineQueue([]);
}
