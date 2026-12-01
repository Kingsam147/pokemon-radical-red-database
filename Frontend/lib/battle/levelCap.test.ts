import { describe, test, expect } from "vitest"
import { createRequire } from "node:module"
import type { LevelRule, Pokemon, Team } from "@/lib/utils/types"
import {
  parseLevelCap, resolveLevel, computeFinalStats, withLevel, teamToBench, levelP2Bench, levelBox,
} from "@/lib/battle/levelCap"

const requireBackend = createRequire(import.meta.url)
const backendStats = requireBackend("../../../Backend/stats/statCalculator.js")

const STATS_ZERO = { HP: 0, Atk: 0, Def: 0, SpA: 0, SpD: 0, Spe: 0 }
const STATS_PERFECT = { HP: 31, Atk: 31, Def: 31, SpA: 31, SpD: 31, Spe: 31 }

const makePokemon = (name: string, level: number, overrides: Partial<Pokemon> = {}): Pokemon => {
  const base = {
    name,
    level,
    baseStats: { HP: 68, Atk: 72, Def: 78, SpA: 38, SpD: 42, Spe: 32 },
    EVs: STATS_ZERO,
    IVs: STATS_PERFECT,
    nature: { name: "Careful", increase: "SpD", decrease: "SpA" },
    statBoosts: { Atk: 0, Def: 0, SpA: 0, SpD: 0, Spe: 0 },
    status: { name: "Healthy" },
    ...overrides,
  } as unknown as Pokemon
  const finalStats = computeFinalStats(base, level)
  return { ...base, finalStats, maxHp: finalStats.HP, currentHp: finalStats.HP }
}

describe("parseLevelCap", () => {
  test.each([["47", 47], [" 1 ", 1], ["100", 100]])("accepts %p as cap %p", (input, expected) => {
    expect(parseLevelCap(input)).toBe(expected)
  })

  test.each([[""], ["0"], ["101"], ["12.5"], ["-3"], ["abc"]])("treats %p as no cap", (input) => {
    expect(parseLevelCap(input)).toBeNull()
  })
})

describe("resolveLevel", () => {
  const capRule = (offset: number): LevelRule => ({ kind: "cap", offset })

  test("a Highest Lv rule follows the cap and an offset rule sits that many levels under it", () => {
    expect(resolveLevel(capRule(0), 47, 20)).toBe(47)
    expect(resolveLevel(capRule(-2), 47, 20)).toBe(45)
  })

  test("never drops below level 1 at a very low cap", () => {
    expect(resolveLevel(capRule(-3), 2, 20)).toBe(1)
  })

  test("a fixed level ignores the cap entirely, including an empty cap", () => {
    expect(resolveLevel({ kind: "fixed", level: 13 }, 80, 99)).toBe(13)
    expect(resolveLevel({ kind: "fixed", level: 1 }, null, 99)).toBe(1)
  })

  test("falls back to the stored level when there is no rule or no cap", () => {
    expect(resolveLevel(undefined, 47, 5)).toBe(5)
    expect(resolveLevel(capRule(-1), null, 33)).toBe(33)
  })
})

describe("computeFinalStats", () => {
  test("matches the stored stats of Gym Leader Brock's Lv 13 Hippopotas", () => {
    expect(computeFinalStats(makePokemon("Hippopotas", 13), 13)).toEqual({ HP: 44, Atk: 27, Def: 29, SpA: 16, SpD: 20, Spe: 17 })
  })

  test.each([[1], [37], [64], [100]])("agrees with the backend stat calculator at level %p with EVs, a nature and stat stages", (level) => {
    const pokemon = makePokemon("Garchomp", 50, {
      baseStats: { HP: 108, Atk: 130, Def: 95, SpA: 80, SpD: 85, Spe: 102 },
      EVs: { HP: 4, Atk: 252, Def: 0, SpA: 0, SpD: 0, Spe: 252 },
      IVs: { HP: 31, Atk: 31, Def: 30, SpA: 0, SpD: 31, Spe: 31 },
      nature: { name: "Jolly", increase: "Spe", decrease: "SpA" } as Pokemon["nature"],
      statBoosts: { Atk: 2, Def: -1, SpA: 0, SpD: -6, Spe: 6 },
    })
    const expected = {
      HP: backendStats.finalHP(108, 4, 31, level),
      ...backendStats.finalStats(pokemon.baseStats, pokemon.EVs, pokemon.IVs, pokemon.nature, level, pokemon.statBoosts),
    }
    expect(computeFinalStats(pokemon, level)).toEqual(expected)
  })
})

describe("withLevel", () => {
  test("refills HP to the new maximum, like editing the level by hand", () => {
    const damaged = { ...makePokemon("Hippopotas", 13), currentHp: 3 }
    const leveled = withLevel(damaged, 50)
    expect(leveled.level).toBe(50)
    expect(leveled.maxHp).toBe(leveled.finalStats.HP)
    expect(leveled.currentHp).toBe(leveled.finalStats.HP)
  })

  test("keeps a fainted Pokemon at 0 HP", () => {
    const fainted = { ...makePokemon("Hippopotas", 13), currentHp: 0, status: { name: "Fainted" } } as Pokemon
    expect(withLevel(fainted, 50).currentHp).toBe(0)
  })

  test("returns the same object when the level does not change", () => {
    const pokemon = makePokemon("Hippopotas", 13)
    expect(withLevel(pokemon, 13)).toBe(pokemon)
  })
})

const trainerTeam = (): Team => ({
  trainerInfo: {
    name: "Biker Hideo", rules: "", format: "Singles", partner: "", myPartner: "",
    levelRules: {
      Stunfisk: { kind: "cap", offset: -3 },
      Aron: { kind: "fixed", level: 1 },
      Beedrill: { kind: "cap", offset: -2 },
    },
  },
  Stunfisk: makePokemon("Stunfisk", 40),
  Aron: makePokemon("Aron", 1),
  Beedrill: makePokemon("Beedrill", 40),
})

describe("teamToBench", () => {
  test("applies each Pokemon's rule in team order and pads the bench to 6 slots", () => {
    const bench = teamToBench(trainerTeam(), 60)
    expect(bench.map((pokemon) => pokemon?.level ?? null)).toEqual([57, 1, 58, null, null, null])
  })

  test("uses stored levels when the cap box is empty", () => {
    expect(teamToBench(trainerTeam(), null).map((pokemon) => pokemon?.level ?? null)).toEqual([40, 1, 40, null, null, null])
  })

  test("leaves a trainer without levelRules (Pallet Town Gary) at its stored levels", () => {
    const gary: Team = {
      trainerInfo: { name: "Gary", rules: "", format: "Singles", partner: "", myPartner: "" },
      Squirtle: makePokemon("Squirtle", 5),
    }
    expect(teamToBench(gary, 80)[0]?.level).toBe(5)
  })
})

describe("levelP2Bench", () => {
  test("re-levels a bench whose order no longer matches the team, and restores stored levels when the cap is cleared", () => {
    const team = trainerTeam()
    const reordered = [team.Beedrill as Pokemon, null, team.Stunfisk as Pokemon, null, null, null]

    const capped = levelP2Bench(reordered, team, 30)
    expect(capped.map((pokemon) => pokemon?.level ?? null)).toEqual([28, null, 27, null, null, null])

    const cleared = levelP2Bench(capped, team, null)
    expect(cleared.map((pokemon) => pokemon?.level ?? null)).toEqual([40, null, 40, null, null, null])
  })

  test("leaves the bench untouched when the selected team has no stored original (enemy preview)", () => {
    const bench = [makePokemon("Bulbasaur", 5), null, null, null, null, null]
    expect(levelP2Bench(bench, undefined, 50)).toBe(bench)
  })
})

describe("levelBox", () => {
  test("sets every Pokemon in a box to the level and recalculates its stats", () => {
    const box = levelBox({ first: makePokemon("Hippopotas", 13), second: makePokemon("Aron", 1) }, 47)
    expect(box.first?.level).toBe(47)
    expect(box.second?.level).toBe(47)
    expect(box.first?.finalStats).toEqual(computeFinalStats(box.first as Pokemon, 47))
  })
})
