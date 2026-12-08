import { describe, test, expect } from "vitest"
import { applyItemConsumed, applyMoveChanges, isPokemonInBench, resolveSelectedMove } from "@/lib/hooks/useBench"
import { formatPokemonForAPI } from "@/lib/utils/formatters"
import { GUEST_STARTER_PIKACHU_FIXTURE } from "@/lib/data/guestStarterPikachuFixture"
import type { Pokemon, PokemonMoves } from "@/lib/utils/types"

const stub = (overrides: Partial<Pokemon>) => ({ ID: "25", name: "Pikachu", ...overrides }) as unknown as Pokemon

describe("isPokemonInBench", () => {
  test("boxKey match reports the exact box slot as benched", () => {
    const bench = [stub({ boxKey: "guestStarterPikachu" }), null, null, null, null, null]
    const clickedCard = stub({ boxKey: "guestStarterPikachu" })
    expect(isPokemonInBench(bench, clickedCard, "guestStarterPikachu")).toBe(true)
  })

  test(
    "a freshly imported Pokemon of the same species as an already-benched one is not " +
    "reported as benched, when matched by boxKey (regression: teamCrud silent Add/Remove flip)",
    () => {
      const bench = [stub({ boxKey: "guestStarterPikachu" }), null, null, null, null, null]
      const freshlyImportedCard = stub({ boxKey: "Pikachu" })
      expect(isPokemonInBench(bench, freshlyImportedCard, "Pikachu")).toBe(false)
    },
  )

  test("an unrelated species is never reported as benched", () => {
    const bench = [stub({ ID: "1", name: "Bulbasaur", boxKey: "Bulbasaur" }), null, null, null, null, null]
    expect(isPokemonInBench(bench, stub({ boxKey: "Pikachu" }), "Pikachu")).toBe(false)
  })

  test("without a boxKey, falls back to matching by species ID (legacy behavior)", () => {
    const bench = [stub({ ID: "25" }), null, null, null, null, null]
    expect(isPokemonInBench(bench, stub({ ID: "25" }))).toBe(true)
    expect(isPokemonInBench(bench, stub({ ID: "1", name: "Bulbasaur" }))).toBe(false)
  })

  test("an empty bench never reports anything as benched", () => {
    const bench: (Pokemon | null)[] = [null, null, null, null, null, null]
    expect(isPokemonInBench(bench, stub({ boxKey: "Pikachu" }), "Pikachu")).toBe(false)
  })
})

describe("resolveSelectedMove", () => {
  // Keyed the way the moves collection is: lowercased name with non-alphanumerics stripped.
  const movesOptions: PokemonMoves = {
    thunderbolt: { name: "Thunderbolt", type: "Electric", category: "Special" },
    surf: { name: "Surf", type: "Water", category: "Special" },
    uturn: { name: "U-turn", type: "Bug", category: "Physical" },
    none: { name: "None" },
  }
  const pikachu = stub({ allMoves: [{ name: "Thunderbolt", type: "Electric", category: "Special", fromPreEvolution: true }] })

  test("a move outside the Pokemon's learnset resolves from the full move list (Restricted Mode off)", () => {
    expect(resolveSelectedMove(pikachu, "Surf", movesOptions)?.name).toBe("Surf")
  })

  test("a move name with punctuation is found under its normalized key", () => {
    expect(resolveSelectedMove(pikachu, "U-turn", movesOptions)?.name).toBe("U-turn")
  })

  test("a learnset move keeps its pre-evolution flag rather than the plain full-list copy", () => {
    expect(resolveSelectedMove(pikachu, "Thunderbolt", movesOptions)?.fromPreEvolution).toBe(true)
  })

  test("picking None clears the slot instead of being ignored", () => {
    expect(resolveSelectedMove(pikachu, "None", movesOptions)?.name).toBe("None")
  })

  test("a Pokemon whose learnset was never hydrated (enemy Pokemon) can still take any move", () => {
    expect(resolveSelectedMove(stub({ allMoves: [] }), "Surf", movesOptions)?.name).toBe("Surf")
  })

  test("an unknown move name resolves to nothing so the current move is kept", () => {
    expect(resolveSelectedMove(pikachu, "Not A Move", movesOptions)).toBeUndefined()
  })
})

describe("applyMoveChanges", () => {
  const movesOptions: PokemonMoves = {
    bulletseed: { name: "Bullet Seed", type: "Grass", category: "Physical", basePower: 25, multihit: [2, 5] },
    thunderbolt: { name: "Thunderbolt", type: "Electric", category: "Special", basePower: 90 },
  }
  const holder = stub({ allMoves: [], moveset: [{ ...movesOptions.bulletseed }, { ...movesOptions.thunderbolt }] })

  test("a typed base power, type, and hit count stack on the same move and are flagged as edited", () => {
    let moveset = applyMoveChanges(holder, 0, { basePower: 40 }, movesOptions)
    moveset = applyMoveChanges({ ...holder, moveset }, 0, { type: "Fire" }, movesOptions)
    moveset = applyMoveChanges({ ...holder, moveset }, 0, { hits: 5 }, movesOptions)
    expect(moveset[0]).toMatchObject({ name: "Bullet Seed", basePower: 40, basePowerEdited: true, type: "Fire", hits: 5 })
  })

  test("swapping to another move drops every temporary override", () => {
    const edited = applyMoveChanges(holder, 0, { basePower: 40, type: "Fire", hits: 5 }, movesOptions)
    const swapped = applyMoveChanges({ ...holder, moveset: edited }, 0, { name: "Thunderbolt" }, movesOptions)
    expect(swapped[0]).toEqual(movesOptions.thunderbolt)
  })

  test("only the targeted move slot changes", () => {
    const moveset = applyMoveChanges(holder, 1, { basePower: 120 }, movesOptions)
    expect(moveset[0]).toBe(holder.moveset[0])
    expect(moveset[1].basePower).toBe(120)
  })
})

describe("applyItemConsumed", () => {
  const unburden = { name: "Unburden", description: "", toggle: true, toggledOn: false }

  test("losing the item switches Unburden on and getting it back switches it off", () => {
    const holder = { ...GUEST_STARTER_PIKACHU_FIXTURE, ability: unburden }
    const consumed = applyItemConsumed(holder, true)
    expect(consumed.ability.toggledOn).toBe(true)
    expect(applyItemConsumed(consumed, false).ability.toggledOn).toBe(false)
  })

  test("an ability other than Unburden keeps its own toggle state", () => {
    const quillRush = { ...GUEST_STARTER_PIKACHU_FIXTURE, ability: { ...unburden, name: "Quill Rush" } }
    expect(applyItemConsumed(quillRush, true).ability.toggledOn).toBe(false)
  })

  test("the calc sees no item while consumed but the real item stays selected", () => {
    const consumed = applyItemConsumed(GUEST_STARTER_PIKACHU_FIXTURE, true)
    expect(consumed.item.name).toBe("Light Ball")
    expect(formatPokemonForAPI(consumed).item).toBe("None")
    expect(formatPokemonForAPI(applyItemConsumed(consumed, false)).item).toBe("Light Ball")
  })
})
