const path = require('path');

const LEVEL_RULES_PATH = path.join(__dirname, '..', 'game-data', 'seed', 'levelRules.json');
const CACHE_KEYS_TO_CLEAR = ['p2:teams', 'enemy:preview:hydrated'];

const isValidRule = (rule) => {
  if (!rule || typeof rule !== 'object') return false;
  if (rule.kind === 'cap') return Number.isInteger(rule.offset) && rule.offset <= 0 && rule.offset >= -99;
  if (rule.kind === 'fixed') return Number.isInteger(rule.level) && rule.level >= 1 && rule.level <= 100;
  return false;
};

// Pure planning step: every trainer and Pokemon key in the rules file must exist in
// the stored enemyTeamSets document (and vice versa for each matched trainer), so a
// renamed trainer or swapped Pokemon is reported instead of silently skipped.
const planLevelRules = (enemyDoc, levelRules) => {
  const problems = [];
  const updates = {};

  for (const [trainerName, pokemonRules] of Object.entries(levelRules)) {
    const team = enemyDoc[trainerName];
    if (!team || typeof team !== 'object') {
      problems.push(`Trainer not found in enemyTeamSets: "${trainerName}"`);
      continue;
    }
    const storedPokemon = Object.keys(team).filter((key) => key !== 'trainerInfo');
    const rulePokemon = Object.keys(pokemonRules);
    const missingRules = storedPokemon.filter((key) => !rulePokemon.includes(key));
    const unknownPokemon = rulePokemon.filter((key) => !storedPokemon.includes(key));
    missingRules.forEach((key) => problems.push(`"${trainerName}": stored Pokemon "${key}" has no rule`));
    unknownPokemon.forEach((key) => problems.push(`"${trainerName}": rule for "${key}" but no such stored Pokemon`));
    rulePokemon
      .filter((key) => !isValidRule(pokemonRules[key]))
      .forEach((key) => problems.push(`"${trainerName}": invalid rule for "${key}"`));

    updates[trainerName] = pokemonRules;
  }

  const unruledTrainers = Object.keys(enemyDoc).filter((key) => key !== '_id' && !(key in levelRules));
  return { updates, problems, unruledTrainers };
};

// Trainer names contain "." (e.g. "Gym Leader Lt. Surge"), which MongoDB would read
// as a nested path in $set, so the whole document is rebuilt and replaced instead --
// the same write TeamRepository.saveRawTeams uses for player 2.
const withLevelRules = (enemyDoc, updates) => {
  const updatedDoc = { ...enemyDoc };
  for (const [trainerName, pokemonRules] of Object.entries(updates)) {
    const team = enemyDoc[trainerName];
    updatedDoc[trainerName] = { ...team, trainerInfo: { ...(team.trainerInfo || {}), levelRules: pokemonRules } };
  }
  return updatedDoc;
};

const run = async () => {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
  const mongodb = require('mongodb');
  const Redis = require('ioredis');

  const shouldApply = process.argv.includes('--apply');
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is not set');
    process.exit(1);
  }

  const levelRules = require(LEVEL_RULES_PATH);
  const client = new mongodb.MongoClient(process.env.MONGODB_URI);
  await client.connect();
  try {
    const collection = client.db(process.env.MONGODB_DB || 'Radical-Red-Database').collection('enemyTeamSets');
    const enemyDoc = await collection.findOne({});
    if (!enemyDoc) throw new Error('enemyTeamSets has no document');

    const plan = planLevelRules(enemyDoc, levelRules);
    const ruleCount = Object.values(levelRules).reduce((sum, team) => sum + Object.keys(team).length, 0);
    console.log(`Trainers with rules: ${Object.keys(plan.updates).length} (${ruleCount} Pokemon)`);
    console.log(`Trainers left on stored levels: ${plan.unruledTrainers.length}`);
    plan.unruledTrainers.forEach((name) => console.log(`  - ${name}`));

    if (plan.problems.length > 0) {
      console.error(`\n${plan.problems.length} problem(s) found, nothing written:`);
      plan.problems.forEach((problem) => console.error(`  - ${problem}`));
      process.exitCode = 1;
      return;
    }

    if (!shouldApply) {
      console.log('\nDry run only. Re-run with --apply to write trainerInfo.levelRules.');
      return;
    }

    const writeResult = await collection.replaceOne({ _id: enemyDoc._id }, withLevelRules(enemyDoc, plan.updates));
    console.log(`\nWrote levelRules (matched=${writeResult.matchedCount}, modified=${writeResult.modifiedCount})`);

    if (process.env.REDIS_URL) {
      const redis = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1, connectTimeout: 3000 });
      try {
        const deleted = await redis.del(...CACHE_KEYS_TO_CLEAR);
        console.log(`Cleared ${deleted} cached key(s): ${CACHE_KEYS_TO_CLEAR.join(', ')}`);
      } finally {
        redis.disconnect();
      }
    } else {
      console.warn(`REDIS_URL not set; clear ${CACHE_KEYS_TO_CLEAR.join(', ')} manually or wait for TTL expiry`);
    }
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

module.exports = { planLevelRules, isValidRule, withLevelRules };
