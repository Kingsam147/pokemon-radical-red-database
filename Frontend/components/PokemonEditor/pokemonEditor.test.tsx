// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import { GUEST_STARTER_PIKACHU_FIXTURE } from "@/lib/data/guestStarterPikachuFixture"
import PokemonEditor from "@/components/PokemonEditor/pokemonEditor"

vi.mock("@auth0/auth0-react", () => ({ useAuth0: () => ({ isAuthenticated: false }) }))
vi.mock("@/lib/api/runCalcs", () => ({ runCalc: vi.fn(), runAllCalcs: vi.fn(), resolveDefenderSlot: () => 0 }))
vi.mock("@/lib/api/misc", () => ({ fetchTypeInteractions: () => new Promise(() => {}) }))
vi.mock("@/lib/api/session", () => ({ activateSession: vi.fn(), patchSession: vi.fn(), saveSession: vi.fn() }))

afterEach(cleanup)

const hazards = {
  spikes: 0, tSpikes: 0, sRock: false, reflect: false, lightScreen: false, protect: false, stickyWebs: false,
  leechSeed: false, helpingHand: false, tailWind: false, flowerGift: false, friendGuard: false, auroraVeil: false, switchingOut: false,
}

const renderEditor = (player: 1 | 2, switchInScore?: number | null) => {
  const noop = () => {}
  return render(
    <PokemonEditor
      pokemon={GUEST_STARTER_PIKACHU_FIXTURE}
      player={player}
      slotIndex={0}
      battleMode="singles"
      doublesType="None"
      toggleHazard={noop}
      p1Hazards={hazards}
      p2Hazards={hazards}
      activeEffects={[]}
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
