import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { TurnData } from "@/lib/utils/types.ts"
import TurnViewComponent from "@/components/turnView"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import "./turnEditor.css"

type Props = {
    turns: TurnData[]
    currentTurn: number
    onSelectTurn: (turnNumber: number) => void
    onAddTurn: () => void
    healTeam: () => void
}

export default function TurnEditor({ turns, currentTurn, onSelectTurn, onAddTurn, healTeam }: Props) {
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
                <Button onClick={onAddTurn} variant="default">
                    Add Turn
                </Button>
            </CardHeader>
            <CardContent>
                <Tabs value={currentTurn.toString()} onValueChange={(v) => onSelectTurn(Number.parseInt(v))}>
                    <TabsList className="turn-editor-tabs-list">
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

                    {turns.map((turn) => (
                        <TabsContent key={turn.turnNumber} value={turn.turnNumber.toString()}>
                            <TurnViewComponent turn={turn} />
                        </TabsContent>
                    ))}
                </Tabs>
            </CardContent>
        </Card>
    )
}
