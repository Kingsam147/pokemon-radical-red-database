import { Pokemon } from "@/lib/utils/types"
import { activeItemName } from "@/lib/utils/formatters"

export type BattleStat = "Atk" | "Def" | "SpA" | "SpD" | "Spe"
export type EffectiveStats = Record<BattleStat, number>
export type Weather = "Sun" | "Rain" | "Sand" | "Snow"
export type Terrain = "Electric" | "Grassy"

export interface FieldConditions {
  weather?: Weather
  terrain?: Terrain
  cloudNineActive: boolean
}

const BATTLE_STATS: BattleStat[] = ["Atk", "Def", "SpA", "SpD", "Spe"]

const WEATHER_EFFECTS: Record<string, Weather> = {
  "Sun": "Sun",
  "Harsh Sunshine": "Sun",
  "Rain": "Rain",
  "Heavy Rain": "Rain",
  "Sand": "Sand",
  "Snow": "Snow",
}

const TERRAIN_EFFECTS: Record<string, Terrain> = {
  "Electric Terrain": "Electric",
  "Grassy Terrain": "Grassy",
}

// Radical Red merged Air Lock into Cloud Nine, so it is the only weather suppressor.
const WEATHER_SUPPRESSOR = "Cloud Nine"

export const readFieldConditions = (
  activeEffects: string[],
  pokemonOnField: (Pokemon | null | undefined)[],
): FieldConditions => {
  const weatherEffect = activeEffects.find(effect => effect in WEATHER_EFFECTS)
  const terrainEffect = activeEffects.find(effect => effect in TERRAIN_EFFECTS)
  return {
    weather: weatherEffect ? WEATHER_EFFECTS[weatherEffect] : undefined,
    terrain: terrainEffect ? TERRAIN_EFFECTS[terrainEffect] : undefined,
    cloudNineActive: pokemonOnField.some(pokemon => pokemon?.ability?.name === WEATHER_SUPPRESSOR),
  }
}

type Multipliers = Partial<Record<BattleStat, number>>

const ALWAYS_ON_ABILITIES: Record<string, Multipliers> = {
  "Huge Power": { Atk: 2 },
  "Pure Power": { Atk: 2 },
  "Feline Power": { SpA: 2 },
  "Feline Prowess": { SpA: 2 },
  "Gorilla Tactics": { Atk: 1.5 },
  "Sage Power": { SpA: 1.5 },
  "Hustle": { Atk: 1.5 },
  "Fur Coat": { Def: 2 },
  // These set their own sun / Electric Terrain on entry, so their boost always applies.
  "Orichalcum Pulse": { Atk: 1.33 },
  "Hadron Engine": { SpA: 1.33 },
}

const WEATHER_ABILITIES: Record<string, { weather: Weather, multipliers: Multipliers }> = {
  "Chlorophyll": { weather: "Sun", multipliers: { Spe: 2 } },
  "Swift Swim": { weather: "Rain", multipliers: { Spe: 2 } },
  "Sand Rush": { weather: "Sand", multipliers: { Spe: 2 } },
  "Slush Rush": { weather: "Snow", multipliers: { Spe: 2 } },
  "Flower Gift": { weather: "Sun", multipliers: { Atk: 1.5, SpD: 1.5 } },
  "Solar Power": { weather: "Sun", multipliers: { SpA: 1.5 } },
}

const TERRAIN_ABILITIES: Record<string, { terrain: Terrain, multipliers: Multipliers }> = {
  "Surge Surfer": { terrain: "Electric", multipliers: { Spe: 2 } },
  "Grass Pelt": { terrain: "Grassy", multipliers: { Def: 1.5 } },
}

const ALWAYS_ON_ITEMS: Record<string, Multipliers> = {
  "Choice Band": { Atk: 1.5 },
  "Choice Specs": { SpA: 1.5 },
  "Choice Scarf": { Spe: 1.5 },
  "Assault Vest": { SpD: 1.5 },
}

const SPECIES_ITEMS: Record<string, { speciesPrefixes: string[], multipliers: Multipliers }> = {
  "Light Ball": { speciesPrefixes: ["Pikachu"], multipliers: { Atk: 2, SpA: 2 } },
  "Thick Club": { speciesPrefixes: ["Cubone", "Marowak"], multipliers: { Atk: 2 } },
  "Deep Sea Tooth": { speciesPrefixes: ["Clamperl"], multipliers: { SpA: 2 } },
  "Deep Sea Scale": { speciesPrefixes: ["Clamperl"], multipliers: { SpD: 2 } },
  "Metal Powder": { speciesPrefixes: ["Ditto"], multipliers: { Def: 2 } },
  "Quick Powder": { speciesPrefixes: ["Ditto"], multipliers: { Spe: 2 } },
}

const EVIOLITE_MULTIPLIERS: Multipliers = { Def: 1.5, SpD: 1.5 }

// The stat each status halves, from the game's status data (Freeze is Radical Red's
// frostbite, which halves Special Attack).
const STATUS_HALVED_STAT: Record<string, BattleStat> = {
  "Burn": "Atk",
  "Paralysis": "Spe",
  "Freeze": "SpA",
}

// Guts and Quick Feet ignore their stat's drop and boost it 1.5x under any major status.
const STATUS_BOOSTING_ABILITIES: Record<string, BattleStat> = {
  "Guts": "Atk",
  "Quick Feet": "Spe",
}

const MAJOR_STATUSES = new Set(["Burn", "Paralysis", "Freeze", "Poison", "Badly Poison", "Sleep"])

export interface StatusStatEffects {
  statusName: string
  multipliers: Multipliers
  // The stat the status actually halves, or null when there is none or an ability prevents it.
  halvedStat: BattleStat | null
}

export const statusStatEffects = (pokemon: Pokemon): StatusStatEffects => {
  const statusName = pokemon.status?.name ?? "Healthy"
  const multipliers: Multipliers = {}
  if (!MAJOR_STATUSES.has(statusName)) return { statusName, multipliers, halvedStat: null }

  const boostedStat = STATUS_BOOSTING_ABILITIES[pokemon.ability?.name ?? ""]
  if (boostedStat) multipliers[boostedStat] = 1.5

  const statusStat = STATUS_HALVED_STAT[statusName]
  const halvedStat = statusStat && statusStat !== boostedStat ? statusStat : null
  if (halvedStat) multipliers[halvedStat] = 0.5

  return { statusName, multipliers, halvedStat }
}

// Mirrors Backend/stats/statCalculator.js finalStats. finalStats from the backend
// already has stat stages baked in, so this rebuilds the +0 stat for a Pokemon that is
// switching in (stages reset on entry).
const unstagedStat = (pokemon: Pokemon, stat: BattleStat): number => {
  const stage = pokemon.statBoosts?.[stat] ?? 0
  if (stage === 0) return pokemon.finalStats[stat]
  let natureMultiplier = 1
  if (pokemon.nature && pokemon.nature.increase !== pokemon.nature.decrease) {
    if (pokemon.nature.increase === stat) natureMultiplier = 1.1
    if (pokemon.nature.decrease === stat) natureMultiplier = 0.9
  }
  const base = pokemon.baseStats[stat]
  const iv = pokemon.IVs[stat]
  const ev = pokemon.EVs[stat]
  const levelScaled = Math.floor((2 * base + iv + Math.floor(ev / 4)) * pokemon.level / 100) + 5
  return Math.floor(levelScaled * natureMultiplier)
}

// Protosynthesis / Quark Drive boost whichever non-HP stat is highest: 1.5x for Speed,
// 1.3x for anything else. Ties resolve in Atk > Def > SpA > SpD > Spe order, as in-game.
const highestStatBoost = (stats: EffectiveStats): Multipliers => {
  let highest: BattleStat = "Atk"
  for (const stat of BATTLE_STATS) {
    if (stats[stat] > stats[highest]) highest = stat
  }
  return { [highest]: highest === "Spe" ? 1.5 : 1.3 }
}

// One active stat change and what causes it: an ability or item ("boost") or a
// status condition halving a stat ("status").
export interface StatModifier {
  source: string
  kind: "boost" | "status"
  multipliers: Multipliers
}

const boost = (source: string, multipliers: Multipliers): StatModifier => ({ source, kind: "boost", multipliers })

const collectModifiers = (
  pokemon: Pokemon,
  conditions: FieldConditions,
  stats: EffectiveStats,
): StatModifier[] => {
  const modifiers: StatModifier[] = []
  const abilityName = pokemon.ability?.name ?? ""
  const itemName = activeItemName(pokemon)
  const weather = conditions.cloudNineActive ? undefined : conditions.weather

  if (ALWAYS_ON_ABILITIES[abilityName]) modifiers.push(boost(abilityName, ALWAYS_ON_ABILITIES[abilityName]))

  const status = statusStatEffects(pokemon)
  const statusBoostedStat = STATUS_BOOSTING_ABILITIES[abilityName]
  if (statusBoostedStat && status.multipliers[statusBoostedStat]) {
    modifiers.push(boost(abilityName, { [statusBoostedStat]: status.multipliers[statusBoostedStat] }))
  }
  if (status.halvedStat) {
    modifiers.push({ source: status.statusName, kind: "status", multipliers: { [status.halvedStat]: 0.5 } })
  }

  const weatherAbility = WEATHER_ABILITIES[abilityName]
  if (weatherAbility && weather === weatherAbility.weather) modifiers.push(boost(abilityName, weatherAbility.multipliers))

  const terrainAbility = TERRAIN_ABILITIES[abilityName]
  if (terrainAbility && conditions.terrain === terrainAbility.terrain) modifiers.push(boost(abilityName, terrainAbility.multipliers))

  if (abilityName === "Protosynthesis" && weather === "Sun") modifiers.push(boost(abilityName, highestStatBoost(stats)))
  if (abilityName === "Quark Drive" && conditions.terrain === "Electric") modifiers.push(boost(abilityName, highestStatBoost(stats)))

  if (ALWAYS_ON_ITEMS[itemName]) modifiers.push(boost(itemName, ALWAYS_ON_ITEMS[itemName]))

  const speciesItem = SPECIES_ITEMS[itemName]
  if (speciesItem && speciesItem.speciesPrefixes.some(prefix => pokemon.name.startsWith(prefix))) {
    modifiers.push(boost(itemName, speciesItem.multipliers))
  }

  const canEvolve = pokemon.form?.canEvolve ?? pokemon.canEvolve ?? false
  if (itemName === "Eviolite" && canEvolve) modifiers.push(boost(itemName, EVIOLITE_MULTIPLIERS))

  return modifiers
}

const baseBattleStats = (pokemon: Pokemon, options: { applyStages: boolean }): EffectiveStats => {
  const stats = {} as EffectiveStats
  for (const stat of BATTLE_STATS) {
    stats[stat] = options.applyStages ? pokemon.finalStats[stat] : unstagedStat(pokemon, stat)
  }
  return stats
}

// Every ability / item / status change active under the given field conditions.
export const getStatModifiers = (
  pokemon: Pokemon,
  conditions: FieldConditions,
  options: { applyStages: boolean },
): StatModifier[] => collectModifiers(pokemon, conditions, baseBattleStats(pokemon, options))

// The stats a Pokemon actually battles with: its stat (with or without current stages)
// times every ability / item multiplier that is active under the given field conditions.
export const getEffectiveStats = (
  pokemon: Pokemon,
  conditions: FieldConditions,
  options: { applyStages: boolean },
): EffectiveStats => {
  const stats = baseBattleStats(pokemon, options)
  const modifiers = collectModifiers(pokemon, conditions, stats)
  const boosted = { ...stats }
  for (const stat of BATTLE_STATS) {
    const combined = modifiers.reduce((product, modifier) => product * (modifier.multipliers[stat] ?? 1), 1)
    boosted[stat] = Math.floor(stats[stat] * combined)
  }
  return boosted
}
