import { useState } from 'react';
import { CATEGORIES, LIMITS, groupByCategory } from '../lib/drillLibrary';
import DrillEditorModal from './DrillEditorModal';
import DrillCard from './DrillCard';

/**
 * A player's drills page: browse global, club and own drills, pick drills for
 * this week's checklist, and manage their own private drills.
 * Props: library (drills with source/sourceLabel), setByCoach (Set of ids),
 *        pickedIds (Set of ids), myDrillCount, onTogglePick(id),
 *        onSaveMine(fields, existingId?), onDeleteMine(id)  — Promises
 */
export default function PlayerDrillsLibrary({ library, setByCoach, pickedIds, myDrillCount, onTogglePick, onSaveMine, onDeleteMine }) {
  const [source, setSource] = useState('All');
  const [filter, setFilter] = useState('All');
  const [editor, setEditor] = useState(null); // { drill } (null drill = new)
  const [busy, setBusy] = useState(false);

  const sources = ['All', ...new Set(library.map(d => d.sourceLabel))];
  const shown = library
    .filter(d => (source === 'All' || d.sourceLabel === source) && (filter === 'All' || d.category === filter));
  const inWeek = (id) => setByCoach.has(id) || pickedIds.has(id);
  const weekCount = library.filter(d => inWeek(d.id)).length;
  const full = myDrillCount >= LIMITS.myDrillsMax;

  const run = async (fn) => {
    setBusy(true);
    try { await fn(); } finally { setBusy(false); }
  };
  const chip = (active) => `px-3 py-1.5 rounded-lg text-[11px] font-bold border ${active ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50' : 'bg-slate-950 text-slate-400 border-slate-800'}`;

  return (
    <div className="space-y-5">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="font-extrabold text-lg text-white">Drills</h2>
          <p className="text-xs text-slate-400 mt-1">
            Add drills to your week and they appear in your checklist on the Training Planner. Drills set by your coach are added for you.
            Your own drills are private to you.
          </p>
          <p data-testid="my-week-count" className="text-[11px] font-bold text-emerald-400 mt-2">{weekCount} drills in my week</p>
        </div>
        <button type="button" disabled={full} onClick={() => setEditor({ drill: null })} className="px-4 py-2 rounded-xl text-xs font-black bg-emerald-500 text-slate-950 disabled:opacity-40">
          + Add my own drill
        </button>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Show drills from">
          {sources.map(s => <button key={s} type="button" aria-pressed={source === s} onClick={() => setSource(s)} className={chip(source === s)}>{s === 'My drill' ? 'My drills' : s}</button>)}
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
          {['All', ...CATEGORIES].map(c => <button key={c} type="button" aria-pressed={filter === c} onClick={() => setFilter(c)} className={chip(filter === c).replace(/emerald/g, 'sky')}>{c}</button>)}
        </div>
      </div>

      {shown.length === 0 && <p className="text-xs text-slate-500">{source === 'My drill' ? "You haven't added any drills of your own yet." : 'No drills here.'}</p>}
      {groupByCategory(shown).map(group => (
      <section key={group.category} aria-label={group.category} className="space-y-2">
      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-400">{group.category} <span className="text-slate-600 font-semibold">({group.drills.length})</span></h3>
      <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {group.drills.map(d => (
          <DrillCard key={d.id} drill={d} testId="player-drill" sourceLabel={d.sourceLabel}>
            {setByCoach.has(d.id) ? (
              <span className="text-[11px] font-bold text-emerald-300">✓ Set by your coach this week</span>
            ) : (
              <button type="button" disabled={busy} aria-pressed={pickedIds.has(d.id)} aria-label={`${pickedIds.has(d.id) ? 'Remove from my week' : 'Add to my week'}: ${d.title}`}
                onClick={() => run(() => onTogglePick(d.id))}
                className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${pickedIds.has(d.id) ? 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10' : 'text-slate-200 border-slate-700 hover:border-slate-500'}`}>
                {pickedIds.has(d.id) ? '✓ In my week' : '+ Add to my week'}
              </button>
            )}
            {d.source === 'mine' && (
              <>
                <button type="button" onClick={() => setEditor({ drill: d })} className="text-[11px] font-bold text-slate-300 hover:text-white">Edit</button>
                <button type="button" disabled={busy} aria-label={`Delete ${d.title}`}
                  onClick={() => { if (window.confirm(`Delete your drill "${d.title}"?`)) run(() => onDeleteMine(d.id)); }}
                  className="text-[11px] font-bold text-rose-400">Delete</button>
              </>
            )}
          </DrillCard>
        ))}
      </ul>
      </section>
      ))}
      <p className="text-[11px] text-slate-500">{myDrillCount} of {LIMITS.myDrillsMax} own drills used.</p>

      {editor && (
        <DrillEditorModal
          drill={editor.drill}
          heading={editor.drill ? '✏️ Edit My Drill' : '➕ Add My Drill'}
          showRoles={false}
          onSave={async (fields) => {
            await onSaveMine(fields, editor.drill?.id);
            setEditor(null);
          }}
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
}
