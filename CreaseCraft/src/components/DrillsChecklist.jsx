import { checkedThisWeek } from '../lib/drills';
import { groupByCategory } from '../lib/drillLibrary';

/**
 * Recommended conditioning & drills, ticked off for the current week.
 * Props: drills ([{ id, title, category, reps, desc, videoUrl?, sourceLabel? }]),
 *        drillChecks (saved value), weekStart ('YYYY-MM-DD' Monday), onToggle(id),
 *        onManageMine() (optional: opens the Drills page)
 */
export default function DrillsChecklist({ drills, drillChecks, weekStart, onToggle, onManageMine }) {
  const done = checkedThisWeek(drillChecks, weekStart);
  const count = drills.filter(d => done.has(d.id)).length;

  return (
    <section aria-label="Recommended conditioning and drills" className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-slate-200">Recommended Conditioning & Drills</h3>
          <span data-testid="drills-progress" className={`text-[11px] font-bold px-2 py-0.5 rounded border whitespace-nowrap shrink-0 ${count > 0 && count === drills.length ? 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10' : 'text-slate-300 border-slate-700'}`}>
            {count} of {drills.length} done this week
          </span>
        </div>
        <p className="text-xs text-slate-400 mt-1">This week's drills from your coach and the ones you picked. Your ticks are saved and reset every Monday.</p>
        {onManageMine && (
          <button type="button" onClick={onManageMine} className="mt-2 text-[11px] font-bold text-emerald-400 hover:text-emerald-300">Choose drills for my week →</button>
        )}
      </div>

      {drills.length === 0 && <p className="text-xs text-slate-500">No drills this week.</p>}
      <div className="space-y-4">
        {groupByCategory(drills).map(group => (
          <div key={group.category} className="space-y-2">
            <h4 className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{group.category}</h4>
            <ul className="space-y-3">
              {group.drills.map(drill => {
                const checked = done.has(drill.id);
                return (
                  <li key={drill.id}>
                    <label
                      className={`block p-3 rounded-xl border cursor-pointer transition-all ${
                        checked ? 'bg-emerald-500/10 border-emerald-500/40' : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => onToggle(drill.id)}
                            className="accent-emerald-500 rounded h-4 w-4"
                          />
                          <span className={`text-xs font-bold ${checked ? 'line-through text-slate-400' : 'text-slate-100'}`}>{drill.title}</span>
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          {drill.sourceLabel && <span className="text-[9px] px-1.5 py-0.5 rounded text-sky-300 bg-sky-500/10 border border-sky-500/20 font-semibold">{drill.sourceLabel}</span>}
                          <span className="text-[9px] bg-slate-900 px-2 py-0.5 rounded text-slate-400 font-semibold border border-slate-800">{drill.category}</span>
                        </span>
                      </span>
                      <span className="block text-[11px] text-slate-400 mt-1 pl-6">{[drill.reps, drill.desc].filter(Boolean).join(' · ')}</span>
                    </label>
                    {drill.videoUrl && (
                      <a href={drill.videoUrl} target="_blank" rel="noopener noreferrer" className="inline-block mt-1 ml-9 text-[11px] font-bold text-sky-400 hover:underline">▶ Watch video</a>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
