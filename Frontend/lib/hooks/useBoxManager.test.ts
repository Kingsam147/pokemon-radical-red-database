// @vitest-environment jsdom
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest"
import { renderHook, act } from "@testing-library/react"
import type { Box, Pokemon } from "@/lib/utils/types"

vi.mock("@/lib/api/boxes", () => ({
  fetchAddBox: vi.fn(),
  fetchRemoveBox: vi.fn(),
  fetchClearBox: vi.fn(),
  fetchSingleBox: vi.fn(),
  resolveSingleBox: vi.fn(),
}))
vi.mock("@/lib/infrastructure/apiClient", () => ({ default: { delete: vi.fn() } }))
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }))

import { useBoxManager } from "@/lib/hooks/useBoxManager"
import { fetchAddBox, fetchRemoveBox, fetchClearBox, resolveSingleBox } from "@/lib/api/boxes"
import apiClient from "@/lib/infrastructure/apiClient"
import { toast } from "sonner"

const pokemon = (name: string) => ({ name }) as unknown as Pokemon

// A request the test settles by hand, so it can check the screen state while
// the server has not answered yet.
const pendingRequest = <T,>() => {
  let resolve: (value: T) => void = () => {}
  let reject: (reason: Error) => void = () => {}
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  return { promise, resolve, reject }
}

const renderBoxManager = (boxes: Box[], names: string[], activeIndex = 0) => {
  const hook = renderHook(() => useBoxManager({
    abilityOptions: {}, itemOptions: {}, natureOptions: {}, movesOptions: {}, typesOptions: {},
  }))
  act(() => {
    hook.result.current.setP1Boxes(boxes)
    hook.result.current.setP1BoxNames(names)
    hook.result.current.setActiveBoxIndex(activeIndex)
  })
  return hook
}

const storedBoxNames = () => JSON.parse(localStorage.getItem("p1BoxNames") ?? "null")

beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  vi.spyOn(window, "prompt").mockReturnValue("Rain Team")
  vi.spyOn(window, "confirm").mockReturnValue(true)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("addBox", () => {
  test("shows the new box and switches to it before the server answers", async () => {
    const request = pendingRequest<{ count: number }>()
    vi.mocked(fetchAddBox).mockReturnValue(request.promise)
    const hook = renderBoxManager([{ Pikachu: pokemon("Pikachu") }], ["Box 1"])

    let saved: Promise<void> = Promise.resolve()
    act(() => { saved = hook.result.current.addBox() })

    expect(hook.result.current.p1Boxes).toEqual([{ Pikachu: pokemon("Pikachu") }, {}])
    expect(hook.result.current.p1BoxNames).toEqual(["Box 1", "Rain Team"])
    expect(hook.result.current.activeBoxIndex).toBe(1)
    expect(storedBoxNames()).toEqual(["Box 1", "Rain Team"])

    await act(async () => { request.resolve({ count: 2 }); await saved })
    expect(hook.result.current.p1Boxes).toHaveLength(2)
    expect(hook.result.current.activeBoxIndex).toBe(1)
  })

  test("a failed save puts the boxes, names and active tab back and shows an error", async () => {
    vi.mocked(fetchAddBox).mockRejectedValue(new Error("server down"))
    const hook = renderBoxManager([{ Pikachu: pokemon("Pikachu") }], ["Box 1"])

    await act(async () => { await hook.result.current.addBox() })

    expect(hook.result.current.p1Boxes).toEqual([{ Pikachu: pokemon("Pikachu") }])
    expect(hook.result.current.p1BoxNames).toEqual(["Box 1"])
    expect(hook.result.current.activeBoxIndex).toBe(0)
    expect(storedBoxNames()).toEqual(["Box 1"])
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Failed to add box"))
  })

  test("cancelling the name prompt changes nothing and sends no request", async () => {
    vi.mocked(window.prompt).mockReturnValue(null)
    const hook = renderBoxManager([{}], ["Box 1"])

    await act(async () => { await hook.result.current.addBox() })

    expect(fetchAddBox).not.toHaveBeenCalled()
    expect(hook.result.current.p1Boxes).toEqual([{}])
  })
})

describe("removeBox", () => {
  test("removes the box and picks the neighbouring tab before the server answers", async () => {
    const request = pendingRequest<{ count: number, newActiveIndex: number }>()
    vi.mocked(fetchRemoveBox).mockReturnValue(request.promise)
    const hook = renderBoxManager([{ A: pokemon("A") }, { B: pokemon("B") }, { C: pokemon("C") }], ["One", "Two", "Three"], 2)

    let saved: Promise<void> = Promise.resolve()
    act(() => { saved = hook.result.current.removeBox() })

    expect(hook.result.current.p1Boxes).toEqual([{ A: pokemon("A") }, { B: pokemon("B") }])
    expect(hook.result.current.p1BoxNames).toEqual(["One", "Two"])
    expect(hook.result.current.activeBoxIndex).toBe(1)

    await act(async () => { request.resolve({ count: 2, newActiveIndex: 1 }); await saved })
    expect(fetchRemoveBox).toHaveBeenCalledWith("2")
    expect(hook.result.current.activeBoxIndex).toBe(1)
  })

  test("removing the only box leaves one empty box, matching the server", async () => {
    const request = pendingRequest<{ count: number, newActiveIndex: number }>()
    vi.mocked(fetchRemoveBox).mockReturnValue(request.promise)
    const hook = renderBoxManager([{ A: pokemon("A") }], ["Only Box"])

    let saved: Promise<void> = Promise.resolve()
    act(() => { saved = hook.result.current.removeBox() })

    expect(hook.result.current.p1Boxes).toEqual([{}])
    expect(hook.result.current.p1BoxNames).toEqual(["Box 1"])
    expect(hook.result.current.activeBoxIndex).toBe(0)
    await act(async () => { request.resolve({ count: 1, newActiveIndex: 0 }); await saved })
  })

  test("the server's box count wins when it has more boxes than the screen", async () => {
    vi.mocked(fetchRemoveBox).mockResolvedValue({ count: 3, newActiveIndex: 0 })
    const hook = renderBoxManager([{}, {}], ["One", "Two"], 1)

    await act(async () => { await hook.result.current.removeBox() })

    expect(hook.result.current.p1Boxes).toHaveLength(3)
    expect(hook.result.current.p1BoxNames).toEqual(["One", "Box 2", "Box 3"])
    expect(hook.result.current.activeBoxIndex).toBe(0)
  })

  test("a failed save restores the removed box, its name and the active tab", async () => {
    vi.mocked(fetchRemoveBox).mockRejectedValue(new Error("server down"))
    const hook = renderBoxManager([{ A: pokemon("A") }, { B: pokemon("B") }], ["One", "Two"], 1)

    await act(async () => { await hook.result.current.removeBox() })

    expect(hook.result.current.p1Boxes).toEqual([{ A: pokemon("A") }, { B: pokemon("B") }])
    expect(hook.result.current.p1BoxNames).toEqual(["One", "Two"])
    expect(hook.result.current.activeBoxIndex).toBe(1)
    expect(storedBoxNames()).toEqual(["One", "Two"])
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Failed to remove box"))
  })

  test("declining the confirmation changes nothing and sends no request", async () => {
    vi.mocked(window.confirm).mockReturnValue(false)
    const hook = renderBoxManager([{}, {}], ["One", "Two"])

    await act(async () => { await hook.result.current.removeBox() })

    expect(fetchRemoveBox).not.toHaveBeenCalled()
    expect(hook.result.current.p1Boxes).toHaveLength(2)
  })
})

describe("clearBox", () => {
  test("empties the box and reports success before the server answers", async () => {
    vi.mocked(fetchClearBox).mockReturnValue(new Promise(() => {}))
    const hook = renderBoxManager([{ A: pokemon("A") }, { B: pokemon("B") }], ["One", "Two"], 1)

    let cleared = false
    await act(async () => { cleared = await hook.result.current.clearBox() })

    expect(cleared).toBe(true)
    expect(hook.result.current.p1Boxes).toEqual([{ A: pokemon("A") }, {}])
    expect(fetchClearBox).toHaveBeenCalledWith("1")
  })

  test("a failed save brings the Pokemon back and shows an error", async () => {
    const request = pendingRequest<unknown>()
    vi.mocked(fetchClearBox).mockReturnValue(request.promise)
    const hook = renderBoxManager([{ A: pokemon("A") }], ["One"])

    await act(async () => { await hook.result.current.clearBox() })
    expect(hook.result.current.p1Boxes).toEqual([{}])

    await act(async () => {
      request.reject(new Error("server down"))
      await request.promise.catch(() => {})
    })
    expect(hook.result.current.p1Boxes).toEqual([{ A: pokemon("A") }])
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Failed to clear box"))
  })

  test("declining the confirmation leaves the box untouched", async () => {
    vi.mocked(window.confirm).mockReturnValue(false)
    const hook = renderBoxManager([{ A: pokemon("A") }], ["One"])

    let cleared = true
    await act(async () => { cleared = await hook.result.current.clearBox() })

    expect(cleared).toBe(false)
    expect(fetchClearBox).not.toHaveBeenCalled()
    expect(hook.result.current.p1Boxes).toEqual([{ A: pokemon("A") }])
  })
})

describe("removePokemonFromBox", () => {
  test("drops the Pokemon at once, then shows the server's version of the box", async () => {
    const request = pendingRequest<{ data: { updatedBox: Box } }>()
    vi.mocked(apiClient.delete).mockReturnValue(request.promise)
    const serverBox = { Eevee: pokemon("Eevee") }
    vi.mocked(resolveSingleBox).mockReturnValue(serverBox)
    const hook = renderBoxManager([{ Pikachu: pokemon("Pikachu"), Eevee: pokemon("Eevee") }], ["One"])

    let saved: Promise<void> = Promise.resolve()
    act(() => { saved = hook.result.current.removePokemonFromBox(0, "Pikachu") })
    expect(hook.result.current.p1Boxes[0]).toEqual({ Eevee: pokemon("Eevee") })

    await act(async () => { request.resolve({ data: { updatedBox: serverBox } }); await saved })
    expect(apiClient.delete).toHaveBeenCalledWith("/myBoxes/0/Pikachu")
    expect(hook.result.current.p1Boxes[0]).toBe(serverBox)
  })

  test("a failed save puts the Pokemon back and shows an error", async () => {
    vi.mocked(apiClient.delete).mockRejectedValue(new Error("server down"))
    const original = { Pikachu: pokemon("Pikachu"), Eevee: pokemon("Eevee") }
    const hook = renderBoxManager([original], ["One"])

    await act(async () => { await hook.result.current.removePokemonFromBox(0, "Pikachu") })

    expect(hook.result.current.p1Boxes[0]).toEqual(original)
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("Failed to remove Pikachu"))
  })
})
