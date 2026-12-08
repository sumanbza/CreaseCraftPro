import { useMemo, useState } from 'react';
import { expectedMembers, unmatchedLaneNames, statusFromPoll } from '../lib/attendance';

const POLL_LABEL = { ATTENDING: 'Attending', DECLINED: 'Declined', MAYBE: 'Maybe' };
const POLL_STYLE = {
  ATTENDING: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
  DECLINED: 'text-rose-300 border-rose-500/30 bg-rose-500/10',
  MAYBE: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
};

/**
 * Coach's register for one club session: mark each player Present or Absent.
 * Lists everyone the session was meant for, plus anyone who answered the poll
 * or was already marked. The player's poll answer is shown, never changed.
 *
 * Props: plan, clubMemberships, pollResponses (this plan), records (this plan),
 * isOpen (session date reached), onMark(userId, status | null), onFill(entries)
 */
export default function AttendanceRegister({ plan, clubMemberships, pollResponses, records, isOpen, onMark, onFill }) {
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => {
    const expectedIds = new Set(expectedMembers(plan, clubMemberships).map(m => m.userId));
    const pollBy = new Map(pollResponses.map(p => [p.userId, p]));
    const recordBy = new Map(records.map(r => [r.userId, r]));
    const ids = new Set([...expectedIds, ...pollBy.keys(), ...recordBy.keys()]);
    return [...ids]
      .map(userId => {
        const member = clubMemberships.find(m => m.userId === userId);
        return {
          userId,
          name: member?.userName || pollBy.get(userId)?.userName || 'Former member',
          isMember: !!member,
          expected: expectedIds.has(userId),
          poll: pollBy.get(userId)?.status || null,
          status: recordBy.get(userId)?.status || null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [plan, clubMemberships, pollResponses, records]);

  const unmatched = useMemo(() => unmatchedLaneNames(plan, clubMemberships), [plan, clubMemberships]);
  const marked = rows.filter(r => r.status).length;
  const present = rows.filter(r => r.status === 'PRESENT').length;
  const fillable = rows
    .filter(r => r.isMember && !r.status && statusFromPoll(r.poll))
    .map(r => ({ userId: r.userId, status: statusFromPoll(r.poll) }));

  const run = async (fn) => {
    setBusy(true);
    try { await fn(); } finally { setBusy(false); }
  };

  return (
    <section aria-label="Attendance register" className="bg-slate-950 p-4 rounded-xl border border-sky-500/30 space-y-3">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-800 pb-2">
        <div>
          <span className="font-extrabold text-xs text-sky-300">📋 Attendance Register</span>
          {isOpen && (
            <span className="text-[11px] text-slate-400 block">
              {marked} of {rows.length} marked · {present} present
            </span>
          )}
        </div>
        {isOpen && fillable.length > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => onFill(fillable))}
            className="bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/40 font-bold text-[11px] px-3 py-1.5 rounded-lg transition-all disabled:opacity-50"
            title="Marks unmarked players from their poll answer: Attending → Present, Declined → Absent"
          >
            Fill from poll ({fillable.length})
          </button>
        )}
      </div>

      {!isOpen ? (
        <p className="text-[11px] text-slate-400 italic">The register opens on the session day ({plan.date}).</p>
      ) : rows.length === 0 ? (
        <p className="text-[11px] text-slate-400 italic">
          Nobody is assigned to this session yet. Assign squads to its zones or net lanes, or name players in a net lane.
        </p>
      ) : (
        <ul className="divide-y divide-slate-800/80">
          {rows.map(r => {
            const noShow = r.status === 'ABSENT' && r.poll === 'ATTENDING';
            return (
              <li key={r.userId} className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2" data-testid={`register-row-${r.name}`}>
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className="text-xs font-bold text-slate-100">{r.name}</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded border ${r.poll ? POLL_STYLE[r.poll] : 'text-slate-400 border-slate-700'}`}>
                    Said: {r.poll ? POLL_LABEL[r.poll] : 'No response'}
                  </span>
                  {!r.expected && r.isMember && <span className="text-[10px] text-slate-400">(not assigned)</span>}
                  {noShow && <span className="text-[10px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded">No-show</span>}
                </div>
                {r.isMember ? (
                  <div className="flex gap-1.5 shrink-0" role="group" aria-label={`Attendance for ${r.name}`}>
                    {[['PRESENT', '✓ Present', 'bg-emerald-500 text-slate-950 border-emerald-500'], ['ABSENT', '✕ Absent', 'bg-rose-500 text-white border-rose-500']].map(([value, label, on]) => {
                      const selected = r.status === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={selected}
                          disabled={busy}
                          onClick={() => run(() => onMark(r.userId, selected ? null : value))}
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition-all disabled:opacity-50 ${
                            selected ? on : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <span className="text-[10px] text-slate-500 italic">No longer in the club</span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {isOpen && unmatched.length > 0 && (
        <p className="text-[11px] text-amber-300/90">
          Not on the club roster, so not on the register: {unmatched.join(', ')}. Pick players from the roster when naming them in a net lane.
        </p>
      )}
    </section>
  );
}
