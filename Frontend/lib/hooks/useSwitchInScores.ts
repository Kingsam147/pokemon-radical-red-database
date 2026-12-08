import { useEffect, useRef, useState } from "react"
import { KOChance, Pokemon } from "@/lib/utils/types"
import { Hazards } from "@/lib/hooks/useBattleField"
import { buildSwitchInCalcCandidates, fetchSwitchInKOChances, switchInCalcKey, CalcCandidate } from "@/lib/api/runCalcs"
import { getCachedDamageCalc } from "@/lib/cache/damageCalcCache"
import { getEffectiveStats, readFieldConditions } from "@/lib/battle/effectiveStats"
import { countActiveIntimidators, intimidatedAttackerStats, scoreDoublesSwitchIn, scoreSinglesSwitchIn } from "@/lib/battle/switchInScore"
import { TYPED_INPUT_DEBOUNCE_MS, typedCalcInputSignature, instantCalcInputSignature } from "@/lib/calc/calcInputSignature"

const PLAYER_1_ACTIVE_SLOT = 0
const DOUBLES_ACTIVE_SLOTS = [0, 1]

// scores[p2BenchSlot][myActiveIndex]: one score per player 1 active (one in singles,
// two in doubles). null means not scoreable yet (empty slot or calcs still loading).
export type SwitchInScores = (number | null)[][]

interface UseSwitchInScoresInput {
  player1Bench: (Pokemon | null)[]
  player2Bench: (Pokemon | null)[]
  battleMode: "singles" | "doubles"
  activeEffects: string[]
  p1Hazards: Hazards
  p2Hazards: Hazards
}

export const highestSwitchInScore = (scores: (number | null)[] | undefined): number | null => {
  const known = (scores ?? []).filter((score): score is number => score !== null)
  return known.length > 0 ? Math.max(...known) : null
}

const cachedKOChance = (candidate: CalcCandidate): KOChance | undefined =>
  getCachedDamageCalc(candidate.cacheKey)?.koChance

export const useSwitchInScores = ({
  player1Bench, player2Bench, battleMode, activeEffects, p1Hazards, p2Hazards,
}: UseSwitchInScoresInput): SwitchInScores => {
  const [, setFetchedVersion] = useState(0)
  const isDoubles = battleMode === "doubles"
  const myActives = isDoubles
    ? DOUBLES_ACTIVE_SLOTS.map(slot => player1Bench[slot] ?? null)
    : [player1Bench[PLAYER_1_ACTIVE_SLOT] ?? null]
  const enemyActives = isDoubles
    ? DOUBLES_ACTIVE_SLOTS.map(slot => player2Bench[slot] ?? null)
    : [player2Bench[0] ?? null]
  const activeIntimidatorCount = countActiveIntimidators(enemyActives)

  const singlesAttacker = isDoubles ? null : myActives[0]
  const candidates = singlesAttacker
    ? buildSwitchInCalcCandidates(singlesAttacker, player2Bench, p1Hazards, p2Hazards, activeEffects, activeIntimidatorCount)
    : []
  const candidatesSignature = candidates.map(candidate => candidate.cacheKey).join("|")

  // Moves, items, hazards and other clicked changes rescore at once; when only typed
  // numbers (level, HP, EVs, IVs) changed, rescoring waits for a short pause in typing.
  const scoredPokemon = [singlesAttacker, ...player2Bench]
  const instantSignature = JSON.stringify([
    scoredPokemon.map(instantCalcInputSignature),
    singlesAttacker?.moveset.map(move => move?.name),
    p1Hazards, p2Hazards, activeEffects,
  ])
  const typedSignature = scoredPokemon.map(typedCalcInputSignature).join("|")
  const lastInstantSignatureRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    const instantChanged = lastInstantSignatureRef.current !== instantSignature
    lastInstantSignatureRef.current = instantSignature
    const missing = candidates.filter(candidate => !cachedKOChance(candidate))
    if (missing.length === 0) return
    const rescore = () => {
      fetchSwitchInKOChances(missing).then(() => setFetchedVersion(version => version + 1))
    }
    if (instantChanged) {
      rescore()
      return
    }
    const timer = setTimeout(rescore, TYPED_INPUT_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [candidatesSignature, instantSignature, typedSignature])

  const koChanceByKey = new Map<string, KOChance | undefined>(
    candidates.map(candidate => [candidate.resultKey, cachedKOChance(candidate)])
  )

  return player2Bench.map((switchIn, switchInSlot) => myActives.map((attacker) => {
    if (!switchIn || !attacker) return null
    const conditions = readFieldConditions(activeEffects, [...myActives, ...enemyActives, switchIn])
    const attackerStats = intimidatedAttackerStats(
      attacker,
      getEffectiveStats(attacker, conditions, { applyStages: true }),
      activeIntimidatorCount,
    )
    const switchInStats = getEffectiveStats(switchIn, conditions, { applyStages: false })

    if (isDoubles) return scoreDoublesSwitchIn({ attacker, attackerStats, switchIn, switchInStats })

    return scoreSinglesSwitchIn({
      attacker,
      attackerStats,
      switchInStats,
      koChanceByMoveIndex: attacker.moveset.map((_, moveIndex) =>
        koChanceByKey.get(switchInCalcKey(switchInSlot, moveIndex))
      ),
    })
  }))
}
