import { describe, test, expect, afterEach, vi } from "vitest"
import { readStoredLevelCapInput, writeStoredLevelCapInput, LEVEL_CAP_STORAGE_KEY } from "@/lib/hooks/useLevelCap"

const stubStorage = (values: Record<string, string>) => {
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => (key in values ? values[key] : null),
      setItem: (key: string, value: string) => { values[key] = value },
      removeItem: (key: string) => { delete values[key] },
    },
  })
  return values
}

const stubBlockedStorage = () => {
  const blocked = () => { throw new Error("SecurityError") }
  vi.stubGlobal("window", { localStorage: { getItem: blocked, setItem: blocked, removeItem: blocked } })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("level cap storage", () => {
  test("restores the cap the player typed on a previous visit", () => {
    stubStorage({ [LEVEL_CAP_STORAGE_KEY]: "47" })
    expect(readStoredLevelCapInput()).toBe("47")
  })

  test("starts empty for a first-time visitor", () => {
    stubStorage({})
    expect(readStoredLevelCapInput()).toBe("")
  })

  test("saves a new cap and forgets it when the box is cleared", () => {
    const values = stubStorage({})
    writeStoredLevelCapInput("60")
    expect(values[LEVEL_CAP_STORAGE_KEY]).toBe("60")
    writeStoredLevelCapInput("")
    expect(LEVEL_CAP_STORAGE_KEY in values).toBe(false)
  })

  test("keeps working when storage is blocked (private window)", () => {
    stubBlockedStorage()
    expect(readStoredLevelCapInput()).toBe("")
    expect(() => writeStoredLevelCapInput("50")).not.toThrow()
  })

  test("returns an empty cap during server rendering", () => {
    vi.stubGlobal("window", undefined)
    expect(readStoredLevelCapInput()).toBe("")
  })
})
