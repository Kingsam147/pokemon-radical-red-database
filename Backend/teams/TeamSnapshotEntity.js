const MAX_TURNS = 50;
const MAX_SNAPSHOT_BYTES = 1_000_000;
const MAIN_BRANCH_ID = 'main';

class InvalidSnapshotError extends Error {
  constructor(message) {
    super(message);
    this.name = 'InvalidSnapshotError';
    this.code = 'INVALID_SNAPSHOT';
  }
}

// The turns form a tree: Turn 1 is the root, every other turn names the turn it follows
// (parentId) and the timeline row it belongs to (branchId). A turn whose branchId matches
// its parent's continues that row; a different branchId starts a branch off the parent.
// Parents must come before their children, so the array can be rebuilt in one pass.
const validateTree = (turns) => {
  const byId = new Map();
  const continuations = new Set();
  turns.forEach((turn, index) => {
    if (typeof turn.id !== 'string' || turn.id.length === 0)
      throw new InvalidSnapshotError('every turn needs an id');
    if (byId.has(turn.id)) throw new InvalidSnapshotError(`turn id ${turn.id} is used twice`);

    if (index === 0) {
      if (turn.parentId !== null || turn.turnNumber !== 1)
        throw new InvalidSnapshotError('the first turn must be Turn 1 with no parent');
    } else {
      const parent = byId.get(turn.parentId);
      if (!parent) throw new InvalidSnapshotError(`turn ${turn.id} must follow an earlier turn`);
      if (turn.turnNumber !== parent.turnNumber + 1)
        throw new InvalidSnapshotError(`turn ${turn.id} must be numbered one after its parent`);
      const rowKey = `${parent.id}:${turn.branchId}`;
      if (continuations.has(rowKey))
        throw new InvalidSnapshotError(`turn ${parent.id} has two next turns in branch ${turn.branchId}`);
      continuations.add(rowKey);
    }
    byId.set(turn.id, turn);
  });
};

// Snapshots saved before branching existed are a plain 1..N list with no ids; they
// become a single main-branch chain.
const upgradeLegacyTurns = (turns) => {
  if (!Array.isArray(turns) || turns.length === 0 || turns.every((turn) => typeof turn.id === 'string'))
    return turns;
  return turns.map((turn, index) => ({
    ...turn,
    id: `turn-${index + 1}`,
    parentId: index === 0 ? null : `turn-${index}`,
    branchId: MAIN_BRANCH_ID,
  }));
};

// A saved team's turn tree at the moment it was saved, plus the enemy team it was
// played against. The turns are stored as one opaque JSON string: the backend never
// queries inside them, and it keeps client-supplied Pokemon data from ever becoming
// MongoDB field names.
class TeamSnapshotEntity {
  #turns;
  #p2TeamName;

  constructor(turns, p2TeamName) {
    if (!Array.isArray(turns) || turns.length === 0)
      throw new InvalidSnapshotError('a snapshot needs at least one turn');
    if (turns.length > MAX_TURNS)
      throw new InvalidSnapshotError(`a snapshot can hold at most ${MAX_TURNS} turns`);
    validateTree(turns);
    if (p2TeamName !== null && typeof p2TeamName !== 'string')
      throw new InvalidSnapshotError('p2TeamName must be a string or null');

    const serializedTurns = JSON.stringify(turns);
    if (Buffer.byteLength(serializedTurns) > MAX_SNAPSHOT_BYTES)
      throw new InvalidSnapshotError(`a snapshot must be under ${MAX_SNAPSHOT_BYTES} bytes`);

    this.#turns = JSON.parse(serializedTurns);
    this.#p2TeamName = p2TeamName;
  }

  get turnCount() {
    return this.#turns.length;
  }

  toStoredDoc() {
    return { turnsJson: JSON.stringify(this.#turns), p2TeamName: this.#p2TeamName };
  }

  toJSON() {
    return { turns: structuredClone(this.#turns), p2TeamName: this.#p2TeamName };
  }

  static fromStoredDoc(doc) {
    return new TeamSnapshotEntity(upgradeLegacyTurns(JSON.parse(doc.turnsJson)), doc.p2TeamName ?? null);
  }
}

module.exports = { TeamSnapshotEntity, InvalidSnapshotError, MAX_TURNS, MAX_SNAPSHOT_BYTES, MAIN_BRANCH_ID };
