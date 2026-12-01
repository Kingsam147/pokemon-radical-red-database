import { describe, test, expect, vi, beforeEach } from "vitest"
import type { Dispatch, SetStateAction } from "react"
import type { Pokemon, PokemonMove, PokemonStats, DamageResult } from "@/lib/utils/types"
import type { Hazards } from "@/lib/hooks/useBattleField"

vi.mock("@/lib/api/misc", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/misc")>()
  return {
    ...actual,
    postDamageCalc: vi.fn(),
    fetchCalculateDamageBatch: vi.fn(),
  }
})

import { runCalc, runAllCalcs, resolveDefenderSlot, buildSwitchInCalcCandidates, fetchSwitchInKOChances } from "@/lib/api/runCalcs"
import { postDamageCalc, fetchCalculateDamageBatch } from "@/lib/api/misc"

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
  abilityToggles: {},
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

  test("cache miss calls postDamageCalc once and caches the result for next time", async () => {
    const p1 = buildPokemon("Runcalc-Attacker-A", ["Ember"])
    const p2 = buildPokemon("Runcalc-Defender-A", ["Tackle"])
    const args = commonArgs(p1, p2)
    const result = fakeResult("first calc")
    vi.mocked(postDamageCalc).mockResolvedValue({ calculation: result })

    await runCalc(1, 0, 0, p1, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.abilityToggles, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)

    expect(postDamageCalc).toHaveBeenCalledTimes(1)
    expect(setDamageResults).toHaveBeenCalled()
    const updater = setDamageResults.mock.calls[0][0] as (prev: Record<string, DamageResult | null>) => Record<string, DamageResult | null>
    expect(updater({})).toEqual({ "p1-0-move0": result })

    // Second call with the identical matchup must hit the cache, not the network.
    await runCalc(1, 0, 0, p1, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.abilityToggles, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)
    expect(postDamageCalc).toHaveBeenCalledTimes(1)
  })

  test("skips the call entirely when there is no defender or the move slot is empty", async () => {
    const p1 = buildPokemon("Runcalc-Attacker-B", ["None"])
    const args = commonArgs(p1, p1)
    args.player2Bench = [null, null, null, null, null, null]

    await runCalc(1, 0, 0, p1, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.abilityToggles, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)

    expect(postDamageCalc).not.toHaveBeenCalled()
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
    vi.mocked(postDamageCalc).mockResolvedValue({ calculation: fakeResult("right target") })

    await runCalc(1, 0, 0, attacker, 1, args.player1Bench, [enemyLeft, enemyRight, null, null, null, null], args.p1Hazards, args.p2Hazards, args.activeEffects, "doubles", args.abilityToggles, args.moveCrits, args.moveZPowered, vi.fn(), vi.fn())

    expect(vi.mocked(postDamageCalc).mock.calls[0][0].defender.name).toBe("Target-Enemy-Right")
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

  test("bundles every move of the editor's own attacker into a single batch request, ignoring the opposing side", async () => {
    const p1 = buildPokemon("Runallcalcs-Attacker-A", ["Flamethrower", "Air Slash"])
    const p2 = buildPokemon("Runallcalcs-Defender-A", ["Surf", "Ice Beam"])
    const args = commonArgs(p1, p2)
    vi.mocked(fetchCalculateDamageBatch).mockResolvedValue([
      { key: "p1-0-move0", calculation: fakeResult("p1 move0") },
      { key: "p1-0-move1", calculation: fakeResult("p1 move1") },
    ])

    await runAllCalcs(1, 0, p1, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.abilityToggles, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)

    expect(fetchCalculateDamageBatch).toHaveBeenCalledTimes(1)
    const batchItems = vi.mocked(fetchCalculateDamageBatch).mock.calls[0][0]
    expect(batchItems.map(item => item.key)).toEqual(["p1-0-move0", "p1-0-move1"])
    expect(postDamageCalc).not.toHaveBeenCalled()
  })

  test("a second active slot in doubles gets its own auto-calculated results keyed by its slot", async () => {
    const leftAttacker = buildPokemon("Doubles-Left-Attacker", ["Tackle"])
    const rightAttacker = buildPokemon("Doubles-Right-Attacker", ["Scratch"])
    const enemyLeft = buildPokemon("Doubles-Enemy-Left-A", ["None"])
    const enemyRight = buildPokemon("Doubles-Enemy-Right-A", ["None"])
    const args = commonArgs(leftAttacker, enemyLeft)
    const player1Bench = [leftAttacker, rightAttacker, null, null, null, null]
    const player2Bench = [enemyLeft, enemyRight, null, null, null, null]
    vi.mocked(fetchCalculateDamageBatch).mockResolvedValue([{ key: "p1-1-move0", calculation: fakeResult("right") }])

    await runAllCalcs(1, 1, rightAttacker, 0, player1Bench, player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, "doubles", args.abilityToggles, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)

    const batchItems = vi.mocked(fetchCalculateDamageBatch).mock.calls[0][0]
    expect(batchItems.map(item => item.key)).toEqual(["p1-1-move0"])
    expect(batchItems[0].payload.attacker.name).toBe("Doubles-Right-Attacker")
  })

  test("a matchup already resolved by runCalc is served from cache with no batch request", async () => {
    const p1 = buildPokemon("Runallcalcs-Attacker-B", ["Earthquake"])
    const p2 = buildPokemon("Runallcalcs-Defender-B", ["None"])
    const args = commonArgs(p1, p2)
    vi.mocked(postDamageCalc).mockResolvedValue({ calculation: fakeResult("prewarmed") })

    await runCalc(1, 0, 0, p1, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.abilityToggles, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)

    await runAllCalcs(1, 0, p1, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.abilityToggles, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)

    expect(fetchCalculateDamageBatch).not.toHaveBeenCalled()
  })

  test("a per-item batch failure does not block the other results from being cached and set", async () => {
    const p1 = buildPokemon("Runallcalcs-Attacker-C", ["Good Move", "Bad Move"])
    const p2 = buildPokemon("Runallcalcs-Defender-C", ["None"])
    const args = commonArgs(p1, p2)
    vi.mocked(fetchCalculateDamageBatch).mockResolvedValue([
      { key: "p1-0-move0", calculation: fakeResult("good") },
      { key: "p1-0-move1", error: "Move \"Bad Move\" not found in database" },
    ])

    await runAllCalcs(1, 0, p1, 0, args.player1Bench, args.player2Bench, args.p1Hazards, args.p2Hazards, args.activeEffects, args.battleMode, args.abilityToggles, args.moveCrits, args.moveZPowered, setDamageResults, setCalcLoadingKeys)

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

    const candidates = buildSwitchInCalcCandidates(attacker, 0, [enemyActive, null, enemyBench], noHazards, noHazards, [])

    expect(candidates.map(candidate => candidate.resultKey)).toEqual([
      "switchin-0-move0", "switchin-0-move1", "switchin-2-move0", "switchin-2-move1",
    ])
    expect(candidates[2].payload.defender.name).toBe("Switchin-Enemy-Bench-A")
  })

  test("player 2's hazards land on the Pokemon switching in", () => {
    const attacker = buildPokemon("Switchin-Attacker-B", ["Tackle"])
    const enemy = buildPokemon("Switchin-Enemy-B", ["None"])
    const rocksOnEnemySide = { ...noHazards, sRock: true }

    const candidates = buildSwitchInCalcCandidates(attacker, 0, [enemy], noHazards, rocksOnEnemySide, [])

    expect(candidates[0].payload.field).toMatchObject({ gameType: "Singles", defenderSide: { isSR: true } })
  })

  test("fetches KO results in one batch, then serves the repeat from cache", async () => {
    const attacker = buildPokemon("Switchin-Attacker-C", ["Tackle"])
    const enemy = buildPokemon("Switchin-Enemy-C", ["None"])
    const candidates = buildSwitchInCalcCandidates(attacker, 0, [enemy], noHazards, noHazards, [])
    const koChance = { n: 2, guaranteed: true, text: "guaranteed 2HKO" }
    vi.mocked(fetchCalculateDamageBatch).mockResolvedValue([
      { key: "switchin-0-move0", calculation: { ...fakeResult("ko"), koChance } },
    ])

    expect(await fetchSwitchInKOChances(candidates)).toEqual({ "switchin-0-move0": koChance })
    expect(await fetchSwitchInKOChances(candidates)).toEqual({ "switchin-0-move0": koChance })
    expect(fetchCalculateDamageBatch).toHaveBeenCalledTimes(1)
  })

  test("a failed batch leaves the scores without KO results instead of throwing", async () => {
    const attacker = buildPokemon("Switchin-Attacker-D", ["Tackle"])
    const enemy = buildPokemon("Switchin-Enemy-D", ["None"])
    const candidates = buildSwitchInCalcCandidates(attacker, 0, [enemy], noHazards, noHazards, [])
    vi.mocked(fetchCalculateDamageBatch).mockRejectedValue(new Error("network down"))

    expect(await fetchSwitchInKOChances(candidates)).toEqual({})
  })
})
