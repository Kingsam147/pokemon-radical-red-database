// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { GUEST_STARTER_PIKACHU_FIXTURE } from "@/lib/data/guestStarterPikachuFixture"
import PokemonEditor from "@/components/PokemonEditor/pokemonEditor"
import type { Pokemon } from "@/lib/utils/types"

vi.mock("@auth0/auth0-react", () => ({ useAuth0: () => ({ isAuthenticated: false }) }))
vi.mock("@/lib/api/runCalcs", () => ({ runCalc: vi.fn(), runAllCalcs: vi.fn(), resolveDefenderSlot: () => 0 }))
vi.mock("@/lib/api/misc", () => ({ fetchTypeInteractions: () => new Promise(() => {}) }))
vi.mock("@/lib/api/session", () => ({ activateSession: vi.fn(), patchSession: vi.fn(), saveSession: vi.fn() }))

afterEach(cleanup)

const hazards = {
  spikes: 0, tSpikes: 0, sRock: false, reflect: false, lightScreen: false, protect: false, stickyWebs: false,
  leechSeed: false, helpingHand: false, tailWind: false, flowerGift: false, friendGuard: false, auroraVeil: false, switchingOut: false,
}

const renderEditor = (
  player: 1 | 2,
  switchInScore?: number | null,
  pokemon: Pokemon = GUEST_STARTER_PIKACHU_FIXTURE,
  activeEffects: string[] = [],
) => {
  const noop = () => {}
  return render(
    <PokemonEditor
      pokemon={pokemon}
      player={player}
      slotIndex={0}
      battleMode="singles"
      doublesType="None"
      toggleHazard={noop}
      p1Hazards={hazards}
      p2Hazards={hazards}
      activeEffects={activeEffects}
      natureOptions={{}}
      itemOptions={{}}
      statusOptions={{}}
      allMoveOptions={{}}
      restrictedMode={false}
      player1Bench={[GUEST_STARTER_PIKACHU_FIXTURE]}
      player2Bench={[GUEST_STARTER_PIKACHU_FIXTURE]}
      faintPokemon={noop}
      switchInScore={switchInScore}
      updatePokemonForm={noop}
      updatePokemonHp={noop}
      updatePokemonStatus={noop}
      updatePokemonNature={noop}
      updatePokemonItem={noop}
      updatePokemonAbility={noop}
      updateAbilityToggle={noop}
      updatePokemonMove={noop}
      updatePokemonGender={noop}
      updatePokemonStat={noop}
      updatePokemonLevel={noop}
    />,
  )
}

describe("PokemonEditor switch-in score label", () => {
  test("an enemy active card shows the score it is given", () => {
    renderEditor(2, 17)
    expect(screen.getByText("Switch-in Score: 17")).toBeTruthy()
  })

  test("an enemy active card shows a dash while its score is not ready", () => {
    renderEditor(2, null)
    expect(screen.getByText("Switch-in Score: –")).toBeTruthy()
  })

  test("the player's own active card has no switch-in label", () => {
    renderEditor(1, 17)
    expect(screen.queryByText(/Switch-in Score/)).toBeNull()
  })
})

describe("PokemonEditor status effect on the Final stats", () => {
  // The fixture Pikachu holds Light Ball, which doubles Atk and SpA.
  const withStatus = (name: string): Pokemon => ({ ...GUEST_STARTER_PIKACHU_FIXTURE, status: { name, description: [] } })
  const final = GUEST_STARTER_PIKACHU_FIXTURE.finalStats

  test("paralysis shows Speed halved in its status color", () => {
    renderEditor(1, null, withStatus("Paralysis"))
    const cell = screen.getByTitle("Halved by Paralysis")
    expect(cell.textContent).toBe(String(Math.floor(final.Spe / 2)))
    expect(cell.className).toContain("pokemon-editor-final-stat-paralysis")
  })

  test.each([
    ["Burn", "Atk", "pokemon-editor-final-stat-burn", "Halved by Burn · Boosted by Light Ball (×2)"],
    ["Freeze", "SpA", "pokemon-editor-final-stat-frostbite", "Halved by Frostbite · Boosted by Light Ball (×2)"],
  ] as const)("%s halving a Light Ball stat shows the net value in the status color with both causes", (status, stat, className, tooltip) => {
    renderEditor(1, null, withStatus(status))
    const cell = screen.getByTitle(tooltip)
    expect(cell.textContent).toBe(String(Math.floor(final[stat] * 2 * 0.5)))
    expect(cell.className).toContain(className)
    expect(cell.className).not.toContain("pokemon-editor-final-stat-boosted")
  })

  test("a healthy Pokemon shows no status color", () => {
    renderEditor(1, null, withStatus("Healthy"))
    expect(screen.queryByTitle(/Halved by/)).toBeNull()
  })
})

describe("PokemonEditor item and ability boosts on the Final stats", () => {
  const final = GUEST_STARTER_PIKACHU_FIXTURE.finalStats

  test("Light Ball doubles Atk and SpA and shows them in purple", () => {
    renderEditor(1, null)
    const boostedCells = screen.getAllByTitle("Boosted by Light Ball (×2)")
    expect(boostedCells.map(cell => cell.textContent)).toEqual([String(final.Atk * 2), String(final.SpA * 2)])
    for (const cell of boostedCells) expect(cell.className).toContain("pokemon-editor-final-stat-boosted")
  })

  test("stats with nothing boosting them stay uncolored", () => {
    renderEditor(1, null, { ...GUEST_STARTER_PIKACHU_FIXTURE, item: { ...GUEST_STARTER_PIKACHU_FIXTURE.item, name: "None" } })
    expect(screen.queryByTitle(/Boosted by/)).toBeNull()
    expect(document.querySelector(".pokemon-editor-final-stat-boosted")).toBeNull()
  })

  test("a weather ability only boosts while its weather is active", () => {
    const chlorophyll: Pokemon = {
      ...GUEST_STARTER_PIKACHU_FIXTURE,
      item: { ...GUEST_STARTER_PIKACHU_FIXTURE.item, name: "None" },
      ability: { ...GUEST_STARTER_PIKACHU_FIXTURE.ability, name: "Chlorophyll" },
    }
    renderEditor(1, null, chlorophyll)
    expect(screen.queryByTitle(/Boosted by Chlorophyll/)).toBeNull()
    cleanup()
    renderEditor(1, null, chlorophyll, ["Sun"])
    expect(screen.getByTitle("Boosted by Chlorophyll (×2)").textContent).toBe(String(final.Spe * 2))
  })
})
