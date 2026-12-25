// Generated from the "Radical Red role score tables" spreadsheets (Singles, Doubles
// damage, Doubles support). Scores are written plus first; a blank cell is left out and a
// "None" doubles damage score counts as 0. sortValue orders a card highest first: the
// largest score an entry can give, with "+ boost" formulas just above their base number.

export interface RoleScore {
  text: string
  sortValue: number
}

export type SinglesRole =
  | "Pure attacker" | "Setup stats sweeper" | "Setup status sweeper" | "Stall" | "Baton Pass support"
  | "Cleric" | "Screens support" | "Phazing support" | "Hazard setter"

export type DoublesRole =
  | "All-out attacker" | "Setup attacker" | "Trick Room attacker" | "Trick Room setter"
  | "Utility" | "Phazer" | "Team support"

export const SINGLES_CATEGORIES = [
  "Fast KO",
  "Slow KO",
  "Fake Out (first turn / after)",
  "Taunt (if you have a status move)",
  "Stat-boosting move",
  "U-turn, Volt Switch, Flip Turn (good time to pivot)",
  "Set hazard (50% chance of -10 if I have a rapid spinner/defogger/Magic Coat)",
  "Speed-lowering attack (if applicable)",
  "Toxic (if you can be poisoned)",
  "Status move (assumed: status conditions and disruption, e.g. Toxic, Thunder Wave; not setup, hazards or healing)",
  "Strongest attack, no KO",
  "Pursuit (you're predicted to switch)",
  "Sleep moves and Yawn (80%+ accuracy)",
  "Smack Down on an airborne target (50% chance)",
  "Healing (full HP / 90%+)",
  "Counter, Mirror Coat (50% chance)"
] as const

export type SinglesCategory = typeof SINGLES_CATEGORIES[number]

export const SINGLES_ROLE_SCORES: Record<SinglesRole, Partial<Record<SinglesCategory, RoleScore>>> = {
  "Pure attacker": {
    "Fast KO": { text: "+9", sortValue: 9 },
    "Slow KO": { text: "+8", sortValue: 8 },
    "Fake Out (first turn / after)": { text: "+8 / -10", sortValue: 8 },
    "Taunt (if you have a status move)": { text: "+8 or more", sortValue: 8 },
    "Stat-boosting move": { text: "+3 + boost", sortValue: 3.5 },
    "U-turn, Volt Switch, Flip Turn (good time to pivot)": { text: "+3", sortValue: 3 },
    "Set hazard (50% chance of -10 if I have a rapid spinner/defogger/Magic Coat)": { text: "+6", sortValue: 6 },
    "Speed-lowering attack (if applicable)": { text: "+3", sortValue: 3 },
    "Toxic (if you can be poisoned)": { text: "0", sortValue: 0 },
    "Status move (assumed: status conditions and disruption, e.g. Toxic, Thunder Wave; not setup, hazards or healing)": { text: "0", sortValue: 0 },
    "Strongest attack, no KO": { text: "+2", sortValue: 2 },
    "Pursuit (you're predicted to switch)": { text: "+3", sortValue: 3 },
    "Smack Down on an airborne target (50% chance)": { text: "+3", sortValue: 3 },
    "Healing (full HP / 90%+)": { text: "-10 / -9", sortValue: -9 },
    "Counter, Mirror Coat (50% chance)": { text: "-10", sortValue: -10 }
  },
  "Setup stats sweeper": {
    "Fast KO": { text: "+9", sortValue: 9 },
    "Slow KO": { text: "+6 or +8", sortValue: 8 },
    "Fake Out (first turn / after)": { text: "+8 / -10", sortValue: 8 },
    "Taunt (if you have a status move)": { text: "+8 or more", sortValue: 8 },
    "Stat-boosting move": { text: "+3 + boost", sortValue: 3.5 },
    "U-turn, Volt Switch, Flip Turn (good time to pivot)": { text: "+9", sortValue: 9 },
    "Set hazard (50% chance of -10 if I have a rapid spinner/defogger/Magic Coat)": { text: "+6", sortValue: 6 },
    "Speed-lowering attack (if applicable)": { text: "+3", sortValue: 3 },
    "Toxic (if you can be poisoned)": { text: "+4, if you can't 2HKO it", sortValue: 4 },
    "Status move (assumed: status conditions and disruption, e.g. Toxic, Thunder Wave; not setup, hazards or healing)": { text: "+3 + boost, if you can't 2HKO it", sortValue: 3.5 },
    "Strongest attack, no KO": { text: "+2", sortValue: 2 },
    "Pursuit (you're predicted to switch)": { text: "+3", sortValue: 3 },
    "Sleep moves and Yawn (80%+ accuracy)": { text: "+7 to +9", sortValue: 9 },
    "Smack Down on an airborne target (50% chance)": { text: "+3", sortValue: 3 },
    "Healing (full HP / 90%+)": { text: "-10 / -9", sortValue: -9 },
    "Counter, Mirror Coat (50% chance)": { text: "-10", sortValue: -10 }
  },
  "Setup status sweeper": {
    "Fast KO": { text: "+9", sortValue: 9 },
    "Slow KO": { text: "+8", sortValue: 8 },
    "Fake Out (first turn / after)": { text: "+8 / -10", sortValue: 8 },
    "Taunt (if you have a status move)": { text: "+8 or more", sortValue: 8 },
    "Stat-boosting move": { text: "+5", sortValue: 5 },
    "U-turn, Volt Switch, Flip Turn (good time to pivot)": { text: "+9", sortValue: 9 },
    "Set hazard (50% chance of -10 if I have a rapid spinner/defogger/Magic Coat)": { text: "+6", sortValue: 6 },
    "Speed-lowering attack (if applicable)": { text: "+3", sortValue: 3 },
    "Toxic (if you can be poisoned)": { text: "+5", sortValue: 5 },
    "Status move (assumed: status conditions and disruption, e.g. Toxic, Thunder Wave; not setup, hazards or healing)": { text: "+4 + boost", sortValue: 4.5 },
    "Strongest attack, no KO": { text: "+2", sortValue: 2 },
    "Pursuit (you're predicted to switch)": { text: "+3", sortValue: 3 },
    "Sleep moves and Yawn (80%+ accuracy)": { text: "+7 to +9", sortValue: 9 },
    "Smack Down on an airborne target (50% chance)": { text: "+3", sortValue: 3 },
    "Healing (full HP / 90%+)": { text: "-10 / -9", sortValue: -9 },
    "Counter, Mirror Coat (50% chance)": { text: "-10", sortValue: -10 }
  },
  "Stall": {
    "Fast KO": { text: "+9", sortValue: 9 },
    "Slow KO": { text: "+8 or +9", sortValue: 9 },
    "Fake Out (first turn / after)": { text: "+8 / -10", sortValue: 8 },
    "Taunt (if you have a status move)": { text: "+8 or more", sortValue: 8 },
    "Stat-boosting move": { text: "+4", sortValue: 4 },
    "U-turn, Volt Switch, Flip Turn (good time to pivot)": { text: "+9", sortValue: 9 },
    "Set hazard (50% chance of -10 if I have a rapid spinner/defogger/Magic Coat)": { text: "+6", sortValue: 6 },
    "Speed-lowering attack (if applicable)": { text: "+3", sortValue: 3 },
    "Toxic (if you can be poisoned)": { text: "+4", sortValue: 4 },
    "Status move (assumed: status conditions and disruption, e.g. Toxic, Thunder Wave; not setup, hazards or healing)": { text: "+3 + boost", sortValue: 3.5 },
    "Strongest attack, no KO": { text: "+2", sortValue: 2 },
    "Smack Down on an airborne target (50% chance)": { text: "+3", sortValue: 3 },
    "Healing (full HP / 90%+)": { text: "-10 / -9", sortValue: -9 },
    "Counter, Mirror Coat (50% chance)": { text: "-10", sortValue: -10 }
  },
  "Baton Pass support": {
    "Fast KO": { text: "+9", sortValue: 9 },
    "Slow KO": { text: "+3, +8 or +9", sortValue: 9 },
    "Fake Out (first turn / after)": { text: "+8 / -10", sortValue: 8 },
    "Taunt (if you have a status move)": { text: "+8 or more", sortValue: 8 },
    "Stat-boosting move": { text: "+4 to +6, by stat", sortValue: 6 },
    "U-turn, Volt Switch, Flip Turn (good time to pivot)": { text: "+9", sortValue: 9 },
    "Set hazard (50% chance of -10 if I have a rapid spinner/defogger/Magic Coat)": { text: "+6", sortValue: 6 },
    "Speed-lowering attack (if applicable)": { text: "+3", sortValue: 3 },
    "Toxic (if you can be poisoned)": { text: "0", sortValue: 0 },
    "Status move (assumed: status conditions and disruption, e.g. Toxic, Thunder Wave; not setup, hazards or healing)": { text: "+1, if boost is 3+", sortValue: 1 },
    "Strongest attack, no KO": { text: "+2", sortValue: 2 },
    "Smack Down on an airborne target (50% chance)": { text: "+3", sortValue: 3 },
    "Healing (full HP / 90%+)": { text: "-10 / -9", sortValue: -9 },
    "Counter, Mirror Coat (50% chance)": { text: "-10", sortValue: -10 }
  },
  "Cleric": {
    "Fast KO": { text: "+9", sortValue: 9 },
    "Slow KO": { text: "+6, +7 or +9", sortValue: 9 },
    "Fake Out (first turn / after)": { text: "+8 / -10", sortValue: 8 },
    "Taunt (if you have a status move)": { text: "+8 or more", sortValue: 8 },
    "Stat-boosting move": { text: "+4", sortValue: 4 },
    "U-turn, Volt Switch, Flip Turn (good time to pivot)": { text: "+7", sortValue: 7 },
    "Set hazard (50% chance of -10 if I have a rapid spinner/defogger/Magic Coat)": { text: "+6", sortValue: 6 },
    "Speed-lowering attack (if applicable)": { text: "+3", sortValue: 3 },
    "Toxic (if you can be poisoned)": { text: "+4", sortValue: 4 },
    "Status move (assumed: status conditions and disruption, e.g. Toxic, Thunder Wave; not setup, hazards or healing)": { text: "+3 + boost", sortValue: 3.5 },
    "Strongest attack, no KO": { text: "+2", sortValue: 2 },
    "Smack Down on an airborne target (50% chance)": { text: "+3", sortValue: 3 },
    "Healing (full HP / 90%+)": { text: "-10 / -9", sortValue: -9 },
    "Counter, Mirror Coat (50% chance)": { text: "-10", sortValue: -10 }
  },
  "Screens support": {
    "Fast KO": { text: "+9", sortValue: 9 },
    "Slow KO": { text: "+6 or +9", sortValue: 9 },
    "Fake Out (first turn / after)": { text: "+8 / -10", sortValue: 8 },
    "Taunt (if you have a status move)": { text: "+8 or more", sortValue: 8 },
    "Stat-boosting move": { text: "+3", sortValue: 3 },
    "U-turn, Volt Switch, Flip Turn (good time to pivot)": { text: "+7", sortValue: 7 },
    "Set hazard (50% chance of -10 if I have a rapid spinner/defogger/Magic Coat)": { text: "+6", sortValue: 6 },
    "Speed-lowering attack (if applicable)": { text: "+3", sortValue: 3 },
    "Toxic (if you can be poisoned)": { text: "+3", sortValue: 3 },
    "Status move (assumed: status conditions and disruption, e.g. Toxic, Thunder Wave; not setup, hazards or healing)": { text: "+2 + boost", sortValue: 2.5 },
    "Strongest attack, no KO": { text: "+2", sortValue: 2 },
    "Smack Down on an airborne target (50% chance)": { text: "+3", sortValue: 3 },
    "Healing (full HP / 90%+)": { text: "-10 / -9", sortValue: -9 },
    "Counter, Mirror Coat (50% chance)": { text: "-10", sortValue: -10 }
  },
  "Phazing support": {
    "Fast KO": { text: "+9", sortValue: 9 },
    "Slow KO": { text: "+8 or +9", sortValue: 9 },
    "Fake Out (first turn / after)": { text: "+8 / -10", sortValue: 8 },
    "Taunt (if you have a status move)": { text: "+8 or more", sortValue: 8 },
    "Stat-boosting move": { text: "+5, or 0 with a Haze-type move", sortValue: 5 },
    "U-turn, Volt Switch, Flip Turn (good time to pivot)": { text: "+4", sortValue: 4 },
    "Set hazard (50% chance of -10 if I have a rapid spinner/defogger/Magic Coat)": { text: "+6", sortValue: 6 },
    "Speed-lowering attack (if applicable)": { text: "+3", sortValue: 3 },
    "Toxic (if you can be poisoned)": { text: "+5", sortValue: 5 },
    "Status move (assumed: status conditions and disruption, e.g. Toxic, Thunder Wave; not setup, hazards or healing)": { text: "+4 + boost", sortValue: 4.5 },
    "Strongest attack, no KO": { text: "+2", sortValue: 2 },
    "Smack Down on an airborne target (50% chance)": { text: "+3", sortValue: 3 },
    "Healing (full HP / 90%+)": { text: "-10 / -9", sortValue: -9 },
    "Counter, Mirror Coat (50% chance)": { text: "-10", sortValue: -10 }
  },
  "Hazard setter": {
    "Fast KO": { text: "+9", sortValue: 9 },
    "Slow KO": { text: "+3, +6 or +9", sortValue: 9 },
    "Fake Out (first turn / after)": { text: "+8 / -10", sortValue: 8 },
    "Taunt (if you have a status move)": { text: "+8 or more", sortValue: 8 },
    "Stat-boosting move": { text: "+3", sortValue: 3 },
    "U-turn, Volt Switch, Flip Turn (good time to pivot)": { text: "+3", sortValue: 3 },
    "Set hazard (50% chance of -10 if I have a rapid spinner/defogger/Magic Coat)": { text: "+6", sortValue: 6 },
    "Speed-lowering attack (if applicable)": { text: "+3", sortValue: 3 },
    "Toxic (if you can be poisoned)": { text: "+3", sortValue: 3 },
    "Status move (assumed: status conditions and disruption, e.g. Toxic, Thunder Wave; not setup, hazards or healing)": { text: "+3", sortValue: 3 },
    "Strongest attack, no KO": { text: "+2", sortValue: 2 },
    "Smack Down on an airborne target (50% chance)": { text: "+3", sortValue: 3 },
    "Healing (full HP / 90%+)": { text: "-10 / -9", sortValue: -9 },
    "Counter, Mirror Coat (50% chance)": { text: "-10", sortValue: -10 }
  }
}

export const DOUBLES_DAMAGE_TIERS = [
  "12: Spread move, KOs both",
  "11: Spread move, KOs one and is the strongest on the other",
  "10: Spread move, strongest on both, or a KO plus a plain hit",
  "9: Spread move, plain hit on one, strongest on the other",
  "8: Spread move, plain hit on both",
  "6: KOs one",
  "5: Strongest move on one, no KO",
  "4: Hits one"
] as const

export type DoublesDamageTier = typeof DOUBLES_DAMAGE_TIERS[number]

export const DOUBLES_DAMAGE_SCORES: Record<DoublesRole, Record<DoublesDamageTier, RoleScore>> = {
  "All-out attacker": {
    "12: Spread move, KOs both": { text: "+19", sortValue: 19 },
    "11: Spread move, KOs one and is the strongest on the other": { text: "+17", sortValue: 17 },
    "10: Spread move, strongest on both, or a KO plus a plain hit": { text: "+16", sortValue: 16 },
    "9: Spread move, plain hit on one, strongest on the other": { text: "+14", sortValue: 14 },
    "8: Spread move, plain hit on both": { text: "+13", sortValue: 13 },
    "6: KOs one": { text: "+11", sortValue: 11 },
    "5: Strongest move on one, no KO": { text: "+10", sortValue: 10 },
    "4: Hits one": { text: "+9", sortValue: 9 }
  },
  "Setup attacker": {
    "12: Spread move, KOs both": { text: "+19", sortValue: 19 },
    "11: Spread move, KOs one and is the strongest on the other": { text: "+16", sortValue: 16 },
    "10: Spread move, strongest on both, or a KO plus a plain hit": { text: "+15", sortValue: 15 },
    "9: Spread move, plain hit on one, strongest on the other": { text: "+13", sortValue: 13 },
    "8: Spread move, plain hit on both": { text: "+12", sortValue: 12 },
    "6: KOs one": { text: "+11", sortValue: 11 },
    "5: Strongest move on one, no KO": { text: "+9", sortValue: 9 },
    "4: Hits one": { text: "+4", sortValue: 4 }
  },
  "Trick Room attacker": {
    "12: Spread move, KOs both": { text: "+18", sortValue: 18 },
    "11: Spread move, KOs one and is the strongest on the other": { text: "+16", sortValue: 16 },
    "10: Spread move, strongest on both, or a KO plus a plain hit": { text: "+15", sortValue: 15 },
    "9: Spread move, plain hit on one, strongest on the other": { text: "+14", sortValue: 14 },
    "8: Spread move, plain hit on both": { text: "+11", sortValue: 11 },
    "6: KOs one": { text: "+10", sortValue: 10 },
    "5: Strongest move on one, no KO": { text: "+9", sortValue: 9 },
    "4: Hits one": { text: "+3", sortValue: 3 }
  },
  "Trick Room setter": {
    "12: Spread move, KOs both": { text: "+18", sortValue: 18 },
    "11: Spread move, KOs one and is the strongest on the other": { text: "+6", sortValue: 6 },
    "10: Spread move, strongest on both, or a KO plus a plain hit": { text: "+5", sortValue: 5 },
    "9: Spread move, plain hit on one, strongest on the other": { text: "+4", sortValue: 4 },
    "8: Spread move, plain hit on both": { text: "+3", sortValue: 3 },
    "6: KOs one": { text: "+2", sortValue: 2 },
    "5: Strongest move on one, no KO": { text: "+1", sortValue: 1 },
    "4: Hits one": { text: "0", sortValue: 0 }
  },
  "Utility": {
    "12: Spread move, KOs both": { text: "+18", sortValue: 18 },
    "11: Spread move, KOs one and is the strongest on the other": { text: "+9", sortValue: 9 },
    "10: Spread move, strongest on both, or a KO plus a plain hit": { text: "+8", sortValue: 8 },
    "9: Spread move, plain hit on one, strongest on the other": { text: "+3", sortValue: 3 },
    "8: Spread move, plain hit on both": { text: "+2", sortValue: 2 },
    "6: KOs one": { text: "+1", sortValue: 1 },
    "5: Strongest move on one, no KO": { text: "0 (+1 seen in game)", sortValue: 0 },
    "4: Hits one": { text: "0", sortValue: 0 }
  },
  "Phazer": {
    "12: Spread move, KOs both": { text: "+18", sortValue: 18 },
    "11: Spread move, KOs one and is the strongest on the other": { text: "+8", sortValue: 8 },
    "10: Spread move, strongest on both, or a KO plus a plain hit": { text: "+7", sortValue: 7 },
    "9: Spread move, plain hit on one, strongest on the other": { text: "+6", sortValue: 6 },
    "8: Spread move, plain hit on both": { text: "+5", sortValue: 5 },
    "6: KOs one": { text: "+4", sortValue: 4 },
    "5: Strongest move on one, no KO": { text: "0", sortValue: 0 },
    "4: Hits one": { text: "0", sortValue: 0 }
  },
  "Team support": {
    "12: Spread move, KOs both": { text: "+16", sortValue: 16 },
    "11: Spread move, KOs one and is the strongest on the other": { text: "+9", sortValue: 9 },
    "10: Spread move, strongest on both, or a KO plus a plain hit": { text: "+7", sortValue: 7 },
    "9: Spread move, plain hit on one, strongest on the other": { text: "+2", sortValue: 2 },
    "8: Spread move, plain hit on both": { text: "0", sortValue: 0 },
    "6: KOs one": { text: "0", sortValue: 0 },
    "5: Strongest move on one, no KO": { text: "0", sortValue: 0 },
    "4: Hits one": { text: "0", sortValue: 0 }
  }
}

export const DOUBLES_SUPPORT_CATEGORIES = [
  "Fake Out",
  "Protect (from partner's move)",
  "Protect (from your moves)",
  "Wide Guard, Quick Guard",
  "Heal partner",
  "Helping Hand and similar",
  "Trick Room",
  "Tailwind",
  "Aurora Veil",
  "Screens",
  "Weather moves",
  "Sleep moves",
  "Redirection (Follow Me, Rage Powder)",
  "Intimidate pivot",
  "Speed control",
  "Will-O-Wisp",
  "Taunt on a Wide Guard user",
  "Stealth Rock",
  "Entry hazards",
  "Roar, Dragon Tail, Clear Smog (if it can't KO)",
  "Haze",
  "Recovery",
  "One offensive boost",
  "Raise partner's stats",
  "Safeguard, Mist, Lucky Chant",
  "Other status moves"
] as const

export type DoublesSupportCategory = typeof DOUBLES_SUPPORT_CATEGORIES[number]

export const DOUBLES_SUPPORT_SCORES: Record<DoublesRole, Partial<Record<DoublesSupportCategory, RoleScore>>> = {
  "All-out attacker": {
    "Fake Out": { text: "+15", sortValue: 15 },
    "Protect (from partner's move)": { text: "+15", sortValue: 15 },
    "Protect (from your moves)": { text: "+12", sortValue: 12 },
    "Wide Guard, Quick Guard": { text: "+8", sortValue: 8 },
    "Heal partner": { text: "+7", sortValue: 7 },
    "Intimidate pivot": { text: "+18", sortValue: 18 },
    "Raise partner's stats": { text: "+6", sortValue: 6 }
  },
  "Setup attacker": {
    "Fake Out": { text: "+15", sortValue: 15 },
    "Protect (from partner's move)": { text: "+14", sortValue: 14 },
    "Protect (from your moves)": { text: "+10", sortValue: 10 },
    "Wide Guard, Quick Guard": { text: "+3", sortValue: 3 },
    "Heal partner": { text: "+2", sortValue: 2 },
    "Helping Hand and similar": { text: "+1", sortValue: 1 },
    "Tailwind": { text: "+18, if slower", sortValue: 18 },
    "One offensive boost": { text: "+17", sortValue: 17 },
    "Other status moves": { text: "+5 to +8", sortValue: 8 }
  },
  "Trick Room attacker": {
    "Fake Out": { text: "+17", sortValue: 17 },
    "Protect (from partner's move)": { text: "+12", sortValue: 12 },
    "Protect (from your moves)": { text: "+4", sortValue: 4 },
    "Wide Guard, Quick Guard": { text: "+3", sortValue: 3 },
    "Heal partner": { text: "+2", sortValue: 2 },
    "Helping Hand and similar": { text: "+1", sortValue: 1 },
    "Trick Room": { text: "+19", sortValue: 19 },
    "Stealth Rock": { text: "+13", sortValue: 13 },
    "Other status moves": { text: "+5 to +8", sortValue: 8 }
  },
  "Trick Room setter": {
    "Fake Out": { text: "+17", sortValue: 17 },
    "Protect (from partner's move)": { text: "+14", sortValue: 14 },
    "Protect (from your moves)": { text: "+7", sortValue: 7 },
    "Wide Guard, Quick Guard": { text: "+13", sortValue: 13 },
    "Heal partner": { text: "+12", sortValue: 12 },
    "Helping Hand and similar": { text: "+15", sortValue: 15 },
    "Trick Room": { text: "+19", sortValue: 19 },
    "Recovery": { text: "+16", sortValue: 16 },
    "Other status moves": { text: "+8 to +11", sortValue: 11 }
  },
  "Utility": {
    "Fake Out": { text: "+19", sortValue: 19 },
    "Protect (from partner's move)": { text: "+14", sortValue: 14 },
    "Protect (from your moves)": { text: "+10", sortValue: 10 },
    "Wide Guard, Quick Guard": { text: "+12", sortValue: 12 },
    "Heal partner": { text: "+15", sortValue: 15 },
    "Helping Hand and similar": { text: "+13", sortValue: 13 },
    "Tailwind": { text: "+11", sortValue: 11 },
    "Sleep moves": { text: "+17", sortValue: 17 },
    "Redirection (Follow Me, Rage Powder)": { text: "+16", sortValue: 16 },
    "Intimidate pivot": { text: "+16", sortValue: 16 },
    "Speed control": { text: "+11", sortValue: 11 },
    "Will-O-Wisp": { text: "+11", sortValue: 11 },
    "Taunt on a Wide Guard user": { text: "+15", sortValue: 15 },
    "Other status moves": { text: "+4 to +7", sortValue: 7 }
  },
  "Phazer": {
    "Fake Out": { text: "+19", sortValue: 19 },
    "Protect (from partner's move)": { text: "+14", sortValue: 14 },
    "Protect (from your moves)": { text: "+13", sortValue: 13 },
    "Wide Guard, Quick Guard": { text: "+3", sortValue: 3 },
    "Heal partner": { text: "+2", sortValue: 2 },
    "Helping Hand and similar": { text: "+1", sortValue: 1 },
    "Entry hazards": { text: "+17", sortValue: 17 },
    "Roar, Dragon Tail, Clear Smog (if it can't KO)": { text: "+16", sortValue: 16 },
    "Haze": { text: "+15", sortValue: 15 },
    "Other status moves": { text: "+9 to +12", sortValue: 12 }
  },
  "Team support": {
    "Fake Out": { text: "+17", sortValue: 17 },
    "Protect (from partner's move)": { text: "+14", sortValue: 14 },
    "Protect (from your moves)": { text: "+1", sortValue: 1 },
    "Wide Guard, Quick Guard": { text: "+12", sortValue: 12 },
    "Heal partner": { text: "+13", sortValue: 13 },
    "Helping Hand and similar": { text: "+10", sortValue: 10 },
    "Tailwind": { text: "+18", sortValue: 18 },
    "Aurora Veil": { text: "+19", sortValue: 19 },
    "Screens": { text: "+15", sortValue: 15 },
    "Weather moves": { text: "+17", sortValue: 17 },
    "Speed control": { text: "+11", sortValue: 11 },
    "Will-O-Wisp": { text: "+11", sortValue: 11 },
    "Taunt on a Wide Guard user": { text: "+13", sortValue: 13 },
    "Safeguard, Mist, Lucky Chant": { text: "+8", sortValue: 8 },
    "Other status moves": { text: "+3 to +6", sortValue: 6 }
  }
}

export const SINGLES_FOOTNOTES = [
  "Points are added to a move's starting score of 100. \"Boost\" is a value set by the move (Toxic's is 1).",
  "Stat boosts score this way only when boosting is a good idea.",
]

export const DOUBLES_DAMAGE_FOOTNOTES = ["Only the best attack on each target gets this bonus."]

export const DOUBLES_SUPPORT_FOOTNOTES = ["The repo disagrees on the setup attacker's Fake Out (+14 or +15)."]
