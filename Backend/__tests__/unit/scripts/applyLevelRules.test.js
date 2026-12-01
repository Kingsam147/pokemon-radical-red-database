const { planLevelRules, isValidRule, withLevelRules } = require('../../../scripts/applyLevelRules');
const levelRules = require('../../../game-data/seed/levelRules.json');

const enemyDoc = {
  _id: 'doc-id',
  'Gym Leader Lt. Surge': {
    trainerInfo: { name: 'Gym Leader Lt. Surge', format: 'Singles' },
    Pawmot: { level: 36 },
    Ampharos: { level: 36 },
  },
  'Rival Gary - Pallet Town (Squirtle)': {
    trainerInfo: { name: 'Rival Gary - Pallet Town (Squirtle)' },
    Squirtle: { level: 5 },
  },
};

describe('planLevelRules', () => {
  test('plans an update for each ruled trainer and lists trainers that keep stored levels', () => {
    const rules = {
      'Gym Leader Lt. Surge': { Pawmot: { kind: 'fixed', level: 36 }, Ampharos: { kind: 'cap', offset: -1 } },
    };

    const plan = planLevelRules(enemyDoc, rules);

    expect(plan.problems).toEqual([]);
    expect(plan.updates).toEqual(rules);
    expect(plan.unruledTrainers).toEqual(['Rival Gary - Pallet Town (Squirtle)']);
  });

  test('reports a renamed trainer, a missing rule, an unknown Pokemon and a malformed rule', () => {
    const plan = planLevelRules(enemyDoc, {
      'Gym Leader Surge': { Pawmot: { kind: 'cap', offset: 0 } },
      'Gym Leader Lt. Surge': { Pawmot: { kind: 'cap', offset: 2 }, Raichu: { kind: 'cap', offset: 0 } },
    });

    expect(plan.problems).toEqual([
      'Trainer not found in enemyTeamSets: "Gym Leader Surge"',
      '"Gym Leader Lt. Surge": stored Pokemon "Ampharos" has no rule',
      '"Gym Leader Lt. Surge": rule for "Raichu" but no such stored Pokemon',
      '"Gym Leader Lt. Surge": invalid rule for "Pawmot"',
    ]);
  });
});

describe('withLevelRules', () => {
  test('adds levelRules under trainerInfo even when the trainer name contains a dot, keeping other fields', () => {
    const updates = { 'Gym Leader Lt. Surge': { Pawmot: { kind: 'cap', offset: 0 }, Ampharos: { kind: 'cap', offset: 0 } } };

    const updatedDoc = withLevelRules(enemyDoc, updates);

    expect(updatedDoc['Gym Leader Lt. Surge'].trainerInfo).toEqual({
      name: 'Gym Leader Lt. Surge',
      format: 'Singles',
      levelRules: updates['Gym Leader Lt. Surge'],
    });
    expect(updatedDoc['Gym Leader Lt. Surge'].Pawmot).toEqual({ level: 36 });
    expect(updatedDoc['Rival Gary - Pallet Town (Squirtle)']).toBe(enemyDoc['Rival Gary - Pallet Town (Squirtle)']);
    expect(enemyDoc['Gym Leader Lt. Surge'].trainerInfo.levelRules).toBeUndefined();
  });
});

describe('levelRules.json seed data', () => {
  test('every rule in the committed file is well formed', () => {
    const invalid = Object.entries(levelRules).flatMap(([trainerName, team]) =>
      Object.entries(team).filter((entry) => !isValidRule(entry[1])).map((entry) => `${trainerName} / ${entry[0]}`));
    expect(invalid).toEqual([]);
  });

  test('keeps the hand-checked fixed levels from the spreadsheet', () => {
    expect(levelRules['Gym Leader Brock'].Hippopotas).toEqual({ kind: 'fixed', level: 13 });
    expect(levelRules['Biker Hideo'].Aron).toEqual({ kind: 'fixed', level: 1 });
    expect(levelRules['Lance - Cerulean Cave'].Salamence).toEqual({ kind: 'fixed', level: 82 });
    expect(levelRules['Brendan - S.S Anne'].Slaking).toEqual({ kind: 'cap', offset: 0 });
  });
});
