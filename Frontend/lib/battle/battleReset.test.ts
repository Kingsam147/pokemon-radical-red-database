import { describe, test, expect } from "vitest"
import type { Pokemon, PokemonStatus } from "@/lib/utils/types"
import { computeFinalStats } from "@/lib/battle/levelCap"
import { clearStatStages, healPokemon, swapBenchSlots } from "@/lib/battle/battleReset"

const HEALTHY: PokemonStatus = { name: "Healthy", description: [] }
const BURNED: PokemonStatus = { name: "Burn", description: [] }
const NEUTRAL = { Atk: 0, Def: 0, SpA: 0, SpD: 0, Spe: 0 }

const makePokemon = (name: string, statBoosts = NEUTRAL, overrides: Partial<Pokemon> = {}): Pokemon => {
  const base = {
    name,
    level: 50,
    baseStats: { HP: 80, Atk: 100, Def: 70, SpA: 60, SpD: 70, Spe: 95 },
    EVs: { HP: 4, Atk: 252, Def: 0, SpA: 0, SpD: 0, Spe: 252 },
    IVs: { HP: 31, Atk: 31, Def: 31, SpA: 31, SpD: 31, Spe: 31 },
    nature: { name: "Jolly", increase: "Spe", decrease: "SpA" },
    item: { name: "Sitrus Berry" },
    statBoosts,
    status: HEALTHY,
    ...overrides,
  } as unknown as Pokemon
  const finalStats = computeFinalStats(base, 50)
  return { ...base, finalStats, maxHp: finalStats.HP, currentHp: finalStats.HP }
}

describe("healPokemon", () => {
  test("restores HP, status, stat stages and a Used item in one go", () => {
    const unboosted = makePokemon("Garchomp")
    const battered = {
      ...makePokemon("Garchomp", { ...NEUTRAL, Atk: 2, Spe: -1 }),
      currentHp: 12,
      status: BURNED,
      itemConsumed: true,
    }

    const healed = healPokemon(battered, HEALTHY)

    expect(healed.currentHp).toBe(healed.maxHp)
    expect(healed.status).toBe(HEALTHY)
    expect(healed.statBoosts).toEqual(NEUTRAL)
    expect(healed.finalStats).toEqual(unboosted.finalStats)
    expect(healed.itemConsumed).toBe(false)
    expect(healed.item.name).toBe("Sitrus Berry")
  })

  test("leaves the trained spread of a healthy Pokemon untouched", () => {
    const fresh = makePokemon("Garchomp")
    const healed = healPokemon(fresh, HEALTHY)
    expect(healed.finalStats).toEqual(fresh.finalStats)
    expect(healed.EVs).toEqual(fresh.EVs)
    expect(healed.IVs).toEqual(fresh.IVs)
  })
})

describe("clearStatStages", () => {
  test("drops a +2 Attack back to the unboosted stat", () => {
    const boosted = makePokemon("Garchomp", { ...NEUTRAL, Atk: 2 })
    expect(boosted.finalStats.Atk).toBe(makePokemon("Garchomp").finalStats.Atk * 2)
    expect(clearStatStages(boosted).finalStats.Atk).toBe(makePokemon("Garchomp").finalStats.Atk)
  })
})

describe("swapBenchSlots", () => {
  const boostedLead = makePokemon("Lead", { ...NEUTRAL, Atk: 1, Spe: -1 })
  const boostedPartner = makePokemon("Partner", { ...NEUTRAL, Def: 2 })
  const benchMon = makePokemon("Bench")

  test("dragging the active Pokemon down to the bench clears its stages", () => {
    const result = swapBenchSlots([boostedLead, benchMon], 0, 1, [0])
    expect(result[0]?.name).toBe("Bench")
    expect(result[1]?.name).toBe("Lead")
    expect(result[1]?.statBoosts).toEqual(NEUTRAL)
  })

  test("dragging a bench Pokemon onto the active slot clears the displaced lead", () => {
    const result = swapBenchSlots([boostedLead, benchMon], 1, 0, [0])
    expect(result[0]?.name).toBe("Bench")
    expect(result[1]?.name).toBe("Lead")
    expect(result[1]?.statBoosts).toEqual(NEUTRAL)
  })

  test("swapping the two doubles leads keeps both of their stages", () => {
    const result = swapBenchSlots([boostedLead, boostedPartner, benchMon], 0, 1, [0, 1])
    expect(result[0]?.statBoosts).toEqual(boostedPartner.statBoosts)
    expect(result[1]?.statBoosts).toEqual(boostedLead.statBoosts)
  })

  test("moving into an empty bench slot leaves the active slot empty", () => {
    const result = swapBenchSlots([boostedLead, null], 0, 1, [0])
    expect(result[0]).toBeNull()
    expect(result[1]?.statBoosts).toEqual(NEUTRAL)
  })
})
