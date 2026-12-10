import { useState } from 'react';
import {
  TEMPLATES, LIMITS, defaultTemplateFor, bowls, parseTimeRange, durationText,
  effortLabel, numberOr, validatePlan, planFields,
} from '../lib/personalPlans';

const DEFAULT_START = '16:00';
const DEFAULT_END = '17:30';

function initialForm(plan, profile, today) {
  if (plan) {
    const parsed = parseTimeRange(plan.time);
    return {
      title: plan.title || '',
      date: plan.date || today,
      startTime: plan.startTime || parsed.startTime || DEFAULT_START,
      endTime: plan.endTime || parsed.endTime || DEFAULT_END,
      balls: String(numberOr(plan.balls, 0)),
      rpe: String(numberOr(plan.rpe, 6)),
      notes: plan.notes || '',
      activities: Array.isArray(plan.activities) && plan.activities.some(a => a && a.trim()) ? plan.activities.filter(a => a && a.trim()) : [''],
    };
  }
  const t = TEMPLATES[defaultTemplateFor(profile)];
  return {
    title: t.title, date: today, startTime: DEFAULT_START, endTime: DEFAULT_END,
    balls: String(t.balls), rpe: String(t.rpe), notes: t.notes, activities: [...t.activities],
  };
}

/**
 * Plan or edit a personal training session.
 * Props: plan (to edit, or null), profile (role decides the starting template),
 *        drills ([{ id, title, reps }]), today, onSave(fields) -> Promise, onClose()
 */
export default function PersonalSessionModal({ plan, profile, drills, today, onSave, onClose }) {
  const editing = !!plan;
  const [template, setTemplate] = useState(editing ? null : defaultTemplateFor(profile));
  const [form, setForm] = useState(() => initialForm(plan, profile, today));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }));
  const playerBowls = bowls(profile);

  const applyTemplate = (key) => {
    const t = TEMPLATES[key];
    setTemplate(key);
    setForm(f => ({ ...f, title: t.title, balls: String(t.balls), rpe: String(t.rpe), notes: t.notes, activities: [...t.activities] }));
    setError('');
  };

  const setActivity = (i, value) => setForm(f => ({ ...f, activities: f.activities.map((a, j) => (j === i ? value : a)) }));
  const removeActivity = (i) => setForm(f => ({ ...f, activities: f.activities.length > 1 ? f.activities.filter((_, j) => j !== i) : [''] }));
  const moveActivity = (i, dir) => setForm(f => {
    const a = [...f.activities];
    const j = i + dir;
    if (j < 0 || j >= a.length) return f;
    [a[i], a[j]] = [a[j], a[i]];
    return { ...f, activities: a };
  });
  const addActivity = (text = '') => setForm(f => {
    if (f.activities.length >= LIMITS.activitiesMax) return f;
    // Fill a trailing empty row first when adding from the drills library.
    if (text && f.activities.length && !f.activities[f.activities.length - 1].trim()) {
      return { ...f, activities: [...f.activities.slice(0, -1), text] };
    }
    return { ...f, activities: [...f.activities, text] };
  });

  const submit = async (e) => {
    e.preventDefault();
    const problem = validatePlan(form);
    if (problem) { setError(problem); return; }
    setBusy(true);
    setError('');
    try {
      await onSave(planFields(form));
    } catch {
      setError("Couldn't save this session. Check your connection and try again — your changes are still here.");
      setBusy(false);
    }
  };

  const field = 'w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-emerald-500';
  const label = 'text-[10px] text-slate-400 font-bold uppercase block mb-1';
  const iconBtn = 'h-8 w-8 shrink-0 rounded-lg border border-slate-800 bg-slate-950 text-slate-400 hover:text-white disabled:opacity-30 text-xs font-bold';
  const duration = durationText(form.startTime, form.endTime);

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-start justify-center p-4 overflow-y-auto py-10" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="personal-session-title"
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl p-6 shadow-2xl space-y-4 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center border-b border-slate-800 pb-3">
          <h3 id="personal-session-title" className="font-extrabold text-base text-white">{editing ? '👤 Edit Personal Session' : '👤 Plan a Personal Session'}</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white font-bold text-xs">✕ Close</button>
        </div>

        <form onSubmit={submit} noValidate className="space-y-4">
          {!editing && (
            <fieldset>
              <legend className={label}>Start from a template</legend>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Session template">
                {Object.entries(TEMPLATES).map(([key, t]) => (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={template === key}
                    onClick={() => applyTemplate(key)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                      template === key ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50' : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Picked for your role. Choosing another replaces the title, targets and activities below.</p>
            </fieldset>
          )}

          <div>
            <label htmlFor="ps-title" className={label}>Session title</label>
            <input id="ps-title" type="text" maxLength={LIMITS.titleMax} value={form.title} onChange={set('title')} placeholder="e.g. Tuesday throwdowns" className={`${field} font-semibold`} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="ps-date" className={label}>Date</label>
              <input id="ps-date" type="date" value={form.date} onChange={set('date')} className={field} />
            </div>
            <div>
              <label htmlFor="ps-start" className={label}>Starts</label>
              <input id="ps-start" type="time" step="300" value={form.startTime} onChange={set('startTime')} className={field} />
            </div>
            <div>
              <label htmlFor="ps-end" className={label}>Ends {duration && <span className="normal-case font-normal text-slate-500">· {duration}</span>}</label>
              <input id="ps-end" type="time" step="300" value={form.endTime} onChange={set('endTime')} className={field} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="ps-balls" className={label}>Balls to bowl{playerBowls ? '' : ' (optional)'}</label>
              <input id="ps-balls" type="number" inputMode="numeric" min="0" max={LIMITS.ballsMax} value={form.balls} onChange={set('balls')} className={field} />
              {!playerBowls && <p className="text-[11px] text-slate-500 mt-1">Leave at 0 if you won't be bowling.</p>}
            </div>
            <div>
              <label htmlFor="ps-rpe" className={label}>Planned effort</label>
              <div className="flex items-center gap-3 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5">
                <input
                  id="ps-rpe" type="range" min="1" max="10" step="1" value={form.rpe} onChange={set('rpe')}
                  aria-valuetext={`${form.rpe} out of 10, ${effortLabel(form.rpe)}`}
                  className="flex-grow accent-emerald-500"
                />
                <span data-testid="effort-label" className="text-xs font-bold text-slate-100 w-24 text-right">{form.rpe} · {effortLabel(form.rpe)}</span>
              </div>
            </div>
          </div>

          <fieldset className="space-y-2 bg-slate-950 p-4 rounded-xl border border-slate-800">
            <legend className="text-[10px] text-emerald-400 font-extrabold uppercase px-1">📋 Activities ({form.activities.filter(a => a.trim()).length})</legend>
            <ol className="space-y-2">
              {form.activities.map((act, i) => (
                <li key={i} className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-500 w-5 text-right shrink-0">{i + 1}.</span>
                  <input
                    type="text" value={act} maxLength={LIMITS.activityMax}
                    aria-label={`Activity ${i + 1}`}
                    onChange={(e) => setActivity(i, e.target.value)}
                    placeholder="e.g. Target length bowling (18 balls)"
                    className="flex-grow min-w-0 bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                  />
                  <button type="button" className={iconBtn} onClick={() => moveActivity(i, -1)} disabled={i === 0} aria-label={`Move activity ${i + 1} up`}>↑</button>
                  <button type="button" className={iconBtn} onClick={() => moveActivity(i, 1)} disabled={i === form.activities.length - 1} aria-label={`Move activity ${i + 1} down`}>↓</button>
                  <button type="button" className={`${iconBtn} hover:text-rose-400`} onClick={() => removeActivity(i)} aria-label={`Remove activity ${i + 1}`}>✕</button>
                </li>
              ))}
            </ol>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" onClick={() => addActivity('')} disabled={form.activities.length >= LIMITS.activitiesMax} className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 disabled:opacity-40">+ Add activity</button>
              <select
                aria-label="Add a drill from the library"
                value=""
                onChange={(e) => { const d = drills.find(x => x.id === e.target.value); if (d) addActivity(d.reps ? `${d.title} (${d.reps})` : d.title); }}
                disabled={form.activities.length >= LIMITS.activitiesMax && !!form.activities[form.activities.length - 1].trim()}
                className="bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-slate-300"
              >
                <option value="">+ Add from drills library…</option>
                {drills.map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
              </select>
            </div>
          </fieldset>

          <div>
            <label htmlFor="ps-notes" className={label}>Notes (optional)</label>
            <textarea id="ps-notes" rows="2" maxLength={LIMITS.notesMax} value={form.notes} onChange={set('notes')} placeholder="Focus for this session" className={field} />
          </div>

          {error && <p role="alert" className="text-xs font-bold text-rose-400">⚠️ {error}</p>}

          <div className="flex items-center gap-3 pt-1">
            <button type="button" onClick={onClose} className="w-1/3 bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 font-bold text-xs py-3 rounded-xl">Cancel</button>
            <button type="submit" disabled={busy} className="w-2/3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs py-3 rounded-xl disabled:opacity-60 disabled:cursor-wait">
              {busy ? 'Saving…' : editing ? 'Save changes' : 'Save personal session ✓'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
