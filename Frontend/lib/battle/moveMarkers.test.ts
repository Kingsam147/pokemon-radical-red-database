import { describe, expect, test } from "vitest"
import type { DamageResult, PokemonMove } from "@/lib/utils/types"
import { doublesMoveMarkers, singlesMoveMarkers } from "@/lib/battle/moveMarkers"

const attack = (name: string, target = "normal"): PokemonMove => ({ name, category: "Physical", type: "Normal", target })
const status = (name: string): PokemonMove => ({ name, category: "Status", type: "Normal", target: "self" })
const result = (averageDamage: number, hits: number): DamageResult =>
  ({ range: ["0%", "0%"], damage: [], description: "", averageDamage, averageKO: { n: hits, guaranteed: true, text: "" } })

describe("singlesMoveMarkers", () => {
  test("with no KO only the strongest move is marked, colored by the hits it needs", () => {
    const moves = [attack("Tackle"), attack("Earthquake"), attack("Rock Slide")]
    expect(singlesMoveMarkers(moves, [result(40, 3), result(90, 2), result(60, 2)])).toEqual([null, "yellow", null])
  })

  test("every move that 1-shots is green and the strongest non-KO move gets nothing", () => {
    const moves = [attack("Close Combat"), attack("Earthquake"), attack("Tackle")]
    expect(singlesMoveMarkers(moves, [result(150, 1), result(120, 1), result(110, 2)])).toEqual(["green", "green", null])
  })

  test("a tie for strongest marks both moves", () => {
    const moves = [attack("Earthquake"), attack("Stone Edge")]
    expect(singlesMoveMarkers(moves, [result(70, 3), result(70, 3)])).toEqual(["orange", "orange"])
  })

  test("four hits, five hits and more than nine hits are all red", () => {
    expect(singlesMoveMarkers([attack("Tackle")], [result(30, 4)])).toEqual(["red"])
    expect(singlesMoveMarkers([attack("Tackle")], [result(20, 5)])).toEqual(["red"])
    expect(singlesMoveMarkers([attack("Tackle")], [result(1, 0)])).toEqual(["red"])
  })

  test("status moves, empty slots, immune hits and missing results are never marked", () => {
    const moves = [status("Swords Dance"), { name: "None" }, attack("Earthquake"), attack("Tackle")]
    expect(singlesMoveMarkers(moves, [result(0, 0), undefined, result(0, 0), null])).toEqual([null, null, null, null])
  })
})

describe("doublesMoveMarkers", () => {
  test("a single-target move is judged separately against each opposing active", () => {
    const moves = [attack("Close Combat"), attack("Shadow Ball")]
    const vsFirst = [result(200, 1), result(80, 2)]
    const vsSecond = [result(60, 3), result(90, 2)]
    expect(doublesMoveMarkers(moves, [vsFirst, vsSecond])).toEqual([
      { spread: false, marks: ["green", null] },
      { spread: false, marks: [null, "yellow"] },
    ])
  })

  test("a spread move gets one split marker with a half per target", () => {
    const moves = [attack("Rock Slide", "allAdjacentFoes"), attack("Earthquake", "allAdjacent")]
    const vsFirst = [result(120, 1), result(80, 2)]
    const vsSecond = [result(70, 2), result(95, 2)]
    expect(doublesMoveMarkers(moves, [vsFirst, vsSecond])).toEqual([
      { spread: true, marks: ["green", null] },
      { spread: true, marks: [null, "yellow"] },
    ])
  })

  test("a move with no mark on either target shows nothing, and an empty target marks nothing", () => {
    const moves = [attack("Tackle"), attack("Earthquake")]
    expect(doublesMoveMarkers(moves, [[result(20, 5), result(90, 2)], [undefined, undefined]])).toEqual([
      null,
      { spread: false, marks: ["yellow", null] },
    ])
  })

  test("a tie for strongest on a target marks every tied move yellow", () => {
    const moves = [attack("Tackle"), attack("Scratch")]
    expect(doublesMoveMarkers(moves, [[result(50, 3), result(50, 3)], [result(10, 9), result(20, 5)]])).toEqual([
      { spread: false, marks: ["yellow", null] },
      { spread: false, marks: ["yellow", "yellow"] },
    ])
  })
})
