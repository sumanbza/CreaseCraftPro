// Session attendance: what actually happened at a club training session,
// recorded by coaches (attendance/{planId}_{userId}, status PRESENT | ABSENT).
// It is kept separate from poll_responses, which hold the player's own RSVP,
// so "said Attending, was Absent" (a no-show) stays visible.
import { getMyPartOfPlan, normaliseName } from './planVisibility';

export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT'];

export const attendanceId = (planId, userId) => `${planId}_${userId}`;

const squadsOf = (m) => (Array.isArray(m?.squadIds) ? m.squadIds : [m?.squadIds]).filter(Boolean);

// Club members a session was meant for: members of a squad assigned to one of
// its zones or net lanes, and players named in a net lane.
export function expectedMembers(plan, clubMemberships) {
  return clubMemberships.filter(m =>
    getMyPartOfPlan(plan, { squadIds: squadsOf(m), name: m.userName || '' }).visible
  );
}

// Names typed into net lanes that don't match any club member, so they can't
// be put on the register.
export function unmatchedLaneNames(plan, clubMemberships) {
  const lanes = plan?.timeSlots?.[0]?.netLanes || [];
  const known = new Set(clubMemberships.map(m => normaliseName(m.userName)).filter(Boolean));
  const names = new Map();
  for (const lane of lanes) {
    for (const field of [lane.batters, lane.bowlersText]) {
      for (const raw of (typeof field === 'string' ? field : '').split(',')) {
        const key = normaliseName(raw);
        if (key && !known.has(key) && !names.has(key)) names.set(key, raw.replace(/\([^)]*\)/g, '').trim());
      }
    }
  }
  return [...names.values()];
}

// Suggested status from the player's poll answer, used by "Fill from poll".
export const statusFromPoll = (pollStatus) =>
  pollStatus === 'ATTENDING' ? 'PRESENT' : pollStatus === 'DECLINED' ? 'ABSENT' : null;

// One row per club member: sessions marked, present, absent, attendance %,
// and no-shows (answered Attending in the poll but marked Absent).
export function summariseAttendance(clubMemberships, records, pollResponses) {
  const pollByKey = new Map(pollResponses.map(p => [attendanceId(p.planId, p.userId), p.status]));
  return clubMemberships
    .map(m => {
      const mine = records.filter(r => r.userId === m.userId);
      const present = mine.filter(r => r.status === 'PRESENT').length;
      const absent = mine.filter(r => r.status === 'ABSENT').length;
      const noShows = mine.filter(r => r.status === 'ABSENT' && pollByKey.get(attendanceId(r.planId, r.userId)) === 'ATTENDING').length;
      const marked = present + absent;
      return {
        userId: m.userId,
        name: m.userName || 'Member',
        squadIds: squadsOf(m),
        marked,
        present,
        absent,
        noShows,
        percent: marked ? Math.round((present / marked) * 100) : null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

// A member's own attendance in one club: { marked, present, percent }.
export function ownAttendance(records, userId, clubId) {
  const mine = records.filter(r => r.userId === userId && r.clubId === clubId);
  const present = mine.filter(r => r.status === 'PRESENT').length;
  return { marked: mine.length, present, percent: mine.length ? Math.round((present / mine.length) * 100) : null };
}
