const { calculate: smogonCalculate, Pokemon, Move, Field, Side, Generations } = require('@smogon/calc');
const { getModels } = require('../game-data/loadModels');
const { items: smogonItems, abilities: smogonAbilities } = require('../game-data/tsOptions');
const calcDefenseType = require('../stats/typeInteractions');

const STATUS_MAP = {
  Healthy: '', Burn: 'brn', Burned: 'brn', Freeze: 'frz', Frozen: 'frz',
  Paralysis: 'par', Paralyzed: 'par', Poison: 'psn', Poisoned: 'psn',
  'Badly Poison': 'tox', 'Badly Poisoned': 'tox', Sleep: 'slp', Asleep: 'slp', Fainted: '',
};

// ─── Smogon helpers ───────────────────────────────────────────────────────────

const requirePokemonOverrides = (pokemon, label) => {
  if (!pokemon.rawStats || !pokemon.types) {
    const error = new Error(`${label}.rawStats and ${label}.types are required`);
    error.status = 400;
    throw error;
  }
  return { rawStats: pokemon.rawStats, types: [...pokemon.types] };
};

const sanitizeItem = (itemName) => {
  if (!itemName) return '';
  try { return smogonItems.includes(itemName) ? itemName : ''; } catch { return ''; }
};

const sanitizeAbility = (abilityName) => {
  if (!abilityName) return 'No Ability';
  try { return smogonAbilities.includes(abilityName) ? abilityName : 'No Ability'; } catch { return 'No Ability'; }
};

// ─── Radical Red ability modifier ─────────────────────────────────────────────

const applyRadicalRedAbilityFixes = (damageArray, attacker, defender, move, field, abilityToggles = {}, typeChart) => {
  let modifier = 1;

  if (attacker.ability === 'Illusion' && abilityToggles.illusion) modifier *= 1.3;

  if (attacker.ability === 'Defeatist') {
    const hpPercent = attacker.currentHP / attacker.maxHP;
    // RR lowers the Defeatist threshold from 50% to 33%
    modifier *= (hpPercent <= 0.33 ? 0.5 : 1) / (hpPercent <= 0.5 ? 0.5 : 1);
  }

  // RR raises Iron Fist from 1.2x to 1.3x — undo vanilla then apply RR multiplier
  if (attacker.ability === 'Iron Fist' && move.flags?.punch === 1) modifier *= 1.3 / 1.2;

  if (attacker.ability === 'Rivalry' && attacker.gender !== defender.gender) modifier *= 1.25 / 0.75;

  if (attacker.ability === 'Mega Launcher' && ['Flash Cannon', 'Spike Cannon', 'Snipe Shot'].includes(move.name)) modifier *= 1.5;
  if (attacker.ability === 'Liquid Voice' && move.flags?.sound === 1) modifier *= 1.2;
  if (attacker.ability === 'Reckless' && ['Explosion', 'Self-Destruct', 'Misty Explosion'].includes(move.name)) modifier *= 1.2;

  if (defender.ability === 'Bulletproof' && ['Snipe Shot', 'Flash Cannon', 'Spike Cannon'].includes(move.name)) modifier *= 0;
  if (defender.ability === 'Water Compaction' && move.type === 'Water') modifier *= 0.5;
  if (defender.ability === 'Flower Gift' && field?.weather === 'Sun') modifier /= 1.5;

  if (attacker.ability === 'Striker' && move.flags?.kick === 1) modifier *= 1.3;
  if (attacker.ability === 'Feline Prowess' && move.category === 'Special') modifier *= 2;
  if (attacker.ability === 'Sage Power' && move.category === 'Special') modifier *= 1.5;
  if (attacker.ability === 'ORAORAORAORA' && move.flags?.punch === 1) modifier *= 1.5;
  if (attacker.ability === 'Bull Rush' && abilityToggles.bullRush && move.category === 'Physical') modifier *= 1.2;

  if (attacker.ability === 'Fatal Precision') {
    const defense = calcDefenseType(defender.types, typeChart);
    if ([...defense.weaknesses, ...defense.doubleWeaknesses].includes(move.type)) modifier *= 1.2;
  }

  if (attacker.ability === 'Bone Zone' && move.type === 'Ground') {
    const defense = calcDefenseType(defender.types, typeChart);
    if ([...defense.resistances, ...defense.doubleResists].includes(move.type)) modifier *= 2;
  }

  if (attacker.ability === 'Cash Splash') {
    if (move.type === 'Water') modifier *= 2;
    if (attacker.status === 'Burned' && move.category === 'Physical') modifier *= 2;
  }

  if (attacker.ability === 'Quill Rush' && abilityToggles.quillRush && move.category === 'Physical') modifier *= 2;

  if (defender.ability === 'Mountaineer' && move.type === 'Rock') modifier *= 0;

  if (defender.ability === 'Primal Armor') {
    const defense = calcDefenseType(defender.types, typeChart);
    if ([...defense.weaknesses, ...defense.doubleWeaknesses].includes(move.type)) modifier *= 0.5;
  }

  if (defender.ability === 'Blubber Defense' && defender.rawStats.hp === defender.originalCurHP) modifier *= 0.5;
  if (defender.ability === 'Cash Splash' && move.type === 'Fire') modifier *= 0.5;

  return damageArray.map(d => Math.floor(d * modifier));
};

// ─── Core calculation ─────────────────────────────────────────────────────────

const requireMoveOverrides = (move) => {
  if (!move.name || !move.type) {
    const error = new Error('move.name and move.type are required');
    error.status = 400;
    throw error;
  }
};

const performCalculation = ({ attacker, defender, move, field, abilityToggles = {} }) => {
  const { typeChart } = getModels();
  const gen = Generations.get(9);

  const attackerOverrides = requirePokemonOverrides(attacker, 'attacker');
  let defenderOverrides = requirePokemonOverrides(defender, 'defender');
  requireMoveOverrides(move);

  if (attacker.ability === 'Bone Zone' && move.type === 'Ground') {
    defenderOverrides = {
      ...defenderOverrides,
      types: defenderOverrides.types?.filter(t => t !== 'Flying') ?? defenderOverrides.types,
    };
    if (defender.ability === 'Levitate' || defender.ability === 'Earth Eater') defenderOverrides.ability = '';
    if (defender.item === 'Air Balloon') defenderOverrides.item = '';
  }

  if (attacker.ability === 'Corrosion' && move.type === 'Poison' && defender.types?.includes('Steel')) {
    defenderOverrides = {
      ...defenderOverrides,
      types: defenderOverrides.types?.filter(t => t !== 'Steel'),
    };
  }

  const p1 = new Pokemon(gen, attacker.name, {
    level: attacker.level,
    nature: attacker.nature?.toLowerCase().replace(/\s/g, ''),
    evs: attacker.evs,
    ivs: attacker.ivs,
    boosts: attacker.boosts,
    item: sanitizeItem(attacker.item),
    ability: sanitizeAbility(attacker.ability),
    abilityOn: attacker.abilityOn,
    status: STATUS_MAP[attacker.status] ?? '',
    gender: attacker.gender,
    originalCurHP: attacker.currentHP,
    alliesFainted: attacker.alliesFainted ?? 0,
    ...attackerOverrides,
  });

  // Radical Red rewrites Flower Gift: instead of the vanilla in-sun Atk/SpD boost, it
  // raises the holder's Attack and Speed by 50%. @smogon/calc rebuilds rawStats from
  // species.baseStats on the internal clone it calculates against, so the scaling has to
  // live on species.baseStats (which the clone carries over). Unconditional — no weather
  // gate — and the vanilla isFlowerGift Side flag is never forwarded to the engine.
  if (field?.attackerSide?.isFlowerGift) {
    p1.species.baseStats.atk = Math.floor(p1.species.baseStats.atk * 1.5);
    p1.species.baseStats.spe = Math.floor(p1.species.baseStats.spe * 1.5);
  }

  const p2 = new Pokemon(gen, defender.name, {
    level: defender.level,
    nature: defender.nature?.toLowerCase().replace(/\s/g, ''),
    evs: defender.evs,
    ivs: defender.ivs,
    boosts: defender.boosts,
    item: sanitizeItem(defenderOverrides.item ?? defender.item),
    ability: sanitizeAbility(defenderOverrides.ability ?? defender.ability),
    abilityOn: defender.abilityOn,
    status: STATUS_MAP[defender.status] ?? '',
    gender: defender.gender,
    originalCurHP: defender.currentHP,
    ...defenderOverrides,
  });

  const moveObj = new Move(gen, move.name, {
    isCrit: move.isCrit ?? false,
    isZ: move.isZ ?? false,
    overrides: move,
  });

  const fieldData = new Field({
    gameType: field?.gameType ?? 'Singles',
    weather: field?.weather,
    terrain: field?.terrain,
    isGravity: field?.isGravity ?? false,
    isMagicRoom: field?.isMagicRoom ?? false,
    isWonderRoom: field?.isWonderRoom ?? false,
    attackerSide: new Side({
      isReflect: field?.attackerSide?.isReflect ?? false,
      isLightScreen: field?.attackerSide?.isLightScreen ?? false,
      isAuroraVeil: field?.attackerSide?.isAuroraVeil ?? false,
      isTailwind: field?.attackerSide?.isTailwind ?? false,
      isHelpingHand: field?.attackerSide?.isHelpingHand ?? false,
      isFriendGuard: field?.attackerSide?.isFriendGuard ?? false,
    }),
    defenderSide: new Side({
      isReflect: field?.defenderSide?.isReflect ?? false,
      isLightScreen: field?.defenderSide?.isLightScreen ?? false,
      isAuroraVeil: field?.defenderSide?.isAuroraVeil ?? false,
      isTailwind: field?.defenderSide?.isTailwind ?? false,
      isFriendGuard: field?.defenderSide?.isFriendGuard ?? false,
      spikes: field?.defenderSide?.spikes ?? 0,
      isSR: field?.defenderSide?.isSR ?? false,
      isStickyWeb: field?.defenderSide?.isStickyWeb ?? false,
    }),
  });

  const result = smogonCalculate(gen, p1, p2, moveObj, fieldData);

  let rawDamage;
  if (!result.damage || result.damage === 0) {
    rawDamage = Array(16).fill(0);
  } else if (!Array.isArray(result.damage)) {
    rawDamage = Array(16).fill(result.damage);
  } else if (Array.isArray(result.damage[0])) {
    const summed = result.damage.map(roll => roll.reduce((a, b) => a + b, 0));
    rawDamage = summed.length === 1 ? Array(16).fill(summed[0]) : summed;
  } else {
    rawDamage = result.damage.length === 1 ? Array(16).fill(result.damage[0]) : result.damage;
  }

  const correctedDamage = applyRadicalRedAbilityFixes(
    rawDamage,
    {
      ability: attacker.ability,
      currentHP: attacker.currentHP,
      maxHP: attacker.maxHP || p1.maxHP(),
      status: attacker.status,
      gender: attacker.gender,
      types: p1.types,
      rawStats: attackerOverrides.rawStats,
      evs: attacker.evs,
      ivs: attacker.ivs,
      level: attacker.level,
      originalCurHP: attacker.currentHP,
    },
    {
      ability: defender.ability,
      item: defender.item,
      types: p2.types,
      gender: defender.gender,
      rawStats: defenderOverrides.rawStats,
      evs: defender.evs,
      ivs: defender.ivs,
      level: defender.level,
      originalCurHP: defender.currentHP,
    },
    move,
    field,
    abilityToggles,
    typeChart,
  );

  const defenderHP = p2.maxHP();
  const correctedMin = Math.min(...correctedDamage);
  const correctedMax = Math.max(...correctedDamage);

  let description;
  try { description = result.desc(); } catch { description = result.moveDesc ?? move.name ?? ''; }

  return {
    damage: correctedDamage,
    range: [
      `${Math.round(((correctedMin / defenderHP) * 100).toFixed(1))}%`,
      `${Math.round(((correctedMax / defenderHP) * 100).toFixed(1))}%`,
    ],
    description,
    koChance: computeKOChance(result, correctedMax),
    rrModifiersApplied: true,
  };
};

// Switch-in scoring judges KOs off one representative roll, floor(maxRoll * 0.96),
// run through @smogon/calc's own KO logic so hazards on entry, end-of-turn residual
// damage, and toxic all count. n is 0 when the move deals no damage or needs more than
// 9 hits; `guaranteed` is true only when that single roll KOs in exactly n hits.
const KO_ROLL_FACTOR = 0.96;

const computeKOChance = (result, correctedMax) => {
  const koDamage = Math.floor(correctedMax * KO_ROLL_FACTOR);
  if (koDamage <= 0) return { n: 0, guaranteed: false, text: '' };
  result.damage = koDamage;
  try {
    const koChance = result.kochance(false);
    return { n: koChance.n ?? 0, guaranteed: koChance.chance === 1, text: koChance.text ?? '' };
  } catch {
    return { n: 0, guaranteed: false, text: '' };
  }
};

module.exports = { calculate: performCalculation };
