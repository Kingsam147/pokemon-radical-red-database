import { describe, expect, test } from "vitest"
import type { Pokemon, PokemonMove } from "@/lib/utils/types"
import {
  AppliedMoveAvailability,
  MoveAvailabilitySettings,
  moveAvailabilityKey,
  moveAvailabilityRequestFor,
  slotsNeedingMoveAvailability,
} from "@/lib/hooks/useLiveMoveAvailability"

const settings: MoveAvailabilitySettings = { checkedTMs: ["Thunderbolt", "Dig"], tutorTier: 1, eggMoves: false }

const mon = (overrides: Partial<Pokemon> = {}): Pokemon => ({
  name: "Pikachu",
  level: 30,
  form: { formName: "Pikachu" },
  allMoves: [],
  ...overrides,
} as unknown as Pokemon)

const keyFor = (pokemon: Pokemon, withSettings: MoveAvailabilitySettings = settings) =>
  moveAvailabilityKey(moveAvailabilityRequestFor(pokemon, withSettings)!)

describe("moveAvailabilityRequestFor", () => {
  test("sends the Pokemon's species, form and level with the player's current checklist", () => {
    expect(moveAvailabilityRequestFor(mon({ form: { formName: "Pikachu-Alola" } as Pokemon["form"] }), settings)).toEqual({
      species: "Pikachu", form: "Pikachu-Alola", level: 30,
      checkedTMs: ["Thunderbolt", "Dig"], tutorTier: 1, eggMoves: false,
    })
  })

  test("skips a level that is mid-edit or out of range, which the backend would reject", () => {
    expect(moveAvailabilityRequestFor(mon({ level: 0 }), settings)).toBeNull()
    expect(moveAvailabilityRequestFor(mon({ level: Number.NaN }), settings)).toBeNull()
    expect(moveAvailabilityRequestFor(mon({ level: 101 }), settings)).toBeNull()
  })
})

describe("moveAvailabilityKey", () => {
  test("changes whenever level, form, TM checklist, tutor tier or the egg-move box changes", () => {
    const base = keyFor(mon())
    expect(keyFor(mon({ level: 31 }))).not.toBe(base)
    expect(keyFor(mon({ form: { formName: "Pikachu-Alola" } as Pokemon["form"] }))).not.toBe(base)
    expect(keyFor(mon(), { ...settings, checkedTMs: ["Thunderbolt"] })).not.toBe(base)
    expect(keyFor(mon(), { ...settings, tutorTier: 2 })).not.toBe(base)
    expect(keyFor(mon(), { ...settings, eggMoves: true })).not.toBe(base)
  })

  test("ignores the order TMs were checked in", () => {
    expect(keyFor(mon(), { ...settings, checkedTMs: ["Dig", "Thunderbolt"] })).toBe(keyFor(mon()))
  })
})

describe("slotsNeedingMoveAvailability", () => {
  const rebuiltList: PokemonMove[] = [{ name: "Thunderbolt" }]

  test("a newly benched Pokemon needs its list built; empty slots are skipped", () => {
    const refreshes = slotsNeedingMoveAvailability([null, mon(), null], settings, [])
    expect(refreshes.map((refresh) => refresh.slot)).toEqual([1])
  })

  test("a Pokemon whose list was already built for the current settings is left alone", () => {
    const pokemon = mon({ allMoves: rebuiltList })
    const applied: AppliedMoveAvailability[] = [{ key: keyFor(pokemon), allMoves: rebuiltList }]
    expect(slotsNeedingMoveAvailability([pokemon], settings, applied)).toEqual([])
  })

  test("checking a new TM rebuilds every benched Pokemon's list", () => {
    const first = mon({ allMoves: rebuiltList })
    const second = mon({ name: "Raichu", form: { formName: "Raichu" } as Pokemon["form"], allMoves: rebuiltList })
    const applied: AppliedMoveAvailability[] = [
      { key: keyFor(first), allMoves: rebuiltList },
      { key: keyFor(second), allMoves: rebuiltList },
    ]
    const newSettings = { ...settings, checkedTMs: [...settings.checkedTMs, "Surf"] }
    expect(slotsNeedingMoveAvailability([first, second], newSettings, applied).map((refresh) => refresh.slot)).toEqual([0, 1])
  })

  test("a list replaced from elsewhere (loaded team, form data, starter fixture) is rebuilt even with unchanged settings", () => {
    const pokemon = mon({ allMoves: [{ name: "Brick Break" }] })
    const applied: AppliedMoveAvailability[] = [{ key: keyFor(pokemon), allMoves: rebuiltList }]
    expect(slotsNeedingMoveAvailability([pokemon], settings, applied).map((refresh) => refresh.slot)).toEqual([0])
  })
})
