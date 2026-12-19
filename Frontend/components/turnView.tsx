import { TurnData } from "@/lib/utils/types.ts"
import "./turnView.css"

export default function TurnViewComponent({ turn }: { turn: TurnData }) {
    return (
        <div className="turn-view-container">
            <div className="turn-view-content">
                <p className="turn-view-action">{turn.action}</p>
            </div>
        </div>
    )
}
