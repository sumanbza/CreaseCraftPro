// Drills library.
//
// Club drills:  drills/{id} = { clubId, title, category, reps, desc, videoUrl, roles[], createdBy, createdAt, updatedAt? }
//               readable by club members; written by members with manage_drills.
// Weekly drills: clubs/{id}.drillAssignments = { ALL: [drillId], <squadId>: [drillId] }
//               chosen by members with manage_drills.
// My drills:    users/{uid}.myDrills = [{ id, title, category, reps, desc, videoUrl }], private.
//
// A drill object everywhere: { id, title, category, reps, desc, videoUrl?, roles?, source, sourceLabel }.

export const CATEGORIES = ['Pre-hab', 'Mobility', 'Strength', 'Bowling', 'Batting', 'Fielding', 'Keeping', 'Recovery'];
export const ROLE_TAGS = [
  { key: 'pace', label: 'Pace bowlers' },
  { key: 'spin', label: 'Spin bowlers' },
  { key: 'batting', label: 'Batters' },
  { key: 'keeping', label: 'Keepers' },
];
export const LIMITS = { titleMax: 80, repsMax: 40, descMax: 400, myDrillsMax: 30 };
export const ALL_SQUADS = 'ALL';

// Starter drills a club can add in one go (coaches can edit or delete them).
export const STARTER_DRILLS = [
  { title: 'Shoulder external rotation with band', category: 'Pre-hab', reps: '3 × 12 each arm', roles: ['pace', 'spin'], desc: 'Elbow tucked to your side, rotate the forearm out against a light band. Strengthens the rotator cuff that slows the arm down after release.' },
  { title: 'Band pull-aparts', category: 'Pre-hab', reps: '3 × 15', roles: [], desc: 'Arms straight in front, pull the band apart to your chest and squeeze the shoulder blades. Builds upper-back and shoulder stability.' },
  { title: 'Single-leg balance & reach', category: 'Pre-hab', reps: '3 × 8 each leg', roles: ['pace'], desc: 'Stand on one leg and reach the other foot forward, sideways and back while keeping the knee over the toes. Protects ankles and knees at front-foot landing.' },
  { title: 'Side plank', category: 'Strength', reps: '3 × 30 s each side', roles: [], desc: 'Body in a straight line from head to heels, hips high. Strengthens the side trunk muscles that take load in the bowling action.' },
  { title: 'Dead bug', category: 'Strength', reps: '3 × 10 each side', roles: [], desc: 'Lying on your back, lower opposite arm and leg slowly while keeping your lower back pressed into the floor. Trunk control for batting and bowling.' },
  { title: 'Glute bridge (single leg)', category: 'Strength', reps: '3 × 10 each leg', roles: ['pace'], desc: 'Drive through the heel to lift the hips, pause at the top. Hip strength for a stable front leg and back-foot drive.' },
  { title: 'Walking lunges with rotation', category: 'Strength', reps: '2 × 10 each leg', roles: [], desc: 'Lunge forward and rotate the trunk over the front leg. Combines leg strength with rotation used in batting and bowling.' },
  { title: 'Thoracic spine rotations', category: 'Mobility', reps: '2 × 8 each side', roles: [], desc: 'On all fours, hand behind your head, rotate the elbow down then up to the ceiling. Upper-back mobility, which takes stress off the lower back.' },
  { title: 'Hip flexor stretch (half-kneeling)', category: 'Mobility', reps: '2 × 30 s each side', roles: ['pace'], desc: 'Kneel on one knee, tuck the pelvis and shift forward until you feel the front of the hip stretch. Helps a long stride and an upright action.' },
  { title: 'Wrist & finger mobility', category: 'Mobility', reps: '2 minutes', roles: ['spin', 'keeping'], desc: 'Wrist circles, flexion/extension stretches and finger spreads. Prepares the hands for spin and glovework.' },
  { title: 'Target bowling: hit the cone', category: 'Bowling', reps: '3 overs', roles: ['pace', 'spin'], desc: 'Place a cone on a good length in line with off stump. Count how many of each over land within a stride of it.' },
  { title: 'Run-up rhythm (no ball)', category: 'Bowling', reps: '6 run-ups', roles: ['pace'], desc: 'Full run-up and action without a ball, focusing on a smooth, repeatable approach and hitting your markers.' },
  { title: 'Spin: flight and drift ladder', category: 'Bowling', reps: '2 overs', roles: ['spin'], desc: 'Bowl over a raised string or marker to practise flight; vary pace each ball and note which give the most drift.' },
  { title: 'Throwdowns: front-foot drives', category: 'Batting', reps: '30 balls', roles: ['batting'], desc: 'Partner throws half-volleys; drive with a stable head and full face of the bat, balanced on finish.' },
  { title: 'Bottom-hand-only defence', category: 'Batting', reps: '3 × 10 balls', roles: ['batting'], desc: 'Hold the bat with the bottom hand only and play soft defensive shots to underarm feeds. Teaches soft hands against spin.' },
  { title: 'Ground fielding: attack the ball', category: 'Fielding', reps: '3 × 8 pick-ups', roles: [], desc: 'Run in, pick up cleanly on the throwing side and release quickly to a target. Work both sides.' },
  { title: 'High catches', category: 'Fielding', reps: '15 catches', roles: [], desc: 'Fingers up, eyes on the ball, soft hands under the eyes. Mix in a few on the move.' },
  { title: 'Keeping: standing up to spin', category: 'Keeping', reps: '30 takes', roles: ['keeping'], desc: 'Stay low until the ball pitches, rise with it and give with the hands. Practise both sides of the stumps.' },
  { title: 'Post-session stretch & foam roll', category: 'Recovery', reps: '10 minutes', roles: [], desc: 'Calves, hamstrings, hip flexors and upper back. Easy breathing; no bouncing.' },
];

// Built-in drills shown when a player has nothing from a club or their own list.
export const BUILT_IN_DRILLS = [
  { id: 'd1', title: 'Shoulder Rotator Stability Band Walks', category: 'Pre-hab', reps: '3 sets x 12 reps', desc: 'Protects rotator cuff deceleration muscles during explosive release.' },
  { id: 'd2', title: 'Thoracic Extension & Spinal Twist', category: 'Mobility', reps: '5 mins dynamic', desc: 'Increases thoracic spine mobility to prevent lumbar compression fractures.' },
  { id: 'd3', title: 'Bottom-Hand Soft Isolation Drives', category: 'Batting', reps: '3 sets x 15 balls', desc: 'Teaches soft wrist impact when defending against turning spin deliveries.' },
].map(d => ({ ...d, source: 'builtin', sourceLabel: 'Suggested' }));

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
 * What a player sees:
 *   weekly: drills assigned to them by their clubs + their own drills
 *           (built-in suggestions only when both are empty)
 *   library: everything they can add to a session (club drills, own drills, built-in)
 * memberships: [{ clubId, squadIds }], clubs: [{ id, name, abbreviation, drillAssignments }],
 * clubDrills: [drill docs with clubId], myDrills: [own drills]
 */
export function drillsForPlayer({ memberships, clubs, clubDrills, myDrills }) {
  const clubLabel = (clubId) => {
    const c = clubs.find(x => x.id === clubId);
    return c ? (c.abbreviation || c.code || c.name) : 'Club';
  };
  const club = clubDrills.map(d => ({ ...d, source: 'club', sourceLabel: clubLabel(d.clubId) }));
  const mine = (myDrills || []).map(d => ({ ...d, source: 'mine', sourceLabel: 'My drill' }));

  const assignedIds = new Set();
  for (const m of memberships) {
    const c = clubs.find(x => x.id === m.clubId);
    const squads = (Array.isArray(m.squadIds) ? m.squadIds : [m.squadIds]).filter(Boolean);
    assignedDrillIds(c?.drillAssignments, squads).forEach(id => assignedIds.add(id));
  }
  const assigned = club.filter(d => assignedIds.has(d.id));
  const weekly = assigned.length || mine.length ? [...assigned, ...mine] : BUILT_IN_DRILLS;
  const library = [...club, ...mine, ...BUILT_IN_DRILLS];
  return { weekly, library };
}

export const newDrillId = () => `my-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
