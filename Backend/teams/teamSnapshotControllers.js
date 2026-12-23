const { z } = require('zod');
const TeamSnapshotRepository = require('./TeamSnapshotRepository');
const { TeamSnapshotEntity, InvalidSnapshotError, MAX_TURNS } = require('./TeamSnapshotEntity');
const logger = require('../infrastructure/logger/logger');
const { USER_ACTION_EVENTS } = require('../infrastructure/logger/events');

const paramsSchema = z.object({
  player: z.literal('1', { error: 'turn snapshots only exist for player 1' }),
  teamName: z.string().min(1).max(100),
});

const benchSchema = z.array(z.record(z.string(), z.unknown()).nullable()).max(6);

const turnSchema = z.strictObject({
  id: z.string().min(1).max(64),
  parentId: z.string().min(1).max(64).nullable(),
  branchId: z.string().min(1).max(64),
  turnNumber: z.number().int().positive(),
  action: z.string().max(64),
  player1Hp: z.number(),
  player2Hp: z.number(),
  player1Bench: benchSchema,
  player2Bench: benchSchema,
});

const snapshotBodySchema = z.strictObject({
  turns: z.array(turnSchema).min(1).max(MAX_TURNS),
  p2TeamName: z.string().min(1).max(100).nullable(),
});

const invalidRequest = (res, issues) =>
  res.status(400).json({
    message: 'Invalid turn snapshot request',
    code: 'INVALID_SNAPSHOT',
    details: issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
  });

const getTeamSnapshot = async (req, res) => {
  const params = paramsSchema.safeParse(req.params);
  if (!params.success) return invalidRequest(res, params.error.issues);

  try {
    const snapshot = await TeamSnapshotRepository.findSnapshot(req.userId, params.data.teamName);
    res.set('Cache-Control', 'private, no-store');
    return res.status(200).json({ snapshot: snapshot ? snapshot.toJSON() : null });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

const saveTeamSnapshot = async (req, res) => {
  const params = paramsSchema.safeParse(req.params);
  if (!params.success) return invalidRequest(res, params.error.issues);
  const body = snapshotBodySchema.safeParse(req.body);
  if (!body.success) return invalidRequest(res, body.error.issues);

  try {
    const snapshot = new TeamSnapshotEntity(body.data.turns, body.data.p2TeamName);
    await TeamSnapshotRepository.saveSnapshot(req.userId, params.data.teamName, snapshot);

    logger.info(USER_ACTION_EVENTS.TEAM_SNAPSHOT_SAVED, {
      userId: req.userId,
      teamName: params.data.teamName,
      turnCount: snapshot.turnCount,
    });
    return res.status(200).json({ message: `Saved turn snapshot for ${params.data.teamName}` });
  } catch (err) {
    if (err instanceof InvalidSnapshotError)
      return res.status(400).json({ message: err.message, code: err.code });
    return res.status(500).json({ message: err.message });
  }
};

module.exports = { getTeamSnapshot, saveTeamSnapshot };
