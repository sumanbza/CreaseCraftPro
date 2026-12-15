import { useState } from 'react';
import { CATEGORIES, ALL_SQUADS, GLOBAL_DRILLS } from '../lib/drillLibrary';
import DrillEditorModal from './DrillEditorModal';
import DrillCard from './DrillCard';

const byCategory = (a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.title.localeCompare(b.title);

/**
 * The club's drills (for members with manage_drills) next to the read-only
 * global library, and the club's weekly drills.
 * Props: club ({ id, squads, drillAssignments }), drills (this club's drill docs),
 *        onCreate(fields), onUpdate(id, fields), onDelete(id), onSaveAssignments(next)
 *        — all return Promises
 */
export default function ClubDrillsLibrary({ club, drills, onCreate, onUpdate, onDelete, onSaveAssignments }) {
  const [view, setView] = useState(drills.length ? 'club' : 'global');
  const [filter, setFilter] = useState('All');
  const [editor, setEditor] = useState(null); // { drill } (drill null = new)
  const [target, setTarget] = useState(ALL_SQUADS);
  const [busy, setBusy] = useState(false);
  const [showPicker, setShowPicker] = useState(true);

  const squads = Array.isArray(club.squads) ? club.squads : [];
  // Show a tick straight away: my latest change, until the club's saved
  // weekly drills change (my save arriving, or another coach's edit).
  const saved = club.drillAssignments || {};
  const savedKey = JSON.stringify(saved);
  const [pending, setPending] = useState(null); // { base: savedKey, value }
  const assignments = pending && pending.base === savedKey ? pending.value : saved;
  const targetName = (key) => key === ALL_SQUADS ? 'Whole club' : (squads.find(s => s.id === key)?.name || 'Old squad');
  const clubSorted = [...drills].sort(byCategory);
  const globalSorted = [...GLOBAL_DRILLS].sort(byCategory);
  const known = new Set([...drills, ...GLOBAL_DRILLS].map(d => d.id));
  const assignedTo = (id) => Object.keys(assignments).filter(k => (assignments[k] || []).includes(id));
  const targetList = assignments[target] || [];
  const listed = (view === 'club' ? clubSorted : globalSorted).filter(d => filter === 'All' || d.category === filter);

  const run = async (fn) => {
    setBusy(true);
    try { await fn(); } finally { setBusy(false); }
  };

  const toggleWeekly = (id) => {
    const list = targetList.includes(id) ? targetList.filter(x => x !== id) : [...targetList, id];
    const next = { ...assignments, [target]: list.filter(x => known.has(x)) };
    setPending({ base: savedKey, value: next });
    return run(async () => {
      if (!(await onSaveAssignments(next))) setPending(null); // failed: show the saved list again
    });
  };

  const remove = (d) => {
    if (!window.confirm(`Delete "${d.title}" from the club library? Players will no longer see it.`)) return;
    return run(() => onDelete(d.id));
  };

  const weeklyGroup = (title, list) => list.length > 0 && (
    <div className="space-y-1.5">
      <h4 className="text-[10px] font-bold uppercase text-slate-500">{title}</h4>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {list.map(d => (
          <li key={d.id}>
            <label className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer ${targetList.includes(d.id) ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200' : 'bg-slate-950 border-slate-800 text-slate-300'}`}>
              <input type="checkbox" disabled={busy} checked={targetList.includes(d.id)} onChange={() => toggleWeekly(d.id)} className="accent-emerald-500 h-4 w-4" />
              <span className="font-semibold truncate">{d.title}</span>
              <span className="ml-auto text-[9px] text-slate-500 shrink-0">{d.category}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );

  const tabBtn = (key, label) => (
    <button key={key} type="button" role="tab" aria-selected={view === key} onClick={() => setView(key)}
      className={`px-4 py-2 rounded-lg text-xs font-bold border ${view === key ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50' : 'bg-slate-950 text-slate-400 border-slate-800'}`}>
      {label}
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="font-extrabold text-lg text-white">Drills Library</h2>
          <p className="text-xs text-slate-400 mt-1">Use the global drills or add your club's own. Your club's drills are only seen by your club's members. Choose this week's drills for the whole club or for each squad.</p>
        </div>
        <button type="button" onClick={() => setEditor({ drill: null })} className="px-4 py-2 rounded-xl text-xs font-black bg-emerald-500 text-slate-950">+ New club drill</button>
      </div>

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
        <div className="flex flex-wrap items-center gap-3">
          <span data-testid="weekly-count" className="text-[11px] font-bold text-emerald-400">{targetList.filter(id => known.has(id)).length} chosen for {targetName(target)}</span>
          <button type="button" aria-expanded={showPicker} onClick={() => setShowPicker(v => !v)} className="text-[11px] font-bold text-slate-300 hover:text-white">
            {showPicker ? 'Hide drill list' : 'Choose drills'}
          </button>
        </div>
        {showPicker && (
          <div className="space-y-3">
            {weeklyGroup('Our club drills', clubSorted)}
            {weeklyGroup('Global drills', globalSorted)}
          </div>
        )}
      </section>

      <section aria-label="Drills" className="space-y-3">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Library">
          {tabBtn('club', `Our club drills (${drills.length})`)}
          {tabBtn('global', `Global drills (${GLOBAL_DRILLS.length})`)}
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
          {['All', ...CATEGORIES].map(c => (
            <button key={c} type="button" aria-pressed={filter === c} onClick={() => setFilter(c)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border ${filter === c ? 'bg-sky-500/20 text-sky-300 border-sky-500/50' : 'bg-slate-950 text-slate-400 border-slate-800'}`}>
              {c}
            </button>
          ))}
        </div>
        {view === 'global' && <p className="text-[11px] text-slate-500">Global drills come with the app and can't be changed. Tick them under "This week's drills" to use them.</p>}
        {view === 'club' && drills.length === 0 && (
          <div className="bg-slate-900 border border-dashed border-slate-700 rounded-2xl p-6 text-center space-y-2">
            <p className="text-sm text-slate-300 font-bold">No club drills yet.</p>
            <p className="text-xs text-slate-400">The {GLOBAL_DRILLS.length} global drills are already available to your club. Add your own for anything specific to your club.</p>
          </div>
        )}
        {listed.length === 0 && !(view === 'club' && drills.length === 0) && <p className="text-xs text-slate-500">No drills in this category.</p>}
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {listed.map(d => (
            <DrillCard key={d.id} drill={d} testId={view === 'club' ? 'club-drill' : 'global-drill'}
              badges={assignedTo(d.id).map(k => `This week: ${targetName(k)}`)}>
              {view === 'club' && (
                <>
                  <button type="button" onClick={() => setEditor({ drill: d })} className="text-[11px] font-bold text-slate-300 hover:text-white">Edit</button>
                  <button type="button" disabled={busy} aria-label={`Delete ${d.title}`} onClick={() => remove(d)} className="text-[11px] font-bold text-rose-400 hover:text-rose-300">Delete</button>
                </>
              )}
            </DrillCard>
          ))}
        </ul>
      </section>

      {editor && (
        <DrillEditorModal
          drill={editor.drill}
          heading={editor.drill ? '✏️ Edit Club Drill' : '➕ New Club Drill'}
          onSave={async (fields) => {
            if (editor.drill) await onUpdate(editor.drill.id, fields);
            else { await onCreate(fields); setView('club'); }
            setEditor(null);
          }}
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
}
