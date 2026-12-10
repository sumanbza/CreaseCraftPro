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

// ---- Acute:chronic workload ratio (ACWR) -------------------------------------
// Workload units = balls × RPE. Acute = last 7 days (today counts as day 0);
// chronic = last 28 days ÷ 4, never below a floor so a light history doesn't
// inflate the ratio. Spin bowlers get a higher floor and spike limit.
export const ACWR_LOW = 0.8;
export const acwrLimits = (isSpin) => ({ spikeLimit: isSpin ? 2.2 : 1.5, chronicFloor: isSpin ? 300 : 180 });

export function acwrStatus(ratio, spikeLimit) {
  if (ratio > spikeLimit) return 'Spike';
  if (ratio < ACWR_LOW) return 'Underprepared';
  return 'Safe';
}

// ACWR as of a date, counting only sessions on or before it.
export function computeAcwr(logs, asOf, isSpin) {
  const { spikeLimit, chronicFloor } = acwrLimits(isSpin);
  const dated = logs
    .map(l => ({ l, ago: daysBetween(l.date, asOf) }))
    .filter(x => x.l.date && x.ago >= 0);
  const units = (l) => (Number(l.balls) || 0) * (Number(l.rpe) || 1);
  const acute = dated.filter(x => x.ago < 7);
  const chronic = dated.filter(x => x.ago < 28);
  const acuteWorkload = acute.reduce((s, x) => s + units(x.l), 0);
  const chronicSum = chronic.reduce((s, x) => s + units(x.l), 0);
  const chronicWorkload = chronic.length > 0 ? Math.max(chronicFloor, chronicSum / 4) : chronicFloor;
  const ratio = parseFloat((acuteWorkload / chronicWorkload).toFixed(2));
  return {
    ratio,
    acuteWorkload,
    chronicWorkload,
    acuteBalls: acute.reduce((s, x) => s + (Number(x.l.balls) || 0), 0),
    spikeLimit,
    status: acwrStatus(ratio, spikeLimit),
  };
}

const addDays = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
};

// The last `weeks` 7-day blocks ending today, oldest first: balls, sessions and
// the ACWR at the end of each block.
export function weeklyTrend(logs, today, isSpin, weeks = 8) {
  return Array.from({ length: weeks }, (_, i) => {
    const weekEnd = addDays(today, -7 * (weeks - 1 - i));
    const weekStart = addDays(weekEnd, -6);
    const inWeek = logs.filter(l => l.date >= weekStart && l.date <= weekEnd);
    const { ratio, status, spikeLimit } = computeAcwr(logs, weekEnd, isSpin);
    return {
      weekStart,
      weekEnd,
      sessions: inWeek.length,
      balls: inWeek.reduce((s, l) => s + (Number(l.balls) || 0), 0),
      ratio,
      status,
      spikeLimit,
    };
  });
}

// ---- Planning preview ----------------------------------------------------------
// What a planned session would do to the ratio on its date, from the sessions
// already logged. `before` = ratio that day without it, `after` = with it.
// When it would spike, `suggestedBalls` is the most balls (in overs of 6) at
// the same effort that stays within the limit, or 0 if even one over spikes.
export function previewPlannedSession(logs, { date, balls, rpe }, isSpin) {
  const b = Number(balls) || 0;
  const r = Number(rpe) || 1;
  const prior = logs.filter(l => l.date && l.date <= date);
  const before = computeAcwr(prior, date, isSpin);
  const withBalls = (n) => computeAcwr([...prior, { date, balls: n, rpe: r }], date, isSpin);
  const after = withBalls(b);
  let suggestedBalls = null;
  if (after.status === 'Spike') {
    suggestedBalls = 0;
    for (let n = 6; n < b; n += 6) {
      if (withBalls(n).ratio <= after.spikeLimit) suggestedBalls = n; else break;
    }
  }
  return {
    before: before.ratio,
    after: after.ratio,
    status: after.status,
    spikeLimit: after.spikeLimit,
    noLoad: b === 0,
    suggestedBalls,
  };
}
