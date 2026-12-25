import { DamageResult, PokemonMove } from "@/lib/utils/types"

export type SinglesMarker = "green" | "yellow" | "orange" | "red"
export type DoublesMarker = "green" | "yellow"

export interface DoublesMoveMarker {
  spread: boolean
  // Index 0 is the opposing Pokemon in active slot 1, index 1 the one in active slot 2.
  marks: [DoublesMarker | null, DoublesMarker | null]
}

type MoveResult = DamageResult | null | undefined

const SPREAD_TARGETS = new Set(["allAdjacent", "allAdjacentFoes"])

export const isSpreadMove = (move: PokemonMove): boolean => SPREAD_TARGETS.has(String(move.target ?? ""))

const isDamagingMove = (move: PokemonMove | undefined): move is PokemonMove =>
  !!move && !!move.name && move.name !== "None" && move.category !== "Status"

const averageOf = (move: PokemonMove | undefined, result: MoveResult): number =>
  isDamagingMove(move) ? result?.averageDamage ?? 0 : 0

const knocksOut = (move: PokemonMove | undefined, result: MoveResult): boolean =>
  averageOf(move, result) > 0 && result?.averageKO?.n === 1

// The moves that KO, or failing that the strongest move(s), judged on the average roll.
// Returns the moveset indexes to mark and whether they KO.
const markedMoves = (moves: PokemonMove[], results: MoveResult[]): { indexes: number[], knockOut: boolean } => {
  const knockOutIndexes = moves.map((move, index) => index).filter(index => knocksOut(moves[index], results[index]))
  if (knockOutIndexes.length > 0) return { indexes: knockOutIndexes, knockOut: true }

  const strongest = Math.max(0, ...moves.map((move, index) => averageOf(move, results[index])))
  if (strongest === 0) return { indexes: [], knockOut: false }
  const strongestIndexes = moves.map((move, index) => index).filter(index => averageOf(moves[index], results[index]) === strongest)
  return { indexes: strongestIndexes, knockOut: false }
}

const hitsColor = (hits: number): SinglesMarker => {
  if (hits === 1) return "green"
  if (hits === 2) return "yellow"
  if (hits === 3) return "orange"
  return "red"
}

// Singles: every move that 1-shots is green. With no KO, the strongest move (every one
// of them on a tie) is colored by the hits it needs; 4 or more is red. n = 0 with
// damage means more than 9 hits, which is red too.
export const singlesMoveMarkers = (moves: PokemonMove[], results: MoveResult[]): (SinglesMarker | null)[] => {
  const marked = markedMoves(moves, results)
  return moves.map((move, index) => {
    if (!marked.indexes.includes(index)) return null
    const hits = results[index]?.averageKO?.n ?? 0
    return hitsColor(hits === 0 ? Infinity : hits)
  })
}

// Doubles, per opposing active: moves that KO it are green; with no KO on that target,
// the strongest move(s) against it are yellow. resultsByTarget[0] holds this Pokemon's
// results against the opposing active in slot 1, resultsByTarget[1] against slot 2.
export const doublesMoveMarkers = (
  moves: PokemonMove[],
  resultsByTarget: [MoveResult[], MoveResult[]],
): (DoublesMoveMarker | null)[] => {
  const perTarget = resultsByTarget.map(results => markedMoves(moves, results))
  return moves.map((move, index) => {
    const marks = perTarget.map(marked => {
      if (!marked.indexes.includes(index)) return null
      return marked.knockOut ? "green" : "yellow"
    }) as [DoublesMarker | null, DoublesMarker | null]
    if (marks[0] === null && marks[1] === null) return null
    return { spread: isSpreadMove(move), marks }
  })
}
