const { MongoMemoryServer } = require('mongodb-memory-server');
const { MongoClient } = require('mongodb');

let mongoServer;
let client;
let TeamSnapshotRepository;
let TeamSnapshotEntity;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  client = new MongoClient(mongoServer.getUri());
  await client.connect();
  jest.doMock('../../../infrastructure/mongodbOptions', () => ({ db: client.db('test') }));
  TeamSnapshotRepository = require('../../../teams/TeamSnapshotRepository');
  TeamSnapshotEntity = require('../../../teams/TeamSnapshotEntity').TeamSnapshotEntity;
});

afterAll(async () => {
  await client.close();
  await mongoServer.stop();
});

afterEach(async () => {
  await client.db('test').collection('teamTurnSnapshots').deleteMany({});
});

const snapshotWith = (action, p2TeamName = null) =>
  new TeamSnapshotEntity(
    [{ id: 'turn-1', parentId: null, branchId: 'main', turnNumber: 1, action, player1Hp: 1, player2Hp: 1, player1Bench: [], player2Bench: [] }],
    p2TeamName,
  );

const actionOf = (snapshot) => snapshot.toJSON().turns[0].action;

describe('TeamSnapshotRepository', () => {
  test('re-saving the same team replaces its snapshot instead of adding a second one', async () => {
    await TeamSnapshotRepository.saveSnapshot('user-1', 'Main', snapshotWith('first'));
    await TeamSnapshotRepository.saveSnapshot('user-1', 'Main', snapshotWith('second', 'Brock'));

    const found = await TeamSnapshotRepository.findSnapshot('user-1', 'Main');
    expect(actionOf(found)).toBe('second');
    expect(found.toJSON().p2TeamName).toBe('Brock');
    expect(await client.db('test').collection('teamTurnSnapshots').countDocuments()).toBe(1);
  });

  test('a snapshot saved before branching loads as a main-branch chain', async () => {
    await client.db('test').collection('teamTurnSnapshots').insertOne({
      userId: 'user-1',
      teamName: 'Legacy',
      turnsJson: JSON.stringify([
        { turnNumber: 1, action: 'Battle Start', player1Hp: 1, player2Hp: 1, player1Bench: [], player2Bench: [] },
        { turnNumber: 2, action: 'Turn 2', player1Hp: 1, player2Hp: 1, player1Bench: [], player2Bench: [] },
      ]),
      p2TeamName: null,
    });

    const turns = (await TeamSnapshotRepository.findSnapshot('user-1', 'Legacy')).toJSON().turns;
    expect(turns.map((turn) => [turn.id, turn.parentId, turn.branchId])).toEqual([
      ['turn-1', null, 'main'],
      ['turn-2', 'turn-1', 'main'],
    ]);
  });

  test("a user never sees another user's snapshot for the same team name", async () => {
    await TeamSnapshotRepository.saveSnapshot('user-1', 'Main', snapshotWith('mine'));

    expect(await TeamSnapshotRepository.findSnapshot('user-2', 'Main')).toBeNull();
  });

  test('deleteSnapshot removes only that team', async () => {
    await TeamSnapshotRepository.saveSnapshot('user-1', 'Main', snapshotWith('a'));
    await TeamSnapshotRepository.saveSnapshot('user-1', 'Alt', snapshotWith('b'));

    await TeamSnapshotRepository.deleteSnapshot('user-1', 'Main');

    expect(await TeamSnapshotRepository.findSnapshot('user-1', 'Main')).toBeNull();
    expect(actionOf(await TeamSnapshotRepository.findSnapshot('user-1', 'Alt'))).toBe('b');
  });

  test('deleteAllSnapshots clears one user without touching others', async () => {
    await TeamSnapshotRepository.saveSnapshot('user-1', 'Main', snapshotWith('a'));
    await TeamSnapshotRepository.saveSnapshot('user-2', 'Main', snapshotWith('b'));

    await TeamSnapshotRepository.deleteAllSnapshots('user-1');

    expect(await TeamSnapshotRepository.findSnapshot('user-1', 'Main')).toBeNull();
    expect(await TeamSnapshotRepository.findSnapshot('user-2', 'Main')).not.toBeNull();
  });

  test("guest sign-in moves snapshots to the account, keeping the account's copy on a name clash", async () => {
    await TeamSnapshotRepository.saveSnapshot('guest-1', 'Main', snapshotWith('guest main'));
    await TeamSnapshotRepository.saveSnapshot('guest-1', 'Side', snapshotWith('guest side'));
    await TeamSnapshotRepository.saveSnapshot('auth-1', 'Main', snapshotWith('account main'));

    const moved = await TeamSnapshotRepository.reassignOwner('guest-1', 'auth-1');

    expect(moved).toBe(1);
    expect(actionOf(await TeamSnapshotRepository.findSnapshot('auth-1', 'Main'))).toBe('account main');
    expect(actionOf(await TeamSnapshotRepository.findSnapshot('auth-1', 'Side'))).toBe('guest side');
    expect(await TeamSnapshotRepository.findSnapshot('guest-1', 'Side')).toBeNull();
  });
});
