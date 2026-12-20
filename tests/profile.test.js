import { describe, expect, it } from 'vitest';
import { emptyProfile, recordMatch, hasVariant, mostUsed } from '../public/profile.js';

describe('arcade record and variant unlock', () => {
  it('unlocks a variant only after the fifth ladder win', () => {
    let profile = emptyProfile();
    for (let i = 0; i < 4; i++) profile = recordMatch(profile, { fighter: 'inferno', won: true });
    expect(hasVariant(profile, 'inferno')).toBe(false);
    profile = recordMatch(profile, { fighter: 'inferno', won: true, clearedLadder: true });
    expect(hasVariant(profile, 'inferno')).toBe(true);
    expect(hasVariant(profile, 'frost')).toBe(false);
  });

  it('never unlocks on a lost final fight and breaks the streak', () => {
    let profile = emptyProfile();
    profile = recordMatch(profile, { fighter: 'frost', won: true });
    profile = recordMatch(profile, { fighter: 'frost', won: true });
    expect(profile.bestStreak).toBe(2);
    profile = recordMatch(profile, { fighter: 'frost', won: false, clearedLadder: true });
    expect(hasVariant(profile, 'frost')).toBe(false);
    expect(profile.streak).toBe(0);
    expect(profile.losses).toBe(1);
  });

  it('counts wins per fighter and reports the most used one', () => {
    let profile = emptyProfile();
    profile = recordMatch(profile, { fighter: 'volt', won: true });
    profile = recordMatch(profile, { fighter: 'volt', won: false });
    profile = recordMatch(profile, { fighter: 'terra', won: true });
    expect(profile.winsByFighter).toEqual({ volt: 1, terra: 1 });
    expect(profile.matches).toBe(3);
    expect(mostUsed(profile)).toBe('volt');
    expect(mostUsed(emptyProfile())).toBe(null);
  });
});
