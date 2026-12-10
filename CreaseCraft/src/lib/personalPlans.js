// Personal training sessions (personal_plans/{id}):
// { userId, title, date 'YYYY-MM-DD', startTime 'HH:MM', endTime 'HH:MM',
//   time (display text, kept for older screens), balls, rpe, notes,
//   activities [string], scope 'PERSONAL', status? ('SKIPPED'), createdAt, updatedAt? }

export const LIMITS = { titleMax: 80, ballsMax: 600, activitiesMax: 10, activityMax: 120, notesMax: 500 };

// Starter templates, picked by default from the player's profile role.
export const TEMPLATES = {
  pace: {
    label: 'Pace bowling',
    title: 'Pace bowling session',
    balls: 36, rpe: 7,
    activities: ['Dynamic warm-up & run-up strides', 'Run-up rhythm drills (6 reps)', 'Target length bowling (18 balls)', 'Yorkers & bouncers (18 balls)', 'Cool-down & rotator cuff band work'],
    notes: '',
  },
  spin: {
    label: 'Spin bowling',
    title: 'Spin bowling session',
    balls: 48, rpe: 6,
    activities: ['Warm-up & wrist/finger mobility', 'Spot bowling to a target (24 balls)', 'Flight & drift variations (12 balls)', 'Variation ball practice (12 balls)', 'Cool-down & shoulder stretches'],
    notes: '',
  },
  batting: {
    label: 'Batting',
    title: 'Batting session',
    balls: 0, rpe: 6,
    activities: ['Warm-up & footwork drills', 'Throwdowns: front-foot drives (30 balls)', 'Short-ball play (20 balls)', 'Running between wickets', 'Cool-down'],
    notes: '',
  },
  keeping: {
    label: 'Wicket-keeping',
    title: 'Wicket-keeping session',
    balls: 0, rpe: 6,
    activities: ['Warm-up & squat mobility', 'Standing-back catching (40 takes)', 'Standing-up to spin (30 takes)', 'Diving & lateral movement', 'Cool-down'],
    notes: '',
  },
  fielding: {
    label: 'Fielding',
    title: 'Fielding session',
    balls: 0, rpe: 6,
    activities: ['Warm-up & sprints', 'Ground fielding & pick-ups', 'High catches', 'Throwing at the stumps', 'Cool-down'],
    notes: '',
  },
  gym: {
    label: 'Gym / conditioning',
    title: 'Gym & conditioning',
    balls: 0, rpe: 6,
    activities: ['Mobility warm-up', 'Lower-body strength', 'Core & anti-rotation', 'Shoulder pre-hab', 'Stretch & recover'],
    notes: '',
  },
  blank: { label: 'Blank', title: '', balls: 0, rpe: 5, activities: [''], notes: '' },
};

export function defaultTemplateFor(profile) {
  const role = String(profile?.discipline || '').toLowerCase();
  if (role.includes('spin')) return 'spin';
  if (role.includes('keeper')) return 'keeping';
  if (role.includes('batter')) return 'batting';
  return 'pace';
}

// Whether the player bowls (balls are optional for those who don't).
export function bowls(profile) {
  const role = String(profile?.discipline || '').toLowerCase();
  const arm = String(profile?.bowlingArm || '').toLowerCase();
  if (arm.includes("doesn't") || arm.includes('does not')) return false;
  return !(role.includes('batter') || role.includes('keeper'));
}

// "16:00" -> "4:00 PM"
export function formatTime(hhmm) {
  if (!/^\d{1,2}:\d{2}$/.test(hhmm || '')) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${suffix}`;
}

export const timeRangeText = (start, end) => [formatTime(start), formatTime(end)].filter(Boolean).join(' – ');

// Older plans stored only free text like "4:00 PM - 5:30 PM".
export function parseTimeRange(text) {
  const parts = String(text || '').match(/(\d{1,2}):(\d{2})\s*(AM|PM)/gi) || [];
  const to24 = (t) => {
    const [, h, m, ap] = t.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
    let hh = Number(h) % 12;
    if (ap.toUpperCase() === 'PM') hh += 12;
    return `${String(hh).padStart(2, '0')}:${m}`;
  };
  return { startTime: parts[0] ? to24(parts[0]) : '', endTime: parts[1] ? to24(parts[1]) : '' };
}

export function durationText(start, end) {
  if (!start || !end) return '';
  const mins = (Number(end.slice(0, 2)) * 60 + Number(end.slice(3))) - (Number(start.slice(0, 2)) * 60 + Number(start.slice(3)));
  if (mins <= 0) return '';
  const h = Math.floor(mins / 60), m = mins % 60;
  return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
}

export function effortLabel(rpe) {
  const r = Number(rpe);
  if (r <= 2) return 'Very easy';
  if (r <= 4) return 'Easy';
  if (r <= 6) return 'Moderate';
  if (r <= 8) return 'Hard';
  if (r === 9) return 'Very hard';
  return 'Maximal';
}

// A number that may legitimately be 0 (never `value || default`).
export const numberOr = (value, fallback) => (Number.isFinite(Number(value)) && value !== '' && value !== null && value !== undefined ? Number(value) : fallback);

// Returns an error message, or null if the session can be saved.
export function validatePlan(p) {
  const title = (p.title || '').trim();
  if (!title) return 'Give the session a title.';
  if (title.length > LIMITS.titleMax) return `Keep the title under ${LIMITS.titleMax} characters.`;
  if (!p.date) return 'Choose a date.';
  if (!p.startTime || !p.endTime) return 'Choose a start and an end time.';
  if (p.endTime <= p.startTime) return 'The end time must be after the start time.';
  const b = Number(p.balls);
  if (p.balls === '' || !Number.isInteger(b) || b < 0 || b > LIMITS.ballsMax) return `Balls must be a whole number from 0 to ${LIMITS.ballsMax}.`;
  const r = Number(p.rpe);
  if (!Number.isInteger(r) || r < 1 || r > 10) return 'Effort must be from 1 to 10.';
  const acts = (p.activities || []).map(a => a.trim()).filter(Boolean);
  if (acts.length > LIMITS.activitiesMax) return `Keep it to ${LIMITS.activitiesMax} activities.`;
  if (acts.some(a => a.length > LIMITS.activityMax)) return `Keep each activity under ${LIMITS.activityMax} characters.`;
  if ((p.notes || '').length > LIMITS.notesMax) return `Keep notes under ${LIMITS.notesMax} characters.`;
  return null;
}

// Fields to save from the form (blank activities dropped).
export function planFields(p) {
  return {
    title: p.title.trim(),
    date: p.date,
    startTime: p.startTime,
    endTime: p.endTime,
    time: timeRangeText(p.startTime, p.endTime),
    balls: Number(p.balls),
    rpe: Number(p.rpe),
    notes: (p.notes || '').trim(),
    activities: (p.activities || []).map(a => a.trim()).filter(Boolean),
  };
}

// The same session one week after the original's date.
export function oneWeekLater(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + 7)).toISOString().slice(0, 10);
}

// ---- Repeat sessions ---------------------------------------------------------
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const MAX_REPEAT_WEEKS = 12;
export const MAX_SERIES = 40;

// 0 = Monday … 6 = Sunday, for a 'YYYY-MM-DD' calendar date.
export function weekdayIndex(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

const addDaysIso = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

// Dates for a weekly repeat: the chosen weekdays, starting from `startDate`
// (never before it), for `weeks` weeks counted from the start date's week.
export function repeatDates(startDate, weekdays, weeks) {
  if (!startDate || !weekdays?.length || weeks < 1) return [startDate].filter(Boolean);
  const monday = addDaysIso(startDate, -weekdayIndex(startDate));
  const dates = [];
  for (let w = 0; w < weeks; w++) {
    for (const wd of [...weekdays].sort((a, b) => a - b)) {
      const d = addDaysIso(monday, w * 7 + wd);
      if (d >= startDate) dates.push(d);
    }
  }
  return dates.slice(0, MAX_SERIES);
}

// ---- My templates (users/{uid}.sessionTemplates) ---------------------------------
export const MAX_MY_TEMPLATES = 20;

export function templateFromForm(name, p) {
  return {
    id: `tpl-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim().slice(0, 40),
    title: (p.title || '').trim(),
    startTime: p.startTime || '',
    endTime: p.endTime || '',
    balls: numberOr(p.balls, 0),
    rpe: numberOr(p.rpe, 6),
    notes: (p.notes || '').trim(),
    activities: (p.activities || []).map(a => a.trim()).filter(Boolean),
  };
}

// ---- Reminders -------------------------------------------------------------------
export const REMINDER_OPTIONS = [
  { value: 0, label: 'No reminder' },
  { value: 30, label: '30 minutes before' },
  { value: 60, label: '1 hour before' },
  { value: 120, label: '2 hours before' },
  { value: 1440, label: 'The day before (same time)' },
];

// When to send the reminder, as an ISO timestamp, from the session's local
// date and start time on this device. null when no reminder is wanted.
export function reminderAtFor(date, startTime, minutesBefore) {
  if (!minutesBefore || !date || !startTime) return null;
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = startTime.split(':').map(Number);
  const start = new Date(y, m - 1, d, hh, mm, 0, 0); // local time
  return new Date(start.getTime() - minutesBefore * 60000).toISOString();
}
