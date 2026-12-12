// Brings the `moves` collection in line with the Radical Red 4.0 move list.
// Dry run by default; pass --apply to write. Usage: node scripts/applyMoveCorrections40.js [--apply]
require('dotenv').config();
const { MongoClient } = require('mongodb');

const MOVE_CORRECTIONS = {
  cut: { accuracy: 100, pp: 25, desc: 'A basic attack. It can be used to cut down thin trees and grass.' },
  whirlwind: { pp: 5, desc: 'The foe is made to switch out with an ally. In the wild, the battle ends.' },
  sandattack: { boosts: { atk: -1 }, desc: 'The user throws sand at the foe, lowering its Attack.' },
  furyattack: { basePower: 20, desc: 'The foe is jabbed repeatedly with a horn or beak two to five times.' },
  growl: { pp: 15, desc: 'The user growls in a cute way, making the foe lower its Attack stat.' },
  roar: { pp: 5, desc: 'The foe is made to switch out with an ally. In the wild, the battle ends.' },
  hyperbeam: { accuracy: 100, desc: 'A severely damaging attack that makes the user rest on the next turn.' },
  absorb: { basePower: 25, desc: 'An attack that absorbs half the damage it inflicted to restore HP.' },
  smokescreen: { pp: 10, boosts: { atk: -1 }, desc: 'The user throws smoke at the foe, lowering its Attack.' },
  haze: { pp: 5, desc: 'Eliminates all stat changes among all Pokemon engaged in battle.' },
  metronome: { pp: 30, desc: 'Waggles a finger and stimulates the brain into using any move at random.' },
  selfdestruct: { desc: "The user blows up to inflict severe damage, even making itself faint. Halves the target's Defense (listed power is doubled to account for this)." },
  leechlife: { pp: 15, desc: 'An attack that absorbs half the damage it inflicted to restore HP.' },
  flash: { pp: 10, desc: "The user flashes a bright light. It may lower the foe's Attack (50% chance)." },
  explosion: { desc: "The user explodes to inflict terrible damage even while fainting itself. Halves the target's Defense (listed power is doubled to account for this)." },
  bonemerang: { accuracy: 100, desc: 'The user throws a bone that hits the foe once, then once again on return.' },
  mudslap: { basePower: 40, secondary: null, desc: 'The user hurls mud at the foe, dealing minimal damage.' },
  charm: { pp: 5, desc: "The foe is charmed by the user's cute appeals, sharply cutting its Attack." },
  rapidspin: { desc: "An attack that frees the user from Bind, Wrap, Leech Seed, and Spikes. It also raises the user's Speed." },
  smellingsalts: { type: 'Fighting', desc: "Doubly effective on a paralyzed foe, but it also cures the foe's paralysis." },
  lusterpurge: { basePower: 95, desc: "A burst of light injures the foe. It may also lower the foe's Sp. Def." },
  mistball: { basePower: 95, desc: "A flurry of down hits the foe. It may also lower the foe's Sp. Atk." },
  poisontail: { basePower: 60, desc: 'An attack with a high critical-hit ratio. It may also poison the foe.' },
  hammerarm: { accuracy: 100, desc: "The user swings its heavy fist. It also lowers the user's Speed." },
  mudbomb: { accuracy: 100, secondary: null, desc: 'The foe is struck with a mud ball.' },
  leaftornado: { accuracy: 100, secondary: null, desc: 'Sharp leaves circle the foe.' },
  circlethrow: { pp: 5, desc: 'The foe is made to switch out with an ally. In the wild, the battle ends.' },
  mirrorshot: { accuracy: 100, secondary: null, desc: 'The user looses a flash of energy to damage.' },
  razorshell: { critRatio: 2, desc: 'The foe is cut by sharp shells. It has a high critical-hit ratio.' },
  fairywind: { secondary: null, desc: 'The user stirs up a fairy wind and strikes the foe with it.' },
  babydolleyes: { pp: 10, desc: "A cute stare that lowers the foe's Attack stat. It is sure to go first." },
  dragonrush: { 'secondary.chance': 30, desc: 'A tackle exhibiting devastating menace. This may also make the target flinch (30% chance).' },
  darkvoid: { accuracy: 80, desc: 'All foes are taken into a world of total darkness that makes them sleep.' },
  playnice: { pp: 10, desc: 'The target loses its will to fight. This lowers its Attack.' },
  roaroftime: { pp: 10, priority: -6, desc: 'An attack which distorts time. The foe is made to switch out with an ally.' },
  spacialrend: { accuracy: 100, desc: 'An attack that tears the space around it. Critical hits land more easily.' },
  judgment: { pp: 5, desc: 'An attack which changes type, depending on which kind of Plate the user is holding.' },
  healorder: { pp: 5, desc: 'The user calls out its underlings to heal it. The user regains up to half of its max HP.' },
  kingsshield: { pp: 5, desc: "The user protects itself from damage, and changes the user's form if applicable." },
  diamondstorm: { secondary: { chance: 50, self: { boosts: { def: 2 } } }, desc: "The user whips up a storm of diamonds to damage the foes. This may also sharply raise the user's Defense (50% chance)." },
  nightdaze: { basePower: 95, accuracy: 100, secondary: null, desc: 'The user releases a pitch-black blast at its target.' },
  aquafang: { pp: 10, desc: 'The user bites the foe with aquatic force.' },
  freezeshock: { accuracy: 100, desc: 'A two-turn attack that hits the foe with electrically charged ice. It may paralyze the foe.' },
  iceburn: { accuracy: 100, desc: 'A two-turn attack that surrounds the foe with ultracold, freezing wind. It may burn the foe.' },
  spikyshield: { pp: 5, desc: 'Aside from protecting the user from attacks, this also damages attackers who make contact.' },
  banefulbunker: { pp: 5, desc: 'Protects the user from attacks and also poisons attackers who make contact.' },
  highhorsepower: { accuracy: 100, desc: 'The user fiercely attacks the target using its entire body.' },
  lunge: { pp: 10, desc: "The user makes a lunge at the foe, attacking with full force. This lowers the foe's Attack." },
  tropkick: { pp: 10, desc: 'The user lands an intense kick of tropical origins on the target. It lowers Attack.' },
  fishiousrend: { pp: 5, desc: 'If the user moves before the target, the power of this move is doubled.' },
  breakingswipe: { pp: 10, desc: "The user attacks by swinging its tail, lowering both the targets' Attack." },
  obstruct: { accuracy: true, pp: 5, desc: "The user protects itself, and harshly lowers the foe's Defense on contact." },
  expandingforce: { pp: 20, desc: "The move's power increases and damages all opposing targets in Psychic Terrain." },
  scaleshot: { pp: 25, desc: 'It hits two to five times in a row. Raises Speed, but lowers Defense.' },
  mistyexplosion: { desc: "The user explodes. It halves the target's Sp. Def (listed power is doubled to account for this), and becomes stronger in Misty Terrain." },
  grassyglide: { basePower: 55, desc: 'The user glides on the ground to attack. Moves first on Grassy Terrain.' },
  dualwingbeat: { accuracy: 100, desc: 'The user slams the target with its wings. The target is hit twice in a row.' },
  junglehealing: { pp: 5, desc: 'The user restores HP and the status of itself and its ally in battle.' },
  freezingglare: { 'secondary.chance': 30, desc: 'The user attacks with psychic power. It may leave the target frozen (30% chance).' },
  forbiddenspell: { pp: 1, desc: 'The user conjures an ancient, corrupt spell that brings unexpected power.' },
  zippyzap: { pp: 5, desc: 'The user bursts with electricity, going first and always resulting in a critical hit.' },
  sappyseed: { pp: 5, desc: "The user scatters seeds to attack, draining the target's HP every turn." },
  freezyfrost: { pp: 5, desc: 'The user attacks with a large crystal that removes all stat changes on the field.' },
  stoneaxe: { critRatio: 2, desc: 'The user swings with an axe that has a high critical-hit ratio and sets Stealth Rock.' },
  victorydance: { pp: 20, desc: 'The user triumphantly dances, raising its Attack, Defense, and Speed.' },
  ceaselessedge: { critRatio: 2, desc: 'This attack has a high critical-hit ratio and sets a layer of Spikes.' },
  triplearrows: { pp: 15, desc: 'This attack has a high chance of a critical hit, can lower Defense, and flinch.' },
  barbbarrage: { pp: 15, 'secondary.chance': 50, desc: 'This attack deals double damage to a target with a status problem, and can inflict poison (50% chance).' },
  chloroblast: { basePower: 120, accuracy: 100, pp: 15, desc: 'The user launches its amassed chlorophyll to inflict damage. It also hurts the user a little.' },
  bittermalice: { basePower: 60, pp: 15, secondary: { chance: 30, status: 'frz' }, desc: 'This attack deals double damage to a target with a status problem, and can frostbite the foe (30% chance).' },
  mountaingale: { basePower: 120, accuracy: 90, pp: 5, desc: 'The user hurls giant chunks of ice at the foe that may cause it to flinch.' },
  psyshieldbash: { accuracy: 100, desc: "The user slams into the foe with psychic energy. It raises the user's Defense too." },
  mysticalpower: { accuracy: 100, desc: 'After dealing damage, the user raises its Special Attack.' },
  wavecrash: { pp: 15, desc: 'The user is shrouded in water and slams the foe. It also hurts the user a little.' },
  hyperdrill: { pp: 10, desc: 'The user drills the target quickly, hitting through protection.' },
  aquacutter: { pp: 10, desc: 'The foe is cut by sharp pressurized water. It has a high critical-hit ratio.' },
  glaiverush: { pp: 10, desc: 'After this hits, the foe cannot miss the next turn, and deals double damage.' },
  twinbeam: { basePower: 50, desc: 'The user fires beams from its eyes at the target. This move hits twice.' },
  pounce: { basePower: 60, accuracy: true, pp: 10, desc: 'The user pounces on the target, lowering its Speed stat.' },
  takeheart: { pp: 5, type: 'Fairy', desc: 'The user raises Sp. Atk and Sp. Def and also cures its status.' },
  silktrap: { pp: 5, desc: "The user protects itself, and lowers the foe's Speed stat on contact." },
  tripledive: { basePower: 40, accuracy: 90, desc: 'The user hits the target with three splashes of water in a row.' },
  filletaway: { accuracy: 100, desc: 'The user sharply boosts its Attack, Sp. Atk, and Speed by using its own HP.' },
  bleakwindstorm: { secondary: { chance: 20, status: 'frz' }, desc: 'The foe is caught in a fierce cold wind that can cause frostbite (20% chance).' },
  springtidestorm: { pp: 10, desc: 'The foe is caught in a wind filled with love and hate. Can lower Atk.' },
};

const buildSetOperations = (movesDocument) => {
  const setOperations = {};
  const missingMoves = [];
  for (const moveId of Object.keys(MOVE_CORRECTIONS)) {
    if (!movesDocument[moveId]) {
      missingMoves.push(moveId);
      continue;
    }
    const correction = MOVE_CORRECTIONS[moveId];
    for (const field of Object.keys(correction)) {
      if (field === 'desc') {
        setOperations[`${moveId}.desc`] = correction.desc;
        setOperations[`${moveId}.shortDesc`] = correction.desc;
      } else {
        setOperations[`${moveId}.${field}`] = correction[field];
      }
    }
  }
  return { setOperations, missingMoves };
};

const readPath = (document, path) => path.split('.').reduce((value, key) => (value == null ? undefined : value[key]), document);

const run = async () => {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI environment variable is not set');
  const shouldApply = process.argv.includes('--apply');
  const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  await client.connect();
  try {
    const movesCollection = client.db(process.env.MONGODB_DB || 'Radical-Red-Database').collection('moves');
    const movesDocument = await movesCollection.findOne({});
    const plan = buildSetOperations(movesDocument);
    if (plan.missingMoves.length) throw new Error(`Moves not found in collection: ${plan.missingMoves.join(', ')}`);

    const changedPaths = Object.keys(plan.setOperations).filter(
      (path) => JSON.stringify(readPath(movesDocument, path)) !== JSON.stringify(plan.setOperations[path]),
    );
    for (const path of changedPaths) {
      if (path.endsWith('Desc') || path.endsWith('.desc')) continue;
      console.log(`${path}: ${JSON.stringify(readPath(movesDocument, path))} -> ${JSON.stringify(plan.setOperations[path])}`);
    }
    console.log(`\n${Object.keys(MOVE_CORRECTIONS).length} moves, ${changedPaths.length} field changes (including descriptions).`);

    if (!shouldApply) {
      console.log('Dry run only. Re-run with --apply to write.');
      return;
    }
    const updateResult = await movesCollection.updateOne({ _id: movesDocument._id }, { $set: plan.setOperations });
    console.log(`Applied: matched ${updateResult.matchedCount}, modified ${updateResult.modifiedCount}.`);
  } finally {
    await client.close();
  }
};

run().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
