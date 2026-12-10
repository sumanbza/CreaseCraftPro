// Player profile options (users/{uid}: name, discipline, bowlingArm, battingHand).
//
// `discipline` also drives the injury-risk (ACWR) meter: any role containing
// "Spin" uses the spin-bowling limits (see computeUserACWR in App.jsx), so
// keep "Spin" in the spin options' values.

export const ROLE_OPTIONS = [
  'Fast Bowler',
  'Medium Pace Bowler',
  'Spin Bowler',
  'Batter',
  'All-rounder (Pace)',
  'All-rounder (Spin)',
  'Wicket-keeper',
];

export const BOWLING_ARM_OPTIONS = ['Right-arm', 'Left-arm', "Doesn't bowl"];
export const BATTING_HAND_OPTIONS = ['Right-handed', 'Left-handed'];

export const NAME_MAX = 60;

// Older profiles stored the arm as e.g. "Right-Arm Fast".
export function normaliseArm(value) {
  const v = String(value || '').toLowerCase();
  if (v.startsWith('left')) return 'Left-arm';
  if (v.startsWith('right')) return 'Right-arm';
  if (v.includes("doesn't") || v.includes('does not')) return "Doesn't bowl";
  return '';
}

export const isSpinRole = (discipline) => String(discipline || '').toLowerCase().includes('spin');

// One-line summary, e.g. "Spin Bowler · Left-arm · Bats right-handed".
export function profileSummary(profile) {
  const parts = [];
  if (profile?.discipline) parts.push(profile.discipline);
  const arm = normaliseArm(profile?.bowlingArm);
  if (arm && arm !== "Doesn't bowl") parts.push(arm);
  if (profile?.battingHand) parts.push(`Bats ${profile.battingHand.toLowerCase()}`);
  return parts.join(' · ');
}

export function validateProfile({ name }) {
  const trimmed = (name || '').trim();
  if (!trimmed) return 'Enter your name.';
  if (trimmed.length > NAME_MAX) return `Keep your name under ${NAME_MAX} characters.`;
  return null;
}
