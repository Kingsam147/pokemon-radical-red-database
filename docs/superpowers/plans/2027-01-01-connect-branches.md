# Connect Branches Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a user merge one turn-history branch into another so new turns continue as a single timeline, with an unmerge to split them apart, and fix the pre-existing connector-rendering bug along the way.

**Architecture:** The turn tree stays a single-parent tree. A merge adds one turn that continues the target branch's row (`parentId` = target tail, target battle state) plus one cosmetic cross-edge `mergeFromId` = source tail. A generalized two-element (vertical + horizontal) grid connector replaces the fixed one-row elbow and renders both branch-origin and merge edges in either vertical direction.

**Tech Stack:** Next.js (React 19), TypeScript, Tailwind v4, radix-ui context menu, Vitest + Testing Library, pnpm. All commands run from `Frontend/`.

**Branch:** `feature/connect-branches` (already checked out). Spec: `docs/superpowers/specs/2027-01-01-connect-branches-design.md`.

---

## File Structure

- `Frontend/lib/utils/types.ts` — add optional `mergeFromId` to `TurnData`.
- `Frontend/lib/hooks/useTurns.ts` — add `branchTailOf`, `eligibleMergeTargets` (exported), `connectBranch`, `unmergeTurn`; clear dangling `mergeFromId` in `removeTurn`; export the new hook actions.
- `Frontend/lib/hooks/useTurns.test.ts` — add a `describe("useTurns: connecting branches")` block.
- `Frontend/components/ui/context-menu.tsx` — add `ContextMenuSub`, `ContextMenuSubTrigger`, `ContextMenuSubContent`.
- `Frontend/components/turnEditor.tsx` — generalized connector rendering + submenu/unmerge items + new props.
- `Frontend/components/turnEditor.css` — replace `.turn-editor-connector` with `.turn-editor-connector-vertical` / `.turn-editor-connector-horizontal` (+ `-merge` modifier).
- `Frontend/app/page.tsx` — pass `onConnectBranch` / `onUnmergeTurn`.

Convention notes (from repo + user rules): no destructuring (use dot/index access; the React `useState` tuple is the only allowed exception), `const`/`let` only, no `any`, named imports, run the relevant vitest file after each logic change.

---

## Task 1: Add `mergeFromId` to the TurnData type

**Files:**
- Modify: `Frontend/lib/utils/types.ts:125-135`

- [ ] **Step 1: Add the field**

In `Frontend/lib/utils/types.ts`, change the `TurnData` interface to add the optional field after `player2Bench`:

```ts
export interface TurnData {
  id: string
  parentId: string | null
  branchId: string
  turnNumber: number
  player1Hp: number
  player2Hp: number
  action: string
  player1Bench: (Pokemon | null)[]
  player2Bench: (Pokemon | null)[]
  mergeFromId?: string
}
```

- [ ] **Step 2: Verify it type-checks**

Run: `pnpm exec tsc --noEmit`
Expected: no new errors (the field is optional, so existing code compiles unchanged).

- [ ] **Step 3: Commit**

```bash
git add Frontend/lib/utils/types.ts
git commit -m "feat(turns): add optional mergeFromId to TurnData"
```

---

## Task 2: Add `branchTailOf` and `eligibleMergeTargets` helpers

**Files:**
- Modify: `Frontend/lib/hooks/useTurns.ts` (add after `laterTurnIds`, around line 83)
- Test: `Frontend/lib/hooks/useTurns.test.ts`

- [ ] **Step 1: Write the failing test**

Add these imports at the top of `Frontend/lib/hooks/useTurns.test.ts` (merge into the existing import from `@/lib/hooks/useTurns`):

```ts
import { MAIN_BRANCH_ID, eligibleMergeTargets, turnLabel, useTurns } from "@/lib/hooks/useTurns"
```

Append this block to the end of `Frontend/lib/hooks/useTurns.test.ts`:

```ts
describe("useTurns: connecting branches", () => {
  test("eligible targets exclude the source branch and its descendants", () => {
    const harness = pikachuHarness()
    harness.add()
    harness.branch("Turn 1")
    harness.branch("Turn 2A")

    const targets = eligibleMergeTargets(harness.hook().turns, harness.turn("Turn 2A").id)
    expect(targets).toEqual([MAIN_BRANCH_ID])
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run lib/hooks/useTurns.test.ts -t "eligible targets exclude"`
Expected: FAIL — `eligibleMergeTargets is not a function` / import has no matching export.

- [ ] **Step 3: Implement the helpers**

In `Frontend/lib/hooks/useTurns.ts`, add immediately after the `laterTurnIds` function (after line 83):

```ts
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
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm exec vitest run lib/hooks/useTurns.test.ts -t "eligible targets exclude"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add Frontend/lib/hooks/useTurns.ts Frontend/lib/hooks/useTurns.test.ts
git commit -m "feat(turns): add branchTailOf and eligibleMergeTargets helpers"
```

---

## Task 3: Implement `connectBranch`

**Files:**
- Modify: `Frontend/lib/hooks/useTurns.ts` (add action inside `useTurns`, near `branchTurn` ~line 247; add to the return object ~line 289)
- Test: `Frontend/lib/hooks/useTurns.test.ts`

- [ ] **Step 1: Write the failing tests**

Append these tests inside the `describe("useTurns: connecting branches")` block in `Frontend/lib/hooks/useTurns.test.ts`:

```ts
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm exec vitest run lib/hooks/useTurns.test.ts -t "connecting a branch"`
Expected: FAIL — `connectBranch is not a function`.

- [ ] **Step 3: Implement `connectBranch`**

In `Frontend/lib/hooks/useTurns.ts`, add this action immediately after `branchTurn` (after line 247):

```ts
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
```

Then add `connectBranch` to the object returned by `useTurns` (the return block near line 289), after `branchTurn`:

```ts
    branchTurn,
    connectBranch,
    removeTurn,
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm exec vitest run lib/hooks/useTurns.test.ts -t "connecting a branch"`
Expected: PASS (both new tests).

- [ ] **Step 5: Run the whole file to catch regressions**

Run: `pnpm exec vitest run lib/hooks/useTurns.test.ts`
Expected: PASS — all existing tests plus the new ones.

- [ ] **Step 6: Commit**

```bash
git add Frontend/lib/hooks/useTurns.ts Frontend/lib/hooks/useTurns.test.ts
git commit -m "feat(turns): add connectBranch to merge a branch into another"
```

---

## Task 4: Implement `unmergeTurn` and clean up `removeTurn`

**Files:**
- Modify: `Frontend/lib/hooks/useTurns.ts` (`removeTurn` ~line 251-263; add `unmergeTurn` after it; add both-affected exports in the return object)
- Test: `Frontend/lib/hooks/useTurns.test.ts`

- [ ] **Step 1: Write the failing tests**

Append these tests inside the `describe("useTurns: connecting branches")` block:

```ts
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm exec vitest run lib/hooks/useTurns.test.ts -t "unmerge clears"`
Expected: FAIL — `unmergeTurn is not a function`.

- [ ] **Step 3: Implement `unmergeTurn` and update `removeTurn`**

In `Frontend/lib/hooks/useTurns.ts`, replace the body of `removeTurn` (lines 251-263) with this version — identical except the `remaining` list now also clears `mergeFromId` that points at a removed turn:

```ts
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
```

Then add `unmergeTurn` to the return object (after `removeTurn`):

```ts
    removeTurn,
    unmergeTurn,
    resetTurns,
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm exec vitest run lib/hooks/useTurns.test.ts`
Expected: PASS — every test in the file.

- [ ] **Step 5: Commit**

```bash
git add Frontend/lib/hooks/useTurns.ts Frontend/lib/hooks/useTurns.test.ts
git commit -m "feat(turns): add unmergeTurn and clear dangling merge edges on remove"
```

---

## Task 5: Add submenu primitives to the context menu

**Files:**
- Modify: `Frontend/components/ui/context-menu.tsx`

- [ ] **Step 1: Add the three sub-menu wrappers**

In `Frontend/components/ui/context-menu.tsx`, add these functions after `ContextMenuItem` (before the `export` line):

```tsx
function ContextMenuSub({
  ...props
}: React.ComponentProps<typeof ContextMenuPrimitive.Sub>) {
  return <ContextMenuPrimitive.Sub data-slot="context-menu-sub" {...props} />
}

function ContextMenuSubTrigger({
  className,
  ...props
}: React.ComponentProps<typeof ContextMenuPrimitive.SubTrigger>) {
  return (
    <ContextMenuPrimitive.SubTrigger
      data-slot="context-menu-sub-trigger"
      className={cn(
        "focus:bg-accent focus:text-accent-foreground data-[state=open]:bg-accent data-[state=open]:text-accent-foreground relative flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none transition-colors duration-150 data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className
      )}
      {...props}
    />
  )
}

function ContextMenuSubContent({
  className,
  ...props
}: React.ComponentProps<typeof ContextMenuPrimitive.SubContent>) {
  return (
    <ContextMenuPrimitive.Portal>
      <ContextMenuPrimitive.SubContent
        data-slot="context-menu-sub-content"
        className={cn(
          "bg-popover text-popover-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 z-50 min-w-[8rem] origin-(--radix-context-menu-content-transform-origin) overflow-hidden rounded-md border p-1 shadow-md",
          className
        )}
        {...props}
      />
    </ContextMenuPrimitive.Portal>
  )
}
```

Then update the final export to include them:

```tsx
export {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
}
```

- [ ] **Step 2: Verify it type-checks**

Run: `pnpm exec tsc --noEmit`
Expected: no errors (radix-ui `ContextMenuPrimitive` already exposes `Sub`, `SubTrigger`, `SubContent`).

- [ ] **Step 3: Commit**

```bash
git add Frontend/components/ui/context-menu.tsx
git commit -m "feat(ui): add context menu submenu primitives"
```

---

## Task 6: Replace the connector CSS with the generalized two-part connector

**Files:**
- Modify: `Frontend/components/turnEditor.css:69-80`

- [ ] **Step 1: Replace the `.turn-editor-connector` rule**

In `Frontend/components/turnEditor.css`, delete the existing `.turn-editor-connector` block (lines 69-80) and replace it with:

```css
/* A connector is drawn as two grid-placed segments: a vertical line centred in the parent
   turn's column spanning from the parent row to the child row, and a horizontal line on the
   child row running from that column toward the child turn. Half-row margins pull the
   vertical's ends to each row's centre, so it works across any number of rows and in either
   direction (normal branch origins point down, merge edges can point up). */
.turn-editor-connector-vertical {
  @apply pointer-events-none border-muted-foreground/50;
  justify-self: center;
  width: 0;
  margin-top: calc(var(--turn-editor-row-height) / 2);
  margin-bottom: calc(var(--turn-editor-row-height) / 2);
  border-left-width: var(--turn-editor-connector-width);
  border-left-style: solid;
}

.turn-editor-connector-horizontal {
  @apply pointer-events-none border-muted-foreground/50;
  align-self: center;
  justify-self: stretch;
  height: 0;
  border-top-width: var(--turn-editor-connector-width);
  border-top-style: solid;
}

/* Merge edges are tinted so a joined timeline reads differently from a normal branch split. */
.turn-editor-connector-vertical.turn-editor-connector-merge,
.turn-editor-connector-horizontal.turn-editor-connector-merge {
  @apply border-primary/60;
}
```

- [ ] **Step 2: Verify the stylesheet still builds (checked together with Task 7)**

No standalone check here — the CSS is exercised by the build in Task 7. Proceed.

- [ ] **Step 3: Commit**

```bash
git add Frontend/components/turnEditor.css
git commit -m "feat(turns): generalized connector styles for multi-row and merge edges"
```

---

## Task 7: Render generalized connectors and the connect/unmerge menu items

**Files:**
- Modify: `Frontend/components/turnEditor.tsx`

- [ ] **Step 1: Update imports**

In `Frontend/components/turnEditor.tsx`, change the icon import (line 2) and the context-menu import (line 5), and the useTurns import (line 8):

```tsx
import { GitBranch, GitMerge, Trash2, Unlink } from "lucide-react"
```

```tsx
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
```

```tsx
import { MAIN_BRANCH_ID, eligibleMergeTargets, turnLabel } from "@/lib/hooks/useTurns"
```

- [ ] **Step 2: Add the two new props**

In the `Props` type (lines 11-19), add after `onBranchTurn`:

```tsx
    onBranchTurn: (turnId: string) => void
    onConnectBranch: (sourceTurnId: string, targetBranchId: string) => void
    onUnmergeTurn: (turnId: string) => void
    onRemoveTurn: (turnId: string) => void
```

And add them to the destructured parameter list on the `export default function TurnEditor({ ... })` line (line 50):

```tsx
export default function TurnEditor({ turns, currentTurnId, onSelectTurn, onAddTurn, onBranchTurn, onConnectBranch, onUnmergeTurn, onRemoveTurn, healTeam }: Props) {
```

- [ ] **Step 3: Build the connector elements**

In the component body, right after `const rows = buildRows(turns)` (line 51), add:

```tsx
    const byId = new Map(turns.map((turn) => [turn.id, turn]))
    const rowIndexByBranch = new Map<string, number>()
    rows.forEach((row, index) => rowIndexByBranch.set(row.branchId, index))

    const connectorPair = (from: TurnData, to: TurnData, isMerge: boolean, key: string) => {
        const fromRow = rowIndexByBranch.get(from.branchId)
        const toRow = rowIndexByBranch.get(to.branchId)
        if (fromRow === undefined || toRow === undefined) return []
        const fromColumn = from.turnNumber + 1
        const toColumn = to.turnNumber + 1
        const topRow = Math.min(fromRow, toRow) + 1
        const bottomRow = Math.max(fromRow, toRow) + 1
        const mergeClass = isMerge ? " turn-editor-connector-merge" : ""
        return [
            <span
                key={`${key}-v`}
                aria-hidden="true"
                className={`turn-editor-connector-vertical${mergeClass}`}
                style={{ gridColumn: fromColumn, gridRow: `${topRow} / ${bottomRow + 1}` }}
            />,
            <span
                key={`${key}-h`}
                aria-hidden="true"
                className={`turn-editor-connector-horizontal${mergeClass}`}
                style={{ gridColumn: `${fromColumn} / ${toColumn}`, gridRow: toRow + 1 }}
            />,
        ]
    }

    const connectors: React.ReactNode[] = []
    for (const row of rows) {
        if (row.origin) connectors.push(...connectorPair(row.origin, row.turns[0], false, `branch-${row.branchId}`))
    }
    for (const turn of turns) {
        if (!turn.mergeFromId) continue
        const from = byId.get(turn.mergeFromId)
        if (from) connectors.push(...connectorPair(from, turn, true, `merge-${turn.id}`))
    }
```

Add `import * as React from "react"` is not needed — instead widen the existing React import. At the top of the file (line 1), change:

```tsx
import { CSSProperties, ReactNode } from "react"
```

and change the `connectors` declaration to use `ReactNode`:

```tsx
    const connectors: ReactNode[] = []
```

- [ ] **Step 4: Replace the per-row connector with the precomputed connectors**

Inside the `<TabsList ...>` (line 83), render `{connectors}` as the first children, and remove the inline connector from the row map.

Change the opening of the list and the row map. The `<TabsList>` currently contains only `{rows.map(...)}`. Update it to:

```tsx
                        <TabsList className="turn-editor-grid" style={gridStyle}>
                            {connectors}
                            {rows.map((row, rowIndex) => {
                                const gridRow = rowIndex + 1
                                return [
                                    <span
                                        key={`${row.branchId}-label`}
                                        className="turn-editor-row-label"
                                        style={{ gridRow, gridColumn: 1, paddingLeft: `calc(${row.depth} * var(--turn-editor-indent))` }}
                                    >
                                        {row.branchId === MAIN_BRANCH_ID ? "Main" : row.branchId}
                                    </span>,
                                    ...row.turns.map((turn) => {
                                        const targets = eligibleMergeTargets(turns, turn.id)
                                        return (
                                            <ContextMenu key={turn.id}>
                                                <ContextMenuTrigger asChild>
                                                    <TabsTrigger
                                                        value={turn.id}
                                                        className="turn-editor-tab-trigger"
                                                        style={{ gridRow, gridColumn: turn.turnNumber + 1 }}
                                                    >
                                                        {turnLabel(turn)}
                                                    </TabsTrigger>
                                                </ContextMenuTrigger>
                                                <ContextMenuContent>
                                                    <ContextMenuItem onSelect={() => onBranchTurn(turn.id)}>
                                                        <GitBranch aria-hidden="true" className="turn-editor-menu-icon" />
                                                        Branch from here
                                                    </ContextMenuItem>
                                                    {targets.length > 0 && (
                                                        <ContextMenuSub>
                                                            <ContextMenuSubTrigger>
                                                                <GitMerge aria-hidden="true" className="turn-editor-menu-icon" />
                                                                Connect to branch
                                                            </ContextMenuSubTrigger>
                                                            <ContextMenuSubContent>
                                                                {targets.map((targetBranchId) => (
                                                                    <ContextMenuItem
                                                                        key={targetBranchId}
                                                                        onSelect={() => onConnectBranch(turn.id, targetBranchId)}
                                                                    >
                                                                        {targetBranchId === MAIN_BRANCH_ID ? "Main" : targetBranchId}
                                                                    </ContextMenuItem>
                                                                ))}
                                                            </ContextMenuSubContent>
                                                        </ContextMenuSub>
                                                    )}
                                                    {turn.mergeFromId && (
                                                        <ContextMenuItem onSelect={() => onUnmergeTurn(turn.id)}>
                                                            <Unlink aria-hidden="true" className="turn-editor-menu-icon" />
                                                            Unmerge
                                                        </ContextMenuItem>
                                                    )}
                                                    <ContextMenuItem
                                                        variant="destructive"
                                                        disabled={turn.parentId === null}
                                                        onSelect={() => onRemoveTurn(turn.id)}
                                                    >
                                                        <Trash2 aria-hidden="true" className="turn-editor-menu-icon" />
                                                        Remove turn
                                                    </ContextMenuItem>
                                                </ContextMenuContent>
                                            </ContextMenu>
                                        )
                                    }),
                                ]
                            })}
                        </TabsList>
```

(The old `row.origin && (<span ... className="turn-editor-connector" .../>)` entry is gone — connectors are now rendered once from the precomputed array.)

- [ ] **Step 5: Type-check and lint**

Run: `pnpm exec tsc --noEmit`
Expected: no errors.

Run: `pnpm lint`
Expected: no new errors for `components/turnEditor.tsx` or `components/ui/context-menu.tsx`.

- [ ] **Step 6: Commit**

```bash
git add Frontend/components/turnEditor.tsx
git commit -m "feat(turns): render generalized connectors and connect/unmerge menu"
```

---

## Task 8: Wire the new actions through the page

**Files:**
- Modify: `Frontend/app/page.tsx:730-738`

- [ ] **Step 1: Pass the two new props**

In `Frontend/app/page.tsx`, update the `<TurnEditor ... />` usage to add the two handlers after `onBranchTurn`:

```tsx
          <TurnEditor
            turns={turnHistory.turns}
            currentTurnId={turnHistory.currentTurnId}
            onSelectTurn={turnHistory.selectTurn}
            onAddTurn={turnHistory.addTurn}
            onBranchTurn={turnHistory.branchTurn}
            onConnectBranch={turnHistory.connectBranch}
            onUnmergeTurn={turnHistory.unmergeTurn}
            onRemoveTurn={turnHistory.removeTurn}
            healTeam={healTeam}
          />
```

- [ ] **Step 2: Type-check**

Run: `pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add Frontend/app/page.tsx
git commit -m "feat(turns): wire connectBranch and unmergeTurn into the page"
```

---

## Task 9: Full verification

- [ ] **Step 1: Run the unit tests**

Run: `pnpm exec vitest run lib/hooks/useTurns.test.ts`
Expected: PASS — all suites including `useTurns: connecting branches`.

- [ ] **Step 2: Production build**

Run: `pnpm build`
Expected: compiles with no type or lint errors.

- [ ] **Step 3: Manual smoke test (dev server)**

Run: `pnpm dev`, open the app, and on the Turn History card:
1. Add a few turns, branch one, right-click a turn → **Connect to branch** → pick a target. Confirm a new turn appears continuing the target row with a tinted connector from the source tail, carrying the target's HP.
2. Right-click the new join turn → **Unmerge**. Confirm the tinted connector disappears and both branches remain.
3. Create a deep branch (e.g. Turn 6D off Turn 5 with other branches between) and confirm its connector now reaches Turn 5's row, not the row directly above.

Expected: all three behave as described. Stop the dev server when done.

- [ ] **Step 4: Final commit (if the smoke test required any tweak)**

```bash
git add -A
git commit -m "chore(turns): connect-branches verification tweaks"
```

(If no tweak was needed, skip this step.)

---

## Notes for the implementer

- **No merge to `main`.** Per project rules, stop at a clean commit on `feature/connect-branches`. Do not open or merge a PR unless explicitly told.
- **Connector z-order:** `{connectors}` is rendered before the tabs so opaque `TabsTrigger` tabs paint over any connector segment that passes under them — this is intentional and makes segments emerge cleanly at tab edges.
- **Why target-state-wins is trivial in code:** the merged turn is literally a continuation of the target row (`parentId` = target tail, snapshot cloned from the target tail), so no special battle-state merging is needed — the existing forward-propagation engine is untouched.
- **Column gap:** when the source branch is longer than the target, the merged turn lands at `max + 1`, leaving a gap on the target row. This is expected and accepted per the spec.
