import { ROLE_TAGS } from '../lib/drillLibrary';

const roleLabel = (key) => ROLE_TAGS.find(t => t.key === key)?.label;

/**
 * One drill shown as a card. Props: drill, testId, badges ([text]),
 * sourceLabel (optional chip), children (action buttons).
 */
export default function DrillCard({ drill: d, testId, badges = [], sourceLabel, children }) {
  return (
    <li data-testid={testId} className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-bold text-slate-100">{d.title}</span>
        <span className="flex items-center gap-1 shrink-0">
          {sourceLabel && <span className="text-[9px] px-1.5 py-0.5 rounded text-sky-300 bg-sky-500/10 border border-sky-500/20 font-semibold">{sourceLabel}</span>}
          <span className="text-[9px] bg-slate-950 px-2 py-0.5 rounded text-slate-400 font-semibold border border-slate-800">{d.category}</span>
        </span>
      </div>
      {d.reps && <p className="text-[11px] font-semibold text-emerald-300">{d.reps}</p>}
      {d.desc && <p className="text-[11px] text-slate-400">{d.desc}</p>}
      {((d.roles || []).length > 0 || badges.length > 0) && (
        <div className="flex flex-wrap gap-1">
          {(d.roles || []).map(r => roleLabel(r) && <span key={r} className="text-[9px] px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/20">{roleLabel(r)}</span>)}
          {badges.map(b => <span key={b} className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">{b}</span>)}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        {d.videoUrl && <a href={d.videoUrl} target="_blank" rel="noopener noreferrer" className="text-[11px] font-bold text-sky-400 hover:underline">▶ Watch</a>}
        {children}
      </div>
    </li>
  );
}
