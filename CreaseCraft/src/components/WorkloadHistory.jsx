import { useState } from 'react';
import { sortLogs, PERSONAL } from '../lib/workload';
import { formatDate } from '../lib/seasons';

const PAGE = 8;

/**
 * The player's own workload logs, newest first, with Edit and Delete.
 * Props: logs (mine), clubNameById(id) -> short name, onEdit(log), onDelete(log), onAdd()
 */
export default function WorkloadHistory({ logs, clubNameById, onEdit, onDelete, onAdd }) {
  const [showAll, setShowAll] = useState(false);
  const sorted = sortLogs(logs);
  const shown = showAll ? sorted : sorted.slice(0, PAGE);

  return (
    <section aria-label="Workload history" className="border-t border-slate-800 pt-4 space-y-3">
      <div className="flex justify-between items-center gap-2">
        <h4 className="font-bold text-xs text-slate-300">Workload History {sorted.length > 0 && <span className="text-slate-500 font-normal">({sorted.length})</span>}</h4>
        <button type="button" onClick={onAdd} className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300">+ Log Session</button>
      </div>

      {sorted.length === 0 ? (
        <p className="text-xs text-slate-400 bg-slate-950 border border-slate-800 rounded-xl p-4">
          No sessions logged yet. Use <strong className="text-slate-200">+ Log Session</strong> after nets, a match or training, or <strong className="text-slate-200">Verify &amp; Log</strong> on a past planned session.
        </p>
      ) : (
        <ul className="space-y-2">
          {shown.map(log => {
            const isClub = log.clubId && log.clubId !== PERSONAL;
            return (
              <li key={log.id} data-testid={`log-${log.id}`} className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-white">{log.type || 'Session'}</span>
                    <span className="text-slate-400">{formatDate(log.date)}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded font-bold border ${isClub ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'}`}>
                      {isClub ? `🏏 ${clubNameById(log.clubId)}` : '👤 Personal'}
                    </span>
                  </div>
                  {log.notes && <p className="text-[11px] text-slate-400 mt-0.5 break-words">{log.notes}</p>}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <span className="font-extrabold text-emerald-400 text-sm block">{log.balls ?? 0} balls</span>
                    <span className="text-[10px] text-slate-400">RPE {log.rpe ?? '–'}/10 · Soreness {log.soreness ?? '–'}/10</span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <button type="button" onClick={() => onEdit(log)} aria-label={`Edit ${log.type || 'session'} on ${log.date}`} className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300">✏️ Edit</button>
                    <button type="button" onClick={() => onDelete(log)} aria-label={`Delete ${log.type || 'session'} on ${log.date}`} className="text-[11px] font-bold text-slate-500 hover:text-rose-400">✕ Delete</button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {sorted.length > PAGE && (
        <button type="button" onClick={() => setShowAll(s => !s)} className="w-full text-[11px] font-bold text-slate-400 hover:text-white py-1">
          {showAll ? 'Show fewer' : `Show all ${sorted.length} sessions`}
        </button>
      )}
    </section>
  );
}
