// Workload logs (logs/{id}): one entry per session a player did.
// { userId, clubId ('club-personal' or a club id), scope ('PERSONAL'|'CLUB'),
//   planId (planned session it completes, or null), date 'YYYY-MM-DD',
//   type, balls, rpe 1-10, soreness 0-10, notes, createdAt, updatedAt? }
// Logs shared with a club are visible to its coaches (health matrix).

export const SESSION_TYPES = ['Nets', 'Match', 'Training session', 'Gym / conditioning', 'Other'];
export const PERSONAL = 'club-personal';
export const LIMITS = { ballsMax: 600, notesMax: 300 };

// Whole days from `from` to `to` (both 'YYYY-MM-DD'), using calendar dates
// only, so time zones and daylight saving can't shift a session to another day.
export function daysBetween(from, to) {
  const toUtc = (iso) => {
    const [y, m, d] = String(iso || '').split('-').map(Number);
    return Date.UTC(y, (m || 1) - 1, d || 1);
  };
  return Math.round((toUtc(to) - toUtc(from)) / 86400000);
}

// Newest first; same day by most recently created.
export const sortLogs = (logs) =>
  [...logs].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))
    || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

// Returns an error message, or null if the entry can be saved.
export function validateLog({ date, balls, rpe, soreness, notes }, today) {
  if (!date) return 'Choose the date of the session.';
  if (date > today) return "The date can't be in the future.";
  const b = Number(balls);
  if (balls === '' || !Number.isInteger(b) || b < 0 || b > LIMITS.ballsMax) return `Balls bowled must be a whole number from 0 to ${LIMITS.ballsMax}.`;
  const r = Number(rpe);
  if (!Number.isInteger(r) || r < 1 || r > 10) return 'Effort (RPE) must be from 1 to 10.';
  const s = Number(soreness);
  if (!Number.isInteger(s) || s < 0 || s > 10) return 'Soreness must be from 0 to 10.';
  if ((notes || '').length > LIMITS.notesMax) return `Keep notes under ${LIMITS.notesMax} characters.`;
  return null;
}
