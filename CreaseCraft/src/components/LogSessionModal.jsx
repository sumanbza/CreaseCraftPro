import { useState } from 'react';
import { SESSION_TYPES, PERSONAL, LIMITS, validateLog } from '../lib/workload';

/**
 * Add or edit a workload log.
 * Props: log (existing entry to edit, or null for a new one),
 *        clubs ([{ id, name }] the player may share a log with),
 *        today ('YYYY-MM-DD'), onSave(fields) -> Promise, onClose()
 */
export default function LogSessionModal({ log, clubs, today, onSave, onClose }) {
  const editing = !!log;
  const [form, setForm] = useState({
    date: log?.date || today,
    type: log?.type || 'Nets',
    balls: log ? String(log.balls ?? 0) : '',
    rpe: String(log?.rpe ?? 7),
    soreness: String(log?.soreness ?? 2),
    notes: log?.notes || '',
    clubId: log?.clubId || PERSONAL,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }));

  // A verified planned session keeps its own type label.
  const typeOptions = SESSION_TYPES.includes(form.type) ? SESSION_TYPES : [form.type, ...SESSION_TYPES];
  const sharedClub = clubs.find(c => c.id === form.clubId);

  const submit = async (e) => {
    e.preventDefault();
    const problem = validateLog(form, today);
    if (problem) { setError(problem); return; }
    setBusy(true);
    setError('');
    try {
      await onSave({
        date: form.date,
        type: form.type,
        balls: Number(form.balls),
        rpe: Number(form.rpe),
        soreness: Number(form.soreness),
        notes: form.notes.trim(),
        clubId: form.clubId,
      });
    } catch {
      setError("Couldn't save this session. Check your connection and try again.");
      setBusy(false);
    }
  };

  const field = 'w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-emerald-500';
  const label = 'text-[10px] text-slate-400 font-bold uppercase block mb-1';

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-end sm:items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="log-title"
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center border-b border-slate-800 pb-3">
          <h3 id="log-title" className="font-extrabold text-base text-white">{editing ? '✏️ Edit Logged Session' : '➕ Log a Session'}</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white font-bold text-xs">✕ Close</button>
        </div>

        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="log-date" className={label}>Date</label>
              <input id="log-date" type="date" max={today} value={form.date} onChange={set('date')} className={field} />
            </div>
            <div>
              <label htmlFor="log-type" className={label}>Session type</label>
              <select id="log-type" value={form.type} onChange={set('type')} className={field}>
                {typeOptions.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="log-balls" className={label}>Balls bowled</label>
              <input id="log-balls" type="number" inputMode="numeric" min="0" max={LIMITS.ballsMax} value={form.balls} onChange={set('balls')} placeholder="0" className={field} />
            </div>
            <div>
              <label htmlFor="log-rpe" className={label}>Effort (RPE)</label>
              <select id="log-rpe" value={form.rpe} onChange={set('rpe')} className={field}>
                {Array.from({ length: 10 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="log-soreness" className={label}>Soreness</label>
              <select id="log-soreness" value={form.soreness} onChange={set('soreness')} className={field}>
                {Array.from({ length: 11 }, (_, i) => i).map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 -mt-2">Effort: 1 = very easy, 10 = maximal. Soreness: 0 = none, 10 = severe. Enter 0 balls for batting, fielding or gym sessions.</p>

          <div>
            <label htmlFor="log-notes" className={label}>Notes (optional)</label>
            <textarea id="log-notes" rows="2" maxLength={LIMITS.notesMax} value={form.notes} onChange={set('notes')} placeholder="e.g. 2nd XI v Hoppers Crossing, 8 overs" className={field} />
          </div>

          <div>
            <label htmlFor="log-share" className={label}>Visible to</label>
            {editing ? (
              <p className="text-xs text-slate-300 px-1">{sharedClub ? `Me and ${sharedClub.name} coaches` : 'Only me'}</p>
            ) : (
              <>
                <select id="log-share" value={form.clubId} onChange={set('clubId')} className={field}>
                  <option value={PERSONAL}>Only me (personal)</option>
                  {clubs.map(c => <option key={c.id} value={c.id}>Me and {c.name} coaches</option>)}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">Sharing with a club counts the session in its coaches' squad health matrix.</p>
              </>
            )}
          </div>

          {error && <p role="alert" className="text-xs font-bold text-rose-400">⚠️ {error}</p>}

          <div className="flex items-center gap-3 pt-1">
            <button type="button" onClick={onClose} className="w-1/3 bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 font-bold text-xs py-3 rounded-xl">Cancel</button>
            <button type="submit" disabled={busy} className="w-2/3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs py-3 rounded-xl disabled:opacity-60">
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Log session'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
