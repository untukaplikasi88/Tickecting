import React, { useMemo, useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDateTimeID } from '../lib/exportUtils';

interface HistoryViewProps {
  onSelectTicket: (ticketId: string) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({ onSelectTicket }) => {
  const { history, tickets } = useApp();
  const [query, setQuery] = useState('');

  const ticketMap = useMemo(() => new Map(tickets.map((t) => [t.id, t])), [tickets]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter((h) => {
      const t = ticketMap.get(h.ticket_id);
      return [
        h.action,
        h.actor_name,
        h.old_value || '',
        h.new_value || '',
        t?.ticket_code || '',
        t?.title || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [history, query, ticketMap]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Riwayat Aktivitas &amp; Catatan Shift
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Jejak perubahan status, pembuatan tiket, dan unggahan bukti dari seluruh tim IT.
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari aktivitas, teknisi, atau kode tiket..."
            className="w-full min-h-[42px] pl-10 pr-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Belum ada riwayat aktivitas yang sesuai.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((item) => {
              const ticket = ticketMap.get(item.ticket_id);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (ticket) onSelectTicket(ticket.id);
                    }}
                    disabled={!ticket}
                    className="w-full text-left px-4 sm:px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-start justify-between gap-3 cursor-pointer disabled:cursor-default"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        {ticket && (
                          <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                            {ticket.ticket_code}
                          </span>
                        )}
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.action}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {item.actor_name}
                        {item.old_value && item.new_value
                          ? ` · ${item.old_value} → ${item.new_value}`
                          : item.new_value
                          ? ` · ${item.new_value}`
                          : ''}
                        {ticket ? ` · ${ticket.title}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-right">
                      <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatDateTimeID(item.created_at)}
                      </span>
                      {ticket && (
                        <ChevronRight className="w-4 h-4 text-slate-400 hidden sm:block" />
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
