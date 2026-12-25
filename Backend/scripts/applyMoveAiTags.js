const fs = require('fs');
const path = require('path');

const MOVE_AI_TAGS_PATH = path.join(__dirname, '..', 'game-data', 'seed', 'moveAiTags.json');
const SEED_MOVES_PATH = path.join(__dirname, '..', 'game-data', 'seed', 'moves.json');

const KNOWN_TAGS = new Set([
  'statBoost', 'offensiveBoost', 'speedDrop', 'statusMove', 'sleep', 'toxic', 'willOWisp', 'taunt',
  'fakeOut', 'pursuit', 'smackDown', 'counter', 'pivot', 'batonPass', 'entryHazard', 'stealthRock',
  'recovery', 'cleric', 'trapping', 'protect', 'wideQuickGuard', 'screens', 'auroraVeil', 'trickRoom',
  'tailwind', 'weather', 'redirection', 'forceSwitch', 'haze', 'clearSmog', 'healPartner', 'helpingHand',
  'raisePartnerStats', 'safeguardMistLuckyChant',
]);

const sameTags = (left, right) =>
  Array.isArray(left) && Array.isArray(right) && left.length === right.length && left.every((tag, index) => tag === right[index]);

// Pure planning step: every tagged move must exist in the stored moves document and use
// a known tag. Moves that carry aiTags but are no longer in the tag file get them removed,
// so the file stays the single source of truth.
const planMoveAiTags = (movesDoc, tagsById) => {
  const problems = [];
  const set = {};
  const unset = {};

  for (const [moveId, tags] of Object.entries(tagsById)) {
    const move = movesDoc[moveId];
    if (!move || typeof move !== 'object') {
      problems.push(`Move not found in moves document: "${moveId}"`);
      continue;
    }
    if (!Array.isArray(tags) || tags.length === 0) {
      problems.push(`"${moveId}": tags must be a non-empty array`);
      continue;
    }
    tags.filter((tag) => !KNOWN_TAGS.has(tag)).forEach((tag) => problems.push(`"${moveId}": unknown tag "${tag}"`));
    if (!sameTags(move.aiTags, tags)) set[`${moveId}.aiTags`] = tags;
  }

  for (const [moveId, move] of Object.entries(movesDoc)) {
    if (moveId === '_id' || !move || typeof move !== 'object') continue;
    if (move.aiTags !== undefined && !(moveId in tagsById)) unset[`${moveId}.aiTags`] = '';
  }

  return { set, unset, problems };
};

const withMoveAiTags = (movesDoc, tagsById) => {
  const updatedDoc = {};
  for (const [moveId, move] of Object.entries(movesDoc)) {
    if (moveId === '_id' || !move || typeof move !== 'object') {
      updatedDoc[moveId] = move;
      continue;
    }
    const withoutTags = { ...move };
    delete withoutTags.aiTags;
    updatedDoc[moveId] = moveId in tagsById ? { ...withoutTags, aiTags: tagsById[moveId] } : withoutTags;
  }
  return updatedDoc;
};

const writeSeedMirror = (tagsById) => {
  const seedDoc = JSON.parse(fs.readFileSync(SEED_MOVES_PATH, 'utf8'));
  const seedPlan = planMoveAiTags(seedDoc, tagsById);
  if (seedPlan.problems.length > 0) throw new Error(`Seed moves.json problems: ${seedPlan.problems.join('; ')}`);
  fs.writeFileSync(SEED_MOVES_PATH, `${JSON.stringify(withMoveAiTags(seedDoc, tagsById))}\r\n`);
  console.log(`Seed moves.json updated (${Object.keys(seedPlan.set).length} set, ${Object.keys(seedPlan.unset).length} removed)`);
};

const run = async () => {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
  const mongodb = require('mongodb');

  const shouldApply = process.argv.includes('--apply');
  const shouldWriteSeed = process.argv.includes('--seed');
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set');
    process.exit(1);
  }

  const tagsById = JSON.parse(fs.readFileSync(MOVE_AI_TAGS_PATH, 'utf8'));
  const client = new mongodb.MongoClient(process.env.MONGODB_URI);
  await client.connect();
  try {
    const collection = client.db(process.env.MONGODB_DB || 'Radical-Red-Database').collection('moves');
    const movesDoc = await collection.findOne({});
    if (!movesDoc) throw new Error('moves has no document');

    const plan = planMoveAiTags(movesDoc, tagsById);
    console.log(`Moves in tag file: ${Object.keys(tagsById).length}`);
    console.log(`aiTags to set or change: ${Object.keys(plan.set).length}`);
    console.log(`aiTags to remove: ${Object.keys(plan.unset).length}`);

    if (plan.problems.length > 0) {
      console.error(`\n${plan.problems.length} problem(s) found, nothing written:`);
      plan.problems.forEach((problem) => console.error(`  - ${problem}`));
      process.exitCode = 1;
      return;
    }

    if (shouldApply) {
      const update = {};
      if (Object.keys(plan.set).length > 0) update.$set = plan.set;
      if (Object.keys(plan.unset).length > 0) update.$unset = plan.unset;
      if (Object.keys(update).length === 0) {
        console.log('\nLive moves document already matches the tag file.');
      } else {
        const writeResult = await collection.updateOne({ _id: movesDoc._id }, update);
        console.log(`\nWrote aiTags (matched=${writeResult.matchedCount}, modified=${writeResult.modifiedCount})`);
      }
    }

    if (shouldWriteSeed) writeSeedMirror(tagsById);
    if (!shouldApply && !shouldWriteSeed) console.log('\nDry run only. Re-run with --apply to write the live document, --seed to update moves.json.');
  } finally {
    await client.close();
  }
};

if (require.main === module) {
  run().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { planMoveAiTags, withMoveAiTags, KNOWN_TAGS };
