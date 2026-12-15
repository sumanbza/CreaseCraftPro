// Drills library.
//
// Club drills:  drills/{id} = { clubId, title, category, reps, desc, videoUrl, roles[], createdBy, createdAt, updatedAt? }
//               readable by club members; written by members with manage_drills.
// Weekly drills: clubs/{id}.drillAssignments = { ALL: [drillId], <squadId>: [drillId] }
//               chosen by members with manage_drills.
// My drills:    users/{uid}.myDrills = [{ id, title, category, reps, desc, videoUrl }], private.
// My week:      users/{uid}.myWeekIds = [drill ids] the player picked for their weekly checklist.
// Global drills: GLOBAL_DRILLS below, in the app itself; nobody can add to them from the app.
//
// A drill object everywhere: { id, title, category, reps, desc, videoUrl?, roles?, source, sourceLabel }.

export const CATEGORIES = ['Pre-hab', 'Mobility', 'Strength', 'Bowling', 'Batting', 'Fielding', 'Keeping', 'Recovery'];
export const ROLE_TAGS = [
  { key: 'pace', label: 'Pace bowlers' },
  { key: 'spin', label: 'Spin bowlers' },
  { key: 'batting', label: 'Batters' },
  { key: 'keeping', label: 'Keepers' },
];
export const LIMITS = { titleMax: 80, repsMax: 40, descMax: 400, myDrillsMax: 30, myWeekMax: 40 };
export const ALL_SQUADS = 'ALL';

// Global drills: part of the app, read-only, available to every club and player
// (with or without a club). Only the app owner changes this list, in code; clubs
// and players can never add to it. Ids are permanent: they are saved in weekly
// picks and ticks, so never reuse or change one.
const G = (id, title, category, reps, roles, desc) => ({ id: `g-${id}`, title, category, reps, roles, desc });
export const GLOBAL_DRILLS = [
  // The three original suggested drills keep their ids so existing ticks still count.
  { id: 'd1', title: 'Shoulder rotator stability band walks', category: 'Pre-hab', reps: '3 × 12', roles: ['pace', 'spin'], desc: 'Band around the wrists, walk the hands up and down a wall keeping tension. Protects the rotator cuff muscles that slow the arm after release.' },
  { id: 'd2', title: 'Thoracic extension & spinal twist', category: 'Mobility', reps: '5 minutes', roles: [], desc: 'Extend over a foam roller, then slow seated twists. Upper-back mobility that takes load off the lower back.' },
  { id: 'd3', title: 'Bottom-hand soft drives', category: 'Batting', reps: '3 × 15 balls', roles: ['batting'], desc: 'Bottom hand only, soft wrists, drive along the ground. Teaches soft hands when defending against spin.' },
  G('band-external-rotation', 'Shoulder external rotation with band', 'Pre-hab', '3 × 12 each arm', ['pace', 'spin'], 'Elbow tucked to your side, rotate the forearm out against a light band. Strengthens the rotator cuff that slows the arm down after release.'),
  G('band-pull-aparts', 'Band pull-aparts', 'Pre-hab', '3 × 15', [], 'Arms straight in front, pull the band apart to your chest and squeeze the shoulder blades. Builds upper-back and shoulder stability.'),
  G('single-leg-reach', 'Single-leg balance & reach', 'Pre-hab', '3 × 8 each leg', ['pace'], 'Stand on one leg and reach the other foot forward, sideways and back while keeping the knee over the toes. Protects ankles and knees at front-foot landing.'),
  G('nordic-curls', 'Nordic hamstring lowers', 'Pre-hab', '3 × 5', ['pace'], 'Kneel with ankles held, lower the body forward as slowly as you can, push back up with your hands. Strong hamstrings guard against sprint and run-up strains.'),
  G('calf-raises', 'Single-leg calf raises', 'Pre-hab', '3 × 15 each leg', ['pace'], 'On a step, rise fully onto the toes and lower slowly below the step. Calf and Achilles strength for running between wickets and the run-up.'),
  G('side-plank', 'Side plank', 'Strength', '3 × 30 s each side', [], 'Body in a straight line from head to heels, hips high. Strengthens the side trunk muscles that take load in the bowling action.'),
  G('dead-bug', 'Dead bug', 'Strength', '3 × 10 each side', [], 'Lying on your back, lower opposite arm and leg slowly while keeping your lower back pressed into the floor. Trunk control for batting and bowling.'),
  G('single-leg-bridge', 'Glute bridge (single leg)', 'Strength', '3 × 10 each leg', ['pace'], 'Drive through the heel to lift the hips, pause at the top. Hip strength for a stable front leg and back-foot drive.'),
  G('lunge-rotation', 'Walking lunges with rotation', 'Strength', '2 × 10 each leg', [], 'Lunge forward and rotate the trunk over the front leg. Combines leg strength with rotation used in batting and bowling.'),
  G('copenhagen-plank', 'Copenhagen plank (short lever)', 'Strength', '3 × 20 s each side', ['pace'], 'Side plank with the top knee on a bench and the bottom leg free. Groin strength for the wide stride of fast bowling.'),
  G('med-ball-throw', 'Medicine ball rotational throw', 'Strength', '3 × 6 each side', ['batting', 'pace'], 'Side-on to a wall, rotate from the hips and throw the ball into the wall. Trains the hip-to-shoulder power used in hitting and bowling.'),
  G('thoracic-rotations', 'Thoracic spine rotations', 'Mobility', '2 × 8 each side', [], 'On all fours, hand behind your head, rotate the elbow down then up to the ceiling. Upper-back mobility, which takes stress off the lower back.'),
  G('hip-flexor-stretch', 'Hip flexor stretch (half-kneeling)', 'Mobility', '2 × 30 s each side', ['pace'], 'Kneel on one knee, tuck the pelvis and shift forward until you feel the front of the hip stretch. Helps a long stride and an upright action.'),
  G('wrist-finger', 'Wrist & finger mobility', 'Mobility', '2 minutes', ['spin', 'keeping'], 'Wrist circles, flexion/extension stretches and finger spreads. Prepares the hands for spin and glovework.'),
  G('target-cone', 'Target bowling: hit the cone', 'Bowling', '3 overs', ['pace', 'spin'], 'Place a cone on a good length in line with off stump. Count how many of each over land within a stride of it.'),
  G('run-up-rhythm', 'Run-up rhythm (no ball)', 'Bowling', '6 run-ups', ['pace'], 'Full run-up and action without a ball, focusing on a smooth, repeatable approach and hitting your markers.'),
  G('spin-flight', 'Spin: flight and drift ladder', 'Bowling', '2 overs', ['spin'], 'Bowl over a raised string or marker to practise flight; vary pace each ball and note which give the most drift.'),
  G('yorker-target', 'Yorker practice: shoe target', 'Bowling', '2 overs', ['pace'], 'Place a shoe at the base of the stumps and aim at it. Count hits per over; keep the same action as your stock ball.'),
  G('throwdown-drives', 'Throwdowns: front-foot drives', 'Batting', '30 balls', ['batting'], 'Partner throws half-volleys; drive with a stable head and full face of the bat, balanced on finish.'),
  G('bottom-hand-defence', 'Bottom-hand-only defence', 'Batting', '3 × 10 balls', ['batting'], 'Hold the bat with the bottom hand only and play soft defensive shots to underarm feeds. Teaches soft hands against spin.'),
  G('shadow-batting', 'Shadow batting in front of a mirror', 'Batting', '5 minutes', ['batting'], 'Play each shot slowly without a ball, checking head position, front elbow and balance at the finish.'),
  G('ground-fielding', 'Ground fielding: attack the ball', 'Fielding', '3 × 8 pick-ups', [], 'Run in, pick up cleanly on the throwing side and release quickly to a target. Work both sides.'),
  G('high-catches', 'High catches', 'Fielding', '15 catches', [], 'Fingers up, eyes on the ball, soft hands under the eyes. Mix in a few on the move.'),
  G('reaction-catches', 'Reaction catches off a wall', 'Fielding', '3 × 20 catches', ['keeping'], 'Throw a ball at an uneven wall or rebound net from close range and catch the deflection. Sharpens reactions for slips and close catching.'),
  G('keeping-spin', 'Keeping: standing up to spin', 'Keeping', '30 takes', ['keeping'], 'Stay low until the ball pitches, rise with it and give with the hands. Practise both sides of the stumps.'),
  G('cool-down', 'Post-session stretch & foam roll', 'Recovery', '10 minutes', [], 'Calves, hamstrings, hip flexors and upper back. Easy breathing; no bouncing.'),
].map(d => ({ ...d, videoUrl: '', source: 'global', sourceLabel: 'Global' }));

// Shown in the weekly checklist until a player chooses their own weekly drills.
export const DEFAULT_WEEKLY_IDS = ['d1', 'd2', 'd3'];

const VIDEO_RE = /^https:\/\/[^\s]+$/i;

// Returns an error message, or null if the drill can be saved.
export function validateDrill(d) {
  const title = (d.title || '').trim();
  if (!title) return 'Give the drill a name.';
  if (title.length > LIMITS.titleMax) return `Keep the name under ${LIMITS.titleMax} characters.`;
  if (!CATEGORIES.includes(d.category)) return 'Choose a category.';
  if ((d.reps || '').length > LIMITS.repsMax) return `Keep sets/reps under ${LIMITS.repsMax} characters.`;
  if ((d.desc || '').length > LIMITS.descMax) return `Keep the description under ${LIMITS.descMax} characters.`;
  const v = (d.videoUrl || '').trim();
  if (v && !VIDEO_RE.test(v)) return 'The video link must start with https://';
  return null;
}

export function drillFields(d) {
  return {
    title: d.title.trim(),
    category: d.category,
    reps: (d.reps || '').trim(),
    desc: (d.desc || '').trim(),
    videoUrl: (d.videoUrl || '').trim(),
    roles: Array.isArray(d.roles) ? d.roles.filter(r => ROLE_TAGS.some(t => t.key === r)) : [],
  };
}

// Drill ids assigned to a member: the whole-club list plus their squads' lists.
export function assignedDrillIds(assignments, squadIds) {
  const a = assignments || {};
  const ids = new Set(a[ALL_SQUADS] || []);
  for (const s of squadIds || []) for (const id of a[s] || []) ids.add(id);
  return ids;
}

/**
 * What a player sees.
 *   library: global drills, their own drills, and the club drills their coaches set for them this week.
 *   weekly:  drills set by their coaches (whole club + their squads) plus the
 *            drills they picked for their week (see `picked` below for the
 *            starting picks before a player has chosen any).
 *   setByCoach: ids in `weekly` that come from a coach (the player can't remove them).
 * memberships: [{ clubId, squadIds }], clubs: [{ id, name, abbreviation, drillAssignments }],
 * clubDrills: [drill docs with clubId], myDrills: [own drills], myWeekIds: [ids] | undefined
 */
export function drillsForPlayer({ memberships, clubs, clubDrills, myDrills, myWeekIds }) {
  const clubLabel = (clubId) => {
    const c = clubs.find(x => x.id === clubId);
    return c ? (c.abbreviation || c.code || c.name) : 'Club';
  };
  const club = clubDrills.map(d => ({ ...d, source: 'club', sourceLabel: clubLabel(d.clubId) }));
  const mine = (myDrills || []).map(d => ({ ...d, source: 'mine', sourceLabel: 'My drill' }));
  const all = [...GLOBAL_DRILLS, ...club, ...mine];
  const byId = new Map(all.map(d => [d.id, d]));

  const setByCoach = new Set();
  for (const m of memberships) {
    const c = clubs.find(x => x.id === m.clubId);
    const squads = (Array.isArray(m.squadIds) ? m.squadIds : [m.squadIds]).filter(Boolean);
    // A club can only set global drills or its own drills.
    assignedDrillIds(c?.drillAssignments, squads).forEach(id => {
      const d = byId.get(id);
      if (d && (d.source === 'global' || d.clubId === m.clubId)) setByCoach.add(id);
    });
  }
  // Until a player picks their own week: their own drills, plus the default
  // suggestions when no coach has set drills for them.
  const picked = Array.isArray(myWeekIds) ? myWeekIds
    : [...(setByCoach.size ? [] : DEFAULT_WEEKLY_IDS), ...mine.map(d => d.id)];
  // Players pick from global drills and their own; club drills reach them only when a coach sets them.
  const pickable = (id) => byId.get(id) && byId.get(id).source !== 'club';
  const ids = [...setByCoach, ...picked.filter(id => !setByCoach.has(id) && pickable(id))];
  const weekly = ids.map(id => byId.get(id)).filter(Boolean);
  const library = all.filter(d => d.source !== 'club' || setByCoach.has(d.id));
  return { weekly, library, setByCoach, pickedIds: new Set(picked) };
}

// Drills grouped by category, in CATEGORIES order (anything else last),
// each group sorted by drill name: [{ category, drills }].
export function groupByCategory(drills) {
  const rank = (c) => { const i = CATEGORIES.indexOf(c); return i === -1 ? CATEGORIES.length : i; };
  const sorted = [...drills].sort((a, b) =>
    rank(a.category) - rank(b.category) || (a.category || '').localeCompare(b.category || '') || a.title.localeCompare(b.title));
  const groups = [];
  for (const d of sorted) {
    const category = d.category || 'Other';
    if (groups.length === 0 || groups[groups.length - 1].category !== category) groups.push({ category, drills: [] });
    groups[groups.length - 1].drills.push(d);
  }
  return groups;
}

export const newDrillId = () => `my-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
