// Club seasons: named date ranges stored on the club document
// (clubs/{id}.seasons = [{ id, name, startDate, endDate }], dates 'YYYY-MM-DD').
// A training session belongs to the season whose range contains its date, so
// nothing is tagged by hand and changing a season's dates regroups sessions.
// Seasons may not overlap, so every session is in at most one season.

export const sortSeasons = (seasons) =>
  [...(Array.isArray(seasons) ? seasons : [])].sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)));

export const inRange = (date, from, to) => !!date && (!from || date >= from) && (!to || date <= to);

export const seasonForDate = (seasons, date) =>
  (Array.isArray(seasons) ? seasons : []).find(s => inRange(date, s.startDate, s.endDate)) || null;

// The season to show by default: the one containing today, else the most
// recent one that has started, else none.
export function defaultSeason(seasons, today) {
  const sorted = sortSeasons(seasons);
  return seasonForDate(sorted, today) || sorted.find(s => s.startDate <= today) || null;
}

// Returns an error message, or null if the season can be saved.
export function validateSeason(candidate, seasons) {
  const name = (candidate.name || '').trim();
  if (!name) return 'Give the season a name.';
  if (!candidate.startDate || !candidate.endDate) return 'Choose a start and an end date.';
  if (candidate.startDate > candidate.endDate) return 'The end date must be on or after the start date.';
  const others = (Array.isArray(seasons) ? seasons : []).filter(s => s.id !== candidate.id);
  if (others.some(s => s.name.trim().toLowerCase() === name.toLowerCase())) return `There is already a season called "${name}".`;
  const clash = others.find(s => candidate.startDate <= s.endDate && s.startDate <= candidate.endDate);
  if (clash) return `Those dates overlap "${clash.name}" (${clash.startDate} to ${clash.endDate}). Seasons can't overlap.`;
  return null;
}

// Human-friendly dates, e.g. "1 Oct 2025".
export const formatDate = (iso) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};
