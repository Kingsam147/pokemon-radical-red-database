import { useEffect, useState } from "react"
import { parseLevelCap } from "@/lib/battle/levelCap"

export const LEVEL_CAP_STORAGE_KEY = "rr_level_cap_v1"

export function readStoredLevelCapInput(): string {
  if (typeof window === "undefined") return ""
  try {
    return window.localStorage.getItem(LEVEL_CAP_STORAGE_KEY) ?? ""
  } catch {
    return ""
  }
}

export function writeStoredLevelCapInput(input: string): void {
  if (typeof window === "undefined") return
  try {
    if (input === "") window.localStorage.removeItem(LEVEL_CAP_STORAGE_KEY)
    else window.localStorage.setItem(LEVEL_CAP_STORAGE_KEY, input)
  } catch {
    // Storage blocked (private window, disabled site data) -- the cap still works for this visit.
  }
}

export function useLevelCap() {
  // Starts empty so the first client render matches the server HTML; the stored
  // value is applied after mount (same approach as useUIState).
  const [levelCapInput, setLevelCapInputState] = useState<string>("")

  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect */
    setLevelCapInputState(readStoredLevelCapInput())
  }, [])

  const setLevelCapInput = (input: string) => {
    setLevelCapInputState(input)
    writeStoredLevelCapInput(input)
  }

  return {
    levelCapInput,
    setLevelCapInput,
    levelCap: parseLevelCap(levelCapInput),
  }
}
