// Weekly drills checklist, saved on the player's profile:
// users/{uid}.drillChecks = { weekStart: 'YYYY-MM-DD' (a Monday), ids: [drill ids] }.
// Ticks from an earlier week don't count, so the list resets every Monday.

// Monday of the week containing `today` ('YYYY-MM-DD', local calendar date).
export function weekStartMonday(today) {
  const [y, m, d] = today.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const sinceMonday = (dt.getUTCDay() + 6) % 7; // Mon=0 … Sun=6
  dt.setUTCDate(dt.getUTCDate() - sinceMonday);
  return dt.toISOString().slice(0, 10);
}

export function checkedThisWeek(drillChecks, weekStart) {
  if (!drillChecks || drillChecks.weekStart !== weekStart || !Array.isArray(drillChecks.ids)) return new Set();
  return new Set(drillChecks.ids);
}

// The saved value after ticking/unticking one drill this week.
export function toggleDrill(drillChecks, id, weekStart) {
  const ids = checkedThisWeek(drillChecks, weekStart);
  if (ids.has(id)) ids.delete(id); else ids.add(id);
  return { weekStart, ids: [...ids].sort() };
}
