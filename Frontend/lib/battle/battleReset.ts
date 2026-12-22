import { Pokemon, PokemonStatus } from "@/lib/utils/types.ts"
import { computeFinalStats } from "@/lib/battle/levelCap"

const NEUTRAL_STAGES = { Atk: 0, Def: 0, SpA: 0, SpD: 0, Spe: 0 }

// finalStats has the stage multipliers baked in, so zeroing the stages alone would
// leave a +2 Pokemon hitting as if it were still boosted.
export function clearStatStages(pokemon: Pokemon): Pokemon {
  const cleared = { ...pokemon, statBoosts: { ...NEUTRAL_STAGES } }
  return { ...cleared, finalStats: computeFinalStats(cleared, pokemon.level) }
}

export function healPokemon(pokemon: Pokemon, healthyStatus: PokemonStatus): Pokemon {
  return {
    ...clearStatStages(pokemon),
    currentHp: pokemon.maxHp,
    // Fall back to the current status if the "Healthy" option hasn't loaded yet, so a
    // data-load failure degrades gracefully instead of setting an undefined status.
    status: healthyStatus ?? pokemon.status,
    itemConsumed: false,
  }
}

// Switching out resets stat stages in-game: whichever Pokemon leaves an active slot for
// a bench slot loses its boosts. Swapping two active slots (doubles 0 <-> 1) keeps them.
export function swapBenchSlots(
  bench: (Pokemon | null)[],
  fromIndex: number,
  toIndex: number,
  activeIndices: number[],
): (Pokemon | null)[] {
  const swapped = [...bench]
  swapped[toIndex] = bench[fromIndex]
  swapped[fromIndex] = bench[toIndex]
  const leftActiveSlot = (from: number, to: number) => activeIndices.includes(from) && !activeIndices.includes(to)
  const moved = swapped[toIndex]
  const displaced = swapped[fromIndex]
  if (moved && leftActiveSlot(fromIndex, toIndex)) swapped[toIndex] = clearStatStages(moved)
  if (displaced && leftActiveSlot(toIndex, fromIndex)) swapped[fromIndex] = clearStatStages(displaced)
  return swapped
}
