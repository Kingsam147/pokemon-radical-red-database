const { unsupportedTags } = require('../../../scripts/auditMoveAiTags');

describe('unsupportedTags', () => {
  test('flags statusMove on a damaging move (Flash)', () => {
    const flash = { category: 'Special', secondary: { chance: 50, boosts: { att: -1 } } };
    expect(unsupportedTags(flash, ['statusMove'])).toEqual(['statusMove']);
  });

  test('accepts statusMove and toxic on a Status move that badly poisons (Toxic)', () => {
    const toxic = { category: 'Status', status: 'tox' };
    expect(unsupportedTags(toxic, ['statusMove', 'toxic'])).toEqual([]);
  });

  test('accepts statBoost/offensiveBoost on a guaranteed self-boosting attack (Charge Beam)', () => {
    const chargeBeam = { category: 'Special', secondary: { chance: 100, self: { boosts: { spa: 1 } } } };
    expect(unsupportedTags(chargeBeam, ['statBoost', 'offensiveBoost'])).toEqual([]);
  });

  test('accepts speedDrop on a 100%-chance speed-lowering attack (Icy Wind)', () => {
    const icyWind = { category: 'Special', secondary: { chance: 100, boosts: { spe: -1 } } };
    expect(unsupportedTags(icyWind, ['speedDrop'])).toEqual([]);
  });

  test('accepts pivot on a self-switching attack (U-turn)', () => {
    const uTurn = { category: 'Physical', selfSwitch: true };
    expect(unsupportedTags(uTurn, ['pivot'])).toEqual([]);
  });

  test('accepts recovery on a healing status move (Roost)', () => {
    const roost = { category: 'Status', heal: [1, 2], self: { volatileStatus: 'roost' } };
    expect(unsupportedTags(roost, ['recovery'])).toEqual([]);
  });

  test('passes identity-based tags that have no data predicate (Fake Out)', () => {
    const fakeOut = { category: 'Physical' };
    expect(unsupportedTags(fakeOut, ['fakeOut'])).toEqual([]);
  });

  test('accepts speedDrop at the 50% chance boundary', () => {
    const move = { category: 'Physical', secondary: { chance: 50, boosts: { spe: -1 } } };
    expect(unsupportedTags(move, ['speedDrop'])).toEqual([]);
  });

  test('flags speedDrop below the 50% chance threshold', () => {
    const move = { category: 'Physical', secondary: { chance: 49, boosts: { spe: -1 } } };
    expect(unsupportedTags(move, ['speedDrop'])).toEqual(['speedDrop']);
  });

  test('accepts recovery on a draining attack (Giga Drain)', () => {
    const gigaDrain = { category: 'Special', drain: [1, 2] };
    expect(unsupportedTags(gigaDrain, ['recovery'])).toEqual([]);
  });
});
