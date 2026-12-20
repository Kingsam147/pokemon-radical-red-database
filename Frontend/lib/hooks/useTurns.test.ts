// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react"
import { describe, expect, test } from "vitest"
import type { Pokemon } from "@/lib/utils/types"
import { useTurns } from "@/lib/hooks/useTurns"

type Bench = (Pokemon | null)[]

const mon = (name: string, currentHp: number, defBoost = 0): Pokemon =>
  ({ name, ID: 1, currentHp, maxHp: 100, statBoosts: { Def: defBoost } } as unknown as Pokemon)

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
  return { view, live, sync }
}

describe("useTurns", () => {
  test("restores a turn's saved bench state when switching back to it", () => {
    const harness = setup([mon("Pikachu", 100)], [mon("Gengar", 100)])

    act(() => harness.view.result.current.addTurn())
    harness.sync()
    expect(harness.view.result.current.currentTurn).toBe(2)

    harness.live.p1 = [mon("Pikachu", 50, -1)]
    harness.sync()

    act(() => harness.view.result.current.selectTurn(1))
    harness.sync()
    expect(harness.live.p1[0]?.currentHp).toBe(100)
    expect(harness.live.p1[0]?.statBoosts?.Def).toBe(0)

    act(() => harness.view.result.current.selectTurn(2))
    harness.sync()
    expect(harness.live.p1[0]?.currentHp).toBe(50)
    expect(harness.live.p1[0]?.statBoosts?.Def).toBe(-1)
  })

  test("addTurn carries the current bench forward and auto-selects the new turn", () => {
    const harness = setup([mon("Pikachu", 70)], [mon("Gengar", 80)])
    const benchBefore = harness.live.p1

    act(() => harness.view.result.current.addTurn())
    harness.sync()

    expect(harness.view.result.current.turns).toHaveLength(2)
    expect(harness.view.result.current.currentTurn).toBe(2)
    // Carry-forward: the live bench is left exactly as it was, not reset or restored.
    expect(harness.live.p1).toBe(benchBefore)
    expect(harness.live.p1[0]?.currentHp).toBe(70)
  })

  test("propagation is forward-only and restored benches are detached clones", () => {
    const harness = setup([mon("Pikachu", 100)], [mon("Gengar", 100)])

    act(() => harness.view.result.current.addTurn())
    harness.sync()
    harness.live.p1 = [mon("Pikachu", 50)]
    harness.sync()

    act(() => harness.view.result.current.selectTurn(1))
    harness.sync()
    // Editing turn 2 must not reach backward into turn 1.
    expect(hpOnTurn(harness, 1)).toBe(100)
    expect(hpOnTurn(harness, 2)).toBe(50)
    expect(harness.live.p1[0]?.currentHp).toBe(100)

    // The restored live bench is a structuredClone, so mutating it in place does not
    // corrupt turn 1's stored snapshot.
    harness.live.p1[0]!.currentHp = 999
    expect(hpOnTurn(harness, 1)).toBe(100)
  })

  // Builds a four-turn timeline with Pikachu at 100/80/60/40%, left positioned on Turn 1.
  const buildLadder = () => {
    const harness = setup([mon("Pikachu", 100)], [mon("Gengar", 100)])
    for (const hp of [80, 60, 40]) {
      act(() => harness.view.result.current.addTurn())
      harness.sync()
      harness.live.p1 = [mon("Pikachu", hp)]
      harness.sync()
    }
    act(() => harness.view.result.current.selectTurn(1))
    harness.sync()
    return harness
  }

  const hpOnTurn = (harness: ReturnType<typeof setup>, turnNumber: number) =>
    harness.view.result.current.turns.find((turn) => turn.turnNumber === turnNumber)?.player1Bench[0]?.currentHp

  test("editing an earlier turn resets every later turn to match it", () => {
    const harness = buildLadder()
    expect([hpOnTurn(harness, 1), hpOnTurn(harness, 2), hpOnTurn(harness, 3), hpOnTurn(harness, 4)])
      .toEqual([100, 80, 60, 40])

    act(() => harness.view.result.current.selectTurn(2))
    harness.sync()
    harness.live.p1 = [mon("Pikachu", 50)]
    harness.sync()

    act(() => harness.view.result.current.selectTurn(4))
    harness.sync()
    expect(harness.live.p1[0]?.currentHp).toBe(50)
    expect(hpOnTurn(harness, 3)).toBe(50)
    expect(hpOnTurn(harness, 4)).toBe(50)
    // Turns before the edit are untouched.
    expect(hpOnTurn(harness, 1)).toBe(100)
  })

  test("visiting an earlier turn without editing leaves later turns untouched", () => {
    const harness = buildLadder()

    act(() => harness.view.result.current.selectTurn(2))
    harness.sync()
    act(() => harness.view.result.current.selectTurn(4))
    harness.sync()

    expect(harness.live.p1[0]?.currentHp).toBe(40)
    expect(hpOnTurn(harness, 3)).toBe(60)
    expect(hpOnTurn(harness, 4)).toBe(40)
  })

  test("resetTurns collapses the timeline back to a single Turn 1", () => {
    const harness = buildLadder()
    expect(harness.view.result.current.turns).toHaveLength(4)

    act(() => harness.view.result.current.selectTurn(3))
    harness.sync()
    act(() => harness.view.result.current.resetTurns())
    harness.sync()

    expect(harness.view.result.current.turns).toHaveLength(1)
    expect(harness.view.result.current.turns[0].turnNumber).toBe(1)
    expect(harness.view.result.current.currentTurn).toBe(1)
  })
})
