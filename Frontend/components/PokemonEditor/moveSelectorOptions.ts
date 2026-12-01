import type { PokemonMove, PokemonMoves } from "@/lib/utils/types"

// The move data ships its own "None" entry, and the editor already renders a fixed
// "None" option, so it is dropped here. Two dropdown items sharing the value "None"
// made the trigger read "NoneNone" and stopped selections on that slot from applying.
const isRealMove = (move: PokemonMove) => move.name !== "None"

// Restricted Mode only ever applies to player 1. On (and player 1): this Pokemon's
// own precomputed pool (yellow-highlighted where fromPreEvolution). Off, or player 2:
// every move in the game, ignoring the Pokemon's own pool entirely.
export function buildMoveSelectorOptions(
  restrictedMode: boolean,
  player: 1 | 2,
  ownMoves: PokemonMove[],
  allMoveOptions: PokemonMoves,
): PokemonMove[] {
  if (restrictedMode && player === 1) return ownMoves.filter(isRealMove)
  return Object.values(allMoveOptions)
    .filter(isRealMove)
    .sort((a, b) => a.name.localeCompare(b.name))
}
