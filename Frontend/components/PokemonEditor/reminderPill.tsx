"use client"

import type { ComponentType, SVGProps } from "react"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

type Icon = ComponentType<SVGProps<SVGSVGElement>>

export interface ReminderItem {
  label: string
  Icon?: Icon
  score?: string
}

// A pill that shows a card of reminders on hover or focus. Red pills always show;
// blue ones are the conditional cards that only appear when something applies.
export default function ReminderPill({ label, Icon, tone = "red", heading, items, footnotes = [] }: {
  label: string
  Icon: Icon
  tone?: "red" | "blue"
  heading?: string
  items: ReminderItem[]
  footnotes?: string[]
}) {
  return (
    <TooltipProvider>
      <Tooltip delayDuration={100}>
        <TooltipTrigger asChild>
          <button type="button" className={`reminder-pill reminder-pill-${tone}`}>
            <Icon className="reminder-pill-icon" aria-hidden="true" />
            {label}
          </button>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={8} className={`reminder-card reminder-card-${tone} bg-popover text-popover-foreground px-4 py-3 text-sm text-pretty`}>
          {heading && <p className="reminder-card-heading">{heading}</p>}
          <ul className="reminder-list">
            {items.map((item) => (
              <li key={item.label} className="reminder-item">
                {item.Icon && (
                  <span className="reminder-item-icon" aria-hidden="true">
                    <item.Icon />
                  </span>
                )}
                <span className="reminder-item-label">{item.label}</span>
                {item.score && <span className="reminder-item-score">{item.score}</span>}
              </li>
            ))}
          </ul>
          {footnotes.length > 0 && (
            <div className="reminder-footnotes">
              {footnotes.map((footnote) => <p key={footnote}>{footnote}</p>)}
            </div>
          )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
