const MAX_TURNS = 50;
const MAX_SNAPSHOT_BYTES = 1_000_000;

class InvalidSnapshotError extends Error {
  constructor(message) {
    super(message);
    this.name = 'InvalidSnapshotError';
    this.code = 'INVALID_SNAPSHOT';
  }
}

// A saved team's turn timeline at the moment it was saved, plus the enemy team it
// was played against. The turns are stored as one opaque JSON string: the backend
// never queries inside them, and it keeps client-supplied Pokemon data from ever
// becoming MongoDB field names.
class TeamSnapshotEntity {
  #turns;
  #p2TeamName;

  constructor(turns, p2TeamName) {
    if (!Array.isArray(turns) || turns.length === 0)
      throw new InvalidSnapshotError('a snapshot needs at least one turn');
    if (turns.length > MAX_TURNS)
      throw new InvalidSnapshotError(`a snapshot can hold at most ${MAX_TURNS} turns`);
    turns.forEach((turn, index) => {
      if (turn.turnNumber !== index + 1)
        throw new InvalidSnapshotError(`turn numbers must run 1..${turns.length} in order`);
    });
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
    return new TeamSnapshotEntity(JSON.parse(doc.turnsJson), doc.p2TeamName ?? null);
  }
}

module.exports = { TeamSnapshotEntity, InvalidSnapshotError, MAX_TURNS, MAX_SNAPSHOT_BYTES };
