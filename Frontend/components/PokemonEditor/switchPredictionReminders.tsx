"use client"

import { ArrowLeftRight, Repeat } from "lucide-react"
import ReminderPill from "@/components/PokemonEditor/reminderPill"

const POSSIBLE_WHEN_SWITCH_EXPECTED = [
  { label: "Pursuit gets +3 for attacker roles" },
  { label: "Possible to pivot with turn moves like U-turn and Volt Switch" },
  { label: "May set up all the way to +6" },
  { label: "Penalizes Sucker Punch" },
]

const SWITCH_EXPECTED_WHEN = [
  { label: "AI is immune to all of my moves through abilities, typing, or primal weather" },
  { label: "Fake Out after the first turn is added to this list" },
  { label: "Last Resort before it can work" },
]

// Shown on your own (player 1) cards: what the AI does when it predicts you will switch,
// and what makes it predict that.
export default function SwitchPredictionReminders() {
  return (
    <>
      <ReminderPill
        label="Possible if AI expects me to switch"
        Icon={ArrowLeftRight}
        heading="When AI expects me to switch, these become possible:"
        items={POSSIBLE_WHEN_SWITCH_EXPECTED}
      />
      <ReminderPill
        label="When AI expects me to switch"
        Icon={Repeat}
        heading="AI expects me to switch if I only have terrible moves:"
        items={SWITCH_EXPECTED_WHEN}
      />
    </>
  )
}
