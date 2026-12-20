/* Player record. Pure helpers; storage is the only browser dependency. */
export const PROFILE_KEY = 'ec:profile:v1';
export const FIGHTERS = ['inferno', 'frost', 'volt', 'terra', 'zephyr', 'umbra'];

export function emptyProfile() {
  return {
    wins: 0,
    losses: 0,
    matches: 0,
    streak: 0,
    bestStreak: 0,
    picks: {},
    winsByFighter: {},
    unlocked: [],
  };
}

// One arcade fight. `clearedLadder` is true only for the fifth win, so a
// variant unlocks once and never on a loss.
export function recordMatch(profile, { fighter, won, clearedLadder = false }) {
  const next = { ...emptyProfile(), ...profile };
  next.picks = { ...next.picks };
  next.winsByFighter = { ...next.winsByFighter };
  next.unlocked = [...(next.unlocked ?? [])];
  next.matches += 1;
  if (won) next.wins += 1;
  else next.losses += 1;
  next.streak = won ? next.streak + 1 : 0;
  next.bestStreak = Math.max(next.bestStreak, next.streak);
  next.picks[fighter] = (next.picks[fighter] ?? 0) + 1;
  if (won) next.winsByFighter[fighter] = (next.winsByFighter[fighter] ?? 0) + 1;
  if (won && clearedLadder && !next.unlocked.includes(fighter)) next.unlocked.push(fighter);
  return next;
}

export function hasVariant(profile, fighter) {
  return (profile?.unlocked ?? []).includes(fighter);
}

export function mostUsed(profile) {
  let best = null;
  let count = 0;
  for (const id of FIGHTERS) {
    const n = profile?.picks?.[id] ?? 0;
    if (n > count) {
      best = id;
      count = n;
    }
  }
  return best;
}

export function loadProfile() {
  try {
    const data = JSON.parse(localStorage.getItem(PROFILE_KEY));
    return data && typeof data === 'object' ? { ...emptyProfile(), ...data } : emptyProfile();
  } catch {
    return emptyProfile();
  }
}

export function saveProfile(profile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {}
}
