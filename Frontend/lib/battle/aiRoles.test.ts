import { describe, expect, test } from "vitest"
import type { Pokemon, PokemonMove, PokemonMoves } from "@/lib/utils/types"
import type { Hazards } from "@/lib/hooks/useBattleField"
import {
  RoleContext, assignDoublesRole, assignSinglesRole, doublesDamageScoreLines, doublesSupportScoreLines,
  moveTags, singlesRoleScoreLines,
} from "@/lib/battle/aiRoles"
import { DOUBLES_DAMAGE_SCORES, DOUBLES_SUPPORT_SCORES, RoleScore, SINGLES_ROLE_SCORES } from "@/lib/battle/roleScoreTables"

const noHazards: Hazards = {
  spikes: 0, tSpikes: 0, sRock: false, reflect: false, lightScreen: false, protect: false, stickyWebs: false,
  leechSeed: false, helpingHand: false, tailWind: false, flowerGift: false, friendGuard: false, auroraVeil: false, switchingOut: false,
}

const attack = (name: string, aiTags: string[] = []): PokemonMove => ({ name, category: "Physical", type: "Normal", accuracy: 100, aiTags })
const status = (name: string, aiTags: string[] = [], accuracy: number | boolean = true): PokemonMove =>
  ({ name, category: "Status", type: "Normal", accuracy: accuracy as number, aiTags })

const mon = (moveset: PokemonMove[], overrides: Partial<Pokemon> = {}): Pokemon => ({
  name: "Testmon",
  moveset,
  ability: { name: "Pressure" },
  item: { name: "None" },
  type1: { name: "Normal" },
  type2: { name: "None" },
  currentHp: 100,
  status: { name: "Healthy", description: [] },
  ...overrides,
} as unknown as Pokemon)

const context = (overrides: Partial<RoleContext> = {}): RoleContext => ({
  ownBench: [],
  ownSlot: 0,
  opposingActives: [mon([attack("Tackle")])],
  opposingHazards: noHazards,
  ownHazards: noHazards,
  ...overrides,
})

const fourAttacks = [attack("Tackle"), attack("Bite"), attack("Ember"), attack("Water Gun")]

describe("assignSinglesRole", () => {
  test("3-4 attacks with no boost or status move is a pure attacker", () => {
    expect(assignSinglesRole(mon(fourAttacks), context())).toBe("Pure attacker")
  })

  test("a guaranteed-boost attack makes a setup stats sweeper", () => {
    const moves = [attack("Power-Up Punch", ["statBoost", "offensiveBoost"]), attack("Tackle"), attack("Bite")]
    expect(assignSinglesRole(mon(moves), context())).toBe("Setup stats sweeper")
  })

  test("two attacks plus a status move is a setup status sweeper, and with exactly two attacks Roar counts", () => {
    expect(assignSinglesRole(mon([attack("Tackle"), attack("Bite"), status("Toxic", ["statusMove", "toxic"])]), context())).toBe("Setup status sweeper")
    expect(assignSinglesRole(mon([attack("Tackle"), attack("Bite"), status("Roar", ["forceSwitch"])]), context())).toBe("Setup status sweeper")
  })

  test("Baton Pass needs another usable Pokemon to pass to", () => {
    const passer = mon([status("Baton Pass", ["batonPass"]), attack("Tackle"), attack("Bite")])
    const faintedPartner = mon([], { currentHp: 0, status: { name: "Fainted", description: [] } })
    expect(assignSinglesRole(passer, context({ ownBench: [passer, mon([])] }))).toBe("Baton Pass support")
    expect(assignSinglesRole(passer, context({ ownBench: [passer, faintedPartner] }))).not.toBe("Baton Pass support")
  })

  test("the game's check order wins: Cleric before a Choice item, trapping before a Choice item", () => {
    const choiceScarf = { item: { name: "Choice Scarf" } } as Partial<Pokemon>
    expect(assignSinglesRole(mon([...fourAttacks.slice(0, 3), status("Wish", ["cleric", "recovery"])], choiceScarf), context())).toBe("Cleric")
    expect(assignSinglesRole(mon([...fourAttacks.slice(0, 3), status("Mean Look", ["trapping", "statusMove"])], choiceScarf), context())).toBe("Stall")
    expect(assignSinglesRole(mon([status("Swords Dance", ["statBoost"]), ...fourAttacks.slice(0, 3)], choiceScarf), context())).toBe("Pure attacker")
  })

  test("Aurora Veil only makes a screens user while Veil is down on the AI's side", () => {
    const veil = mon([status("Aurora Veil", ["auroraVeil"]), ...fourAttacks.slice(0, 3)])
    expect(assignSinglesRole(veil, context())).toBe("Screens support")
    expect(assignSinglesRole(veil, context({ ownHazards: { ...noHazards, auroraVeil: true } }))).toBe("Pure attacker")
  })

  test("a hazard setter stops being one once its hazards are fully set on your side", () => {
    const setter = mon([status("Stealth Rock", ["entryHazard", "stealthRock"]), ...fourAttacks.slice(0, 3)])
    expect(assignSinglesRole(setter, context())).toBe("Hazard setter")
    expect(assignSinglesRole(setter, context({ opposingHazards: { ...noHazards, sRock: true } }))).toBe("Pure attacker")
  })

  test("hazards plus Roar is phazing support, not a hazard setter", () => {
    expect(assignSinglesRole(mon([status("Spikes", ["entryHazard"]), status("Roar", ["forceSwitch"]), attack("Tackle")]), context())).toBe("Phazing support")
  })
})

describe("assignDoublesRole", () => {
  test("Fake Out and Nuzzle are not attacks", () => {
    const moves = [attack("Fake Out", ["fakeOut"]), attack("Tackle"), attack("Bite"), attack("Ember")]
    expect(assignDoublesRole(mon(moves), context())).toBe("Setup attacker")
  })

  test("Trick Room with one attack sets it; with two attacks, or a Trick Room item, it attacks", () => {
    expect(assignDoublesRole(mon([status("Trick Room", ["trickRoom"]), attack("Tackle")]), context())).toBe("Trick Room setter")
    expect(assignDoublesRole(mon([status("Trick Room", ["trickRoom"]), attack("Tackle"), attack("Bite")]), context())).toBe("Trick Room attacker")
    expect(assignDoublesRole(mon(fourAttacks, { item: { name: "Iron Ball" } } as Partial<Pokemon>), context())).toBe("Trick Room attacker")
  })

  test("Fake Out with Intimidate is utility", () => {
    const moves = [attack("Fake Out", ["fakeOut"]), ...fourAttacks.slice(0, 3)]
    expect(assignDoublesRole(mon(moves, { ability: { name: "Intimidate" } } as Partial<Pokemon>), context())).toBe("Utility")
  })

  test("a phazer becomes a setup attacker with 3 attacks", () => {
    expect(assignDoublesRole(mon([status("Haze", ["haze"]), attack("Tackle")]), context())).toBe("Phazer")
    expect(assignDoublesRole(mon([status("Haze", ["haze"]), ...fourAttacks.slice(0, 3)]), context())).toBe("Setup attacker")
  })

  test("4 attacks, or 3 plus Protect, is all-out; a guaranteed-boost attack still counts once", () => {
    expect(assignDoublesRole(mon(fourAttacks), context())).toBe("All-out attacker")
    expect(assignDoublesRole(mon([status("Protect", ["protect"]), ...fourAttacks.slice(0, 3)]), context())).toBe("All-out attacker")
    const withBoostAttack = [attack("Power-Up Punch", ["statBoost", "offensiveBoost"]), ...fourAttacks.slice(0, 3)]
    expect(assignDoublesRole(mon(withBoostAttack), context())).toBe("All-out attacker")
  })

  test("attacks plus offensive boost moves totalling 3 is a setup attacker", () => {
    expect(assignDoublesRole(mon([status("Swords Dance", ["statBoost", "offensiveBoost"]), attack("Tackle"), attack("Bite")]), context())).toBe("Setup attacker")
  })

  test("Tailwind with few attacks is team support, and anything else defaults to utility", () => {
    expect(assignDoublesRole(mon([status("Tailwind", ["tailwind"]), attack("Tackle")]), context())).toBe("Team support")
    expect(assignDoublesRole(mon([status("Substitute"), attack("Tackle")]), context())).toBe("Utility")
  })
})

describe("singlesRoleScoreLines", () => {
  test("only the universal categories means no card at all", () => {
    expect(singlesRoleScoreLines(mon(fourAttacks), "Pure attacker", context())).toBeNull()
  })

  test("a situational move adds its category to the universal ones, highest score first", () => {
    const moves = [attack("U-turn", ["pivot"]), ...fourAttacks.slice(0, 3)]
    const lines = singlesRoleScoreLines(mon(moves), "Setup stats sweeper", context())
    expect(lines?.map(line => line.label)).toEqual([
      "Fast KO",
      "U-turn, Volt Switch, Flip Turn (good time to pivot)",
      "Slow KO",
      "Strongest attack, no KO",
    ])
    expect(lines?.[1].score).toBe("+9")
  })

  test("Toxic shows only when your active can be poisoned", () => {
    const toxicUser = mon([status("Toxic", ["statusMove", "toxic"]), ...fourAttacks.slice(0, 2)])
    const steel = mon([attack("Tackle")], { type1: { name: "Steel" } } as Partial<Pokemon>)
    const labels = (yourActive: Pokemon) =>
      singlesRoleScoreLines(toxicUser, "Setup status sweeper", context({ opposingActives: [yourActive] }))?.map(line => line.label) ?? []
    expect(labels(mon([attack("Tackle")]))).toContain("Toxic (if you can be poisoned)")
    expect(labels(steel)).not.toContain("Toxic (if you can be poisoned)")
  })

  test("a blank cell for the role leaves the category out even when the move is there", () => {
    const sleeper = mon([status("Spore", ["sleep", "statusMove"], 100), ...fourAttacks.slice(0, 2)])
    const labels = singlesRoleScoreLines(sleeper, "Pure attacker", context())?.map(line => line.label) ?? []
    expect(labels).not.toContain("Sleep moves and Yawn (80%+ accuracy)")
    expect(labels).toContain("Status move (assumed: status conditions and disruption, e.g. Toxic, Thunder Wave; not setup, hazards or healing)")
  })
})

describe("doublesDamageScoreLines", () => {
  test("lists every damage tier highest first, with 'None' as 0", () => {
    const lines = doublesDamageScoreLines("Team support")
    expect(lines).toHaveLength(8)
    expect(lines[0]).toMatchObject({ label: "12: Spread move, KOs both", score: "+16" })
    expect(lines.at(-1)?.score).toBe("0")
  })
})

describe("doublesSupportScoreLines", () => {
  test("shows only the categories this Pokemon's moves meet, highest first", () => {
    const moves = [attack("Fake Out", ["fakeOut"]), status("Protect", ["protect"]), attack("Tackle"), attack("Bite")]
    const lines = doublesSupportScoreLines(mon(moves), "All-out attacker", context())
    expect(lines?.map(line => `${line.label} ${line.score}`)).toEqual([
      "Fake Out +15",
      "Protect (from partner's move) +15",
      "Protect (from your moves) +12",
    ])
  })

  test("with nothing that applies there is no card", () => {
    expect(doublesSupportScoreLines(mon(fourAttacks), "All-out attacker", context())).toBeNull()
  })
})

describe("moveTags", () => {
  test("falls back to the loaded move list when a cached move has no tags", () => {
    const options = { icywind: { name: "Icy Wind", aiTags: ["speedDrop"] } } as unknown as PokemonMoves
    expect(moveTags({ name: "Icy Wind" }, options)).toEqual(["speedDrop"])
    expect(moveTags({ name: "Icy Wind", aiTags: ["protect"] }, options)).toEqual(["protect"])
    expect(moveTags({ name: "Tackle" }, options)).toEqual([])
  })
})

describe("role score table text", () => {
  test("every score reads as a plain +x, never with a trailing \" + boost\"", () => {
    const tables: Record<string, Partial<Record<string, RoleScore>>>[] = [SINGLES_ROLE_SCORES, DOUBLES_DAMAGE_SCORES, DOUBLES_SUPPORT_SCORES]
    const texts = tables
      .flatMap((table) => Object.values(table))
      .flatMap((row) => Object.values(row ?? {}))
      .map((score) => score?.text ?? "")
    expect(texts.length).toBeGreaterThan(0)
    expect(texts.filter((text) => text.includes("+ boost"))).toEqual([])
  })
})
