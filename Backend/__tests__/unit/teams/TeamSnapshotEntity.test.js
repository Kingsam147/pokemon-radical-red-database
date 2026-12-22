const {
  TeamSnapshotEntity,
  InvalidSnapshotError,
  MAX_TURNS,
  MAX_SNAPSHOT_BYTES,
} = require('../../../teams/TeamSnapshotEntity');

const makeTurn = (turnNumber, overrides = {}) => ({
  turnNumber,
  action: turnNumber === 1 ? 'Battle Start' : `Turn ${turnNumber}`,
  player1Hp: 100,
  player2Hp: 80,
  player1Bench: [{ name: 'Pikachu', currentHp: 100 }, null],
  player2Bench: [{ name: 'Onix', currentHp: 80 }],
  ...overrides,
});

describe('TeamSnapshotEntity', () => {
  test('round-trips through its stored form without losing turn data', () => {
    const turns = [makeTurn(1), makeTurn(2, { player1Hp: 40 })];
    const stored = new TeamSnapshotEntity(turns, 'Brock').toStoredDoc();

    expect(typeof stored.turnsJson).toBe('string');
    expect(TeamSnapshotEntity.fromStoredDoc(stored).toJSON()).toEqual({ turns, p2TeamName: 'Brock' });
  });

  test('later edits to the caller array cannot reach the stored snapshot', () => {
    const turns = [makeTurn(1)];
    const snapshot = new TeamSnapshotEntity(turns, null);
    turns[0].player1Bench[0].currentHp = 1;

    expect(snapshot.toJSON().turns[0].player1Bench[0].currentHp).toBe(100);
  });

  test('rejects an empty timeline', () => {
    expect(() => new TeamSnapshotEntity([], null)).toThrow(InvalidSnapshotError);
  });

  test(`rejects more than ${MAX_TURNS} turns`, () => {
    const turns = Array.from({ length: MAX_TURNS + 1 }, (_, index) => makeTurn(index + 1));
    expect(() => new TeamSnapshotEntity(turns, null)).toThrow(`at most ${MAX_TURNS} turns`);
  });

  test('rejects turns that skip or reorder numbers', () => {
    expect(() => new TeamSnapshotEntity([makeTurn(1), makeTurn(3)], null)).toThrow('in order');
    expect(() => new TeamSnapshotEntity([makeTurn(2), makeTurn(1)], null)).toThrow('in order');
  });

  test('rejects a snapshot whose serialized turns exceed the byte cap', () => {
    const oversized = makeTurn(1, { action: 'x'.repeat(MAX_SNAPSHOT_BYTES) });
    expect(() => new TeamSnapshotEntity([oversized], null)).toThrow(InvalidSnapshotError);
  });
});
