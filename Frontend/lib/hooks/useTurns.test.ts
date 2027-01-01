// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react"
import { describe, expect, test } from "vitest"
import type { Pokemon } from "@/lib/utils/types"
import { MAIN_BRANCH_ID, eligibleMergeTargets, turnLabel, useTurns } from "@/lib/hooks/useTurns"

type Bench = (Pokemon | null)[]

const stats = (value: number) => ({ HP: value, Atk: value, Def: value, SpA: value, SpD: value, Spe: value })

const mon = (name: string, currentHp: number, overrides: Partial<Pokemon> = {}): Pokemon =>
  ({
    name,
    boxKey: `box-${name}`,
    level: 50,
    maxHp: 100,
    currentHp,
    baseStats: stats(100),
    EVs: stats(0),
    IVs: stats(31),
    nature: { name: "Hardy", increase: "Atk", decrease: "Atk" },
    ability: { name: "Static" },
    item: { name: "Leftovers" },
    status: { name: "Healthy", description: [] },
    statBoosts: { Atk: 0, Def: 0, SpA: 0, SpD: 0, Spe: 0 },
    finalStats: stats(0),
    moveset: [],
    allMoves: [],
    ...overrides,
  }) as unknown as Pokemon

// Mirrors how page.tsx owns the live benches: the setters mutate outer state and each
// act() is followed by sync() so the hook's next read sees the latest benches.
function setup(initialP1: Bench, initialP2: Bench) {
  const live = { p1: initialP1, p2: initialP2 }
  const view = renderHook(
    (props: { a: Bench; b: Bench }) =>
      useTurns(props.a, props.b, (next) => (live.p1 = next), (next) => (live.p2 = next)),
    { initialProps: { a: live.p1, b: live.p2 } },
  )
  const sync = () => view.rerender({ a: live.p1, b: live.p2 })
  const hook = () => view.result.current
  const turn = (label: string) => {
    const found = hook().turns.find((candidate) => turnLabel(candidate) === label)
    if (!found) throw new Error(`no turn labelled ${label}`)
    return found
  }
  const run = (action: () => void) => {
    act(action)
    sync()
  }
  const select = (label: string) => run(() => hook().selectTurn(turn(label).id))
  const add = () => run(() => hook().addTurn())
  const branch = (label: string) => run(() => hook().branchTurn(turn(label).id))
  const editLead = (changes: Partial<Pokemon>) => {
    live.p1 = [{ ...live.p1[0]!, ...changes }, ...live.p1.slice(1)]
    sync()
  }
  const lead = (label: string) => turn(label).player1Bench[0]
  const labels = () => hook().turns.map(turnLabel)
  const currentLabel = () => turnLabel(hook().turns.find((candidate) => candidate.id === hook().currentTurnId)!)
  return { view, live, sync, hook, turn, run, select, add, branch, editLead, lead, labels, currentLabel }
}

const pikachuHarness = () => setup([mon("Pikachu", 100), mon("Eevee", 100)], [mon("Gengar", 100)])

// Builds Turn 1..4 with Pikachu at 100/80/60/40 HP, left positioned on Turn 1.
const buildLadder = () => {
  const harness = pikachuHarness()
  for (const hp of [80, 60, 40]) {
    harness.add()
    harness.editLead({ currentHp: hp })
  }
  harness.select("Turn 1")
  return harness
}

const leadHps = (harness: ReturnType<typeof setup>, labels: string[]) =>
  labels.map((label) => harness.lead(label)?.currentHp)

describe("useTurns: moving between turns", () => {
  test("restores a turn's saved bench state when switching back to it", () => {
    const harness = pikachuHarness()
    harness.add()
    expect(harness.currentLabel()).toBe("Turn 2")
    harness.editLead({ currentHp: 50 })

    harness.select("Turn 1")
    expect(harness.live.p1[0]?.currentHp).toBe(100)
    harness.select("Turn 2")
    expect(harness.live.p1[0]?.currentHp).toBe(50)
  })

  test("addTurn carries the current bench forward and auto-selects the new turn", () => {
    const harness = setup([mon("Pikachu", 70)], [mon("Gengar", 80)])
    const benchBefore = harness.live.p1

    harness.add()

    expect(harness.labels()).toEqual(["Turn 1", "Turn 2"])
    expect(harness.currentLabel()).toBe("Turn 2")
    expect(harness.live.p1).toBe(benchBefore)
    expect(harness.lead("Turn 2")?.currentHp).toBe(70)
  })

  test("restored benches are detached clones, so mutating them can't rewrite history", () => {
    const harness = pikachuHarness()
    harness.add()
    harness.select("Turn 1")

    harness.live.p1[0]!.currentHp = 999
    expect(harness.lead("Turn 1")?.currentHp).toBe(100)
  })

  test("visiting an earlier turn without editing leaves later turns untouched", () => {
    const harness = buildLadder()
    harness.select("Turn 2")
    harness.select("Turn 4")

    expect(harness.live.p1[0]?.currentHp).toBe(40)
    expect(leadHps(harness, ["Turn 3", "Turn 4"])).toEqual([60, 40])
  })
})

describe("useTurns: battle state moves forward only", () => {
  test("an HP change reaches every later turn but never an earlier one", () => {
    const harness = buildLadder()
    harness.select("Turn 2")
    harness.editLead({ currentHp: 50 })
    harness.select("Turn 4")

    expect(leadHps(harness, ["Turn 1", "Turn 2", "Turn 3", "Turn 4"])).toEqual([100, 50, 50, 50])
    expect(harness.live.p1[0]?.currentHp).toBe(50)
  })

  test("an HP change touches only the Pokemon that changed", () => {
    const harness = pikachuHarness()
    harness.add()
    harness.live.p1 = [harness.live.p1[0], { ...harness.live.p1[1]!, currentHp: 30 }]
    harness.sync()
    harness.select("Turn 1")
    harness.live.p1 = [{ ...harness.live.p1[0]!, currentHp: 10 }, harness.live.p1[1]]
    harness.sync()
    harness.select("Turn 2")

    expect(harness.turn("Turn 2").player1Bench.map((pokemon) => pokemon?.currentHp)).toEqual([10, 30])
  })

  test("status and stat stages move forward too, with final stats recomputed", () => {
    const harness = pikachuHarness()
    harness.add()
    harness.add()
    harness.select("Turn 2")
    const burned = { name: "Burn", description: [] }
    harness.editLead({ status: burned, statBoosts: { Atk: 2, Def: 0, SpA: 0, SpD: 0, Spe: -1 } })
    harness.select("Turn 1")

    expect(harness.lead("Turn 1")?.statBoosts?.Atk).toBe(0)
    expect(harness.lead("Turn 1")?.status.name).toBe("Healthy")
    const later = harness.lead("Turn 3")!
    expect(later.status.name).toBe("Burn")
    expect(later.statBoosts?.Spe).toBe(-1)
    // Base 100, 31 IVs, level 50 is 120 Atk / Spe before stages.
    expect(later.finalStats.Atk).toBe(240)
    expect(later.finalStats.Spe).toBe(80)
  })

  test("an HP change before a branch point flows into that branch", () => {
    const harness = pikachuHarness()
    harness.add()
    harness.branch("Turn 2")
    harness.select("Turn 1")
    harness.editLead({ currentHp: 25 })
    harness.select("Turn 2")

    expect(leadHps(harness, ["Turn 2", "Turn 3A"])).toEqual([25, 25])
  })

  test("an HP change inside a branch stays out of the main row", () => {
    const harness = pikachuHarness()
    harness.add()
    harness.add()
    harness.branch("Turn 2")
    harness.editLead({ currentHp: 5 })
    harness.select("Turn 3")

    expect(leadHps(harness, ["Turn 2", "Turn 3", "Turn 3A"])).toEqual([100, 100, 5])
  })
})

describe("useTurns: build edits apply to the whole tree", () => {
  test("a nature, ability, item or move change reaches earlier turns and every branch", () => {
    const harness = buildLadder()
    harness.branch("Turn 2")
    harness.select("Turn 3")
    const modest = { name: "Modest", increase: "SpA", decrease: "Atk" }
    const newMoves = [{ name: "Thunderbolt" }]
    harness.editLead({ nature: modest, ability: { name: "Lightning Rod" }, item: { name: "Light Ball" }, moveset: newMoves } as Partial<Pokemon>)
    harness.select("Turn 1")

    for (const label of ["Turn 1", "Turn 2", "Turn 3", "Turn 4", "Turn 3A"]) {
      const pokemon = harness.lead(label)!
      expect(pokemon.nature.name).toBe("Modest")
      expect(pokemon.ability.name).toBe("Lightning Rod")
      expect(pokemon.item.name).toBe("Light Ball")
      expect(pokemon.moveset).toEqual(newMoves)
    }
    // Each turn keeps its own battle state.
    expect(leadHps(harness, ["Turn 1", "Turn 2", "Turn 3", "Turn 4", "Turn 3A"])).toEqual([100, 80, 60, 40, 80])
  })

  test("an EV edit recomputes final stats on every turn using that turn's own stages", () => {
    const harness = pikachuHarness()
    harness.add()
    harness.editLead({ statBoosts: { Atk: 2, Def: 0, SpA: 0, SpD: 0, Spe: 0 } })
    harness.select("Turn 1")
    harness.editLead({ EVs: { ...stats(0), Atk: 252 } })
    harness.select("Turn 2")

    expect(harness.lead("Turn 2")?.EVs.Atk).toBe(252)
    // 252 EVs add 32 Atk at level 50 (120 -> 152), then Turn 2's +2 doubles it.
    expect(harness.lead("Turn 2")?.finalStats.Atk).toBe(304)
    expect(harness.lead("Turn 2")?.statBoosts?.Atk).toBe(2)
  })

  test("lowering the level caps HP on other turns at the new maximum", () => {
    const harness = buildLadder()
    harness.select("Turn 4")
    harness.editLead({ level: 20, maxHp: 70, currentHp: 70 })
    harness.select("Turn 1")

    expect(leadHps(harness, ["Turn 1", "Turn 2", "Turn 3", "Turn 4"])).toEqual([70, 70, 60, 70])
    expect(harness.lead("Turn 1")?.level).toBe(20)
  })

  test("adding or reordering bench Pokemon stays on its own turn", () => {
    const harness = pikachuHarness()
    harness.add()
    harness.live.p1 = [harness.live.p1[1], harness.live.p1[0], mon("Mew", 100)]
    harness.sync()
    harness.select("Turn 1")

    expect(harness.turn("Turn 1").player1Bench.map((pokemon) => pokemon?.name)).toEqual(["Pikachu", "Eevee"])
  })
})

describe("useTurns: branches", () => {
  test("a branch starts as a copy of its parent turn, numbered one after it, and is selected", () => {
    const harness = buildLadder()
    harness.branch("Turn 2")

    expect(harness.currentLabel()).toBe("Turn 3A")
    expect(harness.turn("Turn 3A").parentId).toBe(harness.turn("Turn 2").id)
    expect(harness.live.p1[0]?.currentHp).toBe(80)
  })

  test("branch labels nest as A, B, then A1, then A1a", () => {
    const harness = pikachuHarness()
    harness.add()
    harness.branch("Turn 1")
    harness.branch("Turn 1")
    harness.branch("Turn 2A")
    harness.branch("Turn 3A1")

    expect(harness.labels()).toEqual(["Turn 1", "Turn 2", "Turn 2A", "Turn 2B", "Turn 3A1", "Turn 4A1a"])
  })

  test("Add Turn appends to the end of the selected turn's own row", () => {
    const harness = buildLadder()
    harness.branch("Turn 2")
    harness.add()
    expect(harness.currentLabel()).toBe("Turn 4A")

    harness.select("Turn 2")
    harness.add()
    expect(harness.currentLabel()).toBe("Turn 5")
    expect(harness.live.p1[0]?.currentHp).toBe(40)
  })
})

describe("useTurns: removing turns", () => {
  test("removing a turn removes everything after it, branches included, and enters its parent", () => {
    const harness = buildLadder()
    harness.branch("Turn 3")
    harness.select("Turn 4A")

    harness.run(() => harness.hook().removeTurn(harness.turn("Turn 3").id))

    expect(harness.labels()).toEqual(["Turn 1", "Turn 2"])
    expect(harness.currentLabel()).toBe("Turn 2")
    expect(harness.live.p1[0]?.currentHp).toBe(80)
  })

  test("removing a turn elsewhere keeps the selected turn and its unsaved edits", () => {
    const harness = buildLadder()
    harness.branch("Turn 2")
    harness.editLead({ currentHp: 7 })

    harness.run(() => harness.hook().removeTurn(harness.turn("Turn 4").id))

    expect(harness.labels()).toEqual(["Turn 1", "Turn 2", "Turn 3", "Turn 3A"])
    expect(harness.currentLabel()).toBe("Turn 3A")
    expect(harness.lead("Turn 3A")?.currentHp).toBe(7)
  })

  test("Turn 1 can't be removed", () => {
    const harness = buildLadder()
    harness.run(() => harness.hook().removeTurn(harness.turn("Turn 1").id))
    expect(harness.labels()).toHaveLength(4)
  })
})

describe("useTurns: reset, capture and restore", () => {
  test("resetTurns collapses the tree back to a single Turn 1", () => {
    const harness = buildLadder()
    harness.branch("Turn 2")
    harness.run(() => harness.hook().resetTurns())

    expect(harness.labels()).toEqual(["Turn 1"])
    expect(harness.currentLabel()).toBe("Turn 1")
  })

  test("captureTimeline includes edits made to the current turn since entering it", () => {
    const harness = pikachuHarness()
    harness.add()
    harness.editLead({ currentHp: 30 })

    const captured = harness.hook().captureTimeline()
    expect(captured.map((turn) => turn.player1Bench[0]?.currentHp)).toEqual([100, 30])
    expect(captured[1].player1Hp).toBe(30)
    captured[0].player1Bench[0]!.currentHp = 1
    expect(harness.hook().captureTimeline()[0].player1Bench[0]?.currentHp).toBe(100)
  })

  test("restoreTimeline brings back the whole tree and lands on Turn 1 with its benches", () => {
    const source = pikachuHarness()
    source.add()
    source.editLead({ currentHp: 40 })
    source.branch("Turn 1")
    source.editLead({ currentHp: 20 })
    const saved = source.hook().captureTimeline()

    const target = setup([mon("Eevee", 55)], [mon("Onix", 55)])
    target.add()
    target.add()
    target.run(() => target.hook().restoreTimeline(saved))

    expect(target.labels()).toEqual(["Turn 1", "Turn 2", "Turn 2A"])
    expect(target.currentLabel()).toBe("Turn 1")
    expect(target.live.p1[0]?.name).toBe("Pikachu")
    expect(target.live.p1[0]?.currentHp).toBe(100)

    target.select("Turn 2A")
    expect(target.live.p1[0]?.currentHp).toBe(20)
  })

  test("restoreTimeline with an empty list falls back to a fresh Turn 1", () => {
    const harness = setup([mon("Pikachu", 100)], [])
    harness.add()
    harness.run(() => harness.hook().restoreTimeline([]))

    expect(harness.labels()).toEqual(["Turn 1"])
  })
})

describe("useTurns: connecting branches", () => {
  test("eligible targets exclude the source branch and its descendants", () => {
    const harness = pikachuHarness()
    harness.add()
    harness.branch("Turn 1")
    harness.branch("Turn 2A")

    const targets = eligibleMergeTargets(harness.hook().turns, harness.turn("Turn 2A").id)
    expect(targets).toEqual([MAIN_BRANCH_ID])
  })

  test("connecting a branch continues the target row with a merge edge and the target's state", () => {
    const harness = buildLadder()
    harness.branch("Turn 2")
    harness.run(() => harness.hook().connectBranch(harness.turn("Turn 3A").id, MAIN_BRANCH_ID))

    expect(harness.currentLabel()).toBe("Turn 5")
    const merged = harness.turn("Turn 5")
    expect(merged.branchId).toBe(MAIN_BRANCH_ID)
    expect(merged.parentId).toBe(harness.turn("Turn 4").id)
    expect(merged.mergeFromId).toBe(harness.turn("Turn 3A").id)
    // Target (Turn 4, HP 40) wins over the source branch (Turn 3A, HP 80).
    expect(harness.lead("Turn 5")?.currentHp).toBe(40)
  })

  test("an already-merged line can be merged into again", () => {
    const harness = pikachuHarness()
    harness.add()
    harness.branch("Turn 1")
    harness.branch("Turn 1")
    harness.run(() => harness.hook().connectBranch(harness.turn("Turn 2A").id, MAIN_BRANCH_ID))
    harness.run(() => harness.hook().connectBranch(harness.turn("Turn 2B").id, MAIN_BRANCH_ID))

    expect(harness.labels()).toContain("Turn 4")
    expect(harness.turn("Turn 4").parentId).toBe(harness.turn("Turn 3").id)
    expect(harness.turn("Turn 4").mergeFromId).toBe(harness.turn("Turn 2B").id)
  })

  test("unmerge clears the merge edge and leaves both branches intact", () => {
    const harness = buildLadder()
    harness.branch("Turn 2")
    harness.run(() => harness.hook().connectBranch(harness.turn("Turn 3A").id, MAIN_BRANCH_ID))
    expect(harness.turn("Turn 5").mergeFromId).toBeDefined()

    harness.run(() => harness.hook().unmergeTurn(harness.turn("Turn 5").id))

    expect(harness.turn("Turn 5").mergeFromId).toBeUndefined()
    expect(harness.labels()).toEqual(["Turn 1", "Turn 2", "Turn 3", "Turn 4", "Turn 3A", "Turn 5"])
  })

  test("removing the source tail clears the merge edge but keeps the continuation", () => {
    const harness = buildLadder()
    harness.branch("Turn 2")
    harness.run(() => harness.hook().connectBranch(harness.turn("Turn 3A").id, MAIN_BRANCH_ID))
    harness.select("Turn 1")

    harness.run(() => harness.hook().removeTurn(harness.turn("Turn 3A").id))

    expect(harness.labels()).toEqual(["Turn 1", "Turn 2", "Turn 3", "Turn 4", "Turn 5"])
    expect(harness.turn("Turn 5").mergeFromId).toBeUndefined()
  })
})
