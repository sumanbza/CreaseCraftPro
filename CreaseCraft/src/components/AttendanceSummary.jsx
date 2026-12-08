import { useMemo, useState } from 'react';
import { summariseAttendance } from '../lib/attendance';

/**
 * Per-player attendance summary for a club (coaches with Mark Attendance).
 * Props: clubMemberships, records (club), pollResponses (club), squads
 */
export default function AttendanceSummary({ clubMemberships, records, pollResponses, squads }) {
  const [open, setOpen] = useState(false);
  const [squadFilter, setSquadFilter] = useState('ALL');

  const rows = useMemo(() => {
    const all = summariseAttendance(clubMemberships, records, pollResponses);
    return squadFilter === 'ALL' ? all : all.filter(r => r.squadIds.includes(squadFilter));
  }, [clubMemberships, records, pollResponses, squadFilter]);

  const squadName = (id) => squads.find(s => s.id === id)?.name;
  const pctClass = (p) => (p === null ? 'text-slate-500' : p >= 80 ? 'text-emerald-300' : p >= 50 ? 'text-amber-300' : 'text-rose-300');

  return (
    <section aria-label="Attendance summary" className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="w-full flex justify-between items-center text-left"
      >
        <span>
          <span className="font-bold text-sm text-slate-100 block">📊 Attendance Summary</span>
          <span className="text-xs text-slate-400">Actual attendance from session registers, per player.</span>
        </span>
        <span className="text-xs text-sky-300 bg-sky-500/10 px-3 py-1.5 rounded-xl border border-sky-500/20 font-bold whitespace-nowrap">
          {open ? '▲ Hide' : '▼ Show'}
        </span>
      </button>

      {open && (
        <div className="space-y-3">
          <label className="flex items-center gap-2 text-xs text-slate-400">
            Squad:
            <select
              value={squadFilter}
              onChange={(e) => setSquadFilter(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-100"
            >
              <option value="ALL">All members</option>
              {squads.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>

          {rows.length === 0 ? (
            <p className="text-xs text-slate-400 italic">No members in this squad.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="text-[10px] uppercase text-slate-400 border-b border-slate-800">
                    <th className="py-2 pr-3 font-bold">Player</th>
                    <th className="py-2 pr-3 font-bold">Squads</th>
                    <th className="py-2 pr-3 font-bold text-right">Marked</th>
                    <th className="py-2 pr-3 font-bold text-right">Present</th>
                    <th className="py-2 pr-3 font-bold text-right">Absent</th>
                    <th className="py-2 pr-3 font-bold text-right">Attendance</th>
                    <th className="py-2 font-bold text-right" title="Said Attending in the poll but was marked Absent">No-shows</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.userId} className="border-b border-slate-800/60" data-testid={`summary-row-${r.name}`}>
                      <td className="py-2 pr-3 font-bold text-slate-100 whitespace-nowrap">{r.name}</td>
                      <td className="py-2 pr-3 text-slate-400">{r.squadIds.map(squadName).filter(Boolean).join(', ') || '—'}</td>
                      <td className="py-2 pr-3 text-right text-slate-300">{r.marked}</td>
                      <td className="py-2 pr-3 text-right text-slate-300">{r.present}</td>
                      <td className="py-2 pr-3 text-right text-slate-300">{r.absent}</td>
                      <td className={`py-2 pr-3 text-right font-extrabold ${pctClass(r.percent)}`}>{r.percent === null ? '—' : `${r.percent}%`}</td>
                      <td className={`py-2 text-right ${r.noShows ? 'text-amber-300 font-bold' : 'text-slate-500'}`}>{r.noShows}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
