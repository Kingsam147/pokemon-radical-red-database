"use client"

import { Bomb, Gauge, Magnet, Mountain, PackageX, ThumbsDown, TrendingUp, TriangleAlert } from "lucide-react"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

const WATCH_OUT_FOR = [
  { label: "Explosion move", Icon: Bomb },
  { label: "Set-up move", Icon: TrendingUp },
  { label: "Speed control move", Icon: Gauge },
  { label: "They only have bad moves", Icon: ThumbsDown },
  { label: "Hazard move", Icon: Mountain },
  { label: "Knock Off", Icon: PackageX },
  { label: "Absorbing ability", Icon: Magnet },
]

export default function WatchOutReminder() {
  return (
    <TooltipProvider>
      <Tooltip delayDuration={100}>
        <TooltipTrigger asChild>
          <button type="button" className="watch-out-pill">
            <TriangleAlert className="watch-out-pill-icon" aria-hidden="true" />
            Things to Watch out for
          </button>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={8} className="watch-out-card bg-popover text-popover-foreground px-4 py-3 text-sm text-pretty">
          <p className="watch-out-card-heading">AI will exhibit strange behavior if they have...</p>
          <ul className="watch-out-list">
            {WATCH_OUT_FOR.map((item) => (
              <li key={item.label} className="watch-out-item">
                <span className="watch-out-item-icon" aria-hidden="true">
                  <item.Icon />
                </span>
                {item.label}
              </li>
            ))}
          </ul>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
