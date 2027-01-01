import { useState } from "react"
import { Pokemon, TurnData } from "@/lib/utils/types.ts"
import { computeFinalStats } from "@/lib/battle/levelCap"

type Bench = (Pokemon | null)[]
type Snapshot = Pick<TurnData, "player1Hp" | "player2Hp" | "player1Bench" | "player2Bench">
type BenchSide = "player1Bench" | "player2Bench"

export const MAIN_BRANCH_ID = "main"
const ROOT_TURN_ID = "turn-1"

// Battle state moves forward through time: a change on one turn reaches that turn's later
// turns (branches included) but never earlier ones.
const BATTLE_FIELDS = ["currentHp", "status", "statBoosts", "itemConsumed"] as const
// Everything else is the Pokemon's build (nature, EVs, ability, moves, ...), which is the
// same Pokemon on every turn, so a build edit rewrites it across the whole tree.
// allMoves is rebuilt asynchronously by useLiveMoveAvailability after a restore, and
// finalStats bakes in the stat stages, so neither is a user edit to compare.
const DERIVED_FIELDS = new Set(["allMoves", "finalStats"])
const BATTLE_FIELD_SET = new Set<string>(BATTLE_FIELDS)

const cloneBench = (bench: Bench): Bench => structuredClone(bench)

const cloneSnapshot = (snapshot: Snapshot): Snapshot => ({
  player1Hp: snapshot.player1Hp,
  player2Hp: snapshot.player2Hp,
  player1Bench: cloneBench(snapshot.player1Bench),
  player2Bench: cloneBench(snapshot.player2Bench),
})

const pokemonKey = (pokemon: Pokemon): string => pokemon.boxKey ?? pokemon.name

const battleFingerprint = (pokemon: Pokemon): string =>
  JSON.stringify(BATTLE_FIELDS.map((field) => pokemon[field] ?? null))

const buildFingerprint = (pokemon: Pokemon): string =>
  JSON.stringify(
    Object.entries(pokemon)
      .filter((entry) => !BATTLE_FIELD_SET.has(entry[0]) && !DERIVED_FIELDS.has(entry[0]))
      .sort((left, right) => left[0].localeCompare(right[0])),
  )

const battleStateOf = (pokemon: Pokemon): Pick<Pokemon, (typeof BATTLE_FIELDS)[number]> => ({
  currentHp: pokemon.currentHp,
  status: structuredClone(pokemon.status),
  statBoosts: structuredClone(pokemon.statBoosts),
  itemConsumed: pokemon.itemConsumed,
})

const leadHp = (bench: Bench): number => bench[0]?.currentHp ?? 0

const createInitialTurn = (): TurnData => ({
  id: ROOT_TURN_ID,
  parentId: null,
  branchId: MAIN_BRANCH_ID,
  turnNumber: 1,
  action: "Battle Start",
  player1Hp: 0,
  player2Hp: 0,
  player1Bench: [],
  player2Bench: [],
})

const newTurnId = (): string => `turn-${crypto.randomUUID()}`

export const turnLabel = (turn: TurnData): string =>
  turn.branchId === MAIN_BRANCH_ID ? `Turn ${turn.turnNumber}` : `Turn ${turn.turnNumber}${turn.branchId}`

// Every turn reachable from turnId by following children, not including turnId itself.
export const laterTurnIds = (turns: TurnData[], turnId: string): Set<string> => {
  const found = new Set<string>()
  const pending = [turnId]
  while (pending.length > 0) {
    const parentId = pending.pop()
    for (const turn of turns) {
      if (turn.parentId === parentId && !found.has(turn.id)) {
        found.add(turn.id)
        pending.push(turn.id)
      }
    }
  }
  return found
}

// The last turn of a branch's row. A branch is a linear chain, so its turnNumbers are
// distinct and increasing -- the tail is simply the highest-numbered turn on that branch.
export const branchTailOf = (turns: TurnData[], branchId: string): TurnData | undefined => {
  let tail: TurnData | undefined
  for (const turn of turns) {
    if (turn.branchId !== branchId) continue
    if (!tail || turn.turnNumber > tail.turnNumber) tail = turn
  }
  return tail
}

const branchFirstOf = (turns: TurnData[], branchId: string): TurnData | undefined => {
  let first: TurnData | undefined
  for (const turn of turns) {
    if (turn.branchId !== branchId) continue
    if (!first || turn.turnNumber < first.turnNumber) first = turn
  }
  return first
}

// Branch ids a turn may connect into: every branch except the source's own branch and any
// branch that descends from it (which would merge a line into its own future). Returned in
// first-appearance order, so the main branch comes first.
export const eligibleMergeTargets = (turns: TurnData[], sourceTurnId: string): string[] => {
  const source = turns.find((turn) => turn.id === sourceTurnId)
  if (!source) return []
  const excluded = new Set<string>([source.branchId])
  const first = branchFirstOf(turns, source.branchId)
  if (first) {
    const descendants = laterTurnIds(turns, first.id)
    for (const turn of turns) if (descendants.has(turn.id)) excluded.add(turn.branchId)
  }
  const ordered: string[] = []
  const seen = new Set<string>()
  for (const turn of turns) {
    if (seen.has(turn.branchId)) continue
    seen.add(turn.branchId)
    if (!excluded.has(turn.branchId)) ordered.push(turn.branchId)
  }
  return ordered
}

const columnLetters = (index: number): string => {
  let remaining = index + 1
  let letters = ""
  while (remaining > 0) {
    const digit = (remaining - 1) % 26
    letters = String.fromCharCode(65 + digit) + letters
    remaining = Math.floor((remaining - 1) / 26)
  }
  return letters
}

// Branch labels alternate between letters and numbers with each level of nesting, so a
// branch's label always shows where it came from: A, then A1, then A1a, then A1a1.
const nextBranchId = (turns: TurnData[], parent: TurnData): string => {
  const base = parent.branchId === MAIN_BRANCH_ID ? "" : parent.branchId
  const used = new Set(turns.map((turn) => turn.branchId))
  const endsWithLetter = /[A-Za-z]$/.test(base)
  for (let index = 0; ; index++) {
    let segment = String(index + 1)
    if (!endsWithLetter) segment = base === "" ? columnLetters(index) : columnLetters(index).toLowerCase()
    if (!used.has(base + segment)) return base + segment
  }
}

// A build edit takes the edited Pokemon's build but keeps this turn's own battle state
// (or the edited turn's, when the battle state also moves forward onto this turn).
// finalStats is recomputed because it bakes in both, and HP is capped in case the new
// build lowered the maximum.
const mergePokemon = (target: Pokemon, edited: Pokemon, takeBuild: boolean, takeBattle: boolean): Pokemon => {
  const base = takeBuild ? { ...structuredClone(edited), ...battleStateOf(target) } : { ...target }
  const merged: Pokemon = takeBattle ? { ...base, ...battleStateOf(edited) } : base
  merged.currentHp = Math.min(merged.currentHp, merged.maxHp)
  merged.finalStats = computeFinalStats(merged, merged.level)
  return merged
}

type Change = { edited: Pokemon; buildChanged: boolean; battleChanged: boolean }

const changesOn = (enteredBench: Bench, liveBench: Bench): Map<string, Change> => {
  const entered = new Map<string, Pokemon>()
  for (const pokemon of enteredBench) if (pokemon) entered.set(pokemonKey(pokemon), pokemon)
  const changes = new Map<string, Change>()
  for (const pokemon of liveBench) {
    if (!pokemon) continue
    const before = entered.get(pokemonKey(pokemon))
    if (!before) continue
    const buildChanged = buildFingerprint(before) !== buildFingerprint(pokemon)
    const battleChanged = battleFingerprint(before) !== battleFingerprint(pokemon)
    if (buildChanged || battleChanged) changes.set(pokemonKey(pokemon), { edited: pokemon, buildChanged, battleChanged })
  }
  return changes
}

const applyChanges = (bench: Bench, changes: Map<string, Change>, isLater: boolean): Bench =>
  bench.map((pokemon) => {
    if (!pokemon) return pokemon
    const change = changes.get(pokemonKey(pokemon))
    if (!change) return pokemon
    const takeBattle = change.battleChanged && isLater
    if (!change.buildChanged && !takeBattle) return pokemon
    return mergePokemon(pokemon, change.edited, change.buildChanged, takeBattle)
  })

// Each turn holds a freeze-frame of both benches, and the turns form a tree: Turn 1 is
// the root, each turn follows its parent, and a branch is a row of turns that splits off
// from an earlier turn. Leaving a turn saves the live bench into it and spreads what
// changed (see BATTLE_FIELDS). Entering a turn restores its snapshot into the live bench.
export function useTurns(
  player1Bench: Bench,
  player2Bench: Bench,
  setPlayer1Bench: (bench: Bench) => void,
  setPlayer2Bench: (bench: Bench) => void,
) {
  const [turns, setTurns] = useState<TurnData[]>([createInitialTurn()])
  const [currentTurnId, setCurrentTurnId] = useState(ROOT_TURN_ID)

  // These handlers are redefined every render and never memoized, so they always close
  // over the latest benches -- no ref is needed to avoid stale snapshots.
  const liveSnapshot = (): Snapshot => ({
    player1Hp: leadHp(player1Bench),
    player2Hp: leadHp(player2Bench),
    player1Bench,
    player2Bench,
  })

  const commitCurrent = (turnList: TurnData[]): TurnData[] => {
    const live = liveSnapshot()
    const entered = turnList.find((turn) => turn.id === currentTurnId)
    const sides: BenchSide[] = ["player1Bench", "player2Bench"]
    const changes = new Map<BenchSide, Map<string, Change>>()
    for (const side of sides) changes.set(side, entered ? changesOn(entered[side], live[side]) : new Map())
    const later = laterTurnIds(turnList, currentTurnId)

    return turnList.map((turn) => {
      if (turn.id === currentTurnId) return { ...turn, ...cloneSnapshot(live) }
      const isLater = later.has(turn.id)
      const player1 = applyChanges(turn.player1Bench, changes.get("player1Bench")!, isLater)
      const player2 = applyChanges(turn.player2Bench, changes.get("player2Bench")!, isLater)
      if (player1 === turn.player1Bench && player2 === turn.player2Bench) return turn
      return { ...turn, player1Bench: player1, player2Bench: player2, player1Hp: leadHp(player1), player2Hp: leadHp(player2) }
    })
  }

  const enterTurn = (target: TurnData) => {
    setPlayer1Bench(cloneBench(target.player1Bench))
    setPlayer2Bench(cloneBench(target.player2Bench))
    setCurrentTurnId(target.id)
  }

  const selectTurn = (turnId: string) => {
    if (turnId === currentTurnId) return
    const committed = commitCurrent(turns)
    setTurns(committed)
    const target = committed.find((turn) => turn.id === turnId)
    if (target) enterTurn(target)
  }

  // A new turn starts as a copy of its parent; callers have already put the parent's
  // bench on screen, so the live bench needs no change here.
  const appendTurn = (committed: TurnData[], parent: TurnData, branchId: string) => {
    const turnNumber = parent.turnNumber + 1
    const newTurn: TurnData = {
      id: newTurnId(),
      parentId: parent.id,
      branchId,
      turnNumber,
      action: `Turn ${turnNumber}`,
      ...cloneSnapshot(parent),
    }
    setTurns([...committed, newTurn])
    setCurrentTurnId(newTurn.id)
  }

  // Adds a turn to the end of the selected turn's own row. When the selected turn isn't
  // the last in its row, the live bench is moved to that last turn first.
  const addTurn = () => {
    const committed = commitCurrent(turns)
    let last = committed.find((turn) => turn.id === currentTurnId)
    while (last) {
      const parent: TurnData = last
      const next = committed.find((turn) => turn.parentId === parent.id && turn.branchId === parent.branchId)
      if (!next) break
      last = next
    }
    if (!last) return
    if (last.id !== currentTurnId) {
      setPlayer1Bench(cloneBench(last.player1Bench))
      setPlayer2Bench(cloneBench(last.player2Bench))
    }
    appendTurn(committed, last, last.branchId)
  }

  // Starts a new row that splits off from turnId, beginning with a copy of that turn.
  const branchTurn = (turnId: string) => {
    const committed = commitCurrent(turns)
    const parent = committed.find((turn) => turn.id === turnId)
    if (!parent) return
    if (parent.id !== currentTurnId) {
      setPlayer1Bench(cloneBench(parent.player1Bench))
      setPlayer2Bench(cloneBench(parent.player2Bench))
    }
    appendTurn(committed, parent, nextBranchId(committed, parent))
  }

  // Merges the branch containing sourceTurnId into targetBranchId. A new turn continues the
  // target row (target tail as parent, target battle state) and records the source branch's
  // tail as mergeFromId so the two rows are joined going forward.
  const connectBranch = (sourceTurnId: string, targetBranchId: string) => {
    const committed = commitCurrent(turns)
    const source = committed.find((turn) => turn.id === sourceTurnId)
    if (!source) return
    if (!eligibleMergeTargets(committed, sourceTurnId).includes(targetBranchId)) return
    const sourceTail = branchTailOf(committed, source.branchId)
    const targetTail = branchTailOf(committed, targetBranchId)
    if (!sourceTail || !targetTail) return

    const turnNumber = Math.max(sourceTail.turnNumber, targetTail.turnNumber) + 1
    const merged: TurnData = {
      id: newTurnId(),
      parentId: targetTail.id,
      branchId: targetBranchId,
      turnNumber,
      action: `Turn ${turnNumber}`,
      mergeFromId: sourceTail.id,
      ...cloneSnapshot(targetTail),
    }
    setPlayer1Bench(cloneBench(targetTail.player1Bench))
    setPlayer2Bench(cloneBench(targetTail.player2Bench))
    setTurns([...committed, merged])
    setCurrentTurnId(merged.id)
  }

  // Removes a turn and everything after it, branches included. Turn 1 is the root of the
  // whole tree and can't be removed. If the selected turn goes, its parent is entered. Any
  // surviving merge edge that pointed at a removed turn is cleared so none dangles.
  const removeTurn = (turnId: string) => {
    const doomed = turns.find((turn) => turn.id === turnId)
    if (!doomed || doomed.parentId === null) return
    const removed = laterTurnIds(turns, turnId)
    removed.add(turnId)
    const committed = commitCurrent(turns)
    const remaining = committed
      .filter((turn) => !removed.has(turn.id))
      .map((turn) => {
        if (turn.mergeFromId && removed.has(turn.mergeFromId)) {
          const cleared = { ...turn }
          delete cleared.mergeFromId
          return cleared
        }
        return turn
      })
    setTurns(remaining)
    if (removed.has(currentTurnId)) {
      const parent = remaining.find((turn) => turn.id === doomed.parentId)
      if (parent) enterTurn(parent)
    }
  }

  // Splits a merged line apart again by dropping its incoming merge edge. The continuation
  // stays as the target row's own turns; the source branch reverts to ending at its tail.
  const unmergeTurn = (turnId: string) => {
    const committed = commitCurrent(turns)
    const target = committed.find((turn) => turn.id === turnId)
    if (!target || !target.mergeFromId) return
    setTurns(
      committed.map((turn) => {
        if (turn.id !== turnId) return turn
        const cleared = { ...turn }
        delete cleared.mergeFromId
        return cleared
      }),
    )
  }

  // Healing resets the battle, so the tree collapses back to a single Turn 1. The live
  // (healed) bench stays as-is and becomes Turn 1's snapshot on the next tab-leave.
  const resetTurns = () => {
    setTurns([createInitialTurn()])
    setCurrentTurnId(ROOT_TURN_ID)
  }

  // The whole tree as it stands right now, with the live bench folded into the current turn.
  const captureTimeline = (): TurnData[] =>
    commitCurrent(turns).map((turn) => ({ ...turn, ...cloneSnapshot(turn) }))

  // Loads a saved tree and lands on Turn 1. The previous tree is discarded without
  // committing, since the live bench belongs to whatever was on screen before the load.
  const restoreTimeline = (savedTurns: TurnData[]) => {
    if (savedTurns.length === 0) {
      resetTurns()
      return
    }
    const restored = savedTurns.map((turn) => ({ ...turn, ...cloneSnapshot(turn) }))
    setTurns(restored)
    const root = restored.find((turn) => turn.parentId === null) ?? restored[0]
    enterTurn(root)
  }

  return {
    turns,
    currentTurnId,
    selectTurn,
    addTurn,
    branchTurn,
    connectBranch,
    removeTurn,
    unmergeTurn,
    resetTurns,
    captureTimeline,
    restoreTimeline,
  }
}
