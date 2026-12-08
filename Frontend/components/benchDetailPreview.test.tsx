// @vitest-environment jsdom
import { afterEach, describe, expect, test } from "vitest"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import type { Pokemon } from "@/lib/utils/types"
import BenchDetailPreview from "@/components/benchDetailPreview"

afterEach(cleanup)

const pikachu = {
  name: "Pikachu",
  ID: "25",
  level: 50,
  sprite: "",
  gender: "M",
  currentHp: 55,
  maxHp: 110,
  status: { name: "Burn", description: [] },
  nature: { name: "Timid", increase: "Spe", decrease: "Atk" },
  item: { name: "Light Ball" },
  itemConsumed: true,
  ability: { name: "Static", description: "", toggle: false, toggledOn: false },
  statBoosts: { Atk: 1, Def: 0, SpA: 0, SpD: 0, Spe: -2 },
  moveset: [
    { name: "Thunderbolt", type: "Electric", category: "Special", basePower: 90 },
    { name: "Quick Attack", type: "Normal", category: "Physical", basePower: 40 },
    { name: "None" },
  ],
} as unknown as Pokemon

const openPreview = () => fireEvent.click(screen.getByRole("button", { name: "Show bench details" }))

describe("BenchDetailPreview", () => {
  test("stays collapsed until the toggle is pressed", () => {
    render(<BenchDetailPreview bench={[pikachu]} />)
    expect(screen.queryByRole("article")).toBeNull()
    expect(screen.getByRole("button").getAttribute("aria-expanded")).toBe("false")

    openPreview()
    expect(screen.getByRole("button", { name: "Hide bench details" }).getAttribute("aria-expanded")).toBe("true")
    expect(screen.getByRole("article", { name: "Pikachu details" })).toBeTruthy()
  })

  test("lists HP, nature, a Used item, ability, stages and every move slot", () => {
    render(<BenchDetailPreview bench={[pikachu, null]} />)
    openPreview()
    const card = within(screen.getByRole("article", { name: "Pikachu details" }))

    expect(card.getByText("55/110 (50%)")).toBeTruthy()
    expect(card.getByText("Burn")).toBeTruthy()
    expect(card.getByText("+Spe −Atk")).toBeTruthy()
    expect(card.getByText("Light Ball").className).toContain("bench-detail-item-used-name")
    expect(card.getByText("Used")).toBeTruthy()
    expect(card.getByText("Static")).toBeTruthy()
    expect(card.getByText("Atk +1")).toBeTruthy()
    expect(card.getByText("Spe −2")).toBeTruthy()

    const moves = within(card.getByRole("list", { name: "Moves" })).getAllByRole("listitem")
    expect(moves.map(move => move.textContent)).toEqual(["Thunderbolt90Spec", "Quick Attack40Phys", "—", "—"])
  })

  test("skips empty slots and says so when the bench is empty", () => {
    render(<BenchDetailPreview bench={[null, null]} />)
    openPreview()
    expect(screen.queryByRole("article")).toBeNull()
    expect(screen.getByText("No Pokemon on the bench.")).toBeTruthy()
  })
})
