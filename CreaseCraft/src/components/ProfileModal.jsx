import { useState } from 'react';
import { ROLE_OPTIONS, BOWLING_ARM_OPTIONS, BATTING_HAND_OPTIONS, NAME_MAX, normaliseArm, isSpinRole, validateProfile } from '../lib/profile';

/**
 * Edit your own player profile.
 * Props: profile ({ name, email, discipline, bowlingArm, battingHand }),
 *        onSave(patch) -> Promise, onClose()
 */
export default function ProfileModal({ profile, onSave, onClose }) {
  const [form, setForm] = useState({
    name: profile?.name || '',
    discipline: ROLE_OPTIONS.includes(profile?.discipline) ? profile.discipline : 'Fast Bowler',
    bowlingArm: normaliseArm(profile?.bowlingArm) || 'Right-arm',
    battingHand: BATTING_HAND_OPTIONS.includes(profile?.battingHand) ? profile.battingHand : 'Right-handed',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const problem = validateProfile(form);
    if (problem) { setError(problem); return; }
    setBusy(true);
    setError('');
    try {
      await onSave({ ...form, name: form.name.trim() });
    } catch {
      setError("Couldn't save your profile. Check your connection and try again.");
      setBusy(false);
    }
  };

  const field = 'w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-emerald-500';
  const label = 'text-[10px] text-slate-400 font-bold uppercase block mb-1';

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-end sm:items-center justify-center p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-title"
        className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center border-b border-slate-800 pb-3">
          <h3 id="profile-title" className="font-extrabold text-base text-white">👤 My Profile</h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white font-bold text-xs">✕ Close</button>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor="profile-name" className={label}>Full name</label>
            <input id="profile-name" type="text" value={form.name} maxLength={NAME_MAX} onChange={set('name')} className={field} />
          </div>

          <div>
            <span className={label}>Email</span>
            <p className="text-xs text-slate-300 px-1">{profile?.email || '—'}</p>
          </div>

          <div>
            <label htmlFor="profile-role" className={label}>Playing role</label>
            <select id="profile-role" value={form.discipline} onChange={set('discipline')} className={field}>
              {ROLE_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
            </select>
            <p className="text-[11px] text-slate-400 mt-1">
              {isSpinRole(form.discipline)
                ? 'Your injury-risk meter will use spin-bowling workload limits.'
                : 'Your injury-risk meter will use pace-bowling workload limits.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="profile-arm" className={label}>Bowling arm</label>
              <select id="profile-arm" value={form.bowlingArm} onChange={set('bowlingArm')} className={field}>
                {BOWLING_ARM_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="profile-bat" className={label}>Batting</label>
              <select id="profile-bat" value={form.battingHand} onChange={set('battingHand')} className={field}>
                {BATTING_HAND_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
          </div>

          {error && <p role="alert" className="text-xs font-bold text-rose-400">⚠️ {error}</p>}

          <div className="flex items-center gap-3 pt-1">
            <button type="button" onClick={onClose} className="w-1/3 bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 font-bold text-xs py-3 rounded-xl">Cancel</button>
            <button type="submit" disabled={busy} className="w-2/3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs py-3 rounded-xl disabled:opacity-60">
              {busy ? 'Saving…' : 'Save profile'}
            </button>
          </div>
          <p className="text-[11px] text-slate-500">Your name and role are also shown to coaches on your clubs' rosters.</p>
        </form>
      </div>
    </div>
  );
}
