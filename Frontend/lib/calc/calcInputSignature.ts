import type { Pokemon } from "@/lib/utils/types.ts"

// Typed number fields wait for a short pause so each keystroke doesn't recalculate.
export const TYPED_INPUT_DEBOUNCE_MS = 200

// Calc inputs edited by typing into a number box (level, HP, EVs, IVs).
export const typedCalcInputSignature = (pokemon: Pokemon | null | undefined): string => {
  if (!pokemon) return "none"
  return JSON.stringify([pokemon.level, pokemon.currentHp, pokemon.EVs, pokemon.IVs])
}

// Calc inputs changed by a click or a dropdown, which recalculate immediately.
export const instantCalcInputSignature = (pokemon: Pokemon | null | undefined): string => {
  if (!pokemon) return "none"
  return JSON.stringify([
    pokemon.name, pokemon.nature?.name, pokemon.item?.name, pokemon.itemConsumed ?? false, pokemon.ability?.name, pokemon.ability?.toggledOn,
    pokemon.status, pokemon.gender, pokemon.form?.formName, pokemon.statBoosts,
  ])
}
