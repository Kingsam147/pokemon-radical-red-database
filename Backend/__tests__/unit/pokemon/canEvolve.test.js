const { canEvolve } = require('../../../pokemon/HydrationService');

describe('HydrationService canEvolve (Eviolite eligibility)', () => {
  test('a middle-stage species with a level evolution can still evolve', () => {
    expect(canEvolve({ name: 'Ivysaur', evolution: [['EVO_LEVEL', '36', 'Venusaur']] })).toBe(true);
  });

  test('a final stage whose only entry is a mega evolution is fully evolved', () => {
    expect(canEvolve({ name: 'Venusaur', evolution: [['EVO_MEGA', 'ITEM_VENUSAURITE', 'Venusaur-Mega']] })).toBe(false);
  });

  test('a species with no evolution entries is fully evolved', () => {
    expect(canEvolve({ name: 'Espeon', evolution: [] })).toBe(false);
  });

  test('species data missing the evolution field is treated as fully evolved', () => {
    expect(canEvolve({ name: 'Unknown' })).toBe(false);
    expect(canEvolve(undefined)).toBe(false);
  });
});
