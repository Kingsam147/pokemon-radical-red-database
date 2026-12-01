import { useEffect, useRef, useState } from "react"
import { Abilities, Items, Natures, PokemonMoves, PokemonTypes, Box } from "@/lib/utils/types.ts"
import { fetchAddBox, fetchRemoveBox, fetchClearBox, fetchSingleBox, resolveSingleBox } from "@/lib/api/boxes"
import { toast } from "sonner"
import apiClient from "@/lib/infrastructure/apiClient"

type Options = {
  abilityOptions: Abilities
  itemOptions: Items
  natureOptions: Natures
  movesOptions: PokemonMoves
  typesOptions: PokemonTypes
}

export function useBoxManager({ abilityOptions, itemOptions, natureOptions, movesOptions, typesOptions }: Options) {
  const [p1Boxes, setP1Boxes] = useState<(Box | null)[]>([])
  const [p1BoxNames, setP1BoxNames] = useState<string[]>([])
  const [activeBoxIndex, setActiveBoxIndex] = useState(0)
  const [originalPokemon, setOriginalPokemon] = useState<Box>({})
  const [isBoxLoading, setIsBoxLoading] = useState(false)

  // prefetchRemainingBoxes runs from a callback captured once at mount, so it
  // would otherwise always see the initial (stale) p1Boxes closure. Read
  // through a ref that tracks the latest value instead.
  const p1BoxesRef = useRef(p1Boxes)
  useEffect(() => {
    p1BoxesRef.current = p1Boxes
  }, [p1Boxes])

  const updateActiveBox = (newPokemonBox: Box) => {
    setP1Boxes((prev) => {
      const updated = [...prev]
      updated[activeBoxIndex] = newPokemonBox
      return updated
    })
  }

  // switchBox sets the active tab and lazily fetches the box if not yet loaded.
  // p1Boxes[index] === null means "placeholder — not fetched yet".
  const switchBox = async (index: number) => {
    setActiveBoxIndex(index)
    if (p1Boxes[index] !== null) return
    setIsBoxLoading(true)
    try {
      const rawBox = await fetchSingleBox(index)
      const resolved = resolveSingleBox(rawBox, abilityOptions, itemOptions, natureOptions, movesOptions, typesOptions)
      setP1Boxes(prev => {
        const updated = [...prev]
        updated[index] = resolved
        return updated
      })
    } catch (err) {
      toast.error(`Failed to load box: ${err}`)
    } finally {
      setIsBoxLoading(false)
    }
  }

  const saveBoxNames = (names: string[]) => {
    localStorage.setItem("p1BoxNames", JSON.stringify(names))
  }

  // Box changes are shown immediately and saved in the background. The server stays
  // authoritative: its response is reconciled on success, and on failure the boxes,
  // names and active tab are restored to what they were before the change.
  const restoreSnapshot = (boxes: (Box | null)[], names: string[], activeIndex: number) => {
    setP1Boxes(boxes)
    setP1BoxNames(names)
    saveBoxNames(names)
    setActiveBoxIndex(activeIndex)
  }

  const addBox = async () => {
    const name = window.prompt("Name this box:")
    if (!name) return
    const previousBoxes = p1Boxes
    const previousNames = p1BoxNames
    const previousActiveIndex = activeBoxIndex
    const optimisticNames = [...previousNames, name]
    setP1Boxes([...previousBoxes, {}])
    setP1BoxNames(optimisticNames)
    saveBoxNames(optimisticNames)
    setActiveBoxIndex(previousBoxes.length)
    try {
      const json = await fetchAddBox()
      setP1Boxes(prev => {
        const reconciled = [...prev]
        while (reconciled.length < json.count) reconciled.push({})
        return reconciled
      })
    } catch (err) {
      restoreSnapshot(previousBoxes, previousNames, previousActiveIndex)
      toast.error(`Failed to add box: ${err}`)
    }
  }

  const removeBox = async () => {
    if (!window.confirm(`Delete "${p1BoxNames[activeBoxIndex]}"? This cannot be undone.`)) return
    const previousBoxes = p1Boxes
    const previousNames = p1BoxNames
    const previousActiveIndex = activeBoxIndex
    const removedIndex = activeBoxIndex

    // Mirrors the server: removing the last box leaves one empty box in its place.
    const remainingBoxes = previousBoxes.filter((_, i) => i !== removedIndex)
    const remainingNames = previousNames.filter((_, i) => i !== removedIndex)
    const optimisticBoxes = remainingBoxes.length > 0 ? remainingBoxes : [{}]
    const optimisticNames = remainingNames.length > 0 ? remainingNames : ["Box 1"]
    setP1Boxes(optimisticBoxes)
    setP1BoxNames(optimisticNames)
    saveBoxNames(optimisticNames)
    setActiveBoxIndex(Math.min(removedIndex, optimisticBoxes.length - 1))

    try {
      const json = await fetchRemoveBox(String(removedIndex))
      setP1Boxes(prev => {
        const reconciled = [...prev]
        while (reconciled.length < json.count) reconciled.push({})
        return reconciled
      })
      setP1BoxNames(prev => {
        const reconciled = [...prev]
        while (reconciled.length < json.count) reconciled.push(`Box ${reconciled.length + 1}`)
        saveBoxNames(reconciled)
        return reconciled
      })
      setActiveBoxIndex(json.newActiveIndex)
    } catch (err) {
      restoreSnapshot(previousBoxes, previousNames, previousActiveIndex)
      toast.error(`Failed to remove box: ${err}`)
    }
  }

  // Resolves true as soon as the box is cleared on screen; a failed save afterwards
  // restores the box and shows an error.
  const clearBox = async (): Promise<boolean> => {
    if (!window.confirm(`Clear all Pokemon from Box ${activeBoxIndex + 1}? This cannot be undone.`)) return false
    const clearedIndex = activeBoxIndex
    const previousBox = p1Boxes[clearedIndex]
    setP1Boxes(prev => {
      const updated = [...prev]
      updated[clearedIndex] = {}
      return updated
    })
    fetchClearBox(String(clearedIndex)).catch((err) => {
      setP1Boxes(prev => {
        const updated = [...prev]
        updated[clearedIndex] = previousBox
        return updated
      })
      toast.error(`Failed to clear box: ${err}`)
    })
    return true
  }

  const prefetchRemainingBoxes = async (totalCount: number) => {
    for (let i = 1; i < totalCount; i++) {
      if (p1BoxesRef.current[i] !== null) continue;
      try {
        const rawBox = await fetchSingleBox(i);
        const resolved = resolveSingleBox(rawBox, abilityOptions, itemOptions, natureOptions, movesOptions, typesOptions);
        setP1Boxes(prev => {
          if (prev[i] !== null) return prev;
          const updated = [...prev];
          updated[i] = resolved;
          return updated;
        });
      } catch {
        // Will load on demand when user clicks the tab
      }
    }
  };

  const removePokemonFromBox = async (boxIndex: number, pokemonName: string) => {
    const previousBox = p1Boxes[boxIndex]
    setP1Boxes(prev => {
      const box = prev[boxIndex]
      if (!box) return prev
      const updatedBox: Box = {}
      for (const key of Object.keys(box)) {
        if (key !== pokemonName && box[key]?.name !== pokemonName) updatedBox[key] = box[key]
      }
      const updated = [...prev]
      updated[boxIndex] = updatedBox
      return updated
    })
    try {
      const json = (await apiClient.delete(`/myBoxes/${boxIndex}/${pokemonName}`)).data
      const resolved = resolveSingleBox(json.updatedBox, abilityOptions, itemOptions, natureOptions, movesOptions, typesOptions)
      setP1Boxes(prev => {
        const updated = [...prev]
        updated[boxIndex] = resolved
        return updated
      })
    } catch (err) {
      setP1Boxes(prev => {
        const updated = [...prev]
        updated[boxIndex] = previousBox
        return updated
      })
      toast.error(`Failed to remove ${pokemonName}: ${err}`)
    }
  }

  return {
    p1Boxes, setP1Boxes,
    p1BoxNames, setP1BoxNames,
    activeBoxIndex, setActiveBoxIndex,
    isBoxLoading,
    originalPokemon, setOriginalPokemon,
    updateActiveBox,
    switchBox,
    prefetchRemainingBoxes,
    addBox,
    removeBox,
    clearBox,
    removePokemonFromBox,
  }
}
