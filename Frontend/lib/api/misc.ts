import { Pokemon, PokemonStats, PokemonMove, Nature } from "@/lib/utils/types.ts";
import { formatPokemonForAPI } from "@/lib/utils/formatters.ts";
import type { CalcField } from "@/lib/calc/radicalRedCalc.ts";

// fetches from backend

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? '';

interface CalcStatsPayload {
  pokemonData: {
    baseStats: PokemonStats
    EVs: PokemonStats
    IVs: PokemonStats
    nature: Nature
    level: number
    statBoosts?: Partial<PokemonStats>
  }
}

async function fetchCalcStats(payload: CalcStatsPayload) {
  const res = await fetch(`${API_BASE}/misc/stats`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
}

async function fetchItemsData() {
  const res = await fetch(`${API_BASE}/misc/items`, {
    method: "GET"}); 

    if (!res.ok) throw new Error (`Request failed: ${res.status}`);

    return res.json();
}

async function fetchAbilityData() {
  const res = await fetch(`${API_BASE}/misc/abilities`, {
    method: "GET"
  })

  if (!res.ok) throw new Error (`Request failed: ${res.status}`)

  return res.json()
}

async function fetchNaturesData() {
  const res = await fetch(`${API_BASE}/misc/natures`, {
    method: "GET"}); 

    if (!res.ok) throw new Error (`Request failed: ${res.status}`);

    return res.json();
}

async function fetchMovesData() {
  const res = await fetch(`${API_BASE}/misc/moves`, {
    method: "GET"}); 

    if (!res.ok) throw new Error (`Request failed: ${res.status}`); 

    return res.json();
}

export async function fetchTypesData() {
  const res = await fetch(`${API_BASE}/misc/types`, {
    method: "GET"}); 

    if (!res.ok) throw new Error (`Request failed: ${res.status}`);

    return res.json();
}

async function fetchStatuses() {
  const res = await fetch(`${API_BASE}/misc/statuses`, {
    method: "GET"});

    if (!res.ok) throw new Error (`Request failed: ${res.status}`); 

    return res.json();
}

export async function fetchTypeInteractions(type1: string, type2: string) {
  const res = await fetch(`${API_BASE}/misc/calcTypes/${type1}/${type2}`, {
    method: "GET"}); 

    if (!res.ok) throw new Error (`Request failed: ${res.status}`);

    return res.json();
}

export interface DamageCalcPayload {
  attacker: ReturnType<typeof formatPokemonForAPI>;
  defender: ReturnType<typeof formatPokemonForAPI>;
  move: PokemonMove;
  field: CalcField;
  opposingIntimidateCount: number;
  moveHits?: number;
}

export function buildDamageCalcPayload(
  attacker: Pokemon,
  defender: Pokemon,
  move: PokemonMove,
  field: CalcField,
  opposingIntimidateCount = 0,
  moveHits?: number
): DamageCalcPayload {
    return {
      attacker: formatPokemonForAPI(attacker),
      defender: formatPokemonForAPI(defender),
      move: {
        ...move,
        isCrit: move.isCrit ?? false,
        isZ: move.isZ ?? false,
      },
      field: field,
      opposingIntimidateCount,
      ...(moveHits ? { moveHits } : {}),
    };
}

// function calls

export async function calcStats(pokemon: Pokemon): Promise<PokemonStats> {
  const json = await fetchCalcStats({ pokemonData: { 
    baseStats: pokemon.baseStats,
    EVs: pokemon.EVs,
    IVs: pokemon.IVs,
    nature: pokemon.nature,
    level: pokemon.level,
    statBoosts: pokemon.statBoosts,
  } });
  return json.stats;
}

export const MOVES_OPTIONS = async () => {
  const movesListJSON = await fetchMovesData(); 
  const movesList = movesListJSON.movesData
  return movesList;
}

export const ABILITY_OPTIONS = async () => {
  const abilityListJSON = await fetchAbilityData(); 
  const abilityList = abilityListJSON.abilitiesData
  return abilityList;
}

export const ITEMS_OPTIONS = async () => {
  const itemsListJSON = await fetchItemsData(); 
  const itemsList = itemsListJSON.items
  return itemsList;
}

export const NATURE_OPTIONS = async () => {
  const natureListJSON = await fetchNaturesData(); 
  const naturesList = natureListJSON.natures;
  return naturesList;
}

export const TYPE_OPTIONS = async () => {
  const typeListJSON = await fetchTypesData(); 
  const typeList = typeListJSON.types;
  return typeList;
}

export const STATUS_OPTIONS = async () => {
  const statusListJSON = await fetchStatuses();
  const statusList = statusListJSON.statuses;
  return statusList;
}

export const MISC_VERSION = async (): Promise<string> => {
  const res = await fetch(`${API_BASE}/misc/version`, { method: 'GET' });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  const json = await res.json();
  return json.version as string;
}
