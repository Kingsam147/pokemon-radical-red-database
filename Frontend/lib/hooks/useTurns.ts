import { useState } from "react"
import { Pokemon, TurnData } from "@/lib/utils/types.ts"

type Bench = (Pokemon | null)[]
type Snapshot = Pick<TurnData, "player1Hp" | "player2Hp" | "player1Bench" | "player2Bench">

// Pokemon on the bench are plain data (no functions), so structuredClone gives a
// fully detached copy. Cloning on both save and restore keeps a stored turn from
// ever sharing references with the live bench, so later edits can't mutate history.
const cloneBench = (bench: Bench): Bench => structuredClone(bench)

const cloneSnapshot = (snapshot: Snapshot): Snapshot => ({
  player1Hp: snapshot.player1Hp,
  player2Hp: snapshot.player2Hp,
  player1Bench: cloneBench(snapshot.player1Bench),
  player2Bench: cloneBench(snapshot.player2Bench),
})

// allMoves is the *available* move list, rehydrated asynchronously by
// useLiveMoveAvailability whenever the bench changes -- so restoring a turn can rewrite
// it with no user edit involved. Dropping it keeps the dirty check from firing a
// spurious forward-reset; every field a user can actually edit is still compared.
const fingerprint = (player1Bench: Bench, player2Bench: Bench): string =>
  JSON.stringify([player1Bench, player2Bench], (key, value) => (key === "allMoves" ? undefined : value))

const createInitialTurn = (): TurnData => ({
  turnNumber: 1,
  action: "Battle Start",
  player1Hp: 0,
  player2Hp: 0,
  player1Bench: [],
  player2Bench: [],
})

// Each turn tab holds a freeze-frame of both benches, and the tabs form a linear
// timeline. Leaving a turn saves the live bench into it; if the turn was changed since
// it was entered, every later turn is overwritten to match, so editing an earlier turn
// resets the ones after it. Entering a turn restores its snapshot into the live bench.
export function useTurns(
  player1Bench: Bench,
  player2Bench: Bench,
  setPlayer1Bench: (bench: Bench) => void,
  setPlayer2Bench: (bench: Bench) => void,
) {
  const [turns, setTurns] = useState<TurnData[]>([createInitialTurn()])
  const [currentTurn, setCurrentTurn] = useState(1)

  // selectTurn/addTurn are redefined every render and never memoized, so they always
  // close over the latest benches -- an event handler invoked after a render reads the
  // current state, so no ref is needed to avoid stale snapshots.
  const liveSnapshot = (): Snapshot => ({
    player1Hp: player1Bench[0]?.currentHp ?? 0,
    player2Hp: player2Bench[0]?.currentHp ?? 0,
    player1Bench,
    player2Bench,
  })

  // Saves the live bench into the current turn, and -- if the current turn differs from
  // the snapshot it held when entered -- propagates that live state forward onto every
  // later turn.
  const commitCurrent = (turnList: TurnData[]): TurnData[] => {
    const live = liveSnapshot()
    const entered = turnList.find((turn) => turn.turnNumber === currentTurn)
    const changed =
      !entered ||
      fingerprint(entered.player1Bench, entered.player2Bench) !== fingerprint(live.player1Bench, live.player2Bench)
    return turnList.map((turn) => {
      if (turn.turnNumber === currentTurn) return { ...turn, ...cloneSnapshot(live) }
      if (changed && turn.turnNumber > currentTurn) return { ...turn, ...cloneSnapshot(live) }
      return turn
    })
  }

  const selectTurn = (nextTurnNumber: number) => {
    if (nextTurnNumber === currentTurn) return
    const committed = commitCurrent(turns)
    setTurns(committed)
    const target = committed.find((turn) => turn.turnNumber === nextTurnNumber)
    if (target) {
      setPlayer1Bench(cloneBench(target.player1Bench))
      setPlayer2Bench(cloneBench(target.player2Bench))
    }
    setCurrentTurn(nextTurnNumber)
  }

  const addTurn = () => {
    const newTurnNumber = turns.length + 1
    const committed = commitCurrent(turns)
    setTurns([
      ...committed,
      { turnNumber: newTurnNumber, action: `Turn ${newTurnNumber}`, ...cloneSnapshot(liveSnapshot()) },
    ])
    // The new turn carries forward from the current state, so the live bench is left
    // untouched -- no setter calls here.
    setCurrentTurn(newTurnNumber)
  }

  // Healing resets the battle, so the timeline collapses back to a single Turn 1. The
  // live (healed) bench stays as-is and becomes Turn 1's snapshot on the next tab-leave,
  // matching how the initial Turn 1 is populated.
  const resetTurns = () => {
    setTurns([createInitialTurn()])
    setCurrentTurn(1)
  }

  // The whole timeline as it stands right now -- the live bench is folded into the current
  // turn first, so edits made since entering it are included.
  const captureTimeline = (): TurnData[] =>
    commitCurrent(turns).map((turn) => ({ ...turn, ...cloneSnapshot(turn) }))

  // Loads a saved timeline and lands on Turn 1. The previous timeline is discarded without
  // committing, since the live bench belongs to whatever was on screen before the load.
  const restoreTimeline = (savedTurns: TurnData[]) => {
    if (savedTurns.length === 0) {
      resetTurns()
      return
    }
    const restored = savedTurns.map((turn) => ({ ...turn, ...cloneSnapshot(turn) }))
    setTurns(restored)
    setCurrentTurn(1)
    setPlayer1Bench(cloneBench(restored[0].player1Bench))
    setPlayer2Bench(cloneBench(restored[0].player2Bench))
  }

  return { turns, currentTurn, selectTurn, addTurn, resetTurns, captureTimeline, restoreTimeline }
}
