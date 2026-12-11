import { useState } from 'react';
import { CATEGORIES, ROLE_TAGS, ALL_SQUADS, STARTER_DRILLS } from '../lib/drillLibrary';
import DrillEditorModal from './DrillEditorModal';

/**
 * The club's drills library and its weekly drills (for members with manage_drills).
 * Props: club ({ id, squads, drillAssignments }), drills (this club's drill docs),
 *        onCreate(fields), onUpdate(id, fields), onDelete(id), onAddStarter(),
 *        onSaveAssignments(next)   — all return Promises
 */
export default function ClubDrillsLibrary({ club, drills, onCreate, onUpdate, onDelete, onAddStarter, onSaveAssignments }) {
  const [filter, setFilter] = useState('All');
  const [editor, setEditor] = useState(null); // { drill } (drill null = new)
  const [target, setTarget] = useState(ALL_SQUADS);
  const [busy, setBusy] = useState(false);

  const squads = Array.isArray(club.squads) ? club.squads : [];
  const assignments = club.drillAssignments || {};
  const targetName = (key) => key === ALL_SQUADS ? 'Whole club' : (squads.find(s => s.id === key)?.name || 'Old squad');
  const sorted = [...drills].sort((a, b) =>
    CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.title.localeCompare(b.title));
  const shown = filter === 'All' ? sorted : sorted.filter(d => d.category === filter);
  const assignedTo = (id) => Object.keys(assignments).filter(k => (assignments[k] || []).includes(id));
  const targetList = assignments[target] || [];

  const run = async (fn) => {
    setBusy(true);
    try { await fn(); } finally { setBusy(false); }
  };

  const toggleWeekly = (id) => {
    const list = targetList.includes(id) ? targetList.filter(x => x !== id) : [...targetList, id];
    return run(() => onSaveAssignments({ ...assignments, [target]: list }));
  };

  const remove = (d) => {
    if (!window.confirm(`Delete "${d.title}" from the club library? Players will no longer see it.`)) return;
    return run(() => onDelete(d.id));
  };

  const roleLabel = (key) => ROLE_TAGS.find(t => t.key === key)?.label;

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="font-extrabold text-lg text-white">Drills Library</h2>
          <p className="text-xs text-slate-400 mt-1">Drills your players can follow. Choose this week's drills for the whole club or for each squad; players see them in their checklist.</p>
        </div>
        <button type="button" onClick={() => setEditor({ drill: null })} className="px-4 py-2 rounded-xl text-xs font-black bg-emerald-500 text-slate-950">+ New drill</button>
      </div>

      {drills.length === 0 ? (
        <div className="bg-slate-900 border border-dashed border-slate-700 rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm text-slate-300 font-bold">Your club library is empty.</p>
          <p className="text-xs text-slate-400">Start with a ready-made set of {STARTER_DRILLS.length} cricket drills (pre-hab, strength, mobility, skills and recovery). You can edit or delete any of them afterwards.</p>
          <button type="button" disabled={busy} onClick={() => run(onAddStarter)} className="px-4 py-2 rounded-xl text-xs font-black bg-sky-500 text-slate-950 disabled:opacity-50">
            {busy ? 'Adding…' : `Add starter drills (${STARTER_DRILLS.length})`}
          </button>
        </div>
      ) : (
        <>
          <section aria-label="This week's drills" className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-slate-200">This week's drills</h3>
              <label className="flex items-center gap-2 text-xs text-slate-400">
                For
                <select aria-label="Weekly drills for" value={target} onChange={(e) => setTarget(e.target.value)} className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-white">
                  <option value={ALL_SQUADS}>Whole club</option>
                  {squads.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
            </div>
            <p className="text-[11px] text-slate-500">
              Tick the drills for <b className="text-slate-300">{targetName(target)}</b>. Players see the whole-club drills plus their own squad's. The list stays until you change it.
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {sorted.map(d => (
                <li key={d.id}>
                  <label className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer ${targetList.includes(d.id) ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200' : 'bg-slate-950 border-slate-800 text-slate-300'}`}>
                    <input type="checkbox" disabled={busy} checked={targetList.includes(d.id)} onChange={() => toggleWeekly(d.id)} className="accent-emerald-500 h-4 w-4" />
                    <span className="font-semibold truncate">{d.title}</span>
                    <span className="ml-auto text-[9px] text-slate-500 shrink-0">{d.category}</span>
                  </label>
                </li>
              ))}
            </ul>
            <p data-testid="weekly-count" className="text-[11px] text-slate-400">{targetList.filter(id => drills.some(d => d.id === id)).length} chosen for {targetName(target)}</p>
          </section>

          <section aria-label="All club drills" className="space-y-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
              {['All', ...CATEGORIES].map(c => (
                <button key={c} type="button" aria-pressed={filter === c} onClick={() => setFilter(c)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border ${filter === c ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50' : 'bg-slate-950 text-slate-400 border-slate-800'}`}>
                  {c}
                </button>
              ))}
            </div>
            {shown.length === 0 && <p className="text-xs text-slate-500">No drills in this category yet.</p>}
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {shown.map(d => (
                <li key={d.id} data-testid="club-drill" className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-bold text-slate-100">{d.title}</span>
                    <span className="text-[9px] bg-slate-950 px-2 py-0.5 rounded text-slate-400 font-semibold border border-slate-800 shrink-0">{d.category}</span>
                  </div>
                  {d.reps && <p className="text-[11px] font-semibold text-emerald-300">{d.reps}</p>}
                  {d.desc && <p className="text-[11px] text-slate-400">{d.desc}</p>}
                  <div className="flex flex-wrap gap-1">
                    {(d.roles || []).map(r => roleLabel(r) && <span key={r} className="text-[9px] px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/20">{roleLabel(r)}</span>)}
                    {assignedTo(d.id).map(k => <span key={k} className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">This week: {targetName(k)}</span>)}
                  </div>
                  <div className="flex items-center gap-3 pt-1">
                    {d.videoUrl && <a href={d.videoUrl} target="_blank" rel="noopener noreferrer" className="text-[11px] font-bold text-sky-400 hover:underline">▶ Watch</a>}
                    <button type="button" onClick={() => setEditor({ drill: d })} className="text-[11px] font-bold text-slate-300 hover:text-white">Edit</button>
                    <button type="button" disabled={busy} aria-label={`Delete ${d.title}`} onClick={() => remove(d)} className="text-[11px] font-bold text-rose-400 hover:text-rose-300">Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {editor && (
        <DrillEditorModal
          drill={editor.drill}
          heading={editor.drill ? '✏️ Edit Club Drill' : '➕ New Club Drill'}
          onSave={async (fields) => {
            if (editor.drill) await onUpdate(editor.drill.id, fields);
            else await onCreate(fields);
            setEditor(null);
          }}
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
}
