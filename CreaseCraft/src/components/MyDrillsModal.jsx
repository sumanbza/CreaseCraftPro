import { useState } from 'react';
import { LIMITS, newDrillId } from '../lib/drillLibrary';
import DrillEditorModal from './DrillEditorModal';

/**
 * A player's own private drills (saved on their profile).
 * Props: drills (current list), onSave(nextList) -> Promise, onClose()
 */
export default function MyDrillsModal({ drills, onSave, onClose }) {
  const [editor, setEditor] = useState(null); // { drill } (null drill = new)
  const [error, setError] = useState('');
  const full = drills.length >= LIMITS.myDrillsMax;

  const save = async (next) => {
    setError('');
    try { await onSave(next); }
    catch { setError("Couldn't save your drills. Check your connection and try again."); throw new Error('save failed'); }
  };

  const remove = (d) => {
    if (!window.confirm(`Delete your drill "${d.title}"?`)) return;
    save(drills.filter(x => x.id !== d.id)).catch(() => {});
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-end sm:items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="my-drills-title"
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center border-b border-slate-800 pb-3">
          <h3 id="my-drills-title" className="font-extrabold text-base text-white">🏋️ My Drills</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white font-bold text-xs">✕ Close</button>
        </div>
        <p className="text-xs text-slate-400">Your own drills appear in your weekly checklist and when planning a session. Only you can see them.</p>

        {drills.length === 0 ? (
          <p className="text-xs text-slate-500">You haven't added any drills yet.</p>
        ) : (
          <ul className="space-y-2">
            {drills.map(d => (
              <li key={d.id} className="flex items-center gap-2 p-3 rounded-xl border border-slate-800 bg-slate-950">
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-slate-100 truncate">{d.title}</span>
                  <span className="block text-[10px] text-slate-500">{d.category}{d.reps ? ` · ${d.reps}` : ''}</span>
                </span>
                <button type="button" onClick={() => setEditor({ drill: d })} className="ml-auto text-[11px] font-bold text-slate-300 hover:text-white">Edit</button>
                <button type="button" aria-label={`Delete ${d.title}`} onClick={() => remove(d)} className="text-[11px] font-bold text-rose-400">Delete</button>
              </li>
            ))}
          </ul>
        )}

        {error && <p role="alert" className="text-xs text-rose-400 font-semibold">{error}</p>}

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">{drills.length} of {LIMITS.myDrillsMax}</span>
          <button type="button" disabled={full} onClick={() => setEditor({ drill: null })} className="px-4 py-2 rounded-xl text-xs font-black bg-emerald-500 text-slate-950 disabled:opacity-40">+ Add my drill</button>
        </div>
      </div>

      {editor && (
        <DrillEditorModal
          drill={editor.drill}
          heading={editor.drill ? '✏️ Edit My Drill' : '➕ Add My Drill'}
          showRoles={false}
          onSave={async (fields) => {
            const next = editor.drill
              ? drills.map(x => x.id === editor.drill.id ? { ...x, ...fields } : x)
              : [...drills, { id: newDrillId(), ...fields }];
            await save(next);
            setEditor(null);
          }}
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
}
