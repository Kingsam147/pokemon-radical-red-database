import { describe, test, expect, vi, beforeEach } from "vitest"
import type { Dispatch, SetStateAction } from "react"
import type { Pokemon, PokemonMove, PokemonStats, DamageResult } from "@/lib/utils/types"
import type { Hazards } from "@/lib/hooks/useBattleField"

vi.mock("@/lib/calc/radicalRedCalc", () => ({ calculateDamage: vi.fn() }))

import { runCalc, runAllCalcs, resolveDefenderSlot, buildSwitchInCalcCandidates, fetchSwitchInKOChances, countOpposingIntimidators } from "@/lib/api/runCalcs"
import { calculateDamage } from "@/lib/calc/radicalRedCalc"

const stats: PokemonStats = { HP: 100, Atk: 100, Def: 100, SpA: 100, SpD: 100, Spe: 100 }

const buildMove = (name: string): PokemonMove => ({ name, basePower: 80, type: "Normal", category: "Physical" })

const buildPokemon = (name: string, moveNames: string[]): Pokemon => ({
  name,
  ID: name,
  sprite: "sprite-url",
  type1: { name: "Normal" },
  type2: { name: "Normal" },
  types: [{ name: "Normal" }],
  forms: {},
  level: 50,
  nature: { name: "Hardy", increase: "Atk", decrease: "Atk" },
  item: { name: "None" },
  ability: { name: "Levitate", description: "", toggle: false, toggledOn: false },
  abilities: [],
  baseStats: stats,
  EVs: stats,
  IVs: stats,
  maxHp: 150,
  currentHp: 150,
  finalStats: stats,
  moveset: moveNames.map(buildMove),
  allMoves: [],
  gender: "N",
  femaleSprite: false,
  status: "Healthy",
  switchInScore: 0,
} as unknown as Pokemon)

const noHazards: Hazards = {
  spikes: 0, tSpikes: 0, sRock: false, reflect: false, lightScreen: false,
  protect: false, stickyWebs: false, leechSeed: false, helpingHand: false,
  tailWind: false, flowerGift: false, friendGuard: false, auroraVeil: false,
  switchingOut: false,
} as Hazards

const fakeResult = (label: string): DamageResult => ({ range: ["49%", "57%"], damage: [80], description: label })

const commonArgs = (p1: Pokemon, p2: Pokemon) => ({
  player1Bench: [p1, null, null, null, null, null] as (Pokemon | null)[],
  player2Bench: [p2, null, null, null, null, null] as (Pokemon | null)[],
  p1Hazards: noHazards,
  p2Hazards: noHazards,
  activeEffects: [] as string[],
  battleMode: "singles" as const,
  moveCrits: {},
  moveZPowered: {},
})

describe("runCalc", () => {
  let setDamageResults: ReturnType<typeof vi.fn<Dispatch<SetStateAction<Record<string, DamageResult | null>>>>>
  let setCalcLoadingKeys: ReturnType<typeof vi.fn<Dispatch<SetStateAction<Set<string>>>>>

  beforeEach(() => {
    vi.clearAllMocks()
    setDamageResults = vi.fn()
    setCalcLoadingKeys = vi.fn()
  })

  test("a cache miss runs the local calculator once and caches the result for next time", async () => {
    const p1 = buildPokemon("Runcalc-Attacker-A", ["Ember"])
    const p2 = buildPokemon("Runcalc-Defender-A", ["Tackle"])
    const args = commonArgs(p1, p2)
    const result = fakeResult("first calc")
    vi.mocked(calculateDamage).mockReturnValue(result)

    await runCalc(1, 0, 0, p1, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)

    expect(calculateDamage).toHaveBeenCalledTimes(1)
    expect(setDamageResults).toHaveBeenCalled()
    const updater = setDamageResults.mock.calls[0][0] as (prev: Record<string, DamageResult | null>) => Record<string, DamageResult | null>
    expect(updater({})).toEqual({ "p1-0-move0": result })

    // Second call with the identical matchup must hit the cache, not recalculate.
    await runCalc(1, 0, 0, p1, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)
    expect(calculateDamage).toHaveBeenCalledTimes(1)
  })

  test("skips the call entirely when there is no defender or the move slot is empty", async () => {
    const p1 = buildPokemon("Runcalc-Attacker-B", ["None"])
    const args = commonArgs(p1, p1)
    args.player2Bench = [null, null, null, null, null, null]

    await runCalc(1, 0, 0, p1, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)

    expect(calculateDamage).not.toHaveBeenCalled()
    expect(setDamageResults).not.toHaveBeenCalled()
  })
})

describe("resolveDefenderSlot", () => {
  const enemyLeft = buildPokemon("Resolve-Enemy-Left", ["None"])
  const enemyRight = buildPokemon("Resolve-Enemy-Right", ["None"])

  test("doubles targets the chosen enemy active slot", () => {
    expect(resolveDefenderSlot([enemyLeft, enemyRight, null], "doubles", 1)).toBe(1)
    expect(resolveDefenderSlot([enemyLeft, enemyRight, null], "doubles", 0)).toBe(0)
  })

  test("doubles falls back to the other active slot when the chosen one is empty", () => {
    expect(resolveDefenderSlot([enemyLeft, null, null], "doubles", 1)).toBe(0)
    expect(resolveDefenderSlot([null, enemyRight, null], "doubles", 0)).toBe(1)
  })

  test("doubles never targets a benched Pokemon outside the two active slots", () => {
    expect(resolveDefenderSlot([null, null, enemyLeft], "doubles", 0)).toBe(-1)
  })

  test("singles ignores the target and keeps targeting the first occupied enemy slot", () => {
    expect(resolveDefenderSlot([null, null, enemyRight], "singles", 1)).toBe(2)
    expect(resolveDefenderSlot([enemyLeft, enemyRight], "singles", 1)).toBe(0)
  })
})

describe("runCalc doubles targeting", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  test("the payload defender is the enemy picked in the target dropdown", async () => {
    const attacker = buildPokemon("Target-Attacker", ["Tackle"])
    const enemyLeft = buildPokemon("Target-Enemy-Left", ["None"])
    const enemyRight = buildPokemon("Target-Enemy-Right", ["None"])
    const args = commonArgs(attacker, enemyLeft)
    vi.mocked(calculateDamage).mockReturnValue(fakeResult("right target"))

    await runCalc(1, 0, 0, attacker, 1, args.player1Bench, [enemyLeft, enemyRight, null, null, null, null], args.p1Hazards, args.p2Hazards, args.activeEffects, "doubles", args.moveCrits, args.moveZPowered, vi.fn(), vi.fn())

    expect(vi.mocked(calculateDamage).mock.calls[0][0].defender.name).toBe("Target-Enemy-Right")
  })
})

describe("ability checkboxes", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const withAbility = (pokemon: Pokemon, name: string, toggledOn: boolean): Pokemon => ({
    ...pokemon,
    ability: { name, description: "", toggle: true, toggledOn },
  })

  test.each([false, true])("the calc receives the checkbox state (on: %s), not whether the ability can be toggled", async (toggledOn) => {
    const attacker = withAbility(buildPokemon(`Checkbox-Attacker-${toggledOn}`, ["Tackle"]), "Bull Rush", toggledOn)
    const defender = withAbility(buildPokemon(`Checkbox-Defender-${toggledOn}`, ["None"]), "Intimidate", toggledOn)
    const args = commonArgs(attacker, defender)
    vi.mocked(calculateDamage).mockReturnValue(fakeResult("checkbox"))

    await runCalc(1, 0, 0, attacker, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.moveCrits, args.moveZPowered, vi.fn(), vi.fn())

    const input = vi.mocked(calculateDamage).mock.calls[0][0]
    expect(input.attacker.abilityOn).toBe(toggledOn)
    expect(input.defender.abilityOn).toBe(toggledOn)
  })
})

describe("countOpposingIntimidators", () => {
  const intimidator = (toggledOn: boolean): Pokemon => ({
    ...buildPokemon("Intimidator", ["None"]),
    ability: { name: "Intimidate", description: "", toggle: true, toggledOn },
  })
  const plain = buildPokemon("Plain", ["None"])

  test("doubles counts the defender's partner when its Intimidate is switched on", () => {
    expect(countOpposingIntimidators([plain, intimidator(true)], "doubles", 0)).toBe(1)
  })

  test("a partner whose Intimidate checkbox is off does not count", () => {
    expect(countOpposingIntimidators([plain, intimidator(false)], "doubles", 0)).toBe(0)
  })

  test("the defender's own Intimidate is left to the calculator, not counted again", () => {
    expect(countOpposingIntimidators([intimidator(true), plain], "doubles", 0)).toBe(0)
  })

  test("benched Pokemon outside the two active slots never count", () => {
    expect(countOpposingIntimidators([plain, plain, intimidator(true)], "doubles", 0)).toBe(0)
  })

  test("singles has no partner to count", () => {
    expect(countOpposingIntimidators([plain, intimidator(true)], "singles", 0)).toBe(0)
  })

  test("runCalc sends the partner's Intimidate along when attacking the other enemy in doubles", async () => {
    vi.clearAllMocks()
    const attacker = buildPokemon("Partner-Attacker", ["Tackle"])
    vi.mocked(calculateDamage).mockReturnValue(fakeResult("partner"))
    const args = commonArgs(attacker, plain)

    await runCalc(1, 0, 0, attacker, 0, args.player1Bench, [plain, intimidator(true), null, null, null, null], args.p1Hazards, args.p2Hazards, args.activeEffects, "doubles", args.moveCrits, args.moveZPowered, vi.fn(), vi.fn())

    expect(vi.mocked(calculateDamage).mock.calls[0][0].opposingIntimidateCount).toBe(1)
  })
})

describe("runAllCalcs", () => {
  let setDamageResults: ReturnType<typeof vi.fn<Dispatch<SetStateAction<Record<string, DamageResult | null>>>>>
  let setCalcLoadingKeys: ReturnType<typeof vi.fn<Dispatch<SetStateAction<Set<string>>>>>

  beforeEach(() => {
    vi.clearAllMocks()
    setDamageResults = vi.fn()
    setCalcLoadingKeys = vi.fn()
  })

  test("calculates every move of the editor's own attacker and applies them in one state update, ignoring the opposing side", async () => {
    const p1 = buildPokemon("Runallcalcs-Attacker-A", ["Flamethrower", "Air Slash"])
    const p2 = buildPokemon("Runallcalcs-Defender-A", ["Surf", "Ice Beam"])
    const args = commonArgs(p1, p2)
    vi.mocked(calculateDamage).mockImplementation(input => fakeResult(input.move.name))

    await runAllCalcs(1, 0, p1, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)

    expect(vi.mocked(calculateDamage).mock.calls.map(call => call[0].move.name)).toEqual(["Flamethrower", "Air Slash"])
    expect(setDamageResults).toHaveBeenCalledTimes(1)
    const updater = setDamageResults.mock.calls[0][0] as (prev: Record<string, DamageResult | null>) => Record<string, DamageResult | null>
    expect(Object.keys(updater({}))).toEqual(["p1-0-move0", "p1-0-move1"])
  })

  test("a second active slot in doubles gets its own auto-calculated results keyed by its slot", async () => {
    const leftAttacker = buildPokemon("Doubles-Left-Attacker", ["Tackle"])
    const rightAttacker = buildPokemon("Doubles-Right-Attacker", ["Scratch"])
    const enemyLeft = buildPokemon("Doubles-Enemy-Left-A", ["None"])
    const enemyRight = buildPokemon("Doubles-Enemy-Right-A", ["None"])
    const args = commonArgs(leftAttacker, enemyLeft)
    const player1Bench = [leftAttacker, rightAttacker, null, null, null, null]
    const player2Bench = [enemyLeft, enemyRight, null, null, null, null]
    vi.mocked(calculateDamage).mockReturnValue(fakeResult("right"))

    await runAllCalcs(1, 1, rightAttacker, 0, player1Bench, player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, "doubles", args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)

    expect(vi.mocked(calculateDamage).mock.calls[0][0].attacker.name).toBe("Doubles-Right-Attacker")
    const updater = setDamageResults.mock.calls[0][0] as (prev: Record<string, DamageResult | null>) => Record<string, DamageResult | null>
    expect(Object.keys(updater({}))).toEqual(["p1-1-move0"])
  })

  test("a matchup already resolved by runCalc is served from cache without recalculating", async () => {
    const p1 = buildPokemon("Runallcalcs-Attacker-B", ["Earthquake"])
    const p2 = buildPokemon("Runallcalcs-Defender-B", ["None"])
    const args = commonArgs(p1, p2)
    vi.mocked(calculateDamage).mockReturnValue(fakeResult("prewarmed"))

    await runCalc(1, 0, 0, p1, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)

    await runAllCalcs(1, 0, p1, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)

    expect(calculateDamage).toHaveBeenCalledTimes(1)
  })

  test("one move failing to calculate does not block the other results from being cached and set", async () => {
    const p1 = buildPokemon("Runallcalcs-Attacker-C", ["Good Move", "Bad Move"])
    const p2 = buildPokemon("Runallcalcs-Defender-C", ["None"])
    const args = commonArgs(p1, p2)
    vi.spyOn(console, "error").mockImplementation(() => {})
    vi.mocked(calculateDamage).mockImplementation(input => {
      if (input.move.name === "Bad Move") throw new Error("Move \"Bad Move\" not found")
      return fakeResult("good")
    })

    await runAllCalcs(1, 0, p1, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)

    const lastUpdater = setDamageResults.mock.calls[setDamageResults.mock.calls.length - 1][0] as (prev: Record<string, DamageResult | null>) => Record<string, DamageResult | null>
    const applied = lastUpdater({})
    expect(applied["p1-0-move0"]).toEqual(fakeResult("good"))
    expect(applied["p1-0-move1"]).toBeUndefined()
  })
})

describe("switch-in calcs (singles)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  test("builds one calc per damaging move per occupied enemy slot, skipping status moves and empty slots", () => {
    const attacker = buildPokemon("Switchin-Attacker-A", ["Tackle", "Ember"])
    attacker.moveset.push({ name: "Toxic", type: "Poison", category: "Status" })
    const enemyActive = buildPokemon("Switchin-Enemy-Active-A", ["None"])
    const enemyBench = buildPokemon("Switchin-Enemy-Bench-A", ["None"])

    const candidates = buildSwitchInCalcCandidates(attacker, [enemyActive, null, enemyBench], noHazards, noHazards, [])

    expect(candidates.map(candidate => candidate.resultKey)).toEqual([
      "switchin-0-move0", "switchin-0-move1", "switchin-2-move0", "switchin-2-move1",
    ])
    expect(candidates[2].payload.defender.name).toBe("Switchin-Enemy-Bench-A")
  })

  test("an active enemy Intimidate lowers the attacker for bench switch-ins but is not counted twice against the active", () => {
    const attacker = buildPokemon("Switchin-Attacker-I", ["Tackle"])
    const enemyActive = buildPokemon("Switchin-Enemy-Active-I", ["None"])
    const enemyBench = buildPokemon("Switchin-Enemy-Bench-I", ["None"])

    const candidates = buildSwitchInCalcCandidates(attacker, [enemyActive, enemyBench], noHazards, noHazards, [], 1)

    expect(candidates.map(candidate => candidate.payload.opposingIntimidateCount)).toEqual([0, 1])
    const withoutIntimidate = buildSwitchInCalcCandidates(attacker, [enemyActive, enemyBench], noHazards, noHazards, [])
    expect(candidates[1].cacheKey).not.toBe(withoutIntimidate[1].cacheKey)
  })

  test("player 2's hazards land on the Pokemon switching in", () => {
    const attacker = buildPokemon("Switchin-Attacker-B", ["Tackle"])
    const enemy = buildPokemon("Switchin-Enemy-B", ["None"])
    const rocksOnEnemySide = { ...noHazards, sRock: true }

    const candidates = buildSwitchInCalcCandidates(attacker, [enemy], noHazards, rocksOnEnemySide, [])

    expect(candidates[0].payload.field).toMatchObject({ gameType: "Singles", defenderSide: { isSR: true } })
  })

  test("calculates KO results once, then serves the repeat from cache", async () => {
    const attacker = buildPokemon("Switchin-Attacker-C", ["Tackle"])
    const enemy = buildPokemon("Switchin-Enemy-C", ["None"])
    const candidates = buildSwitchInCalcCandidates(attacker, [enemy], noHazards, noHazards, [])
    const koChance = { n: 2, guaranteed: true, text: "guaranteed 2HKO" }
    vi.mocked(calculateDamage).mockReturnValue({ ...fakeResult("ko"), koChance })

    expect(await fetchSwitchInKOChances(candidates)).toEqual({ "switchin-0-move0": koChance })
    expect(await fetchSwitchInKOChances(candidates)).toEqual({ "switchin-0-move0": koChance })
    expect(calculateDamage).toHaveBeenCalledTimes(1)
  })

  test("a random-hit-count move is calculated at its fewest hits, cached apart from the editor's calc", async () => {
    const attacker = buildPokemon("Switchin-Attacker-E", ["Tackle"])
    attacker.moveset = [{ name: "Bullet Seed", basePower: 25, type: "Grass", category: "Physical", multihit: [2, 5] }]
    const enemy = buildPokemon("Switchin-Enemy-E", ["None"])
    const args = commonArgs(attacker, enemy)

    const switchInCandidate = buildSwitchInCalcCandidates(attacker, [enemy], noHazards, noHazards, [])[0]
    expect(switchInCandidate.payload.moveHits).toBe(2)

    await runCalc(1, 0, 0, attacker, 0, args.player1Bench, args.player2Bench, noHazards, noHazards, [], "singles", {}, {}, vi.fn())
    const editorPayload = vi.mocked(calculateDamage).mock.calls[0][0]
    expect(editorPayload.moveHits).toBe(3)
  })

  test("the editor calc uses the hit count picked in the hits dropdown, and the switch-in score ignores it", async () => {
    const attacker = buildPokemon("Switchin-Attacker-G", ["Tackle"])
    attacker.moveset = [{ name: "Bullet Seed", basePower: 25, type: "Grass", category: "Physical", multihit: [2, 5], hits: 5 }]
    const enemy = buildPokemon("Switchin-Enemy-G", ["None"])
    const args = commonArgs(attacker, enemy)

    await runCalc(1, 0, 0, attacker, 0, args.player1Bench, args.player2Bench, noHazards, noHazards, [], "singles", {}, {}, vi.fn())
    expect(vi.mocked(calculateDamage).mock.calls.at(-1)?.[0].moveHits).toBe(5)
    expect(buildSwitchInCalcCandidates(attacker, [enemy], noHazards, noHazards, [])[0].payload.moveHits).toBe(2)
  })

  test("with no hits picked, a Skill Link attacker's editor calc lands every hit", async () => {
    const attacker = buildPokemon("Switchin-Attacker-H", ["Tackle"])
    attacker.ability = { name: "Skill Link", description: "", toggle: false, toggledOn: false }
    attacker.moveset = [{ name: "Bullet Seed", basePower: 25, type: "Grass", category: "Physical", multihit: [2, 5] }]
    const enemy = buildPokemon("Switchin-Enemy-H", ["None"])
    const args = commonArgs(attacker, enemy)

    await runCalc(1, 0, 0, attacker, 0, args.player1Bench, args.player2Bench, noHazards, noHazards, [], "singles", {}, {}, vi.fn())
    expect(vi.mocked(calculateDamage).mock.calls.at(-1)?.[0].moveHits).toBe(5)
  })

  test("a single-hit move carries no hit count", () => {
    const attacker = buildPokemon("Switchin-Attacker-F", ["Tackle"])
    const enemy = buildPokemon("Switchin-Enemy-F", ["None"])
    expect(buildSwitchInCalcCandidates(attacker, [enemy], noHazards, noHazards, [])[0].payload.moveHits).toBeUndefined()
  })

  test("a failed calculation leaves the scores without KO results instead of throwing", async () => {
    const attacker = buildPokemon("Switchin-Attacker-D", ["Tackle"])
    const enemy = buildPokemon("Switchin-Enemy-D", ["None"])
    const candidates = buildSwitchInCalcCandidates(attacker, [enemy], noHazards, noHazards, [])
    vi.spyOn(console, "error").mockImplementation(() => {})
    vi.mocked(calculateDamage).mockImplementation(() => { throw new Error("unknown species") })

    expect(await fetchSwitchInKOChances(candidates)).toEqual({})
  })
})
