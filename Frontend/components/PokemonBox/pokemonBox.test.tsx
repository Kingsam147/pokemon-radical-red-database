// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"
import type { Box, Pokemon } from "@/lib/utils/types"
import PokemonBox from "@/components/PokemonBox/pokemonBox"

afterEach(cleanup)

const boxMon = (name: string): Pokemon => ({
  name,
  ID: 25,
  level: 50,
  sprite: "",
  gender: "M",
  femaleSprite: false,
  types: [{ name: "Electric" }],
  nature: { name: "Naughty" },
  item: { name: "None" },
} as unknown as Pokemon)

const noop = () => {}

const renderBox = (box: Box, isInBench: (pokemon: Pokemon, player: 1 | 2, boxKey?: string) => boolean) =>
  render(
    <PokemonBox
      p1Boxes={[box]}
      p1BoxNames={["Box 1"]}
      activeBoxIndex={0}
      isBoxLoading={false}
      removeMode={false}
      onActiveBoxChange={noop}
      isInBench={isInBench}
      onDragStart={noop}
      onTogglePokemonInBench={noop}
      onRemoveFromBox={async () => {}}
      onAddBox={noop}
      onClearBox={noop}
      onRemoveBox={noop}
      onImportOpen={noop}
      onToggleRemoveMode={noop}
    />,
  )

describe("PokemonBox", () => {
  test("a Pokemon that is on the bench is hidden from the box", () => {
    const box: Box = { slotA: boxMon("Pikachu"), slotB: boxMon("Bulbasaur") }
    // slotA's Pokemon is on the bench; slotB's is not.
    renderBox(box, (_pokemon, _player, boxKey) => boxKey === "slotA")

    expect(screen.queryByTestId("pokemon-card-Pikachu")).toBeNull()
    expect(screen.getByTestId("pokemon-card-Bulbasaur")).not.toBeNull()
  })

  test("a Pokemon that is not on the bench still shows in the box", () => {
    const box: Box = { slotA: boxMon("Pikachu") }
    renderBox(box, () => false)

    expect(screen.getByTestId("pokemon-card-Pikachu")).not.toBeNull()
  })
})
