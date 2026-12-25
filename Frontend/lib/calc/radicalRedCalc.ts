import { calculate as smogonCalculate, Pokemon, Move, Field, Side, Generations, Result } from "@smogon/calc"
import { checkIntimidate } from "@smogon/calc/dist/mechanics/util"
import type { DamageResult, KOChance, PokemonMove, PokemonStatus } from "@/lib/utils/types.ts"

// Runs @smogon/calc in the browser and layers the Radical Red ability changes on top.
// Ported from the former Backend/battling/CalculationService.js; the golden-value tests
// in radicalRedCalc.test.ts pin its output to what the server used to return.

type PokemonOptions = NonNullable<ConstructorParameters<typeof Pokemon>[2]>
type MoveOptions = NonNullable<ConstructorParameters<typeof Move>[2]>
type FieldOptions = NonNullable<ConstructorParameters<typeof Field>[0]>

export interface CalcStats {
  hp: number
  atk: number
  def: number
  spa: number
  spd: number
  spe: number
}

export interface CalcPokemon {
  name: string
  level: number
  nature?: string
  item?: string
  ability?: string
  abilityOn?: boolean
  status?: string | PokemonStatus
  gender?: string
  currentHP: number
  maxHP?: number
  alliesFainted?: number
  evs: CalcStats
  ivs: CalcStats
  boosts?: Partial<CalcStats>
  rawStats?: CalcStats
  types?: string[]
}

export interface CalcSide {
  isReflect?: boolean
  isLightScreen?: boolean
  isAuroraVeil?: boolean
  isTailwind?: boolean
  isHelpingHand?: boolean
  isFlowerGift?: boolean
  isFriendGuard?: boolean
  spikes?: number
  isSR?: boolean
  isStickyWeb?: boolean
}

export interface CalcField {
  gameType?: string
  weather?: string
  terrain?: string
  isGravity?: boolean
  isMagicRoom?: boolean
  isWonderRoom?: boolean
  attackerSide?: CalcSide
  defenderSide?: CalcSide
}

export interface CalcInput {
  attacker: CalcPokemon
  defender: CalcPokemon
  move: PokemonMove
  field?: CalcField
  // Doubles only: how many opposing active Pokemon other than the defender have
  // Intimidate switched on. Each one lowers the attacker's Attack like in game.
  opposingIntimidateCount?: number
  // How many times a multi-hit move lands. Unset keeps @smogon/calc's default.
  moveHits?: number
}

// Same shape as the /misc/types type chart: { [defendingType]: { [attackingType]: multiplier } }.
export type TypeChart = Record<string, object>

const gen = Generations.get(9)
const SMOGON_ITEMS = new Set([...gen.items].map(item => item.name as string))
const SMOGON_ABILITIES = new Set([...gen.abilities].map(ability => ability.name as string))

const STATUS_MAP: Record<string, PokemonOptions["status"]> = {
  Healthy: "", Burn: "brn", Burned: "brn", Freeze: "frz", Frozen: "frz",
  Paralysis: "par", Paralyzed: "par", Poison: "psn", Poisoned: "psn",
  "Badly Poison": "tox", "Badly Poisoned": "tox", Sleep: "slp", Asleep: "slp", Fainted: "",
}

// Switch-in scoring judges KOs off one representative roll, floor(maxRoll * 0.96),
// run through @smogon/calc's own KO logic so hazards on entry, end-of-turn residual
// damage, and toxic all count.
const KO_ROLL_FACTOR = 0.96

// The editor's average roll, floor(maxRoll * 0.93), drives the KO / strongest-move markers.
// It judges a Pokemon already on the field, so entry hazards are left out while end-of-turn
// residuals (Leftovers, burn, poison, toxic, weather, Grassy Terrain) still count.
export const AVERAGE_ROLL_FACTOR = 0.93

// The editor sends a { name, description } status object; a plain name is accepted too.
const toSmogonStatus = (status: string | PokemonStatus | undefined): PokemonOptions["status"] => {
  const statusName = typeof status === "string" ? status : status?.name ?? ""
  return STATUS_MAP[statusName] ?? ""
}

const sanitizeItem = (itemName: string | undefined): string =>
  itemName && SMOGON_ITEMS.has(itemName) ? itemName : ""

const sanitizeAbility = (abilityName: string | undefined): string =>
  abilityName && SMOGON_ABILITIES.has(abilityName) ? abilityName : "No Ability"

const requireStatsAndTypes = (pokemon: CalcPokemon, label: string) => {
  if (!pokemon.rawStats || !pokemon.types) {
    throw new Error(`${label}.rawStats and ${label}.types are required`)
  }
}

// @smogon/calc looks species up in its vanilla Gen 9 data. Radical Red changes many
// base stats and types, so the database values (rawStats holds base stats) replace them.
const radicalRedSpeciesOverrides = (pokemon: CalcPokemon): PokemonOptions["overrides"] => ({
  baseStats: pokemon.rawStats,
  types: pokemon.types,
} as PokemonOptions["overrides"])

// Product of the type chart multipliers for every defending type. Types the chart
// doesn't list count as neutral rather than breaking the calculation.
const typeEffectiveness = (moveType: string, defenderTypes: readonly string[], typeChart: TypeChart): number =>
  defenderTypes.reduce((multiplier, defenderType) => {
    const row = typeChart[defenderType]
    const value: unknown = row ? Reflect.get(row, moveType) : undefined
    return typeof value === "number" ? multiplier * value : multiplier
  }, 1)

const isSuperEffective = (moveType: string, defenderTypes: readonly string[], typeChart: TypeChart): boolean => {
  const effectiveness = typeEffectiveness(moveType, defenderTypes, typeChart)
  return effectiveness === 2 || effectiveness === 4
}

const isResisted = (moveType: string, defenderTypes: readonly string[], typeChart: TypeChart): boolean => {
  const effectiveness = typeEffectiveness(moveType, defenderTypes, typeChart)
  return effectiveness === 0.5 || effectiveness === 0.25
}

interface AbilityFixAttacker {
  ability?: string
  abilityOn?: boolean
  currentHP: number
  maxHP: number
  status?: string | PokemonStatus
  gender?: string
}

interface AbilityFixDefender {
  ability?: string
  types: readonly string[]
  gender?: string
  maxHP: number
  currentHP: number
}

const moveHasFlag = (move: PokemonMove, flag: string): boolean => {
  const flags = move.flags
  return typeof flags === "object" && flags !== null && Reflect.get(flags, flag) === 1
}

const applyRadicalRedAbilityFixes = (
  damageRolls: number[],
  attacker: AbilityFixAttacker,
  defender: AbilityFixDefender,
  move: PokemonMove,
  field: CalcField | undefined,
  typeChart: TypeChart,
): number[] => {
  const moveType = move.type ?? ""
  let modifier = 1

  if (attacker.ability === "Illusion" && attacker.abilityOn) modifier *= 1.3

  if (attacker.ability === "Defeatist") {
    const hpPercent = attacker.currentHP / attacker.maxHP
    // RR lowers the Defeatist threshold from 50% to 33%
    modifier *= (hpPercent <= 0.33 ? 0.5 : 1) / (hpPercent <= 0.5 ? 0.5 : 1)
  }

  // RR raises Iron Fist from 1.2x to 1.3x — undo vanilla then apply RR multiplier
  if (attacker.ability === "Iron Fist" && moveHasFlag(move, "punch")) modifier *= 1.3 / 1.2

  if (attacker.ability === "Rivalry" && attacker.gender !== defender.gender) modifier *= 1.25 / 0.75

  if (attacker.ability === "Mega Launcher" && ["Flash Cannon", "Spike Cannon", "Snipe Shot"].includes(move.name)) modifier *= 1.5
  if (attacker.ability === "Liquid Voice" && moveHasFlag(move, "sound")) modifier *= 1.2
  if (attacker.ability === "Reckless" && ["Explosion", "Self-Destruct", "Misty Explosion"].includes(move.name)) modifier *= 1.2

  if (defender.ability === "Bulletproof" && ["Snipe Shot", "Flash Cannon", "Spike Cannon"].includes(move.name)) modifier *= 0
  if (defender.ability === "Water Compaction" && moveType === "Water") modifier *= 0.5
  if (defender.ability === "Flower Gift" && field?.weather === "Sun") modifier /= 1.5

  if (attacker.ability === "Striker" && moveHasFlag(move, "kick")) modifier *= 1.3
  if (attacker.ability === "Feline Prowess" && move.category === "Special") modifier *= 2
  if (attacker.ability === "Sage Power" && move.category === "Special") modifier *= 1.5
  if (attacker.ability === "ORAORAORAORA" && moveHasFlag(move, "punch")) modifier *= 1.5
  if (attacker.ability === "Bull Rush" && attacker.abilityOn && move.category === "Physical") modifier *= 1.2

  if (attacker.ability === "Fatal Precision" && isSuperEffective(moveType, defender.types, typeChart)) modifier *= 1.2

  if (attacker.ability === "Bone Zone" && moveType === "Ground" && isResisted(moveType, defender.types, typeChart)) modifier *= 2

  const attackerStatus = toSmogonStatus(attacker.status)

  if (attacker.ability === "Cash Splash") {
    if (moveType === "Water") modifier *= 2
    if (attackerStatus === "brn" && move.category === "Physical") modifier *= 2
  }

  // Radical Red turns Freeze into frostbite: the Pokemon keeps moving, but its Special
  // Attack is halved. @smogon/calc's vanilla freeze has no damage effect, so it is added here.
  if (attackerStatus === "frz" && move.category === "Special") modifier *= 0.5

  if (attacker.ability === "Quill Rush" && attacker.abilityOn && move.category === "Physical") modifier *= 2

  if (defender.ability === "Mountaineer" && moveType === "Rock") modifier *= 0

  if (defender.ability === "Primal Armor" && isSuperEffective(moveType, defender.types, typeChart)) modifier *= 0.5

  // Blubber Defense halves damage while the holder is at full HP.
  if (defender.ability === "Blubber Defense" && defender.currentHP >= defender.maxHP) modifier *= 0.5
  if (defender.ability === "Cash Splash" && moveType === "Fire") modifier *= 0.5

  return damageRolls.map(roll => Math.floor(roll * modifier))
}

const normalizeDamageRolls = (damage: Result["damage"]): number[] => {
  if (!damage || damage === 0) return Array(16).fill(0)
  if (!Array.isArray(damage)) return Array(16).fill(damage)
  if (Array.isArray(damage[0])) {
    const summed = (damage as number[][]).map(roll => roll.reduce((total, hit) => total + hit, 0))
    return summed.length === 1 ? Array(16).fill(summed[0]) : summed
  }
  const rolls = damage as number[]
  return rolls.length === 1 ? Array(16).fill(rolls[0]) : rolls
}

// n is 0 when the move deals no damage or needs more than 9 hits; `guaranteed` is
// true only when that single roll KOs in exactly n hits.
const computeKOChance = (result: Result, koDamage: number): KOChance => {
  if (koDamage <= 0) return { n: 0, guaranteed: false, text: "" }
  result.damage = koDamage
  try {
    const koChance = result.kochance(false)
    return { n: koChance.n ?? 0, guaranteed: koChance.chance === 1, text: koChance.text ?? "" }
  } catch {
    return { n: 0, guaranteed: false, text: "" }
  }
}

const computeAverageKOChance = (result: Result, averageDamage: number): KOChance => {
  const fieldWithHazards = result.field
  const fieldWithoutHazards = fieldWithHazards.clone()
  fieldWithoutHazards.defenderSide.spikes = 0
  fieldWithoutHazards.defenderSide.isSR = false
  result.field = fieldWithoutHazards
  try {
    return computeKOChance(result, averageDamage)
  } finally {
    result.field = fieldWithHazards
  }
}

const buildSide = (side: CalcSide | undefined, includeHelpingHand: boolean, includeHazards: boolean): Side =>
  new Side({
    isReflect: side?.isReflect ?? false,
    isLightScreen: side?.isLightScreen ?? false,
    isAuroraVeil: side?.isAuroraVeil ?? false,
    isTailwind: side?.isTailwind ?? false,
    isFriendGuard: side?.isFriendGuard ?? false,
    ...(includeHelpingHand ? { isHelpingHand: side?.isHelpingHand ?? false } : {}),
    ...(includeHazards ? {
      spikes: side?.spikes ?? 0,
      isSR: side?.isSR ?? false,
      isStickyWeb: side?.isStickyWeb ?? false,
    } : {}),
  })

// Every move @smogon/calc's calculateBasePowerSMSSSV gives its own power formula.
const BASE_POWER_FORMULA_MOVES = new Set([
  "Payback", "Bolt Beak", "Fishious Rend", "Pursuit", "Electro Ball", "Gyro Ball", "Punishment",
  "Low Kick", "Grass Knot", "Hex", "Infernal Parade", "Barb Barrage", "Heavy Slam", "Heat Crash",
  "Stored Power", "Power Trip", "Acrobatics", "Assurance", "Wake-Up Slap", "Smelling Salts",
  "Weather Ball", "Terrain Pulse", "Rising Voltage", "Psyblade", "Fling", "Dragon Energy",
  "Eruption", "Water Spout", "Flail", "Reversal", "Natural Gift", "Nature Power", "Water Shuriken",
  "Triple Axel", "Triple Kick", "Crush Grip", "Wring Out", "Hard Press", "Tera Blast",
])

const TYPED_POWER_PLACEHOLDER = "Typed Power Move"

const normalizeNature = (nature: string | undefined) =>
  nature?.toLowerCase().replace(/\s/g, "") as PokemonOptions["nature"]

export const calculateDamage = (input: CalcInput, typeChart: TypeChart): DamageResult => {
  const attacker = input.attacker
  const defender = input.defender
  const move = input.move
  const field = input.field

  requireStatsAndTypes(attacker, "attacker")
  requireStatsAndTypes(defender, "defender")
  if (!move.name || !move.type) throw new Error("move.name and move.type are required")

  // Bone Zone lets Ground moves hit through Levitate, Earth Eater and Air Balloon.
  // An empty ability here makes @smogon/calc fall back to the species' first ability,
  // exactly as the server version did.
  const ignoresGroundImmunity = attacker.ability === "Bone Zone" && move.type === "Ground"
  const defenderAbility = ignoresGroundImmunity && (defender.ability === "Levitate" || defender.ability === "Earth Eater")
    ? ""
    : sanitizeAbility(defender.ability)
  const defenderItem = ignoresGroundImmunity && defender.item === "Air Balloon" ? "" : sanitizeItem(defender.item)

  const attackerPokemon = new Pokemon(gen, attacker.name, {
    level: attacker.level,
    nature: normalizeNature(attacker.nature),
    evs: attacker.evs,
    ivs: attacker.ivs,
    boosts: attacker.boosts,
    item: sanitizeItem(attacker.item) as PokemonOptions["item"],
    ability: sanitizeAbility(attacker.ability) as PokemonOptions["ability"],
    abilityOn: attacker.abilityOn,
    status: toSmogonStatus(attacker.status),
    gender: attacker.gender as PokemonOptions["gender"],
    originalCurHP: attacker.currentHP,
    alliesFainted: attacker.alliesFainted ?? 0,
    overrides: radicalRedSpeciesOverrides(attacker),
  })

  // Intimidate from the defender itself is applied by @smogon/calc. In doubles the
  // defender's partner can also have Intimidated the attacker, so each such partner
  // runs the library's own Intimidate rules (Clear Body, Defiant, Simple, ...) here.
  // The stand-in holder only needs the ability; its species is never read.
  for (let partner = 0; partner < (input.opposingIntimidateCount ?? 0); partner++) {
    const intimidator = new Pokemon(gen, attacker.name, { ability: "Intimidate" as PokemonOptions["ability"], abilityOn: true })
    checkIntimidate(gen, intimidator, attackerPokemon)
  }

  // Radical Red rewrites Flower Gift: instead of the vanilla in-sun Atk/SpD boost, it
  // raises the holder's Attack and Speed by 50%. @smogon/calc rebuilds rawStats from
  // species.baseStats on the internal clone it calculates against, so the scaling has to
  // live on species.baseStats (which the clone carries over). Unconditional — no weather
  // gate — and the vanilla isFlowerGift Side flag is never forwarded to the engine.
  if (field?.attackerSide?.isFlowerGift) {
    const baseStats = attackerPokemon.species.baseStats as CalcStats
    baseStats.atk = Math.floor(baseStats.atk * 1.5)
    baseStats.spe = Math.floor(baseStats.spe * 1.5)
  }

  const defenderPokemon = new Pokemon(gen, defender.name, {
    level: defender.level,
    nature: normalizeNature(defender.nature),
    evs: defender.evs,
    ivs: defender.ivs,
    boosts: defender.boosts,
    item: defenderItem as PokemonOptions["item"],
    ability: defenderAbility as PokemonOptions["ability"],
    abilityOn: defender.abilityOn,
    status: toSmogonStatus(defender.status),
    gender: defender.gender as PokemonOptions["gender"],
    originalCurHP: defender.currentHP,
    overrides: radicalRedSpeciesOverrides(defender),
  })

  // A typed base power on a move whose power @smogon/calc works out itself (Eruption,
  // Low Kick, ...) would be ignored, so the library's copy is renamed to a placeholder
  // that falls through to the plain move.bp branch. The real name goes back into the text.
  const forcesTypedPower = Boolean(move.basePowerEdited) && BASE_POWER_FORMULA_MOVES.has(move.name)
  const smogonMove = new Move(gen, move.name, {
    isCrit: Boolean(move.isCrit),
    overrides: (forcesTypedPower ? { ...move, name: TYPED_POWER_PLACEHOLDER } : move) as MoveOptions["overrides"],
    ...(input.moveHits ? { hits: input.moveHits } : {}),
  })

  const smogonField = new Field({
    gameType: (field?.gameType ?? "Singles") as FieldOptions["gameType"],
    weather: field?.weather as FieldOptions["weather"],
    terrain: field?.terrain as FieldOptions["terrain"],
    isGravity: field?.isGravity ?? false,
    isMagicRoom: field?.isMagicRoom ?? false,
    isWonderRoom: field?.isWonderRoom ?? false,
    attackerSide: buildSide(field?.attackerSide, true, false),
    defenderSide: buildSide(field?.defenderSide, false, true),
  })

  const result = smogonCalculate(gen, attackerPokemon, defenderPokemon, smogonMove, smogonField)

  const correctedDamage = applyRadicalRedAbilityFixes(
    normalizeDamageRolls(result.damage),
    {
      ability: attacker.ability,
      abilityOn: attacker.abilityOn,
      currentHP: attacker.currentHP,
      maxHP: attacker.maxHP || attackerPokemon.maxHP(),
      status: attacker.status,
      gender: attacker.gender,
    },
    {
      ability: defender.ability,
      types: defenderPokemon.types,
      gender: defender.gender,
      maxHP: defender.maxHP || defenderPokemon.maxHP(),
      currentHP: defender.currentHP,
    },
    move,
    field,
    typeChart,
  )

  const defenderHP = defenderPokemon.maxHP()
  const correctedMin = Math.min(...correctedDamage)
  const correctedMax = Math.max(...correctedDamage)
  const averageDamage = Math.floor(correctedMax * AVERAGE_ROLL_FACTOR)

  let description: string
  try {
    description = result.desc().replaceAll(TYPED_POWER_PLACEHOLDER, move.name)
  } catch {
    description = move.name
  }

  return {
    damage: correctedDamage,
    range: [
      `${Math.round(Number(((correctedMin / defenderHP) * 100).toFixed(1)))}%`,
      `${Math.round(Number(((correctedMax / defenderHP) * 100).toFixed(1)))}%`,
    ],
    description,
    koChance: computeKOChance(result, Math.floor(correctedMax * KO_ROLL_FACTOR)),
    averageDamage,
    averageKO: computeAverageKOChance(result, averageDamage),
  }
}
