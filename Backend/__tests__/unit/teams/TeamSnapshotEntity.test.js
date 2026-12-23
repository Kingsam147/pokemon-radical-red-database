const {
  TeamSnapshotEntity,
  InvalidSnapshotError,
  MAX_TURNS,
  MAX_SNAPSHOT_BYTES,
} = require('../../../teams/TeamSnapshotEntity');

const makeTurn = (turnNumber, overrides = {}) => ({
  id: `turn-${turnNumber}`,
  parentId: turnNumber === 1 ? null : `turn-${turnNumber - 1}`,
  branchId: 'main',
  turnNumber,
  action: turnNumber === 1 ? 'Battle Start' : `Turn ${turnNumber}`,
  player1Hp: 100,
  player2Hp: 80,
  player1Bench: [{ name: 'Pikachu', currentHp: 100 }, null],
  player2Bench: [{ name: 'Onix', currentHp: 80 }],
  ...overrides,
});

const chain = (length) => Array.from({ length }, (_, index) => makeTurn(index + 1));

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

  test(`counts every branch toward the ${MAX_TURNS}-turn cap`, () => {
    expect(() => new TeamSnapshotEntity(chain(MAX_TURNS + 1), null)).toThrow(`at most ${MAX_TURNS} turns`);
  });

  test('accepts branches, including a branch off a branch', () => {
    const turns = [
      ...chain(3),
      makeTurn(3, { id: 'a-3', parentId: 'turn-2', branchId: 'A' }),
      makeTurn(4, { id: 'a-4', parentId: 'a-3', branchId: 'A' }),
      makeTurn(5, { id: 'a1-5', parentId: 'a-4', branchId: 'A1' }),
    ];
    expect(new TeamSnapshotEntity(turns, null).turnCount).toBe(6);
  });

  test('rejects a tree whose first turn is not a parentless Turn 1', () => {
    expect(() => new TeamSnapshotEntity([makeTurn(2, { parentId: null })], null)).toThrow('Turn 1');
    expect(() => new TeamSnapshotEntity([makeTurn(1, { parentId: 'turn-0' })], null)).toThrow('Turn 1');
  });

  test('rejects a turn whose parent is missing or comes later in the list', () => {
    expect(() => new TeamSnapshotEntity([makeTurn(1), makeTurn(2, { parentId: 'ghost' })], null))
      .toThrow('earlier turn');
    const reordered = [makeTurn(1), makeTurn(3), makeTurn(2)];
    expect(() => new TeamSnapshotEntity(reordered, null)).toThrow('earlier turn');
  });

  test('rejects a turn not numbered one after its parent', () => {
    expect(() => new TeamSnapshotEntity([makeTurn(1), makeTurn(3, { parentId: 'turn-1' })], null))
      .toThrow('one after its parent');
  });

  test('rejects duplicate ids and two next turns in the same row', () => {
    expect(() => new TeamSnapshotEntity([makeTurn(1), makeTurn(2, { id: 'turn-1' })], null)).toThrow('used twice');
    const forked = [makeTurn(1), makeTurn(2), makeTurn(2, { id: 'other' })];
    expect(() => new TeamSnapshotEntity(forked, null)).toThrow('two next turns');
  });

  test('upgrades a snapshot saved before branching into a main-branch chain', () => {
    const legacy = [1, 2, 3].map((turnNumber) => {
      const turn = makeTurn(turnNumber);
      delete turn.id;
      delete turn.parentId;
      delete turn.branchId;
      return turn;
    });
    const loaded = TeamSnapshotEntity.fromStoredDoc({ turnsJson: JSON.stringify(legacy), p2TeamName: null });

    expect(loaded.toJSON().turns).toEqual(chain(3));
  });

  test('rejects a snapshot whose serialized turns exceed the byte cap', () => {
    const oversized = makeTurn(1, { action: 'x'.repeat(MAX_SNAPSHOT_BYTES) });
    expect(() => new TeamSnapshotEntity([oversized], null)).toThrow(InvalidSnapshotError);
  });
});
