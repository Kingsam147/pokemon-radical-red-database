// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import type { Pokemon } from "@/lib/utils/types"
import type { SwitchInScores } from "@/lib/hooks/useSwitchInScores"
import TeamBench from "@/components/teamBench"

vi.mock("@/components/PokemonEditor/pokemonEditor", () => ({
  default: (props: { player: number, slotIndex: number, switchInScore?: number | null }) => (
    <p data-testid={`editor-p${props.player}-${props.slotIndex}`}>
      {props.switchInScore === undefined ? "no score prop" : String(props.switchInScore)}
    </p>
  ),
}))

afterEach(cleanup)

const benchMon = (name: string): Pokemon => ({
  name,
  ID: 1,
  level: 50,
  sprite: "",
  gender: "N",
  status: { name: "Healthy" },
  ability: { name: "Pressure", description: "", toggle: false, toggledOn: false },
  item: { name: "None" },
} as unknown as Pokemon)

const hazards = {
  spikes: 0, tSpikes: 0, sRock: false, reflect: false, lightScreen: false, protect: false, stickyWebs: false,
  leechSeed: false, helpingHand: false, tailWind: false, flowerGift: false, friendGuard: false, auroraVeil: false, switchingOut: false,
}

const renderBench = (options: {
  player: 1 | 2
  battleMode: "singles" | "doubles"
  bench: (Pokemon | null)[]
  switchInScores?: SwitchInScores
}) => {
  const noop = () => {}
  return render(
    <TeamBench
      player={options.player}
      teamNames={[]}
      selectedTeamIndex=""
      bench={options.bench}
      player1Bench={[]}
      player2Bench={options.bench}
      activeIndices={options.battleMode === "doubles" ? [0, 1] : [0]}
      battleMode={options.battleMode}
      doublesType="None"
      p1Hazards={hazards}
      p2Hazards={hazards}
      activeEffects={[]}
      natureOptions={{}}
      itemOptions={{}}
      statusOptions={{}}
      allMoveOptions={{}}
      restrictedMode={false}
      onTeamChange={noop}
      onDragStart={noop}
      onDragOver={noop}
      onDropOnBench={noop}
      onRemoveFromBench={noop}
      toggleHazard={noop}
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
      faintPokemon={noop}
      switchInScores={options.switchInScores}
    />,
  )
}

const badgeTextsPerBenchMon = (container: HTMLElement) =>
  Array.from(container.querySelectorAll(".team-bench-switch-in-badges")).map((group) =>
    Array.from(group.children).map((badge) => badge.textContent))

describe("TeamBench switch-in badges", () => {
  test("in singles each enemy bench Pokemon shows exactly one badge with its score", () => {
    const view = renderBench({
      player: 2,
      battleMode: "singles",
      bench: [benchMon("Gyarados"), benchMon("Ferrothorn")],
      switchInScores: [[16], [33]],
    })
    expect(badgeTextsPerBenchMon(view.container)).toEqual([["16"], ["33"]])
  })

  test("in doubles each enemy bench Pokemon shows one badge per player active, in slot order", () => {
    const view = renderBench({
      player: 2,
      battleMode: "doubles",
      bench: [benchMon("Gyarados"), benchMon("Ferrothorn"), benchMon("Toxapex")],
      switchInScores: [[2, 14], [33, 0], [17, 15]],
    })
    expect(badgeTextsPerBenchMon(view.container)).toEqual([["2", "14"], ["33", "0"], ["17", "15"]])
    expect(screen.getAllByTitle("Switch-in score vs your active in slot 2")).toHaveLength(3)
  })

  test("each enemy active card receives the higher of its two doubles scores", () => {
    renderBench({
      player: 2,
      battleMode: "doubles",
      bench: [benchMon("Gyarados"), benchMon("Ferrothorn")],
      switchInScores: [[2, 14], [33, 0]],
    })
    expect(screen.getByTestId("editor-p2-0").textContent).toBe("14")
    expect(screen.getByTestId("editor-p2-1").textContent).toBe("33")
  })

  test("a score that is not ready yet shows a dash on the badge and reaches the active card as null", () => {
    const view = renderBench({
      player: 2,
      battleMode: "doubles",
      bench: [benchMon("Gyarados"), benchMon("Ferrothorn")],
      switchInScores: [[null, null], [null, 5]],
    })
    expect(badgeTextsPerBenchMon(view.container)).toEqual([["–", "–"], ["–", "5"]])
    expect(screen.getByTestId("editor-p2-0").textContent).toBe("null")
    expect(screen.getByTestId("editor-p2-1").textContent).toBe("5")
  })

  test("an enemy bench with no scores computed yet still shows one dash badge per Pokemon", () => {
    const view = renderBench({ player: 2, battleMode: "singles", bench: [benchMon("Gyarados")] })
    expect(badgeTextsPerBenchMon(view.container)).toEqual([["–"]])
  })

  test("the player's own bench never shows switch-in badges", () => {
    const view = renderBench({
      player: 1,
      battleMode: "doubles",
      bench: [benchMon("Garchomp"), benchMon("Rotom-Wash")],
      switchInScores: [[10, 10], [10, 10]],
    })
    expect(badgeTextsPerBenchMon(view.container)).toEqual([])
  })
})

describe("TeamBench watch-out reminder", () => {
  afterEach(() => vi.unstubAllGlobals())

  const reminders = [
    "Explosion move", "Set-up move", "Speed control move", "They only have bad moves",
    "Hazard move", "Knock Off", "Absorbing ability",
  ]

  test("only the enemy side shows the reminder heading", () => {
    renderBench({ player: 2, battleMode: "singles", bench: [] })
    expect(screen.getByText("Things to Watch out for")).toBeTruthy()
    cleanup()
    renderBench({ player: 1, battleMode: "singles", bench: [] })
    expect(screen.queryByText("Things to Watch out for")).toBeNull()
  })

  test("the reminder list stays hidden until the heading is focused, then lists every reminder", () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
    renderBench({ player: 2, battleMode: "singles", bench: [] })
    expect(screen.queryByText("Knock Off")).toBeNull()
    act(() => screen.getByText("Things to Watch out for").focus())
    for (const reminder of reminders) expect(screen.getAllByText(reminder).length).toBeGreaterThan(0)
  })
})
