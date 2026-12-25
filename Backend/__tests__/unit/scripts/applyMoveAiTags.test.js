const { planMoveAiTags, withMoveAiTags, KNOWN_TAGS } = require('../../../scripts/applyMoveAiTags');
const moveAiTags = require('../../../game-data/seed/moveAiTags.json');
const seedMoves = require('../../../game-data/seed/moves.json');

const movesDoc = {
  _id: 'doc-id',
  poweruppunch: { name: 'Power-Up Punch', category: 'Physical' },
  icywind: { name: 'Icy Wind', category: 'Special', aiTags: ['speedDrop'] },
  tackle: { name: 'Tackle', category: 'Physical', aiTags: ['statBoost'] },
};

describe('planMoveAiTags', () => {
  test('sets only changed aiTags paths and removes tags from moves no longer in the file', () => {
    const plan = planMoveAiTags(movesDoc, { poweruppunch: ['statBoost', 'offensiveBoost'], icywind: ['speedDrop'] });

    expect(plan.problems).toEqual([]);
    expect(plan.set).toEqual({ 'poweruppunch.aiTags': ['statBoost', 'offensiveBoost'] });
    expect(plan.unset).toEqual({ 'tackle.aiTags': '' });
  });

  test('refuses a move id the document does not have, an unknown tag and an empty tag list', () => {
    const plan = planMoveAiTags(movesDoc, { notamove: ['statBoost'], icywind: ['speedDorp'], poweruppunch: [] });

    expect(plan.problems).toEqual([
      'Move not found in moves document: "notamove"',
      '"icywind": unknown tag "speedDorp"',
      '"poweruppunch": tags must be a non-empty array',
    ]);
  });

  test('every planned write touches only an aiTags field', () => {
    const plan = planMoveAiTags(movesDoc, { poweruppunch: ['statBoost'] });

    [...Object.keys(plan.set), ...Object.keys(plan.unset)].forEach((fieldPath) => expect(fieldPath).toMatch(/^[a-z0-9]+\.aiTags$/));
  });
});

describe('withMoveAiTags', () => {
  test('adds tags, drops stale ones and leaves every other move field alone', () => {
    const updated = withMoveAiTags(movesDoc, { poweruppunch: ['statBoost'] });

    expect(updated._id).toBe('doc-id');
    expect(updated.poweruppunch).toEqual({ name: 'Power-Up Punch', category: 'Physical', aiTags: ['statBoost'] });
    expect(updated.tackle).toEqual({ name: 'Tackle', category: 'Physical' });
    expect(updated.icywind).toEqual({ name: 'Icy Wind', category: 'Special' });
  });
});

describe('moveAiTags.json', () => {
  test('matches the seed moves document with known tags only', () => {
    expect(planMoveAiTags(seedMoves, moveAiTags).problems).toEqual([]);
  });

  test('keeps the Radical Red calls agreed for edge-case moves', () => {
    expect(moveAiTags.chargebeam).toEqual(expect.arrayContaining(['statBoost', 'offensiveBoost']));
    expect(moveAiTags.octazooka).toContain('speedDrop');
    expect(moveAiTags.clangoroussoulblaze).toContain('statBoost');
    expect(moveAiTags.scaleshot).toContain('statBoost');
    expect(moveAiTags.meteormash).toBeUndefined();
    expect(moveAiTags.revivalblessing).toBeUndefined();
    expect(moveAiTags.healpulse).not.toContain('statusMove');
  });

  test('uses every known tag at least once', () => {
    const used = new Set(Object.values(moveAiTags).flat());
    expect([...KNOWN_TAGS].filter((tag) => !used.has(tag))).toEqual([]);
  });
});
