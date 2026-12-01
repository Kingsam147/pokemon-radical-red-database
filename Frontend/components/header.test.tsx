// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import Header from "@/components/header"

vi.mock("@auth0/auth0-react", () => ({
  useAuth0: () => ({ isAuthenticated: false, isLoading: false, user: undefined, logout: vi.fn() }),
}))
vi.mock("@/components/AuthModal", () => ({ default: () => null }))

afterEach(cleanup)

const renderHeader = (overrides: { levelCapInput?: string, levelCap?: number | null, onSetAllP1Levels?: (level: number) => Promise<boolean> } = {}) => {
  const setLevelCapInput = vi.fn()
  const onSetAllP1Levels = overrides.onSetAllP1Levels ?? vi.fn().mockResolvedValue(true)
  render(
    <Header
      battleMode="singles"
      setBattleMode={() => {}}
      sidebarOpen={false}
      setSidebarOpen={() => {}}
      levelCapInput={overrides.levelCapInput ?? "47"}
      setLevelCapInput={setLevelCapInput}
      levelCap={overrides.levelCap === undefined ? 47 : overrides.levelCap}
      onSetAllP1Levels={onSetAllP1Levels}
    />,
  )
  return { setLevelCapInput, onSetAllP1Levels }
}

describe("Header level cap controls", () => {
  test("passes what the player types in the cap box straight through", () => {
    const handlers = renderHeader({ levelCapInput: "", levelCap: null })
    fireEvent.change(screen.getByTestId("level-cap-input"), { target: { value: "52" } })
    expect(handlers.setLevelCapInput).toHaveBeenCalledWith("52")
  })

  test("disables the set-levels button and flags the box while the cap is empty or invalid", () => {
    renderHeader({ levelCapInput: "150", levelCap: null })
    expect(screen.getByTestId("set-p1-levels-button")).toHaveProperty("disabled", true)
    expect(screen.getByTestId("level-cap-input").getAttribute("aria-invalid")).toBe("true")
  })

  test("asks for confirmation before changing any P1 levels, and Cancel changes nothing", () => {
    const handlers = renderHeader()
    fireEvent.click(screen.getByTestId("set-p1-levels-button"))

    expect(screen.getByTestId("set-p1-levels-dialog").textContent).toContain("Lv 47")
    expect(handlers.onSetAllP1Levels).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.queryByTestId("set-p1-levels-dialog")).toBeNull()
    expect(handlers.onSetAllP1Levels).not.toHaveBeenCalled()
  })

  test("confirming sends the cap once, disables the buttons while waiting, then closes the dialog", async () => {
    let finish: (succeeded: boolean) => void = () => {}
    const onSetAllP1Levels = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve }))
    renderHeader({ onSetAllP1Levels })

    fireEvent.click(screen.getByTestId("set-p1-levels-button"))
    fireEvent.click(screen.getByTestId("confirm-set-p1-levels"))

    expect(onSetAllP1Levels).toHaveBeenCalledWith(47)
    await waitFor(() => expect(screen.getByTestId("confirm-set-p1-levels")).toHaveProperty("disabled", true))
    fireEvent.click(screen.getByTestId("confirm-set-p1-levels"))
    expect(onSetAllP1Levels).toHaveBeenCalledTimes(1)

    finish(true)
    await waitFor(() => expect(screen.queryByTestId("set-p1-levels-dialog")).toBeNull())
  })

  test("keeps the dialog open after a failed request so the player can retry", async () => {
    renderHeader({ onSetAllP1Levels: vi.fn().mockResolvedValue(false) })

    fireEvent.click(screen.getByTestId("set-p1-levels-button"))
    fireEvent.click(screen.getByTestId("confirm-set-p1-levels"))

    await waitFor(() => expect(screen.getByTestId("confirm-set-p1-levels")).toHaveProperty("disabled", false))
    expect(screen.getByTestId("set-p1-levels-dialog")).toBeTruthy()
  })
})
