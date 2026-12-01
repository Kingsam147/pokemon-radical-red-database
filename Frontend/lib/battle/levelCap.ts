import { Box, LevelRule, Pokemon, PokemonStats, Team, TrainerInfo } from "@/lib/utils/types.ts"

export const MIN_LEVEL = 1
export const MAX_LEVEL = 100

const STAGE_MULTIPLIERS: Record<number, number> = {
  6: 4, 5: 3.5, 4: 3, 3: 2.5, 2: 2, 1: 1.5,
  [-1]: 2 / 3, [-2]: 1 / 2, [-3]: 2 / 5, [-4]: 1 / 3, [-5]: 2 / 7, [-6]: 1 / 4,
}

const NON_HP_STATS = ["Atk", "Def", "SpA", "SpD", "Spe"] as const

const clampLevel = (level: number) => Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, level))

// Returns the cap as a whole number from 1 to 100, or null when the text box is
// empty or holds anything else -- null means "no cap entered, use stored levels".
export function parseLevelCap(input: string): number | null {
  const trimmed = input.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const cap = Number(trimmed)
  return cap >= MIN_LEVEL && cap <= MAX_LEVEL ? cap : null
}

export function resolveLevel(rule: LevelRule | undefined, cap: number | null, storedLevel: number): number {
  if (!rule) return storedLevel
  if (rule.kind === "fixed") return rule.level
  if (cap === null) return storedLevel
  return clampLevel(cap + rule.offset)
}

// Mirrors Backend/stats/statCalculator.js (finalHP + finalStats) so level changes
// recalculate instantly instead of making one /misc/stats request per Pokemon.
export function computeFinalStats(pokemon: Pokemon, level: number): PokemonStats {
  const baseStats = pokemon.baseStats
  const EVs = pokemon.EVs
  const IVs = pokemon.IVs
  const nature = pokemon.nature
  const statBoosts = pokemon.statBoosts ?? {}

  const stats: PokemonStats = {
    HP: Math.floor(((2 * baseStats.HP + IVs.HP + Math.floor(EVs.HP / 4)) * level / 100) + level + 10),
    Atk: 0, Def: 0, SpA: 0, SpD: 0, Spe: 0,
  }
  for (const stat of NON_HP_STATS) {
    let natureMultiplier = 1
    if (nature && nature.increase !== nature.decrease) {
      if (nature.increase === stat) natureMultiplier = 1.1
      if (nature.decrease === stat) natureMultiplier = 0.9
    }
    const boostMultiplier = STAGE_MULTIPLIERS[statBoosts[stat] ?? 0] ?? 1
    const levelScaled = Math.floor((2 * baseStats[stat] + IVs[stat] + Math.floor(EVs[stat] / 4)) * level / 100) + 5
    stats[stat] = Math.floor(Math.floor(levelScaled * natureMultiplier) * boostMultiplier)
  }
  return stats
}

// Same HP handling as useBench.updatePokemonLevel: a level change refills HP.
export function withLevel(pokemon: Pokemon, level: number): Pokemon {
  if (pokemon.level === level) return pokemon
  const finalStats = computeFinalStats(pokemon, level)
  const isFainted = pokemon.status?.name === "Fainted"
  return {
    ...pokemon,
    level,
    finalStats,
    maxHp: finalStats.HP,
    currentHp: isFainted ? 0 : finalStats.HP,
  }
}

export function applyLevelCap(pokemon: Pokemon, rule: LevelRule | undefined, cap: number | null, storedLevel: number): Pokemon {
  return withLevel(pokemon, resolveLevel(rule, cap, storedLevel))
}

// Builds a P2 bench from a stored trainer team, applying each Pokemon's level rule.
// Team keys are the Pokemon names, which is also how levelRules is keyed.
export function teamToBench(team: Team | undefined, cap: number | null): (Pokemon | null)[] {
  const newBench: (Pokemon | null)[] = Array(6).fill(null)
  if (!team) return newBench
  const trainerInfo = team.trainerInfo as TrainerInfo | undefined
  const rules = trainerInfo?.levelRules
  Object.entries(team)
    .filter((entry) => entry[0] !== "trainerInfo" && entry[1] !== null)
    .slice(0, 6)
    .forEach((entry, index) => {
      const pokemon = entry[1] as Pokemon
      newBench[index] = applyLevelCap(pokemon, rules?.[entry[0]], cap, pokemon.level)
    })
  return newBench
}

// Re-levels Pokemon already on the P2 bench after the cap changes. Stored levels
// come from the untouched original team so clearing the cap restores them.
export function levelP2Bench(bench: (Pokemon | null)[], originalTeam: Team | undefined, cap: number | null): (Pokemon | null)[] {
  if (!originalTeam) return bench
  const trainerInfo = originalTeam.trainerInfo as TrainerInfo | undefined
  const rules = trainerInfo?.levelRules
  return bench.map((pokemon) => {
    if (!pokemon) return pokemon
    const original = originalTeam[pokemon.name] as Pokemon | null | undefined
    return applyLevelCap(pokemon, rules?.[pokemon.name], cap, original?.level ?? pokemon.level)
  })
}

export function levelBox(box: Box, level: number): Box {
  const leveled: Box = {}
  for (const key of Object.keys(box)) {
    const pokemon = box[key]
    leveled[key] = pokemon ? withLevel(pokemon, level) : pokemon
  }
  return leveled
}
