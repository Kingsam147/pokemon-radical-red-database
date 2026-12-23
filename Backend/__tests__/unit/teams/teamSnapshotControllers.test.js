jest.mock('../../../teams/TeamSnapshotRepository');
jest.mock('../../../infrastructure/logger/logger', () => ({ info: jest.fn() }));

const TeamSnapshotRepository = require('../../../teams/TeamSnapshotRepository');
const { TeamSnapshotEntity } = require('../../../teams/TeamSnapshotEntity');
const { getTeamSnapshot, saveTeamSnapshot } = require('../../../teams/teamSnapshotControllers');

const mockRes = () => {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  res.set = jest.fn().mockReturnValue(res);
  return res;
};

const validTurn = {
  id: 'turn-1',
  parentId: null,
  branchId: 'main',
  turnNumber: 1,
  action: 'Battle Start',
  player1Hp: 100,
  player2Hp: 90,
  player1Bench: [{ name: 'Pikachu' }],
  player2Bench: [null],
};

beforeEach(() => jest.clearAllMocks());

describe('teamSnapshotControllers.saveTeamSnapshot', () => {
  const save = (params, body) => {
    const res = mockRes();
    return saveTeamSnapshot({ userId: 'u1', params, body }, res).then(() => res);
  };

  test('stores the snapshot under the caller and team name', async () => {
    const res = await save({ player: '1', teamName: 'Main' }, { turns: [validTurn], p2TeamName: 'Brock' });

    expect(res.status).toHaveBeenCalledWith(200);
    const call = TeamSnapshotRepository.saveSnapshot.mock.calls[0];
    expect(call[0]).toBe('u1');
    expect(call[1]).toBe('Main');
    expect(call[2].toJSON()).toEqual({ turns: [validTurn], p2TeamName: 'Brock' });
  });

  test('refuses snapshots for the enemy side', async () => {
    const res = await save({ player: '2', teamName: 'Main' }, { turns: [validTurn], p2TeamName: null });
    expect(res.status).toHaveBeenCalledWith(400);
    expect(TeamSnapshotRepository.saveSnapshot).not.toHaveBeenCalled();
  });

  test('refuses a bench with more than six slots', async () => {
    const turn = { ...validTurn, player1Bench: Array(7).fill(null) };
    const res = await save({ player: '1', teamName: 'Main' }, { turns: [turn], p2TeamName: null });
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json.mock.calls[0][0].code).toBe('INVALID_SNAPSHOT');
  });

  test('refuses unknown fields so nothing unexpected is persisted', async () => {
    const res = await save(
      { player: '1', teamName: 'Main' },
      { turns: [{ ...validTurn, $where: 'sleep(1000)' }], p2TeamName: null },
    );
    expect(res.status).toHaveBeenCalledWith(400);
  });

  test('refuses a turn without a tree id', async () => {
    const withoutId = { ...validTurn };
    delete withoutId.id;
    const res = await save({ player: '1', teamName: 'Main' }, { turns: [withoutId], p2TeamName: null });
    expect(res.status).toHaveBeenCalledWith(400);
  });

  test('maps a domain rule violation (root not Turn 1) to 400', async () => {
    const res = await save(
      { player: '1', teamName: 'Main' },
      { turns: [{ ...validTurn, turnNumber: 2 }], p2TeamName: null },
    );
    expect(res.status).toHaveBeenCalledWith(400);
    expect(TeamSnapshotRepository.saveSnapshot).not.toHaveBeenCalled();
  });

  test('accepts a branched tree', async () => {
    const turns = [
      validTurn,
      { ...validTurn, id: 'turn-2', parentId: 'turn-1', turnNumber: 2, action: 'Turn 2' },
      { ...validTurn, id: 'a-2', parentId: 'turn-1', branchId: 'A', turnNumber: 2, action: 'Turn 2' },
    ];
    const res = await save({ player: '1', teamName: 'Main' }, { turns, p2TeamName: null });
    expect(res.status).toHaveBeenCalledWith(200);
  });

  test('maps an out-of-order tree to 400', async () => {
    const res = await save(
      { player: '1', teamName: 'Main' },
      { turns: [{ ...validTurn, id: 'turn-2', parentId: 'turn-1', turnNumber: 2 }], p2TeamName: null },
    );
    expect(res.status).toHaveBeenCalledWith(400);
    expect(TeamSnapshotRepository.saveSnapshot).not.toHaveBeenCalled();
  });
});

describe('teamSnapshotControllers.getTeamSnapshot', () => {
  test('returns null for a team saved before snapshots existed', async () => {
    TeamSnapshotRepository.findSnapshot.mockResolvedValue(null);
    const res = mockRes();
    await getTeamSnapshot({ userId: 'u1', params: { player: '1', teamName: 'Old' } }, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ snapshot: null });
    expect(res.set).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  });

  test('returns the stored snapshot for the caller', async () => {
    TeamSnapshotRepository.findSnapshot.mockResolvedValue(new TeamSnapshotEntity([validTurn], null));
    const res = mockRes();
    await getTeamSnapshot({ userId: 'u1', params: { player: '1', teamName: 'Main' } }, res);

    expect(TeamSnapshotRepository.findSnapshot).toHaveBeenCalledWith('u1', 'Main');
    expect(res.json).toHaveBeenCalledWith({ snapshot: { turns: [validTurn], p2TeamName: null } });
  });
});
