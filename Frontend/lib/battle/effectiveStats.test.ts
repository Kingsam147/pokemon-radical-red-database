import { describe, test, expect } from "vitest"
import type { Pokemon, PokemonStats } from "@/lib/utils/types"
import { getEffectiveStats, getStatModifiers, readFieldConditions, statusStatEffects, FieldConditions } from "@/lib/battle/effectiveStats"

const flatStats: PokemonStats = { HP: 100, Atk: 100, Def: 100, SpA: 100, SpD: 100, Spe: 100 }
const noField: FieldConditions = { cloudNineActive: false }

const buildPokemon = (overrides: {
  name?: string
  ability?: string
  item?: string
  canEvolve?: boolean
  finalStats?: PokemonStats
  statBoosts?: Partial<PokemonStats>
  status?: string
} = {}): Pokemon => ({
  name: overrides.name ?? "Testmon",
  level: 50,
  nature: { name: "Hardy", increase: "Atk", decrease: "Atk" },
  item: { name: overrides.item ?? "None" },
  ability: { name: overrides.ability ?? "Pressure", description: "", toggle: false, toggledOn: false },
  baseStats: { HP: 80, Atk: 80, Def: 80, SpA: 80, SpD: 80, Spe: 80 },
  EVs: { HP: 0, Atk: 0, Def: 0, SpA: 0, SpD: 0, Spe: 0 },
  IVs: { HP: 31, Atk: 31, Def: 31, SpA: 31, SpD: 31, Spe: 31 },
  finalStats: overrides.finalStats ?? flatStats,
  statBoosts: overrides.statBoosts ?? { Atk: 0, Def: 0, SpA: 0, SpD: 0, Spe: 0 },
  canEvolve: overrides.canEvolve ?? false,
  status: { name: overrides.status ?? "Healthy", description: [] },
  moveset: [],
} as unknown as Pokemon)

describe("getEffectiveStats — always-on abilities and items", () => {
  test.each([
    ["Huge Power", "Atk", 200],
    ["Feline Prowess", "SpA", 200],
    ["Gorilla Tactics", "Atk", 150],
    ["Sage Power", "SpA", 150],
    ["Fur Coat", "Def", 200],
    ["Orichalcum Pulse", "Atk", 133],
    ["Hadron Engine", "SpA", 133],
  ] as const)("%s multiplies %s with no field condition needed", (ability, stat, expected) => {
    expect(getEffectiveStats(buildPokemon({ ability }), noField, { applyStages: true })[stat]).toBe(expected)
  })

  test("each Choice item boosts only its own stat", () => {
    expect(getEffectiveStats(buildPokemon({ item: "Choice Band" }), noField, { applyStages: true })).toMatchObject({ Atk: 150, SpA: 100, Spe: 100 })
    expect(getEffectiveStats(buildPokemon({ item: "Choice Specs" }), noField, { applyStages: true })).toMatchObject({ Atk: 100, SpA: 150, Spe: 100 })
    expect(getEffectiveStats(buildPokemon({ item: "Choice Scarf" }), noField, { applyStages: true })).toMatchObject({ Atk: 100, SpA: 100, Spe: 150 })
  })

  test("a consumed or lost item stops boosting until it is given back", () => {
    const scarfLost = { ...buildPokemon({ item: "Choice Scarf" }), itemConsumed: true }
    expect(getEffectiveStats(scarfLost, noField, { applyStages: true }).Spe).toBe(100)
    expect(getEffectiveStats({ ...scarfLost, itemConsumed: false }, noField, { applyStages: true }).Spe).toBe(150)
  })

  test("Assault Vest raises only Special Defense", () => {
    expect(getEffectiveStats(buildPokemon({ item: "Assault Vest" }), noField, { applyStages: true })).toMatchObject({ Def: 100, SpD: 150 })
  })

  test("ability and item multipliers stack", () => {
    const stats = getEffectiveStats(buildPokemon({ ability: "Huge Power", item: "Choice Band" }), noField, { applyStages: true })
    expect(stats.Atk).toBe(300)
  })
})

describe("getEffectiveStats — Eviolite", () => {
  test("boosts both defenses on a Pokemon that can still evolve", () => {
    expect(getEffectiveStats(buildPokemon({ item: "Eviolite", canEvolve: true }), noField, { applyStages: true })).toMatchObject({ Def: 150, SpD: 150 })
  })

  test("does nothing on a fully evolved Pokemon", () => {
    expect(getEffectiveStats(buildPokemon({ item: "Eviolite", canEvolve: false }), noField, { applyStages: true })).toMatchObject({ Def: 100, SpD: 100 })
  })
})

describe("getEffectiveStats — species-locked items", () => {
  test("Light Ball doubles Pikachu's attacking stats, including alternate forms", () => {
    expect(getEffectiveStats(buildPokemon({ name: "Pikachu-Alola", item: "Light Ball" }), noField, { applyStages: true })).toMatchObject({ Atk: 200, SpA: 200 })
  })

  test("Thick Club works for Marowak but not for an unrelated holder", () => {
    expect(getEffectiveStats(buildPokemon({ name: "Marowak-Alola", item: "Thick Club" }), noField, { applyStages: true }).Atk).toBe(200)
    expect(getEffectiveStats(buildPokemon({ name: "Machamp", item: "Thick Club" }), noField, { applyStages: true }).Atk).toBe(100)
  })
})

describe("getEffectiveStats — weather and terrain abilities", () => {
  test("Chlorophyll doubles Speed only while sun is up", () => {
    const chlorophyll = buildPokemon({ ability: "Chlorophyll" })
    expect(getEffectiveStats(chlorophyll, { weather: "Sun", cloudNineActive: false }, { applyStages: true }).Spe).toBe(200)
    expect(getEffectiveStats(chlorophyll, { weather: "Rain", cloudNineActive: false }, { applyStages: true }).Spe).toBe(100)
  })

  test("Cloud Nine on the field switches weather abilities off", () => {
    const swiftSwim = buildPokemon({ ability: "Swift Swim" })
    expect(getEffectiveStats(swiftSwim, { weather: "Rain", cloudNineActive: true }, { applyStages: true }).Spe).toBe(100)
  })

  test("Cloud Nine does not affect terrain abilities", () => {
    const surgeSurfer = buildPokemon({ ability: "Surge Surfer" })
    expect(getEffectiveStats(surgeSurfer, { terrain: "Electric", cloudNineActive: true }, { applyStages: true }).Spe).toBe(200)
  })

  test("Flower Gift boosts Atk and SpD in sun", () => {
    expect(getEffectiveStats(buildPokemon({ ability: "Flower Gift" }), { weather: "Sun", cloudNineActive: false }, { applyStages: true })).toMatchObject({ Atk: 150, SpD: 150, Def: 100 })
  })

  test("Grass Pelt boosts Defense on Grassy Terrain", () => {
    expect(getEffectiveStats(buildPokemon({ ability: "Grass Pelt" }), { terrain: "Grassy", cloudNineActive: false }, { applyStages: true }).Def).toBe(150)
  })

  test("Protosynthesis boosts the highest non-Speed stat by 1.3x", () => {
    const attacker = buildPokemon({ ability: "Protosynthesis", finalStats: { ...flatStats, SpA: 140 } })
    expect(getEffectiveStats(attacker, { weather: "Sun", cloudNineActive: false }, { applyStages: true })).toMatchObject({ SpA: 182, Atk: 100 })
  })

  test("Quark Drive boosts Speed by 1.5x when Speed is the highest stat", () => {
    const speedster = buildPokemon({ ability: "Quark Drive", finalStats: { ...flatStats, Spe: 130 } })
    expect(getEffectiveStats(speedster, { terrain: "Electric", cloudNineActive: false }, { applyStages: true }).Spe).toBe(195)
  })
})

describe("getEffectiveStats — stat stages", () => {
  test("applyStages keeps the backend's staged finalStats as-is", () => {
    const boosted = buildPokemon({ finalStats: { ...flatStats, Atk: 200 }, statBoosts: { Atk: 2 } })
    expect(getEffectiveStats(boosted, noField, { applyStages: true }).Atk).toBe(200)
  })

  test("without stages, a boosted Pokemon is rebuilt at +0 from its base stats", () => {
    const boosted = buildPokemon({ finalStats: { ...flatStats, Atk: 200 }, statBoosts: { Atk: 2 } })
    // floor((2*80 + 31 + 0) * 50 / 100) + 5 = 100
    expect(getEffectiveStats(boosted, noField, { applyStages: false }).Atk).toBe(100)
  })
})

describe("readFieldConditions", () => {
  test("maps the field toggles to weather and terrain, with the strong weathers counting as their base weather", () => {
    expect(readFieldConditions(["Harsh Sunshine", "Electric Terrain"], [])).toEqual({ weather: "Sun", terrain: "Electric", cloudNineActive: false })
    expect(readFieldConditions(["Heavy Rain"], []).weather).toBe("Rain")
  })

  test("flags Cloud Nine when any Pokemon on the field has it", () => {
    const cloudNine = buildPokemon({ ability: "Cloud Nine" })
    expect(readFieldConditions(["Sun"], [null, cloudNine]).cloudNineActive).toBe(true)
  })
})

describe("status conditions", () => {
  const effective = (overrides: { status?: string, ability?: string }) =>
    getEffectiveStats(buildPokemon(overrides), noField, { applyStages: true })

  test.each([
    ["Burn", "Atk"],
    ["Paralysis", "Spe"],
    ["Freeze", "SpA"],
  ] as const)("%s halves %s and nothing else", (status, stat) => {
    const stats = effective({ status })
    expect(stats[stat]).toBe(50)
    const others = (["Atk", "Def", "SpA", "SpD", "Spe"] as const).filter(other => other !== stat)
    for (const other of others) expect(stats[other]).toBe(100)
    expect(statusStatEffects(buildPokemon({ status })).halvedStat).toBe(stat)
  })

  test("a healthy or fainted Pokemon keeps its stats", () => {
    expect(effective({ status: "Healthy" })).toMatchObject({ Atk: 100, SpA: 100, Spe: 100 })
    expect(effective({ status: "Fainted" })).toMatchObject({ Atk: 100, SpA: 100, Spe: 100 })
  })

  test("Guts ignores the burn and raises Attack 1.5x under any status", () => {
    expect(effective({ status: "Burn", ability: "Guts" }).Atk).toBe(150)
    expect(effective({ status: "Poison", ability: "Guts" }).Atk).toBe(150)
    expect(statusStatEffects(buildPokemon({ status: "Burn", ability: "Guts" })).halvedStat).toBeNull()
  })

  test("Quick Feet ignores paralysis and raises Speed 1.5x under any status", () => {
    expect(effective({ status: "Paralysis", ability: "Quick Feet" }).Spe).toBe(150)
    expect(effective({ status: "Sleep", ability: "Quick Feet" }).Spe).toBe(150)
    expect(statusStatEffects(buildPokemon({ status: "Paralysis", ability: "Quick Feet" })).halvedStat).toBeNull()
  })

  test("Guts does not stop paralysis from halving Speed", () => {
    expect(effective({ status: "Paralysis", ability: "Guts" })).toMatchObject({ Atk: 150, Spe: 50 })
  })

  test("frostbite has no ability exception", () => {
    expect(effective({ status: "Freeze", ability: "Guts" })).toMatchObject({ Atk: 150, SpA: 50 })
  })
})

describe("getStatModifiers — names what changes each stat", () => {
  const modifiers = (overrides: Parameters<typeof buildPokemon>[0], conditions: FieldConditions = noField) =>
    getStatModifiers(buildPokemon(overrides), conditions, { applyStages: true })

  test("an item boost is labelled with the item", () => {
    expect(modifiers({ name: "Pikachu", item: "Light Ball" })).toEqual([
      { source: "Light Ball", kind: "boost", multipliers: { Atk: 2, SpA: 2 } },
    ])
  })

  test("an ability boost and an item boost are listed separately", () => {
    expect(modifiers({ ability: "Huge Power", item: "Choice Band" })).toEqual([
      { source: "Huge Power", kind: "boost", multipliers: { Atk: 2 } },
      { source: "Choice Band", kind: "boost", multipliers: { Atk: 1.5 } },
    ])
  })

  test("a weather ability is only listed while its weather is up and not suppressed", () => {
    expect(modifiers({ ability: "Chlorophyll" })).toEqual([])
    expect(modifiers({ ability: "Chlorophyll" }, { weather: "Sun", cloudNineActive: false })).toHaveLength(1)
    expect(modifiers({ ability: "Chlorophyll" }, { weather: "Sun", cloudNineActive: true })).toEqual([])
  })

  test("a status drop is labelled as status, separate from a Guts boost", () => {
    expect(modifiers({ status: "Burn" })).toEqual([{ source: "Burn", kind: "status", multipliers: { Atk: 0.5 } }])
    expect(modifiers({ status: "Paralysis", ability: "Guts" })).toEqual([
      { source: "Guts", kind: "boost", multipliers: { Atk: 1.5 } },
      { source: "Paralysis", kind: "status", multipliers: { Spe: 0.5 } },
    ])
  })

  test("a Pokemon with nothing active has no modifiers", () => {
    expect(modifiers({})).toEqual([])
  })
})
