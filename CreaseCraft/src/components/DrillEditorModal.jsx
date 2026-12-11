import { useState } from 'react';
import { CATEGORIES, ROLE_TAGS, LIMITS, validateDrill, drillFields } from '../lib/drillLibrary';

/**
 * Add or edit one drill.
 * Props: drill (existing drill to edit, or null for a new one),
 *        heading (dialog title), showRoles (club drills can be tagged by role),
 *        onSave(fields) -> Promise, onClose()
 */
export default function DrillEditorModal({ drill, heading, showRoles = true, onSave, onClose }) {
  const [form, setForm] = useState({
    title: drill?.title || '',
    category: drill?.category || '',
    reps: drill?.reps || '',
    desc: drill?.desc || '',
    videoUrl: drill?.videoUrl || '',
    roles: Array.isArray(drill?.roles) ? drill.roles : [],
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }));
  const toggleRole = (key) => setForm(f => ({
    ...f,
    roles: f.roles.includes(key) ? f.roles.filter(r => r !== key) : [...f.roles, key],
  }));

  const submit = async (e) => {
    e.preventDefault();
    const problem = validateDrill(form);
    if (problem) { setError(problem); return; }
    setBusy(true);
    setError('');
    try {
      const fields = drillFields(form);
      await onSave(showRoles ? fields : { ...fields, roles: [] });
    } catch {
      setError("Couldn't save this drill. Check your connection and try again.");
      setBusy(false);
    }
  };

  const field = 'w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-emerald-500';
  const label = 'text-[10px] text-slate-400 font-bold uppercase block mb-1';

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[60] flex items-end sm:items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drill-editor-title"
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center border-b border-slate-800 pb-3">
          <h3 id="drill-editor-title" className="font-extrabold text-base text-white">{heading}</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white font-bold text-xs">✕ Close</button>
        </div>

        <form onSubmit={submit} noValidate className="space-y-4">
          <div>
            <label htmlFor="drill-title" className={label}>Drill name</label>
            <input id="drill-title" type="text" maxLength={LIMITS.titleMax} value={form.title} onChange={set('title')} placeholder="e.g. Side plank" className={`${field} font-semibold`} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="drill-category" className={label}>Category</label>
              <select id="drill-category" value={form.category} onChange={set('category')} className={field}>
                <option value="">Choose…</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="drill-reps" className={label}>Sets / reps</label>
              <input id="drill-reps" type="text" maxLength={LIMITS.repsMax} value={form.reps} onChange={set('reps')} placeholder="e.g. 3 × 12" className={field} />
            </div>
          </div>

          <div>
            <label htmlFor="drill-desc" className={label}>How to do it</label>
            <textarea id="drill-desc" rows={3} maxLength={LIMITS.descMax} value={form.desc} onChange={set('desc')} placeholder="Short coaching points" className={field} />
          </div>

          <div>
            <label htmlFor="drill-video" className={label}>Video link (optional)</label>
            <input id="drill-video" type="url" inputMode="url" value={form.videoUrl} onChange={set('videoUrl')} placeholder="https://…" className={field} />
          </div>

          {showRoles && (
            <fieldset>
              <legend className={label}>Best for (optional)</legend>
              <div className="flex flex-wrap gap-1.5">
                {ROLE_TAGS.map(t => (
                  <label key={t.key} className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${form.roles.includes(t.key) ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50' : 'bg-slate-950 text-slate-400 border-slate-800'}`}>
                    <input type="checkbox" className="sr-only" checked={form.roles.includes(t.key)} onChange={() => toggleRole(t.key)} />
                    {t.label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {error && <p role="alert" className="text-xs text-rose-400 font-semibold">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-300 border border-slate-700">Cancel</button>
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl text-xs font-black bg-emerald-500 text-slate-950 disabled:opacity-50">
              {busy ? 'Saving…' : 'Save drill'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
