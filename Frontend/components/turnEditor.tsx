import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { TurnData } from "@/lib/utils/types.ts"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import "./turnEditor.css"

type Props = {
    turns: TurnData[]
    currentTurn: number
    onSelectTurn: (turnNumber: number) => void
    onAddTurn: () => void
    healTeam: () => void
}

export default function TurnEditor({ turns, currentTurn, onSelectTurn, onAddTurn, healTeam }: Props) {
    const activeIndex = Math.max(0, turns.findIndex((turn) => turn.turnNumber === currentTurn))

    return (
        <Card>
            <CardHeader className="turn-editor-header">
                <CardTitle>Turn History</CardTitle>
                <Button
                    onClick={() => healTeam()}
                    variant="outline"
                    className="turn-editor-heal-button"
                >
                    Heal All Pokemon
                </Button>
                <Button onClick={onAddTurn} variant="default" className="turn-editor-add-button">
                    Add Turn
                </Button>
            </CardHeader>
            <CardContent>
                <Tabs value={currentTurn.toString()} onValueChange={(v) => onSelectTurn(Number.parseInt(v))}>
                    <TabsList className="turn-editor-tabs-list">
                        {/* Sliding selection highlight -- equal-width tabs let one indicator
                            translate exactly one tab per step. */}
                        <span
                            className="turn-editor-tab-indicator"
                            style={{
                                width: `calc((100% - 6px) / ${turns.length})`,
                                transform: `translateX(${activeIndex * 100}%)`,
                            }}
                        />
                        {turns.map((turn) => (
                            <TabsTrigger
                                key={turn.turnNumber}
                                value={turn.turnNumber.toString()}
                                className="turn-editor-tab-trigger"
                            >
                                Turn {turn.turnNumber}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
            </CardContent>
        </Card>
    )
}
