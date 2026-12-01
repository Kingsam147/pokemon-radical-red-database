import { describe, expect, test } from "vitest"
import type { PokemonMove, PokemonMoves } from "@/lib/utils/types"
import { buildMoveSelectorOptions } from "./moveSelectorOptions"

const move = (name: string): PokemonMove => ({ name })

// Mirrors the seeded moves collection, which carries its own "None" entry.
const allMoveOptions: PokemonMoves = {
  thunderbolt: move("Thunderbolt"),
  none: move("None"),
  aquajet: move("Aqua Jet"),
  earthquake: move("Earthquake"),
}

const ownMoves = [move("Volt Switch"), move("None"), move("Thunderbolt")]

const names = (moves: PokemonMove[]) => moves.map((m) => m.name)

describe("buildMoveSelectorOptions", () => {
  test("the full move list leaves out the data's own None entry so the dropdown has a single None option", () => {
    expect(names(buildMoveSelectorOptions(false, 1, ownMoves, allMoveOptions))).not.toContain("None")
  })

  test("player 1 in Restricted Mode gets only its own moves, also without None", () => {
    expect(names(buildMoveSelectorOptions(true, 1, ownMoves, allMoveOptions))).toEqual(["Volt Switch", "Thunderbolt"])
  })

  test("player 1 with Restricted Mode off can pick any move in the game, sorted by name", () => {
    expect(names(buildMoveSelectorOptions(false, 1, ownMoves, allMoveOptions))).toEqual(["Aqua Jet", "Earthquake", "Thunderbolt"])
  })

  test("player 2 is never restricted, even with Restricted Mode on", () => {
    expect(names(buildMoveSelectorOptions(true, 2, ownMoves, allMoveOptions))).toEqual(["Aqua Jet", "Earthquake", "Thunderbolt"])
  })
})
