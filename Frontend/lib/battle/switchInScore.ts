import { KOChance, Pokemon, PokemonMove } from "@/lib/utils/types"
import { EffectiveStats } from "@/lib/battle/effectiveStats"
import { activeItemName } from "@/lib/utils/formatters"

export const WALL_POINTS = 2
export const SPEED_POINTS = 14
export const HARMLESS_MOVESET_POINTS = 17
export const THREAT_PENALTY = 1

const isRealMove = (move: PokemonMove | undefined): move is PokemonMove =>
  !!move && !!move.name && move.name !== "None"

const isStatusMove = (move: PokemonMove): boolean => move.category === "Status"

export const attackerMoves = (attacker: Pokemon): PokemonMove[] => attacker.moveset.filter(isRealMove)

const LOADED_DICE_MINIMUM_HITS = 4

export interface HitRange {
  minimum: number
  maximum: number
}

// Only moves with a random hit count (Bullet Seed's 2-5) have a range. Fixed-count
// moves, and Triple Axel / Population Bomb style moves (a single number with per-hit
// accuracy), return undefined so the calculator keeps its own count.
export const moveHitRange = (move: PokemonMove): HitRange | undefined => {
  const multihit = move.multihit
  if (!Array.isArray(multihit) || multihit.length !== 2) return undefined
  return { minimum: Number(multihit[0]), maximum: Number(multihit[1]) }
}

// The hit count the editor shows before the user picks one: the calculator's usual
// one-above-minimum, the maximum with Skill Link, and 4 with Loaded Dice.
export const defaultMoveHits = (move: PokemonMove, attacker: Pokemon): number | undefined => {
  const range = moveHitRange(move)
  if (!range) return undefined
  if (attacker.ability?.name === "Skill Link") return range.maximum
  if (activeItemName(attacker) === "Loaded Dice") return Math.min(LOADED_DICE_MINIMUM_HITS, range.maximum)
  return Math.min(range.minimum + 1, range.maximum)
}

// Switch-in scoring assumes a random-hit-count move lands its fewest hits. Skill Link
// always hits the maximum and Loaded Dice never hits fewer than 4.
export const switchInMoveHits = (move: PokemonMove, attacker: Pokemon): number | undefined => {
  const range = moveHitRange(move)
  if (!range) return undefined
  if (attacker.ability?.name === "Skill Link") return range.maximum
  if (activeItemName(attacker) === "Loaded Dice") return Math.min(LOADED_DICE_MINIMUM_HITS, range.maximum)
  return range.minimum
}

// The switch-in walls the attacker when its defenses meet or beat every offensive stat
// the attacker actually uses: Def vs Atk if it has a physical move, SpD vs SpA if it has
// a special move, both if it has both. An all-status attacker has nothing to wall.
export const wallsAttacker = (
  switchInStats: EffectiveStats,
  attackerStats: EffectiveStats,
  moves: PokemonMove[],
): boolean => {
  const hasPhysical = moves.some(move => move.category === "Physical")
  const hasSpecial = moves.some(move => move.category === "Special")
  if (!hasPhysical && !hasSpecial) return false
  const wallsPhysical = !hasPhysical || switchInStats.Def >= attackerStats.Atk
  const wallsSpecial = !hasSpecial || switchInStats.SpD >= attackerStats.SpA
  return wallsPhysical && wallsSpecial
}

export const outspeedsAttacker = (switchInStats: EffectiveStats, attackerStats: EffectiveStats): boolean =>
  switchInStats.Spe >= attackerStats.Spe

export interface SwitchInChecks {
  walls: boolean
  outspeeds: boolean
  harmless: boolean
  threatened: boolean
}

// A threatened switch-in (2HKO in singles, weak to a move in doubles) is no longer
// walling, and a harmless moveset already earns more than the wall, so the wall
// points only count when neither applies. Possible scores: 0, 2, 13, 14, 16, 17, 31.
export const combineSwitchInScore = (checks: SwitchInChecks): number => {
  let score = 0
  if (checks.walls && !checks.harmless && !checks.threatened) score += WALL_POINTS
  if (checks.outspeeds) score += SPEED_POINTS
  if (checks.harmless) score += HARMLESS_MOVESET_POINTS
  if (checks.threatened) score -= THREAT_PENALTY
  return Math.max(0, score)
}

export interface SinglesScoreInput {
  attacker: Pokemon
  attackerStats: EffectiveStats
  switchInStats: EffectiveStats
  // KO result per attacker moveset index; only damaging moves need an entry.
  koChanceByMoveIndex: (KOChance | undefined)[]
}

// Returns null until every damaging move has a KO result to judge by.
export const scoreSinglesSwitchIn = (input: SinglesScoreInput): number | null => {
  const damagingKOs: KOChance[] = []
  for (let index = 0; index < input.attacker.moveset.length; index++) {
    const move = input.attacker.moveset[index]
    if (!isRealMove(move) || isStatusMove(move)) continue
    const koChance = input.koChanceByMoveIndex[index]
    if (!koChance) return null
    damagingKOs.push(koChance)
  }

  if (damagingKOs.some(koChance => koChance.n === 1)) return 0

  return combineSwitchInScore({
    walls: wallsAttacker(input.switchInStats, input.attackerStats, attackerMoves(input.attacker)),
    outspeeds: outspeedsAttacker(input.switchInStats, input.attackerStats),
    // n === 0 covers immune hits and anything needing more than 9 hits.
    harmless: damagingKOs.every(koChance => koChance.n === 0 || koChance.n >= 4),
    threatened: damagingKOs.some(koChance => koChance.n === 2),
  })
}

export const typeEffectiveness = (moveType: string, target: Pokemon): number => {
  const types = [target.type1, target.type2].filter(type => type && type.name !== "None")
  return types.reduce((multiplier, type) => {
    const value = (type as unknown as Record<string, unknown>)[moveType]
    return multiplier * (typeof value === "number" ? value : 1)
  }, 1)
}

export interface DoublesScoreInput {
  attacker: Pokemon
  attackerStats: EffectiveStats
  switchIn: Pokemon
  switchInStats: EffectiveStats
}

// Doubles scoring needs no damage calc: only types, stats, and move categories.
export const scoreDoublesSwitchIn = (input: DoublesScoreInput): number => {
  const moves = attackerMoves(input.attacker)
  const damagingMoves = moves.filter(move => !isStatusMove(move))
  const effectiveness = damagingMoves.map(move => typeEffectiveness(String(move.type ?? ""), input.switchIn))

  return combineSwitchInScore({
    walls: wallsAttacker(input.switchInStats, input.attackerStats, moves),
    outspeeds: outspeedsAttacker(input.switchInStats, input.attackerStats),
    harmless: effectiveness.every(multiplier => multiplier < 1),
    threatened: effectiveness.some(multiplier => multiplier >= 2),
  })
}

// Enemy actives whose Intimidate is switched on. Each one has lowered the player's
// active's Attack, and that drop stays while it remains in, whoever switches in next.
export const countActiveIntimidators = (enemyActives: (Pokemon | null)[]): number =>
  enemyActives.filter(enemy => enemy?.ability?.name === "Intimidate" && enemy.ability.toggledOn === true).length

const INTIMIDATE_BLOCKING_ABILITIES = new Set([
  "Clear Body", "White Smoke", "Hyper Cutter", "Full Metal Body", "Inner Focus", "Own Tempo", "Oblivious", "Scrappy",
])
const INTIMIDATE_RAISING_ABILITIES = new Set(["Contrary", "Defiant", "Guard Dog"])
const MAX_STAGE = 6

const stageMultiplier = (stage: number): number => (2 + Math.max(stage, 0)) / (2 - Math.min(stage, 0))

const clampStage = (stage: number): number => Math.max(-MAX_STAGE, Math.min(MAX_STAGE, stage))

const restage = (stat: number, fromStage: number, toStage: number): number =>
  Math.floor(stat * stageMultiplier(toStage) / stageMultiplier(fromStage))

// The attacker's stats after each active enemy Intimidate, following the same rules as
// @smogon/calc's checkIntimidate so the wall check agrees with the damage calcs.
export const intimidatedAttackerStats = (
  attacker: Pokemon,
  attackerStats: EffectiveStats,
  intimidatorCount: number,
): EffectiveStats => {
  const abilityName = attacker.ability?.name ?? ""
  const blocked = INTIMIDATE_BLOCKING_ABILITIES.has(abilityName) || activeItemName(attacker) === "Clear Amulet"
  if (intimidatorCount === 0 || blocked) return attackerStats

  const attackStage = attacker.statBoosts?.Atk ?? 0
  const specialAttackStage = attacker.statBoosts?.SpA ?? 0
  let newAttackStage = attackStage
  let newSpecialAttackStage = specialAttackStage
  for (let intimidator = 0; intimidator < intimidatorCount; intimidator++) {
    if (INTIMIDATE_RAISING_ABILITIES.has(abilityName)) newAttackStage = clampStage(newAttackStage + 1)
    else if (abilityName === "Simple") newAttackStage = clampStage(newAttackStage - 2)
    else newAttackStage = clampStage(newAttackStage - 1)
    if (abilityName === "Competitive") newSpecialAttackStage = clampStage(newSpecialAttackStage + 2)
  }

  return {
    ...attackerStats,
    Atk: restage(attackerStats.Atk, attackStage, newAttackStage),
    SpA: restage(attackerStats.SpA, specialAttackStage, newSpecialAttackStage),
  }
}
