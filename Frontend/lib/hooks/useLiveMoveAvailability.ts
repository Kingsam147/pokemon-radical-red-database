import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Pokemon, PokemonMove } from "@/lib/utils/types.ts"
import { getMoveAvailability, GetMoveAvailabilityParams } from "@/lib/api/moveAvailability"

const MOVE_AVAILABILITY_DEBOUNCE_MS = 500

export type MoveAvailabilitySettings = {
  checkedTMs: string[]
  tutorTier: number | null
  eggMoves: boolean
}

// What the Pokemon's restricted list was last rebuilt for, plus the exact list that
// rebuild wrote. Anything else replacing allMoves (a form change, a loaded team, the
// guest starter's baked-in list) swaps the array, which marks the slot stale again.
export type AppliedMoveAvailability = { key: string, allMoves: PokemonMove[] }

// Null while the level is mid-edit or out of range, since the backend rejects those.
export function moveAvailabilityRequestFor(pokemon: Pokemon, settings: MoveAvailabilitySettings): GetMoveAvailabilityParams | null {
  const level = Number(pokemon.level)
  if (!Number.isInteger(level) || level < 1 || level > 100) return null
  return {
    species: pokemon.name,
    form: pokemon.form?.formName ?? pokemon.name,
    level,
    checkedTMs: settings.checkedTMs,
    tutorTier: settings.tutorTier,
    eggMoves: settings.eggMoves,
  }
}

export function moveAvailabilityKey(request: GetMoveAvailabilityParams): string {
  return JSON.stringify([
    request.species, request.form, request.level,
    [...request.checkedTMs].sort(), request.tutorTier, request.eggMoves,
  ])
}

export type MoveAvailabilityRefresh = { slot: number, key: string, request: GetMoveAvailabilityParams }

export function slotsNeedingMoveAvailability(
  bench: (Pokemon | null)[],
  settings: MoveAvailabilitySettings,
  applied: (AppliedMoveAvailability | undefined)[],
): MoveAvailabilityRefresh[] {
  const refreshes: MoveAvailabilityRefresh[] = []
  bench.forEach((pokemon, slot) => {
    if (!pokemon) return
    const request = moveAvailabilityRequestFor(pokemon, settings)
    if (!request) return
    const key = moveAvailabilityKey(request)
    const previous = applied[slot]
    if (previous && previous.key === key && previous.allMoves === pokemon.allMoves) return
    refreshes.push({ slot, key, request })
  })
  return refreshes
}

type Options = {
  bench: (Pokemon | null)[]
  setBench: (update: (previous: (Pokemon | null)[]) => (Pokemon | null)[]) => void
  settings: MoveAvailabilitySettings
  // False until the stored checklist has loaded, so nothing is fetched against defaults.
  enabled: boolean
}

// Keeps every player 1 bench Pokemon's restricted move list built from the current
// TM checklist, tutor tier, egg-move setting, level, and form. Existing moves on the
// Pokemon are left alone; only the list the dropdown offers in Restricted Mode changes.
export function useLiveMoveAvailability({ bench, setBench, settings, enabled }: Options) {
  const [applied, setApplied] = useState<(AppliedMoveAvailability | undefined)[]>([])
  const refreshes = enabled ? slotsNeedingMoveAvailability(bench, settings, applied) : []
  const refreshSignature = refreshes.map((refresh) => `${refresh.slot}:${refresh.key}`).join("|")

  useEffect(() => {
    if (refreshes.length === 0) return
    const timer = setTimeout(() => {
      refreshes.forEach((refresh) => {
        getMoveAvailability(refresh.request)
          .then((response) => {
            // A result that arrives after the Pokemon or settings moved on is dropped; the
            // record below then no longer matches that slot's list, so it is rebuilt again.
            setBench((previous) => previous.map((pokemon, slot) => {
              if (slot !== refresh.slot || !pokemon) return pokemon
              const current = moveAvailabilityRequestFor(pokemon, settings)
              if (!current || moveAvailabilityKey(current) !== refresh.key) return pokemon
              return { ...pokemon, allMoves: response.allMoves }
            }))
            setApplied((previous) => {
              const next = [...previous]
              next[refresh.slot] = { key: refresh.key, allMoves: response.allMoves }
              return next
            })
          })
          .catch(() => toast.error(`Failed to compute available moves for ${refresh.request.species}`))
      })
    }, MOVE_AVAILABILITY_DEBOUNCE_MS)
    return () => clearTimeout(timer)
    // refreshSignature captures every input that changes which requests are needed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshSignature])
}
