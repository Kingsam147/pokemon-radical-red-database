# Connect Branches — Design

Date: 2027-01-01
Branch: `feature/connect-branches`
Component area: Frontend turn-history editor (`useTurns` + `TurnEditor`)

## Goal

Let a user merge two turn-history branches into a single continuing timeline. Right-click any
turn, choose **Connect to branch ▸** and pick a target branch; the right-clicked branch (the
source) is connected into the target, and new turns continue as one line on the target row. A
merged timeline can also be **unmerged** to split the two branches apart again.

This work also fixes a pre-existing connector-rendering bug in the turn editor.

## Background — current model

The turn history is a strict tree. Each `TurnData` has a single `parentId`, a `branchId`, and a
`turnNumber`. Branches are rows of turns that split off from a parent turn. All traversal
(`laterTurnIds`, `commitCurrent` forward-propagation, `buildRows`) assumes one parent per turn.
Turn snapshots are stored by the backend as opaque JSON (`captureTimeline` / `restoreTimeline`).

## Pre-existing bug: connector points at the wrong row

Each branch row draws a short elbow connector that only reaches the row directly above it, placed
in the column of its parent turn (`gridColumn: origin.turnNumber + 1`, fixed `height: 50% + gap`).
When a branch's actual parent is several rows up, the elbow still only climbs one row, so it visually
attaches to whatever branch happens to sit directly above — e.g. Turn 6D (whose parent is Turn 5 on
Main) appears to branch from Turn 5C.

### Fix

Replace the fixed one-row elbow with a **generalized connector**: given a `from` turn and a `to`
turn, draw a vertical segment in the `from` column spanning from the `from` row to the `to` row, and
a horizontal segment on the `to` row from the `from` column into the `to` turn. It must support:

- Arbitrary row distance (parent may be many rows away).
- Arbitrary column distance (the `to` turn is not always exactly one column right).
- Both vertical directions — parent above child (down-then-across, the normal branch case) and
  source below child (up-then-across, the merge-edge case).

The same primitive renders both normal branch-origin connectors and merge-edge connectors.

## Data model

Add one optional field to `TurnData`:

```ts
mergeFromId?: string   // id of the source branch's tail turn whose forward edge joins this turn
```

- `parentId` remains the single tree edge — all existing traversal stays correct; the tree stays a
  tree.
- `mergeFromId` is a cosmetic/semantic cross-edge. It is never followed as a parent, so no cycles
  are possible in the real structure and the battle-propagation engine is unaffected.
- The field is optional, so saved snapshots need no migration and the backend's opaque-JSON storage
  is unaffected. Old snapshots simply have no `mergeFromId`.

## Connect behavior — `connectBranch(sourceTurnId, targetBranchId)`

A merge is effectively "Add a turn on the target row, plus a merge edge from the source tail":

1. Commit the current turn.
2. Find the source branch tail (last turn of the branch containing `sourceTurnId`) and the target
   branch tail (last turn of `targetBranchId`).
3. Append a turn to the **target** row:
   - `branchId` = target branch id
   - `parentId` = target tail id
   - battle state copied from the **target tail** (the line being merged into carries forward)
   - `turnNumber = max(sourceTail.turnNumber, targetTail.turnNumber) + 1` so the new turn clears
     both tails' columns and the merge connector never points backward
   - `mergeFromId` = source tail id
4. Enter the new turn. `Add Turn` / `Branch` then continue on the target row.

```
        T1    T2    T3
Main    #-----#-----#      <- continuation lives on the "merged into" row
a       #(1a)-+             <- 1a's forward edge (mergeFromId) points up into Turn 2
```

### Eligible targets

All distinct branch ids present, minus the source branch and minus the source's descendant branches
(computed from `laterTurnIds` of the source branch's first turn). Main is eligible. A merged line can
be merged again. The **Connect to branch** menu item is hidden when no eligible target exists.

A column gap can appear on the target row when the source branch is longer than the target (the new
turn lands at `max + 1`); the row's horizontal line is drawn through the gap. This is accepted.

## Unmerge — `unmergeTurn(turnId)`

Right-click a join turn (one that carries `mergeFromId`) → **Unmerge**: clears `mergeFromId`. The
continuation remains as the target row's own turns; the source branch reverts to ending at its tail.

`removeTurn` additionally clears any `mergeFromId` that points at a turn being deleted, so no dangling
merge edges remain.

## UI

- `components/ui/context-menu.tsx`: add `ContextMenuSub`, `ContextMenuSubTrigger`,
  `ContextMenuSubContent` wrappers around the radix-ui primitives (already supported upstream).
- Context menu per turn: **Connect to branch ▸** (submenu listing eligible target branch labels),
  shown only when ≥1 eligible target exists; **Unmerge**, shown only on join turns.
- `components/turnEditor.tsx`: compute row indices per branch and render generalized connectors for
  both branch origins and merge edges; wire `onConnectBranch` / `onUnmergeTurn`.
- `components/turnEditor.css`: connector styles supporting both vertical directions.
- `app/page.tsx`: pass `onConnectBranch` and `onUnmergeTurn` from `useTurns` to `TurnEditor`.

## Testing (`lib/hooks/useTurns.test.ts`)

- Connect produces a continuation turn on the target row with `parentId` = target tail,
  `mergeFromId` = source tail, `turnNumber` = max + 1.
- The continuation turn's battle state matches the target tail's state.
- Eligible targets exclude the source branch and its descendants.
- A merged line can be merged again.
- `unmergeTurn` clears `mergeFromId` and leaves both sides intact.
- `removeTurn` clears `mergeFromId` edges pointing at deleted turns.

## Decisions & trade-offs

- **Single `parentId` + cosmetic `mergeFromId`** rather than a true multi-parent graph. Deliberate:
  zero risk to the well-tested battle-propagation engine, while the user still gets one continuous
  forward timeline.
- **Target branch state wins** at the join, because the continuation is rendered as a natural
  continuation of the target row (Turn 2 follows Turn 1).
- **Continuation lives on the target row** (no dedicated merged row), per the requested model: the
  merged timeline is a continuation of the line being merged into.

## Files touched

- `Frontend/lib/utils/types.ts`
- `Frontend/lib/hooks/useTurns.ts`
- `Frontend/lib/hooks/useTurns.test.ts`
- `Frontend/components/ui/context-menu.tsx`
- `Frontend/components/turnEditor.tsx`
- `Frontend/components/turnEditor.css`
- `Frontend/app/page.tsx`
