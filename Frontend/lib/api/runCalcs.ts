import React from "react";
import { Pokemon, DamageResult, KOChance } from "@/lib/utils/types";
import { Hazards } from "@/lib/hooks/useBattleField";
import { buildDamageCalcPayload, DamageCalcPayload } from "@/lib/api/misc"
import { getCachedDamageCalc, setCachedDamageCalc, buildCalcCacheKey, clearDamageCalcCache } from "@/lib/cache/damageCalcCache"
import type { TypeChart } from "@/lib/calc/radicalRedCalc"
import { calcMoveHits } from "@/lib/battle/switchInScore"

// The calculator (and @smogon/calc's data with it) is its own chunk, fetched on the
// first calculation rather than shipped in the initial page bundle. Once loaded,
// every later calculation runs synchronously.
type CalculatorModule = typeof import("@/lib/calc/radicalRedCalc")

let loadedCalculator: CalculatorModule | null = null
let calculatorLoad: Promise<CalculatorModule> | null = null
let typeChart: TypeChart = {}

const loadCalculator = (): Promise<CalculatorModule> => {
  if (!calculatorLoad) {
    calculatorLoad = import("@/lib/calc/radicalRedCalc").then(calculatorModule => {
      loadedCalculator = calculatorModule
      return calculatorModule
    })
  }
  return calculatorLoad
}

// Called once the type chart is loaded. Results computed before it arrived are
// dropped so the abilities that read it (Fatal Precision, Bone Zone, Primal Armor)
// get recalculated.
export const setCalcTypeChart = (chart: TypeChart): void => {
  typeChart = chart
  clearDamageCalcCache()
}

const calculateCandidate = (calculator: CalculatorModule, candidate: CalcCandidate): DamageResult | null => {
  try {
    const result = calculator.calculateDamage(candidate.payload, typeChart)
    setCachedDamageCalc(candidate.cacheKey, result)
    return result
  } catch (error) {
    console.error(`Damage calculation failed for ${candidate.resultKey}:`, error)
    return null
  }
}

export const buildField =(player: number, p1Hazards: Hazards, p2Hazards: Hazards, activeEffects: string[], battleMode: "singles" | "doubles") => {
    const weather = activeEffects.find(e => ["Sun", "Rain", "Sand", "Snow", "Harsh Sunshine", "Heavy Rain", "Strong Winds"].includes(e));
    const terrainEffect = activeEffects.find(e => ["Electric Terrain", "Grassy Terrain", "Misty Terrain", "Psychic Terrain"].includes(e));
    const terrain = terrainEffect?.replace(" Terrain", "");
    const attackerHazards = player === 1 ? p1Hazards : p2Hazards;
    const defenderHazards = player === 1 ? p2Hazards : p1Hazards;
    return {
        gameType: battleMode === "doubles" ? "Doubles" : "Singles",
        weather,
        terrain,
        isMagicRoom: activeEffects.includes("Magic Room"),
        isWonderRoom: activeEffects.includes("Wonder Room"),
        isGravity: activeEffects.includes("Gravity"),
        attackerSide: {
            isReflect: attackerHazards.reflect,
            isLightScreen: attackerHazards.lightScreen,
            isAuroraVeil: attackerHazards.auroraVeil,
            isTailwind: attackerHazards.tailWind,
            isHelpingHand: attackerHazards.helpingHand,
            isFlowerGift: attackerHazards.flowerGift,
            isFriendGuard: attackerHazards.friendGuard,
        },
        defenderSide: {
            isReflect: defenderHazards.reflect,
            isLightScreen: defenderHazards.lightScreen,
            isAuroraVeil: defenderHazards.auroraVeil,
            isTailwind: defenderHazards.tailWind,
            isFriendGuard: defenderHazards.friendGuard,
            spikes: defenderHazards.spikes,
            isSR: defenderHazards.sRock,
            isStickyWeb: defenderHazards.stickyWebs,
        }
    };
};

export interface CalcCandidate {
  resultKey: string;
  cacheKey: string;
  payload: DamageCalcPayload;
}

// Bench index of the Pokemon an attacker's moves are calculated against, or -1 if none.
// Doubles: the chosen enemy active slot (0 or 1), falling back to the other active slot
// when the chosen one is empty. Singles: the first occupied enemy slot, as before.
export const resolveDefenderSlot = (
  defenderBench: (Pokemon | null)[],
  battleMode: "singles" | "doubles",
  targetSlot: number,
): number => {
  if (battleMode === "singles") return defenderBench.findIndex(p => p !== null);
  if (defenderBench[targetSlot]) return targetSlot;
  const otherActiveSlot = targetSlot === 0 ? 1 : 0;
  return defenderBench[otherActiveSlot] ? otherActiveSlot : -1;
};

const DOUBLES_ACTIVE_SLOTS = [0, 1];
const SINGLES_ACTIVE_SLOT = 0;

// Doubles: Intimidate hits both opposing Pokemon, so the defender's partner can have
// lowered the attacker's Attack too. Counts the other opposing active slot when its
// Pokemon has Intimidate switched on. The defender's own Intimidate is handled by the
// calculator itself, and singles never has a partner.
export const countOpposingIntimidators = (
  defenderBench: (Pokemon | null)[],
  battleMode: "singles" | "doubles",
  defenderSlot: number,
): number => {
  if (battleMode === "singles") return 0;
  return DOUBLES_ACTIVE_SLOTS.filter(slot => {
    const partner = defenderBench[slot];
    return slot !== defenderSlot && partner?.ability?.name === "Intimidate" && partner.ability.toggledOn === true;
  }).length;
};

// Doubles KO markers need every move against both opposing actives, whichever one the
// editor's damage display is aimed at. These results live under their own keys.
export const markerResultKey = (player: 1 | 2, slotIndex: number, moveIndex: number, opposingSlot: number): string =>
  `p${player}-${slotIndex}-move${moveIndex}-vs${opposingSlot}`;

const buildCalcCandidate = (
  player: 1 | 2,
  slotIndex: number,
  idx: number,
  pokemon: Pokemon,
  targetSlot: number,
  player1Bench: (Pokemon | null)[],
  player2Bench: (Pokemon | null)[],
  p1Hazards: Hazards,
  p2Hazards: Hazards,
  activeEffects: string[],
  battleMode: "singles" | "doubles",
  moveCrits: Record<string, boolean[]>,
  moveZPowered: Record<string, boolean[]>,
  markerTarget?: number,
): CalcCandidate | null => {
  const defenderBench = player === 1 ? player2Bench : player1Bench;
  const defenderIdx = markerTarget ?? resolveDefenderSlot(defenderBench, battleMode, targetSlot);
  const defender = defenderBench[defenderIdx] ?? null;
  if (!defender || !pokemon.moveset[idx] || pokemon.moveset[idx].name === "None") return null;

  const moveKey = `p${player}-${slotIndex}`;
  const isCrit = moveCrits[moveKey]?.[idx] ?? false;
  const isZ = moveZPowered[moveKey]?.[idx] ?? false;
  const resultKey = markerTarget === undefined ? `p${player}-${slotIndex}-move${idx}` : markerResultKey(player, slotIndex, idx, markerTarget);
  const move = pokemon.moveset[idx];

  const payload = buildDamageCalcPayload(
    pokemon,
    defender,
    { ...move, isCrit, isZ },
    buildField(player, p1Hazards, p2Hazards, activeEffects, battleMode),
    countOpposingIntimidators(defenderBench, battleMode, defenderIdx),
    calcMoveHits(move, pokemon)
  );

  return { resultKey, cacheKey: buildCalcCacheKey(payload), payload };
};

export const runCalc = async (
  player: 1 | 2,
  slotIndex: number,
  idx: number,
  pokemon: Pokemon,
  targetSlot: number,
  player1Bench: (Pokemon | null)[],
  player2Bench: (Pokemon | null)[],
  p1Hazards: Hazards,
  p2Hazards: Hazards,
  activeEffects: string[],
  battleMode: "singles" | "doubles",
  moveCrits: Record<string, boolean[]>,
  moveZPowered: Record<string, boolean[]>,
  setDamageResults: React.Dispatch<React.SetStateAction<Record<string, DamageResult | null>>>,
  setCalcLoadingKeys?: React.Dispatch<React.SetStateAction<Set<string>>>
) => {
  const candidate = buildCalcCandidate(
    player, slotIndex, idx, pokemon, targetSlot, player1Bench, player2Bench,
    p1Hazards, p2Hazards, activeEffects, battleMode,
    moveCrits, moveZPowered
  );
  if (!candidate) return;
  const resultKey = candidate.resultKey;

  const cached = getCachedDamageCalc(candidate.cacheKey);
  if (cached) {
    setDamageResults(prev => ({ ...prev, [resultKey]: cached }));
    return;
  }

  const applyResult = (calculator: CalculatorModule) => {
    const result = calculateCandidate(calculator, candidate);
    if (result) setDamageResults(prev => ({ ...prev, [resultKey]: result }));
  };

  if (loadedCalculator) {
    applyResult(loadedCalculator);
    return;
  }

  setCalcLoadingKeys?.(prev => new Set(prev).add(resultKey));
  try {
    applyResult(await loadCalculator());
  } catch (error) {
    console.error("Failed to load the damage calculator:", error);
  } finally {
    setCalcLoadingKeys?.(prev => {
      const next = new Set(prev);
      next.delete(resultKey);
      return next;
    });
  }
};

export const runAllCalcs = async (
  player: 1 | 2,
  slotIndex: number,
  pokemon: Pokemon,
  targetSlot: number,
  player1Bench: (Pokemon | null)[],
  player2Bench: (Pokemon | null)[],
  p1Hazards: Hazards,
  p2Hazards: Hazards,
  activeEffects: string[],
  battleMode: "singles" | "doubles",
  moveCrits: Record<string, boolean[]>,
  moveZPowered: Record<string, boolean[]>,
  setDamageResults: React.Dispatch<React.SetStateAction<Record<string, DamageResult | null>>>,
  setCalcLoadingKeys?: React.Dispatch<React.SetStateAction<Set<string>>>,
  markerTarget?: number
) => {
  const candidates: CalcCandidate[] = [];
  for (let idx = 0; idx < pokemon.moveset.length; idx++) {
    const candidate = buildCalcCandidate(
      player, slotIndex, idx, pokemon, targetSlot, player1Bench, player2Bench,
      p1Hazards, p2Hazards, activeEffects, battleMode, moveCrits, moveZPowered, markerTarget
    );
    if (candidate) candidates.push(candidate);
  }

  const cacheHits: { resultKey: string, result: DamageResult }[] = [];
  const cacheMisses: CalcCandidate[] = [];
  for (const candidate of candidates) {
    const cached = getCachedDamageCalc(candidate.cacheKey);
    if (cached) {
      cacheHits.push({ resultKey: candidate.resultKey, result: cached });
    } else {
      cacheMisses.push(candidate);
    }
  }

  if (cacheHits.length > 0) {
    setDamageResults(prev => {
      const next = { ...prev };
      for (const hit of cacheHits) next[hit.resultKey] = hit.result;
      return next;
    });
  }

  if (cacheMisses.length === 0) return;

  const applyResults = (calculator: CalculatorModule) => {
    const computed: { resultKey: string, result: DamageResult }[] = [];
    for (const miss of cacheMisses) {
      const result = calculateCandidate(calculator, miss);
      if (result) computed.push({ resultKey: miss.resultKey, result });
    }
    if (computed.length === 0) return;
    setDamageResults(prev => {
      const next = { ...prev };
      for (const entry of computed) next[entry.resultKey] = entry.result;
      return next;
    });
  };

  if (loadedCalculator) {
    applyResults(loadedCalculator);
    return;
  }

  setCalcLoadingKeys?.(prev => {
    const next = new Set(prev);
    for (const miss of cacheMisses) next.add(miss.resultKey);
    return next;
  });

  try {
    applyResults(await loadCalculator());
  } catch (error) {
    console.error("Failed to load the damage calculator:", error);
  } finally {
    setCalcLoadingKeys?.(prev => {
      const next = new Set(prev);
      for (const miss of cacheMisses) next.delete(miss.resultKey);
      return next;
    });
  }
};

export const switchInCalcKey = (switchInSlot: number, moveIndex: number): string =>
  `switchin-${switchInSlot}-move${moveIndex}`;

// Singles switch-in scoring: player 1's active attacking every occupied player 2 slot
// with each damaging move, with player 2's hazards hitting the Pokemon on entry. An
// active enemy Intimidate has already lowered the attacker's Attack for every bench
// switch-in; against the active itself the calculator applies that Intimidate on its own.
export const buildSwitchInCalcCandidates = (
  attacker: Pokemon,
  switchIns: (Pokemon | null)[],
  p1Hazards: Hazards,
  p2Hazards: Hazards,
  activeEffects: string[],
  activeIntimidatorCount = 0,
): CalcCandidate[] => {
  const field = buildField(1, p1Hazards, p2Hazards, activeEffects, "singles");
  const candidates: CalcCandidate[] = [];
  switchIns.forEach((switchIn, switchInSlot) => {
    if (!switchIn) return;
    attacker.moveset.forEach((move, moveIndex) => {
      if (!move || !move.name || move.name === "None" || move.category === "Status") return;
      const payload = buildDamageCalcPayload(
        attacker,
        switchIn,
        { ...move, isCrit: false, isZ: false },
        field,
        switchInSlot === SINGLES_ACTIVE_SLOT ? 0 : activeIntimidatorCount,
        calcMoveHits(move, attacker)
      );
      candidates.push({ resultKey: switchInCalcKey(switchInSlot, moveIndex), cacheKey: buildCalcCacheKey(payload), payload });
    });
  });
  return candidates;
};

// Resolves a KO result for every candidate, from the shared calc cache where possible
// and the local calculator for the rest. Failed calcs are simply absent from the result.
export const fetchSwitchInKOChances = async (candidates: CalcCandidate[]): Promise<Record<string, KOChance>> => {
  const koChances: Record<string, KOChance> = {};
  const cacheMisses: CalcCandidate[] = [];
  for (const candidate of candidates) {
    const cached = getCachedDamageCalc(candidate.cacheKey);
    if (cached?.koChance) {
      koChances[candidate.resultKey] = cached.koChance;
    } else {
      cacheMisses.push(candidate);
    }
  }
  if (cacheMisses.length === 0) return koChances;

  let calculator: CalculatorModule;
  try {
    calculator = loadedCalculator ?? await loadCalculator();
  } catch (error) {
    console.error("Failed to load the damage calculator:", error);
    return koChances;
  }
  for (const miss of cacheMisses) {
    const koChance = calculateCandidate(calculator, miss)?.koChance;
    if (koChance) koChances[miss.resultKey] = koChance;
  }
  return koChances;
};
