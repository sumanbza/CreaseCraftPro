import { useState } from 'react';
import { sortSeasons, validateSeason, formatDate, inRange } from '../lib/seasons';

const EMPTY = { id: null, name: '', startDate: '', endDate: '' };
const newSeasonId = () => `season-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Club seasons manager (Manage Club Settings permission).
 * Props: seasons, plans (club's training plans, to show session counts),
 *        today, onSave(nextSeasons) -> Promise
 */
export default function ClubSeasons({ seasons, plans, today, onSave }) {
  const [draft, setDraft] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const list = sortSeasons(seasons);
  const editing = draft.id !== null;

  const save = async (e) => {
    e.preventDefault();
    const candidate = { ...draft, name: draft.name.trim() };
    const problem = validateSeason(candidate, list);
    if (problem) { setError(problem); return; }
    const next = editing
      ? list.map(s => (s.id === candidate.id ? candidate : s))
      : [...list, { ...candidate, id: newSeasonId() }];
    setBusy(true);
    try {
      await onSave(next);
      setDraft(EMPTY);
      setError('');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (season) => {
    if (!window.confirm(`Delete the season "${season.name}"? Sessions and attendance are kept; they just won't be grouped under this season.`)) return;
    setBusy(true);
    try { await onSave(list.filter(s => s.id !== season.id)); } finally { setBusy(false); }
  };

  return (
    <section aria-label="Club seasons" className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
      <div className="border-b border-slate-800 pb-3">
        <h3 className="font-bold text-sm text-slate-100">🗓️ Club Seasons</h3>
        <p className="text-xs text-slate-400 mt-0.5">
          Sessions are grouped into a season by their date, so attendance can be summarised per season. Seasons can't overlap.
        </p>
      </div>

      {list.length === 0 ? (
        <p className="text-xs text-slate-400 italic">No seasons yet. Add your first one below, e.g. "2025/26 Summer", 1 Oct – 31 Mar.</p>
      ) : (
        <ul className="space-y-2">
          {list.map(s => {
            const count = plans.filter(p => inRange(p.date, s.startDate, s.endDate)).length;
            const isCurrent = inRange(today, s.startDate, s.endDate);
            return (
              <li key={s.id} data-testid={`season-${s.name}`} className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-100">{s.name}</span>
                  {isCurrent && <span className="ml-2 text-[10px] font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-1.5 py-0.5 rounded">Current</span>}
                  <span className="block text-[11px] text-slate-400">
                    {formatDate(s.startDate)} – {formatDate(s.endDate)} · {count} session{count === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button type="button" disabled={busy} onClick={() => { setDraft({ ...s }); setError(''); }} className="text-xs font-bold text-emerald-400 hover:text-emerald-300 px-2 py-1 disabled:opacity-50">✏️ Edit</button>
                  <button type="button" disabled={busy} onClick={() => remove(s)} className="text-xs font-bold text-slate-500 hover:text-rose-400 px-2 py-1 disabled:opacity-50">✕ Delete</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <form onSubmit={save} className="space-y-2 pt-1">
        <span className="text-[10px] text-slate-400 font-bold uppercase block">{editing ? `Edit "${list.find(s => s.id === draft.id)?.name}"` : 'Add a season'}</span>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-2">
          <input
            type="text"
            aria-label="Season name"
            value={draft.name}
            onChange={(e) => setDraft(d => ({ ...d, name: e.target.value }))}
            placeholder="Season name, e.g. 2025/26 Summer"
            className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
          />
          <label className="flex items-center gap-1.5 text-xs text-slate-400">Starts
            <input type="date" aria-label="Season start" value={draft.startDate} onChange={(e) => setDraft(d => ({ ...d, startDate: e.target.value }))} className="bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs text-slate-100" />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-slate-400">Ends
            <input type="date" aria-label="Season end" value={draft.endDate} onChange={(e) => setDraft(d => ({ ...d, endDate: e.target.value }))} className="bg-slate-950 border border-slate-800 rounded-xl p-2 text-xs text-slate-100" />
          </label>
        </div>
        {error && <p role="alert" className="text-xs font-bold text-rose-400">⚠️ {error}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={busy} className="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 font-bold border border-emerald-500/40 text-xs px-4 py-2 rounded-xl transition-all disabled:opacity-50">
            {editing ? 'Save season' : '+ Add Season'}
          </button>
          {editing && (
            <button type="button" onClick={() => { setDraft(EMPTY); setError(''); }} className="text-xs font-bold text-slate-400 hover:text-white px-3">Cancel</button>
          )}
        </div>
      </form>
    </section>
  );
}
