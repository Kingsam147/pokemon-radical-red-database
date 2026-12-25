// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest"
import type { ComponentProps } from "react"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { GUEST_STARTER_PIKACHU_FIXTURE } from "@/lib/data/guestStarterPikachuFixture"
import PokemonEditor from "@/components/PokemonEditor/pokemonEditor"
import { runAllCalcs } from "@/lib/api/runCalcs"
import type { Pokemon, PokemonMove } from "@/lib/utils/types"

vi.mock("@auth0/auth0-react", () => ({ useAuth0: () => ({ isAuthenticated: false }) }))
vi.mock("@/lib/api/runCalcs", () => ({
  runCalc: vi.fn(),
  runAllCalcs: vi.fn(),
  resolveDefenderSlot: () => 0,
  markerResultKey: (player: number, slotIndex: number, moveIndex: number, opposingSlot: number) => `p${player}-${slotIndex}-move${moveIndex}-vs${opposingSlot}`,
}))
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
  extraProps: Partial<ComponentProps<typeof PokemonEditor>> = {},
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
      updateItemConsumed={noop}
      updatePokemonMove={noop}
      updatePokemonGender={noop}
      updatePokemonStat={noop}
      updatePokemonLevel={noop}
      {...extraProps}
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

  test("a consumed item shows None at the top and drops its boost, and unticking gives it back", () => {
    const updateItemConsumed = vi.fn()
    renderEditor(1, null, { ...GUEST_STARTER_PIKACHU_FIXTURE, itemConsumed: true }, [], { updateItemConsumed })
    expect(document.querySelector(".pokemon-editor-item-pill")?.textContent).toBe("None")
    expect(screen.queryByTitle(/Boosted by Light Ball/)).toBeNull()
    const checkbox = screen.getByLabelText("Used") as HTMLInputElement
    expect(checkbox.checked).toBe(true)
    fireEvent.click(checkbox)
    expect(updateItemConsumed).toHaveBeenCalledWith(1, 0, false)
  })

  test("the consumed box is hidden when the Pokemon holds nothing", () => {
    renderEditor(1, null, { ...GUEST_STARTER_PIKACHU_FIXTURE, item: { ...GUEST_STARTER_PIKACHU_FIXTURE.item, name: "None" } })
    expect(screen.queryByLabelText("Used")).toBeNull()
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

describe("PokemonEditor move row overrides", () => {
  const bulletSeed: PokemonMove = { name: "Bullet Seed", type: "Grass", category: "Physical", basePower: 25, multihit: [2, 5] }
  const thunderbolt: PokemonMove = { name: "Thunderbolt", type: "Electric", category: "Special", basePower: 90 }
  const allMoveOptions = { bulletseed: bulletSeed, thunderbolt }
  const withMoves = (moveset: PokemonMove[]): Pokemon => ({ ...GUEST_STARTER_PIKACHU_FIXTURE, moveset })

  const renderWithMoves = (moveset: PokemonMove[], updatePokemonMove = vi.fn()) => {
    renderEditor(1, undefined, withMoves(moveset), [], { allMoveOptions, updatePokemonMove })
    return updatePokemonMove
  }

  test("only a random-hit-count move gets a hits dropdown, starting on the calculator's 3", () => {
    renderWithMoves([{ ...bulletSeed }, { ...thunderbolt }])
    expect(screen.getByLabelText("Move 1 Hits").textContent).toContain("3")
    expect(screen.queryByLabelText("Move 2 Hits")).toBeNull()
  })

  test("the hits dropdown sits to the left of the move name so the other columns stay aligned", () => {
    renderWithMoves([{ ...bulletSeed }])
    const hits = screen.getByLabelText("Move 1 Hits")
    const name = screen.getByTitle("Move 1 Name")
    expect(hits.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  test("a typed base power is committed on Enter", () => {
    const updatePokemonMove = renderWithMoves([{ ...thunderbolt }])
    const input = screen.getByLabelText("Move 1 Base Power")
    input.focus()
    fireEvent.change(input, { target: { value: "120" } })
    fireEvent.keyDown(input, { key: "Enter" })
    expect(updatePokemonMove).toHaveBeenCalledTimes(1)
    expect(updatePokemonMove).toHaveBeenCalledWith(1, 0, 0, { basePower: 120 })
  })

  test.each(["", "abc", "1000", "-5", "12.5"])("an invalid power (%j) snaps back without touching the calc", (typed) => {
    const updatePokemonMove = renderWithMoves([{ ...thunderbolt }])
    const input = screen.getByLabelText("Move 1 Base Power") as HTMLInputElement
    fireEvent.change(input, { target: { value: typed } })
    fireEvent.blur(input)
    expect(input.value).toBe("90")
    expect(updatePokemonMove).not.toHaveBeenCalled()
  })

  test("an edited power and type are marked and name what they replaced", () => {
    renderWithMoves([{ ...thunderbolt, basePower: 120, basePowerEdited: true, type: "Water" }])
    const input = screen.getByLabelText("Move 1 Base Power")
    expect(input.className).toContain("pokemon-editor-move-override")
    expect(input.getAttribute("title")).toBe("Changed from 90")
    const typeButton = screen.getByLabelText("Move 1 Type")
    expect(typeButton.className).toContain("pokemon-editor-move-type-trigger-edited")
    expect(typeButton.getAttribute("title")).toContain("Changed from Electric")
  })

  test("the type button opens a 3-column grid anchored below it and picking a type changes the move", () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
    Element.prototype.scrollIntoView = vi.fn()
    const updatePokemonMove = renderWithMoves([{ ...thunderbolt }])
    fireEvent.keyDown(screen.getByLabelText("Move 1 Type"), { key: "Enter" })

    const content = document.querySelector('[data-slot="select-content"]')
    expect(content?.getAttribute("data-side")).toBe("bottom")
    expect(content?.querySelector(".pokemon-editor-move-type-grid")?.children).toHaveLength(18)

    fireEvent.keyDown(screen.getByRole("option", { name: "Water" }), { key: "Enter" })
    expect(updatePokemonMove).toHaveBeenCalledWith(1, 0, 0, { type: "Water" })
    vi.unstubAllGlobals()
  })

  test("an untouched move shows no override markers", () => {
    renderWithMoves([{ ...thunderbolt }])
    expect(screen.getByLabelText("Move 1 Base Power").className).not.toContain("pokemon-editor-move-override")
    expect(screen.getByLabelText("Move 1 Type").className).not.toContain("pokemon-editor-move-type-trigger-edited")
  })
})

describe("PokemonEditor watch-out reminder", () => {
  afterEach(() => vi.unstubAllGlobals())

  const reminders = [
    "Explosion move", "Set-up move", "Speed control move", "They only have bad moves",
    "Hazard move", "Knock Off", "Absorbing ability",
  ]

  test("only an enemy active card shows the reminder", () => {
    renderEditor(2, 17)
    expect(screen.getByText("Things to Watch out for")).toBeTruthy()
    cleanup()
    renderEditor(1, 17)
    expect(screen.queryByText("Things to Watch out for")).toBeNull()
  })

  test("the reminder list stays hidden until the pill is focused, then lists every reminder", () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
    renderEditor(2, 17)
    expect(screen.queryByText("Knock Off")).toBeNull()
    act(() => screen.getByRole("button", { name: "Things to Watch out for" }).focus())
    for (const reminder of reminders) expect(screen.getAllByText(reminder).length).toBeGreaterThan(0)
  })
})

describe("PokemonEditor HP adjust", () => {
  const withHp = (currentHp: number, statusName = "Healthy"): Pokemon =>
    ({ ...GUEST_STARTER_PIKACHU_FIXTURE, maxHp: 200, currentHp, status: { name: statusName, description: [] } })

  const setup = (pokemon: Pokemon) => {
    const updatePokemonHp = vi.fn()
    const updatePokemonStatus = vi.fn()
    renderEditor(1, undefined, pokemon, [], { updatePokemonHp, updatePokemonStatus })
    return { updatePokemonHp, updatePokemonStatus }
  }

  const enterPercent = (direction: "increase" | "decrease", amount: string) => {
    fireEvent.change(screen.getByLabelText("HP adjust direction"), { target: { value: direction } })
    fireEvent.change(screen.getByLabelText("HP adjust percent"), { target: { value: amount } })
  }

  test("removing 25% takes a quarter of max HP off the current HP", () => {
    const calls = setup(withHp(150))
    enterPercent("decrease", "25")
    fireEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(calls.updatePokemonHp).toHaveBeenCalledWith(1, 0, 100)
    expect(calls.updatePokemonStatus).not.toHaveBeenCalled()
  })

  test("healing never goes past max HP", () => {
    const calls = setup(withHp(180))
    enterPercent("increase", "50")
    fireEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(calls.updatePokemonHp).toHaveBeenCalledWith(1, 0, 200)
  })

  test("dropping to 0 HP faints the Pokemon", () => {
    const calls = setup(withHp(30))
    enterPercent("decrease", "25")
    fireEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(calls.updatePokemonHp).toHaveBeenCalledWith(1, 0, 0)
    expect(calls.updatePokemonStatus).toHaveBeenCalledWith(1, 0, "Fainted")
  })

  test("healing a fainted Pokemon brings it back as Healthy", () => {
    const calls = setup(withHp(0, "Fainted"))
    enterPercent("increase", "6.25")
    fireEvent.click(screen.getByRole("button", { name: "Apply" }))
    expect(calls.updatePokemonHp).toHaveBeenCalledWith(1, 0, 13)
    expect(calls.updatePokemonStatus).toHaveBeenCalledWith(1, 0, "Healthy")
  })

  test("pressing Enter in the percent box applies the change", () => {
    const calls = setup(withHp(200))
    enterPercent("decrease", "10")
    fireEvent.keyDown(screen.getByLabelText("HP adjust percent"), { key: "Enter" })
    expect(calls.updatePokemonHp).toHaveBeenCalledWith(1, 0, 180)
  })

  test("the +/- dropdown sits just left of the current HP percent box, with the adjust amount box and Apply after it", () => {
    setup(withHp(200))
    const direction = screen.getByLabelText("HP adjust direction")
    const amount = screen.getByLabelText("HP adjust percent")
    const percent = screen.getByLabelText("HP Percentage")
    const apply = screen.getByRole("button", { name: "Apply" })
    expect(direction.compareDocumentPosition(percent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(percent.compareDocumentPosition(amount) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(amount.compareDocumentPosition(apply) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  test("the Faint button sits above the HP percent box", () => {
    setup(withHp(200))
    const faint = screen.getByRole("button", { name: "Faint" })
    const percent = screen.getByLabelText("HP Percentage")
    expect(faint.compareDocumentPosition(percent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(faint.parentElement?.className).toBe("pokemon-editor-hp-percent-column")
  })
})

describe("PokemonEditor KO markers", () => {
  const move = (name: string, target = "normal"): PokemonMove => ({ name, type: "Normal", category: "Physical", basePower: 80, target })
  const result = (averageDamage: number, hits: number) =>
    ({ range: ["10%", "20%"], damage: [averageDamage + 5], description: "", averageDamage, averageKO: { n: hits, guaranteed: true, text: "" } })
  const attacker = (moveset: PokemonMove[]): Pokemon => ({ ...GUEST_STARTER_PIKACHU_FIXTURE, moveset })

  // runAllCalcs is mocked: hand each call's setDamageResults the results it would store.
  const resultsFor = (results: Record<string, ReturnType<typeof result>>) => {
    vi.mocked(runAllCalcs).mockImplementation(async (...args: unknown[]) => {
      const setDamageResults = args[12] as (update: (previous: object) => object) => void
      act(() => setDamageResults((previous) => ({ ...previous, ...results })))
    })
  }

  afterEach(() => vi.mocked(runAllCalcs).mockReset())

  test("singles: the strongest move gets a circle colored by its hits to KO, the rest get none", async () => {
    resultsFor({ "p2-0-move0": result(90, 2), "p2-0-move1": result(40, 3) })
    renderEditor(2, 5, attacker([move("Body Slam"), move("Quick Attack")]))
    expect(await screen.findByLabelText("Strongest move: 2 hits to KO (average roll)")).toBeTruthy()
    expect(screen.queryByLabelText(/3 hits to KO/)).toBeNull()
  })

  test("singles: every move that 1-shots is green", async () => {
    resultsFor({ "p2-0-move0": result(300, 1), "p2-0-move1": result(250, 1) })
    renderEditor(2, 5, attacker([move("Body Slam"), move("Hyper Voice")]))
    expect(await screen.findAllByLabelText("KOs in 1 hit (average roll)")).toHaveLength(2)
  })

  test("doubles: a spread move gets one split circle naming both targets", async () => {
    const enemyA = { ...GUEST_STARTER_PIKACHU_FIXTURE, name: "Garchomp" }
    const enemyB = { ...GUEST_STARTER_PIKACHU_FIXTURE, name: "Rotom" }
    resultsFor({ "p1-0-move0-vs0": result(300, 1), "p1-0-move0-vs1": result(90, 2) })
    renderEditor(1, undefined, attacker([move("Rock Slide", "allAdjacentFoes")]), [], {
      battleMode: "doubles",
      player2Bench: [enemyA, enemyB],
    })
    expect(await screen.findByLabelText("Spread move: KOs Garchomp, Strongest move on Rotom", {}, { timeout: 2000 })).toBeTruthy()
  })

  test("the damage rolls line shows the average roll for the clicked move", async () => {
    resultsFor({ "p2-0-move0": result(90, 2) })
    renderEditor(2, 5, attacker([move("Body Slam")]))
    fireEvent.click(screen.getByTitle("Calculate damage for Body Slam"))
    expect(await screen.findByText(/Avg: 90 \(/)).toBeTruthy()
  })
})

describe("PokemonEditor AI role and role-score pills", () => {
  const attack = (name: string, aiTags: string[] = []): PokemonMove => ({ name, type: "Normal", category: "Physical", basePower: 80, aiTags })
  const statusMove = (name: string, aiTags: string[]): PokemonMove => ({ name, type: "Normal", category: "Status", aiTags })
  const withMoves = (moveset: PokemonMove[]): Pokemon => ({ ...GUEST_STARTER_PIKACHU_FIXTURE, item: { ...GUEST_STARTER_PIKACHU_FIXTURE.item, name: "None" }, moveset })
  const fourAttacks = [attack("Tackle"), attack("Bite"), attack("Ember"), attack("Water Gun")]

  test("only enemy cards show the AI role, on the switch-in score line", () => {
    renderEditor(2, 14, withMoves(fourAttacks))
    const role = screen.getByText("Pure attacker")
    expect(role.parentElement?.textContent).toContain("Switch-in Score: 14")
    cleanup()
    renderEditor(1, undefined, withMoves(fourAttacks))
    expect(screen.queryByText("Pure attacker")).toBeNull()
  })

  test("singles hides the role-score pill when only the universal categories apply", () => {
    renderEditor(2, 14, withMoves(fourAttacks))
    expect(screen.queryByRole("button", { name: "Singles Role Scores" })).toBeNull()
  })

  test("singles shows a blue role-score pill listing only the categories that apply, highest first", () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
    renderEditor(2, 14, withMoves([attack("U-turn", ["pivot"]), attack("Tackle"), attack("Bite"), attack("Ember")]))
    const pill = screen.getByRole("button", { name: "Singles Role Scores" })
    expect(pill.className).toContain("reminder-pill-blue")
    act(() => pill.focus())
    const labels = screen.getAllByRole("listitem").map((item) => item.textContent)
    expect(labels).toContain("Fast KO+9")
    expect(labels).toContain("U-turn, Volt Switch, Flip Turn (good time to pivot)+3")
    expect(labels.some((label) => label?.startsWith("Pure attacker"))).toBe(false)
    vi.unstubAllGlobals()
  })

  test("doubles always shows Damage Move Scoring in red, and Doubles Support Moves in blue only when it applies", () => {
    renderEditor(2, 14, withMoves(fourAttacks), [], { battleMode: "doubles" })
    expect(screen.getByText("All-out attacker")).toBeTruthy()
    expect(screen.getByRole("button", { name: "Damage Move Scoring" }).className).toContain("reminder-pill-red")
    expect(screen.queryByRole("button", { name: "Doubles Support Moves" })).toBeNull()
    cleanup()
    renderEditor(2, 14, withMoves([statusMove("Protect", ["protect"]), attack("Tackle"), attack("Bite"), attack("Ember")]), [], { battleMode: "doubles" })
    expect(screen.getByRole("button", { name: "Doubles Support Moves" }).className).toContain("reminder-pill-blue")
    expect(screen.queryByRole("button", { name: "Singles Role Scores" })).toBeNull()
  })
})

describe("PokemonEditor move name colors", () => {
  test("hazards are purple and stat-boosting moves are red, ahead of the status and secondary-effect colors", () => {
    const moveset: PokemonMove[] = [
      { name: "Stealth Rock", type: "Rock", category: "Status", aiTags: ["entryHazard", "stealthRock", "statusMove"] },
      { name: "Swords Dance", type: "Normal", category: "Status", aiTags: ["statBoost", "offensiveBoost"] },
      { name: "Power-Up Punch", type: "Fighting", category: "Physical", basePower: 40, secondary: { chance: 100, self: { boosts: { atk: 1 } } }, aiTags: ["statBoost", "offensiveBoost"] },
      { name: "Thunder Shock", type: "Electric", category: "Special", basePower: 40, secondary: { chance: 10, status: "par" } },
    ]
    renderEditor(1, undefined, { ...GUEST_STARTER_PIKACHU_FIXTURE, moveset })
    expect(screen.getByText("Stealth Rock").className).toContain("pokemon-editor-move-name-hazard")
    expect(screen.getByText("Swords Dance").className).toContain("pokemon-editor-move-name-stat-boost")
    expect(screen.getByText("Power-Up Punch").className).toContain("pokemon-editor-move-name-stat-boost")
    expect(screen.getByText("Thunder Shock").className).toContain("pokemon-editor-move-name-secondary")
  })
})

describe("PokemonEditor switch-prediction pills", () => {
  afterEach(() => vi.unstubAllGlobals())

  test("only your own (player 1) cards show the two switch-prediction pills, in both modes", () => {
    renderEditor(1)
    expect(screen.getByRole("button", { name: "Possible if AI expects me to switch" }).className).toContain("reminder-pill-red")
    expect(screen.getByRole("button", { name: "When AI expects me to switch" })).toBeTruthy()
    cleanup()
    renderEditor(1, undefined, GUEST_STARTER_PIKACHU_FIXTURE, [], { battleMode: "doubles" })
    expect(screen.getByRole("button", { name: "When AI expects me to switch" })).toBeTruthy()
    cleanup()
    renderEditor(2, 5)
    expect(screen.queryByRole("button", { name: "When AI expects me to switch" })).toBeNull()
  })

  test("each pill lists its own bullets on focus", () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
    renderEditor(1)
    act(() => screen.getByRole("button", { name: "Possible if AI expects me to switch" }).focus())
    expect(screen.getAllByText("Penalizes Sucker Punch").length).toBeGreaterThan(0)
    expect(screen.queryByText("Last Resort before it can work")).toBeNull()
  })
})
