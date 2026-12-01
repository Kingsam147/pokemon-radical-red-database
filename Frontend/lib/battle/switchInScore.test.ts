import { describe, test, expect } from "vitest"
import type { KOChance, Pokemon, PokemonMove } from "@/lib/utils/types"
import type { EffectiveStats } from "@/lib/battle/effectiveStats"
import { scoreSinglesSwitchIn, scoreDoublesSwitchIn, typeEffectiveness, wallsAttacker } from "@/lib/battle/switchInScore"

const stats = (overrides: Partial<EffectiveStats> = {}): EffectiveStats => ({ Atk: 100, Def: 100, SpA: 100, SpD: 100, Spe: 100, ...overrides })

const move = (name: string, type: string, category: "Physical" | "Special" | "Status"): PokemonMove => ({ name, type, category })
const ko = (n: number): KOChance => ({ n, guaranteed: n > 0, text: "" })

// Defensive type rows: the multiplier the holder takes from each attacking type.
const GROUND_TYPE = { name: "Ground", Electric: 0, Water: 2, Grass: 2, Ice: 2, Rock: 0.5, Poison: 0.5 }
const STEEL_TYPE = { name: "Steel", Fire: 2, Fighting: 2, Ground: 2, Normal: 0.5, Grass: 0.5, Ice: 0.5, Rock: 0.5, Poison: 0 }
const NO_TYPE = { name: "None" }

const buildPokemon = (moveset: PokemonMove[], type1: object = GROUND_TYPE, type2: object = NO_TYPE): Pokemon =>
  ({ name: "Testmon", moveset, type1, type2 } as unknown as Pokemon)

describe("wallsAttacker", () => {
  const physicalOnly = [move("Tackle", "Normal", "Physical")]
  const mixed = [move("Tackle", "Normal", "Physical"), move("Ember", "Fire", "Special")]

  test("a physical attacker is walled when Def meets its Atk, and a tie counts", () => {
    expect(wallsAttacker(stats({ Def: 100 }), stats({ Atk: 100 }), physicalOnly)).toBe(true)
    expect(wallsAttacker(stats({ Def: 99 }), stats({ Atk: 100 }), physicalOnly)).toBe(false)
  })

  test("a mixed attacker needs both defenses to hold", () => {
    expect(wallsAttacker(stats({ Def: 150, SpD: 90 }), stats(), mixed)).toBe(false)
    expect(wallsAttacker(stats({ Def: 150, SpD: 150 }), stats(), mixed)).toBe(true)
  })

  test("a status-only attacker has nothing to wall", () => {
    expect(wallsAttacker(stats({ Def: 999, SpD: 999 }), stats(), [move("Toxic", "Poison", "Status")])).toBe(false)
  })
})

describe("scoreSinglesSwitchIn", () => {
  const attacker = buildPokemon([move("Tackle", "Normal", "Physical"), move("Toxic", "Poison", "Status")])

  test("a faster wall that only takes 4+ hit KOs scores the full 2 + 14 + 17", () => {
    const score = scoreSinglesSwitchIn({
      attacker, attackerStats: stats(), switchInStats: stats({ Def: 120, Spe: 120 }),
      koChanceByMoveIndex: [ko(5), undefined],
    })
    expect(score).toBe(33)
  })

  test("a tied speed stat still earns the speed points", () => {
    const score = scoreSinglesSwitchIn({
      attacker, attackerStats: stats(), switchInStats: stats({ Def: 50, Spe: 100 }),
      koChanceByMoveIndex: [ko(3), undefined],
    })
    expect(score).toBe(14)
  })

  test("a 2HKO subtracts a point", () => {
    const score = scoreSinglesSwitchIn({
      attacker, attackerStats: stats(), switchInStats: stats({ Def: 120, Spe: 120 }),
      koChanceByMoveIndex: [ko(2), undefined],
    })
    expect(score).toBe(15)
  })

  test("any OHKO zeroes the score no matter what else applies", () => {
    const score = scoreSinglesSwitchIn({
      attacker, attackerStats: stats(), switchInStats: stats({ Def: 200, Spe: 200 }),
      koChanceByMoveIndex: [ko(1), undefined],
    })
    expect(score).toBe(0)
  })

  test("an immune hit (n = 0) counts as harmless for the +17", () => {
    const score = scoreSinglesSwitchIn({
      attacker, attackerStats: stats(), switchInStats: stats({ Def: 50, Spe: 50 }),
      koChanceByMoveIndex: [ko(0), undefined],
    })
    expect(score).toBe(17)
  })

  test("the score never drops below zero", () => {
    const score = scoreSinglesSwitchIn({
      attacker, attackerStats: stats(), switchInStats: stats({ Def: 50, Spe: 50 }),
      koChanceByMoveIndex: [ko(2), undefined],
    })
    expect(score).toBe(0)
  })

  test("stays unscored until every damaging move has a KO result", () => {
    const score = scoreSinglesSwitchIn({
      attacker, attackerStats: stats(), switchInStats: stats(),
      koChanceByMoveIndex: [undefined, undefined],
    })
    expect(score).toBeNull()
  })
})

describe("typeEffectiveness", () => {
  test("multiplies both of the target's types and ignores a None second type", () => {
    expect(typeEffectiveness("Water", buildPokemon([], GROUND_TYPE))).toBe(2)
    expect(typeEffectiveness("Ice", buildPokemon([], GROUND_TYPE, STEEL_TYPE))).toBe(1)
    expect(typeEffectiveness("Electric", buildPokemon([], GROUND_TYPE, STEEL_TYPE))).toBe(0)
  })
})

describe("scoreDoublesSwitchIn", () => {
  test("a Ground switch-in facing only Electric and Rock moves earns +17 as they are immune or resisted", () => {
    const attacker = buildPokemon([move("Thunderbolt", "Electric", "Special"), move("Rock Slide", "Rock", "Physical"), move("Protect", "Normal", "Status")])
    const switchIn = buildPokemon([], GROUND_TYPE)
    expect(scoreDoublesSwitchIn({ attacker, attackerStats: stats(), switchIn, switchInStats: stats({ Def: 50, SpD: 50, Spe: 50 }) })).toBe(17)
  })

  test("one super-effective move removes the +17 and costs a point", () => {
    const attacker = buildPokemon([move("Thunderbolt", "Electric", "Special"), move("Surf", "Water", "Special")])
    const switchIn = buildPokemon([], GROUND_TYPE)
    expect(scoreDoublesSwitchIn({ attacker, attackerStats: stats(), switchIn, switchInStats: stats({ SpD: 120, Spe: 120 }) })).toBe(15)
  })

  test("a neutral move blocks the +17 without a penalty", () => {
    const attacker = buildPokemon([move("Tackle", "Normal", "Physical")])
    const switchIn = buildPokemon([], GROUND_TYPE)
    expect(scoreDoublesSwitchIn({ attacker, attackerStats: stats(), switchIn, switchInStats: stats({ Def: 50, Spe: 50 }) })).toBe(0)
  })
})
