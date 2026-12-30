const fs = require('fs');
const path = require('path');

const MOVE_AI_TAGS_PATH = path.join(__dirname, '..', 'game-data', 'seed', 'moveAiTags.json');
const SEED_MOVES_PATH = path.join(__dirname, '..', 'game-data', 'seed', 'moves.json');

const positiveBoost = (boosts, offensiveOnly) => {
  if (!boosts || typeof boosts !== 'object') return false;
  const offensive = new Set(['atk', 'spa']);
  return Object.entries(boosts).some(([stat, value]) => value > 0 && (!offensiveOnly || offensive.has(stat)));
};

const guaranteedSelfBoost = (move, offensiveOnly) => {
  if (move.category === 'Status' && positiveBoost(move.boosts, offensiveOnly)) return true;
  if (move.self && positiveBoost(move.self.boosts, offensiveOnly)) return true;
  if (move.selfBoost && positiveBoost(move.selfBoost.boosts, offensiveOnly)) return true;
  if (move.secondary && move.secondary.chance === 100 && move.secondary.self && positiveBoost(move.secondary.self.boosts, offensiveOnly)) return true;
  return false;
};

const lowersTargetSpeed = (move) => {
  if (move.secondary && (move.secondary.chance || 0) >= 50 && move.secondary.boosts && move.secondary.boosts.spe < 0) return true;
  if (move.category === 'Status' && move.boosts && move.boosts.spe < 0) return true;
  return false;
};

const inflicts = (move, status) => move.status === status || (move.secondary && move.secondary.status === status);

const PROTECT_STATES = new Set(['protect', 'banefulbunker', 'spikyshield', 'kingsshield', 'obstruct', 'silktrap', 'burningbulwark', 'maxguard']);
const HAZARD_CONDITIONS = new Set(['stealthrock', 'spikes', 'toxicspikes', 'stickyweb']);
const SCREEN_CONDITIONS = new Set(['lightscreen', 'reflect', 'auroraveil']);

// Tags whose correctness is detectable from move data. A predicate returns true when the
// move's RR data supports the tag. Tags not listed here are identity-based (specific named
// moves RR does not fundamentally change) and are always accepted.
const TAG_PREDICATES = {
  statusMove: (move) => move.category === 'Status',
  toxic: (move) => inflicts(move, 'tox'),
  willOWisp: (move) => inflicts(move, 'brn'),
  sleep: (move) => inflicts(move, 'slp') || move.volatileStatus === 'yawn',
  speedDrop: (move) => lowersTargetSpeed(move),
  statBoost: (move) => guaranteedSelfBoost(move, false),
  offensiveBoost: (move) => guaranteedSelfBoost(move, true),
  recovery: (move) => move.heal != null || move.drain != null || (move.flags && move.flags.heal === 1) || (move.self && move.self.volatileStatus === 'roost'),
  pivot: (move) => Boolean(move.selfSwitch),
  taunt: (move) => move.volatileStatus === 'taunt',
  protect: (move) => PROTECT_STATES.has(move.volatileStatus),
  entryHazard: (move) => HAZARD_CONDITIONS.has(move.sideCondition),
  stealthRock: (move) => move.sideCondition === 'stealthrock',
  screens: (move) => SCREEN_CONDITIONS.has(move.sideCondition),
  auroraVeil: (move) => move.sideCondition === 'auroraveil',
};

const unsupportedTags = (move, tags) =>
  tags.filter((tag) => TAG_PREDICATES[tag] && !TAG_PREDICATES[tag](move));

// Loads the moves document from the live DB, or from the committed seed mirror when
// --seed is passed. Seed mode needs no database, so CI can run the audit offline.
const loadMovesDoc = async () => {
  if (process.argv.includes('--seed')) {
    return { movesDoc: JSON.parse(fs.readFileSync(SEED_MOVES_PATH, 'utf8')), close: async () => {} };
  }
  require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
  const mongodb = require('mongodb');
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set');
    process.exit(1);
  }
  const client = new mongodb.MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const movesDoc = await client.db(process.env.MONGODB_DB || 'Radical-Red-Database').collection('moves').findOne({});
  return { movesDoc, close: async () => client.close() };
};

const run = async () => {
  const tagsById = JSON.parse(fs.readFileSync(MOVE_AI_TAGS_PATH, 'utf8'));
  const source = await loadMovesDoc();
  try {
    const movesDoc = source.movesDoc;
    if (!movesDoc) throw new Error('moves has no document');

    const findings = [];
    for (const [moveId, tags] of Object.entries(tagsById)) {
      const move = movesDoc[moveId];
      if (!move || typeof move !== 'object') {
        findings.push(`${moveId}: not found in moves document`);
        continue;
      }
      const bad = unsupportedTags(move, tags);
      if (bad.length) findings.push(`${moveId} [${move.category}]: unsupported ${bad.join(', ')}`);
    }

    if (findings.length === 0) {
      console.log('All aiTags are consistent with move data.');
    } else {
      process.exitCode = 1;
      console.log(`${findings.length} move(s) with unsupported tags:`);
      findings.forEach((finding) => console.log(`  - ${finding}`));
    }
  } finally {
    await source.close();
  }
};

if (require.main === module) {
  run().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { unsupportedTags, TAG_PREDICATES };
