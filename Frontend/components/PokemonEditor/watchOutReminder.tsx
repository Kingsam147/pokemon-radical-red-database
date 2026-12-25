"use client"

import { Bomb, Gauge, Magnet, Mountain, PackageX, ThumbsDown, TrendingUp, TriangleAlert } from "lucide-react"
import ReminderPill from "@/components/PokemonEditor/reminderPill"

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
    <ReminderPill
      label="Things to Watch out for"
      Icon={TriangleAlert}
      heading="AI will exhibit strange behavior if they have..."
      items={WATCH_OUT_FOR}
    />
  )
}
