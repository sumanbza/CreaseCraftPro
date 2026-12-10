import { checkedThisWeek } from '../lib/drills';

/**
 * Recommended conditioning & drills, ticked off for the current week.
 * Props: drills ([{ id, title, category, reps, desc }]), drillChecks (saved value),
 *        weekStart ('YYYY-MM-DD' Monday), onToggle(id)
 */
export default function DrillsChecklist({ drills, drillChecks, weekStart, onToggle }) {
  const done = checkedThisWeek(drillChecks, weekStart);
  const count = drills.filter(d => done.has(d.id)).length;

  return (
    <section aria-label="Recommended conditioning and drills" className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-slate-200">Recommended Conditioning & Drills</h3>
          <span data-testid="drills-progress" className={`text-[11px] font-bold px-2 py-0.5 rounded border whitespace-nowrap shrink-0 ${count === drills.length ? 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10' : 'text-slate-300 border-slate-700'}`}>
            {count} of {drills.length} done this week
          </span>
        </div>
        <p className="text-xs text-slate-400 mt-1">Pre-hab and technical routines to complete alongside your workload sessions. Your ticks are saved and reset every Monday.</p>
      </div>

      <ul className="space-y-3">
        {drills.map(drill => {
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
                  <span className="text-[9px] bg-slate-900 px-2 py-0.5 rounded text-slate-400 font-semibold border border-slate-800 shrink-0">{drill.category}</span>
                </span>
                <span className="block text-[11px] text-slate-400 mt-1 pl-6">{drill.reps ? `${drill.reps} · ` : ''}{drill.desc}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
