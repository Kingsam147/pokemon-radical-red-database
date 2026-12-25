import { Pokemon, PokemonMove, PokemonMoves } from "@/lib/utils/types"
import { Hazards } from "@/lib/hooks/useBattleField"
import { activeItemName } from "@/lib/utils/formatters"
import {
  DOUBLES_DAMAGE_SCORES, DOUBLES_DAMAGE_TIERS, DOUBLES_SUPPORT_CATEGORIES, DOUBLES_SUPPORT_SCORES,
  DoublesRole, DoublesSupportCategory, RoleScore, SINGLES_CATEGORIES, SINGLES_ROLE_SCORES,
  SinglesCategory, SinglesRole,
} from "@/lib/battle/roleScoreTables"

// Move classifications come from each move's aiTags in the moves database (Radical Red
// corrected). A move cached before the tags existed falls back to the loaded move list.
export type MoveTag =
  | "statBoost" | "offensiveBoost" | "speedDrop" | "statusMove" | "sleep" | "toxic" | "willOWisp" | "taunt"
  | "fakeOut" | "pursuit" | "smackDown" | "counter" | "pivot" | "batonPass" | "entryHazard" | "stealthRock"
  | "recovery" | "cleric" | "trapping" | "protect" | "wideQuickGuard" | "screens" | "auroraVeil" | "trickRoom"
  | "tailwind" | "weather" | "redirection" | "forceSwitch" | "haze" | "clearSmog" | "healPartner" | "helpingHand"
  | "raisePartnerStats" | "safeguardMistLuckyChant"

export interface RoleContext {
  // This Pokemon's own team (player 2) and its slot, for Baton Pass's "another usable Pokemon".
  ownBench: (Pokemon | null)[]
  ownSlot: number
  // Your active Pokemon (player 1): one in singles, two in doubles.
  opposingActives: (Pokemon | null)[]
  // Hazards already on your side, and the AI's own side (for Aurora Veil being up).
  opposingHazards: Hazards
  ownHazards: Hazards
  allMoveOptions?: PokemonMoves
}

export interface RoleScoreLine {
  label: string
  score: string
  sortValue: number
}

const normalizeMoveName = (name: string): string => name.toLowerCase().replaceAll(/[^a-z0-9]/g, "")

const isRealMove = (move: PokemonMove | undefined): move is PokemonMove => !!move && !!move.name && move.name !== "None"

export const moveTags = (move: PokemonMove, allMoveOptions?: PokemonMoves): MoveTag[] => {
  if (Array.isArray(move.aiTags)) return move.aiTags as MoveTag[]
  const stored = allMoveOptions?.[normalizeMoveName(move.name)]?.aiTags
  return Array.isArray(stored) ? stored as MoveTag[] : []
}

interface MovesetFacts {
  moves: PokemonMove[]
  tagsOf: (move: PokemonMove) => MoveTag[]
  has: (tag: MoveTag) => boolean
  movesWith: (tag: MoveTag) => PokemonMove[]
}

const movesetFacts = (pokemon: Pokemon, allMoveOptions?: PokemonMoves): MovesetFacts => {
  const moves = pokemon.moveset.filter(isRealMove)
  const tagsOf = (move: PokemonMove) => moveTags(move, allMoveOptions)
  const movesWith = (tag: MoveTag) => moves.filter(move => tagsOf(move).includes(tag))
  return { moves, tagsOf, has: (tag) => movesWith(tag).length > 0, movesWith }
}

const isAttack = (move: PokemonMove): boolean => move.category !== "Status"

const isUsable = (pokemon: Pokemon | null): pokemon is Pokemon =>
  !!pokemon && pokemon.currentHp > 0 && pokemon.status?.name !== "Fainted"

const isStatusRoarOrWhirlwind = (facts: MovesetFacts): boolean =>
  facts.movesWith("forceSwitch").some(move => move.category === "Status")

const CHOICE_OR_VEST_ITEMS = new Set(["Choice Band", "Choice Specs", "Choice Scarf", "Assault Vest"])
const TRICK_ROOM_ITEMS = new Set(["Room Service", "Iron Ball", "Macho Brace"])

const hazardNotFullySet = (hazardMove: PokemonMove, hazards: Hazards): boolean => {
  if (hazardMove.name === "Stealth Rock") return !hazards.sRock
  if (hazardMove.name === "Spikes") return hazards.spikes < 3
  if (hazardMove.name === "Toxic Spikes") return hazards.tSpikes < 2
  if (hazardMove.name === "Sticky Web") return !hazards.stickyWebs
  return false
}

// Checked in the game's order: Baton Pass, Haze, Cleric, Stall (trapping), Choice or
// Vest, Screens, Hazards, then attack count.
export const assignSinglesRole = (pokemon: Pokemon, context: RoleContext): SinglesRole => {
  const facts = movesetFacts(pokemon, context.allMoveOptions)
  const attacks = facts.moves.filter(isAttack).length
  const hasPartner = context.ownBench.some((teammate, index) => index !== context.ownSlot && isUsable(teammate))

  if (facts.has("batonPass") && hasPartner) return "Baton Pass support"
  if (facts.has("haze") || (facts.has("entryHazard") && isStatusRoarOrWhirlwind(facts))) return "Phazing support"
  if (facts.has("cleric")) return "Cleric"
  if (facts.has("trapping")) return "Stall"
  if (CHOICE_OR_VEST_ITEMS.has(activeItemName(pokemon)) || pokemon.ability?.name === "Gorilla Tactics") return "Pure attacker"
  if (facts.has("screens") || (facts.has("auroraVeil") && !context.ownHazards.auroraVeil)) return "Screens support"
  if (!isStatusRoarOrWhirlwind(facts) && facts.movesWith("entryHazard").some(move => hazardNotFullySet(move, context.opposingHazards))) {
    return "Hazard setter"
  }

  const hasBoost = facts.has("statBoost")
  const hasStatusMove = facts.has("statusMove")
  if (attacks >= 3 && !hasBoost && !hasStatusMove) return "Pure attacker"
  if (attacks >= 2 && hasBoost) return "Setup stats sweeper"
  if (attacks >= 2 && (hasStatusMove || (attacks === 2 && isStatusRoarOrWhirlwind(facts)))) return "Setup status sweeper"
  return "Stall"
}

const DOUBLES_NON_ATTACKS = new Set(["Fake Out", "Nuzzle"])

// Checked in the game's order: Trick Room setter, Trick Room attacker, Utility, Phazer,
// All-out attacker, Setup attacker, Team support, then Utility by default. Fake Out and
// Nuzzle are not attacks. An attack with a guaranteed boost counts once, as an attack.
export const assignDoublesRole = (pokemon: Pokemon, context: RoleContext): DoublesRole => {
  const facts = movesetFacts(pokemon, context.allMoveOptions)
  const attacks = facts.moves.filter(move => isAttack(move) && !DOUBLES_NON_ATTACKS.has(move.name)).length
  const hasProtect = facts.has("protect")
  const offensiveBoostMoves = facts.movesWith("offensiveBoost").filter(move => !isAttack(move)).length

  if (facts.has("trickRoom") && attacks <= 1) return "Trick Room setter"
  if ((facts.has("trickRoom") && attacks >= 2) || TRICK_ROOM_ITEMS.has(activeItemName(pokemon))) return "Trick Room attacker"
  if (facts.has("redirection") || (facts.has("fakeOut") && (pokemon.ability?.name === "Intimidate" || facts.has("pivot")))) return "Utility"
  if (isStatusRoarOrWhirlwind(facts) || facts.has("haze") || facts.has("clearSmog")) {
    return attacks === 3 || (attacks === 2 && hasProtect) ? "Setup attacker" : "Phazer"
  }
  if (attacks === 4 || (attacks === 3 && hasProtect)) return "All-out attacker"
  if (attacks + offensiveBoostMoves === 3 || (hasProtect && attacks + offensiveBoostMoves === 2)) return "Setup attacker"
  if (["screens", "auroraVeil", "tailwind", "safeguardMistLuckyChant", "cleric", "weather"].some(tag => facts.has(tag as MoveTag))) {
    return "Team support"
  }
  return "Utility"
}

const byScoreDescending = (lines: RoleScoreLine[]): RoleScoreLine[] =>
  lines.map((line, index) => ({ line, index }))
    .sort((left, right) => right.line.sortValue - left.line.sortValue || left.index - right.index)
    .map(entry => entry.line)

const toLine = (label: string, score: RoleScore): RoleScoreLine => ({ label, score: score.text, sortValue: score.sortValue })

const SINGLES_UNIVERSAL: SinglesCategory[] = ["Fast KO", "Slow KO", "Strongest attack, no KO"]

const POISON_BLOCKING_ABILITIES = new Set(["Immunity", "Pastel Veil", "Comatose", "Purifying Salt"])

const canBePoisoned = (target: Pokemon | null): boolean => {
  if (!target) return false
  const types = [target.type1?.name, target.type2?.name]
  if (types.includes("Poison") || types.includes("Steel")) return false
  if (POISON_BLOCKING_ABILITIES.has(target.ability?.name ?? "")) return false
  return !target.status || target.status.name === "Healthy"
}

const isAirborne = (target: Pokemon | null): boolean => {
  if (!target) return false
  return target.type1?.name === "Flying" || target.type2?.name === "Flying"
    || target.ability?.name === "Levitate" || activeItemName(target) === "Air Balloon"
}

const hasStatusCategoryMove = (target: Pokemon | null): boolean =>
  !!target && target.moveset.some(move => isRealMove(move) && move.category === "Status")

// Move data stores always-hit moves as accuracy: true.
const accurateEnough = (move: PokemonMove): boolean => {
  const accuracy = move.accuracy as number | boolean | null | undefined
  return accuracy === true || accuracy == null || Number(accuracy) >= 80
}

const singlesSituations = (pokemon: Pokemon, context: RoleContext): Record<SinglesCategory, boolean> => {
  const facts = movesetFacts(pokemon, context.allMoveOptions)
  const yourActive = context.opposingActives[0] ?? null
  return {
    "Fast KO": true,
    "Slow KO": true,
    "Fake Out (first turn / after)": facts.has("fakeOut"),
    "Taunt (if you have a status move)": facts.has("taunt") && hasStatusCategoryMove(yourActive),
    "Stat-boosting move": facts.has("statBoost"),
    "U-turn, Volt Switch, Flip Turn (good time to pivot)": facts.movesWith("pivot").some(isAttack),
    "Set hazard (50% chance of -10 if I have a rapid spinner/defogger/Magic Coat)": facts.has("entryHazard"),
    "Speed-lowering attack (if applicable)": facts.movesWith("speedDrop").some(isAttack),
    "Toxic (if you can be poisoned)": facts.has("toxic") && canBePoisoned(yourActive),
    "Status move (assumed: status conditions and disruption, e.g. Toxic, Thunder Wave; not setup, hazards or healing)":
      facts.movesWith("statusMove").some(move => !facts.tagsOf(move).includes("toxic")),
    "Strongest attack, no KO": true,
    "Pursuit (you're predicted to switch)": facts.has("pursuit"),
    "Sleep moves and Yawn (80%+ accuracy)": facts.movesWith("sleep").some(accurateEnough),
    "Smack Down on an airborne target (50% chance)": facts.has("smackDown") && isAirborne(yourActive),
    "Healing (full HP / 90%+)": facts.has("recovery"),
    "Counter, Mirror Coat (50% chance)": facts.has("counter"),
  }
}

// The Singles Role Scores card: the three universal categories plus every situational
// one this Pokemon's moves meet, highest score first. Null when only the universal
// categories apply, so the pill is hidden.
export const singlesRoleScoreLines = (pokemon: Pokemon, role: SinglesRole, context: RoleContext): RoleScoreLine[] | null => {
  const situations = singlesSituations(pokemon, context)
  const scores = SINGLES_ROLE_SCORES[role]
  const applicable = SINGLES_CATEGORIES.filter(category => situations[category] && scores[category])
  if (!applicable.some(category => !SINGLES_UNIVERSAL.includes(category))) return null
  return byScoreDescending(applicable.map(category => toLine(category, scores[category]!)))
}

// The Damage Move Scoring card: every damage tier for the role, highest score first.
export const doublesDamageScoreLines = (role: DoublesRole): RoleScoreLine[] =>
  byScoreDescending(DOUBLES_DAMAGE_TIERS.map(tier => toLine(tier, DOUBLES_DAMAGE_SCORES[role][tier])))

const DOUBLES_COVERED_STATUS_TAGS: MoveTag[] = [
  "fakeOut", "protect", "wideQuickGuard", "healPartner", "helpingHand", "trickRoom", "tailwind", "auroraVeil",
  "screens", "weather", "sleep", "redirection", "speedDrop", "willOWisp", "taunt", "stealthRock", "entryHazard",
  "forceSwitch", "clearSmog", "haze", "recovery", "offensiveBoost", "raisePartnerStats", "safeguardMistLuckyChant",
]

const doublesSituations = (pokemon: Pokemon, context: RoleContext): Record<DoublesSupportCategory, boolean> => {
  const facts = movesetFacts(pokemon, context.allMoveOptions)
  const yourActivesHaveWideGuard = context.opposingActives.some(active =>
    !!active && active.moveset.some(move => isRealMove(move) && move.name === "Wide Guard"))
  const hasProtect = facts.has("protect")
  return {
    "Fake Out": facts.has("fakeOut"),
    "Protect (from partner's move)": hasProtect,
    "Protect (from your moves)": hasProtect,
    "Wide Guard, Quick Guard": facts.has("wideQuickGuard"),
    "Heal partner": facts.has("healPartner"),
    "Helping Hand and similar": facts.has("helpingHand"),
    "Trick Room": facts.has("trickRoom"),
    "Tailwind": facts.has("tailwind"),
    "Aurora Veil": facts.has("auroraVeil"),
    "Screens": facts.has("screens"),
    "Weather moves": facts.has("weather"),
    "Sleep moves": facts.has("sleep"),
    "Redirection (Follow Me, Rage Powder)": facts.has("redirection"),
    "Intimidate pivot": pokemon.ability?.name === "Intimidate" && facts.has("pivot"),
    "Speed control": facts.has("speedDrop"),
    "Will-O-Wisp": facts.has("willOWisp"),
    "Taunt on a Wide Guard user": facts.has("taunt") && yourActivesHaveWideGuard,
    "Stealth Rock": facts.has("stealthRock"),
    "Entry hazards": facts.movesWith("entryHazard").some(move => !facts.tagsOf(move).includes("stealthRock")),
    "Roar, Dragon Tail, Clear Smog (if it can't KO)": facts.has("forceSwitch") || facts.has("clearSmog"),
    "Haze": facts.has("haze"),
    "Recovery": facts.has("recovery"),
    "One offensive boost": facts.has("offensiveBoost"),
    "Raise partner's stats": facts.has("raisePartnerStats"),
    "Safeguard, Mist, Lucky Chant": facts.has("safeguardMistLuckyChant"),
    "Other status moves": facts.moves.some(move =>
      move.category === "Status" && !facts.tagsOf(move).some(tag => DOUBLES_COVERED_STATUS_TAGS.includes(tag))),
  }
}

// The Doubles Support Moves card: only categories this Pokemon's moves meet and its role
// scores, highest first. Null when none apply, so the pill is hidden.
export const doublesSupportScoreLines = (pokemon: Pokemon, role: DoublesRole, context: RoleContext): RoleScoreLine[] | null => {
  const situations = doublesSituations(pokemon, context)
  const scores = DOUBLES_SUPPORT_SCORES[role]
  const applicable = DOUBLES_SUPPORT_CATEGORIES.filter(category => situations[category] && scores[category])
  if (applicable.length === 0) return null
  return byScoreDescending(applicable.map(category => toLine(category, scores[category]!)))
}
