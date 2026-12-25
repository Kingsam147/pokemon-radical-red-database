import { describe, test, expect } from "vitest"
import type { KOChance, Pokemon, PokemonMove } from "@/lib/utils/types"
import type { EffectiveStats } from "@/lib/battle/effectiveStats"
import { combineSwitchInScore, countActiveIntimidators, defaultMoveHits, intimidatedAttackerStats, scoreSinglesSwitchIn, scoreDoublesSwitchIn, calcMoveHits, typeEffectiveness, wallsAttacker } from "@/lib/battle/switchInScore"

const stats = (overrides: Partial<EffectiveStats> = {}): EffectiveStats => ({ Atk: 100, Def: 100, SpA: 100, SpD: 100, Spe: 100, ...overrides })

const move = (name: string, type: string, category: "Physical" | "Special" | "Status"): PokemonMove => ({ name, type, category })
const ko = (n: number): KOChance => ({ n, guaranteed: n > 0, text: "" })

// Defensive type rows: the multiplier the holder takes from each attacking type.
const GROUND_TYPE = { name: "Ground", Electric: 0, Water: 2, Grass: 2, Ice: 2, Rock: 0.5, Poison: 0.5 }
const STEEL_TYPE = { name: "Steel", Fire: 2, Fighting: 2, Ground: 2, Normal: 0.5, Grass: 0.5, Ice: 0.5, Rock: 0.5, Poison: 0 }
const NO_TYPE = { name: "None" }

const buildPokemon = (moveset: PokemonMove[], type1: object = GROUND_TYPE, type2: object = NO_TYPE): Pokemon =>
  ({ name: "Testmon", moveset, type1, type2 } as unknown as Pokemon)

describe("calcMoveHits", () => {
  const withMultihit = (name: string, multihit?: number | number[], hits?: number): PokemonMove =>
    ({ name, type: "Grass", category: "Physical", ...(multihit !== undefined ? { multihit } : {}), ...(hits !== undefined ? { hits } : {}) })
  const holder = (ability: string, item: string): Pokemon =>
    ({ name: "Testmon", ability: { name: ability }, item: { name: item }, moveset: [] } as unknown as Pokemon)
  const plain = holder("Overgrow", "None")

  test("uses the hit count picked in the hits dropdown", () => {
    expect(calcMoveHits(withMultihit("Bullet Seed", [2, 5], 5), plain)).toBe(5)
  })

  test("with nothing picked, uses what the dropdown shows: 3, the maximum with Skill Link, 4 with Loaded Dice", () => {
    expect(calcMoveHits(withMultihit("Bullet Seed", [2, 5]), plain)).toBe(3)
    expect(calcMoveHits(withMultihit("Bullet Seed", [2, 5]), holder("Skill Link", "None"))).toBe(5)
    expect(calcMoveHits(withMultihit("Bullet Seed", [2, 5]), holder("Overgrow", "Loaded Dice"))).toBe(4)
  })

  test.each([
    ["Double Kick", 2],
    ["Triple Axel", 3],
    ["Population Bomb", 10],
    ["Thunderbolt", undefined],
  ] as const)("%s keeps the calculator's own hit count", (name, multihit) => {
    expect(calcMoveHits(withMultihit(name, multihit), plain)).toBeUndefined()
  })
})

describe("defaultMoveHits", () => {
  const bulletSeed: PokemonMove = { name: "Bullet Seed", type: "Grass", category: "Physical", multihit: [2, 5] }
  const holder = (ability: string, item: string): Pokemon =>
    ({ name: "Testmon", ability: { name: ability }, item: { name: item }, moveset: [] } as unknown as Pokemon)

  test("the hits dropdown starts on the calculator's usual 3 for a 2-5 move", () => {
    expect(defaultMoveHits(bulletSeed, holder("Overgrow", "None"))).toBe(3)
  })

  test("Skill Link starts the dropdown on the maximum and Loaded Dice on 4", () => {
    expect(defaultMoveHits(bulletSeed, holder("Skill Link", "None"))).toBe(5)
    expect(defaultMoveHits(bulletSeed, holder("Overgrow", "Loaded Dice"))).toBe(4)
  })

  test("a fixed-count move has no dropdown default", () => {
    expect(defaultMoveHits({ name: "Double Kick", multihit: 2 }, holder("Overgrow", "None"))).toBeUndefined()
  })
})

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

  test("a faster wall that only takes 4+ hit KOs scores 14 + 17, since the wall does not stack with the harmless bonus", () => {
    const score = scoreSinglesSwitchIn({
      attacker, attackerStats: stats(), switchInStats: stats({ Def: 120, Spe: 120 }),
      koChanceByMoveIndex: [ko(5), undefined],
    })
    expect(score).toBe(31)
  })

  test("a slower wall that only takes 4+ hit KOs gets just the 17", () => {
    const score = scoreSinglesSwitchIn({
      attacker, attackerStats: stats(), switchInStats: stats({ Def: 120, Spe: 50 }),
      koChanceByMoveIndex: [ko(4), undefined],
    })
    expect(score).toBe(17)
  })

  test("a slower wall that only takes 3HKOs keeps its wall points", () => {
    const score = scoreSinglesSwitchIn({
      attacker, attackerStats: stats(), switchInStats: stats({ Def: 120, Spe: 50 }),
      koChanceByMoveIndex: [ko(3), undefined],
    })
    expect(score).toBe(2)
  })

  test("a tied speed stat still earns the speed points", () => {
    const score = scoreSinglesSwitchIn({
      attacker, attackerStats: stats(), switchInStats: stats({ Def: 50, Spe: 100 }),
      koChanceByMoveIndex: [ko(3), undefined],
    })
    expect(score).toBe(14)
  })

  test("a 2HKO means the switch-in no longer walls, and it costs a point", () => {
    const score = scoreSinglesSwitchIn({
      attacker, attackerStats: stats(), switchInStats: stats({ Def: 120, Spe: 120 }),
      koChanceByMoveIndex: [ko(2), undefined],
    })
    expect(score).toBe(13)
  })

  test("a slower wall that is 2HKO'd loses its wall points and bottoms out at zero", () => {
    const score = scoreSinglesSwitchIn({
      attacker, attackerStats: stats(), switchInStats: stats({ Def: 120, Spe: 50 }),
      koChanceByMoveIndex: [ko(2), undefined],
    })
    expect(score).toBe(0)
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

describe("combineSwitchInScore", () => {
  test("every reachable combination of checks lands on one of the seven possible scores", () => {
    const possibleScores = new Set<number>()
    for (let mask = 0; mask < 16; mask++) {
      const checks = {
        walls: (mask & 1) !== 0,
        outspeeds: (mask & 2) !== 0,
        harmless: (mask & 4) !== 0,
        threatened: (mask & 8) !== 0,
      }
      // A move that 2HKOs (or hits super-effectively) is never also harmless.
      if (checks.harmless && checks.threatened) continue
      possibleScores.add(combineSwitchInScore(checks))
    }
    expect([...possibleScores].sort((a, b) => a - b)).toEqual([0, 2, 13, 14, 16, 17, 31])
  })

  test("the scorers never report a switch-in as both harmless and threatened", () => {
    const attacker = buildPokemon([move("Earthquake", "Ground", "Physical")])
    const singles = scoreSinglesSwitchIn({
      attacker, attackerStats: stats(), switchInStats: stats({ Spe: 120 }),
      koChanceByMoveIndex: [ko(2)],
    })
    expect(singles).toBe(13)
    const steelSwitchIn = buildPokemon([], STEEL_TYPE)
    expect(scoreDoublesSwitchIn({ attacker, attackerStats: stats(), switchIn: steelSwitchIn, switchInStats: stats({ Spe: 120 }) })).toBe(13)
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

  test("one super-effective move removes the +17, cancels the wall, and costs a point", () => {
    const attacker = buildPokemon([move("Thunderbolt", "Electric", "Special"), move("Surf", "Water", "Special")])
    const switchIn = buildPokemon([], GROUND_TYPE)
    expect(scoreDoublesSwitchIn({ attacker, attackerStats: stats(), switchIn, switchInStats: stats({ SpD: 120, Spe: 120 }) })).toBe(13)
  })

  test("a wall facing only resisted or immune moves gets just the 17, not 19", () => {
    const attacker = buildPokemon([move("Thunderbolt", "Electric", "Special"), move("Rock Slide", "Rock", "Physical")])
    const switchIn = buildPokemon([], GROUND_TYPE)
    expect(scoreDoublesSwitchIn({ attacker, attackerStats: stats(), switchIn, switchInStats: stats({ Def: 150, SpD: 150, Spe: 50 }) })).toBe(17)
  })

  test("a neutral-hit wall that is not threatened keeps its wall points", () => {
    const attacker = buildPokemon([move("Tackle", "Normal", "Physical")])
    const switchIn = buildPokemon([], GROUND_TYPE)
    expect(scoreDoublesSwitchIn({ attacker, attackerStats: stats(), switchIn, switchInStats: stats({ Def: 150, Spe: 120 }) })).toBe(16)
  })

  test("a neutral move blocks the +17 without a penalty", () => {
    const attacker = buildPokemon([move("Tackle", "Normal", "Physical")])
    const switchIn = buildPokemon([], GROUND_TYPE)
    expect(scoreDoublesSwitchIn({ attacker, attackerStats: stats(), switchIn, switchInStats: stats({ Def: 50, Spe: 50 }) })).toBe(0)
  })
})

describe("Intimidate on the player's active during switch-in scoring", () => {
  const attacker = (ability: string, item = "None", statBoosts: Record<string, number> = {}): Pokemon =>
    ({ name: "Testmon", ability: { name: ability, toggle: false, toggledOn: false }, item: { name: item }, statBoosts, moveset: [] } as unknown as Pokemon)
  const intimidator = (toggledOn: boolean): Pokemon =>
    ({ name: "Gyarados", ability: { name: "Intimidate", toggle: true, toggledOn }, item: { name: "None" }, moveset: [] } as unknown as Pokemon)

  test("only enemy actives with Intimidate switched on are counted", () => {
    expect(countActiveIntimidators([intimidator(true), intimidator(false)])).toBe(1)
    expect(countActiveIntimidators([intimidator(true), intimidator(true)])).toBe(2)
    expect(countActiveIntimidators([null])).toBe(0)
  })

  test("one Intimidate drops Attack a stage, which turns a 100 Def switch-in into a wall against 120 Atk", () => {
    const lowered = intimidatedAttackerStats(attacker("Overgrow"), stats({ Atk: 120 }), 1)
    expect(lowered.Atk).toBe(80)
    expect(wallsAttacker(stats(), lowered, [move("Tackle", "Normal", "Physical")])).toBe(true)
  })

  test("two Intimidates stack and the stage never goes below -6", () => {
    expect(intimidatedAttackerStats(attacker("Overgrow"), stats({ Atk: 120 }), 2).Atk).toBe(60)
    expect(intimidatedAttackerStats(attacker("Overgrow", "None", { Atk: -6 }), stats({ Atk: 25 }), 1).Atk).toBe(25)
  })

  test("Clear Body and a held Clear Amulet block it, but a used Clear Amulet does not", () => {
    expect(intimidatedAttackerStats(attacker("Clear Body"), stats(), 1).Atk).toBe(100)
    expect(intimidatedAttackerStats(attacker("Overgrow", "Clear Amulet"), stats(), 1).Atk).toBe(100)
    const usedAmulet = { ...attacker("Overgrow", "Clear Amulet"), itemConsumed: true }
    expect(intimidatedAttackerStats(usedAmulet, stats(), 1).Atk).toBe(66)
  })

  test("Defiant raises Attack, Simple doubles the drop, and Competitive raises Special Attack", () => {
    expect(intimidatedAttackerStats(attacker("Defiant"), stats(), 1).Atk).toBe(150)
    expect(intimidatedAttackerStats(attacker("Simple"), stats(), 1).Atk).toBe(50)
    const competitive = intimidatedAttackerStats(attacker("Competitive"), stats(), 1)
    expect(competitive).toMatchObject({ Atk: 66, SpA: 200 })
  })

  test("no active Intimidate leaves the stats untouched", () => {
    const original = stats({ Atk: 120 })
    expect(intimidatedAttackerStats(attacker("Overgrow"), original, 0)).toBe(original)
  })
})
