import { CSSProperties, ReactNode } from "react"
import { GitBranch, GitMerge, Trash2, Unlink } from "lucide-react"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import { TurnData } from "@/lib/utils/types.ts"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { MAIN_BRANCH_ID, eligibleMergeTargets, turnLabel } from "@/lib/hooks/useTurns"
import "./turnEditor.css"

type Props = {
    turns: TurnData[]
    currentTurnId: string
    onSelectTurn: (turnId: string) => void
    onAddTurn: () => void
    onBranchTurn: (turnId: string) => void
    onConnectBranch: (sourceTurnId: string, targetBranchId: string) => void
    onUnmergeTurn: (turnId: string) => void
    onRemoveTurn: (turnId: string) => void
    healTeam: () => void
}

type Row = { branchId: string; turns: TurnData[]; origin: TurnData | null; depth: number }

// One row per branch, each drawn right under the row it splits from: the main row first,
// then each row's own branches in the order they were made (a depth-first walk).
const buildRows = (turns: TurnData[]): Row[] => {
    const byId = new Map(turns.map((turn) => [turn.id, turn]))
    const rowTurns = new Map<string, TurnData[]>()
    for (const turn of turns) rowTurns.set(turn.branchId, [...(rowTurns.get(turn.branchId) ?? []), turn])

    const childRows = new Map<string, string[]>()
    for (const branchTurns of rowTurns.values()) {
        const first = branchTurns[0]
        const origin = first.parentId ? byId.get(first.parentId) : undefined
        if (!origin) continue
        childRows.set(origin.branchId, [...(childRows.get(origin.branchId) ?? []), first.branchId])
    }

    const rows: Row[] = []
    const visit = (branchId: string, depth: number) => {
        const branchTurns = rowTurns.get(branchId)
        if (!branchTurns) return
        const first = branchTurns[0]
        rows.push({ branchId, turns: branchTurns, origin: first.parentId ? byId.get(first.parentId) ?? null : null, depth })
        for (const child of childRows.get(branchId) ?? []) visit(child, depth + 1)
    }
    visit(MAIN_BRANCH_ID, 0)
    return rows
}

export default function TurnEditor({ turns, currentTurnId, onSelectTurn, onAddTurn, onBranchTurn, onConnectBranch, onUnmergeTurn, onRemoveTurn, healTeam }: Props) {
    const rows = buildRows(turns)
    const byId = new Map(turns.map((turn) => [turn.id, turn]))
    const rowIndexByBranch = new Map<string, number>()
    rows.forEach((row, index) => rowIndexByBranch.set(row.branchId, index))

    const connectorPair = (from: TurnData, to: TurnData, isMerge: boolean, key: string): ReactNode[] => {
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
                style={{ gridColumn: `${fromColumn} / ${toColumn}`, gridRow: toRow + 1, marginLeft: `calc(50% / ${toColumn - fromColumn})` }}
            />,
        ]
    }

    const connectors: ReactNode[] = []
    for (const row of rows) {
        if (row.origin) connectors.push(...connectorPair(row.origin, row.turns[0], false, `branch-${row.branchId}`))
    }
    for (const turn of turns) {
        if (!turn.mergeFromId) continue
        const from = byId.get(turn.mergeFromId)
        if (from) connectors.push(...connectorPair(from, turn, true, `merge-${turn.id}`))
    }
    const columnCount = Math.max(...turns.map((turn) => turn.turnNumber))
    const gridStyle = { "--turn-editor-columns": columnCount } as CSSProperties

    return (
        <Card>
            <CardHeader className="turn-editor-header">
                <CardTitle className="turn-editor-title">Turn History</CardTitle>
                <Button
                    onClick={() => healTeam()}
                    variant="outline"
                    className="turn-editor-heal-button"
                >
                    Heal All Pokemon
                </Button>
                <div className="turn-editor-actions">
                    <Button
                        onClick={() => onBranchTurn(currentTurnId)}
                        variant="outline"
                        className="turn-editor-branch-button"
                    >
                        <GitBranch aria-hidden="true" />
                        Branch Turn
                    </Button>
                    <Button onClick={onAddTurn} variant="default" className="turn-editor-add-button">
                        Add Turn
                    </Button>
                </div>
            </CardHeader>
            <CardContent>
                <Tabs value={currentTurnId} onValueChange={onSelectTurn}>
                    <div className="turn-editor-scroll">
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
                    </div>
                </Tabs>
            </CardContent>
        </Card>
    )
}
