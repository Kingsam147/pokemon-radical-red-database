const { calculate } = require('../../../battling/CalculationService');

// Play Rough here maxes at 55, so the KO roll is floor(55 * 0.96) = 52.
const basePayload = {
  attacker: {
    name: 'Azumarill', level: 56, nature: 'Adamant', ability: 'Huge Power', item: 'Mystic Water',
    status: 'Healthy', gender: 'M', currentHP: 230, maxHP: 230,
    rawStats: { hp: 100, atk: 50, def: 80, spa: 60, spd: 80, spe: 50 },
    types: ['Water', 'Fairy'],
    evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
    boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
  },
  defender: {
    name: 'Abomasnow-Mega', level: 85, nature: 'Naive', ability: 'Slush Rush', item: 'No Item',
    status: 'Healthy', gender: 'M', currentHP: 274, maxHP: 274,
    rawStats: { hp: 90, atk: 132, def: 105, spa: 132, spd: 105, spe: 60 },
    types: ['Grass', 'Ice'],
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    ivs: { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 },
    boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
  },
  move: {
    name: 'Play Rough', isCrit: false, isZ: false,
    basePower: 90, type: 'Fairy', category: 'Physical', flags: { contact: 1 },
  },
  field: { gameType: 'Singles' },
  abilityToggles: {},
};

const calculateAtHp = (currentHP, overrides = {}) => calculate({
  ...basePayload,
  ...overrides,
  defender: { ...basePayload.defender, currentHP, ...(overrides.defender ?? {}) },
});

describe('CalculationService koChance (floor(maxRoll * 0.96) single-roll KO)', () => {
  test.each([
    [52, 1, 'guaranteed OHKO'],
    [53, 2, 'guaranteed 2HKO'],
    [100, 2, 'guaranteed 2HKO'],
    [150, 3, 'guaranteed 3HKO'],
    [200, 4, 'guaranteed 4HKO'],
  ])('a defender at %i HP is KOd in %i hit(s)', (currentHP, expectedHits, expectedText) => {
    const result = calculateAtHp(currentHP);
    expect(result.koChance).toEqual({ n: expectedHits, guaranteed: true, text: expectedText });
  });

  test('judges the KO on 96% of the max roll, not the max roll itself', () => {
    const result = calculateAtHp(54);
    expect(Math.max(...result.damage)).toBeGreaterThanOrEqual(54);
    expect(result.koChance.n).toBe(2);
  });

  test('an immune target reports n = 0 rather than a KO', () => {
    const result = calculateAtHp(274, {
      move: { ...basePayload.move, name: 'Thunderbolt', type: 'Electric', category: 'Special', flags: {} },
      defender: { types: ['Ground'] },
    });
    expect(result.koChance).toEqual({ n: 0, guaranteed: false, text: '' });
  });

  test('entry hazards on the defender side reduce the hits needed', () => {
    const withoutHazards = calculateAtHp(110);
    const withStealthRock = calculateAtHp(110, { field: { gameType: 'Singles', defenderSide: { isSR: true } } });
    expect(withStealthRock.koChance.n).toBeLessThan(withoutHazards.koChance.n);
    expect(withStealthRock.koChance.text).toContain('Stealth Rock');
  });
});
