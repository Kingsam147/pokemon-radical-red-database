import { CSSProperties } from "react"
import { GitBranch, Trash2 } from "lucide-react"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu"
import { TurnData } from "@/lib/utils/types.ts"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { MAIN_BRANCH_ID, turnLabel } from "@/lib/hooks/useTurns"
import "./turnEditor.css"

type Props = {
    turns: TurnData[]
    currentTurnId: string
    onSelectTurn: (turnId: string) => void
    onAddTurn: () => void
    onBranchTurn: (turnId: string) => void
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

export default function TurnEditor({ turns, currentTurnId, onSelectTurn, onAddTurn, onBranchTurn, onRemoveTurn, healTeam }: Props) {
    const rows = buildRows(turns)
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
                                    row.origin && (
                                        <span
                                            key={`${row.branchId}-connector`}
                                            aria-hidden="true"
                                            className="turn-editor-connector"
                                            style={{ gridRow, gridColumn: row.origin.turnNumber + 1 }}
                                        />
                                    ),
                                    ...row.turns.map((turn) => (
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
                                    )),
                                ]
                            })}
                        </TabsList>
                    </div>
                </Tabs>
            </CardContent>
        </Card>
    )
}
