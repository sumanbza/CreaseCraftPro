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

// The date a record counts for: the session's current date (if the plan still
// exists and was moved), else the date saved when it was marked.
export const recordDate = (record, planDates) => planDates?.get(record.planId) || record.sessionDate || '';

// One row per player for a period: sessions marked, present, absent,
// attendance % and no-shows (answered Attending in the poll but marked Absent).
// Squads come from what was saved with each mark (squads at the time), falling
// back to the member's current squads for older marks. Players who have since
// left the club still appear if they were marked in the period.
//
// options: { from, to ('YYYY-MM-DD' or empty), squadFilter ('ALL' | squadId), planDates: Map(planId -> date) }
export function summariseAttendance(clubMemberships, records, pollResponses, options = {}) {
  const { from = '', to = '', squadFilter = 'ALL', planDates } = options;
  const pollByKey = new Map(pollResponses.map(p => [attendanceId(p.planId, p.userId), p.status]));
  const inPeriod = records.filter(r => {
    const d = recordDate(r, planDates);
    return (!from || d >= from) && (!to || d <= to);
  });
  const memberBy = new Map(clubMemberships.map(m => [m.userId, m]));
  const userIds = new Set([...memberBy.keys(), ...inPeriod.map(r => r.userId)]);

  return [...userIds]
    .map(userId => {
      const member = memberBy.get(userId);
      const mine = inPeriod.filter(r => r.userId === userId);
      const snapshots = mine.filter(r => Array.isArray(r.squadIds));
      const squadIds = snapshots.length
        ? [...new Set(snapshots.flatMap(r => r.squadIds))]
        : squadsOf(member);
      const present = mine.filter(r => r.status === 'PRESENT').length;
      const absent = mine.filter(r => r.status === 'ABSENT').length;
      const noShows = mine.filter(r => r.status === 'ABSENT' && pollByKey.get(attendanceId(r.planId, r.userId)) === 'ATTENDING').length;
      const marked = present + absent;
      const savedName = [...mine].reverse().find(r => r.userName)?.userName;
      return {
        userId,
        name: member?.userName || savedName || 'Former member',
        isMember: !!member,
        squadIds,
        marked,
        present,
        absent,
        noShows,
        percent: marked ? Math.round((present / marked) * 100) : null,
      };
    })
    .filter(r => squadFilter === 'ALL' || r.squadIds.includes(squadFilter))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// A member's own attendance in one club, optionally limited to a period
// (from/to 'YYYY-MM-DD', using session dates from planDates when available):
// { marked, present, percent }.
export function ownAttendance(records, userId, clubId, { from = '', to = '', planDates } = {}) {
  const mine = records.filter(r => {
    if (r.userId !== userId || r.clubId !== clubId) return false;
    const d = recordDate(r, planDates);
    return (!from || d >= from) && (!to || d <= to);
  });
  const present = mine.filter(r => r.status === 'PRESENT').length;
  return { marked: mine.length, present, percent: mine.length ? Math.round((present / mine.length) * 100) : null };
}
