import { KOChance, Pokemon, PokemonMove } from "@/lib/utils/types"
import { EffectiveStats } from "@/lib/battle/effectiveStats"

export const WALL_POINTS = 2
export const SPEED_POINTS = 14
export const HARMLESS_MOVESET_POINTS = 17
export const THREAT_PENALTY = 1

const isRealMove = (move: PokemonMove | undefined): move is PokemonMove =>
  !!move && !!move.name && move.name !== "None"

const isStatusMove = (move: PokemonMove): boolean => move.category === "Status"

export const attackerMoves = (attacker: Pokemon): PokemonMove[] => attacker.moveset.filter(isRealMove)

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

const baseScore = (switchInStats: EffectiveStats, attackerStats: EffectiveStats, moves: PokemonMove[]): number => {
  let score = 0
  if (wallsAttacker(switchInStats, attackerStats, moves)) score += WALL_POINTS
  if (outspeedsAttacker(switchInStats, attackerStats)) score += SPEED_POINTS
  return score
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

  let score = baseScore(input.switchInStats, input.attackerStats, attackerMoves(input.attacker))
  // n === 0 covers immune hits and anything needing more than 9 hits.
  if (damagingKOs.every(koChance => koChance.n === 0 || koChance.n >= 4)) score += HARMLESS_MOVESET_POINTS
  if (damagingKOs.some(koChance => koChance.n === 2)) score -= THREAT_PENALTY
  return Math.max(0, score)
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

  let score = baseScore(input.switchInStats, input.attackerStats, moves)
  if (effectiveness.every(multiplier => multiplier < 1)) score += HARMLESS_MOVESET_POINTS
  if (effectiveness.some(multiplier => multiplier >= 2)) score -= THREAT_PENALTY
  return Math.max(0, score)
}
